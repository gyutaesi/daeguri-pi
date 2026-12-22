import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { createInitialDemoEntities, recalcDemoPower } from '../data/demoState';
import { callHaService, fetchHaStates } from '../services/haClient';
import { vehicleConfigStore } from '../services/profileStorage';
import { EntityMap, resolveElectricRoomEntities } from '../types/ha';
import {
  cloneDefaultFeatures,
  EntityOverrides,
  FeatureToggles,
  resolveEntityId,
} from '../types/profile';
import {
  DaeguriStatusWidget,
  DaeguriWidgetData,
  DEFAULT_WIDGET_DATA,
} from './DaeguriStatusWidget';

function parseNum(raw?: string): number | null {
  if (raw === undefined) return null;
  const n = parseFloat(raw);
  return Number.isFinite(n) ? n : null;
}

function formatNowHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function buildWidgetData(
  entities: EntityMap,
  vehicleName: string,
  mode: 'live' | 'demo' | 'error' | 'unconfigured',
  features: FeatureToggles = cloneDefaultFeatures(),
  overrides?: EntityOverrides
): DaeguriWidgetData {
  const idOf = (key: Parameters<typeof resolveEntityId>[0]) => resolveEntityId(key, overrides);
  const electricTempId =
    overrides?.electricRoomTemp !== undefined
      ? overrides.electricRoomTemp.trim()
      : resolveElectricRoomEntities(entities).temp;

  const batteryId = idOf('batteryTotal');
  const powerId = idOf('powerTotal');
  const batteryPct = Math.max(
    0,
    Math.min(100, Math.round(parseNum(batteryId ? entities[batteryId]?.state : undefined) ?? 0))
  );
  const powerW = Math.round(parseNum(powerId ? entities[powerId]?.state : undefined) ?? 0);
  const powerSign = powerW > 0 ? '+' : '';

  const livingT = features.zigbeeSensors.livingTemp
    ? parseNum(entities[idOf('livingTemp')]?.state)
    : null;
  const bunkerT = features.zigbeeSensors.bunkerTemp
    ? parseNum(entities[idOf('bunkerTemp')]?.state)
    : null;
  const indoorTemps = [livingT, bunkerT].filter((v): v is number => v !== null);
  const indoorAvg =
    indoorTemps.length > 0
      ? Math.round(indoorTemps.reduce((a, b) => a + b, 0) / indoorTemps.length)
      : null;

  const livingH = features.zigbeeSensors.livingTemp
    ? parseNum(entities[idOf('livingHumidity')]?.state)
    : null;
  const bunkerH = features.zigbeeSensors.bunkerTemp
    ? parseNum(entities[idOf('bunkerHumidity')]?.state)
    : null;
  const indoorHums = [livingH, bunkerH].filter((v): v is number => v !== null);
  const humAvg =
    indoorHums.length > 0
      ? Math.round(indoorHums.reduce((a, b) => a + b, 0) / indoorHums.length)
      : null;

  const electricT =
    features.zigbeeSensors.electricRoom && electricTempId
      ? parseNum(entities[electricTempId]?.state)
      : null;
  const electricRounded = electricT !== null ? Math.round(electricT) : null;
  const electricColor: `#${string}` =
    electricRounded === null
      ? '#686D76'
      : electricRounded >= 40
      ? '#FF4545'
      : electricRounded >= 35
      ? '#E5C138'
      : '#1FD17A';

  const moodId = idOf('lightMood');
  const guardId = idOf('cctvGuardMode');

  return {
    vehicleName: vehicleName || '캠핑카',
    statusLabel:
      mode === 'live'
        ? 'LIVE'
        : mode === 'error'
        ? '오류'
        : mode === 'unconfigured'
        ? '미설정'
        : 'DEMO',
    statusColor:
      mode === 'live'
        ? '#1FD17A'
        : mode === 'error'
        ? '#FF4545'
        : mode === 'unconfigured'
        ? '#E5C138'
        : '#4F8CFF',
    batteryPct,
    powerText: `${powerSign}${powerW}W`,
    indoorTempText: indoorAvg !== null ? `${indoorAvg}°` : '—',
    indoorHumText: humAvg !== null ? `습도 ${humAvg}%` : '실내 평균',
    electricTempText: electricRounded !== null ? `${electricRounded}°` : '—',
    electricColor,
    moodOn: Boolean(features.campinkController && moodId && entities[moodId]?.state === 'on'),
    guardOn: Boolean(features.cctv && guardId && entities[guardId]?.state === 'on'),
    updatedAt: formatNowHHMM(),
  };
}

async function fetchLiveOrDemoData(clickAction?: string): Promise<DaeguriWidgetData> {
  const { profile, secrets } = await vehicleConfigStore.load();

  if (!profile) {
    return {
      ...DEFAULT_WIDGET_DATA,
      vehicleName: '캠핑카',
      statusLabel: '미설정',
      statusColor: '#E5C138',
      updatedAt: formatNowHHMM(),
    };
  }

  const isDemo = profile.demoMode || !profile.haUrl.trim() || !secrets.token.trim();

  if (isDemo) {
    const demoEntities = recalcDemoPower(createInitialDemoEntities());
    return buildWidgetData(
      demoEntities,
      profile.name,
      'demo',
      profile.features,
      profile.entityOverrides
    );
  }

  const cfAccess = {
    cfAccessClientId: secrets.cfAccessClientId,
    cfAccessClientSecret: secrets.cfAccessClientSecret,
  };
  const moodId = resolveEntityId('lightMood', profile.entityOverrides);
  const guardId = resolveEntityId('cctvGuardMode', profile.entityOverrides);

  try {
    let states = await fetchHaStates(profile.haUrl, secrets.token, cfAccess);

    if (clickAction === 'TOGGLE_MOOD' && profile.features.campinkController && moodId) {
      const nextService = states[moodId]?.state === 'on' ? 'turn_off' : 'turn_on';
      await callHaService(
        profile.haUrl,
        secrets.token,
        'light',
        nextService,
        { entity_id: moodId },
        cfAccess
      );
      states = await fetchHaStates(profile.haUrl, secrets.token, cfAccess);
    } else if (clickAction === 'TOGGLE_GUARD' && profile.features.cctv && guardId) {
      const nextService = states[guardId]?.state === 'on' ? 'turn_off' : 'turn_on';
      await callHaService(
        profile.haUrl,
        secrets.token,
        'input_boolean',
        nextService,
        { entity_id: guardId },
        cfAccess
      );
      states = await fetchHaStates(profile.haUrl, secrets.token, cfAccess);
    }

    return buildWidgetData(states, profile.name, 'live', profile.features, profile.entityOverrides);
  } catch {
    return {
      ...DEFAULT_WIDGET_DATA,
      vehicleName: profile.name,
      statusLabel: '연결 오류',
      statusColor: '#FF4545',
      updatedAt: formatNowHHMM(),
    };
  }
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps): Promise<void> {
  const { widgetAction, clickAction, renderWidget } = props;

  switch (widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      const data = await fetchLiveOrDemoData();
      renderWidget(<DaeguriStatusWidget data={data} />);
      break;
    }
    case 'WIDGET_CLICK': {
      if (clickAction === 'OPEN_APP') break;
      const data = await fetchLiveOrDemoData(clickAction);
      renderWidget(<DaeguriStatusWidget data={data} />);
      break;
    }
    case 'WIDGET_DELETED':
    default:
      break;
  }
}
