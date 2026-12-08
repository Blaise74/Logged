import { UNDER_TABS } from '@/components/site-map-shared';
import { Link } from 'expo-router';
import { Column, TabBackdrop } from '@/components/backdrop';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavCard } from '@/components/nav-card';
import { Card, H1, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { stats } from '@/lib/dive-math';
import { lifeList } from '@/lib/species';
import { useDives } from '@/lib/use-dives';

const MONTHS = 'JFMAMJJASOND';

export default function Me() {
  const { dives } = useDives();
  // The chart shows the last 12 months, or the 12 months up to your newest dive if you haven't dived lately.
  const recent = stats(dives);
  const newest = dives.reduce<string | undefined>((a, d) => (!a || d.start > a ? d.start : a), undefined);
  const stale = !recent.byMonth.some((m) => m.count) && newest;
  const s = stale ? stats(dives, 12, new Date(Number(newest.slice(0, 4)), Number(newest.slice(5, 7)) - 1, 1)) : recent;
  const until = stale ? new Date(Number(newest.slice(0, 4)), Number(newest.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : undefined;
  const top = Math.max(1, ...s.byMonth.map((m) => m.count));
  const species = lifeList(dives).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'transparent' }} edges={['top']}>
      <TabBackdrop />
      <Column>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 40 + UNDER_TABS }}>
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

        <Card>
          <H2>Dives per month</H2>
          {until && <Muted>No dives in the last year. Showing the 12 months up to {until}.</Muted>}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 120 }} accessibilityLabel="Dives per month over the last year">
            {s.byMonth.map((m, i) => (
              <View key={m.key} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <Text style={{ color: C.muted, fontSize: 11 }}>{m.count || ''}</Text>
                <View style={{ width: '100%', height: Math.max(3, (m.count / top) * 80), borderRadius: 4, backgroundColor: i === s.byMonth.length - 1 && !stale ? C.coral : C.cyan }} />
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
