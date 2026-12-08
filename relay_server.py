#!/usr/bin/env python3
"""
CamPink IoT 중계 서버 (Raspberry Pi 4B)
- wlan0 (외부망/라우터)로 들어온 HTTP 명령을 받아
- wlan1 (USB 무선랜카드 -> 메인 컨트롤러 AP)로 중계합니다.
- 외부 라이브러리 없이 Python 3 기본 라이브러리만으로 동작합니다.
"""

import http.client
import json
import os
import socket
import struct
import subprocess
import time
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import quote, urlparse

LISTEN_HOST = os.environ.get("LISTEN_HOST", "0.0.0.0")
LISTEN_PORT = int(os.environ.get("LISTEN_PORT", "8080"))
TARGET_BASE_URL = os.environ.get("TARGET_BASE_URL", "http://192.168.4.1").rstrip("/")
OUTBOUND_IFACE = os.environ.get("OUTBOUND_IFACE", "wlan1")
REQUEST_TIMEOUT = float(os.environ.get("REQUEST_TIMEOUT", "5.0"))
API_KEY = os.environ.get("API_KEY", "").strip()

STARTED_AT = time.time()
UI_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ui.html")
OUTBOUND_CON_NAME = os.environ.get("OUTBOUND_CON_NAME", "campink-controller")
RECOVER_COOLDOWN_SEC = 60.0

_link_state = {
    "last_ok_at": 0.0,
    "last_err_at": 0.0,
    "last_err_detail": "",
    "last_recover_at": 0.0,
    "recover_count": 0,
}


def trigger_wlan1_recover() -> None:
    """502 오류 발생 시에만 백그라운드로 wlan1 재연결을 시도합니다 (평상시 폴링 없음)."""
    now = time.time()
    if now - _link_state["last_recover_at"] < RECOVER_COOLDOWN_SEC:
        return
    _link_state["last_recover_at"] = now
    _link_state["recover_count"] += 1

    def _run() -> None:
        log(f"wlan1 자동 재연결 시도 (#{_link_state['recover_count']}): {OUTBOUND_CON_NAME}")
        for cmd in (
            ["sudo", "-n", "nmcli", "connection", "up", OUTBOUND_CON_NAME],
            ["nmcli", "connection", "up", OUTBOUND_CON_NAME],
        ):
            try:
                res = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15)
                if res.returncode == 0:
                    log(f"wlan1 재연결 성공 ({' '.join(cmd)})")
                    return
            except Exception:
                continue
        log("wlan1 자동 재연결 실패 (권한 또는 USB 상태 확인 필요)")

    import threading
    threading.Thread(target=_run, daemon=True).start()


def get_controller_link_status(wlan1_ip: str | None) -> dict:
    """컨트롤러 연결 상태 요약 (컨트롤러에 요청을 보내지 않고 로컬 상태만 판정)."""
    if not wlan1_ip:
        return {
            "status": "wlan1_down",
            "label": "끊김 (wlan1 IP 없음 · USB/저전압 의심)",
        }
    if _link_state["last_err_at"] > _link_state["last_ok_at"]:
        return {
            "status": "unreachable_502",
            "label": "응답 없음 (502 · wlan1 재연결 시도)",
        }
    return {
        "status": "ok",
        "label": "정상 연결",
    }


def log(msg: str) -> None:
    ts = datetime.now().strftime("%H:%M:%S")
    print(f"[RELAY {ts}] {msg}", flush=True)


def get_cpu_temp_c() -> float | None:
    """라즈베리파이 CPU 온도(°C)를 조회합니다."""
    try:
        with open("/sys/class/thermal/thermal_zone0/temp", "r", encoding="utf-8") as f:
            return round(int(f.read().strip()) / 1000.0, 1)
    except Exception:
        return None


def get_power_status() -> dict | None:
    """vcgencmd get_throttled로 라즈베리파이 저전압/전원 상태를 조회합니다."""
    try:
        out = subprocess.check_output(
            ["vcgencmd", "get_throttled"],
            stderr=subprocess.DEVNULL,
            timeout=1.5,
            text=True,
        ).strip()
        hex_str = out.split("=", 1)[-1].strip()
        val = int(hex_str, 16)
        now_uv = bool(val & 0x1)
        past_uv = bool(val & 0x10000)
        if now_uv:
            status, label = "undervoltage", "저전압 경고"
        elif past_uv:
            status, label = "past_undervoltage", "과거 저전압"
        else:
            status, label = "ok", "전원 정상"
        return {"raw": hex_str, "status": status, "label": label}
    except Exception:
        return None


def get_iface_ipv4(ifname: str) -> str | None:
    """리눅스 네트워크 인터페이스(예: wlan1)의 현재 IPv4 주소를 조회합니다."""
    if not ifname:
        return None
    try:
        import fcntl

        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        packed = struct.pack("256s", ifname.encode("utf-8")[:15])
        res = fcntl.ioctl(s.fileno(), 0x8915, packed)  # SIOCGIFADDR
        s.close()
        return socket.inet_ntoa(res[20:24])
    except Exception:
        return None


def safe_target_path(raw_path: str) -> str:
    """한글이나 공백, 중괄호가 포함된 쿼리를 안전하게 인코딩합니다."""
    parsed = urlparse(raw_path)
    path = quote(parsed.path or "/", safe="/:@!$&'()*+,;=-._~%")
    if parsed.query:
        query = quote(parsed.query, safe="=&,:@!$'()*+;-._~%\"{}[]")
        return f"{path}?{query}"
    return path


class RelayHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def _check_auth(self) -> bool:
        if not API_KEY:
            return True
        provided = self.headers.get("X-API-Key", "").strip()
        if provided == API_KEY:
            return True
        self._send_json(401, {"ok": False, "error": "Unauthorized (invalid X-API-Key)"})
        return False

    def _handle_health(self) -> None:
        wlan0_ip = get_iface_ipv4("wlan0")
        wlan1_ip = get_iface_ipv4(OUTBOUND_IFACE)
        link = get_controller_link_status(wlan1_ip)
        self._send_json(
            200,
            {
                "ok": True,
                "service": "campink-relay",
                "uptime_sec": round(time.time() - STARTED_AT, 1),
                "cpu_temp_c": get_cpu_temp_c(),
                "power": get_power_status(),
                "controller_link": link,
                "recover_count": _link_state["recover_count"],
                "last_err_detail": _link_state["last_err_detail"],
                "wlan0_ip": wlan0_ip,
                "outbound_iface": OUTBOUND_IFACE,
                "outbound_ip": wlan1_ip,
                "target_base_url": TARGET_BASE_URL,
                "auth_enabled": bool(API_KEY),
            },
        )

    def _handle_ui(self) -> None:
        if not os.path.exists(UI_FILE):
            self._send_json(404, {"ok": False, "error": "ui.html not found"})
            return
        with open(UI_FILE, "rb") as f:
            body = f.read()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _forward(self, method: str) -> None:
        if self.path in ("/ui", "/ui/"):
            self._handle_ui()
            return

        if not self._check_auth():
            return

        if self.path == "/health":
            self._handle_health()
            return

        target = urlparse(TARGET_BASE_URL)
        target_host = target.hostname
        target_port = target.port or (443 if target.scheme == "https" else 80)
        forward_path = safe_target_path(self.path)

        source_ip = get_iface_ipv4(OUTBOUND_IFACE)
        source_address = (source_ip, 0) if source_ip else None

        content_length = int(self.headers.get("Content-Length", "0") or "0")
        body = self.rfile.read(content_length) if content_length > 0 else None

        client_ip = self.client_address[0]
        log(
            f"{client_ip} -> {method} {self.path} "
            f"=> {TARGET_BASE_URL}{forward_path} (via {OUTBOUND_IFACE}:{source_ip or 'auto'})"
        )

        conn = None
        try:
            conn_cls = (
                http.client.HTTPSConnection
                if target.scheme == "https"
                else http.client.HTTPConnection
            )
            conn = conn_cls(
                target_host,
                target_port,
                timeout=REQUEST_TIMEOUT,
                source_address=source_address,
            )
            forward_headers = {"Host": target.netloc}
            if "Content-Type" in self.headers:
                forward_headers["Content-Type"] = self.headers["Content-Type"]

            conn.request(method, forward_path, body=body, headers=forward_headers)
            resp = conn.getresponse()
            resp_body = resp.read()

            self.send_response(resp.status)
            content_type = resp.getheader("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(resp_body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("X-Relayed-Via", f"{OUTBOUND_IFACE}:{source_ip or 'auto'}")
            self.end_headers()
            self.wfile.write(resp_body)
            _link_state["last_ok_at"] = time.time()
            _link_state["last_err_detail"] = ""
        except Exception as e:
            log(f"중계 실패: {e}")
            _link_state["last_err_at"] = time.time()
            _link_state["last_err_detail"] = str(e)
            trigger_wlan1_recover()
            self._send_json(
                502,
                {
                    "ok": False,
                    "error": "Failed to reach controller AP",
                    "detail": str(e),
                    "target": f"{TARGET_BASE_URL}{forward_path}",
                    "outbound_iface": OUTBOUND_IFACE,
                    "outbound_ip": source_ip,
                },
            )
        finally:
            if conn:
                conn.close()

    def do_GET(self) -> None:
        self._forward("GET")

    def do_POST(self) -> None:
        self._forward("POST")

    def do_OPTIONS(self) -> None:
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, X-API-Key")
        self.end_headers()

    def log_message(self, format: str, *args) -> None:
        return


def main() -> None:
    server = ThreadingHTTPServer((LISTEN_HOST, LISTEN_PORT), RelayHandler)
    log(
        f"중계 서버 시작: http://{LISTEN_HOST}:{LISTEN_PORT} "
        f"-> {TARGET_BASE_URL} (outbound: {OUTBOUND_IFACE})"
    )
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log("중계 서버 종료")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
