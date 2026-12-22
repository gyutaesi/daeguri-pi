import { COLORS } from '../theme/tokens';
import { ENTITIES } from '../types/ha';
import {
  cloneDefaultFeatures,
  EntityOverrides,
  FeatureToggles,
  resolveEntityId,
} from '../types/profile';
import type { HistorySeriesConfig } from '../components/HistoryChartModal';

export function buildBatteryHistorySeries(
  features: FeatureToggles = cloneDefaultFeatures(),
  overrides?: EntityOverrides
): HistorySeriesConfig[] {
  const idOf = (k: Parameters<typeof resolveEntityId>[0]) => resolveEntityId(k, overrides);
  const socMetrics = [
    ...(idOf('batteryTotal')
      ? [{
          id: 'total_bat',
          label: '평균',
          entityId: idOf('batteryTotal'),
          unit: '%',
          color: COLORS.ok,
          axis: 'left' as const,
          decimals: 1,
          minFloor: 0,
          maxCeil: 100,
          demoBase: 85,
          demoAmp: 8,
          demoPhase: 0,
        }]
      : []),
    ...(features.bms && features.bmsPackCount >= 1 && idOf('batteryPack1')
      ? [{
          id: 'pack1_bat',
          label: '팩 #1',
          entityId: idOf('batteryPack1'),
          unit: '%',
          color: COLORS.active,
          axis: 'left' as const,
          decimals: 1,
          minFloor: 0,
          maxCeil: 100,
          demoBase: 86,
          demoAmp: 7.5,
          demoPhase: 0.3,
        }]
      : []),
    ...(features.bms && features.bmsPackCount >= 2 && idOf('batteryPack2')
      ? [{
          id: 'pack2_bat',
          label: '팩 #2',
          entityId: idOf('batteryPack2'),
          unit: '%',
          color: COLORS.warn,
          axis: 'left' as const,
          decimals: 1,
          minFloor: 0,
          maxCeil: 100,
          demoBase: 84,
          demoAmp: 8.4,
          demoPhase: -0.3,
        }]
      : []),
  ];

  const powerMetrics = [
    ...(idOf('powerTotal')
      ? [{
          id: 'total_power',
          label: '전력',
          entityId: idOf('powerTotal'),
          unit: 'W',
          color: COLORS.active,
          axis: 'left' as const,
          decimals: 0,
          signed: true,
          demoBase: -110,
          demoAmp: 190,
          demoPhase: 0.5,
        }]
      : []),
    ...(idOf('currentTotal')
      ? [{
          id: 'total_current',
          label: '전류',
          entityId: idOf('currentTotal'),
          unit: 'A',
          color: COLORS.warn,
          axis: 'right' as const,
          dashed: true,
          decimals: 1,
          signed: true,
          demoBase: -8.3,
          demoAmp: 14.2,
          demoPhase: 0.5,
        }]
      : []),
  ];

  const bmsMetrics = [
    ...(features.bms && features.bmsPackCount >= 1 && idOf('batteryPack1Voltage')
      ? [{
          id: 'pack1_volt',
          label: '팩 #1 전압',
          entityId: idOf('batteryPack1Voltage'),
          unit: 'V',
          color: COLORS.ok,
          axis: 'left' as const,
          decimals: 2,
          demoBase: 13.26,
          demoAmp: 0.22,
          demoPhase: 0.1,
        }]
      : []),
    ...(features.bms && features.bmsPackCount >= 2 && idOf('batteryPack2Voltage')
      ? [{
          id: 'pack2_volt',
          label: '팩 #2 전압',
          entityId: idOf('batteryPack2Voltage'),
          unit: 'V',
          color: COLORS.active,
          axis: 'left' as const,
          decimals: 2,
          demoBase: 13.24,
          demoAmp: 0.23,
          demoPhase: -0.1,
        }]
      : []),
    ...(features.bms && features.bmsPackCount >= 1 && idOf('batteryPack1Temp')
      ? [{
          id: 'pack1_temp',
          label: '팩 온도',
          entityId: idOf('batteryPack1Temp'),
          unit: '°',
          color: COLORS.heat,
          axis: 'right' as const,
          dashed: true,
          decimals: 1,
          demoBase: 18,
          demoAmp: 3.2,
          demoPhase: 1.1,
        }]
      : []),
    ...(features.zigbeeSensors.electricRoom && idOf('electricRoomTemp')
      ? [{
          id: 'electric_room_temp_bat',
          label: '전기실 온도',
          entityId: idOf('electricRoomTemp'),
          unit: '°',
          color: COLORS.warn,
          axis: 'right' as const,
          dashed: true,
          decimals: 1,
          demoBase: 26.4,
          demoAmp: 3.8,
          demoPhase: 0.6,
        }]
      : []),
  ];

  const out: HistorySeriesConfig[] = [];
  if (socMetrics.length > 0) out.push({ key: 'battery_soc', label: '잔량 (%)', metrics: socMetrics });
  if (powerMetrics.length > 0) out.push({ key: 'battery_power', label: '전력 · 전류', metrics: powerMetrics });
  if (bmsMetrics.length > 0) out.push({ key: 'battery_bms', label: '전압 · 온도', metrics: bmsMetrics });
  return out;
}

export function buildClimateHistorySeries(
  features: FeatureToggles = cloneDefaultFeatures(),
  overrides?: EntityOverrides
): HistorySeriesConfig[] {
  const idOf = (k: Parameters<typeof resolveEntityId>[0]) => resolveEntityId(k, overrides);
  const livingTemp = features.zigbeeSensors.livingTemp ? idOf('livingTemp') : '';
  const bunkerTemp = features.zigbeeSensors.bunkerTemp ? idOf('bunkerTemp') : '';
  const livingHum = features.zigbeeSensors.livingTemp ? idOf('livingHumidity') : '';
  const bunkerHum = features.zigbeeSensors.bunkerTemp ? idOf('bunkerHumidity') : '';
  const heaterTemp = features.d2Can ? idOf('d2HeaterTemp') : '';

  const combinedMetrics = [
    ...(livingTemp
      ? [{
          id: 'comb_living_temp',
          label: '거실 온도',
          entityId: livingTemp,
          unit: '°',
          color: COLORS.heat,
          axis: 'left' as const,
          decimals: 1,
          demoBase: 21,
          demoAmp: 2.6,
          demoPhase: 0,
        }]
      : []),
    ...(bunkerTemp
      ? [{
          id: 'comb_bunker_temp',
          label: '벙커 온도',
          entityId: bunkerTemp,
          unit: '°',
          color: COLORS.warn,
          axis: 'left' as const,
          decimals: 1,
          demoBase: 22.8,
          demoAmp: 2.8,
          demoPhase: 0.35,
        }]
      : []),
    ...(livingHum
      ? [{
          id: 'comb_hum',
          label: '거실 습도',
          entityId: livingHum,
          unit: '%',
          color: COLORS.active,
          axis: 'right' as const,
          dashed: true,
          decimals: 0,
          minFloor: 20,
          maxCeil: 80,
          demoBase: 48,
          demoAmp: 7,
          demoPhase: 1.6,
        }]
      : []),
    ...(bunkerHum
      ? [{
          id: 'comb_bunker_hum',
          label: '벙커 습도',
          entityId: bunkerHum,
          unit: '%',
          color: COLORS.ok,
          axis: 'right' as const,
          dashed: true,
          decimals: 0,
          minFloor: 20,
          maxCeil: 80,
          demoBase: 43,
          demoAmp: 6.2,
          demoPhase: 1.2,
        }]
      : []),
  ];

  const tempMetrics = [
    ...(livingTemp
      ? [{
          id: 'living_temp',
          label: '거실',
          entityId: livingTemp,
          unit: '°',
          color: COLORS.heat,
          axis: 'left' as const,
          decimals: 1,
          demoBase: 21,
          demoAmp: 2.6,
          demoPhase: 0,
        }]
      : []),
    ...(bunkerTemp
      ? [{
          id: 'bunker_temp',
          label: '벙커',
          entityId: bunkerTemp,
          unit: '°',
          color: COLORS.warn,
          axis: 'left' as const,
          decimals: 1,
          demoBase: 22.8,
          demoAmp: 2.8,
          demoPhase: 0.35,
        }]
      : []),
    ...(heaterTemp
      ? [{
          id: 'heater_temp',
          label: '보일러',
          entityId: heaterTemp,
          unit: '°',
          color: COLORS.ok,
          axis: 'left' as const,
          dashed: true,
          decimals: 1,
          demoBase: 26,
          demoAmp: 5.5,
          demoPhase: -0.4,
        }]
      : []),
  ];

  const humMetrics = [
    ...(livingHum
      ? [{
          id: 'living_hum',
          label: '거실',
          entityId: livingHum,
          unit: '%',
          color: COLORS.active,
          axis: 'left' as const,
          decimals: 1,
          minFloor: 20,
          maxCeil: 80,
          demoBase: 48,
          demoAmp: 7,
          demoPhase: 0.2,
        }]
      : []),
    ...(bunkerHum
      ? [{
          id: 'bunker_hum',
          label: '벙커',
          entityId: bunkerHum,
          unit: '%',
          color: COLORS.ok,
          axis: 'left' as const,
          decimals: 1,
          minFloor: 20,
          maxCeil: 80,
          demoBase: 43,
          demoAmp: 6.2,
          demoPhase: 1.2,
        }]
      : []),
  ];

  const out: HistorySeriesConfig[] = [];
  if (combinedMetrics.length > 0) out.push({ key: 'combined', label: '통합', metrics: combinedMetrics });
  if (tempMetrics.length > 0) out.push({ key: 'temp_all', label: '온도 상세', metrics: tempMetrics });
  if (humMetrics.length > 0) out.push({ key: 'hum_all', label: '습도 상세', metrics: humMetrics });
  return out;
}

export const BATTERY_HISTORY_SERIES: HistorySeriesConfig[] = [
  {
    key: 'battery_soc',
    label: '잔량 (%)',
    metrics: [
      {
        id: 'total_bat',
        label: '평균',
        entityId: ENTITIES.batteryTotal,
        unit: '%',
        color: COLORS.ok,
        axis: 'left',
        decimals: 1,
        minFloor: 0,
        maxCeil: 100,
        demoBase: 85,
        demoAmp: 8,
        demoPhase: 0,
      },
      {
        id: 'pack1_bat',
        label: '팩 #1',
        entityId: ENTITIES.batteryPack1,
        unit: '%',
        color: COLORS.active,
        axis: 'left',
        decimals: 1,
        minFloor: 0,
        maxCeil: 100,
        demoBase: 86,
        demoAmp: 7.5,
        demoPhase: 0.3,
      },
      {
        id: 'pack2_bat',
        label: '팩 #2',
        entityId: ENTITIES.batteryPack2,
        unit: '%',
        color: COLORS.warn,
        axis: 'left',
        decimals: 1,
        minFloor: 0,
        maxCeil: 100,
        demoBase: 84,
        demoAmp: 8.4,
        demoPhase: -0.3,
      },
    ],
  },
  {
    key: 'battery_power',
    label: '전력 · 전류',
    metrics: [
      {
        id: 'total_power',
        label: '전력',
        entityId: ENTITIES.powerTotal,
        unit: 'W',
        color: COLORS.active,
        axis: 'left',
        decimals: 0,
        signed: true,
        demoBase: -110,
        demoAmp: 190,
        demoPhase: 0.5,
      },
      {
        id: 'total_current',
        label: '전류',
        entityId: ENTITIES.currentTotal,
        unit: 'A',
        color: COLORS.warn,
        axis: 'right',
        dashed: true,
        decimals: 1,
        signed: true,
        demoBase: -8.3,
        demoAmp: 14.2,
        demoPhase: 0.5,
      },
    ],
  },
  {
    key: 'battery_bms',
    label: '전압 · 온도',
    metrics: [
      {
        id: 'pack1_volt',
        label: '팩 #1 전압',
        entityId: ENTITIES.batteryPack1Voltage,
        unit: 'V',
        color: COLORS.ok,
        axis: 'left',
        decimals: 2,
        demoBase: 13.26,
        demoAmp: 0.22,
        demoPhase: 0.1,
      },
      {
        id: 'pack2_volt',
        label: '팩 #2 전압',
        entityId: ENTITIES.batteryPack2Voltage,
        unit: 'V',
        color: COLORS.active,
        axis: 'left',
        decimals: 2,
        demoBase: 13.24,
        demoAmp: 0.23,
        demoPhase: -0.1,
      },
      {
        id: 'pack1_temp',
        label: '팩 온도',
        entityId: ENTITIES.batteryPack1Temp,
        unit: '°',
        color: COLORS.heat,
        axis: 'right',
        dashed: true,
        decimals: 1,
        demoBase: 18,
        demoAmp: 3.2,
        demoPhase: 1.1,
      },
      {
        id: 'electric_room_temp_bat',
        label: '전기실 온도',
        entityId: ENTITIES.electricRoomTemp,
        unit: '°',
        color: COLORS.warn,
        axis: 'right',
        dashed: true,
        decimals: 1,
        demoBase: 26.4,
        demoAmp: 3.8,
        demoPhase: 0.6,
      },
    ],
  },
];

export const CLIMATE_HISTORY_SERIES: HistorySeriesConfig[] = [
  {
    key: 'combined',
    label: '통합',
    metrics: [
      {
        id: 'comb_living_temp',
        label: '거실 온도',
        entityId: ENTITIES.livingTemp,
        unit: '°',
        color: COLORS.heat,
        axis: 'left',
        decimals: 1,
        demoBase: 21,
        demoAmp: 2.6,
        demoPhase: 0,
      },
      {
        id: 'comb_bunker_temp',
        label: '벙커 온도',
        entityId: ENTITIES.bunkerTemp,
        unit: '°',
        color: COLORS.warn,
        axis: 'left',
        decimals: 1,
        demoBase: 22.8,
        demoAmp: 2.8,
        demoPhase: 0.35,
      },
      {
        id: 'comb_hum',
        label: '거실 습도',
        entityId: ENTITIES.livingHumidity,
        unit: '%',
        color: COLORS.active,
        axis: 'right',
        dashed: true,
        decimals: 0,
        minFloor: 20,
        maxCeil: 80,
        demoBase: 48,
        demoAmp: 7,
        demoPhase: 1.6,
      },
      {
        id: 'comb_bunker_hum',
        label: '벙커 습도',
        entityId: ENTITIES.bunkerHumidity,
        unit: '%',
        color: COLORS.ok,
        axis: 'right',
        dashed: true,
        decimals: 0,
        minFloor: 20,
        maxCeil: 80,
        demoBase: 43,
        demoAmp: 6.2,
        demoPhase: 1.2,
      },
    ],
  },
  {
    key: 'temp_all',
    label: '온도 상세',
    metrics: [
      {
        id: 'living_temp',
        label: '거실',
        entityId: ENTITIES.livingTemp,
        unit: '°',
        color: COLORS.heat,
        axis: 'left',
        decimals: 1,
        demoBase: 21,
        demoAmp: 2.6,
        demoPhase: 0,
      },
      {
        id: 'bunker_temp',
        label: '벙커',
        entityId: ENTITIES.bunkerTemp,
        unit: '°',
        color: COLORS.warn,
        axis: 'left',
        decimals: 1,
        demoBase: 22.8,
        demoAmp: 2.8,
        demoPhase: 0.35,
      },
      {
        id: 'heater_temp',
        label: '보일러',
        entityId: ENTITIES.d2HeaterTemp,
        unit: '°',
        color: COLORS.ok,
        axis: 'left',
        dashed: true,
        decimals: 1,
        demoBase: 26,
        demoAmp: 5.5,
        demoPhase: -0.4,
      },
    ],
  },
  {
    key: 'hum_all',
    label: '습도 상세',
    metrics: [
      {
        id: 'living_hum',
        label: '거실',
        entityId: ENTITIES.livingHumidity,
        unit: '%',
        color: COLORS.active,
        axis: 'left',
        decimals: 1,
        minFloor: 20,
        maxCeil: 80,
        demoBase: 48,
        demoAmp: 7,
        demoPhase: 0.2,
      },
      {
        id: 'bunker_hum',
        label: '벙커',
        entityId: ENTITIES.bunkerHumidity,
        unit: '%',
        color: COLORS.ok,
        axis: 'left',
        decimals: 1,
        minFloor: 20,
        maxCeil: 80,
        demoBase: 43,
        demoAmp: 6.2,
        demoPhase: 1.2,
      },
    ],
  },
];
