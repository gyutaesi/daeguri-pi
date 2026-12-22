import {
  createVehicleProfile,
  DEFAULT_SECRETS,
  mergeFeatures,
  sanitizeBatteryCapacityAh,
  sanitizeEntityOverrides,
  sanitizeVehicleImage,
  VehicleProfile,
  VehicleSecrets,
} from '../types/profile';
import { isValidHttpUrl } from './cfHeaders';

export const VEHICLE_CONFIG_KEY = 'campink_vehicle_config_v2';
export const VEHICLE_SECRETS_KEY = 'campink_vehicle_secrets_v2';
export const LEGACY_MIGRATED_FLAG_KEY = 'campink_legacy_migrated_v2';

// Legacy v1 keys (for seamless migration from existing Daeguri v1.0.x installs)
export const LEGACY_SETTINGS_KEY = 'daeguri_ha_settings_v1';
export const LEGACY_APP_PREFS_KEY = 'daeguri_app_prefs_v1';

export interface SimpleKeyValueStore {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

export interface ProfileEnvDefaults {
  haUrl?: string;
  vehicleName?: string;
  licensePlate?: string;
  batteryCapacityAh?: string | number;
  imagePath?: string;
}

export interface VehicleConfigState {
  profile: VehicleProfile | null;
  secrets: VehicleSecrets;
  migratedFromLegacy?: boolean;
  initializedFromEnv?: boolean;
}

export function normalizeSecrets(raw: unknown): VehicleSecrets {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SECRETS };
  const obj = raw as Partial<VehicleSecrets>;
  return {
    token: typeof obj.token === 'string' ? obj.token.trim() : '',
    cfAccessClientId: typeof obj.cfAccessClientId === 'string' ? obj.cfAccessClientId.trim() : '',
    cfAccessClientSecret:
      typeof obj.cfAccessClientSecret === 'string' ? obj.cfAccessClientSecret.trim() : '',
  };
}

function normalizeStoredProfile(raw: unknown): VehicleProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<VehicleProfile>;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  return {
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : 'vehicle_main',
    name: obj.name.trim(),
    licensePlate: typeof obj.licensePlate === 'string' ? obj.licensePlate.trim() : '',
    haUrl: typeof obj.haUrl === 'string' ? obj.haUrl.trim() : '',
    haUrlFallback:
      typeof obj.haUrlFallback === 'string' && obj.haUrlFallback.trim()
        ? obj.haUrlFallback.trim()
        : undefined,
    demoMode: typeof obj.demoMode === 'boolean' ? obj.demoMode : true,
    batteryCapacityAh: sanitizeBatteryCapacityAh(obj.batteryCapacityAh),
    image: sanitizeVehicleImage(obj.image),
    features: mergeFeatures(obj.features),
    entityOverrides: sanitizeEntityOverrides(obj.entityOverrides),
    createdAt:
      typeof obj.createdAt === 'number' && Number.isFinite(obj.createdAt)
        ? obj.createdAt
        : Date.now(),
    updatedAt:
      typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt)
        ? obj.updatedAt
        : Date.now(),
  };
}

export function createVehicleConfigStore(
  metaStore: SimpleKeyValueStore,
  secretStore: SimpleKeyValueStore,
  envDefaults: ProfileEnvDefaults = {}
) {
  async function loadSecrets(): Promise<VehicleSecrets> {
    const raw = await secretStore.getItem(VEHICLE_SECRETS_KEY);
    if (!raw) return { ...DEFAULT_SECRETS };
    try {
      return normalizeSecrets(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_SECRETS };
    }
  }

  async function saveSecrets(secrets: VehicleSecrets): Promise<void> {
    await secretStore.setItem(VEHICLE_SECRETS_KEY, JSON.stringify(normalizeSecrets(secrets)));
  }

  async function load(): Promise<VehicleConfigState> {
    const rawConfig = await metaStore.getItem(VEHICLE_CONFIG_KEY);
    if (rawConfig !== null) {
      let profile: VehicleProfile | null = null;
      try {
        profile = normalizeStoredProfile(JSON.parse(rawConfig));
      } catch {
        profile = null;
      }
      if (profile) {
        const secrets = await loadSecrets();
        return { profile, secrets };
      }
      return { profile: null, secrets: { ...DEFAULT_SECRETS } };
    }

    // No v2 single config yet -> attempt legacy v1 migration first
    const alreadyMigrated = await metaStore.getItem(LEGACY_MIGRATED_FLAG_KEY);
    const legacySettingsRaw = await metaStore.getItem(LEGACY_SETTINGS_KEY);
    const legacyPrefsRaw = await metaStore.getItem(LEGACY_APP_PREFS_KEY);

    if (!alreadyMigrated && (legacySettingsRaw || legacyPrefsRaw)) {
      let legacySettings: {
        haUrl?: string;
        token?: string;
        demoMode?: boolean;
        cfAccessClientId?: string;
        cfAccessClientSecret?: string;
      } = {};
      let legacyPrefs: { vehicleName?: string; licensePlate?: string } = {};

      if (legacySettingsRaw) {
        try {
          legacySettings = JSON.parse(legacySettingsRaw) ?? {};
        } catch {
          legacySettings = {};
        }
      }
      if (legacyPrefsRaw) {
        try {
          legacyPrefs = JSON.parse(legacyPrefsRaw) ?? {};
        } catch {
          legacyPrefs = {};
        }
      }

      const legacyHaUrl =
        typeof legacySettings.haUrl === 'string' && legacySettings.haUrl.trim()
          ? legacySettings.haUrl.trim()
          : '';
      const legacySecrets = normalizeSecrets({
        token: legacySettings.token,
        cfAccessClientId: legacySettings.cfAccessClientId,
        cfAccessClientSecret: legacySettings.cfAccessClientSecret,
      });

      const hasLegacyConnection =
        Boolean(legacyHaUrl) || Boolean(legacySecrets.token) || Boolean(legacySettingsRaw);

      if (hasLegacyConnection) {
        const profile = createVehicleProfile({
          id: 'daeguri_legacy',
          name:
            typeof legacyPrefs.vehicleName === 'string' && legacyPrefs.vehicleName.trim()
              ? legacyPrefs.vehicleName.trim()
              : '데구리',
          licensePlate:
            typeof legacyPrefs.licensePlate === 'string' ? legacyPrefs.licensePlate.trim() : '',
          haUrl: legacyHaUrl,
          demoMode:
            typeof legacySettings.demoMode === 'boolean'
              ? legacySettings.demoMode
              : !legacySecrets.token,
          batteryCapacityAh: 1200,
          image: { kind: 'default' },
        });

        await saveSecrets(legacySecrets);
        await metaStore.setItem(VEHICLE_CONFIG_KEY, JSON.stringify(profile));
        await metaStore.setItem(LEGACY_MIGRATED_FLAG_KEY, '1');

        // Scrub sensitive tokens from legacy plaintext storage key
        if (legacySettingsRaw) {
          await metaStore.setItem(
            LEGACY_SETTINGS_KEY,
            JSON.stringify({
              haUrl: profile.haUrl,
              token: '',
              demoMode: profile.demoMode,
              cfAccessClientId: '',
              cfAccessClientSecret: '',
            })
          );
        }

        return {
          profile,
          secrets: legacySecrets,
          migratedFromLegacy: true,
        };
      }
    }

    // No legacy data -> check optional build-time public env defaults (no hardcoded secrets!)
    const envHaUrl = envDefaults.haUrl?.trim() ?? '';
    if (!alreadyMigrated && envHaUrl && isValidHttpUrl(envHaUrl)) {
      const profile = createVehicleProfile({
        id: 'default_env',
        name: envDefaults.vehicleName?.trim() || '캠핑카',
        licensePlate: envDefaults.licensePlate?.trim() || '',
        haUrl: envHaUrl,
        demoMode: true,
        batteryCapacityAh: sanitizeBatteryCapacityAh(envDefaults.batteryCapacityAh),
        image: envDefaults.imagePath?.trim()
          ? { kind: 'ha', path: envDefaults.imagePath.trim() }
          : { kind: 'default' },
      });
      const emptySecrets = { ...DEFAULT_SECRETS };
      await saveSecrets(emptySecrets);
      await metaStore.setItem(VEHICLE_CONFIG_KEY, JSON.stringify(profile));
      await metaStore.setItem(LEGACY_MIGRATED_FLAG_KEY, '1');
      return {
        profile,
        secrets: emptySecrets,
        initializedFromEnv: true,
      };
    }

    // Clean fresh install -> caller displays Onboarding screen
    return {
      profile: null,
      secrets: { ...DEFAULT_SECRETS },
    };
  }

  async function save(
    profile: VehicleProfile,
    secrets: VehicleSecrets
  ): Promise<VehicleConfigState> {
    const stamped: VehicleProfile = {
      ...profile,
      id: profile.id?.trim() || 'vehicle_main',
      updatedAt: Date.now(),
    };
    const normalizedSecrets = normalizeSecrets(secrets);
    await saveSecrets(normalizedSecrets);
    await metaStore.setItem(VEHICLE_CONFIG_KEY, JSON.stringify(stamped));
    await metaStore.setItem(LEGACY_MIGRATED_FLAG_KEY, '1');
    return { profile: stamped, secrets: normalizedSecrets };
  }

  async function clear(): Promise<VehicleConfigState> {
    await secretStore.removeItem(VEHICLE_SECRETS_KEY);
    await metaStore.removeItem(VEHICLE_CONFIG_KEY);
    await metaStore.setItem(LEGACY_MIGRATED_FLAG_KEY, '1');
    return { profile: null, secrets: { ...DEFAULT_SECRETS } };
  }

  return {
    load,
    save,
    clear,
  };
}
