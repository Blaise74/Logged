import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Chip } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import type { Dive, LogDetails } from '@/lib/types';

type Kind = 'text' | 'number' | 'long' | 'list';
type Choice = { key: keyof LogDetails; label: string; options: string[] };
type Field = { id: string; label: string; kind: Kind; get: (d: Dive) => unknown; set: (d: Dive, v: string) => Dive };

const top = (k: 'site' | 'buddy' | 'notes', label: string, kind: Kind = 'text'): Field => ({
  id: k, label, kind, get: (d) => d[k], set: (d, v) => ({ ...d, [k]: v.trim() || undefined }),
});
const lg = (k: keyof LogDetails, label: string, kind: Kind = 'text'): Field => ({
  id: `log.${k}`, label, kind,
  get: (d) => { const v = d.log?.[k]; return Array.isArray(v) ? v.join(', ') : v; },
  set: (d, v) => {
    const t = v.trim();
    const val = !t ? undefined : kind === 'number' ? (Number.isFinite(parseFloat(t)) ? parseFloat(t) : undefined)
      : kind === 'list' ? t.split(',').map((x) => x.trim()).filter(Boolean) : t;
    return { ...d, log: { ...d.log, [k]: val } };
  },
});
const numTop = (label: string, get: (d: Dive) => number | undefined, put: (d: Dive, n: number | undefined) => Dive): Field => ({
  id: label, label, kind: 'number', get,
  set: (d, v) => { const n = parseFloat(v.replace(',', '.')); return put(d, Number.isFinite(n) ? n : undefined); },
});
const tank = (d: Dive) => d.tanks?.[0] ?? {};
const withTank = (d: Dive, patch: object) => ({ ...d, tanks: [{ ...tank(d), ...patch }, ...(d.tanks ?? []).slice(1)] });

const GROUPS: { title: string; fields: Field[]; choices?: Choice[]; flags?: { key: 'repetitive' | 'deco'; label: string }[] }[] = [
  { title: 'Where and who', fields: [top('site', 'Site'), lg('area', 'Town or area'), lg('country', 'Country'), top('buddy', 'Buddy'), lg('instructor', 'Instructor')],
    flags: [{ key: 'repetitive', label: 'Repetitive dive' }, { key: 'deco', label: 'Decompression' }] },
  { title: 'Profile', fields: [
    numTop('Max depth (m)', (d) => d.maxDepth, (d, n) => ({ ...d, maxDepth: n ?? d.maxDepth })),
    numTop('Avg depth (m)', (d) => d.avgDepth, (d, n) => ({ ...d, avgDepth: n })),
    numTop('Bottom time (min)', (d) => Math.round(d.durationSec / 60), (d, n) => ({ ...d, durationSec: n !== undefined ? Math.round(n * 60) : d.durationSec })),
    { id: 'device', label: 'Dive computer', kind: 'text', get: (d) => d.source.device, set: (d, v) => ({ ...d, source: { ...d.source, device: v.trim() || undefined } }) },
    lg('altitude', 'Altitude'),
  ] },
  { title: 'Tank', fields: [
    numTop('Tank size (L)', (d) => tank(d).sizeL, (d, n) => withTank(d, { sizeL: n })),
    numTop('Start pressure (bar)', (d) => tank(d).startBar, (d, n) => withTank(d, { startBar: n })),
    numTop('End pressure (bar)', (d) => tank(d).endBar, (d, n) => withTank(d, { endBar: n })),
  ], choices: [{ key: 'tankMaterial', label: 'Material', options: ['Steel', 'Aluminium'] }] },
  { title: 'Conditions', fields: [
    lg('weather', 'Weather'), lg('visibilityM', 'Visibility (m)'),
    lg('airTemp', 'Air temp (°C)', 'number'),
    numTop('Water temp (°C)', (d) => d.minTemp, (d, n) => ({ ...d, minTemp: n, maxTemp: n })),
    lg('current', 'Current'), lg('surface', 'Surface'), lg('weightKg', 'Weight (kg)', 'number'), lg('suit', 'Suit'),
  ], choices: [
    { key: 'visibility', label: 'Visibility', options: ['Good', 'Average', 'Poor'] },
    { key: 'water', label: 'Water', options: ['Salt', 'Fresh'] },
    { key: 'entry', label: 'Entry', options: ['Shore', 'Boat'] },
  ] },
  { title: 'Dive type and equipment', fields: [lg('activities', 'Dive type and activities (comma separated)', 'list'), lg('equipment', 'Equipment used (comma separated)', 'list')] },
  { title: 'Operator and trip', fields: [lg('operator', 'Operator or dive centre'), lg('trip', 'Trip'), lg('boat', 'Boat'), lg('divemaster', 'Divemaster')] },
  { title: 'Notes', fields: [top('notes', 'Notes', 'long')] },
];

/** Every logbook field, editable. Saves the whole dive at once. */
export function LogEditor({ dive, onSave, onCancel }: { dive: Dive; onSave: (d: Dive) => void; onCancel: () => void }) {
  const [d, setD] = useState<Dive>(dive);
  const [text, setText] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const g of GROUPS) for (const f of g.fields) { const v = f.get(dive); out[f.id] = v === undefined || v === null ? '' : String(v); }
    return out;
  });
  const save = () => {
    let next = d;
    for (const g of GROUPS) for (const f of g.fields) next = f.set(next, text[f.id] ?? '');
    onSave(next);
  };
  const setLog = (patch: Partial<LogDetails>) => setD((x) => ({ ...x, log: { ...x.log, ...patch } }));

  return (
    <View style={{ gap: 18 }}>
      {GROUPS.map((g) => (
        <View key={g.title} style={st.group}>
          <Text style={st.title} accessibilityRole="header">{g.title.toUpperCase()}</Text>
          {g.flags && (
            <View style={st.row}>
              {g.flags.map((f) => <Chip key={f.key} label={f.label} on={!!d.log?.[f.key]} onPress={() => setLog({ [f.key]: !d.log?.[f.key] })} />)}
            </View>
          )}
          {g.choices?.map((c) => (
            <View key={c.key} style={{ gap: 6 }}>
              <Text style={st.label}>{c.label}</Text>
              <View style={st.row}>
                {c.options.map((o) => <Chip key={o} label={o} on={d.log?.[c.key] === o} onPress={() => setLog({ [c.key]: d.log?.[c.key] === o ? undefined : o })} />)}
              </View>
            </View>
          ))}
          {g.fields.map((f) => (
            <View key={f.id} style={{ gap: 4 }}>
              <Text style={st.label}>{f.label}</Text>
              <TextInput value={text[f.id]} onChangeText={(v) => setText((t) => ({ ...t, [f.id]: v }))}
                multiline={f.kind === 'long'} keyboardType={f.kind === 'number' ? 'decimal-pad' : 'default'}
                accessibilityLabel={f.label} placeholderTextColor={C.muted}
                style={[st.input, f.kind === 'long' && { minHeight: 110, textAlignVertical: 'top' }]} />
            </View>
          ))}
        </View>
      ))}
      <View style={{ gap: 4 }}>
        <Text style={st.label}>Rating</Text>
        <View style={st.row}>
          {[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={'★'.repeat(n)} on={d.rating === n} onPress={() => setD((x) => ({ ...x, rating: x.rating === n ? undefined : n }))} />)}
        </View>
      </View>
      <Button title="Save" onPress={save} />
      <Button title="Cancel" kind="ghost" onPress={onCancel} />
    </View>
  );
}

const st = themed(() => StyleSheet.create({
  group: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 18, padding: 16, gap: 12 },
  title: { color: C.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  label: { color: C.muted, fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { backgroundColor: C.cardHi, color: C.text, borderRadius: 10, padding: 12, fontSize: 16, minHeight: 46 },
}));
