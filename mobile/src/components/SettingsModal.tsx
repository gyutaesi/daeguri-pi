import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { buildHaMediaSource, isValidHttpUrl, normalizeBaseUrl } from '../services/haClient';
import { ConnectionTestResult, runHaConnectionTest } from '../services/connectionTest';
import {
  buildSampleProvisioningJson,
  exportProvisioningPayload,
  formatProvisioningJson,
  isQrPayloadTooLarge,
  parseProvisioningInput,
  provisioningToProfileDraft,
  QR_MAX_RECOMMENDED_LENGTH,
  serializeProvisioningPayload,
} from '../services/provisioning';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import {
  cloneDefaultFeatures,
  createVehicleProfile,
  DEFAULT_BATTERY_CAPACITY_AH,
  ENTITY_SCHEMA_GROUPS,
  EntityKey,
  EntityOverrides,
  FEATURE_DESCRIPTIONS,
  FeatureToggles,
  mergeFeatures,
  sanitizeBatteryCapacityAh,
  sanitizeEntityOverrides,
  STANDARD_ENTITY_DEFAULTS,
  VehicleImageConfig,
  VehicleProfile,
  VehicleSecrets,
} from '../types/profile';
import { pickCroppedHeroImage } from '../utils/heroPicker';
import { QrCodeView } from './QrCodeView';
import { QrScannerModal } from './QrScannerModal';
import { ToggleSwitch } from './ToggleSwitch';
import { Pressable } from './ui/Pressable';

export type SettingsTab = 'connection' | 'features' | 'image' | 'provisioning';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
  initialOpenScanner?: boolean;
}

const ZIGBEE_LABELS: { key: keyof FeatureToggles['zigbeeSensors']; label: string }[] = [
  { key: 'livingTemp', label: '거실 온습도' },
  { key: 'bunkerTemp', label: '벙커 온습도' },
  { key: 'electricRoom', label: '전기실 온습도' },
  { key: 'electricRoomFan', label: '전기실 환기 팬' },
  { key: 'outrigger', label: '아웃트리거 센서' },
  { key: 'co', label: 'CO 일산화탄소' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  onClose,
  initialTab = 'connection',
  initialOpenScanner = false,
}) => {
  const {
    activeProfile,
    activeSecrets,
    status,
    errorMessage,
    saveVehicleConfig,
    resetVehicleConfig,
    showToast,
  } = useCampink();

  const [tab, setTab] = useState<SettingsTab>(initialTab);

  // Draft fields
  const [name, setName] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [batteryCapacityText, setBatteryCapacityText] = useState(String(DEFAULT_BATTERY_CAPACITY_AH));
  const [haUrl, setHaUrl] = useState('');
  const [haUrlFallback, setHaUrlFallback] = useState('');
  const [token, setToken] = useState('');
  const [cfAccessClientId, setCfAccessClientId] = useState('');
  const [cfAccessClientSecret, setCfAccessClientSecret] = useState('');
  const [demoMode, setDemoMode] = useState(true);
  const [features, setFeatures] = useState<FeatureToggles>(() => cloneDefaultFeatures());
  const [entityOverrides, setEntityOverrides] = useState<EntityOverrides>({});
  const [imageConfig, setImageConfig] = useState<VehicleImageConfig>({ kind: 'default' });
  const [haImagePathDraft, setHaImagePathDraft] = useState('/local/vehicle.jpg');

  const [showToken, setShowToken] = useState(false);
  const [showCfSecret, setShowCfSecret] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [expandedOverrideGroup, setExpandedOverrideGroup] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Connection test
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);

  // Provisioning (QR / JSON)
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [exportIncludeSecrets, setExportIncludeSecrets] = useState(false);
  const [showExportQr, setShowExportQr] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [pickingImage, setPickingImage] = useState(false);

  const loadDraftFromProfile = (profile: VehicleProfile | null, secrets: VehicleSecrets) => {
    if (!profile) {
      setName('');
      setLicensePlate('');
      setBatteryCapacityText(String(DEFAULT_BATTERY_CAPACITY_AH));
      setHaUrl('');
      setHaUrlFallback('');
      setToken('');
      setCfAccessClientId('');
      setCfAccessClientSecret('');
      setDemoMode(false);
      setFeatures(cloneDefaultFeatures());
      setEntityOverrides({});
      setImageConfig({ kind: 'default' });
      setHaImagePathDraft('/local/vehicle.jpg');
    } else {
      setName(profile.name);
      setLicensePlate(profile.licensePlate);
      setBatteryCapacityText(String(profile.batteryCapacityAh));
      setHaUrl(profile.haUrl);
      setHaUrlFallback(profile.haUrlFallback ?? '');
      setToken(secrets.token);
      setCfAccessClientId(secrets.cfAccessClientId);
      setCfAccessClientSecret(secrets.cfAccessClientSecret);
      setDemoMode(profile.demoMode);
      setFeatures(mergeFeatures(profile.features));
      setEntityOverrides({ ...profile.entityOverrides });
      setImageConfig(profile.image);
      setHaImagePathDraft(profile.image.kind === 'ha' ? profile.image.path : '/local/vehicle.jpg');
    }
    setValidationError(null);
    setTestResult(null);
    setImportError(null);
    setImportWarnings([]);
    setConfirmResetOpen(false);
  };

  useEffect(() => {
    if (!visible) {
      setScannerOpen(false);
      return;
    }
    setTab(initialTab);
    setShowExportQr(false);
    setExportIncludeSecrets(false);
    loadDraftFromProfile(activeProfile, activeSecrets);
    if (initialOpenScanner) {
      setScannerOpen(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, initialTab, initialOpenScanner]);

  const draftProfile = useMemo<VehicleProfile>(
    () =>
      createVehicleProfile({
        id: activeProfile?.id ?? 'vehicle_main',
        name: name.trim() || '캠핑카',
        licensePlate: licensePlate.trim(),
        haUrl: normalizeBaseUrl(haUrl),
        haUrlFallback: haUrlFallback.trim() ? normalizeBaseUrl(haUrlFallback) : undefined,
        demoMode: demoMode || !token.trim(),
        batteryCapacityAh: sanitizeBatteryCapacityAh(batteryCapacityText),
        image:
          imageConfig.kind === 'ha'
            ? { kind: 'ha', path: haImagePathDraft.trim() || '/local/vehicle.jpg' }
            : imageConfig,
        features,
        entityOverrides: sanitizeEntityOverrides(entityOverrides),
        createdAt: activeProfile?.createdAt,
      }),
    [
      activeProfile?.createdAt,
      activeProfile?.id,
      batteryCapacityText,
      demoMode,
      entityOverrides,
      features,
      haImagePathDraft,
      haUrl,
      haUrlFallback,
      imageConfig,
      licensePlate,
      name,
      token,
    ]
  );

  const draftSecrets = useMemo<VehicleSecrets>(
    () => ({
      token: token.trim(),
      cfAccessClientId: cfAccessClientId.trim(),
      cfAccessClientSecret: cfAccessClientSecret.trim(),
    }),
    [cfAccessClientId, cfAccessClientSecret, token]
  );

  const exportBundle = useMemo(
    () => exportProvisioningPayload(draftProfile, draftSecrets, { includeSecrets: exportIncludeSecrets }),
    [draftProfile, draftSecrets, exportIncludeSecrets]
  );
  const exportJsonCompact = useMemo(
    () => serializeProvisioningPayload(exportBundle.payload),
    [exportBundle.payload]
  );
  const qrTooLarge = isQrPayloadTooLarge(exportJsonCompact);

  const imagePreviewSource = useMemo(() => {
    if (imageConfig.kind === 'local') {
      return { uri: imageConfig.uri };
    }
    if (imageConfig.kind === 'ha' && haImagePathDraft.trim()) {
      return buildHaMediaSource(
        haImagePathDraft.trim(),
        {
          cfAccessClientId: draftSecrets.cfAccessClientId,
          cfAccessClientSecret: draftSecrets.cfAccessClientSecret,
        },
        draftSecrets.token,
        draftProfile.haUrl
      );
    }
    return null;
  }, [draftProfile.haUrl, draftSecrets, haImagePathDraft, imageConfig]);

  const handleSave = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setTab('connection');
      setValidationError('차량 이름을 입력해 주세요.');
      return;
    }

    const cleanUrl = normalizeBaseUrl(haUrl);
    const effectiveDemo = demoMode || !token.trim();

    if (!effectiveDemo && !isValidHttpUrl(cleanUrl)) {
      setTab('connection');
      setValidationError('올바른 http:// 또는 https:// Home Assistant URL을 입력해 주세요.');
      return;
    }
    if (haUrlFallback.trim() && !isValidHttpUrl(haUrlFallback)) {
      setTab('connection');
      setValidationError('보조 HA URL 형식이 올바르지 않습니다 (http:// 또는 https://).');
      return;
    }

    const cleanOverrides: EntityOverrides = {};
    for (const [k, v] of Object.entries(entityOverrides)) {
      const trimmed = (v ?? '').trim();
      if (trimmed && !/^[a-z0-9_]+\.[a-z0-9_]+$/.test(trimmed)) {
        setTab('features');
        setValidationError(`엔티티 ID 형식이 올바르지 않습니다 (${k}: ${trimmed}).`);
        return;
      }
      if (trimmed && trimmed !== STANDARD_ENTITY_DEFAULTS[k as EntityKey]) {
        cleanOverrides[k as EntityKey] = trimmed;
      }
    }

    setValidationError(null);
    const finalProfile: VehicleProfile = {
      ...draftProfile,
      id: activeProfile?.id ?? 'vehicle_main',
      name: cleanName,
      haUrl: cleanUrl,
      demoMode: effectiveDemo,
      entityOverrides: cleanOverrides,
      updatedAt: Date.now(),
    };
    await saveVehicleConfig(finalProfile, draftSecrets);
    onClose();
  };

  const handleRunTest = async () => {
    setTesting(true);
    setTestResult(null);
    setValidationError(null);
    try {
      const result = await runHaConnectionTest({
        haUrl,
        token,
        cfAccess: {
          cfAccessClientId: cfAccessClientId.trim(),
          cfAccessClientSecret: cfAccessClientSecret.trim(),
        },
        features,
        entityOverrides,
      });
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  };

  const applyProvisioningText = (raw: string, sourceLabel: string) => {
    const parsed = parseProvisioningInput(raw);
    if (!parsed.ok) {
      setImportError(parsed.error);
      setImportWarnings([]);
      setTab('provisioning');
      return false;
    }
    const { profile, secrets } = provisioningToProfileDraft(
      parsed.payload,
      activeProfile ?? undefined,
      activeSecrets
    );

    setName(profile.name);
    setLicensePlate(profile.licensePlate);
    setBatteryCapacityText(String(profile.batteryCapacityAh));
    setHaUrl(profile.haUrl);
    setHaUrlFallback(profile.haUrlFallback ?? '');
    setToken(secrets.token);
    setCfAccessClientId(secrets.cfAccessClientId);
    setCfAccessClientSecret(secrets.cfAccessClientSecret);
    setDemoMode(profile.demoMode);
    setFeatures(profile.features);
    setEntityOverrides(profile.entityOverrides);
    setImageConfig(profile.image);
    if (profile.image.kind === 'ha') {
      setHaImagePathDraft(profile.image.path);
    }

    setImportError(null);
    setImportWarnings(parsed.warnings);
    setValidationError(null);
    setTestResult(null);
    showToast(`${sourceLabel}에서 '${profile.name}' 설정을 불러왔습니다. 확인 후 저장해 주세요.`);
    setTab('connection');
    return true;
  };

  const handlePasteFromClipboard = async () => {
    try {
      const text = await Clipboard.getStringAsync();
      if (!text.trim()) {
        showToast('클립보드가 비어 있습니다.');
        return;
      }
      setImportText(text);
      applyProvisioningText(text, '클립보드 JSON');
    } catch {
      showToast('클립보드를 읽지 못했습니다. 아래 입력란에 직접 붙여넣어 주세요.');
    }
  };

  const handleCopyExportJson = async () => {
    try {
      await Clipboard.setStringAsync(formatProvisioningJson(exportBundle.payload));
      showToast(
        exportIncludeSecrets
          ? '설정 JSON(토큰 포함)을 복사했습니다. 공유 시 주의하세요.'
          : '설정 JSON(토큰 제외)을 복사했습니다.'
      );
    } catch {
      showToast('복사에 실패했습니다.');
    }
  };

  const handlePickLocalImage = async () => {
    if (pickingImage) return;
    setPickingImage(true);
    try {
      const { photos, error } = await pickCroppedHeroImage();
      if (error) {
        showToast(error);
        return;
      }
      if (photos.length > 0) {
        setImageConfig({ kind: 'local', uri: photos[0].uri });
        showToast('차량 대표 사진이 선택되었습니다.');
      }
    } finally {
      setPickingImage(false);
    }
  };

  const handleResetConfig = async () => {
    await resetVehicleConfig();
    setConfirmResetOpen(false);
    onClose();
  };

  const setOverride = (key: EntityKey, value: string) => {
    setEntityOverrides((prev) => {
      const next = { ...prev };
      const trimmed = value.trim();
      if (!trimmed || trimmed === STANDARD_ENTITY_DEFAULTS[key]) {
        delete next[key];
      } else {
        next[key] = trimmed;
      }
      return next;
    });
  };

  const overrideCount = Object.keys(sanitizeEntityOverrides(entityOverrides)).length;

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
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>CONNECTION & PROVISIONING</Text>
              <Text style={styles.title}>
                {activeProfile ? `${name || activeProfile.name} 연결 설정` : '차량 연결 설정'}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="닫기">
              <MaterialCommunityIcons name="close" size={20} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          {/* Sub-tabs */}
          <View style={styles.tabTrack}>
            {(
              [
                { key: 'connection', label: '연결' },
                { key: 'features', label: overrideCount > 0 ? `기능 · ${overrideCount}` : '기능 · 엔티티' },
                { key: 'image', label: '이미지' },
                { key: 'provisioning', label: 'QR · JSON' },
              ] as const
            ).map((t) => {
              const active = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setTab(t.key)}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]} numberOfLines={1}>
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {validationError && (
            <View style={styles.errorBanner}>
              <MaterialCommunityIcons name="alert-circle-outline" size={15} color={COLORS.danger} />
              <Text style={styles.errorBannerText}>{validationError}</Text>
            </View>
          )}

          {/* Body */}
          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {tab === 'connection' && (
              <>
                <View style={styles.rowTwoCol}>
                  <View style={[styles.field, { flex: 1.2 }]}>
                    <Text style={styles.fieldLabel}>차량 이름 *</Text>
                    <TextInput
                      value={name}
                      onChangeText={setName}
                      placeholder="예: 데구리, 바다캠퍼"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                      maxLength={24}
                    />
                  </View>
                  <View style={[styles.field, { flex: 0.9 }]}>
                    <Text style={styles.fieldLabel}>번호판 (선택)</Text>
                    <TextInput
                      value={licensePlate}
                      onChangeText={setLicensePlate}
                      placeholder="예: 123가 4567"
                      placeholderTextColor={COLORS.textMuted}
                      style={styles.input}
                      maxLength={16}
                    />
                  </View>
                </View>

                <View style={styles.rowTwoCol}>
                  <View style={[styles.field, { flex: 1 }]}>
                    <Text style={styles.fieldLabel}>배터리 총 용량 (Ah)</Text>
                    <TextInput
                      value={batteryCapacityText}
                      onChangeText={setBatteryCapacityText}
                      placeholder="1200"
                      placeholderTextColor={COLORS.textMuted}
                      keyboardType="numeric"
                      style={styles.input}
                    />
                  </View>
                  <View style={[styles.switchCard, { flex: 1.15 }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>데모 모드</Text>
                      <Text style={styles.rowMiniSub}>가상 데이터 체험</Text>
                    </View>
                    <ToggleSwitch value={demoMode} onValueChange={setDemoMode} />
                  </View>
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>HOME ASSISTANT URL</Text>
                  <TextInput
                    value={haUrl}
                    onChangeText={setHaUrl}
                    placeholder="https://camper.example.com"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                  {haUrlFallback.trim().length > 0 && (
                    <Pressable
                      onPress={() => {
                        const prevMain = haUrl;
                        setHaUrl(haUrlFallback);
                        setHaUrlFallback(prevMain);
                      }}
                      style={({ pressed }) => [styles.swapPresetBtn, pressed && styles.pressed]}
                    >
                      <MaterialCommunityIcons name="swap-horizontal" size={13} color={COLORS.active} />
                      <Text style={styles.swapPresetText} numberOfLines={1}>
                        보조 URL과 전환: {haUrlFallback}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>보조 HA URL (Tailscale/LAN, 선택)</Text>
                  <TextInput
                    value={haUrlFallback}
                    onChangeText={setHaUrlFallback}
                    placeholder="http://100.x.y.z:8123"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                </View>

                <View style={styles.field}>
                  <View style={styles.fieldHeader}>
                    <Text style={styles.fieldLabel}>LONG-LIVED ACCESS TOKEN</Text>
                    <Pressable onPress={() => setShowToken((s) => !s)}>
                      <Text style={styles.toggleSecret}>{showToken ? '숨기기' : '표시'}</Text>
                    </Pressable>
                  </View>
                  <TextInput
                    value={token}
                    onChangeText={(val) => {
                      setToken(val);
                      if (val.trim().length > 20 && demoMode) {
                        setDemoMode(false);
                      }
                    }}
                    placeholder="HA 프로필 → 보안 → 장기 액세스 토큰"
                    placeholderTextColor={COLORS.textMuted}
                    secureTextEntry={!showToken}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                  <Text style={styles.helperText}>
                    {Platform.OS === 'web'
                      ? '웹에서는 localStorage에 저장됩니다.'
                      : 'Android/iOS에서는 expo-secure-store 보안 저장소에 저장됩니다.'}
                  </Text>
                </View>

                <View style={styles.sectionDivider} />

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>CLOUDFLARE ACCESS CLIENT ID (선택)</Text>
                  <TextInput
                    value={cfAccessClientId}
                    onChangeText={setCfAccessClientId}
                    placeholder="CF-Access-Client-Id (비우면 헤더 생략)"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                </View>

                <View style={styles.field}>
                  <View style={styles.fieldHeader}>
                    <Text style={styles.fieldLabel}>CLOUDFLARE ACCESS CLIENT SECRET (선택)</Text>
                    <Pressable onPress={() => setShowCfSecret((s) => !s)}>
                      <Text style={styles.toggleSecret}>{showCfSecret ? '숨기기' : '표시'}</Text>
                    </Pressable>
                  </View>
                  <TextInput
                    value={cfAccessClientSecret}
                    onChangeText={setCfAccessClientSecret}
                    placeholder="CF-Access-Client-Secret (비우면 헤더 생략)"
                    placeholderTextColor={COLORS.textMuted}
                    secureTextEntry={!showCfSecret}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={styles.input}
                  />
                  <Text style={styles.helperText}>
                    두 값이 모두 입력되면 HA API, WebSocket, CCTV 스트림·스냅샷·클립, HA 호스팅 차량 이미지 등 모든 요청에 헤더가 자동 첨부됩니다.
                  </Text>
                </View>

                {/* Connection Test */}
                <Pressable
                  onPress={() => void handleRunTest()}
                  disabled={testing}
                  style={({ pressed }) => [styles.testBtn, pressed && styles.pressed]}
                >
                  {testing ? (
                    <ActivityIndicator size="small" color={COLORS.textPrimary} />
                  ) : (
                    <MaterialCommunityIcons name="lan-check" size={17} color={COLORS.textPrimary} />
                  )}
                  <Text style={styles.testBtnText}>
                    {testing ? '연결 및 엔티티 확인 중…' : '연결 테스트 (API · CF Access · 엔티티)'}
                  </Text>
                </Pressable>

                {testResult && (
                  <View
                    style={[
                      styles.testResultBox,
                      {
                        borderColor: testResult.ok ? COLORS.okBorder : COLORS.dangerBorder,
                        backgroundColor: testResult.ok ? COLORS.okSoft : COLORS.dangerSoft,
                      },
                    ]}
                  >
                    <View style={styles.testResultHeader}>
                      <MaterialCommunityIcons
                        name={testResult.ok ? 'check-circle-outline' : 'alert-octagon-outline'}
                        size={16}
                        color={testResult.ok ? COLORS.ok : COLORS.danger}
                      />
                      <Text
                        style={[
                          styles.testResultTitle,
                          { color: testResult.ok ? COLORS.ok : COLORS.danger },
                        ]}
                      >
                        {testResult.ok
                          ? `연결 성공 · ${testResult.latencyMs}ms${testResult.haVersion ? ` · HA ${testResult.haVersion}` : ''}`
                          : '연결 실패'}
                      </Text>
                    </View>

                    {testResult.ok ? (
                      <>
                        <Text style={styles.testMeta}>
                          전체 엔티티 {testResult.entityCount ?? 0}개 확인됨
                        </Text>
                        <View style={styles.testGroupList}>
                          {testResult.groups.map((g) => {
                            const gColor =
                              g.status === 'ok'
                                ? COLORS.ok
                                : g.status === 'warn'
                                ? COLORS.warn
                                : COLORS.danger;
                            return (
                              <View key={g.key} style={styles.testGroupRow}>
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.testGroupLabel}>{g.label}</Text>
                                  {g.missing.length > 0 && (
                                    <Text style={styles.testMissing} numberOfLines={2}>
                                      누락: {g.missing.slice(0, 2).join(', ')}
                                      {g.missing.length > 2 ? ` 외 ${g.missing.length - 2}개` : ''}
                                    </Text>
                                  )}
                                </View>
                                <Text style={[styles.testGroupCount, { color: gColor }]}>
                                  {g.found.length}/{g.found.length + g.missing.length}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </>
                    ) : (
                      <Text style={styles.testErrorMsg}>{testResult.errorMessage}</Text>
                    )}
                  </View>
                )}

                {activeProfile && (
                  <View style={styles.statusBox}>
                    <Text style={styles.fieldLabel}>CURRENT CONNECTION</Text>
                    <Text
                      style={[
                        styles.statusVal,
                        {
                          color:
                            status === 'connected'
                              ? COLORS.ok
                              : status === 'error'
                              ? COLORS.danger
                              : status === 'connecting'
                              ? COLORS.warn
                              : COLORS.active,
                        },
                      ]}
                    >
                      {status === 'connected'
                        ? 'WebSocket 실시간 구독 연결됨'
                        : status === 'connecting'
                        ? 'Home Assistant 연결 중…'
                        : status === 'error'
                        ? errorMessage || '연결 오류'
                        : '데모 모드 동작 중'}
                    </Text>
                  </View>
                )}
              </>
            )}

            {tab === 'features' && (
              <>
                <Text style={styles.sectionSubDesc}>
                  차량에 설치된 장치만 켜 두면 없는 카드나 경고를 깔끔하게 숨깁니다.
                </Text>

                <View style={styles.cardGroup}>
                  {FEATURE_DESCRIPTIONS.map((item, idx) => (
                    <View
                      key={item.key}
                      style={idx === FEATURE_DESCRIPTIONS.length - 1 ? styles.toggleRowLast : styles.toggleRow}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{item.label}</Text>
                        <Text style={styles.rowMiniSub}>{item.description}</Text>
                      </View>
                      <ToggleSwitch
                        value={features[item.key]}
                        onValueChange={(val) =>
                          setFeatures((prev) => ({ ...prev, [item.key]: val }))
                        }
                      />
                    </View>
                  ))}
                </View>

                {features.bms && (
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>BMS 배터리 팩 수</Text>
                    <View style={styles.segTrack}>
                      {([0, 1, 2] as const).map((cnt) => {
                        const active = features.bmsPackCount === cnt;
                        return (
                          <Pressable
                            key={cnt}
                            onPress={() => setFeatures((prev) => ({ ...prev, bmsPackCount: cnt }))}
                            style={[styles.segBtn, active && styles.segBtnActive]}
                          >
                            <Text style={[styles.segText, active && styles.segTextActive]}>
                              {cnt === 0 ? '총량만' : `${cnt}팩`}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}

                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>ZIGBEE 개별 센서</Text>
                  <View style={styles.cardGroup}>
                    {ZIGBEE_LABELS.map((item, idx) => (
                      <View
                        key={item.key}
                        style={idx === ZIGBEE_LABELS.length - 1 ? styles.toggleRowLast : styles.toggleRow}
                      >
                        <Text style={styles.rowTitle}>{item.label}</Text>
                        <ToggleSwitch
                          value={features.zigbeeSensors[item.key]}
                          onValueChange={(val) =>
                            setFeatures((prev) => ({
                              ...prev,
                              zigbeeSensors: { ...prev.zigbeeSensors, [item.key]: val },
                            }))
                          }
                        />
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.sectionDivider} />

                <View style={styles.field}>
                  <View style={styles.fieldHeader}>
                    <Text style={styles.fieldLabel}>엔티티 ID 오버라이드 ({overrideCount}개 변경됨)</Text>
                    {overrideCount > 0 && (
                      <Pressable onPress={() => setEntityOverrides({})}>
                        <Text style={styles.toggleSecret}>모두 기본값</Text>
                      </Pressable>
                    )}
                  </View>
                  <Text style={styles.helperText}>
                    표준 캠핑크 엔티티 ID와 다른 차량만 수정하세요. 빈 칸은 기본값을 사용합니다.
                  </Text>

                  <View style={styles.accordionList}>
                    {ENTITY_SCHEMA_GROUPS.map((group) => {
                      const open = expandedOverrideGroup === group.id;
                      const groupChanged = group.fields.filter((f) => {
                        const v = entityOverrides[f.key];
                        return v !== undefined && v !== STANDARD_ENTITY_DEFAULTS[f.key];
                      }).length;
                      return (
                        <View key={group.id} style={styles.accordionCard}>
                          <Pressable
                            onPress={() => setExpandedOverrideGroup(open ? null : group.id)}
                            style={styles.accordionHeader}
                          >
                            <Text style={styles.accordionTitle}>
                              {group.title}
                              {groupChanged > 0 ? ` (${groupChanged})` : ''}
                            </Text>
                            <MaterialCommunityIcons
                              name={open ? 'chevron-up' : 'chevron-down'}
                              size={18}
                              color={COLORS.textSecondary}
                            />
                          </Pressable>
                          {open && (
                            <View style={styles.accordionBody}>
                              {group.fields.map((field) => (
                                <View key={field.key} style={styles.overrideField}>
                                  <Text style={styles.overrideLabel}>{field.label}</Text>
                                  <TextInput
                                    value={entityOverrides[field.key] ?? ''}
                                    onChangeText={(val) => setOverride(field.key, val)}
                                    placeholder={field.placeholder || '미사용'}
                                    placeholderTextColor={COLORS.textMuted}
                                    autoCapitalize="none"
                                    autoCorrect={false}
                                    style={styles.overrideInput}
                                  />
                                </View>
                              ))}
                            </View>
                          )}
                        </View>
                      );
                    })}
                  </View>
                </View>
              </>
            )}

            {tab === 'image' && (
              <>
                <Text style={styles.sectionSubDesc}>
                  홈 화면 상단에 표시할 차량 대표 이미지를 선택합니다.
                </Text>

                <View style={styles.segTrack}>
                  {(
                    [
                      { key: 'default', label: '기본 4계절' },
                      { key: 'ha', label: 'HA 경로' },
                      { key: 'local', label: '갤러리 사진' },
                    ] as const
                  ).map((opt) => {
                    const active = imageConfig.kind === opt.key;
                    return (
                      <Pressable
                        key={opt.key}
                        onPress={() => {
                          if (opt.key === 'default') setImageConfig({ kind: 'default' });
                          else if (opt.key === 'ha')
                            setImageConfig({
                              kind: 'ha',
                              path: haImagePathDraft.trim() || '/local/vehicle.jpg',
                            });
                          else if (opt.key === 'local') void handlePickLocalImage();
                        }}
                        style={[styles.segBtn, active && styles.segBtnActive]}
                      >
                        <Text style={[styles.segText, active && styles.segTextActive]}>
                          {opt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {imageConfig.kind === 'ha' && (
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>HA 호스팅 이미지 경로 또는 URL</Text>
                    <TextInput
                      value={haImagePathDraft}
                      onChangeText={(val) => {
                        setHaImagePathDraft(val);
                        setImageConfig({ kind: 'ha', path: val.trim() });
                      }}
                      placeholder="/local/vehicle.jpg"
                      placeholderTextColor={COLORS.textMuted}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={styles.input}
                    />
                    <Text style={styles.helperText}>
                      HA의 config/www/ 폴더에 올린 파일은 /local/파일명으로 지정하세요. Cloudflare Access 헤더가 자동 첨부됩니다.
                    </Text>
                  </View>
                )}

                {imageConfig.kind === 'local' && (
                  <Pressable
                    onPress={() => void handlePickLocalImage()}
                    disabled={pickingImage}
                    style={({ pressed }) => [styles.testBtn, pressed && styles.pressed]}
                  >
                    <MaterialCommunityIcons name="image-edit-outline" size={17} color={COLORS.textPrimary} />
                    <Text style={styles.testBtnText}>
                      {pickingImage ? '앨범 여는 중…' : '다른 사진 선택 · 4:3 자르기'}
                    </Text>
                  </Pressable>
                )}

                {imagePreviewSource ? (
                  <View style={styles.previewBox}>
                    <Image
                      source={imagePreviewSource}
                      style={styles.previewImg}
                      resizeMode="cover"
                    />
                  </View>
                ) : (
                  <View style={styles.previewPlaceholder}>
                    <MaterialCommunityIcons name="image-multiple-outline" size={28} color={COLORS.textMuted} />
                    <Text style={styles.helperText}>
                      기본 4계절 배경(봄·여름·가을·겨울)이 자동 순환됩니다.
                    </Text>
                  </View>
                )}
              </>
            )}

            {tab === 'provisioning' && (
              <>
                {/* IMPORT */}
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>가져오기 (QR 스캔 / JSON 붙여넣기)</Text>
                  <View style={styles.rowTwoCol}>
                    <Pressable
                      onPress={() => setScannerOpen(true)}
                      style={({ pressed }) => [styles.actionBtnPrimary, pressed && styles.pressed]}
                    >
                      <MaterialCommunityIcons name="qrcode-scan" size={16} color={COLORS.pillActiveText} />
                      <Text style={styles.actionBtnPrimaryText}>QR 스캔</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handlePasteFromClipboard()}
                      style={({ pressed }) => [styles.actionBtnSecondary, pressed && styles.pressed]}
                    >
                      <MaterialCommunityIcons name="content-paste" size={16} color={COLORS.textPrimary} />
                      <Text style={styles.actionBtnSecondaryText}>클립보드</Text>
                    </Pressable>
                  </View>

                  <TextInput
                    value={importText}
                    onChangeText={setImportText}
                    placeholder='{"version":1,"type":"campink-vehicle-profile",...}'
                    placeholderTextColor={COLORS.textMuted}
                    multiline
                    numberOfLines={4}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[styles.input, styles.textArea]}
                  />

                  <View style={styles.rowTwoCol}>
                    <Pressable
                      onPress={() => applyProvisioningText(importText, 'JSON')}
                      style={({ pressed }) => [styles.testBtn, { flex: 1 }, pressed && styles.pressed]}
                    >
                      <MaterialCommunityIcons name="check-circle-outline" size={16} color={COLORS.ok} />
                      <Text style={[styles.testBtnText, { color: COLORS.ok }]}>검증 및 불러오기</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setImportText(buildSampleProvisioningJson());
                        setImportError(null);
                      }}
                      style={({ pressed }) => [styles.actionBtnSecondary, pressed && styles.pressed]}
                    >
                      <Text style={styles.actionBtnSecondaryText}>샘플</Text>
                    </Pressable>
                  </View>

                  {importError && (
                    <View style={styles.errorBanner}>
                      <MaterialCommunityIcons name="alert-circle-outline" size={15} color={COLORS.danger} />
                      <Text style={styles.errorBannerText}>{importError}</Text>
                    </View>
                  )}
                  {importWarnings.map((w, idx) => (
                    <Text key={idx} style={styles.warnText}>
                      • {w}
                    </Text>
                  ))}
                </View>

                <View style={styles.sectionDivider} />

                {/* EXPORT */}
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>내보내기 (설정 공유 QR / JSON)</Text>
                  <View style={styles.toggleRowStandalone}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>민감 토큰 포함</Text>
                      <Text style={styles.rowMiniSub}>HA Token · CF-Access ID/Secret 포함 여부</Text>
                    </View>
                    <ToggleSwitch
                      value={exportIncludeSecrets}
                      onValueChange={setExportIncludeSecrets}
                      activeColor={COLORS.danger}
                    />
                  </View>

                  {exportIncludeSecrets && (
                    <View style={styles.warnBanner}>
                      <MaterialCommunityIcons name="shield-alert-outline" size={15} color={COLORS.warn} />
                      <Text style={styles.warnBannerText}>
                        주의: 액세스 토큰과 CF Access 시크릿이 평문으로 포함됩니다. 신뢰할 수 있는 기기에서만 스캔·전달하고 채팅방에 남기지 마세요.
                      </Text>
                    </View>
                  )}

                  {exportBundle.warnings.map((w, idx) => (
                    <Text key={idx} style={styles.warnText}>
                      • {w}
                    </Text>
                  ))}

                  <View style={styles.rowTwoCol}>
                    <Pressable
                      onPress={() => void handleCopyExportJson()}
                      style={({ pressed }) => [styles.actionBtnSecondary, { flex: 1 }, pressed && styles.pressed]}
                    >
                      <MaterialCommunityIcons name="content-copy" size={16} color={COLORS.textPrimary} />
                      <Text style={styles.actionBtnSecondaryText}>JSON 복사</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setShowExportQr((s) => !s)}
                      style={({ pressed }) => [styles.actionBtnPrimary, { flex: 1 }, pressed && styles.pressed]}
                    >
                      <MaterialCommunityIcons name="qrcode" size={16} color={COLORS.pillActiveText} />
                      <Text style={styles.actionBtnPrimaryText}>
                        {showExportQr ? 'QR 닫기' : 'QR 생성'}
                      </Text>
                    </Pressable>
                  </View>

                  <Text style={styles.helperText}>
                    페이로드 크기: {exportJsonCompact.length} bytes
                    {qrTooLarge
                      ? ` (권장 ${QR_MAX_RECOMMENDED_LENGTH} bytes 초과 · 스캔이 어려우면 JSON 복사 사용)`
                      : ''}
                  </Text>

                  {showExportQr && (
                    <View style={styles.qrSection}>
                      <QrCodeView value={exportJsonCompact} size={220} />
                      <Text style={styles.helperText}>
                        다른 기기에서 앱 설정 → QR 스캔으로 읽으면 즉시 등록됩니다.
                      </Text>
                    </View>
                  )}
                </View>
              </>
            )}
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            {activeProfile && (
              confirmResetOpen ? (
                <Pressable
                  onPress={() => void handleResetConfig()}
                  style={({ pressed }) => [styles.deleteConfirmBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.deleteConfirmText}>초기화 확인</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => setConfirmResetOpen(true)}
                  style={({ pressed }) => [styles.deleteBtn, pressed && styles.pressed]}
                  accessibilityLabel="연결 설정 초기화"
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={17} color={COLORS.danger} />
                </Pressable>
              )
            )}
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
            >
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
            <Pressable
              onPress={() => void handleSave()}
              style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
            >
              <Text style={styles.saveText}>
                {demoMode || !token.trim() ? '데모로 저장' : '저장 및 연결'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(data) => {
          setScannerOpen(false);
          setImportText(data);
          applyProvisioningText(data, 'QR 코드');
        }}
      />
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
    maxWidth: 490,
    maxHeight: '92%',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.sm + 2,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  kicker: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.1,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 19,
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  tabText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  tabTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  bodyScroll: {
    flexGrow: 1,
    flexShrink: 1,
  },
  body: {
    gap: SPACING.md,
    paddingVertical: 4,
  },
  rowTwoCol: {
    flexDirection: 'row',
    gap: SPACING.sm,
    alignItems: 'flex-end',
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
  },
  field: {
    gap: 6,
  },
  fieldHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  fieldLabel: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.9,
  },
  toggleSecret: {
    color: COLORS.active,
    fontSize: 11,
    fontWeight: '600',
  },
  input: {
    backgroundColor: COLORS.bg,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
    fontSize: 13,
  },
  textArea: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  helperText: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
  },
  sectionSubDesc: {
    color: COLORS.textSecondary,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.divider,
  },
  swapPresetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingVertical: 3,
  },
  swapPresetText: {
    color: COLORS.active,
    fontSize: 11,
    fontWeight: '600',
  },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  testBtnText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  testResultBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    gap: 6,
  },
  testResultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  testResultTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  testMeta: {
    color: COLORS.textSecondary,
    fontSize: 11.5,
  },
  testGroupList: {
    gap: 5,
    marginTop: 2,
  },
  testGroupRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  testGroupLabel: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '600',
  },
  testMissing: {
    color: COLORS.textMuted,
    fontSize: 10.5,
    marginTop: 1,
  },
  testGroupCount: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  testErrorMsg: {
    color: COLORS.textPrimary,
    fontSize: 12,
    lineHeight: 17,
  },
  statusBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 4,
  },
  statusVal: {
    fontSize: 13,
    fontWeight: '500',
  },
  cardGroup: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  toggleRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingVertical: 11,
  },
  toggleRowStandalone: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: 13.5,
    fontWeight: '500',
  },
  rowMiniSub: {
    color: COLORS.textMuted,
    fontSize: 11,
    marginTop: 1,
  },
  segTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  segBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  segBtnActive: {
    backgroundColor: COLORS.surfaceElevated,
  },
  segText: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '500',
  },
  segTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  accordionList: {
    gap: 6,
  },
  accordionCard: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  accordionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
  },
  accordionTitle: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  accordionBody: {
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.md,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.divider,
    paddingTop: 10,
  },
  overrideField: {
    gap: 3,
  },
  overrideLabel: {
    color: COLORS.textSecondary,
    fontSize: 11,
  },
  overrideInput: {
    backgroundColor: COLORS.surface,
    color: COLORS.textPrimary,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    fontSize: 12,
  },
  previewBox: {
    width: '100%',
    height: 180,
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  previewImg: {
    width: '100%',
    height: '100%',
  },
  previewPlaceholder: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 28,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  actionBtnPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.pillActiveBg,
    borderRadius: RADIUS.md,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  actionBtnPrimaryText: {
    color: COLORS.pillActiveText,
    fontSize: 13,
    fontWeight: '700',
  },
  actionBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 11,
    paddingHorizontal: 14,
  },
  actionBtnSecondaryText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  errorBannerText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 12,
    lineHeight: 17,
  },
  warnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: COLORS.warnSoft,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  warnBannerText: {
    flex: 1,
    color: COLORS.warn,
    fontSize: 11.5,
    lineHeight: 16,
  },
  warnText: {
    color: COLORS.warn,
    fontSize: 11.5,
    lineHeight: 16,
  },
  qrSection: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingTop: 6,
  },
  deleteBtn: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmBtn: {
    paddingHorizontal: 12,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteConfirmText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
  },
  cancelText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.active,
    alignItems: 'center',
  },
  saveText: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.78,
  },
});
