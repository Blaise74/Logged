import * as LocalAuthentication from 'expo-local-authentication';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import { BrandLockup, useCoverStatusBar } from '@/components/logo';
import { Button, Muted } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { getKv, setKv } from './db';

/** How long Logged can sit in the background before it asks again. */
const GRACE_MS = 30_000;

const listeners = new Set<(on: boolean) => void>();

/** What the phone calls its unlock: Face ID, Touch ID, fingerprint, or passcode. */
export async function lockName(): Promise<string> {
  try {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    const ios = Platform.OS === 'ios';
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return ios ? 'Face ID' : 'face unlock';
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return ios ? 'Touch ID' : 'fingerprint';
  } catch { /* fall through */ }
  return 'your passcode';
}

export const getAppLock = (db: Parameters<typeof getKv>[0]) => getKv<boolean>(db, 'appLock', false);

/** Turns the lock on or off. Turning it on checks the phone can unlock first. Returns a problem, or null. */
export async function setAppLock(db: Parameters<typeof setKv>[0], on: boolean): Promise<string | null> {
  if (on) {
    const enrolled = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
    const level = await LocalAuthentication.getEnrolledLevelAsync();
    if (!enrolled && level === LocalAuthentication.SecurityLevel.NONE) return 'Set up a passcode, Face ID or fingerprint on this phone first.';
    const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Turn on the Logged lock' });
    if (!r.success) return r.error === 'user_cancel' || r.error === 'system_cancel' ? '' : 'That didn’t unlock. Try again.';
  }
  await setKv(db, 'appLock', on);
  for (const l of listeners) l(on);
  return null;
}

/** Covers the app until the diver unlocks it, at launch and after 30 seconds away. */
export function AppLock() {
  const db = useSQLiteContext();
  const [locked, setLocked] = useState(false);
  const [name, setName] = useState('Face ID');
  const on = useRef(false);
  const away = useRef<number | null>(null);
  const asking = useRef(false);

  const unlock = useCallback(async () => {
    if (asking.current) return;
    asking.current = true;
    try {
      const r = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock Logged', cancelLabel: 'Cancel' });
      if (r.success) setLocked(false);
    } finally {
      asking.current = false;
    }
  }, []);

  useEffect(() => {
    lockName().then(setName);
    getAppLock(db).then((v) => { on.current = v; if (v) setLocked(true); });
    const l = (v: boolean) => { on.current = v; if (!v) setLocked(false); };
    listeners.add(l);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') away.current = Date.now();
      if (s === 'active' && on.current && away.current !== null && Date.now() - away.current > GRACE_MS) setLocked(true);
      if (s === 'active') away.current = null;
    });
    return () => { listeners.delete(l); sub.remove(); };
  }, [db]);

  useEffect(() => { if (locked) unlock(); }, [locked, unlock]);

  useCoverStatusBar(locked);
  if (!locked) return null;
  return (
    <View style={[StyleSheet.absoluteFill, st.cover]} accessibilityViewIsModal>
      <BrandLockup />
      <Text style={st.title}>Logged is locked</Text>
      <Muted>Unlock with {name} to see your logbook.</Muted>
      <View style={{ alignSelf: 'stretch', marginTop: 12 }}><Button title="Unlock" onPress={unlock} /></View>
    </View>
  );
}

const st = themed(() => StyleSheet.create({
  cover: { backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10, zIndex: 1000 },
  title: { color: C.text, fontSize: 24, fontWeight: '800', marginTop: 12 },
}));
