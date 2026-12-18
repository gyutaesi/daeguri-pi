import { COLORS } from '../theme/tokens';
import { HaEntityState, QuickActionItem, ScenarioItem } from '../types/ha';
import { isScenarioMatched } from './format';

/** Quick controls in the exact order the user arranged on the home screen. */
export function orderQuickActions(
  ids: string[],
  allActions: QuickActionItem[]
): QuickActionItem[] {
  return ids
    .map((id) => allActions.find((item) => item.id === id))
    .filter((item): item is QuickActionItem => Boolean(item));
}

export interface QuickActionVisual {
  isOn: boolean;
  color: string;
  bg: string;
}

/** Shared on/off colors so the sheet and the home quick row always match. */
export function getQuickActionVisual(
  item: QuickActionItem,
  getEntity: (entityId: string) => HaEntityState | undefined,
  scenarios: ScenarioItem[]
): QuickActionVisual {
  if (item.kind === 'scenario') {
    const scenario = scenarios.find((s) => s.id === item.entityId);
    const matched = scenario
      ? isScenarioMatched(scenario.actions, (id) => getEntity(id)?.state)
      : false;
    return matched
      ? { isOn: true, color: COLORS.ok, bg: COLORS.okSoft }
      : { isOn: false, color: COLORS.textSecondary, bg: COLORS.surface };
  }

  const isOn = getEntity(item.entityId)?.state === 'on';
  if (!isOn) {
    return { isOn: false, color: COLORS.textSecondary, bg: COLORS.surface };
  }
  if (item.kind === 'light') {
    return { isOn: true, color: COLORS.warn, bg: COLORS.warnSoft };
  }
  if (item.kind === 'd2') {
    return { isOn: true, color: COLORS.heat, bg: COLORS.heatSoft };
  }
  if (item.kind === 'guard') {
    return { isOn: true, color: COLORS.ok, bg: COLORS.okSoft };
  }
  return { isOn: true, color: COLORS.active, bg: COLORS.activeSoft };
}
