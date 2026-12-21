import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ENTITIES } from '../../types/ha';
import { formatIsoTimeHHMM, toInt, weatherLabel } from '../../utils/format';
import { ToggleSwitch } from '../ToggleSwitch';

interface SystemDetailPaneProps {
  onOpenSettings: () => void;
  onBack?: () => void;
}

export const SystemDetailPane: React.FC<SystemDetailPaneProps> = ({ onOpenSettings, onBack }) => {
  const {
    getEntity,
    getEntityByKey,
    features,
    sensorBatteries,
    cabinTemps,
    settings,
    status,
    errorMessage,
    weatherEntity,
    lowBatterySensors,
    runLocationSync,
    toggleEntity,
    setInputNumber,
  } = useCampink();

  const piCpuRaw = getEntityByKey('piCpuTemp')?.state;
  const piCpu = piCpuRaw !== undefined ? toInt(piCpuRaw, 0) : null;
  const electricTemp = cabinTemps.electricRoomTemp;
  const electricHum = cabinTemps.electricRoomHumidity;
  const electricColor =
    electricTemp === null
      ? COLORS.textMuted
      : electricTemp >= 40
      ? COLORS.danger
      : electricTemp >= 35
      ? COLORS.warn
      : COLORS.ok;

  // Electrical room ventilation fan & auto-cooling entities
  const fanOn = getEntityByKey('electricRoomFan')?.state === 'on';
  const fanAutoOn = getEntityByKey('electricRoomFanAuto')?.state === 'on';
  const fanStartTemp = toInt(getEntityByKey('electricRoomFanStartTemp')?.state, 35);
  const fanStopTemp = toInt(getEntityByKey('electricRoomFanStopTemp')?.state, 30);

  const adjustFanStart = (delta: number) => {
    const next = Math.max(25, Math.min(45, fanStartTemp + delta));
    void setInputNumber(ENTITIES.electricRoomFanStartTemp, next);
    if (fanStopTemp > next - 3) {
      void setInputNumber(ENTITIES.electricRoomFanStopTemp, Math.max(20, next - 5));
    }
  };

  const adjustFanStop = (delta: number) => {
    const maxStop = Math.min(42, fanStartTemp - 3);
    const next = Math.max(20, Math.min(maxStop, fanStopTemp + delta));
    void setInputNumber(ENTITIES.electricRoomFanStopTemp, next);
  };

  const fanStatusMeta = fanOn
    ? { color: COLORS.active, bg: COLORS.activeSoft, text: '환기 팬 가동 중' }
    : !fanAutoOn
    ? { color: COLORS.textMuted, bg: COLORS.surfaceElevated, text: '자동 제어 꺼짐' }
    : electricTemp !== null && electricTemp >= fanStartTemp
    ? { color: COLORS.warn, bg: COLORS.warnSoft, text: `가동 기준 도달 (${electricTemp}°C)` }
    : {
        color: COLORS.ok,
        bg: COLORS.okSoft,
        text: electricTemp !== null ? `감시 중 · 전기실 ${electricTemp}°C` : '감시 중',
      };

  const piPower = getEntityByKey('piPowerStatus')?.state ?? '—';
  const controllerState = getEntityByKey('controllerStatus')?.state ?? '—';
  const wifiSignal = getEntityByKey('wifiSignal')?.state;
  const location = getEntityByKey('locationName')?.state || '미설정';
  const sunrise = formatIsoTimeHHMM(getEntityByKey('sunNextRising')?.state);
  const sunset = formatIsoTimeHHMM(getEntityByKey('sunNextSetting')?.state);
  const outdoorTempRaw = weatherEntity?.attributes?.temperature as number | string | undefined;
  const outdoorTemp = outdoorTempRaw !== undefined ? `${toInt(outdoorTempRaw, 11)}°C` : '—';

  const statusLabel =
    status === 'connected'
      ? 'Home Assistant 연결됨'
      : status === 'connecting'
      ? 'Home Assistant 연결 중'
      : status === 'error'
      ? errorMessage || '연결 오류'
      : '데모 모드 동작 중';

  const statusColor =
    status === 'connected'
      ? COLORS.ok
      : status === 'connecting'
      ? COLORS.warn
      : status === 'error'
      ? COLORS.danger
      : COLORS.active;

  return (
    <View style={styles.container}>
      {/* Hero */}
      <View style={styles.heroBlock}>
        <View style={styles.heroTopRow}>
          {onBack ? (
            <Pressable onPress={onBack} style={({ pressed }) => [styles.backTitleBtn, pressed && styles.pressed]}>
              <MaterialCommunityIcons name="chevron-left" size={22} color={COLORS.textPrimary} />
              <Text style={styles.backTitleText}>서버 · 시스템</Text>
            </Pressable>
          ) : (
            <Text style={styles.kicker}>서버 · 시스템</Text>
          )}
        </View>
        <Text style={[styles.heroTitle, { color: statusColor }]}>{statusLabel}</Text>
      </View>

      {/* Card 1: Raspberry Pi & Home Assistant Hub */}
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.titleGroup}>
            <MaterialCommunityIcons name="server-network" size={18} color={COLORS.textSecondary} />
            <Text style={styles.sectionTitle}>허브 · 서버 상태</Text>
          </View>
          <Pressable
            onPress={onOpenSettings}
            style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="cog-outline" size={14} color={COLORS.textSecondary} />
            <Text style={styles.actionPillText}>연결 설정</Text>
          </Pressable>
        </View>

        <View style={styles.infoList}>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>HA 서버 주소</Text>
            <Text style={styles.infoVal} numberOfLines={1}>
              {settings.haUrl}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>호스트 CPU</Text>
            <Text
              style={[
                styles.infoVal,
                { color: piCpu === null ? COLORS.textMuted : piCpu >= 70 ? COLORS.warn : COLORS.ok },
              ]}
            >
              {piCpu !== null ? `${piCpu}°C` : '—'}
            </Text>
          </View>
          {features.zigbeeSensors.electricRoom && (
            <View style={styles.infoRow}>
              <Text style={styles.infoKey}>전기실 온도</Text>
              <Text style={[styles.infoVal, { color: electricColor }]}>
                {electricTemp !== null
                  ? `${electricTemp}°C${electricHum !== null ? ` · ${electricHum}%` : ''}`
                  : '—'}
              </Text>
            </View>
          )}
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>호스트 전원</Text>
            <Text style={styles.infoVal}>{piPower}</Text>
          </View>
          {features.campinkController && (
            <View style={styles.infoRow}>
              <Text style={styles.infoKey}>캠핑크 컨트롤러</Text>
              <Text style={styles.infoVal}>{controllerState}</Text>
            </View>
          )}
          <View style={styles.infoRowLast}>
            <Text style={styles.infoKey}>Wi-Fi 신호 세기</Text>
            <Text style={styles.infoVal}>{wifiSignal ? `${wifiSignal} dBm` : '—'}</Text>
          </View>
        </View>
      </View>

      {/* Card 2: Electrical Room Ventilation Fan Automation */}
      {features.zigbeeSensors.electricRoomFan && (
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.titleGroup}>
            <MaterialCommunityIcons
              name="fan"
              size={18}
              color={fanOn ? COLORS.active : fanAutoOn ? COLORS.ok : COLORS.textSecondary}
            />
            <Text style={styles.sectionTitle}>전기실 환기 팬</Text>
          </View>
          <ToggleSwitch
            value={fanAutoOn}
            onValueChange={() => toggleEntity(ENTITIES.electricRoomFanAuto, 'input_boolean')}
            activeColor={COLORS.active}
          />
        </View>

        <View style={styles.fanStatusRow}>
          <View style={[styles.statusPill, { backgroundColor: fanStatusMeta.bg }]}>
            <View style={[styles.dot, { backgroundColor: fanStatusMeta.color }]} />
            <Text style={[styles.statusPillText, { color: fanStatusMeta.color }]}>
              {fanStatusMeta.text}
            </Text>
          </View>
          <Pressable
            onPress={() => toggleEntity(ENTITIES.electricRoomFan, 'fan')}
            style={({ pressed }) => [
              styles.manualFanBtn,
              fanOn && styles.manualFanBtnOn,
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name={fanOn ? 'fan-off' : 'fan'}
              size={13}
              color={fanOn ? COLORS.pillActiveText : COLORS.textPrimary}
            />
            <Text style={[styles.manualFanText, fanOn && styles.manualFanTextOn]}>
              {fanOn ? '팬 끄기' : '수동 켜기'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.stepperList}>
          <View style={styles.stepperRow}>
            <View style={styles.stepperTextCol}>
              <Text style={styles.stepperTitle}>가동 시작 온도</Text>
              <Text style={styles.stepperSub}>전기실 온도가 이 값 이상이면 팬 가동</Text>
            </View>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => adjustFanStart(-1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="minus" size={16} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.stepperVal}>{fanStartTemp}°C</Text>
              <Pressable
                onPress={() => adjustFanStart(1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="plus" size={16} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.stepperRowLast}>
            <View style={styles.stepperTextCol}>
              <Text style={styles.stepperTitle}>정지 온도</Text>
              <Text style={styles.stepperSub}>충분히 식힌 뒤 팬 정지 (반복 방지)</Text>
            </View>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => adjustFanStop(-1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="minus" size={16} color={COLORS.textPrimary} />
              </Pressable>
              <Text style={styles.stepperVal}>{fanStopTemp}°C</Text>
              <Pressable
                onPress={() => adjustFanStop(1)}
                style={({ pressed }) => [styles.miniStepBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="plus" size={16} color={COLORS.textPrimary} />
              </Pressable>
            </View>
          </View>
        </View>

        <Text style={styles.fanFootnote}>
          가동·정지 간격 최소 3°C(권장 5°C)를 유지합니다. ESP32 팬 연동 시 설정 온도에 맞춰 자동 동작합니다.
        </Text>
      </View>
      )}

      {/* Card 3: Location, Weather & Sun */}
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.titleGroup}>
            <MaterialCommunityIcons name="map-marker-outline" size={18} color={COLORS.textSecondary} />
            <Text style={styles.sectionTitle}>위치 · 날씨</Text>
          </View>
          <Pressable
            onPress={runLocationSync}
            style={({ pressed }) => [styles.actionPill, pressed && styles.pressed]}
          >
            <MaterialCommunityIcons name="crosshairs-gps" size={14} color={COLORS.textSecondary} />
            <Text style={styles.actionPillText}>현재 위치 갱신</Text>
          </Pressable>
        </View>

        <View style={styles.infoList}>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>현재 위치</Text>
            <Text style={styles.infoVal}>{location}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>야외 날씨</Text>
            <Text style={styles.infoVal}>
              {weatherLabel(weatherEntity?.state)} · {outdoorTemp}
            </Text>
          </View>
          <View style={styles.infoRowLast}>
            <Text style={styles.infoKey}>일출 / 일몰</Text>
            <Text style={styles.infoVal}>
              {sunrise} / {sunset}
            </Text>
          </View>
        </View>
      </View>

      {/* Card 4: Wireless Sensor Batteries */}
      {sensorBatteries.length > 0 && (
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.titleGroup}>
            <MaterialCommunityIcons
              name={lowBatterySensors.length > 0 ? 'battery-alert-variant-outline' : 'battery-outline'}
              size={18}
              color={lowBatterySensors.length > 0 ? COLORS.warn : COLORS.textSecondary}
            />
            <Text style={styles.sectionTitle}>무선 센서 배터리</Text>
          </View>
        </View>

        {lowBatterySensors.length > 0 && (
          <View style={styles.lowBatBanner}>
            <Text style={styles.lowBatTitle}>배터리 교체 필요</Text>
            <Text style={styles.lowBatText}>
              {lowBatterySensors.map((s) => `${s.label} ${s.pct}%`).join(' · ')}
            </Text>
          </View>
        )}

        <View style={styles.infoList}>
          {sensorBatteries.map((item, idx) => {
            const raw = getEntity(item.entityId)?.state;
            const pct = raw !== undefined ? toInt(raw, -1) : -1;
            const isLow = pct >= 0 && pct <= 15;
            const isLast = idx === sensorBatteries.length - 1;
            return (
              <View key={item.entityId} style={isLast ? styles.infoRowLast : styles.infoRow}>
                <Text style={styles.infoKey}>{item.label}</Text>
                <Text
                  style={[
                    styles.infoVal,
                    { color: isLow ? COLORS.warn : pct >= 0 ? COLORS.textPrimary : COLORS.textMuted },
                  ]}
                >
                  {pct >= 0 ? `${pct}%${isLow ? ' · 교체 권장' : ''}` : '—'}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
      )}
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
  heroTitle: {
    fontSize: 30,
    lineHeight: 54,
    height: 54,
    fontWeight: '300',
    letterSpacing: -0.5,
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
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  actionPill: {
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
  actionPillText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  fanStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  statusPill: {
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
  statusPillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  manualFanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  manualFanBtnOn: {
    backgroundColor: COLORS.pillActiveBg,
    borderColor: COLORS.pillActiveBorder,
  },
  manualFanText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
  },
  manualFanTextOn: {
    color: COLORS.pillActiveText,
    fontWeight: '700',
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
  fanFootnote: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  infoList: {
    marginTop: 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
    gap: SPACING.md,
  },
  infoRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 11,
    gap: SPACING.md,
  },
  infoKey: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  infoVal: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
    textAlign: 'right',
  },
  pressed: {
    opacity: 0.72,
  },
  lowBatBanner: {
    backgroundColor: COLORS.warnSoft,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 2,
  },
  lowBatTitle: {
    color: COLORS.warn,
    fontSize: 12,
    fontWeight: '600',
  },
  lowBatText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
