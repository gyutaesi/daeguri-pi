export const STANDARD_ENTITY_DEFAULTS = {
  // Battery & BMS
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

  // Eberspacher D2 CAN Monitor & Safe Toggle (plus fallback switch when CAN monitor is absent)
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
  d2FallbackSwitch: '',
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
  doorContact: 'binary_sensor.0xa4c1380b70e17d22_contact',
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
  pushTokenTarget: 'input_text.daeguri_push_token',
  wifiSignal: 'sensor.kaempingka_signal_level',
  locationName: 'input_text.campink_location_name',
  weatherDefault: 'weather.met_no_37_1995_126_8313',
  sunNextRising: 'sensor.sun_next_rising',
  sunNextSetting: 'sensor.sun_next_setting',
  updateLocationScript: 'script.update_location_from_fold8',
} as const;

export type EntityKey = keyof typeof STANDARD_ENTITY_DEFAULTS;
export type EntityOverrides = Partial<Record<EntityKey, string>>;

export interface ZigbeeSensorToggles {
  livingTemp: boolean;
  bunkerTemp: boolean;
  electricRoom: boolean;
  electricRoomFan: boolean;
  outrigger: boolean;
  co: boolean;
}

export interface FeatureToggles {
  campinkController: boolean;
  bms: boolean;
  bmsPackCount: 0 | 1 | 2;
  d2Can: boolean;
  aircon: boolean;
  cctv: boolean;
  zigbeeSensors: ZigbeeSensorToggles;
}

export type VehicleImageConfig =
  | { kind: 'default' }
  | { kind: 'ha'; path: string; label?: string }
  | { kind: 'local'; uri: string; label?: string };

export interface VehicleProfile {
  id: string;
  name: string;
  licensePlate: string;
  haUrl: string;
  haUrlFallback?: string;
  demoMode: boolean;
  batteryCapacityAh: number;
  image: VehicleImageConfig;
  features: FeatureToggles;
  entityOverrides: EntityOverrides;
  createdAt: number;
  updatedAt: number;
}

export interface VehicleSecrets {
  token: string;
  cfAccessClientId: string;
  cfAccessClientSecret: string;
}

export interface VehicleProfileWithSecrets extends VehicleProfile {
  secrets: VehicleSecrets;
}

export interface ProvisioningPayloadV1 {
  version: 1;
  type: 'campink-vehicle-profile';
  vehicle: {
    id?: string;
    name: string;
    licensePlate?: string;
    batteryCapacityAh?: number;
    image?: VehicleImageConfig;
  };
  connection: {
    haUrl: string;
    haUrlFallback?: string;
    demoMode?: boolean;
    token?: string;
    cfAccessClientId?: string;
    cfAccessClientSecret?: string;
  };
  features?: Partial<Omit<FeatureToggles, 'zigbeeSensors'>> & {
    zigbeeSensors?: Partial<ZigbeeSensorToggles>;
  };
  entityOverrides?: EntityOverrides;
}

export const DEFAULT_ZIGBEE_TOGGLES: ZigbeeSensorToggles = {
  livingTemp: true,
  bunkerTemp: true,
  electricRoom: true,
  electricRoomFan: true,
  outrigger: true,
  co: true,
};

export const DEFAULT_FEATURES: FeatureToggles = {
  campinkController: true,
  bms: true,
  bmsPackCount: 2,
  d2Can: true,
  aircon: true,
  cctv: true,
  zigbeeSensors: { ...DEFAULT_ZIGBEE_TOGGLES },
};

export const DEFAULT_SECRETS: VehicleSecrets = {
  token: '',
  cfAccessClientId: '',
  cfAccessClientSecret: '',
};

export const DEFAULT_BATTERY_CAPACITY_AH = 1200;

export function cloneDefaultFeatures(): FeatureToggles {
  return {
    ...DEFAULT_FEATURES,
    zigbeeSensors: { ...DEFAULT_ZIGBEE_TOGGLES },
  };
}

export function mergeFeatures(
  partial?: Partial<Omit<FeatureToggles, 'zigbeeSensors'>> & {
    zigbeeSensors?: Partial<ZigbeeSensorToggles>;
  }
): FeatureToggles {
  const rawPackCount = partial?.bmsPackCount;
  const bmsPackCount: 0 | 1 | 2 =
    rawPackCount === 0 || rawPackCount === 1 || rawPackCount === 2 ? rawPackCount : 2;
  return {
    campinkController:
      typeof partial?.campinkController === 'boolean'
        ? partial.campinkController
        : DEFAULT_FEATURES.campinkController,
    bms: typeof partial?.bms === 'boolean' ? partial.bms : DEFAULT_FEATURES.bms,
    bmsPackCount,
    d2Can: typeof partial?.d2Can === 'boolean' ? partial.d2Can : DEFAULT_FEATURES.d2Can,
    aircon: typeof partial?.aircon === 'boolean' ? partial.aircon : DEFAULT_FEATURES.aircon,
    cctv: typeof partial?.cctv === 'boolean' ? partial.cctv : DEFAULT_FEATURES.cctv,
    zigbeeSensors: {
      livingTemp:
        typeof partial?.zigbeeSensors?.livingTemp === 'boolean'
          ? partial.zigbeeSensors.livingTemp
          : DEFAULT_ZIGBEE_TOGGLES.livingTemp,
      bunkerTemp:
        typeof partial?.zigbeeSensors?.bunkerTemp === 'boolean'
          ? partial.zigbeeSensors.bunkerTemp
          : DEFAULT_ZIGBEE_TOGGLES.bunkerTemp,
      electricRoom:
        typeof partial?.zigbeeSensors?.electricRoom === 'boolean'
          ? partial.zigbeeSensors.electricRoom
          : DEFAULT_ZIGBEE_TOGGLES.electricRoom,
      electricRoomFan:
        typeof partial?.zigbeeSensors?.electricRoomFan === 'boolean'
          ? partial.zigbeeSensors.electricRoomFan
          : DEFAULT_ZIGBEE_TOGGLES.electricRoomFan,
      outrigger:
        typeof partial?.zigbeeSensors?.outrigger === 'boolean'
          ? partial.zigbeeSensors.outrigger
          : DEFAULT_ZIGBEE_TOGGLES.outrigger,
      co:
        typeof partial?.zigbeeSensors?.co === 'boolean'
          ? partial.zigbeeSensors.co
          : DEFAULT_ZIGBEE_TOGGLES.co,
    },
  };
}

export function sanitizeEntityOverrides(raw: unknown): EntityOverrides {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: EntityOverrides = {};
  const knownKeys = new Set<string>(Object.keys(STANDARD_ENTITY_DEFAULTS));
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!knownKeys.has(k) || typeof v !== 'string') continue;
    const trimmed = v.trim();
    if (!trimmed) {
      // Explicit empty string disables an optional entity override
      out[k as EntityKey] = '';
    } else if (trimmed !== STANDARD_ENTITY_DEFAULTS[k as EntityKey]) {
      out[k as EntityKey] = trimmed;
    }
  }
  return out;
}

export function sanitizeBatteryCapacityAh(val: unknown): number {
  const n = typeof val === 'number' ? val : typeof val === 'string' ? parseFloat(val) : NaN;
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_BATTERY_CAPACITY_AH;
  return Math.max(50, Math.min(10000, Math.round(n)));
}

export function sanitizeVehicleImage(raw: unknown): VehicleImageConfig {
  if (!raw || typeof raw !== 'object') return { kind: 'default' };
  const obj = raw as Record<string, unknown>;
  const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 20) : undefined;
  if (obj.kind === 'ha' && typeof obj.path === 'string' && obj.path.trim()) {
    return { kind: 'ha', path: obj.path.trim(), ...(label ? { label } : {}) };
  }
  if (obj.kind === 'local' && typeof obj.uri === 'string' && obj.uri.trim()) {
    return { kind: 'local', uri: obj.uri.trim(), ...(label ? { label } : {}) };
  }
  return { kind: 'default' };
}

export function resolveEntityId(key: EntityKey, overrides?: EntityOverrides): string {
  if (overrides && Object.prototype.hasOwnProperty.call(overrides, key)) {
    return (overrides[key] ?? '').trim();
  }
  return STANDARD_ENTITY_DEFAULTS[key];
}

export function generateProfileId(name = 'vehicle'): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const rand = Math.random().toString(36).slice(2, 8);
  return `${slug || 'camper'}_${Date.now().toString(36)}_${rand}`;
}

export function createVehicleProfile(
  overrides: Partial<VehicleProfile> & { name: string }
): VehicleProfile {
  const now = Date.now();
  return {
    id: overrides.id?.trim() || generateProfileId(overrides.name),
    name: overrides.name.trim() || '캠핑카',
    licensePlate: (overrides.licensePlate ?? '').trim(),
    haUrl: (overrides.haUrl ?? '').trim(),
    haUrlFallback: overrides.haUrlFallback?.trim() || undefined,
    demoMode: overrides.demoMode ?? true,
    batteryCapacityAh: sanitizeBatteryCapacityAh(overrides.batteryCapacityAh),
    image: sanitizeVehicleImage(overrides.image),
    features: mergeFeatures(overrides.features),
    entityOverrides: sanitizeEntityOverrides(overrides.entityOverrides),
    createdAt: overrides.createdAt ?? now,
    updatedAt: overrides.updatedAt ?? now,
  };
}

export interface EntitySchemaField {
  key: EntityKey;
  label: string;
  placeholder: string;
}

export interface EntitySchemaGroup {
  id: 'controller' | 'bms' | 'd2' | 'aircon' | 'cctv' | 'sensors' | 'system';
  title: string;
  fields: EntitySchemaField[];
}

export const ENTITY_SCHEMA_GROUPS: EntitySchemaGroup[] = [
  {
    id: 'controller',
    title: '캠핑크 컨트롤러 (조명·전원)',
    fields: [
      { key: 'controllerStatus', label: '컨트롤러 연결 상태', placeholder: STANDARD_ENTITY_DEFAULTS.controllerStatus },
      { key: 'controllerSyncButton', label: '컨트롤러 동기화 버튼', placeholder: STANDARD_ENTITY_DEFAULTS.controllerSyncButton },
      { key: 'lightMain', label: '메인등', placeholder: STANDARD_ENTITY_DEFAULTS.lightMain },
      { key: 'lightMood', label: '무드등', placeholder: STANDARD_ENTITY_DEFAULTS.lightMood },
      { key: 'lightAwning', label: '어닝등', placeholder: STANDARD_ENTITY_DEFAULTS.lightAwning },
      { key: 'switchFridge', label: '냉장고', placeholder: STANDARD_ENTITY_DEFAULTS.switchFridge },
      { key: 'switchWaterPump', label: '물펌프', placeholder: STANDARD_ENTITY_DEFAULTS.switchWaterPump },
      { key: 'switchInverter', label: '인버터', placeholder: STANDARD_ENTITY_DEFAULTS.switchInverter },
      { key: 'switchInverter2k', label: '2K 인버터', placeholder: STANDARD_ENTITY_DEFAULTS.switchInverter2k },
      { key: 'switchCigarJack', label: '시거잭', placeholder: STANDARD_ENTITY_DEFAULTS.switchCigarJack },
      { key: 'switchTv', label: 'TV', placeholder: STANDARD_ENTITY_DEFAULTS.switchTv },
    ],
  },
  {
    id: 'bms',
    title: '배터리 · BMS',
    fields: [
      { key: 'batteryTotal', label: '총 배터리 (%)', placeholder: STANDARD_ENTITY_DEFAULTS.batteryTotal },
      { key: 'powerTotal', label: '총 전력 (W)', placeholder: STANDARD_ENTITY_DEFAULTS.powerTotal },
      { key: 'currentTotal', label: '총 전류 (A)', placeholder: STANDARD_ENTITY_DEFAULTS.currentTotal },
      { key: 'batteryPack1', label: '팩 #1 (%)', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack1 },
      { key: 'batteryPack1Voltage', label: '팩 #1 전압', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack1Voltage },
      { key: 'batteryPack1DeltaCell', label: '팩 #1 셀편차', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack1DeltaCell },
      { key: 'batteryPack1Temp', label: '팩 #1 온도', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack1Temp },
      { key: 'batteryPack1Charging', label: '팩 #1 충전 상태', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack1Charging },
      { key: 'batteryPack2', label: '팩 #2 (%)', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack2 },
      { key: 'batteryPack2Voltage', label: '팩 #2 전압', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack2Voltage },
      { key: 'batteryPack2DeltaCell', label: '팩 #2 셀편차', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack2DeltaCell },
      { key: 'batteryPack2Temp', label: '팩 #2 온도', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack2Temp },
      { key: 'batteryPack2Charging', label: '팩 #2 충전 상태', placeholder: STANDARD_ENTITY_DEFAULTS.batteryPack2Charging },
      { key: 'refreshBmsScript', label: 'BMS 새로고침 스크립트', placeholder: STANDARD_ENTITY_DEFAULTS.refreshBmsScript },
    ],
  },
  {
    id: 'd2',
    title: '난방 · D2 보일러',
    fields: [
      { key: 'd2Connected', label: 'CAN 연결 상태', placeholder: STANDARD_ENTITY_DEFAULTS.d2Connected },
      { key: 'd2Heating', label: '난방 가동 상태', placeholder: STANDARD_ENTITY_DEFAULTS.d2Heating },
      { key: 'd2State', label: '히터 상태 텍스트', placeholder: STANDARD_ENTITY_DEFAULTS.d2State },
      { key: 'd2Fault', label: '고장 코드', placeholder: STANDARD_ENTITY_DEFAULTS.d2Fault },
      { key: 'd2RoomTemp', label: '히터 실내 온도', placeholder: STANDARD_ENTITY_DEFAULTS.d2RoomTemp },
      { key: 'd2TargetTemp', label: '목표 온도', placeholder: STANDARD_ENTITY_DEFAULTS.d2TargetTemp },
      { key: 'd2HeaterTemp', label: '컨트롤러 온도', placeholder: STANDARD_ENTITY_DEFAULTS.d2HeaterTemp },
      { key: 'd2SafeToggleScript', label: '안전 토글 스크립트', placeholder: STANDARD_ENTITY_DEFAULTS.d2SafeToggleScript },
      { key: 'd2FallbackSwitch', label: '폴백 히터 스위치 (CAN 미사용 시)', placeholder: 'switch.heater_power' },
      { key: 'd2LockTimer', label: '보호 잠금 타이머', placeholder: STANDARD_ENTITY_DEFAULTS.d2LockTimer },
      { key: 'd2FreezeGuard', label: '동파방지 토글', placeholder: STANDARD_ENTITY_DEFAULTS.d2FreezeGuard },
    ],
  },
  {
    id: 'aircon',
    title: '에어컨',
    fields: [
      { key: 'climateAc', label: '에어컨 climate 엔티티', placeholder: STANDARD_ENTITY_DEFAULTS.climateAc },
    ],
  },
  {
    id: 'cctv',
    title: 'CCTV · 방범',
    fields: [
      { key: 'cameraLive', label: '라이브 카메라', placeholder: STANDARD_ENTITY_DEFAULTS.cameraLive },
      { key: 'cameraPower', label: '카메라 전원 스위치', placeholder: STANDARD_ENTITY_DEFAULTS.cameraPower },
      { key: 'cctvGuardMode', label: '방범 모드 토글', placeholder: STANDARD_ENTITY_DEFAULTS.cctvGuardMode },
      { key: 'cctvClipScript', label: '클립 저장 스크립트', placeholder: STANDARD_ENTITY_DEFAULTS.cctvClipScript },
    ],
  },
  {
    id: 'sensors',
    title: 'Zigbee 환경 · 안전 센서',
    fields: [
      { key: 'livingTemp', label: '거실 온도', placeholder: STANDARD_ENTITY_DEFAULTS.livingTemp },
      { key: 'livingHumidity', label: '거실 습도', placeholder: STANDARD_ENTITY_DEFAULTS.livingHumidity },
      { key: 'bunkerTemp', label: '벙커 온도', placeholder: STANDARD_ENTITY_DEFAULTS.bunkerTemp },
      { key: 'bunkerHumidity', label: '벙커 습도', placeholder: STANDARD_ENTITY_DEFAULTS.bunkerHumidity },
      { key: 'electricRoomTemp', label: '전기실 온도', placeholder: STANDARD_ENTITY_DEFAULTS.electricRoomTemp },
      { key: 'electricRoomHumidity', label: '전기실 습도', placeholder: STANDARD_ENTITY_DEFAULTS.electricRoomHumidity },
      { key: 'electricRoomFan', label: '전기실 환기 팬', placeholder: STANDARD_ENTITY_DEFAULTS.electricRoomFan },
      { key: 'electricRoomFanAuto', label: '환기 팬 자동 토글', placeholder: STANDARD_ENTITY_DEFAULTS.electricRoomFanAuto },
      { key: 'doorContact', label: '아웃트리거 접점 센서', placeholder: STANDARD_ENTITY_DEFAULTS.doorContact },
      { key: 'coAlarm', label: 'CO 경보 센서', placeholder: STANDARD_ENTITY_DEFAULTS.coAlarm },
      { key: 'coPpm', label: 'CO 농도 (ppm)', placeholder: STANDARD_ENTITY_DEFAULTS.coPpm },
    ],
  },
  {
    id: 'system',
    title: '시스템 · 위치 · 날씨',
    fields: [
      { key: 'piCpuTemp', label: '호스트 CPU 온도', placeholder: STANDARD_ENTITY_DEFAULTS.piCpuTemp },
      { key: 'piPowerStatus', label: '호스트 전원 상태', placeholder: STANDARD_ENTITY_DEFAULTS.piPowerStatus },
      { key: 'wifiSignal', label: 'Wi-Fi 신호 세기', placeholder: STANDARD_ENTITY_DEFAULTS.wifiSignal },
      { key: 'locationName', label: '현재 위치 텍스트', placeholder: STANDARD_ENTITY_DEFAULTS.locationName },
      { key: 'weatherDefault', label: '날씨 엔티티', placeholder: STANDARD_ENTITY_DEFAULTS.weatherDefault },
      { key: 'pushTokenTarget', label: '푸시 토큰 저장 엔티티', placeholder: STANDARD_ENTITY_DEFAULTS.pushTokenTarget },
    ],
  },
];

export const FEATURE_DESCRIPTIONS: {
  key: 'campinkController' | 'bms' | 'd2Can' | 'aircon' | 'cctv';
  label: string;
  description: string;
}[] = [
  {
    key: 'campinkController',
    label: '캠핑크 컨트롤러',
    description: '조명·전원 9채널 제어 및 상태 동기화 버튼',
  },
  {
    key: 'bms',
    label: '배터리 BMS 상세',
    description: '배터리 팩별 전압·온도·셀편차 및 밸런스 모니터링',
  },
  {
    key: 'd2Can',
    label: '에바스페커 D2 CAN 모니터',
    description: '끄면 폴백 스위치 제어 또는 히터 카드 숨김',
  },
  {
    key: 'aircon',
    label: '에어컨 제어',
    description: 'HA climate.* 엔티티 냉방·송풍·제습 제어',
  },
  {
    key: 'cctv',
    label: 'CCTV · 방범',
    description: '라이브 스트림, 스냅샷/클립, 방범 모드 토글',
  },
];
