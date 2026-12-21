import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ENTITIES } from '../../types/ha';
import { isD2Fault } from '../../utils/alerts';
import { formatCountdown, hvacModeLabel, toInt } from '../../utils/format';
import { buildClimateHistorySeries } from '../../utils/historySeries';
import { HistoryChartModal } from '../HistoryChartModal';
import { ToggleSwitch } from '../ToggleSwitch';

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
    getEntityByKey,
    features,
    entityOverrides,
    resolveEntity,
    cabinTemps,
    weatherEntity,
    toggleEntity,
    setInputNumber,
    triggerD2SafeToggle,
    d2LockRemainingSec,
    setClimateMode,
    setClimateTemp,
  } = useCampink();
  const [chartOpen, setChartOpen] = useState(false);

  const climateHistorySeries = buildClimateHistorySeries(features, entityOverrides);
  const d2FallbackId = resolveEntity('d2FallbackSwitch');
  const d2FallbackOn = Boolean(d2FallbackId && getEntity(d2FallbackId)?.state === 'on');

  // D2 Heater CAN entities
  const connected = getEntityByKey('d2Connected')?.state === 'on';
  const heating = getEntityByKey('d2Heating')?.state === 'on';
  const heaterState = getEntityByKey('d2State')?.state ?? 'IDLE';
  const fault = getEntityByKey('d2Fault')?.state ?? '00 (정상)';
  const command = getEntityByKey('d2Command')?.state ?? '—';
  const roomTemp = cabinTemps.average;
  const d2Target = toInt(getEntityByKey('d2TargetTemp')?.state, 23);
  const controllerTemp = toInt(getEntityByKey('d2HeaterTemp')?.state, 28);
  const ledOn = getEntityByKey('d2StatusLed')?.state === 'on';
  const isLocked = d2LockRemainingSec > 0;
  const hasFault = connected && isD2Fault(fault);

  // Freeze protection automation entities
  const freezeGuardOn = getEntityByKey('d2FreezeGuard')?.state === 'on';
  const freezeStartTemp = toInt(getEntityByKey('d2FreezeStartTemp')?.state, 3);
  const freezeStopTemp = toInt(getEntityByKey('d2FreezeStopTemp')?.state, 12);
  const freezeMinBat = toInt(getEntityByKey('d2FreezeMinBattery')?.state, 30);
  const batteryPct = toInt(getEntityByKey('batteryTotal')?.state, 85);

  const indoorTemps = [cabinTemps.livingTemp, cabinTemps.bunkerTemp].filter(
    (v): v is number => v !== null
  );
  const minIndoorTemp = indoorTemps.length > 0 ? Math.min(...indoorTemps) : roomTemp;

  // Outdoor temp & condensation hint
  const outdoorTempRaw = weatherEntity?.attributes?.temperature as number | string | undefined;
  const outdoorTemp = outdoorTempRaw !== undefined ? toInt(outdoorTempRaw, 10) : null;
  const showCondensationHint =
    cabinTemps.averageHumidity !== null &&
    cabinTemps.averageHumidity >= 65 &&
    outdoorTemp !== null &&
    outdoorTemp <= 5;

  const adjustFreezeStart = (delta: number) => {
    const next = Math.max(-5, Math.min(10, freezeStartTemp + delta));
    void setInputNumber(ENTITIES.d2FreezeStartTemp, next);
    if (freezeStopTemp < next + 5) {
      void setInputNumber(ENTITIES.d2FreezeStopTemp, Math.min(20, next + 7));
    }
  };

  const adjustFreezeStop = (delta: number) => {
    const minStop = Math.max(5, freezeStartTemp + 5);
    const next = Math.max(minStop, Math.min(20, freezeStopTemp + delta));
    void setInputNumber(ENTITIES.d2FreezeStopTemp, next);
  };

  const adjustFreezeMinBat = (delta: number) => {
    const next = Math.max(20, Math.min(60, freezeMinBat + delta));
    void setInputNumber(ENTITIES.d2FreezeMinBattery, next);
  };

  const freezeStatusMeta = !freezeGuardOn
    ? { color: COLORS.textMuted, bg: COLORS.surfaceElevated, text: '꺼짐' }
    : batteryPct < freezeMinBat
    ? { color: COLORS.warn, bg: COLORS.warnSoft, text: `배터리 보호 중 (${batteryPct}%)` }
    : minIndoorTemp <= freezeStartTemp
    ? { color: COLORS.active, bg: COLORS.activeSoft, text: `가동 기준 도달 (${minIndoorTemp}°)` }
    : { color: COLORS.ok, bg: COLORS.okSoft, text: `감시 중 · 최저 ${minIndoorTemp}°` };

  // AC entities (requires 2K inverter only when controller + 2K inverter entity exist)
  const ac = getEntityByKey('climateAc');
  const acMode = ac?.state ?? 'off';
  const acTarget = toInt(ac?.attributes?.temperature as number | undefined, 22);
  const inv2kEntity = features.campinkController ? getEntityByKey('switchInverter2k') : undefined;
  const requiresInverter2k = Boolean(inv2kEntity);
  const inverter2kOn = !requiresInverter2k || inv2kEntity?.state === 'on';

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
            <Text style={styles.chartPillText}>상세 그래프</Text>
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

        {(features.zigbeeSensors.livingTemp || features.zigbeeSensors.bunkerTemp) && (
          <View style={styles.sensorStrip}>
            {features.zigbeeSensors.livingTemp && (
              <View style={styles.sensorPill}>
                <Text style={styles.sensorName}>거실</Text>
                <Text style={styles.sensorVal}>
                  {cabinTemps.livingTemp !== null ? `${cabinTemps.livingTemp}°` : '—'}
                  {cabinTemps.livingHumidity !== null ? ` · ${cabinTemps.livingHumidity}%` : ''}
                </Text>
              </View>
            )}
            {features.zigbeeSensors.bunkerTemp && (
              <View style={styles.sensorPill}>
                <Text style={styles.sensorName}>벙커</Text>
                <Text style={styles.sensorVal}>
                  {cabinTemps.bunkerTemp !== null ? `${cabinTemps.bunkerTemp}°` : '—'}
                  {cabinTemps.bunkerHumidity !== null ? ` · ${cabinTemps.bunkerHumidity}%` : ''}
                </Text>
              </View>
            )}
          </View>
        )}

        {showCondensationHint && (
          <View style={styles.condensationBanner}>
            <MaterialCommunityIcons name="water-alert-outline" size={16} color={COLORS.active} />
            <Text style={styles.condensationText}>
              결로 주의 · 실내 습도 {cabinTemps.averageHumidity}% / 야외 {outdoorTemp}° — 5분 환기 권장
            </Text>
          </View>
        )}
      </View>

      {/* Section 1: Boiler (CAN or Fallback Switch) */}
      {features.d2Can ? (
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
          <View style={styles.metaRow}>
            <Text style={styles.metaKey}>컨트롤러 명령</Text>
            <Text style={styles.metaVal}>{command}</Text>
          </View>
          <View style={styles.metaRowLast}>
            <Text style={styles.metaKey}>모니터 상태 LED</Text>
            <Pressable
              onPress={() => toggleEntity(ENTITIES.d2StatusLed, 'light')}
              style={({ pressed }) => [
                styles.inlineLedPill,
                ledOn && styles.inlineLedPillOn,
                pressed && styles.pressed,
              ]}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: ledOn ? COLORS.pillActiveDot : COLORS.textMuted },
                ]}
              />
              <Text style={[styles.inlineLedText, ledOn && styles.inlineLedTextOn]}>
                {ledOn ? '켜짐' : '꺼짐'}
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={triggerD2SafeToggle}
          style={({ pressed }) => [
            styles.primaryBtn,
            isLocked
              ? { backgroundColor: COLORS.warnSoft, borderColor: COLORS.warnBorder }
              : heating
              ? { backgroundColor: COLORS.heatSoft, borderColor: COLORS.heatBorder }
              : { backgroundColor: COLORS.surfaceElevated, borderColor: COLORS.border },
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
      </View>
      ) : d2FallbackId ? (
        <View style={styles.surface}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleGroup}>
              <MaterialCommunityIcons
                name="fire"
                size={18}
                color={d2FallbackOn ? COLORS.heat : COLORS.textSecondary}
              />
              <Text style={styles.sectionTitle}>히터 전원</Text>
            </View>
            <ToggleSwitch
              value={d2FallbackOn}
              onValueChange={() => toggleEntity(d2FallbackId, 'switch')}
              activeColor={COLORS.heat}
            />
          </View>
          <Text style={styles.freezeFootnote}>
            D2 CAN 모니터가 비활성화되어 폴백 스위치({d2FallbackId})로 제어합니다.
          </Text>
        </View>
      ) : null}

      {/* Section 2: Freeze Protection Automation */}
      {features.d2Can && (
        <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleGroup}>
            <MaterialCommunityIcons
              name="snowflake-thermometer"
              size={18}
              color={freezeGuardOn ? COLORS.active : COLORS.textSecondary}
            />
            <Text style={styles.sectionTitle}>동파 방지 자동화</Text>
          </View>
          <ToggleSwitch
            value={freezeGuardOn}
            onValueChange={() => toggleEntity(ENTITIES.d2FreezeGuard, 'input_boolean')}
            activeColor={COLORS.active}
          />
        </View>

        <View style={styles.freezeStatusRow}>
          <View style={[styles.pill, { backgroundColor: freezeStatusMeta.bg }]}>
            <View style={[styles.dot, { backgroundColor: freezeStatusMeta.color }]} />
            <Text style={[styles.pillText, { color: freezeStatusMeta.color }]}>
              {freezeStatusMeta.text}
            </Text>
          </View>
          <Text style={styles.freezeHintShort}>거실·벙커 최저온도 기준</Text>
        </View>

        <View style={styles.stepperList}>
          <View style={styles.stepperRow}>
            <View style={styles.stepperTextCol}>
              <Text style={styles.stepperTitle}>가동 시작 온도</Text>
              <Text style={styles.stepperSub}>이 온도 이하일 때 자동 가동</Text>
            </View>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => adjustFreezeStart(-1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="minus" size={16} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.stepperVal}>{freezeStartTemp}°C</Text>
              <Pressable
                onPress={() => adjustFreezeStart(1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="plus" size={16} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.stepperRow}>
            <View style={styles.stepperTextCol}>
              <Text style={styles.stepperTitle}>정지 목표 온도</Text>
              <Text style={styles.stepperSub}>충분히 데운 뒤 정지 (잦은 재점화 방지)</Text>
            </View>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => adjustFreezeStop(-1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="minus" size={16} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.stepperVal}>{freezeStopTemp}°C</Text>
              <Pressable
                onPress={() => adjustFreezeStop(1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="plus" size={16} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.stepperRowLast}>
            <View style={styles.stepperTextCol}>
              <Text style={styles.stepperTitle}>최소 배터리 보호</Text>
              <Text style={styles.stepperSub}>하한 미만 시 자동 가동 차단</Text>
            </View>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => adjustFreezeMinBat(-5)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="minus" size={16} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.stepperVal}>{freezeMinBat}%</Text>
              <Pressable
                onPress={() => adjustFreezeMinBat(5)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="plus" size={16} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          </View>
        </View>

        <Text style={styles.freezeFootnote}>
          가동·정지 간격 최소 5°C(권장 9°C)와 15분 재점화 쿨다운, CO 경보·5분 보호 잠금이 함께 적용됩니다.
        </Text>
      </View>
      )}

      {/* Section 3: Air Conditioner */}
      {features.aircon && (
        <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleGroup}>
            <MaterialCommunityIcons
              name="air-conditioner"
              size={18}
              color={
                !inverter2kOn
                  ? COLORS.textMuted
                  : acMode === 'cool'
                  ? COLORS.active
                  : acMode === 'fan_only'
                  ? COLORS.warn
                  : COLORS.textSecondary
              }
            />
            <Text style={styles.sectionTitle}>에어컨</Text>
          </View>
          <View style={styles.acHeaderRight}>
            {requiresInverter2k && (
              <View
                style={[
                  styles.pill,
                  {
                    backgroundColor: inverter2kOn ? COLORS.okSoft : COLORS.warnSoft,
                  },
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    { backgroundColor: inverter2kOn ? COLORS.ok : COLORS.warn },
                  ]}
                />
                <Text
                  style={[
                    styles.pillText,
                    { color: inverter2kOn ? COLORS.ok : COLORS.warn },
                  ]}
                >
                  {inverter2kOn ? '2K 인버터 ON' : '2K 인버터 꺼짐'}
                </Text>
              </View>
            )}
            <Text style={styles.acStatusText}>{hvacModeLabel(acMode)}</Text>
          </View>
        </View>

        {!inverter2kOn && (
          <View style={styles.inverterReqBanner}>
            <View style={styles.inverterReqLeft}>
              <MaterialCommunityIcons
                name="lightning-bolt-circle"
                size={16}
                color={COLORS.warn}
              />
              <Text style={styles.inverterReqText}>
                2K 인버터가 켜져 있어야 에어컨을 켤 수 있습니다.
              </Text>
            </View>
            <Pressable
              onPress={() => toggleEntity(ENTITIES.switchInverter2k, 'switch')}
              style={({ pressed }) => [styles.inverterTurnOnBtn, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="2K 인버터 켜기"
            >
              <Text style={styles.inverterTurnOnText}>2K 켜기</Text>
            </Pressable>
          </View>
        )}

        <View style={[styles.acTempRow, !inverter2kOn && styles.acControlsDisabled]}>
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
            const isCreamActive = active && m.key !== 'off';
            const modeLocked = !inverter2kOn && m.key !== 'off';
            return (
              <Pressable
                key={m.key}
                onPress={() => setClimateMode(m.key)}
                style={({ pressed }) => [
                  styles.modeBtn,
                  isCreamActive
                    ? { backgroundColor: COLORS.pillActiveBg, borderColor: COLORS.pillActiveBorder }
                    : active
                    ? { backgroundColor: COLORS.surfaceElevated, borderColor: COLORS.borderStrong }
                    : undefined,
                  modeLocked && styles.acControlsDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <View
                  style={[
                    styles.dot,
                    {
                      backgroundColor: isCreamActive
                        ? COLORS.pillActiveDot
                        : active
                        ? m.color
                        : COLORS.textMuted,
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.modeText,
                    isCreamActive
                      ? { color: COLORS.pillActiveText, fontWeight: '700' }
                      : active
                      ? { color: COLORS.textPrimary, fontWeight: '600' }
                      : undefined,
                  ]}
                >
                  {m.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      )}

      <HistoryChartModal
        visible={chartOpen}
        title="실내 온습도 추이"
        seriesList={climateHistorySeries}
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
    borderWidth: 1,
    borderColor: COLORS.border,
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
  condensationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: SPACING.sm,
    backgroundColor: COLORS.activeSoft,
    borderWidth: 1,
    borderColor: COLORS.activeBorder,
    borderRadius: RADIUS.md,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  condensationText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '500',
  },
  surface: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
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
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  metaRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  inlineLedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  inlineLedPillOn: {
    backgroundColor: COLORS.pillActiveBg,
    borderColor: COLORS.pillActiveBorder,
  },
  inlineLedText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  inlineLedTextOn: {
    color: COLORS.pillActiveText,
    fontWeight: '700',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  primaryBtnText: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  freezeStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  freezeHintShort: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  stepperList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.xs,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
    gap: SPACING.sm,
  },
  stepperRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    gap: SPACING.sm,
  },
  stepperTextCol: {
    flex: 1,
    gap: 2,
  },
  stepperTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  stepperSub: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperVal: {
    minWidth: 42,
    textAlign: 'center',
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  freezeFootnote: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  acHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  acStatusText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  inverterReqBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.warnSoft,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
    borderRadius: RADIUS.md,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  inverterReqLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  inverterReqText: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
  },
  inverterTurnOnBtn: {
    backgroundColor: COLORS.pillActiveBg,
    borderWidth: 1,
    borderColor: COLORS.pillActiveBorder,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  inverterTurnOnText: {
    color: COLORS.pillActiveText,
    fontSize: 11,
    fontWeight: '700',
  },
  acControlsDisabled: {
    opacity: 0.42,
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
    borderWidth: 1,
    borderColor: COLORS.border,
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
    borderWidth: 1,
    borderColor: COLORS.border,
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
