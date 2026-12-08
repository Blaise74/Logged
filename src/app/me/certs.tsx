import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Field, H2, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { getKv, newId, setKv } from '@/lib/db';
import { discard, keep, mediaUri } from '@/lib/media';

export interface Cert {
  id: string;
  agency: string;
  level: string;
  number?: string;
  date?: string; // YYYY-MM
  instructor?: string;
  /** A photo of the card, stored inside the app. */
  photo?: string;
}

const AGENCIES = ['PADI', 'SSI', 'NAUI', 'CMAS', 'SDI/TDI', 'BSAC', 'RAID', 'GUE'];
const LEVELS = ['Open Water', 'Advanced Open Water', 'Rescue', 'Nitrox', 'Deep', 'Wreck', 'Night', 'Divemaster', 'Instructor'];
const EMPTY: Cert = { id: '', agency: '', level: '' };

export default function CertsScreen() {
  const db = useSQLiteContext();
  const [certs, setCerts] = useState<Cert[]>([]);
  const [edit, setEdit] = useState<Cert | null>(null);
  const [big, setBig] = useState<string | null>(null);

  useEffect(() => { getKv<Cert[]>(db, 'certs', []).then(setCerts); }, [db]);
  const store = async (next: Cert[]) => { setCerts(next); await setKv(db, 'certs', next); };

  const save = async () => {
    if (!edit || !edit.level.trim()) return;
    const c = { ...edit, id: edit.id || newId(), agency: edit.agency.trim(), level: edit.level.trim() };
    await store(certs.some((x) => x.id === c.id) ? certs.map((x) => (x.id === c.id ? c : x)) : [...certs, c]);
    setEdit(null);
  };

  const remove = (c: Cert) => Alert.alert('Remove this card?', `${c.agency} ${c.level}`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: async () => { if (c.photo) discard(c.photo); await store(certs.filter((x) => x.id !== c.id)); setEdit(null); } },
  ]);

  const photo = async (camera: boolean) => {
    if (!edit) return;
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : { granted: true }; // The system photo picker needs no permission.
    if (!perm.granted) return;
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.7 };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    const kept = keep(res.assets[0].uri, 'certs');
    if (edit.photo && !certs.some((x) => x.photo === edit.photo)) discard(edit.photo);
    setEdit({ ...edit, photo: kept });
  };

  const sorted = [...certs].sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <View style={{ gap: 2 }}>
        <Muted>{certs.length ? `${certs.length} ${certs.length === 1 ? 'card' : 'cards'} · works offline` : 'Show your card at any dive centre'}</Muted>
        <Text style={ui.h1} accessibilityRole="header">Certifications</Text>
      </View>

      {edit ? (
        <Card style={{ gap: 12 }}>
          <H2>{certs.some((x) => x.id === edit.id) ? 'Edit card' : 'Add a card'}</H2>
          <Muted>Agency</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {AGENCIES.map((a) => <Chip key={a} label={a} on={edit.agency === a} onPress={() => setEdit({ ...edit, agency: a })} />)}
          </View>
          <Field label="Or type the agency" value={edit.agency} onChange={(v) => setEdit({ ...edit, agency: v })} />
          <Field label="Level" value={edit.level} onChange={(v) => setEdit({ ...edit, level: v })} placeholder="e.g. Advanced Open Water" />
          {!edit.level && (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {LEVELS.map((l) => <Chip key={l} label={l} on={false} onPress={() => setEdit({ ...edit, level: l })} />)}
            </View>
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Field label="Diver number" value={edit.number ?? ''} onChange={(v) => setEdit({ ...edit, number: v || undefined })} />
            <Field label="Date (YYYY-MM)" value={edit.date ?? ''} onChange={(v) => setEdit({ ...edit, date: v || undefined })} keyboard="numbers-and-punctuation" />
          </View>
          <Field label="Instructor" value={edit.instructor ?? ''} onChange={(v) => setEdit({ ...edit, instructor: v || undefined })} />
          {edit.photo ? <Image source={{ uri: mediaUri(edit.photo) }} style={{ width: '100%', aspectRatio: 1.6, borderRadius: 12 }} contentFit="cover" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button title="Photo of card" kind="ghost" onPress={() => photo(true)} /></View>
            <View style={{ flex: 1 }}><Button title="From photos" kind="ghost" onPress={() => photo(false)} /></View>
          </View>
          <Button title="Save" onPress={save} disabled={!edit.level.trim()} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button title="Cancel" kind="ghost" onPress={() => setEdit(null)} /></View>
            {certs.some((x) => x.id === edit.id) && <View style={{ flex: 1 }}><Button title="Remove" kind="ghost" onPress={() => remove(edit)} /></View>}
          </View>
        </Card>
      ) : (
        <Button title="Add a certification" onPress={() => setEdit({ ...EMPTY })} />
      )}

      {sorted.map((c) => (
        <Pressable key={c.id} onPress={() => setEdit(c)} accessibilityRole="button" accessibilityLabel={`${c.agency} ${c.level}, edit`}
          style={{ borderRadius: 18, padding: 18, gap: 6, backgroundColor: '#0f4a6b', borderWidth: 1, borderColor: C.lineHi, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: -50, top: -50, width: 160, height: 160, borderRadius: 80, borderWidth: 24, borderColor: 'rgba(79,214,224,0.16)' }} />
          <Text style={{ color: '#9cecf2', fontSize: 14, fontWeight: '700' }}>{c.agency || 'Certification'}</Text>
          <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>{c.level}</Text>
          <Text style={{ color: C.soft, fontSize: 14 }}>
            {[c.number && `No. ${c.number}`, c.date, c.instructor && `Instructor ${c.instructor}`].filter(Boolean).join(' · ') || 'Tap to add the number and date'}
          </Text>
          {c.photo ? (
            <Pressable onPress={() => setBig(big === c.id ? null : c.id)} accessibilityRole="button" accessibilityLabel="Show card photo">
              <Image source={{ uri: mediaUri(c.photo) }} style={{ width: '100%', aspectRatio: big === c.id ? 1.6 : 4, borderRadius: 10, marginTop: 6 }} contentFit="cover" />
            </Pressable>
          ) : null}
        </Pressable>
      ))}
      {!certs.length && !edit ? <Card><Muted>Add your cards once, then show them at the dive centre from your phone, with no signal needed.</Muted></Card> : null}
    </ScrollView>
  );
}
