import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  buildCfAccessHeaders,
  buildHaApiHeaders,
  buildHaMediaHeaders,
  buildHaMediaSource,
  buildWsUrl,
  isValidHttpUrl,
  resolveHaAssetUrl,
} from '../services/cfHeaders';
import { runHaConnectionTest } from '../services/connectionTest';
import {
  createVehicleConfigStore,
  LEGACY_APP_PREFS_KEY,
  LEGACY_SETTINGS_KEY,
  SimpleKeyValueStore,
  VEHICLE_CONFIG_KEY,
  VEHICLE_SECRETS_KEY,
} from '../services/profileStorageCore';
import {
  exportProvisioningPayload,
  isQrPayloadTooLarge,
  parseProvisioningInput,
  provisioningToProfileDraft,
  QR_MAX_RECOMMENDED_LENGTH,
  serializeProvisioningPayload,
} from '../services/provisioning';
import {
  cloneDefaultFeatures,
  createVehicleProfile,
  DEFAULT_SECRETS,
  resolveEntityId,
  STANDARD_ENTITY_DEFAULTS,
} from '../types/profile';
import { extractAlertsFromTransition } from '../utils/alerts';
import { estimateBatteryRuntime } from '../utils/energy';
import {
  buildCampinkChannels,
  getEnabledEntityCheckGroups,
  hasAnyClimateFeature,
  hasAnySecurityFeature,
  resolveBmsPackDescriptors,
} from '../utils/entityResolver';

function createMemoryStore(initial: Record<string, string> = {}): SimpleKeyValueStore & {
  data: Map<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    async getItem(key) {
      return data.has(key) ? data.get(key)! : null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
}

describe('Cloudflare Access & HA headers', () => {
  it('attaches CF Access headers only when both ID and Secret are present', () => {
    assert.deepEqual(buildCfAccessHeaders(), {});
    assert.deepEqual(buildCfAccessHeaders({ cfAccessClientId: 'id-only' }), {});
    assert.deepEqual(buildCfAccessHeaders({ cfAccessClientSecret: 'secret-only' }), {});
    assert.deepEqual(
      buildCfAccessHeaders({ cfAccessClientId: '  ', cfAccessClientSecret: 'secret' }),
      {}
    );
    assert.deepEqual(
      buildCfAccessHeaders({ cfAccessClientId: ' my-id ', cfAccessClientSecret: ' my-secret ' }),
      {
        'CF-Access-Client-Id': 'my-id',
        'CF-Access-Client-Secret': 'my-secret',
      }
    );
  });

  it('builds REST API headers with Authorization and optional CF Access headers', () => {
    const plain = buildHaApiHeaders('ha-jwt');
    assert.equal(plain.Authorization, 'Bearer ha-jwt');
    assert.equal(plain['Content-Type'], 'application/json');
    assert.equal(plain['CF-Access-Client-Id'], undefined);

    const withCf = buildHaApiHeaders('ha-jwt', {
      cfAccessClientId: 'cid',
      cfAccessClientSecret: 'csec',
    });
    assert.equal(withCf['CF-Access-Client-Id'], 'cid');
    assert.equal(withCf['CF-Access-Client-Secret'], 'csec');
  });

  it('attaches CF Access headers to same-origin media and omits for cross-origin', () => {
    const cf = { cfAccessClientId: 'cid', cfAccessClientSecret: 'csec' };
    const mediaHeaders = buildHaMediaHeaders(cf, 'tok');
    assert.equal(mediaHeaders['CF-Access-Client-Id'], 'cid');
    assert.equal(mediaHeaders['CF-Access-Client-Secret'], 'csec');
    assert.equal(mediaHeaders.Authorization, 'Bearer tok');

    const relativeImg = buildHaMediaSource('/local/vehicle.jpg', cf, 'tok', 'https://camper.example.com/');
    assert.equal(relativeImg.uri, 'https://camper.example.com/local/vehicle.jpg');
    assert.equal(relativeImg.headers?.['CF-Access-Client-Id'], 'cid');
    assert.equal(relativeImg.headers?.Authorization, 'Bearer tok');

    const cctvClip = buildHaMediaSource(
      'https://camper.example.com/local/cctv/clip.mp4',
      cf,
      'tok',
      'https://camper.example.com'
    );
    assert.equal(cctvClip.headers?.['CF-Access-Client-Secret'], 'csec');

    const crossOrigin = buildHaMediaSource(
      'https://cdn.other.example.com/photo.jpg',
      cf,
      'tok',
      'https://camper.example.com'
    );
    assert.equal(crossOrigin.headers, undefined);
  });

  it('normalizes HTTP/WS URLs and validates schemes', () => {
    assert.equal(isValidHttpUrl('https://camper.example.com'), true);
    assert.equal(isValidHttpUrl('http://100.71.29.1:8123/'), true);
    assert.equal(isValidHttpUrl('ftp://camper.example.com'), false);
    assert.equal(isValidHttpUrl('not-a-url'), false);
    assert.equal(isValidHttpUrl(''), false);

    assert.equal(buildWsUrl('https://camper.example.com/'), 'wss://camper.example.com/api/websocket');
    assert.equal(buildWsUrl('http://100.71.29.1:8123'), 'ws://100.71.29.1:8123/api/websocket');
    assert.equal(resolveHaAssetUrl('https://camper.example.com/', '/local/car.jpg'), 'https://camper.example.com/local/car.jpg');
  });
});

describe('Single-vehicle config storage & legacy migration', () => {
  it('returns null profile on clean install without legacy data or env', async () => {
    const store = createVehicleConfigStore(createMemoryStore(), createMemoryStore());
    const state = await store.load();
    assert.equal(state.profile, null);
    assert.deepEqual(state.secrets, DEFAULT_SECRETS);
  });

  it('migrates legacy v1 settings, moves tokens to secureStore, and scrubs plaintext legacy key', async () => {
    const meta = createMemoryStore({
      [LEGACY_SETTINGS_KEY]: JSON.stringify({
        haUrl: 'https://legacy.example.com',
        token: 'legacy-secret-token',
        demoMode: false,
        cfAccessClientId: 'legacy-cf-id',
        cfAccessClientSecret: 'legacy-cf-secret',
      }),
      [LEGACY_APP_PREFS_KEY]: JSON.stringify({
        vehicleName: '데구리',
        licensePlate: '986수 3968',
      }),
    });
    const secret = createMemoryStore();
    const store = createVehicleConfigStore(meta, secret);

    const state = await store.load();
    assert.equal(state.migratedFromLegacy, true);
    assert.equal(state.profile?.name, '데구리');
    assert.equal(state.profile?.haUrl, 'https://legacy.example.com');
    assert.equal(state.secrets.token, 'legacy-secret-token');
    assert.equal(state.secrets.cfAccessClientId, 'legacy-cf-id');
    assert.equal(state.secrets.cfAccessClientSecret, 'legacy-cf-secret');

    // Verify metadata store does NOT contain secrets
    const savedConfigRaw = meta.data.get(VEHICLE_CONFIG_KEY) ?? '';
    assert.equal(savedConfigRaw.includes('legacy-secret-token'), false);
    assert.equal(savedConfigRaw.includes('legacy-cf-secret'), false);

    // Verify legacy key was scrubbed
    const scrubbedLegacy = JSON.parse(meta.data.get(LEGACY_SETTINGS_KEY) ?? '{}');
    assert.equal(scrubbedLegacy.token, '');
    assert.equal(scrubbedLegacy.cfAccessClientSecret, '');

    // Verify secret store holds secrets
    const savedSecrets = JSON.parse(secret.data.get(VEHICLE_SECRETS_KEY) ?? '{}');
    assert.equal(savedSecrets.token, 'legacy-secret-token');
  });

  it('initializes from optional public env defaults without secrets', async () => {
    const store = createVehicleConfigStore(createMemoryStore(), createMemoryStore(), {
      haUrl: 'https://env-camper.example.com',
      vehicleName: '환경변수캠퍼',
      batteryCapacityAh: 600,
      imagePath: '/local/env-camper.jpg',
    });
    const state = await store.load();
    assert.equal(state.initializedFromEnv, true);
    assert.equal(state.profile?.name, '환경변수캠퍼');
    assert.equal(state.profile?.batteryCapacityAh, 600);
    assert.deepEqual(state.profile?.image, { kind: 'ha', path: '/local/env-camper.jpg' });
    assert.equal(state.secrets.token, '');
  });

  it('overwrites single vehicle config on save and resets cleanly on clear', async () => {
    const meta = createMemoryStore();
    const secret = createMemoryStore();
    const store = createVehicleConfigStore(meta, secret);

    const p1 = createVehicleProfile({ name: '차량A', haUrl: 'https://a.example.com', demoMode: false });
    await store.save(p1, { token: 'tokA', cfAccessClientId: '', cfAccessClientSecret: '' });

    const p2 = createVehicleProfile({ name: '차량B', haUrl: 'https://b.example.com', demoMode: false });
    await store.save(p2, { token: 'tokB', cfAccessClientId: 'idB', cfAccessClientSecret: 'secB' });

    const loaded = await store.load();
    assert.equal(loaded.profile?.name, '차량B');
    assert.equal(loaded.secrets.token, 'tokB');
    assert.equal(loaded.secrets.cfAccessClientId, 'idB');

    await store.clear();
    const afterClear = await store.load();
    assert.equal(afterClear.profile, null);
    assert.equal(afterClear.secrets.token, '');
  });
});

describe('Provisioning JSON/QR schema v1', () => {
  it('excludes secrets by default on export and includes only when toggled on', () => {
    const profile = createVehicleProfile({
      name: '바다캠퍼',
      licensePlate: '123가 4567',
      haUrl: 'https://sea.example.com/',
      demoMode: false,
      batteryCapacityAh: 800,
      image: { kind: 'ha', path: '/local/sea.jpg' },
      features: { ...cloneDefaultFeatures(), cctv: false, bmsPackCount: 1 },
      entityOverrides: { climateAc: 'climate.sea_ac' },
    });
    const secrets = {
      token: 'super-secret-jwt',
      cfAccessClientId: 'cf-id-1',
      cfAccessClientSecret: 'cf-sec-1',
    };

    const safeExport = exportProvisioningPayload(profile, secrets, { includeSecrets: false });
    assert.equal(safeExport.payload.version, 1);
    assert.equal(safeExport.payload.connection.token, undefined);
    assert.equal(safeExport.payload.connection.cfAccessClientId, undefined);
    assert.equal(safeExport.payload.connection.cfAccessClientSecret, undefined);
    assert.equal(safeExport.payload.vehicle.image?.kind, 'ha');

    const fullExport = exportProvisioningPayload(profile, secrets, { includeSecrets: true });
    assert.equal(fullExport.payload.connection.token, 'super-secret-jwt');
    assert.equal(fullExport.payload.connection.cfAccessClientSecret, 'cf-sec-1');

    const parsed = parseProvisioningInput(serializeProvisioningPayload(fullExport.payload));
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      const draft = provisioningToProfileDraft(parsed.payload);
      assert.equal(draft.profile.name, '바다캠퍼');
      assert.equal(draft.profile.batteryCapacityAh, 800);
      assert.equal(draft.profile.features.cctv, false);
      assert.equal(draft.profile.features.bmsPackCount, 1);
      assert.equal(draft.profile.entityOverrides.climateAc, 'climate.sea_ac');
      assert.equal(draft.secrets.token, 'super-secret-jwt');
    }
  });

  it('strips local gallery image URI on export and emits a warning', () => {
    const profile = createVehicleProfile({
      name: '로컬사진캠퍼',
      haUrl: 'https://x.example.com',
      image: { kind: 'local', uri: 'file:///data/user/0/hero.jpg' },
    });
    const res = exportProvisioningPayload(profile, DEFAULT_SECRETS, { includeSecrets: false });
    assert.equal(res.payload.vehicle.image, undefined);
    assert.ok(res.warnings.length > 0);
  });

  it('rejects invalid version, missing required fields, bad URL, and bad entity ID', () => {
    assert.equal(parseProvisioningInput('{bad').ok, false);
    assert.equal(parseProvisioningInput('{"version":2}').ok, false);
    assert.equal(parseProvisioningInput('{"version":1,"vehicle":{},"connection":{}}').ok, false);
    assert.equal(
      parseProvisioningInput(
        JSON.stringify({
          version: 1,
          vehicle: { name: '테스트' },
          connection: { haUrl: 'not-a-url', demoMode: false },
        })
      ).ok,
      false
    );
    assert.equal(
      parseProvisioningInput(
        JSON.stringify({
          version: 1,
          vehicle: { name: '테스트' },
          connection: { haUrl: 'https://ok.example.com' },
          entityOverrides: { climateAc: 'INVALID ENTITY' },
        })
      ).ok,
      false
    );
    assert.equal(isQrPayloadTooLarge('x'.repeat(QR_MAX_RECOMMENDED_LENGTH + 1)), true);
  });

  it('accepts demoMode with empty haUrl and warns on incomplete CF Access pair', () => {
    const parsed = parseProvisioningInput(
      JSON.stringify({
        version: 1,
        vehicle: { name: '데모' },
        connection: { haUrl: '', demoMode: true, cfAccessClientId: 'only-id' },
      })
    );
    assert.equal(parsed.ok, true);
    if (parsed.ok) {
      assert.ok(parsed.warnings.some((w) => w.includes('Cloudflare Access')));
    }
  });
});

describe('Entity overrides, feature toggles, battery & alerts', () => {
  it('resolves overridden and explicitly disabled entity IDs', () => {
    assert.equal(resolveEntityId('climateAc'), STANDARD_ENTITY_DEFAULTS.climateAc);
    assert.equal(resolveEntityId('climateAc', { climateAc: 'climate.custom_ac' }), 'climate.custom_ac');
    assert.equal(resolveEntityId('switchTv', { switchTv: '' }), '');

    const channels = buildCampinkChannels({
      lightMain: 'light.custom_main',
      switchTv: '',
    });
    assert.equal(channels.find((c) => c.key === 'lightMain')?.entityId, 'light.custom_main');
    assert.equal(channels.find((c) => c.key === 'switchTv'), undefined);
  });

  it('supports 0 / 1 / 2 BMS packs and feature visibility helpers', () => {
    const f = cloneDefaultFeatures();
    assert.equal(resolveBmsPackDescriptors(f).length, 2);
    assert.equal(resolveBmsPackDescriptors({ ...f, bmsPackCount: 1 }).length, 1);
    assert.equal(resolveBmsPackDescriptors({ ...f, bmsPackCount: 0 }).length, 0);
    assert.equal(resolveBmsPackDescriptors({ ...f, bms: false }).length, 0);

    const noClimate = {
      ...f,
      d2Can: false,
      aircon: false,
      zigbeeSensors: { ...f.zigbeeSensors, livingTemp: false, bunkerTemp: false },
    };
    assert.equal(hasAnyClimateFeature(noClimate), false);
    assert.equal(hasAnyClimateFeature(noClimate, { d2FallbackSwitch: 'switch.heater' }), true);

    const noSecurity = {
      ...f,
      cctv: false,
      zigbeeSensors: { ...f.zigbeeSensors, co: false, outrigger: false },
    };
    assert.equal(hasAnySecurityFeature(noSecurity), false);
    assert.equal(
      hasAnySecurityFeature({ ...noSecurity, zigbeeSensors: { ...noSecurity.zigbeeSensors, co: true } }),
      true
    );

    const groups = getEnabledEntityCheckGroups({ ...f, cctv: false, d2Can: false, aircon: false });
    assert.equal(groups.some((g) => g.key === 'cctv'), false);
    assert.equal(groups.some((g) => g.key === 'd2Can'), false);
    assert.equal(groups.some((g) => g.key === 'aircon'), false);
  });

  it('scales battery runtime with custom capacityAh', () => {
    const r1200 = estimateBatteryRuntime(100, -128, -10, 1200);
    const r600 = estimateBatteryRuntime(100, -128, -10, 600);
    assert.ok(r1200.seconds !== null && r600.seconds !== null);
    assert.equal(Math.round(r1200.seconds! / r600.seconds!), 2);
  });

  it('suppresses alerts for disabled features and detects alerts for overridden IDs', () => {
    const f = {
      ...cloneDefaultFeatures(),
      d2Can: false,
      zigbeeSensors: { ...cloneDefaultFeatures().zigbeeSensors, co: true },
    };
    const overrides = { coAlarm: 'binary_sensor.my_co' };
    const prev = {
      [STANDARD_ENTITY_DEFAULTS.d2Fault]: { entity_id: STANDARD_ENTITY_DEFAULTS.d2Fault, state: '00', attributes: {} },
      'binary_sensor.my_co': { entity_id: 'binary_sensor.my_co', state: 'off', attributes: {} },
    };
    const next = {
      [STANDARD_ENTITY_DEFAULTS.d2Fault]: { entity_id: STANDARD_ENTITY_DEFAULTS.d2Fault, state: 'E12', attributes: {} },
      'binary_sensor.my_co': { entity_id: 'binary_sensor.my_co', state: 'on', attributes: {} },
    };
    const alerts = extractAlertsFromTransition(prev, next, { features: f, entityOverrides: overrides });
    assert.equal(alerts.some((a) => a.key === 'd2_fault'), false);
    assert.equal(alerts.some((a) => a.key === 'co_alarm_on'), true);
  });
});

describe('Connection test', () => {
  it('verifies HA API, CF headers, and enabled entity presence', async () => {
    let seenHeaders: Record<string, string> = {};
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      seenHeaders = (init?.headers ?? {}) as Record<string, string>;
      if (url.endsWith('/api/states')) {
        return new Response(
          JSON.stringify([
            { entity_id: 'climate.custom_ac', state: 'off', attributes: {} },
            { entity_id: STANDARD_ENTITY_DEFAULTS.batteryTotal, state: '80', attributes: {} },
          ]),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }
      if (url.endsWith('/api/config')) {
        return new Response(JSON.stringify({ version: '2026.12.0' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('not found', { status: 404 });
    };

    const result = await runHaConnectionTest({
      haUrl: 'https://camper.example.com',
      token: 'jwt-token',
      cfAccess: { cfAccessClientId: 'cid', cfAccessClientSecret: 'csec' },
      features: {
        ...cloneDefaultFeatures(),
        campinkController: false,
        d2Can: false,
        cctv: false,
        bmsPackCount: 0,
        zigbeeSensors: {
          livingTemp: false,
          bunkerTemp: false,
          electricRoom: false,
          electricRoomFan: false,
          outrigger: false,
          co: false,
        },
      },
      entityOverrides: { climateAc: 'climate.custom_ac' },
      fetchImpl: mockFetch,
    });

    assert.equal(seenHeaders['CF-Access-Client-Id'], 'cid');
    assert.equal(seenHeaders['CF-Access-Client-Secret'], 'csec');
    assert.equal(seenHeaders.Authorization, 'Bearer jwt-token');
    assert.equal(result.ok, true);
    assert.equal(result.haVersion, '2026.12.0');
    assert.equal(result.groups.find((g) => g.key === 'aircon')?.status, 'ok');
    assert.equal(result.groups.find((g) => g.key === 'bms')?.status, 'warn');
  });

  it('detects Cloudflare Access HTML redirect and 401 unauthorized', async () => {
    const cfBlockFetch: typeof fetch = async () =>
      new Response('<html>Cloudflare Access Login</html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    const rCf = await runHaConnectionTest({
      haUrl: 'https://camper.example.com',
      token: 'jwt',
      features: cloneDefaultFeatures(),
      entityOverrides: {},
      fetchImpl: cfBlockFetch,
    });
    assert.equal(rCf.ok, false);
    assert.equal(rCf.cfAccessLikelyBlocked, true);

    const authFailFetch: typeof fetch = async () =>
      new Response('Unauthorized', { status: 401 });
    const rAuth = await runHaConnectionTest({
      haUrl: 'https://camper.example.com',
      token: 'bad-jwt',
      features: cloneDefaultFeatures(),
      entityOverrides: {},
      fetchImpl: authFailFetch,
    });
    assert.equal(rAuth.ok, false);
    assert.equal(rAuth.authFailed, true);
  });
});
