import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  createVehicleConfigStore,
  ProfileEnvDefaults,
  SimpleKeyValueStore,
  VehicleConfigState,
} from './profileStorageCore';
import { secureStore } from './secureStore';

const metaStore: SimpleKeyValueStore = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(key);
      }
      return await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(key, value);
      } else {
        await AsyncStorage.setItem(key, value);
      }
    } catch {
      // ignore storage errors
    }
  },
  async removeItem(key: string): Promise<void> {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      } else {
        await AsyncStorage.removeItem(key);
      }
    } catch {
      // ignore storage errors
    }
  },
};

// Optional build-time public defaults (never put secrets in EXPO_PUBLIC_* variables or git)
const envDefaults: ProfileEnvDefaults = {
  haUrl: process.env.EXPO_PUBLIC_DEFAULT_HA_URL,
  vehicleName: process.env.EXPO_PUBLIC_DEFAULT_VEHICLE_NAME,
  licensePlate: process.env.EXPO_PUBLIC_DEFAULT_LICENSE_PLATE,
  batteryCapacityAh: process.env.EXPO_PUBLIC_DEFAULT_BATTERY_CAPACITY_AH,
  imagePath: process.env.EXPO_PUBLIC_DEFAULT_VEHICLE_IMAGE_PATH,
};

export const vehicleConfigStore = createVehicleConfigStore(metaStore, secureStore, envDefaults);

export type { VehicleConfigState };
