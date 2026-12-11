import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { TWO_COLUMNS, useColumnWidth } from '@/components/backdrop';
import { NavCard } from '@/components/nav-card';
import { LogEditor } from '@/components/log-editor';
import { LogbookPage } from '@/components/logbook-page';
import { Button, Card, Chip, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { deleteDive, saveDive } from '@/lib/db';
import { fastAscents, safetyStopSec, sac } from '@/lib/dive-math';
import type { Dive } from '@/lib/types';
import { discard, mediaUri } from '@/lib/media';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';

export default function DiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const { kits, setLastKit } = useGear();
  const d = dives.find((x) => x.id === id);
  const wide = useColumnWidth() >= TWO_COLUMNS;
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Oldest first, so "up" is the dive before and "down" the dive after, as in a paper logbook.
  const order = useMemo(() => [...dives].sort((a, b) => a.start.localeCompare(b.start)), [dives]);
  const at = order.findIndex((x) => x.id === id);
  const prev = at > 0 ? order[at - 1] : undefined;
  const next = at >= 0 && at < order.length - 1 ? order[at + 1] : undefined;
  const go = (x?: Dive) => { if (x) { setEditing(false); setConfirmDelete(false); router.setParams({ id: x.id }); } };

  if (!d) return <View style={{ flex: 1, backgroundColor: 'transparent', padding: 20 }}><Muted>Dive not found.</Muted></View>;

  const s = sac(d);
  const ascents = fastAscents(d.samples);
  const stop = safetyStopSec(d.samples);

  const saveEdit = async (next: Dive) => {
    await saveDive(db, next);
    await reload();
    setEditing(false);
  };

  return (
    <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 48 }}>
      <Stack.Screen options={{
        title: `Dive ${d.number ?? ''}`,
        headerRight: () => (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            <Arrow label="Previous dive" glyph="▲" onPress={prev ? () => go(prev) : undefined} />
            <Arrow label="Next dive" glyph="▼" onPress={next ? () => go(next) : undefined} />
          </View>
        ),
      }} />

      {/* On an iPad the logbook page and profile sit on the left, the rest on the right. */}
      <View style={wide ? { flexDirection: 'row', gap: 16, alignItems: 'flex-start' } : { gap: 16 }}>
      <View style={wide ? { flex: 3, gap: 16 } : { gap: 16 }}>
      {editing ? (
        <LogEditor key={d.id} dive={d} onSave={saveEdit} onCancel={() => setEditing(false)} />
      ) : (
        <>
          <LogbookPage d={d} onSign={() => router.push({ pathname: '/dive/sign/[id]', params: { id: d.id } })} />
          <Button title="Edit logbook page" kind="ghost" onPress={() => setEditing(true)} />
        </>
      )}
      </View>
      <View style={wide ? { flex: 2, gap: 16 } : { gap: 16 }}>

      <Card>
        <H2>Logged Debrief</H2>
        <Text style={{ color: C.text, fontSize: 15, lineHeight: 22 }}>
          {ascents.length
            ? `Your ascent hit ${Math.max(...ascents.map((a) => a.rate))} m/min ${ascents.length > 1 ? `${ascents.length} times` : 'once'}, above the 10 m/min most computers use. Slow that leg down. `
            : 'Ascent rates stayed under 10 m/min the whole way. '}
          {stop >= 170 ? `Safety stop held for ${Math.round(stop / 60)} min.` : d.maxDepth > 10 ? 'No full 3-minute safety stop between 3 and 6 m was found.' : ''}
          {s !== undefined ? ` Air use was ${Math.round(s)} L/min.` : ''}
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
      </View>
      </View>
    </ScrollView>
  );
}

function Arrow({ label, glyph, onPress }: { label: string; glyph: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', opacity: !onPress ? 0.3 : pressed ? 0.6 : 1 })}>
      <Text style={{ color: C.text, fontSize: 16 }}>{glyph}</Text>
    </Pressable>
  );
}
