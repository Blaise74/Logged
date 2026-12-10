import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { Button, Card, Chip, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { cloudProblem } from '@/lib/cloud/client';
import { askAiConsent } from '@/lib/ai-consent';
import { identifyFish, knownBuddies, receiveFromBuddies, sendToBuddy, transcribe, type FishGuess } from '@/lib/cloud/features';
import { useCloudFeature } from '@/lib/cloud/use-cloud';
import type { Dive } from '@/lib/types';
import { useDives } from '@/lib/use-dives';

/** A small "this is Pro" line with a link, for features that need Logged Pro. */
function ProNudge({ text }: { text: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <Muted style={{ flex: 1 }}>{text}</Muted>
      <Text onPress={() => router.push('/pro')} style={{ color: C.cyan, fontWeight: '700' }} accessibilityRole="link">Logged Pro</Text>
    </View>
  );
}

/** On the swap screen: send this dive to a buddy over the internet. */
export function SendOnline({ dive }: { dive: Dive }) {
  const db = useSQLiteContext();
  const { dives } = useDives();
  const state = useCloudFeature('buddy');
  const people = useMemo(() => knownBuddies(dives), [dives]);
  const [busy, setBusy] = useState<string | null>(null);
  if (state === 'soon' || state === 'loading') return null;
  return (
    <Card style={{ gap: 10 }}>
      <H2>Not together?</H2>
      {state === 'pro' ? <ProNudge text="Send this dive to a buddy over the internet." /> : people.length === 0 ? (
        <Muted>Once you’ve swapped a dive face to face, you can send them dives over the internet from here.</Muted>
      ) : (
        <>
          <Muted>Send this dive, signed by you, to a buddy you’ve swapped with before. It arrives in their Logged.</Muted>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {people.map((p) => busy === p.key ? <ActivityIndicator key={p.key} color={C.cyan} /> : (
              <Chip key={p.key} label={`Send to ${p.name}`} on={false} onPress={async () => {
                setBusy(p.key);
                try { await sendToBuddy(db, dive, p.key); Alert.alert('Sent', `${p.name} will get it next time they open Logged.`); }
                catch (e) { Alert.alert('Not sent', cloudProblem(e)); }
                finally { setBusy(null); }
              }} />
            ))}
          </View>
        </>
      )}
    </Card>
  );
}

/** On the buddies screen: pick up dives buddies sent over the internet. */
export function BuddyInbox() {
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const state = useCloudFeature('buddy');
  const [busy, setBusy] = useState(false);
  if (state !== 'ready') return null;
  return (
    <Card style={{ gap: 10 }}>
      <H2>Dives sent to you</H2>
      <Muted>Buddies can send you signed dives over the internet.</Muted>
      {busy ? <ActivityIndicator color={C.cyan} /> : (
        <Button title="Check for dives from buddies" kind="ghost" onPress={async () => {
          setBusy(true);
          try {
            const r = await receiveFromBuddies(db, dives);
            await reload();
            Alert.alert(r.added + r.signed ? 'Dives from buddies' : 'Nothing new',
              r.added + r.signed ? `${r.names.join(', ')}: ${r.added} added, ${r.signed} signed.` : 'No buddy has sent you a dive.');
          } catch (e) { Alert.alert('Couldn’t check', cloudProblem(e)); }
          finally { setBusy(false); }
        }} />
      )}
    </Card>
  );
}

/** In the photo viewer: name the fish in this photo. */
export function FishId({ photo, region, onAdd, have }: { photo: string; region?: string; onAdd: (name: string) => void; have: string[] }) {
  const db = useSQLiteContext();
  const state = useCloudFeature('fish');
  const [busy, setBusy] = useState(false);
  const [guesses, setGuesses] = useState<FishGuess[] | null>(null);
  if (state === 'soon' || state === 'loading') return null;
  if (state === 'pro') return <ProNudge text="Name the fish in this photo." />;
  return (
    <View style={{ gap: 8 }}>
      {busy ? <ActivityIndicator color={C.cyan} /> : guesses ? (
        guesses.length ? (
          <>
            <Muted>Tap to add to what you saw:</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {guesses.map((g) => {
                const added = have.some((h) => h.toLowerCase() === g.name.toLowerCase());
                return <Chip key={g.name} label={`${added ? '✓' : '+'} ${g.name}${g.confidence === 'low' ? ' ?' : ''}`} on={added} onPress={() => !added && onAdd(g.name)} />;
              })}
            </View>
            <Muted style={{ fontSize: 12 }}>A question mark means it’s a guess. Check before you rely on it.</Muted>
          </>
        ) : <Muted>No fish we can name in this one.</Muted>
      ) : (
        <Button title="What fish is this?" kind="ghost" onPress={async () => {
          if (!(await askAiConsent(db, 'fish'))) return;
          setBusy(true);
          try { setGuesses(await identifyFish(db, photo, region)); } catch (e) { Alert.alert('Couldn’t check', cloudProblem(e)); }
          finally { setBusy(false); }
        }} />
      )}
    </View>
  );
}

/** Under the voice note: turn it into text and add it to the notes. */
export function VoiceToText({ audio, onText }: { audio: string; onText: (text: string) => void }) {
  const db = useSQLiteContext();
  const state = useCloudFeature('voice');
  const [busy, setBusy] = useState(false);
  if (state === 'soon' || state === 'loading') return null;
  if (state === 'pro') return <ProNudge text="Turn this voice note into dive notes." />;
  return busy ? <ActivityIndicator color={C.cyan} /> : (
    <Button title="Turn into notes" kind="ghost" onPress={async () => {
      if (!(await askAiConsent(db, 'voice'))) return;
      setBusy(true);
      try {
        const text = await transcribe(db, audio);
        if (text) onText(text); else Alert.alert('Nothing heard', 'We couldn’t make out any words in this voice note.');
      } catch (e) { Alert.alert('Couldn’t turn it into text', cloudProblem(e)); }
      finally { setBusy(false); }
    }} />
  );
}
