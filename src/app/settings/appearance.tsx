import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Backdrop } from '@/components/backdrop';
import { Muted, s as ui } from '@/components/ui';
import { C, THEMES, themed, type Theme } from '@/constants/palette';
import { COLOURS, useAppearance, WALLPAPERS, type Appearance } from '@/lib/appearance';
import { getKv, setKv } from '@/lib/db';
import { discard, keep } from '@/lib/media';
import { useSQLiteContext } from 'expo-sqlite';

function Swatch({ a, name, on, onPress }: { a: Appearance; name: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={name} style={st.cell}>
      <View style={[st.swatch, on && st.on]}>
        <Backdrop appearance={a} preview style={{ borderRadius: 14, overflow: 'hidden' }} />
        {on ? <Text style={st.tick}>✓</Text> : null}
      </View>
      <Text style={{ color: on ? C.cyan : C.text, fontSize: 14, fontWeight: on ? '700' : '500' }} numberOfLines={1}>{name}</Text>
    </Pressable>
  );
}

/** The wordmark colours, for the small theme pictures. */
const WORD = { lime: '#DBFC04', purple: '#270A71', white: '#FFFFFF' } as const;

/** A small picture of a theme: its page, header and a card. */
function ThemeCard({ t, on, onPress }: { t: Theme; on: boolean; onPress: () => void }) {
  const p = t.p;
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={`${t.name}: ${t.blurb}`} style={[st.cell, { width: '22%', minWidth: 0 }]}>
      <View style={[st.swatch, { backgroundColor: p.ground, alignItems: 'stretch', justifyContent: 'flex-start' }, on && st.on]}>
        <View style={{ height: 40, backgroundColor: t.header === 'band' ? p.headerBg : 'transparent', borderBottomLeftRadius: 10, borderBottomRightRadius: 10, padding: 8, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Image source={require('@/assets/images/icon.png')} style={{ width: 14, height: 14, borderRadius: 4 }} />
          <Text style={{ color: WORD[t.wordmark], fontWeight: '800', fontSize: 13 }}>logged</Text>
        </View>
        <View style={{ margin: 8, height: 22, borderRadius: 6, backgroundColor: p.card, borderWidth: 1, borderColor: p.line }} />
        <View style={{ marginHorizontal: 8, height: 22, borderRadius: 6, backgroundColor: p.card, borderWidth: 1, borderColor: p.line }} />
        {on ? <Text style={{ position: 'absolute', right: 6, bottom: 2, color: p.cyan, fontSize: 22, fontWeight: '900' }}>✓</Text> : null}
      </View>
      <Text style={{ color: on ? C.cyan : C.text, fontSize: 14, fontWeight: on ? '700' : '500' }} numberOfLines={1}>{t.name}</Text>
    </Pressable>
  );
}

export default function AppearanceScreen() {
  const { appearance, setAppearance, themeId, setTheme } = useAppearance();
  const is = (a: Appearance) => a.kind === appearance.kind && a.id === appearance.id;
  const db = useSQLiteContext();
  // The last photo chosen stays on offer after switching to another backdrop.
  const [photo, setPhoto] = useState<string | null>(null);
  useEffect(() => { getKv<string | null>(db, 'wallpaperPhoto', null).then(setPhoto); }, [db]);

  const pickPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (res.canceled || !res.assets[0]) return;
    let kept: string;
    try {
      kept = keep(res.assets[0].uri, 'wallpaper');
    } catch {
      Alert.alert('Could not use that photo', 'Try another one.');
      return;
    }
    if (photo) discard(photo);
    setPhoto(kept);
    setKv(db, 'wallpaperPhoto', kept);
    setAppearance({ kind: 'photo', id: kept });
  };
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}>
      <Text style={ui.h1} accessibilityRole="header">Appearance</Text>
      <Text style={ui.h2} accessibilityRole="header">Theme</Text>
      <View style={[st.grid, { justifyContent: 'space-between' }]} accessibilityRole="radiogroup">
        {THEMES.map((t) => <ThemeCard key={t.id} t={t} on={t.id === themeId} onPress={() => setTheme(t.id)} />)}
      </View>
      <Muted>{THEMES.find((t) => t.id === themeId)?.blurb}.</Muted>
      {themeId !== 'deep' ? (
        <Muted>Wallpapers, colours and your own photo come with the Deep theme.</Muted>
      ) : <>
      <Text style={ui.h2} accessibilityRole="header">Your photo</Text>
      <View style={st.grid}>
        {photo ? <Swatch a={{ kind: 'photo', id: photo }} name="My photo" on={is({ kind: 'photo', id: photo })} onPress={() => setAppearance({ kind: 'photo', id: photo })} /> : null}
        <Pressable onPress={pickPhoto} accessibilityRole="button" accessibilityLabel={photo ? 'Choose a different photo' : 'Choose a photo'} style={st.cell}>
          <View style={[st.swatch, { borderStyle: 'dashed', borderColor: C.lineHi }]}>
            <Text style={{ color: C.cyan, fontSize: 34, fontWeight: '300' }}>+</Text>
          </View>
          <Text style={{ color: C.text, fontSize: 14, fontWeight: '500' }} numberOfLines={1}>{photo ? 'Change photo' : 'Add a photo'}</Text>
        </Pressable>
      </View>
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
      <Muted>The built-in choices are dark, so text stays easy to read on a sunny boat deck. Your photo is dimmed a little for the same reason, and it stays on this phone.</Muted>
      </>}
    </ScrollView>
  );
}

const st = themed(() => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '31%', minWidth: 96, gap: 6 },
  swatch: { height: 120, borderRadius: 16, borderWidth: 2, borderColor: C.line, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  on: { borderColor: C.cyan, borderWidth: 3 },
  tick: { color: C.cyan, fontSize: 28, fontWeight: '900' },
}));
