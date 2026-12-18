export function toInt(value: string | number | undefined | null, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    if (Number.isFinite(parsed)) return Math.round(parsed);
  }
  return fallback;
}

export function toFloat(value: string | number | undefined | null, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const min = Math.floor(s / 60);
  const sec = s % 60;
  return `${min}:${String(sec).padStart(2, '0')}`;
}

export function hvacModeLabel(mode?: string): string {
  switch (mode) {
    case 'cool':
      return '냉방';
    case 'fan_only':
      return '송풍';
    case 'dry':
      return '제습';
    case 'heat':
      return '난방';
    case 'auto':
      return '자동';
    default:
      return '꺼짐';
  }
}

export function formatIsoTimeHHMM(iso?: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('ko-KR', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function weatherLabel(state?: string): string {
  switch (state) {
    case 'sunny':
    case 'clear-night':
      return '맑음';
    case 'partlycloudy':
      return '구름 조금';
    case 'cloudy':
      return '흐림';
    case 'rainy':
    case 'pouring':
      return '비';
    case 'snowy':
    case 'snowy-rainy':
      return '눈';
    case 'fog':
      return '안개';
    case 'windy':
      return '강풍';
    default:
      return state || '—';
  }
}

export function isScenarioMatched(
  actions: Record<string, 'on' | 'off'>,
  getState: (entityId: string) => string | undefined
): boolean {
  const entries = Object.entries(actions);
  if (entries.length === 0) return false;
  return entries.every(([entityId, expected]) => getState(entityId) === expected);
}
