import React, { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { DEFAULT_QUICK_ACTION_IDS, QuickActionItem } from '../types/ha';

interface QuickControlsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const QuickControlsModal: React.FC<QuickControlsModalProps> = ({ visible, onClose }) => {
  const { quickActionIds, allQuickActions, updateQuickActionIds } = useCampink();
  const [draftIds, setDraftIds] = useState<string[]>(quickActionIds);

  useEffect(() => {
    if (visible) {
      setDraftIds(quickActionIds);
    }
  }, [visible, quickActionIds]);

  const itemById = (id: string): QuickActionItem | undefined =>
    allQuickActions.find((item) => item.id === id);

  const deviceActions = allQuickActions.filter((a) => a.kind !== 'scenario');
  const scenarioActions = allQuickActions.filter((a) => a.kind === 'scenario');

  const toggleItem = (id: string) => {
    setDraftIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev; // Keep at least 1 shortcut
        return prev.filter((x) => x !== id);
      }
      return [...prev, id];
    });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    setDraftIds((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleSave = async () => {
    await updateQuickActionIds(draftIds);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.kicker}>CUSTOMIZE CONTROLS</Text>
              <Text style={styles.title}>퀵 제어 편집 ({draftIds.length}개 선택됨)</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={20} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* Selected Order Preview */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>현재 배치 (좌 → 우 순서)</Text>
                <Pressable onPress={() => setDraftIds(DEFAULT_QUICK_ACTION_IDS)}>
                  <Text style={styles.resetText}>기본값</Text>
                </Pressable>
              </View>

              <View style={styles.selectedList}>
                {draftIds.map((id, idx) => {
                  const item = itemById(id);
                  if (!item) return null;
                  return (
                    <View key={id} style={styles.selectedRow}>
                      <View style={styles.selectedLeft}>
                        <Text style={styles.slotIndex}>{idx + 1}</Text>
                        <MaterialCommunityIcons
                          name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                          size={18}
                          color={COLORS.textPrimary}
                        />
                        <Text style={styles.selectedLabel}>{item.label}</Text>
                      </View>
                      <View style={styles.orderBtns}>
                        <Pressable
                          onPress={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          style={({ pressed }) => [
                            styles.miniBtn,
                            idx === 0 && styles.miniBtnDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          <MaterialCommunityIcons name="chevron-up" size={16} color={COLORS.textSecondary} />
                        </Pressable>
                        <Pressable
                          onPress={() => moveItem(idx, 1)}
                          disabled={idx === draftIds.length - 1}
                          style={({ pressed }) => [
                            styles.miniBtn,
                            idx === draftIds.length - 1 && styles.miniBtnDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          <MaterialCommunityIcons name="chevron-down" size={16} color={COLORS.textSecondary} />
                        </Pressable>
                        <Pressable
                          onPress={() => toggleItem(id)}
                          disabled={draftIds.length <= 1}
                          style={({ pressed }) => [
                            styles.miniBtn,
                            draftIds.length <= 1 && styles.miniBtnDisabled,
                            pressed && styles.pressed,
                          ]}
                        >
                          <MaterialCommunityIcons name="close" size={15} color={COLORS.textSecondary} />
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Full Catalog: Devices */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>기기 제어 (탭하여 선택/해제)</Text>
              <View style={styles.catalogGrid}>
                {deviceActions.map((item) => {
                  const selected = draftIds.includes(item.id);
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => toggleItem(item.id)}
                      style={({ pressed }) => [
                        styles.catalogChip,
                        selected && styles.catalogChipSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                        size={18}
                        color={selected ? COLORS.active : COLORS.textSecondary}
                      />
                      <Text
                        style={[
                          styles.catalogLabel,
                          selected && { color: COLORS.textPrimary, fontWeight: '600' },
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selected && (
                        <MaterialCommunityIcons name="check" size={14} color={COLORS.active} />
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Full Catalog: Scenarios */}
            {scenarioActions.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>시나리오 바로가기</Text>
                <View style={styles.catalogGrid}>
                  {scenarioActions.map((item) => {
                    const selected = draftIds.includes(item.id);
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => toggleItem(item.id)}
                        style={({ pressed }) => [
                          styles.catalogChip,
                          selected && styles.catalogChipSelected,
                          pressed && styles.pressed,
                        ]}
                      >
                        <MaterialCommunityIcons
                          name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                          size={18}
                          color={selected ? COLORS.ok : COLORS.textSecondary}
                        />
                        <Text
                          style={[
                            styles.catalogLabel,
                            selected && { color: COLORS.textPrimary, fontWeight: '600' },
                          ]}
                        >
                          {item.label}
                        </Text>
                        {selected && (
                          <MaterialCommunityIcons name="check" size={14} color={COLORS.ok} />
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          </ScrollView>

          <View style={styles.footer}>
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
    maxHeight: '88%',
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
  section: {
    gap: SPACING.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  resetText: {
    color: COLORS.active,
    fontSize: 12,
    fontWeight: '600',
  },
  selectedList: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
  },
  selectedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  selectedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  slotIndex: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    width: 14,
    fontVariant: ['tabular-nums'],
  },
  selectedLabel: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  orderBtns: {
    flexDirection: 'row',
    gap: 6,
  },
  miniBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBtnDisabled: {
    opacity: 0.28,
  },
  catalogGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  catalogChip: {
    width: '48.2%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
  },
  catalogChipSelected: {
    backgroundColor: COLORS.activeSoft,
  },
  catalogLabel: {
    flex: 1,
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '500',
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.lg,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: SPACING.lg,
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
