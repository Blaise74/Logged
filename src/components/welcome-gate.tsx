import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LegalBody } from '@/components/legal-body';
import { Button, Muted, s as ui } from '@/components/ui';
import { BrandLockup, useCoverStatusBar } from '@/components/logo';
import { C, themed } from '@/constants/palette';
import { getKv, setKv } from '@/lib/db';
import { AGREEMENT_VERSION, DOCS, TITLES, type LegalDoc } from '@/lib/legal';

const POINTS: [string, string][] = [
  ['Not a dive computer', 'Logged is a logbook. Never use it underwater or to plan decompression. Your dive computer and your training have the final say.'],
  ['Estimates can be wrong', 'No-stop times, no-fly times, gas and forecasts are rough guides only.'],
  ['Your log stays with you', 'No ads, no tracking, and no account needed. Your dives live on this phone and only leave it when you share them or back them up.'],
];

/**
 * Shown on first launch, and again whenever the terms change: the safety
 * points, links to the full texts, and an explicit "I agree".
 */
export function WelcomeGate() {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [state, setState] = useState<'loading' | 'ask' | 'done'>('loading');
  const [reading, setReading] = useState<LegalDoc | null>(null);
  useEffect(() => {
    getKv<number>(db, 'agreedVersion', 0).then((v) => setState(v >= AGREEMENT_VERSION ? 'done' : 'ask'));
  }, [db]);
  useCoverStatusBar(state === 'ask');
  if (state !== 'ask') return null;

  const agree = async () => {
    await setKv(db, 'agreedVersion', AGREEMENT_VERSION);
    await setKv(db, 'agreedAt', new Date().toISOString());
    setState('done');
  };

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg }]} accessibilityViewIsModal>
      {reading ? (
        <ScrollView contentContainerStyle={{ padding: 22, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 40, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <Pressable onPress={() => setReading(null)} accessibilityRole="button" hitSlop={12}>
            <Text style={{ color: C.cyan, fontSize: 16, fontWeight: '600' }}>‹ Back</Text>
          </Pressable>
          <Text style={ui.h1} accessibilityRole="header">{TITLES[reading]}</Text>
          <LegalBody body={DOCS[reading]} />
        </ScrollView>
      ) : (
        <ScrollView contentContainerStyle={{ padding: 22, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28, gap: 18, maxWidth: 640, width: '100%', alignSelf: 'center' }}>
          <BrandLockup />
          <Text style={ui.h1} accessibilityRole="header">Before you dive in</Text>
          {POINTS.map(([title, text]) => (
            <View key={title} style={styles.point}>
              <Text style={styles.title}>{title}</Text>
              <Muted>{text}</Muted>
            </View>
          ))}
          <View style={{ gap: 4 }}>
            <Muted>Please read these before you start:</Muted>
            {(['disclaimer', 'terms', 'privacy'] as LegalDoc[]).map((d) => (
              <Pressable key={d} onPress={() => setReading(d)} accessibilityRole="link" style={{ paddingVertical: 8 }}>
                <Text style={{ color: C.cyan, fontSize: 16, fontWeight: '600' }}>{TITLES[d]} ›</Text>
              </Pressable>
            ))}
          </View>
          <Muted>By tapping “I agree” you confirm you are 13 or older and accept the Terms of use, the Safety disclaimer and the Privacy policy. Diving is risky and you dive at your own risk.</Muted>
          <Button title="I agree" onPress={agree} />
          {Platform.OS === 'android' && <Button title="Don’t agree and close" kind="ghost" onPress={() => BackHandler.exitApp()} />}
        </ScrollView>
      )}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  point: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: 16, gap: 4 },
  title: { color: C.text, fontSize: 17, fontWeight: '700' },
}));
