import { Link, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LoggedMark } from '@/components/logo';
import { NoFlyBanner } from '@/components/no-fly-banner';
import { Button, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { fmtDuration } from '@/lib/dive-math';
import { useDives } from '@/lib/use-dives';
import type { Dive } from '@/lib/types';

const dateLabel = (d: Dive) => {
  const dt = new Date(d.start.length === 19 ? d.start : d.start);
  return dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

export default function Logbook() {
  const { dives, loading } = useDives();
  const [q, setQ] = useState('');
  const total = dives.reduce((a, d) => a + d.durationSec, 0);
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return dives;
    return dives.filter((d) => [d.site, d.buddy, d.notes, ...(d.species ?? []), ...(d.tags ?? [])]
      .some((v) => v?.toLowerCase().includes(k)));
  }, [dives, q]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <FlatList
        data={shown}
        keyExtractor={(d) => d.id}
        contentContainerStyle={{ padding: 20, gap: 0, paddingBottom: 40 }}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <LoggedMark size={28} />
              <Text style={{ color: C.cyan, fontWeight: '800', fontSize: 18 }}>logged</Text>
              <Muted>· {dives.length} dives · {fmtDuration(total)} underwater</Muted>
            </View>
            <Text style={ui.h1} accessibilityRole="header">Logbook</Text>
            <TextInput value={q} onChangeText={setQ} placeholder="Search sites, buddies, species"
              placeholderTextColor={C.muted} style={st.search} accessibilityLabel="Search dives" />
            <NoFlyBanner dives={dives} />
          </View>
        }
        ListEmptyComponent={loading ? undefined : (
          <View style={{ gap: 12, paddingTop: 20 }}>
            <Text style={ui.h2}>No dives yet</Text>
            <Muted>Import a Garmin FIT file or a Shearwater, Suunto or Subsurface export, or add a dive by hand.</Muted>
            <Button title="Import from a watch" onPress={() => router.push('/import')} />
          </View>
        )}
        renderItem={({ item: d }) => (
          <Link href={`/dive/${d.id}`} asChild>
            <Pressable style={st.row} accessibilityRole="link">
              <Text style={st.num}>#{d.number ?? '–'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={st.site} numberOfLines={1}>{d.site ?? 'Unnamed site'}</Text>
                <Text style={st.meta} numberOfLines={1}>{dateLabel(d)}{d.source.device ? ` · ${d.source.device}` : ''}</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={st.depth}>{d.maxDepth.toFixed(1)} m</Text>
                <Text style={st.meta}>{Math.round(d.durationSec / 60)} min</Text>
              </View>
            </Pressable>
          </Link>
        )}
      />
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  search: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 12, height: 46, paddingHorizontal: 14, color: C.text, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line, minHeight: 60 },
  num: { width: 44, color: C.muted, fontSize: 15, textAlign: 'center' },
  site: { color: C.text, fontWeight: '600', fontSize: 16 },
  meta: { color: C.muted, fontSize: 13 },
  depth: { color: C.text, fontSize: 19, fontWeight: '700' },
});
