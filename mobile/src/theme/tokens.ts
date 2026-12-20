export const COLORS = {
  // Core Overland Warm-Dark surfaces
  bg: '#0E1012',
  surface: '#16181B',
  surfaceElevated: '#1E2126',
  surfacePressed: '#252930',
  border: 'rgba(255, 255, 255, 0.09)',
  borderStrong: 'rgba(255, 255, 255, 0.16)',
  divider: 'rgba(255, 255, 255, 0.09)',

  // Typography
  textPrimary: '#F4F5F6',
  textSecondary: '#9EA3AC',
  textMuted: '#686D76',

  // Active camp-lantern cream pill tokens
  pillActiveBg: '#E8D8C0',
  pillActiveBorder: 'rgba(232, 216, 192, 0.65)',
  pillActiveText: '#141517',
  pillActiveDot: '#F5821F',

  // Status & semantic accents
  ok: '#1FD17A',       // 정상 / 충전 / 보안
  warn: '#E5C138',     // 주의 / 조명 / 전원
  danger: '#FF4545',   // 경고 / 고장
  active: '#4F8CFF',   // 선택 / 시스템 / 냉방
  heat: '#F28C28',     // D2 난방 / 공조

  // Translucent overlays (for icon boxes, badges & glass controls)
  okSoft: 'rgba(31, 209, 122, 0.15)',
  okBorder: 'rgba(31, 209, 122, 0.28)',
  warnSoft: 'rgba(229, 193, 56, 0.15)',
  warnBorder: 'rgba(229, 193, 56, 0.28)',
  dangerSoft: 'rgba(255, 69, 69, 0.16)',
  dangerBorder: 'rgba(255, 69, 69, 0.32)',
  activeSoft: 'rgba(79, 140, 255, 0.16)',
  activeBorder: 'rgba(79, 140, 255, 0.30)',
  heatSoft: 'rgba(242, 140, 40, 0.16)',
  heatBorder: 'rgba(242, 140, 40, 0.30)',
  scrimGlass: 'rgba(14, 16, 18, 0.72)',
  pillGlass: 'rgba(20, 22, 26, 0.64)',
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
