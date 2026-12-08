import { router } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { H1, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { groupSites, type Site } from '@/lib/sites';
import { useDives } from '@/lib/use-dives';
import { plannedKey, usePlanned } from '@/lib/use-planned';

function Row({ site, on, sub, onPress, onEdit }: { site: { key: string; name: string }; on: boolean; sub: string; onPress: () => void; onEdit?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: on ? C.cardHi : C.card, borderRadius: 14, borderWidth: on ? 1 : 0, borderColor: C.cyan }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, padding: 14, minHeight: 56 }}>
        <Text style={{ color: on ? C.cyan : C.text, fontSize: 17, fontWeight: '700' }} numberOfLines={1}>{site.name}</Text>
        <Muted>{sub}</Muted>
      </Pressable>
      {onEdit && (
        <Pressable onPress={onEdit} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Edit ${site.name}`} style={{ padding: 14 }}>
          <Text style={{ color: C.muted, fontSize: 15, fontWeight: '600' }}>Edit</Text>
        </Pressable>
      )}
    </View>
  );
}

const last = (s: Site) => new Date(s.dives[0].start).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

/** Choose where the next dive is: a site you want to dive, or one you've dived. */
export default function PickSiteScreen() {
  const { dives } = useDives();
  const { planned, planSite, setPlanSite } = usePlanned();
  const dived = useMemo(() => [...groupSites(dives).sites].sort((a, b) => (a.dives[0].start < b.dives[0].start ? 1 : -1)), [dives]);
  const pick = (key: string) => { setPlanSite(key); router.back(); };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 10, paddingBottom: 60 }}>
      <H1>Where are you diving?</H1>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6 }}>
        <H2>Want to dive</H2>
        <Pressable onPress={() => router.push({ pathname: '/plan/site/[id]', params: { id: 'new' } })} accessibilityRole="button" hitSlop={8}
          style={{ minHeight: 44, justifyContent: 'center', paddingLeft: 12 }}>
          <Text style={{ color: C.cyan, fontSize: 16, fontWeight: '700' }}>+ Add a site</Text>
        </Pressable>
      </View>
      {planned.length ? planned.map((p) => (
        <Row key={p.id} site={{ key: plannedKey(p.id), name: p.name }} on={planSite === plannedKey(p.id)}
          sub={p.depth !== undefined ? `Planned · about ${p.depth} m` : 'Planned'}
          onPress={() => pick(plannedKey(p.id))} onEdit={() => router.push({ pathname: '/plan/site/[id]', params: { id: p.id } })} />
      )) : <Muted>Add a site before you&apos;ve dived it: you get its forecast, and a pin on your dive map.</Muted>}

      <H2>Dived before</H2>
      {dived.length ? dived.map((s) => (
        <Row key={s.key} site={s} on={planSite === s.key}
          sub={`${s.dives.length} ${s.dives.length === 1 ? 'dive' : 'dives'} · deepest ${s.deepest.toFixed(0)} m · last ${last(s)}`}
          onPress={() => pick(s.key)} />
      )) : <Muted>Sites from dives with a GPS position show up here.</Muted>}
    </ScrollView>
  );
}
