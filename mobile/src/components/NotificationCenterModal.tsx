import React, { useMemo, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable } from './ui/Pressable';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { AlertSection, AlertSeverity } from '../types/alerts';
import { formatAlertTime } from '../utils/alerts';

interface NotificationCenterModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenSection: (section: AlertSection) => void;
}

const SEVERITY_META: Record<
  AlertSeverity,
  {
    color: string;
    soft: string;
    icon: keyof typeof MaterialCommunityIcons.glyphMap;
    label: string;
  }
> = {
  danger: {
    color: COLORS.danger,
    soft: COLORS.dangerSoft,
    icon: 'alert-octagon',
    label: '경고',
  },
  warn: {
    color: COLORS.warn,
    soft: COLORS.warnSoft,
    icon: 'alert-outline',
    label: '주의',
  },
  ok: {
    color: COLORS.ok,
    soft: COLORS.okSoft,
    icon: 'check-circle-outline',
    label: '정상',
  },
  info: {
    color: COLORS.active,
    soft: COLORS.activeSoft,
    icon: 'information-outline',
    label: '정보',
  },
};

const SECTION_LABEL: Record<AlertSection, string> = {
  climate: '공조',
  power: '전원',
  security: '보안',
  system: '서버',
};

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  visible,
  onClose,
  onOpenSection,
}) => {
  const {
    status,
    alerts,
    unreadAlertCount,
    markAlertRead,
    markAllAlertsRead,
    removeAlert,
    clearAlerts,
    sendDemoTestPush,
  } = useCampink();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const handleClearAll = () => {
    if (alerts.length === 0) return;
    setClearConfirmOpen(true);
  };

  const shownAlerts = useMemo(() => {
    if (filter === 'unread') return alerts.filter((item) => !item.read);
    return alerts;
  }, [alerts, filter]);

  const handleOpenAlert = (id: string, section: AlertSection) => {
    markAlertRead(id);
    onClose();
    onOpenSection(section);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <Text style={styles.kicker}>ALERTS</Text>
              <View style={styles.titleRow}>
                <Text style={styles.title}>알림함</Text>
                {unreadAlertCount > 0 && (
                  <View style={styles.unreadPill}>
                    <Text style={styles.unreadPillText}>{unreadAlertCount} 안 읽음</Text>
                  </View>
                )}
              </View>
            </View>
            <View style={styles.headerActions}>
              <Pressable
                onPress={markAllAlertsRead}
                disabled={unreadAlertCount === 0}
                style={({ pressed }) => [
                  styles.readAllBtn,
                  unreadAlertCount === 0 && styles.readAllDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.readAllText}>모두 읽음</Text>
              </Pressable>
              <Pressable
                onPress={handleClearAll}
                disabled={alerts.length === 0}
                accessibilityLabel="알림함 비우기"
                style={({ pressed }) => [
                  styles.clearBtn,
                  alerts.length === 0 && styles.readAllDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <MaterialCommunityIcons name="trash-can-outline" size={15} color={COLORS.danger} />
              </Pressable>
              <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="알림함 닫기">
                <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
              </Pressable>
            </View>
          </View>

          <View style={styles.segmentWrap}>
            {([
              { key: 'all', label: `전체 ${alerts.length}` },
              { key: 'unread', label: `안 읽음 ${unreadAlertCount}` },
            ] as const).map((opt) => {
              const active = filter === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => setFilter(opt.key)}
                  style={({ pressed }) => [
                    styles.segmentBtn,
                    active && styles.segmentBtnActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {shownAlerts.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="bell-check-outline"
                  size={28}
                  color={COLORS.textMuted}
                />
                <Text style={styles.emptyTitle}>
                  {filter === 'unread' ? '안 읽은 알림이 없습니다' : '아직 알림이 없습니다'}
                </Text>
                <Text style={styles.emptySub}>
                  CO 경보, 아웃트리거, D2 히터 고장, 배터리 20% 등 주요 상태 변화가 여기에 기록됩니다.
                </Text>
              </View>
            ) : (
              shownAlerts.map((item, idx) => {
                const meta = SEVERITY_META[item.severity];
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleOpenAlert(item.id, item.section)}
                    feedback="highlight"
                    style={[
                      styles.alertRow,
                      idx === shownAlerts.length - 1 && styles.alertRowLast,
                      !item.read && styles.alertRowUnread,
                    ]}
                  >
                    <View style={[styles.iconCircle, { backgroundColor: meta.soft }]}>
                      <MaterialCommunityIcons name={meta.icon} size={18} color={meta.color} />
                    </View>
                    <View style={styles.alertBody}>
                      <View style={styles.alertTopRow}>
                        <Text
                          style={[styles.alertTitle, { color: !item.read ? COLORS.textPrimary : COLORS.textSecondary }]}
                          numberOfLines={1}
                        >
                          {item.title}
                        </Text>
                        {!item.read && <View style={[styles.unreadDot, { backgroundColor: meta.color }]} />}
                      </View>
                      <Text style={styles.alertMessage}>{item.body}</Text>
                      <View style={styles.alertMetaRow}>
                        <Text style={[styles.severityLabel, { color: meta.color }]}>
                          {meta.label} · {SECTION_LABEL[item.section]}
                        </Text>
                        <Text style={styles.alertTime}>{formatAlertTime(item.ts)}</Text>
                      </View>
                    </View>
                    <Pressable
                      onPress={() => removeAlert(item.id)}
                      accessibilityLabel="알림 삭제"
                      hitSlop={8}
                      style={({ pressed }) => [styles.deleteItemBtn, pressed && styles.pressed]}
                    >
                      <MaterialCommunityIcons
                        name="close"
                        size={16}
                        color={COLORS.textMuted}
                      />
                    </Pressable>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          {status === 'demo' && (
            <View style={styles.demoFooter}>
              <Pressable
                onPress={() => void sendDemoTestPush()}
                style={({ pressed }) => [styles.demoPushBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="bell-ring-outline" size={16} color={COLORS.active} />
                <Text style={styles.demoPushText}>데모 OS 푸시 테스트 (2초 뒤 알림)</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>

      <ConfirmDialog
        visible={clearConfirmOpen}
        title="알림함 비우기"
        message="저장된 모든 알림 기록을 삭제할까요?"
        icon="trash-can-outline"
        tone="danger"
        cancelLabel="취소"
        confirmLabel="모두 삭제"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          setClearConfirmOpen(false);
          clearAlerts();
        }}
      />
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.74)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '82%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.xl,
    paddingBottom: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  headerLeft: {
    gap: 3,
  },
  kicker: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '500',
  },
  unreadPill: {
    backgroundColor: COLORS.dangerSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  unreadPillText: {
    color: COLORS.danger,
    fontSize: 10,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  readAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceElevated,
  },
  readAllDisabled: {
    opacity: 0.45,
  },
  readAllText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  clearBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteItemBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 3,
    marginTop: SPACING.md,
    marginBottom: SPACING.xs,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  segmentText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  segmentTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  list: {
    marginTop: SPACING.xs,
  },
  listContent: {
    paddingBottom: SPACING.sm,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  alertRowLast: {
    borderBottomWidth: 0,
  },
  alertRowUnread: {
    backgroundColor: 'rgba(255, 255, 255, 0.02)',
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  alertBody: {
    flex: 1,
    gap: 3,
  },
  alertTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '600',
    flexShrink: 1,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  alertMessage: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  alertMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  severityLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  alertTime: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: {
    alignItems: 'center',
    gap: 8,
    paddingVertical: 34,
    paddingHorizontal: SPACING.lg,
  },
  emptyTitle: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  demoFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
    paddingTop: SPACING.sm,
    marginTop: SPACING.xs,
  },
  demoPushBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.activeSoft,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  demoPushText: {
    color: COLORS.active,
    fontSize: 12,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});
