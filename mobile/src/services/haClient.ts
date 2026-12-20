import { Platform } from 'react-native';
import { CfAccessCredentials, EntityMap, HaEntityState } from '../types/ha';

export function buildCfAccessHeaders(cfAccess?: CfAccessCredentials): Record<string, string> {
  const clientId = cfAccess?.cfAccessClientId?.trim() ?? '';
  const clientSecret = cfAccess?.cfAccessClientSecret?.trim() ?? '';
  if (!clientId || !clientSecret) {
    return {};
  }
  return {
    'CF-Access-Client-Id': clientId,
    'CF-Access-Client-Secret': clientSecret,
  };
}

export function buildHaMediaHeaders(
  cfAccess?: CfAccessCredentials,
  token?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    ...buildCfAccessHeaders(cfAccess),
  };
  const trimmedToken = token?.trim() ?? '';
  if (trimmedToken) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  }
  return headers;
}

export function buildHaMediaSource(
  uri: string,
  cfAccess?: CfAccessCredentials,
  token?: string,
  haUrl?: string
): { uri: string; headers?: Record<string, string> } {
  if (haUrl) {
    try {
      const targetOrigin = new URL(uri).origin;
      const haOrigin = new URL(normalizeBaseUrl(haUrl)).origin;
      if (targetOrigin !== haOrigin) {
        return { uri };
      }
    } catch {
      // Relative or non-standard URL: still attach headers
    }
  }
  const headers = buildHaMediaHeaders(cfAccess, token);
  return Object.keys(headers).length > 0 ? { uri, headers } : { uri };
}

type ReactNativeWebSocketConstructor = new (
  url: string,
  protocols?: string | string[] | null,
  options?: { headers?: Record<string, string> }
) => WebSocket;

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function buildWsUrl(haUrl: string): string {
  const base = normalizeBaseUrl(haUrl);
  if (base.startsWith('https://')) {
    return `${base.replace(/^https:\/\//, 'wss://')}/api/websocket`;
  }
  if (base.startsWith('http://')) {
    return `${base.replace(/^http:\/\//, 'ws://')}/api/websocket`;
  }
  return `ws://${base}/api/websocket`;
}

export function buildCameraProxyUrl(
  haUrl: string,
  entityId: string,
  entityPicture?: string,
  cacheBust?: number
): string | null {
  const base = normalizeBaseUrl(haUrl);
  if (!base) return null;
  if (entityPicture && entityPicture.startsWith('/')) {
    const sep = entityPicture.includes('?') ? '&' : '?';
    return `${base}${entityPicture}${cacheBust ? `${sep}_ts=${cacheBust}` : ''}`;
  }
  return `${base}/api/camera_proxy/${entityId}${cacheBust ? `?_ts=${cacheBust}` : ''}`;
}

export interface HistoryPoint {
  ts: number;
  label: string;
  fullLabel?: string;
  value: number;
}

export function formatHistoryAxisLabel(ts: number, hours: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (hours <= 24) {
    return `${hh}:${mm}`;
  }
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}시`;
}

export function formatHistoryFullLabel(ts: number): string {
  const d = new Date(ts);
  const now = new Date();
  const isToday =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  if (isToday) {
    return `오늘 ${hh}:${mm}`;
  }
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

function buildHaApiHeaders(token: string, cfAccess?: CfAccessCredentials): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    ...buildCfAccessHeaders(cfAccess),
  };
}

function webCredentialsOption(): Pick<RequestInit, 'credentials'> {
  return Platform.OS === 'web' ? { credentials: 'include' } : {};
}

export async function fetchHaStates(
  haUrl: string,
  token: string,
  cfAccess?: CfAccessCredentials
): Promise<EntityMap> {
  const base = normalizeBaseUrl(haUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(`${base}/api/states`, {
      headers: buildHaApiHeaders(token, cfAccess),
      signal: controller.signal,
      ...webCredentialsOption(),
    });
    if (!res.ok) {
      throw new Error(`HA States ${res.status}`);
    }
    const data = (await res.json()) as HaEntityState[];
    const map: EntityMap = {};
    if (Array.isArray(data)) {
      for (const item of data) {
        if (item && item.entity_id) {
          map[item.entity_id] = item;
        }
      }
    }
    return map;
  } finally {
    clearTimeout(timeout);
  }
}

export async function fetchHaEntityHistory(
  haUrl: string,
  token: string,
  entityId: string,
  hours = 24,
  cfAccess?: CfAccessCredentials,
  maxPoints = 96
): Promise<HistoryPoint[]> {
  const base = normalizeBaseUrl(haUrl);
  const startIso = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const url = `${base}/api/history/period/${encodeURIComponent(startIso)}?filter_entity_id=${encodeURIComponent(entityId)}&minimal_response&no_attributes`;
  const res = await fetch(url, {
    headers: buildHaApiHeaders(token, cfAccess),
    ...webCredentialsOption(),
  });
  if (!res.ok) {
    throw new Error(`HA History ${res.status}`);
  }
  const data = (await res.json()) as { state: string; last_changed?: string; last_updated?: string }[][];
  const rawList = Array.isArray(data) && Array.isArray(data[0]) ? data[0] : [];

  const numeric = rawList
    .map((item) => {
      const v = parseFloat(item.state);
      const t = new Date(item.last_changed || item.last_updated || '').getTime();
      if (!Number.isFinite(v) || !Number.isFinite(t)) return null;
      return { ts: t, value: Math.round(v * 100) / 100 };
    })
    .filter((x): x is { ts: number; value: number } => x !== null)
    .sort((a, b) => a.ts - b.ts);

  if (numeric.length === 0) return [];

  // Preserve spikes & valleys via min/max bucket downsampling when point count exceeds maxPoints
  let selected: { ts: number; value: number }[];
  if (numeric.length <= maxPoints) {
    selected = numeric;
  } else {
    selected = [numeric[0]];
    const inner = numeric.slice(1, -1);
    const bucketCount = Math.max(1, Math.floor((maxPoints - 2) / 2));
    const bucketSize = inner.length / bucketCount;
    for (let b = 0; b < bucketCount; b++) {
      const start = Math.floor(b * bucketSize);
      const end = Math.min(inner.length, Math.floor((b + 1) * bucketSize));
      if (start >= end) continue;
      let minItem = inner[start];
      let maxItem = inner[start];
      for (let i = start + 1; i < end; i++) {
        if (inner[i].value < minItem.value) minItem = inner[i];
        if (inner[i].value > maxItem.value) maxItem = inner[i];
      }
      if (minItem === maxItem) {
        selected.push(minItem);
      } else if (minItem.ts <= maxItem.ts) {
        selected.push(minItem, maxItem);
      } else {
        selected.push(maxItem, minItem);
      }
    }
    selected.push(numeric[numeric.length - 1]);
  }

  return selected.map((item) => ({
    ts: item.ts,
    label: formatHistoryAxisLabel(item.ts, hours),
    fullLabel: formatHistoryFullLabel(item.ts),
    value: item.value,
  }));
}

export async function callHaService(
  haUrl: string,
  token: string,
  domain: string,
  service: string,
  serviceData: Record<string, unknown>,
  cfAccess?: CfAccessCredentials
): Promise<void> {
  const base = normalizeBaseUrl(haUrl);
  const res = await fetch(`${base}/api/services/${domain}/${service}`, {
    method: 'POST',
    headers: buildHaApiHeaders(token, cfAccess),
    body: JSON.stringify(serviceData),
    ...webCredentialsOption(),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`HA REST ${res.status}: ${text || res.statusText}`);
  }
}

interface HaWsCallbacks {
  onConnected: () => void;
  onStates: (states: EntityMap) => void;
  onStateChanged: (entity: HaEntityState) => void;
  onError: (message: string) => void;
  onDisconnected: () => void;
}

export interface CctvMediaItem {
  id: string;
  title: string;
  url: string;
  isVideo: boolean;
  timestampLabel: string;
  /** Matching still snapshot for video items (same stem or closest timestamp). */
  thumbnailUrl?: string;
}

const MEDIA_EXT_RE = /\.(jpg|jpeg|png|mp4|mov)$/i;

function mediaStem(filename: string): string {
  return filename.replace(MEDIA_EXT_RE, '').toLowerCase();
}

function mediaTimestampMs(filename: string): number | null {
  const match = filename.match(
    /(\d{4})-(\d{2})-(\d{2})[_-](\d{2})(\d{2})(\d{2})/
  );
  if (!match) return null;
  return Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6])
  );
}

interface PendingRequest {
  resolve: (result: unknown) => void;
  reject: (err: Error) => void;
}

export class HaWebSocketClient {
  private ws: WebSocket | null = null;
  private msgId = 1;
  private getStatesId: number | null = null;
  private pending = new Map<number, PendingRequest>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private closedByUser = false;
  private attempt = 0;

  constructor(
    private haUrl: string,
    private token: string,
    private callbacks: HaWsCallbacks,
    private cfAccess?: CfAccessCredentials
  ) {}

  connect(): void {
    this.closedByUser = false;
    this.cleanupSocket();

    let wsUrl: string;
    try {
      wsUrl = buildWsUrl(this.haUrl);
    } catch {
      this.callbacks.onError('올바르지 않은 Home Assistant URL입니다.');
      return;
    }

    try {
      const cfHeaders = buildCfAccessHeaders(this.cfAccess);
      const hasCfHeaders = Object.keys(cfHeaders).length > 0;
      const ws =
        Platform.OS !== 'web' && hasCfHeaders
          ? new (WebSocket as unknown as ReactNativeWebSocketConstructor)(wsUrl, undefined, {
              headers: cfHeaders,
            })
          : new WebSocket(wsUrl);
      this.ws = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          this.handleMessage(msg);
        } catch {
          // Ignore malformed frames
        }
      };

      ws.onerror = () => {
        this.callbacks.onError('HA WebSocket 연결 실패 (URL·CORS·네트워크 확인)');
      };

      ws.onclose = () => {
        this.callbacks.onDisconnected();
        if (!this.closedByUser) {
          this.scheduleReconnect();
        }
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'WebSocket 초기화 오류';
      this.callbacks.onError(message);
      if (!this.closedByUser) {
        this.scheduleReconnect();
      }
    }
  }

  disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    for (const [, req] of this.pending) {
      req.reject(new Error('WebSocket disconnected'));
    }
    this.pending.clear();
    this.cleanupSocket();
  }

  request<T = unknown>(payload: Record<string, unknown>): Promise<T> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('HA WebSocket not connected'));
        return;
      }
      const id = this.msgId++;
      this.pending.set(id, {
        resolve: resolve as (r: unknown) => void,
        reject,
      });
      this.send({ ...payload, id });
    });
  }

  async fetchCameraStreamUrl(entityId: string): Promise<string | null> {
    const result = await this.request<{ url?: string }>({
      type: 'camera/stream',
      entity_id: entityId,
      format: 'hls',
    });
    const rawUrl = typeof result?.url === 'string' ? result.url.trim() : '';
    if (!rawUrl) return null;
    if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
    const base = normalizeBaseUrl(this.haUrl);
    return `${base}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  }

  async browseCctvMedia(): Promise<CctvMediaItem[]> {
    const base = normalizeBaseUrl(this.haUrl);
    const result = await this.request<{
      children?: { title?: string; media_content_id?: string; media_content_type?: string }[];
    }>({
      type: 'media_source/browse_media',
      media_content_id: 'media-source://media_source/cctv',
    });

    const children = Array.isArray(result?.children) ? result.children : [];
    const items: CctvMediaItem[] = [];

    for (const child of children) {
      const title = child.title || '';
      const lower = title.toLowerCase();
      const isVideo = lower.endsWith('.mp4') || lower.endsWith('.mov');
      const isImage = lower.endsWith('.jpg') || lower.endsWith('.jpeg') || lower.endsWith('.png');
      if (!isVideo && !isImage) continue;

      const filename = title.split('/').pop() || title;
      const prettyTime = filename
        .replace(/\.(jpg|jpeg|png|mp4|mov)$/i, '')
        .replace(/_/g, ' ')
        .slice(5);

      items.push({
        id: child.media_content_id || filename,
        title: filename,
        url: `${base}/local/cctv/${encodeURIComponent(filename)}`,
        isVideo,
        timestampLabel: prettyTime || filename,
      });
    }

    // Match each clip with the still snapshot captured at the same moment.
    // Prefer identical filename stems; otherwise use the same timestamp prefix
    // or the closest snapshot within 15 seconds (clip/snapshot start can differ).
    const images = items.filter((item) => !item.isVideo);
    const imageByStem = new Map<string, string>();
    const imageByTime = new Map<number, string>();
    const pairedImageUrls = new Set<string>();
    for (const image of images) {
      image.thumbnailUrl = image.url;
      imageByStem.set(mediaStem(image.title), image.url);
      const imageTime = mediaTimestampMs(image.title);
      if (imageTime !== null) imageByTime.set(imageTime, image.url);
    }
    for (const item of items) {
      if (!item.isVideo) continue;
      let thumbnail = imageByStem.get(mediaStem(item.title));
      if (!thumbnail) {
        const videoTime = mediaTimestampMs(item.title);
        if (videoTime !== null) {
          thumbnail = imageByTime.get(videoTime);
          if (!thumbnail) {
            let closestDelta = Infinity;
            for (const [imageTime, imageUrl] of imageByTime) {
              const delta = Math.abs(imageTime - videoTime);
              if (delta <= 15000 && delta < closestDelta) {
                closestDelta = delta;
                thumbnail = imageUrl;
              }
            }
          }
        }
      }
      item.thumbnailUrl = thumbnail;
      if (thumbnail) pairedImageUrls.add(thumbnail);
    }

    // A still that is already used as a clip thumbnail is not listed again;
    // only unpaired snapshots stay as standalone photo entries.
    const visibleItems = items.filter(
      (item) => item.isVideo || !pairedImageUrls.has(item.url)
    );

    // Newest first (filenames are YYYY-MM-DD_HHMMSS)
    return visibleItems.sort((a, b) => b.title.localeCompare(a.title)).slice(0, 30);
  }

  /** Request a fresh full state snapshot over the open WebSocket. */
  refreshStates(): void {
    this.closedByUser = false;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendGetStates();
      return;
    }
    this.reconnectNow();
  }

  /** Drop any pending backoff and reconnect immediately (used on app foreground). */
  reconnectNow(): void {
    this.closedByUser = false;
    this.attempt = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.connect();
  }

  private sendGetStates(): void {
    this.getStatesId = this.msgId++;
    this.send({ id: this.getStatesId, type: 'get_states' });
  }

  private cleanupSocket(): void {
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onerror = null;
      this.ws.onclose = null;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    const delayMs = Math.min(15000, 1500 * Math.pow(1.6, this.attempt));
    this.attempt += 1;
    this.reconnectTimer = setTimeout(() => {
      if (!this.closedByUser) {
        this.connect();
      }
    }, delayMs);
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private handleMessage(msg: Record<string, unknown>): void {
    const type = msg.type as string | undefined;

    if (type === 'auth_required') {
      this.send({ type: 'auth', access_token: this.token });
      return;
    }

    if (type === 'auth_invalid') {
      this.closedByUser = true;
      this.callbacks.onError('HA 액세스 토큰 인증에 실패했습니다.');
      this.cleanupSocket();
      return;
    }

    if (type === 'auth_ok') {
      this.attempt = 0;
      this.callbacks.onConnected();

      this.sendGetStates();

      const subId = this.msgId++;
      this.send({ id: subId, type: 'subscribe_events', event_type: 'state_changed' });
      return;
    }

    if (type === 'result') {
      const id = msg.id as number | undefined;
      if (id !== undefined && this.pending.has(id)) {
        const req = this.pending.get(id)!;
        this.pending.delete(id);
        if (msg.success) {
          req.resolve(msg.result);
        } else {
          const errObj = msg.error as { message?: string } | undefined;
          req.reject(new Error(errObj?.message || 'HA WS request failed'));
        }
        return;
      }

      if (msg.id === this.getStatesId && msg.success && Array.isArray(msg.result)) {
        const map: EntityMap = {};
        for (const item of msg.result as HaEntityState[]) {
          if (item && item.entity_id) {
            map[item.entity_id] = item;
          }
        }
        this.callbacks.onStates(map);
      }
      return;
    }

    if (type === 'event') {
      const event = msg.event as { data?: { new_state?: HaEntityState } } | undefined;
      const newState = event?.data?.new_state;
      if (newState && newState.entity_id) {
        this.callbacks.onStateChanged(newState);
      }
    }
  }
}
