import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Column, TabBackdrop } from '@/components/backdrop';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { HeaderButton, TabHeader } from '@/components/app-header';
import { Button, Card, Chip, Field, Muted, Tile } from '@/components/ui';
import { C, themed } from '@/constants/palette';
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
  { id: 'conditions', label: 'Conditions' }, { id: 'interval', label: 'No-stop time' }, { id: 'gas', label: 'Gas plan' }, { id: 'weight', label: 'Weight' },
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
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Muted>{label}</Muted>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {btn(-step, '−')}
        <Text style={{ color: C.text, fontSize: 19, fontWeight: '700', minWidth: 66, textAlign: 'center' }}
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

const LEVEL_COLOR = themed(() => ({ good: C.cyan, fair: C.sand, rough: C.coral } as const));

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

  const [sheet, setSheet] = useState<Tab | null>(null);
  const spare = advice.ndlNow - p.minutes;
  const ppLimit = Math.floor((1.4 / (p.o2 / 100) - 1) * 10);
  const kg = worked ?? start;
  const condSub = locked ? 'Part of Logged Pro'
    : !site ? 'Choose a site'
    : cond.state === 'loading' ? 'Checking…'
    : cond.state === 'error' || !c ? 'Needs a connection'
    : [c.swellM !== undefined ? `${c.swellM.toFixed(1)} m swell` : c.waveM !== undefined ? `${c.waveM.toFixed(1)} m waves` : undefined,
      c.waterC !== undefined ? `${Math.round(c.waterC)}° water` : c.windKn !== undefined ? `${Math.round(c.windKn)} kn wind` : undefined].filter(Boolean).join(' · ') || 'Forecast ready';
  const condValue = locked ? 'Forecast' : v ? v.text.split(/[.,:]/)[0] : cond.state === 'loading' ? '…' : '—';

  return (
    <View style={{ flex: 1 }}>
      <TabBackdrop />
      <Column>
      <TabHeader title="Plan a dive" actions={<HeaderButton icon="star" label="Sites to dive" onPress={() => router.push('/plan/sites')} />} />
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: 120, gap: 12 }}>

        {/* Where */}
        <Pressable onPress={() => router.push('/plan/sites')} accessibilityRole="button" accessibilityLabel={site ? `Site: ${site.name}. Change site` : 'Choose a site'}
          style={({ pressed }) => [st.site, pressed && { opacity: 0.7 }]}>
          <View style={[st.pin, { backgroundColor: site?.planned ? C.sand : C.cyan }]}>
            <Text style={{ color: C.ink, fontSize: 15, fontWeight: '900' }}>{site?.planned ? '★' : site ? String(Math.min(site.dives.length, 99)) : '+'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 17, fontWeight: '800' }} numberOfLines={1}>{site?.name ?? 'Choose a site'}</Text>
            <Muted style={{ fontSize: 13 }}>{site ? siteSub : 'Pick one you have dived, or add a new one'}</Muted>
          </View>
          <Text style={{ color: C.cyan, fontSize: 15, fontWeight: '700' }}>Change</Text>
        </Pressable>

        {/* What */}
        <Card style={{ gap: 10, padding: 14 }}>
          <Stepper label="Depth" value={p.depth} unit="m" step={3} min={6} max={40} onChange={(depth) => update({ depth })} />
          <Stepper label="Bottom time" value={p.minutes} unit="min" step={5} min={10} max={90} onChange={(minutes) => update({ minutes })} />
          <View style={{ gap: 6 }}>
            <View style={st.setRow}>
              <Muted>Gas</Muted>
              <Text style={{ color: C.text, fontSize: 19, fontWeight: '700' }} accessibilityLiveRegion="polite">{p.o2 === 21 ? 'Air (21%)' : `EAN${p.o2}`}</Text>
            </View>
            <Slider value={p.o2} min={21} max={40} step={1} label="Oxygen percentage" onChange={(o2) => update({ o2 })} />
          </View>
          {p.o2 > 21 && p.depth > ppLimit && (
            <Text style={{ color: C.coral, fontSize: 14 }}>EAN{p.o2} is past a ppO₂ of 1.4 below {ppLimit} m.</Text>
          )}
        </Card>

        {/* Answers: tap one for its details */}
        <View style={st.grid}>
          <Answer label="No-stop time" value={advice.ndlNow >= 120 ? '120+ min' : `${advice.ndlNow} min`}
            sub={spare >= 0 ? `${Math.min(spare, 99)} min to spare` : `${-spare} min over`} subColor={spare >= 0 ? C.cyan : C.coral}
            onPress={() => setSheet('interval')} />
          <Answer label="Gas" value={`Turn ${gas.turnBar} bar`} sub={`Surface with ${gas.endBar} bar`} subColor={gas.short ? C.coral : undefined}
            onPress={() => setSheet('gas')} />
        </View>
        <View style={st.grid}>
          <Answer label="Conditions" value={condValue} valueColor={v && !locked ? LEVEL_COLOR[v.level] : undefined} sub={condSub}
            onPress={() => setSheet('conditions')} />
          <Answer label="Weight" value={`${kg} kg`} sub={`${p.suit} · ${p.tank === 'Aluminium' ? 'Al' : 'steel'} · ${p.water.toLowerCase()}`}
            onPress={() => setSheet('weight')} />
        </View>
        <Muted style={{ textAlign: 'center', fontSize: 13 }}>Tap a card for details and settings</Muted>
      </ScrollView>
      </Column>

      <Modal visible={sheet !== null} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSheet(null)}>
        <View style={{ flex: 1, backgroundColor: C.solid }}>
          <View style={st.sheetHead}>
            <Text style={{ color: C.text, fontSize: 20, fontWeight: '800', flex: 1 }} accessibilityRole="header">
              {sheet ? TABS.find((t) => t.id === sheet)?.label : ''}
            </Text>
            <Pressable onPress={() => setSheet(null)} accessibilityRole="button" hitSlop={10}>
              <Text style={{ color: C.cyan, fontSize: 17, fontWeight: '700' }}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 4, gap: 12, paddingBottom: 60 }} keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>

        {sheet === 'conditions' && (
          <View style={{ gap: 10 }}>
            {locked ? (
              <>
                <Muted>Wind, swell, sea temperature and a go or no-go verdict for {site?.name ?? 'your dive sites'}. Part of Logged Pro.</Muted>
                <Button title="See Logged Pro" onPress={() => { setSheet(null); router.push('/pro'); }} />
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
              <Muted>Choose a site to see its forecast.</Muted>
            )}
            {site?.planned?.notes ? <Text style={{ color: C.soft, fontSize: 15, lineHeight: 21 }}>{site.planned.notes}</Text> : null}
          </View>
        )}

        {sheet === 'interval' && (
          <View style={{ gap: 10 }}>
            <Muted>{tissue.last ? `Surface interval since dive #${tissue.last.number ?? '–'}` : 'No dives in the last 48 h'}</Muted>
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
          </View>
        )}

        {sheet === 'gas' && (
          <View style={{ gap: 10 }}>
            <Muted>{logged.lpm ? `Your air use: ${logged.lpm} L/min over ${logged.count} dives` : 'No tank data logged yet, so this uses 18 L/min'}</Muted>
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
          </View>
        )}

        {sheet === 'weight' && (
          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Text style={{ color: C.cyan, fontSize: 36, fontWeight: '800' }}>{kg} kg</Text>
              <Text style={{ color: C.soft, fontSize: 14, lineHeight: 20, flex: 1 }}>
                {worked !== undefined
                  ? `What worked last time with this setup. The rule of thumb says ${start} kg.`
                  : 'A starting point. Do a buoyancy check at the surface and adjust.'}
              </Text>
            </View>
            <Muted>Suit</Muted>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
              {SUITS.map((x) => <Chip key={x} label={x} on={p.suit === x} onPress={() => update({ suit: x })} />)}
            </ScrollView>
            <View style={st.setRow}>
              <Muted>Tank</Muted>
              <Segmented options={TANKS.map((x) => ({ id: x, label: x }))} value={p.tank} onChange={(tank) => update({ tank })} />
            </View>
            <View style={st.setRow}>
              <Muted>Water</Muted>
              <Segmented options={(['Salt', 'Fresh'] as const).map((x) => ({ id: x, label: x }))} value={p.water} onChange={(water) => update({ water })} />
            </View>
            <Field label="Your weight (kg), optional" value={p.bodyKg} onChange={(bodyKg) => update({ bodyKg })} keyboard="decimal-pad" placeholder="e.g. 75" />
            <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
              <Field label="What worked (kg)" value={kgDraft} onChange={setKgDraft} keyboard="decimal-pad" placeholder={`e.g. ${kg}`} />
              <View style={{ width: 120 }}>
                <Button title="Save" kind="ghost" disabled={num(kgDraft) === undefined} onPress={() => {
                  update({ worked: { ...p.worked, [setupKey(setup)]: num(kgDraft)! } });
                  setKgDraft('');
                }} />
              </View>
            </View>
          </View>
        )}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

/** A drag slider that snaps to whole steps. Tap the track or drag the knob. */
function Slider({ value, min, max, step, label, onChange }: {
  value: number; min: number; max: number; step: number; label: string; onChange: (v: number) => void;
}) {
  const [w, setW] = useState(0);
  const at = (x: number) => {
    const inner = Math.max(1, w - 26);
    const raw = min + (Math.max(0, Math.min(inner, x - 13)) / inner) * (max - min);
    const v = Math.round(raw / step) * step;
    if (v !== value) onChange(Math.max(min, Math.min(max, v)));
  };
  const f = (value - min) / (max - min);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 36, justifyContent: 'center' }}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
      onResponderGrant={(e) => at(e.nativeEvent.locationX)} onResponderMove={(e) => at(e.nativeEvent.locationX)}
      onResponderTerminationRequest={() => false}
      accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => onChange(Math.max(min, Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? step : -step))))}>
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: C.cardHi, marginHorizontal: 13 }}>
        <View style={{ width: `${f * 100}%`, height: 6, borderRadius: 3, backgroundColor: C.cyan }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: f * Math.max(0, w - 26), width: 26, height: 26, borderRadius: 13, backgroundColor: C.text, borderWidth: 3, borderColor: C.cyan }} />
    </View>
  );
}

/** A small segmented switch for two or three choices. */
function Segmented<T extends string | number>({ options, value, onChange }: { options: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={st.seg} accessibilityRole="radiogroup">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={String(o.id)} onPress={() => onChange(o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={[st.segItem, on && { backgroundColor: C.cyan }]}>
            <Text style={{ color: on ? C.ink : C.text, fontSize: 14, fontWeight: on ? '800' : '600' }} numberOfLines={1}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One answer card: a label, the answer, a line of context. Tap for details. */
function Answer({ label, value, sub, subColor, valueColor, onPress }: {
  label: string; value: string; sub: string; subColor?: string; valueColor?: string; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value}. ${sub}`} accessibilityHint="Shows details"
      style={({ pressed }) => [st.answer, pressed && { opacity: 0.7 }]}>
      <Text style={{ color: C.muted, fontSize: 13 }}>{label}</Text>
      <Text style={{ color: valueColor ?? C.text, fontSize: 21, fontWeight: '800' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{value}</Text>
      <Text style={{ color: subColor ?? C.soft, fontSize: 13 }} numberOfLines={2}>{sub}</Text>
    </Pressable>
  );
}

const st = themed(() => StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  grid: { flexDirection: 'row', gap: 10 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.line },
  lineL: { color: C.text, fontSize: 15, flex: 1 },
  lineR: { fontSize: 15, fontWeight: '700', textAlign: 'right' },
  site: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, minHeight: 60 },
  pin: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  step: { width: 38, height: 38, borderRadius: 19, backgroundColor: C.cardHi, alignItems: 'center', justifyContent: 'center' },
  setRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  seg: { flexDirection: 'row', backgroundColor: C.cardHi, borderRadius: 11, padding: 3 },
  segItem: { minHeight: 34, paddingHorizontal: 14, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  answer: { flex: 1, backgroundColor: C.card, borderRadius: 16, padding: 12, gap: 2, minHeight: 92, borderWidth: 1, borderColor: C.line },
  sheetHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 12 },
}));
