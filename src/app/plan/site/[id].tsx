import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Pressable, ScrollView, Text, View } from 'react-native';
import { PointPicker } from '@/components/point-picker';
import type { LatLon } from '@/components/point-picker-shared';
import { Button, Card, Field, H1, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { num } from '@/lib/dates';
import { newId } from '@/lib/db';
import { searchPlaces, type Place } from '@/lib/geocode';
import { plannedKey, usePlanned } from '@/lib/use-planned';

/** Add or edit a site you want to dive: name, where it is, and how deep. */
export default function PlannedSiteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { planned, savePlanned, removePlanned, setPlanSite } = usePlanned();
  const existing = planned.find((x) => x.id === id);
  const [name, setName] = useState(existing?.name ?? '');
  const [depth, setDepth] = useState(existing?.depth !== undefined ? String(existing.depth) : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [point, setPoint] = useState<LatLon | undefined>(existing ? { lat: existing.lat, lon: existing.lon } : undefined);
  const [center, setCenter] = useState<LatLon>();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; places: Place[] | null }>();

  useEffect(() => {
    if (q.trim().length < 2) return;
    const ac = new AbortController();
    const t = setTimeout(() => {
      searchPlaces(q, ac.signal).then((places) => setFound({ q, places })).catch(() => { if (!ac.signal.aborted) setFound({ q, places: null }); });
    }, 350);
    return () => { clearTimeout(t); ac.abort(); };
  }, [q]);
  const results = found?.q === q ? found.places : undefined;

  const save = async (andPlan: boolean) => {
    if (!name.trim() || !point) return;
    const site = {
      id: existing?.id ?? newId(), name: name.trim(), lat: point.lat, lon: point.lon,
      depth: num(depth), notes: notes.trim() || undefined, added: existing?.added ?? new Date().toISOString(),
    };
    await savePlanned(site);
    if (andPlan) {
      setPlanSite(plannedKey(site.id));
      router.dismissTo('/plan');
    } else router.back();
  };

  const ready = !!name.trim() && !!point;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <View style={{ gap: 2 }}>
        <Muted>Somewhere you want to dive</Muted>
        <H1>{existing ? 'Edit site' : 'Add a site'}</H1>
      </View>
      <Field label="Site name" value={name} onChange={setName} placeholder="e.g. Aliwal Shoal, Cathedral" />

      <Card>
        <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>Where is it?</Text>
        <Field label="Find a town, island or reef" value={q} onChange={setQ} placeholder="e.g. Umkomaas" />
        {q.trim().length >= 2 && results === undefined && <ActivityIndicator color={C.cyan} />}
        {q.trim().length >= 2 && results === null && <Muted>Search needs a connection. You can still tap the map.</Muted>}
        {q.trim().length >= 2 && results?.length === 0 && <Muted>Nothing found. Try a nearby town, then tap the exact spot.</Muted>}
        {q.trim().length >= 2 && results?.slice(0, 5).map((p) => (
          <Pressable key={`${p.lat},${p.lon}`} accessibilityRole="button"
            onPress={() => { Keyboard.dismiss(); setCenter({ lat: p.lat, lon: p.lon }); setQ(''); if (!name.trim()) setName(p.name); }}
            style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }}>
            <Text style={{ color: C.text, fontSize: 16 }}>{p.name}</Text>
            {p.detail ? <Muted>{p.detail}</Muted> : null}
          </Pressable>
        ))}
        <PointPicker point={point} center={center} onPick={setPoint} />
        <Muted>{point ? `Pin at ${point.lat.toFixed(4)}, ${point.lon.toFixed(4)}. Tap the map to move it.` : 'Tap the map where the site is.'}</Muted>
      </Card>

      <Field label="Expected depth (m)" value={depth} onChange={setDepth} keyboard="decimal-pad" placeholder="e.g. 18" />
      <Field label="Notes" value={notes} onChange={setNotes} multiline placeholder="Operator, entry, what to look for" />

      <Button title="Save and plan a dive here" disabled={!ready} onPress={() => save(true)} />
      <Button title="Save for later" kind="ghost" disabled={!ready} onPress={() => save(false)} />
      {!ready ? <Muted style={{ textAlign: 'center' }}>Add a name and a pin to save.</Muted> : null}
      {existing && (
        <Button title="Remove this site" kind="ghost" onPress={() => Alert.alert('Remove this site?', `${existing.name} comes off your list of sites to dive.`, [
          { text: 'Keep it', style: 'cancel' },
          { text: 'Remove', style: 'destructive', onPress: async () => { await removePlanned(existing.id); router.back(); } },
        ])} />
      )}
    </ScrollView>
  );
}
