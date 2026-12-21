import React, { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { Pressable } from './ui/Pressable';

interface QrScannerModalProps {
  visible: boolean;
  onClose: () => void;
  onScanned: (data: string) => void;
}

const NativeQrScannerContent: React.FC<{ onClose: () => void; onScanned: (data: string) => void }> = ({
  onClose,
  onScanned,
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const lockedRef = useRef(false);

  useEffect(() => {
    lockedRef.current = false;
    setScanned(false);
  }, []);

  if (!permission) {
    return (
      <View style={styles.centerCard}>
        <Text style={styles.messageText}>카메라 권한 확인 중…</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.centerCard}>
        <MaterialCommunityIcons name="camera-off-outline" size={36} color={COLORS.warn} />
        <Text style={styles.cardTitle}>카메라 권한 필요</Text>
        <Text style={styles.messageText}>
          차량 설정 QR 코드를 스캔하려면 카메라 접근 권한이 필요합니다.
        </Text>
        <Pressable
          onPress={() => void requestPermission()}
          style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.primaryBtnText}>권한 허용</Text>
        </Pressable>
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
        >
          <Text style={styles.secondaryBtnText}>닫기 (JSON 붙여넣기 사용)</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.scannerRoot}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={
          scanned
            ? undefined
            : ({ data }) => {
                if (lockedRef.current || !data) return;
                lockedRef.current = true;
                setScanned(true);
                onScanned(data);
              }
        }
      />

      <View style={styles.overlayTop}>
        <Text style={styles.overlayTitle}>차량 설정 QR 스캔</Text>
        <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="스캐너 닫기">
          <MaterialCommunityIcons name="close" size={20} color={COLORS.textPrimary} />
        </Pressable>
      </View>

      <View style={styles.reticleWrap} pointerEvents="none">
        <View style={styles.reticle} />
        <Text style={styles.hintText}>QR 코드를 사각형 안에 맞춰 주세요</Text>
      </View>
    </View>
  );
};

export const QrScannerModal: React.FC<QrScannerModalProps> = ({
  visible,
  onClose,
  onScanned,
}) => {
  return (
    <Modal
      visible={visible}
      transparent={Platform.OS === 'web'}
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      {Platform.OS === 'web' ? (
        <View style={styles.webBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View style={styles.centerCard}>
            <MaterialCommunityIcons name="qrcode-scan" size={36} color={COLORS.active} />
            <Text style={styles.cardTitle}>웹에서는 QR 스캔 미지원</Text>
            <Text style={styles.messageText}>
              모바일 앱에서 카메라로 QR 코드를 스캔하거나, JSON 붙여넣기로 간편하게 등록해 주세요.
            </Text>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
            >
              <Text style={styles.primaryBtnText}>확인</Text>
            </Pressable>
          </View>
        </View>
      ) : visible ? (
        <NativeQrScannerContent onClose={onClose} onScanned={onScanned} />
      ) : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  webBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  scannerRoot: {
    flex: 1,
    backgroundColor: '#000000',
  },
  overlayTop: {
    position: 'absolute',
    top: 48,
    left: SPACING.lg,
    right: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 2,
  },
  overlayTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '700',
    backgroundColor: 'rgba(14, 16, 18, 0.65)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(14, 16, 18, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reticleWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  reticle: {
    width: 240,
    height: 240,
    borderRadius: 20,
    borderWidth: 2.5,
    borderColor: COLORS.pillActiveBg,
    backgroundColor: 'transparent',
  },
  hintText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
    backgroundColor: 'rgba(14, 16, 18, 0.68)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  centerCard: {
    width: '100%',
    maxWidth: 360,
    alignSelf: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.xxl,
    alignItems: 'center',
    gap: 12,
  },
  cardTitle: {
    color: COLORS.textPrimary,
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
  },
  messageText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  primaryBtn: {
    width: '100%',
    marginTop: 6,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.pillActiveBg,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: COLORS.pillActiveText,
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
  },
  secondaryBtnText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.78,
  },
});
