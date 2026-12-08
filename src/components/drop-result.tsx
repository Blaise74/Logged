import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { Button, Card, H1, Muted, Row } from '@/components/ui';
import { C } from '@/constants/palette';
import { addDives, sortOutDuplicates } from '@/lib/db';
import { openDrop, readDropCode } from '@/lib/drop-core';
import type { ParsedDive } from '@/lib/types';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';

/** After scanning the QR code on the computer: collect the dives and add the new ones. */
export function DropResult({ code, onAgain }: { code: string; onAgain: () => void }) {
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const { lastKitId } = useGear();
  const [state, setState] = useState<{ fresh: ParsedDive[]; dupes: ParsedDive[] } | string | null>(null);
  const [added, setAdded] = useState<number | null>(null);

  useEffect(() => {
    const d = readDropCode(code);
    if (!d) { setState('That code isn’t from Logged on a computer.'); return; }
    fetch(`${d.base}/v1/drop/${d.id}`)
      .then(async (r) => {
        if (r.status === 404) throw new Error('gone');
        if (!r.ok) throw new Error('server');
        setState(sortOutDuplicates(openDrop(new Uint8Array(await r.arrayBuffer()), d.key), dives));
      })
      .catch((e: Error) => setState(e.message === 'gone'
        ? 'Those dives were already collected, or the code is over an hour old. Send them again from the computer.'
        : 'Couldn’t collect the dives. Check your connection and scan again.'));
    // Collect once per scan; the server deletes the dives as soon as they're collected.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  if (state === null) return <ActivityIndicator color={C.cyan} style={{ padding: 40 }} />;
  if (typeof state === 'string') {
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <H1>Couldn&apos;t get the dives</H1>
        <Muted>{state}</Muted>
        <Button title="Scan again" onPress={onAgain} />
      </View>
    );
  }
  if (added !== null) {
    return (
      <View style={{ padding: 20, gap: 14 }}>
        <H1>{added ? `${added} ${added === 1 ? 'dive' : 'dives'} added` : 'All already logged'}</H1>
        <Button title="Open my logbook" onPress={() => router.replace('/')} />
      </View>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
      <H1>Dives from your computer</H1>
      <Card>
        {state.fresh.map((d, i) => <Row key={`f${i}`} left={`${d.start.slice(0, 10)} · ${Math.round(d.durationSec / 60)} min · ${d.maxDepth} m`} right="New" rightColor={C.cyan} />)}
        {state.dupes.map((d, i) => <Row key={`d${i}`} left={`${d.start.slice(0, 10)} · ${Math.round(d.durationSec / 60)} min · ${d.maxDepth} m`} right="Already logged" />)}
      </Card>
      {state.fresh.length ? (
        <Button title={`Add ${state.fresh.length} new ${state.fresh.length === 1 ? 'dive' : 'dives'}`} onPress={async () => {
          await addDives(db, state.fresh, dives, lastKitId);
          await reload();
          setAdded(state.fresh.length);
        }} />
      ) : <Text style={{ color: C.muted, fontSize: 15 }}>You already have all of these.</Text>}
      <Button title="Cancel" kind="ghost" onPress={onAgain} />
    </ScrollView>
  );
}
