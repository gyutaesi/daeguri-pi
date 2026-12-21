export interface CfAccessCredentials {
  cfAccessClientId?: string;
  cfAccessClientSecret?: string;
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function isValidHttpUrl(url: string): boolean {
  const trimmed = normalizeBaseUrl(url);
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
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

export function buildHaApiHeaders(
  token: string,
  cfAccess?: CfAccessCredentials
): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...buildCfAccessHeaders(cfAccess),
  };
  const trimmedToken = token.trim();
  if (trimmedToken) {
    headers.Authorization = `Bearer ${trimmedToken}`;
  }
  return headers;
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

export function resolveHaAssetUrl(haUrl: string, pathOrUrl: string): string {
  const trimmed = pathOrUrl.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const base = normalizeBaseUrl(haUrl);
  if (!base) return trimmed;
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

export function buildHaMediaSource(
  uri: string,
  cfAccess?: CfAccessCredentials,
  token?: string,
  haUrl?: string
): { uri: string; headers?: Record<string, string> } {
  const resolvedUri = haUrl && uri.trim().startsWith('/') ? resolveHaAssetUrl(haUrl, uri) : uri;
  if (haUrl) {
    try {
      const targetOrigin = new URL(resolvedUri).origin;
      const haOrigin = new URL(normalizeBaseUrl(haUrl)).origin;
      if (targetOrigin !== haOrigin) {
        return { uri: resolvedUri };
      }
    } catch {
      // Relative or non-standard URL: still attach headers
    }
  }
  const headers = buildHaMediaHeaders(cfAccess, token);
  return Object.keys(headers).length > 0 ? { uri: resolvedUri, headers } : { uri: resolvedUri };
}
