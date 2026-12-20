import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import { createInitialDemoEntities, recalcDemoPower } from '../data/demoState';
import { callHaService, CctvMediaItem, fetchHaStates, HaWebSocketClient } from '../services/haClient';
import { registerForExpoPushToken, sendTestLocalPushNotification } from '../services/pushNotifications';
import {
  AppPreferences,
  CustomHeroPhoto,
  DEFAULT_APP_PREFS,
  DEFAULT_SETTINGS,
  loadAlerts,
  loadAppPreferences,
  loadCustomHeroPhotos,
  loadQuickActionIds,
  loadScenarios,
  loadSettings,
  saveAlerts,
  saveAppPreferences,
  saveCustomHeroPhotos,
  saveQuickActionIds,
  saveScenarios,
  saveSettings,
} from '../services/storage';
import { AppAlert } from '../types/alerts';
import {
  candidateToAlert,
  createDemoAlerts,
  extractAlertsFromTransition,
} from '../utils/alerts';
import {
  ConnectionStatus,
  DEFAULT_QUICK_ACTION_IDS,
  DEFAULT_SCENARIOS,
  ENTITIES,
  EntityMap,
  HaEntityState,
  HaSettings,
  QUICK_ACTION_CATALOG,
  QuickActionItem,
  resolveElectricRoomEntities,
  SCENARIO_TARGETS,
  ScenarioItem,
  SENSOR_BATTERIES,
} from '../types/ha';

export interface CabinTempSummary {
  average: number;
  averageHumidity: number | null;
  livingTemp: number | null;
  livingHumidity: number | null;
  bunkerTemp: number | null;
  bunkerHumidity: number | null;
  electricRoomTemp: number | null;
  electricRoomHumidity: number | null;
  d2RoomTemp: number | null;
}

export interface LowBatteryAlert {
  entityId: string;
  label: string;
  pct: number;
}

export interface ConfirmDialogRequest {
  title: string;
  message: string;
  icon?: 'fire' | 'trash-can-outline' | 'alert-circle-outline';
  tone?: 'default' | 'warn' | 'danger';
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
}

interface CampinkContextValue {
  settings: HaSettings;
  status: ConnectionStatus;
  errorMessage: string | null;
  entities: EntityMap;
  toast: string | null;
  confirmDialog: ConfirmDialogRequest | null;
  dismissConfirmDialog: () => void;
  d2LockRemainingSec: number;
  quickActionIds: string[];
  allQuickActions: QuickActionItem[];
  scenarios: ScenarioItem[];
  appPrefs: AppPreferences;
  customHeroPhotos: CustomHeroPhoto[];
  cabinTemps: CabinTempSummary;
  weatherEntity: HaEntityState | undefined;
  lowBatterySensors: LowBatteryAlert[];
  alerts: AppAlert[];
  unreadAlertCount: number;
  scrollLocked: boolean;
  setScrollLocked: (locked: boolean) => void;
  markAlertRead: (alertId: string) => void;
  markAllAlertsRead: () => void;
  removeAlert: (alertId: string) => void;
  clearAlerts: () => void;
  sendDemoTestPush: () => Promise<void>;
  getEntity: (entityId: string) => HaEntityState | undefined;
  toggleEntity: (entityId: string, domain: 'light' | 'switch' | 'input_boolean' | 'fan') => Promise<void>;
  setLightBrightness: (entityId: string, brightnessPct: number) => Promise<void>;
  setInputNumber: (entityId: string, value: number) => Promise<void>;
  setClimateMode: (hvacMode: string) => Promise<void>;
  setClimateTemp: (temp: number) => Promise<void>;
  triggerD2SafeToggle: () => Promise<void>;
  triggerCctvClip: () => Promise<void>;
  runBmsRefresh: () => Promise<void>;
  runControllerSync: () => Promise<void>;
  runLocationSync: () => Promise<void>;
  fetchCctvMedia: () => Promise<CctvMediaItem[]>;
  fetchCameraStreamUrl: (entityId: string) => Promise<string | null>;
  runScenario: (scenarioId: string) => Promise<void>;
  upsertScenario: (scenario: ScenarioItem) => Promise<void>;
  deleteScenario: (scenarioId: string) => Promise<void>;
  resetScenarios: () => Promise<void>;
  updateSettings: (next: HaSettings) => Promise<void>;
  updateQuickActionIds: (nextIds: string[]) => Promise<void>;
  updateAppPrefs: (next: AppPreferences) => Promise<void>;
  addCustomHeroPhotos: (photos: Omit<CustomHeroPhoto, 'id'>[]) => Promise<void>;
  updateCustomHeroPhotoLabel: (id: string, label: string) => Promise<void>;
  removeCustomHeroPhoto: (id: string) => Promise<void>;
  reorderCustomHeroPhoto: (id: string, delta: -1 | 1) => Promise<void>;
  showToast: (message: string) => void;
}

const CampinkContext = createContext<CampinkContextValue | null>(null);

function parseOptionalNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = parseFloat(val);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function parseTimerRemainingSeconds(entity?: HaEntityState): number {
  if (!entity || entity.state !== 'active') return 0;
  const finishesAt = entity.attributes?.finishes_at;
  if (typeof finishesAt === 'string' && finishesAt) {
    const diff = Math.ceil((new Date(finishesAt).getTime() - Date.now()) / 1000);
    return Math.max(0, diff);
  }
  const rem = entity.attributes?.remaining;
  if (typeof rem === 'string') {
    const parts = rem.split(':').map((p) => parseInt(p, 10));
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
  }
  return 0;
}

export const CampinkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<HaSettings>(DEFAULT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [scenarios, setScenarios] = useState<ScenarioItem[]>(DEFAULT_SCENARIOS);
  const [quickActionIds, setQuickActionIds] = useState<string[]>(DEFAULT_QUICK_ACTION_IDS);
  const [appPrefs, setAppPrefs] = useState<AppPreferences>(DEFAULT_APP_PREFS);
  const [customHeroPhotos, setCustomHeroPhotos] = useState<CustomHeroPhoto[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('demo');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [entities, setEntities] = useState<EntityMap>(() => recalcDemoPower(createInitialDemoEntities()));
  const [toast, setToast] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogRequest | null>(null);
  const [d2LockRemainingSec, setD2LockRemainingSec] = useState(0);
  const [alerts, setAlerts] = useState<AppAlert[]>([]);
  const [alertsLoaded, setAlertsLoaded] = useState(false);
  const [scrollLocked, setScrollLocked] = useState(false);

  const wsRef = useRef<HaWebSocketClient | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevEntitiesRef = useRef<EntityMap | null>(null);
  const lastAlertKeyRef = useRef<Record<string, number>>({});
  const locationSyncBusyRef = useRef(false);
  const lastControllerSyncMsRef = useRef(0);
  const syncedPushTokenRef = useRef<string | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      loadSettings(),
      loadScenarios(),
      loadAppPreferences(),
      loadAlerts(),
      loadCustomHeroPhotos(),
    ]).then(
      async ([loadedSettings, loadedScenarios, loadedPrefs, loadedAlerts, loadedPhotos]) => {
        const loadedQuick = await loadQuickActionIds(loadedScenarios);
        if (!active) return;
        setSettings(loadedSettings);
        setScenarios(loadedScenarios);
        setQuickActionIds(loadedQuick);
        setAppPrefs(loadedPrefs);
        setCustomHeroPhotos(loadedPhotos);
        const isDemoInitial = loadedSettings.demoMode || !loadedSettings.token.trim();
        const initialAlerts =
          loadedAlerts === null
            ? isDemoInitial
              ? createDemoAlerts()
              : []
            : loadedAlerts;
        setAlerts(initialAlerts);
        setSettingsLoaded(true);
        setAlertsLoaded(true);
      }
    );
    return () => {
      active = false;
    };
  }, []);

  // Persist alert timeline locally (AsyncStorage / localStorage)
  useEffect(() => {
    if (!alertsLoaded) return;
    saveAlerts(alerts);
  }, [alerts, alertsLoaded]);

  // Detect meaningful entity transitions and append them to the in-app alert timeline
  useEffect(() => {
    if (!alertsLoaded) return;
    const prev = prevEntitiesRef.current;
    prevEntitiesRef.current = entities;
    if (!prev) return;

    const candidates = extractAlertsFromTransition(prev, entities);
    if (candidates.length === 0) return;

    const now = Date.now();
    const fresh = candidates.filter((c) => {
      const last = lastAlertKeyRef.current[c.key] ?? 0;
      if (now - last < 15000) return false;
      lastAlertKeyRef.current[c.key] = now;
      return true;
    });
    if (fresh.length === 0) return;

    const newAlerts = fresh.map((c) => candidateToAlert(c, now));
    setAlerts((prevAlerts) => [...newAlerts, ...prevAlerts].slice(0, 50));

    const boilerAlert = fresh.find((c) => c.key === 'd2_heating_on' || c.key === 'd2_heating_off');
    if (boilerAlert) {
      showToast(`${boilerAlert.title} · ${boilerAlert.body}`);
    }
  }, [entities, alertsLoaded, showToast]);

  // Connect or switch to demo mode whenever settings change
  useEffect(() => {
    if (!settingsLoaded) return;

    if (wsRef.current) {
      wsRef.current.disconnect();
      wsRef.current = null;
    }

    if (settings.demoMode || !settings.token.trim()) {
      prevEntitiesRef.current = null;
      lastAlertKeyRef.current = {};
      setStatus('demo');
      setErrorMessage(null);
      setEntities(recalcDemoPower(createInitialDemoEntities()));
      return;
    }

    prevEntitiesRef.current = null;
    lastAlertKeyRef.current = {};
    setStatus('connecting');
    setErrorMessage(null);

    let active = true;
    let wsConnected = false;
    const cfAccess = {
      cfAccessClientId: settings.cfAccessClientId,
      cfAccessClientSecret: settings.cfAccessClientSecret,
    };

    const isForeground = () => {
      if (Platform.OS === 'web') {
        return typeof document === 'undefined' || document.visibilityState === 'visible';
      }
      return AppState.currentState === 'active';
    };

    // Triggers campink-bridge to poll GET /Request only while foregrounded (protects controller sleep mode).
    const triggerControllerAutoSync = () => {
      if (!active || !isForeground()) return;
      const now = Date.now();
      if (now - lastControllerSyncMsRef.current < 10000) return;
      lastControllerSyncMsRef.current = now;
      void callHaService(
        settings.haUrl,
        settings.token,
        'button',
        'press',
        { entity_id: ENTITIES.controllerSyncButton },
        cfAccess
      ).catch(() => {
        // Ignore transient errors; manual refresh and next foreground/interval will retry.
      });
    };

    // REST fallback so the UI still loads/refreshes even when the WebSocket cannot connect.
    const syncViaRest = async () => {
      try {
        const map = await fetchHaStates(settings.haUrl, settings.token, cfAccess);
        if (!active || wsConnected) return;
        if (Object.keys(map).length > 0) {
          setEntities(map);
        }
      } catch {
        // WebSocket reconnect/polling will keep trying; ignore transient REST errors.
      }
    };

    const client = new HaWebSocketClient(
      settings.haUrl,
      settings.token,
      {
        onConnected: () => {
          if (!active) return;
          wsConnected = true;
          setStatus('connected');
          setErrorMessage(null);
          triggerControllerAutoSync();
        },
        onStates: (map) => {
          if (!active) return;
          setEntities(map);
        },
        onStateChanged: (entity) => {
          if (!active) return;
          setEntities((prev) => ({ ...prev, [entity.entity_id]: entity }));
        },
        onError: (msg) => {
          if (!active) return;
          setStatus('error');
          setErrorMessage(msg);
        },
        onDisconnected: () => {
          if (!active) return;
          wsConnected = false;
          setStatus((prev) => (prev === 'error' ? 'error' : 'connecting'));
        },
      },
      cfAccess
    );

    wsRef.current = client;
    client.connect();
    void syncViaRest();
    triggerControllerAutoSync();

    const handleForeground = () => {
      if (!active) return;
      if (wsConnected) {
        client.refreshStates();
      } else {
        // Reset backoff and retry immediately on resume, plus refresh via REST.
        client.refreshStates();
        void syncViaRest();
      }
      triggerControllerAutoSync();
    };

    let removeAppState: (() => void) | null = null;
    let onVisibilityChange: (() => void) | null = null;
    if (Platform.OS === 'web') {
      if (typeof document !== 'undefined') {
        onVisibilityChange = () => {
          if (document.visibilityState === 'visible') handleForeground();
        };
        document.addEventListener('visibilitychange', onVisibilityChange);
      }
    } else {
      const sub = AppState.addEventListener('change', (nextState) => {
        if (nextState === 'active') handleForeground();
      });
      removeAppState = () => sub.remove();
    }

    // Periodic resync catches missed events and keeps data fresh after network hiccups.
    const pollId = setInterval(() => {
      if (wsConnected) {
        client.refreshStates();
      } else {
        void syncViaRest();
      }
      triggerControllerAutoSync();
    }, 30000);

    return () => {
      active = false;
      clearInterval(pollId);
      removeAppState?.();
      if (onVisibilityChange && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      client.disconnect();
      wsRef.current = null;
    };
  }, [settings, settingsLoaded]);

  // Sync this device's Expo Push Token to HA input_text.daeguri_push_token so HA sends OS pushes to Daeguri.
  const haPushToken = entities[ENTITIES.daeguriPushToken]?.state;
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (settings.demoMode || !settings.token.trim() || status !== 'connected') return;

    let cancelled = false;
    registerForExpoPushToken().then((token) => {
      if (cancelled || !token) return;
      if (haPushToken === token || syncedPushTokenRef.current === token) return;
      syncedPushTokenRef.current = token;
      void callHaService(
        settings.haUrl,
        settings.token,
        'input_text',
        'set_value',
        { entity_id: ENTITIES.daeguriPushToken, value: token },
        {
          cfAccessClientId: settings.cfAccessClientId,
          cfAccessClientSecret: settings.cfAccessClientSecret,
        }
      ).catch(() => {
        syncedPushTokenRef.current = null;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [haPushToken, settings.cfAccessClientId, settings.cfAccessClientSecret, settings.demoMode, settings.haUrl, settings.token, status]);

  // 1-second tick for timer.d2_heater_lock countdown
  useEffect(() => {
    const updateCountdown = () => {
      const lockEntity = entities[ENTITIES.d2LockTimer];
      const rem = parseTimerRemainingSeconds(lockEntity);
      setD2LockRemainingSec(rem);
      if (rem === 0 && lockEntity?.state === 'active') {
        setEntities((prev) => ({
          ...prev,
          [ENTITIES.d2LockTimer]: {
            ...prev[ENTITIES.d2LockTimer],
            state: 'idle',
            attributes: {
              ...prev[ENTITIES.d2LockTimer]?.attributes,
              finishes_at: null,
            },
          },
        }));
      }
    };
    updateCountdown();
    const id = setInterval(updateCountdown, 1000);
    return () => clearInterval(id);
  }, [entities]);

  const allQuickActions = useMemo<QuickActionItem[]>(() => {
    const scenarioActions: QuickActionItem[] = scenarios.map((sc) => ({
      id: sc.id,
      label: sc.name,
      icon: sc.icon,
      kind: 'scenario',
      entityId: sc.id,
    }));
    return [...QUICK_ACTION_CATALOG, ...scenarioActions];
  }, [scenarios]);

  const electricRoomEntities = useMemo(() => resolveElectricRoomEntities(entities), [entities]);

  const cabinTemps = useMemo<CabinTempSummary>(() => {
    const livingTemp = parseOptionalNumber(entities[ENTITIES.livingTemp]?.state);
    const livingHumidity = parseOptionalNumber(entities[ENTITIES.livingHumidity]?.state);
    const bunkerTemp = parseOptionalNumber(entities[ENTITIES.bunkerTemp]?.state);
    const bunkerHumidity = parseOptionalNumber(entities[ENTITIES.bunkerHumidity]?.state);
    const electricRoomTemp = parseOptionalNumber(entities[electricRoomEntities.temp]?.state);
    const electricRoomHumidity = parseOptionalNumber(entities[electricRoomEntities.humidity]?.state);
    const d2RoomTemp = parseOptionalNumber(entities[ENTITIES.d2RoomTemp]?.state);
    const acCurrent = parseOptionalNumber(entities[ENTITIES.climateAc]?.attributes?.current_temperature);

    // Average Living + Bunker sensors only (boiler & electrical room excluded from cabin average)
    const primaryTemps = [livingTemp, bunkerTemp].filter((v): v is number => v !== null);
    let avgFloat: number;
    if (primaryTemps.length > 0) {
      avgFloat = primaryTemps.reduce((acc, v) => acc + v, 0) / primaryTemps.length;
    } else if (acCurrent !== null) {
      avgFloat = acCurrent;
    } else {
      avgFloat = 21;
    }

    const humidityVals = [livingHumidity, bunkerHumidity].filter((v): v is number => v !== null);
    const avgHumidity =
      humidityVals.length > 0
        ? Math.round(humidityVals.reduce((acc, v) => acc + v, 0) / humidityVals.length)
        : null;

    return {
      average: Math.round(avgFloat),
      averageHumidity: avgHumidity,
      livingTemp: livingTemp !== null ? Math.round(livingTemp) : null,
      livingHumidity: livingHumidity !== null ? Math.round(livingHumidity) : null,
      bunkerTemp: bunkerTemp !== null ? Math.round(bunkerTemp) : null,
      bunkerHumidity: bunkerHumidity !== null ? Math.round(bunkerHumidity) : null,
      electricRoomTemp: electricRoomTemp !== null ? Math.round(electricRoomTemp) : null,
      electricRoomHumidity: electricRoomHumidity !== null ? Math.round(electricRoomHumidity) : null,
      d2RoomTemp: d2RoomTemp !== null ? Math.round(d2RoomTemp) : null,
    };
  }, [entities, electricRoomEntities]);

  const weatherEntity = useMemo(() => {
    if (entities[ENTITIES.weatherDefault]) return entities[ENTITIES.weatherDefault];
    const fallbackKey = Object.keys(entities).find((k) => k.startsWith('weather.'));
    return fallbackKey ? entities[fallbackKey] : undefined;
  }, [entities]);

  const lowBatterySensors = useMemo<LowBatteryAlert[]>(() => {
    const alerts: LowBatteryAlert[] = [];
    for (const item of SENSOR_BATTERIES) {
      const resolvedId =
        item.entityId === ENTITIES.electricRoomBattery
          ? electricRoomEntities.battery
          : item.entityId;
      const val = parseOptionalNumber(entities[resolvedId]?.state);
      if (val !== null && val <= 15) {
        alerts.push({ entityId: resolvedId, label: item.label, pct: Math.round(val) });
      }
    }
    return alerts;
  }, [entities, electricRoomEntities]);

  const getEntity = useCallback(
    (entityId: string) => {
      if (entityId === ENTITIES.electricRoomTemp) return entities[electricRoomEntities.temp];
      if (entityId === ENTITIES.electricRoomHumidity) return entities[electricRoomEntities.humidity];
      if (entityId === ENTITIES.electricRoomBattery) return entities[electricRoomEntities.battery];
      return entities[entityId];
    },
    [entities, electricRoomEntities]
  );

  const markAlertRead = useCallback((alertId: string) => {
    setAlerts((prev) => {
      let changed = false;
      const next = prev.map((item) => {
        if (item.id === alertId && !item.read) {
          changed = true;
          return { ...item, read: true };
        }
        return item;
      });
      return changed ? next : prev;
    });
  }, []);

  const markAllAlertsRead = useCallback(() => {
    setAlerts((prev) => {
      if (!prev.some((item) => !item.read)) return prev;
      return prev.map((item) => (item.read ? item : { ...item, read: true }));
    });
  }, []);

  const removeAlert = useCallback((alertId: string) => {
    setAlerts((prev) => prev.filter((item) => item.id !== alertId));
  }, []);

  const clearAlerts = useCallback(() => {
    setAlerts([]);
  }, []);

  const sendDemoTestPush = useCallback(async () => {
    const now = Date.now();
    const demoAlert: AppAlert = {
      id: `demo_push_${now}`,
      title: '[테스트] 보일러 가동 시작',
      body: '데구리 푸시 알림 테스트입니다. (OS 배너 2초 뒤 도착)',
      severity: 'info',
      section: 'climate',
      ts: now,
      read: false,
    };
    setAlerts((prev) => [demoAlert, ...prev].slice(0, 50));

    const res = await sendTestLocalPushNotification();
    if (res.ok) {
      showToast('2초 뒤 OS 테스트 알림이 도착합니다 (탭하면 공조 이동)');
    } else if (res.reason === 'web') {
      showToast('웹에서는 OS 푸시를 지원하지 않아 알림함에만 추가했습니다');
    } else if (res.reason === 'denied') {
      showToast('알림 권한이 꺼져 있습니다. 기기 설정에서 허용해 주세요');
    } else {
      showToast(`테스트 알림 실패: ${res.reason ?? '알 수 없는 오류'}`);
    }
  }, [showToast]);

  const unreadAlertCount = useMemo(
    () => alerts.reduce((acc, item) => acc + (item.read ? 0 : 1), 0),
    [alerts]
  );

  const isDemo = settings.demoMode || !settings.token.trim();

  const cfAccess = useMemo(
    () => ({
      cfAccessClientId: settings.cfAccessClientId,
      cfAccessClientSecret: settings.cfAccessClientSecret,
    }),
    [settings.cfAccessClientId, settings.cfAccessClientSecret]
  );

  const setEntityState = useCallback(
    async (entityId: string, domain: 'light' | 'switch' | 'input_boolean' | 'fan', turnOn: boolean) => {
      const service = turnOn ? 'turn_on' : 'turn_off';
      if (isDemo) {
        const now = new Date().toISOString();
        setEntities((prev) => {
          const nextMap: EntityMap = {
            ...prev,
            [entityId]: {
              ...(prev[entityId] ?? { entity_id: entityId, attributes: {} }),
              state: turnOn ? 'on' : 'off',
              last_updated: now,
            },
          };
          if (entityId === ENTITIES.switchInverter2k && !turnOn && prev[ENTITIES.climateAc]) {
            nextMap[ENTITIES.climateAc] = {
              ...prev[ENTITIES.climateAc],
              state: 'off',
              last_updated: now,
            };
          }
          return recalcDemoPower(nextMap);
        });
        return;
      }
      await callHaService(settings.haUrl, settings.token, domain, service, { entity_id: entityId }, cfAccess);
    },
    [cfAccess, isDemo, settings.haUrl, settings.token]
  );

  const toggleEntity = useCallback(
    async (entityId: string, domain: 'light' | 'switch' | 'input_boolean' | 'fan') => {
      const current = entities[entityId]?.state;
      const nextOn = current !== 'on';
      try {
        await setEntityState(entityId, domain, nextOn);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'HA 제어 호출 실패');
      }
    },
    [entities, setEntityState, showToast]
  );

  const setLightBrightness = useCallback(
    async (entityId: string, brightnessPct: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(brightnessPct)));
      if (clamped <= 0) {
        await setEntityState(entityId, 'light', false);
        return;
      }
      if (isDemo) {
        const brightness255 = Math.max(1, Math.round((clamped / 100) * 255));
        setEntities((prev) =>
          recalcDemoPower({
            ...prev,
            [entityId]: {
              ...(prev[entityId] ?? { entity_id: entityId, attributes: {} }),
              state: 'on',
              attributes: {
                ...(prev[entityId]?.attributes ?? {}),
                brightness: brightness255,
              },
              last_updated: new Date().toISOString(),
            },
          })
        );
        return;
      }
      try {
        await callHaService(
          settings.haUrl,
          settings.token,
          'light',
          'turn_on',
          { entity_id: entityId, brightness_pct: clamped },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '조명 밝기 조절 실패');
      }
    },
    [cfAccess, isDemo, setEntityState, settings.haUrl, settings.token, showToast]
  );

  const setInputNumber = useCallback(
    async (entityId: string, value: number) => {
      if (isDemo) {
        setEntities((prev) => ({
          ...prev,
          [entityId]: {
            ...(prev[entityId] ?? { entity_id: entityId, attributes: {} }),
            state: String(value),
            last_updated: new Date().toISOString(),
          },
        }));
        return;
      }
      try {
        await callHaService(
          settings.haUrl,
          settings.token,
          'input_number',
          'set_value',
          { entity_id: entityId, value },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '설정값 변경 실패');
      }
    },
    [cfAccess, isDemo, settings.haUrl, settings.token, showToast]
  );

  const setClimateMode = useCallback(
    async (hvacMode: string) => {
      const inverter2kOn = entities[ENTITIES.switchInverter2k]?.state === 'on';
      if (hvacMode !== 'off' && !inverter2kOn) {
        showToast('2K 인버터를 먼저 켜야 에어컨을 켤 수 있습니다.');
        return;
      }
      if (isDemo) {
        setEntities((prev) => {
          const cur = prev[ENTITIES.climateAc];
          return recalcDemoPower({
            ...prev,
            [ENTITIES.climateAc]: {
              ...(cur ?? { entity_id: ENTITIES.climateAc, attributes: {} }),
              state: hvacMode,
              last_updated: new Date().toISOString(),
            },
          });
        });
        return;
      }

      try {
        await callHaService(
          settings.haUrl,
          settings.token,
          'climate',
          'set_hvac_mode',
          {
            entity_id: ENTITIES.climateAc,
            hvac_mode: hvacMode,
          },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '에어컨 모드 변경 실패');
      }
    },
    [cfAccess, entities, isDemo, settings.haUrl, settings.token, showToast]
  );

  const setClimateTemp = useCallback(
    async (temp: number) => {
      const inverter2kOn = entities[ENTITIES.switchInverter2k]?.state === 'on';
      if (!inverter2kOn) {
        showToast('2K 인버터를 먼저 켜야 에어컨을 제어할 수 있습니다.');
        return;
      }
      const clamped = Math.max(16, Math.min(30, Math.round(temp)));
      if (isDemo) {
        setEntities((prev) => {
          const cur = prev[ENTITIES.climateAc];
          const nextState = cur?.state === 'off' ? 'cool' : cur?.state ?? 'cool';
          return recalcDemoPower({
            ...prev,
            [ENTITIES.climateAc]: {
              ...(cur ?? { entity_id: ENTITIES.climateAc, attributes: {} }),
              state: nextState,
              attributes: {
                ...(cur?.attributes ?? {}),
                temperature: clamped,
              },
              last_updated: new Date().toISOString(),
            },
          });
        });
        return;
      }

      try {
        await callHaService(
          settings.haUrl,
          settings.token,
          'climate',
          'set_temperature',
          {
            entity_id: ENTITIES.climateAc,
            temperature: clamped,
          },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '에어컨 온도 설정 실패');
      }
    },
    [cfAccess, entities, isDemo, settings.haUrl, settings.token, showToast]
  );

  const executeD2SafeToggle = useCallback(async () => {
    if (isDemo) {
      const isHeating = entities[ENTITIES.d2Heating]?.state === 'on';
      const nextHeating = !isHeating;
      const finishesAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const now = new Date().toISOString();

      setEntities((prev) =>
        recalcDemoPower({
          ...prev,
          [ENTITIES.d2Heating]: {
            ...prev[ENTITIES.d2Heating],
            state: nextHeating ? 'on' : 'off',
            last_updated: now,
          },
          [ENTITIES.d2State]: {
            ...prev[ENTITIES.d2State],
            state: nextHeating ? 'HEATING · STARTUP' : 'COOLDOWN · PURGE',
            last_updated: now,
          },
          [ENTITIES.d2Command]: {
            ...prev[ENTITIES.d2Command],
            state: nextHeating ? 'HEAT 23°C' : 'OFF',
            last_updated: now,
          },
          [ENTITIES.d2HeaterTemp]: {
            ...prev[ENTITIES.d2HeaterTemp],
            state: nextHeating ? '64' : '39',
            last_updated: now,
          },
          [ENTITIES.d2LockTimer]: {
            ...prev[ENTITIES.d2LockTimer],
            state: 'active',
            attributes: {
              ...(prev[ENTITIES.d2LockTimer]?.attributes ?? {}),
              duration: '0:05:00',
              finishes_at: finishesAt,
            },
            last_updated: now,
          },
        })
      );
      showToast(nextHeating ? '보일러 가동 요청 · 5분 보호 잠금 시작' : '보일러 정지(쿨다운) 요청 · 5분 보호 잠금 시작');
      return;
    }

    try {
      await callHaService(
        settings.haUrl,
        settings.token,
        'script',
        'turn_on',
        {
          entity_id: ENTITIES.d2SafeToggleScript,
        },
        cfAccess
      );
      // Optimistically start the same 5-minute lock locally so the quick menu and
      // climate tab stay in sync immediately, even before the HA event arrives.
      const finishesAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const now = new Date().toISOString();
      setEntities((prev) => ({
        ...prev,
        [ENTITIES.d2LockTimer]: {
          ...(prev[ENTITIES.d2LockTimer] ?? {
            entity_id: ENTITIES.d2LockTimer,
            attributes: {},
          }),
          state: 'active',
          attributes: {
            ...(prev[ENTITIES.d2LockTimer]?.attributes ?? {}),
            duration: '0:05:00',
            finishes_at: finishesAt,
          },
          last_updated: now,
        },
      }));
      // HA runs the script asynchronously; resync shortly after so the optimistic
      // timer adjusts to the server's actual remaining time without racing it.
      setTimeout(() => {
        wsRef.current?.refreshStates();
      }, 1500);
      showToast('보일러 안전 토글 실행 요청 완료 · 5분 보호 잠금 시작');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '보일러 안전 토글 실행 실패');
    }
  }, [cfAccess, entities, isDemo, settings.haUrl, settings.token, showToast]);

  const dismissConfirmDialog = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  const triggerD2SafeToggle = useCallback(async () => {
    if (d2LockRemainingSec > 0) {
      showToast(`보일러 5분 보호 잠금 중 (${Math.floor(d2LockRemainingSec / 60)}:${String(d2LockRemainingSec % 60).padStart(2, '0')})`);
      return;
    }

    const isHeating = entities[ENTITIES.d2Heating]?.state === 'on';
    setConfirmDialog({
      title: isHeating ? 'D2 보일러 정지' : 'D2 보일러 가동',
      message: isHeating
        ? '보일러를 끌까요?\n쿨다운 후 정지하며 5분간 보호 잠금이 걸립니다.'
        : '보일러를 켤까요?\n실행 후 5분간 보호 잠금이 걸립니다.',
      icon: 'fire',
      tone: isHeating ? 'danger' : 'warn',
      confirmLabel: isHeating ? '끄기' : '켜기',
      cancelLabel: '취소',
      onConfirm: () => {
        setConfirmDialog(null);
        void executeD2SafeToggle();
      },
    });
  }, [d2LockRemainingSec, entities, executeD2SafeToggle, showToast]);

  const triggerCctvClip = useCallback(async () => {
    if (isDemo) {
      showToast('CCTV 클립 저장 및 폴드8 알림 전송됨 (데모)');
      return;
    }

    try {
      await callHaService(
        settings.haUrl,
        settings.token,
        'script',
        'turn_on',
        {
          entity_id: ENTITIES.cctvClipScript,
        },
        cfAccess
      );
      showToast('CCTV 인물 클립 저장·알림 스크립트 실행됨');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CCTV 클립 스크립트 실행 실패');
    }
  }, [cfAccess, isDemo, settings.haUrl, settings.token, showToast]);

  const runControllerSync = useCallback(async () => {
    if (isDemo) {
      showToast('컨트롤러 상태 동기화 완료 (데모)');
      return;
    }
    lastControllerSyncMsRef.current = Date.now();
    try {
      await callHaService(
        settings.haUrl,
        settings.token,
        'button',
        'press',
        {
          entity_id: ENTITIES.controllerSyncButton,
        },
        cfAccess
      );
      showToast('컨트롤러 상태 동기화 요청 완료');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '컨트롤러 상태 동기화 실패');
    }
  }, [cfAccess, isDemo, settings.haUrl, settings.token, showToast]);

  const runBmsRefresh = useCallback(async () => {
    if (isDemo) {
      showToast('daBat600 BMS 2팩 순차 새로고침 완료 (데모)');
      return;
    }
    try {
      await callHaService(
        settings.haUrl,
        settings.token,
        'script',
        'turn_on',
        {
          entity_id: ENTITIES.refreshBmsScript,
        },
        cfAccess
      );
      showToast('BMS 2팩 순차 새로고침 요청 완료');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'BMS 새로고침 실패');
    }
  }, [cfAccess, isDemo, settings.haUrl, settings.token, showToast]);

  const runLocationSync = useCallback(async () => {
    if (locationSyncBusyRef.current) return;
    locationSyncBusyRef.current = true;
    try {
      showToast('폴드8 현재 위치 확인 중…');
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.status !== 'granted') {
        showToast('위치 권한이 필요합니다. 기기 설정에서 위치 권한을 허용해 주세요.');
        return;
      }
      const servicesEnabled = await Location.hasServicesEnabledAsync().catch(() => true);
      if (!servicesEnabled) {
        showToast('기기의 위치 서비스가 꺼져 있습니다.');
        return;
      }

      let position: Location.LocationObject | null = null;
      try {
        position = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });
      } catch {
        position = null;
      }
      if (!position) {
        position = await Location.getLastKnownPositionAsync({
          maxAge: 10 * 60 * 1000,
          requiredAccuracy: 2000,
        });
      }
      if (!position) {
        showToast('현재 위치를 가져오지 못했습니다. 실내라면 창가에서 다시 시도해 주세요.');
        return;
      }

      const { latitude, longitude } = position.coords;
      let placeName = `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`;
      try {
        const geocoded = await Location.reverseGeocodeAsync({ latitude, longitude });
        const address = geocoded[0];
        if (address) {
          const parts: string[] = [];
          for (const value of [address.region, address.city ?? address.subregion]) {
            const trimmed = value?.trim();
            if (trimmed && !parts.includes(trimmed)) parts.push(trimmed);
          }
          const candidate =
            parts.length > 0
              ? parts.join(' ')
              : (address.formattedAddress || address.district || address.name || '').trim();
          if (candidate) {
            placeName = candidate.slice(0, 40);
          }
        }
      } catch {
        // Keep coordinate fallback when reverse geocoding is unavailable.
      }

      const nowIso = new Date().toISOString();
      const applyLocalLocation = () => {
        setEntities((prev) => ({
          ...prev,
          [ENTITIES.locationName]: {
            ...(prev[ENTITIES.locationName] ?? {
              entity_id: ENTITIES.locationName,
              attributes: {},
            }),
            state: placeName,
            attributes: {
              ...(prev[ENTITIES.locationName]?.attributes ?? {}),
              friendly_name: '현재 캠핑카 위치',
            },
            last_updated: nowIso,
          },
        }));
      };

      if (isDemo) {
        applyLocalLocation();
        showToast(`폴드8 현재 위치로 갱신 완료 (데모) · ${placeName}`);
        return;
      }

      // Update HA directly from the phone's own GPS instead of relying on the HA
      // companion app's device_tracker, which can be unavailable without location permission.
      await Promise.all([
        callHaService(
          settings.haUrl,
          settings.token,
          'homeassistant',
          'set_location',
          { latitude, longitude },
          cfAccess
        ),
        callHaService(
          settings.haUrl,
          settings.token,
          'input_text',
          'set_value',
          { entity_id: ENTITIES.locationName, value: placeName },
          cfAccess
        ),
      ]);
      applyLocalLocation();
      setTimeout(() => {
        wsRef.current?.refreshStates();
      }, 1000);
      showToast(`폴드8 현재 위치로 갱신 완료 · ${placeName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '위치 갱신 실패');
    } finally {
      locationSyncBusyRef.current = false;
    }
  }, [cfAccess, isDemo, settings.haUrl, settings.token, showToast]);

  const fetchCctvMedia = useCallback(async (): Promise<CctvMediaItem[]> => {
    if (isDemo || !wsRef.current) {
      return [
        {
          id: 'demo_1',
          title: '사람 감지 스냅샷',
          url: '',
          isVideo: false,
          timestampLabel: '방금 전 · 사람 감지',
        },
        {
          id: 'demo_2',
          title: '움직임 감지 클립',
          url: '',
          isVideo: true,
          timestampLabel: '1시간 전 · 15초 클립',
        },
        {
          id: 'demo_3',
          title: '정기 스냅샷',
          url: '',
          isVideo: false,
          timestampLabel: '3시간 전 · 스냅샷',
        },
        {
          id: 'demo_4',
          title: '야간 감지 클립',
          url: '',
          isVideo: true,
          timestampLabel: '어제 22:14 · 클립',
        },
      ];
    }
    try {
      return await wsRef.current.browseCctvMedia();
    } catch {
      return [];
    }
  }, [isDemo]);

  const fetchCameraStreamUrl = useCallback(
    async (entityId: string): Promise<string | null> => {
      if (isDemo || !wsRef.current) return null;
      try {
        return await wsRef.current.fetchCameraStreamUrl(entityId);
      } catch {
        return null;
      }
    },
    [isDemo]
  );

  const runScenario = useCallback(
    async (scenarioId: string) => {
      const scenario = scenarios.find((s) => s.id === scenarioId);
      if (!scenario) return;

      const entries = Object.entries(scenario.actions);
      if (entries.length === 0) {
        showToast(`${scenario.name}: 지정된 동작이 없습니다.`);
        return;
      }

      try {
        await Promise.all(
          entries.map(([entityId, desired]) => {
            const meta = SCENARIO_TARGETS.find((t) => t.entityId === entityId);
            if (!meta) return Promise.resolve();
            return setEntityState(entityId, meta.domain, desired === 'on');
          })
        );
        const onCount = entries.filter(([, v]) => v === 'on').length;
        const offCount = entries.filter(([, v]) => v === 'off').length;
        const summary = [onCount > 0 ? `${onCount}개 켜기` : null, offCount > 0 ? `${offCount}개 끄기` : null]
          .filter(Boolean)
          .join(' · ');
        showToast(`${scenario.name} 실행 완료 (${summary})`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : `${scenario.name} 실행 실패`);
      }
    },
    [scenarios, setEntityState, showToast]
  );

  const upsertScenario = useCallback(
    async (scenario: ScenarioItem) => {
      const exists = scenarios.some((s) => s.id === scenario.id);
      const next = exists
        ? scenarios.map((s) => (s.id === scenario.id ? scenario : s))
        : [...scenarios, scenario];
      setScenarios(next);
      await saveScenarios(next);
      showToast(exists ? `'${scenario.name}' 시나리오 수정됨` : `'${scenario.name}' 시나리오 추가됨`);
    },
    [scenarios, showToast]
  );

  const deleteScenario = useCallback(
    async (scenarioId: string) => {
      const nextScenarios = scenarios.filter((s) => s.id !== scenarioId);
      setScenarios(nextScenarios);
      await saveScenarios(nextScenarios);

      if (quickActionIds.includes(scenarioId)) {
        const nextQuick = quickActionIds.filter((id) => id !== scenarioId);
        const finalQuick = nextQuick.length > 0 ? nextQuick : DEFAULT_QUICK_ACTION_IDS;
        setQuickActionIds(finalQuick);
        await saveQuickActionIds(finalQuick);
      }
      showToast('시나리오가 삭제되었습니다.');
    },
    [quickActionIds, scenarios, showToast]
  );

  const resetScenarios = useCallback(async () => {
    setScenarios(DEFAULT_SCENARIOS);
    await saveScenarios(DEFAULT_SCENARIOS);
    showToast('기본 시나리오로 복원했습니다.');
  }, [showToast]);

  const updateSettings = useCallback(
    async (next: HaSettings) => {
      setSettings(next);
      await saveSettings(next);
      if (next.demoMode || !next.token.trim()) {
        setAlerts((prev) => (prev.length === 0 ? createDemoAlerts() : prev));
      } else {
        setAlerts((prev) => prev.filter((item) => !item.id.startsWith('demo_alert_')));
      }
      showToast(next.demoMode ? '데모 모드로 전환했습니다.' : 'Home Assistant 설정을 저장했습니다.');
    },
    [showToast]
  );

  const updateQuickActionIds = useCallback(
    async (nextIds: string[]) => {
      setQuickActionIds(nextIds);
      await saveQuickActionIds(nextIds);
      showToast('퀵 제어 바로가기가 저장되었습니다.');
    },
    [showToast]
  );

  const updateAppPrefs = useCallback(async (next: AppPreferences) => {
    const cleaned = {
      ...next,
      vehicleName: next.vehicleName.trim() || '데구리',
    };
    setAppPrefs(cleaned);
    await saveAppPreferences(cleaned);
  }, []);

  const addCustomHeroPhotos = useCallback(
    async (photos: Omit<CustomHeroPhoto, 'id'>[]) => {
      if (photos.length === 0) return;
      const now = Date.now();
      const stamped: CustomHeroPhoto[] = photos.map((p, idx) => ({
        id: `hero_custom_${now}_${idx}`,
        uri: p.uri,
        label: p.label.trim(),
      }));
      const next = [...customHeroPhotos, ...stamped].slice(0, 20);
      setCustomHeroPhotos(next);
      await saveCustomHeroPhotos(next);
      showToast(`배경 사진 ${stamped.length}장이 추가되었습니다.`);
    },
    [customHeroPhotos, showToast]
  );

  const updateCustomHeroPhotoLabel = useCallback(
    async (id: string, label: string) => {
      const trimmed = label.trim().slice(0, 16);
      const next = customHeroPhotos.map((p) => (p.id === id ? { ...p, label: trimmed } : p));
      setCustomHeroPhotos(next);
      await saveCustomHeroPhotos(next);
      showToast(trimmed ? `사진 이름을 '${trimmed}'(으)로 변경했습니다.` : '사진 이름을 숨겼습니다.');
    },
    [customHeroPhotos, showToast]
  );

  const removeCustomHeroPhoto = useCallback(
    async (id: string) => {
      const next = customHeroPhotos.filter((p) => p.id !== id);
      setCustomHeroPhotos(next);
      await saveCustomHeroPhotos(next);
      if (next.length === 0 && appPrefs.includeDefaultHeroScenes === false) {
        const updated = { ...appPrefs, includeDefaultHeroScenes: true, heroSceneIndex: null };
        setAppPrefs(updated);
        await saveAppPreferences(updated);
      }
      showToast('배경 사진을 삭제했습니다.');
    },
    [appPrefs, customHeroPhotos, showToast]
  );

  const reorderCustomHeroPhoto = useCallback(
    async (id: string, delta: -1 | 1) => {
      const idx = customHeroPhotos.findIndex((p) => p.id === id);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= customHeroPhotos.length) return;
      const next = [...customHeroPhotos];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      setCustomHeroPhotos(next);
      await saveCustomHeroPhotos(next);
    },
    [customHeroPhotos]
  );

  const value = useMemo<CampinkContextValue>(
    () => ({
      settings,
      status,
      errorMessage,
      entities,
      toast,
      confirmDialog,
      dismissConfirmDialog,
      d2LockRemainingSec,
      quickActionIds,
      allQuickActions,
      scenarios,
      appPrefs,
      customHeroPhotos,
      cabinTemps,
      weatherEntity,
      lowBatterySensors,
      alerts,
      unreadAlertCount,
      scrollLocked,
      setScrollLocked,
      markAlertRead,
      markAllAlertsRead,
      removeAlert,
      clearAlerts,
      sendDemoTestPush,
      getEntity,
      toggleEntity,
      setLightBrightness,
      setInputNumber,
      setClimateMode,
      setClimateTemp,
      triggerD2SafeToggle,
      triggerCctvClip,
      runBmsRefresh,
      runControllerSync,
      runLocationSync,
      fetchCctvMedia,
      fetchCameraStreamUrl,
      runScenario,
      upsertScenario,
      deleteScenario,
      resetScenarios,
      updateSettings,
      updateQuickActionIds,
      updateAppPrefs,
      addCustomHeroPhotos,
      updateCustomHeroPhotoLabel,
      removeCustomHeroPhoto,
      reorderCustomHeroPhoto,
      showToast,
    }),
    [
      settings,
      status,
      errorMessage,
      entities,
      toast,
      confirmDialog,
      dismissConfirmDialog,
      d2LockRemainingSec,
      quickActionIds,
      allQuickActions,
      scenarios,
      appPrefs,
      customHeroPhotos,
      cabinTemps,
      weatherEntity,
      lowBatterySensors,
      alerts,
      unreadAlertCount,
      scrollLocked,
      markAlertRead,
      markAllAlertsRead,
      removeAlert,
      clearAlerts,
      sendDemoTestPush,
      getEntity,
      toggleEntity,
      setLightBrightness,
      setInputNumber,
      setClimateMode,
      setClimateTemp,
      triggerD2SafeToggle,
      triggerCctvClip,
      runBmsRefresh,
      runControllerSync,
      runLocationSync,
      fetchCctvMedia,
      fetchCameraStreamUrl,
      runScenario,
      upsertScenario,
      deleteScenario,
      resetScenarios,
      updateSettings,
      updateQuickActionIds,
      updateAppPrefs,
      addCustomHeroPhotos,
      updateCustomHeroPhotoLabel,
      removeCustomHeroPhoto,
      reorderCustomHeroPhoto,
      showToast,
    ]
  );

  return <CampinkContext.Provider value={value}>{children}</CampinkContext.Provider>;
};

export function useCampink(): CampinkContextValue {
  const ctx = useContext(CampinkContext);
  if (!ctx) throw new Error('useCampink must be used within CampinkProvider');
  return ctx;
}
