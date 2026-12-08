// 떠호네 행보캠 대시보드 자동 상태 동기화 모듈
// - 페이지를 보고 있는 동안(foreground)에만 진입 즉시 1회 + 30초 간격으로 상태 동기화 실행
// - 앱을 닫거나 화면을 끄면 즉시 중단되어 캠핑크 컨트롤러 취침모드를 방해하지 않습니다.
(function () {
  const SYNC_ENTITY =
    "button.kaempingka_ddeohone_haengbokaem_kaempingkeu_keonteurolreo_sangtae_donggihwa";
  const INTERVAL_MS = 30000;
  const MIN_GAP_MS = 10000;
  let lastSyncMs = 0;

  function isCampinkDashboard() {
    return window.location.pathname.includes("campink-main");
  }

  function triggerSync() {
    if (document.visibilityState !== "visible") return;
    if (!isCampinkDashboard()) return;
    const now = Date.now();
    if (now - lastSyncMs < MIN_GAP_MS) return;

    const ha = document.querySelector("home-assistant");
    const hass = ha && ha.hass;
    if (!hass || !hass.states || !hass.states[SYNC_ENTITY]) return;

    lastSyncMs = now;
    hass.callService("button", "press", { entity_id: SYNC_ENTITY }).catch(() => {});
  }

  // 탭 복귀 / 화면 켜짐 시 즉시 동기화
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      setTimeout(triggerSync, 800);
    }
  });

  // HA SPA 경로 변경 감지 (떠호네 행보캠 진입 시)
  let lastPath = window.location.pathname;
  setInterval(() => {
    if (window.location.pathname !== lastPath) {
      lastPath = window.location.pathname;
      if (isCampinkDashboard()) setTimeout(triggerSync, 800);
    }
  }, 1500);

  // 페이지를 켜두고 보는 동안 30초마다 자동 동기화
  setInterval(triggerSync, INTERVAL_MS);
  setTimeout(triggerSync, 2500);
})();
