#!/usr/bin/env python3
"""
CamPink Main V3.0 (캠핑크 V3.0-KD-020) 가짜(Mock) 메인 컨트롤러 서버
실제 컨트롤러의 GET /Request 응답 포맷(ledFlag1..9, ledValue1..9, INVERTOR, FRIGE, PUMP, CIGAR, TV)을
그대로 재현하여 CYD 패널 및 라즈베리파이 웹 UI와 100% 동일하게 테스트할 수 있습니다.
"""

import json
import os
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

HOST = os.environ.get("MOCK_HOST", "0.0.0.0")
PORT = int(os.environ.get("MOCK_PORT", "8081"))

STATE = {
    "leds": {
        str(i): {"flag": 0, "value": 100, "name": f"LED {i}"}
        for i in range(1, 10)
    },
    "INVERTOR": 0,
    "FRIGE": 0,
    "PUMP": 0,
    "CIGAR": 0,
    "TV": 0,
    "SLEEP": 0,
    "QR_OK": 0,
    "NOW_TIME": datetime.now().strftime("%Y:%m:%d:%H:%M:%S:%a"),
}


def build_request_payload() -> dict:
    """실제 캠핑크 컨트롤러의 GET /Request JSON 포맷 생성"""
    payload = {
        "INVERTOR": STATE["INVERTOR"],
        "FRIGE": STATE["FRIGE"],
        "PUMP": STATE["PUMP"],
        "CIGAR": STATE["CIGAR"],
        "TV": STATE["TV"],
        "SLEEP": STATE["SLEEP"],
        "NOW_TIME": STATE["NOW_TIME"],
    }
    for i in range(1, 10):
        led = STATE["leds"][str(i)]
        payload[f"ledFlag{i}"] = led["flag"]
        payload[f"ledValue{i}"] = led["value"] if led["flag"] else 0
    return payload


def log(msg: str) -> None:
    ts = datetime.now().strftime("%H:%M:%S")
    print(f"[MOCK {ts}] {msg}", flush=True)


class MockControllerHandler(BaseHTTPRequestHandler):
    def _send_json(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        client_ip = self.client_address[0]

        if path in ("/", "/root", "/Request"):
            if path != "/Request":
                log(f"GET {path} from {client_ip}")
            self._send_json(200, build_request_payload())
            return

        if path == "/json":
            qs = parse_qs(parsed.query, keep_blank_values=True)
            raw_j = qs.get("j", [""])[0]
            if not raw_j:
                self._send_json(400, {"ok": False, "error": "Missing query parameter 'j'"})
                return

            try:
                cmd = json.loads(unquote(raw_j))
            except json.JSONDecodeError as e:
                log(f"GET /json 잘못된 JSON from {client_ip}: {raw_j}")
                self._send_json(400, {"ok": False, "error": f"Invalid JSON: {e}", "raw": raw_j})
                return

            division = str(cmd.get("division", ""))
            log(f"CMD from {client_ip} -> {cmd}")

            if division in ("root", "Request"):
                self._send_json(200, build_request_payload())
                return

            if division == "LED":
                ch = str(cmd.get("Chanel", "1"))
                val = int(cmd.get("Value", 0))
                if ch in STATE["leds"]:
                    if val > 0:
                        STATE["leds"][ch]["flag"] = 1
                        STATE["leds"][ch]["value"] = min(100, val)
                    else:
                        STATE["leds"][ch]["flag"] = 0
            elif division == "LED_ALL":
                val = int(cmd.get("Value", 0))
                for ch in STATE["leds"]:
                    STATE["leds"][ch]["flag"] = 1 if val else 0
                    if val:
                        STATE["leds"][ch]["value"] = 100
            elif division == "LED_NAME":
                ch = str(cmd.get("Chanel", "1"))
                name = str(cmd.get("LED_NAME", f"LED {ch}"))
                if ch in STATE["leds"]:
                    STATE["leds"][ch]["name"] = name
            elif division in ("INVERTOR", "FRIGE", "PUMP", "CIGAR", "TV", "SLEEP", "QR_OK"):
                STATE[division] = 1 if int(cmd.get("Value", 0)) else 0
            elif division == "TIME":
                STATE["NOW_TIME"] = str(cmd.get("NOW_TIME", STATE["NOW_TIME"]))

            self._send_json(200, build_request_payload())
            return

        log(f"404 GET {self.path} from {client_ip}")
        self._send_json(404, {"ok": False, "error": "Not Found", "path": path})

    def log_message(self, format: str, *args) -> None:
        return


def main() -> None:
    server = ThreadingHTTPServer((HOST, PORT), MockControllerHandler)
    log(f"가짜 메인 컨트롤러 시작 (실제 /Request 포맷): http://{HOST}:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log("가짜 메인 컨트롤러 종료")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
