#!/usr/bin/env python3
"""
CamPink <-> Home Assistant MQTT Discovery 브릿지
- campink-relay (http://127.0.0.1:8080) 와 로컬 Mosquitto (127.0.0.1:1883) 를 연결합니다.
- 캠핑크 컨트롤러의 취침모드 유지를 위해 GET /Request 를 주기적으로 폴링하지 않고,
  (1) 시작 시 1회, (2) 명령 실행 시, (3) '컨트롤러 상태 동기화' 버튼 클릭 시에만 조회합니다.
- /health (라즈베리파이 CPU 온도/전원 상태)는 로컬 정보이므로 60초마다 갱신합니다.
"""

import json
import os
import threading
import time
import urllib.parse
import urllib.request
from datetime import datetime

import paho.mqtt.client as mqtt

RELAY_BASE_URL = os.environ.get("RELAY_BASE_URL", "http://127.0.0.1:8080").rstrip("/")
MQTT_HOST = os.environ.get("MQTT_HOST", "127.0.0.1")
MQTT_PORT = int(os.environ.get("MQTT_PORT", "1883"))
HEALTH_INTERVAL_SEC = int(os.environ.get("HEALTH_INTERVAL_SEC", "60"))
REQUEST_TIMEOUT = float(os.environ.get("REQUEST_TIMEOUT", "6.0"))

BASE_TOPIC = "campink"
DISCOVERY_PREFIX = "homeassistant"

DEVICE_INFO = {
    "identifiers": ["campink_v3_kd020"],
    "name": "떠호네 행보캠 (캠핑크)",
    "manufacturer": "CamPink",
    "model": "V3.0-KD-020",
}

LIGHTS = [
    {"id": "mood", "name": "무드등", "icon": "mdi:ceiling-light-outline", "channel": 1},
    {"id": "main", "name": "메인등", "icon": "mdi:ceiling-light", "channel": 2},
    {"id": "awning", "name": "어닝등", "icon": "mdi:outdoor-lamp", "channel": 4},
]

SWITCHES = [
    {"id": "inv2k", "name": "2K 인버터", "icon": "mdi:battery-charging-high", "division": "LED", "channel": 3, "chanel_str": False, "on_val": 100},
    {"id": "inv", "name": "인버터", "icon": "mdi:flash", "division": "INVERTOR", "channel": 1, "chanel_str": True, "on_val": 1},
    {"id": "frige", "name": "냉장고", "icon": "mdi:fridge-outline", "division": "FRIGE", "channel": 1, "chanel_str": True, "on_val": 1},
    {"id": "pump", "name": "물펌프", "icon": "mdi:water-pump", "division": "PUMP", "channel": 1, "chanel_str": True, "on_val": 1},
    {"id": "cigar", "name": "시거잭", "icon": "mdi:power-socket-de", "division": "CIGAR", "channel": 1, "chanel_str": True, "on_val": 1},
    {"id": "tv", "name": "TV", "icon": "mdi:television", "division": "TV", "channel": 1, "chanel_str": True, "on_val": 1},
]

# 마지막 밝기 기억 (켜기만 눌렀을 때 복원용)
last_brightness = {item["id"]: 100 for item in LIGHTS}
state_lock = threading.Lock()


def log(msg: str) -> None:
    ts = datetime.now().strftime("%H:%M:%S")
    print(f"[BRIDGE {ts}] {msg}", flush=True)


def http_get_json(path: str) -> dict | None:
    url = f"{RELAY_BASE_URL}{path}"
    try:
        req = urllib.request.Request(url, method="GET")
        with urllib.request.urlopen(req, timeout=REQUEST_TIMEOUT) as resp:
            raw = resp.read().decode("utf-8", errors="replace").strip()
            if not raw:
                return {}
            return json.loads(raw)
    except Exception as e:
        log(f"HTTP 오류 ({path}): {e}")
        return None


def send_campink_cmd(payload: dict) -> dict | None:
    q = urllib.parse.quote(json.dumps(payload, ensure_ascii=False, separators=(",", ":")))
    log(f"CMD -> {payload}")
    return http_get_json(f"/json?j={q}")


def publish_json(client: mqtt.Client, topic: str, payload: dict, retain: bool = True) -> None:
    client.publish(topic, json.dumps(payload, ensure_ascii=False), qos=1, retain=retain)


def publish_discovery(client: mqtt.Client) -> None:
    """Home Assistant MQTT Discovery 등록"""
    for item in LIGHTS:
        uid = f"campink_light_{item['id']}"
        cfg = {
            "name": item["name"],
            "unique_id": uid,
            "object_id": uid,
            "icon": item["icon"],
            "schema": "json",
            "state_topic": f"{BASE_TOPIC}/light/{item['id']}/state",
            "command_topic": f"{BASE_TOPIC}/light/{item['id']}/set",
            "brightness": True,
            "brightness_scale": 100,
            "device": DEVICE_INFO,
        }
        publish_json(client, f"{DISCOVERY_PREFIX}/light/{uid}/config", cfg, retain=True)

    for item in SWITCHES:
        uid = f"campink_switch_{item['id']}"
        cfg = {
            "name": item["name"],
            "unique_id": uid,
            "object_id": uid,
            "icon": item["icon"],
            "state_topic": f"{BASE_TOPIC}/switch/{item['id']}/state",
            "command_topic": f"{BASE_TOPIC}/switch/{item['id']}/set",
            "payload_on": "ON",
            "payload_off": "OFF",
            "device": DEVICE_INFO,
        }
        publish_json(client, f"{DISCOVERY_PREFIX}/switch/{uid}/config", cfg, retain=True)

    buttons = [
        ("all_off_sleep", "전체소등 · 취침모드", "mdi:weather-night"),
        ("sync_state", "컨트롤러 상태 동기화", "mdi:refresh"),
        ("sync_time", "컨트롤러 시간 동기화", "mdi:clock-sync"),
    ]
    for bid, name, icon in buttons:
        uid = f"campink_button_{bid}"
        cfg = {
            "name": name,
            "unique_id": uid,
            "object_id": uid,
            "icon": icon,
            "command_topic": f"{BASE_TOPIC}/button/{bid}/press",
            "device": DEVICE_INFO,
        }
        publish_json(client, f"{DISCOVERY_PREFIX}/button/{uid}/config", cfg, retain=True)

    # 라즈베리파이 상태 센서
    temp_cfg = {
        "name": "라즈베리파이 CPU 온도",
        "unique_id": "campink_pi_cpu_temp",
        "object_id": "campink_pi_cpu_temp",
        "device_class": "temperature",
        "unit_of_measurement": "°C",
        "state_topic": f"{BASE_TOPIC}/sensor/cpu_temp",
        "device": DEVICE_INFO,
    }
    publish_json(client, f"{DISCOVERY_PREFIX}/sensor/campink_pi_cpu_temp/config", temp_cfg, retain=True)

    power_cfg = {
        "name": "라즈베리파이 전원 상태",
        "unique_id": "campink_pi_power",
        "object_id": "campink_pi_power",
        "icon": "mdi:lightning-bolt",
        "state_topic": f"{BASE_TOPIC}/sensor/power_status",
        "device": DEVICE_INFO,
    }
    publish_json(client, f"{DISCOVERY_PREFIX}/sensor/campink_pi_power/config", power_cfg, retain=True)

    link_cfg = {
        "name": "컨트롤러 연결 상태",
        "unique_id": "campink_controller_link",
        "object_id": "campink_controller_link",
        "icon": "mdi:wifi-check",
        "state_topic": f"{BASE_TOPIC}/sensor/controller_link",
        "device": DEVICE_INFO,
    }
    publish_json(client, f"{DISCOVERY_PREFIX}/sensor/campink_controller_link/config", link_cfg, retain=True)

    log("HA MQTT Discovery 등록 완료 (조명 3, 장치 6, 버튼 3, 센서 3)")


def apply_controller_state(client: mqtt.Client, data: dict) -> None:
    """캠핑크 /Request JSON 응답을 각 MQTT 상태 토픽에 반영"""
    if not isinstance(data, dict):
        return
    with state_lock:
        for item in LIGHTS:
            ch = item["channel"]
            flag = data.get(f"ledFlag{ch}")
            val = data.get(f"ledValue{ch}")
            if flag is None:
                continue
            is_on = int(flag) != 0
            if val is not None and int(val) > 0:
                last_brightness[item["id"]] = min(100, max(5, int(val)))
            payload = {
                "state": "ON" if is_on else "OFF",
                "brightness": last_brightness[item["id"]] if is_on else 0,
            }
            publish_json(client, f"{BASE_TOPIC}/light/{item['id']}/state", payload, retain=True)

        for item in SWITCHES:
            if item["division"] == "LED":
                flag = data.get(f"ledFlag{item['channel']}")
                if flag is None:
                    continue
                is_on = int(flag) != 0
            else:
                val = data.get(item["division"])
                if val is None:
                    continue
                is_on = int(val) != 0
            client.publish(f"{BASE_TOPIC}/switch/{item['id']}/state", "ON" if is_on else "OFF", qos=1, retain=True)


def sync_controller(client: mqtt.Client) -> None:
    data = http_get_json("/Request")
    if data:
        apply_controller_state(client, data)
        client.publish(f"{BASE_TOPIC}/sensor/controller_link", "정상 연결", qos=0, retain=True)
        log("컨트롤러 상태 동기화 완료")
    else:
        client.publish(
            f"{BASE_TOPIC}/sensor/controller_link",
            "끊김 (502 · wlan1 USB/저전압 의심)",
            qos=0,
            retain=True,
        )


def sync_health(client: mqtt.Client) -> None:
    data = http_get_json("/health")
    if not data:
        return
    temp = data.get("cpu_temp_c")
    if temp is not None:
        client.publish(f"{BASE_TOPIC}/sensor/cpu_temp", str(temp), qos=0, retain=True)
    power = data.get("power") or {}
    label = power.get("label")
    if label:
        client.publish(f"{BASE_TOPIC}/sensor/power_status", str(label), qos=0, retain=True)
    link = data.get("controller_link") or {}
    link_label = link.get("label")
    if link_label:
        client.publish(f"{BASE_TOPIC}/sensor/controller_link", str(link_label), qos=0, retain=True)


def handle_light_cmd(client: mqtt.Client, light_id: str, raw_payload: str) -> None:
    item = next((x for x in LIGHTS if x["id"] == light_id), None)
    if not item:
        return
    try:
        cmd = json.loads(raw_payload)
    except json.JSONDecodeError:
        return

    want_on = str(cmd.get("state", "OFF")).upper() == "ON"
    if "brightness" in cmd and cmd["brightness"] is not None:
        br = int(cmd["brightness"])
        if br > 0:
            last_brightness[light_id] = min(100, max(5, br))
            want_on = True
        else:
            want_on = False

    send_val = last_brightness[light_id] if want_on else 0
    resp = send_campink_cmd({"division": "LED", "Chanel": item["channel"], "Value": send_val})
    if resp is None:
        client.publish(f"{BASE_TOPIC}/sensor/controller_link", "끊김 (502 · wlan1 USB/저전압 의심)", qos=0, retain=True)
    elif f"ledFlag{item['channel']}" in resp:
        apply_controller_state(client, resp)
        client.publish(f"{BASE_TOPIC}/sensor/controller_link", "정상 연결", qos=0, retain=True)
    else:
        publish_json(
            client,
            f"{BASE_TOPIC}/light/{light_id}/state",
            {"state": "ON" if want_on else "OFF", "brightness": send_val},
            retain=True,
        )


def handle_switch_cmd(client: mqtt.Client, switch_id: str, raw_payload: str) -> None:
    item = next((x for x in SWITCHES if x["id"] == switch_id), None)
    if not item:
        return
    want_on = raw_payload.strip().upper() == "ON"
    send_val = item["on_val"] if want_on else 0
    chanel = str(item["channel"]) if item["chanel_str"] else int(item["channel"])
    resp = send_campink_cmd({"division": item["division"], "Chanel": chanel, "Value": send_val})
    if resp is None:
        client.publish(f"{BASE_TOPIC}/sensor/controller_link", "끊김 (502 · wlan1 USB/저전압 의심)", qos=0, retain=True)
    elif item["division"] in resp or f"ledFlag{item['channel']}" in resp:
        apply_controller_state(client, resp)
        client.publish(f"{BASE_TOPIC}/sensor/controller_link", "정상 연결", qos=0, retain=True)
    else:
        client.publish(f"{BASE_TOPIC}/switch/{switch_id}/state", "ON" if want_on else "OFF", qos=1, retain=True)


def handle_button_cmd(client: mqtt.Client, button_id: str) -> None:
    if button_id == "all_off_sleep":
        # 2K 인버터(LED Ch 3) 제외, 조명(Ch 1, 2, 4)만 개별 OFF 후 취침모드 ON
        for item in LIGHTS:
            send_campink_cmd({"division": "LED", "Chanel": item["channel"], "Value": 0})
            publish_json(
                client,
                f"{BASE_TOPIC}/light/{item['id']}/state",
                {"state": "OFF", "brightness": 0},
                retain=True,
            )
            time.sleep(0.06)
        send_campink_cmd({"division": "SLEEP", "Chanel": "1", "Value": 1})
        log("전체소등 · 취침모드 완료")
    elif button_id == "sync_state":
        sync_controller(client)
        sync_health(client)
    elif button_id == "sync_time":
        now = datetime.now()
        days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        formatted = now.strftime(f"%Y:%m:%d:%H:%M:%S:{days[now.weekday()]}")
        send_campink_cmd({"division": "TIME", "NOW_TIME": formatted})
        log(f"시간 동기화 완료: {formatted}")


def on_connect(client: mqtt.Client, userdata, flags, reason_code, properties=None) -> None:
    log(f"MQTT 연결됨 (rc={reason_code})")
    client.subscribe(f"{BASE_TOPIC}/light/+/set", qos=1)
    client.subscribe(f"{BASE_TOPIC}/switch/+/set", qos=1)
    client.subscribe(f"{BASE_TOPIC}/button/+/press", qos=1)
    publish_discovery(client)
    # 시작 시 1회만 컨트롤러 동기화
    threading.Thread(target=sync_controller, args=(client,), daemon=True).start()
    threading.Thread(target=sync_health, args=(client,), daemon=True).start()


def on_message(client: mqtt.Client, userdata, msg: mqtt.MQTTMessage) -> None:
    topic = msg.topic
    payload = msg.payload.decode("utf-8", errors="replace")
    parts = topic.split("/")
    if len(parts) != 4 or parts[0] != BASE_TOPIC:
        return
    kind, obj_id, action = parts[1], parts[2], parts[3]
    if kind == "light" and action == "set":
        threading.Thread(target=handle_light_cmd, args=(client, obj_id, payload), daemon=True).start()
    elif kind == "switch" and action == "set":
        threading.Thread(target=handle_switch_cmd, args=(client, obj_id, payload), daemon=True).start()
    elif kind == "button" and action == "press":
        threading.Thread(target=handle_button_cmd, args=(client, obj_id), daemon=True).start()


def health_loop(client: mqtt.Client) -> None:
    while True:
        time.sleep(HEALTH_INTERVAL_SEC)
        sync_health(client)


def main() -> None:
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="campink-ha-bridge")
    client.on_connect = on_connect
    client.on_message = on_message

    while True:
        try:
            client.connect(MQTT_HOST, MQTT_PORT, keepalive=60)
            break
        except Exception as e:
            log(f"MQTT 연결 대기 중 ({MQTT_HOST}:{MQTT_PORT}): {e}")
            time.sleep(3)

    threading.Thread(target=health_loop, args=(client,), daemon=True).start()
    client.loop_forever()


if __name__ == "__main__":
    main()
