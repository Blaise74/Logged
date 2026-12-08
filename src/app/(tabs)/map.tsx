import { router } from 'expo-router';
import { TabBackdrop } from '@/components/backdrop';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MiniProfile } from '@/components/mini-profile';
import { MAP_VIEWS, SiteMap, UNDER_TABS, type MapView } from '@/components/site-map';
import { Button, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { getKv, setKv } from '@/lib/db';
import { fmtDuration } from '@/lib/dive-math';
import { groupSites, plannedSites } from '@/lib/sites';
import { usePlanned } from '@/lib/use-planned';
import type { Dive } from '@/lib/types';
import { useDives } from '@/lib/use-dives';

const day = (d: Dive) => new Date(d.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function MapScreen() {
  const { dives } = useDives();
  const { planned, setPlanSite } = usePlanned();
  const { sites: dived, unplaced } = useMemo(() => groupSites(dives), [dives]);
  const sites = useMemo(() => [...dived, ...plannedSites(planned)], [dived, planned]);
  const [key, setKey] = useState<string | null>(null);
  const site = sites.find((x) => x.key === key);

  const close = () => setKey(null);

  // The chosen map view is remembered between visits.
  const db = useSQLiteContext();
  const [view, setView] = useState<MapView>('dark');
  const [picking, setPicking] = useState(false);
  useEffect(() => { getKv<MapView>(db, 'mapView', 'dark').then((v) => setView(MAP_VIEWS.some((x) => x.id === v) ? v : 'dark')); }, [db]);
  const pick = (v: MapView) => { setView(v); setPicking(false); setKv(db, 'mapView', v); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'transparent' }} edges={['top']}>
      <TabBackdrop />
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[ui.h1, { flex: 1 }]} accessibilityRole="header">Dive map</Text>
          <Pressable onPress={() => setPicking((x) => !x)} accessibilityRole="button" accessibilityLabel="Map view" accessibilityState={{ expanded: picking }} hitSlop={6}
            style={{ backgroundColor: C.card, borderRadius: 20, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', marginRight: 8 }}>
            <LayersIcon />
          </Pressable>
          <Pressable onPress={() => router.push({ pathname: '/plan/site/[id]', params: { id: 'new' } })} accessibilityRole="button" hitSlop={8}
            style={{ backgroundColor: C.card, borderRadius: 20, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' }}>
            <Text style={{ color: C.sand, fontSize: 15, fontWeight: '700' }}>★ Add a site</Text>
          </Pressable>
        </View>
        <Muted>
          {dived.length} {dived.length === 1 ? 'site' : 'sites'} dived{planned.length ? ` · ${planned.length} to dive` : ''} · {dives.length - unplaced} dives with a position
          {unplaced ? ` · ${unplaced} without` : ''}
        </Muted>
      </View>
      <View style={{ flex: 1 }}>
        <SiteMap sites={sites} selected={key} onSelect={setKey} underTabs={UNDER_TABS} view={view} />
        {picking && (
          <View style={st.picker} accessibilityRole="radiogroup" accessibilityLabel="Map view">
            <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }}>Map view</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {MAP_VIEWS.map((m) => {
                const on = m.id === view;
                return (
                  <Pressable key={m.id} onPress={() => pick(m.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    style={{ width: 104, gap: 4, alignItems: 'center' }}>
                    <View style={[st.thumb, { backgroundColor: THUMB[m.id][0], borderColor: on ? C.cyan : C.line, borderWidth: on ? 2 : 1 }]}>
                      <View style={{ position: 'absolute', right: -10, bottom: -14, width: 70, height: 46, borderRadius: 23, backgroundColor: THUMB[m.id][1] }} />
                      {m.id === 'hybrid' && <View style={{ position: 'absolute', left: 8, right: 8, top: 26, height: 2, backgroundColor: '#f1ede4' }} />}
                    </View>
                    <Text style={{ color: on ? C.cyan : C.soft, fontSize: 13, fontWeight: on ? '700' : '500' }}>{m.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        {site?.planned && (
          <View style={st.sheet}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={st.title} numberOfLines={1}>★ {site.name}</Text>
                <Muted>Want to dive{site.planned.depth !== undefined ? ` · about ${site.planned.depth} m` : ''}</Muted>
              </View>
              <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <Text style={{ color: C.muted, fontSize: 20 }}>✕</Text>
              </Pressable>
            </View>
            {site.planned.notes ? <Text style={{ color: C.soft, fontSize: 15, marginTop: 8 }} numberOfLines={3}>{site.planned.notes}</Text> : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
              <View style={{ flex: 2 }}><Button title="Plan a dive here" onPress={() => { setPlanSite(site.key); close(); router.navigate('/plan'); }} /></View>
              <View style={{ flex: 1 }}><Button title="Edit" kind="ghost" onPress={() => router.push({ pathname: '/plan/site/[id]', params: { id: site.planned!.id } })} /></View>
            </View>
          </View>
        )}
        {site && !site.planned && (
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

/** Little colour swatches that hint at each map view. */
const THUMB: Record<MapView, [string, string]> = {
  dark: ['#12324a', '#1e4560'], standard: ['#a9d3ea', '#f1ede4'], satellite: ['#0c3f5c', '#3a7a50'], hybrid: ['#0c3f5c', '#3a7a50'],
};

function LayersIcon() {
  // Two stacked diamonds, drawn with views so no icon font is needed.
  return (
    <View style={{ width: 22, height: 20 }} accessible={false}>
      <View style={{ position: 'absolute', left: 4, top: 7, width: 14, height: 14, borderWidth: 2, borderColor: C.cyan, transform: [{ rotate: '45deg' }, { scaleY: 0.6 }] }} />
      <View style={{ position: 'absolute', left: 4, top: 1, width: 14, height: 14, borderWidth: 2, borderColor: C.cyan, backgroundColor: C.card, transform: [{ rotate: '45deg' }, { scaleY: 0.6 }] }} />
    </View>
  );
}

const st = StyleSheet.create({
  picker: {
    position: 'absolute', right: 12, top: 8, backgroundColor: C.solid, borderRadius: 16, padding: 12, gap: 10,
    borderWidth: 1, borderColor: C.line, maxWidth: 252,
  },
  thumb: { width: 104, height: 60, borderRadius: 10, overflow: 'hidden' },
  sheet: {
    position: 'absolute', left: 12, right: 12, bottom: 12 + UNDER_TABS, backgroundColor: C.solid, borderRadius: 18,
    borderWidth: 1, borderColor: C.line, padding: 16,
  },
  title: { color: C.text, fontSize: 19, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line },
});
