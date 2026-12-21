import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  ImageSourcePropType,
  PanResponder,
  Platform,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Pressable } from './ui/Pressable';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { ThirdMetricPref } from '../services/storage';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { estimateBatteryRuntime, formatDurationKorean } from '../utils/energy';
import { formatIsoTimeHHMM, getPrecipitationBadge, toFloat, toInt } from '../utils/format';
import { buildBatteryHistorySeries, buildClimateHistorySeries } from '../utils/historySeries';
import { HistoryChartModal } from './HistoryChartModal';

interface HeroScene {
  id: string;
  label: string;
  source: ImageSourcePropType;
}

const HERO_SCENES: HeroScene[] = [
  { id: 'spring', label: '봄 · 벚꽃', source: require('../../assets/hero-spring.jpg') },
  { id: 'summer', label: '여름 · 바다', source: require('../../assets/hero-summer.jpg') },
  { id: 'autumn', label: '가을 · 단풍', source: require('../../assets/hero-autumn.jpg') },
  { id: 'winter', label: '겨울 · 설경', source: require('../../assets/hero-winter.jpg') },
];

const AUTO_ROTATE_INTERVAL_MS = 30000;

function getInitialSceneIndex(weatherState?: string): number {
  const w = (weatherState ?? '').toLowerCase();
  if (w.includes('snow')) return 3; // winter
  const month = new Date().getMonth() + 1;
  if (month >= 3 && month <= 5) return 0; // spring
  if (month >= 6 && month <= 8) return 1; // summer
  if (month >= 9 && month <= 11) return 2; // autumn
  return 3; // winter
}

const THIRD_METRIC_CYCLE: ThirdMetricPref[] = ['runtime', 'overnight', 'outdoor', 'sunset'];

interface VehicleHeroProps {
  onOpenSettings: () => void;
  onOpenNotifications: () => void;
  onOpenConnection: () => void;
  onOpenHeroPhotos?: () => void;
  onOpenClimate?: () => void;
  density?: 'normal' | 'compact' | 'dense';
  isUnfolded?: boolean;
  topInset?: number;
}

export const VehicleHero: React.FC<VehicleHeroProps> = ({
  onOpenSettings,
  onOpenNotifications,
  onOpenConnection,
  onOpenHeroPhotos,
  onOpenClimate,
  density = 'normal',
  isUnfolded = false,
  topInset = 0,
}) => {
  const { height: windowHeight } = useWindowDimensions();
  const {
    activeProfile,
    features,
    entityOverrides,
    batteryCapacityAh,
    getEntityByKey,
    makeMediaSource,
    runControllerSync,
    cabinTemps,
    weatherEntity,
    appPrefs,
    customHeroPhotos,
    updateAppPrefs,
    status,
    unreadAlertCount,
    showToast,
  } = useCampink();

  const thirdMetricMode: ThirdMetricPref = appPrefs.thirdMetricMode ?? 'runtime';
  const autoRotate = appPrefs.heroAutoRotate ?? true;

  const batteryHistorySeries = useMemo(
    () => buildBatteryHistorySeries(features, entityOverrides),
    [entityOverrides, features]
  );
  const climateHistorySeries = useMemo(
    () => buildClimateHistorySeries(features, entityOverrides),
    [entityOverrides, features]
  );

  const allScenes = useMemo<HeroScene[]>(() => {
    const profileScene: HeroScene | null =
      activeProfile?.image.kind === 'ha' && activeProfile.image.path.trim()
        ? {
            id: 'profile_ha_image',
            label: activeProfile.image.label || activeProfile.name,
            source: makeMediaSource(activeProfile.image.path),
          }
        : activeProfile?.image.kind === 'local' && activeProfile.image.uri.trim()
        ? {
            id: 'profile_local_image',
            label: activeProfile.image.label || activeProfile.name,
            source: { uri: activeProfile.image.uri },
          }
        : null;

    const customScenes: HeroScene[] = customHeroPhotos.map((p) => ({
      id: p.id,
      label: p.label,
      source: makeMediaSource(p.uri),
    }));

    const baseScenes = profileScene ? [profileScene] : HERO_SCENES;
    if (customScenes.length === 0) return baseScenes;
    if (profileScene) return [profileScene, ...customScenes];
    if (appPrefs.includeDefaultHeroScenes === false) return customScenes;
    return [...HERO_SCENES, ...customScenes];
  }, [activeProfile, appPrefs.includeDefaultHeroScenes, customHeroPhotos, makeMediaSource]);

  const [sceneIndex, setSceneIndex] = useState<number>(() =>
    appPrefs.heroSceneIndex !== null && appPrefs.heroSceneIndex !== undefined
      ? appPrefs.heroSceneIndex
      : getInitialSceneIndex(weatherEntity?.state)
  );
  const [prevSceneIndex, setPrevSceneIndex] = useState<number | null>(null);
  const [homeChart, setHomeChart] = useState<'battery' | 'climate' | null>(null);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Clamp scene index safely when custom photos are added or removed
  useEffect(() => {
    if (sceneIndex >= allScenes.length) {
      setSceneIndex(0);
      setPrevSceneIndex(null);
    }
  }, [allScenes.length, sceneIndex]);

  // Sync saved pinned scene index when preferences load from AsyncStorage
  useEffect(() => {
    if (!autoRotate && appPrefs.heroSceneIndex !== null && appPrefs.heroSceneIndex !== undefined) {
      setSceneIndex(Math.min(appPrefs.heroSceneIndex, Math.max(0, allScenes.length - 1)));
    }
  }, [autoRotate, appPrefs.heroSceneIndex, allScenes.length]);

  const transitionToScene = useCallback(
    (nextIdx: number, persistPin = false) => {
      const len = Math.max(1, allScenes.length);
      const normalized = ((nextIdx % len) + len) % len;
      setSceneIndex((current) => {
        if (current === normalized) return current;
        setPrevSceneIndex(current < len ? current : null);
        fadeAnim.setValue(0);
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 600,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(() => {
          setPrevSceneIndex(null);
        });
        return normalized;
      });
      if (persistPin) {
        void updateAppPrefs({ ...appPrefs, heroSceneIndex: normalized });
      }
    },
    [allScenes.length, appPrefs, fadeAnim, updateAppPrefs]
  );

  // Gentle 30s auto-rotation when enabled
  useEffect(() => {
    if (!autoRotate || allScenes.length <= 1) return;
    const id = setInterval(() => {
      transitionToScene(sceneIndex + 1, false);
    }, AUTO_ROTATE_INTERVAL_MS);
    return () => clearInterval(id);
  }, [allScenes.length, autoRotate, sceneIndex, transitionToScene]);

  const handleStepScene = useCallback(
    (delta: 1 | -1) => {
      transitionToScene(sceneIndex + delta, !autoRotate);
      if (Platform.OS !== 'web') {
        Haptics.selectionAsync().catch(() => {});
      }
    },
    [autoRotate, sceneIndex, transitionToScene]
  );

  const handleToggleAutoRotate = useCallback(() => {
    const next = !autoRotate;
    const safeIdx = Math.min(sceneIndex, Math.max(0, allScenes.length - 1));
    const sceneName = allScenes[safeIdx]?.label?.trim();
    void updateAppPrefs({
      ...appPrefs,
      heroAutoRotate: next,
      heroSceneIndex: next ? null : safeIdx,
    });
    showToast(
      next
        ? '배경 자동 전환 켜짐 (30초)'
        : sceneName
        ? `현재 배경(${sceneName}) 고정됨`
        : '현재 배경 고정됨'
    );
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  }, [allScenes, appPrefs, autoRotate, sceneIndex, showToast, updateAppPrefs]);

  const handleCycleThirdMetric = useCallback(() => {
    const idx = THIRD_METRIC_CYCLE.indexOf(thirdMetricMode);
    const next = THIRD_METRIC_CYCLE[(idx + 1) % THIRD_METRIC_CYCLE.length];
    void updateAppPrefs({ ...appPrefs, thirdMetricMode: next });
  }, [appPrefs, thirdMetricMode, updateAppPrefs]);

  // Swipe left/right to cycle seasonal background (no tap lurch, no swipe-up modal)
  const heroPanResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) > 36 && Math.abs(g.dx) > Math.abs(g.dy) * 1.2) {
            handleStepScene(g.dx < 0 ? 1 : -1);
          }
        },
      }),
    [handleStepScene]
  );

  const batteryPct = Math.max(0, Math.min(100, toInt(getEntityByKey('batteryTotal')?.state, 0)));
  const powerW = toInt(getEntityByKey('powerTotal')?.state, 0);
  const currentA = toFloat(getEntityByKey('currentTotal')?.state, 0);
  const cabinTemp = cabinTemps.average;
  const outriggerExtended =
    features.zigbeeSensors.outrigger && getEntityByKey('doorContact')?.state === 'on';
  const freezeGuardOn = features.d2Can && getEntityByKey('d2FreezeGuard')?.state === 'on';
  const freezeStartTemp = toInt(getEntityByKey('d2FreezeStartTemp')?.state, 3);
  const freezeStopTemp = toInt(getEntityByKey('d2FreezeStopTemp')?.state, 12);
  const freezeMinBat = toInt(getEntityByKey('d2FreezeMinBattery')?.state, 30);
  const d2Heating = features.d2Can && getEntityByKey('d2Heating')?.state === 'on';

  const freezeBadgeMeta = batteryPct < freezeMinBat
    ? { color: COLORS.warn, text: `동파방지 · 배터리 보호` }
    : d2Heating
    ? { color: COLORS.heat, text: `동파방지 · 보일러 가동` }
    : { color: COLORS.active, text: `동파방지 · ${freezeStartTemp}°→${freezeStopTemp}°` };

  const location = getEntityByKey('locationName')?.state || '';
  const shortLocation = location ? location.split(' ').slice(-1)[0] || location : '위치 미설정';
  const outdoorTempRaw = weatherEntity?.attributes?.temperature as number | string | undefined;
  const outdoorTemp = outdoorTempRaw !== undefined ? toInt(outdoorTempRaw, 12) : null;
  const sunriseIso = getEntityByKey('sunNextRising')?.state;
  const sunsetIso = getEntityByKey('sunNextSetting')?.state;
  const sunrise = formatIsoTimeHHMM(sunriseIso);
  const sunset = formatIsoTimeHHMM(sunsetIso);
  const sunriseMs = sunriseIso ? new Date(sunriseIso).getTime() : Number.NaN;
  const sunsetMs = sunsetIso ? new Date(sunsetIso).getTime() : Number.NaN;
  const isNextSunrise =
    Number.isFinite(sunriseMs) && (!Number.isFinite(sunsetMs) || sunriseMs < sunsetMs);
  const precipBadge = getPrecipitationBadge(weatherEntity?.state);

  const pack1Charging = features.bms && getEntityByKey('batteryPack1Charging')?.state === 'on';
  const pack2Charging =
    features.bms && features.bmsPackCount >= 2 && getEntityByKey('batteryPack2Charging')?.state === 'on';
  const isCharging = powerW > 5 || pack1Charging || pack2Charging;

  const powerSign = powerW > 0 ? '+' : '';
  const remainingAh = Math.round((batteryCapacityAh * batteryPct) / 100).toLocaleString('ko-KR');
  const runtime = estimateBatteryRuntime(batteryPct, powerW, currentA, batteryCapacityAh);

  const nextSunSummary =
    isNextSunrise && sunrise !== '—'
      ? `일출 ${sunrise}`
      : sunset !== '—'
      ? `일몰 ${sunset}`
      : sunrise !== '—'
      ? `일출 ${sunrise}`
      : null;

  const locationLine = [
    location,
    outdoorTemp !== null ? `야외 ${outdoorTemp}°` : null,
    nextSunSummary,
  ]
    .filter(Boolean)
    .join(' · ');

  const thirdMetric = useMemo(() => {
    if (thirdMetricMode === 'overnight') {
      const currentAh = (batteryCapacityAh * batteryPct) / 100;
      if (powerW < -5) {
        const drawAmps = Math.abs(currentA) > 0.2 ? Math.abs(currentA) : Math.abs(powerW) / 13.2;
        const projected = Math.max(0, Math.round(((currentAh - drawAmps * 8) / batteryCapacityAh) * 100));
        return {
          label: '8시간 뒤',
          value: `약 ${projected}%`,
          sub: `현재 -${Math.abs(powerW)}W 기준`,
          valueColor:
            projected <= 20 ? COLORS.danger : projected <= 35 ? COLORS.warn : COLORS.textPrimary,
        };
      }
      if (powerW > 5) {
        const chargeAmps = Math.abs(currentA) > 0.2 ? Math.abs(currentA) : Math.abs(powerW) / 13.2;
        const projected = Math.min(100, Math.round(((currentAh + chargeAmps * 8) / batteryCapacityAh) * 100));
        return {
          label: '8시간 뒤',
          value: projected >= 100 ? '만충' : `약 ${projected}%`,
          sub: `충전 +${Math.abs(powerW)}W 기준`,
          valueColor: COLORS.ok,
        };
      }
      return {
        label: '8시간 뒤',
        value: `${batteryPct}%`,
        sub: '부하 없음 · 유지',
        valueColor: COLORS.textPrimary,
      };
    }
    if (thirdMetricMode === 'outdoor') {
      return {
        label: '야외 온도',
        value: outdoorTemp !== null ? `${outdoorTemp}°` : '—',
        sub: [precipBadge?.label ?? null, shortLocation, !precipBadge ? nextSunSummary : null]
          .filter(Boolean)
          .join(' · '),
        valueColor: COLORS.textPrimary,
      };
    }
    if (thirdMetricMode === 'sunset') {
      if (isNextSunrise && sunrise !== '—') {
        return {
          label: '일출',
          value: sunrise,
          sub: sunset !== '—' ? `일몰 ${sunset}` : shortLocation,
          valueColor: COLORS.textPrimary,
        };
      }
      return {
        label: '일몰',
        value: sunset,
        sub: sunrise !== '—' ? `일출 ${sunrise}` : shortLocation,
        valueColor: COLORS.textPrimary,
      };
    }

    if (runtime.mode === 'full') {
      return {
        label: '배터리 상태',
        value: '만충',
        sub: '100% · 충전 완료',
        valueColor: COLORS.ok,
      };
    }
    if (runtime.mode === 'low') {
      return {
        label: '충전 필요',
        value: `${batteryPct}%`,
        sub: '20% 이하 · 주의',
        valueColor: COLORS.danger,
      };
    }
    if (runtime.mode === 'idle' || runtime.seconds === null) {
      return {
        label: '사용 가능',
        value: '대기',
        sub: '부하 없음',
        valueColor: COLORS.textPrimary,
      };
    }
    const duration = formatDurationKorean(runtime.seconds);
    if (runtime.mode === 'charging') {
      return {
        label: '완충까지',
        value: duration,
        sub: `충전 +${Math.abs(powerW)}W · 추정`,
        valueColor: COLORS.ok,
      };
    }
    const valueColor =
      runtime.seconds <= 3600 ? COLORS.danger : batteryPct <= 35 ? COLORS.warn : COLORS.textPrimary;
    return {
      label: '사용 가능',
      value: duration,
      sub: '20% 기준 · 추정',
      valueColor,
    };
  }, [
    batteryCapacityAh,
    batteryPct,
    currentA,
    isNextSunrise,
    nextSunSummary,
    outdoorTemp,
    powerW,
    precipBadge,
    runtime,
    shortLocation,
    sunrise,
    sunset,
    thirdMetricMode,
  ]);

  const statusMeta =
    status === 'connected'
      ? { color: COLORS.ok, label: 'LIVE' }
      : status === 'connecting'
      ? { color: COLORS.warn, label: '연결 중' }
      : status === 'error'
      ? { color: COLORS.danger, label: '오류' }
      : { color: COLORS.active, label: 'DEMO' };

  const safeSceneIndex = Math.min(sceneIndex, Math.max(0, allScenes.length - 1));
  const currentScene = allScenes[safeSceneIndex] ?? HERO_SCENES[0];
  const prevScene =
    prevSceneIndex !== null && prevSceneIndex < allScenes.length ? allScenes[prevSceneIndex] : null;

  const baseHeaderTop =
    density === 'dense' ? 8 : density === 'compact' ? 10 : Platform.OS === 'web' ? 12 : 10;
  const headerPaddingTop = topInset + baseHeaderTop;
  const iconBtnSize = density === 'dense' ? 32 : 38;

  const heroHeight = isUnfolded
    ? density === 'dense'
      ? 220
      : density === 'compact'
      ? 258
      : 300
    : Math.round(Math.max(305, Math.min(390, windowHeight * 0.43))) + Math.round(topInset * 0.45);

  const kpiPaddingV = density === 'dense' ? 10 : density === 'compact' ? 12 : 15;
  const kpiValueSize = density === 'dense' ? 21 : density === 'compact' ? 24 : 27;

  return (
    <View style={styles.container}>
      {/* Full-bleed Seasonal Hero Stage with Slim Overlaid Glass Header */}
      <View
        style={[
          styles.heroStage,
          isUnfolded && styles.heroStageUnfolded,
          { height: heroHeight },
        ]}
      >
        <View
          style={StyleSheet.absoluteFill}
          {...heroPanResponder.panHandlers}
          accessible
          accessibilityLabel={`차량 배경 ${currentScene.label}`}
          accessibilityHint="좌우로 밀어 계절 배경을 바꿀 수 있습니다"
        >
          {prevScene && (
            <Image source={prevScene.source} style={styles.heroImage} resizeMode="cover" />
          )}
          <Animated.Image
            source={currentScene.source}
            style={[styles.heroImage, prevScene ? { opacity: fadeAnim } : undefined]}
            resizeMode="cover"
          />
        </View>

        {/* Top & Bottom Atmospheric Scrims melting into COLORS.bg */}
        <LinearGradient
          colors={['rgba(14,16,18,0.78)', 'rgba(14,16,18,0.28)', 'transparent']}
          locations={[0, 0.52, 1]}
          style={[styles.scrimTop, { height: 120 + topInset }]}
          pointerEvents="none"
        />
        <LinearGradient
          colors={['transparent', 'rgba(14,16,18,0.52)', COLORS.bg]}
          locations={[0, 0.58, 1]}
          style={styles.scrimBottom}
          pointerEvents="none"
        />

        {/* Slim Overlaid Header Block (no duplicate battery/indoor temp rows) */}
        <View
          style={[
            styles.headerOverlay,
            {
              paddingTop: headerPaddingTop,
              paddingHorizontal: isUnfolded ? SPACING.md : SPACING.lg,
            },
          ]}
        >
          <View style={styles.titleRow}>
            <View style={styles.nameStatusGroup}>
              <Text style={[styles.vehicleName, density === 'dense' && styles.vehicleNameDense]}>
                {activeProfile?.name || appPrefs.vehicleName || '캠핑카'}
              </Text>
              {Boolean(appPrefs.licensePlate) && (
                <View style={styles.plateBadge} accessibilityLabel={`차량 번호 ${appPrefs.licensePlate}`}>
                  <View style={styles.plateKorBand}>
                    <Text style={styles.plateKorText}>KOR</Text>
                  </View>
                  <View style={styles.plateBody}>
                    <View style={styles.plateBolt} />
                    <Text style={styles.plateText} numberOfLines={1}>
                      {appPrefs.licensePlate}
                    </Text>
                    <View style={styles.plateBolt} />
                  </View>
                </View>
              )}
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
                  styles.glassIconBtn,
                  { width: iconBtnSize, height: iconBtnSize, borderRadius: iconBtnSize / 2 },
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons name="bell-outline" size={20} color={COLORS.textPrimary} />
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
                  styles.glassIconBtn,
                  { width: iconBtnSize, height: iconBtnSize, borderRadius: iconBtnSize / 2 },
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons name="cog-outline" size={20} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          </View>

          {outriggerExtended ? (
            <View style={styles.outriggerAlertPill}>
              <MaterialCommunityIcons name="alert-outline" size={13} color={COLORS.danger} />
              <Text style={styles.outriggerAlertText}>아웃트리거 펼쳐짐 · 출발 전 확인</Text>
            </View>
          ) : appPrefs.showWeatherOnHome ? (
            <View style={styles.weatherRow}>
              {precipBadge && (
                <View
                  style={[
                    styles.weatherBadge,
                    { backgroundColor: precipBadge.bg, borderColor: precipBadge.border },
                  ]}
                >
                  <MaterialCommunityIcons
                    name={precipBadge.icon}
                    size={12}
                    color={precipBadge.color}
                  />
                  <Text style={[styles.weatherBadgeText, { color: precipBadge.color }]}>
                    {precipBadge.label}
                  </Text>
                </View>
              )}
              <Text style={styles.locationSub} numberOfLines={1}>
                {locationLine}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Bottom overlay bar: freeze protection pill (left) + scene controls (right) */}
        <View
          style={[
            styles.heroBottomBar,
            { paddingHorizontal: isUnfolded ? SPACING.md : SPACING.lg },
          ]}
          pointerEvents="box-none"
        >
          {freezeGuardOn ? (
            <Pressable
              onPress={onOpenClimate}
              disabled={!onOpenClimate}
              accessibilityRole="button"
              accessibilityLabel={`${freezeBadgeMeta.text}, 탭하여 공조 설정 보기`}
              style={({ pressed }) => [styles.freezeHeroPill, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons
                name="snowflake-thermometer"
                size={12}
                color={freezeBadgeMeta.color}
              />
              <Text style={[styles.freezeHeroPillText, { color: freezeBadgeMeta.color }]} numberOfLines={1}>
                {freezeBadgeMeta.text}
              </Text>
            </Pressable>
          ) : (
            <View />
          )}

          <View style={styles.sceneControlsRow}>
            {features.campinkController && (
              <Pressable
                onPress={() => void runControllerSync()}
                accessibilityRole="button"
                accessibilityLabel="캠핑크 컨트롤러 상태 동기화"
                style={({ pressed }) => [styles.scenePill, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="refresh" size={12} color={COLORS.pillActiveBg} />
                <Text style={styles.sceneLabel}>동기화</Text>
              </Pressable>
            )}
            {onOpenHeroPhotos && (
              <Pressable
                onPress={onOpenHeroPhotos}
                accessibilityRole="button"
                accessibilityLabel="히어로 배경 사진 업로드 및 관리"
                style={({ pressed }) => [styles.sceneUploadBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons
                  name="image-plus"
                  size={13}
                  color={COLORS.textPrimary}
                />
              </Pressable>
            )}
            <Pressable
              onPress={() => handleStepScene(1)}
              onLongPress={handleToggleAutoRotate}
              accessibilityRole="button"
              accessibilityLabel={`현재 배경 ${currentScene.label || '사용자 사진'}, 탭하여 다음 배경, 길게 눌러 자동 전환 켜기/끄기`}
              style={({ pressed }) => [styles.scenePill, pressed && styles.pressed]}
            >
              {allScenes.length <= 6 ? (
                <View style={styles.sceneDots}>
                  {allScenes.map((scene, idx) => (
                    <View
                      key={scene.id}
                      style={[styles.sceneDot, idx === safeSceneIndex && styles.sceneDotActive]}
                    />
                  ))}
                </View>
              ) : (
                <Text style={styles.sceneCountText}>
                  {safeSceneIndex + 1}/{allScenes.length}
                </Text>
              )}
              {currentScene.label.trim().length > 0 && (
                <Text style={styles.sceneLabel} numberOfLines={1}>
                  {currentScene.label}
                </Text>
              )}
              <MaterialCommunityIcons
                name={autoRotate ? 'autorenew' : 'pin-outline'}
                size={11}
                color={autoRotate ? COLORS.pillActiveBg : COLORS.textMuted}
              />
            </Pressable>
          </View>
        </View>
      </View>

      {/* 3-Column Key Metric Strip */}
      <View
        style={[
          styles.kpiStrip,
          {
            paddingVertical: kpiPaddingV,
            paddingHorizontal: isUnfolded ? SPACING.xs : SPACING.md,
          },
        ]}
      >
        <Pressable
          onPress={() => setHomeChart('battery')}
          accessibilityRole="button"
          accessibilityLabel={`배터리 ${batteryPct}%, 탭하여 배터리 상세 그래프 보기`}
          style={({ pressed }) => [styles.kpiCol, pressed && styles.pressed]}
        >
          <View style={styles.kpiLabelRow}>
            <View style={styles.kpiSwapLabelWrap}>
              <View style={styles.kpiInlineLabel}>
                {isCharging && (
                  <MaterialCommunityIcons name="lightning-bolt" size={12} color={COLORS.ok} />
                )}
                <Text style={[styles.kpiLabel, isCharging && { color: COLORS.ok, fontWeight: '600' }]}>
                  {isCharging ? '충전 중' : '배터리'}
                </Text>
              </View>
              <MaterialCommunityIcons
                name="chart-line"
                size={11}
                color={COLORS.textMuted}
                style={styles.kpiSwapIcon}
              />
            </View>
          </View>
          <Text
            style={[
              styles.kpiValue,
              { fontSize: kpiValueSize },
              isCharging && { color: COLORS.ok },
              batteryPct <= 20 && !isCharging && { color: COLORS.danger },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {batteryPct}%
          </Text>
          <Text style={styles.kpiSub} numberOfLines={1}>
            {remainingAh}Ah · {powerSign}
            {powerW}W
          </Text>
        </Pressable>

        <View style={styles.kpiDivider} />

        <Pressable
          onPress={() => setHomeChart('climate')}
          accessibilityRole="button"
          accessibilityLabel={`실내 온도 ${cabinTemp}도, 탭하여 실내 온습도 상세 그래프 보기`}
          style={({ pressed }) => [styles.kpiCol, pressed && styles.pressed]}
        >
          <View style={styles.kpiLabelRow}>
            <View style={styles.kpiSwapLabelWrap}>
              <Text style={styles.kpiLabel}>실내 온도</Text>
              <MaterialCommunityIcons
                name="chart-line"
                size={11}
                color={COLORS.textMuted}
                style={styles.kpiSwapIcon}
              />
            </View>
          </View>
          <Text
            style={[styles.kpiValue, { fontSize: kpiValueSize }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {cabinTemp}°
          </Text>
          <Text style={styles.kpiSub} numberOfLines={1}>
            {cabinTemps.averageHumidity !== null
              ? `실내 · 습도 ${cabinTemps.averageHumidity}%`
              : '실내 평균'}
          </Text>
        </Pressable>

        <View style={styles.kpiDivider} />

        <Pressable
          onPress={handleCycleThirdMetric}
          accessibilityRole="button"
          accessibilityLabel={`${thirdMetric.label} ${thirdMetric.value}, 탭하여 표시 항목 전환`}
          style={({ pressed }) => [styles.kpiCol, pressed && styles.pressed]}
        >
          <View style={styles.kpiLabelRow}>
            <View style={styles.kpiSwapLabelWrap}>
              <Text style={styles.kpiLabel}>{thirdMetric.label}</Text>
              <MaterialCommunityIcons
                name="swap-horizontal"
                size={11}
                color={COLORS.textMuted}
                style={styles.kpiSwapIcon}
              />
            </View>
          </View>
          <Text
            style={[
              styles.kpiValue,
              { fontSize: kpiValueSize, color: thirdMetric.valueColor },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {thirdMetric.value}
          </Text>
          <Text style={styles.kpiSub} numberOfLines={1}>
            {thirdMetric.sub}
          </Text>
        </Pressable>
      </View>

      <HistoryChartModal
        visible={homeChart !== null}
        title={homeChart === 'climate' ? '실내 온습도 추이' : '배터리 추이'}
        seriesList={homeChart === 'climate' ? climateHistorySeries : batteryHistorySeries}
        onClose={() => setHomeChart(null)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  heroStage: {
    position: 'relative',
    width: '100%',
    backgroundColor: '#121316',
    overflow: 'hidden',
  },
  heroStageUnfolded: {
    borderRadius: RADIUS.lg,
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  scrimTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
  },
  scrimBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 84,
    zIndex: 1,
  },
  headerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 2,
    gap: 5,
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
    flexWrap: 'wrap',
    gap: 8,
    flexShrink: 1,
  },
  plateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 22,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#F3F5F8',
    borderWidth: 1,
    borderColor: 'rgba(20, 24, 30, 0.72)',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  plateKorBand: {
    width: 15,
    height: '100%',
    backgroundColor: '#1E54B7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  plateKorText: {
    color: '#FFFFFF',
    fontSize: 5.5,
    fontWeight: '800',
    letterSpacing: 0.1,
  },
  plateBody: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 5,
  },
  plateBolt: {
    width: 2.5,
    height: 2.5,
    borderRadius: 1.25,
    backgroundColor: 'rgba(22, 26, 32, 0.35)',
  },
  plateText: {
    color: '#16191E',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
  },
  vehicleName: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '600',
    letterSpacing: -0.6,
  },
  vehicleNameDense: {
    fontSize: 24,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.pillGlass,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusChipText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.7,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  glassIconBtn: {
    backgroundColor: COLORS.pillGlass,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 8.5,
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
  weatherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  weatherBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    flexShrink: 0,
  },
  weatherBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
  locationSub: {
    color: 'rgba(244,245,246,0.78)',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  outriggerAlertPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  outriggerAlertText: {
    color: COLORS.danger,
    fontSize: 11,
    fontWeight: '700',
  },
  heroBottomBar: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    right: 0,
    zIndex: 3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  freezeHeroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(14, 16, 18, 0.72)',
    borderWidth: 1,
    borderColor: COLORS.activeBorder,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    flexShrink: 1,
  },
  freezeHeroPillText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.1,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  sceneControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  sceneUploadBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(14, 16, 18, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scenePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(14, 16, 18, 0.56)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    maxWidth: 200,
  },
  sceneCountText: {
    color: COLORS.pillActiveBg,
    fontSize: 9.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  sceneDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sceneDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.32)',
  },
  sceneDotActive: {
    width: 10,
    backgroundColor: COLORS.pillActiveBg,
  },
  sceneLabel: {
    color: 'rgba(244, 245, 246, 0.85)',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  kpiStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiCol: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    gap: 3,
  },
  kpiLabelRow: {
    height: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  kpiSwapLabelWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiInlineLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  kpiLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '500',
    letterSpacing: 0.1,
  },
  kpiSwapIcon: {
    position: 'absolute',
    right: -14,
    opacity: 0.65,
  },
  kpiValue: {
    color: COLORS.textPrimary,
    fontWeight: '700',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  kpiSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  kpiDivider: {
    width: StyleSheet.hairlineWidth,
    height: 44,
    backgroundColor: COLORS.divider,
  },
  pressed: {
    opacity: 0.72,
  },
});
