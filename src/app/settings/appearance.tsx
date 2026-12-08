import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Backdrop } from '@/components/backdrop';
import { Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { COLOURS, useAppearance, WALLPAPERS, type Appearance } from '@/lib/appearance';

function Swatch({ a, name, on, onPress }: { a: Appearance; name: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={name} style={st.cell}>
      <View style={[st.swatch, on && st.on]}>
        <Backdrop appearance={a} style={{ borderRadius: 14, overflow: 'hidden' }} />
        {on ? <Text style={st.tick}>✓</Text> : null}
      </View>
      <Text style={{ color: on ? C.cyan : C.text, fontSize: 14, fontWeight: on ? '700' : '500' }} numberOfLines={1}>{name}</Text>
    </Pressable>
  );
}

export default function AppearanceScreen() {
  const { appearance, setAppearance } = useAppearance();
  const is = (a: Appearance) => a.kind === appearance.kind && a.id === appearance.id;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}>
      <Text style={ui.h1} accessibilityRole="header">Appearance</Text>
      <Text style={ui.h2} accessibilityRole="header">Wallpapers</Text>
      <View style={st.grid}>
        {WALLPAPERS.map((w) => {
          const a: Appearance = { kind: 'wallpaper', id: w.id };
          return <Swatch key={w.id} a={a} name={w.name} on={is(a)} onPress={() => setAppearance(a)} />;
        })}
      </View>
      <Text style={ui.h2} accessibilityRole="header">Colours</Text>
      <View style={st.grid}>
        {COLOURS.map((c) => {
          const a: Appearance = { kind: 'colour', id: c.id };
          return <Swatch key={c.id} a={a} name={c.name} on={is(a)} onPress={() => setAppearance(a)} />;
        })}
      </View>
      <Muted>All the choices are dark, so text stays easy to read on a sunny boat deck.</Muted>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '31%', gap: 6 },
  swatch: { height: 120, borderRadius: 16, borderWidth: 2, borderColor: C.line, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  on: { borderColor: C.cyan, borderWidth: 3 },
  tick: { color: C.cyan, fontSize: 28, fontWeight: '900' },
});
