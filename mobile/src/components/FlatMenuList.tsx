import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { CAMPINK_CHANNELS, ENTITIES } from '../types/ha';
import { hvacModeLabel, toInt } from '../utils/format';

export type DetailSection = 'climate' | 'power' | 'security' | 'system';

interface FlatMenuListProps {
  activeSection: DetailSection | null;
  isUnfolded: boolean;
  onSelectSection: (section: DetailSection) => void;
  density?: 'normal' | 'compact' | 'dense';
  /** Optional override for the gap below the quick-controls divider. */
  topMargin?: number;
}

export const FlatMenuList: React.FC<FlatMenuListProps> = ({
  activeSection,
  isUnfolded,
  onSelectSection,
  density = 'normal',
  topMargin,
}) => {
  const { getEntity, cabinTemps, status, lowBatterySensors } = useCampink();

  // 1. Climate summary (Living + Bunker + Boiler average + humidity)
  const roomTemp = cabinTemps.average;
  const avgHumidity = cabinTemps.averageHumidity;
  const d2Heating = getEntity(ENTITIES.d2Heating)?.state === 'on';
  const d2Target = toInt(getEntity(ENTITIES.d2TargetTemp)?.state, 23);
  const acMode = getEntity(ENTITIES.climateAc)?.state ?? 'off';
  const acTarget = toInt(getEntity(ENTITIES.climateAc)?.attributes?.temperature as number | undefined, 22);

  const climateSub = [
    `실내 ${roomTemp}°`,
    avgHumidity !== null ? `습도 ${avgHumidity}%` : null,
    d2Heating ? `보일러 ${d2Target}°` : '보일러 꺼짐',
    acMode !== 'off' ? `에어컨 ${hvacModeLabel(acMode)} ${acTarget}°` : '에어컨 꺼짐',
  ]
    .filter(Boolean)
    .join(' · ');

  // 2. Power & Lighting summary
  const batteryPct = toInt(getEntity(ENTITIES.batteryTotal)?.state, 85);
  const activeChannels = CAMPINK_CHANNELS.filter((c) => getEntity(c.entityId)?.state === 'on').length;
  const powerSub = `배터리 ${batteryPct}% · ${CAMPINK_CHANNELS.length}구 중 ${activeChannels}개 켜짐`;

  // 3. Security & Safety summary
  const guardOn = getEntity(ENTITIES.cctvGuardMode)?.state === 'on';
  const outriggerExtended = getEntity(ENTITIES.doorContact)?.state === 'on';
  const coAlarm = getEntity(ENTITIES.coAlarm)?.state === 'on';
  const coPpm = toInt(getEntity(ENTITIES.coPpm)?.state, 0);

  const securitySub = coAlarm
    ? `CO 경보 (${coPpm}ppm) · 즉시 확인`
    : outriggerExtended
    ? `아웃트리거 펼쳐짐 · 출발 전 확인`
    : `CCTV ${guardOn ? '방범 켜짐' : '방범 꺼짐'} · 아웃트리거 접힘 · CO 정상`;

  // 4. Server & System summary
  const piCpu = toInt(getEntity(ENTITIES.piCpuTemp)?.state, 46);
  const haStatusShort =
    status === 'connected'
      ? 'HA 연결됨'
      : status === 'connecting'
      ? 'HA 연결 중'
      : status === 'error'
      ? 'HA 오류'
      : '데모 모드';
  const systemSub =
    lowBatterySensors.length > 0
      ? `${haStatusShort} · RPi ${piCpu}°C · 센서 저전압 ${lowBatterySensors.length}건`
      : `${haStatusShort} · RPi ${piCpu}°C · 컨트롤러 정상`;

  const rows: {
    key: DetailSection;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    iconColor: string;
    title: string;
    subtitle: string;
    subtitleAlert?: boolean;
  }[] = [
    {
      key: 'climate',
      icon: 'fan',
      iconColor: d2Heating ? COLORS.heat : acMode !== 'off' ? COLORS.active : COLORS.textSecondary,
      title: '공조',
      subtitle: climateSub,
    },
    {
      key: 'power',
      icon: 'lightning-bolt',
      iconColor: activeChannels > 0 ? COLORS.warn : COLORS.textSecondary,
      title: '전원 · 조명',
      subtitle: powerSub,
    },
    {
      key: 'security',
      icon: coAlarm || outriggerExtended ? 'alert-octagon' : guardOn ? 'shield-check' : 'shield',
      iconColor: coAlarm || outriggerExtended ? COLORS.danger : guardOn ? COLORS.ok : COLORS.textSecondary,
      title: '보안 · 안전',
      subtitle: securitySub,
      subtitleAlert: coAlarm || outriggerExtended,
    },
    {
      key: 'system',
      icon: 'server-network',
      iconColor:
        status === 'error'
          ? COLORS.danger
          : lowBatterySensors.length > 0
          ? COLORS.warn
          : status === 'connected'
          ? COLORS.active
          : COLORS.textSecondary,
      title: '서버 · 시스템',
      subtitle: systemSub,
      subtitleAlert: status === 'error',
    },
  ];

  const listGap = density === 'dense' ? 1 : density === 'compact' ? 3 : 4;
  const listMarginTop =
    topMargin ?? (density === 'dense' ? 2 : density === 'compact' ? 8 : SPACING.md);
  const rowPaddingVertical = density === 'dense' ? 5 : density === 'compact' ? 9 : 14;
  const rowGap = density === 'dense' ? 1 : 3;

  return (
    <View style={[styles.list, { marginTop: listMarginTop, gap: listGap }]}>
      {rows.map((row) => {
        const selected = isUnfolded && activeSection === row.key;
        return (
          <Pressable
            key={row.key}
            onPress={() => onSelectSection(row.key)}
            feedback="highlight"
            style={[
              styles.row,
              { paddingVertical: rowPaddingVertical },
              selected && styles.rowSelected,
            ]}
          >
            <View style={styles.iconWrap}>
              <MaterialCommunityIcons name={row.icon} size={22} color={row.iconColor} />
            </View>
            <View style={[styles.rowBody, { gap: rowGap }]}>
              <Text style={styles.rowTitle}>{row.title}</Text>
              <Text
                style={[styles.rowSubtitle, row.subtitleAlert && { color: COLORS.danger }]}
                numberOfLines={1}
              >
                {row.subtitle}
              </Text>
            </View>
            <MaterialCommunityIcons
              name="chevron-right"
              size={20}
              color={selected ? COLORS.textPrimary : COLORS.textMuted}
            />
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  list: {
    marginTop: SPACING.md,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
  },
  rowSelected: {
    backgroundColor: COLORS.surface,
  },
  iconWrap: {
    width: 32,
    alignItems: 'center',
    marginRight: SPACING.md,
  },
  rowBody: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  rowSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
