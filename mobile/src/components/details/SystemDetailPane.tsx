import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from '../ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { ENTITIES, SENSOR_BATTERIES } from '../../types/ha';
import { formatIsoTimeHHMM, toInt, weatherLabel } from '../../utils/format';

interface SystemDetailPaneProps {
  onOpenSettings: () => void;
  onBack?: () => void;
}

export const SystemDetailPane: React.FC<SystemDetailPaneProps> = ({ onOpenSettings, onBack }) => {
  const {
    getEntity,
    settings,
    status,
    errorMessage,
    weatherEntity,
    lowBatterySensors,
    runLocationSync,
  } = useCampink();

  const piCpu = toInt(getEntity(ENTITIES.piCpuTemp)?.state, 46);
  const piPower = getEntity(ENTITIES.piPowerStatus)?.state ?? '정상';
  const controllerState = getEntity(ENTITIES.controllerStatus)?.state ?? '연결됨';
  const wifiSignal = getEntity(ENTITIES.wifiSignal)?.state;
  const location = getEntity(ENTITIES.locationName)?.state ?? '경기도 화성시';
  const sunrise = formatIsoTimeHHMM(getEntity(ENTITIES.sunNextRising)?.state);
  const sunset = formatIsoTimeHHMM(getEntity(ENTITIES.sunNextSetting)?.state);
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
            <Text style={styles.infoKey}>라즈베리파이 CPU</Text>
            <Text style={[styles.infoVal, { color: piCpu >= 70 ? COLORS.warn : COLORS.ok }]}>
              {piCpu}°C
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>라즈베리파이 전원</Text>
            <Text style={styles.infoVal}>{piPower}</Text>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoKey}>캠핑크 컨트롤러</Text>
            <Text style={styles.infoVal}>{controllerState}</Text>
          </View>
          <View style={styles.infoRowLast}>
            <Text style={styles.infoKey}>Wi-Fi 신호 세기</Text>
            <Text style={styles.infoVal}>{wifiSignal ? `${wifiSignal} dBm` : '—'}</Text>
          </View>
        </View>
      </View>

      {/* Card 2: Location, Weather & Sun */}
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
            <Text style={styles.actionPillText}>폴드8 위치 갱신</Text>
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

      {/* Card 3: Wireless Sensor Batteries */}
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
          {SENSOR_BATTERIES.map((item, idx) => {
            const raw = getEntity(item.entityId)?.state;
            const pct = raw !== undefined ? toInt(raw, -1) : -1;
            const isLow = pct >= 0 && pct <= 15;
            const isLast = idx === SENSOR_BATTERIES.length - 1;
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
    borderRadius: RADIUS.xl,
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
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  actionPillText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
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
