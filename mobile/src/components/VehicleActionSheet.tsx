import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { ENTITIES } from '../types/ha';
import { toInt } from '../utils/format';

interface VehicleActionSheetProps {
  visible: boolean;
  onClose: () => void;
}

export const VehicleActionSheet: React.FC<VehicleActionSheetProps> = ({ visible, onClose }) => {
  const { height } = useWindowDimensions();
  const {
    getEntity,
    runScenario,
    runBmsRefresh,
    runLocationSync,
    scenarios,
    d2LockRemainingSec,
    cabinTemps,
    status,
    toast,
  } = useCampink();

  const batteryPct = Math.max(0, Math.min(100, toInt(getEntity(ENTITIES.batteryTotal)?.state, 85)));
  const powerW = toInt(getEntity(ENTITIES.powerTotal)?.state, 0);
  const powerSign = powerW > 0 ? '+' : '';
  const d2Heating = getEntity(ENTITIES.d2Heating)?.state === 'on';
  const d2Target = toInt(getEntity(ENTITIES.d2TargetTemp)?.state, 23);
  const coAlarm = getEntity(ENTITIES.coAlarm)?.state === 'on';
  const coPpm = toInt(getEntity(ENTITIES.coPpm)?.state, 0);
  const outriggerExtended = getEntity(ENTITIES.doorContact)?.state === 'on';

  const statusLabel =
    status === 'connected' ? 'LIVE 연결됨' : status === 'connecting' ? '연결 중' : status === 'error' ? '연결 오류' : 'DEMO 모드';
  const statusColor =
    status === 'connected'
      ? COLORS.ok
      : status === 'connecting'
      ? COLORS.warn
      : status === 'error'
      ? COLORS.danger
      : COLORS.active;

  const lockLabel =
    d2LockRemainingSec > 0
      ? `잠금 ${Math.floor(d2LockRemainingSec / 60)}:${String(d2LockRemainingSec % 60).padStart(2, '0')}`
      : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { maxHeight: Math.round(height * 0.88) }]}>
          <View style={styles.grabber} />
          <View style={styles.headerRow}>
            <View style={styles.headerText}>
              <Text style={styles.title}>차량 동작</Text>
              <View style={styles.statusRow}>
                <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                <Text style={styles.statusText}>{statusLabel}</Text>
                {status === 'connected' && <Text style={styles.statusDivider}>· 실시간 반영</Text>}
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityLabel="차량 동작 닫기"
            >
              <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          {toast && (
            <View style={styles.inlineToast} pointerEvents="none">
              <Text style={styles.inlineToastText} numberOfLines={2}>
                {toast}
              </Text>
            </View>
          )}

          <ScrollView
            style={styles.scroll}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
            bounces={false}
          >
            <Text style={styles.sectionLabel}>지금 상태</Text>
            <View style={styles.statusGrid}>
              <View style={styles.statusTile}>
                <View style={styles.statusTileHead}>
                  <MaterialCommunityIcons name="battery-heart-variant" size={15} color={COLORS.ok} />
                  <Text style={styles.statusTileLabel}>배터리</Text>
                </View>
                <Text style={styles.statusTileValue}>{batteryPct}%</Text>
                <Text style={styles.statusTileSub}>
                  {powerSign}
                  {powerW}W · 실내 {cabinTemps.average}°
                </Text>
              </View>

              <View style={styles.statusTile}>
                <View style={styles.statusTileHead}>
                  <MaterialCommunityIcons
                    name="fire"
                    size={15}
                    color={d2Heating ? COLORS.heat : COLORS.textMuted}
                  />
                  <Text style={styles.statusTileLabel}>D2 히터</Text>
                </View>
                <Text style={[styles.statusTileValue, d2Heating && { color: COLORS.heat }]}>
                  {d2Heating ? '예열 중' : '꺼짐'}
                </Text>
                <Text style={styles.statusTileSub}>목표 {d2Target}° · {lockLabel ?? '즉시 제어'}</Text>
              </View>

              <View style={styles.statusTile}>
                <View style={styles.statusTileHead}>
                  <MaterialCommunityIcons
                    name={coAlarm ? 'alert-octagon' : 'shield-check'}
                    size={15}
                    color={coAlarm ? COLORS.danger : COLORS.ok}
                  />
                  <Text style={styles.statusTileLabel}>안전</Text>
                </View>
                <Text style={[styles.statusTileValue, coAlarm && { color: COLORS.danger }]}>
                  {coAlarm ? '경고' : '정상'}
                </Text>
                <Text style={styles.statusTileSub}>CO {coPpm}ppm</Text>
              </View>

              <View style={styles.statusTile}>
                <View style={styles.statusTileHead}>
                  <MaterialCommunityIcons
                    name="car-arrow-right"
                    size={15}
                    color={outriggerExtended ? COLORS.warn : COLORS.ok}
                  />
                  <Text style={styles.statusTileLabel}>아웃트리거</Text>
                </View>
                <Text style={[styles.statusTileValue, outriggerExtended && { color: COLORS.warn }]}>
                  {outriggerExtended ? '펼침' : '접힘'}
                </Text>
                <Text style={styles.statusTileSub}>
                  {outriggerExtended ? '출발 전 접기 확인' : '주행 가능'}
                </Text>
              </View>
            </View>

            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionLabel}>시나리오</Text>
              <Text style={styles.sectionHint}>눌러서 바로 실행</Text>
            </View>

            {scenarios.length === 0 ? (
              <Text style={styles.emptyText}>등록된 시나리오가 없습니다.</Text>
            ) : (
              <View style={styles.actionGrid}>
                {scenarios.map((scenario) => {
                  const entries = Object.values(scenario.actions);
                  const onCount = entries.filter((v) => v === 'on').length;
                  const offCount = entries.filter((v) => v === 'off').length;
                  const summary =
                    entries.length === 0
                      ? '동작 없음'
                      : [onCount > 0 ? `ON ${onCount}` : null, offCount > 0 ? `OFF ${offCount}` : null]
                          .filter(Boolean)
                          .join(' · ');

                  return (
                    <Pressable
                      key={scenario.id}
                      onPress={() => runScenario(scenario.id)}
                      style={({ pressed }) => [
                        styles.actionTile,
                        pressed && styles.actionTilePressed,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${scenario.name} 시나리오 실행`}
                    >
                      <View style={[styles.actionIcon, { backgroundColor: COLORS.activeSoft }]}>
                        <MaterialCommunityIcons
                          name={scenario.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                          size={18}
                          color={COLORS.active}
                        />
                      </View>
                      <View style={styles.actionBody}>
                        <Text style={styles.actionLabel} numberOfLines={1}>
                          {scenario.name}
                        </Text>
                        <Text style={[styles.actionState, { color: COLORS.textSecondary }]} numberOfLines={1}>
                          {summary}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.footerRow}>
              <Pressable onPress={runBmsRefresh} feedback="highlight" style={styles.footerBtn}>
                <MaterialCommunityIcons name="battery-sync" size={15} color={COLORS.textSecondary} />
                <Text style={styles.footerText}>BMS 새로고침</Text>
              </Pressable>
              <Pressable onPress={runLocationSync} feedback="highlight" style={styles.footerBtn}>
                <MaterialCommunityIcons name="crosshairs-gps" size={15} color={COLORS.textSecondary} />
                <Text style={styles.footerText}>위치·날씨 갱신</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 560,
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 8,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.xxl,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.surfacePressed,
    alignSelf: 'center',
    marginBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.md,
    marginBottom: SPACING.lg,
  },
  headerText: {
    flex: 1,
    gap: 3,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '500',
    letterSpacing: -0.3,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  statusDivider: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineToast: {
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.divider,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    marginBottom: SPACING.sm,
  },
  inlineToastText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    textAlign: 'center',
  },
  body: {
    gap: SPACING.sm,
    paddingBottom: SPACING.sm,
  },
  scroll: {
    flexShrink: 1,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginTop: SPACING.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  sectionHint: {
    color: COLORS.textMuted,
    fontSize: 10,
    marginTop: SPACING.xs,
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 12,
    paddingVertical: SPACING.md,
  },
  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  statusTile: {
    width: '48%',
    flexGrow: 1,
    gap: 2,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.divider,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  statusTileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusTileLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
  },
  statusTileValue: {
    color: COLORS.textPrimary,
    fontSize: 17,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  statusTileSub: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  actionTile: {
    width: '48%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.divider,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  actionTilePressed: {
    borderColor: COLORS.surfacePressed,
  },
  actionIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBody: {
    flex: 1,
    gap: 1,
  },
  actionLabel: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  actionState: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceElevated,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
  },
  footerText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
});
