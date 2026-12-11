import { UNDER_TABS } from '@/components/site-map-shared';
import { router } from 'expo-router';
import { Column, TabBackdrop, TWO_COLUMNS, useColumnWidth } from '@/components/backdrop';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { HeaderButton, TabHeader } from '@/components/app-header';
import { MiniProfile } from '@/components/mini-profile';
import { NoFlyBanner } from '@/components/no-fly-banner';
import { TotalsStrip } from '@/components/totals-strip';
import { Button, Muted, s as ui } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { useDives } from '@/lib/use-dives';
import { clearSampleData, loadSampleData } from '@/lib/sample-data';
import { isSample } from '@/lib/sample-dives';
import { useGear } from '@/lib/use-gear';
import { useSQLiteContext } from 'expo-sqlite';
import type { Dive } from '@/lib/types';

const dateLabel = (d: Dive) => {
  const dt = new Date(d.start.length === 19 ? d.start : d.start);
  return dt.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};

export default function Logbook() {
  const { dives, loading, reload } = useDives();
  const db = useSQLiteContext();
  const samples = dives.filter(isSample);
  const gear = useGear();
  const addSamples = async () => { await loadSampleData(db); await Promise.all([reload(), gear.reload()]); };
  const clearSamples = async () => { await clearSampleData(db); await Promise.all([reload(), gear.reload()]); };
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const width = useColumnWidth();
  // On an iPad the dives sit in two columns of cards.
  const cols = width >= TWO_COLUMNS ? 2 : 1;
  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    if (!k) return dives;
    return dives.filter((d) => [d.site, d.buddy, d.notes, ...(d.species ?? []), ...(d.tags ?? [])]
      .some((v) => v?.toLowerCase().includes(k)));
  }, [dives, q]);
  // The preview shows the dive you tapped, or the newest one in view.
  const selected = shown.find((d) => d.id === selectedId) ?? shown[0];
  const open = (d: Dive) => router.push({ pathname: '/dive/[id]', params: { id: d.id } });

  return (
    <View style={{ flex: 1 }}>
      <TabBackdrop />
      <Column>
      <TabHeader title="Logbook" actions={<HeaderButton icon="upload" label="Import dives" onPress={() => router.push('/import')} />} />
      {selected && (
        <Pressable onPress={() => open(selected)} accessibilityRole="link"
          accessibilityLabel={`Open dive ${selected.number ?? ''} at ${selected.site ?? 'an unnamed site'}`} style={st.preview}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={st.meta} numberOfLines={1}>#{selected.number ?? '–'} · {dateLabel(selected)}</Text>
              <Text style={[st.site, { fontSize: 18 }]} numberOfLines={1}>{selected.site ?? 'Unnamed site'}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={st.depth}>{selected.maxDepth.toFixed(1)} m</Text>
              <Text style={st.meta}>{Math.round(selected.durationSec / 60)} min{selected.minTemp !== undefined ? ` · ${selected.minTemp.toFixed(0)}°` : ''}</Text>
            </View>
          </View>
          {selected.samples.length > 1
            ? <MiniProfile samples={selected.samples} width={width - 64} height={84} grid />
            : <View style={{ height: 84, justifyContent: 'center' }}><Muted>No depth profile for this dive.</Muted></View>}
          <Text style={{ color: C.cyan, fontSize: 13, fontWeight: '600' }}>Tap a dive below to preview it · tap here to open ›</Text>
        </Pressable>
      )}
      <FlatList
        key={cols}
        numColumns={cols}
        columnWrapperStyle={cols > 1 ? { gap: 12 } : undefined}
        data={shown}
        keyExtractor={(d) => d.id}
        contentContainerStyle={{ padding: 20, gap: 0, paddingBottom: 40 + UNDER_TABS }}
        ListHeaderComponent={
          <View style={{ gap: 14, marginBottom: 8 }}>
            {!q && <TotalsStrip dives={dives} />}
            <TextInput value={q} onChangeText={setQ} placeholder="Search sites, buddies, species"
              placeholderTextColor={C.muted} style={st.search} accessibilityLabel="Search dives" />
            <NoFlyBanner dives={dives} />
            {samples.length ? (
              <View style={st.sample}>
                <Muted style={{ flex: 1 }}>{samples.length === dives.length ? 'These are sample dives, so you can look around.' : 'Your logbook still has the sample dives.'}</Muted>
                <Button title="Remove samples" kind="ghost" onPress={clearSamples} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={loading ? undefined : (
          <View style={{ gap: 12, paddingTop: 20 }}>
            <Text style={ui.h2}>No dives yet</Text>
            <Muted>Import a Garmin FIT file or a Shearwater, Suunto or Subsurface export, or add a dive by hand.</Muted>
            <Button title="Import from a watch" onPress={() => router.push('/import')} />
            <Button title="Try sample dives" kind="ghost" onPress={addSamples} />
            <Muted style={{ fontSize: 12 }}>Ten made-up dives with buddies, signatures, certification cards and a gear locker, so you can explore. Remove them with one tap.</Muted>
          </View>
        )}
        renderItem={({ item: d }) => {
          const on = d.id === selected?.id;
          return (
            <Pressable style={[st.row, cols > 1 && st.cell, on && st.rowOn]} accessibilityRole="button" accessibilityState={{ selected: on }}
              accessibilityHint={on ? 'Opens the dive' : 'Shows its profile at the top'}
              onPress={() => (on ? open(d) : setSelectedId(d.id))} onLongPress={() => open(d)}>
              <Text style={st.num} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>#{d.number ?? '–'}</Text>
              <View style={{ flex: 1 }}>
                <Text style={st.site} numberOfLines={1}>{d.site ?? 'Unnamed site'}</Text>
                <Text style={st.meta} numberOfLines={1}>{dateLabel(d)}{d.source.device ? ` · ${d.source.device}` : ''}</Text>
              </View>
              <MiniProfile samples={d.samples} width={56} height={26} />
              <View style={{ alignItems: 'flex-end', minWidth: 58 }}>
                <Text style={st.depth}>{d.maxDepth.toFixed(1)} m</Text>
                <Text style={st.meta}>{Math.round(d.durationSec / 60)} min</Text>
              </View>
            </Pressable>
          );
        }}
      />
      </Column>
    </View>
  );
}

const st = themed(() => StyleSheet.create({
  sample: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.tint, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4 },
  search: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 12, height: 46, paddingHorizontal: 14, color: C.text, fontSize: 16 },
  preview: { backgroundColor: C.card, borderRadius: 16, padding: 12, marginHorizontal: 20, marginTop: 8, gap: 8, borderWidth: 1, borderColor: C.line },
  rowOn: { backgroundColor: C.card, borderRadius: 12 },
  cell: { flex: 1, maxWidth: '50%', paddingHorizontal: 10, borderRadius: 12, borderBottomWidth: 0, borderWidth: 1, borderColor: C.line, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line, minHeight: 60 },
  num: { width: 44, color: C.muted, fontSize: 15, textAlign: 'center' },
  site: { color: C.text, fontWeight: '600', fontSize: 16 },
  meta: { color: C.muted, fontSize: 13 },
  depth: { color: C.text, fontSize: 19, fontWeight: '700' },
}));
