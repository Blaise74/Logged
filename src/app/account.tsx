import * as AppleAuthentication from 'expo-apple-authentication';
import * as Google from 'expo-auth-session/providers/google';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { BrandLockup } from '@/components/logo';
import { NavCard } from '@/components/nav-card';
import { Button, Card, H1, H2, Muted } from '@/components/ui';
import { C, theme } from '@/constants/palette';
import {
  accountProblem, deleteAccount, getAccount, openAccount, restoreFromAccount, saveToAccount, sendEmailCode, signOut,
  type AccountInfo, type Opened, type Proof,
} from '@/lib/cloud/account';
import { googleIds } from '@/lib/cloud/config';
import { setKv } from '@/lib/db';
import { useCloudFeature } from '@/lib/cloud/use-cloud';
import { identity } from '@/lib/identity';
import { MIN_PASSWORD } from '@/lib/cloud/vault';
import { useDives } from '@/lib/use-dives';

WebBrowser.maybeCompleteAuthSession();

type Step = { kind: 'start' } | { kind: 'email' } | { kind: 'code'; email: string } | { kind: 'new'; opened: Opened } | { kind: 'restore'; opened: Opened };

/**
 * Sign in with Apple, Google or an emailed code, so a new phone can get your
 * logbook back. The account only keeps your phone key locked with your backup
 * password, so backups stay readable by your phones alone.
 */
export default function AccountScreen() {
  const db = useSQLiteContext();
  const { reload } = useDives();
  const account = useCloudFeature('account');
  const google = useCloudFeature('google');
  const email = useCloudFeature('email');
  const [me, setMe] = useState<AccountInfo | null | undefined>(undefined);
  const [step, setStep] = useState<Step>({ kind: 'start' });
  const [busy, setBusy] = useState(false);
  const [apple, setApple] = useState(false);
  const [typed, setTyped] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');

  useEffect(() => { getAccount(db).then(setMe); }, [db]);
  useEffect(() => { if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setApple).catch(() => setApple(false)); }, []);

  const work = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { Alert.alert('That didn’t work', accountProblem(e)); } finally { setBusy(false); }
  };

  /** After any sign-in: decide whether to set a password, restore, or just remember the account. */
  const signedIn = (proof: Proof) => work(async () => {
    const opened = await openAccount(proof);
    setTyped(''); setPw(''); setPw2('');
    if (!opened.exists) { setStep({ kind: 'new', opened }); return; }
    const mine = (await identity(db)).key;
    if (opened.key === mine) {
      // This phone is already the one in the account.
      await saveToAccountLabelOnly(opened);
      return;
    }
    setStep({ kind: 'restore', opened });
  });

  const saveToAccountLabelOnly = async (opened: Opened) => {
    const info = { label: opened.label, provider: opened.provider, at: new Date().toISOString() };
    await setKv(db, 'account', info);
    setMe(info);
    setStep({ kind: 'start' });
  };

  const signInApple = async () => {
    try {
      const r = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      if (r.identityToken) signedIn({ apple: r.identityToken });
    } catch (e) {
      if ((e as { code?: string }).code !== 'ERR_REQUEST_CANCELED') Alert.alert('Apple sign-in didn’t work', 'Please try again.');
    }
  };

  const setPassword = (step: Extract<Step, { kind: 'new' }>, replace = false) => {
    if (pw.length < MIN_PASSWORD) { Alert.alert('A longer password, please', `Use at least ${MIN_PASSWORD} characters. A short sentence is easy to remember.`); return; }
    if (pw !== pw2) { Alert.alert('The passwords don’t match', 'Type the same password twice.'); return; }
    work(async () => {
      await saveToAccount(db, step.opened, pw, replace);
      const info = await getAccount(db);
      setMe(info);
      setStep({ kind: 'start' });
      Alert.alert('You’re signed in', 'On a new phone, sign in the same way and type your backup password to bring your logbook across.');
    });
  };

  const restore = (step: Extract<Step, { kind: 'restore' }>) => work(async () => {
    const n = await restoreFromAccount(db, step.opened, pw);
    if (n === null) { Alert.alert('Wrong password', 'That isn’t the backup password for this account. Try again.'); return; }
    await reload();
    setMe(await getAccount(db));
    setStep({ kind: 'start' });
    Alert.alert('Your logbook is here', n ? `${n} item${n === 1 ? '' : 's'} came across from your backup.` : 'This phone is now linked. Back up on your other phone, then back up here, to bring everything across.');
  });

  const startFresh = (step: Extract<Step, { kind: 'restore' }>) => Alert.alert(
    'Start fresh with this phone?',
    'Use this only if you’ve forgotten your backup password. This account will point to this phone’s logbook instead. Your old phone keeps its logbook, and its recovery code still opens its backup.',
    [{ text: 'Cancel', style: 'cancel' }, { text: 'Start fresh', style: 'destructive', onPress: () => { setPw(''); setPw2(''); setStep({ kind: 'new', opened: { ...step.opened, exists: true } }); } }],
  );

  if (account === 'loading' || me === undefined) return <ActivityIndicator color={C.cyan} style={{ padding: 40 }} />;
  if (account !== 'ready' && account !== 'pro') {
    return <View style={{ padding: 20, gap: 10 }}><H1>Sign in</H1><Muted>Signing in isn’t switched on yet. You can still move your logbook with your recovery code in Backup and sync.</Muted></View>;
  }

  const input = { color: C.text, fontSize: 17, borderColor: C.line, borderWidth: 1, borderRadius: 12, padding: 12, backgroundColor: C.card } as const;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <H1>Your account</H1>

      {me && step.kind === 'start' ? (
        <>
          <Card style={{ gap: 6 }}>
            <H2>Signed in</H2>
            <Text style={{ color: C.text, fontSize: 17 }}>{me.label}</Text>
            <Muted>With {me.provider === 'apple' ? 'Apple' : me.provider === 'google' ? 'Google' : 'email'}. On a new phone, sign in the same way and type your backup password.</Muted>
          </Card>
          <NavCard href="/link" title="Link another phone" sub="Scan a code to bring your logbook across" />
          <NavCard href="/cloud" title="Backup and sync" sub="Back up now, and your recovery code" />
          <Button title="Sign out on this phone" kind="ghost" onPress={() => Alert.alert('Sign out?', 'Your logbook stays on this phone and in your backup.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Sign out', onPress: async () => { await signOut(db); setMe(null); } }])} />
          <Button title="Delete my account" kind="ghost" onPress={() => Alert.alert('Delete your account?', 'This deletes your account and everything this phone keeps on Logged cloud: your backup, buddy messages and Garmin link. Your logbook stays on this phone.', [
            { text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => work(async () => { await deleteAccount(db); setMe(null); }) }])} />
        </>
      ) : null}

      {!me && step.kind === 'start' ? (
        <>
          <View style={{ alignItems: 'center', paddingVertical: 8 }}><BrandLockup /></View>
          <Muted>Sign in so a new phone can get your logbook back. Your logbook is locked with a backup password only you know, so not even Logged can read it.</Muted>
          {busy ? <ActivityIndicator color={C.cyan} style={{ padding: 20 }} /> : (
            <View style={{ gap: 10 }}>
              {apple ? (
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                  buttonStyle={theme().dark ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                  cornerRadius={14} style={{ height: 52 }} onPress={signInApple} />
              ) : null}
              {(google === 'ready' || google === 'pro') && googleReady() ? <GoogleButton onToken={(t) => signedIn({ google: t })} /> : null}
              {email === 'ready' || email === 'pro' ? <Button title="Continue with email" kind="ghost" onPress={() => { setTyped(''); setStep({ kind: 'email' }); }} /> : null}
            </View>
          )}
          <NavCard href="/link" title="Got your other phone here?" sub="Scan a code to bring your logbook across, no sign-in needed" />
        </>
      ) : null}

      {step.kind === 'email' ? (
        <Card style={{ gap: 10 }}>
          <H2>Your email</H2>
          <TextInput value={typed} onChangeText={setTyped} placeholder="you@example.com" placeholderTextColor={C.muted} autoCapitalize="none" autoCorrect={false}
            keyboardType="email-address" textContentType="emailAddress" autoComplete="email" style={input} accessibilityLabel="Email" />
          {busy ? <ActivityIndicator color={C.cyan} /> : <Button title="Send me a code" onPress={() => work(async () => { await sendEmailCode(typed); setStep({ kind: 'code', email: typed }); setTyped(''); })} />}
          <Button title="Back" kind="ghost" onPress={() => setStep({ kind: 'start' })} />
        </Card>
      ) : null}

      {step.kind === 'code' ? (
        <Card style={{ gap: 10 }}>
          <H2>Check your email</H2>
          <Muted>We sent a 6-digit code to {step.email}. It works for 15 minutes.</Muted>
          <TextInput value={typed} onChangeText={setTyped} placeholder="123456" placeholderTextColor={C.muted} keyboardType="number-pad" maxLength={6}
            textContentType="oneTimeCode" autoComplete="one-time-code" style={[input, { fontSize: 24, letterSpacing: 6 }]} accessibilityLabel="Code from the email" />
          {busy ? <ActivityIndicator color={C.cyan} /> : <Button title="Continue" disabled={typed.length !== 6} onPress={() => signedIn({ email: step.email, code: typed })} />}
          <Button title="Send a new code" kind="ghost" onPress={() => work(async () => { await sendEmailCode(step.email); Alert.alert('Sent', 'Check your email for the new code.'); })} />
        </Card>
      ) : null}

      {step.kind === 'new' ? (
        <Card style={{ gap: 10 }}>
          <H2>Choose a backup password</H2>
          <Muted>Signed in as {step.opened.label}. This password locks your logbook, and you’ll type it once on each new phone. Logged can’t reset it, so pick one you’ll remember. Your recovery code still works if you forget it.</Muted>
          <TextInput value={pw} onChangeText={setPw} placeholder="Backup password" placeholderTextColor={C.muted} secureTextEntry textContentType="newPassword" autoComplete="new-password" style={input} accessibilityLabel="Backup password" />
          <TextInput value={pw2} onChangeText={setPw2} placeholder="Type it again" placeholderTextColor={C.muted} secureTextEntry textContentType="newPassword" style={input} accessibilityLabel="Backup password again" />
          {busy ? <ActivityIndicator color={C.cyan} /> : <Button title="Save and sign in" onPress={() => setPassword(step, step.opened.exists)} />}
          <Button title="Cancel" kind="ghost" onPress={() => setStep({ kind: 'start' })} />
        </Card>
      ) : null}

      {step.kind === 'restore' ? (
        <Card style={{ gap: 10 }}>
          <H2>Welcome back</H2>
          <Muted>{step.opened.label} already has a logbook. Type your backup password to bring it to this phone. Anything already on this phone stays and is added to it.</Muted>
          <TextInput value={pw} onChangeText={setPw} placeholder="Backup password" placeholderTextColor={C.muted} secureTextEntry textContentType="password" autoComplete="password" style={input} accessibilityLabel="Backup password" />
          {busy ? <ActivityIndicator color={C.cyan} /> : <Button title="Bring my logbook here" disabled={!pw} onPress={() => restore(step)} />}
          <Button title="Forgot the password?" kind="ghost" onPress={() => startFresh(step)} />
          <Button title="Cancel" kind="ghost" onPress={() => setStep({ kind: 'start' })} />
        </Card>
      ) : null}

      <Muted style={{ fontSize: 12 }}>Signing in only proves who you are. Your dives are encrypted on your phone before they’re backed up, and the key that opens them is locked with your backup password.</Muted>
      {step.kind === 'start' && !me ? <Button title="Back" kind="ghost" onPress={() => router.back()} /> : null}
    </ScrollView>
  );
}

const GOOGLE_RETURN = 'app.logged.divelog';

/** Google sign-in needs a client id for this kind of phone. */
function googleReady() {
  const ids = googleIds();
  // Hidden until Google approves the sign-in screen (extra.google.published in app.json).
  if (!ids.published) return false;
  return Platform.OS === 'ios' ? !!ids.iosClientId : Platform.OS === 'android' ? !!ids.androidClientId : !!ids.webClientId;
}

/** Only rendered once Google client ids exist, because the Google hook needs them. */
function GoogleButton({ onToken }: { onToken: (idToken: string) => void }) {
  const ids = googleIds();
  // Google's phone clients expect the app id as the return address. The oauthredirect route
  // catches the link if the router sees it first.
  const [request, response, prompt] = Google.useIdTokenAuthRequest({ ...ids, redirectUri: `${GOOGLE_RETURN}:/oauthredirect` });
  const handled = useRef<unknown>(null);
  useEffect(() => {
    if (!response || handled.current === response) return;
    handled.current = response;
    if (response.type === 'success') {
      const t = response.params.id_token ?? response.authentication?.idToken;
      if (t) onToken(t);
    } else if (response.type === 'error') {
      Alert.alert('Google sign-in didn’t work', 'Please try again.');
    }
  }, [response, onToken]);
  return <Button title="Continue with Google" kind="ghost" disabled={!request} onPress={() => prompt()} />;
}
