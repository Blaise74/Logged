import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Button, Card, H1, Muted, Row } from '@/components/ui';
import { C } from '@/constants/palette';
import { shopVerified } from '@/lib/cloud/features';
import { useCloudFeature } from '@/lib/cloud/use-cloud';
import { getKv, setKv } from '@/lib/db';
import { stampFresh, type ReadStamp, type Stamp } from '@/lib/stamps-core';

/** What the scanner shows after reading a dive shop's stamp. */
export function StampResult({ read, onAgain }: { read: ReadStamp; onAgain: () => void }) {
  const db = useSQLiteContext();
  const state = useCloudFeature('stamps');
  const [shop, setShop] = useState<{ known: boolean; verified?: boolean } | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => { if (read.ok) shopVerified(read.stamp.key).then(setShop); }, [read]);

  if (!read.ok || !read.signed) {
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <H1>Can&apos;t use that stamp</H1>
        <Muted>{read.ok ? 'The stamp’s signature doesn’t check out.' : read.reason}</Muted>
        <Button title="Scan again" onPress={onAgain} />
      </View>
    );
  }
  const s = read.stamp;
  const fresh = stampFresh(s.date);
  const verified = !!shop?.known && !!shop.verified;
  const collect = async () => {
    const list = await getKv<Stamp[]>(db, 'stamps', []);
    const next = [...list.filter((x) => !(x.key === s.key && x.date === s.date)), { ...s, verified, at: new Date().toISOString() }];
    await setKv(db, 'stamps', next);
    setSaved(true);
  };
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
      <H1>{saved ? 'Stamped!' : s.shop}</H1>
      <Card>
        <Row left="Dive centre" right={s.shop} />
        {s.place ? <Row left="Where" right={s.place} /> : null}
        <Row left="Date" right={new Date(`${s.date}T12:00:00`).toLocaleDateString()} />
        <Row left="Verified centre" right={shop === null ? '…' : verified ? '✓ Yes' : 'Not yet'} rightColor={verified ? C.cyan : C.muted} />
      </Card>
      {!fresh ? <Muted>This stamp is from {s.date}. Stamps only count on the day of the dive.</Muted>
        : saved ? <Button title="See my stamp passport" onPress={() => router.replace('/me/stamps')} />
        : state === 'loading' || shop === null ? <ActivityIndicator color={C.cyan} />
        : state === 'ready' ? <Button title="Add to my stamp passport" onPress={collect} />
        : <><Muted>Collecting stamps is part of Logged Pro.</Muted><Button title="See Logged Pro" onPress={() => router.push('/pro')} /></>}
      <Button title={saved ? 'Done' : 'Cancel'} kind="ghost" onPress={saved ? () => router.back() : onAgain} />
    </ScrollView>
  );
}
