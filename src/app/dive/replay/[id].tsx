import { useLocalSearchParams } from 'expo-router';
import { columnWidth } from '@/components/backdrop';
import { useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Line, Path, Polygon, RadialGradient, Stop } from 'react-native-svg';
import { Chip, H1, Muted, Tile } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { buildPath, extent, newRouteSeed, pointAt, project, sampleIndexAt } from '@/lib/replay';
import { useDives } from '@/lib/use-dives';

const SPEEDS = [30, 60, 120] as const;

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export default function ReplayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { dives } = useDives();
  const d = dives.find((x) => x.id === id);
  const { width: screen } = useWindowDimensions();
  const W = columnWidth(screen) - 40;
  const H = Math.round(W * 1.05);

  // A new random route every time the replay opens, and on "New route".
  const [seed, setSeed] = useState(newRouteSeed);
  const path = useMemo(() => (d ? buildPath(d.samples, seed) : []), [d, seed]);
  const E = useMemo(() => extent(path) * 1.15, [path]);
  const end = path.length ? path[path.length - 1].t : 0;
  const maxD = Math.max(5, d?.maxDepth ?? 5);

  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(60);
  const [yaw, setYaw] = useState(0.7);
  const [tilt, setTilt] = useState(0.62);

  // Playback clock.
  useEffect(() => {
    if (!playing || !end) return;
    let raf = 0, last = 0;
    const tick = (now: number) => {
      if (last) {
        setT((v) => {
          const n = v + ((now - last) / 1000) * speed;
          if (n >= end) { setPlaying(false); return end; }
          return n;
        });
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, end]);

  // Drag the scene to turn it and tilt it. The responder is made once and reads the
  // angles from refs: rebuilding it on every move (as before) dropped the drag on iOS and Android.
  const [dragging, setDragging] = useState(false);
  const view = useRef({ yaw, tilt });
  view.current = { yaw, tilt };
  const start = useRef({ yaw, tilt });
  const turn = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: () => { start.current = { ...view.current }; setDragging(true); },
    onPanResponderMove: (_, g) => {
      setYaw(start.current.yaw + g.dx / 140);
      setTilt(Math.min(1.25, Math.max(0.2, start.current.tilt - g.dy / 260)));
    },
    onPanResponderRelease: () => setDragging(false),
    onPanResponderTerminate: () => setDragging(false),
  })).current;

  // Scrub along the bar.
  const barW = W - 60;
  const scrub = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { setPlaying(false); setT(Math.min(1, Math.max(0, e.nativeEvent.locationX / barW)) * end); },
    onPanResponderMove: (e) => setT(Math.min(1, Math.max(0, e.nativeEvent.locationX / barW)) * end),
  }), [barW, end]);

  if (!d) return <View style={{ padding: 20 }}><Muted>Dive not found.</Muted></View>;
  if (path.length < 2) return <View style={{ padding: 20 }}><Muted>This dive has no depth profile to replay.</Muted></View>;

  // Fit the whole scene in the box at any turn: the seabed square spins inside a circle of radius √2·E.
  const floor = maxD + 1;
  const dz = (1.1 * E) / maxD;
  const R = Math.SQRT2 * E;
  const spanY = 2 * R * Math.sin(tilt) + floor * dz * Math.cos(tilt);
  const fit = Math.min((W - 28) / (2 * R), (H - 28) / spanY);
  const ox = W / 2;
  const oy = (H - spanY * fit) / 2 + R * Math.sin(tilt) * fit;
  const P = (x: number, y: number, z: number) => {
    const p = project({ x, y, z }, yaw, tilt, fit, dz * fit);
    return { x: ox + p.sx, y: oy + p.sy };
  };
  const quad = (z: number) => [[-E, -E], [E, -E], [E, E], [-E, E]].map(([x, y]) => { const q = P(x, y, z); return `${q.x},${q.y}`; }).join(' ');
  const line = (pts: { x: number; y: number; z: number }[], z?: number) =>
    pts.map((p, i) => { const q = P(p.x, p.y, z ?? p.z); return `${i ? 'L' : 'M'}${q.x.toFixed(1)},${q.y.toFixed(1)}`; }).join('');

  const now = pointAt(path, t);
  const idx = sampleIndexAt(d.samples, t);
  const done = path.filter((p) => p.t <= t);
  const sNow = d.samples[idx];
  // Heart rate only when the watch recorded it: the last beat reading at or before this moment.
  let heart: number | undefined;
  for (let i = idx; i >= 0 && heart === undefined; i--) if (d.samples[i].heartRate) heart = d.samples[i].heartRate;
  const hasHeart = d.samples.some((s) => !!s.heartRate);
  const diver = P(now.x, now.y, now.z);
  const top = P(now.x, now.y, 0);
  const shadow = P(now.x, now.y, floor);

  // Seabed grid lines.
  const grid: { a: { x: number; y: number }; b: { x: number; y: number } }[] = [];
  for (let i = -2; i <= 2; i++) {
    const k = (E * i) / 2;
    grid.push({ a: P(k, -E, floor), b: P(k, E, floor) }, { a: P(-E, k, floor), b: P(E, k, floor) });
  }
  // A depth ruler on one corner of the surface.
  const ruler = [0, ...[5, 10, 20, 30, 40].filter((m) => m < maxD), Math.round(maxD)];

  return (
    <ScrollView scrollEnabled={!dragging} contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <H1>Replay</H1>
      <Muted>{d.site || 'Your dive'} · drag the picture to turn and tilt it</Muted>

      <View {...turn.panHandlers} style={[st.scene, { width: W, height: H }]} accessibilityLabel={`3D replay of the dive, now at ${now.z.toFixed(1)} metres`}>
        <Svg width={W} height={H} pointerEvents="none">
          <Defs>
            <RadialGradient id="glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={'#DBFC04'} stopOpacity="0.9" />
              <Stop offset="1" stopColor={'#DBFC04'} stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Polygon points={quad(floor)} fill="rgba(244,200,106,0.16)" stroke="rgba(244,200,106,0.4)" strokeWidth={1} />
          {grid.map((g, i) => <Line key={i} x1={g.a.x} y1={g.a.y} x2={g.b.x} y2={g.b.y} stroke="rgba(244,200,106,0.18)" strokeWidth={1} />)}
          {ruler.map((m) => {
            const a = P(-E, -E, m), b = P(-E * 0.94, -E, m);
            return <Line key={m} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={'#8fb3c4'} strokeWidth={1} />;
          })}
          <Line x1={P(-E, -E, 0).x} y1={P(-E, -E, 0).y} x2={P(-E, -E, floor).x} y2={P(-E, -E, floor).y} stroke="rgba(110,190,235,0.22)" strokeWidth={1} />
          <Path d={line(path, floor)} stroke="rgba(0,0,0,0.35)" strokeWidth={3} fill="none" />
          <Path d={line(path)} stroke="rgba(232,244,248,0.22)" strokeWidth={2} fill="none" strokeLinejoin="round" />
          <Path d={line(done)} stroke={'#DBFC04'} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Line x1={top.x} y1={top.y} x2={diver.x} y2={diver.y} stroke="rgba(79,214,224,0.5)" strokeWidth={1} strokeDasharray="3 4" />
          <Circle cx={shadow.x} cy={shadow.y} r={5} fill="rgba(0,0,0,0.4)" />
          <Polygon points={quad(0)} fill="rgba(79,214,224,0.08)" stroke="rgba(79,214,224,0.45)" strokeWidth={1} />
          <Circle cx={diver.x} cy={diver.y} r={18} fill="url(#glow)" />
          <Circle cx={diver.x} cy={diver.y} r={6} fill={'#e8f4f8'} stroke={'#DBFC04'} strokeWidth={2} />
        </Svg>
        <Text pointerEvents="none" style={[st.depthTag, { left: Math.min(W - 90, diver.x + 12), top: Math.max(4, diver.y - 26) }]}>{now.z.toFixed(1)} m</Text>
      </View>

      <View style={st.controls}>
        <Pressable onPress={() => { if (t >= end) setT(0); setPlaying((p) => !p); }} accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause' : 'Play'} style={st.play}>
          <Text style={st.playText}>{playing ? '❚❚' : '▶'}</Text>
        </Pressable>
        <View style={{ flex: 1, gap: 6 }}>
          <View {...scrub.panHandlers} style={st.bar} accessibilityRole="adjustable" accessibilityLabel={`Time ${clock(t)} of ${clock(end)}`}>
            <View pointerEvents="none" style={[st.barFill, { width: `${(t / end) * 100}%` }]} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Muted>{clock(t)}</Muted>
            <Muted>{clock(end)}</Muted>
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {SPEEDS.map((s) => <Chip key={s} label={`${s}×`} on={speed === s} onPress={() => setSpeed(s)} />)}
        <View style={{ flex: 1 }} />
        <Chip label="🔀 New route" on={false} onPress={() => { setSeed(newRouteSeed()); setT(0); setPlaying(true); }} />
      </View>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tile label="Depth" value={`${now.z.toFixed(1)} m`} />
        <Tile label="Temp" value={sNow?.temp !== undefined ? `${sNow.temp.toFixed(0)}°` : '–'} />
        <Tile label="No-stop" value={sNow?.ndl !== undefined ? `${Math.round(sNow.ndl / 60)} min` : '–'} />
        {hasHeart ? <Tile label="Heart" value={heart ? `♥ ${Math.round(heart)}` : '–'} /> : null}
      </View>

      <Muted>Depth and time come from your dive computer. Computers don&apos;t record where you swam, so the route across the reef is made up, and changes each time. Tap New route for another.</Muted>
    </ScrollView>
  );
}

const st = themed(() => StyleSheet.create({
  scene: { alignSelf: 'center', borderRadius: 18, overflow: 'hidden', backgroundColor: 'rgba(20, 5, 56, 0.92)', borderWidth: 1, borderColor: C.line },
  depthTag: { position: 'absolute', color: '#e8f4f8', fontSize: 13, fontWeight: '700', backgroundColor: 'rgba(39,10,113,0.85)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  play: { width: 48, height: 48, borderRadius: 24, backgroundColor: C.cyan, alignItems: 'center', justifyContent: 'center' },
  playText: { color: C.ink, fontSize: 18, fontWeight: '800' },
  bar: { height: 28, justifyContent: 'center', borderRadius: 14, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, overflow: 'hidden' },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.tint },
}));
