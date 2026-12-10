import Constants from 'expo-constants';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { AI_USES, getAiConsent, setAiConsent, type AiUse } from '@/lib/ai-consent';
import { getAppLock, lockName, setAppLock } from '@/lib/app-lock';
import { getAccount, type AccountInfo } from '@/lib/cloud/account';
import { TESTER_ALLOWED, usePro } from '@/lib/pro';
import { C } from '@/constants/palette';
import { NavCard } from '@/components/nav-card';
import { Button, Card, Field, H2, Muted, s as ui } from '@/components/ui';
import { getKv } from '@/lib/db';
import { setDiverName } from '@/lib/identity';
import { COLOURS, useAppearance, WALLPAPERS } from '@/lib/appearance';
import { THEMES } from '@/constants/palette';
import { CONTACT, OWNER } from '@/lib/legal';
import { useResetApp } from '@/lib/reset';
import { wipeEverything } from '@/lib/wipe';

/** One AI feature's yes, which the diver can take back here. */
function AiSwitch({ use }: { use: AiUse }) {
  const db = useSQLiteContext();
  const [on, setOn] = useState(false);
  useFocusEffect(useCallback(() => { getAiConsent(db, use).then(setOn); }, [db, use]));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 8 }}>
      <Text style={{ color: C.text, flex: 1 }}>{AI_USES[use].setting}</Text>
      <Switch value={on} accessibilityLabel={AI_USES[use].setting} trackColor={{ true: C.cyan }}
        onValueChange={async (v) => { setOn(v); await setAiConsent(db, use, v); }} />
    </View>
  );
}

export default function SettingsScreen() {
  const { appearance, night, setNight, themeId } = useAppearance();
  const db = useSQLiteContext();
  const resetApp = useResetApp();
  const [name, setName] = useState('');
  const { tester, setTester } = usePro();
  const taps = useRef({ n: 0, at: 0 });
  /** Tap the version seven times to switch tester Pro on or off (test builds only). */
  const onVersion = () => {
    if (!TESTER_ALLOWED) return;
    const now = Date.now();
    taps.current = { n: now - taps.current.at < 1500 ? taps.current.n + 1 : 1, at: now };
    if (taps.current.n < 7) return;
    taps.current.n = 0;
    setTester(!tester).then(() => {
      if (tester) Alert.alert('Tester Pro is off');
      else Alert.alert('Tester Pro is on', 'Every Pro screen is unlocked on this phone.', [{ text: 'OK' }, { text: 'See Pro', onPress: () => router.push('/pro') }]);
    });
  };
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [locked, setLocked] = useState(false);
  const [lockLabel, setLockLabel] = useState('Face ID');
  useEffect(() => { getKv<string>(db, 'diverName', '').then(setName); }, [db]);
  useFocusEffect(useCallback(() => { getAccount(db).then(setAccount); getAppLock(db).then(setLocked); lockName().then(setLockLabel); }, [db]));
  const deleteAll = () => Alert.alert(
    'Delete all your data?',
    'This deletes every dive, dive site, buddy, photo, voice note, gear item and setting from Logged on this phone, and your Logged Pro backup if you have one. It can’t be undone. Export or share anything you want to keep first.',
    [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete everything', style: 'destructive', onPress: async () => { await wipeEverything(db); resetApp(); } },
    ],
  );
  const current = appearance.kind === 'photo' ? 'My photo' : (appearance.kind === 'wallpaper' ? WALLPAPERS : COLOURS).find((x) => x.id === appearance.id)?.name;
  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 48 }}>
      <Text style={ui.h1} accessibilityRole="header">Settings</Text>
      <NavCard href="/pro" title="Logged Pro" sub="Forecasts, backup and sync, Garmin sync and more" />
      <NavCard href="/account" title="Your account" sub={account ? `Signed in as ${account.label}` : 'Sign in with Apple, Google or email to move to a new phone'} />
      <NavCard href="/cloud" title="Backup and sync" sub="Your logbook on all your phones, and Garmin" />
      <NavCard href="/export" title="Export logbook (PDF / CSV)" sub="PDF to save, share or print; CSV to fix or add data and import it back" />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <H2>Lock with {lockLabel}</H2>
            <Muted>Asks for {lockLabel} when you open Logged, and after 30 seconds away.</Muted>
          </View>
          <Switch value={locked} accessibilityLabel={`Lock with ${lockLabel}`} trackColor={{ true: C.cyan }} onValueChange={async (v) => {
            const problem = await setAppLock(db, v);
            if (problem === null) setLocked(v); else if (problem) Alert.alert('Couldn’t turn on the lock', problem);
          }} />
        </View>
      </Card>
      <NavCard href="/settings/appearance" title="Appearance" sub={themeId === 'deep' ? `Deep theme${current ? ` · ${current}` : ''}` : `${THEMES.find((t) => t.id === themeId)?.name} theme · change the look`} />
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <H2>Night mode</H2>
            <Muted>Turns the screen red, to keep your night vision on a night dive or a dark boat.</Muted>
          </View>
          <Switch value={night} onValueChange={setNight} accessibilityLabel="Night mode" trackColor={{ true: C.coral }} />
        </View>
      </Card>
      <Card>
        <H2>Your name</H2>
        <Field label="Shown on dives you sign for a buddy" value={name} onChange={(v) => { setName(v); setDiverName(db, v); }} placeholder="e.g. Blaise Shawe" />
      </Card>
      <Card>
        <H2>Works offline</H2>
        <Muted>Your log, gear and packing lists live on this phone, so Logged works on a boat with no signal. Nothing needs to sync.</Muted>
      </Card>
      <Card>
        <H2>AI features</H2>
        <Muted>Logged asks before anything goes to an AI service. Switch one off to stop sending.</Muted>
        {(Object.keys(AI_USES) as AiUse[]).map((use) => <AiSwitch key={use} use={use} />)}
      </Card>
      <Card>
        <H2>Your data</H2>
        <Muted>Unless you use Logged Pro’s backup, your data is only here on this phone, and deleting the app removes it. Signing in is optional and only helps a new phone get your backup.</Muted>
        <Button title="Delete all my data" kind="ghost" onPress={deleteAll} />
      </Card>
      <H2>About and legal</H2>
      <NavCard href="/legal/disclaimer" title="Safety disclaimer and E&OE" sub="Logged is a logbook, not a dive computer" />
      <NavCard href="/legal/privacy" title="Privacy policy" sub="Your logbook stays on your phone" />
      <NavCard href="/legal/terms" title="Terms of use" />
      <NavCard href="/legal/copyright" title="Copyright and credits" sub={`© 2026 ${OWNER}`} />
      <Card>
        <H2>Help and contact</H2>
        <Muted>Questions, problems or privacy requests: {CONTACT}</Muted>
      </Card>
      <View style={{ alignItems: 'center', paddingTop: 6 }}>
        <Pressable onPress={onVersion} hitSlop={12} accessible={false}>
          <Muted>Version {Constants.expoConfig?.version ?? ''} · build {(Platform.OS === 'android' ? Constants.expoConfig?.android?.versionCode : Constants.expoConfig?.ios?.buildNumber) ?? ''}{tester ? ' · tester Pro' : ''}</Muted>
        </Pressable>
      </View>
    </ScrollView>
  );
}
