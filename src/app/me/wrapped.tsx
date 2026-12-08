import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { LoggedMark } from '@/components/logo';
import { recap, years, type Recap } from '@/lib/insights';
import { shareView, type ViewRef } from '@/lib/share-image';
import { useDives } from '@/lib/use-dives';

type Slide = { key: string; top: string; bottom: string; kicker: string; big: string; line?: string; art?: 'down' | 'rings' | 'fish' | 'wave' };

function slidesFor(r: Recap): Slide[] {
  const s: Slide[] = [{ key: 'intro', top: '#0f6b8f', bottom: '#041a2a', kicker: 'Logged Wrapped', big: `Your ${r.year}\nunderwater`, line: 'Tap to see how it went.', art: 'wave' }];
  const days = r.hours / 24;
  s.push({
    key: 'time', top: '#ff7a59', bottom: '#3a0f3d', kicker: `${r.dives} ${r.dives === 1 ? 'dive' : 'dives'}`,
    big: `${r.hours} ${r.hours === 1 ? 'hour' : 'hours'}\nunderwater`,
    line: days >= 1 ? `That's ${days.toFixed(1)} whole days breathing through a regulator.` : `That's about ${Math.max(1, Math.round(r.hours * 60 / 110))} feature films' worth.`,
    art: 'rings',
  });
  if (r.deepest) s.push({
    key: 'deep', top: '#1b2140', bottom: '#020308', kicker: 'Your deepest moment',
    big: `${r.deepest.maxDepth.toFixed(1)} m`, line: r.deepest.site ? `at ${r.deepest.site}` : undefined, art: 'down',
  });
  if (r.topSite) s.push({
    key: 'site', top: '#18a39a', bottom: '#06302e', kicker: 'Your happy place',
    big: r.topSite.name, line: `You went back ${r.topSite.count} ${r.topSite.count === 1 ? 'time' : 'times'}. Across ${r.sites} ${r.sites === 1 ? 'site' : 'sites'} in all.`, art: 'wave',
  });
  if (r.topBuddy) s.push({
    key: 'buddy', top: '#7a4fd6', bottom: '#160a2c', kicker: 'Your number one buddy',
    big: r.topBuddy.name, line: `${r.topBuddy.count} dives together. ${r.buddies} buddies this year.`, art: 'rings',
  });
  if (r.newSpecies) s.push({
    key: 'species', top: '#f4c86a', bottom: '#5a2a06', kicker: 'New on your life list',
    big: `${r.newSpecies} species`, line: r.firstSighting ? `Starting with ${r.firstSighting}.` : undefined, art: 'fish',
  });
  if (r.nightDives) s.push({
    key: 'night', top: '#0b1030', bottom: '#000000', kicker: 'After dark',
    big: `${r.nightDives} night ${r.nightDives === 1 ? 'dive' : 'dives'}`, line: 'Torch on, eyes wide.', art: 'rings',
  });
  s.push({ key: 'summary', top: '#0f6b8f', bottom: '#041a2a', kicker: `${r.year} wrapped`, big: '', art: 'wave' });
  return s;
}

function Art({ kind, w, h }: { kind?: Slide['art']; w: number; h: number }) {
  if (kind === 'down') return <Path d={`M${w * 0.15} ${h * 0.08} L${w * 0.3} ${h * 0.62} L${w * 0.7} ${h * 0.6} L${w * 0.86} ${h * 0.1}`} stroke="#a9e8ff" strokeOpacity={0.25} strokeWidth={10} fill="none" strokeLinejoin="round" strokeLinecap="round" />;
  if (kind === 'rings') return <>{[0.25, 0.4, 0.55].map((r) => <Circle key={r} cx={w * 0.85} cy={h * 0.18} r={w * r} fill="none" stroke="#fff" strokeOpacity={0.07} strokeWidth={22} />)}</>;
  if (kind === 'fish') return <Path d={`M${w * 0.55} ${h * 0.2} q${w * 0.18} -${w * 0.14} ${w * 0.34} 0 q-${w * 0.16} ${w * 0.14} -${w * 0.34} 0 Z M${w * 0.89} ${h * 0.2} l${w * 0.08} -${w * 0.06} v${w * 0.12} Z`} fill="#fff" opacity={0.12} />;
  return <Path d={`M0 ${h * 0.78} C${w * 0.25} ${h * 0.72} ${w * 0.45} ${h * 0.84} ${w * 0.7} ${h * 0.76} C${w * 0.85} ${h * 0.72} ${w * 0.95} ${h * 0.76} ${w} ${h * 0.74} L${w} ${h} L0 ${h} Z`} fill="#000" opacity={0.2} />;
}

function Page({ slide: s, w, h, r, children }: { slide: Slide; w: number; h: number; r: Recap; children?: ReactNode }) {
  const big = Math.min(64, w / 6);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: s.bottom }}>
      <Svg width={w} height={h} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={`g-${s.key}`} x1="0" y1="0" x2="0.4" y2="1"><Stop offset="0" stopColor={s.top} /><Stop offset="1" stopColor={s.bottom} /></LinearGradient>
        </Defs>
        <Rect width={w} height={h} fill={`url(#g-${s.key})`} />
        <Art kind={s.art} w={w} h={h} />
      </Svg>
      <View style={{ flex: 1, paddingHorizontal: 28, paddingTop: h * 0.16, paddingBottom: 40, justifyContent: 'space-between' }}>
        <View style={{ gap: 14 }}>
          <Text style={{ color: '#fff', opacity: 0.85, fontSize: 18, fontWeight: '700' }}>{s.kicker}</Text>
          {s.key === 'summary' ? (
            <View style={{ gap: 10 }}>
              {[
                ['Dives', String(r.dives)], ['Hours underwater', String(r.hours)],
                ['Deepest', r.deepest ? `${r.deepest.maxDepth.toFixed(1)} m` : '—'], ['Sites', String(r.sites)],
                ['New species', String(r.newSpecies)], ['Top buddy', r.topBuddy?.name ?? '—'],
              ].map(([k, v]) => (
                <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.18)', paddingBottom: 8 }}>
                  <Text style={{ color: '#fff', opacity: 0.8, fontSize: 18 }}>{k}</Text>
                  <Text style={{ color: '#fff', fontSize: 22, fontWeight: '800', flexShrink: 1, textAlign: 'right' }} numberOfLines={1}>{v}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: '#fff', fontSize: big, lineHeight: big * 1.05, fontWeight: '900', letterSpacing: -1 }} adjustsFontSizeToFit numberOfLines={4}>{s.big}</Text>
          )}
          {s.line ? <Text style={{ color: '#fff', fontSize: 20, lineHeight: 27 }}>{s.line}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LoggedMark size={30} />
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800' }}>Logged</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

export default function WrappedScreen() {
  const { year: y } = useLocalSearchParams<{ year?: string }>();
  const { dives } = useDives();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const year = y ? Number(y) : years(dives)[0] ?? new Date().getFullYear();
  const r = useMemo(() => recap(dives, year), [dives, year]);
  const slides = useMemo(() => slidesFor(r), [r]);
  const [i, setI] = useState(0);
  const ref = useRef<ViewRef>(null);
  // A 9:16 story page, as big as fits the screen.
  const w = Math.min(width, (height - insets.top - insets.bottom - 70) * 9 / 16);
  const h = w * 16 / 9;
  const s = slides[i];

  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top, alignItems: 'center' }}>
      <View style={{ width: w, flexDirection: 'row', gap: 4, paddingHorizontal: 10, paddingVertical: 8 }}>
        {slides.map((x, k) => <View key={x.key} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: k <= i ? '#fff' : 'rgba(255,255,255,0.3)' }} />)}
      </View>
      <View style={{ borderRadius: 18, overflow: 'hidden' }}>
        <View ref={ref} collapsable={false}><Page slide={s} w={w} h={h} r={r} /></View>
        <View style={{ position: 'absolute', inset: 0, flexDirection: 'row' }}>
          <Pressable style={{ flex: 1 }} onPress={() => setI(Math.max(0, i - 1))} accessibilityRole="button" accessibilityLabel="Previous" />
          <Pressable style={{ flex: 2 }} onPress={() => (i < slides.length - 1 ? setI(i + 1) : router.back())} accessibilityRole="button" accessibilityLabel={i < slides.length - 1 ? 'Next' : 'Close'} />
        </View>
      </View>
      <View style={{ width: w, flexDirection: 'row', gap: 10, padding: 12 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Close</Text>
        </Pressable>
        <Pressable onPress={() => shareView(ref, 16 / 9, 'Share your Wrapped')} accessibilityRole="button" style={{ flex: 2, minHeight: 46, borderRadius: 23, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#000', fontSize: 16, fontWeight: '800' }}>Share this page</Text>
        </Pressable>
      </View>
    </View>
  );
}
