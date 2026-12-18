import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { PreviewMode } from '../types/ha';

interface TopBarProps {
  previewMode: PreviewMode;
  onChangePreviewMode: (mode: PreviewMode) => void;
  onOpenSettings: () => void;
  onOpenConnection: () => void;
  effectiveUnfolded: boolean;
}

const PREVIEW_OPTIONS: { key: PreviewMode; label: string }[] = [
  { key: 'unfolded', label: '펼침' },
  { key: 'folded', label: '접힘' },
  { key: 'auto', label: '자동' },
];

export const TopBar: React.FC<TopBarProps> = ({
  previewMode,
  onChangePreviewMode,
  onOpenSettings,
  onOpenConnection,
  effectiveUnfolded,
}) => {
  const { status } = useCampink();

  const statusMeta =
    status === 'connected'
      ? { color: COLORS.ok, label: 'HA LIVE' }
      : status === 'connecting'
      ? { color: COLORS.warn, label: '연결 중' }
      : status === 'error'
      ? { color: COLORS.danger, label: '연결 오류' }
      : { color: COLORS.active, label: 'DEMO' };

  const isWeb = Platform.OS === 'web';

  return (
    <View style={styles.bar}>
      <View style={styles.leftGroup}>
        <Pressable
          onPress={onOpenConnection}
          accessibilityLabel="Home Assistant 연결 설정"
          style={({ pressed }) => [styles.statusPill, pressed && styles.pressed]}
        >
          <View style={[styles.dot, { backgroundColor: statusMeta.color }]} />
          <Text style={styles.statusText}>{statusMeta.label}</Text>
          <MaterialCommunityIcons name="chevron-down" size={13} color={COLORS.textMuted} />
        </Pressable>
        {isWeb && (
          <Text style={styles.layoutHint}>{effectiveUnfolded ? 'FOLD8 UNFOLDED' : 'FOLD8 COVER'}</Text>
        )}
      </View>

      <View style={styles.rightGroup}>
        {isWeb && (
          <View style={styles.segmentWrap}>
            {PREVIEW_OPTIONS.map((opt) => {
              const active = previewMode === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  onPress={() => onChangePreviewMode(opt.key)}
                  style={({ pressed }) => [
                    styles.segmentBtn,
                    active && styles.segmentBtnActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Pressable
          onPress={onOpenSettings}
          accessibilityLabel="앱 설정"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <MaterialCommunityIcons name="cog-outline" size={19} color={COLORS.textSecondary} />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 6,
    backgroundColor: COLORS.bg,
    gap: SPACING.sm,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  layoutHint: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.1,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.pill,
    padding: 3,
  },
  segmentBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  segmentText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  segmentTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
