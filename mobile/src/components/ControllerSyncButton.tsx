import React from 'react';
import { ActivityIndicator, StyleSheet, Text } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Pressable } from './ui/Pressable';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS } from '../theme/tokens';

interface ControllerSyncButtonProps {
  label?: string;
}

/**
 * Campink Dark glass pill that asks campink-bridge to re-read the CamPink
 * controller state (button.press) and then refreshes HA states in the app.
 */
export const ControllerSyncButton: React.FC<ControllerSyncButtonProps> = ({ label = '동기화' }) => {
  const { syncControllerState, syncingController } = useCampink();

  return (
    <Pressable
      onPress={() => {
        void syncControllerState();
      }}
      disabled={syncingController}
      accessibilityRole="button"
      accessibilityLabel="캠핑크 컨트롤러 상태 동기화"
      style={({ pressed }) => [
        styles.pill,
        pressed && styles.pressed,
        syncingController && styles.busy,
      ]}
    >
      {syncingController ? (
        <ActivityIndicator size="small" color={COLORS.active} />
      ) : (
        <MaterialCommunityIcons name="sync" size={14} color={COLORS.active} />
      )}
      <Text style={styles.text}>{syncingController ? '동기화 중…' : label}</Text>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.pillGlass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.10)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  pressed: {
    opacity: 0.76,
  },
  busy: {
    opacity: 0.82,
  },
  text: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
});
