#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PROFILE="preview"
NO_WAIT=""
LOCAL_BUILD=0
SKIP_INSTALL=0
DRY_RUN=0

for arg in "$@"; do
  case "$arg" in
    --no-wait)
      NO_WAIT="--no-wait"
      ;;
    --local)
      LOCAL_BUILD=1
      ;;
    --production)
      PROFILE="production"
      ;;
    --skip-install)
      SKIP_INSTALL=1
      ;;
    --dry-run)
      DRY_RUN=1
      ;;
    -h|--help)
      echo "사용법: ./deploy-patch.sh [--local] [--no-wait] [--production] [--skip-install] [--dry-run]"
      exit 0
      ;;
    *)
      echo "알 수 없는 옵션: $arg" >&2
      exit 1
      ;;
  esac
done

echo "==> 1. EAS 로그인 확인"
if ! command -v eas >/dev/null 2>&1; then
  echo "eas CLI가 설치되어 있지 않습니다. (npm i -g eas-cli)" >&2
  exit 1
fi
eas whoami

if [ "$SKIP_INSTALL" -eq 0 ]; then
  echo "==> 2. 의존성 동기화 (npm install)"
  npm install
fi

echo "==> 3. TypeScript 타입 검사"
npx tsc --noEmit

echo "==> 4. app.json 패치 버전 & versionCode 올리기"
NEW_VERSION_INFO="$(DRY_RUN="$DRY_RUN" node -e '
const fs = require("fs");
const p = "./app.json";
const json = JSON.parse(fs.readFileSync(p, "utf8"));
const curVer = String(json.expo.version || "1.0.0");
const parts = curVer.split(".").map((n) => parseInt(n, 10));
if (parts.length !== 3 || parts.some(Number.isNaN)) {
  throw new Error("유효하지 않은 버전 형식: " + curVer);
}
const nextVer = `${parts[0]}.${parts[1]}.${parts[2] + 1}`;
const curCode = Number(json.expo.android?.versionCode || 0);
const nextCode = curCode + 1;
if (process.env.DRY_RUN !== "1") {
  json.expo.version = nextVer;
  json.expo.android = json.expo.android || {};
  json.expo.android.versionCode = nextCode;
  fs.writeFileSync(p, JSON.stringify(json, null, 2) + "\n", "utf8");
}
console.log(`${curVer} (${curCode}) -> ${nextVer} (${nextCode})`);
')"
echo "   버전 변경: $NEW_VERSION_INFO"

if [ "$DRY_RUN" -eq 1 ]; then
  if [ "$LOCAL_BUILD" -eq 1 ]; then
    echo "==> [DRY RUN] 빌드 명령: eas build -p android --profile $PROFILE --local --non-interactive"
  else
    echo "==> [DRY RUN] 빌드 명령: eas build -p android --profile $PROFILE --non-interactive $NO_WAIT"
  fi
  exit 0
fi

if [ "$LOCAL_BUILD" -eq 1 ]; then
  export JAVA_HOME="${JAVA_HOME:-$HOME/.local/jdk-17}"
  export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
  export ANDROID_SDK_ROOT="${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}"
  export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
  echo "==> 5. EAS Android APK 로컬 빌드 시작 (profile: $PROFILE)"
  eas build -p android --profile "$PROFILE" --local --non-interactive
else
  echo "==> 5. EAS Android APK 빌드 시작 (profile: $PROFILE)"
  if [ -n "$NO_WAIT" ]; then
    eas build -p android --profile "$PROFILE" --non-interactive --no-wait
  else
    eas build -p android --profile "$PROFILE" --non-interactive
  fi
fi
