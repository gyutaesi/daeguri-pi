import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { COLORS } from '../theme/tokens';

interface ToggleSwitchProps {
  value: boolean;
  onValueChange: (next: boolean) => void;
  activeColor?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  value,
  onValueChange,
  activeColor = COLORS.active,
}) => {
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      style={({ pressed }) => [
        styles.track,
        { backgroundColor: value ? activeColor : COLORS.surfaceElevated },
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.thumb, value ? styles.thumbOn : styles.thumbOff]} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  track: {
    width: 46,
    height: 26,
    borderRadius: 13,
    padding: 3,
    justifyContent: 'center',
  },
  thumb: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: COLORS.textPrimary,
  },
  thumbOff: {
    alignSelf: 'flex-start',
  },
  thumbOn: {
    alignSelf: 'flex-end',
  },
  pressed: {
    opacity: 0.8,
  },
});
