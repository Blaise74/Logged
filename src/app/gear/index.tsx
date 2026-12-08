import Constants from 'expo-constants';
import { Link } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { NavCard } from '@/components/nav-card';
import { Card, H1, H2, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { diveCount, divesSinceService, monthYear, serviceState } from '@/lib/gear';
import { today } from '@/lib/dates';
import { OWNER } from '@/lib/legal';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';

const LEVEL = { due: C.coral, soon: C.sand, ok: C.cyan };
const RANK = { due: 0, soon: 1, ok: 2 };

export default function GearAndSettings() {
  const { dives } = useDives();
  const { items, kits } = useGear();
  const now = today();
  const tracked = items
    .map((i) => {
      const since = divesSinceService(i, kits, dives);
      return { i, count: diveCount(i, kits, dives), since, state: serviceState(i, since, now) };
    })
    .filter((x) => x.state)
    .sort((a, b) => RANK[a.state!.level] - RANK[b.state!.level]);

  return (
    <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }}>
      <View>
        <Muted>Gear and offline</Muted>
        <H1>Gear and settings</H1>
      </View>

      <Link href="/gear/locker" asChild>
        <Pressable accessibilityRole="link" style={{ backgroundColor: C.card, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', minHeight: 64 }}>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 18, fontWeight: '700' }}>Gear locker</Text>
            <Muted>{items.length} {items.length === 1 ? 'item' : 'items'} · {kits.length} {kits.length === 1 ? 'kit' : 'kits'}</Muted>
          </View>
          <Text style={{ color: C.muted, fontSize: 24 }}>›</Text>
        </Pressable>
      </Link>

      <Card>
        <H2>Service tracker</H2>
        <Muted>Counted from your log. Set a service interval on any item in the locker to track it here.</Muted>
        {tracked.length === 0 ? <Muted style={{ paddingTop: 6 }}>Nothing tracked yet.</Muted> : tracked.map(({ i, count, since, state }) => (
          <Link key={i.id} href={{ pathname: '/gear/item/[id]', params: { id: i.id } }} asChild>
            <Pressable accessibilityRole="link" style={{ borderTopWidth: 1, borderTopColor: C.line, paddingVertical: 10, gap: 2 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '600', flexShrink: 1 }}>{i.name}</Text>
                <Text style={{ color: LEVEL[state!.level], fontSize: 15, fontWeight: '700' }}>{state!.label}</Text>
              </View>
              <Muted>
                {i.service?.last ? `Serviced ${monthYear(i.service.last)} · ${since} ${since === 1 ? 'dive' : 'dives'} since` : `${count} dives`}
              </Muted>
            </Pressable>
          </Link>
        ))}
      </Card>

      <Card>
        <H2>Works offline</H2>
        <Muted>Your log, gear and packing lists live on this phone, so Logged works on a boat with no signal. Nothing needs to sync.</Muted>
      </Card>
      <H2>Settings</H2>
      <NavCard href="/settings/appearance" title="Appearance" sub="Background colour and wallpapers" />
      <NavCard href="/legal/disclaimer" title="Safety disclaimer and E&OE" sub="Logged is a logbook, not a dive computer" />
      <NavCard href="/legal/privacy" title="Privacy policy" sub="Your logbook stays on your phone" />
      <NavCard href="/legal/terms" title="Terms of use" />
      <NavCard href="/legal/copyright" title="Copyright and credits" sub={`© 2026 ${OWNER}`} />
      <Muted style={{ textAlign: 'center' }}>Logged {Constants.expoConfig?.version ?? ''}</Muted>
    </ScrollView>
  );
}
