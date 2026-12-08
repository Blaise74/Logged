import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useRef, useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { Button, Card, H1, Muted, Row } from '@/components/ui';
import { C } from '@/constants/palette';
import { decode, findMatch, withSignature, type Decoded } from '@/lib/buddy-core';
import { newId, saveDive } from '@/lib/db';
import { useDives } from '@/lib/use-dives';
import { StampResult } from '@/components/stamp-result';
import { DropResult } from '@/components/drop-result';
import { DROP_PREFIX } from '@/lib/drop-core';
import { readStamp, STAMP_PREFIX, type ReadStamp } from '@/lib/stamps-core';

type Done = { diveId: string; added: boolean; name: string };

/** Scan a buddy's dive code: add their dive to your log, or their signature to yours. */
export default function ScanScreen() {
  const { dive: wanted } = useLocalSearchParams<{ dive?: string }>();
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const [perm, ask] = useCameraPermissions();
  const [found, setFound] = useState<Decoded>();
  const [done, setDone] = useState<Done>();
  const [stamp, setStamp] = useState<ReadStamp>();
  const [drop, setDrop] = useState<string>();
  const busy = useRef(false);

  const onScan = ({ data }: { data: string }) => {
    if (busy.current || found || stamp || drop) return;
    busy.current = true;
    if (data.startsWith(DROP_PREFIX)) setDrop(data);
    else if (data.startsWith(STAMP_PREFIX)) setStamp(readStamp(data));
    else setFound(decode(data));
  };
  const again = () => { setFound(undefined); setStamp(undefined); setDrop(undefined); busy.current = false; };

  if (stamp) return <StampResult read={stamp} onAgain={again} />;
  if (drop) return <DropResult code={drop} onAgain={again} />;

  if (done) {
    return (
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <H1>{done.added ? 'Dive added' : 'Signed'}</H1>
        <Text style={{ color: C.soft, fontSize: 16, lineHeight: 23 }}>
          {done.added ? `${done.name}'s dive is in your log, signed by ${done.name}.` : `${done.name} has signed your dive.`}{' '}
          Now let {done.name} scan your code, so they get your signature too.
        </Text>
        <Button title="Show my code" onPress={() => router.replace({ pathname: '/dive/buddy/[id]', params: { id: done.diveId } })} />
        <Button title="Open the dive" kind="ghost" onPress={() => router.replace({ pathname: '/dive/[id]', params: { id: done.diveId } })} />
      </ScrollView>
    );
  }

  if (found) {
    if (!found.ok) {
      return (
        <View style={{ padding: 20, gap: 14 }}>
          <H1>Can&apos;t use that code</H1>
          <Muted>{found.reason}</Muted>
          <Button title="Scan again" onPress={again} />
        </View>
      );
    }
    const { payload: p, dive: theirs, verified } = found;
    const mine = (wanted && dives.find((x) => x.id === wanted && findMatch([x], theirs.start))) || findMatch(dives, theirs.start);
    const when = new Date(theirs.start).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    const accept = async () => {
      if (mine) {
        await saveDive(db, withSignature(mine, p));
        await reload();
        setDone({ diveId: mine.id, added: false, name: p.n });
      } else {
        const number = dives.reduce((m, d) => Math.max(m, d.number ?? 0), 0) + 1;
        const id = newId();
        await saveDive(db, withSignature({ ...theirs, id, number, buddy: undefined }, p));
        await reload();
        setDone({ diveId: id, added: true, name: p.n });
      }
    };
    return (
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
        <H1>{p.n}&apos;s dive</H1>
        <Card>
          <Row left="Site" right={theirs.site ?? '—'} />
          <Row left="When" right={when} />
          <Row left="Max depth" right={`${theirs.maxDepth.toFixed(1)} m`} />
          <Row left="Dive time" right={`${Math.round(theirs.durationSec / 60)} min`} />
          <Row left="Signature" right={verified ? '✓ Checks out' : '✕ Does not match'} rightColor={verified ? C.cyan : C.coral} />
        </Card>
        {!verified && <Text style={{ color: C.coral, fontSize: 15 }}>The details don&apos;t match the signature, so the code may have been changed. You can still add the dive, but it won&apos;t count as signed.</Text>}
        {mine ? (
          <Muted>This matches your dive #{mine.number ?? '–'}{mine.site ? ` at ${mine.site}` : ''}. {p.n}&apos;s signature goes on your dive; your own profile and numbers stay as they are.</Muted>
        ) : (
          <Muted>You don&apos;t have this dive yet, so it&apos;s added to your log with {p.n}&apos;s depth profile.</Muted>
        )}
        <Button title={mine ? `Add ${p.n}'s signature` : 'Add to my log'} onPress={accept} />
        <Button title="Cancel" kind="ghost" onPress={again} />
      </ScrollView>
    );
  }

  if (!perm) return null;
  if (!perm.granted) {
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <H1>Scan a buddy&apos;s dive</H1>
        <Muted>Logged needs the camera to read your buddy&apos;s code. Nothing is recorded or sent anywhere.</Muted>
        {perm.canAskAgain ? <Button title="Allow camera" onPress={ask} /> : <Button title="Open Settings" onPress={() => Linking.openSettings()} />}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 260, height: 260, borderRadius: 24, borderWidth: 4, borderColor: C.cyan }} />
        <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700', marginTop: 20, textShadowColor: '#000', textShadowRadius: 6 }}>Point at your buddy&apos;s dive code</Text>
      </View>
    </View>
  );
}
