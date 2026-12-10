import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, H1, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { getKv, newId, saveDive } from '@/lib/db';
import { startDate } from '@/lib/dive-math';
import { logbookCsv, planCsvImport, type CsvPlan } from '@/lib/logbook-csv';
import { logbookHtml, type LogbookLayout, type LogbookOwner } from '@/lib/logbook-pdf';
import { useDives } from '@/lib/use-dives';

/** Turns the logbook into a printable PDF to share, save to Files or print. */
export default function ExportLogbook() {
  const db = useSQLiteContext();
  const { dives, reload } = useDives();
  const [csvPlan, setCsvPlan] = useState<CsvPlan | null>(null);
  const [csvDone, setCsvDone] = useState<string | null>(null);
  const [year, setYear] = useState<number | 'all'>('all');
  const [busy, setBusy] = useState(false);
  const [layout, setLayout] = useState<LogbookLayout>('compact');
  const [owner, setOwner] = useState<LogbookOwner>({});
  useEffect(() => {
    (async () => setOwner({ name: await getKv<string>(db, 'diverName', ''), certs: await getKv<LogbookOwner['certs']>(db, 'certs', []) }))();
  }, [db]);
  const years = useMemo(() => [...new Set(dives.map((d) => startDate(d).getFullYear()))].sort((a, b) => b - a), [dives]);
  const chosen = useMemo(() => (year === 'all' ? dives : dives.filter((d) => startDate(d).getFullYear() === year)), [dives, year]);

  const run = async (how: 'share' | 'print') => {
    if (!chosen.length) return;
    setBusy(true);
    try {
      const html = logbookHtml(chosen, owner, new Date(), layout);
      if (how === 'print') await Print.printAsync({ html });
      else {
        const { uri } = await Print.printToFileAsync({ html, width: 595, height: 842 });
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Logbook PDF' });
      }
    } catch {
      Alert.alert('Couldn’t make the PDF', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    if (!dives.length) return;
    setBusy(true);
    try {
      const f = new File(Paths.cache, `Logged logbook ${new Date().toISOString().slice(0, 10)}.csv`);
      if (f.exists) f.delete();
      f.create();
      f.write(logbookCsv(dives));
      await Sharing.shareAsync(f.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Logbook CSV' });
    } catch {
      Alert.alert('Couldn’t make the CSV', 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const pickCsv = async () => {
    setCsvDone(null);
    const res = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'] });
    if (res.canceled) return;
    try {
      setCsvPlan(planCsvImport(await new File(res.assets[0].uri).text(), dives, newId));
    } catch {
      Alert.alert('Couldn’t read that file', 'Pick a CSV exported from Logged and edited in a spreadsheet.');
    }
  };

  const applyCsv = async () => {
    if (!csvPlan) return;
    setBusy(true);
    try {
      for (const d of [...csvPlan.updated, ...csvPlan.added]) await saveDive(db, d);
      await reload();
      setCsvDone(`Updated ${csvPlan.updated.length} ${csvPlan.updated.length === 1 ? 'dive' : 'dives'}${csvPlan.added.length ? ` and added ${csvPlan.added.length}` : ''}.`);
      setCsvPlan(null);
    } finally {
      setBusy(false);
    }
  };

  const chip = (label: string, value: number | 'all') => (
    <Pressable key={String(value)} onPress={() => setYear(value)} accessibilityRole="button" accessibilityState={{ selected: year === value }}
      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: year === value ? C.cyan : C.tint }}>
      <Text style={{ color: year === value ? C.ink : C.tintText, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );

  const layoutChip = (label: string, value: LogbookLayout) => (
    <Pressable key={value} onPress={() => setLayout(value)} accessibilityRole="button" accessibilityState={{ selected: layout === value }}
      style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: layout === value ? C.cyan : C.tint }}>
      <Text style={{ color: layout === value ? C.ink : C.tintText, fontWeight: '700' }}>{label}</Text>
    </Pressable>
  );

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 48 }}>
      <H1>Export logbook</H1>
      <Muted>A printable logbook: a cover with your totals and certifications, then every dive with its profile, details, notes and signatures.</Muted>
      <Card>
        <H2>Which dives</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {chip('All', 'all')}
          {years.map((y) => chip(String(y), y))}
        </View>
        <Muted>{chosen.length} {chosen.length === 1 ? 'dive' : 'dives'}</Muted>
      </Card>
      <Card>
        <H2>Layout</H2>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          {layoutChip('Compact', 'compact')}
          {layoutChip('One dive per page', 'page')}
        </View>
        <Muted>{layout === 'page' ? 'A full logbook page for each dive: big profile, conditions, gear, notes, a box for your buddy or instructor to sign, and running totals.' : 'Several dives per page, each with its profile and key details.'}</Muted>
      </Card>
      {busy ? <ActivityIndicator color={C.cyan} /> : (
        <>
          <Button title="Save or share PDF" onPress={() => run('share')} disabled={!chosen.length} />
          <Button title="Print" kind="ghost" onPress={() => run('print')} disabled={!chosen.length} />
        </>
      )}
      <Card>
        <H2>Spreadsheet (CSV)</H2>
        <Muted>Export every dive to a CSV, fix or fill in details in Excel, Numbers or Google Sheets, then import it back. Leave the Logged ID column as it is. Depth profiles, photos and signatures aren’t in the file and stay as they are. A row with no Logged ID adds a new dive.</Muted>
        <View style={{ gap: 8, marginTop: 10 }}>
          <Button title="Export CSV" kind="ghost" onPress={exportCsv} disabled={busy || !dives.length} />
          <Button title="Import edited CSV" kind="ghost" onPress={pickCsv} disabled={busy} />
        </View>
        {csvDone ? <Text style={{ color: C.text, marginTop: 10, fontWeight: '700' }}>{csvDone}</Text> : null}
      </Card>
      {csvPlan ? (
        <Card>
          <H2>Check the changes</H2>
          {csvPlan.changes.length ? (
            <View style={{ gap: 4, marginTop: 6 }}>
              {csvPlan.changes.slice(0, 40).map((c) => (
                <Text key={c.id} style={{ color: C.text }}><Text style={{ fontWeight: '700' }}>{c.label}</Text>{`: ${c.fields.join(', ')}`}</Text>
              ))}
              {csvPlan.changes.length > 40 ? <Muted>…and {csvPlan.changes.length - 40} more</Muted> : null}
            </View>
          ) : <Muted>Nothing to change: the file matches your logbook.</Muted>}
          {csvPlan.keptSigned ? <Muted>{`${csvPlan.keptSigned} buddy-signed ${csvPlan.keptSigned === 1 ? 'dive keeps' : 'dives keep'} their date, time, depth and site, so the signatures stay valid.`}</Muted> : null}
          {csvPlan.problems.length ? (
            <View style={{ gap: 2, marginTop: 8 }}>
              <Text style={{ color: C.coral, fontWeight: '700' }}>Not changed</Text>
              {csvPlan.problems.slice(0, 20).map((p, i) => <Muted key={i}>{p}</Muted>)}
              {csvPlan.problems.length > 20 ? <Muted>…and {csvPlan.problems.length - 20} more</Muted> : null}
            </View>
          ) : null}
          <View style={{ gap: 8, marginTop: 10 }}>
            {csvPlan.changes.length ? <Button title={`Apply ${csvPlan.changes.length} ${csvPlan.changes.length === 1 ? 'change' : 'changes'}`} onPress={applyCsv} disabled={busy} /> : null}
            <Button title="Cancel" kind="ghost" onPress={() => setCsvPlan(null)} />
          </View>
        </Card>
      ) : null}
    </ScrollView>
  );
}
