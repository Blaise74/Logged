import Constants from 'expo-constants';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, Switch, Text, View } from 'react-native';
import { C } from '@/constants/palette';
import { NavCard } from '@/components/nav-card';
import { Button, Card, Field, H2, Muted, s as ui } from '@/components/ui';
import { getKv } from '@/lib/db';
import { setDiverName } from '@/lib/identity';
import { COLOURS, useAppearance, WALLPAPERS } from '@/lib/appearance';
import { CONTACT, OWNER } from '@/lib/legal';
import { useResetApp } from '@/lib/reset';
import { wipeEverything } from '@/lib/wipe';

export default function SettingsScreen() {
  const { appearance, night, setNight } = useAppearance();
  const db = useSQLiteContext();
  const resetApp = useResetApp();
  const [name, setName] = useState('');
  useEffect(() => { getKv<string>(db, 'diverName', '').then(setName); }, [db]);
  const deleteAll = () => Alert.alert(
    'Delete all your data?',
    'This deletes every dive, dive site, buddy, photo, voice note, gear item and setting from Logged on this phone. It can’t be undone. Export or share anything you want to keep first.',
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
      <NavCard href="/settings/appearance" title="Appearance" sub={current ? `${current} · wallpapers and colours` : 'Wallpapers and colours'} />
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
        <H2>Your data</H2>
        <Muted>Logged has no account and keeps nothing on a server, so all your data is here on this phone. Deleting the app also removes it.</Muted>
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
        <Muted>Logged {Constants.expoConfig?.version ?? ''}</Muted>
      </View>
    </ScrollView>
  );
}
