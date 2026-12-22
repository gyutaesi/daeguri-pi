export const BATTERY_CAPACITY_AH = 1200;
export const BATTERY_NOMINAL_VOLTAGE = 12.8;
export const BATTERY_NOMINAL_WH = BATTERY_CAPACITY_AH * BATTERY_NOMINAL_VOLTAGE;
export const BATTERY_LOW_TARGET_PCT = 20;

export type BatteryRuntimeMode = 'charging' | 'discharging' | 'idle' | 'full' | 'low';

export interface BatteryRuntimeInsight {
  mode: BatteryRuntimeMode;
  targetPct: number;
  /** Estimated seconds until target (null when idle/full/low) */
  seconds: number | null;
  /** Effective power used for the estimate (positive = charging, negative = discharging) */
  effectivePowerW: number;
}

/**
 * Estimate battery runtime using nominal 1,200Ah × 12.8V = 15.36kWh.
 * Positive powerW = charging, negative = discharging (HA convention used by the app).
 * Falls back to currentA × nominal voltage when power sensor is near zero.
 */
export function estimateBatteryRuntime(
  batteryPct: number,
  powerW: number,
  currentA: number,
  capacityAh = BATTERY_CAPACITY_AH
): BatteryRuntimeInsight {
  const pct = Math.max(0, Math.min(100, batteryPct));
  const nominalWh = Math.max(100, capacityAh) * BATTERY_NOMINAL_VOLTAGE;

  let signedPower = 0;
  if (Math.abs(powerW) >= 5) {
    signedPower = powerW;
  } else if (Math.abs(currentA) >= 0.2) {
    signedPower = currentA * BATTERY_NOMINAL_VOLTAGE;
  }

  if (signedPower > 0) {
    if (pct >= 100) {
      return {
        mode: 'full',
        targetPct: 100,
        seconds: 0,
        effectivePowerW: signedPower,
      };
    }
    const remainingWh = ((100 - pct) / 100) * nominalWh;
    const seconds = (remainingWh / signedPower) * 3600;
    return {
      mode: 'charging',
      targetPct: 100,
      seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : null,
      effectivePowerW: signedPower,
    };
  }

  if (signedPower < 0) {
    if (pct <= BATTERY_LOW_TARGET_PCT) {
      return {
        mode: 'low',
        targetPct: BATTERY_LOW_TARGET_PCT,
        seconds: 0,
        effectivePowerW: signedPower,
      };
    }
    const remainingWh = ((pct - BATTERY_LOW_TARGET_PCT) / 100) * nominalWh;
    const seconds = (remainingWh / Math.abs(signedPower)) * 3600;
    return {
      mode: 'discharging',
      targetPct: BATTERY_LOW_TARGET_PCT,
      seconds: Number.isFinite(seconds) && seconds > 0 ? seconds : null,
      effectivePowerW: signedPower,
    };
  }

  return {
    mode: 'idle',
    targetPct: pct >= 50 ? BATTERY_LOW_TARGET_PCT : 100,
    seconds: null,
    effectivePowerW: 0,
  };
}

export function formatDurationKorean(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}일 ${hours}시간` : `${days}일`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}시간 ${minutes}분` : `${hours}시간`;
  }
  return `${minutes}분`;
}

/**
 * Practical check thresholds for two parallel 600Ah LiFePO4 packs.
 * Below all limits = 양호, at or above any limit = 확인 필요.
 */
export const PACK_BALANCE_LIMITS = {
  diffPct: 5,
  diffTempC: 5,
  maxDeltaMv: 50,
} as const;

export interface PackBalanceSummary {
  ok: boolean;
  diffPct: number;
  diffTempC: number;
  maxDeltaMv: number;
  exceedPct: boolean;
  exceedTemp: boolean;
  exceedCell: boolean;
}

export function summarizePackBalance(
  pack1Pct: number,
  pack2Pct: number,
  pack1TempC: number,
  pack2TempC: number,
  pack1DeltaMv: number,
  pack2DeltaMv: number
): PackBalanceSummary {
  const diffPct = Math.round(Math.abs(pack1Pct - pack2Pct) * 10) / 10;
  const diffTempC = Math.round(Math.abs(pack1TempC - pack2TempC) * 10) / 10;
  const maxDeltaMv = Math.max(pack1DeltaMv, pack2DeltaMv);
  const exceedPct = diffPct >= PACK_BALANCE_LIMITS.diffPct;
  const exceedTemp = diffTempC >= PACK_BALANCE_LIMITS.diffTempC;
  const exceedCell = maxDeltaMv >= PACK_BALANCE_LIMITS.maxDeltaMv;
  return {
    ok: !exceedPct && !exceedTemp && !exceedCell,
    diffPct,
    diffTempC,
    maxDeltaMv,
    exceedPct,
    exceedTemp,
    exceedCell,
  };
}
