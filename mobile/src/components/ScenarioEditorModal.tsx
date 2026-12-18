import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import {
  SCENARIO_ICON_OPTIONS,
  SCENARIO_TARGETS,
  ScenarioActionValue,
  ScenarioItem,
} from '../types/ha';

interface ScenarioEditorModalProps {
  visible: boolean;
  editingScenario: ScenarioItem | null; // null = create new
  onClose: () => void;
}

export const ScenarioEditorModal: React.FC<ScenarioEditorModalProps> = ({
  visible,
  editingScenario,
  onClose,
}) => {
  const { upsertScenario, deleteScenario } = useCampink();
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(SCENARIO_ICON_OPTIONS[0]);
  const [actions, setActions] = useState<Record<string, ScenarioActionValue>>({});

  useEffect(() => {
    if (visible) {
      if (editingScenario) {
        setName(editingScenario.name);
        setIcon(editingScenario.icon);
        setActions({ ...editingScenario.actions });
      } else {
        setName('');
        setIcon('tent');
        setActions({});
      }
    }
  }, [visible, editingScenario]);

  const setTargetAction = (entityId: string, val: 'ignore' | 'on' | 'off') => {
    setActions((prev) => {
      const next = { ...prev };
      if (val === 'ignore') {
        delete next[entityId];
      } else {
        next[entityId] = val;
      }
      return next;
    });
  };

  const handleSave = async () => {
    const trimmed = name.trim() || '새 시나리오';
    const id = editingScenario ? editingScenario.id : `scenario_${Date.now()}`;
    await upsertScenario({
      id,
      name: trimmed,
      icon,
      actions,
    });
    onClose();
  };

  const handleDelete = async () => {
    if (!editingScenario) return;
    await deleteScenario(editingScenario.id);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.kicker}>SCENARIO EDITOR</Text>
              <Text style={styles.title}>
                {editingScenario ? '시나리오 편집' : '새 시나리오 추가'}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={20} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Name */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>시나리오 이름</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="예: 캠핑 도착, 영화 모드, 외출 모드"
                placeholderTextColor={COLORS.textMuted}
                style={styles.input}
                maxLength={14}
              />
            </View>

            {/* Icon Picker */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>아이콘</Text>
              <View style={styles.iconRow}>
                {SCENARIO_ICON_OPTIONS.map((ic) => {
                  const selected = icon === ic;
                  return (
                    <Pressable
                      key={ic}
                      onPress={() => setIcon(ic)}
                      style={({ pressed }) => [
                        styles.iconChoice,
                        selected && styles.iconChoiceSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={ic as keyof typeof MaterialCommunityIcons.glyphMap}
                        size={20}
                        color={selected ? COLORS.active : COLORS.textSecondary}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Per-device Actions */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>기기별 동작 (유지 / 켜기 / 끄기)</Text>
              <View style={styles.targetList}>
                {SCENARIO_TARGETS.map((target, idx) => {
                  const rawAction = actions[target.entityId] as ScenarioActionValue | undefined;
                  const current: 'ignore' | 'on' | 'off' = rawAction ?? 'ignore';
                  const isLast = idx === SCENARIO_TARGETS.length - 1;
                  return (
                    <View
                      key={target.entityId}
                      style={isLast ? styles.targetRowLast : styles.targetRow}
                    >
                      <View style={styles.targetLeft}>
                        <MaterialCommunityIcons
                          name={target.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                          size={17}
                          color={
                            current === 'on'
                              ? COLORS.ok
                              : current === 'off'
                              ? COLORS.danger
                              : COLORS.textMuted
                          }
                        />
                        <Text
                          style={[
                            styles.targetLabel,
                            current !== 'ignore' && { color: COLORS.textPrimary },
                          ]}
                        >
                          {target.label}
                        </Text>
                      </View>

                      <View style={styles.segGroup}>
                        {(['ignore', 'on', 'off'] as const).map((opt) => {
                          const active = current === opt;
                          const label = opt === 'ignore' ? '유지' : opt === 'on' ? '켜기' : '끄기';
                          return (
                            <Pressable
                              key={opt}
                              onPress={() => setTargetAction(target.entityId, opt)}
                              style={[
                                styles.segBtn,
                                active &&
                                  (opt === 'on'
                                    ? { backgroundColor: COLORS.okSoft }
                                    : opt === 'off'
                                    ? { backgroundColor: COLORS.dangerSoft }
                                    : { backgroundColor: COLORS.surfaceElevated }),
                              ]}
                            >
                              <Text
                                style={[
                                  styles.segText,
                                  active &&
                                    (opt === 'on'
                                      ? { color: COLORS.ok, fontWeight: '600' }
                                      : opt === 'off'
                                      ? { color: COLORS.danger, fontWeight: '600' }
                                      : { color: COLORS.textPrimary, fontWeight: '600' }),
                                ]}
                              >
                                {label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            {editingScenario && (
              <Pressable
                onPress={handleDelete}
                style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
              >
                <Text style={styles.deleteText}>삭제</Text>
              </Pressable>
            )}
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
            >
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
            >
              <Text style={styles.saveText}>저장</Text>
            </Pressable>
          </View>
        </View>
      </View>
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
    maxWidth: 460,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    maxHeight: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.md,
  },
  kicker: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.1,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: '400',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    gap: SPACING.lg,
  },
  field: {
    gap: SPACING.sm,
  },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  input: {
    backgroundColor: COLORS.bg,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 14,
  },
  iconRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  iconChoice: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconChoiceSelected: {
    backgroundColor: COLORS.activeSoft,
  },
  targetList: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  targetRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
  },
  targetLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  targetLabel: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  segGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  segBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  segText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  deleteBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.dangerSoft,
  },
  deleteText: {
    color: COLORS.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
  },
  cancelText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.active,
    alignItems: 'center',
  },
  saveText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});
