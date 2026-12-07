import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { C } from '@/constants/palette';

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}
export function H1({ children }: { children: ReactNode }) {
  return <Text style={s.h1} accessibilityRole="header">{children}</Text>;
}
export function H2({ children }: { children: ReactNode }) {
  return <Text style={s.h2} accessibilityRole="header">{children}</Text>;
}
export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  return <Text style={[s.muted, style]}>{children}</Text>;
}
export function Button({ title, onPress, kind = 'primary', disabled }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost'; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={({ pressed }) => [s.btn, kind === 'ghost' && s.ghost, (pressed || disabled) && { opacity: 0.6 }]}>
      <Text style={[s.btnText, kind === 'ghost' && { color: C.text }]}>{title}</Text>
    </Pressable>
  );
}
export function Tile({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.tile}>
      <Text style={s.tileLabel}>{label}</Text>
      <Text style={s.tileValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}
export function Row({ left, right, rightColor }: { left: string; right: string; rightColor?: string }) {
  return (
    <View style={s.row}>
      <Text style={s.rowLeft}>{left}</Text>
      <Text style={[s.rowRight, rightColor ? { color: rightColor } : null]}>{right}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 8 },
  h1: { color: C.text, fontSize: 36, fontWeight: '800', letterSpacing: -0.5 },
  h2: { color: C.text, fontSize: 20, fontWeight: '700' },
  muted: { color: C.muted, fontSize: 14 },
  btn: { backgroundColor: C.coral, borderRadius: 12, minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.lineHi },
  btnText: { color: C.bg, fontWeight: '700', fontSize: 16 },
  tile: { flex: 1, backgroundColor: C.cardHi, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, minWidth: 96 },
  tileLabel: { color: C.muted, fontSize: 12 },
  tileValue: { color: C.text, fontSize: 19, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line },
  rowLeft: { color: C.muted, fontSize: 15 },
  rowRight: { color: C.text, fontSize: 15, flexShrink: 1, textAlign: 'right' },
});
