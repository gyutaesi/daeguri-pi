import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useCampink } from '../context/CampinkContext';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { pickCroppedHeroImage, pickMultipleHeroImages } from '../utils/heroPicker';
import { ToggleSwitch } from './ToggleSwitch';
import { Pressable } from './ui/Pressable';

interface HeroPhotosModalProps {
  visible: boolean;
  onClose: () => void;
}

export const HeroPhotosModal: React.FC<HeroPhotosModalProps> = ({ visible, onClose }) => {
  const {
    customHeroPhotos,
    addCustomHeroPhotos,
    updateCustomHeroPhotoLabel,
    removeCustomHeroPhoto,
    reorderCustomHeroPhoto,
    appPrefs,
    updateAppPrefs,
    makeMediaSource,
    showToast,
  } = useCampink();
  const [pickingMode, setPickingMode] = useState<'crop' | 'multi' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState('');
  const [urlInputOpen, setUrlInputOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const [labelDraft, setLabelDraft] = useState('');

  const handlePickCropped = async () => {
    if (pickingMode) return;
    setPickingMode('crop');
    try {
      const { photos, error } = await pickCroppedHeroImage();
      if (error) {
        showToast(error);
        return;
      }
      if (photos.length === 0) return;
      await addCustomHeroPhotos(photos);
    } catch {
      showToast('사진을 불러오지 못했습니다.');
    } finally {
      setPickingMode(null);
    }
  };

  const handlePickMultiple = async () => {
    if (pickingMode) return;
    setPickingMode('multi');
    try {
      const { photos, error } = await pickMultipleHeroImages();
      if (error) {
        showToast(error);
        return;
      }
      if (photos.length === 0) return;
      await addCustomHeroPhotos(photos);
    } catch {
      showToast('사진을 불러오지 못했습니다.');
    } finally {
      setPickingMode(null);
    }
  };

  const handleStartEditLabel = (id: string, currentLabel: string) => {
    setEditingId(id);
    setEditingDraft(currentLabel);
  };

  const handleSaveEditLabel = async () => {
    if (!editingId) return;
    const targetId = editingId;
    const nextLabel = editingDraft;
    setEditingId(null);
    setEditingDraft('');
    await updateCustomHeroPhotoLabel(targetId, nextLabel);
  };

  const handleCancelEditLabel = () => {
    setEditingId(null);
    setEditingDraft('');
  };

  const handleAddUrl = async () => {
    const trimmed = urlDraft.trim();
    if (
      !trimmed ||
      (!trimmed.startsWith('http://') && !trimmed.startsWith('https://') && !trimmed.startsWith('/'))
    ) {
      showToast('/local/... 또는 http(s):// 이미지 주소를 입력해 주세요.');
      return;
    }
    const label = labelDraft.trim();
    await addCustomHeroPhotos([{ uri: trimmed, label }]);
    setUrlDraft('');
    setLabelDraft('');
    setUrlInputOpen(false);
  };

  const includeDefaults =
    customHeroPhotos.length === 0 ? true : appPrefs.includeDefaultHeroScenes !== false;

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
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>히어로 배경 사진</Text>
              <Text style={styles.subtitle}>
                4:3 비율로 자르면 접힘·펼침 화면 모두 덜 잘립니다
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="닫기">
              <MaterialCommunityIcons name="close" size={18} color={COLORS.textSecondary} />
            </Pressable>
          </View>

          {/* Primary Crop Upload + Secondary Multi Upload */}
          <View style={styles.uploadRow}>
            <Pressable
              onPress={() => void handlePickCropped()}
              disabled={pickingMode !== null}
              style={({ pressed }) => [styles.uploadBtnPrimary, pressed && styles.pressed]}
            >
              {pickingMode === 'crop' ? (
                <ActivityIndicator size="small" color={COLORS.pillActiveText} />
              ) : (
                <MaterialCommunityIcons name="crop" size={17} color={COLORS.pillActiveText} />
              )}
              <Text style={styles.uploadBtnText}>
                {pickingMode === 'crop' ? '불러오는 중...' : '사진 선택 · 자르기'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => void handlePickMultiple()}
              disabled={pickingMode !== null}
              style={({ pressed }) => [styles.uploadBtnSecondary, pressed && styles.pressed]}
            >
              {pickingMode === 'multi' ? (
                <ActivityIndicator size="small" color={COLORS.textPrimary} />
              ) : (
                <MaterialCommunityIcons
                  name="image-multiple-outline"
                  size={17}
                  color={COLORS.textPrimary}
                />
              )}
              <Text style={styles.uploadBtnSecondaryText}>
                {pickingMode === 'multi' ? '불러오는 중...' : '여러 장'}
              </Text>
            </Pressable>
          </View>

          {/* Toggle default 4-season backgrounds */}
          <View style={styles.toggleRow}>
            <View style={styles.toggleTextCol}>
              <Text style={styles.toggleTitle}>기본 4계절 배경 함께 표시</Text>
              <Text style={styles.toggleSub}>
                {customHeroPhotos.length === 0
                  ? '내 사진을 추가하면 기본 배경을 끌 수 있습니다'
                  : includeDefaults
                  ? `기본 4장 + 내 사진 ${customHeroPhotos.length}장`
                  : `내 사진 ${customHeroPhotos.length}장만 표시`}
              </Text>
            </View>
            <ToggleSwitch
              value={includeDefaults}
              onValueChange={(val) => {
                if (!val && customHeroPhotos.length === 0) {
                  showToast('내 사진을 1장 이상 추가한 뒤 끌 수 있습니다.');
                  return;
                }
                void updateAppPrefs({
                  ...appPrefs,
                  includeDefaultHeroScenes: val,
                  heroSceneIndex: null,
                });
              }}
            />
          </View>

          {/* Uploaded Photo List */}
          <ScrollView
            style={styles.photoScroll}
            contentContainerStyle={styles.photoList}
            showsVerticalScrollIndicator={false}
          >
            {customHeroPhotos.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialCommunityIcons
                  name="camera-plus-outline"
                  size={28}
                  color={COLORS.textMuted}
                />
                <Text style={styles.emptyTitle}>업로드된 사진이 없습니다</Text>
                <Text style={styles.emptySub}>
                  사진 선택 · 자르기로 차량 위치에 맞춰 올리거나 여러 장을 한 번에 추가할 수 있어요.
                </Text>
              </View>
            ) : (
              customHeroPhotos.map((photo, idx) => {
                const isEditing = editingId === photo.id;
                const hasLabel = photo.label.trim().length > 0;
                return (
                  <View key={photo.id} style={styles.photoCard}>
                    <Image
                      source={makeMediaSource(photo.uri)}
                      style={styles.thumb}
                      resizeMode="cover"
                    />
                    {isEditing ? (
                      <View style={styles.editRow}>
                        <TextInput
                          value={editingDraft}
                          onChangeText={setEditingDraft}
                          placeholder="이름 (비우면 숨김)"
                          placeholderTextColor={COLORS.textMuted}
                          style={styles.editInput}
                          maxLength={16}
                          autoFocus
                          returnKeyType="done"
                          onSubmitEditing={() => void handleSaveEditLabel()}
                        />
                        <Pressable
                          onPress={() => void handleSaveEditLabel()}
                          style={styles.editConfirmBtn}
                          accessibilityLabel="이름 저장"
                        >
                          <MaterialCommunityIcons name="check" size={16} color={COLORS.ok} />
                        </Pressable>
                        <Pressable
                          onPress={handleCancelEditLabel}
                          style={styles.iconActionBtn}
                          accessibilityLabel="취소"
                        >
                          <MaterialCommunityIcons
                            name="close"
                            size={15}
                            color={COLORS.textSecondary}
                          />
                        </Pressable>
                      </View>
                    ) : (
                      <>
                        <Pressable
                          onPress={() => handleStartEditLabel(photo.id, photo.label)}
                          style={styles.photoInfo}
                          accessibilityLabel="사진 이름 수정"
                        >
                          <Text
                            style={[styles.photoLabel, !hasLabel && styles.photoLabelHidden]}
                            numberOfLines={1}
                          >
                            {hasLabel ? photo.label : '이름 숨김'}
                          </Text>
                          <Text style={styles.photoMeta}>내 사진 #{idx + 1} · 탭하여 이름 수정</Text>
                        </Pressable>
                        <View style={styles.photoActions}>
                          <Pressable
                            onPress={() => handleStartEditLabel(photo.id, photo.label)}
                            style={styles.iconActionBtn}
                            accessibilityLabel="이름 수정"
                          >
                            <MaterialCommunityIcons
                              name="pencil-outline"
                              size={14}
                              color={COLORS.textSecondary}
                            />
                          </Pressable>
                          <Pressable
                            onPress={() => void reorderCustomHeroPhoto(photo.id, -1)}
                            disabled={idx === 0}
                            style={[styles.iconActionBtn, idx === 0 && styles.iconDisabled]}
                            accessibilityLabel="위로 이동"
                          >
                            <MaterialCommunityIcons
                              name="chevron-up"
                              size={16}
                              color={COLORS.textSecondary}
                            />
                          </Pressable>
                          <Pressable
                            onPress={() => void reorderCustomHeroPhoto(photo.id, 1)}
                            disabled={idx === customHeroPhotos.length - 1}
                            style={[
                              styles.iconActionBtn,
                              idx === customHeroPhotos.length - 1 && styles.iconDisabled,
                            ]}
                            accessibilityLabel="아래로 이동"
                          >
                            <MaterialCommunityIcons
                              name="chevron-down"
                              size={16}
                              color={COLORS.textSecondary}
                            />
                          </Pressable>
                          <Pressable
                            onPress={() => void removeCustomHeroPhoto(photo.id)}
                            style={styles.deleteBtn}
                            accessibilityLabel="사진 삭제"
                          >
                            <MaterialCommunityIcons
                              name="trash-can-outline"
                              size={15}
                              color={COLORS.danger}
                            />
                          </Pressable>
                        </View>
                      </>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Optional URL fallback */}
          {urlInputOpen ? (
            <View style={styles.urlBox}>
              <TextInput
                value={urlDraft}
                onChangeText={setUrlDraft}
                placeholder="/local/vehicle.jpg 또는 https://..."
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.urlInput}
              />
              <View style={styles.urlBottomRow}>
                <TextInput
                  value={labelDraft}
                  onChangeText={setLabelDraft}
                  placeholder="이름 (선택 · 비우면 숨김)"
                  placeholderTextColor={COLORS.textMuted}
                  style={[styles.urlInput, { flex: 1 }]}
                  maxLength={16}
                />
                <Pressable
                  onPress={() => void handleAddUrl()}
                  style={({ pressed }) => [styles.urlAddBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.urlAddText}>추가</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => setUrlInputOpen(true)}
              style={({ pressed }) => [styles.urlToggleLink, pressed && styles.pressed]}
            >
              <MaterialCommunityIcons name="link-variant-plus" size={14} color={COLORS.textMuted} />
              <Text style={styles.urlToggleText}>이미지 URL로 직접 추가</Text>
            </Pressable>
          )}

          <Pressable
            onPress={onClose}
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
    backgroundColor: 'rgba(0, 0, 0, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: SPACING.sm,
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
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  uploadBtnPrimary: {
    flex: 1.45,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.pillActiveBg,
    borderWidth: 1,
    borderColor: COLORS.pillActiveBorder,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    paddingHorizontal: 10,
  },
  uploadBtnText: {
    color: COLORS.pillActiveText,
    fontSize: 13,
    fontWeight: '700',
  },
  uploadBtnSecondary: {
    flex: 0.85,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 13,
    paddingHorizontal: 10,
  },
  uploadBtnSecondaryText: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  toggleTextCol: {
    flex: 1,
    gap: 2,
  },
  toggleTitle: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '500',
  },
  toggleSub: {
    color: COLORS.textMuted,
    fontSize: 11,
  },
  photoScroll: {
    maxHeight: 260,
  },
  photoList: {
    gap: 8,
  },
  emptyBox: {
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 26,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  emptySub: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 16,
  },
  photoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 8,
  },
  thumb: {
    width: 60,
    height: 45,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceElevated,
  },
  photoInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  photoLabel: {
    color: COLORS.textPrimary,
    fontSize: 13,
    fontWeight: '600',
  },
  photoLabelHidden: {
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  photoMeta: {
    color: COLORS.textMuted,
    fontSize: 10.5,
  },
  editRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  editInput: {
    flex: 1,
    color: COLORS.textPrimary,
    fontSize: 12.5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.pillActiveBorder,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  editConfirmBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.okSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  iconActionBtn: {
    width: 27,
    height: 27,
    borderRadius: 13.5,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDisabled: {
    opacity: 0.3,
  },
  deleteBtn: {
    width: 27,
    height: 27,
    borderRadius: 13.5,
    backgroundColor: COLORS.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 1,
  },
  urlToggleLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 4,
  },
  urlToggleText: {
    color: COLORS.textMuted,
    fontSize: 11.5,
    fontWeight: '500',
  },
  urlBox: {
    gap: 8,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  urlBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  urlInput: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  urlAddBtn: {
    backgroundColor: COLORS.surfaceElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  urlAddText: {
    color: COLORS.textPrimary,
    fontSize: 12.5,
    fontWeight: '600',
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
