import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Card, Chip, Muted, s as ui } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { lifeList, type LifeEntry } from '@/lib/species';
import { useDives } from '@/lib/use-dives';

type Sort = 'recent' | 'most' | 'rare' | 'az';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'recent', label: 'Recent' }, { id: 'most', label: 'Most seen' }, { id: 'rare', label: 'Rare' }, { id: 'az', label: 'A to Z' },
];
const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function meta(e: LifeEntry, year: string) {
  if (e.count === 1) return `${e.first.startsWith(year) ? 'New this year' : 'Seen once'}${e.lastSite ? ` · ${e.lastSite}` : ''}`;
  return `Seen ${e.count} times${e.lastSite ? ` · ${e.lastSite}` : ''}`;
}

export default function LifeScreen() {
  const { dives } = useDives();
  const [sort, setSort] = useState<Sort>('recent');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = useMemo(() => lifeList(dives), [dives]);
  const year = String(new Date().getFullYear());
  const newThisYear = list.filter((e) => e.first.startsWith(year)).length;

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    const xs = t ? list.filter((e) => e.name.toLowerCase().includes(t)) : [...list];
    if (sort === 'recent') xs.sort((a, b) => (a.last < b.last ? 1 : -1));
    if (sort === 'most') xs.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    if (sort === 'rare') xs.sort((a, b) => a.count - b.count || (a.last < b.last ? 1 : -1));
    if (sort === 'az') xs.sort((a, b) => a.name.localeCompare(b.name));
    return xs;
  }, [list, sort, q]);

  const byId = useMemo(() => new Map(dives.map((d) => [d.id, d])), [dives]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 12 }} keyboardDismissMode="on-drag">
      <View style={{ gap: 2 }}>
        <Muted>{list.length} species{newThisYear ? ` · ${newThisYear} new this year` : ''}</Muted>
        <Text style={ui.h1} accessibilityRole="header">Life list</Text>
      </View>
      {list.length === 0 ? (
        <Card>
          <Muted>
            Nothing here yet. Open a dive, tap Photos and voice notes, and add what you saw. Every species you log builds this list.
          </Muted>
        </Card>
      ) : (
        <>
          <TextInput value={q} onChangeText={setQ} placeholder="Search species" placeholderTextColor={C.muted} style={ui.input} accessibilityLabel="Search species" />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {SORTS.map((x) => <Chip key={x.id} label={x.label} on={sort === x.id} onPress={() => setSort(x.id)} />)}
          </View>
          <View style={st.grid}>
            {shown.map((e) => {
              const on = open === e.name;
              return (
                <Pressable key={e.name} onPress={() => setOpen(on ? null : e.name)} style={[st.cell, on && st.cellOn]}
                  accessibilityRole="button" accessibilityState={{ expanded: on }} accessibilityLabel={`${e.name}, ${meta(e, year)}`}>
                  <Text style={{ color: C.text, fontWeight: '600', fontSize: 15 }} numberOfLines={on ? undefined : 1}>{e.name}</Text>
                  <Text style={{ color: C.muted, fontSize: 13 }} numberOfLines={on ? undefined : 1}>{meta(e, year)}</Text>
                  {on && (
                    <View style={{ gap: 2, marginTop: 6 }}>
                      {[...e.diveIds].reverse().slice(0, 12).map((id) => {
                        const d = byId.get(id);
                        if (!d) return null;
                        return (
                          <Pressable key={id} onPress={() => router.push({ pathname: '/dive/[id]', params: { id } })} accessibilityRole="link" style={{ paddingVertical: 6 }}>
                            <Text style={{ color: C.cyan, fontSize: 14 }}>#{d.number ?? '–'} · {day(d.start)} ›</Text>
                          </Pressable>
                        );
                      })}
                      <Muted style={{ fontSize: 12 }}>First seen {day(e.first)}</Muted>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </>
      )}
      <Muted style={{ fontSize: 12 }}>Naming a fish from a photo needs an online AI service, so it isn&apos;t in this version.</Muted>
    </ScrollView>
  );
}

const st = themed(() => StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%', flexGrow: 1, backgroundColor: C.card, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, gap: 2 },
  cellOn: { width: '100%', borderWidth: 1, borderColor: C.lineHi },
}));
