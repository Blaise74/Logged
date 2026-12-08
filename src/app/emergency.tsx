import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, H2, Muted, Row } from '@/components/ui';
import { C } from '@/constants/palette';
import { getKv, setKv } from '@/lib/db';
import { useDives } from '@/lib/use-dives';

/** DAN emergency hotlines, from https://world.dan.org/about-dan/contact/ (checked Dec 2026). */
const DAN = [
  { region: 'Southern Africa (outside South Africa)', number: '+27828106010', label: '+27 82 810 6010' },
  { region: 'South Africa, toll free', number: '0800020111', label: '0800 020 111' },
  { region: 'Americas and Asia Pacific', number: '+19196849111', label: '+1 919 684 9111' },
  { region: 'Europe', number: '+390642115685', label: '+39 06 4211 5685' },
  { region: 'Japan', number: '+81338124999', label: '+81 3 3812 4999' },
];

interface Info { contacts: { name: string; phone: string }[]; blood: string; allergies: string; meds: string; insurance: string }
const EMPTY: Info = { contacts: [{ name: '', phone: '' }, { name: '', phone: '' }], blood: '', allergies: '', meds: '', insurance: '' };

export default function Emergency() {
  const db = useSQLiteContext();
  const { dives } = useDives();
  const [info, setInfo] = useState<Info>(EMPTY);
  const [editing, setEditing] = useState(false);
  useEffect(() => { getKv(db, 'emergency', EMPTY).then(setInfo); }, [db]);

  const dayAgo = Date.now() - 24 * 3600 * 1000;
  const recent = dives.filter((d) => new Date(d.start).getTime() > dayAgo);
  const call = (n: string) => Linking.openURL(`tel:${n}`);
  const field = (label: string, value: string, set: (v: string) => void, phone = false) => (
    <View style={{ gap: 4 }} key={label}>
      <Muted>{label}</Muted>
      <TextInput value={value} onChangeText={set} keyboardType={phone ? 'phone-pad' : 'default'} accessibilityLabel={label}
        style={{ backgroundColor: C.cardHi, color: C.text, borderRadius: 10, padding: 12, fontSize: 16 }} />
    </View>
  );

  return (
    <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
      <Card style={{ backgroundColor: C.coral }}>
        <Text style={{ color: C.ink, fontWeight: '700', fontSize: 16 }}>Suspected decompression illness</Text>
        <Pressable onPress={() => call(DAN[0].number)} accessibilityRole="button"
          style={{ backgroundColor: 'transparent', borderRadius: 14, minHeight: 56, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontWeight: '800', fontSize: 18 }}>Call DAN {DAN[0].label}</Text>
        </Pressable>
        <Text style={{ color: C.ink, fontSize: 14, lineHeight: 20 }}>DAN Southern Africa, 24 hours. Give 100% oxygen if you have it, keep the diver lying flat, and call local emergency services.</Text>
      </Card>

      <Card>
        <H2>For the doctor: last 24 hours</H2>
        {recent.length ? recent.map((d) => (
          <Row key={d.id} left={`#${d.number ?? ''} · ${new Date(d.start).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`}
            right={`${d.maxDepth.toFixed(1)} m · ${Math.round(d.durationSec / 60)} min`} />
        )) : <Muted>No dives in the last 24 hours.</Muted>}
      </Card>

      <Card>
        <H2>Emergency contacts and medical card</H2>
        {editing ? (
          <>
            {info.contacts.map((c, i) => (
              <View key={i} style={{ gap: 8 }}>
                {field(`Contact ${i + 1} name`, c.name, (v) => { const cs = [...info.contacts]; cs[i] = { ...c, name: v }; setInfo({ ...info, contacts: cs }); })}
                {field(`Contact ${i + 1} phone`, c.phone, (v) => { const cs = [...info.contacts]; cs[i] = { ...c, phone: v }; setInfo({ ...info, contacts: cs }); }, true)}
              </View>
            ))}
            {field('Blood type', info.blood, (v) => setInfo({ ...info, blood: v }))}
            {field('Allergies', info.allergies, (v) => setInfo({ ...info, allergies: v }))}
            {field('Medication', info.meds, (v) => setInfo({ ...info, meds: v }))}
            {field('Dive insurance policy', info.insurance, (v) => setInfo({ ...info, insurance: v }))}
            <Button title="Save" onPress={async () => { await setKv(db, 'emergency', info); setEditing(false); }} />
          </>
        ) : (
          <>
            {info.contacts.filter((c) => c.name || c.phone).map((c, i) => (
              <Pressable key={i} onPress={() => c.phone && call(c.phone)} accessibilityRole="button">
                <Row left={c.name || 'Contact'} right={c.phone ? `Call ${c.phone}` : '—'} rightColor={C.cyan} />
              </Pressable>
            ))}
            <Row left="Blood type" right={info.blood || 'Add'} />
            <Row left="Allergies" right={info.allergies || 'Add'} />
            <Row left="Medication" right={info.meds || 'Add'} />
            <Row left="Dive insurance" right={info.insurance || 'Add'} />
            <Button title="Edit" kind="ghost" onPress={() => setEditing(true)} />
          </>
        )}
      </Card>

      <Card>
        <H2>Other DAN hotlines</H2>
        {DAN.slice(1).map((h) => (
          <Pressable key={h.number} onPress={() => call(h.number)} accessibilityRole="button">
            <Row left={h.region} right={h.label} rightColor={C.cyan} />
          </Pressable>
        ))}
      </Card>
    </ScrollView>
  );
}
