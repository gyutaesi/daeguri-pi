import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { Pressable } from '../ui/Pressable';
import { LinearGradient } from 'expo-linear-gradient';
import { useVideoPlayer, VideoView } from 'expo-video';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../../context/CampinkContext';
import {
  buildCameraProxyUrl,
  CctvMediaItem,
  normalizeBaseUrl,
} from '../../services/haClient';
import { COLORS, RADIUS, SPACING } from '../../theme/tokens';
import { toInt } from '../../utils/format';

const DEMO_CAM_BG = require('../../../assets/hero-autumn.jpg');

const InlineVideoPlayer: React.FC<{ uri: string; headers?: Record<string, string> }> = ({
  uri,
  headers,
}) => {
  const source = useMemo(
    () => (headers && Object.keys(headers).length > 0 ? { uri, headers } : { uri }),
    [uri, headers]
  );
  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.modalImage}
      nativeControls
      contentFit="contain"
    />
  );
};

interface LiveHlsStreamPlayerProps {
  uri: string;
  headers?: Record<string, string>;
  style: StyleProp<ViewStyle>;
  contentFit: 'cover' | 'contain';
  nativeControls?: boolean;
  onError: (reason: string) => void;
}

/**
 * Plays Home Assistant's native HLS live camera stream (`camera/stream`),
 * matching HA's `picture-entity` (`camera_view: live`).
 */
const LiveHlsStreamPlayer: React.FC<LiveHlsStreamPlayerProps> = ({
  uri,
  headers,
  style,
  contentFit,
  nativeControls = false,
  onError,
}) => {
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  const source = useMemo(
    () =>
      headers && Object.keys(headers).length > 0
        ? { uri, headers, contentType: 'hls' as const }
        : { uri, contentType: 'hls' as const },
    [uri, headers]
  );

  const player = useVideoPlayer(source, (p) => {
    p.loop = false;
    p.muted = !nativeControls;
    p.play();
  });

  useEffect(() => {
    readyRef.current = false;
    setReady(false);
    const sub = player.addListener('statusChange', ({ status: playerStatus, error }) => {
      if (playerStatus === 'readyToPlay') {
        readyRef.current = true;
        setReady(true);
      } else if (playerStatus === 'error') {
        onErrorRef.current(error?.message || 'HLS 스트림 재생 오류');
      }
    });
    const timer = setTimeout(() => {
      if (!readyRef.current) {
        onErrorRef.current('HLS 스트림 응답 시간 초과');
      }
    }, 12000);
    return () => {
      sub.remove();
      clearTimeout(timer);
    };
  }, [player]);

  return (
    <View style={style} pointerEvents={nativeControls ? 'auto' : 'none'}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls={nativeControls}
        contentFit={contentFit}
      />
      {!ready && (
        <View style={styles.feedStatusOverlay}>
          <ActivityIndicator size="small" color={COLORS.textSecondary} />
          <Text style={styles.feedStatusText}>라이브 스트림 연결 중…</Text>
        </View>
      )}
    </View>
  );
};

interface LiveCameraFeedProps {
  url: string;
  makeMediaSource: (uri: string) => { uri: string; headers?: Record<string, string> };
  style: StyleProp<ViewStyle>;
  resizeMode: 'cover' | 'contain';
  paused?: boolean;
  onFrameComplete?: () => void;
  onRetry?: () => void;
  fallbackNote?: string | null;
}

/**
 * Double-buffered snapshot viewer (fallback when HLS is unavailable): keeps
 * the last decoded frame visible on the front layer while the next snapshot
 * loads into the hidden back layer, swapping only after `onLoad` fires.
 */
const LiveCameraFeed: React.FC<LiveCameraFeedProps> = ({
  url,
  makeMediaSource,
  style,
  resizeMode,
  paused = false,
  onFrameComplete,
  onRetry,
  fallbackNote,
}) => {
  const [slots, setSlots] = useState<[string | null, string | null]>([url, null]);
  const [frontSlot, setFrontSlot] = useState<0 | 1>(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const slotsRef = useRef(slots);
  const frontSlotRef = useRef(frontSlot);
  slotsRef.current = slots;
  frontSlotRef.current = frontSlot;

  useEffect(() => {
    if (paused) return;
    const activeFront = frontSlotRef.current;
    if (slotsRef.current[activeFront] === url) return;
    const backSlot: 0 | 1 = activeFront === 0 ? 1 : 0;
    if (slotsRef.current[backSlot] === url) return;
    setSlots((prev) => {
      const next: [string | null, string | null] = [prev[0], prev[1]];
      next[backSlot] = url;
      return next;
    });
  }, [url, paused]);

  const slot0Url = slots[0];
  const slot1Url = slots[1];
  const source0 = useMemo(
    () => (slot0Url ? makeMediaSource(slot0Url) : null),
    [slot0Url, makeMediaSource]
  );
  const source1 = useMemo(
    () => (slot1Url ? makeMediaSource(slot1Url) : null),
    [slot1Url, makeMediaSource]
  );

  const handleSlotLoad = useCallback(
    (slotIndex: 0 | 1, loadedUrl: string | null) => {
      if (!loadedUrl || slotsRef.current[slotIndex] !== loadedUrl) return;
      setHasLoaded(true);
      setErrorText(null);
      if (frontSlotRef.current !== slotIndex) {
        frontSlotRef.current = slotIndex;
        setFrontSlot(slotIndex);
      }
      onFrameComplete?.();
    },
    [onFrameComplete]
  );

  const handleSlotError = useCallback(
    (e: { nativeEvent?: { error?: string } }) => {
      const msg = e?.nativeEvent?.error;
      setErrorText(typeof msg === 'string' && msg.trim() ? msg.trim() : '스냅샷 로드 실패');
      onFrameComplete?.();
    },
    [onFrameComplete]
  );

  return (
    <View style={style}>
      {source0 && (
        <Image
          source={source0}
          style={[
            StyleSheet.absoluteFill,
            { zIndex: frontSlot === 0 ? 2 : 1, opacity: frontSlot === 0 ? 1 : 0 },
          ]}
          resizeMode={resizeMode}
          fadeDuration={0}
          onLoad={() => handleSlotLoad(0, slot0Url)}
          onError={handleSlotError}
        />
      )}
      {source1 && (
        <Image
          source={source1}
          style={[
            StyleSheet.absoluteFill,
            { zIndex: frontSlot === 1 ? 2 : 1, opacity: frontSlot === 1 ? 1 : 0 },
          ]}
          resizeMode={resizeMode}
          fadeDuration={0}
          onLoad={() => handleSlotLoad(1, slot1Url)}
          onError={handleSlotError}
        />
      )}
      {!hasLoaded && (
        <View style={styles.feedStatusOverlay}>
          {errorText ? (
            <>
              <MaterialCommunityIcons
                name="video-off-outline"
                size={24}
                color={COLORS.textMuted}
              />
              <Text style={styles.feedStatusText}>영상을 불러올 수 없습니다</Text>
              <Text style={styles.feedErrorDetail} numberOfLines={2}>
                {fallbackNote ? `${fallbackNote} · ${errorText}` : errorText}
              </Text>
              {onRetry && (
                <Pressable
                  onPress={onRetry}
                  style={({ pressed }) => [styles.feedRetryBtn, pressed && styles.pressed]}
                >
                  <MaterialCommunityIcons name="refresh" size={14} color={COLORS.textPrimary} />
                  <Text style={styles.feedRetryText}>다시 연결</Text>
                </Pressable>
              )}
            </>
          ) : (
            <>
              <ActivityIndicator size="small" color={COLORS.textSecondary} />
              <Text style={styles.feedStatusText}>영상 불러오는 중…</Text>
            </>
          )}
        </View>
      )}
    </View>
  );
};

interface DetailPaneProps {
  onBack?: () => void;
  initialMediaPath?: string | null;
  onClearInitialMedia?: () => void;
}

export const SecurityDetailPane: React.FC<DetailPaneProps> = ({
  onBack,
  initialMediaPath,
  onClearInitialMedia,
}) => {
  const {
    getEntityByKey,
    resolveEntity,
    features,
    settings,
    status,
    toggleEntity,
    fetchCctvMedia,
    fetchCameraStreamUrl,
    makeMediaSource,
  } = useCampink();
  const isDemo = settings.demoMode || !settings.token.trim();
  const cameraLiveId = resolveEntity('cameraLive');
  const cameraPowerId = resolveEntity('cameraPower');
  const guardModeId = resolveEntity('cctvGuardMode');
  const thumbnailUrlOf = (item: CctvMediaItem): string | undefined =>
    item.thumbnailUrl || (!item.isVideo ? item.url : undefined);
  const [tick, setTick] = useState(() => Date.now());
  const [liveFullscreen, setLiveFullscreen] = useState(false);
  const [mediaList, setMediaList] = useState<CctvMediaItem[]>([]);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [mediaFilter, setMediaFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [activeMedia, setActiveMedia] = useState<CctvMediaItem | null>(null);
  const swipeStartX = useRef<number | null>(null);

  const activeMediaIndex = activeMedia
    ? mediaList.findIndex((m) => m.id === activeMedia.id)
    : -1;

  const goRelativeMedia = (delta: -1 | 1) => {
    if (activeMediaIndex < 0) return;
    const nextIdx = activeMediaIndex + delta;
    if (nextIdx >= 0 && nextIdx < mediaList.length) {
      setActiveMedia(mediaList[nextIdx]);
    }
  };

  const pendingFrameSinceRef = useRef<number | null>(null);
  const handleFrameComplete = useCallback(() => {
    pendingFrameSinceRef.current = null;
  }, []);

  const loadMedia = useCallback(async () => {
    const items = await fetchCctvMedia();
    setMediaList(items);
  }, [fetchCctvMedia]);

  useEffect(() => {
    if (!features.cctv) return;
    loadMedia();
  }, [features.cctv, loadMedia, status]);

  // Open lightbox directly when launched via HA push deep-link (daeguri://security?media=/local/cctv/...)
  useEffect(() => {
    if (!initialMediaPath) return;
    const isFullUrl = /^https?:\/\//i.test(initialMediaPath);
    const resolvedUrl = isFullUrl
      ? initialMediaPath
      : `${normalizeBaseUrl(settings.haUrl)}${initialMediaPath.startsWith('/') ? '' : '/'}${initialMediaPath}`;
    const isVideo = /\.(mp4|mov)(\?|$)/i.test(resolvedUrl);
    const filename = initialMediaPath.split('/').pop() || 'CCTV 스냅샷';

    setActiveMedia({
      id: `deeplink_${Date.now()}`,
      title: filename,
      url: resolvedUrl,
      isVideo,
      timestampLabel: '푸시 알림 스냅샷',
    });
    onClearInitialMedia?.();
  }, [initialMediaPath, onClearInitialMedia, settings.haUrl]);

  const cameraEntity = features.cctv ? getEntityByKey('cameraLive') : undefined;
  const cameraOn = features.cctv && getEntityByKey('cameraPower')?.state !== 'off';
  const guardOn = features.cctv && getEntityByKey('cctvGuardMode')?.state === 'on';
  const outriggerExtended =
    features.zigbeeSensors.outrigger && getEntityByKey('doorContact')?.state === 'on';
  const coAlarm = features.zigbeeSensors.co && getEntityByKey('coAlarm')?.state === 'on';
  const coPpm = toInt(getEntityByKey('coPpm')?.state, 0);

  const [hlsUrl, setHlsUrl] = useState<string | null>(null);
  const [hlsError, setHlsError] = useState<string | null>(null);
  const [hlsLoading, setHlsLoading] = useState(false);
  const [streamAttempt, setStreamAttempt] = useState(0);

  // Request HA's native HLS live stream (matching HA's picture-entity live view).
  useEffect(() => {
    if (!cameraOn || isDemo || status !== 'connected') {
      setHlsUrl(null);
      setHlsError(null);
      setHlsLoading(false);
      return;
    }
    let cancelled = false;
    setHlsLoading(true);
    setHlsError(null);
    fetchCameraStreamUrl(cameraLiveId)
      .then((url) => {
        if (cancelled) return;
        setHlsLoading(false);
        if (url) {
          setHlsUrl(url);
        } else {
          setHlsUrl(null);
          setHlsError('HA HLS 스트림 없음');
        }
      })
      .catch(() => {
        if (cancelled) return;
        setHlsLoading(false);
        setHlsUrl(null);
        setHlsError('HA 스트림 요청 실패');
      });
    return () => {
      cancelled = true;
    };
  }, [cameraLiveId, cameraOn, isDemo, status, fetchCameraStreamUrl, streamAttempt]);

  const useHlsStream = Boolean(cameraOn && !isDemo && hlsUrl && !hlsError);
  const hlsSource = useMemo(
    () => (hlsUrl ? makeMediaSource(hlsUrl) : null),
    [hlsUrl, makeMediaSource]
  );

  const handleHlsError = useCallback((reason: string) => {
    setHlsError(reason);
    setHlsUrl(null);
  }, []);

  const handleRetryFeed = useCallback(() => {
    pendingFrameSinceRef.current = null;
    setTick(Date.now());
    setStreamAttempt((n) => n + 1);
  }, []);

  // Fallback snapshot polling runs only when HLS is unavailable or failed.
  useEffect(() => {
    if (!cameraOn || isDemo || useHlsStream || hlsLoading) {
      pendingFrameSinceRef.current = null;
      return;
    }
    const intervalMs = liveFullscreen ? 1500 : 3000;
    const id = setInterval(() => {
      const now = Date.now();
      if (pendingFrameSinceRef.current !== null && now - pendingFrameSinceRef.current < 8000) {
        return;
      }
      pendingFrameSinceRef.current = now;
      setTick(now);
    }, intervalMs);
    return () => clearInterval(id);
  }, [cameraOn, isDemo, liveFullscreen, useHlsStream, hlsLoading]);

  const entityPic = cameraEntity?.attributes?.entity_picture as string | undefined;
  const liveCameraUrl =
    features.cctv && cameraOn && !isDemo && cameraLiveId
      ? buildCameraProxyUrl(settings.haUrl, cameraLiveId, entityPic, tick)
      : null;

  const nowStr = new Date().toLocaleTimeString('ko-KR', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View style={styles.container}>
      {/* Hero */}
      <View style={styles.heroBlock}>
        <View style={styles.heroTopRow}>
          {onBack ? (
            <Pressable
              onPress={onBack}
              style={({ pressed }) => [styles.backTitleBtn, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons name="chevron-left" size={22} color={COLORS.textPrimary} />
              <Text style={styles.backTitleText}>보안 · 안전</Text>
            </Pressable>
          ) : (
            <Text style={styles.kicker}>보안 · 안전</Text>
          )}
        </View>
        <Text style={[styles.heroTitle, (coAlarm || outriggerExtended) && { color: COLORS.danger }]}>
          {coAlarm
            ? 'CO 경보 감지'
            : outriggerExtended
            ? '아웃트리거 펼쳐짐'
            : !cameraOn
            ? '카메라 꺼짐'
            : guardOn
            ? '방범 모드 활성'
            : '모니터링 대기'}
        </Text>
      </View>

      {/* CCTV Live, Fullscreen Trigger, Power & Guard Controls */}
      {features.cctv && (
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <View style={styles.titleGroup}>
            <MaterialCommunityIcons
              name="cctv"
              size={18}
              color={!cameraOn ? COLORS.textMuted : guardOn ? COLORS.ok : COLORS.textSecondary}
            />
            <Text style={styles.sectionTitle}>CCTV 실시간</Text>
          </View>
          <Text style={styles.camTime}>{cameraOn ? nowStr : 'OFF'}</Text>
        </View>

        <Pressable
          onPress={() => {
            if (cameraOn) setLiveFullscreen(true);
          }}
          style={styles.feedFrame}
        >
          {!cameraOn ? (
            <View style={styles.camOffPlaceholder}>
              <MaterialCommunityIcons name="video-off-outline" size={32} color={COLORS.textMuted} />
              <Text style={styles.camOffText}>카메라 꺼짐 (프라이버시 모드)</Text>
            </View>
          ) : useHlsStream && hlsSource ? (
            !liveFullscreen ? (
              <LiveHlsStreamPlayer
                key={hlsSource.uri}
                uri={hlsSource.uri}
                headers={hlsSource.headers}
                style={styles.feedImage}
                contentFit="cover"
                onError={handleHlsError}
              />
            ) : (
              <View style={styles.feedImage} />
            )
          ) : cameraOn && !isDemo && hlsLoading ? (
            <View style={styles.feedStatusOverlay}>
              <ActivityIndicator size="small" color={COLORS.textSecondary} />
              <Text style={styles.feedStatusText}>라이브 스트림 연결 중…</Text>
            </View>
          ) : liveCameraUrl ? (
            <LiveCameraFeed
              url={liveCameraUrl}
              makeMediaSource={makeMediaSource}
              style={styles.feedImage}
              resizeMode="cover"
              paused={liveFullscreen}
              onFrameComplete={handleFrameComplete}
              onRetry={handleRetryFeed}
              fallbackNote={hlsError}
            />
          ) : (
            <Image
              source={DEMO_CAM_BG}
              style={[styles.feedImage, styles.demoFeedTint]}
              resizeMode="cover"
            />
          )}

          {cameraOn && (
            <>
              <LinearGradient
                colors={['rgba(22,23,24,0.65)', 'transparent', 'rgba(22,23,24,0.82)']}
                locations={[0, 0.45, 1]}
                style={StyleSheet.absoluteFill}
                pointerEvents="none"
              />

              <View style={styles.liveTag}>
                <View style={[styles.dot, { backgroundColor: COLORS.danger }]} />
                <Text style={styles.liveTagText}>
                  {useHlsStream ? 'LIVE · HLS' : liveCameraUrl ? 'LIVE' : 'DEMO FEED'}
                </Text>
              </View>

              <Pressable
                onPress={() => setLiveFullscreen(true)}
                accessibilityLabel="CCTV 전체화면"
                style={({ pressed }) => [styles.fullscreenBtn, pressed && styles.pressed]}
              >
                <MaterialCommunityIcons name="fullscreen" size={18} color={COLORS.textPrimary} />
              </Pressable>
            </>
          )}
        </Pressable>

        {/* Camera Power + Guard Mode controls */}
        <View style={styles.controlRow}>
          <Pressable
            onPress={() => cameraPowerId && toggleEntity(cameraPowerId, 'switch')}
            style={({ pressed }) => [
              styles.controlBtn,
              cameraOn && { backgroundColor: COLORS.activeSoft, borderColor: COLORS.activeBorder },
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name={cameraOn ? 'video-outline' : 'video-off-outline'}
              size={17}
              color={cameraOn ? COLORS.active : COLORS.textSecondary}
            />
            <Text style={[styles.actionText, cameraOn && { color: COLORS.active }]}>
              {cameraOn ? '카메라 끄기' : '카메라 켜기'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => guardModeId && toggleEntity(guardModeId, 'input_boolean')}
            style={({ pressed }) => [
              styles.controlBtn,
              guardOn && { backgroundColor: COLORS.okSoft, borderColor: COLORS.okBorder },
              pressed && styles.pressed,
            ]}
          >
            <MaterialCommunityIcons
              name={guardOn ? 'shield-check' : 'shield-off-outline'}
              size={17}
              color={guardOn ? COLORS.ok : COLORS.textSecondary}
            />
            <Text style={[styles.actionText, guardOn && { color: COLORS.ok }]}>
              {guardOn ? '방범 해제' : '방범 켜기'}
            </Text>
          </Pressable>
        </View>
      </View>
      )}

      {/* Recent CCTV Snapshots & Clips: 2x2 preview + Full Vertical Gallery Modal */}
      {features.cctv && (
      <View style={styles.surface}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>최근 감지 기록</Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={loadMedia}
              style={({ pressed }) => [styles.iconMiniBtn, pressed && styles.pressed]}
              accessibilityLabel="새로고침"
            >
              <MaterialCommunityIcons name="refresh" size={14} color={COLORS.textSecondary} />
            </Pressable>
            {mediaList.length > 0 && (
              <Pressable
                onPress={() => {
                  setMediaFilter('all');
                  setGalleryOpen(true);
                }}
                style={({ pressed }) => [styles.refreshPill, pressed && styles.pressed]}
              >
                <Text style={styles.refreshText}>전체 보기 ({mediaList.length})</Text>
                <MaterialCommunityIcons name="chevron-right" size={14} color={COLORS.textSecondary} />
              </Pressable>
            )}
          </View>
        </View>

        {mediaList.length === 0 ? (
          <Text style={styles.emptyText}>저장된 CCTV 스냅샷·클립이 없습니다.</Text>
        ) : (
          <View style={styles.previewGrid}>
            {mediaList.slice(0, 4).map((item) => (
              <Pressable
                key={item.id}
                onPress={() => setActiveMedia(item)}
                feedback="subtle"
                style={({ pressed }) => [styles.gridCard, pressed && styles.pressed]}
              >
                <View style={styles.gridThumbFrame}>
                  {thumbnailUrlOf(item) ? (
                    <Image
                      source={makeMediaSource(thumbnailUrlOf(item)!)}
                      style={styles.thumbImg}
                      resizeMode="cover"
                    />
                  ) : isDemo ? (
                    <Image
                      source={DEMO_CAM_BG}
                      style={[styles.thumbImg, styles.demoFeedTint]}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.thumbImg, styles.thumbPlaceholder]}>
                      <MaterialCommunityIcons
                        name={item.isVideo ? 'filmstrip-box-multiple' : 'image-off-outline'}
                        size={20}
                        color={COLORS.textMuted}
                      />
                    </View>
                  )}
                  {item.isVideo && (
                    <View style={styles.playOverlay}>
                      <MaterialCommunityIcons name="play-circle" size={26} color={COLORS.textPrimary} />
                    </View>
                  )}
                </View>
                <Text style={styles.thumbLabel} numberOfLines={1}>
                  {item.timestampLabel}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      )}

      {/* Safety Telemetry */}
      {(features.zigbeeSensors.co || features.zigbeeSensors.outrigger) && (
      <View style={styles.surface}>
        <Text style={styles.sectionTitle}>차량 안전 센서</Text>

        <View style={styles.infoList}>
          {features.zigbeeSensors.co && (
            <View style={features.zigbeeSensors.outrigger ? styles.infoRow : styles.infoRowLast}>
              <Text style={styles.infoKey}>일산화탄소 (CO)</Text>
              <Text
                style={[styles.infoVal, { color: coAlarm || coPpm >= 30 ? COLORS.danger : COLORS.ok }]}
              >
                {coPpm} ppm · {coAlarm ? '경보' : '정상'}
              </Text>
            </View>
          )}
          {features.zigbeeSensors.outrigger && (
            <View style={styles.infoRowLast}>
              <Text style={styles.infoKey}>아웃트리거</Text>
              <Text style={[styles.infoVal, { color: outriggerExtended ? COLORS.danger : COLORS.ok }]}>
                {outriggerExtended ? '펼쳐짐 · 출발 전 확인' : '접힘'}
              </Text>
            </View>
          )}
        </View>
      </View>
      )}


      {/* Full-Screen Live CCTV Modal */}
      <Modal
        visible={liveFullscreen}
        transparent={false}
        animationType="fade"
        onRequestClose={() => setLiveFullscreen(false)}
      >
        <View style={styles.fullLiveRoot}>
          <View style={styles.fullLiveTopBar}>
            <View style={styles.liveTagInline}>
              <View style={[styles.dot, { backgroundColor: COLORS.danger }]} />
              <Text style={styles.liveTagText}>
                {useHlsStream ? 'CCTV LIVE · HLS' : liveCameraUrl ? 'CCTV LIVE' : 'DEMO FEED'} · {nowStr}
              </Text>
            </View>
            <Pressable
              onPress={() => setLiveFullscreen(false)}
              style={({ pressed }) => [styles.fullCloseBtn, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons name="close" size={20} color={COLORS.textPrimary} />
            </Pressable>
          </View>

          <View style={styles.fullLiveStage}>
            {!cameraOn ? (
              <View style={styles.camOffPlaceholder}>
                <MaterialCommunityIcons name="video-off-outline" size={32} color={COLORS.textMuted} />
                <Text style={styles.camOffText}>카메라 꺼짐 (프라이버시 모드)</Text>
              </View>
            ) : useHlsStream && hlsSource ? (
              <LiveHlsStreamPlayer
                key={`full_${hlsSource.uri}`}
                uri={hlsSource.uri}
                headers={hlsSource.headers}
                style={styles.fullLiveImage}
                contentFit="contain"
                nativeControls
                onError={handleHlsError}
              />
            ) : cameraOn && !isDemo && hlsLoading ? (
              <View style={styles.feedStatusOverlay}>
                <ActivityIndicator size="small" color={COLORS.textSecondary} />
                <Text style={styles.feedStatusText}>라이브 스트림 연결 중…</Text>
              </View>
            ) : liveCameraUrl ? (
              <LiveCameraFeed
                url={liveCameraUrl}
                makeMediaSource={makeMediaSource}
                style={styles.fullLiveImage}
                resizeMode="contain"
                onFrameComplete={handleFrameComplete}
                onRetry={handleRetryFeed}
                fallbackNote={hlsError}
              />
            ) : (
              <Image
                source={DEMO_CAM_BG}
                style={styles.fullLiveImage}
                resizeMode="contain"
              />
            )}
          </View>

          <View style={styles.fullLiveBottomBar}>
            <Pressable
              onPress={() => cameraPowerId && toggleEntity(cameraPowerId, 'switch')}
              style={({ pressed }) => [
                styles.fullControlPill,
                cameraOn && { backgroundColor: COLORS.activeSoft },
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={cameraOn ? 'video-outline' : 'video-off-outline'}
                size={16}
                color={cameraOn ? COLORS.active : COLORS.textSecondary}
              />
              <Text style={[styles.actionText, cameraOn && { color: COLORS.active }]}>
                {cameraOn ? '카메라 끄기' : '카메라 켜기'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => guardModeId && toggleEntity(guardModeId, 'input_boolean')}
              style={({ pressed }) => [
                styles.fullControlPill,
                guardOn && { backgroundColor: COLORS.okSoft },
                pressed && styles.pressed,
              ]}
            >
              <MaterialCommunityIcons
                name={guardOn ? 'shield-check' : 'shield-off-outline'}
                size={16}
                color={guardOn ? COLORS.ok : COLORS.textSecondary}
              />
              <Text style={[styles.actionText, guardOn && { color: COLORS.ok }]}>
                {guardOn ? '방범 해제' : '방범 켜기'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Full Vertical 2-Column Gallery Modal (All 30 items + Filter) */}
      <Modal
        visible={galleryOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setGalleryOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setGalleryOpen(false)} />
          <View style={styles.gallerySheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>CCTV 감지 기록 ({mediaList.length})</Text>
              <Pressable onPress={() => setGalleryOpen(false)} style={styles.closeBtn}>
                <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.filterTrack}>
              {(
                [
                  { key: 'all', label: '전체' },
                  { key: 'photo', label: '사진' },
                  { key: 'video', label: '영상' },
                ] as const
              ).map((f) => {
                const active = mediaFilter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    onPress={() => setMediaFilter(f.key)}
                    style={[styles.filterBtn, active && styles.filterBtnActive]}
                  >
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView
              style={styles.galleryScroll}
              contentContainerStyle={styles.previewGrid}
              showsVerticalScrollIndicator={false}
            >
              {mediaList
                .filter((item) =>
                  mediaFilter === 'photo'
                    ? !item.isVideo
                    : mediaFilter === 'video'
                    ? item.isVideo
                    : true
                )
                .map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => {
                      setGalleryOpen(false);
                      setActiveMedia(item);
                    }}
                    feedback="subtle"
                    style={({ pressed }) => [styles.gridCard, pressed && styles.pressed]}
                  >
                    <View style={styles.gridThumbFrame}>
                      {thumbnailUrlOf(item) ? (
                        <Image
                          source={makeMediaSource(thumbnailUrlOf(item)!)}
                          style={styles.thumbImg}
                          resizeMode="cover"
                        />
                      ) : isDemo ? (
                        <Image
                          source={DEMO_CAM_BG}
                          style={[styles.thumbImg, styles.demoFeedTint]}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={[styles.thumbImg, styles.thumbPlaceholder]}>
                          <MaterialCommunityIcons
                            name={item.isVideo ? 'filmstrip-box-multiple' : 'image-off-outline'}
                            size={20}
                            color={COLORS.textMuted}
                          />
                        </View>
                      )}
                      {item.isVideo && (
                        <View style={styles.playOverlay}>
                          <MaterialCommunityIcons
                            name="play-circle"
                            size={26}
                            color={COLORS.textPrimary}
                          />
                        </View>
                      )}
                    </View>
                    <Text style={styles.thumbLabel} numberOfLines={1}>
                      {item.timestampLabel}
                    </Text>
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Full-Screen Snapshot / In-App Video Lightbox with Swipe & Prev/Next */}
      <Modal
        visible={Boolean(activeMedia)}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveMedia(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setActiveMedia(null)} />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {activeMedia?.timestampLabel || 'CCTV 기록'}
                </Text>
                <Text style={styles.modalSub} numberOfLines={1}>
                  {activeMedia?.title}
                </Text>
              </View>
              <Pressable onPress={() => setActiveMedia(null)} style={styles.closeBtn}>
                <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            <View
              style={styles.modalMediaBox}
              onTouchStart={(e) => {
                swipeStartX.current = e.nativeEvent.pageX;
              }}
              onTouchEnd={(e) => {
                if (swipeStartX.current === null) return;
                const dx = e.nativeEvent.pageX - swipeStartX.current;
                swipeStartX.current = null;
                if (dx > 40) goRelativeMedia(-1);
                else if (dx < -40) goRelativeMedia(1);
              }}
            >
              {activeMedia?.isVideo && activeMedia.url ? (
                <InlineVideoPlayer
                  key={`${activeMedia.url}|${settings.cfAccessClientId}|${settings.token ? 't' : ''}`}
                  {...makeMediaSource(activeMedia.url)}
                />
              ) : activeMedia?.url && !activeMedia.isVideo ? (
                <Image
                  source={makeMediaSource(activeMedia.url)}
                  style={styles.modalImage}
                  resizeMode="contain"
                />
              ) : (
                <>
                  <Image
                    source={DEMO_CAM_BG}
                    style={[styles.modalImage, styles.demoFeedTint]}
                    resizeMode="cover"
                  />
                  {activeMedia?.isVideo && (
                    <View style={styles.modalVideoOverlay}>
                      <View style={styles.demoVideoBadge}>
                        <MaterialCommunityIcons name="play-circle-outline" size={20} color={COLORS.textPrimary} />
                        <Text style={styles.playBtnText}>실연동 시 앱 내에서 바로 재생됩니다</Text>
                      </View>
                    </View>
                  )}
                </>
              )}
            </View>

            {/* Prev / Counter / Next navigation bar */}
            {activeMediaIndex >= 0 && mediaList.length > 1 && (
              <View style={styles.lightboxNavRow}>
                <Pressable
                  onPress={() => goRelativeMedia(-1)}
                  disabled={activeMediaIndex === 0}
                  style={({ pressed }) => [
                    styles.navBtn,
                    activeMediaIndex === 0 && styles.navBtnDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <MaterialCommunityIcons name="chevron-left" size={18} color={COLORS.textPrimary} />
                  <Text style={styles.navBtnText}>이전</Text>
                </Pressable>

                <Text style={styles.navCounter}>
                  {activeMediaIndex + 1} / {mediaList.length}
                </Text>

                <Pressable
                  onPress={() => goRelativeMedia(1)}
                  disabled={activeMediaIndex === mediaList.length - 1}
                  style={({ pressed }) => [
                    styles.navBtn,
                    activeMediaIndex === mediaList.length - 1 && styles.navBtnDisabled,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.navBtnText}>다음</Text>
                  <MaterialCommunityIcons name="chevron-right" size={18} color={COLORS.textPrimary} />
                </Pressable>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: SPACING.lg,
  },
  heroBlock: {
    paddingHorizontal: SPACING.xs,
    gap: 2,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 28,
  },
  kicker: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  backTitleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginLeft: -6,
    paddingVertical: 2,
    paddingRight: 8,
  },
  backTitleText: {
    color: COLORS.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  heroTitle: {
    color: COLORS.textPrimary,
    fontSize: 30,
    lineHeight: 54,
    height: 54,
    fontWeight: '300',
    letterSpacing: -0.5,
  },
  surface: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  camTime: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  feedFrame: {
    position: 'relative',
    width: '100%',
    height: 186,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: COLORS.bg,
  },
  feedImage: {
    width: '100%',
    height: '100%',
  },
  demoFeedTint: {
    opacity: 0.72,
  },
  camOffPlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.bg,
  },
  camOffText: {
    color: COLORS.textMuted,
    fontSize: 12,
  },
  feedStatusOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 3,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: SPACING.lg,
    backgroundColor: COLORS.bg,
  },
  feedStatusText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
  feedErrorDetail: {
    color: COLORS.textMuted,
    fontSize: 11,
    textAlign: 'center',
  },
  feedRetryBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  feedRetryText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  liveTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.scrimGlass,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  fullscreenBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.scrimGlass,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  liveTagText: {
    color: COLORS.textPrimary,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  controlRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  controlBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
  },
  actionText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconMiniBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  refreshText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '600',
  },
  emptyText: {
    color: COLORS.textMuted,
    fontSize: 12,
    paddingVertical: 8,
  },
  previewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  gridCard: {
    width: '48.2%',
    flexGrow: 1,
    gap: 5,
  },
  gridThumbFrame: {
    width: '100%',
    aspectRatio: 16 / 10,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: COLORS.bg,
    position: 'relative',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  thumbPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceElevated,
  },
  playOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  infoList: {
    marginTop: 2,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  infoRowLast: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
  },
  infoKey: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  infoVal: {
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  departureStatusPill: {
    fontSize: 11,
    fontWeight: '600',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    overflow: 'hidden',
  },
  departureBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    marginTop: 4,
  },
  departureBtnActive: {
    backgroundColor: COLORS.activeSoft,
    borderColor: COLORS.activeBorder,
  },
  fullLiveRoot: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'space-between',
    paddingVertical: SPACING.xl,
    paddingHorizontal: SPACING.lg,
  },
  fullLiveTopBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: SPACING.md,
  },
  liveTagInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(28, 29, 31, 0.85)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  fullCloseBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(28, 29, 31, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullLiveStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: SPACING.md,
  },
  fullLiveImage: {
    width: '100%',
    height: '100%',
  },
  fullLiveBottomBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: SPACING.md,
    paddingBottom: SPACING.sm,
  },
  fullControlPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: RADIUS.pill,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  gallerySheet: {
    width: '100%',
    maxWidth: 500,
    maxHeight: '84%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  filterTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  filterBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.sm + 2,
    alignItems: 'center',
  },
  filterBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  filterText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  filterTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  galleryScroll: {
    maxHeight: 460,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  modalTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  modalSub: {
    color: COLORS.textMuted,
    fontSize: 11,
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
  modalMediaBox: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: RADIUS.md,
    overflow: 'hidden',
    backgroundColor: COLORS.bg,
    position: 'relative',
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalVideoOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoVideoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.scrimGlass,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
  },
  playBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  lightboxNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.surfaceElevated,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  navBtnDisabled: {
    opacity: 0.3,
  },
  navBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  navCounter: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  pressed: {
    opacity: 0.72,
  },
});
