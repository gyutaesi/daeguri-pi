import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS } from '../theme/tokens';
import { QuickActionItem } from '../types/ha';
import { formatCountdown } from '../utils/format';
import { getQuickActionVisual, orderQuickActions } from '../utils/quickActions';

interface LightQuickPillProps {
  item: QuickActionItem;
  isOn: boolean;
  brightnessPct: number;
  pillHeight: number;
  iconSize: number;
  onToggle: () => void;
  onCommitBrightness: (pct: number) => void;
  onLongPress: () => void;
  onDragStateChange: (dragging: boolean) => void;
}

const LightQuickPill: React.FC<LightQuickPillProps> = ({
  item,
  isOn,
  brightnessPct,
  pillHeight,
  iconSize,
  onToggle,
  onCommitBrightness,
  onLongPress,
  onDragStateChange,
}) => {
  const [dragPct, setDragPct] = useState<number | null>(null);
  const [pressedVisual, setPressedVisual] = useState(false);

  const pillRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const boundsRef = useRef<{ x: number; width: number }>({ x: 0, width: 0 });
  const isDraggingRef = useRef(false);
  const longPressedRef = useRef(false);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latestPctRef = useRef(isOn ? brightnessPct : 0);

  const callbacksRef = useRef({
    onToggle,
    onCommitBrightness,
    onLongPress,
    onDragStateChange,
  });
  callbacksRef.current = {
    onToggle,
    onCommitBrightness,
    onLongPress,
    onDragStateChange,
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearLongPress();
      callbacksRef.current.onDragStateChange(false);
    };
  }, []);

  const calcPct = (pageX: number, locationX: number): number => {
    const { x, width } = boundsRef.current;
    if (width <= 0) return latestPctRef.current;
    const localX = Platform.OS === 'web' ? locationX : pageX - x;
    const raw = (localX / width) * 100;
    if (raw < 5) return 0;
    return Math.max(5, Math.min(100, Math.round(raw)));
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy) * 1.15,
        onPanResponderTerminationRequest: () => !isDraggingRef.current,
        onPanResponderGrant: () => {
          isDraggingRef.current = false;
          longPressedRef.current = false;
          setPressedVisual(true);
          if (Platform.OS !== 'web') {
            pillRef.current?.measureInWindow((x, _y, width) => {
              if (width > 0) boundsRef.current = { x, width };
            });
          }
          clearLongPress();
          longPressTimerRef.current = setTimeout(() => {
            if (!isDraggingRef.current) {
              longPressedRef.current = true;
              setPressedVisual(false);
              if (Platform.OS !== 'web') {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              }
              callbacksRef.current.onLongPress();
            }
          }, 500);
        },
        onPanResponderMove: (evt, g) => {
          if (!isDraggingRef.current) {
            if (Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.15) {
              clearLongPress();
              isDraggingRef.current = true;
              setPressedVisual(false);
              callbacksRef.current.onDragStateChange(true);
              if (Platform.OS !== 'web') {
                Haptics.selectionAsync().catch(() => {});
              }
              const next = calcPct(evt.nativeEvent.pageX, evt.nativeEvent.locationX);
              latestPctRef.current = next;
              setDragPct(next);
            } else if (Math.abs(g.dy) > 8) {
              clearLongPress();
              setPressedVisual(false);
            }
            return;
          }
          const next = calcPct(evt.nativeEvent.pageX, evt.nativeEvent.locationX);
          latestPctRef.current = next;
          setDragPct(next);
        },
        onPanResponderRelease: (_, g) => {
          clearLongPress();
          setPressedVisual(false);
          if (isDraggingRef.current) {
            isDraggingRef.current = false;
            callbacksRef.current.onDragStateChange(false);
            const target = latestPctRef.current;
            setDragPct(null);
            callbacksRef.current.onCommitBrightness(target);
            if (Platform.OS !== 'web') {
              Haptics.selectionAsync().catch(() => {});
            }
            return;
          }
          if (!longPressedRef.current && Math.abs(g.dx) < 10 && Math.abs(g.dy) < 10) {
            if (Platform.OS !== 'web') {
              Haptics.selectionAsync().catch(() => {});
            }
            callbacksRef.current.onToggle();
          }
        },
        onPanResponderTerminate: () => {
          clearLongPress();
          setPressedVisual(false);
          if (isDraggingRef.current) {
            isDraggingRef.current = false;
            callbacksRef.current.onDragStateChange(false);
            const target = latestPctRef.current;
            setDragPct(null);
            callbacksRef.current.onCommitBrightness(target);
          }
        },
      }),
    []
  );

  const isDragging = dragPct !== null;
  const effectivePct = isDragging ? dragPct : isOn ? brightnessPct : 0;
  const effectiveOn = effectivePct > 0;
  const badgeText = effectiveOn ? `${effectivePct}%` : isDragging ? 'OFF' : null;

  // Single stationary content layer so text never duplicates or shifts vertically
  const iconColor = effectivePct >= 22 ? COLORS.pillActiveText : COLORS.textSecondary;
  const labelColor = effectivePct >= 48 ? COLORS.pillActiveText : COLORS.textPrimary;
  const badgeColor = effectivePct >= 82 ? COLORS.pillActiveText : COLORS.pillActiveBg;

  return (
    <View
      ref={pillRef}
      onLayout={(e) => {
        const w = e.nativeEvent.layout.width;
        if (w > 0) {
          boundsRef.current.width = w;
        }
        if (Platform.OS !== 'web') {
          pillRef.current?.measureInWindow((x, _y, width) => {
            if (width > 0) boundsRef.current = { x, width };
          });
        }
      }}
      {...panResponder.panHandlers}
      style={[
        styles.pillFill,
        styles.lightPillBase,
        { height: pillHeight },
        effectivePct >= 100 && styles.lightPillFullBg,
        effectiveOn && styles.lightPillActiveBorder,
        pressedVisual && styles.pressed,
      ]}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={`${item.label} ${effectiveOn ? `${effectivePct}%` : '꺼짐'}, 탭하여 켜기/끄기, 좌우로 밀어 밝기 조절`}
    >
      {/* Solid cream brightness fill matching other active buttons */}
      {effectivePct > 0 && effectivePct < 100 && (
        <View
          style={[styles.lightFillBar, { width: `${effectivePct}%` }]}
          pointerEvents="none"
        />
      )}

      <View style={styles.lightContentRow} pointerEvents="none">
        <MaterialCommunityIcons
          name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
          size={iconSize}
          color={iconColor}
        />
        <Text
          style={[
            styles.label,
            { color: labelColor },
            effectiveOn && styles.labelActive,
          ]}
          numberOfLines={1}
        >
          {item.label}
        </Text>
        {badgeText ? (
          <Text
            style={[
              styles.lightPctBadge,
              { color: badgeColor },
              isDragging && styles.lightPctBadgeDragging,
            ]}
            numberOfLines={1}
          >
            {badgeText}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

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
    setLightBrightness,
    setScrollLocked,
    triggerD2SafeToggle,
    runScenario,
    scenarios,
    quickActionIds,
    allQuickActions,
    d2LockRemainingSec,
  } = useCampink();

  const items = orderQuickActions(quickActionIds, allQuickActions);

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

  // Chunk into rows of 3 for a clean 3x2 (or 3xN) pill grid
  const rows: QuickActionItem[][] = [];
  for (let i = 0; i < items.length; i += 3) {
    rows.push(items.slice(i, i + 3));
  }

  const pillHeight = density === 'dense' ? 40 : density === 'compact' ? 44 : 48;
  const iconSize = density === 'dense' ? 16 : 18;
  const gridGap = density === 'dense' ? 7 : 10;

  return (
    <View style={[styles.grid, { gap: gridGap }]}>
      {rows.map((rowItems, rowIndex) => (
        <View key={rowIndex} style={[styles.row, { gap: gridGap }]}>
          {rowItems.map((item) => {
            if (item.kind === 'light') {
              const entity = getEntity(item.entityId);
              const isOn = entity?.state === 'on';
              const rawBrightness = entity?.attributes?.brightness;
              const brightnessPct =
                typeof rawBrightness === 'number'
                  ? Math.max(5, Math.min(100, Math.round((rawBrightness / 255) * 100)))
                  : 100;

              return (
                <View key={item.id} style={[styles.cell, { height: pillHeight }]}>
                  <LightQuickPill
                    item={item}
                    isOn={isOn}
                    brightnessPct={brightnessPct}
                    pillHeight={pillHeight}
                    iconSize={iconSize}
                    onToggle={() => toggleEntity(item.entityId, 'light')}
                    onCommitBrightness={(pct) => void setLightBrightness(item.entityId, pct)}
                    onLongPress={onOpenEditor}
                    onDragStateChange={setScrollLocked}
                  />
                </View>
              );
            }

            const visual = getQuickActionVisual(item, getEntity, scenarios);
            const isD2Locked = item.kind === 'd2' && d2LockRemainingSec > 0;
            const isOn = visual.isOn;
            const label = isD2Locked
              ? `${item.label} ${formatCountdown(d2LockRemainingSec)}`
              : item.label;

            const pillStyle = isD2Locked
              ? styles.pillLocked
              : isOn
              ? styles.pillActive
              : styles.pillIdle;
            const iconColor = isD2Locked
              ? COLORS.warn
              : isOn
              ? COLORS.pillActiveText
              : COLORS.textSecondary;
            const textColor = isD2Locked
              ? COLORS.warn
              : isOn
              ? COLORS.pillActiveText
              : COLORS.textPrimary;

            return (
              <View key={item.id} style={[styles.cell, { height: pillHeight }]}>
                <Pressable
                  onPress={() => handlePress(item)}
                  onLongPress={onOpenEditor}
                  style={({ pressed }) => [
                    styles.pillFill,
                    styles.standardPill,
                    pillStyle,
                    pressed && styles.pressed,
                  ]}
                  accessibilityRole={item.kind === 'scenario' ? 'button' : 'switch'}
                  accessibilityState={item.kind === 'scenario' ? undefined : { checked: isOn }}
                  accessibilityLabel={label}
                >
                  <MaterialCommunityIcons
                    name={item.icon as keyof typeof MaterialCommunityIcons.glyphMap}
                    size={iconSize}
                    color={iconColor}
                  />
                  <Text
                    style={[
                      styles.label,
                      { color: textColor },
                      isOn && styles.labelActive,
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                  {isOn && !isD2Locked && <View style={styles.activeDot} />}
                </Pressable>
              </View>
            );
          })}
          {/* Keep column alignment when the last row has fewer than 3 items */}
          {rowItems.length < 3 &&
            Array.from({ length: 3 - rowItems.length }).map((_, padIdx) => (
              <View key={`pad-${padIdx}`} style={[styles.cell, { height: pillHeight }]} />
            ))}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    width: '100%',
  },
  cell: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
  },
  pillFill: {
    width: '100%',
    height: '100%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  standardPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    gap: 7,
  },
  lightPillBase: {
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  lightPillFullBg: {
    backgroundColor: COLORS.pillActiveBg,
  },
  lightPillActiveBorder: {
    borderColor: COLORS.pillActiveBorder,
  },
  lightFillBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    bottom: 0,
    backgroundColor: COLORS.pillActiveBg,
  },
  lightContentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    gap: 6,
  },
  lightPctBadge: {
    fontSize: 10.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  lightPctBadgeDragging: {
    opacity: 0.85,
  },
  pillIdle: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
  },
  pillActive: {
    backgroundColor: COLORS.pillActiveBg,
    borderColor: COLORS.pillActiveBorder,
  },
  pillLocked: {
    backgroundColor: COLORS.warnSoft,
    borderColor: COLORS.warnBorder,
  },
  label: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
  labelActive: {
    fontWeight: '700',
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.pillActiveDot,
  },
  pressed: {
    opacity: 0.78,
  },
});
