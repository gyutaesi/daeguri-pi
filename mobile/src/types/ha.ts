export const DEFAULT_HA_URL = 'https://daeguri.useeffect.net';
export const TAILSCALE_HA_URL = 'http://100.71.29.1:8123';

export const HA_URL_PRESETS = [
  { label: '외부 HTTPS', url: DEFAULT_HA_URL },
  { label: 'Tailscale', url: TAILSCALE_HA_URL },
] as const;

export const ENTITIES = {
  // Battery (daBat600 x 2 = 1,200Ah) & BMS Details
  batteryTotal: 'sensor.dabat_total_battery',
  powerTotal: 'sensor.dabat_total_power',
  currentTotal: 'sensor.dabat_total_current',
  batteryPack1: 'sensor.dl_02020224032507019_battery',
  batteryPack1Voltage: 'sensor.dl_02020224032507019_voltage',
  batteryPack1DeltaCell: 'sensor.dl_02020224032507019_delta_cell_voltage',
  batteryPack1Temp: 'sensor.dl_02020224032507019_temperature',
  batteryPack1Charging: 'binary_sensor.dl_02020224032507019_charging',
  batteryPack2: 'sensor.dl_02020224032507022_battery',
  batteryPack2Voltage: 'sensor.dl_02020224032507022_voltage',
  batteryPack2DeltaCell: 'sensor.dl_02020224032507022_delta_cell_voltage',
  batteryPack2Temp: 'sensor.dl_02020224032507022_temperature',
  batteryPack2Charging: 'binary_sensor.dl_02020224032507022_charging',
  refreshBmsScript: 'script.refresh_bms_packs',

  // Indoor Temperature & Humidity Sensors (Zigbee: Living Room + Bunker + Electrical Room)
  livingTemp: 'sensor.0xa4c138f838529f5d_temperature',
  livingHumidity: 'sensor.0xa4c138f838529f5d_humidity',
  livingBattery: 'sensor.0xa4c138f838529f5d_battery',
  bunkerTemp: 'sensor.0xa4c13846133920c5_temperature',
  bunkerHumidity: 'sensor.0xa4c13846133920c5_humidity',
  bunkerBattery: 'sensor.0xa4c13846133920c5_battery',
  // Electrical room sensor & ventilation fan automation
  electricRoomTemp: 'sensor.electric_room_temperature',
  electricRoomHumidity: 'sensor.electric_room_humidity',
  electricRoomBattery: 'sensor.electric_room_battery',
  electricRoomFan: 'fan.electric_room_fan',
  electricRoomFanAuto: 'input_boolean.electric_room_fan_auto',
  electricRoomFanStartTemp: 'input_number.electric_room_fan_start_temp',
  electricRoomFanStopTemp: 'input_number.electric_room_fan_stop_temp',

  // Campink 9-channel controls (3 lights + 6 switches incl. 2K Inverter)
  lightMain: 'light.kaempingka_ddeohone_haengbokaem_kaempingkeu_meindeung',
  lightMood: 'light.kaempingka_ddeohone_haengbokaem_kaempingkeu_mudeudeung',
  lightAwning: 'light.kaempingka_ddeohone_haengbokaem_kaempingkeu_eoningdeung',
  switchFridge: 'switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_naengjanggo',
  switchWaterPump: 'switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_mulpeompeu',
  switchInverter: 'switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_inbeoteo',
  switchInverter2k: 'switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_2k_inbeoteo',
  switchCigarJack: 'switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_sigeojaeg',
  switchTv: 'switch.kaempingka_ddeohone_haengbokaem_kaempingkeu_tv',

  // Eberspacher D2 CAN Monitor & Safe Toggle
  d2Connected: 'binary_sensor.kaempingka_espar_d2_monitor_heater_connected',
  d2Heating: 'binary_sensor.kaempingka_espar_d2_monitor_heater_heating',
  d2State: 'sensor.kaempingka_espar_d2_monitor_heater_state',
  d2Fault: 'sensor.kaempingka_espar_d2_monitor_heater_fault',
  d2Command: 'sensor.kaempingka_espar_d2_monitor_controller_command',
  d2RoomTemp: 'sensor.kaempingka_espar_d2_monitor_room_temperature',
  d2TargetTemp: 'sensor.kaempingka_espar_d2_monitor_target_temperature',
  d2HeaterTemp: 'sensor.kaempingka_espar_d2_monitor_heater_temperature',
  d2StatusLed: 'light.kaempingka_espar_d2_monitor_status_led',
  d2SafeToggleScript: 'script.d2_heater_safe_toggle',
  d2LockTimer: 'timer.d2_heater_lock',
  d2BotBattery: 'sensor.kaempingka_hiteo_battery',
  d2FreezeGuard: 'input_boolean.d2_freeze_guard',
  d2FreezeStartTemp: 'input_number.d2_freeze_start_temp',
  d2FreezeStopTemp: 'input_number.d2_freeze_stop_temp',
  d2FreezeMinBattery: 'input_number.d2_freeze_min_battery',

  // Safety, Climate, Outrigger & CCTV
  climateAc: 'climate.eeokeon',
  coAlarm: 'binary_sensor.0xa4c1381bf345ffff_carbon_monoxide',
  coPpm: 'sensor.0xa4c1381bf345ffff_co',
  coBattery: 'sensor.0xa4c1381bf345ffff_battery',
  doorContact: 'binary_sensor.0xa4c1380b70e17d22_contact', // Outrigger sensor
  outriggerBattery: 'sensor.0xa4c1380b70e17d22_battery',
  cameraLive: 'camera.kaempingka_live_view',
  cameraPower: 'switch.kaempingka',
  cctvGuardMode: 'input_boolean.cctv_guard_mode',
  cctvClipScript: 'script.cctv_person_clip_and_notify',

  // Server, Hub, Location & Weather
  piCpuTemp: 'sensor.kaempingka_ddeohone_haengbokaem_kaempingkeu_rajeuberipai_cpu_ondo',
  piPowerStatus: 'sensor.kaempingka_ddeohone_haengbokaem_kaempingkeu_rajeuberipai_jeonweon_sangtae',
  controllerStatus: 'sensor.kaempingka_ddeohone_haengbokaem_kaempingkeu_keonteurolreo_yeongyeol_sangtae',
  controllerSyncButton: 'button.kaempingka_ddeohone_haengbokaem_kaempingkeu_keonteurolreo_sangtae_donggihwa',
  daeguriPushToken: 'input_text.daeguri_push_token',
  wifiSignal: 'sensor.kaempingka_signal_level',
  locationName: 'input_text.campink_location_name',
  weatherDefault: 'weather.met_no_37_1995_126_8313',
  sunNextRising: 'sensor.sun_next_rising',
  sunNextSetting: 'sensor.sun_next_setting',
  updateLocationScript: 'script.update_location_from_fold8',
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
