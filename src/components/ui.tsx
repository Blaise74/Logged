import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type KeyboardTypeOptions, type ViewStyle } from 'react-native';
import { C, themed } from '@/constants/palette';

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

export function Field({ label, value, onChange, placeholder, multiline, keyboard, minWidth = 120 }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; multiline?: boolean; keyboard?: KeyboardTypeOptions; minWidth?: number;
}) {
  return (
    <View style={{ gap: 4, flex: 1, minWidth }}>
      <Text style={s.muted}>{label}</Text>
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.muted} multiline={multiline}
        keyboardType={keyboard} accessibilityLabel={label}
        style={[s.input, multiline && { minHeight: 90, textAlignVertical: 'top' }]} />
    </View>
  );
}
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
      style={[s.chip, on && { backgroundColor: C.cyan, borderColor: C.cyan }]}>
      <Text style={{ color: on ? C.ink : C.text, fontWeight: '600', fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}
export function Check({ label, sub, on, onPress }: { label: string; sub?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} style={s.check}>
      <View style={[s.box, on && { backgroundColor: C.cyan, borderColor: C.cyan }]}>
        {on ? <Text style={{ color: C.ink, fontWeight: '900', fontSize: 14 }}>✓</Text> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: on ? C.muted : C.text, fontSize: 16, textDecorationLine: on ? 'line-through' : 'none' }}>{label}</Text>
        {sub ? <Text style={{ color: C.muted, fontSize: 13 }}>{sub}</Text> : null}
      </View>
    </Pressable>
  );
}

export const s = themed(() => StyleSheet.create({
  input: { backgroundColor: C.cardHi, color: C.text, borderRadius: 10, padding: 12, fontSize: 16, minHeight: 46 },
  chip: { borderWidth: 1, borderColor: C.lineHi, borderRadius: 20, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingVertical: 4 },
  box: { width: 26, height: 26, borderRadius: 7, borderWidth: 2, borderColor: C.lineHi, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 8 },
  h1: { color: C.text, fontSize: 36, fontWeight: '800', letterSpacing: -0.5 },
  h2: { color: C.text, fontSize: 20, fontWeight: '700' },
  muted: { color: C.muted, fontSize: 14 },
  btn: { backgroundColor: C.coral, borderRadius: 12, minHeight: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  ghost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: C.lineHi },
  btnText: { color: C.ink, fontWeight: '700', fontSize: 16 },
  tile: { flex: 1, backgroundColor: C.cardHi, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, minWidth: 96 },
  tileLabel: { color: C.muted, fontSize: 12 },
  tileValue: { color: C.text, fontSize: 19, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line },
  rowLeft: { color: C.muted, fontSize: 15 },
  rowRight: { color: C.text, fontSize: 15, flexShrink: 1, textAlign: 'right' },
}));
