# 🚐 떠호네 행보캠 — Raspberry Pi 4B IoT 중계 서버 가이드

라즈베리파이 4B의 듀얼 Wi-Fi(`wlan0` + `wlan1`)와 Tailscale을 이용해, 외부(5G/LTE)에서 캠핑카 순정 컨트롤러(`캠핑크 V3.0-KD-020`, `http://192.168.4.1`)를 원격 제어하는 시스템입니다.

## 전체 구조
```text
[스마트폰 (5G/LTE + Tailscale)]
         │  http://<Tailscale-IP>:8080/ui
         ▼
  wlan0 (내장 Wi-Fi ──▶ 캠핑카 LTE 라우터 / 인터넷)
         │
  [relay_server.py + ui.html]  (부팅 시 systemd 자동 실행)
         │
  wlan1 (USB 무선랜카드 ──▶ 캠핑크 V3.0-KD-020 AP, 192.168.4.1)
         │
[캠핑카 메인 컨트롤러]
```

## 파일 구성
- `relay_server.py`: `wlan0` → `wlan1` HTTP 중계 서버 + `/health`(CPU 온도/IP) + `/ui` 서빙
- `ui.html`: `떠호네 행보캠` 전용 모바일 다크모드 웹 대시보드 (페이지 진입 1회 + 동기화 버튼 시 `/Request` 조회)
- `mock_controller.py`: 집에서 캠핑카 없이 테스트하기 위한 가짜 메인 컨트롤러

---

## 1. 캠핑카 투입 전 집에서 미리 해두기 (권장!)

### 1-1. `wlan1`에 실제 컨트롤러 AP 미리 등록해 두기
`controller-ap` 프로필을 미리 추가해 두면, 캠핑카에 라즈베리파이 전원만 꽂아도 `wlan1`이 자동으로 컨트롤러 AP에 붙습니다!

```bash
sudo nmcli connection add type wifi ifname wlan1 \
  con-name campink-controller \
  ssid "캠핑크 V3.0-KD-020" \
  wifi-sec.key-mgmt wpa-psk \
  wifi-sec.psk "<CONTROLLER_WIFI_PASSWORD>" \
  ipv4.never-default yes \
  ipv6.never-default yes \
  connection.autoconnect yes \
  connection.autoconnect-priority 10
```
*(참고: 집 테스트용 `SeohoHappyCamp`는 우선순위가 0이므로, 집에서는 핫스팟에 붙고 캠핑카에 가면 자동으로 `캠핑크 V3.0-KD-020`에 붙습니다!)*

### 1-2. `wlan0`에 캠핑카 LTE 라우터 Wi-Fi 등록하기
```bash
sudo nmcli connection add type wifi ifname wlan0 \
  con-name campervan-router \
  ssid "SeohoHappyCamp" \
  wifi-sec.key-mgmt wpa-psk \
  wifi-sec.psk "<ROUTER_WIFI_PASSWORD>" \
  connection.autoconnect yes \
  connection.autoconnect-priority 10
```

> **참고 (MAC 랜덤화 비활성화 — 이미 적용됨)**
> USB 무선랜카드(`RTL8188FU`)의 인증 타임아웃 방지를 위해 `/etc/NetworkManager/conf.d/99-disable-mac-rand.conf`에 `wifi.scan-rand-mac-address=no`가 유지되어야 합니다.

---

## 2. 부팅 시 자동 실행 등록 (`systemd`) — 캠핑카 필수 설정!

캠핑카에서 라즈베리파이 전원만 켜면 SSH로 접속하지 않아도 `relay_server.py`가 알아서 실행되고, 혹시 멈춰도 3초 뒤 자동 재시작됩니다.

### 2-1. 환경 설정 파일 생성 (라즈베리파이 SSH)
실제 캠핑카용(`http://192.168.4.1`)으로 기본값을 저장합니다:
```bash
cat << 'EOF' > ~/campink-pi/relay.env
LISTEN_HOST=0.0.0.0
LISTEN_PORT=8080
TARGET_BASE_URL=http://192.168.4.1
OUTBOUND_IFACE=wlan1
REQUEST_TIMEOUT=5.0
EOF
```

### 2-2. systemd 서비스 등록 및 시작
```bash
sudo tee /etc/systemd/system/campink-relay.service << 'EOF'
[Unit]
Description=CamPink IoT Relay Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=daeguri
WorkingDirectory=/home/daeguri/campink-pi
EnvironmentFile=/home/daeguri/campink-pi/relay.env
ExecStart=/usr/bin/python3 /home/daeguri/campink-pi/relay_server.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now campink-relay
sudo systemctl status campink-relay --no-pager
```

> **집 테스트 모드 ↔ 캠핑카 실전 모드 전환법**
> - `nano ~/campink-pi/relay.env`에서 `TARGET_BASE_URL`만 바꾸고:
>   - 집 테스트: `TARGET_BASE_URL=http://10.240.202.xxx:8081`
>   - 캠핑카 실전: `TARGET_BASE_URL=http://192.168.4.1`
> - 저장 후 `sudo systemctl restart campink-relay` 실행하면 즉시 반영!

---

## 3. 캠핑카 현장 체크리스트

1. 라즈베리파이 전원 연결 (5V 3A 이상 어댑터 권장, USB 무선랜카드는 검은색 USB 2.0 포트 권장)
2. 1~2분 대기 후 스마트폰에서 **Tailscale 켜기** → 브라우저로 `http://<Tailscale-IP>:8080/ui` 접속
3. 상단 상태바 확인:
   - `wlan0`: 캠핑카 라우터 IP (예: `192.168.x.x`)
   - `wlan1`: 컨트롤러 AP IP (예: `192.168.4.2`)
   - 초록불 **`컨트롤러 연결됨`** 표시되면 완료!
4. 브라우저 메뉴에서 **"홈 화면에 추가"** 해두면 앱처럼 사용 가능!

---

## 4. 문제 생겼을 때 10초 진단 명령어 (SSH)

```bash
# 1) 두 Wi-Fi 연결 상태 및 라우팅 확인 (default는 wlan0에만 있어야 정상!)
nmcli device status && echo "---" && ip -4 route

# 2) 중계 서버 실행 상태 & 실시간 로그 확인
sudo systemctl status campink-relay --no-pager
journalctl -u campink-relay -n 30 --no-pager

# 3) 컨트롤러 AP(192.168.4.1) 직접 응답 테스트
curl --interface wlan1 -m 3 http://192.168.4.1/Request

# 4) 라즈베리파이 CPU 온도 확인
vcgencmd measure_temp
```

---

## 5. 집에서 테스트할 때 참고 (Mac + 핫스팟)

1. Mac Wi-Fi를 `SeohoHappyCamp`에 연결 후 가짜 컨트롤러 실행:
   ```bash
   ifconfig | grep "inet 10.240.202"
   cd /Users/gyutae/workspace/campink-pi && MOCK_HOST=0.0.0.0 MOCK_PORT=8081 python3 mock_controller.py
   ```
2. 파일 업데이트 시 라즈베리파이로 복사:
   ```bash
   scp /Users/gyutae/workspace/campink-pi/relay_server.py /Users/gyutae/workspace/campink-pi/ui.html daeguri@daeguri.local:~/campink-pi/
   ```
