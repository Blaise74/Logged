import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { Button, Card, Chip, H2, Muted, Row, Tile } from '@/components/ui';
import { C } from '@/constants/palette';
import { recap, recapLine, years } from '@/lib/insights';
import { useDives } from '@/lib/use-dives';

export default function RecapScreen() {
  const { dives } = useDives();
  const all = useMemo(() => years(dives), [dives]);
  const [year, setYear] = useState<number>(() => all[0] ?? new Date().getFullYear());
  const r = useMemo(() => recap(dives, year), [dives, year]);
  const line = recapLine(r);

  const share = () => Share.share({
    message: [
      `My ${r.year} underwater: ${r.dives} dives, ${r.hours} hours${r.newSpecies ? `, ${r.newSpecies} new species` : ''}.`,
      r.deepest ? `Deepest ${r.deepest.maxDepth.toFixed(1)} m${r.deepest.site ? ` at ${r.deepest.site}` : ''}.` : '',
      r.topSite ? `Most dived: ${r.topSite.name}, ${r.topSite.count} times.` : '',
      r.topBuddy ? `Top buddy: ${r.topBuddy.name}, ${r.topBuddy.count} dives.` : '',
      'Logged with Logged.',
    ].filter(Boolean).join('\n'),
  });

  const go = (id?: string) => id && router.push({ pathname: '/dive/[id]', params: { id } });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}>
      {all.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {all.map((y) => <Chip key={y} label={String(y)} on={y === year} onPress={() => setYear(y)} />)}
        </ScrollView>
      )}

      <View style={{ borderRadius: 24, backgroundColor: '#0f4a6b', padding: 22, gap: 14, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -110, top: -90, width: 260, height: 260, borderRadius: 130, borderWidth: 30, borderColor: 'rgba(79,214,224,0.18)' }} />
        <Text style={{ color: '#9cecf2', fontSize: 14, fontWeight: '700' }}>Your {r.year} underwater</Text>
        <Text style={{ color: '#e8f4f8', fontSize: 40, lineHeight: 42, fontWeight: '800' }} accessibilityRole="header">
          {r.dives} {r.dives === 1 ? 'dive' : 'dives'}.{'\n'}{r.hours} {r.hours === 1 ? 'hour' : 'hours'}.{r.newSpecies ? `\n${r.newSpecies} new species.` : ''}
        </Text>
        <Text style={{ color: '#e8f4f8', fontSize: 15, lineHeight: 21 }}>{line}</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile label="Deepest" value={r.deepest ? `${r.deepest.maxDepth.toFixed(1)} m` : '—'} />
        <Tile label="Sites" value={String(r.sites)} />
        <Tile label="Buddies" value={String(r.buddies)} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Tile label="Longest" value={r.longest ? `${Math.round(r.longest.durationSec / 60)} min` : '—'} />
        <Tile label="Night dives" value={String(r.nightDives)} />
        <Tile label="Coldest" value={r.coldest?.minTemp !== undefined ? `${r.coldest.minTemp.toFixed(0)}°` : '—'} />
      </View>

      <Card>
        <H2>Highlights</H2>
        {r.deepest && (
          <Pressable onPress={() => go(r.deepest?.id)} accessibilityRole="link">
            <Row left="Deepest dive" right={`${r.deepest.site ?? 'Dive'} ›`} rightColor={C.cyan} />
          </Pressable>
        )}
        {r.firstSighting && <Row left="First new species" right={r.firstSighting} />}
        {r.topBuddy && <Row left="Top buddy" right={`${r.topBuddy.name}, ${r.topBuddy.count} dives`} />}
        {r.topSite && <Row left="Most dived site" right={`${r.topSite.name}, ${r.topSite.count} ${r.topSite.count === 1 ? 'time' : 'times'}`} />}
        {r.sacNow !== undefined && <Row left="Average air use" right={`${Math.round(r.sacNow)} L/min${r.sacBefore !== undefined ? ` (was ${Math.round(r.sacBefore)})` : ''}`} />}
        {!r.dives && <Muted>No dives logged in {r.year}.</Muted>}
      </Card>

      {r.dives > 0 && <Button title="Play my Wrapped" onPress={() => router.push({ pathname: '/me/wrapped', params: { year: String(year) } })} />}
      {r.dives > 0 && <Button title="Share as text" kind="ghost" onPress={share} />}
    </ScrollView>
  );
}
