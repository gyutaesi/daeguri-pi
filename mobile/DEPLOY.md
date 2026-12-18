# 데구리 (daeguri-campink) Expo 배포 가이드

## 1. 사전 확인

```bash
cd mobile

# EAS CLI 버전 및 로그인 상태 확인
eas --version
eas whoami
```

로그인이 안 되어 있다면:

```bash
eas login
```

## 2. 버전 올리기 (`mobile/app.json`)

새 APK를 폰에 덮어쓰기 업데이트하려면 `expo.version`과 `expo.android.versionCode`를 올립니다.

```json
{
  "expo": {
    "version": "1.0.5",
    "android": {
      "versionCode": 5
    }
  }
}
```

## 3. Android APK 빌드 (EAS 클라우드)

```bash
cd mobile

# 빌드 시작 후 즉시 터미널 반환 (로그/다운로드는 출력되는 URL에서 확인)
eas build -p android --profile preview --non-interactive --no-wait
```

빌드가 끝날 때까지 터미널에서 기다리려면 `--no-wait`를 빼고 실행합니다:

```bash
eas build -p android --profile preview --non-interactive
```

### 빌드 상태 / 목록 확인

```bash
eas build:list --platform android --limit 5
```

---

## 4. 기타 배포 명령어 참고

```bash
# 개발 서버 (Expo Go 테스트)
npx expo start --lan

# 웹 정적 빌드 (결과물: mobile/dist/)
npx expo export --platform web

# 안드로이드 로컬 릴리즈 빌드 (Android SDK/JDK 필요)
npx expo run:android --variant release

# OTA 업데이트 (APK 재설치 없이 JS/UI만 반영)
eas update --branch preview --message "업데이트 내용"
```
