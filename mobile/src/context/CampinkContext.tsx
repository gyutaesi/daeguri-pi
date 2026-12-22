import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as Location from 'expo-location';
import { createInitialDemoEntities, recalcDemoPower } from '../data/demoState';
import {
  buildHaMediaSource,
  callHaService,
  CctvMediaItem,
  fetchHaStates,
  HaWebSocketClient,
} from '../services/haClient';
import { vehicleConfigStore } from '../services/profileStorage';
import { registerForExpoPushToken, sendTestLocalPushNotification } from '../services/pushNotifications';
import {
  AppPreferences,
  CustomHeroPhoto,
  DEFAULT_APP_PREFS,
  loadAlerts,
  loadAppPreferences,
  loadCustomHeroPhotos,
  loadQuickActionIds,
  loadScenarios,
  saveAlerts,
  saveAppPreferences,
  saveCustomHeroPhotos,
  saveQuickActionIds,
  saveScenarios,
} from '../services/storage';
import { AppAlert } from '../types/alerts';
import {
  candidateToAlert,
  createDemoAlerts,
  extractAlertsFromTransition,
} from '../utils/alerts';
import {
  BmsPackDescriptor,
  buildCampinkChannels,
  ResolvedCampinkChannel,
  resolveBmsPackDescriptors,
} from '../utils/entityResolver';
import {
  ConnectionStatus,
  DEFAULT_QUICK_ACTION_IDS,
  DEFAULT_SCENARIOS,
  ENTITIES,
  EntityMap,
  HaEntityState,
  HaSettings,
  QuickActionItem,
  resolveElectricRoomEntities,
  ScenarioItem,
  ScenarioTargetMeta,
  ZigbeeBatteryMeta,
} from '../types/ha';
import {
  cloneDefaultFeatures,
  createVehicleProfile,
  DEFAULT_BATTERY_CAPACITY_AH,
  DEFAULT_SECRETS,
  EntityKey,
  EntityOverrides,
  FeatureToggles,
  resolveEntityId,
  STANDARD_ENTITY_DEFAULTS,
  VehicleProfile,
  VehicleSecrets,
} from '../types/profile';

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

const DEFAULT_ID_TO_KEY: Record<string, EntityKey> = (() => {
  const map: Record<string, EntityKey> = {};
  for (const [key, defaultId] of Object.entries(STANDARD_ENTITY_DEFAULTS)) {
    if (defaultId) map[defaultId] = key as EntityKey;
  }
  return map;
})();

interface CampinkContextValue {
  // Single-vehicle configuration state
  initialized: boolean;
  needsOnboarding: boolean;
  activeProfile: VehicleProfile | null;
  activeSecrets: VehicleSecrets;
  features: FeatureToggles;
  entityOverrides: EntityOverrides;
  batteryCapacityAh: number;
  campinkChannels: ResolvedCampinkChannel[];
  scenarioTargets: ScenarioTargetMeta[];
  sensorBatteries: ZigbeeBatteryMeta[];
  bmsPacks: BmsPackDescriptor[];
  saveVehicleConfig: (profile: VehicleProfile, secrets: VehicleSecrets) => Promise<void>;
  resetVehicleConfig: () => Promise<void>;
  enterDemoModeProfile: () => Promise<void>;
  resolveEntity: (key: EntityKey) => string;
  getEntityByKey: (key: EntityKey) => HaEntityState | undefined;
  makeMediaSource: (uri: string) => { uri: string; headers?: Record<string, string> };

  // Legacy-compatible active connection view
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

function createDemoEntitiesWithOverrides(overrides?: EntityOverrides): EntityMap {
  const base = recalcDemoPower(createInitialDemoEntities());
  if (!overrides || Object.keys(overrides).length === 0) return base;
  const next: EntityMap = { ...base };
  for (const [key, customId] of Object.entries(overrides)) {
    const trimmed = (customId ?? '').trim();
    if (!trimmed) continue;
    const defaultId = STANDARD_ENTITY_DEFAULTS[key as EntityKey];
    if (defaultId && base[defaultId]) {
      next[trimmed] = { ...base[defaultId], entity_id: trimmed };
    }
  }
  return next;
}

export const CampinkProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialized, setInitialized] = useState(false);
  const [activeProfile, setActiveProfile] = useState<VehicleProfile | null>(null);
  const [activeSecrets, setActiveSecrets] = useState<VehicleSecrets>(DEFAULT_SECRETS);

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

  const features = useMemo<FeatureToggles>(
    () => activeProfile?.features ?? cloneDefaultFeatures(),
    [activeProfile]
  );

  const entityOverrides = useMemo<EntityOverrides>(
    () => activeProfile?.entityOverrides ?? {},
    [activeProfile]
  );

  const batteryCapacityAh = activeProfile?.batteryCapacityAh ?? DEFAULT_BATTERY_CAPACITY_AH;

  const resolveEntity = useCallback(
    (key: EntityKey) => resolveEntityId(key, entityOverrides),
    [entityOverrides]
  );

  const settings = useMemo<HaSettings>(
    () => ({
      haUrl: activeProfile?.haUrl ?? '',
      token: activeSecrets.token,
      demoMode: activeProfile ? activeProfile.demoMode : true,
      cfAccessClientId: activeSecrets.cfAccessClientId,
      cfAccessClientSecret: activeSecrets.cfAccessClientSecret,
    }),
    [activeProfile, activeSecrets]
  );

  const needsOnboarding = initialized && activeProfile === null;

  useEffect(() => {
    let active = true;
    Promise.all([
      vehicleConfigStore.load(),
      loadScenarios(),
      loadAppPreferences(),
      loadAlerts(),
      loadCustomHeroPhotos(),
    ]).then(
      async ([configState, loadedScenarios, loadedPrefs, loadedAlerts, loadedPhotos]) => {
        const loadedQuick = await loadQuickActionIds(loadedScenarios);
        if (!active) return;

        setActiveProfile(configState.profile);
        setActiveSecrets(configState.secrets);

        setScenarios(loadedScenarios);
        setQuickActionIds(loadedQuick);
        setCustomHeroPhotos(loadedPhotos);

        setAppPrefs({
          ...loadedPrefs,
          vehicleName: configState.profile?.name ?? loadedPrefs.vehicleName,
          licensePlate: configState.profile?.licensePlate ?? loadedPrefs.licensePlate,
        });

        const isDemoInitial =
          !configState.profile || configState.profile.demoMode || !configState.secrets.token.trim();
        const initialAlerts =
          loadedAlerts === null ? (isDemoInitial ? createDemoAlerts() : []) : loadedAlerts;
        setAlerts(initialAlerts);
        setInitialized(true);
        setAlertsLoaded(true);

        if (configState.migratedFromLegacy) {
          showToast('기존 데구리 설정을 보안 저장소로 마이그레이션했습니다.');
        }
      }
    );
    return () => {
      active = false;
    };
  }, [showToast]);

  // Persist alert timeline locally
  useEffect(() => {
    if (!alertsLoaded) return;
    saveAlerts(alerts);
  }, [alerts, alertsLoaded]);

  // Detect meaningful entity transitions (respecting active profile features & overrides)
  useEffect(() => {
    if (!alertsLoaded || !activeProfile) return;
    const prev = prevEntitiesRef.current;
    prevEntitiesRef.current = entities;
    if (!prev) return;

    const candidates = extractAlertsFromTransition(prev, entities, {
      features,
      entityOverrides,
      batteryCapacityAh,
    });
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
  }, [activeProfile, batteryCapacityAh, entities, alertsLoaded, entityOverrides, features, showToast]);

  const isDemo =
    !activeProfile ||
    activeProfile.demoMode ||
    !activeProfile.haUrl.trim() ||
    !activeSecrets.token.trim();

  const cfAccess = useMemo(
    () => ({
      cfAccessClientId: activeSecrets.cfAccessClientId,
      cfAccessClientSecret: activeSecrets.cfAccessClientSecret,
    }),
    [activeSecrets.cfAccessClientId, activeSecrets.cfAccessClientSecret]
  );

  // Connect or switch to demo mode whenever active profile / secrets change
  useEffect(() => {
    if (!initialized) return;

    if (wsRef.current) {
      wsRef.current.disconnect();
      wsRef.current = null;
    }
    syncedPushTokenRef.current = null;
    lastControllerSyncMsRef.current = 0;

    if (isDemo || !activeProfile) {
      prevEntitiesRef.current = null;
      lastAlertKeyRef.current = {};
      setStatus('demo');
      setErrorMessage(null);
      setEntities(createDemoEntitiesWithOverrides(activeProfile?.entityOverrides));
      return;
    }

    prevEntitiesRef.current = null;
    lastAlertKeyRef.current = {};
    setStatus('connecting');
    setErrorMessage(null);

    let active = true;
    let wsConnected = false;
    const syncButtonId = resolveEntityId('controllerSyncButton', activeProfile.entityOverrides);

    const isForeground = () => {
      if (Platform.OS === 'web') {
        return typeof document === 'undefined' || document.visibilityState === 'visible';
      }
      return AppState.currentState === 'active';
    };

    const triggerControllerAutoSync = () => {
      if (!active || !isForeground()) return;
      if (!activeProfile.features.campinkController || !syncButtonId) return;
      const now = Date.now();
      if (now - lastControllerSyncMsRef.current < 10000) return;
      lastControllerSyncMsRef.current = now;
      void callHaService(
        activeProfile.haUrl,
        activeSecrets.token,
        'button',
        'press',
        { entity_id: syncButtonId },
        cfAccess
      ).catch(() => {
        // Ignore transient errors; manual refresh and next foreground/interval will retry.
      });
    };

    const syncViaRest = async () => {
      try {
        const map = await fetchHaStates(activeProfile.haUrl, activeSecrets.token, cfAccess);
        if (!active || wsConnected) return;
        if (Object.keys(map).length > 0) {
          setEntities(map);
        }
      } catch {
        // WebSocket reconnect/polling will keep trying.
      }
    };

    const client = new HaWebSocketClient(
      activeProfile.haUrl,
      activeSecrets.token,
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
      client.refreshStates();
      if (!wsConnected) {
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

    const pollId = setInterval(() => {
      if (wsConnected) {
        client.refreshStates();
      } else {
        void syncViaRest();
      }
      if (isForeground()) triggerControllerAutoSync();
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
  }, [activeProfile, activeSecrets.token, cfAccess, initialized, isDemo]);

  // Register device Expo Push Token with active HA server
  const pushTokenEntityId = resolveEntity('pushTokenTarget');
  const haPushToken = pushTokenEntityId ? entities[pushTokenEntityId]?.state : undefined;
  useEffect(() => {
    if (Platform.OS === 'web') return;
    if (isDemo || status !== 'connected' || !activeProfile || !pushTokenEntityId) return;
    if (!entities[pushTokenEntityId]) return;

    let cancelled = false;
    registerForExpoPushToken().then((token) => {
      if (cancelled || !token) return;
      if (haPushToken === token || syncedPushTokenRef.current === token) return;
      syncedPushTokenRef.current = token;
      void callHaService(
        activeProfile.haUrl,
        activeSecrets.token,
        'input_text',
        'set_value',
        { entity_id: pushTokenEntityId, value: token },
        cfAccess
      ).catch(() => {
        syncedPushTokenRef.current = null;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [activeProfile, activeSecrets.token, cfAccess, entities, haPushToken, isDemo, pushTokenEntityId, status]);

  // 1-second tick for d2 lock timer countdown
  const d2LockTimerId = resolveEntity('d2LockTimer');
  useEffect(() => {
    if (!features.d2Can || !d2LockTimerId) {
      setD2LockRemainingSec(0);
      return;
    }
    const updateCountdown = () => {
      const lockEntity = entities[d2LockTimerId];
      const rem = parseTimerRemainingSeconds(lockEntity);
      setD2LockRemainingSec(rem);
      if (rem === 0 && lockEntity?.state === 'active') {
        setEntities((prev) => ({
          ...prev,
          [d2LockTimerId]: {
            ...prev[d2LockTimerId],
            state: 'idle',
            attributes: {
              ...prev[d2LockTimerId]?.attributes,
              finishes_at: null,
            },
          },
        }));
      }
    };
    updateCountdown();
    const id = setInterval(updateCountdown, 1000);
    return () => clearInterval(id);
  }, [d2LockTimerId, entities, features.d2Can]);

  const campinkChannels = useMemo(
    () => (features.campinkController ? buildCampinkChannels(entityOverrides) : []),
    [entityOverrides, features.campinkController]
  );

  const bmsPacks = useMemo(
    () => resolveBmsPackDescriptors(features, entityOverrides),
    [entityOverrides, features]
  );

  const scenarioTargets = useMemo<ScenarioTargetMeta[]>(() => {
    const out: ScenarioTargetMeta[] = campinkChannels.map((c) => ({
      entityId: c.entityId,
      domain: c.domain as 'light' | 'switch',
      label: c.label,
      icon: c.icon,
    }));
    const guardId = resolveEntity('cctvGuardMode');
    if (features.cctv && guardId) {
      out.push({
        entityId: guardId,
        domain: 'input_boolean',
        label: '방범 모드',
        icon: 'shield-lock',
      });
    }
    const d2FallbackId = resolveEntity('d2FallbackSwitch');
    if (!features.d2Can && d2FallbackId) {
      out.push({
        entityId: d2FallbackId,
        domain: 'switch',
        label: '히터 스위치',
        icon: 'fire',
      });
    }
    return out;
  }, [campinkChannels, features.cctv, features.d2Can, resolveEntity]);

  const sensorBatteries = useMemo<ZigbeeBatteryMeta[]>(() => {
    const candidates: { enabled: boolean; key: EntityKey; label: string }[] = [
      { enabled: features.zigbeeSensors.co, key: 'coBattery', label: 'CO 경보기' },
      { enabled: features.zigbeeSensors.outrigger, key: 'outriggerBattery', label: '아웃트리거' },
      { enabled: features.zigbeeSensors.livingTemp, key: 'livingBattery', label: '거실 온습도' },
      { enabled: features.zigbeeSensors.bunkerTemp, key: 'bunkerBattery', label: '벙커 온습도' },
      { enabled: features.zigbeeSensors.electricRoom, key: 'electricRoomBattery', label: '전기실 온습도' },
      { enabled: features.d2Can, key: 'd2BotBattery', label: '보일러 스위치봇' },
    ];
    return candidates
      .filter((c) => c.enabled)
      .map((c) => ({ entityId: resolveEntity(c.key), label: c.label }))
      .filter((c) => c.entityId.length > 0);
  }, [features, resolveEntity]);

  const allQuickActions = useMemo<QuickActionItem[]>(() => {
    const out: QuickActionItem[] = campinkChannels.map((c) => ({
      id: c.defaultEntityId,
      label: c.shortLabel,
      icon: c.icon,
      kind: c.domain,
      entityId: c.entityId,
    }));

    const d2HeatingId = resolveEntity('d2Heating');
    const d2FallbackId = resolveEntity('d2FallbackSwitch');
    if (features.d2Can && d2HeatingId) {
      out.push({
        id: 'action_d2_heater',
        label: '보일러',
        icon: 'fire',
        kind: 'd2',
        entityId: d2HeatingId,
      });
    } else if (d2FallbackId) {
      out.push({
        id: 'action_d2_heater',
        label: '히터',
        icon: 'fire',
        kind: 'switch',
        entityId: d2FallbackId,
      });
    }

    const guardId = resolveEntity('cctvGuardMode');
    if (features.cctv && guardId) {
      out.push({
        id: 'action_cctv_guard',
        label: '방범 모드',
        icon: 'shield-lock',
        kind: 'guard',
        entityId: guardId,
      });
    }

    for (const sc of scenarios) {
      out.push({
        id: sc.id,
        label: sc.name,
        icon: sc.icon,
        kind: 'scenario',
        entityId: sc.id,
      });
    }

    return out;
  }, [campinkChannels, features.cctv, features.d2Can, resolveEntity, scenarios]);

  const electricRoomEntities = useMemo(() => {
    const overriddenTemp = entityOverrides.electricRoomTemp;
    if (overriddenTemp !== undefined) {
      return {
        temp: overriddenTemp.trim(),
        humidity: resolveEntity('electricRoomHumidity'),
        battery: resolveEntity('electricRoomBattery'),
      };
    }
    return resolveElectricRoomEntities(entities);
  }, [entities, entityOverrides.electricRoomTemp, resolveEntity]);

  const getEntity = useCallback(
    (entityId: string) => {
      if (!entityId) return undefined;
      if (entityId === ENTITIES.electricRoomTemp) return electricRoomEntities.temp ? entities[electricRoomEntities.temp] : undefined;
      if (entityId === ENTITIES.electricRoomHumidity) return electricRoomEntities.humidity ? entities[electricRoomEntities.humidity] : undefined;
      if (entityId === ENTITIES.electricRoomBattery) return electricRoomEntities.battery ? entities[electricRoomEntities.battery] : undefined;
      if (entities[entityId]) return entities[entityId];
      const mappedKey = DEFAULT_ID_TO_KEY[entityId];
      if (mappedKey) {
        const resolved = resolveEntityId(mappedKey, entityOverrides);
        if (resolved) return entities[resolved];
        return undefined;
      }
      return undefined;
    },
    [entities, electricRoomEntities, entityOverrides]
  );

  const getEntityByKey = useCallback(
    (key: EntityKey) => {
      if (key === 'electricRoomTemp') return electricRoomEntities.temp ? entities[electricRoomEntities.temp] : undefined;
      if (key === 'electricRoomHumidity') return electricRoomEntities.humidity ? entities[electricRoomEntities.humidity] : undefined;
      if (key === 'electricRoomBattery') return electricRoomEntities.battery ? entities[electricRoomEntities.battery] : undefined;
      const id = resolveEntity(key);
      return id ? entities[id] : undefined;
    },
    [electricRoomEntities, entities, resolveEntity]
  );

  const cabinTemps = useMemo<CabinTempSummary>(() => {
    const livingTemp = features.zigbeeSensors.livingTemp
      ? parseOptionalNumber(getEntityByKey('livingTemp')?.state)
      : null;
    const livingHumidity = features.zigbeeSensors.livingTemp
      ? parseOptionalNumber(getEntityByKey('livingHumidity')?.state)
      : null;
    const bunkerTemp = features.zigbeeSensors.bunkerTemp
      ? parseOptionalNumber(getEntityByKey('bunkerTemp')?.state)
      : null;
    const bunkerHumidity = features.zigbeeSensors.bunkerTemp
      ? parseOptionalNumber(getEntityByKey('bunkerHumidity')?.state)
      : null;
    const electricRoomTemp = features.zigbeeSensors.electricRoom
      ? parseOptionalNumber(getEntityByKey('electricRoomTemp')?.state)
      : null;
    const electricRoomHumidity = features.zigbeeSensors.electricRoom
      ? parseOptionalNumber(getEntityByKey('electricRoomHumidity')?.state)
      : null;
    const d2RoomTemp = features.d2Can
      ? parseOptionalNumber(getEntityByKey('d2RoomTemp')?.state)
      : null;
    const acCurrent = features.aircon
      ? parseOptionalNumber(getEntityByKey('climateAc')?.attributes?.current_temperature)
      : null;

    const primaryTemps = [livingTemp, bunkerTemp].filter((v): v is number => v !== null);
    let avgFloat: number;
    if (primaryTemps.length > 0) {
      avgFloat = primaryTemps.reduce((acc, v) => acc + v, 0) / primaryTemps.length;
    } else if (d2RoomTemp !== null) {
      avgFloat = d2RoomTemp;
    } else if (acCurrent !== null) {
      avgFloat = acCurrent;
    } else if (electricRoomTemp !== null) {
      avgFloat = electricRoomTemp;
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
  }, [features, getEntityByKey]);

  const weatherEntity = useMemo(() => {
    const weatherId = resolveEntity('weatherDefault');
    if (weatherId && entities[weatherId]) return entities[weatherId];
    const fallbackKey = Object.keys(entities).find((k) => k.startsWith('weather.'));
    return fallbackKey ? entities[fallbackKey] : undefined;
  }, [entities, resolveEntity]);

  const lowBatterySensors = useMemo<LowBatteryAlert[]>(() => {
    const list: LowBatteryAlert[] = [];
    for (const item of sensorBatteries) {
      const val = parseOptionalNumber(getEntity(item.entityId)?.state);
      if (val !== null && val <= 15) {
        list.push({ entityId: item.entityId, label: item.label, pct: Math.round(val) });
      }
    }
    return list;
  }, [getEntity, sensorBatteries]);

  const makeMediaSource = useCallback(
    (uri: string) =>
      buildHaMediaSource(uri, cfAccess, activeSecrets.token, activeProfile?.haUrl),
    [activeProfile?.haUrl, activeSecrets.token, cfAccess]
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
    const label = activeProfile?.name || '캠핑카';
    const demoAlert: AppAlert = {
      id: `demo_push_${now}`,
      title: `[테스트] ${label} 보일러 가동 시작`,
      body: 'OS 푸시 알림 테스트입니다. (배너 2초 뒤 도착)',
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
  }, [activeProfile?.name, showToast]);

  const unreadAlertCount = useMemo(
    () => alerts.reduce((acc, item) => acc + (item.read ? 0 : 1), 0),
    [alerts]
  );

  const setEntityState = useCallback(
    async (entityId: string, domain: 'light' | 'switch' | 'input_boolean' | 'fan', turnOn: boolean) => {
      if (!entityId) return;
      const service = turnOn ? 'turn_on' : 'turn_off';
      if (isDemo || !activeProfile) {
        const now = new Date().toISOString();
        const inv2kId = resolveEntity('switchInverter2k');
        const acId = resolveEntity('climateAc');
        setEntities((prev) => {
          const nextMap: EntityMap = {
            ...prev,
            [entityId]: {
              ...(prev[entityId] ?? { entity_id: entityId, attributes: {} }),
              state: turnOn ? 'on' : 'off',
              last_updated: now,
            },
          };
          if (entityId === inv2kId && !turnOn && acId && prev[acId]) {
            nextMap[acId] = {
              ...prev[acId],
              state: 'off',
              last_updated: now,
            };
          }
          return recalcDemoPower(nextMap);
        });
        return;
      }
      await callHaService(
        activeProfile.haUrl,
        activeSecrets.token,
        domain,
        service,
        { entity_id: entityId },
        cfAccess
      );
    },
    [activeProfile, activeSecrets.token, cfAccess, isDemo, resolveEntity]
  );

  const toggleEntity = useCallback(
    async (entityId: string, domain: 'light' | 'switch' | 'input_boolean' | 'fan') => {
      const current = getEntity(entityId)?.state;
      const nextOn = current !== 'on';
      try {
        const resolvedId = getEntity(entityId)?.entity_id ?? entityId;
        await setEntityState(resolvedId, domain, nextOn);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'HA 제어 호출 실패');
      }
    },
    [getEntity, setEntityState, showToast]
  );

  const setLightBrightness = useCallback(
    async (entityId: string, brightnessPct: number) => {
      const clamped = Math.max(0, Math.min(100, Math.round(brightnessPct)));
      const resolvedId = getEntity(entityId)?.entity_id ?? entityId;
      if (clamped <= 0) {
        await setEntityState(resolvedId, 'light', false);
        return;
      }
      if (isDemo || !activeProfile) {
        const brightness255 = Math.max(1, Math.round((clamped / 100) * 255));
        setEntities((prev) =>
          recalcDemoPower({
            ...prev,
            [resolvedId]: {
              ...(prev[resolvedId] ?? { entity_id: resolvedId, attributes: {} }),
              state: 'on',
              attributes: {
                ...(prev[resolvedId]?.attributes ?? {}),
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
          activeProfile.haUrl,
          activeSecrets.token,
          'light',
          'turn_on',
          { entity_id: resolvedId, brightness_pct: clamped },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '조명 밝기 조절 실패');
      }
    },
    [activeProfile, activeSecrets.token, cfAccess, getEntity, isDemo, setEntityState, showToast]
  );

  const setInputNumber = useCallback(
    async (entityId: string, value: number) => {
      const resolvedId = getEntity(entityId)?.entity_id ?? entityId;
      if (isDemo || !activeProfile) {
        setEntities((prev) => ({
          ...prev,
          [resolvedId]: {
            ...(prev[resolvedId] ?? { entity_id: resolvedId, attributes: {} }),
            state: String(value),
            last_updated: new Date().toISOString(),
          },
        }));
        return;
      }
      try {
        await callHaService(
          activeProfile.haUrl,
          activeSecrets.token,
          'input_number',
          'set_value',
          { entity_id: resolvedId, value },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '설정값 변경 실패');
      }
    },
    [activeProfile, activeSecrets.token, cfAccess, getEntity, isDemo, showToast]
  );

  const setClimateMode = useCallback(
    async (hvacMode: string) => {
      const acId = resolveEntity('climateAc');
      if (!features.aircon || !acId) return;

      const inv2kId = resolveEntity('switchInverter2k');
      const hasInv2k = features.campinkController && Boolean(inv2kId) && Boolean(entities[inv2kId]);
      const inverter2kOn = !hasInv2k || entities[inv2kId]?.state === 'on';
      if (hvacMode !== 'off' && !inverter2kOn) {
        showToast('2K 인버터를 먼저 켜야 에어컨을 켤 수 있습니다.');
        return;
      }
      if (isDemo || !activeProfile) {
        setEntities((prev) => {
          const cur = prev[acId];
          return recalcDemoPower({
            ...prev,
            [acId]: {
              ...(cur ?? { entity_id: acId, attributes: {} }),
              state: hvacMode,
              last_updated: new Date().toISOString(),
            },
          });
        });
        return;
      }

      try {
        await callHaService(
          activeProfile.haUrl,
          activeSecrets.token,
          'climate',
          'set_hvac_mode',
          { entity_id: acId, hvac_mode: hvacMode },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '에어컨 모드 변경 실패');
      }
    },
    [activeProfile, activeSecrets.token, cfAccess, entities, features.aircon, features.campinkController, isDemo, resolveEntity, showToast]
  );

  const setClimateTemp = useCallback(
    async (temp: number) => {
      const acId = resolveEntity('climateAc');
      if (!features.aircon || !acId) return;

      const inv2kId = resolveEntity('switchInverter2k');
      const hasInv2k = features.campinkController && Boolean(inv2kId) && Boolean(entities[inv2kId]);
      const inverter2kOn = !hasInv2k || entities[inv2kId]?.state === 'on';
      if (!inverter2kOn) {
        showToast('2K 인버터를 먼저 켜야 에어컨을 제어할 수 있습니다.');
        return;
      }
      const clamped = Math.max(16, Math.min(30, Math.round(temp)));
      if (isDemo || !activeProfile) {
        setEntities((prev) => {
          const cur = prev[acId];
          const nextState = cur?.state === 'off' ? 'cool' : cur?.state ?? 'cool';
          return recalcDemoPower({
            ...prev,
            [acId]: {
              ...(cur ?? { entity_id: acId, attributes: {} }),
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
          activeProfile.haUrl,
          activeSecrets.token,
          'climate',
          'set_temperature',
          { entity_id: acId, temperature: clamped },
          cfAccess
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '에어컨 온도 설정 실패');
      }
    },
    [activeProfile, activeSecrets.token, cfAccess, entities, features.aircon, features.campinkController, isDemo, resolveEntity, showToast]
  );

  const executeD2SafeToggle = useCallback(async () => {
    const d2HeatingId = resolveEntity('d2Heating');
    const d2StateId = resolveEntity('d2State');
    const d2CommandId = resolveEntity('d2Command');
    const d2HeaterTempId = resolveEntity('d2HeaterTemp');
    const d2LockId = resolveEntity('d2LockTimer');
    const d2ScriptId = resolveEntity('d2SafeToggleScript');

    if (isDemo || !activeProfile) {
      const isHeating = d2HeatingId ? entities[d2HeatingId]?.state === 'on' : false;
      const nextHeating = !isHeating;
      const finishesAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
      const now = new Date().toISOString();

      setEntities((prev) =>
        recalcDemoPower({
          ...prev,
          ...(d2HeatingId
            ? {
                [d2HeatingId]: {
                  ...(prev[d2HeatingId] ?? { entity_id: d2HeatingId, attributes: {} }),
                  state: nextHeating ? 'on' : 'off',
                  last_updated: now,
                },
              }
            : {}),
          ...(d2StateId
            ? {
                [d2StateId]: {
                  ...(prev[d2StateId] ?? { entity_id: d2StateId, attributes: {} }),
                  state: nextHeating ? 'HEATING · STARTUP' : 'COOLDOWN · PURGE',
                  last_updated: now,
                },
              }
            : {}),
          ...(d2CommandId
            ? {
                [d2CommandId]: {
                  ...(prev[d2CommandId] ?? { entity_id: d2CommandId, attributes: {} }),
                  state: nextHeating ? 'HEAT 23°C' : 'OFF',
                  last_updated: now,
                },
              }
            : {}),
          ...(d2HeaterTempId
            ? {
                [d2HeaterTempId]: {
                  ...(prev[d2HeaterTempId] ?? { entity_id: d2HeaterTempId, attributes: {} }),
                  state: nextHeating ? '64' : '39',
                  last_updated: now,
                },
              }
            : {}),
          ...(d2LockId
            ? {
                [d2LockId]: {
                  ...(prev[d2LockId] ?? { entity_id: d2LockId, attributes: {} }),
                  state: 'active',
                  attributes: {
                    ...(prev[d2LockId]?.attributes ?? {}),
                    duration: '0:05:00',
                    finishes_at: finishesAt,
                  },
                  last_updated: now,
                },
              }
            : {}),
        })
      );
      showToast(
        nextHeating
          ? '보일러 가동 요청 · 5분 보호 잠금 시작'
          : '보일러 정지(쿨다운) 요청 · 5분 보호 잠금 시작'
      );
      return;
    }

    if (!d2ScriptId) {
      showToast('D2 안전 토글 스크립트 엔티티가 설정되어 있지 않습니다.');
      return;
    }

    try {
      await callHaService(
        activeProfile.haUrl,
        activeSecrets.token,
        'script',
        'turn_on',
        { entity_id: d2ScriptId },
        cfAccess
      );
      if (d2LockId) {
        const finishesAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
        const now = new Date().toISOString();
        setEntities((prev) => ({
          ...prev,
          [d2LockId]: {
            ...(prev[d2LockId] ?? { entity_id: d2LockId, attributes: {} }),
            state: 'active',
            attributes: {
              ...(prev[d2LockId]?.attributes ?? {}),
              duration: '0:05:00',
              finishes_at: finishesAt,
            },
            last_updated: now,
          },
        }));
      }
      setTimeout(() => {
        wsRef.current?.refreshStates();
      }, 1500);
      showToast('보일러 안전 토글 실행 요청 완료 · 5분 보호 잠금 시작');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '보일러 안전 토글 실행 실패');
    }
  }, [activeProfile, activeSecrets.token, cfAccess, entities, isDemo, resolveEntity, showToast]);

  const dismissConfirmDialog = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  const triggerD2SafeToggle = useCallback(async () => {
    if (!features.d2Can) {
      const fallbackId = resolveEntity('d2FallbackSwitch');
      if (fallbackId) {
        await toggleEntity(fallbackId, 'switch');
      }
      return;
    }

    if (d2LockRemainingSec > 0) {
      showToast(
        `보일러 5분 보호 잠금 중 (${Math.floor(d2LockRemainingSec / 60)}:${String(d2LockRemainingSec % 60).padStart(2, '0')})`
      );
      return;
    }

    const isHeating = getEntityByKey('d2Heating')?.state === 'on';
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
  }, [d2LockRemainingSec, executeD2SafeToggle, features.d2Can, getEntityByKey, resolveEntity, showToast, toggleEntity]);

  const triggerCctvClip = useCallback(async () => {
    if (!features.cctv) return;
    if (isDemo || !activeProfile) {
      showToast('CCTV 클립 저장 및 알림 전송됨 (데모)');
      return;
    }
    const scriptId = resolveEntity('cctvClipScript');
    if (!scriptId) {
      showToast('CCTV 클립 스크립트 엔티티가 설정되어 있지 않습니다.');
      return;
    }
    try {
      await callHaService(
        activeProfile.haUrl,
        activeSecrets.token,
        'script',
        'turn_on',
        { entity_id: scriptId },
        cfAccess
      );
      showToast('CCTV 인물 클립 저장·알림 스크립트 실행됨');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CCTV 클립 스크립트 실행 실패');
    }
  }, [activeProfile, activeSecrets.token, cfAccess, features.cctv, isDemo, resolveEntity, showToast]);

  const runControllerSync = useCallback(async () => {
    if (isDemo || !activeProfile) {
      showToast('컨트롤러 상태 동기화 완료 (데모)');
      return;
    }
    lastControllerSyncMsRef.current = Date.now();
    wsRef.current?.refreshStates();

    const syncButtonId = resolveEntity('controllerSyncButton');
    if (!features.campinkController || !syncButtonId) {
      try {
        const fresh = await fetchHaStates(activeProfile.haUrl, activeSecrets.token, cfAccess);
        if (Object.keys(fresh).length > 0) setEntities(fresh);
        showToast('Home Assistant 상태 새로고침 완료');
      } catch (err) {
        showToast(err instanceof Error ? err.message : '상태 새로고침 실패');
      }
      return;
    }

    try {
      await callHaService(
        activeProfile.haUrl,
        activeSecrets.token,
        'button',
        'press',
        { entity_id: syncButtonId },
        cfAccess
      );
      showToast('컨트롤러 상태 동기화 요청 완료');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '컨트롤러 상태 동기화 실패');
    }
  }, [activeProfile, activeSecrets.token, cfAccess, features.campinkController, isDemo, resolveEntity, showToast]);

  const runBmsRefresh = useCallback(async () => {
    if (!features.bms) return;
    if (isDemo || !activeProfile) {
      showToast('BMS 팩 새로고침 완료 (데모)');
      return;
    }
    const scriptId = resolveEntity('refreshBmsScript');
    if (!scriptId) {
      wsRef.current?.refreshStates();
      showToast('BMS 상태 재조회 요청 완료');
      return;
    }
    try {
      await callHaService(
        activeProfile.haUrl,
        activeSecrets.token,
        'script',
        'turn_on',
        { entity_id: scriptId },
        cfAccess
      );
      showToast('BMS 새로고침 요청 완료');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'BMS 새로고침 실패');
    }
  }, [activeProfile, activeSecrets.token, cfAccess, features.bms, isDemo, resolveEntity, showToast]);

  const runLocationSync = useCallback(async () => {
    if (locationSyncBusyRef.current) return;
    locationSyncBusyRef.current = true;
    try {
      showToast('현재 위치 확인 중…');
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
          if (candidate) placeName = candidate.slice(0, 40);
        }
      } catch {
        // Keep coordinate fallback
      }

      const locationId = resolveEntity('locationName');
      const nowIso = new Date().toISOString();
      const applyLocalLocation = () => {
        if (!locationId) return;
        setEntities((prev) => ({
          ...prev,
          [locationId]: {
            ...(prev[locationId] ?? { entity_id: locationId, attributes: {} }),
            state: placeName,
            attributes: {
              ...(prev[locationId]?.attributes ?? {}),
              friendly_name: '현재 캠핑카 위치',
            },
            last_updated: nowIso,
          },
        }));
      };

      if (isDemo || !activeProfile) {
        applyLocalLocation();
        showToast(`현재 위치로 갱신 완료 (데모) · ${placeName}`);
        return;
      }

      const tasks: Promise<unknown>[] = [
        callHaService(
          activeProfile.haUrl,
          activeSecrets.token,
          'homeassistant',
          'set_location',
          { latitude, longitude },
          cfAccess
        ),
      ];
      if (locationId) {
        tasks.push(
          callHaService(
            activeProfile.haUrl,
            activeSecrets.token,
            'input_text',
            'set_value',
            { entity_id: locationId, value: placeName },
            cfAccess
          )
        );
      }
      await Promise.all(tasks);
      applyLocalLocation();
      setTimeout(() => {
        wsRef.current?.refreshStates();
      }, 1000);
      showToast(`현재 위치로 갱신 완료 · ${placeName}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '위치 갱신 실패');
    } finally {
      locationSyncBusyRef.current = false;
    }
  }, [activeProfile, activeSecrets.token, cfAccess, isDemo, resolveEntity, showToast]);

  const fetchCctvMedia = useCallback(async (): Promise<CctvMediaItem[]> => {
    if (!features.cctv) return [];
    if (isDemo || !wsRef.current) {
      return [
        { id: 'demo_1', title: '사람 감지 스냅샷', url: '', isVideo: false, timestampLabel: '방금 전 · 사람 감지' },
        { id: 'demo_2', title: '움직임 감지 클립', url: '', isVideo: true, timestampLabel: '1시간 전 · 15초 클립' },
        { id: 'demo_3', title: '정기 스냅샷', url: '', isVideo: false, timestampLabel: '3시간 전 · 스냅샷' },
        { id: 'demo_4', title: '야간 감지 클립', url: '', isVideo: true, timestampLabel: '어제 22:14 · 클립' },
      ];
    }
    try {
      return await wsRef.current.browseCctvMedia();
    } catch {
      return [];
    }
  }, [features.cctv, isDemo]);

  const fetchCameraStreamUrl = useCallback(
    async (entityId: string): Promise<string | null> => {
      if (!features.cctv || isDemo || !wsRef.current || !entityId) return null;
      try {
        return await wsRef.current.fetchCameraStreamUrl(entityId);
      } catch {
        return null;
      }
    },
    [features.cctv, isDemo]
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
            const resolvedTarget = getEntity(entityId)?.entity_id ?? entityId;
            const meta =
              scenarioTargets.find((t) => t.entityId === entityId || t.entityId === resolvedTarget);
            if (!meta) return Promise.resolve();
            return setEntityState(meta.entityId, meta.domain, desired === 'on');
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
    [getEntity, scenarioTargets, scenarios, setEntityState, showToast]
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

  const saveVehicleConfig = useCallback(
    async (profile: VehicleProfile, secrets: VehicleSecrets) => {
      const nextState = await vehicleConfigStore.save(profile, secrets);
      setActiveProfile(nextState.profile);
      setActiveSecrets(nextState.secrets);

      if (nextState.profile) {
        const nextPrefs = {
          ...appPrefs,
          vehicleName: nextState.profile.name,
          licensePlate: nextState.profile.licensePlate,
        };
        setAppPrefs(nextPrefs);
        await saveAppPreferences(nextPrefs);
      }

      if (profile.demoMode || !secrets.token.trim()) {
        setAlerts((prev) => (prev.length === 0 ? createDemoAlerts() : prev));
      } else {
        setAlerts((prev) => prev.filter((item) => !item.id.startsWith('demo_alert_')));
      }
      showToast(`'${profile.name}' 설정이 저장되었습니다.`);
    },
    [appPrefs, showToast]
  );

  const resetVehicleConfig = useCallback(async () => {
    const nextState = await vehicleConfigStore.clear();
    setActiveProfile(nextState.profile);
    setActiveSecrets(nextState.secrets);
    showToast('차량 연결 설정을 초기화했습니다.');
  }, [showToast]);

  const enterDemoModeProfile = useCallback(async () => {
    const demoProfile = createVehicleProfile({
      id: 'demo_camper',
      name: '데모 캠핑카',
      licensePlate: '',
      haUrl: '',
      demoMode: true,
      batteryCapacityAh: 1200,
      image: { kind: 'default' },
    });
    await saveVehicleConfig(demoProfile, { ...DEFAULT_SECRETS });
  }, [saveVehicleConfig]);

  const updateSettings = useCallback(
    async (next: HaSettings) => {
      const baseProfile =
        activeProfile ??
        createVehicleProfile({
          name: appPrefs.vehicleName || '캠핑카',
          licensePlate: appPrefs.licensePlate || '',
          haUrl: next.haUrl,
          demoMode: next.demoMode,
        });
      const updatedProfile: VehicleProfile = {
        ...baseProfile,
        haUrl: next.haUrl.trim(),
        demoMode: next.demoMode,
        updatedAt: Date.now(),
      };
      const updatedSecrets: VehicleSecrets = {
        token: next.token.trim(),
        cfAccessClientId: next.cfAccessClientId.trim(),
        cfAccessClientSecret: next.cfAccessClientSecret.trim(),
      };
      await saveVehicleConfig(updatedProfile, updatedSecrets);
    },
    [activeProfile, appPrefs.licensePlate, appPrefs.vehicleName, saveVehicleConfig]
  );

  const updateQuickActionIds = useCallback(
    async (nextIds: string[]) => {
      setQuickActionIds(nextIds);
      await saveQuickActionIds(nextIds);
      showToast('퀵 제어 바로가기가 저장되었습니다.');
    },
    [showToast]
  );

  const updateAppPrefs = useCallback(
    async (next: AppPreferences) => {
      const cleaned = {
        ...next,
        vehicleName: next.vehicleName.trim() || activeProfile?.name || '캠핑카',
        licensePlate: next.licensePlate.trim(),
      };
      setAppPrefs(cleaned);
      await saveAppPreferences(cleaned);

      if (
        activeProfile &&
        (cleaned.vehicleName !== activeProfile.name ||
          cleaned.licensePlate !== activeProfile.licensePlate)
      ) {
        const updatedProfile: VehicleProfile = {
          ...activeProfile,
          name: cleaned.vehicleName,
          licensePlate: cleaned.licensePlate,
          updatedAt: Date.now(),
        };
        const nextState = await vehicleConfigStore.save(updatedProfile, activeSecrets);
        setActiveProfile(nextState.profile);
        setActiveSecrets(nextState.secrets);
      }
    },
    [activeProfile, activeSecrets]
  );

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
      initialized,
      needsOnboarding,
      activeProfile,
      activeSecrets,
      features,
      entityOverrides,
      batteryCapacityAh,
      campinkChannels,
      scenarioTargets,
      sensorBatteries,
      bmsPacks,
      saveVehicleConfig,
      resetVehicleConfig,
      enterDemoModeProfile,
      resolveEntity,
      getEntityByKey,
      makeMediaSource,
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
      initialized,
      needsOnboarding,
      activeProfile,
      activeSecrets,
      features,
      entityOverrides,
      batteryCapacityAh,
      campinkChannels,
      scenarioTargets,
      sensorBatteries,
      bmsPacks,
      saveVehicleConfig,
      resetVehicleConfig,
      enterDemoModeProfile,
      resolveEntity,
      getEntityByKey,
      makeMediaSource,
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
