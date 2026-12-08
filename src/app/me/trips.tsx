import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, Text, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Button, Card, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { trips, type Trip } from '@/lib/insights';
import { useDives } from '@/lib/use-dives';

const PAPER = '#f3efe6', INK = '#12303f';
const day = (iso: string, year = true) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
const span = (t: Trip) => (t.from.slice(0, 10) === t.to.slice(0, 10) ? day(t.from) : `${day(t.from, t.from.slice(0, 4) !== t.to.slice(0, 4))} to ${day(t.to)}`);

/** The trip's dive sites joined in the order they were dived, drawn to fit the card. */
function RouteMap({ t }: { t: Trip }) {
  const W = 350, H = 170, pad = 28;
  const pts: { lat: number; lon: number }[] = [];
  for (const d of t.dives) {
    if (d.lat === undefined || d.lon === undefined) continue;
    const last = pts[pts.length - 1];
    if (!last || Math.abs(last.lat - d.lat) > 0.002 || Math.abs(last.lon - d.lon) > 0.002) pts.push({ lat: d.lat, lon: d.lon });
  }
  const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
  const midLat = pts.length ? (Math.max(...lats) + Math.min(...lats)) / 2 : 0;
  const k = Math.cos((midLat * Math.PI) / 180);
  const spanX = Math.max(((Math.max(...lons) - Math.min(...lons)) || 0) * k, 0.01);
  const spanY = Math.max((Math.max(...lats) - Math.min(...lats)) || 0, 0.01);
  const scale = Math.min((W - 2 * pad) / spanX, (H - 2 * pad) / spanY);
  const cx = pts.length ? (Math.max(...lons) + Math.min(...lons)) / 2 : 0;
  const xy = pts.map((p) => ({ x: W / 2 + (p.lon - cx) * k * scale, y: H / 2 - (p.lat - midLat) * scale }));
  const route = xy.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={`Map of ${t.sites.length} dive sites on this trip`}>
      <Rect x="0" y="0" width={W} height={H} fill="#bfe6ee" />
      {[30, 70, 110, 150].map((y) => <Path key={y} d={`M0 ${y} Q ${W / 4} ${y - 8} ${W / 2} ${y} T ${W} ${y}`} stroke="#a9dbe5" strokeWidth={2} fill="none" />)}
      {xy.length > 1 && <Path d={route} fill="none" stroke={INK} strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />}
      {xy.map((p, i) => <Circle key={i} cx={p.x} cy={p.y} r={7} fill={C.coral} stroke={PAPER} strokeWidth={3} />)}
    </Svg>
  );
}

function Postcard({ t }: { t: Trip }) {
  const stat = (v: string, l: string) => (
    <View style={{ flex: 1 }}>
      <Text style={{ color: INK, fontSize: 24, fontWeight: '800' }}>{v}</Text>
      <Text style={{ color: INK, fontSize: 12 }}>{l}</Text>
    </View>
  );
  const seen = t.species.slice(0, 4);
  return (
    <View style={{ borderRadius: 20, backgroundColor: PAPER, overflow: 'hidden' }}>
      <View style={{ backgroundColor: '#bfe6ee' }}><RouteMap t={t} /></View>
      <View style={{ padding: 18, gap: 10 }}>
        <Text style={{ color: '#0f6e80', fontSize: 13, fontWeight: '700' }}>Trip postcard · {span(t)}</Text>
        <Text style={{ color: INK, fontSize: 34, lineHeight: 36, fontWeight: '800' }}>{t.title}</Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {stat(String(t.dives.length), 'dives')}
          {stat(`${t.hours} h`, 'underwater')}
          {stat(t.deepest.toFixed(1), 'm deepest')}
          {t.species.length > 0 && stat(String(t.species.length), 'species')}
        </View>
        {t.sites.length > 1 && <Text style={{ color: INK, fontSize: 15, lineHeight: 21 }}>{t.sites.join(', ')}.</Text>}
        {seen.length > 0 && <Text style={{ color: INK, fontSize: 15, lineHeight: 21 }}>Saw {seen.join(', ')}{t.species.length > seen.length ? ' and more' : ''}.</Text>}
        {t.buddies.length > 0 && <Text style={{ color: '#3d5a68', fontSize: 13 }}>With {t.buddies.slice(0, 3).join(', ')}{t.buddies.length > 3 ? ` and ${t.buddies.length - 3} more` : ''}</Text>}
      </View>
    </View>
  );
}

export default function TripsScreen() {
  const { dives } = useDives();
  const list = useMemo(() => trips(dives), [dives]);
  const [open, setOpen] = useState<string | null>(list[0]?.id ?? null);
  const shown = open ?? list[0]?.id;

  const share = (t: Trip) => Share.share({
    message: [
      `${t.title}, ${span(t)}`,
      `${t.dives.length} dives · ${t.hours} h underwater · deepest ${t.deepest.toFixed(1)} m${t.species.length ? ` · ${t.species.length} species` : ''}`,
      t.sites.length > 1 ? `Sites: ${t.sites.join(', ')}` : '',
      t.buddies.length ? `With ${t.buddies.join(', ')}` : '',
      'Logged with Logged.',
    ].filter(Boolean).join('\n'),
  });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 14 }}>
      <View style={{ gap: 2 }}>
        <Muted>{list.length} {list.length === 1 ? 'trip' : 'trips'} found in your log</Muted>
        <Text style={ui.h1} accessibilityRole="header">Trips</Text>
      </View>
      {!list.length && <Card><Muted>Dives a day or two apart in the same area become a trip here, with a postcard to share.</Muted></Card>}
      {list.map((t) => (
        shown === t.id ? (
          <View key={t.id} style={{ gap: 10 }}>
            <Postcard t={t} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}><Button title="Send to buddies" onPress={() => share(t)} /></View>
              <View style={{ flex: 1 }}><Button title="First dive" kind="ghost" onPress={() => router.push({ pathname: '/dive/[id]', params: { id: t.dives[0]!.id } })} /></View>
            </View>
          </View>
        ) : (
          <Pressable key={t.id} onPress={() => setOpen(t.id)} accessibilityRole="button"
            style={{ backgroundColor: C.card, borderRadius: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{t.title}</Text>
              <Muted style={{ fontSize: 13 }}>{span(t)}</Muted>
            </View>
            <Text style={{ color: C.cyan, fontSize: 15, fontWeight: '700' }}>{t.dives.length} dives</Text>
          </Pressable>
        )
      ))}
    </ScrollView>
  );
}
