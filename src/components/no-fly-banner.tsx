import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { C } from '@/constants/palette';
import { noFly } from '@/lib/dive-math';
import type { Dive } from '@/lib/types';

/** Countdown to when it's safe to fly, following DAN's 12/18/24 hour guidance. Hidden when clear. */
export function NoFlyBanner({ dives }: { dives: Dive[] }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(t); }, []);
  const nf = noFly(dives, now);
  if (!nf) return null;
  const left = nf.clearAt.getTime() - now.getTime();
  const h = Math.floor(left / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  const frac = 1 - left / (nf.hours * 3_600_000);
  const r = 20, circ = 2 * Math.PI * r;
  const when = nf.clearAt.toLocaleString(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });
  return (
    <View style={s.box} accessibilityRole="summary" accessibilityLabel={`No flying for ${h} hours ${m} minutes`}>
      <Svg width={48} height={48}>
        <Circle cx={24} cy={24} r={r} stroke={C.line} strokeWidth={5} fill="none" />
        <Circle cx={24} cy={24} r={r} stroke={C.sand} strokeWidth={5} fill="none" strokeLinecap="round"
          strokeDasharray={`${circ * frac} ${circ}`} transform="rotate(-90 24 24)" />
      </Svg>
      <View style={{ flex: 1 }}>
        <Text style={s.kicker}>No flying for</Text>
        <Text style={s.big}>{h} h {m} min</Text>
        <Text style={s.small}>Clear to fly {when} · {nf.hours} h {nf.reason}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.cardHi, borderColor: C.lineHi, borderWidth: 1, borderRadius: 14, padding: 12 },
  kicker: { color: C.sand, fontSize: 13, fontWeight: '600' },
  big: { color: C.text, fontSize: 24, fontWeight: '800' },
  small: { color: C.muted, fontSize: 13 },
});
