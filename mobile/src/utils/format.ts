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
      return '비';
    case 'pouring':
      return '폭우';
    case 'snowy':
      return '눈';
    case 'snowy-rainy':
      return '눈/비';
    case 'lightning-rainy':
      return '뇌우 · 비';
    case 'lightning':
      return '뇌우';
    case 'hail':
      return '우박';
    case 'fog':
      return '안개';
    case 'windy':
    case 'windy-variant':
      return '강풍';
    default:
      return state || '—';
  }
}

export interface WeatherAlertBadge {
  icon:
    | 'weather-rainy'
    | 'weather-pouring'
    | 'weather-snowy'
    | 'weather-snowy-rainy'
    | 'weather-lightning-rainy'
    | 'weather-hail';
  label: string;
  color: string;
  bg: string;
  border: string;
}

/** Returns a highlighted badge descriptor when HA weather reports rain, snow, hail, or thunderstorm. */
export function getPrecipitationBadge(state?: string): WeatherAlertBadge | null {
  switch ((state ?? '').toLowerCase()) {
    case 'rainy':
      return {
        icon: 'weather-rainy',
        label: '비',
        color: '#7DD3FC',
        bg: 'rgba(56, 189, 248, 0.16)',
        border: 'rgba(125, 211, 252, 0.42)',
      };
    case 'pouring':
      return {
        icon: 'weather-pouring',
        label: '폭우',
        color: '#60A5FA',
        bg: 'rgba(59, 130, 246, 0.22)',
        border: 'rgba(96, 165, 250, 0.5)',
      };
    case 'snowy':
      return {
        icon: 'weather-snowy',
        label: '눈',
        color: '#E0F2FE',
        bg: 'rgba(224, 242, 254, 0.16)',
        border: 'rgba(224, 242, 254, 0.42)',
      };
    case 'snowy-rainy':
      return {
        icon: 'weather-snowy-rainy',
        label: '눈/비',
        color: '#BAE6FD',
        bg: 'rgba(186, 230, 253, 0.16)',
        border: 'rgba(186, 230, 253, 0.42)',
      };
    case 'lightning-rainy':
      return {
        icon: 'weather-lightning-rainy',
        label: '뇌우 · 비',
        color: '#FCD34D',
        bg: 'rgba(245, 158, 11, 0.18)',
        border: 'rgba(252, 211, 77, 0.45)',
      };
    case 'hail':
      return {
        icon: 'weather-hail',
        label: '우박',
        color: '#BAE6FD',
        bg: 'rgba(186, 230, 253, 0.18)',
        border: 'rgba(186, 230, 253, 0.45)',
      };
    default:
      return null;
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
