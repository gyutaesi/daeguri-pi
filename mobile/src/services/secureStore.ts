import { Platform } from 'react-native';

export interface KeyValueStore {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
}

const memoryFallback = new Map<string, string>();

type SecureStoreModule = typeof import('expo-secure-store');
let cachedSecureStore: SecureStoreModule | null | undefined;

function getNativeSecureStore(): SecureStoreModule | null {
  if (Platform.OS === 'web') return null;
  if (cachedSecureStore !== undefined) return cachedSecureStore;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-secure-store') as SecureStoreModule;
    cachedSecureStore = mod;
    return mod;
  } catch {
    cachedSecureStore = null;
    return null;
  }
}

export function sanitizeSecureKey(rawKey: string): string {
  // expo-secure-store keys must be alphanumeric plus '.', '-', '_'
  return rawKey.replace(/[^A-Za-z0-9._-]/g, '_');
}

export const secureStore: KeyValueStore = {
  async getItem(key: string): Promise<string | null> {
    const safeKey = sanitizeSecureKey(key);
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage.getItem(safeKey);
        }
      } catch {
        // Fallback below
      }
      return memoryFallback.get(safeKey) ?? null;
    }

    const mod = getNativeSecureStore();
    if (!mod) return memoryFallback.get(safeKey) ?? null;
    try {
      return await mod.getItemAsync(safeKey);
    } catch {
      return memoryFallback.get(safeKey) ?? null;
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    const safeKey = sanitizeSecureKey(key);
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.setItem(safeKey, value);
          return;
        }
      } catch {
        // Fallback below
      }
      memoryFallback.set(safeKey, value);
      return;
    }

    const mod = getNativeSecureStore();
    if (!mod) {
      memoryFallback.set(safeKey, value);
      return;
    }
    try {
      await mod.setItemAsync(safeKey, value, {
        keychainAccessible: mod.AFTER_FIRST_UNLOCK,
      });
    } catch {
      memoryFallback.set(safeKey, value);
    }
  },

  async removeItem(key: string): Promise<void> {
    const safeKey = sanitizeSecureKey(key);
    if (Platform.OS === 'web') {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(safeKey);
        }
      } catch {
        // ignore
      }
      memoryFallback.delete(safeKey);
      return;
    }

    const mod = getNativeSecureStore();
    if (mod) {
      try {
        await mod.deleteItemAsync(safeKey);
      } catch {
        // ignore
      }
    }
    memoryFallback.delete(safeKey);
  },
};
