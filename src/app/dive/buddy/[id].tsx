import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { QrCode } from '@/components/qr';
import { SendOnline } from '@/components/pro-cards';
import { Button, Card, Field, H1, H2, Muted, Row } from '@/components/ui';
import { C } from '@/constants/palette';
import { encode, summary, verify } from '@/lib/buddy-core';
import { identity, setDiverName, type Identity } from '@/lib/identity';
import { useDives } from '@/lib/use-dives';

/** Show this dive as a signed code for a buddy to scan, and scan theirs back. */
export default function BuddySwapScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { dives } = useDives();
  const d = dives.find((x) => x.id === id);
  const [me, setMe] = useState<Identity>();
  const [nameDraft, setNameDraft] = useState('');
  const { width } = useWindowDimensions();
  const [failed, setFailed] = useState<string>();
  useEffect(() => { identity(db).then(setMe).catch((e: unknown) => setFailed(String(e))); }, [db]);
  const code = useMemo(() => (d && me?.name ? encode(d, me.name, me.secret, me.key) : ''), [d, me]);

  if (!d) return <View style={{ padding: 20 }}><Muted>Dive not found.</Muted></View>;
  if (failed) return <View style={{ padding: 20, gap: 8 }}><H1>Can&apos;t sign dives here</H1><Muted>This phone couldn&apos;t make a signing key. {failed}</Muted></View>;
  if (!me) return null;

  if (!me.name) {
    return (
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <H1>Swap with a buddy</H1>
        <Muted>First, the name your buddies will see on dives you sign. You only do this once.</Muted>
        <Field label="Your name" value={nameDraft} onChange={setNameDraft} placeholder="e.g. Blaise Shawe" />
        <Button title="Continue" disabled={!nameDraft.trim()} onPress={async () => {
          await setDiverName(db, nameDraft);
          setMe({ ...me, name: nameDraft.trim() });
        }} />
      </ScrollView>
    );
  }

  const size = Math.min(width - 40, 360);
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <View style={{ gap: 2 }}>
        <Muted>{d.site ?? 'Dive'} · {new Date(d.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</Muted>
        <H1>Swap with a buddy</H1>
      </View>
      <Text style={{ color: C.soft, fontSize: 15, lineHeight: 21 }}>
        Your buddy opens Logged, taps Scan a buddy&apos;s dive, and points their camera here. The dive goes into their log, signed by you. No internet needed.
      </Text>
      <View style={{ alignItems: 'center' }}><QrCode value={code} size={size} /></View>
      <Muted style={{ textAlign: 'center' }}>Signed as {me.name}. Turn your screen brightness up if it won&apos;t scan.</Muted>
      <Button title="Scan my buddy's code" onPress={() => router.push({ pathname: '/buddy/scan', params: { dive: d.id } })} />
      <SendOnline dive={d} />

      <Card>
        <H2>Signed by</H2>
        {d.signatures?.length ? d.signatures.map((s) => (
          <Row key={s.key} left={s.name} right={verify(summary(d), s.sig, s.key) ? '✓ Verified' : 'Signed for their copy'}
            rightColor={C.cyan} />
        )) : <Muted>No buddy has signed this dive yet. Scan their code and their signature is added here.</Muted>}
      </Card>
    </ScrollView>
  );
}
