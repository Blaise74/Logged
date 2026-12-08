import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { NavCard } from '@/components/nav-card';
import { ProfileChart } from '@/components/profile-chart';
import { Button, Card, Chip, H1, H2, Muted, Row, Tile } from '@/components/ui';
import { C } from '@/constants/palette';
import { deleteDive, saveDive } from '@/lib/db';
import { fastAscents, safetyStopSec, sac } from '@/lib/dive-math';
import { discard, mediaUri } from '@/lib/media';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';

export default function DiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const { kits, setLastKit } = useGear();
  const d = dives.find((x) => x.id === id);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ site: '', buddy: '', notes: '', species: '' });
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!d) return <View style={{ flex: 1, backgroundColor: 'transparent', padding: 20 }}><Muted>Dive not found.</Muted></View>;

  const when = new Date(d.start).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const s = sac(d);
  const gas = d.gases?.[0] ?? d.tanks?.[0]?.gas;
  const tank = d.tanks?.[0];
  const ascents = fastAscents(d.samples);
  const stop = safetyStopSec(d.samples);

  const startEdit = () => {
    setForm({ site: d.site ?? '', buddy: d.buddy ?? '', notes: d.notes ?? '', species: (d.species ?? []).join(', ') });
    setEditing(true);
  };
  const saveEdit = async () => {
    await saveDive(db, {
      ...d,
      site: form.site.trim() || undefined,
      buddy: form.buddy.trim() || undefined,
      notes: form.notes.trim() || undefined,
      species: form.species.split(',').map((x) => x.trim()).filter(Boolean),
    });
    await reload();
    setEditing(false);
  };

  return (
    <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: `Dive #${d.number ?? ''}` }} />
      <View>
        <Muted>{when}{d.source.device ? ` · ${d.source.device}` : ''}</Muted>
        <H1>{d.site ?? 'Unnamed site'}</H1>
      </View>

      {d.samples.length > 1 ? <ProfileChart samples={d.samples} /> : <Muted>This dive has no depth profile.</Muted>}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tile label="Max depth" value={`${d.maxDepth.toFixed(1)} m`} />
        <Tile label="Avg depth" value={d.avgDepth !== undefined ? `${d.avgDepth.toFixed(1)} m` : '—'} />
        <Tile label="Dive time" value={`${Math.round(d.durationSec / 60)} min`} />
        <Tile label="Water" value={d.minTemp !== undefined ? `${d.minTemp.toFixed(0)}°C` : '—'} />
        <Tile label="Air use" value={s !== undefined ? `${s} L/min` : '—'} />
        <Tile label="Gas" value={gas ? (gas.he ? `Tx ${gas.o2}/${gas.he}` : gas.o2 === 21 ? 'Air' : `EAN${gas.o2}`) : '—'} />
        {tank?.startBar !== undefined && <Tile label="Tank" value={`${tank.startBar}→${tank.endBar ?? '?'} bar`} />}
      </View>

      <Card>
        <H2>Logged Debrief</H2>
        <Text style={{ color: C.text, fontSize: 15, lineHeight: 22 }}>
          {ascents.length
            ? `Your ascent hit ${Math.max(...ascents.map((a) => a.rate))} m/min ${ascents.length > 1 ? `${ascents.length} times` : 'once'}, above the 10 m/min most computers use. Slow that leg down. `
            : 'Ascent rates stayed under 10 m/min the whole way. '}
          {stop >= 170 ? `Safety stop held for ${Math.round(stop / 60)} min.` : d.maxDepth > 10 ? 'No full 3-minute safety stop between 3 and 6 m was found.' : ''}
          {s !== undefined ? ` Air use was ${s} L/min.` : ''}
        </Text>
        <Muted>A smarter AI debrief that compares this dive with your history comes in a later version.</Muted>
      </Card>

      <NavCard href={{ pathname: '/dive/after/[id]', params: { id: d.id } }} title="Photos and voice notes"
        sub={[
          d.photos?.length ? `${d.photos.length} photo${d.photos.length > 1 ? 's' : ''}` : '',
          d.voiceNote ? 'voice note' : '',
          d.species?.length ? `${d.species.length} species` : '',
        ].filter(Boolean).join(' · ') || 'Add photos, a voice note and what you saw'} />
      {!!d.photos?.length && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {d.photos.map((p) => (
            <Image key={p.id} source={{ uri: mediaUri(p.file) }} style={{ width: 88, height: 88, borderRadius: 12 }} contentFit="cover"
              accessibilityLabel={p.caption || 'Dive photo'} />
          ))}
        </ScrollView>
      )}

      <NavCard href={{ pathname: '/dive/buddy/[id]', params: { id: d.id } }} title="Swap with a buddy"
        sub={d.signatures?.length ? `Signed by ${d.signatures.map((x) => x.name).join(', ')}` : 'Show a code, scan theirs, and sign each other\'s logs'} />
      <NavCard href={{ pathname: '/dive/replay/[id]', params: { id: d.id } }} title="Replay in 3D" sub="Watch the dive play back, and turn it with your finger" />
      <NavCard href={{ pathname: '/dive/share/[id]', params: { id: d.id } }} title="Share this dive" sub="A picture card for Instagram, WhatsApp and friends" />

      {kits.length > 0 && (
        <Card>
          <H2>Gear kit</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {kits.map((k) => (
              <Chip key={k.id} label={k.name} on={d.kitId === k.id} onPress={async () => {
                const kitId = d.kitId === k.id ? undefined : k.id;
                await saveDive(db, { ...d, kitId });
                if (kitId) await setLastKit(kitId);
                await reload();
              }} />
            ))}
          </View>
          <Muted>Every item in the kit gets this dive counted for its service reminders.</Muted>
        </Card>
      )}

      {editing ? (
        <Card>
          <H2>Edit dive</H2>
          {(['site', 'buddy', 'species', 'notes'] as const).map((k) => (
            <View key={k} style={{ gap: 4 }}>
              <Muted>{k === 'species' ? 'Species seen (comma separated)' : k[0].toUpperCase() + k.slice(1)}</Muted>
              <TextInput value={form[k]} onChangeText={(v) => setForm({ ...form, [k]: v })} multiline={k === 'notes'}
                accessibilityLabel={k} placeholderTextColor={C.muted}
                style={{ backgroundColor: C.cardHi, color: C.text, borderRadius: 10, padding: 12, fontSize: 16, minHeight: k === 'notes' ? 90 : 46 }} />
            </View>
          ))}
          <Button title="Save" onPress={saveEdit} />
          <Button title="Cancel" kind="ghost" onPress={() => setEditing(false)} />
        </Card>
      ) : (
        <Card>
          <Row left="Buddy" right={d.buddy ?? '—'} />
          <Row left="Species" right={d.species?.length ? d.species.join(', ') : '—'} />
          {d.surfaceIntervalSec ? <Row left="Surface interval" right={`${Math.floor(d.surfaceIntervalSec / 3600)} h ${Math.round((d.surfaceIntervalSec % 3600) / 60)} min`} /> : null}
          {d.lat !== undefined && <Row left="Entry point" right={`${d.lat.toFixed(4)}, ${d.lon?.toFixed(4)}`} />}
          {d.notes ? <Text style={{ color: C.soft, fontSize: 15, lineHeight: 22, paddingTop: 8 }}>{d.notes}</Text> : null}
          <Button title="Edit dive" kind="ghost" onPress={startEdit} />
        </Card>
      )}

      {confirmDelete ? (
        <Card style={{ borderColor: C.coral, borderWidth: 1 }}>
          <Text style={{ color: C.text, fontSize: 15 }}>Delete this dive from your log? This can&apos;t be undone.</Text>
          <Button title="Delete dive" onPress={async () => {
            d.photos?.forEach((p) => discard(p.file));
            if (d.voiceNote) discard(d.voiceNote.file);
            await deleteDive(db, d.id); await reload(); router.back();
          }} />
          <Button title="Keep it" kind="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : (
        <Button title="Delete dive" kind="ghost" onPress={() => setConfirmDelete(true)} />
      )}
    </ScrollView>
  );
}
