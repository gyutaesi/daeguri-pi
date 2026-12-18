import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable } from './ui/Pressable';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { G, Polygon, Text as SvgText } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { ENTITIES } from '../types/ha';
import { estimateBatteryRuntime, formatDurationKorean } from '../utils/energy';
import { formatIsoTimeHHMM, toFloat, toInt } from '../utils/format';

const VEHICLE_HERO_OFF = require('../../assets/daeguri-hero-off.jpg');
const VEHICLE_HERO_ON = require('../../assets/daeguri-hero-on.jpg');

interface VehicleHeroProps {
  onOpenSettings: () => void;
  onOpenNotifications: () => void;
  onOpenConnection: () => void;
  onOpenActions: () => void;
  density?: 'normal' | 'compact' | 'dense';
}

export const VehicleHero: React.FC<VehicleHeroProps> = ({
  onOpenSettings,
  onOpenNotifications,
  onOpenConnection,
  onOpenActions,
  density = 'normal',
}) => {
  const { getEntity, cabinTemps, weatherEntity, appPrefs, status, unreadAlertCount } = useCampink();

  const batteryPct = Math.max(0, Math.min(100, toInt(getEntity(ENTITIES.batteryTotal)?.state, 85)));
  const powerW = toInt(getEntity(ENTITIES.powerTotal)?.state, 0);
  const currentA = toFloat(getEntity(ENTITIES.currentTotal)?.state, 0);
  const cabinTemp = cabinTemps.average;
  const outriggerExtended = getEntity(ENTITIES.doorContact)?.state === 'on';

  const mainLightOn = getEntity(ENTITIES.lightMain)?.state === 'on';
  const moodLightOn = getEntity(ENTITIES.lightMood)?.state === 'on';
  const awningLightOn = getEntity(ENTITIES.lightAwning)?.state === 'on';

  const targetGlow = mainLightOn || awningLightOn ? 1 : moodLightOn ? 0.55 : 0;
  const [glowOpacity] = useState(() => new Animated.Value(targetGlow));
  const [heroMotion] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(glowOpacity, {
      toValue: targetGlow,
      duration: 420,
      useNativeDriver: false,
    }).start();
  }, [targetGlow, glowOpacity]);

  // Tap the hero image: a short "engine start" lurch + headlight glow.
  // Swiping up on the hero opens the vehicle action sheet.
  const handleHeroPress = useCallback(() => {
    heroMotion.stopAnimation();
    heroMotion.setValue(0);
    Animated.sequence([
      Animated.timing(heroMotion, {
        toValue: 1,
        duration: 110,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.spring(heroMotion, {
        toValue: -0.4,
        friction: 2.4,
        tension: 120,
        useNativeDriver: true,
      }),
      Animated.spring(heroMotion, {
        toValue: 0,
        friction: 3.4,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();

    glowOpacity.stopAnimation();
    Animated.sequence([
      Animated.timing(glowOpacity, {
        toValue: 1,
        duration: 70,
        useNativeDriver: false,
      }),
      Animated.timing(glowOpacity, {
        toValue: targetGlow,
        duration: 420,
        useNativeDriver: false,
      }),
    ]).start();

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {
        // Haptics can be unavailable (low power mode, simulator).
      });
    }
  }, [glowOpacity, heroMotion, targetGlow]);

  const heroMotionStyle = {
    transform: [
      {
        translateX: heroMotion.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [-16, 0, 14],
        }),
      },
      {
        translateY: heroMotion.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [2, 0, -3],
        }),
      },
      {
        rotate: heroMotion.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: ['-1.8deg', '0deg', '1.4deg'],
        }),
      },
      {
        scale: heroMotion.interpolate({
          inputRange: [-1, 0, 1],
          outputRange: [0.992, 1, 1.03],
        }),
      },
    ],
  };

  // Tap: engine-start lurch. Swipe up: open the vehicle action sheet.
  // The hero owns its gestures so a swipe never scrolls the home column.
  const heroPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onStartShouldSetPanResponderCapture: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, gestureState) => {
          const { dx, dy } = gestureState;
          if (dy < -30 && Math.abs(dy) > Math.abs(dx) * 1.3) {
            if (Platform.OS !== 'web') {
              Haptics.selectionAsync().catch(() => {
                // Haptics can be unavailable (low power mode, simulator).
              });
            }
            onOpenActions();
            return;
          }
          if (Math.abs(dx) <= 8 && Math.abs(dy) <= 8) {
            handleHeroPress();
          }
        },
      }),
    [handleHeroPress, onOpenActions]
  );

  const location = getEntity(ENTITIES.locationName)?.state || '경기도 화성시';
  const outdoorTempRaw = weatherEntity?.attributes?.temperature as number | string | undefined;
  const outdoorTemp = outdoorTempRaw !== undefined ? toInt(outdoorTempRaw, 12) : null;
  const sunset = formatIsoTimeHHMM(getEntity(ENTITIES.sunNextSetting)?.state);

  const pack1Charging = getEntity(ENTITIES.batteryPack1Charging)?.state === 'on';
  const pack2Charging = getEntity(ENTITIES.batteryPack2Charging)?.state === 'on';
  const isCharging = powerW > 5 || pack1Charging || pack2Charging;
  const batteryColor = isCharging
    ? COLORS.ok
    : batteryPct <= 20
    ? COLORS.danger
    : batteryPct <= 35
    ? COLORS.warn
    : COLORS.ok;

  const powerSign = powerW > 0 ? '+' : '';
  const ampSign = currentA > 0 ? '+' : '';

  const locationLine = [
    location,
    outdoorTemp !== null ? `야외 ${outdoorTemp}°` : null,
    sunset !== '—' ? `일몰 ${sunset}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const remainingAh = Math.round((1200 * batteryPct) / 100).toLocaleString('ko-KR');

  const runtime = estimateBatteryRuntime(batteryPct, powerW, currentA);
  const runtimeMeta = (() => {
    if (runtime.mode === 'full') {
      return {
        color: COLORS.ok,
        icon: 'check-circle-outline' as const,
        text: '100% 만충 · 충전 완료',
      };
    }
    if (runtime.mode === 'low') {
      return {
        color: COLORS.danger,
        icon: 'alert-outline' as const,
        text: `잔량 ${batteryPct}% · 20% 이하 충전 필요`,
      };
    }
    if (runtime.mode === 'idle' || runtime.seconds === null) {
      return {
        color: COLORS.textSecondary,
        icon: 'clock-outline' as const,
        text: '대기 중 · 부하 없음',
      };
    }
    const duration = formatDurationKorean(runtime.seconds);
    if (runtime.mode === 'charging') {
      return {
        color: COLORS.ok,
        icon: 'battery-charging-outline' as const,
        text: `완충까지 약 ${duration} · 추정`,
      };
    }
    const color =
      runtime.seconds <= 3600 ? COLORS.danger : batteryPct <= 35 ? COLORS.warn : COLORS.textSecondary;
    return {
      color,
      icon: 'clock-outline' as const,
      text: `20%까지 약 ${duration} · 추정`,
    };
  })();

  const statusLine = outriggerExtended
    ? `⚠️ 아웃트리거 펼쳐짐 · 출발 전 확인`
    : [
        `실내 ${cabinTemp}°`,
        cabinTemps.averageHumidity !== null ? `습도 ${cabinTemps.averageHumidity}%` : null,
      ]
        .filter(Boolean)
        .join(' · ');

  const statusMeta =
    status === 'connected'
      ? { color: COLORS.ok, label: 'LIVE' }
      : status === 'connecting'
      ? { color: COLORS.warn, label: '연결 중' }
      : status === 'error'
      ? { color: COLORS.danger, label: '오류' }
      : { color: COLORS.active, label: 'DEMO' };

  const containerPaddingTop =
    density === 'dense'
      ? Platform.OS === 'web' ? 2 : 1
      : density === 'compact'
      ? Platform.OS === 'web' ? 3 : 5
      : Platform.OS === 'web' ? 6 : 10;
  const headerGap = density === 'dense' ? 2 : density === 'compact' ? 4 : 6;
  const headerMarginBottom = density === 'dense' ? 0 : density === 'compact' ? 6 : 10;
  const iconBtnSize = density === 'dense' ? 30 : 34;

  return (
    <View style={[styles.container, { paddingTop: containerPaddingTop }]}>
      {/* Calm Tesla Header: Name + Compact Status Badge + Settings Gear */}
      <View style={[styles.headerBlock, { gap: headerGap, marginBottom: headerMarginBottom }]}>
        <View style={styles.titleRow}>
          <View style={styles.nameStatusGroup}>
            <Text style={styles.vehicleName}>{appPrefs.vehicleName || '데구리'}</Text>
            <Pressable
              onPress={onOpenConnection}
              accessibilityLabel="Home Assistant 연결 설정"
              style={({ pressed }) => [styles.statusChip, pressed && styles.pressed]}
            >
              <View style={[styles.statusDot, { backgroundColor: statusMeta.color }]} />
              <Text style={styles.statusChipText}>{statusMeta.label}</Text>
            </Pressable>
          </View>

          <View style={styles.headerActions}>
            <Pressable
              onPress={onOpenNotifications}
              accessibilityLabel="알림함"
              style={({ pressed }) => [
                styles.settingsBtn,
                { width: iconBtnSize, height: iconBtnSize, borderRadius: iconBtnSize / 2 },
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons name="bell-outline" size={20} color={COLORS.textSecondary} />
              {unreadAlertCount > 0 && (
                <View style={styles.bellBadge}>
                  <Text style={styles.bellBadgeText}>
                    {unreadAlertCount > 9 ? '9+' : unreadAlertCount}
                  </Text>
                </View>
              )}
            </Pressable>
            <Pressable
              onPress={onOpenSettings}
              accessibilityLabel="앱 설정"
              style={({ pressed }) => [
                styles.settingsBtn,
                { width: iconBtnSize, height: iconBtnSize, borderRadius: iconBtnSize / 2 },
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons name="cog-outline" size={20} color={COLORS.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* Tesla-style battery graphic with terminal nub & charging bolt */}
        <View style={styles.batteryRow}>
          <View style={styles.batteryIconWrap}>
            <View style={[styles.batteryShell, isCharging && styles.batteryShellCharging]}>
              <View
                style={[
                  styles.batteryFill,
                  { width: `${batteryPct}%`, backgroundColor: batteryColor },
                ]}
              />
            </View>
            <View style={[styles.batteryNub, isCharging && { backgroundColor: COLORS.ok }]} />
          </View>
          {isCharging && (
            <MaterialCommunityIcons name="lightning-bolt" size={14} color={COLORS.ok} />
          )}
          <Text style={[styles.batteryPct, isCharging && { color: COLORS.ok }]}>{batteryPct}%</Text>
          <Text style={styles.batterySub}>
            {isCharging ? `충전 중 (${remainingAh}Ah)` : `${remainingAh}Ah`} · {powerSign}
            {powerW}W ({ampSign}
            {currentA.toFixed(1)}A)
          </Text>
        </View>

        <View style={styles.runtimeInline}>
          <MaterialCommunityIcons
            name={runtimeMeta.icon}
            size={12}
            color={runtimeMeta.color}
          />
          <Text style={[styles.runtimeText, { color: runtimeMeta.color }]} numberOfLines={1}>
            {runtimeMeta.text}
          </Text>
        </View>

        <View style={styles.subInfoRow}>
          <Text style={[styles.statusSub, outriggerExtended && { color: COLORS.danger }]}>
            {statusLine}
          </Text>
          {appPrefs.showWeatherOnHome && (
            <Text style={styles.locationSub} numberOfLines={1}>
              {locationLine}
            </Text>
          )}
        </View>
      </View>

      {/* Clean, light-reactive 3/4 vehicle hero melting seamlessly into #161718 */}
      <View
        style={styles.heroFrame}
        {...heroPanResponder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel="차량 이미지"
        accessibilityHint="탭하면 차량이 움직이고, 위로 밀면 차량 동작 시트가 열립니다"
        onAccessibilityTap={handleHeroPress}
      >
        <Animated.View style={[styles.heroMotion, heroMotionStyle]}>
          <Image source={VEHICLE_HERO_OFF} style={styles.heroImage} resizeMode="contain" />
          <Animated.Image
            source={VEHICLE_HERO_ON}
            style={[styles.heroImageOverlay, { opacity: glowOpacity }]}
            resizeMode="contain"
          />

        {/* Dynamic Korean License Plate overlaid directly on the front bumper bracket */}
        {Boolean(appPrefs.licensePlate) && (
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 1344 756"
            style={styles.plateSvgOverlay}
            pointerEvents="none"
          >
            {/* Outer white plate body */}
            <Polygon
              points="926,583 1005,568 1005,594 926,609"
              fill="#E8ECEF"
              stroke="#1A1C1E"
              strokeWidth="1.5"
            />
            {/* Korean blue left KOR strip */}
            <Polygon points="927,583.5 937,581.6 937,606.5 927,608.4" fill="#1E56C5" />
            {/* Skewed plate number text */}
            <G transform="translate(970.5, 591.5) skewY(-10.7)">
              <SvgText
                x="0"
                y="0"
                fill="#111316"
                fontSize="13.2"
                fontWeight="700"
                textAnchor="middle"
                letterSpacing="-0.4"
              >
                {appPrefs.licensePlate}
              </SvgText>
            </G>
          </Svg>
        )}
        </Animated.View>

        <LinearGradient
          colors={[COLORS.bg, 'rgba(22,23,24,0.35)', 'transparent']}
          locations={[0, 0.32, 1]}
          style={styles.scrimTop}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['transparent', 'rgba(22,23,24,0.52)', COLORS.bg]}
          locations={[0, 0.58, 1]}
          style={styles.scrimBottom}
          pointerEvents="none"
        />
        <LinearGradient
          colors={[COLORS.bg, 'transparent']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.scrimLeft}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['transparent', COLORS.bg]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.scrimRight}
          pointerEvents="none"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingTop: Platform.OS === 'web' ? 6 : 10,
  },
  headerBlock: {
    gap: 6,
    marginBottom: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  nameStatusGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  vehicleName: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '400',
    letterSpacing: -0.6,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusChipText: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
  settingsBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.72,
  },
  subInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: 1,
  },
  locationSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
  },
  batteryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  batteryIconWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  batteryShell: {
    width: 34,
    height: 15,
    borderRadius: 4,
    backgroundColor: COLORS.surfaceElevated,
    padding: 2,
    overflow: 'hidden',
  },
  batteryShellCharging: {
    backgroundColor: COLORS.okSoft,
  },
  batteryNub: {
    width: 2.5,
    height: 7,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: COLORS.textMuted,
    marginLeft: 1.5,
  },
  batteryFill: {
    height: '100%',
    borderRadius: 2,
  },
  batteryPct: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  batterySub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  runtimeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 1,
  },
  runtimeText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: -0.1,
    fontVariant: ['tabular-nums'],
  },
  statusSub: {
    color: COLORS.textMuted,
    fontSize: 12,
    letterSpacing: 0.2,
    marginTop: 1,
  },
  heroFrame: {
    position: 'relative',
    width: '100%',
    aspectRatio: 16 / 9,
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.sm,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroMotion: {
    width: '100%',
    height: '100%',
  },
  heroImageOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  plateSvgOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  scrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 52,
  },
  scrimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 70,
  },
  scrimLeft: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 38,
  },
  scrimRight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    width: 38,
  },
});
