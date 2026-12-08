# 🚐 떠호네 행보캠 — Home Assistant + Zigbee + CAN 통합 구축 기록 & TODO

> **최종 업데이트**: 2026-11-30  
> **핵심 원칙**: 기존 라즈베리파이 OS(듀얼 Wi-Fi `wlan0`/`wlan1` + `campink-relay` + Tailscale)는 **100% 유지**하고, 그 위에 **Docker Compose**로 `Mosquitto + Home Assistant + campink-bridge (+ Zigbee2MQTT 대기)`를 구성했습니다.

---

## 1. 시스템 환경 요약 (`daeguri@100.71.29.1`)
- **보드 / OS**: Raspberry Pi 4B (4GB RAM) / Debian 13 (trixie) `aarch64`
- **저장공간**: 16GB SD카드 (Docker 로그 `10m × 3` 제한 + HA `recorder` 5일 보관 / 30초 일괄 저장 최적화)
- **SSH 접속**: Mac → `ssh daeguri@100.71.29.1` (키 인증 완료)
- **네트워크**:
  - `wlan0`: 캠핑카 LTE 라우터 (`campervan-router` 2.4GHz 활성 / `campervan-router-5g` 5GHz 우선순위 20 대기) — 절전 OFF(`powersave=2`), 무한 재연결(`autoconnect-retries=0`), 5분 간격 인터넷 자가복구 워치독(`wlan0-watchdog.timer`) 적용
  - `wlan1`: USB 무선랜카드(`RTL8188FTV`) → `캠핑크 V3.0-KD-020` (`192.168.4.1`) — 절전 OFF(`powersave=2`), 무한 재연결(`autoconnect-retries=0`), 자동 DNS 무시(`ignore-auto-dns=yes`), `502` 오류 시 자동 재연결 적용
  - **영구 로그**: `/var/log/journal` 최대 50MB 제한으로 영구 저장 활성화

---

## 2. 지금까지 완료한 작업 ✅

### ① 인프라 & 캠핑크 컨트롤러 연동
- [x] **Docker & Docker Compose 설치** + `~/campink-ha/` 스택 배포 (`mosquitto`, `homeassistant`, `campink-bridge`, `zigbee2mqtt` 프로필 대기)
- [x] **`campink-bridge` (MQTT Discovery)**: 조명 3종(디밍 포함), 기기 6종, 버튼 3종, Pi CPU 온도·전원·컨트롤러 연결 상태 총 15개 엔티티 자동 등록
- [x] **`campink-autosync.js`**: 대시보드 페이지를 보고 있는 동안(foreground)에만 진입 1회 + 30초 간격 자동 동기화 (컨트롤러 취침모드 보호)
- [x] **`wlan1` 끊김(502) 자가복구 + 원인 진단**: `relay_server.py` 자동 `nmcli` 재연결 + 통신 끊김 시 대시보드 최상단 빨간 경고 배너 표시

### ② 외부 기기 연동 (CCTV · 스위치봇 · 에어컨 · 날씨 · 배터리 BMS)
- [x] **TP-Link Tapo C310 CCTV**: 실시간 라이브 뷰 + 전원/동작감지/사람감지/LED/변조감지/신호강도
- [x] **라즈베리파이 내장 블루투스(`hci0`) 활성화**: `/run/dbus`, `NET_ADMIN`, `NET_RAW` + `rfkill unblock bluetooth`
- [x] **SwitchBot Bot (`switch.kaempingka_hiteo`) — 에바스페커 D2 히터 안전 제어**: 5분 보호 잠금 타이머(`timer.d2_heater_lock`) + 확인 팝업 + 수동 상태 보정(`script.d2_heater_sync_only`)
- [x] **SwitchBot Cloud — 캠핑카 에어컨 (`climate.eeokeon`)** 연동 완료
- [x] **날씨 · 일출/일몰 + 폴드8 GPS 수동 갱신**: 기본 위치 경기도 화성시(`37.1995, 126.8313`) + `Met.no` 5일 예보 + `script.update_location_from_fold8`
- [x] **`daBat600` 인산철 배터리 BMS (`bms_ble`, 600Ah × 2 = 총 1,200Ah)**:
  - Daly BMS 2팩(`DL-02020224032507019`, `DL-02020224032507022`) 각 25개 센서 등록
  - 충돌 방지: `keep_alive: False` + `coordinator.py` `_BLE_LOCK` 직렬화 + 조회 주기 **10분(`600초`)**으로 최적화
  - *(참고: 적산계 70% 시점 리셋 이력으로 현재 HA BMS 잔량이 실제 잔량 기준 — 다음 100% 만충 시 적산계 리셋으로 동기화)*

### ③ 커스텀 테마 · 최종 원뎁스 대시보드 · 푸시 알림
- [x] **`Campink Dark` 테마** + **Mushroom / Card-Mod** 적용
- [x] **최종 원뎁스 대시보드 (`떠호네 행보캠`, `dashboards/campink.yaml`)**:
  - **1단 (차량 상태 칩)**: `배터리(탭=2팩 상세 & 순차 새로고침)` · `날씨(탭=지역·일출/일몰·폴드8 위치변경·5일 예보)` · `실내 온도/습도` · `아웃트리거` · `CO` *(임시 더미 칩 포함)*
  - **2단 (조명)**: `무드등 | 메인등 | 어닝등` (1줄 3열 + 켜진 조명만 슬라이더)
  - **3단 (전력·편의 기기 3×2)**: `2K 인버터 · 인버터 · 냉장고 / 물펌프 · 시거잭 · TV`
  - **4단 (냉난방·보안 1줄 3열)**: `에어컨 | D2 히터 | CCTV` *(각각 탭하면 전용 제어 패널 아래로 펼침)*
  - **5단 (최하단 관리자용)**: `Pi 온도 · Pi 전원 · 동기화`
- [x] **폴드8 푸시 알림 자동화 (`automations.yaml`)**:
  - 라즈베리파이 CPU **`70℃` 이상 3분 지속** 시 과열 알림
  - 캠핑크 컨트롤러 **`2분 이상 통신 끊김`** 시 원인 알림

### ④ 알리익스프레스 추가 부품 장바구니 준비 완료
- [x] **`WeAct CAN485 V1.0 (ESP32 CAN485 FPC)`**: D2 히터 CAN 제어 + `daBat600` 블루투스 프록시 겸용 (`5~36V` 직결, 나사 터미널 — 납땜 불필요)
- [x] **`PL605 블루 포지탭 (14~18AWG)`** + **`PTA2022R 레드 포지탭 (20~22AWG)`**: D2 히터 본체 전원선/CAN선 무절단 분기용
- [x] **`M8 링터미널 SAE 퓨즈 케이블 (16AWG)`**: 전기함 M8 버스바 → 와고 5구 → 스텝다운 모듈용
- [x] **`방수 12V→9V 3A 스텝다운 모듈`** + **`18AWG 링단자 인라인 퓨즈 케이블 (6.5mm)`**: Tapo C310 CCTV를 캠핑크 보드 12V 상시전원으로 직결용

---

## 3. 앞으로 할 일 (TODO) 📋

### A. 캠핑카 현장 배선 & 전원 작업 (부품 도착 후)
- [ ] **라즈베리파이 상시전원 보강 (전기실 M8 버스바)**:
  - `M8 버스바(+/-)` → `M8 링단자 퓨즈 케이블(16AWG)` → `와고 5구` → `12V→5.1V 스텝다운 모듈` → 라즈베리파이 *(5V 선은 최대한 짧게, 퓨즈는 추후 5A로 교체 권장)*
  - 작업 후 `vcgencmd get_throttled` → `0x0` 확인
- [x] **Tapo C310 CCTV 상시 12V 직결 개조 (2K 인버터 의존 제거)**:
  - `캠핑크 V3.0 보드 왼쪽 위(+)/아래(-) 십자 나사` → `18AWG 링단자 퓨즈 케이블` → `12V→9V 3A 방수 스텝다운` → Tapo 어댑터 선 연결 완료
  - 대시보드(1번/2번 탭) CCTV 카드의 `2K 인버터 OFF` 의존 제거 완료
- [ ] **배터리 100% 만충 캘리브레이션** *(주행충전 수리 또는 한전 충전 시)*:
  - 100% 완충 도달 시 Daly BMS 자동 리셋 + 적산계 수동 `100%` 리셋으로 수치 일치
- [ ] *(선택)* 캠핑카 LTE 라우터 5GHz 채널을 일반 채널(36~48번)로 고정 → `wlan0` 5GHz 자동 전환 확인

### B. 지그비 동글 장착 & Zigbee2MQTT 활성화
- [x] **지그비 동글 장착**: Sonoff Zigbee 3.0 USB Dongle Plus V2 (ZBDongle-E, `ember`) USB 2.0 포트 연결 완료
- [x] `ls -la /dev/serial/by-id/` 확인 → `zigbee2mqtt/configuration.yaml` 및 `docker-compose.yml` 반영 후 `zigbee2mqtt` 컨테이너 실행 (`online` 확인)
- [x] `http://100.71.29.1:8081`에서 지그비 모듈 페어링 완료 (`거실 온도`, `벙커 온도`, `아웃트리거`, `일산화탄소 센서`)
- [x] 대시보드 임시 더미 칩을 **실제 지그비 센서**로 교체 + 경고 배너·푸시 알림 연동:
  - 거실·벙커 온습도 / 아웃트리거 자석 센서(펼쳐짐 시 빨간 배너 & 폴드8 푸시) / CO 센서(감지·30ppm 초과 시 긴급 배너 & 폴드8 푸시) / 지그비 배터리 부족 알림
- [ ] *(여름 대비 선택)* 전기실 12V 배기팬에 **지그비 12V 릴레이** 병렬 연결 → `Pi ≥ 65℃` 또는 `전기실 ≥ 40℃` 시 자동 환기 + Pi **알루미늄 방열 케이스** 장착

### C. 에바스페커 D2 히터 CAN 제어 + ESP32 Bluetooth Proxy
- [ ] **`WeAct CAN485 (FPC)`** PC USB-C로 ESPHome 플래싱 (`espar-airtronic-esphome` + `bluetooth_proxy` 통합)
  - ⚠️ 디젤 모델(D2/D2L) 미검증이므로 처음엔 수신 전용(`Listen`)으로 패킷 확인 먼저 진행
- [ ] 히터 본체 배선에 포지탭 연결: 굵은 빨강/갈색(`PL605 블루` + `16AWG` + `10A 퓨즈` → `VIN/GND`), 얇은 `CAN-H/L`(`PTA2022R 레드` + `22AWG` → `CAN H/L`), 종단 저항 스위치 `K3` 설정 확인
- [ ] HA에 네이티브 `climate` 히터 연동 + `daBat600` 블루투스 프록시 연결 안정성 99% 확인

### D. 선택 업그레이드
- [ ] **AccuWeather 전환** (무료 API 키 발급 시 `Met.no` 대신 교체)
- [ ] **EPEVER MPPT 태양광 발전량 HA 연동** (USB-RS485 케이블로 실시간 발전량 W / 오늘 kWh 추가)

---

## 4. 로컬 백업 파일 (`/Users/gyutae/workspace/campink-pi/`)
- [relay_server.py](file:///Users/gyutae/workspace/campink-pi/relay_server.py) · [ui.html](file:///Users/gyutae/workspace/campink-pi/ui.html)
- [ha/docker-compose.yml](file:///Users/gyutae/workspace/campink-pi/ha/docker-compose.yml) · [ha/campink-bridge/bridge.py](file:///Users/gyutae/workspace/campink-pi/ha/campink-bridge/bridge.py)
- [ha/ha-config/configuration.yaml](file:///Users/gyutae/workspace/campink-pi/ha/ha-config/configuration.yaml) · [scripts.yaml](file:///Users/gyutae/workspace/campink-pi/ha/ha-config/scripts.yaml) · [automations.yaml](file:///Users/gyutae/workspace/campink-pi/ha/ha-config/automations.yaml)
- [ha/ha-config/themes/campink_dark.yaml](file:///Users/gyutae/workspace/campink-pi/ha/ha-config/themes/campink_dark.yaml) · [ha/ha-config/dashboards/campink.yaml](file:///Users/gyutae/workspace/campink-pi/ha/ha-config/dashboards/campink.yaml)
- [ha/ha-config/www/campink-autosync.js](file:///Users/gyutae/workspace/campink-pi/ha/ha-config/www/campink-autosync.js)
