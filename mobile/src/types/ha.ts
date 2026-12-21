import { STANDARD_ENTITY_DEFAULTS } from './profile';

export const DEFAULT_HA_URL = '';
export const HA_URL_PRESETS: readonly { label: string; url: string }[] = [];

export const ENTITIES = {
  ...STANDARD_ENTITY_DEFAULTS,
  daeguriPushToken: STANDARD_ENTITY_DEFAULTS.pushTokenTarget,
} as const;

export type EntityId = (typeof ENTITIES)[keyof typeof ENTITIES] | string;

export interface HaEntityState {
  entity_id: string;
  state: string;
  attributes: Record<string, unknown>;
  last_changed?: string;
  last_updated?: string;
}

export type EntityMap = Record<string, HaEntityState>;

export type PreviewMode = 'auto' | 'unfolded' | 'folded';

export type ConnectionStatus = 'demo' | 'connecting' | 'connected' | 'error';

export interface CfAccessCredentials {
  cfAccessClientId?: string;
  cfAccessClientSecret?: string;
}

export interface HaSettings {
  haUrl: string;
  token: string;
  demoMode: boolean;
  cfAccessClientId: string;
  cfAccessClientSecret: string;
}

export interface CampinkChannelMeta {
  entityId: string;
  domain: 'light' | 'switch';
  label: string;
  shortLabel: string;
  subtitle?: string;
  icon: string;
  quickControl?: boolean;
  demoWatts: number;
}

export const CAMPINK_CHANNELS: CampinkChannelMeta[] = [
  {
    entityId: ENTITIES.lightMain,
    domain: 'light',
    label: '메인등',
    shortLabel: '메인등',
    icon: 'ceiling-light',
    quickControl: true,
    demoWatts: 24,
  },
  {
    entityId: ENTITIES.lightMood,
    domain: 'light',
    label: '무드등',
    shortLabel: '무드등',
    icon: 'led-strip-variant',
    quickControl: true,
    demoWatts: 12,
  },
  {
    entityId: ENTITIES.lightAwning,
    domain: 'light',
    label: '어닝등',
    shortLabel: '어닝등',
    icon: 'outdoor-lamp',
    quickControl: true,
    demoWatts: 18,
  },
  {
    entityId: ENTITIES.switchFridge,
    domain: 'switch',
    label: '냉장고',
    shortLabel: '냉장고',
    icon: 'fridge-outline',
    quickControl: true,
    demoWatts: 52,
  },
  {
    entityId: ENTITIES.switchInverter,
    domain: 'switch',
    label: '인버터',
    shortLabel: '인버터',
    icon: 'flash',
    quickControl: true,
    demoWatts: 185,
  },
  {
    entityId: ENTITIES.switchInverter2k,
    domain: 'switch',
    label: '2K 인버터',
    shortLabel: '2K인버터',
    subtitle: '에어컨 전원',
    icon: 'lightning-bolt-circle',
    demoWatts: 340,
  },
  {
    entityId: ENTITIES.switchWaterPump,
    domain: 'switch',
    label: '물펌프',
    shortLabel: '물펌프',
    icon: 'water-pump',
    demoWatts: 36,
  },
  {
    entityId: ENTITIES.switchCigarJack,
    domain: 'switch',
    label: '시거잭',
    shortLabel: '시거잭',
    icon: 'power-socket-au',
    demoWatts: 15,
  },
  {
    entityId: ENTITIES.switchTv,
    domain: 'switch',
    label: 'TV',
    shortLabel: 'TV',
    icon: 'television',
    demoWatts: 48,
  },
];

export type QuickActionKind = 'light' | 'switch' | 'd2' | 'guard' | 'scenario';

export interface QuickActionItem {
  id: string;
  label: string;
  icon: string;
  kind: QuickActionKind;
  entityId: string;
}

export type ScenarioActionValue = 'on' | 'off';

export interface ScenarioItem {
  id: string;
  name: string;
  icon: string;
  actions: Record<string, ScenarioActionValue>;
}

export interface ScenarioTargetMeta {
  entityId: string;
  domain: 'light' | 'switch' | 'input_boolean';
  label: string;
  icon: string;
}

export const SCENARIO_TARGETS: ScenarioTargetMeta[] = [
  ...CAMPINK_CHANNELS.map((c) => ({
    entityId: c.entityId,
    domain: c.domain as 'light' | 'switch',
    label: c.label,
    icon: c.icon,
  })),
  {
    entityId: ENTITIES.cctvGuardMode,
    domain: 'input_boolean',
    label: '방범 모드',
    icon: 'shield-lock',
  },
];

export const SCENARIO_ICON_OPTIONS: string[] = [
  'weather-night',
  'car-arrow-right',
  'tent',
  'coffee-outline',
  'movie-open-outline',
  'fire',
  'power',
  'shield-check',
];

export const DEFAULT_SCENARIOS: ScenarioItem[] = [
  {
    id: 'scenario_sleep',
    name: '취침 모드',
    icon: 'weather-night',
    actions: {
      [ENTITIES.lightMain]: 'off',
      [ENTITIES.lightMood]: 'off',
      [ENTITIES.lightAwning]: 'off',
      [ENTITIES.cctvGuardMode]: 'on',
    },
  },
  {
    id: 'scenario_departure',
    name: '출발 정리',
    icon: 'car-arrow-right',
    actions: {
      [ENTITIES.lightMain]: 'off',
      [ENTITIES.lightMood]: 'off',
      [ENTITIES.lightAwning]: 'off',
      [ENTITIES.switchWaterPump]: 'off',
      [ENTITIES.switchInverter]: 'off',
      [ENTITIES.switchInverter2k]: 'off',
      [ENTITIES.switchCigarJack]: 'off',
      [ENTITIES.switchTv]: 'off',
    },
  },
];

export const QUICK_ACTION_CATALOG: QuickActionItem[] = [
  ...CAMPINK_CHANNELS.map((c) => ({
    id: c.entityId,
    label: c.shortLabel,
    icon: c.icon,
    kind: c.domain as QuickActionKind,
    entityId: c.entityId,
  })),
  {
    id: 'action_d2_heater',
    label: '보일러',
    icon: 'fire',
    kind: 'd2',
    entityId: ENTITIES.d2Heating,
  },
  {
    id: 'action_cctv_guard',
    label: '방범 모드',
    icon: 'shield-lock',
    kind: 'guard',
    entityId: ENTITIES.cctvGuardMode,
  },
];

export const DEFAULT_QUICK_ACTION_IDS: string[] = [
  ENTITIES.lightMood,
  ENTITIES.switchCigarJack,
  ENTITIES.switchInverter2k,
  ENTITIES.switchInverter,
  'scenario_sleep',
  ENTITIES.switchWaterPump,
];

export interface ZigbeeBatteryMeta {
  entityId: string;
  label: string;
}

export const SENSOR_BATTERIES: ZigbeeBatteryMeta[] = [
  { entityId: ENTITIES.coBattery, label: 'CO 경보기' },
  { entityId: ENTITIES.outriggerBattery, label: '아웃트리거' },
  { entityId: ENTITIES.livingBattery, label: '거실 온습도' },
  { entityId: ENTITIES.bunkerBattery, label: '벙커 온습도' },
  { entityId: ENTITIES.electricRoomBattery, label: '전기실 온습도' },
  { entityId: ENTITIES.d2BotBattery, label: '보일러 스위치봇' },
];

const KNOWN_NON_ELECTRIC_TEMP_IDS = new Set<string>([
  ENTITIES.livingTemp,
  ENTITIES.bunkerTemp,
  ENTITIES.batteryPack1Temp,
  ENTITIES.batteryPack2Temp,
  ENTITIES.d2RoomTemp,
  ENTITIES.d2TargetTemp,
  ENTITIES.d2HeaterTemp,
  ENTITIES.piCpuTemp,
]);

export interface ResolvedElectricRoomEntities {
  temp: string;
  humidity: string;
  battery: string;
}

export function resolveElectricRoomEntities(entities: EntityMap): ResolvedElectricRoomEntities {
  if (entities[ENTITIES.electricRoomTemp]) {
    return {
      temp: ENTITIES.electricRoomTemp,
      humidity: ENTITIES.electricRoomHumidity,
      battery: ENTITIES.electricRoomBattery,
    };
  }

  let bestId: string | null = null;
  let bestScore = -1;

  for (const entity of Object.values(entities)) {
    const id = entity.entity_id;
    if (!id.startsWith('sensor.') || KNOWN_NON_ELECTRIC_TEMP_IDS.has(id)) continue;
    const isTemp =
      entity.attributes?.device_class === 'temperature' || /_temperature$/i.test(id);
    if (!isTemp) continue;
    if (/(bms|dabat|dl_|cpu|espar|heater|outdoor|weather|outside)/i.test(id)) continue;

    const friendly = String(entity.attributes?.friendly_name ?? '');
    let score = 0;
    if (/(전기실|electric|utility|jeongisil|배전|분전)/i.test(`${id} ${friendly}`)) score += 100;
    if (/^sensor\.0x[0-9a-f]+_temperature$/i.test(id)) score += 50;
    if (/_temperature$/i.test(id)) score += 10;

    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }

  if (bestId) {
    const base = bestId.replace(/_temperature$/i, '');
    return {
      temp: bestId,
      humidity: `${base}_humidity`,
      battery: `${base}_battery`,
    };
  }

  return {
    temp: ENTITIES.electricRoomTemp,
    humidity: ENTITIES.electricRoomHumidity,
    battery: ENTITIES.electricRoomBattery,
  };
}
