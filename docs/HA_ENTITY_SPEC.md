# 의뢰인 차량용 표준 Home Assistant 엔티티 ID 명세

앱의 기본 엔티티 ID는 데구리(캠핑크 표준) 구성을 따릅니다.
차량의 HA 엔티티 ID가 다른 경우 앱의 **연결 설정 → 기능 · 엔티티 → 엔티티 ID 오버라이드** 또는 프로비저닝 JSON의 `entityOverrides`에서 개별 재정의할 수 있습니다.
특정 하드웨어가 없는 경우 **기능 토글**을 끄거나, 해당 오버라이드를 빈 문자열(`""`)로 비우면 크래시 없이 깔끔하게 숨김 처리됩니다.

---

## 1. 캠핑크 컨트롤러 (`features.campinkController`)

| Override Key | 기본 Entity ID | 도메인/타입 | 설명 |
|---|---|---|---|
| `controllerStatus` | `sensor.kaempingka_ddeohone_haengbokaem_kaempingkeu_keonteurolreo_yeongyeol_sangtae` | `sensor` | 컨트롤러 연결 상태 |
| `controllerSyncButton` | `button.kaempingka_ddeohone_haengbokaem_kaempingkeu_keonteurolreo_sangtae_donggihwa` | `button` | 컨트롤러 상태 동기화 버튼 (홈·전원 상세·당겨서 새로고침) |
| `lightMain` | `light.kaempingka_ddeohone_haengbokaem_kaempingkeu_meindeung` | `light` | 메인등 (밝기 조절 지원) |
| `lightMood` | `light.kaempingka_ddeohone_haengbokaem_kaempingkeu_mudeudeung` | `light` | 무드등 (밝기 조절 지원) |
| `lightAwning` | `light.kaempingka_ddeohone_haengbokaem_kaempingkeu_eoningdeung` | `light` | 어닝등 (밝기 조절 지원) |
| `switchFridge` | `switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_naengjanggo` | `switch` | 냉장고 |
| `switchWaterPump` | `switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_mulpeompeu` | `switch` | 물펌프 |
| `switchInverter` | `switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_inbeoteo` | `switch` | 기본 인버터 |
| `switchInverter2k` | `switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_2k_inbeoteo` | `switch` | 2K 인버터 (존재 시 에어컨 인터락 적용) |
| `switchCigarJack` | `switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_sigeojaeg` | `switch` | 시거잭 |
| `switchTv` | `switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_tv` | `switch` | TV |

---

## 2. 배터리 · BMS (`features.bms`, `features.bmsPackCount`: `0 | 1 | 2`)

총 배터리 용량은 `vehicle.batteryCapacityAh`(기본 `1200`)로 차량별로 설정합니다.

| Override Key | 기본 Entity ID | 설명 |
|---|---|---|
| `batteryTotal` | `sensor.dabat_total_battery` | 총 배터리 잔량 (`%`) |
| `powerTotal` | `sensor.dabat_total_power` | 순 전력 (`W`, `+` 충전 / `-` 방전) |
| `currentTotal` | `sensor.dabat_total_current` | 순 전류 (`A`, `+` 충전 / `-` 방전) |
| `batteryPack1` | `sensor.dl_02020224032507019_battery` | 팩 #1 잔량 (`%`) |
| `batteryPack1Voltage` | `sensor.dl_02020224032507019_voltage` | 팩 #1 전압 (`V`) |
| `batteryPack1DeltaCell` | `sensor.dl_02020224032507019_delta_cell_voltage` | 팩 #1 셀 편차 (`V`) |
| `batteryPack1Temp` | `sensor.dl_02020224032507019_temperature` | 팩 #1 온도 (`°C`) |
| `batteryPack1Charging` | `binary_sensor.dl_02020224032507019_charging` | 팩 #1 충전 중 여부 |
| `batteryPack2` | `sensor.dl_02020224032507022_battery` | 팩 #2 잔량 (`%`, `bmsPackCount: 2`일 때만 사용) |
| `batteryPack2Voltage` | `sensor.dl_02020224032507022_voltage` | 팩 #2 전압 (`V`) |
| `batteryPack2DeltaCell` | `sensor.dl_02020224032507022_delta_cell_voltage` | 팩 #2 셀 편차 (`V`) |
| `batteryPack2Temp` | `sensor.dl_02020224032507022_temperature` | 팩 #2 온도 (`°C`) |
| `batteryPack2Charging` | `binary_sensor.dl_02020224032507022_charging` | 팩 #2 충전 중 여부 |
| `refreshBmsScript` | `script.refresh_bms_packs` | BMS 새로고침 스크립트 (없으면 상태 재조회로 대체) |

---

## 3. 에바스페커 D2 CAN 모니터 (`features.d2Can`)

`d2Can: false`로 설정하면 CAN 모니터와 동파 방지 카드를 숨깁니다. `d2FallbackSwitch`를 지정하면 단순 On/Off 폴백 스위치 카드를 표시합니다.

| Override Key | 기본 Entity ID | 설명 |
|---|---|---|
| `d2Connected` | `binary_sensor.kaempingka_espar_d2_monitor_heater_connected` | CAN 연결 상태 |
| `d2Heating` | `binary_sensor.kaempingka_espar_d2_monitor_heater_heating` | 난방 가동 상태 |
| `d2State` | `sensor.kaempingka_espar_d2_monitor_heater_state` | 히터 상태 텍스트 |
| `d2Fault` | `sensor.kaempingka_espar_d2_monitor_heater_fault` | 고장 코드 |
| `d2Command` | `sensor.kaempingka_espar_d2_monitor_controller_command` | 컨트롤러 명령 텍스트 |
| `d2RoomTemp` | `sensor.kaempingka_espar_d2_monitor_room_temperature` | 히터 실내 온도 (`°C`) |
| `d2TargetTemp` | `sensor.kaempingka_espar_d2_monitor_target_temperature` | 목표 온도 (`°C`) |
| `d2HeaterTemp` | `sensor.kaempingka_espar_d2_monitor_heater_temperature` | 히터/컨트롤러 온도 (`°C`) |
| `d2StatusLed` | `light.kaempingka_espar_d2_monitor_status_led` | 모니터 상태 LED |
| `d2SafeToggleScript` | `script.d2_heater_safe_toggle` | 5분 보호 잠금 포함 안전 토글 스크립트 |
| `d2FallbackSwitch` | *(기본 비어 있음)* | CAN 미사용 시 폴백 `switch.*` 엔티티 |
| `d2LockTimer` | `timer.d2_heater_lock` | 5분 보호 잠금 타이머 |
| `d2BotBattery` | `sensor.kaempingka_hiteo_battery` | 스위치봇 배터리 (`%`) |
| `d2FreezeGuard` | `input_boolean.d2_freeze_guard` | 동파 방지 자동화 토글 |
| `d2FreezeStartTemp` | `input_number.d2_freeze_start_temp` | 동파 방지 시작 온도 (`°C`) |
| `d2FreezeStopTemp` | `input_number.d2_freeze_stop_temp` | 동파 방지 정지 온도 (`°C`) |
| `d2FreezeMinBattery` | `input_number.d2_freeze_min_battery` | 동파 방지 최소 배터리 (`%`) |

---

## 4. 에어컨 (`features.aircon`)

| Override Key | 기본 Entity ID | 설명 |
|---|---|---|
| `climateAc` | `climate.eeokeon` | 에어컨 `climate.*` 엔티티 (`off`/`cool`/`fan_only`/`dry`) |

> `campinkController`가 켜져 있고 `switchInverter2k` 엔티티가 HA에 실제로 존재할 때만 2K 인버터 인터락을 적용합니다.

---

## 5. CCTV · 방범 (`features.cctv`)

`cctv: false`로 설정하면 CCTV 라이브/클립/방범 카드를 숨깁니다. `co`·`outrigger`까지 모두 꺼져 있으면 **보안 · 안전** 메뉴 자체를 숨깁니다.

| Override Key | 기본 Entity ID | 설명 |
|---|---|---|
| `cameraLive` | `camera.kaempingka_live_view` | 라이브 뷰 카메라 (HLS + camera_proxy 폴백) |
| `cameraPower` | `switch.kaempingka` | 카메라 전원/프라이버시 스위치 |
| `cctvGuardMode` | `input_boolean.cctv_guard_mode` | 방범 모드 토글 |
| `cctvClipScript` | `script.cctv_person_clip_and_notify` | 인물 클립 저장/알림 스크립트 |

---

## 6. Zigbee 센서 (`features.zigbeeSensors.*`)

| 토글 키 | Override Key | 기본 Entity ID | 설명 |
|---|---|---|---|
| `livingTemp` | `livingTemp` / `livingHumidity` / `livingBattery` | `sensor.0xa4c138f838529f5d_*` | 거실 온습도·배터리 |
| `bunkerTemp` | `bunkerTemp` / `bunkerHumidity` / `bunkerBattery` | `sensor.0xa4c13846133920c5_*` | 벙커 온습도·배터리 |
| `electricRoom` | `electricRoomTemp` / `electricRoomHumidity` / `electricRoomBattery` | `sensor.electric_room_*` | 전기실 온습도·배터리 (미지정 시 자동 탐색) |
| `electricRoomFan` | `electricRoomFan` / `electricRoomFanAuto` / `electricRoomFanStartTemp` / `electricRoomFanStopTemp` | `fan.electric_room_fan`, `input_*` | 전기실 환기 팬 및 자동 제어 |
| `outrigger` | `doorContact` / `outriggerBattery` | `binary_sensor.0xa4c1380b70e17d22_contact`, `sensor.*_battery` | 아웃트리거 접점 (`on` = 펼쳐짐) |
| `co` | `coAlarm` / `coPpm` / `coBattery` | `binary_sensor.0xa4c1381bf345ffff_carbon_monoxide`, `sensor.*` | CO 일산화탄소 경보·농도 |

---

## 7. 시스템 · 위치 · 날씨 · 푸시

| Override Key | 기본 Entity ID | 설명 |
|---|---|---|
| `piCpuTemp` | `sensor.kaempingka_ddeohone_haengbokaem_kaempingkeu_rajeuberipai_cpu_ondo` | 호스트 CPU 온도 |
| `piPowerStatus` | `sensor.kaempingka_ddeohone_haengbokaem_kaempingkeu_rajeuberipai_jeonweon_sangtae` | 호스트 전원 상태 |
| `wifiSignal` | `sensor.kaempingka_signal_level` | Wi-Fi 신호 세기 (`dBm`) |
| `locationName` | `input_text.campink_location_name` | 현재 캠핑카 위치 텍스트 |
| `weatherDefault` | `weather.met_no_37_1995_126_8313` | 날씨 엔티티 (없으면 첫 번째 `weather.*` 자동 사용) |
| `sunNextRising` / `sunNextSetting` | `sensor.sun_next_rising` / `sensor.sun_next_setting` | 일출 / 일몰 시각 |
| `pushTokenTarget` | `input_text.daeguri_push_token` | Expo Push Token 저장 대상 (엔티티가 있을 때만 동기화) |
