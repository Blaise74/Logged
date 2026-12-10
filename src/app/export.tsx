import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { Button, Card, H1, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { getKv } from '@/lib/db';
import { startDate } from '@/lib/dive-math';
import { logbookHtml, type LogbookLayout, type LogbookOwner } from '@/lib/logbook-pdf';
import { useDives } from '@/lib/use-dives';

/** Turns the logbook into a printable PDF to share, save to Files or print. */
export default function ExportLogbook() {
  const db = useSQLiteContext();
  const { dives } = useDives();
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
      <H1>Logbook PDF</H1>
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
    </ScrollView>
  );
}
