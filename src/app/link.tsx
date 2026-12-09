import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { QrCode } from '@/components/qr';
import { Button, Card, H1, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { adoptKey, sendLink, startLink } from '@/lib/cloud/account';
import { cloudProblem } from '@/lib/cloud/client';
import { parseLinkQr } from '@/lib/cloud/vault';
import { useDives } from '@/lib/use-dives';

type Mode =
  | { kind: 'pick' }
  | { kind: 'show'; qr: string; poll: ReturnType<typeof startLink>['poll'] }
  | { kind: 'arrived'; secret: string; check: string }
  | { kind: 'scan' }
  | { kind: 'sent'; check: string }
  | { kind: 'done'; n: number };

const spaced = (c: string) => `${c.slice(0, 3)} ${c.slice(3)}`;

/**
 * Link a phone: the new phone shows a one-time code, the old phone scans it and
 * sends its key across, encrypted so only the new phone can open it. Both show
 * the same six digits, so you can check nobody got in the middle.
 */
export default function LinkScreen() {
  const db = useSQLiteContext();
  const { reload } = useDives();
  const { width } = useWindowDimensions();
  const [mode, setMode] = useState<Mode>({ kind: 'pick' });
  const [busy, setBusy] = useState(false);
  const [perm, ask] = useCameraPermissions();
  const scanned = useRef(false);

  // New phone: wait for the old phone, for up to 10 minutes.
  useEffect(() => {
    if (mode.kind !== 'show') return;
    let stop = false;
    const until = Date.now() + 10 * 60_000;
    const tick = async () => {
      if (stop) return;
      try {
        const r = await mode.poll();
        if (stop) return;
        if (r === 'bad') { Alert.alert('That didn’t work', 'The code from the other phone couldn’t be opened. Start again.'); setMode({ kind: 'pick' }); return; }
        if (r !== 'waiting') { setMode({ kind: 'arrived', ...r }); return; }
      } catch { /* keep trying while offline */ }
      if (Date.now() > until) { setMode({ kind: 'pick' }); return; }
      setTimeout(tick, 2000);
    };
    tick();
    return () => { stop = true; };
  }, [mode]);

  const onScan = async ({ data }: { data: string }) => {
    if (scanned.current) return;
    const link = parseLinkQr(data);
    if (!link) return;
    scanned.current = true;
    setBusy(true);
    try {
      const check = await sendLink(db, link);
      setMode({ kind: 'sent', check });
    } catch (e) {
      Alert.alert('That didn’t work', cloudProblem(e));
      scanned.current = false;
    } finally { setBusy(false); }
  };

  const accept = async (secret: string) => {
    setBusy(true);
    try {
      const n = await adoptKey(db, secret);
      await reload();
      setMode({ kind: 'done', n });
    } catch (e) {
      Alert.alert('That didn’t work', cloudProblem(e));
    } finally { setBusy(false); }
  };

  const size = Math.min(width - 80, 320);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <H1>Link a phone</H1>

      {mode.kind === 'pick' ? (
        <>
          <Muted>Bring your logbook to a new phone with your old phone next to it. Both phones need Logged and an internet connection.</Muted>
          <Card style={{ gap: 10 }}>
            <H2>This is my new phone</H2>
            <Muted>Shows a code for your old phone to scan.</Muted>
            <Button title="Show a code" onPress={() => { const l = startLink(); setMode({ kind: 'show', qr: l.qr, poll: l.poll }); }} />
          </Card>
          <Card style={{ gap: 10 }}>
            <H2>This is my old phone</H2>
            <Muted>Scan the code on your new phone to send your logbook across.</Muted>
            <Button title="Scan the new phone" kind="ghost" onPress={() => { scanned.current = false; setMode({ kind: 'scan' }); }} />
          </Card>
        </>
      ) : null}

      {mode.kind === 'show' ? (
        <Card style={{ gap: 12, alignItems: 'center' }}>
          <Muted>On your old phone, open Logged, go to Settings, then Your account, then Link another phone, and tap Scan the new phone.</Muted>
          <View style={{ backgroundColor: '#fff', padding: 12, borderRadius: 12 }}><QrCode value={mode.qr} size={size} /></View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><ActivityIndicator color={C.cyan} /><Muted>Waiting for your old phone…</Muted></View>
          <Button title="Cancel" kind="ghost" onPress={() => setMode({ kind: 'pick' })} />
        </Card>
      ) : null}

      {mode.kind === 'arrived' ? (
        <Card style={{ gap: 12 }}>
          <H2>Check the numbers match</H2>
          <Text style={{ color: C.text, fontSize: 40, fontWeight: '800', letterSpacing: 4, textAlign: 'center' }}>{spaced(mode.check)}</Text>
          <Muted>Your old phone shows a number too. If they match, bring your logbook here. Anything already on this phone stays and is added to it.</Muted>
          {busy ? <ActivityIndicator color={C.cyan} /> : <Button title="They match, bring my logbook" onPress={() => accept(mode.secret)} />}
          <Button title="They don’t match" kind="ghost" onPress={() => { Alert.alert('Nothing was changed', 'Start again with both phones next to each other.'); setMode({ kind: 'pick' }); }} />
        </Card>
      ) : null}

      {mode.kind === 'scan' ? (
        perm?.granted ? (
          <View style={{ gap: 12 }}>
            <View style={{ height: size + 60, borderRadius: 16, overflow: 'hidden' }}>
              <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={busy ? undefined : onScan} />
            </View>
            {busy ? <ActivityIndicator color={C.cyan} /> : <Muted>Point the camera at the code on your new phone.</Muted>}
            <Button title="Cancel" kind="ghost" onPress={() => setMode({ kind: 'pick' })} />
          </View>
        ) : (
          <Card style={{ gap: 10 }}>
            <Muted>Logged needs the camera to scan the code on your new phone.</Muted>
            <Button title="Allow the camera" onPress={ask} />
          </Card>
        )
      ) : null}

      {mode.kind === 'sent' ? (
        <Card style={{ gap: 12 }}>
          <H2>Sent. Check the numbers match</H2>
          <Text style={{ color: C.text, fontSize: 40, fontWeight: '800', letterSpacing: 4, textAlign: 'center' }}>{spaced(mode.check)}</Text>
          <Muted>Your new phone shows a number too. If they match, tap the button on the new phone. If they don’t, tap They don’t match there and nothing changes.</Muted>
          <Button title="Done" onPress={() => router.back()} />
        </Card>
      ) : null}

      {mode.kind === 'done' ? (
        <Card style={{ gap: 12 }}>
          <H2>Your logbook is here</H2>
          <Muted>{mode.n ? `${mode.n} item${mode.n === 1 ? '' : 's'} came across.` : 'This phone is linked. Back up on your old phone, then back up here, to bring everything across.'} Both phones now stay in sync through Backup and sync.</Muted>
          <Button title="Done" onPress={() => router.back()} />
        </Card>
      ) : null}
    </ScrollView>
  );
}
