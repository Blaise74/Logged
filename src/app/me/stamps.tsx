import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, H2, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { useCloudFeature } from '@/lib/cloud/use-cloud';
import { getKv } from '@/lib/db';
import type { Stamp } from '@/lib/stamps-core';

/** Your stamp passport: every dive centre that stamped your log. */
export default function StampsScreen() {
  const db = useSQLiteContext();
  const state = useCloudFeature('stamps');
  const [stamps, setStamps] = useState<Stamp[]>([]);
  useFocusEffect(useCallback(() => { getKv<Stamp[]>(db, 'stamps', []).then(setStamps); }, [db]));
  const shops = new Set(stamps.map((s) => s.key)).size;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <View style={{ gap: 2 }}>
        <Muted>{stamps.length} {stamps.length === 1 ? 'stamp' : 'stamps'} from {shops} dive {shops === 1 ? 'centre' : 'centres'}</Muted>
        <Text style={ui.h1} accessibilityRole="header">Stamp passport</Text>
      </View>
      {state === 'ready' ? (
        <Button title="Scan a dive shop's stamp" onPress={() => router.push('/buddy/scan')} />
      ) : state === 'pro' ? (
        <Card style={{ gap: 10 }}>
          <Muted>Collect verified stamps from the dive centres you dive with. Part of Logged Pro.</Muted>
          <Button title="See Logged Pro" onPress={() => router.push('/pro')} />
        </Card>
      ) : state === 'soon' ? (
        <Card><Muted>Dive shop stamps are coming soon.</Muted></Card>
      ) : null}
      {stamps.length === 0 ? (
        <Card><Muted>After a dive, ask the dive centre to show their Logged stamp, and scan it here.</Muted></Card>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {[...stamps].sort((a, b) => b.date.localeCompare(a.date)).map((s) => (
            <View key={`${s.key}${s.date}`} style={{ width: '47%', aspectRatio: 1, borderRadius: 999, borderWidth: 3, borderColor: s.verified ? C.cyan : C.muted, borderStyle: s.verified ? 'solid' : 'dashed', alignItems: 'center', justifyContent: 'center', padding: 14, transform: [{ rotate: `${(s.sig.charCodeAt(0) % 11) - 5}deg` }] }}
              accessible accessibilityLabel={`${s.shop}${s.place ? `, ${s.place}` : ''}, ${s.date}${s.verified ? ', verified' : ''}`}>
              <Text style={{ color: s.verified ? C.cyan : C.soft, fontWeight: '800', fontSize: 15, textAlign: 'center' }} numberOfLines={3}>{s.shop.toUpperCase()}</Text>
              {s.place ? <Text style={{ color: C.muted, fontSize: 12, textAlign: 'center' }} numberOfLines={1}>{s.place}</Text> : null}
              <Text style={{ color: C.text, fontSize: 13, marginTop: 4 }}>{new Date(`${s.date}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
              {s.verified ? <Text style={{ color: C.cyan, fontSize: 11, fontWeight: '700' }}>✓ VERIFIED</Text> : null}
            </View>
          ))}
        </View>
      )}
      <H2>Run a dive centre?</H2>
      <Button title="Shop mode: show our stamp" kind="ghost" onPress={() => router.push('/settings/shop')} />
    </ScrollView>
  );
}
