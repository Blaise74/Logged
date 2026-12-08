import { router } from 'expo-router';
import { TabBackdrop } from '@/components/backdrop';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MiniProfile } from '@/components/mini-profile';
import { SiteMap, UNDER_TABS } from '@/components/site-map';
import { Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { fmtDuration } from '@/lib/dive-math';
import { groupSites } from '@/lib/sites';
import type { Dive } from '@/lib/types';
import { useDives } from '@/lib/use-dives';

const day = (d: Dive) => new Date(d.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function MapScreen() {
  const { dives } = useDives();
  const { sites, unplaced } = useMemo(() => groupSites(dives), [dives]);
  const [key, setKey] = useState<string | null>(null);
  const site = sites.find((x) => x.key === key);

  const close = () => setKey(null);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'transparent' }} edges={['top']}>
      <TabBackdrop />
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, gap: 2 }}>
        <Text style={ui.h1} accessibilityRole="header">Dive map</Text>
        <Muted>
          {sites.length} {sites.length === 1 ? 'site' : 'sites'} · {dives.length - unplaced} dives with a position
          {unplaced ? ` · ${unplaced} without` : ''}
        </Muted>
      </View>
      <View style={{ flex: 1 }}>
        <SiteMap sites={sites} selected={key} onSelect={setKey} underTabs={UNDER_TABS} />
        {site && (
          <View style={st.sheet}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={st.title} numberOfLines={1}>{site.name}</Text>
                <Muted>
                  {site.dives.length} {site.dives.length === 1 ? 'dive' : 'dives'} · deepest {site.deepest.toFixed(1)} m · last {day(site.dives[0])}
                </Muted>
              </View>
              <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <Text style={{ color: C.muted, fontSize: 20 }}>✕</Text>
              </Pressable>
            </View>
            <FlatList data={site.dives} keyExtractor={(d) => d.id} style={{ maxHeight: 220, marginTop: 8 }}
              renderItem={({ item: d }) => (
                <Pressable style={st.row} accessibilityRole="link"
                  onPress={() => router.push({ pathname: '/dive/[id]', params: { id: d.id } })}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.text, fontWeight: '600' }}>#{d.number ?? '–'} · {day(d)}</Text>
                    <Muted>{d.maxDepth.toFixed(1)} m · {fmtDuration(d.durationSec)}</Muted>
                  </View>
                  <MiniProfile samples={d.samples} width={64} height={28} maxDepth={site.deepest} />
                  <Text style={{ color: C.cyan, fontSize: 18 }}>›</Text>
                </Pressable>
              )} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  sheet: {
    position: 'absolute', left: 12, right: 12, bottom: 12 + UNDER_TABS, backgroundColor: C.solid, borderRadius: 18,
    borderWidth: 1, borderColor: C.line, padding: 16,
  },
  title: { color: C.text, fontSize: 19, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line },
});
