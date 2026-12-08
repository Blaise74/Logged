import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Card, H2, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { badges, challenges } from '@/lib/insights';
import { useDives } from '@/lib/use-dives';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function ChallengesScreen() {
  const { dives } = useDives();
  const now = new Date();
  const list = useMemo(() => challenges(dives, now), [dives]); // eslint-disable-line react-hooks/exhaustive-deps
  const earned = useMemo(() => badges(dives), [dives]);
  const got = earned.filter((b) => b.earned).length;
  const month = now.toLocaleDateString(undefined, { month: 'long' });
  const active = list.filter((c) => c.done < c.goal).length;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Muted>{month} · {active ? `${active} to go` : 'all done this month'}</Muted>
        <Text style={ui.h1} accessibilityRole="header">Challenges</Text>
      </View>

      <Card>
        <H2>This month</H2>
        {list.map((c) => {
          const pct = c.goal ? c.done / c.goal : 0;
          const done = c.done >= c.goal;
          const tint = done ? C.sand : C.cyan;
          const shown = c.id === 'time' ? `${c.done < 60 ? `${c.done} min` : `${(c.done / 60).toFixed(1)} h`} of ${c.goal / 60} h` : `${c.done} of ${c.goal}`;
          return (
            <View key={c.id} style={{ gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: C.line }}
              accessible accessibilityLabel={`${c.title}, ${shown}${done ? ', done' : ''}`}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                <Text style={{ color: C.text, fontSize: 15, fontWeight: '600', flexShrink: 1 }}>{c.title}</Text>
                <Text style={{ color: tint, fontSize: 14 }}>{done ? 'Done ✓' : shown}</Text>
              </View>
              <Muted style={{ fontSize: 13 }}>{c.detail}</Muted>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: C.line }}>
                <View style={{ width: `${Math.round(pct * 100)}%`, height: 8, borderRadius: 4, backgroundColor: tint }} />
              </View>
            </View>
          );
        })}
        <Muted style={{ fontSize: 12 }}>Worked out from your log. They start again on the 1st.</Muted>
      </Card>

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <H2>Badges</H2>
        <Muted>{got} of {earned.length}</Muted>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {earned.map((b, i) => {
          const on = !!b.earned;
          const tint = [C.cyan, C.sand, C.coral][i % 3];
          return (
            <View key={b.id} style={{ width: '31%', alignItems: 'center', gap: 4, opacity: on ? 1 : 0.45 }}
              accessible accessibilityLabel={`${b.title}, ${on ? `earned ${day(b.earned!)}` : 'not yet'}`}>
              <View style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 2, borderStyle: on ? 'solid' : 'dashed', borderColor: on ? tint : C.lineHi,
                alignItems: 'center', justifyContent: 'center', padding: 6, transform: [{ rotate: `${(i % 5) * 3 - 6}deg` }] }}>
                <Text style={{ color: on ? tint : C.muted, fontSize: 14, fontWeight: '800', textAlign: 'center' }} numberOfLines={2}>{b.title}</Text>
              </View>
              <Text style={{ color: C.muted, fontSize: 11, textAlign: 'center' }} numberOfLines={2}>{on ? day(b.earned!) : b.detail}</Text>
            </View>
          );
        })}
      </View>
      <Muted style={{ fontSize: 12 }}>
        Dive shop stamps and citizen science need dive centres and research projects to be online with Logged, so they aren&apos;t in this version.
      </Muted>
    </ScrollView>
  );
}
