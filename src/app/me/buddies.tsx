import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import { Button, Card, H2, Muted, Tile, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { BuddyInbox } from '@/components/pro-cards';
import { buddies, type Buddy } from '@/lib/insights';
import { useDives } from '@/lib/use-dives';

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

function Avatar({ b, size, hi }: { b: Buddy; size: number; hi?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: hi ? C.cyan : C.cardHi, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: hi ? C.ink : C.text, fontWeight: '800', fontSize: size * 0.38 }}>{b.initials}</Text>
    </View>
  );
}

export default function BuddiesScreen() {
  const { dives } = useDives();
  const list = useMemo(() => buddies(dives), [dives]);
  const byId = useMemo(() => new Map(dives.map((d) => [d.id, d])), [dives]);
  const [open, setOpen] = useState<string | null>(null);
  const top = list[0];

  const shareWith = async (b: Buddy) => {
    const last = byId.get(b.diveIds[b.diveIds.length - 1]);
    if (!last) return;
    const lines = [
      `Dive #${last.number ?? ''} with ${b.name}`.trim(),
      `${last.site ?? 'Unknown site'} · ${day(last.start)}`,
      `${last.maxDepth.toFixed(1)} m · ${Math.round(last.durationSec / 60)} min${last.minTemp !== undefined ? ` · ${last.minTemp.toFixed(0)}°` : ''}`,
      `We've done ${b.count} ${b.count === 1 ? 'dive' : 'dives'} together. Logged with Logged.`,
    ];
    await Share.share({ message: lines.join('\n') });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Muted>{list.length} {list.length === 1 ? 'buddy' : 'buddies'} from your log</Muted>
        <Text style={ui.h1} accessibilityRole="header">Buddies</Text>
      </View>
      <Button title="Scan a buddy's dive" onPress={() => router.push('/buddy/scan')} />
      <Muted>To sign a dive for your buddy, open the dive and tap Swap with a buddy.</Muted>
      <BuddyInbox />

      {!top ? (
        <Card><Muted>No buddies yet. Add a buddy when you edit a dive, and everyone you dive with shows up here.</Muted></Card>
      ) : (
        <>
          <Card style={{ gap: 12, borderWidth: 1, borderColor: C.lineHi }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Avatar b={top} size={56} hi />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontSize: 22, fontWeight: '800' }}>{top.name}</Text>
                <Muted>Your top buddy</Muted>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Tile label="Together" value={`${top.count} ${top.count === 1 ? 'dive' : 'dives'}`} />
              <Tile label="Since" value={top.first.slice(0, 4)} />
              <Tile label="Last" value={top.last.slice(0, 4)} />
            </View>
            <Muted style={{ color: C.soft, fontSize: 15, lineHeight: 21 }}>
              {top.lastSite ? `Last dived together at ${top.lastSite}. ` : ''}
              {top.sharedSpecies ? `You logged ${top.sharedSpecies} species on dives together.` : ''}
            </Muted>
            <Button title="Share our last dive" onPress={() => shareWith(top)} />
          </Card>

          <H2>Everyone you&apos;ve dived with</H2>
          <View>
            {list.map((b) => {
              const on = open === b.name;
              return (
                <Pressable key={b.name} onPress={() => setOpen(on ? null : b.name)} accessibilityRole="button" accessibilityState={{ expanded: on }}
                  style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Avatar b={b} size={40} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: C.text, fontWeight: '600', fontSize: 15 }} numberOfLines={1}>{b.name}</Text>
                      <Muted style={{ fontSize: 13 }}>{`Last: ${b.lastSite ?? day(b.last)}`}</Muted>
                    </View>
                    <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{b.count} {b.count === 1 ? 'dive' : 'dives'}</Text>
                  </View>
                  {on && (
                    <View style={{ paddingLeft: 52, gap: 2 }}>
                      {[...b.diveIds].reverse().slice(0, 10).map((id) => {
                        const d = byId.get(id);
                        if (!d) return null;
                        return (
                          <Pressable key={id} onPress={() => router.push({ pathname: '/dive/[id]', params: { id } })} accessibilityRole="link" style={{ paddingVertical: 6 }}>
                            <Text style={{ color: C.cyan, fontSize: 14 }}>#{d.number ?? '–'} · {d.site ?? 'Unknown site'} · {day(d.start)} ›</Text>
                          </Pressable>
                        );
                      })}
                      <Pressable onPress={() => shareWith(b)} accessibilityRole="button" style={{ paddingVertical: 6 }}>
                        <Text style={{ color: C.coral, fontSize: 14, fontWeight: '700' }}>Share our last dive</Text>
                      </Pressable>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </>
      )}
      <Muted style={{ fontSize: 12 }}>Signing each other&apos;s logs by scanning a code needs an online account, so it isn&apos;t in this version.</Muted>
    </ScrollView>
  );
}
