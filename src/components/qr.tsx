import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

/** A black-on-white QR code with a quiet zone, which phone cameras read best. */
export function QrCode({ value, size }: { value: string; size: number }) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, 'L');
    qr.addData(value, 'Byte');
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + 4} ${r + 4}h1v1h-1z`;
    return { d, n };
  }, [value]);
  return (
    <View style={{ width: size, height: size, borderRadius: 16, overflow: 'hidden', backgroundColor: '#fff' }}
      accessibilityLabel="Your dive code for a buddy to scan">
      <Svg width={size} height={size} viewBox={`0 0 ${n + 8} ${n + 8}`}>
        <Rect width={n + 8} height={n + 8} fill="#fff" />
        <Path d={d} fill="#000" />
      </Svg>
    </View>
  );
}
