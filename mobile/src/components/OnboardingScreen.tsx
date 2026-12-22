import React from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { COLORS, RADIUS, SPACING } from '../theme/tokens';
import { Pressable } from './ui/Pressable';

const HERO_PREVIEW = require('../../assets/hero-autumn.jpg');

interface OnboardingScreenProps {
  onScanQr: () => void;
  onPasteJson: () => void;
  onManualSetup: () => void;
  onStartDemo: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  onScanQr,
  onPasteJson,
  onManualSetup,
  onStartDemo,
}) => {
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.heroCard}>
        <Image source={HERO_PREVIEW} style={styles.heroImg} resizeMode="cover" />
        <LinearGradient
          colors={['rgba(14,16,18,0.2)', 'rgba(14,16,18,0.88)', COLORS.bg]}
          locations={[0, 0.72, 1]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.heroText}>
          <Text style={styles.kicker}>CAMPINK UNIVERSAL</Text>
          <Text style={styles.title}>캠핑카를 연결해 주세요</Text>
          <Text style={styles.subtitle}>
            Home Assistant 기반 캠핑카를 QR 코드, JSON 설정 파일 또는 수동 입력으로 간편하게 등록할 수 있습니다.
          </Text>
        </View>
      </View>

      <View style={styles.cardList}>
        <Pressable
          onPress={onScanQr}
          style={({ pressed }) => [styles.primaryOption, pressed && styles.pressed]}
        >
          <View style={styles.primaryIconWrap}>
            <MaterialCommunityIcons name="qrcode-scan" size={22} color={COLORS.pillActiveText} />
          </View>
          <View style={styles.optionText}>
            <Text style={styles.primaryTitle}>QR 코드 스캔으로 등록</Text>
            <Text style={styles.primarySub}>전달받은 설정 QR 코드를 카메라로 즉시 불러오기</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.pillActiveText} />
        </Pressable>

        <Pressable
          onPress={onPasteJson}
          style={({ pressed }) => [styles.optionCard, pressed && styles.pressed]}
        >
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons name="code-json" size={21} color={COLORS.active} />
          </View>
          <View style={styles.optionText}>
            <Text style={styles.optionTitle}>JSON 설정 붙여넣기</Text>
            <Text style={styles.optionSub}>메신저·메모로 받은 JSON 프로비저닝 데이터 가져오기</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.textMuted} />
        </Pressable>

        <Pressable
          onPress={onManualSetup}
          style={({ pressed }) => [styles.optionCard, pressed && styles.pressed]}
        >
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons name="tune-variant" size={21} color={COLORS.ok} />
          </View>
          <View style={styles.optionText}>
            <Text style={styles.optionTitle}>수동으로 입력하기</Text>
            <Text style={styles.optionSub}>HA URL, 토큰, Cloudflare Access, 기능·엔티티 직접 설정</Text>
          </View>
          <MaterialCommunityIcons name="chevron-right" size={20} color={COLORS.textMuted} />
        </Pressable>
      </View>

      <Pressable
        onPress={onStartDemo}
        style={({ pressed }) => [styles.demoBtn, pressed && styles.pressed]}
      >
        <MaterialCommunityIcons name="play-circle-outline" size={16} color={COLORS.textSecondary} />
        <Text style={styles.demoBtnText}>연결 없이 데모 모드로 먼저 둘러보기</Text>
      </Pressable>

      <Text style={styles.securityNote}>
        민감한 액세스 토큰과 Cloudflare Access Secret은 기기의 보안 저장소(SecureStore)에 암호화되어 저장됩니다.
      </Text>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: SPACING.lg,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
    gap: SPACING.lg,
  },
  heroCard: {
    height: 220,
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    backgroundColor: COLORS.surface,
    justifyContent: 'flex-end',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  heroImg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
  },
  heroText: {
    padding: SPACING.xl,
    gap: 6,
  },
  kicker: {
    color: COLORS.pillActiveBg,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: COLORS.textPrimary,
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: 13,
    lineHeight: 19,
  },
  cardList: {
    gap: SPACING.sm + 2,
  },
  primaryOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.pillActiveBg,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },
  primaryIconWrap: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(20, 21, 23, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTitle: {
    color: COLORS.pillActiveText,
    fontSize: 15,
    fontWeight: '700',
  },
  primarySub: {
    color: 'rgba(20, 21, 23, 0.72)',
    fontSize: 12,
    marginTop: 2,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionText: {
    flex: 1,
    minWidth: 0,
  },
  optionTitle: {
    color: COLORS.textPrimary,
    fontSize: 15,
    fontWeight: '600',
  },
  optionSub: {
    color: COLORS.textSecondary,
    fontSize: 12,
    marginTop: 2,
  },
  demoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  demoBtnText: {
    color: COLORS.textSecondary,
    fontSize: 13,
    fontWeight: '600',
  },
  securityNote: {
    color: COLORS.textMuted,
    fontSize: 11,
    lineHeight: 16,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.78,
  },
});
