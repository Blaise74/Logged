import { Link } from 'expo-router';
import { Column, TabBackdrop } from '@/components/backdrop';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavCard } from '@/components/nav-card';
import { Card, H1, H2, Muted, Tile } from '@/components/ui';
import { C } from '@/constants/palette';
import { stats } from '@/lib/dive-math';
import { lifeList } from '@/lib/species';
import { useDives } from '@/lib/use-dives';

const MONTHS = 'JFMAMJJASOND';

export default function Me() {
  const { dives } = useDives();
  const s = stats(dives);
  const hours = Math.round(s.totalSec / 3600);
  const top = Math.max(1, ...s.byMonth.map((m) => m.count));
  const species = lifeList(dives).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'transparent' }} edges={['top']}>
      <TabBackdrop />
      <Column>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <H1>Me</H1>
          <Link href="/settings" asChild>
            <Pressable accessibilityRole="link" accessibilityLabel="Settings" hitSlop={8}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: C.text, fontSize: 22 }}>⚙︎</Text>
            </Pressable>
          </Link>
        </View>
        <Link href="/emergency" asChild>
          <Pressable accessibilityRole="link" style={{ backgroundColor: C.coral, borderRadius: 14, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.bg, fontWeight: '800', fontSize: 17 }}>Emergency</Text>
          </Pressable>
        </Link>

        <NavCard href="/life" title="Life list" sub="Every species you've logged" badge={species ? `${species}` : undefined} />
        <NavCard href="/me/recap" title="Year in review" sub={`Your ${new Date().getFullYear()} underwater`} />
        <NavCard href="/me/trips" title="Trips" sub="Postcards from every dive trip" />
        <NavCard href="/me/challenges" title="Challenges and badges" sub="Monthly goals and milestones" />
        <NavCard href="/me/buddies" title="Buddies" sub="Everyone you've dived with" />
        <NavCard href="/me/certs" title="Certifications" sub="Your cards, ready offline" />
        <NavCard href="/me/stamps" title="Stamp passport" sub="Stamps from the dive centres you visit" />
        <NavCard href="/gear" title="Gear" sub="Gear locker, kits, packing lists and service reminders" />
        <NavCard href="/settings" title="Settings" sub="Wallpapers, colours, privacy and legal" />

        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text style={{ color: C.cyan, fontSize: 64, fontWeight: '800' }}>{hours} h</Text>
          <Muted>underwater over {s.count} dives</Muted>
        </View>

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Tile label="Deepest" value={s.deepest ? `${s.deepest.maxDepth.toFixed(1)} m` : '—'} />
          <Tile label="Longest" value={s.longest ? `${Math.round(s.longest.durationSec / 60)} min` : '—'} />
          <Tile label="Coldest" value={s.coldest?.minTemp !== undefined ? `${s.coldest.minTemp.toFixed(0)}°` : '—'} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Tile label="Sites" value={String(s.sites)} />
          <Tile label="Avg air use" value={s.avgSac !== undefined ? `${s.avgSac} L/min` : '—'} />
        </View>

        <Card>
          <H2>Dives per month</H2>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 120 }} accessibilityLabel="Dives per month over the last year">
            {s.byMonth.map((m, i) => (
              <View key={m.key} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <Text style={{ color: C.muted, fontSize: 11 }}>{m.count || ''}</Text>
                <View style={{ width: '100%', height: Math.max(3, (m.count / top) * 80), borderRadius: 4, backgroundColor: i === s.byMonth.length - 1 ? C.coral : C.cyan }} />
                <Text style={{ color: C.muted, fontSize: 11 }}>{MONTHS[Number(m.key.slice(5)) - 1]}</Text>
              </View>
            ))}
          </View>
        </Card>
      </ScrollView>
      </Column>
    </SafeAreaView>
  );
}
