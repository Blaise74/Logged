import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Column, TabBackdrop } from '@/components/backdrop';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Chip, Field, H2, Muted, s as ui, Tile } from '@/components/ui';
import { C } from '@/constants/palette';
import { num } from '@/lib/dates';
import { getKv, setKv } from '@/lib/db';
import { fN2For, intervalAdvice, tissuesNow } from '@/lib/deco';
import { endDate, fmtDuration } from '@/lib/dive-math';
import { fetchConditions, verdict, type Conditions } from '@/lib/forecast';
import { usePro } from '@/lib/pro';
import { averageSac, gasLimitMin, gasPlan, setupKey, SUITS, TANKS, weightStart, type Suit, type TankKind, type Water } from '@/lib/plan';
import { groupSites, plannedSites } from '@/lib/sites';
import { usePlanned } from '@/lib/use-planned';
import { useDives } from '@/lib/use-dives';

interface PlanPrefs {
  siteKey?: string; slot: Slot; depth: number; minutes: number; o2: number;
  tankL: string; startBar: string; sacOverride: string;
  suit: Suit; tank: TankKind; water: Water; bodyKg: string;
  worked: Record<string, number>;
  tab: Tab;
}
const DEFAULTS: PlanPrefs = {
  slot: 'now', depth: 18, minutes: 40, o2: 21, tankL: '12', startBar: '200', sacOverride: '',
  suit: '3 mm', tank: 'Aluminium', water: 'Salt', bodyKg: '', worked: {}, tab: 'conditions',
};

type Tab = 'conditions' | 'interval' | 'gas' | 'weight';
const TABS: { id: Tab; label: string }[] = [
  { id: 'conditions', label: 'Conditions' }, { id: 'interval', label: 'Interval' }, { id: 'gas', label: 'Gas' }, { id: 'weight', label: 'Weight' },
];

type Slot = 'now' | 'in3' | 'am' | 'pm';
const SLOTS: { id: Slot; label: string }[] = [
  { id: 'now', label: 'Now' }, { id: 'in3', label: 'In 3 h' }, { id: 'am', label: 'Tomorrow 08:00' }, { id: 'pm', label: 'Tomorrow 14:00' },
];
function slotTime(slot: Slot, now = new Date()): Date {
  if (slot === 'now') return now;
  if (slot === 'in3') return new Date(now.getTime() + 3 * 3600e3);
  const d = new Date(now);
  d.setDate(d.getDate() + 1);
  d.setHours(slot === 'am' ? 8 : 14, 0, 0, 0);
  return d;
}

function Stepper({ label, value, unit, step, min, max, onChange }: {
  label: string; value: number; unit: string; step: number; min: number; max: number; onChange: (v: number) => void;
}) {
  const btn = (d: number, sign: string) => (
    <Pressable onPress={() => onChange(Math.min(max, Math.max(min, value + d)))} hitSlop={6} accessibilityRole="button"
      accessibilityLabel={`${sign === '+' ? 'More' : 'Less'} ${label.toLowerCase()}`} style={st.step}>
      <Text style={{ color: C.text, fontSize: 22, fontWeight: '600' }}>{sign}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <Muted>{label}</Muted>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {btn(-step, '−')}
        <Text style={{ color: C.text, fontSize: 20, fontWeight: '700', minWidth: 58, textAlign: 'center' }}
          accessibilityLiveRegion="polite">{value} {unit}</Text>
        {btn(step, '+')}
      </View>
    </View>
  );
}

const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)] : undefined);

/** The forecast values that exist for this spot. Inland and lake sites have no sea forecast. */
function tiles(c: Conditions, loggedWater?: number): [string, string][] {
  const out: [string, string][] = [];
  if (c.waveM !== undefined) out.push(['Waves', `${c.waveM.toFixed(1)} m`]);
  if (c.swellM !== undefined) out.push(['Swell', `${c.swellM.toFixed(1)} m`]);
  if (c.currentKn !== undefined) out.push(['Current', `${c.currentKn.toFixed(1)} kn`]);
  if (c.waterC !== undefined) out.push(['Water', `${Math.round(c.waterC)}°`]);
  else if (loggedWater !== undefined) out.push(['Water (logged)', `${Math.round(loggedWater)}°`]);
  if (c.windKn !== undefined) out.push(['Wind', `${Math.round(c.windKn)} kn ${c.windDir ?? ''}`.trim()]);
  if (c.rainPct !== undefined) out.push(['Rain', `${c.rainPct}%`]);
  if (c.airC !== undefined) out.push(['Air', `${Math.round(c.airC)}°`]);
  return out;
}

function rowsOf3<T>(xs: T[]): (T | null)[][] {
  const rows: (T | null)[][] = [];
  for (let i = 0; i < xs.length; i += 3) rows.push([0, 1, 2].map((k) => xs[i + k] ?? null));
  return rows;
}

const LEVEL_COLOR = { good: C.cyan, fair: C.sand, rough: C.coral } as const;

export default function PlanScreen() {
  const db = useSQLiteContext();
  const { dives } = useDives();
  const [p, setP] = useState<PlanPrefs>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [fetched, setFetched] = useState<{ key: string; data: Conditions | null }>();
  const [now, setNow] = useState(() => new Date());
  // The forecast is a Pro feature once Pro is on sale; until then it stays open to everyone.
  const { pro, available } = usePro();
  const locked = available && !pro;

  useEffect(() => {
    getKv<PlanPrefs>(db, 'plan', DEFAULTS).then((v) => { setP({ ...DEFAULTS, ...v }); setReady(true); });
  }, [db]);
  const update = (patch: Partial<PlanPrefs>) => setP((old) => {
    const next = { ...old, ...patch };
    setKv(db, 'plan', next);
    return next;
  });
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 60e3); return () => clearInterval(t); }, []);

  const { planned, planSite } = usePlanned();
  // Planned sites first, then dived sites, most recently dived first.
  const sites = useMemo(() => [
    ...plannedSites(planned),
    ...[...groupSites(dives).sites].sort((a, b) => (a.dives[0].start < b.dives[0].start ? 1 : -1)),
  ], [dives, planned]);
  const site = sites.find((x) => x.key === planSite) ?? sites.find((x) => !x.planned) ?? sites[0];
  // A newly chosen planned site starts the plan at its expected depth.
  const siteKey = site?.key;
  useEffect(() => {
    const d = site?.planned?.depth;
    if (ready && d !== undefined) update({ depth: Math.min(40, Math.max(6, Math.round(d / 3) * 3)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteKey, ready]);
  const when = slotTime(p.slot, now);
  const whenKey = `${site?.key}|${p.slot}|${when.getHours()}`;

  useEffect(() => {
    if (!ready || !site || locked) return;
    const ac = new AbortController();
    fetchConditions(site.lat, site.lon, when, ac.signal)
      .then((data) => setFetched({ key: whenKey, data }))
      .catch(() => { if (!ac.signal.aborted) setFetched({ key: whenKey, data: null }); });
    return () => ac.abort();
    // whenKey stands in for `when`, which changes every minute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, whenKey, locked]);

  const tissue = useMemo(() => tissuesNow(dives, now), [dives, now]);
  const fN2 = fN2For(p.o2);
  const advice = useMemo(() => intervalAdvice(tissue.tissues, p.depth, p.minutes, fN2), [tissue, p.depth, p.minutes, fN2]);
  const sinceSec = tissue.last ? Math.max(0, (now.getTime() - endDate(tissue.last).getTime()) / 1000) : undefined;

  const logged = useMemo(() => averageSac(dives), [dives]);
  const sacLpm = num(p.sacOverride) ?? logged.lpm ?? 18;
  const tankL = num(p.tankL) ?? 12;
  const startBar = num(p.startBar) ?? 200;
  const gas = gasPlan({ sacLpm, tankL, startBar, depth: p.depth, minutes: p.minutes });
  const gasMax = gasLimitMin({ sacLpm, tankL, startBar, depth: p.depth });

  const setup = { suit: p.suit, tank: p.tank, water: p.water, bodyKg: num(p.bodyKg) };
  const worked = p.worked[setupKey(setup)];
  const start = weightStart(setup);
  const [kgDraft, setKgDraft] = useState('');

  const cond = fetched?.key === whenKey ? { state: fetched.data ? 'done' : 'error', data: fetched.data } : { state: 'loading', data: undefined };
  const c = cond.data;
  const loggedWater = site?.dives.length ? median(site.dives.map((d) => d.minTemp).filter((x): x is number => x !== undefined)) : undefined;
  const v = c ? verdict(c) : undefined;

  const siteSub = !site ? '' : site.planned
    ? `Planned${site.planned.depth !== undefined ? ` · about ${site.planned.depth} m` : ''}`
    : `${site.dives.length} ${site.dives.length === 1 ? 'dive' : 'dives'} logged · deepest ${site.deepest.toFixed(0)} m`;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: 'transparent' }} edges={['top']}>
      <TabBackdrop />
      <Column>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120, gap: 14 }} keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
        <Text style={ui.h1} accessibilityRole="header">Plan a dive</Text>

        {/* Where */}
        <Pressable onPress={() => router.push('/plan/sites')} accessibilityRole="button" accessibilityLabel={site ? `Site: ${site.name}. Change site` : 'Choose a site'}
          style={({ pressed }) => [st.site, pressed && { opacity: 0.7 }]}>
          <View style={[st.pin, { backgroundColor: site?.planned ? C.sand : C.cyan }]}>
            <Text style={{ color: C.bg, fontSize: 16, fontWeight: '900' }}>{site?.planned ? '★' : site ? String(Math.min(site.dives.length, 99)) : '+'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 20, fontWeight: '800' }} numberOfLines={1}>{site?.name ?? 'Choose a site'}</Text>
            <Muted>{site ? siteSub : 'Pick one you have dived, or add a new one'}</Muted>
          </View>
          <Text style={{ color: C.cyan, fontSize: 15, fontWeight: '700' }}>Change</Text>
        </Pressable>

        {/* What */}
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stepper label="Depth" value={p.depth} unit="m" step={3} min={6} max={40} onChange={(depth) => update({ depth })} />
            <Stepper label="Bottom time" value={p.minutes} unit="min" step={5} min={10} max={90} onChange={(minutes) => update({ minutes })} />
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[21, 32, 36].map((o2) => <Chip key={o2} label={o2 === 21 ? 'Air' : `EAN${o2}`} on={p.o2 === o2} onPress={() => update({ o2 })} />)}
          </View>
          {p.o2 > 21 && p.depth > Math.floor((1.4 / (p.o2 / 100) - 1) * 10) && (
            <Text style={{ color: C.coral, fontSize: 15 }}>EAN{p.o2} is past a ppO₂ of 1.4 below {Math.floor((1.4 / (p.o2 / 100) - 1) * 10)} m.</Text>
          )}
        </Card>

        {/* At a glance */}
        <View style={st.grid}>
          <Tile label="No-stop time" value={advice.ndlNow >= 120 ? '120+ min' : `${advice.ndlNow} min`} />
          <Tile label="Turn at" value={`${gas.turnBar} bar`} />
          <Tile label="Weight" value={`${worked ?? start} kg`} />
        </View>

        {/* Details, one at a time */}
        <View style={st.tabs} accessibilityRole="tablist">
          {TABS.map((t) => (
            <Pressable key={t.id} onPress={() => update({ tab: t.id })} accessibilityRole="tab" accessibilityState={{ selected: p.tab === t.id }}
              style={[st.tab, p.tab === t.id && st.tabOn]}>
              <Text style={{ color: p.tab === t.id ? C.bg : C.soft, fontSize: 14, fontWeight: '700' }} numberOfLines={1}>{t.label}</Text>
            </Pressable>
          ))}
        </View>

        {p.tab === 'conditions' && (
          <Card style={{ gap: 10 }}>
            {locked ? (
              <>
                <H2>Conditions forecast</H2>
                <Muted>Wind, swell, sea temperature and a go or no-go verdict for {site?.name ?? 'your dive sites'}. Part of Logged Pro.</Muted>
                <Button title="See Logged Pro" onPress={() => router.push('/pro')} />
              </>
            ) : site ? (
              <>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {SLOTS.map((x) => <Chip key={x.id} label={x.label} on={p.slot === x.id} onPress={() => update({ slot: x.id })} />)}
                </ScrollView>
                {cond.state === 'loading' && <ActivityIndicator color={C.cyan} style={{ padding: 12 }} />}
                {cond.state === 'error' && <Muted>The forecast needs a connection. Everything else here works offline.</Muted>}
                {cond.state === 'done' && c && v && (
                  <>
                    <Text style={{ color: LEVEL_COLOR[v.level], fontSize: 17, fontWeight: '700' }}>{v.text}</Text>
                    {rowsOf3(tiles(c, loggedWater)).map((row, i) => (
                      <View key={i} style={st.grid}>
                        {row.map((t, j) => (t ? <Tile key={t[0]} label={t[0]} value={t[1]} /> : <View key={j} style={{ flex: 1, minWidth: 96 }} />))}
                      </View>
                    ))}
                    <Muted style={{ fontSize: 12 }}>Open-Meteo forecast for {c.time.replace('T', ' ')} local time at the site. Visibility isn&apos;t forecast; ask the dive centre.</Muted>
                  </>
                )}
              </>
            ) : (
              <Muted>Choose a site above to see its forecast.</Muted>
            )}
            {site?.planned?.notes ? <Text style={{ color: C.soft, fontSize: 15, lineHeight: 21 }}>{site.planned.notes}</Text> : null}
          </Card>
        )}

        {p.tab === 'interval' && (
          <Card style={{ gap: 10 }}>
            <View style={st.head}><H2>Surface interval</H2><Muted>{tissue.last ? `since dive #${tissue.last.number ?? '–'}` : 'no dives in 48 h'}</Muted></View>
            {sinceSec !== undefined && (
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
                <Text style={{ color: C.cyan, fontSize: 36, fontWeight: '800' }}>{fmtDuration(sinceSec)}</Text>
                <Muted>so far</Muted>
              </View>
            )}
            <View style={st.line}>
              <Text style={st.lineL}>{sinceSec !== undefined ? 'Go now and you can stay' : 'No-stop time'}</Text>
              <Text style={[st.lineR, { color: advice.ndlNow >= p.minutes ? C.cyan : C.text }]}>
                {advice.ndlNow >= 120 ? '120+ min' : `${advice.ndlNow} min`} at {p.depth} m
              </Text>
            </View>
            {advice.waitMin !== undefined && (
              <View style={st.line}>
                <Text style={st.lineL}>Wait {fmtDuration(advice.waitMin * 60)} more for</Text>
                <Text style={[st.lineR, { color: C.cyan }]}>{p.minutes} min at {p.depth} m</Text>
              </View>
            )}
            {advice.ndlNow < p.minutes && advice.waitMin === undefined && (
              <Text style={{ color: C.coral, fontSize: 15 }}>{p.minutes} min at {p.depth} m is past the no-stop limit even fully rested.</Text>
            )}
            <Muted style={{ fontSize: 12 }}>
              Estimate from your logged profiles (Bühlmann ZHL-16C, GF high 85). Your dive computer has the final say underwater.
            </Muted>
          </Card>
        )}

        {p.tab === 'gas' && (
          <Card style={{ gap: 10 }}>
            <View style={st.head}>
              <H2>Gas plan</H2>
              <Muted>{logged.lpm ? `${logged.lpm} L/min over ${logged.count} dives` : 'no tank data logged'}</Muted>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Field minWidth={80} label="Tank (L)" value={p.tankL} onChange={(tankL) => update({ tankL })} keyboard="decimal-pad" placeholder="e.g. 12" />
              <Field minWidth={80} label="Start (bar)" value={p.startBar} onChange={(startBar) => update({ startBar })} keyboard="number-pad" placeholder="e.g. 200" />
              <Field minWidth={80} label="L/min" value={p.sacOverride} onChange={(sacOverride) => update({ sacOverride })} keyboard="decimal-pad"
                placeholder={logged.lpm ? `${logged.lpm}` : 'e.g. 18'} />
            </View>
            <View style={st.grid}>
              <Tile label="Start" value={`${startBar} bar`} />
              <Tile label="Turn at" value={`${gas.turnBar} bar`} />
              <Tile label="Surface with" value={`${gas.endBar} bar`} />
            </View>
            <Text style={{ color: gas.short ? C.coral : C.soft, fontSize: 15, lineHeight: 21 }}>
              {p.minutes} min at {p.depth} m uses about {gas.usedBar} bar.{' '}
              {gas.short ? `That leaves less than 50 bar. Keep it to ${gasMax} min or take a bigger tank.` : `You could stay up to ${gasMax} min and keep 50 bar.`}
            </Text>
          </Card>
        )}

        {p.tab === 'weight' && (
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Text style={{ color: C.text, fontSize: 36, fontWeight: '800' }}>{worked ?? start} kg</Text>
              <Text style={{ color: C.soft, fontSize: 14, lineHeight: 20, flex: 1 }}>
                {worked !== undefined
                  ? `What worked last time with this setup. The rule of thumb says ${start} kg.`
                  : 'A starting point from rules of thumb. Do a buoyancy check at the surface and adjust.'}
              </Text>
            </View>
            <Muted>Suit</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {SUITS.map((x) => <Chip key={x} label={x} on={p.suit === x} onPress={() => update({ suit: x })} />)}
            </View>
            <Muted>Tank and water</Muted>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TANKS.map((x) => <Chip key={x} label={x} on={p.tank === x} onPress={() => update({ tank: x })} />)}
              {(['Salt', 'Fresh'] as const).map((x) => <Chip key={x} label={`${x} water`} on={p.water === x} onPress={() => update({ water: x })} />)}
            </View>
            <Field label="Your weight (kg), optional" value={p.bodyKg} onChange={(bodyKg) => update({ bodyKg })} keyboard="decimal-pad" placeholder="e.g. 75" />
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
              <Field label="What worked (kg)" value={kgDraft} onChange={setKgDraft} keyboard="decimal-pad" placeholder={`e.g. ${worked ?? start}`} />
              <View style={{ width: 120 }}>
                <Button title="Save" kind="ghost" disabled={num(kgDraft) === undefined} onPress={() => {
                  update({ worked: { ...p.worked, [setupKey(setup)]: num(kgDraft)! } });
                  setKgDraft('');
                }} />
              </View>
            </View>
          </Card>
        )}
      </ScrollView>
      </Column>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', gap: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line },
  lineL: { color: C.text, fontSize: 15, flex: 1 },
  lineR: { fontSize: 15, fontWeight: '700', textAlign: 'right' },
  site: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, padding: 14, minHeight: 72 },
  pin: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 14, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  tabOn: { backgroundColor: C.cyan },
  step: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
});
