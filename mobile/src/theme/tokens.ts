export const COLORS = {
  // Core Tesla-NEO Overland dark surfaces
  bg: '#161718',
  surface: '#1C1D1F',
  surfaceElevated: '#232528',
  surfacePressed: '#282A2E',
  divider: '#2C2C2C',

  // Typography
  textPrimary: '#F4F5F6',
  textSecondary: '#9A9DA3',
  textMuted: '#636770',

  // Status & semantic accents
  ok: '#01D780',       // 정상 / 충전
  warn: '#F2B33D',     // 주의 / 송풍
  danger: '#FF3A3A',   // 경고 / 고장
  active: '#3E6BE2',   // 선택 / 냉방
  heat: '#F97316',     // D2 난방

  // Translucent overlays (for pill badges & active icon tints without boxy borders)
  okSoft: 'rgba(1, 215, 128, 0.14)',
  warnSoft: 'rgba(242, 179, 61, 0.14)',
  dangerSoft: 'rgba(255, 58, 58, 0.15)',
  activeSoft: 'rgba(62, 107, 226, 0.18)',
  heatSoft: 'rgba(249, 115, 22, 0.18)',
  scrimGlass: 'rgba(22, 23, 24, 0.72)',
  pillGlass: 'rgba(28, 29, 31, 0.84)',
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const FOLD_BREAKPOINT = 580;
