import {
  buildHaApiHeaders,
  CfAccessCredentials,
  isValidHttpUrl,
  normalizeBaseUrl,
} from './cfHeaders';
import { EntityOverrides, FeatureToggles, resolveEntityId } from '../types/profile';
import { getEnabledEntityCheckGroups } from '../utils/entityResolver';

export interface EntityCheckGroupResult {
  key: string;
  label: string;
  found: string[];
  missing: string[];
  status: 'ok' | 'warn' | 'missing';
}

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  haVersion?: string;
  entityCount?: number;
  cfAccessLikelyBlocked?: boolean;
  authFailed?: boolean;
  errorMessage?: string;
  groups: EntityCheckGroupResult[];
}

export async function runHaConnectionTest(params: {
  haUrl: string;
  token: string;
  cfAccess?: CfAccessCredentials;
  features: FeatureToggles;
  entityOverrides: EntityOverrides;
  fetchImpl?: typeof fetch;
}): Promise<ConnectionTestResult> {
  const { haUrl, token, cfAccess, features, entityOverrides } = params;
  const doFetch = params.fetchImpl ?? fetch;

  const base = normalizeBaseUrl(haUrl);
  if (!isValidHttpUrl(base)) {
    return {
      ok: false,
      latencyMs: 0,
      errorMessage: '올바른 http:// 또는 https:// Home Assistant URL을 입력해 주세요.',
      groups: [],
    };
  }
  const cleanToken = token.trim();
  if (!cleanToken) {
    return {
      ok: false,
      latencyMs: 0,
      errorMessage: 'Home Assistant 장기 액세스 토큰을 입력해 주세요.',
      groups: [],
    };
  }

  const startedAt = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const headers = buildHaApiHeaders(cleanToken, cfAccess);
    const statesRes = await doFetch(`${base}/api/states`, {
      method: 'GET',
      headers,
      signal: controller.signal,
    });
    const latencyMs = Date.now() - startedAt;

    const finalUrl = statesRes.url || '';
    const contentType = statesRes.headers.get('content-type') || '';

    if (
      finalUrl.includes('cloudflareaccess.com') ||
      (contentType.includes('text/html') && !statesRes.ok) ||
      (statesRes.status === 200 && contentType.includes('text/html'))
    ) {
      return {
        ok: false,
        latencyMs,
        cfAccessLikelyBlocked: true,
        errorMessage:
          'Cloudflare Access 인증 화면으로 리다이렉트되었습니다. CF-Access-Client-Id 및 Client-Secret을 확인해 주세요.',
        groups: [],
      };
    }

    if (statesRes.status === 401) {
      return {
        ok: false,
        latencyMs,
        authFailed: true,
        errorMessage: 'HA 장기 액세스 토큰 인증에 실패했습니다 (401 Unauthorized).',
        groups: [],
      };
    }

    if (statesRes.status === 403) {
      return {
        ok: false,
        latencyMs,
        cfAccessLikelyBlocked: true,
        errorMessage:
          '접근이 거부되었습니다 (403 Forbidden). Cloudflare Access 서비스 토큰 권한을 확인해 주세요.',
        groups: [],
      };
    }

    if (!statesRes.ok) {
      return {
        ok: false,
        latencyMs,
        errorMessage: `Home Assistant 응답 오류 (HTTP ${statesRes.status})`,
        groups: [],
      };
    }

    const statesJson = (await statesRes.json()) as unknown;
    if (!Array.isArray(statesJson)) {
      return {
        ok: false,
        latencyMs,
        errorMessage: 'HA /api/states 응답이 올바른 배열 형식이 아닙니다.',
        groups: [],
      };
    }

    const entityIds = new Set<string>();
    for (const item of statesJson) {
      if (item && typeof item === 'object' && typeof (item as { entity_id?: unknown }).entity_id === 'string') {
        entityIds.add((item as { entity_id: string }).entity_id);
      }
    }

    // Optional lightweight /api/config check for HA version
    let haVersion: string | undefined;
    try {
      const cfgRes = await doFetch(`${base}/api/config`, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      if (cfgRes.ok) {
        const cfg = (await cfgRes.json()) as { version?: unknown };
        if (typeof cfg?.version === 'string') haVersion = cfg.version;
      }
    } catch {
      // Non-fatal
    }

    const checkGroups = getEnabledEntityCheckGroups(features, entityOverrides);
    const groups: EntityCheckGroupResult[] = checkGroups.map((g) => {
      const found: string[] = [];
      const missing: string[] = [];
      for (const key of g.entityKeys) {
        const id = resolveEntityId(key, entityOverrides);
        if (!id) continue;
        if (entityIds.has(id)) found.push(id);
        else missing.push(id);
      }
      const status: 'ok' | 'warn' | 'missing' =
        missing.length === 0 ? 'ok' : found.length > 0 ? 'warn' : 'missing';
      return {
        key: g.key,
        label: g.label,
        found,
        missing,
        status,
      };
    });

    return {
      ok: true,
      latencyMs,
      haVersion,
      entityCount: entityIds.size,
      groups,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      latencyMs,
      errorMessage: isAbort
        ? '연결 시간이 초과되었습니다 (10초). URL과 네트워크(Tailscale/외부 도메인)를 확인해 주세요.'
        : err instanceof Error
        ? `연결 실패: ${err.message}`
        : '네트워크 연결 실패',
      groups: [],
    };
  } finally {
    clearTimeout(timeout);
  }
}
