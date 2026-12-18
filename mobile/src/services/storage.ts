import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { AppAlert } from '../types/alerts';
import {
  DEFAULT_HA_URL,
  DEFAULT_QUICK_ACTION_IDS,
  DEFAULT_SCENARIOS,
  HaSettings,
  QUICK_ACTION_CATALOG,
  ScenarioItem,
} from '../types/ha';

const STORAGE_KEY = 'daeguri_ha_settings_v1';
const QUICK_ACTIONS_KEY = 'daeguri_quick_actions_v1';
const APP_PREFS_KEY = 'daeguri_app_prefs_v1';
const SCENARIOS_KEY = 'daeguri_scenarios_v1';
const ALERTS_KEY = 'daeguri_alerts_v1';
const MAX_STORED_ALERTS = 50;

export type DefaultSectionPref = 'climate' | 'power' | 'security' | 'system';

export interface AppPreferences {
  vehicleName: string;
  licensePlate: string;
  defaultSection: DefaultSectionPref;
  showWeatherOnHome: boolean;
}

export const DEFAULT_APP_PREFS: AppPreferences = {
  vehicleName: '데구리',
  licensePlate: '',
  defaultSection: 'climate',
  showWeatherOnHome: true,
};

export const DEFAULT_SETTINGS: HaSettings = {
  haUrl: DEFAULT_HA_URL,
  token: '',
  demoMode: true,
  cfAccessClientId: '',
  cfAccessClientSecret: '',
};

async function readItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function writeItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    } else {
      await AsyncStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function loadSettings(): Promise<HaSettings> {
  const raw = await readItem(STORAGE_KEY);
  if (!raw) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as Partial<HaSettings>;
    return {
      haUrl: typeof parsed.haUrl === 'string' && parsed.haUrl.trim() ? parsed.haUrl.trim() : DEFAULT_HA_URL,
      token: typeof parsed.token === 'string' ? parsed.token.trim() : '',
      demoMode: typeof parsed.demoMode === 'boolean' ? parsed.demoMode : !parsed.token,
      cfAccessClientId: typeof parsed.cfAccessClientId === 'string' ? parsed.cfAccessClientId.trim() : '',
      cfAccessClientSecret: typeof parsed.cfAccessClientSecret === 'string' ? parsed.cfAccessClientSecret.trim() : '',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: HaSettings): Promise<void> {
  const payload = JSON.stringify({
    haUrl: settings.haUrl.trim() || DEFAULT_HA_URL,
    token: settings.token.trim(),
    demoMode: settings.demoMode,
    cfAccessClientId: settings.cfAccessClientId.trim(),
    cfAccessClientSecret: settings.cfAccessClientSecret.trim(),
  });
  await writeItem(STORAGE_KEY, payload);
}

export async function loadScenarios(): Promise<ScenarioItem[]> {
  const raw = await readItem(SCENARIOS_KEY);
  if (!raw) return DEFAULT_SCENARIOS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_SCENARIOS;
    const valid = parsed.filter(
      (item): item is ScenarioItem =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.icon === 'string' &&
        typeof item.actions === 'object' &&
        item.actions !== null
    );
    return valid;
  } catch {
    return DEFAULT_SCENARIOS;
  }
}

export async function saveScenarios(scenarios: ScenarioItem[]): Promise<void> {
  await writeItem(SCENARIOS_KEY, JSON.stringify(scenarios));
}

export async function loadQuickActionIds(scenarios: ScenarioItem[] = DEFAULT_SCENARIOS): Promise<string[]> {
  const raw = await readItem(QUICK_ACTIONS_KEY);
  if (!raw) return DEFAULT_QUICK_ACTION_IDS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_QUICK_ACTION_IDS;
    const validIds = new Set([
      ...QUICK_ACTION_CATALOG.map((item) => item.id),
      ...scenarios.map((s) => s.id),
    ]);
    const filtered = parsed.filter((id): id is string => typeof id === 'string' && validIds.has(id));
    return filtered.length > 0 ? filtered : DEFAULT_QUICK_ACTION_IDS;
  } catch {
    return DEFAULT_QUICK_ACTION_IDS;
  }
}

export async function saveQuickActionIds(ids: string[]): Promise<void> {
  await writeItem(QUICK_ACTIONS_KEY, JSON.stringify(ids));
}

export async function loadAppPreferences(): Promise<AppPreferences> {
  const raw = await readItem(APP_PREFS_KEY);
  if (!raw) return DEFAULT_APP_PREFS;
  try {
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    const validSections: DefaultSectionPref[] = ['climate', 'power', 'security', 'system'];
    return {
      vehicleName:
        typeof parsed.vehicleName === 'string' && parsed.vehicleName.trim()
          ? parsed.vehicleName.trim()
          : '데구리',
      licensePlate: typeof parsed.licensePlate === 'string' ? parsed.licensePlate.trim() : '',
      defaultSection:
        parsed.defaultSection && validSections.includes(parsed.defaultSection)
          ? parsed.defaultSection
          : 'climate',
      showWeatherOnHome:
        typeof parsed.showWeatherOnHome === 'boolean' ? parsed.showWeatherOnHome : true,
    };
  } catch {
    return DEFAULT_APP_PREFS;
  }
}

export async function saveAppPreferences(prefs: AppPreferences): Promise<void> {
  await writeItem(APP_PREFS_KEY, JSON.stringify({
    ...prefs,
    vehicleName: prefs.vehicleName.trim() || '데구리',
    licensePlate: prefs.licensePlate.trim(),
  }));
}

export async function loadAlerts(): Promise<AppAlert[] | null> {
  const raw = await readItem(ALERTS_KEY);
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.filter(
      (item): item is AppAlert =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.ts === 'number' &&
        Number.isFinite(item.ts) &&
        typeof item.title === 'string' &&
        typeof item.body === 'string' &&
        typeof item.read === 'boolean' &&
        ['danger', 'warn', 'ok', 'info'].includes(item.severity) &&
        ['climate', 'power', 'security', 'system'].includes(item.section)
    );
    return valid
      .sort((a, b) => b.ts - a.ts)
      .slice(0, MAX_STORED_ALERTS);
  } catch {
    return null;
  }
}

export async function saveAlerts(alerts: AppAlert[]): Promise<void> {
  await writeItem(ALERTS_KEY, JSON.stringify(alerts.slice(0, MAX_STORED_ALERTS)));
}
