import React from 'react';
import {
  GestureResponderEvent,
  Platform,
  Pressable as RNPressable,
  PressableProps,
  StyleSheet,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';

type FeedbackLevel = 'default' | 'subtle' | 'highlight' | 'none';

interface TactilePressableProps extends PressableProps {
  /** Visual press depth. `subtle` is for large surfaces like full-width rows. */
  feedback?: FeedbackLevel;
  /** Light haptic on press-in. Native only; ignored on web. */
  haptic?: 'selection' | 'none';
}

function isAbsoluteOverlay(style: PressableProps['style']): boolean {
  if (typeof style === 'function') return false;
  const flat = StyleSheet.flatten(style) as ViewStyle | undefined;
  return Boolean(
    flat &&
      flat.position === 'absolute' &&
      flat.top === 0 &&
      flat.left === 0 &&
      flat.right === 0 &&
      flat.bottom === 0
  );
}

/**
 * App-wide Pressable with unmistakable press feedback.
 * Every button shrinks slightly and dims while pressed, and native taps get a
 * light selection haptic. Modal backdrops opt out automatically.
 */
export const Pressable: React.FC<TactilePressableProps> = ({
  style,
  onPressIn,
  disabled,
  feedback = 'default',
  haptic = 'selection',
  ...rest
}) => {
  const absoluteOverlay = isAbsoluteOverlay(style);

  const handlePressIn = (event: GestureResponderEvent) => {
    if (!disabled && !absoluteOverlay && haptic !== 'none' && Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {
        // Haptics can be unavailable (low power mode, simulator, permissions).
      });
    }
    onPressIn?.(event);
  };

  return (
    <RNPressable
      {...rest}
      disabled={disabled}
      onPressIn={handlePressIn}
      style={(state) => {
        const resolved = typeof style === 'function' ? style(state) : style;
        if (!state.pressed || disabled || feedback === 'none' || absoluteOverlay) {
          return resolved;
        }
        if (feedback === 'highlight') {
          return [resolved, { backgroundColor: 'rgba(255, 255, 255, 0.09)' }];
        }
        return [
          resolved,
          {
            opacity: 0.82,
            transform: [{ scale: feedback === 'subtle' ? 0.99 : 0.97 }],
          },
        ];
      }}
    />
  );
};
