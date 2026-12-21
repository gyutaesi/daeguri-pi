import {
  EntityKey,
  EntityOverrides,
  FeatureToggles,
  resolveEntityId,
  STANDARD_ENTITY_DEFAULTS,
} from '../types/profile';

export interface ResolvedCampinkChannel {
  key: EntityKey;
  defaultEntityId: string;
  entityId: string;
  domain: 'light' | 'switch';
  label: string;
  shortLabel: string;
  subtitle?: string;
  icon: string;
  quickControl?: boolean;
  demoWatts: number;
}

const CHANNEL_SPECS: Omit<ResolvedCampinkChannel, 'entityId' | 'defaultEntityId'>[] = [
  { key: 'lightMain', domain: 'light', label: '메인등', shortLabel: '메인등', icon: 'ceiling-light', quickControl: true, demoWatts: 24 },
  { key: 'lightMood', domain: 'light', label: '무드등', shortLabel: '무드등', icon: 'led-strip-variant', quickControl: true, demoWatts: 12 },
  { key: 'lightAwning', domain: 'light', label: '어닝등', shortLabel: '어닝등', icon: 'outdoor-lamp', quickControl: true, demoWatts: 18 },
  { key: 'switchFridge', domain: 'switch', label: '냉장고', shortLabel: '냉장고', icon: 'fridge-outline', quickControl: true, demoWatts: 52 },
  { key: 'switchInverter', domain: 'switch', label: '인버터', shortLabel: '인버터', icon: 'flash', quickControl: true, demoWatts: 185 },
  { key: 'switchInverter2k', domain: 'switch', label: '2K 인버터', shortLabel: '2K인버터', subtitle: '에어컨 전원', icon: 'lightning-bolt-circle', demoWatts: 340 },
  { key: 'switchWaterPump', domain: 'switch', label: '물펌프', shortLabel: '물펌프', icon: 'water-pump', demoWatts: 36 },
  { key: 'switchCigarJack', domain: 'switch', label: '시거잭', shortLabel: '시거잭', icon: 'power-socket-au', demoWatts: 15 },
  { key: 'switchTv', domain: 'switch', label: 'TV', shortLabel: 'TV', icon: 'television', demoWatts: 48 },
];

export const POWER_CHANNEL_KEYS: EntityKey[] = [
  'switchCigarJack',
  'switchInverter2k',
  'switchInverter',
  'switchWaterPump',
  'switchTv',
  'switchFridge',
];

export function buildCampinkChannels(overrides?: EntityOverrides): ResolvedCampinkChannel[] {
  return CHANNEL_SPECS.map((spec) => ({
    ...spec,
    defaultEntityId: STANDARD_ENTITY_DEFAULTS[spec.key],
    entityId: resolveEntityId(spec.key, overrides),
  })).filter((ch) => ch.entityId.length > 0);
}

export interface BmsPackDescriptor {
  index: 1 | 2;
  label: string;
  socId: string;
  voltageId: string;
  deltaCellId: string;
  tempId: string;
  chargingId: string;
}

export function resolveBmsPackDescriptors(
  features: FeatureToggles,
  overrides?: EntityOverrides
): BmsPackDescriptor[] {
  if (!features.bms || features.bmsPackCount === 0) return [];
  const packs: BmsPackDescriptor[] = [];
  const p1Soc = resolveEntityId('batteryPack1', overrides);
  if (features.bmsPackCount >= 1 && p1Soc) {
    packs.push({
      index: 1,
      label: '배터리 팩 #1',
      socId: p1Soc,
      voltageId: resolveEntityId('batteryPack1Voltage', overrides),
      deltaCellId: resolveEntityId('batteryPack1DeltaCell', overrides),
      tempId: resolveEntityId('batteryPack1Temp', overrides),
      chargingId: resolveEntityId('batteryPack1Charging', overrides),
    });
  }
  const p2Soc = resolveEntityId('batteryPack2', overrides);
  if (features.bmsPackCount >= 2 && p2Soc) {
    packs.push({
      index: 2,
      label: '배터리 팩 #2',
      socId: p2Soc,
      voltageId: resolveEntityId('batteryPack2Voltage', overrides),
      deltaCellId: resolveEntityId('batteryPack2DeltaCell', overrides),
      tempId: resolveEntityId('batteryPack2Temp', overrides),
      chargingId: resolveEntityId('batteryPack2Charging', overrides),
    });
  }
  return packs;
}

export function hasAnyClimateFeature(features: FeatureToggles, overrides?: EntityOverrides): boolean {
  const hasIndoor =
    features.zigbeeSensors.livingTemp || features.zigbeeSensors.bunkerTemp;
  const hasD2Fallback = Boolean(resolveEntityId('d2FallbackSwitch', overrides));
  return hasIndoor || features.d2Can || hasD2Fallback || features.aircon;
}

export function hasAnySecurityFeature(features: FeatureToggles): boolean {
  return features.cctv || features.zigbeeSensors.co || features.zigbeeSensors.outrigger;
}

export interface CoreEntityCheckGroup {
  key: string;
  label: string;
  entityKeys: EntityKey[];
  optional?: boolean;
}

export function getEnabledEntityCheckGroups(
  features: FeatureToggles,
  overrides?: EntityOverrides
): CoreEntityCheckGroup[] {
  const groups: CoreEntityCheckGroup[] = [];

  if (features.campinkController) {
    groups.push({
      key: 'campinkController',
      label: '캠핑크 컨트롤러',
      entityKeys: [
        'controllerStatus',
        'controllerSyncButton',
        'lightMain',
        'lightMood',
        'lightAwning',
        'switchFridge',
        'switchInverter',
        'switchWaterPump',
      ],
    });
  }

  if (features.bms) {
    const keys: EntityKey[] = ['batteryTotal', 'powerTotal', 'currentTotal'];
    if (features.bmsPackCount >= 1) keys.push('batteryPack1', 'batteryPack1Voltage');
    if (features.bmsPackCount >= 2) keys.push('batteryPack2', 'batteryPack2Voltage');
    groups.push({ key: 'bms', label: '배터리 · BMS', entityKeys: keys });
  }

  if (features.d2Can) {
    groups.push({
      key: 'd2Can',
      label: 'D2 CAN 보일러',
      entityKeys: ['d2Connected', 'd2Heating', 'd2State', 'd2TargetTemp'],
    });
  } else if (resolveEntityId('d2FallbackSwitch', overrides)) {
    groups.push({
      key: 'd2Fallback',
      label: '히터 폴백 스위치',
      entityKeys: ['d2FallbackSwitch'],
    });
  }

  if (features.aircon) {
    groups.push({
      key: 'aircon',
      label: '에어컨',
      entityKeys: ['climateAc'],
    });
  }

  if (features.cctv) {
    groups.push({
      key: 'cctv',
      label: 'CCTV · 방범',
      entityKeys: ['cameraLive', 'cameraPower', 'cctvGuardMode'],
    });
  }

  const sensorKeys: EntityKey[] = [];
  if (features.zigbeeSensors.livingTemp) sensorKeys.push('livingTemp', 'livingHumidity');
  if (features.zigbeeSensors.bunkerTemp) sensorKeys.push('bunkerTemp', 'bunkerHumidity');
  if (features.zigbeeSensors.electricRoom) sensorKeys.push('electricRoomTemp', 'electricRoomHumidity');
  if (features.zigbeeSensors.electricRoomFan) sensorKeys.push('electricRoomFan');
  if (features.zigbeeSensors.outrigger) sensorKeys.push('doorContact');
  if (features.zigbeeSensors.co) sensorKeys.push('coAlarm', 'coPpm');

  if (sensorKeys.length > 0) {
    groups.push({
      key: 'zigbeeSensors',
      label: 'Zigbee 센서',
      entityKeys: sensorKeys,
      optional: true,
    });
  }

  return groups;
}
