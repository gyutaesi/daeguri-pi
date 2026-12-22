import { AlertCandidate, AppAlert } from '../types/alerts';
import { ENTITIES, EntityMap, resolveElectricRoomEntities } from '../types/ha';
import {
  cloneDefaultFeatures,
  EntityOverrides,
  FeatureToggles,
  resolveEntityId,
} from '../types/profile';

export const BATTERY_LOW_PCT = 20;
export const PI_TEMP_HIGH_C = 70;
export const ELECTRIC_ROOM_TEMP_WARN_C = 35;
export const ELECTRIC_ROOM_TEMP_HIGH_C = 40;
export const CO_PPM_HIGH = 30;
export const SENSOR_BATTERY_LOW_PCT = 15;

function parseNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = parseFloat(val);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function stateOf(map: EntityMap, id: string): string | undefined {
  return map[id]?.state;
}

function isUnavailable(state?: string): boolean {
  if (!state) return true;
  const lower = state.toLowerCase();
  return lower === 'unknown' || lower === 'unavailable' || lower === '';
}

export function isD2Fault(state?: string): boolean {
  if (isUnavailable(state)) return false;
  const trimmed = state!.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (['0', '00', 'none', 'ok', 'normal', '정상'].includes(lower)) return false;
  // e.g. "00 (정상)" or "0 - no fault"
  if (/^0+(\s|\()/.test(trimmed) || /no\s*fault|정상/i.test(trimmed)) return false;
  return true;
}

export function isControllerDisconnected(state?: string): boolean {
  if (isUnavailable(state)) return false;
  return /(끊|disconnect|offline|error|실패|미연결|timeout)/i.test(state!);
}

export function extractAlertsFromTransition(
  prev: EntityMap,
  next: EntityMap,
  options?: {
    features?: FeatureToggles;
    entityOverrides?: EntityOverrides;
    batteryCapacityAh?: number;
  }
): AlertCandidate[] {
  const out: AlertCandidate[] = [];
  const features = options?.features ?? cloneDefaultFeatures();
  const overrides = options?.entityOverrides;
  const capacityLabel = options?.batteryCapacityAh
    ? `${options.batteryCapacityAh.toLocaleString('ko-KR')}Ah `
    : '';
  const idOf = (key: Parameters<typeof resolveEntityId>[0]) => resolveEntityId(key, overrides);

  const push = (c: AlertCandidate) => {
    out.push(c);
  };

  // 1. CO alarm binary sensor
  const coAlarmId = idOf('coAlarm');
  if (features.zigbeeSensors.co && coAlarmId) {
    const p = stateOf(prev, coAlarmId);
    const n = stateOf(next, coAlarmId);
    if (p !== undefined && n !== undefined && p !== n) {
      if (n === 'on') {
        push({
          key: 'co_alarm_on',
          severity: 'danger',
          title: 'CO 일산화탄소 경보',
          body: '즉시 환기하고 대피하세요. (CO 경보기 감지)',
          section: 'security',
          entityId: coAlarmId,
        });
      } else if (p === 'on') {
        push({
          key: 'co_alarm_off',
          severity: 'ok',
          title: 'CO 경보 해제',
          body: 'CO 농도가 정상 범위로 돌아왔습니다.',
          section: 'security',
          entityId: coAlarmId,
        });
      }
    }
  }

  // 2. CO ppm numeric threshold
  const coPpmId = idOf('coPpm');
  if (features.zigbeeSensors.co && coPpmId) {
    const p = parseNum(stateOf(prev, coPpmId));
    const n = parseNum(stateOf(next, coPpmId));
    if (p !== null && n !== null) {
      if (p <= CO_PPM_HIGH && n > CO_PPM_HIGH) {
        push({
          key: 'co_ppm_high',
          severity: 'danger',
          title: `CO 농도 ${CO_PPM_HIGH}ppm 초과`,
          body: `현재 ${Math.round(n)}ppm · 창문을 열고 환기하세요.`,
          section: 'security',
          entityId: coPpmId,
        });
      } else if (p > CO_PPM_HIGH && n <= CO_PPM_HIGH) {
        push({
          key: 'co_ppm_ok',
          severity: 'ok',
          title: 'CO 농도 정상화',
          body: `현재 ${Math.round(n)}ppm`,
          section: 'security',
          entityId: coPpmId,
        });
      }
    }
  }

  // 3. Outrigger / door contact: off = folded, on = extended
  const outriggerId = idOf('doorContact');
  if (features.zigbeeSensors.outrigger && outriggerId) {
    const p = stateOf(prev, outriggerId);
    const n = stateOf(next, outriggerId);
    if (p !== undefined && n !== undefined && p !== n) {
      if (p !== 'on' && n === 'on') {
        push({
          key: 'outrigger_extended',
          severity: 'warn',
          title: '아웃트리거 펼침 감지',
          body: '출발 전 아웃트리거 접힘 상태를 확인하세요.',
          section: 'security',
          entityId: outriggerId,
        });
      } else if (p === 'on' && n !== 'on') {
        push({
          key: 'outrigger_folded',
          severity: 'ok',
          title: '아웃트리거 접힘 확인',
          body: '아웃트리거가 접힌 상태입니다.',
          section: 'security',
          entityId: outriggerId,
        });
      }
    }
  }

  // 4. D2 heater fault code
  const d2FaultId = idOf('d2Fault');
  if (features.d2Can && d2FaultId) {
    const p = stateOf(prev, d2FaultId);
    const n = stateOf(next, d2FaultId);
    if (p !== undefined && n !== undefined && p !== n) {
      const pFault = isD2Fault(p);
      const nFault = isD2Fault(n);
      if (!pFault && nFault) {
        push({
          key: 'd2_fault',
          severity: 'danger',
          title: 'D2 히터 고장 코드 감지',
          body: `고장 코드 ${n} · 히터 상태를 확인하세요.`,
          section: 'climate',
          entityId: d2FaultId,
        });
      } else if (pFault && !nFault) {
        push({
          key: 'd2_fault_cleared',
          severity: 'ok',
          title: 'D2 히터 고장 해제',
          body: '히터 고장 코드가 정상으로 돌아왔습니다.',
          section: 'climate',
          entityId: d2FaultId,
        });
      }
    }
  }

  // 5. D2 heating on/off (ignore unknown/unavailable transitions from CAN monitor sleep)
  const d2HeatingId = idOf('d2Heating');
  if (features.d2Can && d2HeatingId) {
    const p = stateOf(prev, d2HeatingId);
    const n = stateOf(next, d2HeatingId);
    if (!isUnavailable(p) && !isUnavailable(n) && p !== n) {
      const freezeGuardId = idOf('d2FreezeGuard');
      const freezeOn = freezeGuardId ? stateOf(next, freezeGuardId) === 'on' : false;
      const freezeSuffix = freezeOn ? ' (동파 방지 자동화 켜짐)' : '';
      if (p !== 'on' && n === 'on') {
        const target = stateOf(next, idOf('d2TargetTemp'));
        push({
          key: 'd2_heating_on',
          severity: 'info',
          title: '보일러 가동 시작',
          body: target
            ? `목표 온도 ${target}°C로 난방을 시작했습니다.${freezeSuffix}`
            : `난방 가동이 시작되었습니다.${freezeSuffix}`,
          section: 'climate',
          entityId: d2HeatingId,
        });
      } else if (p === 'on' && n !== 'on') {
        push({
          key: 'd2_heating_off',
          severity: 'info',
          title: '보일러 정지',
          body: `난방 가동이 정지되었습니다. 쿨다운 상태를 확인하세요.${freezeSuffix}`,
          section: 'climate',
          entityId: d2HeatingId,
        });
      }
    }
  }

  // 7. Main battery thresholds
  const batteryTotalId = idOf('batteryTotal');
  if (features.bms && batteryTotalId) {
    const p = parseNum(stateOf(prev, batteryTotalId));
    const n = parseNum(stateOf(next, batteryTotalId));
    if (p !== null && n !== null) {
      if (p > BATTERY_LOW_PCT && n <= BATTERY_LOW_PCT) {
        push({
          key: 'battery_low',
          severity: 'warn',
          title: `배터리 ${BATTERY_LOW_PCT}% 이하`,
          body: `현재 ${Math.round(n)}% · 전원 사용을 줄이거나 충전하세요.`,
          section: 'power',
          entityId: batteryTotalId,
        });
      } else if (p <= BATTERY_LOW_PCT && n > BATTERY_LOW_PCT) {
        push({
          key: 'battery_recovered',
          severity: 'ok',
          title: '배터리 잔량 회복',
          body: `현재 ${Math.round(n)}%`,
          section: 'power',
          entityId: batteryTotalId,
        });
      }
      if (p < 100 && n >= 100) {
        push({
          key: 'battery_full',
          severity: 'ok',
          title: '배터리 100% 만충',
          body: `${capacityLabel}배터리가 만충 상태에 도달했습니다.`,
          section: 'power',
          entityId: batteryTotalId,
        });
      }
    }
  }

  // 8. Raspberry Pi CPU temperature
  const piCpuId = idOf('piCpuTemp');
  if (piCpuId) {
    const p = parseNum(stateOf(prev, piCpuId));
    const n = parseNum(stateOf(next, piCpuId));
    if (p !== null && n !== null) {
      if (p < PI_TEMP_HIGH_C && n >= PI_TEMP_HIGH_C) {
        push({
          key: 'pi_temp_high',
          severity: 'danger',
          title: `호스트 CPU ${Math.round(n)}°C`,
          body: `${PI_TEMP_HIGH_C}°C 이상 · 과열 주의. 환기 상태를 확인하세요.`,
          section: 'system',
          entityId: piCpuId,
        });
      } else if (p >= PI_TEMP_HIGH_C && n < PI_TEMP_HIGH_C) {
        push({
          key: 'pi_temp_ok',
          severity: 'ok',
          title: '호스트 CPU 정상화',
          body: `현재 ${Math.round(n)}°C`,
          section: 'system',
          entityId: piCpuId,
        });
      }
    }
  }

  // 8b. Electrical room temperature overheat alert (>= 40°C)
  if (features.zigbeeSensors.electricRoom) {
    const overrideTemp = overrides?.electricRoomTemp;
    const electricTempId =
      overrideTemp !== undefined ? overrideTemp.trim() : resolveElectricRoomEntities(next).temp;
    if (electricTempId) {
      const p = parseNum(stateOf(prev, electricTempId));
      const n = parseNum(stateOf(next, electricTempId));
      if (p !== null && n !== null) {
        if (p < ELECTRIC_ROOM_TEMP_HIGH_C && n >= ELECTRIC_ROOM_TEMP_HIGH_C) {
          push({
            key: 'electric_room_temp_high',
            severity: 'danger',
            title: `전기실 온도 ${Math.round(n)}°C`,
            body: `${ELECTRIC_ROOM_TEMP_HIGH_C}°C 이상 · 전기실 환기 및 배기팬을 확인하세요.`,
            section: 'system',
            entityId: electricTempId,
          });
        } else if (p >= ELECTRIC_ROOM_TEMP_HIGH_C && n < ELECTRIC_ROOM_TEMP_HIGH_C) {
          push({
            key: 'electric_room_temp_ok',
            severity: 'ok',
            title: '전기실 온도 정상화',
            body: `현재 ${Math.round(n)}°C`,
            section: 'system',
            entityId: electricTempId,
          });
        }
      }
    }
  }

  // 9. Campink controller connection status
  const controllerStatusId = idOf('controllerStatus');
  if (features.campinkController && controllerStatusId) {
    const p = stateOf(prev, controllerStatusId);
    const n = stateOf(next, controllerStatusId);
    if (p !== undefined && n !== undefined && p !== n) {
      const pDown = isControllerDisconnected(p);
      const nDown = isControllerDisconnected(n);
      if (!pDown && nDown) {
        push({
          key: 'controller_disconnected',
          severity: 'danger',
          title: '캠핑크 컨트롤러 통신 끊김',
          body: '실내 조명·스위치 제어가 지연될 수 있습니다.',
          section: 'system',
          entityId: controllerStatusId,
        });
      } else if (pDown && !nDown) {
        push({
          key: 'controller_reconnected',
          severity: 'ok',
          title: '캠핑크 컨트롤러 연결 복구',
          body: '컨트롤러 통신이 정상으로 돌아왔습니다.',
          section: 'system',
          entityId: controllerStatusId,
        });
      }
    }
  }

  // 10. Zigbee sensor battery low (respect toggles & overrides)
  const sensorBatList: { entityId: string; label: string }[] = [
    ...(features.zigbeeSensors.co ? [{ entityId: idOf('coBattery'), label: 'CO 경보기' }] : []),
    ...(features.zigbeeSensors.outrigger ? [{ entityId: idOf('outriggerBattery'), label: '아웃트리거' }] : []),
    ...(features.zigbeeSensors.livingTemp ? [{ entityId: idOf('livingBattery'), label: '거실 온습도' }] : []),
    ...(features.zigbeeSensors.bunkerTemp ? [{ entityId: idOf('bunkerBattery'), label: '벙커 온습도' }] : []),
    ...(features.zigbeeSensors.electricRoom ? [{ entityId: idOf('electricRoomBattery'), label: '전기실 온습도' }] : []),
    ...(features.d2Can ? [{ entityId: idOf('d2BotBattery'), label: '보일러 스위치봇' }] : []),
  ].filter((item) => item.entityId.length > 0);

  for (const sensor of sensorBatList) {
    const p = parseNum(stateOf(prev, sensor.entityId));
    const n = parseNum(stateOf(next, sensor.entityId));
    if (p === null || n === null) continue;
    if (p > SENSOR_BATTERY_LOW_PCT && n <= SENSOR_BATTERY_LOW_PCT) {
      push({
        key: `sensor_battery_low:${sensor.entityId}`,
        severity: 'warn',
        title: `${sensor.label} 센서 배터리 부족`,
        body: `현재 ${Math.round(n)}% · 건전지를 교체해 주세요.`,
        section: 'system',
        entityId: sensor.entityId,
      });
    } else if (p <= SENSOR_BATTERY_LOW_PCT && n > SENSOR_BATTERY_LOW_PCT) {
      push({
        key: `sensor_battery_ok:${sensor.entityId}`,
        severity: 'ok',
        title: `${sensor.label} 센서 배터리 교체 확인`,
        body: `현재 ${Math.round(n)}%`,
        section: 'system',
        entityId: sensor.entityId,
      });
    }
  }

  // 11. CCTV motion / person detection binary sensors (only when CCTV enabled)
  if (features.cctv) {
    const triggered: string[] = [];
    for (const id of Object.keys(next)) {
      if (!id.startsWith('binary_sensor.')) continue;
      if (!/(motion|person|movement|움직임|사람)/i.test(id)) continue;
      const p = stateOf(prev, id);
      const n = stateOf(next, id);
      if (p === undefined || n === undefined) continue;
      if (p !== 'on' && n === 'on') {
        triggered.push(id);
      }
    }
    if (triggered.length > 0) {
      const isPersonId = (id: string) => /(person|사람)/i.test(id);
      triggered.sort((a, b) => Number(isPersonId(b)) - Number(isPersonId(a)));
      const targetId = triggered[0];
      const isPerson = isPersonId(targetId);
      const friendlyName = next[targetId]?.attributes?.friendly_name;
      const detail =
        typeof friendlyName === 'string' && friendlyName.trim()
          ? `${friendlyName.trim()} · 최근 CCTV 기록을 확인하세요.`
          : '최근 CCTV 기록을 확인하세요.';
      push({
        key: 'cctv_event_detected',
        severity: isPerson ? 'danger' : 'warn',
        title: isPerson ? 'CCTV 사람 감지' : 'CCTV 움직임 감지',
        body: isPerson ? `사람이 감지되었습니다. ${detail}` : `움직임이 감지되었습니다. ${detail}`,
        section: 'security',
        entityId: targetId,
      });
    }
  }

  return out;
}

let alertSeq = 0;

export function candidateToAlert(c: AlertCandidate, now = Date.now()): AppAlert {
  alertSeq += 1;
  return {
    id: `${now}_${alertSeq}`,
    ts: now,
    severity: c.severity,
    title: c.title,
    body: c.body,
    section: c.section,
    entityId: c.entityId,
    read: false,
  };
}

export function createDemoAlerts(now = Date.now()): AppAlert[] {
  const min = 60 * 1000;
  return [
    {
      id: 'demo_alert_1',
      ts: now - 10 * min,
      severity: 'warn',
      title: '아웃트리거 펼침 감지',
      body: '출발 전 아웃트리거 접힘 상태를 확인하세요.',
      section: 'security',
      entityId: ENTITIES.doorContact,
      read: false,
    },
    {
      id: 'demo_alert_2',
      ts: now - 28 * min,
      severity: 'ok',
      title: '아웃트리거 접힘 확인',
      body: '아웃트리거가 접힌 상태입니다.',
      section: 'security',
      entityId: ENTITIES.doorContact,
      read: true,
    },
    {
      id: 'demo_alert_3',
      ts: now - 65 * min,
      severity: 'info',
      title: 'CCTV 사람 감지 클립 저장됨',
      body: '스냅샷과 15초 클립이 저장되었습니다.',
      section: 'security',
      entityId: ENTITIES.cameraLive,
      read: true,
    },
    {
      id: 'demo_alert_4',
      ts: now - 130 * min,
      severity: 'ok',
      title: 'D2 히터 보호 잠금 해제',
      body: '5분 안전 잠금이 해제되어 다시 조작할 수 있습니다.',
      section: 'climate',
      entityId: ENTITIES.d2LockTimer,
      read: true,
    },
    {
      id: 'demo_alert_5',
      ts: now - 190 * min,
      severity: 'info',
      title: '라즈베리파이 CPU 정상 범위',
      body: '현재 46°C · HA 연결이 안정적입니다.',
      section: 'system',
      entityId: ENTITIES.piCpuTemp,
      read: true,
    },
  ];
}

export function formatAlertTime(ts: number, now = Date.now()): string {
  const diff = Math.max(0, now - ts);
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금 전';
  if (min < 60) return `${min}분 전`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}시간 전`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}일 전`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
