import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import QRCode from 'qrcode';
import { COLORS, RADIUS } from '../theme/tokens';

interface QrCodeViewProps {
  value: string;
  size?: number;
}

export const QrCodeView: React.FC<QrCodeViewProps> = ({ value, size = 220 }) => {
  const result = useMemo(() => {
    try {
      const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const count = qr.modules.size;
      const data = qr.modules.data;
      const quietZone = 2;
      const total = count + quietZone * 2;
      let path = '';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (data[r * count + c]) {
            const x = c + quietZone;
            const y = r + quietZone;
            path += `M${x},${y}h1v1h-1z`;
          }
        }
      }
      return { ok: true as const, total, path };
    } catch {
      return { ok: false as const };
    }
  }, [value]);

  if (!result.ok) {
    return (
      <View style={[styles.errorBox, { width: size, height: size }]}>
        <Text style={styles.errorText}>
          데이터가 너무 커서 QR 코드를 생성할 수 없습니다. JSON 복사를 이용해 주세요.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.frame, { width: size + 16, height: size + 16 }]}>
      <Svg width={size} height={size} viewBox={`0 0 ${result.total} ${result.total}`}>
        <Rect x={0} y={0} width={result.total} height={result.total} fill="#FFFFFF" />
        <Path d={result.path} fill="#111315" />
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.md,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  errorBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.warnBorder,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
    alignSelf: 'center',
  },
  errorText: {
    color: COLORS.warn,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
