import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Text as SvgText } from 'react-native-svg';
import { ProfileChart } from '@/components/profile-chart';
import { C, themed } from '@/constants/palette';
import { sac } from '@/lib/dive-math';
import type { Dive } from '@/lib/types';

/**
 * A dive laid out like a page in a paper logbook: header, where and who,
 * the profile, the tank, conditions, what kind of dive, gear, who ran it,
 * notes, and the sign-off box at the bottom.
 */
export function LogbookPage({ d, onSign }: { d: Dive; onSign?: () => void }) {
  const log = d.log ?? {};
  const start = new Date(d.start);
  const date = start.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const time = d.start.slice(11, 16);
  const minutes = Math.round(d.durationSec / 60);
  const gas = d.gases?.[0] ?? d.tanks?.[0]?.gas;
  const gasName = gas ? (gas.he ? `Trimix ${gas.o2}/${gas.he}` : gas.o2 === 21 ? 'Air' : `Nitrox ${gas.o2}%`) : undefined;
  const tank = d.tanks?.[0];
  const used = tank?.startBar !== undefined && tank?.endBar !== undefined ? Math.round(tank.startBar - tank.endBar) : undefined;
  const s = sac(d);
  const water = d.minTemp ?? d.maxTemp;
  const place = [log.area, log.country].filter(Boolean).join(', ');

  return (
    <View style={st.page}>
      {/* Header: number, date, time */}
      <View style={st.header}>
        <View>
          <Text style={st.kicker}>DIVE</Text>
          <Text style={st.number}>{d.number ?? '–'}</Text>
        </View>
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text style={st.kicker}>DATE</Text>
          <Text style={st.headVal}>{date}</Text>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={st.kicker}>TIME IN</Text>
          <Text style={st.headVal}>{time}</Text>
        </View>
      </View>

      <Section>
        <Text style={st.site}>{d.site ?? 'Unnamed site'}</Text>
        {place ? <Text style={st.sub}>{place}</Text> : null}
        <View style={st.pair}>
          <Field label="Buddy" value={d.buddy} />
          {log.instructor ? <Field label="Instructor" value={log.instructor} /> : null}
        </View>
        <View style={st.flags}>
          <Flag label="Repetitive dive" on={!!log.repetitive} />
          <Flag label="Decompression" on={!!log.deco} />
          {d.rating ? <Text style={st.stars} accessibilityLabel={`Rated ${d.rating} out of 5`}>{'★'.repeat(d.rating)}<Text style={{ color: C.line }}>{'★'.repeat(5 - d.rating)}</Text></Text> : null}
        </View>
      </Section>

      <Section title="Profile">
        {d.samples.length > 1 ? <ProfileChart samples={d.samples} /> : <SimpleProfile max={d.maxDepth} avg={d.avgDepth} minutes={minutes} gas={gasName} />}
        <View style={st.grid}>
          <Stat label="Max depth" value={`${d.maxDepth.toFixed(1)} m`} />
          <Stat label="Avg depth" value={d.avgDepth !== undefined ? `${d.avgDepth.toFixed(1)} m` : undefined} />
          <Stat label="Bottom time" value={`${minutes} min`} />
          <Stat label="Gas" value={gasName} />
          <Stat label="Dive computer" value={d.source.device} />
          <Stat label="Altitude" value={log.altitude} />
        </View>
      </Section>

      <Section title="Tank">
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <View style={{ gap: 2, width: 112 }}>
            <Text style={st.big}>{tank?.sizeL ? `${Math.round(tank.sizeL * 10) / 10} L` : '—'}</Text>
            <Text style={st.sub}>{log.tankMaterial ?? 'Material not logged'}</Text>
            {s !== undefined ? <Text style={st.sub}>{`Air use ${Math.round(s)}\u00a0L\u2060/\u2060min`}</Text> : null}
          </View>
          <View style={{ flex: 1, gap: 8 }}>
            <Gauge label="Start" bar={tank?.startBar} />
            <Gauge label="End" bar={tank?.endBar} />
            <Text style={[st.sub, { textAlign: 'right' }]}>{used !== undefined ? `Used ${used} bar` : ''}</Text>
          </View>
        </View>
      </Section>

      <Section title="Conditions">
        <View style={st.grid}>
          <Stat label="Weather" value={log.weather} />
          <Stat label="Visibility" value={log.visibility || log.visibilityM ? [log.visibilityM ? `${log.visibilityM}${/\d$/.test(log.visibilityM) ? ' m' : ''}` : '', log.visibility ? `(${log.visibility})` : ''].filter(Boolean).join(' ') : undefined} />
          <Stat label="Water" value={log.water} />
          <Stat label="Entry" value={log.entry} />
          <Stat label="Air temp" value={log.airTemp !== undefined ? `${log.airTemp}°C` : undefined} />
          <Stat label="Water temp" value={water !== undefined ? `${water.toFixed(0)}°C` : undefined} />
          <Stat label="Current" value={log.current} />
          <Stat label="Surface" value={log.surface} />
          <Stat label="Weight" value={log.weightKg !== undefined ? `${log.weightKg} kg` : undefined} />
          <Stat label="Suit" value={log.suit} />
        </View>
      </Section>

      <Section title="Dive type and activities">
        <Tags items={[...(log.activities ?? []), ...(d.tags ?? []).filter((t) => !log.activities?.includes(t) && t !== log.country)]} empty="None logged" />
      </Section>

      <Section title="Equipment">
        <Tags items={log.equipment ?? []} empty="None logged" />
      </Section>

      <Section title="Operator and trip">
        <View style={st.grid}>
          <Stat label="Operator" value={log.operator} />
          <Stat label="Trip" value={log.trip} />
          <Stat label="Boat" value={log.boat} />
          <Stat label="Divemaster" value={log.divemaster} />
        </View>
      </Section>

      <Section title="Notes">
        <Text style={st.notes}>{d.notes || 'No notes.'}</Text>
        {d.species?.length ? <Text style={[st.sub, { marginTop: 6 }]}>Seen: {d.species.join(', ')}</Text> : null}
      </Section>

      <Section title="Verified by" last>
        {d.signatures?.map((sg) => (
          <View key={sg.key} style={st.signed}>
            <Text style={st.signName}>{sg.name}</Text>
            <Text style={st.sub}>Signed {new Date(sg.at).toLocaleDateString()} · digital signature checked</Text>
          </View>
        ))}
        {d.handSignatures?.map((h) => (
          <Pressable key={h.id} onPress={onSign} disabled={!onSign} style={st.signed} accessibilityLabel={`Signed by ${h.name}`}>
            <Svg width="100%" height={70} viewBox="0 0 300 120" preserveAspectRatio="xMinYMid meet">
              <Path d={h.path} stroke={C.text} strokeWidth={3.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
            <Text style={[st.value, { fontWeight: '700' }]}>{h.name}{h.role ? ` · ${h.role}` : ''}{h.cert ? ` · ${h.cert}` : ''}</Text>
            <Text style={st.sub}>Signed on this phone {new Date(h.at).toLocaleDateString()}</Text>
          </Pressable>
        ))}
        {!d.signatures?.length && !d.handSignatures?.length ? (
          <Pressable onPress={onSign} disabled={!onSign} style={st.signBox} accessibilityRole="button" accessibilityLabel="Add a signature">
            <Text style={st.sub}>{onSign ? 'Tap to sign: buddy, divemaster or instructor' : 'Buddy, divemaster or instructor signature'}</Text>
          </Pressable>
        ) : onSign ? (
          <Pressable onPress={onSign} accessibilityRole="button" style={{ paddingVertical: 6 }}>
            <Text style={{ color: C.cyan, fontWeight: '700', fontSize: 15 }}>+ Add another signature</Text>
          </Pressable>
        ) : null}
      </Section>
    </View>
  );
}

function Section({ title, children, last }: { title?: string; children: ReactNode; last?: boolean }) {
  return (
    <View style={[st.section, last && { borderBottomWidth: 0 }]}>
      {title ? <Text style={st.kicker} accessibilityRole="header">{title.toUpperCase()}</Text> : null}
      {children}
    </View>
  );
}

function Field({ label, value }: { label: string; value?: string }) {
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={st.label}>{label}</Text>
      <Text style={[st.value, !value && { color: C.muted }]}>{value || '—'}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value?: string }) {
  return (
    <View style={st.stat}>
      <Text style={st.label}>{label}</Text>
      <Text style={[st.value, !value && { color: C.muted }]} numberOfLines={2}>{value || '—'}</Text>
    </View>
  );
}

function Flag({ label, on }: { label: string; on: boolean }) {
  return (
    <View style={[st.flag, on && { borderColor: C.sand, backgroundColor: 'rgba(244,200,106,0.12)' }]} accessibilityLabel={`${label}: ${on ? 'yes' : 'no'}`}>
      <Text style={{ color: on ? C.sand : C.muted, fontWeight: '700', fontSize: 13 }}>{on ? '● ' : '○ '}{label}</Text>
    </View>
  );
}

function Tags({ items, empty }: { items: string[]; empty: string }) {
  if (!items.length) return <Text style={[st.value, { color: C.muted }]}>{empty}</Text>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {items.map((t) => <View key={t} style={st.tag}><Text style={{ color: C.text, fontSize: 14 }}>{t}</Text></View>)}
    </View>
  );
}

function Gauge({ label, bar }: { label: string; bar?: number }) {
  const pct = bar !== undefined ? Math.max(0, Math.min(1, bar / 230)) : 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={[st.label, { width: 36 }]}>{label}</Text>
      <View style={st.gauge}><View style={[st.gaugeFill, { width: `${pct * 100}%` }]} /></View>
      <Text style={[st.value, { width: 70, textAlign: 'right' }]}>{bar !== undefined ? `${Math.round(bar)} bar` : '—'}</Text>
    </View>
  );
}

/** For dives with no recorded profile: the classic logbook trapezoid. */
function SimpleProfile({ max, avg, minutes, gas }: { max: number; avg?: number; minutes: number; gas?: string }) {
  // Labels sit in clear space: above the surface lines, left of the descent, and inside the bottom of the trough.
  const W = 300, H = 124, TOP = 30, BOT = 108;
  const path = `M 10 ${TOP} L 70 ${TOP} L 110 ${BOT} L 210 ${BOT} L 250 ${TOP} L 290 ${TOP}`;
  return (
    <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} accessibilityLabel={`Square profile, ${max} metres for ${minutes} minutes`}>
      <Path d={`${path} Z`} fill="rgba(79,214,224,0.10)" />
      <Path d={path} stroke={C.cyan} strokeWidth={3} fill="none" strokeLinejoin="round" />
      {avg !== undefined ? <SvgText x={10} y={TOP - 10} fill={C.muted} fontSize={12}>{`avg ${avg} m`}</SvgText> : null}
      {gas ? <SvgText x={290} y={TOP - 10} fill={C.muted} fontSize={12} textAnchor="end">{gas}</SvgText> : null}
      <SvgText x={88} y={BOT} fill={C.text} fontSize={13} textAnchor="end">{`${max} m`}</SvgText>
      <SvgText x={160} y={BOT - 10} fill={C.text} fontSize={15} fontWeight="700" textAnchor="middle">{`${minutes} min`}</SvgText>
    </Svg>
  );
}

const st = themed(() => StyleSheet.create({
  page: { backgroundColor: C.card, borderColor: C.line, borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 18, paddingVertical: 14, backgroundColor: 'rgba(79,214,224,0.10)', borderBottomColor: C.lineHi, borderBottomWidth: 1 },
  number: { color: C.cyan, fontSize: 34, fontWeight: '800', lineHeight: 38 },
  headVal: { color: C.text, fontSize: 18, fontWeight: '700' },
  section: { paddingHorizontal: 18, paddingVertical: 14, gap: 10, borderBottomColor: C.line, borderBottomWidth: StyleSheet.hairlineWidth },
  kicker: { color: C.muted, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  site: { color: C.text, fontSize: 24, fontWeight: '800' },
  sub: { color: C.muted, fontSize: 14 },
  label: { color: C.muted, fontSize: 12, fontWeight: '600' },
  value: { color: C.text, fontSize: 16 },
  big: { color: C.text, fontSize: 24, fontWeight: '800' },
  pair: { flexDirection: 'row', gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  stat: { width: '50%', paddingRight: 8, gap: 2 },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  flag: { borderWidth: 1, borderColor: C.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  stars: { color: C.sand, fontSize: 18, marginLeft: 'auto' },
  tag: { backgroundColor: C.cardHi, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  gauge: { flex: 1, height: 12, borderRadius: 6, backgroundColor: C.cardHi, overflow: 'hidden' },
  gaugeFill: { height: '100%', backgroundColor: C.cyan, borderRadius: 6 },
  notes: { color: C.soft, fontSize: 15, lineHeight: 22 },
  signBox: { height: 84, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.lineHi, justifyContent: 'flex-end', padding: 10 },
  signed: { borderRadius: 12, borderWidth: 1, borderColor: C.cyan, padding: 12, gap: 2, marginBottom: 8 },
  signName: { color: C.text, fontSize: 20, fontStyle: 'italic', fontWeight: '600' },
}));
