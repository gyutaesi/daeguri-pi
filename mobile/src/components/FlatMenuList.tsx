import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { CAMPINK_CHANNELS, ENTITIES } from '../types/ha';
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
  const { getEntity, cabinTemps, weatherEntity, status, lowBatterySensors } = useCampink();

  // 1. Climate summary (Living + Bunker + Boiler average + humidity)
  const roomTemp = cabinTemps.average;
  const avgHumidity = cabinTemps.averageHumidity;
  const d2Connected = getEntity(ENTITIES.d2Connected)?.state === 'on';
  const d2Heating = getEntity(ENTITIES.d2Heating)?.state === 'on';
  const d2Fault = getEntity(ENTITIES.d2Fault)?.state;
  const d2HasFault = d2Connected && isD2Fault(d2Fault);
  const d2Target = toInt(getEntity(ENTITIES.d2TargetTemp)?.state, 23);
  const freezeGuardOn = getEntity(ENTITIES.d2FreezeGuard)?.state === 'on';
  const acMode = getEntity(ENTITIES.climateAc)?.state ?? 'off';
  const acTarget = toInt(
    getEntity(ENTITIES.climateAc)?.attributes?.temperature as number | undefined,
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
    `실내 ${roomTemp}°`,
    avgHumidity !== null ? `습도 ${avgHumidity}%` : null,
    d2Heating ? `보일러 ${d2Target}°` : '보일러 꺼짐',
    acMode !== 'off' ? `에어컨 ${hvacModeLabel(acMode)} ${acTarget}°` : '에어컨 꺼짐',
  ]
    .filter(Boolean)
    .join(' · ');

  // 2. Power & Lighting summary
  const batteryPct = toInt(getEntity(ENTITIES.batteryTotal)?.state, 85);
  const powerW = toInt(getEntity(ENTITIES.powerTotal)?.state, 0);
  const pack1Charging = getEntity(ENTITIES.batteryPack1Charging)?.state === 'on';
  const pack2Charging = getEntity(ENTITIES.batteryPack2Charging)?.state === 'on';
  const isCharging = powerW > 5 || pack1Charging || pack2Charging;
  const inverterOn = getEntity(ENTITIES.switchInverter)?.state === 'on';
  const inverter2kOn = getEntity(ENTITIES.switchInverter2k)?.state === 'on';

  const pack1 = toInt(getEntity(ENTITIES.batteryPack1)?.state, batteryPct);
  const pack2 = toInt(getEntity(ENTITIES.batteryPack2)?.state, batteryPct);
  const pack1Temp = toInt(getEntity(ENTITIES.batteryPack1Temp)?.state, 18);
  const pack2Temp = toInt(getEntity(ENTITIES.batteryPack2Temp)?.state, 18);
  const pack1DeltaMv = Math.round(toFloat(getEntity(ENTITIES.batteryPack1DeltaCell)?.state, 0.004) * 1000);
  const pack2DeltaMv = Math.round(toFloat(getEntity(ENTITIES.batteryPack2DeltaCell)?.state, 0.005) * 1000);
  const packBalance = summarizePackBalance(
    pack1,
    pack2,
    pack1Temp,
    pack2Temp,
    pack1DeltaMv,
    pack2DeltaMv
  );

  const powerBadge: MenuBadge | undefined =
    batteryPct <= 20 && !isCharging
      ? {
          icon: 'battery-alert-variant-outline',
          label: '배터리 부족',
          color: COLORS.danger,
          bg: COLORS.dangerSoft,
          border: COLORS.dangerBorder,
        }
      : !packBalance.ok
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

  const activeChannels = CAMPINK_CHANNELS.filter((c) => getEntity(c.entityId)?.state === 'on').length;
  const powerSub = `배터리 ${batteryPct}% · ${CAMPINK_CHANNELS.length}구 중 ${activeChannels}개 켜짐`;

  // 3. Security & Safety summary
  const cameraOn = getEntity(ENTITIES.cameraPower)?.state !== 'off';
  const guardOn = getEntity(ENTITIES.cctvGuardMode)?.state === 'on';
  const outriggerExtended = getEntity(ENTITIES.doorContact)?.state === 'on';
  const coAlarm = getEntity(ENTITIES.coAlarm)?.state === 'on';
  const coPpm = toInt(getEntity(ENTITIES.coPpm)?.state, 0);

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
    : !cameraOn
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
    : `CCTV ${guardOn ? '방범 켜짐' : '방범 꺼짐'} · 아웃트리거 접힘 · CO 정상`;

  // 4. Server & System summary
  const piCpu = toInt(getEntity(ENTITIES.piCpuTemp)?.state, 46);
  const electricTemp = cabinTemps.electricRoomTemp;
  const electricOverheat = electricTemp !== null && electricTemp >= 40;
  const controllerState = getEntity(ENTITIES.controllerStatus)?.state;
  const controllerDisconnected = isControllerDisconnected(controllerState);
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
      : piCpu >= 70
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

  const electricPart = electricTemp !== null ? ` · 전기실 ${electricTemp}°C` : '';
  const systemSub = controllerDisconnected
    ? `${haStatusShort} · RPi ${piCpu}°C${electricPart} · 컨트롤러 끊김`
    : lowBatterySensors.length > 0
    ? `${haStatusShort} · RPi ${piCpu}°C${electricPart} · 센서 저전압 ${lowBatterySensors.length}건`
    : `${haStatusShort} · RPi ${piCpu}°C${electricPart} · 컨트롤러 정상`;

  const rows: {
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
        status === 'error' || controllerDisconnected || piCpu >= 70 || electricOverheat
          ? COLORS.danger
          : lowBatterySensors.length > 0
          ? COLORS.warn
          : COLORS.active,
      iconBg:
        status === 'error' || controllerDisconnected || piCpu >= 70 || electricOverheat
          ? COLORS.dangerSoft
          : lowBatterySensors.length > 0
          ? COLORS.warnSoft
          : COLORS.activeSoft,
      iconBorder:
        status === 'error' || controllerDisconnected || piCpu >= 70 || electricOverheat
          ? COLORS.dangerBorder
          : lowBatterySensors.length > 0
          ? COLORS.warnBorder
          : COLORS.activeBorder,
      title: '서버 · 시스템',
      badge: systemBadge,
      subtitle: systemSub,
      subtitleAlert: status === 'error' || controllerDisconnected || piCpu >= 70 || electricOverheat,
    },
  ];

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
