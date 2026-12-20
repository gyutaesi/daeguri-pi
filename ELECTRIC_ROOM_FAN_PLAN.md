# 전기실 환기 팬 자동화 계획 (ESP32 + Home Assistant)

모바일 앱 **서버 · 시스템** 탭에 **전기실 환기 팬** UI(자동 제어 토글 · 수동 ON/OFF · 가동/정지 온도 설정)는 이미 반영되어 있습니다. 내일 ESP32와 Home Assistant만 연결하면 바로 동작합니다.

---

## 1. 앱 ↔ HA ↔ ESP32 엔티티 규격 (앱과 일치)

| 역할 | HA Entity ID | 기본값 / 비고 |
| --- | --- | --- |
| 전기실 온도 센서 | `sensor.electric_room_temperature` (또는 Zigbee 자동 감지) | Zigbee 온습도 센서 |
| 전기실 환기 팬 | `fan.electric_room_fan` | ESPHome에서 생성 |
| 자동 제어 토글 | `input_boolean.electric_room_fan_auto` | `on` |
| 가동 시작 온도 | `input_number.electric_room_fan_start_temp` | `35` (°C, 25~45) |
| 정지 온도 | `input_number.electric_room_fan_stop_temp` | `30` (°C, 20~42) |

---

## 2. 하드웨어 배선 (릴레이 없이 ESP32 활용)

> **주의:** ESP32 GPIO는 3.3V / 소전류(최대 ~12~20mA)만 출력하므로 **일반 2선/3선 팬의 전원선을 GPIO에 직접 연결하면 안 됩니다.**

### 옵션 A: 4핀 PWM 12V 팬 직결 (릴레이·부품 불필요, 추천)
- 12V 팬 **+12V (노랑/빨강)** → 차량 12V 전원 (퓨즈 권장)
- 12V 팬 **GND (검정)** → 차량 12V GND + **ESP32 GND 공통 연결**
- 12V 팬 **PWM (파랑)** → **ESP32 GPIO 25** (아래 ESPHome 설정 기준)
- *참고:* Zero-RPM(0dB) 지원 PWM 팬(예: Arctic P12 PWM 등)을 쓰면 PWM 0%에서 완전 정지합니다.

### 옵션 B: 일반 2선/3선 12V 환풍기 + MOSFET 모듈
- ESP32와 팬 사이에 **N채널 MOSFET 보드(AOD4184 / IRF520 모듈 등)** 1개만 추가
- ESP32 GPIO 25 → MOSFET SIG, ESP32 GND → MOSFET GND
- 차량 12V → 팬(+) → 팬(-) → MOSFET OUT(-) → 차량 GND
- 릴레이와 달리 무소음이며 PWM 속도 조절도 가능합니다.

---

## 3. ESPHome 설정 초안 (`esphome/electric-room-fan.yaml`)

```yaml
esphome:
  name: electric-room-fan
  friendly_name: 전기실 환기 팬

esp32:
  board: esp32dev
  framework:
    type: esp-idf

logger:

api:
  encryption:
    key: !secret api_encryption_key

ota:
  - platform: esphome
    password: !secret ota_password

wifi:
  ssid: !secret wifi_ssid
  password: !secret wifi_password

output:
  - platform: ledc
    pin: GPIO25
    frequency: 25000 Hz
    id: electric_room_fan_pwm

fan:
  - platform: speed
    output: electric_room_fan_pwm
    name: "전기실 환기 팬"
    id: electric_room_fan
```

- 플래싱 후 HA에서 **설정 → 기기 및 서비스 → ESPHome** 추가 시 `fan.electric_room_fan` 엔티티가 생성됩니다. (생성된 ID가 다르면 `fan.electric_room_fan`으로 맞춰 주세요.)

---

## 4. Home Assistant 설정 초안

### 4-1. `ha/ha-config/configuration.yaml`에 헬퍼 추가
```yaml
input_boolean:
  electric_room_fan_auto:
    name: 전기실 팬 자동 제어
    icon: mdi:fan-auto

input_number:
  electric_room_fan_start_temp:
    name: 전기실 팬 가동 시작 온도
    min: 25
    max: 45
    step: 1
    unit_of_measurement: "°C"
    icon: mdi:thermometer-high
  electric_room_fan_stop_temp:
    name: 전기실 팬 정지 온도
    min: 20
    max: 42
    step: 1
    unit_of_measurement: "°C"
    icon: mdi:thermometer-low
```

### 4-2. `ha/ha-config/automations.yaml`에 히스테리시스 자동화 추가
*(실제 Zigbee 전기실 온도 센서 entity_id로 `sensor.electric_room_temperature` 부분만 교체)*

```yaml
- id: electric_room_fan_auto_control
  alias: "전기실 환기 팬 자동 제어"
  mode: single
  trigger:
    - platform: state
      entity_id:
        - sensor.electric_room_temperature
        - input_boolean.electric_room_fan_auto
        - input_number.electric_room_fan_start_temp
        - input_number.electric_room_fan_stop_temp
  condition:
    - condition: state
      entity_id: input_boolean.electric_room_fan_auto
      state: "on"
    - condition: template
      value_template: "{{ states('sensor.electric_room_temperature') | is_number }}"
  action:
    - variables:
        cur: "{{ states('sensor.electric_room_temperature') | float }}"
        start_t: "{{ states('input_number.electric_room_fan_start_temp') | float(35) }}"
        stop_t: "{{ states('input_number.electric_room_fan_stop_temp') | float(30) }}"
    - choose:
        - conditions:
            - condition: template
              value_template: "{{ cur >= start_t and is_state('fan.electric_room_fan', 'off') }}"
          sequence:
            - service: fan.turn_on
              target:
                entity_id: fan.electric_room_fan
              data:
                percentage: 80
        - conditions:
            - condition: template
              value_template: "{{ cur <= stop_t and is_state('fan.electric_room_fan', 'on') }}"
          sequence:
            - service: fan.turn_off
              target:
                entity_id: fan.electric_room_fan
```

---

## 5. 내일 작업 체크리스트
- [ ] 보유 중인 팬 종류 확인 (4핀 PWM vs 2/3선 + MOSFET)
- [ ] ESP32 배선 및 `esphome/electric-room-fan.yaml` 플래싱
- [ ] HA에 ESPHome 기기 등록 및 `fan.electric_room_fan` 수동 ON/OFF 테스트
- [ ] HA `configuration.yaml` / `automations.yaml` 반영 후 재시작
- [ ] 모바일 앱 **서버 · 시스템 → 전기실 환기 팬**에서 시작/정지 온도 변경 및 수동 켜기/끄기 동작 확인
