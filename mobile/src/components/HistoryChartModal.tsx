import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  GestureResponderEvent,
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Pressable } from './ui/Pressable';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient as SvgGradient,
  Path,
  Stop,
} from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { fetchHaEntityHistory, HistoryPoint } from '../services/haClient';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';

export interface HistoryMetricSpec {
  id: string;
  label: string;
  entityId: string;
  unit: string;
  color: string;
  axis?: 'left' | 'right';
  dashed?: boolean;
  minFloor?: number;
  maxCeil?: number;
  demoBase: number;
  demoAmp: number;
  demoPhase?: number;
}

export interface HistorySeriesConfig {
  key: string;
  label: string;
  metrics: HistoryMetricSpec[];
}

interface HistoryChartModalProps {
  visible: boolean;
  title: string;
  seriesList: HistorySeriesConfig[];
  initialKey?: string;
  onClose: () => void;
}

function buildDemoHistory(base: number, amp: number, phase = 0): HistoryPoint[] {
  const now = Date.now();
  const points: HistoryPoint[] = [];
  for (let i = 23; i >= 0; i--) {
    const t = new Date(now - i * 3600 * 1000);
    const wave =
      Math.sin((24 - i) * 0.38 + phase) * amp +
      Math.cos((24 - i) * 0.19 + phase * 0.5) * (amp * 0.4);
    points.push({
      ts: t.getTime(),
      label: `${String(t.getHours()).padStart(2, '0')}시`,
      value: Math.round((base + wave) * 10) / 10,
    });
  }
  return points;
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const cx = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)}, ${cx} ${((prev.y + curr.y) / 2).toFixed(1)}`;
  }
  const last = coords[coords.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

const CHART_W = 340;
const CHART_H = 152;
const PAD_TOP = 14;
const PAD_BOTTOM = 12;

export const HistoryChartModal: React.FC<HistoryChartModalProps> = ({
  visible,
  title,
  seriesList,
  initialKey,
  onClose,
}) => {
  const { settings, getEntity } = useCampink();
  const [activeKey, setActiveKey] = useState(initialKey || seriesList[0]?.key || '');
  const [pointsMap, setPointsMap] = useState<Record<string, HistoryPoint[]>>({});
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [chartPixelWidth, setChartPixelWidth] = useState(340);

  const activeSeries = seriesList.find((s) => s.key === activeKey) ?? seriesList[0];
  const activeSeriesKey = activeSeries?.key ?? '';
  const getEntityRef = useRef(getEntity);
  getEntityRef.current = getEntity;
  const activeSeriesRef = useRef(activeSeries);
  activeSeriesRef.current = activeSeries;

  useEffect(() => {
    if (visible && initialKey) {
      setActiveKey(initialKey);
    } else if (visible && seriesList[0] && !seriesList.some((s) => s.key === activeKey)) {
      setActiveKey(seriesList[0].key);
    }
    if (visible) {
      setSelectedIdx(null);
      setHiddenIds({});
    }
  }, [visible, initialKey, seriesList, activeKey]);

  useEffect(() => {
    const series = activeSeriesRef.current;
    if (!visible || !series) return;
    let cancelled = false;
    setSelectedIdx(null);
    setHiddenIds({});

    const loadMetric = async (spec: HistoryMetricSpec): Promise<[string, HistoryPoint[]]> => {
      const isDemo = settings.demoMode || !settings.token.trim();
      const curState = parseFloat(getEntityRef.current(spec.entityId)?.state ?? '');
      const fallbackBase = Number.isFinite(curState) ? curState : spec.demoBase;

      if (isDemo) {
        return [spec.id, buildDemoHistory(fallbackBase, spec.demoAmp, spec.demoPhase ?? 0)];
      }
      try {
        const res = await fetchHaEntityHistory(settings.haUrl, settings.token, spec.entityId, 24, {
          cfAccessClientId: settings.cfAccessClientId,
          cfAccessClientSecret: settings.cfAccessClientSecret,
        });
        return [
          spec.id,
          res.length > 0 ? res : buildDemoHistory(fallbackBase, spec.demoAmp, spec.demoPhase ?? 0),
        ];
      } catch {
        return [spec.id, buildDemoHistory(fallbackBase, spec.demoAmp, spec.demoPhase ?? 0)];
      }
    };

    const hasExisting = series.metrics.every((m) => (pointsMap[m.id]?.length ?? 0) > 0);
    if (!hasExisting) setLoading(true);

    Promise.all(series.metrics.map(loadMetric))
      .then((entries) => {
        if (!cancelled) {
          setPointsMap((prev) => {
            const next = { ...prev };
            for (const [id, pts] of entries) next[id] = pts;
            return next;
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // Intentionally omit getEntity & pointsMap so live HA state ticks never cause chart flicker
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    visible,
    activeSeriesKey,
    settings.demoMode,
    settings.haUrl,
    settings.token,
    settings.cfAccessClientId,
    settings.cfAccessClientSecret,
  ]);

  if (!activeSeries) return null;

  const visibleMetrics = activeSeries.metrics.filter((m) => !hiddenIds[m.id]);
  const leftMetrics = visibleMetrics.filter((m) => (m.axis ?? 'left') === 'left');
  const rightMetrics = visibleMetrics.filter((m) => m.axis === 'right');

  const computeAxisBounds = (metrics: HistoryMetricSpec[]) => {
    const allVals: number[] = [];
    let minFloor: number | undefined;
    let maxCeil: number | undefined;
    for (const m of metrics) {
      const pts = pointsMap[m.id] ?? [];
      for (const p of pts) allVals.push(p.value);
      if (m.minFloor !== undefined) {
        minFloor = minFloor === undefined ? m.minFloor : Math.min(minFloor, m.minFloor);
      }
      if (m.maxCeil !== undefined) {
        maxCeil = maxCeil === undefined ? m.maxCeil : Math.max(maxCeil, m.maxCeil);
      }
    }
    if (allVals.length === 0) return { minBound: 0, maxBound: 100 };
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const minBound = minFloor !== undefined ? Math.min(minFloor, rawMin) : Math.floor(rawMin - 2);
    const maxBound = maxCeil !== undefined ? Math.max(maxCeil, rawMax) : Math.ceil(rawMax + 2);
    return { minBound, maxBound };
  };

  const leftBounds = computeAxisBounds(leftMetrics.length > 0 ? leftMetrics : activeSeries.metrics.filter((m) => (m.axis ?? 'left') === 'left'));
  const rightBounds = rightMetrics.length > 0 ? computeAxisBounds(rightMetrics) : null;

  const mapCoords = (pts: HistoryPoint[], bounds: { minBound: number; maxBound: number }) => {
    if (pts.length === 0) return [];
    const span = Math.max(1, bounds.maxBound - bounds.minBound);
    const usableH = CHART_H - PAD_TOP - PAD_BOTTOM;
    return pts.map((pt, i) => ({
      x: pts.length === 1 ? CHART_W / 2 : (i / (pts.length - 1)) * CHART_W,
      y: PAD_TOP + usableH - ((pt.value - bounds.minBound) / span) * usableH,
    }));
  };

  const primaryRefMetric = visibleMetrics[0] ?? activeSeries.metrics[0];
  const refPts = pointsMap[primaryRefMetric.id] ?? [];

  const handleTouch = (evt: GestureResponderEvent) => {
    if (refPts.length === 0 || chartPixelWidth <= 0) return;
    const x = Math.max(0, Math.min(chartPixelWidth, evt.nativeEvent.locationX));
    const idx = Math.round((x / chartPixelWidth) * (refPts.length - 1));
    setSelectedIdx(Math.max(0, Math.min(refPts.length - 1, idx)));
  };

  const toggleMetric = (id: string) => {
    setHiddenIds((prev) => {
      const nextHidden = !prev[id];
      const remainingVisible = activeSeries.metrics.filter((m) =>
        m.id === id ? !nextHidden : !prev[m.id]
      );
      if (remainingVisible.length === 0) return prev; // Keep at least 1 line visible
      return { ...prev, [id]: nextHidden };
    });
  };

  const activeIdx = selectedIdx !== null ? selectedIdx : Math.max(0, refPts.length - 1);
  const focusPt = refPts[activeIdx];
  const isInspecting = selectedIdx !== null && Boolean(focusPt);

  const leftPrimary = leftMetrics[0] ?? activeSeries.metrics.find((m) => (m.axis ?? 'left') === 'left');
  const rightPrimary = rightMetrics[0];

  const firstVisibleCoords = mapCoords(
    pointsMap[primaryRefMetric.id] ?? [],
    (primaryRefMetric.axis ?? 'left') === 'right' && rightBounds ? rightBounds : leftBounds
  );
  const scrubberX = firstVisibleCoords[Math.min(activeIdx, Math.max(0, firstVisibleCoords.length - 1))]?.x;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>
                {isInspecting
                  ? `${focusPt.label} 기록 선택됨`
                  : '최근 24시간 추이 · 그래프 터치로 시점 조회'}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          {/* Optional Tab Switcher (e.g. 거실 / 벙커) */}
          {seriesList.length > 1 && (
            <View style={styles.segmentTrack}>
              {seriesList.map((s) => {
                const active = s.key === activeSeries.key;
                return (
                  <Pressable
                    key={s.key}
                    onPress={() => setActiveKey(s.key)}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  >
                    <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                      {s.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Smooth Multi-Line SVG Chart */}
          <View style={styles.chartBox}>
            {loading ? (
              <View style={styles.loadingWrap}>
                <ActivityIndicator color={primaryRefMetric.color} />
              </View>
            ) : (
              <>
                <View style={styles.yLabelRow}>
                  <Text style={[styles.yAxisText, { color: leftPrimary?.color ?? COLORS.textSecondary }]}>
                    {Math.round(leftBounds.maxBound)}
                    {leftPrimary?.unit ?? ''}
                  </Text>

                  {isInspecting && focusPt && (
                    <Pressable
                      onPress={() => setSelectedIdx(null)}
                      style={({ pressed }) => [styles.inspectResetPill, pressed && styles.pressed]}
                    >
                      <Text style={styles.inspectBadge}>{focusPt.label} · 현재로</Text>
                      <MaterialCommunityIcons name="close-circle" size={13} color={COLORS.textSecondary} />
                    </Pressable>
                  )}

                  {rightPrimary && rightBounds && (
                    <Text style={[styles.yAxisText, { color: rightPrimary.color }]}>
                      {Math.round(rightBounds.maxBound)}
                      {rightPrimary.unit}
                    </Text>
                  )}
                </View>

                <View
                  style={styles.svgWrap}
                  onLayout={(e) => setChartPixelWidth(e.nativeEvent.layout.width)}
                  onStartShouldSetResponder={() => true}
                  onMoveShouldSetResponder={() => true}
                  onResponderGrant={handleTouch}
                  onResponderMove={handleTouch}
                >
                  <Svg
                    width="100%"
                    height={CHART_H}
                    viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                    preserveAspectRatio="none"
                  >
                    <Defs>
                      <SvgGradient id="primaryAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <Stop offset="0" stopColor={primaryRefMetric.color} stopOpacity="0.22" />
                        <Stop offset="1" stopColor={primaryRefMetric.color} stopOpacity="0.0" />
                      </SvgGradient>
                    </Defs>

                    {[0.25, 0.5, 0.75].map((r) => (
                      <Line
                        key={r}
                        x1="0"
                        y1={CHART_H * r}
                        x2={CHART_W}
                        y2={CHART_H * r}
                        stroke={COLORS.divider}
                        strokeWidth="1"
                        strokeDasharray="3,4"
                      />
                    ))}

                    {visibleMetrics.map((metric, mIdx) => {
                      const pts = pointsMap[metric.id] ?? [];
                      const bounds =
                        metric.axis === 'right' && rightBounds ? rightBounds : leftBounds;
                      const coords = mapCoords(pts, bounds);
                      const linePath = buildSmoothPath(coords);
                      const areaPath =
                        mIdx === 0 && coords.length > 1
                          ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${CHART_H} L ${coords[0].x.toFixed(1)} ${CHART_H} Z`
                          : '';

                      return (
                        <React.Fragment key={metric.id}>
                          {areaPath ? <Path d={areaPath} fill="url(#primaryAreaGrad)" /> : null}
                          {linePath ? (
                            <Path
                              d={linePath}
                              fill="none"
                              stroke={metric.color}
                              strokeWidth={mIdx === 0 ? '2.4' : '2'}
                              strokeDasharray={metric.dashed ? '4,3' : undefined}
                              strokeLinecap="round"
                            />
                          ) : null}
                        </React.Fragment>
                      );
                    })}

                    {/* Scrubber vertical hairline */}
                    {isInspecting && scrubberX !== undefined && (
                      <Line
                        x1={scrubberX}
                        y1="0"
                        x2={scrubberX}
                        y2={CHART_H}
                        stroke="rgba(244, 245, 246, 0.45)"
                        strokeWidth="1.2"
                      />
                    )}

                    {/* Endpoint / Scrubber focus dots */}
                    {visibleMetrics.map((metric) => {
                      const pts = pointsMap[metric.id] ?? [];
                      const bounds =
                        metric.axis === 'right' && rightBounds ? rightBounds : leftBounds;
                      const coords = mapCoords(pts, bounds);
                      const dotCoord = coords[Math.min(activeIdx, Math.max(0, coords.length - 1))];
                      if (!dotCoord) return null;
                      return (
                        <Circle
                          key={`dot-${metric.id}`}
                          cx={dotCoord.x}
                          cy={dotCoord.y}
                          r={isInspecting ? '5' : '3.8'}
                          fill={metric.color}
                          stroke={COLORS.bg}
                          strokeWidth="2"
                        />
                      );
                    })}
                  </Svg>
                </View>

                <View style={styles.yLabelRowBottom}>
                  <Text style={styles.yAxisMuted}>
                    {Math.round(leftBounds.minBound)}
                    {leftPrimary?.unit ?? ''}
                  </Text>
                  {rightPrimary && rightBounds && (
                    <Text style={styles.yAxisMuted}>
                      {Math.round(rightBounds.minBound)}
                      {rightPrimary.unit}
                    </Text>
                  )}
                </View>

                <View style={styles.axisRow}>
                  <Text style={styles.axisLabel}>{refPts[0]?.label ?? ''}</Text>
                  <Text style={styles.axisLabel}>
                    {refPts[Math.floor(refPts.length / 2)]?.label ?? ''}
                  </Text>
                  <Text style={styles.axisLabel}>지금</Text>
                </View>
              </>
            )}
          </View>

          {/* Interactive Toggleable Bottom Legend Chips */}
          <View style={styles.legendChipRow}>
            {activeSeries.metrics.map((metric) => {
              const hidden = Boolean(hiddenIds[metric.id]);
              const pts = pointsMap[metric.id] ?? [];
              const pt = pts[Math.min(activeIdx, Math.max(0, pts.length - 1))];
              const displayVal = pt
                ? isInspecting
                  ? `${pt.value.toFixed(1)}${metric.unit}`
                  : `${Math.round(pt.value)}${metric.unit}`
                : '—';

              return (
                <Pressable
                  key={metric.id}
                  onPress={() => toggleMetric(metric.id)}
                  style={({ pressed }) => [
                    styles.legendChip,
                    hidden && styles.legendChipHidden,
                    pressed && styles.pressed,
                  ]}
                >
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: hidden ? COLORS.textMuted : metric.color },
                    ]}
                  />
                  <Text
                    style={[styles.legendChipLabel, hidden && styles.legendChipTextHidden]}
                    numberOfLines={1}
                  >
                    {metric.label}
                  </Text>
                  <Text
                    style={[
                      styles.legendChipVal,
                      { color: hidden ? COLORS.textMuted : metric.color },
                    ]}
                  >
                    {displayVal}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.doneBtn, pressed && styles.pressed]}
          >
            <Text style={styles.doneText}>닫기</Text>
          </Pressable>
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
    maxWidth: 440,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '500',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 12,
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
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.sm + 2,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  segmentText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  segmentTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  chartBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 4,
  },
  loadingWrap: {
    height: 222,
    alignItems: 'center',
    justifyContent: 'center',
  },
  yLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 24,
  },
  yLabelRowBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    height: 14,
  },
  yAxisText: {
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  inspectResetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  inspectBadge: {
    color: COLORS.textPrimary,
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  yAxisMuted: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  svgWrap: {
    width: '100%',
    height: CHART_H,
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
    paddingTop: 6,
    marginTop: 2,
  },
  axisLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  legendChipRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: SPACING.sm,
    height: 40,
  },
  legendChip: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
  },
  legendChipHidden: {
    opacity: 0.45,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  legendChipLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  legendChipTextHidden: {
    color: COLORS.textMuted,
  },
  legendChipVal: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  doneBtn: {
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
  },
  doneText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.72,
  },
});
