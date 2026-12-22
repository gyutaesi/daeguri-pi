import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { hasAnyClimateFeature, hasAnySecurityFeature } from '../utils/entityResolver';
import { isControllerDisconnected, isD2Fault } from '../utils/alerts';
import { summarizePackBalance } from '../utils/energy';
import { hvacModeLabel, toFloat, toInt } from '../utils/format';

export type DetailSection = 'climate' | 'power' | 'security' | 'system';

interface MenuBadge {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  color: string;
  bg: string;
  border: string;
}

interface FlatMenuListProps {
  activeSection: DetailSection | null;
  isUnfolded: boolean;
  onSelectSection: (section: DetailSection) => void;
  density?: 'normal' | 'compact' | 'dense';
  /** Optional override for the gap above the menu cards. */
  topMargin?: number;
}

export const FlatMenuList: React.FC<FlatMenuListProps> = ({
  activeSection,
  isUnfolded,
  onSelectSection,
  density = 'normal',
  topMargin,
}) => {
  const {
    getEntity,
    getEntityByKey,
    features,
    entityOverrides,
    campinkChannels,
    bmsPacks,
    cabinTemps,
    weatherEntity,
    status,
    lowBatterySensors,
  } = useCampink();

  const climateEnabled = hasAnyClimateFeature(features, entityOverrides);
  const securityEnabled = hasAnySecurityFeature(features);

  // 1. Climate summary
  const roomTemp = cabinTemps.average;
  const avgHumidity = cabinTemps.averageHumidity;
  const d2Connected = features.d2Can && getEntityByKey('d2Connected')?.state === 'on';
  const d2Heating = features.d2Can && getEntityByKey('d2Heating')?.state === 'on';
  const d2Fault = getEntityByKey('d2Fault')?.state;
  const d2HasFault = d2Connected && isD2Fault(d2Fault);
  const d2Target = toInt(getEntityByKey('d2TargetTemp')?.state, 23);
  const freezeGuardOn = features.d2Can && getEntityByKey('d2FreezeGuard')?.state === 'on';
  const acMode = features.aircon ? getEntityByKey('climateAc')?.state ?? 'off' : 'off';
  const acTarget = toInt(
    getEntityByKey('climateAc')?.attributes?.temperature as number | undefined,
    22
  );
  const outdoorTempRaw = weatherEntity?.attributes?.temperature as number | string | undefined;
  const outdoorTemp = outdoorTempRaw !== undefined ? toInt(outdoorTempRaw, 10) : null;
  const showCondensation =
    avgHumidity !== null && avgHumidity >= 65 && outdoorTemp !== null && outdoorTemp <= 5;

  const climateBadge: MenuBadge | undefined = d2HasFault
    ? {
        icon: 'alert-circle-outline',
        label: '고장 코드',
        color: COLORS.danger,
        bg: COLORS.dangerSoft,
        border: COLORS.dangerBorder,
      }
    : freezeGuardOn
    ? {
        icon: 'snowflake-thermometer',
        label: '동파방지',
        color: COLORS.active,
        bg: COLORS.activeSoft,
        border: COLORS.activeBorder,
      }
    : showCondensation
    ? {
        icon: 'water-alert-outline',
        label: '결로 주의',
        color: COLORS.active,
        bg: COLORS.activeSoft,
        border: COLORS.activeBorder,
      }
    : undefined;

  const climateSub = [
    features.zigbeeSensors.livingTemp || features.zigbeeSensors.bunkerTemp
      ? `실내 ${roomTemp}°`
      : null,
    avgHumidity !== null ? `습도 ${avgHumidity}%` : null,
    features.d2Can ? (d2Heating ? `보일러 ${d2Target}°` : '보일러 꺼짐') : null,
    features.aircon ? (acMode !== 'off' ? `에어컨 ${hvacModeLabel(acMode)} ${acTarget}°` : '에어컨 꺼짐') : null,
  ]
    .filter(Boolean)
    .join(' · ') || '공조 제어';

  // 2. Power & Lighting summary
  const batteryPct = toInt(getEntityByKey('batteryTotal')?.state, 0);
  const powerW = toInt(getEntityByKey('powerTotal')?.state, 0);
  const pack1Charging = bmsPacks[0] ? getEntity(bmsPacks[0].chargingId)?.state === 'on' : false;
  const pack2Charging = bmsPacks[1] ? getEntity(bmsPacks[1].chargingId)?.state === 'on' : false;
  const isCharging = powerW > 5 || pack1Charging || pack2Charging;
  const inverterOn = features.campinkController && getEntityByKey('switchInverter')?.state === 'on';
  const inverter2kOn = features.campinkController && getEntityByKey('switchInverter2k')?.state === 'on';

  const hasTwoPacks = bmsPacks.length === 2;
  const pack1 = hasTwoPacks ? toInt(getEntity(bmsPacks[0].socId)?.state, batteryPct) : batteryPct;
  const pack2 = hasTwoPacks ? toInt(getEntity(bmsPacks[1].socId)?.state, batteryPct) : batteryPct;
  const pack1Temp = hasTwoPacks ? toInt(getEntity(bmsPacks[0].tempId)?.state, 18) : 18;
  const pack2Temp = hasTwoPacks ? toInt(getEntity(bmsPacks[1].tempId)?.state, 18) : 18;
  const pack1DeltaMv = hasTwoPacks
    ? Math.round(toFloat(getEntity(bmsPacks[0].deltaCellId)?.state, 0.004) * 1000)
    : 0;
  const pack2DeltaMv = hasTwoPacks
    ? Math.round(toFloat(getEntity(bmsPacks[1].deltaCellId)?.state, 0.005) * 1000)
    : 0;
  const packBalance = hasTwoPacks
    ? summarizePackBalance(pack1, pack2, pack1Temp, pack2Temp, pack1DeltaMv, pack2DeltaMv)
    : { ok: true };

  const powerBadge: MenuBadge | undefined =
    features.bms && batteryPct <= 20 && !isCharging
      ? {
          icon: 'battery-alert-variant-outline',
          label: '배터리 부족',
          color: COLORS.danger,
          bg: COLORS.dangerSoft,
          border: COLORS.dangerBorder,
        }
      : hasTwoPacks && !packBalance.ok
      ? {
          icon: 'scale-unbalanced',
          label: '밸런스 주의',
          color: COLORS.warn,
          bg: COLORS.warnSoft,
          border: COLORS.warnBorder,
        }
      : isCharging
      ? {
          icon: 'lightning-bolt',
          label: '충전 중',
          color: COLORS.ok,
          bg: COLORS.okSoft,
          border: COLORS.okBorder,
        }
      : inverter2kOn && inverterOn
      ? {
          icon: 'lightning-bolt-circle',
          label: '인버터 2개 ON',
          color: COLORS.warn,
          bg: COLORS.warnSoft,
          border: COLORS.warnBorder,
        }
      : inverter2kOn
      ? {
          icon: 'lightning-bolt-circle',
          label: '2K 인버터',
          color: COLORS.warn,
          bg: COLORS.warnSoft,
          border: COLORS.warnBorder,
        }
      : inverterOn
      ? {
          icon: 'flash',
          label: '인버터 ON',
          color: COLORS.warn,
          bg: COLORS.warnSoft,
          border: COLORS.warnBorder,
        }
      : undefined;

  const activeChannels = campinkChannels.filter((c) => getEntity(c.entityId)?.state === 'on').length;
  const powerSubParts = [
    features.bms ? `배터리 ${batteryPct}%` : null,
    campinkChannels.length > 0 ? `${campinkChannels.length}구 중 ${activeChannels}개 켜짐` : null,
  ].filter(Boolean);
  const powerSub = powerSubParts.length > 0 ? powerSubParts.join(' · ') : '전원 · 시나리오';

  // 3. Security & Safety summary
  const cameraOn = features.cctv && getEntityByKey('cameraPower')?.state !== 'off';
  const guardOn = features.cctv && getEntityByKey('cctvGuardMode')?.state === 'on';
  const outriggerExtended =
    features.zigbeeSensors.outrigger && getEntityByKey('doorContact')?.state === 'on';
  const coAlarm = features.zigbeeSensors.co && getEntityByKey('coAlarm')?.state === 'on';
  const coPpm = toInt(getEntityByKey('coPpm')?.state, 0);

  const securityBadge: MenuBadge | undefined = coAlarm
    ? {
        icon: 'alert-octagon',
        label: 'CO 경보',
        color: COLORS.danger,
        bg: COLORS.dangerSoft,
        border: COLORS.dangerBorder,
      }
    : outriggerExtended
    ? {
        icon: 'alert-outline',
        label: '아웃트리거',
        color: COLORS.danger,
        bg: COLORS.dangerSoft,
        border: COLORS.dangerBorder,
      }
    : features.cctv && !cameraOn
    ? {
        icon: 'video-off-outline',
        label: '카메라 꺼짐',
        color: COLORS.textSecondary,
        bg: COLORS.surfaceElevated,
        border: COLORS.border,
      }
    : guardOn
    ? {
        icon: 'shield-check',
        label: '방범 중',
        color: COLORS.ok,
        bg: COLORS.okSoft,
        border: COLORS.okBorder,
      }
    : undefined;

  const securitySub = coAlarm
    ? `CO 경보 (${coPpm}ppm) · 즉시 확인`
    : outriggerExtended
    ? '아웃트리거 펼쳐짐 · 출발 전 확인'
    : [
        features.cctv ? (guardOn ? 'CCTV 방범 켜짐' : 'CCTV 방범 꺼짐') : null,
        features.zigbeeSensors.outrigger ? '아웃트리거 접힘' : null,
        features.zigbeeSensors.co ? 'CO 정상' : null,
      ]
        .filter(Boolean)
        .join(' · ') || '안전 모니터링';

  // 4. Server & System summary
  const piCpuRaw = getEntityByKey('piCpuTemp')?.state;
  const piCpu = piCpuRaw !== undefined ? toInt(piCpuRaw, 0) : null;
  const electricTemp = cabinTemps.electricRoomTemp;
  const electricOverheat = electricTemp !== null && electricTemp >= 40;
  const controllerState = features.campinkController
    ? getEntityByKey('controllerStatus')?.state
    : undefined;
  const controllerDisconnected =
    features.campinkController && isControllerDisconnected(controllerState);
  const haStatusShort =
    status === 'connected'
      ? 'HA 연결됨'
      : status === 'connecting'
      ? 'HA 연결 중'
      : status === 'error'
      ? 'HA 오류'
      : '데모 모드';

  const systemBadge: MenuBadge | undefined =
    status === 'error' || controllerDisconnected
      ? {
          icon: 'lan-disconnect',
          label: '통신 끊김',
          color: COLORS.danger,
          bg: COLORS.dangerSoft,
          border: COLORS.dangerBorder,
        }
      : piCpu !== null && piCpu >= 70
      ? {
          icon: 'thermometer-alert',
          label: 'CPU 과열',
          color: COLORS.danger,
          bg: COLORS.dangerSoft,
          border: COLORS.dangerBorder,
        }
      : electricOverheat
      ? {
          icon: 'thermometer-alert',
          label: '전기실 과열',
          color: COLORS.danger,
          bg: COLORS.dangerSoft,
          border: COLORS.dangerBorder,
        }
      : lowBatterySensors.length > 0
      ? {
          icon: 'battery-alert-variant-outline',
          label: `센서 저전압 ${lowBatterySensors.length}`,
          color: COLORS.warn,
          bg: COLORS.warnSoft,
          border: COLORS.warnBorder,
        }
      : undefined;

  const systemSub = [
    haStatusShort,
    piCpu !== null ? `CPU ${piCpu}°C` : null,
    electricTemp !== null ? `전기실 ${electricTemp}°C` : null,
    controllerDisconnected
      ? '컨트롤러 끊김'
      : lowBatterySensors.length > 0
      ? `센서 저전압 ${lowBatterySensors.length}건`
      : features.campinkController
      ? '컨트롤러 정상'
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const allRows: {
    key: DetailSection;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    iconColor: string;
    iconBg: string;
    iconBorder: string;
    title: string;
    badge?: MenuBadge;
    subtitle: string;
    subtitleAlert?: boolean;
  }[] = [
    {
      key: 'climate',
      icon: 'fan',
      iconColor: d2HasFault
        ? COLORS.danger
        : acMode !== 'off' && !d2Heating
        ? COLORS.active
        : COLORS.heat,
      iconBg: d2HasFault
        ? COLORS.dangerSoft
        : acMode !== 'off' && !d2Heating
        ? COLORS.activeSoft
        : COLORS.heatSoft,
      iconBorder: d2HasFault
        ? COLORS.dangerBorder
        : acMode !== 'off' && !d2Heating
        ? COLORS.activeBorder
        : COLORS.heatBorder,
      title: '공조',
      badge: climateBadge,
      subtitle: climateSub,
      subtitleAlert: d2HasFault,
    },
    {
      key: 'power',
      icon: 'lightning-bolt',
      iconColor: batteryPct <= 20 && !isCharging ? COLORS.danger : COLORS.warn,
      iconBg: batteryPct <= 20 && !isCharging ? COLORS.dangerSoft : COLORS.warnSoft,
      iconBorder: batteryPct <= 20 && !isCharging ? COLORS.dangerBorder : COLORS.warnBorder,
      title: '전원 · 조명',
      badge: powerBadge,
      subtitle: powerSub,
      subtitleAlert: batteryPct <= 20 && !isCharging,
    },
    {
      key: 'security',
      icon: coAlarm || outriggerExtended ? 'alert-octagon' : 'shield-outline',
      iconColor: coAlarm || outriggerExtended ? COLORS.danger : COLORS.ok,
      iconBg: coAlarm || outriggerExtended ? COLORS.dangerSoft : COLORS.okSoft,
      iconBorder: coAlarm || outriggerExtended ? COLORS.dangerBorder : COLORS.okBorder,
      title: '보안 · 안전',
      badge: securityBadge,
      subtitle: securitySub,
      subtitleAlert: coAlarm || outriggerExtended,
    },
    {
      key: 'system',
      icon: 'server',
      iconColor:
        status === 'error' || controllerDisconnected || (piCpu !== null && piCpu >= 70) || electricOverheat
          ? COLORS.danger
          : lowBatterySensors.length > 0
          ? COLORS.warn
          : COLORS.active,
      iconBg:
        status === 'error' || controllerDisconnected || (piCpu !== null && piCpu >= 70) || electricOverheat
          ? COLORS.dangerSoft
          : lowBatterySensors.length > 0
          ? COLORS.warnSoft
          : COLORS.activeSoft,
      iconBorder:
        status === 'error' || controllerDisconnected || (piCpu !== null && piCpu >= 70) || electricOverheat
          ? COLORS.dangerBorder
          : lowBatterySensors.length > 0
          ? COLORS.warnBorder
          : COLORS.activeBorder,
      title: '서버 · 시스템',
      badge: systemBadge,
      subtitle: systemSub,
      subtitleAlert:
        status === 'error' || controllerDisconnected || (piCpu !== null && piCpu >= 70) || electricOverheat,
    },
  ];

  const rows = allRows.filter((row) => {
    if (row.key === 'climate') return climateEnabled;
    if (row.key === 'security') return securityEnabled;
    return true;
  });

  const listGap = density === 'dense' ? 7 : density === 'compact' ? 9 : 11;
  const listMarginTop =
    topMargin ?? (density === 'dense' ? 8 : density === 'compact' ? 12 : SPACING.lg);
  const cardPaddingV = density === 'dense' ? 9 : density === 'compact' ? 11 : 14;
  const iconBoxSize = density === 'dense' ? 36 : density === 'compact' ? 40 : 44;
  const rowGap = density === 'dense' ? 2 : 3;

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
              styles.card,
              { paddingVertical: cardPaddingV },
              selected && styles.cardSelected,
            ]}
          >
            <View
              style={[
                styles.iconBox,
                {
                  width: iconBoxSize,
                  height: iconBoxSize,
                  backgroundColor: row.iconBg,
                  borderColor: row.iconBorder,
                },
              ]}
            >
              <MaterialCommunityIcons name={row.icon} size={22} color={row.iconColor} />
            </View>
            <View style={[styles.rowBody, { gap: rowGap }]}>
              <View style={styles.rowTitleRow}>
                <Text style={styles.rowTitle}>{row.title}</Text>
                {row.badge && (
                  <View
                    style={[
                      styles.rowBadge,
                      { backgroundColor: row.badge.bg, borderColor: row.badge.border },
                    ]}
                  >
                    <MaterialCommunityIcons
                      name={row.badge.icon}
                      size={11}
                      color={row.badge.color}
                    />
                    <Text style={[styles.rowBadgeText, { color: row.badge.color }]} numberOfLines={1}>
                      {row.badge.label}
                    </Text>
                  </View>
                )}
              </View>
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
    width: '100%',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.lg,
    gap: 14,
  },
  cardSelected: {
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.pillActiveBorder,
  },
  iconBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
  },
  rowTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  rowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
    flexShrink: 1,
  },
  rowBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  rowSubtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
});
