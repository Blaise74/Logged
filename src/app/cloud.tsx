import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { Button, Card, H2, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { syncNow } from '@/lib/cloud/backup';
import { cloudProblem } from '@/lib/cloud/client';
import { parseRecoveryCode, publicKeyOf, recoveryCode } from '@/lib/cloud/core';
import { garminConnectUrl, garminDisconnect, garminPull, garminStatus } from '@/lib/cloud/features';
import { useCloudFeature } from '@/lib/cloud/use-cloud';
import { addDives, getKv, setKv, sortOutDuplicates } from '@/lib/db';
import { identity, restoreIdentity } from '@/lib/identity';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';
import { proLogIn } from '@/lib/pro';

/** Backup and sync, the recovery code, and Garmin. All Logged Pro. */
export default function CloudScreen() {
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const { lastKitId } = useGear();
  const backup = useCloudFeature('backup');
  const garmin = useCloudFeature('garmin');
  const [auto, setAuto] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [typed, setTyped] = useState('');
  const [linked, setLinked] = useState<boolean | null>(null);

  useEffect(() => {
    getKv<boolean>(db, 'cloudAuto', false).then(setAuto);
    getKv<string | null>(db, 'cloudLastSync', null).then(setLast);
  }, [db]);
  const refreshGarmin = useCallback(() => {
    if (garmin === 'ready') garminStatus(db).then((s) => setLinked(s.linked)).catch(() => setLinked(null));
  }, [db, garmin]);
  useEffect(refreshGarmin, [refreshGarmin]);

  const run = async (what: string, fn: () => Promise<void>) => {
    setBusy(what);
    try { await fn(); } catch (e) { Alert.alert('That didn’t work', cloudProblem(e)); } finally { setBusy(null); }
  };

  const sync = () => run('sync', async () => {
    const r = await syncNow(db);
    await reload();
    setLast(r.at);
    Alert.alert('All backed up', r.received ? `${r.received} change${r.received === 1 ? '' : 's'} came in from your other phones.` : 'Your logbook is safely backed up.');
  });

  const restore = () => {
    const secret = parseRecoveryCode(typed);
    if (!secret) { Alert.alert('That code isn’t right', 'A recovery code has 64 letters and numbers. Check it and try again.'); return; }
    Alert.alert('Restore from your backup?', 'This phone will use your recovery code from now on, and your backed-up logbook is added to it.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Restore', onPress: () => run('restore', async () => {
        await restoreIdentity(db, secret, publicKeyOf(secret));
        await proLogIn(publicKeyOf(secret));
        const r = await syncNow(db);
        await reload();
        setLast(r.at);
        setRestoring(false);
        setTyped('');
        Alert.alert('Restored', `${r.received} item${r.received === 1 ? '' : 's'} came back from your backup.`);
      }) },
    ]);
  };

  const connectGarmin = () => run('garmin', async () => {
    const url = await garminConnectUrl(db);
    const res = await WebBrowser.openAuthSessionAsync(url, 'logged://garmin');
    if (res.type === 'success' && res.url.includes('result=linked')) Alert.alert('Garmin is linked', 'New dives from your Garmin will show up here. Tap Get new dives after a dive.');
    refreshGarmin();
  });
  const pullGarmin = () => run('garmin', async () => {
    const parsed = await garminPull(db);
    const { fresh } = sortOutDuplicates(parsed, dives);
    if (fresh.length) {
      await addDives(db, fresh, dives, lastKitId);
      await reload();
    }
    Alert.alert(fresh.length ? `${fresh.length} new dive${fresh.length === 1 ? '' : 's'} added` : 'No new dives', fresh.length ? 'They’re in your logbook.' : 'Nothing new from your Garmin yet.');
  });

  if (backup === 'loading') return <ActivityIndicator color={C.cyan} style={{ padding: 40 }} />;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={ui.h1} accessibilityRole="header">Backup and sync</Text>

      {backup === 'soon' ? (
        <Card style={{ gap: 8 }}>
          <H2>Coming soon</H2>
          <Muted>Cloud backup isn’t switched on yet. Your logbook is safe on this phone in the meantime.</Muted>
        </Card>
      ) : backup === 'pro' ? (
        <Card style={{ gap: 10 }}>
          <H2>Part of Logged Pro</H2>
          <Muted>Back up your whole logbook, encrypted so only your phones can read it, and keep it the same on every phone.</Muted>
          <Button title="See Logged Pro" onPress={() => router.push('/pro')} />
        </Card>
      ) : (
        <>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <H2>Back up on its own</H2>
                <Muted>Each time you open Logged.</Muted>
              </View>
              <Switch value={auto} onValueChange={(v) => { setAuto(v); setKv(db, 'cloudAuto', v); }} accessibilityLabel="Back up on its own" trackColor={{ true: C.cyan }} />
            </View>
            <Muted>{last ? `Last backed up ${new Date(last).toLocaleString()}.` : 'Not backed up yet.'}</Muted>
            {busy === 'sync' ? <ActivityIndicator color={C.cyan} style={{ padding: 12 }} /> : <Button title="Back up now" onPress={sync} />}
            <Muted style={{ fontSize: 12 }}>Dives, gear, kits, packing lists and settings are encrypted on this phone before they’re sent. Photos and voice notes stay on this phone for now.</Muted>
          </Card>

          <Card style={{ gap: 10 }}>
            <H2>Your recovery code</H2>
            <Muted>Write this down and keep it somewhere safe. It restores your backup on a new phone even if you can’t sign in or forget your backup password. Nobody else, including Logged, can read your backup without it.</Muted>
            {code ? (
              <Text selectable style={{ color: C.text, fontSize: 17, fontFamily: 'Menlo', lineHeight: 26 }}>{code}</Text>
            ) : (
              <Button title="Show my recovery code" kind="ghost" onPress={async () => setCode(recoveryCode((await identity(db)).secret))} />
            )}
          </Card>

          <Card style={{ gap: 10 }}>
            <H2>New phone?</H2>
            {restoring ? (
              <>
                <TextInput value={typed} onChangeText={setTyped} placeholder="XXXX-XXXX-…" placeholderTextColor={C.muted} autoCapitalize="characters" autoCorrect={false}
                  multiline style={{ color: C.text, fontSize: 16, fontFamily: 'Menlo', borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 80 }}
                  accessibilityLabel="Recovery code" />
                {busy === 'restore' ? <ActivityIndicator color={C.cyan} /> : <Button title="Restore my logbook" onPress={restore} />}
                <Button title="Cancel" kind="ghost" onPress={() => { setRestoring(false); setTyped(''); }} />
              </>
            ) : (
              <>
                <Muted>Sign in, or scan a code from your old phone, to bring your logbook across. You can also type the recovery code from your old phone.</Muted>
                <Button title="Sign in" onPress={() => router.push('/account')} />
                <Button title="Link with my old phone" kind="ghost" onPress={() => router.push('/link')} />
                <Button title="Restore with a recovery code" kind="ghost" onPress={() => setRestoring(true)} />
              </>
            )}
          </Card>
        </>
      )}

      <H2>Garmin</H2>
      {garmin === 'ready' ? (
        <Card style={{ gap: 10 }}>
          <Muted>{linked ? 'Your Garmin account is linked. New dives wait here until you pick them up.' : 'Link your Garmin account and new dives from your Garmin arrive on their own.'}</Muted>
          {busy === 'garmin' ? <ActivityIndicator color={C.cyan} /> : linked ? (
            <>
              <Button title="Get new dives" onPress={pullGarmin} />
              <Button title="Unlink Garmin" kind="ghost" onPress={() => run('garmin', async () => { await garminDisconnect(db); refreshGarmin(); })} />
            </>
          ) : <Button title="Link my Garmin" onPress={connectGarmin} />}
        </Card>
      ) : (
        <Card style={{ gap: 8 }}>
          <Muted>{garmin === 'pro' ? 'Garmin sync is part of Logged Pro.' : 'Garmin sync is coming soon. Until then, import your Garmin dives from a .fit file.'}</Muted>
        </Card>
      )}
    </ScrollView>
  );
}
