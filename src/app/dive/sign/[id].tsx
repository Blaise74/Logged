import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { Button, Chip, Field, H1, Muted } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { newId, saveDive } from '@/lib/db';
import { strokesToPath, type Pt } from '@/lib/signature';
import type { HandSignature } from '@/lib/types';
import { useDives } from '@/lib/use-dives';

const ROLES = ['Buddy', 'Divemaster', 'Instructor'] as const;
type Role = (typeof ROLES)[number];
/** Signatures are stored in a 300 × 120 box, whatever the size of the pad on screen. */
const VW = 300, VH = 120;

/** Lets a buddy, divemaster or instructor sign this dive with a finger, on this phone. */
export default function SignDiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const d = dives.find((x) => x.id === id);

  const [role, setRole] = useState<Role>('Divemaster');
  const [name, setName] = useState(d?.log?.divemaster ?? '');
  const [cert, setCert] = useState('');
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const [drawing, setDrawing] = useState(false);
  const [removing, setRemoving] = useState<string>();
  const [saving, setSaving] = useState(false);

  // The pad's size on screen, to scale touches into the stored box.
  const size = useRef({ w: 1, h: 1 });
  const live = useRef<Pt[][]>([]);
  const toBox = (x: number, y: number): Pt => [
    Math.max(0, Math.min(VW, (x / size.current.w) * VW)),
    Math.max(0, Math.min(VH, (y / size.current.h) * VH)),
  ];
  // Made once; it reads and writes refs so a stroke isn't dropped mid-drag.
  const pad = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => {
      setDrawing(true);
      live.current = [...live.current, [toBox(e.nativeEvent.locationX, e.nativeEvent.locationY)]];
      setStrokes(live.current);
    },
    onPanResponderMove: (e) => {
      const all = live.current;
      const last = all[all.length - 1];
      if (!last) return;
      const p = toBox(e.nativeEvent.locationX, e.nativeEvent.locationY);
      const q = last[last.length - 1];
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1.2) return;
      live.current = [...all.slice(0, -1), [...last, p]];
      setStrokes(live.current);
    },
    onPanResponderRelease: () => setDrawing(false),
    onPanResponderTerminate: () => setDrawing(false),
  })).current;

  if (!d) return <View style={{ padding: 20 }}><Muted>Dive not found.</Muted></View>;

  const pickRole = (r: Role) => {
    setRole(r);
    const known = r === 'Divemaster' ? d.log?.divemaster : r === 'Instructor' ? d.log?.instructor : d.buddy;
    if (known && (!name.trim() || name === d.log?.divemaster || name === d.log?.instructor || name === d.buddy)) setName(known);
  };
  const clear = () => { live.current = []; setStrokes([]); };
  const inked = strokes.reduce((n, s) => n + s.length, 0) >= 6;

  const save = async () => {
    if (!inked || !name.trim() || saving) return;
    setSaving(true);
    const sig: HandSignature = {
      id: newId(), name: name.trim(), role, cert: cert.trim() || undefined,
      path: strokesToPath(strokes), at: new Date().toISOString(),
    };
    await saveDive(db, { ...d, handSignatures: [...(d.handSignatures ?? []), sig] });
    await reload();
    router.back();
  };

  const remove = async (sid: string) => {
    if (removing !== sid) { setRemoving(sid); return; }
    await saveDive(db, { ...d, handSignatures: (d.handSignatures ?? []).filter((h) => h.id !== sid) });
    await reload();
    setRemoving(undefined);
  };

  return (
    <ScrollView scrollEnabled={!drawing} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <H1>Sign dive {d.number ?? ''}</H1>
      <Muted>Hand your phone to whoever is signing. They sign with a finger in the box below.</Muted>

      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        {ROLES.map((r) => <Chip key={r} label={r} on={role === r} onPress={() => pickRole(r)} />)}
      </View>
      <Field label="Name" value={name} onChange={setName} placeholder="e.g. Quinnton Louw" />
      <Field label="Cert or member number (optional)" value={cert} onChange={setCert} placeholder="e.g. PADI 123456" />

      <View
        {...pad.panHandlers}
        onLayout={(e) => { size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; }}
        style={st.pad}
        accessibilityLabel="Signature pad. Sign with your finger."
      >
        <Svg width="100%" height="100%" viewBox={`0 0 ${VW} ${VH}`} pointerEvents="none">
          <Line x1={16} y1={VH - 26} x2={VW - 16} y2={VH - 26} stroke={C.lineHi} strokeWidth={1} strokeDasharray="4 5" />
          <Path d={strokesToPath(strokes)} stroke={C.text} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        {!strokes.length && <Text pointerEvents="none" style={st.hint}>Sign here</Text>}
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button title="Clear" kind="ghost" onPress={clear} disabled={!strokes.length} /></View>
        <View style={{ flex: 2 }}><Button title={saving ? 'Saving…' : 'Save signature'} onPress={save} disabled={!inked || !name.trim() || saving} /></View>
      </View>
      <Muted>The signature stays with this dive on your phone and goes into your backups. Swap with a buddy also adds a checked digital signature when both of you have Logged.</Muted>

      {d.handSignatures?.length ? (
        <View style={{ gap: 10, marginTop: 6 }}>
          <Text style={st.kicker}>ALREADY SIGNED</Text>
          {d.handSignatures.map((h) => (
            <View key={h.id} style={st.signed}>
              <Svg width="100%" height={56} viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="xMinYMid meet">
                <Path d={h.path} stroke={C.text} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ flex: 1, color: C.text, fontSize: 15 }}>{h.name}{h.role ? ` · ${h.role}` : ''}</Text>
                <Pressable onPress={() => remove(h.id)} accessibilityRole="button" hitSlop={8}>
                  <Text style={{ color: C.coral, fontWeight: '700' }}>{removing === h.id ? 'Tap again to remove' : 'Remove'}</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const st = themed(() => StyleSheet.create({
  pad: { width: '100%', aspectRatio: VW / VH, borderRadius: 14, borderWidth: 1.5, borderColor: C.cyan, backgroundColor: C.card, overflow: 'hidden' },
  hint: { position: 'absolute', left: 18, bottom: 34, color: C.muted, fontSize: 15 },
  signed: { borderRadius: 12, borderWidth: 1, borderColor: C.line, padding: 12, gap: 4, backgroundColor: C.card },
  kicker: { color: C.muted, fontSize: 12, fontWeight: '800', letterSpacing: 1.5 },
}));
