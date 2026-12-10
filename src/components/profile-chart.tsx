import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { C, themed } from '@/constants/palette';
import { fastAscents } from '@/lib/dive-math';
import type { Sample } from '@/lib/types';

const H = 220, PAD_T = 10, PAD_B = 8;
/** Right-hand strip kept free of the profile, so depth labels never sit on the line. */
const GUTTER = 50;
/** Heart rate, from watches with a wrist or chest sensor. */
export const HEART = '#E0457B';

/** Depth profile with temperature, fast-ascent marks and a replay marker you can play or tap to move. */
export function ProfileChart({ samples }: { samples: Sample[] }) {
  const [w, setW] = useState(0);
  const [t, setT] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const end = samples.length ? samples[samples.length - 1].t : 1;
  const max = Math.max(5, Math.ceil((Math.max(...samples.map((s) => s.depth), 0) + 2) / 5) * 5);

  const X = (s: number) => (s / end) * (w - GUTTER);
  const Y = (d: number) => PAD_T + (d / max) * (H - PAD_T - PAD_B);
  const temps = samples.filter((s) => s.temp !== undefined);
  const tMin = Math.min(...temps.map((s) => s.temp as number)), tMax = Math.max(...temps.map((s) => s.temp as number));
  const TY = (c: number) => H - PAD_B - 6 - ((c - tMin) / Math.max(1, tMax - tMin)) * 50;
  const beats = useMemo(() => samples.filter((s) => s.heartRate !== undefined && s.heartRate > 0), [samples]);
  const hrMin = Math.min(...beats.map((s) => s.heartRate as number)), hrMax = Math.max(...beats.map((s) => s.heartRate as number));
  // Heart rate runs along the top band, highest beat at the top.
  const HY = (b: number) => PAD_T + 2 + (1 - (b - hrMin) / Math.max(1, hrMax - hrMin)) * 50;

  const { line, area, tempLine, hrLine, warn } = useMemo(() => {
    if (!w || !samples.length) return { line: '', area: '', tempLine: '', hrLine: '', warn: [] as string[] };
    const line = samples.map((s, i) => `${i ? 'L' : 'M'}${X(s.t).toFixed(1)} ${Y(s.depth).toFixed(1)}`).join(' ');
    const tempLine = temps.map((s, i) => `${i ? 'L' : 'M'}${X(s.t).toFixed(1)} ${TY(s.temp as number).toFixed(1)}`).join(' ');
    const hrLine = beats.map((s, i) => `${i ? 'L' : 'M'}${X(s.t).toFixed(1)} ${HY(s.heartRate as number).toFixed(1)}`).join(' ');
    const warn = fastAscents(samples).map((a) => samples.filter((s) => s.t >= a.fromT && s.t <= a.toT)
      .map((s, i) => `${i ? 'L' : 'M'}${X(s.t).toFixed(1)} ${Y(s.depth).toFixed(1)}`).join(' '));
    return { line, area: `${line} L${w - GUTTER} ${PAD_T} L0 ${PAD_T} Z`, tempLine, hrLine, warn };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w, samples]);

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  const at = useMemo(() => {
    if (t === null || !samples.length) return null;
    let i = 1;
    while (i < samples.length - 1 && samples[i].t < t) i++;
    const a = samples[i - 1], b = samples[i] ?? a;
    const f = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    const depth = a.depth + (b.depth - a.depth) * f;
    const rate = b.t === a.t ? 0 : ((a.depth - b.depth) / (b.t - a.t)) * 60;
    let heart: number | undefined;
    for (const s of beats) { if (s.t > t) break; heart = s.heartRate; }
    return { depth, temp: a.temp, rate, heart: heart ?? beats[0]?.heartRate };
  }, [t, samples]);

  // Whole-dive figures shown while the replay is idle.
  const sum = useMemo(() => {
    if (!samples.length) return null;
    let maxDepth = 0, maxAscent = 0;
    for (let i = 0; i < samples.length; i++) {
      maxDepth = Math.max(maxDepth, samples[i].depth);
      if (i && samples[i].t > samples[i - 1].t) {
        maxAscent = Math.max(maxAscent, ((samples[i - 1].depth - samples[i].depth) / (samples[i].t - samples[i - 1].t)) * 60);
      }
    }
    const avgHr = beats.length ? Math.round(beats.reduce((n, s) => n + (s.heartRate as number), 0) / beats.length) : undefined;
    return { maxDepth, maxAscent, minTemp: temps.length ? tMin : undefined, avgHr, maxHr: beats.length ? hrMax : undefined };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [samples]);

  const play = () => {
    if (timer.current) clearInterval(timer.current);
    const step = end / 200;
    let cur = 0;
    setT(0);
    timer.current = setInterval(() => {
      cur += step;
      if (cur >= end) { setT(end); if (timer.current) clearInterval(timer.current); return; }
      setT(cur);
    }, 40);
  };

  const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  return (
    <View style={st.card}>
      <View style={st.readout}>
        {at && t !== null ? (
          <>
            <Read label="Depth" value={`${at.depth.toFixed(1)} m`} />
            <Read label="Time" value={mmss(t)} />
            <Read label="Water" value={at.temp !== undefined ? `${at.temp.toFixed(0)}°` : '—'} />
            <Read label="Rate" value={`${at.rate > 0 ? '↑' : at.rate < 0 ? '↓' : ''}${Math.abs(at.rate).toFixed(0)} m/min`}
              warn={at.rate > 10} />
            {beats.length ? <Read label="Heart" value={at.heart !== undefined ? `${Math.round(at.heart)} bpm` : '—'} color={HEART} /> : null}
          </>
        ) : (
          <>
            <Read label="Max depth" value={sum ? `${sum.maxDepth.toFixed(1)} m` : '—'} />
            <Read label="Time" value={samples.length ? mmss(end) : '—'} />
            <Read label="Coldest" value={sum?.minTemp !== undefined ? `${sum.minTemp.toFixed(0)}°` : '—'} />
            <Read label="Max ascent" value={sum ? `${sum.maxAscent.toFixed(0)} m/min` : '—'} warn={!!sum && sum.maxAscent > 10} />
            {sum?.avgHr !== undefined ? <Read label="Avg heart" value={`${sum.avgHr} bpm`} color={HEART} /> : null}
          </>
        )}
      </View>
      <Pressable onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}
        onPress={(e) => { if (timer.current) clearInterval(timer.current); setT(Math.max(0, Math.min(end, (e.nativeEvent.locationX / (w - GUTTER)) * end))); }}
        accessibilityLabel="Dive profile. Tap to see depth at a moment."
        style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H}>
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <Line key={f} x1={0} x2={w - GUTTER} y1={Y(max * f)} y2={Y(max * f)} stroke={C.line} strokeDasharray="3 4" />
            ))}
            {[0.5, 1].map((f) => (
              <SvgText key={f} x={w - 2} y={Y(max * f) + 4} fontSize={11} fill={C.muted} textAnchor="end">{`${max * f} m`}</SvgText>
            ))}
            <Rect x={0} y={Y(3)} width={w - GUTTER} height={Y(6) - Y(3)} fill={C.coral} opacity={0.08} />
            <Path d={area} fill={C.cyan} opacity={0.15} />
            {tempLine ? <Path d={tempLine} stroke={C.sand} strokeWidth={1.5} opacity={0.8} fill="none" /> : null}
            {hrLine ? <Path d={hrLine} stroke={HEART} strokeWidth={1.5} opacity={0.75} fill="none" strokeLinejoin="round" /> : null}
            <Path d={line} stroke={C.cyan} strokeWidth={2.5} fill="none" strokeLinejoin="round" />
            {warn.map((d, i) => <Path key={i} d={d} stroke={C.coral} strokeWidth={4} fill="none" strokeLinecap="round" />)}
            {at && t !== null && (
              <>
                <Line x1={X(t)} x2={X(t)} y1={PAD_T} y2={H - PAD_B} stroke={C.text} opacity={0.35} />
                <Circle cx={X(t)} cy={Y(at.depth)} r={9} fill={C.coral} opacity={0.25} />
                <Circle cx={X(t)} cy={Y(at.depth)} r={5} fill={C.coral} stroke={C.bg} strokeWidth={2} />
              </>
            )}
          </Svg>
        )}
      </Pressable>
      <View style={st.row}>
        <Pressable onPress={play} style={st.play} accessibilityRole="button" accessibilityLabel="Replay dive">
          <Text style={st.playText}>▶  Replay</Text>
        </Pressable>
        <Text style={st.legend}>
          <Text style={{ color: C.cyan }}>━</Text> depth   <Text style={{ color: C.sand }}>━</Text> temp   {beats.length ? <><Text style={{ color: HEART }}>━</Text> heart   </> : null}<Text style={{ color: C.coral }}>━</Text> ascent over 10 m/min
        </Text>
      </View>
    </View>
  );
}

function Read({ label, value, warn, color }: { label: string; value: string; warn?: boolean; color?: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={st.readLabel}>{label}</Text>
      <Text style={[st.readValue, color ? { color } : null, warn && { color: C.coral }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Text>
    </View>
  );
}

const st = themed(() => StyleSheet.create({
  card: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 20, padding: 12, gap: 8 },
  readout: { flexDirection: 'row', gap: 6 },
  readLabel: { color: C.muted, fontSize: 12 },
  readValue: { color: C.text, fontSize: 18, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  play: { backgroundColor: C.coral, borderRadius: 22, height: 44, paddingHorizontal: 16, justifyContent: 'center' },
  playText: { color: C.ink, fontWeight: '700', fontSize: 15 },
  legend: { color: C.muted, fontSize: 12, flex: 1 },
}));
