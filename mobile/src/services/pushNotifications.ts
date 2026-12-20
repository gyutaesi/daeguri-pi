import { Platform } from 'react-native';

const EAS_PROJECT_ID = 'b4a599fe-5e15-4262-963b-0471d2614be0';

type NotificationsModule = typeof import('expo-notifications');

let cachedNotifications: NotificationsModule | null | undefined;
let handlerConfigured = false;

function getNotifications(): NotificationsModule | null {
  if (Platform.OS === 'web') return null;
  if (cachedNotifications !== undefined) return cachedNotifications;
  try {
    // Lazy require avoids crashing Expo Go on Android (SDK 53+ removed remote push from Expo Go)
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-notifications') as NotificationsModule;
    cachedNotifications = mod;
    if (!handlerConfigured && mod?.setNotificationHandler) {
      handlerConfigured = true;
      mod.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
        }),
      });
    }
    return mod;
  } catch {
    cachedNotifications = null;
    return null;
  }
}

async function ensureAndroidChannels(Notifications: NotificationsModule): Promise<void> {
  if (Platform.OS !== 'android') return;

  await Notifications.setNotificationChannelAsync('default', {
    name: '데구리 일반 알림',
    importance: Notifications.AndroidImportance.HIGH,
    sound: 'default',
    vibrationPattern: [0, 200, 120, 200],
    lightColor: '#4ADE80',
  });

  await Notifications.setNotificationChannelAsync('critical', {
    name: '데구리 긴급 경고 (CO·아웃트리거·CCTV)',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'default',
    vibrationPattern: [0, 350, 150, 350, 150, 350],
    lightColor: '#F87171',
    bypassDnd: false,
  });
}

/**
 * Requests notification permission, sets up Android channels, and returns the Expo Push Token.
 * Returns null on web, Expo Go without FCM, when permission is denied, or if token fetch fails.
 */
export async function registerForExpoPushToken(): Promise<string | null> {
  const Notifications = getNotifications();
  if (!Notifications) return null;

  try {
    await ensureAndroidChannels(Notifications);

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const tokenRes = await Notifications.getExpoPushTokenAsync({
      projectId: EAS_PROJECT_ID,
    });
    return tokenRes.data || null;
  } catch {
    return null;
  }
}

export function extractClickAction(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const notification = (response as { notification?: { request?: { content?: { data?: Record<string, unknown> } } } })
    .notification;
  const action = notification?.request?.content?.data?.clickAction;
  return typeof action === 'string' && action.trim() ? action.trim() : null;
}

export function subscribeNotificationResponses(onClickAction: (action: string) => void): () => void {
  const Notifications = getNotifications();
  if (!Notifications) return () => {};

  try {
    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        const action = extractClickAction(response);
        if (action) onClickAction(action);
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const action = extractClickAction(response);
      if (action) onClickAction(action);
    });
    return () => sub.remove();
  } catch {
    return () => {};
  }
}

/**
 * Schedules a local OS notification in 2 seconds for testing in demo mode.
 * Works without Firebase/FCM; lets users verify banner, sound, and deep linking.
 */
export async function sendTestLocalPushNotification(): Promise<{ ok: boolean; reason?: string }> {
  if (Platform.OS === 'web') {
    return { ok: false, reason: 'web' };
  }
  const Notifications = getNotifications();
  if (!Notifications) {
    return { ok: false, reason: '이 환경(Expo Go)에서는 알림 모듈을 사용할 수 없습니다' };
  }

  try {
    await ensureAndroidChannels(Notifications);

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return { ok: false, reason: 'denied' };
    }

    await Notifications.scheduleNotificationAsync({
      content: {
        title: '🔥 떠호네 행보캠 · [테스트] 보일러 가동',
        body: '데구리 OS 푸시 테스트입니다. 탭하면 공조 화면으로 이동합니다.',
        sound: 'default',
        data: { clickAction: 'daeguri://climate' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        repeats: false,
        ...(Platform.OS === 'android' ? { channelId: 'default' } : {}),
      },
    });
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : '알림 예약 실패',
    };
  }
}
