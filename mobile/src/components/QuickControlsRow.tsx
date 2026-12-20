import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, SPACING } from '../theme/tokens';
import { QuickActionItem } from '../types/ha';
import { formatCountdown } from '../utils/format';
import { getQuickActionVisual, orderQuickActions } from '../utils/quickActions';
import { ControllerSyncButton } from './ControllerSyncButton';

interface QuickControlsRowProps {
  onOpenEditor: () => void;
  density?: 'normal' | 'compact' | 'dense';
}

export const QuickControlsRow: React.FC<QuickControlsRowProps> = ({
  onOpenEditor,
  density = 'normal',
}) => {
  const {
    getEntity,
    toggleEntity,
    triggerD2SafeToggle,
    runScenario,
    scenarios,
    quickActionIds,
    allQuickActions,
    d2LockRemainingSec,
  } = useCampink();

  const items = orderQuickActions(quickActionIds, allQuickActions);

  const isScrollable = items.length > 5;

  const handlePress = (item: QuickActionItem) => {
    if (item.kind === 'scenario') {
      runScenario(item.entityId);
      return;
    }
    if (item.kind === 'd2') {
      triggerD2SafeToggle();
      return;
    }
    if (item.kind === 'guard') {
      toggleEntity(item.entityId, 'input_boolean');
      return;
    }
    toggleEntity(item.entityId, item.kind);
  };

  const getVisualState = (item: QuickActionItem) =>
    getQuickActionVisual(item, getEntity, scenarios);

  const rowPaddingVertical = density === 'dense' ? 5 : density === 'compact' ? 9 : 14;
  const circleSize = density === 'dense' ? 46 : density === 'compact' ? 50 : 52;
  const iconSize = density === 'dense' ? 21 : 23;
  const itemGap = density === 'dense' ? 5 : density === 'compact' ? 6 : 8;

  const renderButton = (item: QuickActionItem) => {
    const visual = getVisualState(item);
    const isD2Locked = item.kind === 'd2' && d2LockRemainingSec > 0;
    const isOn = visual.isOn;
    const color = isD2Locked ? COLORS.warn : visual.color;
    const bg = isD2Locked ? COLORS.warnSoft : visual.bg;
    const label = isD2Locked ? `${item.label} ${formatCountdown(d2LockRemainingSec)}` : item.label;
    return (
      <Pressable
        key={item.id}
        onPress={() => handlePress(item)}
        onLongPress={onOpenEditor}
        style={[
          isScrollable ? styles.itemScroll : styles.itemFixed,
          { gap: itemGap },
        ]}
        accessibilityRole={item.kind === 'scenario' ? 'button' : 'switch'}
        accessibilityState={item.kind === 'scenario' ? undefined : { checked: isOn }}
        accessibilityLabel={label}
      >
        <View
          style={[
            styles.circle,
            {
              width: circleSize,
              height: circleSize,
              borderRadius: circleSize / 2,
              backgroundColor: bg,
            },
          ]}
        >
          <MaterialCommunityIcons
            name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
            size={iconSize}
            color={color}
          />
        </View>
        <Text style={[styles.label, isOn && styles.labelActive]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={styles.headerLabel}>퀵 제어</Text>
        <ControllerSyncButton />
      </View>
      {isScrollable ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.scrollRow, { paddingVertical: rowPaddingVertical }]}
        >
          {items.map(renderButton)}
        </ScrollView>
      ) : (
        <View style={[styles.fixedRow, { paddingVertical: rowPaddingVertical }]}>
          {items.map(renderButton)}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingTop: 8,
    paddingBottom: 2,
  },
  headerLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  fixedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    gap: 10,
  },
  scrollRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: SPACING.md,
    gap: 18,
  },
  itemFixed: {
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  itemScroll: {
    alignItems: 'center',
    gap: 8,
    width: 72,
  },
  circle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  labelActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
});
