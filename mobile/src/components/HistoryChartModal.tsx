import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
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
import {
  fetchHaEntityHistory,
  formatHistoryAxisLabel,
  formatHistoryFullLabel,
  HistoryPoint,
} from '../services/haClient';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';

export interface HistoryMetricSpec {
  id: string;
  label: string;
  entityId: string;
  unit: string;
  color: string;
  axis?: 'left' | 'right';
  dashed?: boolean;
  decimals?: number;
  signed?: boolean;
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

interface RangeOption {
  hours: number;
  label: string;
  maxPoints: number;
}

const RANGE_OPTIONS: RangeOption[] = [
  { hours: 6, label: '6시간', maxPoints: 72 },
  { hours: 24, label: '24시간', maxPoints: 96 },
  { hours: 72, label: '3일', maxPoints: 120 },
  { hours: 168, label: '7일', maxPoints: 120 },
];

const CHART_W = 340;
const CHART_H = 204;
const PAD_TOP = 14;
const PAD_BOTTOM = 14;

function buildDemoHistory(
  base: number,
  amp: number,
  hours: number,
  phase = 0,
  minFloor?: number,
  maxCeil?: number
): HistoryPoint[] {
  const now = Date.now();
  const count = hours <= 6 ? 48 : hours <= 24 ? 72 : 96;
  const stepMs = (hours * 3600 * 1000) / (count - 1);
  const points: HistoryPoint[] = [];

  for (let i = 0; i < count; i++) {
    const ts = Math.round(now - (count - 1 - i) * stepMs);
    const tRatio = i / (count - 1);
    const cycles = hours <= 6 ? 1.5 : hours <= 24 ? 2.4 : hours <= 72 ? 4.5 : 8;
    const wave =
      Math.sin(tRatio * Math.PI * 2 * cycles + phase) * amp * 0.65 +
      Math.cos(tRatio * Math.PI * 2 * (cycles * 0.45) + phase * 1.3) * amp * 0.3 +
      Math.sin(tRatio * Math.PI * 2 * (cycles * 3.1) + phase * 0.7) * amp * 0.14;
    let val = base + wave;
    if (minFloor !== undefined) val = Math.max(minFloor, val);
    if (maxCeil !== undefined) val = Math.min(maxCeil, val);
    points.push({
      ts,
      label: formatHistoryAxisLabel(ts, hours),
      fullLabel: formatHistoryFullLabel(ts),
      value: Math.round(val * 100) / 100,
    });
  }
  return points;
}

function buildSmoothPath(coords: { x: number; y: number }[]): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = ((prev.x + curr.x) / 2).toFixed(1);
    const midY = ((prev.y + curr.y) / 2).toFixed(1);
    d += ` Q ${prev.x.toFixed(1)} ${prev.y.toFixed(1)}, ${midX} ${midY}`;
  }
  const last = coords[coords.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

function findNearestPoint(pts: HistoryPoint[], targetTs: number): HistoryPoint | null {
  if (pts.length === 0) return null;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (pts[mid].ts < targetTs) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return pts[0];
  const prev = pts[lo - 1];
  const curr = pts[lo];
  return Math.abs(prev.ts - targetTs) <= Math.abs(curr.ts - targetTs) ? prev : curr;
}

function formatMetricVal(
  val: number,
  metric: Pick<HistoryMetricSpec, 'unit' | 'decimals' | 'signed'>,
  forceDecimals?: number
): string {
  const dec = forceDecimals ?? metric.decimals ?? 1;
  const fixed = dec === 0 ? String(Math.round(val)) : val.toFixed(dec);
  const sign = metric.signed && val > 0 ? '+' : '';
  return `${sign}${fixed}${metric.unit}`;
}

function formatTickVal(val: number, metric?: HistoryMetricSpec): string {
  if (!metric) return String(Math.round(val));
  const dec = metric.decimals === 2 ? 2 : metric.decimals === 1 && Math.abs(val) < 10 ? 1 : 0;
  const fixed = dec === 0 ? String(Math.round(val)) : val.toFixed(dec);
  return `${fixed}${metric.unit}`;
}

function formatShortTime(ts: number, hours: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (hours <= 24) return `${hh}:${mm}`;
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}시`;
}

export const HistoryChartModal: React.FC<HistoryChartModalProps> = ({
  visible,
  title,
  seriesList,
  initialKey,
  onClose,
}) => {
  const { settings, getEntity } = useCampink();
  const [activeKey, setActiveKey] = useState(initialKey || seriesList[0]?.key || '');
  const [rangeHours, setRangeHours] = useState<number>(24);
  const [pointsCache, setPointsCache] = useState<Record<string, HistoryPoint[]>>({});
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [scrubTs, setScrubTs] = useState<number | null>(null);

  const svgContainerRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const chartBoxMetricsRef = useRef<{ x: number; width: number }>({ x: 0, width: 320 });
  const lastHapticBucketRef = useRef<number>(-1);

  const activeSeries = seriesList.find((s) => s.key === activeKey) ?? seriesList[0];
  const activeSeriesKey = activeSeries?.key ?? '';
  const activeRange = RANGE_OPTIONS.find((r) => r.hours === rangeHours) ?? RANGE_OPTIONS[1];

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
      setScrubTs(null);
      setHiddenIds({});
    }
  }, [visible, initialKey, seriesList, activeKey]);

  useEffect(() => {
    const series = activeSeriesRef.current;
    if (!visible || !series) return;
    let cancelled = false;
    setScrubTs(null);
    setHiddenIds({});

    const cacheKeyOf = (id: string) => `${rangeHours}:${id}`;

    const loadMetric = async (spec: HistoryMetricSpec): Promise<[string, HistoryPoint[]]> => {
      const isDemo = settings.demoMode || !settings.token.trim();
      const resolvedEntity = getEntityRef.current(spec.entityId);
      const curState = parseFloat(resolvedEntity?.state ?? '');
      const targetEntityId = resolvedEntity?.entity_id ?? spec.entityId;
      const fallbackBase = Number.isFinite(curState) ? curState : spec.demoBase;

      if (isDemo) {
        return [
          cacheKeyOf(spec.id),
          buildDemoHistory(
            fallbackBase,
            spec.demoAmp,
            rangeHours,
            spec.demoPhase ?? 0,
            spec.minFloor,
            spec.maxCeil
          ),
        ];
      }
      try {
        const res = await fetchHaEntityHistory(
          settings.haUrl,
          settings.token,
          targetEntityId,
          rangeHours,
          {
            cfAccessClientId: settings.cfAccessClientId,
            cfAccessClientSecret: settings.cfAccessClientSecret,
          },
          activeRange.maxPoints
        );
        return [
          cacheKeyOf(spec.id),
          res.length > 0
            ? res
            : buildDemoHistory(
                fallbackBase,
                spec.demoAmp,
                rangeHours,
                spec.demoPhase ?? 0,
                spec.minFloor,
                spec.maxCeil
              ),
        ];
      } catch {
        return [
          cacheKeyOf(spec.id),
          buildDemoHistory(
            fallbackBase,
            spec.demoAmp,
            rangeHours,
            spec.demoPhase ?? 0,
            spec.minFloor,
            spec.maxCeil
          ),
        ];
      }
    };

    const hasExisting = series.metrics.every(
      (m) => (pointsCache[cacheKeyOf(m.id)]?.length ?? 0) > 0
    );
    if (!hasExisting) setLoading(true);

    Promise.all(series.metrics.map(loadMetric))
      .then((entries) => {
        if (!cancelled) {
          setPointsCache((prev) => {
            const next = { ...prev };
            for (const [k, pts] of entries) next[k] = pts;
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
    // Intentionally omit getEntity & pointsCache so live HA ticks never flicker the chart
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    visible,
    activeSeriesKey,
    rangeHours,
    settings.demoMode,
    settings.haUrl,
    settings.token,
    settings.cfAccessClientId,
    settings.cfAccessClientSecret,
  ]);

  const pointsById = useMemo(() => {
    const map: Record<string, HistoryPoint[]> = {};
    if (!activeSeries) return map;
    for (const m of activeSeries.metrics) {
      map[m.id] = pointsCache[`${rangeHours}:${m.id}`] ?? [];
    }
    return map;
  }, [activeSeries, pointsCache, rangeHours]);

  const visibleMetrics = useMemo(
    () => (activeSeries ? activeSeries.metrics.filter((m) => !hiddenIds[m.id]) : []),
    [activeSeries, hiddenIds]
  );

  // True time window across visible points
  const { windowStart, windowEnd } = useMemo(() => {
    const allTs: number[] = [];
    for (const m of visibleMetrics) {
      for (const p of pointsById[m.id] ?? []) allTs.push(p.ts);
    }
    const end = allTs.length > 0 ? Math.max(...allTs) : Date.now();
    const minDataTs = allTs.length > 0 ? Math.min(...allTs) : end - rangeHours * 3600 * 1000;
    const targetStart = end - rangeHours * 3600 * 1000;
    const start = Math.min(targetStart, minDataTs);
    return { windowStart: start, windowEnd: Math.max(start + 60 * 1000, end) };
  }, [visibleMetrics, pointsById, rangeHours]);

  const windowRef = useRef({ windowStart, windowEnd });
  windowRef.current = { windowStart, windowEnd };

  const updateScrubFromX = (pageX: number, locationX: number) => {
    const { x, width } = chartBoxMetricsRef.current;
    if (width <= 0) return;
    const localX = Platform.OS === 'web' ? locationX : pageX - x;
    const ratio = Math.max(0, Math.min(1, localX / width));
    const { windowStart: ws, windowEnd: we } = windowRef.current;
    const nextTs = Math.round(ws + ratio * (we - ws));
    setScrubTs(nextTs);

    const bucket = Math.round(ratio * 24);
    if (bucket !== lastHapticBucketRef.current) {
      lastHapticBucketRef.current = bucket;
      if (Platform.OS !== 'web') {
        Haptics.selectionAsync().catch(() => {});
      }
    }
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (evt) => {
          lastHapticBucketRef.current = -1;
          const { pageX, locationX } = evt.nativeEvent;
          if (svgContainerRef.current && Platform.OS !== 'web') {
            svgContainerRef.current.measureInWindow((mx, _my, mw) => {
              if (mw > 0) chartBoxMetricsRef.current = { x: mx, width: mw };
              updateScrubFromX(pageX, locationX);
            });
          } else {
            updateScrubFromX(pageX, locationX);
          }
        },
        onPanResponderMove: (evt) => {
          const { pageX, locationX } = evt.nativeEvent;
          updateScrubFromX(pageX, locationX);
        },
      }),
    []
  );

  if (!activeSeries) return null;

  const leftMetrics = visibleMetrics.filter((m) => (m.axis ?? 'left') === 'left');
  const rightMetrics = visibleMetrics.filter((m) => m.axis === 'right');

  const computeAxisBounds = (metrics: HistoryMetricSpec[]) => {
    const allVals: number[] = [];
    let hasPercent = false;
    let isVoltage = false;
    for (const m of metrics) {
      for (const p of pointsById[m.id] ?? []) allVals.push(p.value);
      if (m.unit === '%') hasPercent = true;
      if (m.unit === 'V') isVoltage = true;
    }
    if (allVals.length === 0) return { minBound: 0, maxBound: 100 };
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const rawSpan = rawMax - rawMin;
    const minSpan = isVoltage ? 0.3 : hasPercent ? 8 : 2;
    const pad = Math.max(rawSpan * 0.14, minSpan * 0.25);

    let minBound = rawMin - pad;
    let maxBound = rawMax + pad;
    if (hasPercent) {
      minBound = Math.max(0, Math.floor(minBound));
      maxBound = Math.min(100, Math.ceil(maxBound));
      if (maxBound - minBound < 6) {
        minBound = Math.max(0, minBound - 3);
        maxBound = Math.min(100, maxBound + 3);
      }
    } else if (isVoltage) {
      minBound = Math.floor(minBound * 20) / 20;
      maxBound = Math.ceil(maxBound * 20) / 20;
    } else {
      minBound = Math.floor(minBound);
      maxBound = Math.ceil(maxBound);
      if (maxBound - minBound < 2) {
        minBound -= 1;
        maxBound += 1;
      }
    }
    return { minBound, maxBound };
  };

  const leftAxisSource =
    leftMetrics.length > 0
      ? leftMetrics
      : activeSeries.metrics.filter((m) => (m.axis ?? 'left') === 'left');
  const leftBounds = computeAxisBounds(leftAxisSource);
  const rightBounds = rightMetrics.length > 0 ? computeAxisBounds(rightMetrics) : null;

  const leftPrimary = leftAxisSource[0];
  const rightPrimary = rightMetrics[0];
  const primaryRefMetric = visibleMetrics[0] ?? activeSeries.metrics[0];
  const primaryPts = pointsById[primaryRefMetric.id] ?? [];

  const mapCoords = (pts: HistoryPoint[], bounds: { minBound: number; maxBound: number }) => {
    if (pts.length === 0) return [];
    const spanY = Math.max(0.01, bounds.maxBound - bounds.minBound);
    const spanX = Math.max(1, windowEnd - windowStart);
    const usableH = CHART_H - PAD_TOP - PAD_BOTTOM;
    return pts.map((pt) => ({
      x: Math.max(0, Math.min(CHART_W, ((pt.ts - windowStart) / spanX) * CHART_W)),
      y: PAD_TOP + usableH - ((pt.value - bounds.minBound) / spanY) * usableH,
      pt,
    }));
  };

  // Primary metric stats for summary strip
  const primaryStats = (() => {
    if (primaryPts.length === 0) return null;
    let minPt = primaryPts[0];
    let maxPt = primaryPts[0];
    let sum = 0;
    for (const p of primaryPts) {
      if (p.value < minPt.value) minPt = p;
      if (p.value > maxPt.value) maxPt = p;
      sum += p.value;
    }
    const avg = sum / primaryPts.length;
    const latest = primaryPts[primaryPts.length - 1];
    const first = primaryPts[0];
    const delta = latest.value - first.value;
    return { minPt, maxPt, avg, latest, delta };
  })();

  const isInspecting = scrubTs !== null;
  const focusPrimaryPt = isInspecting
    ? findNearestPoint(primaryPts, scrubTs)
    : primaryPts[primaryPts.length - 1] ?? null;

  const scrubberX =
    isInspecting && scrubTs !== null
      ? Math.max(0, Math.min(CHART_W, ((scrubTs - windowStart) / Math.max(1, windowEnd - windowStart)) * CHART_W))
      : undefined;

  // Zero reference line on left axis if bounds cross 0
  const zeroY =
    leftBounds.minBound < 0 && leftBounds.maxBound > 0
      ? PAD_TOP +
        (CHART_H - PAD_TOP - PAD_BOTTOM) -
        ((0 - leftBounds.minBound) / (leftBounds.maxBound - leftBounds.minBound)) *
          (CHART_H - PAD_TOP - PAD_BOTTOM)
      : null;

  // 5 Y-axis ticks (top to bottom)
  const yRatios = [0, 0.25, 0.5, 0.75, 1];
  const leftTicks = yRatios.map(
    (r) => leftBounds.maxBound - r * (leftBounds.maxBound - leftBounds.minBound)
  );
  const rightTicks = rightBounds
    ? yRatios.map((r) => rightBounds.maxBound - r * (rightBounds.maxBound - rightBounds.minBound))
    : null;

  // 5 X-axis ticks evenly across window
  const xTickLabels = [0, 0.25, 0.5, 0.75, 1].map((r, idx) => {
    if (idx === 4) return '지금';
    const ts = windowStart + r * (windowEnd - windowStart);
    return formatShortTime(ts, rangeHours);
  });

  const toggleMetric = (id: string) => {
    setHiddenIds((prev) => {
      const nextHidden = !prev[id];
      const remainingVisible = activeSeries.metrics.filter((m) =>
        m.id === id ? !nextHidden : !prev[m.id]
      );
      if (remainingVisible.length === 0) return prev;
      return { ...prev, [id]: nextHidden };
    });
  };

  const primaryBounds =
    (primaryRefMetric.axis ?? 'left') === 'right' && rightBounds ? rightBounds : leftBounds;
  const primaryMapped = mapCoords(primaryPts, primaryBounds);
  const minMarker =
    primaryStats && primaryMapped.find((c) => c.pt.ts === primaryStats.minPt.ts && c.pt.value === primaryStats.minPt.value);
  const maxMarker =
    primaryStats && primaryMapped.find((c) => c.pt.ts === primaryStats.maxPt.ts && c.pt.value === primaryStats.maxPt.value);

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.sheetContent}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={styles.headerTitleCol}>
                <Text style={styles.title}>{title}</Text>
                <Text style={styles.subtitle}>
                  {isInspecting && scrubTs !== null
                    ? `${formatHistoryFullLabel(scrubTs)} 기록 조회 중`
                    : `최근 ${activeRange.label} · 그래프를 좌우로 문질러 상세 조회`}
                </Text>
              </View>
              <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="닫기">
                <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            {/* Time Range Pills (6h / 24h / 3d / 7d) */}
            <View style={styles.rangeRow}>
              {RANGE_OPTIONS.map((opt) => {
                const active = opt.hours === rangeHours;
                return (
                  <Pressable
                    key={opt.hours}
                    onPress={() => setRangeHours(opt.hours)}
                    style={[styles.rangeBtn, active && styles.rangeBtnActive]}
                  >
                    <Text style={[styles.rangeText, active && styles.rangeTextActive]}>
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Optional Series Tab Switcher */}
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

            {/* Chart Surface */}
            <View style={styles.chartBox}>
              {loading ? (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator color={primaryRefMetric.color} />
                  <Text style={styles.loadingText}>{activeRange.label} 데이터 불러오는 중...</Text>
                </View>
              ) : (
                <>
                  {/* Scrubber / Live Header Strip */}
                  <View style={styles.inspectorRow}>
                    <View style={styles.inspectorLeft}>
                      <View
                        style={[
                          styles.inspectorDot,
                          { backgroundColor: isInspecting ? COLORS.active : primaryRefMetric.color },
                        ]}
                      />
                      <Text style={styles.inspectorTime}>
                        {isInspecting && scrubTs !== null
                          ? formatHistoryFullLabel(scrubTs)
                          : focusPrimaryPt?.fullLabel ?? '현재'}
                      </Text>
                      {focusPrimaryPt && (
                        <Text
                          style={[
                            styles.inspectorPrimaryVal,
                            { color: primaryRefMetric.color },
                          ]}
                        >
                          {formatMetricVal(focusPrimaryPt.value, primaryRefMetric)}
                        </Text>
                      )}
                    </View>

                    {isInspecting ? (
                      <Pressable
                        onPress={() => setScrubTs(null)}
                        style={({ pressed }) => [styles.inspectResetPill, pressed && styles.pressed]}
                      >
                        <Text style={styles.inspectResetText}>현재로</Text>
                        <MaterialCommunityIcons
                          name="close-circle"
                          size={13}
                          color={COLORS.textSecondary}
                        />
                      </Pressable>
                    ) : (
                      <Text style={styles.pointCountHint}>
                        {primaryPts.length}개 지점
                      </Text>
                    )}
                  </View>

                  {/* Main Chart Row: Left Y-Axis + SVG Plot + Optional Right Y-Axis */}
                  <View style={styles.plotAreaRow}>
                    {/* Left Y-axis ticks */}
                    <View style={styles.yAxisColLeft}>
                      {leftTicks.map((val, idx) => (
                        <Text
                          key={`ly-${idx}`}
                          style={[
                            styles.yTickText,
                            idx === 0 && { color: leftPrimary?.color ?? COLORS.textSecondary },
                          ]}
                          numberOfLines={1}
                        >
                          {formatTickVal(val, leftPrimary)}
                        </Text>
                      ))}
                    </View>

                    {/* Interactive SVG Plot */}
                    <View
                      ref={svgContainerRef}
                      style={styles.svgWrap}
                      onLayout={(e) => {
                        const w = e.nativeEvent.layout.width;
                        if (w > 0) chartBoxMetricsRef.current.width = w;
                        if (svgContainerRef.current && Platform.OS !== 'web') {
                          svgContainerRef.current.measureInWindow((mx, _my, mw) => {
                            if (mw > 0) chartBoxMetricsRef.current = { x: mx, width: mw };
                          });
                        } else {
                          chartBoxMetricsRef.current = {
                            x: e.nativeEvent.layout.x,
                            width: w,
                          };
                        }
                      }}
                      {...panResponder.panHandlers}
                    >
                      <Svg
                        width="100%"
                        height={CHART_H}
                        viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                        preserveAspectRatio="none"
                        pointerEvents="none"
                      >
                        <Defs>
                          <SvgGradient id="primaryAreaGrad" x1="0" y1="0" x2="0" y2="1">
                            <Stop offset="0" stopColor={primaryRefMetric.color} stopOpacity="0.24" />
                            <Stop offset="1" stopColor={primaryRefMetric.color} stopOpacity="0.0" />
                          </SvgGradient>
                        </Defs>

                        {/* 5 Horizontal Gridlines */}
                        {yRatios.map((r) => {
                          const y = PAD_TOP + r * (CHART_H - PAD_TOP - PAD_BOTTOM);
                          return (
                            <Line
                              key={`grid-${r}`}
                              x1="0"
                              y1={y}
                              x2={CHART_W}
                              y2={y}
                              stroke={COLORS.divider}
                              strokeWidth="1"
                              strokeDasharray={r === 0 || r === 1 ? undefined : '3,4'}
                              opacity={r === 0 || r === 1 ? 0.5 : 0.85}
                            />
                          );
                        })}

                        {/* Zero baseline (for power +/-W or freezing 0°C) */}
                        {zeroY !== null && (
                          <Line
                            x1="0"
                            y1={zeroY}
                            x2={CHART_W}
                            y2={zeroY}
                            stroke="rgba(244, 245, 246, 0.35)"
                            strokeWidth="1.2"
                            strokeDasharray="5,3"
                          />
                        )}

                        {/* Series Curves */}
                        {visibleMetrics.map((metric, mIdx) => {
                          const pts = pointsById[metric.id] ?? [];
                          const bounds =
                            metric.axis === 'right' && rightBounds ? rightBounds : leftBounds;
                          const coords = mapCoords(pts, bounds);
                          const linePath = buildSmoothPath(coords);
                          const areaPath =
                            mIdx === 0 && coords.length > 1
                              ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${CHART_H - PAD_BOTTOM} L ${coords[0].x.toFixed(1)} ${CHART_H - PAD_BOTTOM} Z`
                              : '';

                          return (
                            <React.Fragment key={metric.id}>
                              {areaPath ? <Path d={areaPath} fill="url(#primaryAreaGrad)" /> : null}
                              {linePath ? (
                                <Path
                                  d={linePath}
                                  fill="none"
                                  stroke={metric.color}
                                  strokeWidth={mIdx === 0 ? '2.4' : '1.9'}
                                  strokeDasharray={metric.dashed ? '4,3' : undefined}
                                  strokeLinecap="round"
                                />
                              ) : null}
                            </React.Fragment>
                          );
                        })}

                        {/* Min & Max subtle markers on primary curve when not scrubbing */}
                        {!isInspecting && maxMarker && (
                          <Circle
                            cx={maxMarker.x}
                            cy={maxMarker.y}
                            r="3.5"
                            fill={COLORS.bg}
                            stroke={primaryRefMetric.color}
                            strokeWidth="1.8"
                          />
                        )}
                        {!isInspecting && minMarker && (
                          <Circle
                            cx={minMarker.x}
                            cy={minMarker.y}
                            r="3.5"
                            fill={COLORS.bg}
                            stroke={COLORS.textSecondary}
                            strokeWidth="1.8"
                          />
                        )}

                        {/* Scrubber Vertical Hairline */}
                        {isInspecting && scrubberX !== undefined && (
                          <Line
                            x1={scrubberX}
                            y1={PAD_TOP - 4}
                            x2={scrubberX}
                            y2={CHART_H - PAD_BOTTOM + 4}
                            stroke="rgba(244, 245, 246, 0.55)"
                            strokeWidth="1.3"
                          />
                        )}

                        {/* Focus / Endpoint Dots */}
                        {visibleMetrics.map((metric) => {
                          const pts = pointsById[metric.id] ?? [];
                          if (pts.length === 0) return null;
                          const targetPt =
                            isInspecting && scrubTs !== null
                              ? findNearestPoint(pts, scrubTs)
                              : pts[pts.length - 1];
                          if (!targetPt) return null;
                          const bounds =
                            metric.axis === 'right' && rightBounds ? rightBounds : leftBounds;
                          const [dotCoord] = mapCoords([targetPt], bounds);
                          if (!dotCoord) return null;
                          return (
                            <React.Fragment key={`dot-${metric.id}`}>
                              {isInspecting && (
                                <Circle
                                  cx={dotCoord.x}
                                  cy={dotCoord.y}
                                  r="8"
                                  fill={metric.color}
                                  opacity={0.22}
                                />
                              )}
                              <Circle
                                cx={dotCoord.x}
                                cy={dotCoord.y}
                                r={isInspecting ? '4.5' : '3.6'}
                                fill={metric.color}
                                stroke={COLORS.bg}
                                strokeWidth="1.8"
                              />
                            </React.Fragment>
                          );
                        })}
                      </Svg>
                    </View>

                    {/* Right Y-axis ticks (when dual axis) */}
                    {rightTicks && rightPrimary && (
                      <View style={styles.yAxisColRight}>
                        {rightTicks.map((val, idx) => (
                          <Text
                            key={`ry-${idx}`}
                            style={[
                              styles.yTickTextRight,
                              idx === 0 && { color: rightPrimary.color },
                            ]}
                            numberOfLines={1}
                          >
                            {formatTickVal(val, rightPrimary)}
                          </Text>
                        ))}
                      </View>
                    )}
                  </View>

                  {/* 5-Tick X-Axis */}
                  <View
                    style={[
                      styles.axisRow,
                      {
                        paddingLeft: 38,
                        paddingRight: rightTicks ? 38 : 0,
                      },
                    ]}
                  >
                    {xTickLabels.map((lbl, idx) => (
                      <Text key={`x-${idx}`} style={styles.axisLabel} numberOfLines={1}>
                        {lbl}
                      </Text>
                    ))}
                  </View>
                </>
              )}
            </View>

            {/* 4-Column Detailed Summary Stats (for primary visible metric) */}
            {primaryStats && !loading && (
              <View style={styles.statsStrip}>
                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>최저</Text>
                  <Text style={styles.statValue}>
                    {formatMetricVal(primaryStats.minPt.value, primaryRefMetric)}
                  </Text>
                  <Text style={styles.statTime}>
                    {formatShortTime(primaryStats.minPt.ts, rangeHours)}
                  </Text>
                </View>

                <View style={styles.statDivider} />

                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>최고</Text>
                  <Text style={[styles.statValue, { color: primaryRefMetric.color }]}>
                    {formatMetricVal(primaryStats.maxPt.value, primaryRefMetric)}
                  </Text>
                  <Text style={styles.statTime}>
                    {formatShortTime(primaryStats.maxPt.ts, rangeHours)}
                  </Text>
                </View>

                <View style={styles.statDivider} />

                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>평균</Text>
                  <Text style={styles.statValue}>
                    {formatMetricVal(primaryStats.avg, primaryRefMetric)}
                  </Text>
                  <Text style={styles.statTime}>{activeRange.label}</Text>
                </View>

                <View style={styles.statDivider} />

                <View style={styles.statCell}>
                  <Text style={styles.statLabel}>변화</Text>
                  <Text
                    style={[
                      styles.statValue,
                      primaryStats.delta > 0.05
                        ? { color: COLORS.ok }
                        : primaryStats.delta < -0.05
                        ? { color: COLORS.warn }
                        : undefined,
                    ]}
                  >
                    {primaryStats.delta > 0 ? '+' : ''}
                    {primaryRefMetric.decimals === 0
                      ? Math.round(primaryStats.delta)
                      : primaryStats.delta.toFixed(primaryRefMetric.decimals ?? 1)}
                    {primaryRefMetric.unit}
                  </Text>
                  <Text style={styles.statTime}>시작 대비</Text>
                </View>
              </View>
            )}

            {/* Interactive Toggleable Bottom Legend Chips */}
            <View style={styles.legendChipRow}>
              {activeSeries.metrics.map((metric) => {
                const hidden = Boolean(hiddenIds[metric.id]);
                const pts = pointsById[metric.id] ?? [];
                const pt =
                  isInspecting && scrubTs !== null
                    ? findNearestPoint(pts, scrubTs)
                    : pts[pts.length - 1] ?? null;
                const displayVal = pt ? formatMetricVal(pt.value, metric) : '—';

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
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '92%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
  },
  sheetContent: {
    padding: SPACING.lg,
    gap: SPACING.sm + 4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  headerTitleCol: {
    flex: 1,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '600',
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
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
  rangeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  rangeBtn: {
    flex: 1,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  rangeBtnActive: {
    backgroundColor: COLORS.pillActiveBg,
    borderColor: COLORS.pillActiveBorder,
  },
  rangeText: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
  },
  rangeTextActive: {
    color: COLORS.pillActiveText,
    fontWeight: '700',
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
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.sm + 4,
    gap: 6,
  },
  loadingWrap: {
    height: CHART_H + 56,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  loadingText: {
    color: COLORS.textMuted,
    fontSize: 11.5,
  },
  inspectorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 24,
    paddingHorizontal: 2,
  },
  inspectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inspectorDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  inspectorTime: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  inspectorPrimaryVal: {
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  inspectResetPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  inspectResetText: {
    color: COLORS.textPrimary,
    fontSize: 10.5,
    fontWeight: '600',
  },
  pointCountHint: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontVariant: ['tabular-nums'],
  },
  plotAreaRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: CHART_H,
  },
  yAxisColLeft: {
    width: 36,
    paddingVertical: PAD_TOP - 6,
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingRight: 4,
  },
  yAxisColRight: {
    width: 36,
    paddingVertical: PAD_TOP - 6,
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingLeft: 4,
  },
  yTickText: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  yTickTextRight: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  svgWrap: {
    flex: 1,
    height: CHART_H,
  },
  axisRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
    paddingTop: 6,
  },
  axisLabel: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 32,
    backgroundColor: COLORS.divider,
  },
  statLabel: {
    color: COLORS.textMuted,
    fontSize: 10,
    fontWeight: '600',
  },
  statValue: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statTime: {
    color: COLORS.textMuted,
    fontSize: 9.5,
    fontVariant: ['tabular-nums'],
  },
  legendChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs + 2,
  },
  legendChip: {
    flexGrow: 1,
    minWidth: '42%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 8,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  legendChipHidden: {
    opacity: 0.42,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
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
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  doneBtn: {
    paddingVertical: 11,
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
