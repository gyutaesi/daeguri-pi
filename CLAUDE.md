# 데구리 (CamPink + Home Assistant + Mobile)

## 모바일 앱 배포 (`mobile/`)
- 로컬 APK 빌드 & 배포를 기본으로 사용합니다 (`sudo` 불필요 — Tailscale operator 권한 설정 완료):
  1. `cd mobile && ./deploy-patch.sh --local` (`npm install` → `tsc --noEmit` → `app.json` 버전/versionCode 자동 증가 → 로컬 Gradle APK 빌드)
  2. 생성된 APK를 에이전트가 직접 `z-fold8`로 전송:
     ```bash
     tailscale file cp mobile/build-*.apk z-fold8:
     ```
- JS/UI만 변경되고 네이티브 변경이 없는 경우 `eas update --branch preview --message "..."`도 사용 가능.

## Home Assistant 서버 (`daeguri`)
- SSH 접속: `ssh daeguri@100.71.29.1` (Tailscale, 키 인증 완료)
- HA 설정 경로: `~/campink-ha/ha-config/`
- 반영 전 실서버 파일과 diff 확인 및 `.bak_*` 백업 후 복사, 재시작은:
  ```bash
  ssh daeguri@100.71.29.1 "cd ~/campink-ha && docker compose restart homeassistant"
  ```

## 보안/주의
- `*-firebase-adminsdk-*.json`(FCM V1 비공개 키)와 `*.apk`는 `.gitignore`에 포함되어 있으며 절대 커밋하지 않습니다.
- 캠핑크 컨트롤러 취침모드 보호를 위해 `bridge.py`의 백그라운드 `GET /Request` 폴링은 켜지 않습니다.
