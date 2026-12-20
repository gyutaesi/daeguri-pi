import React from 'react';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { createInitialDemoEntities, recalcDemoPower } from '../data/demoState';
import { callHaService, fetchHaStates } from '../services/haClient';
import { loadAppPreferences, loadSettings } from '../services/storage';
import { ENTITIES, EntityMap, resolveElectricRoomEntities } from '../types/ha';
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
  mode: 'live' | 'demo' | 'error'
): DaeguriWidgetData {
  const electricIds = resolveElectricRoomEntities(entities);

  const batteryPct = Math.max(
    0,
    Math.min(100, Math.round(parseNum(entities[ENTITIES.batteryTotal]?.state) ?? 85))
  );
  const powerW = Math.round(parseNum(entities[ENTITIES.powerTotal]?.state) ?? 0);
  const powerSign = powerW > 0 ? '+' : '';

  const livingT = parseNum(entities[ENTITIES.livingTemp]?.state);
  const bunkerT = parseNum(entities[ENTITIES.bunkerTemp]?.state);
  const indoorTemps = [livingT, bunkerT].filter((v): v is number => v !== null);
  const indoorAvg =
    indoorTemps.length > 0
      ? Math.round(indoorTemps.reduce((a, b) => a + b, 0) / indoorTemps.length)
      : null;

  const livingH = parseNum(entities[ENTITIES.livingHumidity]?.state);
  const bunkerH = parseNum(entities[ENTITIES.bunkerHumidity]?.state);
  const indoorHums = [livingH, bunkerH].filter((v): v is number => v !== null);
  const humAvg =
    indoorHums.length > 0
      ? Math.round(indoorHums.reduce((a, b) => a + b, 0) / indoorHums.length)
      : null;

  const electricT = parseNum(entities[electricIds.temp]?.state);
  const electricRounded = electricT !== null ? Math.round(electricT) : null;
  const electricColor: `#${string}` =
    electricRounded === null
      ? '#686D76'
      : electricRounded >= 40
      ? '#FF4545'
      : electricRounded >= 35
      ? '#E5C138'
      : '#1FD17A';

  return {
    vehicleName: vehicleName || '데구리',
    statusLabel: mode === 'live' ? 'LIVE' : mode === 'error' ? '오류' : 'DEMO',
    statusColor: mode === 'live' ? '#1FD17A' : mode === 'error' ? '#FF4545' : '#4F8CFF',
    batteryPct,
    powerText: `${powerSign}${powerW}W`,
    indoorTempText: indoorAvg !== null ? `${indoorAvg}°` : '—',
    indoorHumText: humAvg !== null ? `습도 ${humAvg}%` : '실내 평균',
    electricTempText: electricRounded !== null ? `${electricRounded}°` : '—',
    electricColor,
    moodOn: entities[ENTITIES.lightMood]?.state === 'on',
    guardOn: entities[ENTITIES.cctvGuardMode]?.state === 'on',
    updatedAt: formatNowHHMM(),
  };
}

async function fetchLiveOrDemoData(clickAction?: string): Promise<DaeguriWidgetData> {
  const [settings, prefs] = await Promise.all([loadSettings(), loadAppPreferences()]);
  const vehicleName = prefs.vehicleName || '데구리';
  const isDemo = settings.demoMode || !settings.token.trim();

  if (isDemo) {
    const demoEntities = recalcDemoPower(createInitialDemoEntities());
    return buildWidgetData(demoEntities, vehicleName, 'demo');
  }

  const cfAccess = {
    cfAccessClientId: settings.cfAccessClientId,
    cfAccessClientSecret: settings.cfAccessClientSecret,
  };

  try {
    let states = await fetchHaStates(settings.haUrl, settings.token, cfAccess);

    if (clickAction === 'TOGGLE_MOOD') {
      const nextService = states[ENTITIES.lightMood]?.state === 'on' ? 'turn_off' : 'turn_on';
      await callHaService(
        settings.haUrl,
        settings.token,
        'light',
        nextService,
        { entity_id: ENTITIES.lightMood },
        cfAccess
      );
      states = await fetchHaStates(settings.haUrl, settings.token, cfAccess);
    } else if (clickAction === 'TOGGLE_GUARD') {
      const nextService = states[ENTITIES.cctvGuardMode]?.state === 'on' ? 'turn_off' : 'turn_on';
      await callHaService(
        settings.haUrl,
        settings.token,
        'input_boolean',
        nextService,
        { entity_id: ENTITIES.cctvGuardMode },
        cfAccess
      );
      states = await fetchHaStates(settings.haUrl, settings.token, cfAccess);
    }

    return buildWidgetData(states, vehicleName, 'live');
  } catch {
    return {
      ...DEFAULT_WIDGET_DATA,
      vehicleName,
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
