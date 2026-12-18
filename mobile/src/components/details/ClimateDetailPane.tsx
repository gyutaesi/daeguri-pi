import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ENTITIES } from '../../types/ha';
import { isD2Fault } from '../../utils/alerts';
import { formatCountdown, hvacModeLabel, toInt } from '../../utils/format';
import { HistoryChartModal, HistorySeriesConfig } from '../HistoryChartModal';

const CLIMATE_HISTORY_SERIES: HistorySeriesConfig[] = [
  {
    key: 'combined',
    label: '통합',
    metrics: [
      {
        id: 'comb_temp',
        label: '실내 온도',
        entityId: ENTITIES.livingTemp,
        unit: '°',
        color: COLORS.heat,
        axis: 'left',
        demoBase: 21,
        demoAmp: 2.2,
        demoPhase: 0,
      },
      {
        id: 'comb_hum',
        label: '실내 습도',
        entityId: ENTITIES.livingHumidity,
        unit: '%',
        color: COLORS.active,
        axis: 'right',
        dashed: true,
        minFloor: 20,
        maxCeil: 80,
        demoBase: 48,
        demoAmp: 6,
        demoPhase: 1.6,
      },
    ],
  },
  {
    key: 'temp_all',
    label: '온도',
    metrics: [
      {
        id: 'living_temp',
        label: '거실',
        entityId: ENTITIES.livingTemp,
        unit: '°',
        color: COLORS.heat,
        axis: 'left',
        demoBase: 21,
        demoAmp: 2.2,
        demoPhase: 0,
      },
      {
        id: 'bunker_temp',
        label: '벙커',
        entityId: ENTITIES.bunkerTemp,
        unit: '°',
        color: COLORS.warn,
        axis: 'left',
        demoBase: 23,
        demoAmp: 2.4,
        demoPhase: 0.4,
      },
    ],
  },
  {
    key: 'hum_all',
    label: '습도',
    metrics: [
      {
        id: 'living_hum',
        label: '거실',
        entityId: ENTITIES.livingHumidity,
        unit: '%',
        color: COLORS.active,
        axis: 'left',
        minFloor: 20,
        maxCeil: 80,
        demoBase: 48,
        demoAmp: 6,
        demoPhase: 0.2,
      },
      {
        id: 'bunker_hum',
        label: '벙커',
        entityId: ENTITIES.bunkerHumidity,
        unit: '%',
        color: COLORS.ok,
        axis: 'left',
        minFloor: 20,
        maxCeil: 80,
        demoBase: 43,
        demoAmp: 5.5,
        demoPhase: 1.2,
      },
    ],
  },
];

const AC_MODES = [
  { key: 'off', label: '꺼짐', color: COLORS.textSecondary },
  { key: 'cool', label: '냉방', color: COLORS.active },
  { key: 'fan_only', label: '송풍', color: COLORS.warn },
  { key: 'dry', label: '제습', color: COLORS.ok },
];

interface DetailPaneProps {
  onBack?: () => void;
}

export const ClimateDetailPane: React.FC<DetailPaneProps> = ({ onBack }) => {
  const {
    getEntity,
    cabinTemps,
    toggleEntity,
    triggerD2SafeToggle,
    d2LockRemainingSec,
    setClimateMode,
    setClimateTemp,
  } = useCampink();
  const [chartOpen, setChartOpen] = useState(false);

  // D2 Heater CAN entities
  const connected = getEntity(ENTITIES.d2Connected)?.state === 'on';
  const heating = getEntity(ENTITIES.d2Heating)?.state === 'on';
  const heaterState = getEntity(ENTITIES.d2State)?.state ?? 'IDLE';
  const fault = getEntity(ENTITIES.d2Fault)?.state ?? '00 (정상)';
  const command = getEntity(ENTITIES.d2Command)?.state ?? '—';
  const roomTemp = cabinTemps.average;
  const d2Target = toInt(getEntity(ENTITIES.d2TargetTemp)?.state, 23);
  const controllerTemp = toInt(getEntity(ENTITIES.d2HeaterTemp)?.state, 28);
  const ledOn = getEntity(ENTITIES.d2StatusLed)?.state === 'on';
  const isLocked = d2LockRemainingSec > 0;

  // CAN monitor naturally drops when the controller sleeps; treat it as idle, not an error.
  const hasFault = connected && isD2Fault(fault);

  // AC entities
  const ac = getEntity(ENTITIES.climateAc);
  const acMode = ac?.state ?? 'off';
  const acTarget = toInt(ac?.attributes?.temperature as number | undefined, 22);

  return (
    <View style={styles.container}>
      {/* Calm Hero Header + Individual Indoor Sensor Strip */}
      <View style={styles.heroBlock}>
        <View style={styles.heroTopRow}>
          {onBack ? (
            <Pressable onPress={onBack} style={({ pressed }) => [styles.backTitleBtn, pressed && styles.pressed]}>
              <MaterialCommunityIcons name="chevron-left" size={22} color={COLORS.textPrimary} />
              <Text style={styles.backTitleText}>공조</Text>
            </Pressable>
          ) : (
            <Text style={styles.kicker}>공조</Text>
          )}
          <Pressable
            onPress={() => setChartOpen(true)}
            style={({ pressed }) => [styles.chartPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="chart-line" size={14} color={COLORS.textSecondary} />
            <Text style={styles.chartPillText}>24h 그래프</Text>
          </Pressable>
        </View>

        <View style={styles.heroTempRow}>
          <Text style={styles.heroTemp}>{roomTemp}</Text>
          <Text style={styles.heroUnit}>°C</Text>
          {cabinTemps.averageHumidity !== null && (
            <>
              <Text style={styles.heroSlash}>/</Text>
              <Text style={styles.heroHum}>{cabinTemps.averageHumidity}</Text>
              <Text style={styles.heroUnit}>%</Text>
            </>
          )}
          <Text style={styles.heroSub}>실내 평균</Text>
        </View>

        <View style={styles.sensorStrip}>
          <View style={styles.sensorPill}>
            <Text style={styles.sensorName}>거실</Text>
            <Text style={styles.sensorVal}>
              {cabinTemps.livingTemp !== null ? `${cabinTemps.livingTemp}°` : '—'}
              {cabinTemps.livingHumidity !== null ? ` · ${cabinTemps.livingHumidity}%` : ''}
            </Text>
          </View>
          <View style={styles.sensorPill}>
            <Text style={styles.sensorName}>벙커</Text>
            <Text style={styles.sensorVal}>
              {cabinTemps.bunkerTemp !== null ? `${cabinTemps.bunkerTemp}°` : '—'}
              {cabinTemps.bunkerHumidity !== null ? ` · ${cabinTemps.bunkerHumidity}%` : ''}
            </Text>
          </View>
        </View>
      </View>

      {/* Section 1: Boiler (CAN) */}
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleGroup}>
            <MaterialCommunityIcons
              name="fire"
              size={18}
              color={hasFault ? COLORS.danger : heating ? COLORS.heat : COLORS.textSecondary}
            />
            <Text style={styles.sectionTitle}>보일러</Text>
          </View>
          <View
            style={[
              styles.pill,
              { backgroundColor: connected ? COLORS.okSoft : COLORS.surfaceElevated },
            ]}
          >
            <View
              style={[
                styles.dot,
                { backgroundColor: connected ? COLORS.ok : COLORS.textMuted },
              ]}
            />
            <Text style={[styles.pillText, { color: connected ? COLORS.ok : COLORS.textSecondary }]}>
              {connected ? 'CAN 연결' : '대기 중'}
            </Text>
          </View>
        </View>

        <View style={styles.statGrid}>
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>목표 온도</Text>
            <Text style={[styles.statVal, heating && { color: COLORS.heat }]}>{d2Target}°</Text>
          </View>
          <View style={styles.vertSep} />
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>컨트롤러 온도</Text>
            <Text style={styles.statVal}>{controllerTemp}°</Text>
          </View>
          <View style={styles.vertSep} />
          <View style={styles.statItem}>
            <Text style={styles.statLabel}>고장 코드</Text>
            <Text
              style={[
                styles.statValSmall,
                { color: hasFault ? COLORS.danger : connected ? COLORS.ok : COLORS.textMuted },
              ]}
            >
              {hasFault ? fault : connected ? '정상' : '—'}
            </Text>
          </View>
        </View>

        <View style={styles.metaRows}>
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>가동 상태</Text>
            <Text style={[styles.metaVal, heating && { color: COLORS.heat }]}>{heaterState}</Text>
          </View>
          <View style={styles.metaRowLast}>
            <Text style={styles.metaKey}>컨트롤러 명령</Text>
            <Text style={styles.metaVal}>{command}</Text>
          </View>
        </View>

        <View style={styles.actionRow}>
          <Pressable
            onPress={triggerD2SafeToggle}
            style={({ pressed }) => [
              styles.primaryBtn,
              isLocked
                ? { backgroundColor: COLORS.warnSoft }
                : heating
                ? { backgroundColor: COLORS.heatSoft }
                : { backgroundColor: COLORS.surfaceElevated },
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name={isLocked ? 'lock-clock' : heating ? 'power' : 'fire'}
              size={18}
              color={isLocked ? COLORS.warn : heating ? COLORS.heat : COLORS.textPrimary}
            />
            <Text
              style={[
                styles.primaryBtnText,
                isLocked && { color: COLORS.warn },
                !isLocked && heating && { color: COLORS.heat },
              ]}
            >
              {isLocked
                ? `5분 보호 잠금 · ${formatCountdown(d2LockRemainingSec)}`
                : heating
                ? '보일러 끄기'
                : '보일러 켜기'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => toggleEntity(ENTITIES.d2StatusLed, 'light')}
            style={({ pressed }) => [
              styles.secondaryBtn,
              ledOn && { backgroundColor: COLORS.activeSoft },
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name="led-on"
              size={18}
              color={ledOn ? COLORS.active : COLORS.textSecondary}
            />
            <Text style={[styles.secondaryBtnText, ledOn && { color: COLORS.active }]}>LED</Text>
          </Pressable>
        </View>
      </View>

      {/* Section 2: Air Conditioner */}
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleGroup}>
            <MaterialCommunityIcons
              name="air-conditioner"
              size={18}
              color={acMode === 'cool' ? COLORS.active : acMode === 'fan_only' ? COLORS.warn : COLORS.textSecondary}
            />
            <Text style={styles.sectionTitle}>에어컨</Text>
          </View>
          <Text style={styles.acStatusText}>{hvacModeLabel(acMode)}</Text>
        </View>

        <View style={styles.acTempRow}>
          <Pressable
            onPress={() => setClimateTemp(acTarget - 1)}
            style={({ pressed }) => [styles.roundStepBtn, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="minus" size={20} color={COLORS.textPrimary} />
          </Pressable>

          <View style={styles.acCenterTemp}>
            <Text style={styles.acTempNum}>{acTarget}°</Text>
            <Text style={styles.statLabel}>설정 온도</Text>
          </View>

          <Pressable
            onPress={() => setClimateTemp(acTarget + 1)}
            style={({ pressed }) => [styles.roundStepBtn, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="plus" size={20} color={COLORS.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.modeRow}>
          {AC_MODES.map((m) => {
            const active = acMode === m.key;
            return (
              <Pressable
                key={m.key}
                onPress={() => setClimateMode(m.key)}
                style={({ pressed }) => [
                  styles.modeBtn,
                  active && { backgroundColor: COLORS.surfaceElevated },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.dot, { backgroundColor: active ? m.color : COLORS.textMuted }]} />
                <Text style={[styles.modeText, active && { color: COLORS.textPrimary, fontWeight: '600' }]}>
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <HistoryChartModal
        visible={chartOpen}
        title="실내 온습도 추이"
        seriesList={CLIMATE_HISTORY_SERIES}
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
  heroTempRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    height: 54,
  },
  heroTemp: {
    color: COLORS.textPrimary,
    fontSize: 44,
    lineHeight: 52,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1.5,
  },
  heroSlash: {
    color: COLORS.textMuted,
    fontSize: 22,
    fontWeight: '200',
    marginHorizontal: 8,
  },
  heroHum: {
    color: COLORS.textPrimary,
    fontSize: 36,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
    letterSpacing: -1,
  },
  heroUnit: {
    color: COLORS.textSecondary,
    fontSize: 20,
    fontWeight: '300',
    marginLeft: 2,
  },
  heroSub: {
    color: COLORS.textMuted,
    fontSize: 13,
    marginLeft: 10,
  },
  sensorStrip: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  sensorPill: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  sensorName: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  sensorVal: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  surface: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.lg,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  statGrid: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  vertSep: {
    width: StyleSheet.hairlineWidth,
    height: 34,
    backgroundColor: COLORS.divider,
  },
  statLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  statVal: {
    color: COLORS.textPrimary,
    fontSize: 28,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
  },
  statValSmall: {
    fontSize: 16,
    fontWeight: '500',
    marginTop: 6,
  },
  metaRows: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  metaRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  metaKey: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  metaVal: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
  },
  primaryBtnText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  secondaryBtn: {
    width: 72,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.md,
  },
  secondaryBtnText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  acStatusText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  acTempRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
  },
  roundStepBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acCenterTemp: {
    alignItems: 'center',
  },
  acTempNum: {
    color: COLORS.textPrimary,
    fontSize: 40,
    fontWeight: '200',
    fontVariant: ['tabular-nums'],
  },
  modeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.bg,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  modeText: {
    color: COLORS.textSecondary,
    fontSize: 12,
  },
  pressed: {
    opacity: 0.72,
  },
});
