import * as DocumentPicker from 'expo-document-picker';
import { Column, TabBackdrop } from '@/components/backdrop';
import { File } from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, H1, H2, Muted, Row } from '@/components/ui';
import { C } from '@/constants/palette';
import { addDives, saveDive, sortOutDuplicates } from '@/lib/db';
import { importFile, isSameDive } from '@/lib/import';
import { mergeLog } from '@/lib/import/divinglog';
import { isSqlite, readDivingLogFile } from '@/lib/import/divinglog-file';
import type { ParsedDive } from '@/lib/types';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';

const HOW = [
  { name: 'Garmin Descent', steps: 'In Garmin Connect on the web, open the dive, tap the gear icon and choose Export Original. Share the .zip or .fit file to Logged.' },
  { name: 'Shearwater', steps: 'In Shearwater Cloud, select your dives and export them as UDDF.' },
  { name: 'Diving Log', steps: 'Copy your Diving Log database file (it ends in .sql) to your phone, for example through iCloud Drive or Files, and choose it here. Dives you already have get the weather, visibility, operator, divemaster and other logbook details filled in.' },
  { name: 'Suunto, Mares, Oceanic and others', steps: 'Download the dives in Subsurface (free), then use Export and choose Subsurface XML or UDDF.' },
];

export default function ImportScreen() {
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const { lastKitId } = useGear();
  const [pending, setPending] = useState<{ fresh: ParsedDive[]; dupes: ParsedDive[]; errors: { file: string; message: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const pick = async () => {
    setDone(null);
    const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true, type: '*/*' });
    if (res.canceled) return;
    setBusy(true);
    try {
      const parsed: ParsedDive[] = [];
      const errors: { file: string; message: string }[] = [];
      for (const a of res.assets) {
        const bytes = await new File(a.uri).bytes();
        if (isSqlite(bytes)) {
          try { parsed.push(...await readDivingLogFile(a.uri, a.name)); } catch (e) { errors.push({ file: a.name, message: e instanceof Error ? e.message : String(e) }); }
          continue;
        }
        const r = importFile(bytes, a.name);
        parsed.push(...r.dives);
        errors.push(...r.errors.filter((e) => !/readme|\.txt$/i.test(e.file)));
      }
      setPending({ ...sortOutDuplicates(parsed, dives), errors });
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!pending) return;
    setBusy(true);
    await addDives(db, pending.fresh, dives, lastKitId);
    // Dives already in the log pick up any logbook details the file has that they don't.
    let filled = 0;
    for (const p of pending.dupes) {
      const e = p.log && dives.find((x) => isSameDive(x, p));
      if (e) { await saveDive(db, mergeLog(e, p)); filled++; }
    }
    await reload();
    setDone([
      pending.fresh.length ? `${pending.fresh.length} new ${pending.fresh.length === 1 ? 'dive' : 'dives'} added to your log.` : '',
      filled ? `${filled} ${filled === 1 ? 'dive' : 'dives'} got their logbook details.` : '',
    ].filter(Boolean).join(' ') || 'Nothing new to add.');
    setPending(null);
    setBusy(false);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'transparent' }} edges={['top']}>
      <TabBackdrop />
      <Column>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 }}>
        <Muted>Bring dives in from any computer</Muted>
        <H1>Watches</H1>

        <Card style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: C.lineHi, backgroundColor: 'transparent', alignItems: 'center' }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>Import dive files</Text>
          <Muted style={{ textAlign: 'center' }}>.fit, Garmin .zip, .uddf, Subsurface .ssrf or .xml, or a Diving Log database (.sql). You can pick several at once.</Muted>
          <View style={{ alignSelf: 'stretch' }}><Button title={busy ? 'Reading…' : 'Choose files'} onPress={pick} disabled={busy} /></View>
        </Card>

        {done && <Card style={{ backgroundColor: C.cardHi }}><Text style={{ color: C.cyan, fontSize: 15, fontWeight: '600' }}>{done}</Text></Card>}

        {pending && (
          <Card>
            <H2>Ready to import</H2>
            {pending.fresh.map((d, i) => (
              <Row key={`f${i}`} left={`${d.start.slice(0, 10)} · ${Math.round(d.durationSec / 60)} min · ${d.maxDepth} m`} right="New" rightColor={C.cyan} />
            ))}
            {pending.dupes.map((d, i) => (
              <Row key={`d${i}`} left={`${d.start.slice(0, 10)} · ${Math.round(d.durationSec / 60)} min · ${d.maxDepth} m`} right="Already logged" />
            ))}
            {pending.errors.map((e, i) => <Row key={`e${i}`} left={e.file} right={e.message} rightColor={C.coral} />)}
            {pending.fresh.length > 0 || pending.dupes.some((p) => p.log)
              ? <Button title={pending.fresh.length ? `Import ${pending.fresh.length} new ${pending.fresh.length === 1 ? 'dive' : 'dives'}` : 'Add logbook details to these dives'} onPress={save} disabled={busy} />
              : <Muted>Nothing new to add.</Muted>}
          </Card>
        )}

        <H2>How to get your files</H2>
        {HOW.map((h) => (
          <Card key={h.name}>
            <Text style={{ color: C.text, fontWeight: '700', fontSize: 16 }}>{h.name}</Text>
            <Muted>{h.steps}</Muted>
          </Card>
        ))}
        <Muted>Direct Garmin sync with your personal Garmin API key is planned for a later version.</Muted>
      </ScrollView>
      </Column>
    </SafeAreaView>
  );
}
