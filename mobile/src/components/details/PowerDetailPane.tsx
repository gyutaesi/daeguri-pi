import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ScenarioItem } from '../../types/ha';
import { POWER_CHANNEL_KEYS } from '../../utils/entityResolver';
import {
  formatDurationKorean,
  estimateBatteryRuntime,
  PACK_BALANCE_LIMITS,
  summarizePackBalance,
} from '../../utils/energy';
import { isScenarioMatched, toFloat, toInt } from '../../utils/format';
import { ScenarioEditorModal } from '../ScenarioEditorModal';
import { HistoryChartModal } from '../HistoryChartModal';
import { buildBatteryHistorySeries } from '../../utils/historySeries';

function summarizeScenario(scenario: ScenarioItem): string {
  const vals = Object.values(scenario.actions);
  const onCount = vals.filter((v) => v === 'on').length;
  const offCount = vals.filter((v) => v === 'off').length;
  const parts = [onCount > 0 ? `켜기 ${onCount}` : null, offCount > 0 ? `끄기 ${offCount}` : null].filter(
    Boolean
  );
  return parts.length > 0 ? parts.join(' · ') : '동작 없음';
}

interface LightDimmerRowProps {
  label: string;
  icon: string;
  brightnessPct: number;
  onCommit: (pct: number) => void;
  onDragStateChange: (dragging: boolean) => void;
}

const LightDimmerRow: React.FC<LightDimmerRowProps> = ({
  label,
  icon,
  brightnessPct,
  onCommit,
  onDragStateChange,
}) => {
  const [dragPct, setDragPct] = useState<number | null>(null);
  const barRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const boundsRef = useRef<{ x: number; width: number }>({ x: 0, width: 0 });
  const latestPctRef = useRef(brightnessPct);
  const callbacksRef = useRef({ onCommit, onDragStateChange });
  callbacksRef.current = { onCommit, onDragStateChange };

  useEffect(() => {
    if (dragPct === null) {
      latestPctRef.current = brightnessPct;
    }
  }, [brightnessPct, dragPct]);

  useEffect(() => {
    return () => {
      callbacksRef.current.onDragStateChange(false);
    };
  }, []);

  const displayPct = dragPct ?? brightnessPct;

  const calcPct = (pageX: number, locationX: number): number => {
    const { x, width } = boundsRef.current;
    if (width <= 0) return latestPctRef.current;
    const localX = Platform.OS === 'web' ? locationX : pageX - x;
    const raw = (localX / width) * 100;
    return Math.max(10, Math.min(100, Math.round(raw / 5) * 5));
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          callbacksRef.current.onDragStateChange(true);
          const { pageX, locationX } = evt.nativeEvent;
          if (Platform.OS !== 'web' && barRef.current) {
            barRef.current.measureInWindow((mx, _my, mw) => {
              if (mw > 0) boundsRef.current = { x: mx, width: mw };
              const next = calcPct(pageX, locationX);
              latestPctRef.current = next;
              setDragPct(next);
            });
          } else {
            const next = calcPct(pageX, locationX);
            latestPctRef.current = next;
            setDragPct(next);
          }
        },
        onPanResponderMove: (evt) => {
          const next = calcPct(evt.nativeEvent.pageX, evt.nativeEvent.locationX);
          latestPctRef.current = next;
          setDragPct(next);
        },
        onPanResponderRelease: () => {
          callbacksRef.current.onDragStateChange(false);
          const target = latestPctRef.current;
          setDragPct(null);
          callbacksRef.current.onCommit(target);
        },
        onPanResponderTerminate: () => {
          callbacksRef.current.onDragStateChange(false);
          const target = latestPctRef.current;
          setDragPct(null);
          callbacksRef.current.onCommit(target);
        },
      }),
    []
  );

  return (
    <View style={styles.dimmerRow}>
      <View style={styles.dimmerHeader}>
        <View style={styles.dimmerTitleGroup}>
          <MaterialCommunityIcons
            name={icon as keyof typeof MaterialCommunityIcons.glyphMap}
            size={15}
            color={COLORS.pillActiveBg}
          />
          <Text style={styles.dimmerLabel}>{label} 밝기</Text>
        </View>
        <Text style={styles.dimmerPct}>{displayPct}%</Text>
      </View>
      <View style={styles.dimmerControlRow}>
        <Pressable
          onPress={() => onCommit(Math.max(10, brightnessPct - 10))}
          style={({ pressed }) => [styles.dimmerStepBtn, pressed && styles.pressed]}
          accessibilityLabel={`${label} 밝기 낮추기`}
        >
          <MaterialCommunityIcons name="minus" size={14} color={COLORS.textPrimary} />
        </Pressable>
        <View
          ref={barRef}
          style={styles.dimmerBarTouch}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0) boundsRef.current.width = w;
            if (Platform.OS !== 'web') {
              barRef.current?.measureInWindow((mx, _my, mw) => {
                if (mw > 0) boundsRef.current = { x: mx, width: mw };
              });
            }
          }}
          {...panResponder.panHandlers}
        >
          <View style={styles.dimmerTrack} pointerEvents="none">
            <View style={[styles.dimmerFill, { width: `${displayPct}%` }]} pointerEvents="none" />
          </View>
          <View style={[styles.dimmerThumb, { left: `${displayPct}%` }]} pointerEvents="none" />
        </View>
        <Pressable
          onPress={() => onCommit(Math.min(100, brightnessPct + 10))}
          style={({ pressed }) => [styles.dimmerStepBtn, pressed && styles.pressed]}
          accessibilityLabel={`${label} 밝기 높이기`}
        >
          <MaterialCommunityIcons name="plus" size={14} color={COLORS.textPrimary} />
        </Pressable>
      </View>
    </View>
  );
};

interface DetailPaneProps {
  onBack?: () => void;
}

export const PowerDetailPane: React.FC<DetailPaneProps> = ({ onBack }) => {
  const {
    getEntity,
    getEntityByKey,
    features,
    entityOverrides,
    batteryCapacityAh,
    campinkChannels,
    bmsPacks,
    cabinTemps,
    toggleEntity,
    setLightBrightness,
    setScrollLocked,
    runBmsRefresh,
    runControllerSync,
    scenarios,
    runScenario,
  } = useCampink();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingScenario, setEditingScenario] = useState<ScenarioItem | null>(null);
  const [chartOpen, setChartOpen] = useState(false);

  const batteryHistorySeries = useMemo(
    () => buildBatteryHistorySeries(features, entityOverrides),
    [entityOverrides, features]
  );

  const lightChannels = useMemo(
    () => campinkChannels.filter((c) => c.domain === 'light'),
    [campinkChannels]
  );
  const powerChannels = useMemo(
    () =>
      POWER_CHANNEL_KEYS.map((key) => campinkChannels.find((c) => c.key === key)).filter(
        (c): c is (typeof campinkChannels)[number] => Boolean(c)
      ),
    [campinkChannels]
  );

  const batteryPct = Math.max(0, Math.min(100, toInt(getEntityByKey('batteryTotal')?.state, 0)));
  const powerW = toInt(getEntityByKey('powerTotal')?.state, 0);
  const currentA = toFloat(getEntityByKey('currentTotal')?.state, 0);

  const packReadings = bmsPacks.map((pack) => ({
    ...pack,
    soc: Math.max(0, Math.min(100, toInt(getEntity(pack.socId)?.state, batteryPct))),
    voltage: toFloat(getEntity(pack.voltageId)?.state, 0),
    deltaMv: Math.round(toFloat(getEntity(pack.deltaCellId)?.state, 0) * 1000),
    temp: toInt(getEntity(pack.tempId)?.state, 0),
  }));
  const hasTwoPacks = packReadings.length === 2;

  const isCharging = powerW > 5;
  const batteryColor =
    batteryPct <= 20 ? COLORS.danger : batteryPct <= 35 ? COLORS.warn : COLORS.ok;
  const powerSign = powerW > 0 ? '+' : '';
  const ampSign = currentA > 0 ? '+' : '';

  const runtime = estimateBatteryRuntime(batteryPct, powerW, currentA, batteryCapacityAh);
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

  // 8-hour overnight battery projection based on current net discharge
  const overnightProjectedPct = (() => {
    if (powerW >= -5) return null;
    const drawAmps = Math.abs(currentA) > 0.2 ? Math.abs(currentA) : Math.abs(powerW) / 13.2;
    const usedAh8h = drawAmps * 8;
    const currentAh = (batteryCapacityAh * batteryPct) / 100;
    return Math.max(0, Math.round(((currentAh - usedAh8h) / batteryCapacityAh) * 100));
  })();

  const balance = hasTwoPacks
    ? summarizePackBalance(
        packReadings[0].soc,
        packReadings[1].soc,
        packReadings[0].temp,
        packReadings[1].temp,
        packReadings[0].deltaMv,
        packReadings[1].deltaMv
      )
    : null;
  const balanceGuidance =
    !balance || balance.ok
      ? null
      : [
          balance.exceedPct ? '잔량차: 충전 완료 후 밸런싱·병렬 배선 확인' : null,
          balance.exceedTemp ? '온도차: 통풍/직사광·한쪽 발열 확인' : null,
          balance.exceedCell ? '셀편차: 충전 완료 후 밸런싱, 지속 시 셀 점검' : null,
        ]
          .filter(Boolean)
          .join(' · ');

  return (
    <View style={styles.container}>
      {/* Battery Hero */}
      <View style={styles.heroBlock}>
        <View style={styles.heroTopRow}>
          {onBack ? (
            <Pressable onPress={onBack} style={({ pressed }) => [styles.backTitleBtn, pressed && styles.pressed]}>
              <MaterialCommunityIcons name="chevron-left" size={22} color={COLORS.textPrimary} />
              <Text style={styles.backTitleText}>전원 · 조명</Text>
            </Pressable>
          ) : (
            <Text style={styles.kicker}>전원 · 조명</Text>
          )}
          <Pressable
            onPress={() => setChartOpen(true)}
            style={({ pressed }) => [styles.chartPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="chart-line" size={14} color={COLORS.textSecondary} />
            <Text style={styles.chartPillText}>상세 그래프</Text>
          </Pressable>
        </View>
        <View style={styles.heroRow}>
          <View style={styles.heroNumberRow}>
            <Text style={styles.heroNum}>{batteryPct}</Text>
            <Text style={styles.heroUnit}>%</Text>
          </View>
          <View style={styles.heroUsageCol}>
            <Text style={[styles.heroSub, isCharging && { color: COLORS.ok }]}>
              {powerSign}
              {powerW}W · {ampSign}
              {currentA.toFixed(1)}A
            </Text>
            <View style={styles.runtimeInline}>
              <MaterialCommunityIcons
                name={runtimeMeta.icon}
                size={12}
                color={runtimeMeta.color}
              />
              <Text style={[styles.runtimeText, { color: runtimeMeta.color }]}>
                {runtimeMeta.text}
                {overnightProjectedPct !== null ? ` · 8시간 뒤 약 ${overnightProjectedPct}%` : ''}
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Lighting (dynamic channels + Dimming controls for active lights) */}
      {features.campinkController && lightChannels.length > 0 && (
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>조명</Text>
          <Pressable
            onPress={runControllerSync}
            style={({ pressed }) => [styles.refreshPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="refresh" size={14} color={COLORS.textSecondary} />
            <Text style={styles.refreshText}>상태 동기화</Text>
          </Pressable>
        </View>
        <View style={styles.channelRow}>
          {lightChannels.map((ch) => {
            const entity = getEntity(ch.entityId);
            const isOn = entity?.state === 'on';
            const rawBrightness = entity?.attributes?.brightness;
            const brightnessPct =
              typeof rawBrightness === 'number'
                ? Math.max(1, Math.min(100, Math.round((rawBrightness / 255) * 100)))
                : 100;
            return (
              <Pressable
                key={ch.entityId}
                onPress={() => toggleEntity(ch.entityId, ch.domain)}
                style={({ pressed }) => [
                  styles.tile,
                  isOn && styles.tileActive,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name={ch.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                  size={22}
                  color={isOn ? COLORS.pillActiveText : COLORS.textSecondary}
                />
                <Text style={[styles.tileLabel, isOn && styles.tileLabelActive]}>{ch.label}</Text>
                <View style={styles.tileStateRow}>
                  {isOn && <View style={styles.activeDot} />}
                  <Text style={[styles.tileState, isOn && styles.tileStateActive]}>
                    {isOn ? `${brightnessPct}%` : '꺼짐'}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {lightChannels.some((ch) => getEntity(ch.entityId)?.state === 'on') && (
          <View style={styles.dimmerList}>
            {lightChannels.map((ch) => {
              const entity = getEntity(ch.entityId);
              if (entity?.state !== 'on') return null;
              const rawBrightness = entity.attributes?.brightness;
              const brightnessPct =
                typeof rawBrightness === 'number'
                  ? Math.max(10, Math.min(100, Math.round((rawBrightness / 255) * 100)))
                  : 100;
              return (
                <LightDimmerRow
                  key={`dim_${ch.entityId}`}
                  label={ch.label}
                  icon={ch.icon}
                  brightnessPct={brightnessPct}
                  onCommit={(pct) => void setLightBrightness(ch.entityId, pct)}
                  onDragStateChange={setScrollLocked}
                />
              );
            })}
          </View>
        )}
      </View>
      )}

      {/* Appliances / Power (dynamic channels) */}
      {features.campinkController && powerChannels.length > 0 && (
      <View style={styles.surface}>
        <Text style={styles.sectionTitle}>전원 · 가전</Text>
        <View style={styles.channelGrid}>
          {powerChannels.map((ch) => {
            const isOn = getEntity(ch.entityId)?.state === 'on';
            return (
              <Pressable
                key={ch.entityId}
                onPress={() => toggleEntity(ch.entityId, ch.domain)}
                style={({ pressed }) => [
                  styles.tileWide,
                  isOn && styles.tileActive,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.tileWideLeft}>
                  <MaterialCommunityIcons
                    name={ch.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                    size={20}
                    color={isOn ? COLORS.pillActiveText : COLORS.textSecondary}
                  />
                  <View style={styles.tileWideTextCol}>
                    <Text style={[styles.tileLabel, isOn && styles.tileLabelActive]}>
                      {ch.label}
                    </Text>
                    {ch.subtitle ? (
                      <Text style={[styles.tileSub, isOn && styles.tileSubActive]}>
                        {ch.subtitle}
                      </Text>
                    ) : null}
                  </View>
                </View>
                <View style={styles.tileStateRow}>
                  {isOn && <View style={styles.activeDot} />}
                  <Text style={[styles.tileState, isOn && styles.tileStateActive]}>
                    {isOn ? 'ON' : 'OFF'}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
      )}
      {/* Editable One-tap Camping Scenarios */}
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>시나리오</Text>
          <Pressable
            onPress={() => {
              setEditingScenario(null);
              setEditorOpen(true);
            }}
            style={({ pressed }) => [styles.refreshPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="plus" size={14} color={COLORS.textSecondary} />
            <Text style={styles.refreshText}>추가</Text>
          </Pressable>
        </View>

        <View style={styles.scenarioGrid}>
          {scenarios.map((sc) => {
            const matched = isScenarioMatched(sc.actions, (id) => getEntity(id)?.state);
            return (
              <View
                key={sc.id}
                style={[styles.scenarioCard, matched && { backgroundColor: COLORS.okSoft }]}
              >
                <Pressable
                  onPress={() => runScenario(sc.id)}
                  onLongPress={() => {
                    setEditingScenario(sc);
                    setEditorOpen(true);
                  }}
                  style={({ pressed }) => [styles.scenarioMain, pressed && styles.pressed]}
                >
                  <MaterialCommunityIcons
                    name={sc.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                    size={19}
                    color={matched ? COLORS.ok : COLORS.textSecondary}
                  />
                  <View style={styles.scenarioInfo}>
                    <Text
                      style={[styles.scenarioTitle, matched && { color: COLORS.textPrimary }]}
                      numberOfLines={1}
                    >
                      {sc.name}
                    </Text>
                    <Text
                      style={[styles.scenarioSub, matched && { color: COLORS.ok }]}
                      numberOfLines={1}
                    >
                      {matched ? '적용 중' : summarizeScenario(sc)}
                    </Text>
                  </View>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setEditingScenario(sc);
                    setEditorOpen(true);
                  }}
                  accessibilityLabel={`${sc.name} 편집`}
                  style={({ pressed }) => [styles.scenarioEditBtn, pressed && styles.pressed]}
                >
                  <MaterialCommunityIcons
                    name="pencil-outline"
                    size={14}
                    color={matched ? COLORS.ok : COLORS.textMuted}
                  />
                </Pressable>
              </View>
            );
          })}
        </View>
      </View>

      {/* Battery BMS Detail (0 / 1 / 2 packs) + Refresh */}
      {features.bms && (
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            배터리 · {batteryCapacityAh.toLocaleString('ko-KR')}Ah
          </Text>
          <Pressable
            onPress={runBmsRefresh}
            style={({ pressed }) => [styles.refreshPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="refresh" size={14} color={COLORS.textSecondary} />
            <Text style={styles.refreshText}>BMS 새로고침</Text>
          </Pressable>
        </View>

        {cabinTemps.electricRoomTemp !== null && (
          <View
            style={[
              styles.electricTempRow,
              cabinTemps.electricRoomTemp >= 40
                ? { backgroundColor: COLORS.dangerSoft, borderColor: COLORS.dangerBorder }
                : cabinTemps.electricRoomTemp >= 35
                ? { backgroundColor: COLORS.warnSoft, borderColor: COLORS.warnBorder }
                : undefined,
            ]}
          >
            <View style={styles.electricTempLeft}>
              <MaterialCommunityIcons
                name="thermometer"
                size={15}
                color={
                  cabinTemps.electricRoomTemp >= 40
                    ? COLORS.danger
                    : cabinTemps.electricRoomTemp >= 35
                    ? COLORS.warn
                    : COLORS.ok
                }
              />
              <Text style={styles.electricTempLabel}>전기실 온도</Text>
            </View>
            <Text
              style={[
                styles.electricTempVal,
                {
                  color:
                    cabinTemps.electricRoomTemp >= 40
                      ? COLORS.danger
                      : cabinTemps.electricRoomTemp >= 35
                      ? COLORS.warn
                      : COLORS.textPrimary,
                },
              ]}
            >
              {cabinTemps.electricRoomTemp}°C
              {cabinTemps.electricRoomHumidity !== null ? ` · ${cabinTemps.electricRoomHumidity}%` : ''}
              {cabinTemps.electricRoomTemp >= 40 ? ' · 과열 주의' : ''}
            </Text>
          </View>
        )}

        {balance && (
          <View
            style={[
              styles.balanceBanner,
              !balance.ok && { backgroundColor: COLORS.warnSoft },
            ]}
          >
            <View style={styles.balanceTopRow}>
              <View style={styles.balanceLeft}>
                <View
                  style={[
                    styles.balanceDot,
                    { backgroundColor: balance.ok ? COLORS.ok : COLORS.warn },
                  ]}
                />
                <Text
                  style={[
                    styles.balanceTitle,
                    { color: balance.ok ? COLORS.ok : COLORS.warn },
                  ]}
                >
                  팩 밸런스 {balance.ok ? '양호' : '확인 필요'}
                </Text>
              </View>
              <Text style={styles.balanceSub}>
                잔량차 {balance.diffPct}%p · 온도차 {balance.diffTempC}°C · 셀편차 최대{' '}
                {balance.maxDeltaMv}mV
              </Text>
            </View>
            <Text style={styles.balanceCriteria}>
              기준: 잔량차 {PACK_BALANCE_LIMITS.diffPct}%p 미만 · 온도차{' '}
              {PACK_BALANCE_LIMITS.diffTempC}°C 미만 · 셀편차 {PACK_BALANCE_LIMITS.maxDeltaMv}mV 미만
            </Text>
            {balanceGuidance && (
              <Text style={styles.balanceGuide}>{balanceGuidance}</Text>
            )}
          </View>
        )}

        {packReadings.length > 0 && (
          <View style={styles.packGroup}>
            {packReadings.map((pack) => (
              <View key={pack.socId} style={styles.packRow}>
                <View style={styles.packLabelRow}>
                  <Text style={styles.packName}>
                    {pack.label} ({Math.round(batteryCapacityAh / packReadings.length)}Ah)
                  </Text>
                  <Text style={styles.packPct}>{pack.soc}%</Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pack.soc}%`, backgroundColor: batteryColor }]} />
                </View>
                <Text style={styles.bmsSub}>
                  {pack.voltage.toFixed(2)}V · 셀편차 {pack.deltaMv}mV · {pack.temp}°C
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
      )}

      <ScenarioEditorModal
        visible={editorOpen}
        editingScenario={editingScenario}
        onClose={() => setEditorOpen(false)}
      />
      <HistoryChartModal
        visible={chartOpen}
        title="배터리 잔량 추이"
        seriesList={batteryHistorySeries}
        onClose={() => setChartOpen(false)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: SPACING.lg,
  },
  heroBlock: {
    paddingHorizontal: SPACING.xs,
    gap: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 28,
  },
  chartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  chartPillText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  kicker: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  backTitleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: -6,
    paddingVertical: 2,
    paddingRight: 8,
  },
  backTitleText: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
  },
  heroNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  heroUsageCol: {
    flex: 1,
    marginLeft: 12,
    gap: 3,
    justifyContent: 'center',
  },
  heroNum: {
    color: COLORS.textPrimary,
    fontSize: 44,
    lineHeight: 52,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.5,
  },
  heroUnit: {
    color: COLORS.textSecondary,
    fontSize: 20,
    fontWeight: '300',
    marginLeft: 2,
  },
  heroSub: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  runtimeInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  runtimeText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: -0.1,
    fontVariant: ['tabular-nums'],
  },
  surface: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  refreshPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  refreshText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  packGroup: {
    gap: SPACING.md,
    marginTop: 2,
  },
  electricTempRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  electricTempLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  electricTempLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  electricTempVal: {
    fontSize: 12.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  balanceBanner: {
    gap: 4,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  balanceTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  balanceLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  balanceDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  balanceTitle: {
    fontSize: 12,
    fontWeight: '600',
  },
  balanceSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  balanceCriteria: {
    color: COLORS.textMuted,
    fontSize: 10,
    lineHeight: 14,
  },
  balanceGuide: {
    color: COLORS.warn,
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
    marginTop: 2,
  },
  packRow: {
    gap: 6,
  },
  packLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  packName: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  packPct: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  track: {
    height: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceElevated,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.pill,
  },
  bmsSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  scenarioGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  scenarioCard: {
    width: '48.2%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
  },
  scenarioMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    paddingLeft: 13,
    paddingRight: 4,
  },
  scenarioEditBtn: {
    paddingVertical: 13,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scenarioInfo: {
    flex: 1,
    gap: 2,
  },
  scenarioTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  scenarioSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  channelRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  dimmerList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.md,
    gap: SPACING.md,
  },
  dimmerRow: {
    gap: 6,
  },
  dimmerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dimmerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dimmerLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  dimmerPct: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  dimmerControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dimmerStepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dimmerBarTouch: {
    flex: 1,
    height: 28,
    justifyContent: 'center',
    position: 'relative',
  },
  dimmerTrack: {
    height: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceElevated,
    overflow: 'hidden',
  },
  dimmerFill: {
    height: '100%',
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.pillActiveBg,
  },
  dimmerThumb: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    marginLeft: -8,
    backgroundColor: COLORS.pillActiveBg,
    borderWidth: 2,
    borderColor: COLORS.bg,
  },
  tile: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
  },
  tileActive: {
    backgroundColor: COLORS.pillActiveBg,
    borderColor: COLORS.pillActiveBorder,
  },
  channelGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  tileWide: {
    width: '48.2%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  tileWideLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tileWideTextCol: {
    gap: 1,
  },
  tileSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '500',
  },
  tileSubActive: {
    color: 'rgba(20, 21, 23, 0.72)',
  },
  tileLabel: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  tileLabelActive: {
    color: COLORS.pillActiveText,
    fontWeight: '700',
  },
  tileStateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  activeDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.pillActiveDot,
  },
  tileState: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  tileStateActive: {
    color: COLORS.pillActiveText,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.98 }],
  },
});
