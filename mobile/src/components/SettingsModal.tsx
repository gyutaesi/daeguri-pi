import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { normalizeBaseUrl } from '../services/haClient';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { DEFAULT_HA_URL, HA_URL_PRESETS } from '../types/ha';
import { ToggleSwitch } from './ToggleSwitch';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ visible, onClose }) => {
  const { settings, status, errorMessage, updateSettings } = useCampink();
  const [haUrl, setHaUrl] = useState(settings.haUrl);
  const [token, setToken] = useState(settings.token);
  const [cfAccessClientId, setCfAccessClientId] = useState(settings.cfAccessClientId);
  const [cfAccessClientSecret, setCfAccessClientSecret] = useState(settings.cfAccessClientSecret);
  const [demoMode, setDemoMode] = useState(settings.demoMode);
  const [showToken, setShowToken] = useState(false);
  const [showCfSecret, setShowCfSecret] = useState(false);

  useEffect(() => {
    if (visible) {
      setHaUrl(settings.haUrl || DEFAULT_HA_URL);
      setToken(settings.token);
      setCfAccessClientId(settings.cfAccessClientId);
      setCfAccessClientSecret(settings.cfAccessClientSecret);
      setDemoMode(settings.demoMode);
    }
  }, [visible, settings]);

  const handleSave = async () => {
    const cleanUrl = haUrl.trim() || DEFAULT_HA_URL;
    const cleanToken = token.trim();
    const cleanCfId = cfAccessClientId.trim();
    const cleanCfSecret = cfAccessClientSecret.trim();
    const effectiveDemo = demoMode || !cleanToken;
    await updateSettings({
      haUrl: cleanUrl,
      token: cleanToken,
      demoMode: effectiveDemo,
      cfAccessClientId: cleanCfId,
      cfAccessClientSecret: cleanCfSecret,
    });
    onClose();
  };

  const normalizedUrl = normalizeBaseUrl(haUrl);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.kicker}>CONNECTION</Text>
              <Text style={styles.title}>Home Assistant 설정</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={20} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {/* Demo Mode Switch */}
            <View style={styles.switchRow}>
              <View style={styles.switchInfo}>
                <Text style={styles.rowTitle}>데모 모드</Text>
                <Text style={styles.rowSub}>
                  토큰 없이 UI·버튼·D2 보호 잠금 타이머를 즉시 체험합니다.
                </Text>
              </View>
              <ToggleSwitch value={demoMode} onValueChange={setDemoMode} />
            </View>

            {/* HA URL */}
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>HOME ASSISTANT URL</Text>
              <View style={styles.presetRow}>
                {HA_URL_PRESETS.map((preset) => {
                  const active = normalizedUrl === preset.url;
                  return (
                    <Pressable
                      key={preset.url}
                      onPress={() => setHaUrl(preset.url)}
                      style={({ pressed }) => [
                        styles.presetBtn,
                        active && styles.presetBtnActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.presetLabel, active && styles.presetLabelActive]}>
                        {preset.label}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.presetUrl, active && styles.presetUrlActive]}
                      >
                        {preset.url}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                value={haUrl}
                onChangeText={setHaUrl}
                placeholder={DEFAULT_HA_URL}
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </View>

            {/* Long-lived Access Token */}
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
                placeholder="HA 프로필 → 보안 → 장기 액세스 토큰 입력"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry={!showToken}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Text style={styles.helperText}>
                웹은 localStorage, 안드로이드/iOS는 AsyncStorage에 안전하게 로컬 저장됩니다.
              </Text>
            </View>

            {/* Cloudflare Access Service Token */}
            <View style={styles.sectionDivider} />
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>CLOUDFLARE ACCESS CLIENT ID (선택)</Text>
              <TextInput
                value={cfAccessClientId}
                onChangeText={setCfAccessClientId}
                placeholder="CF-Access-Client-Id"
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
                placeholder="CF-Access-Client-Secret"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry={!showCfSecret}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
              <Text style={styles.helperText}>
                웹 브라우저는 Cloudflare Access 로그인 세션(쿠키)을 사용하며, Android/iOS 네이티브 앱은 Service Token 헤더로 자동 통과합니다. 두 값이 모두 입력되어 있을 때만 요청 헤더에 첨부됩니다.
              </Text>
            </View>

            {/* Current connection status */}
            <View style={styles.statusBox}>
              <Text style={styles.fieldLabel}>CURRENT STATUS</Text>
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
                  ? 'Home Assistant WebSocket 연결 중...'
                  : status === 'error'
                  ? errorMessage || '연결 오류'
                  : '데모 모드 동작 중'}
              </Text>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
            >
              <Text style={styles.cancelText}>취소</Text>
            </Pressable>
            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}
            >
              <Text style={styles.saveText}>
                {demoMode || !token.trim() ? '데모 모드로 저장' : '저장 및 실시간 연결'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    maxHeight: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: SPACING.lg,
  },
  kicker: {
    color: COLORS.textSecondary,
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.1,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 20,
    fontWeight: '400',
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
  body: {
    gap: SPACING.lg,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingBottom: SPACING.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
  },
  switchInfo: {
    flex: 1,
  },
  rowTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '500',
  },
  rowSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 3,
    lineHeight: 17,
  },
  field: {
    gap: 6,
  },
  sectionDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.divider,
  },
  presetRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  presetBtn: {
    flex: 1,
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 2,
  },
  presetBtnActive: {
    backgroundColor: COLORS.activeSoft,
    borderColor: COLORS.active,
  },
  presetLabel: {
    color: COLORS.textSecondary,
    fontSize: 12,
    fontWeight: '600',
  },
  presetLabelActive: {
    color: COLORS.active,
  },
  presetUrl: {
    color: COLORS.textMuted,
    fontSize: 10,
  },
  presetUrlActive: {
    color: COLORS.textSecondary,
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
    letterSpacing: 1.0,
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
    paddingHorizontal: SPACING.md,
    paddingVertical: 12,
    fontSize: 13,
  },
  helperText: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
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
  footer: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.xl,
  },
  cancelBtn: {
    paddingVertical: 12,
    paddingHorizontal: SPACING.lg,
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
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
});
