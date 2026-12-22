# 범용 캠핑카 앱 설정 및 QR/JSON 프로비저닝 가이드

이 앱은 **단일 APK(공용 빌드)**로 Home Assistant(HA) 기반의 여러 캠핑카에서 사용할 수 있도록 설계되었습니다.
민감한 토큰이나 차량별 주소가 앱 코드에 하드코딩되지 않으며, 설치 후 **1대의 차량 설정**을 QR 코드·JSON 붙여넣기·수동 입력으로 연결합니다.

---

## 1. 보안 저장 구조

- **민감 정보 (`expo-secure-store`, 웹은 `localStorage` fallback)**
  - Home Assistant Long-Lived Access Token (`token`)
  - Cloudflare Access `CF-Access-Client-Id` / `CF-Access-Client-Secret`
- **일반 설정 (`AsyncStorage`, 웹은 `localStorage`)**
  - 차량 이름, 번호판, 배터리 용량(Ah)
  - Home Assistant URL 및 보조 URL(Tailscale/LAN)
  - 차량 이미지 설정 (기본 4계절 / HA `/local/...` / 갤러리 로컬 사진)
  - 옵션 기능 토글 및 엔티티 ID 오버라이드

> **Cloudflare Access 헤더 규칙**  
> `CF-Access-Client-Id`와 `CF-Access-Client-Secret`이 **모두** 입력된 경우에만 HA REST API, WebSocket, CCTV 스트림·스냅샷·녹화 클립(`.mp4`/`.jpg`), HA 호스팅 차량 이미지(`/local/...`), 안드로이드 위젯 요청 전체에 헤더를 자동 첨부합니다. 비워두면 일반 HA 연결로 동작합니다.

---

## 2. 기존 데구리 앱 하위 호환

- 기존 v1.0.x 앱이 설치된 기기에서 업데이트하면 저장된 연결 정보(`daeguri_ha_settings_v1`)와 차량 이름/번호판(`daeguri_app_prefs_v1`)을 자동으로 새 단일 설정 구조로 **마이그레이션**합니다.
- 마이그레이션 시 민감 토큰은 `expo-secure-store`로 옮겨지며, 기존 평문 저장 키의 토큰 필드는 즉시 비워집니다.
- 완전 신규 설치(저장된 설정 및 환경변수 없음)에서는 **온보딩 화면**(QR 스캔 / JSON 붙여넣기 / 수동 입력 / 데모 둘러보기)이 표시됩니다.
- 빌드 시 선택적으로 비민감 기본값(`EXPO_PUBLIC_DEFAULT_HA_URL`, `EXPO_PUBLIC_DEFAULT_VEHICLE_NAME`, `EXPO_PUBLIC_DEFAULT_LICENSE_PLATE`, `EXPO_PUBLIC_DEFAULT_BATTERY_CAPACITY_AH`, `EXPO_PUBLIC_DEFAULT_VEHICLE_IMAGE_PATH`)을 주입할 수 있습니다. **절대 토큰이나 시크릿을 `EXPO_PUBLIC_*`나 Git에 넣지 마세요.**

---

## 3. 의뢰인 차량 세팅 절차 (권장 순서)

### 3-1. 차량 HA 서버 준비
1. Home Assistant에 표준 엔티티(또는 차량별 엔티티 ID)를 구성합니다. ([HA_ENTITY_SPEC.md](./HA_ENTITY_SPEC.md) 참고)
2. HA 프로필 → **보안** → **장기 액세스 토큰(Long-Lived Access Token)**을 발급합니다.
3. Cloudflare Access(Zero Trust)를 사용하는 경우 Service Token(`CF-Access-Client-Id` / `CF-Access-Client-Secret`)을 발급하고 HA 도메인 정책에 허용 규칙을 추가합니다.
4. (선택) 차량 대표 사진을 HA `config/www/vehicle.jpg`에 업로드하면 앱에서 `/local/vehicle.jpg`로 불러올 수 있습니다.

### 3-2. 설정 입력 또는 프로비저닝 JSON 준비
앱의 **온보딩 화면** 또는 **앱 설정 → 연결 · QR · 기능 설정**에서 아래 3가지 방법 중 하나를 선택합니다.

1. **QR 코드 스캔**: 기존 기기 또는 관리자 도구에서 생성한 설정 QR 코드를 스캔합니다. (새 설정을 불러오면 현재 단일 차량 설정을 덮어씁니다.)
2. **JSON 붙여넣기**: 아래 `version: 1` 스키마 JSON을 클립보드나 입력창에 붙여넣고 **검증 및 불러오기**를 누릅니다.
3. **수동 입력**: `연결`, `기능 · 엔티티`, `이미지` 탭에서 직접 입력합니다.

### 3-3. 연결 테스트 및 저장
1. **연결 테스트 (API · CF Access · 엔티티)** 버튼을 눌러 아래 항목을 확인합니다.
   - HA `/api/states` 응답 성공 및 지연 시간(ms)
   - Cloudflare Access 인증 통과 여부 (HTML 리다이렉트·403 자동 감지)
   - HA 토큰 인증 통과 여부 (401 자동 감지)
   - 활성화된 기능 그룹별 필수 엔티티 존재/누락 목록
2. 문제가 없으면 **저장 및 연결**을 누릅니다.

---

## 4. 프로비저닝 JSON / QR 스키마 (`version: 1`)

```json
{
  "version": 1,
  "type": "campink-vehicle-profile",
  "vehicle": {
    "name": "바다캠퍼",
    "licensePlate": "123가 4567",
    "batteryCapacityAh": 600,
    "image": {
      "kind": "ha",
      "path": "/local/vehicle.jpg"
    }
  },
  "connection": {
    "haUrl": "https://camper.example.com",
    "haUrlFallback": "http://100.x.y.z:8123",
    "demoMode": false
  },
  "features": {
    "campinkController": true,
    "bms": true,
    "bmsPackCount": 1,
    "d2Can": false,
    "aircon": true,
    "cctv": false,
    "zigbeeSensors": {
      "livingTemp": true,
      "bunkerTemp": false,
      "electricRoom": true,
      "electricRoomFan": false,
      "outrigger": false,
      "co": true
    }
  },
  "entityOverrides": {
    "batteryTotal": "sensor.my_battery_soc",
    "climateAc": "climate.camper_ac"
  }
}
```

### 내보내기 / QR 생성 시 주의사항
- **민감 토큰 포함** 토글의 기본값은 **OFF(비포함)**입니다.
- 토큰(`token`, `cfAccessClientId`, `cfAccessClientSecret`)을 포함해 내보낼 경우 경고 배너가 표시됩니다. 평문으로 포함되므로 메신저·공개 채널에 남기지 말고 신뢰할 수 있는 기기에서만 직접 스캔하세요.
- 기기 갤러리 로컬 사진(`kind: "local"`)은 다른 기기에서 열 수 없으므로 내보내기 시 자동으로 제외됩니다.
- QR 페이로드가 1,800 bytes를 초과하면 스캔 인식이 어려울 수 있으므로 **JSON 복사**를 권장합니다.

---

## 5. UX 및 운영 메모
- 홈 화면의 **퀵 버튼**은 폴더블(펼침/접힘) 모두 여유 있는 간격과 행 여백을 유지합니다.
- `campinkController` 기능이 켜져 있으면 **홈 화면**과 **전원 · 조명 상세 화면** 모두에서 **동기화** 버튼이 노출됩니다.
- 홈 및 상세 화면을 **당겨서 새로고침(pull-to-refresh)**하면 즉시 HA 상태 재조회 및 컨트롤러 동기화를 요청합니다.
