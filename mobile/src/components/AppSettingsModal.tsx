import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TextInput, View } from 'react-native';
import { Pressable } from './ui/Pressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { DefaultSectionPref } from '../services/storage';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { ToggleSwitch } from './ToggleSwitch';

interface AppSettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenQuickEditor: () => void;
  onOpenConnection: () => void;
  onOpenHeroPhotos: () => void;
}

const SECTION_OPTIONS: { key: DefaultSectionPref; label: string }[] = [
  { key: 'climate', label: '공조' },
  { key: 'power', label: '전원' },
  { key: 'security', label: '보안' },
  { key: 'system', label: '서버' },
];

export const AppSettingsModal: React.FC<AppSettingsModalProps> = ({
  visible,
  onClose,
  onOpenQuickEditor,
  onOpenConnection,
  onOpenHeroPhotos,
}) => {
  const { activeProfile, quickActionIds, appPrefs, customHeroPhotos, updateAppPrefs, status } =
    useCampink();
  const connectionLabel =
    status === 'connected'
      ? 'LIVE · 연결됨'
      : status === 'connecting'
      ? '연결 중…'
      : status === 'error'
      ? '오류 · 재설정'
      : 'DEMO · 데모 모드';
  const connectionColor =
    status === 'connected'
      ? COLORS.ok
      : status === 'connecting'
      ? COLORS.warn
      : status === 'error'
      ? COLORS.danger
      : COLORS.active;
  const [nameDraft, setNameDraft] = useState(appPrefs.vehicleName);
  const [plateDraft, setPlateDraft] = useState(appPrefs.licensePlate);

  useEffect(() => {
    if (visible) {
      setNameDraft(appPrefs.vehicleName);
      setPlateDraft(appPrefs.licensePlate);
    }
  }, [visible, appPrefs.vehicleName, appPrefs.licensePlate]);

  const commitTextFields = () => {
    const trimmedName = nameDraft.trim() || activeProfile?.name || '캠핑카';
    const trimmedPlate = plateDraft.trim();
    if (trimmedName !== appPrefs.vehicleName || trimmedPlate !== appPrefs.licensePlate) {
      updateAppPrefs({
        ...appPrefs,
        vehicleName: trimmedName,
        licensePlate: trimmedPlate,
      });
    }
  };

  const handleClose = () => {
    commitTextFields();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={handleClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View style={styles.sheet}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>앱 설정</Text>
            <Pressable onPress={handleClose} style={styles.closeBtn}>
              <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.list}>
            {/* Row 0: Home Assistant LIVE connection */}
            <Pressable
              onPress={() => {
                commitTextFields();
                onOpenConnection();
              }}
              accessibilityLabel="Home Assistant 연결 설정"
              feedback="highlight"
              style={styles.row}
            >
              <View style={styles.connectionLabelRow}>
                <MaterialCommunityIcons name="access-point-network" size={16} color={connectionColor} />
                <Text style={styles.rowLabel}>연결 · QR · 기능 설정</Text>
              </View>
              <View style={styles.rowRight}>
                <Text style={[styles.rowValue, { color: connectionColor, fontWeight: '600' }]}>
                  {connectionLabel}
                </Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={COLORS.textMuted} />
              </View>
            </Pressable>

            {/* Row 1: Vehicle Name */}
            <View style={styles.row}>
              <Text style={styles.rowLabel}>차량 이름</Text>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                onBlur={commitTextFields}
                onSubmitEditing={commitTextFields}
                placeholder="예: 우리 캠핑카"
                placeholderTextColor={COLORS.textMuted}
                style={styles.inlineInput}
                maxLength={18}
              />
            </View>

            {/* Row 1.5: License Plate */}
            <View style={styles.row}>
              <Text style={styles.rowLabel}>번호판</Text>
              <TextInput
                value={plateDraft}
                onChangeText={setPlateDraft}
                onBlur={commitTextFields}
                onSubmitEditing={commitTextFields}
                placeholder="예: 812가 3456"
                placeholderTextColor={COLORS.textMuted}
                style={styles.inlineInput}
                maxLength={14}
              />
            </View>

            {/* Row 2: Quick Controls */}
            <Pressable
              onPress={() => {
                commitTextFields();
                onClose();
                onOpenQuickEditor();
              }}
              feedback="highlight"
              style={styles.row}
            >
              <Text style={styles.rowLabel}>상단 퀵 제어</Text>
              <View style={styles.rowRight}>
                <Text style={styles.rowValue}>{quickActionIds.length}개 편집</Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={COLORS.textMuted} />
              </View>
            </Pressable>

            {/* Row 2.5: Hero Background Photos */}
            <Pressable
              onPress={() => {
                commitTextFields();
                onClose();
                onOpenHeroPhotos();
              }}
              feedback="highlight"
              style={styles.row}
            >
              <Text style={styles.rowLabel}>히어로 배경 사진</Text>
              <View style={styles.rowRight}>
                <Text style={styles.rowValue}>
                  {customHeroPhotos.length > 0 ? `내 사진 ${customHeroPhotos.length}장` : '기본 4장 · 추가'}
                </Text>
                <MaterialCommunityIcons name="chevron-right" size={18} color={COLORS.textMuted} />
              </View>
            </Pressable>

            {/* Row 3: Show Weather & Sunset */}
            <View style={styles.row}>
              <Text style={styles.rowLabel}>홈 위치 · 날씨 표시</Text>
              <ToggleSwitch
                value={appPrefs.showWeatherOnHome}
                onValueChange={(val) => updateAppPrefs({ ...appPrefs, showWeatherOnHome: val })}
              />
            </View>

            {/* Row 4: Default Unfolded Tab */}
            <View style={styles.rowVertical}>
              <Text style={styles.rowLabel}>펼침 시 기본 화면</Text>
              <View style={styles.segmentTrack}>
                {SECTION_OPTIONS.map((opt) => {
                  const active = appPrefs.defaultSection === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => updateAppPrefs({ ...appPrefs, defaultSection: opt.key })}
                      style={({ pressed }) => [
                        styles.segmentBtn,
                        active && styles.segmentBtnActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          <Pressable
            onPress={handleClose}
            style={({ pressed }) => [styles.doneBtn, pressed && styles.pressed]}
          >
            <Text style={styles.doneText}>완료</Text>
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
    maxWidth: 400,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.md,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '500',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    marginTop: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.divider,
    gap: SPACING.md,
  },
  rowVertical: {
    paddingTop: 15,
    paddingBottom: 6,
    gap: SPACING.sm + 2,
  },
  rowLabel: {
    color: COLORS.textPrimary,
    fontSize: 14,
    fontWeight: '500',
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  connectionLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  rowValue: {
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  inlineInput: {
    flex: 1,
    textAlign: 'left',
    color: COLORS.textPrimary,
    fontSize: 14,
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.bg,
    maxWidth: 180,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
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
  doneBtn: {
    marginTop: SPACING.xl,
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
