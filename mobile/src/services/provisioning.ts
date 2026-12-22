import {
  EntityKey,
  EntityOverrides,
  FeatureToggles,
  ProvisioningPayloadV1,
  resolveEntityId,
  sanitizeBatteryCapacityAh,
  sanitizeEntityOverrides,
  sanitizeVehicleImage,
  STANDARD_ENTITY_DEFAULTS,
  VehicleImageConfig,
  VehicleProfile,
  VehicleSecrets,
  createVehicleProfile,
  mergeFeatures,
} from '../types/profile';
import { isValidHttpUrl, normalizeBaseUrl } from './cfHeaders';

export const QR_MAX_RECOMMENDED_LENGTH = 1800;

const ENTITY_ID_RE = /^[a-z0-9_]+\.[a-z0-9_]+$/;

export interface ProvisioningParseSuccess {
  ok: true;
  payload: ProvisioningPayloadV1;
  warnings: string[];
}

export interface ProvisioningParseFailure {
  ok: false;
  error: string;
}

export type ProvisioningParseResult = ProvisioningParseSuccess | ProvisioningParseFailure;

export function exportProvisioningPayload(
  profile: VehicleProfile,
  secrets: VehicleSecrets,
  options: { includeSecrets?: boolean } = {}
): { payload: ProvisioningPayloadV1; warnings: string[] } {
  const includeSecrets = Boolean(options.includeSecrets);
  const warnings: string[] = [];

  let exportImage: VehicleImageConfig = { kind: 'default' };
  if (profile.image.kind === 'ha') {
    exportImage = {
      kind: 'ha',
      path: profile.image.path,
      ...(profile.image.label ? { label: profile.image.label } : {}),
    };
  } else if (profile.image.kind === 'local') {
    warnings.push('기기 앨범 사진(로컬 경로)은 내보내기에서 제외되어 기본 배경으로 설정됩니다.');
  }

  const compactOverrides: EntityOverrides = {};
  for (const [key, val] of Object.entries(profile.entityOverrides)) {
    const entityKey = key as EntityKey;
    const trimmed = (val ?? '').trim();
    if (trimmed !== STANDARD_ENTITY_DEFAULTS[entityKey]) {
      compactOverrides[entityKey] = trimmed;
    }
  }

  const connection: ProvisioningPayloadV1['connection'] = {
    haUrl: normalizeBaseUrl(profile.haUrl),
    ...(profile.haUrlFallback ? { haUrlFallback: normalizeBaseUrl(profile.haUrlFallback) } : {}),
    demoMode: profile.demoMode,
  };

  if (includeSecrets) {
    if (secrets.token.trim()) connection.token = secrets.token.trim();
    if (secrets.cfAccessClientId.trim()) connection.cfAccessClientId = secrets.cfAccessClientId.trim();
    if (secrets.cfAccessClientSecret.trim()) {
      connection.cfAccessClientSecret = secrets.cfAccessClientSecret.trim();
    }
  }

  const payload: ProvisioningPayloadV1 = {
    version: 1,
    type: 'campink-vehicle-profile',
    vehicle: {
      id: profile.id,
      name: profile.name.trim() || '캠핑카',
      ...(profile.licensePlate.trim() ? { licensePlate: profile.licensePlate.trim() } : {}),
      batteryCapacityAh: sanitizeBatteryCapacityAh(profile.batteryCapacityAh),
      ...(exportImage.kind !== 'default' ? { image: exportImage } : {}),
    },
    connection,
    features: {
      campinkController: profile.features.campinkController,
      bms: profile.features.bms,
      bmsPackCount: profile.features.bmsPackCount,
      d2Can: profile.features.d2Can,
      aircon: profile.features.aircon,
      cctv: profile.features.cctv,
      zigbeeSensors: { ...profile.features.zigbeeSensors },
    },
    ...(Object.keys(compactOverrides).length > 0 ? { entityOverrides: compactOverrides } : {}),
  };

  return { payload, warnings };
}

export function serializeProvisioningPayload(payload: ProvisioningPayloadV1): string {
  return JSON.stringify(payload);
}

export function formatProvisioningJson(payload: ProvisioningPayloadV1): string {
  return JSON.stringify(payload, null, 2);
}

export function isQrPayloadTooLarge(serialized: string): boolean {
  return serialized.length > QR_MAX_RECOMMENDED_LENGTH;
}

export function parseProvisioningInput(rawInput: string): ProvisioningParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: '프로비저닝 JSON 또는 QR 데이터가 비어 있습니다.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: '올바른 JSON 형식이 아닙니다. 중괄호({})와 따옴표를 확인해 주세요.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: '프로비저닝 데이터는 JSON 객체여야 합니다.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1) {
    return {
      ok: false,
      error:
        obj.version === undefined
          ? '스키마 version 필드가 없습니다. (지원 버전: version: 1)'
          : `지원하지 않는 스키마 버전입니다: ${String(obj.version)} (지원 버전: 1)`,
    };
  }

  if (obj.type !== undefined && obj.type !== 'campink-vehicle-profile') {
    return { ok: false, error: `지원하지 않는 설정 타입입니다: ${String(obj.type)}` };
  }

  const vehicleRaw = obj.vehicle;
  if (!vehicleRaw || typeof vehicleRaw !== 'object' || Array.isArray(vehicleRaw)) {
    return { ok: false, error: 'vehicle 정보가 누락되었습니다.' };
  }
  const vehicle = vehicleRaw as Record<string, unknown>;
  const name = typeof vehicle.name === 'string' ? vehicle.name.trim() : '';
  if (!name) {
    return { ok: false, error: '차량 이름(vehicle.name)이 필수입니다.' };
  }

  const connRaw = obj.connection;
  if (!connRaw || typeof connRaw !== 'object' || Array.isArray(connRaw)) {
    return { ok: false, error: 'connection 정보가 누락되었습니다.' };
  }
  const conn = connRaw as Record<string, unknown>;
  const demoMode = typeof conn.demoMode === 'boolean' ? conn.demoMode : false;
  const haUrl = typeof conn.haUrl === 'string' ? normalizeBaseUrl(conn.haUrl) : '';

  if (!demoMode && !haUrl) {
    return { ok: false, error: 'Home Assistant URL(connection.haUrl)이 필수입니다.' };
  }
  if (haUrl && !isValidHttpUrl(haUrl)) {
    return {
      ok: false,
      error: 'Home Assistant URL은 http:// 또는 https://로 시작하는 올바른 주소여야 합니다.',
    };
  }

  const haUrlFallback =
    typeof conn.haUrlFallback === 'string' && conn.haUrlFallback.trim()
      ? normalizeBaseUrl(conn.haUrlFallback)
      : undefined;
  if (haUrlFallback && !isValidHttpUrl(haUrlFallback)) {
    return { ok: false, error: '보조 HA URL(connection.haUrlFallback) 형식이 올바르지 않습니다.' };
  }

  const warnings: string[] = [];
  const rawToken = typeof conn.token === 'string' ? conn.token.trim() : undefined;
  const rawCfId =
    typeof conn.cfAccessClientId === 'string' ? conn.cfAccessClientId.trim() : undefined;
  const rawCfSecret =
    typeof conn.cfAccessClientSecret === 'string' ? conn.cfAccessClientSecret.trim() : undefined;

  if (!demoMode && !rawToken) {
    warnings.push('HA 토큰이 포함되지 않았습니다. 저장 후 수동으로 입력해 주세요.');
  }
  if ((rawCfId && !rawCfSecret) || (!rawCfId && rawCfSecret)) {
    warnings.push(
      'Cloudflare Access Client ID와 Secret은 둘 다 입력해야 요청 헤더에 첨부됩니다.'
    );
  }

  // Validate entityOverrides
  const validatedOverrides: EntityOverrides = {};
  if (obj.entityOverrides !== undefined) {
    if (!obj.entityOverrides || typeof obj.entityOverrides !== 'object' || Array.isArray(obj.entityOverrides)) {
      return { ok: false, error: 'entityOverrides 필드는 객체여야 합니다.' };
    }
    const sanitized = sanitizeEntityOverrides(obj.entityOverrides);
    for (const [k, v] of Object.entries(sanitized)) {
      if (v && !ENTITY_ID_RE.test(v)) {
        return {
          ok: false,
          error: `잘못된 엔티티 ID 형식입니다 (${k}: "${v}"). 예: sensor.battery_soc`,
        };
      }
      validatedOverrides[k as EntityKey] = v;
    }
  }

  // Sanitize image (reject data: URIs inside provisioning JSON)
  let image: VehicleImageConfig | undefined;
  if (vehicle.image !== undefined) {
    const parsedImg = sanitizeVehicleImage(vehicle.image);
    if (parsedImg.kind === 'local' && parsedImg.uri.startsWith('data:')) {
      warnings.push('인라인 data: 이미지는 지원하지 않아 기본 배경으로 대체됩니다.');
      image = { kind: 'default' };
    } else if (parsedImg.kind === 'ha') {
      if (!parsedImg.path.startsWith('/') && !isValidHttpUrl(parsedImg.path)) {
        return {
          ok: false,
          error: 'HA 이미지 경로는 /local/... 또는 http(s)://... 형식이어야 합니다.',
        };
      }
      image = parsedImg;
    } else if (parsedImg.kind !== 'default') {
      warnings.push('외부 로컬 이미지 URI는 기기 간 호환되지 않을 수 있습니다.');
      image = parsedImg;
    }
  }

  const features = mergeFeatures(
    obj.features && typeof obj.features === 'object'
      ? (obj.features as Partial<Omit<FeatureToggles, 'zigbeeSensors'>> & {
          zigbeeSensors?: Partial<FeatureToggles['zigbeeSensors']>;
        })
      : undefined
  );

  const payload: ProvisioningPayloadV1 = {
    version: 1,
    type: 'campink-vehicle-profile',
    vehicle: {
      ...(typeof vehicle.id === 'string' && vehicle.id.trim() ? { id: vehicle.id.trim() } : {}),
      name: name.slice(0, 24),
      ...(typeof vehicle.licensePlate === 'string' && vehicle.licensePlate.trim()
        ? { licensePlate: vehicle.licensePlate.trim().slice(0, 16) }
        : {}),
      batteryCapacityAh: sanitizeBatteryCapacityAh(vehicle.batteryCapacityAh),
      ...(image ? { image } : {}),
    },
    connection: {
      haUrl,
      ...(haUrlFallback ? { haUrlFallback } : {}),
      demoMode,
      ...(rawToken ? { token: rawToken } : {}),
      ...(rawCfId ? { cfAccessClientId: rawCfId } : {}),
      ...(rawCfSecret ? { cfAccessClientSecret: rawCfSecret } : {}),
    },
    features,
    ...(Object.keys(validatedOverrides).length > 0 ? { entityOverrides: validatedOverrides } : {}),
  };

  return { ok: true, payload, warnings };
}

export function provisioningToProfileDraft(
  payload: ProvisioningPayloadV1,
  existingProfile?: VehicleProfile,
  existingSecrets?: VehicleSecrets
): { profile: VehicleProfile; secrets: VehicleSecrets; hasSecrets: boolean } {
  const token = payload.connection.token ?? existingSecrets?.token ?? '';
  const cfAccessClientId =
    payload.connection.cfAccessClientId ?? existingSecrets?.cfAccessClientId ?? '';
  const cfAccessClientSecret =
    payload.connection.cfAccessClientSecret ?? existingSecrets?.cfAccessClientSecret ?? '';

  const profile = createVehicleProfile({
    id: existingProfile?.id ?? payload.vehicle.id,
    name: payload.vehicle.name,
    licensePlate: payload.vehicle.licensePlate ?? '',
    haUrl: payload.connection.haUrl,
    haUrlFallback: payload.connection.haUrlFallback,
    demoMode: payload.connection.demoMode ?? !token.trim(),
    batteryCapacityAh: payload.vehicle.batteryCapacityAh,
    image: payload.vehicle.image ?? { kind: 'default' },
    features: mergeFeatures(payload.features),
    entityOverrides: payload.entityOverrides ?? {},
    createdAt: existingProfile?.createdAt,
    updatedAt: Date.now(),
  });

  return {
    profile,
    secrets: {
      token: token.trim(),
      cfAccessClientId: cfAccessClientId.trim(),
      cfAccessClientSecret: cfAccessClientSecret.trim(),
    },
    hasSecrets: Boolean(
      payload.connection.token ||
        payload.connection.cfAccessClientId ||
        payload.connection.cfAccessClientSecret
    ),
  };
}

export function buildSampleProvisioningJson(): string {
  const sample: ProvisioningPayloadV1 = {
    version: 1,
    type: 'campink-vehicle-profile',
    vehicle: {
      name: '우리 캠핑카',
      licensePlate: '123가 4567',
      batteryCapacityAh: 600,
      image: { kind: 'ha', path: '/local/vehicle.jpg' },
    },
    connection: {
      haUrl: 'https://camper.example.com',
      demoMode: false,
    },
    features: {
      campinkController: true,
      bms: true,
      bmsPackCount: 1,
      d2Can: false,
      aircon: true,
      cctv: false,
      zigbeeSensors: {
        livingTemp: true,
        bunkerTemp: false,
        electricRoom: true,
        electricRoomFan: false,
        outrigger: false,
        co: true,
      },
    },
    entityOverrides: {
      batteryTotal: resolveEntityId('batteryTotal'),
      climateAc: 'climate.camper_ac',
    },
  };
  return formatProvisioningJson(sample);
}
