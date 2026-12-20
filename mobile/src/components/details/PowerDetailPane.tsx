import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { CAMPINK_CHANNELS, ENTITIES, ScenarioItem } from '../../types/ha';
import {
  formatDurationKorean,
  estimateBatteryRuntime,
  PACK_BALANCE_LIMITS,
  summarizePackBalance,
} from '../../utils/energy';
import { isScenarioMatched, toFloat, toInt } from '../../utils/format';
import { ScenarioEditorModal } from '../ScenarioEditorModal';
import { HistoryChartModal, HistorySeriesConfig } from '../HistoryChartModal';
import { ControllerSyncButton } from '../ControllerSyncButton';

const BATTERY_HISTORY_SERIES: HistorySeriesConfig[] = [
  {
    key: 'all_battery',
    label: '배터리 전체',
    metrics: [
      {
        id: 'total_bat',
        label: '평균',
        entityId: ENTITIES.batteryTotal,
        unit: '%',
        color: COLORS.ok,
        axis: 'left',
        minFloor: 0,
        maxCeil: 100,
        demoBase: 85,
        demoAmp: 7,
        demoPhase: 0,
      },
      {
        id: 'pack1_bat',
        label: '팩 #1',
        entityId: ENTITIES.batteryPack1,
        unit: '%',
        color: COLORS.active,
        axis: 'left',
        minFloor: 0,
        maxCeil: 100,
        demoBase: 86,
        demoAmp: 6.5,
        demoPhase: 0.35,
      },
      {
        id: 'pack2_bat',
        label: '팩 #2',
        entityId: ENTITIES.batteryPack2,
        unit: '%',
        color: COLORS.warn,
        axis: 'left',
        minFloor: 0,
        maxCeil: 100,
        demoBase: 84,
        demoAmp: 7.4,
        demoPhase: -0.35,
      },
    ],
  },
];

const LIGHT_CHANNELS = CAMPINK_CHANNELS.filter((c) => c.domain === 'light');
const POWER_CHANNEL_ORDER: string[] = [
  ENTITIES.switchCigarJack,
  ENTITIES.switchInverter2k,
  ENTITIES.switchInverter,
  ENTITIES.switchWaterPump,
  ENTITIES.switchTv,
  ENTITIES.switchFridge,
];
const POWER_CHANNELS = POWER_CHANNEL_ORDER.map((id) =>
  CAMPINK_CHANNELS.find((c) => c.entityId === id)
).filter((c): c is (typeof CAMPINK_CHANNELS)[number] => Boolean(c));

function summarizeScenario(scenario: ScenarioItem): string {
  const vals = Object.values(scenario.actions);
  const onCount = vals.filter((v) => v === 'on').length;
  const offCount = vals.filter((v) => v === 'off').length;
  const parts = [onCount > 0 ? `켜기 ${onCount}` : null, offCount > 0 ? `끄기 ${offCount}` : null].filter(
    Boolean
  );
  return parts.length > 0 ? parts.join(' · ') : '동작 없음';
}

interface DetailPaneProps {
  onBack?: () => void;
}

export const PowerDetailPane: React.FC<DetailPaneProps> = ({ onBack }) => {
  const { getEntity, toggleEntity, runBmsRefresh, scenarios, runScenario } = useCampink();
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingScenario, setEditingScenario] = useState<ScenarioItem | null>(null);
  const [chartOpen, setChartOpen] = useState(false);

  const batteryPct = Math.max(0, Math.min(100, toInt(getEntity(ENTITIES.batteryTotal)?.state, 85)));
  const powerW = toInt(getEntity(ENTITIES.powerTotal)?.state, 0);
  const currentA = toFloat(getEntity(ENTITIES.currentTotal)?.state, 0);

  const pack1 = Math.max(0, Math.min(100, toInt(getEntity(ENTITIES.batteryPack1)?.state, batteryPct)));
  const pack1V = toFloat(getEntity(ENTITIES.batteryPack1Voltage)?.state, 13.2);
  const pack1DeltaMv = Math.round(toFloat(getEntity(ENTITIES.batteryPack1DeltaCell)?.state, 0.004) * 1000);
  const pack1Temp = toInt(getEntity(ENTITIES.batteryPack1Temp)?.state, 18);

  const pack2 = Math.max(0, Math.min(100, toInt(getEntity(ENTITIES.batteryPack2)?.state, batteryPct)));
  const pack2V = toFloat(getEntity(ENTITIES.batteryPack2Voltage)?.state, 13.2);
  const pack2DeltaMv = Math.round(toFloat(getEntity(ENTITIES.batteryPack2DeltaCell)?.state, 0.005) * 1000);
  const pack2Temp = toInt(getEntity(ENTITIES.batteryPack2Temp)?.state, 18);

  const isCharging = powerW > 5;
  const batteryColor =
    batteryPct <= 20 ? COLORS.danger : batteryPct <= 35 ? COLORS.warn : COLORS.ok;
  const powerSign = powerW > 0 ? '+' : '';
  const ampSign = currentA > 0 ? '+' : '';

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

  const balance = summarizePackBalance(
    pack1,
    pack2,
    pack1Temp,
    pack2Temp,
    pack1DeltaMv,
    pack2DeltaMv
  );
  const balanceGuidance = balance.ok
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
          <View style={styles.heroActions}>
            <ControllerSyncButton />
            <Pressable
              onPress={() => setChartOpen(true)}
              style={({ pressed }) => [styles.chartPill, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons name="chart-line" size={14} color={COLORS.textSecondary} />
              <Text style={styles.chartPillText}>24h 그래프</Text>
            </Pressable>
          </View>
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
              </Text>
            </View>
          </View>
        </View>
      </View>

      {/* Lighting (3 channels) */}
      <View style={styles.surface}>
        <Text style={styles.sectionTitle}>조명</Text>
        <View style={styles.channelRow}>
          {LIGHT_CHANNELS.map((ch) => {
            const isOn = getEntity(ch.entityId)?.state === 'on';
            return (
              <Pressable
                key={ch.entityId}
                onPress={() => toggleEntity(ch.entityId, ch.domain)}
                style={({ pressed }) => [
                  styles.tile,
                  isOn && { backgroundColor: COLORS.warnSoft },
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons
                  name={ch.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                  size={22}
                  color={isOn ? COLORS.warn : COLORS.textSecondary}
                />
                <Text style={[styles.tileLabel, isOn && { color: COLORS.textPrimary }]}>{ch.label}</Text>
                <Text style={[styles.tileState, isOn && { color: COLORS.warn }]}>
                  {isOn ? '켜짐' : '꺼짐'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Appliances / Power (6 channels incl. 2K Inverter) */}
      <View style={styles.surface}>
        <Text style={styles.sectionTitle}>전원 · 가전</Text>
        <View style={styles.channelGrid}>
          {POWER_CHANNELS.map((ch) => {
            const isOn = getEntity(ch.entityId)?.state === 'on';
            return (
              <Pressable
                key={ch.entityId}
                onPress={() => toggleEntity(ch.entityId, ch.domain)}
                style={({ pressed }) => [
                  styles.tileWide,
                  isOn && { backgroundColor: COLORS.activeSoft },
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.tileWideLeft}>
                  <MaterialCommunityIcons
                    name={ch.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                    size={20}
                    color={isOn ? COLORS.active : COLORS.textSecondary}
                  />
                  <Text style={[styles.tileLabel, isOn && { color: COLORS.textPrimary }]}>
                    {ch.label}
                  </Text>
                </View>
                <Text style={[styles.tileState, isOn && { color: COLORS.active }]}>
                  {isOn ? 'ON' : 'OFF'}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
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

      {/* 1,200Ah Battery 2-Pack BMS Detail + Refresh */}
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>배터리 · 1,200Ah</Text>
          <Pressable
            onPress={runBmsRefresh}
            style={({ pressed }) => [styles.refreshPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="refresh" size={14} color={COLORS.textSecondary} />
            <Text style={styles.refreshText}>BMS 새로고침</Text>
          </Pressable>
        </View>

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

        <View style={styles.packGroup}>
          <View style={styles.packRow}>
            <View style={styles.packLabelRow}>
              <Text style={styles.packName}>배터리 팩 #1 (600Ah)</Text>
              <Text style={styles.packPct}>{pack1}%</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pack1}%`, backgroundColor: batteryColor }]} />
            </View>
            <Text style={styles.bmsSub}>
              {pack1V.toFixed(2)}V · 셀편차 {pack1DeltaMv}mV · {pack1Temp}°C
            </Text>
          </View>

          <View style={styles.packRow}>
            <View style={styles.packLabelRow}>
              <Text style={styles.packName}>배터리 팩 #2 (600Ah)</Text>
              <Text style={styles.packPct}>{pack2}%</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${pack2}%`, backgroundColor: batteryColor }]} />
            </View>
            <Text style={styles.bmsSub}>
              {pack2V.toFixed(2)}V · 셀편차 {pack2DeltaMv}mV · {pack2Temp}°C
            </Text>
          </View>
        </View>
      </View>

      <ScenarioEditorModal
        visible={editorOpen}
        editingScenario={editingScenario}
        onClose={() => setEditorOpen(false)}
      />
      <HistoryChartModal
        visible={chartOpen}
        title="배터리 잔량 추이"
        seriesList={BATTERY_HISTORY_SERIES}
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
  heroActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  chartPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surface,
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
    borderRadius: RADIUS.xl,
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
  balanceBanner: {
    gap: 4,
    backgroundColor: COLORS.bg,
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
    backgroundColor: COLORS.surfaceElevated,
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
  tile: {
    flex: 1,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 6,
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
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.md,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  tileWideLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tileLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  tileState: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
    transform: [{ scale: 0.98 }],
  },
});
