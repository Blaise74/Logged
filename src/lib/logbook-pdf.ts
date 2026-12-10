import { downsample, fmtDuration, startDate } from './dive-math';
import type { Dive } from './types';

/** Who the logbook belongs to, for the cover. */
export interface LogbookOwner {
  name?: string;
  certs?: { agency: string; level: string; number?: string }[];
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const m1 = (v?: number) => (v == null ? '' : `${Math.round(v * 10) / 10} m`);
const c0 = (v?: number) => (v == null ? '' : `${Math.round(v)} °C`);

/** Dives oldest first, each with the number it carries in the logbook. */
export function numbered(dives: Dive[]): { dive: Dive; no: number }[] {
  const sorted = [...dives].sort((a, b) => startDate(a).getTime() - startDate(b).getTime());
  return sorted.map((dive, i) => ({ dive, no: dive.number ?? i + 1 }));
}

/** The dive profile as SVG: depth with grid and labels, plus water temperature and heart rate when recorded. */
/** A square profile from max depth and time, for dives logged without a depth recording (same shape as the app shows). */
export function simpleProfileSvg(d: Dive, w = 520, h = 140): string {
  if (!(d.maxDepth > 0) || !(d.durationSec > 0)) return '';
  const top = Math.round(h * 0.22), bot = h - 18, mid = w / 2;
  const path = `${w * 0.03},${top} ${w * 0.2},${top} ${w * 0.33},${bot} ${w * 0.67},${bot} ${w * 0.8},${top} ${w * 0.97},${top}`;
  const avg = d.avgDepth ? `<text x="${w * 0.03}" y="${top - 8}" font-size="9.5" fill="#4a6470">avg ${d.avgDepth} m</text>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="profile" viewBox="0 0 ${w} ${h}" width="100%" height="${h}"><polygon points="${path}" fill="#d9f3f6"/><polyline points="${path}" fill="none" stroke="#0a7f8c" stroke-width="2" stroke-linejoin="round"/>${avg}<text x="${w * 0.97}" y="${top - 8}" font-size="9.5" text-anchor="end" fill="#4a6470">no depth recording · square profile</text><text x="${(w * 0.33 - 6).toFixed(1)}" y="${bot}" font-size="11" text-anchor="end" fill="#0d2a33">${d.maxDepth} m</text><text x="${mid}" y="${bot - 10}" font-size="13" font-weight="700" text-anchor="middle" fill="#0d2a33">${Math.round(d.durationSec / 60)} min</text></svg>`;
}

export function profileSvg(d: Dive, w = 520, h = 140): string {
  const s = downsample(d.samples ?? [], 160);
  if (s.length < 2) return simpleProfileSvg(d, w, h);
  const L = 38, R = 8, T = 8, B = 18, cw = w - L - R, ch = h - T - B;
  const tMax = Math.max(1, s[s.length - 1].t);
  const dMax = Math.max(5, Math.ceil(Math.max(...s.map((x) => x.depth)) / 5) * 5);
  const X = (t: number) => (L + (t / tMax) * cw).toFixed(1);
  const Y = (dep: number) => (T + (dep / dMax) * ch).toFixed(1);
  const pts = s.map((x) => `${X(x.t)},${Y(x.depth)}`).join(' ');
  const grid = [0, 0.5, 1].map((f) => {
    const y = Y(dMax * f);
    return `<line x1="${L}" x2="${w - R}" y1="${y}" y2="${y}" stroke="#d5e3e8" stroke-dasharray="3 3"/><text x="${L - 4}" y="${(Number(y) + 3).toFixed(1)}" font-size="9.5" text-anchor="end" fill="#4a6470">${Math.round(dMax * f)} m</text>`;
  }).join('');
  const mins = Math.round(tMax / 60);
  const ticks = [0, 0.5, 1].map((f) => `<text x="${X(tMax * f)}" y="${h - 3}" font-size="9.5" text-anchor="${f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}" fill="#4a6470">${Math.round(mins * f)} min</text>`).join('');
  // Temperature and heart rate share the lower part of the chart, each scaled to its own range.
  const line = (vals: (number | undefined)[], color: string) => {
    const got = s.map((x, k) => ({ t: x.t, v: vals[k] })).filter((x): x is { t: number; v: number } => x.v !== undefined && x.v > 0);
    if (got.length < 2) return '';
    const lo = Math.min(...got.map((x) => x.v)), hi = Math.max(...got.map((x) => x.v));
    const yy = (v: number) => (T + ch - 4 - ((v - lo) / Math.max(1, hi - lo)) * (ch * 0.35)).toFixed(1);
    return `<polyline points="${got.map((x) => `${X(x.t)},${yy(x.v)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="1" opacity="0.8"/>`;
  };
  const temp = line(s.map((x) => x.temp), '#c8963e');
  const heart = line(s.map((x) => x.heartRate), '#e0457b');
  const key = `<tspan fill="#0a7f8c">━ depth</tspan>${temp ? '<tspan fill="#c8963e">  ━ water temp</tspan>' : ''}${heart ? '<tspan fill="#e0457b">  ━ heart rate</tspan>' : ''}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="profile" viewBox="0 0 ${w} ${h}" width="100%" height="${h}">${grid}<polygon points="${L},${T} ${pts} ${w - R},${T}" fill="#d9f3f6"/><polyline points="${pts}" fill="none" stroke="#0a7f8c" stroke-width="1.6" stroke-linejoin="round"/>${temp}${heart}${ticks}<text x="${w - R}" y="${T + 10}" font-size="9.5" text-anchor="end">${key}</text></svg>`;
}

/** Average and highest heart rate, only when the watch recorded it. */
export function heartText(d: Dive): string {
  const hr = (d.samples ?? []).map((x) => x.heartRate).filter((v): v is number => !!v && v > 0);
  if (!hr.length) return '';
  return `avg ${Math.round(hr.reduce((a, b) => a + b, 0) / hr.length)} · max ${Math.round(Math.max(...hr))} bpm`;
}

const row = (label: string, value: string, keep = false) => (value || keep ? `<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>` : '');

/** How the PDF is laid out: several dives a page, or one dive a page like a paper logbook. */
export type LogbookLayout = 'compact' | 'page';

function diveBlock({ dive: d, no }: { dive: Dive; no: number }, full = false, sofar?: { dives: number; sec: number }): string {
  const k = full; // a paper-style page keeps empty fields, so they can be filled in by hand
  const when = startDate(d);
  const date = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  const time = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const L = d.log ?? {};
  const place = [d.site, L.area, L.country].filter(Boolean).join(', ');
  const tank = d.tanks?.[0];
  const gas = tank?.gas ?? d.gases?.[0];
  const gasName = !gas ? '' : gas.he ? `Trimix ${gas.o2}/${gas.he}` : gas.o2 === 21 ? 'Air' : `EAN${gas.o2}`;
  const temps = d.minTemp != null && d.maxTemp != null && Math.round(d.minTemp) !== Math.round(d.maxTemp) ? `${c0(d.minTemp)} to ${c0(d.maxTemp)}` : c0(d.minTemp ?? d.maxTemp);
  const left = [
    row('Max depth', m1(d.maxDepth), k),
    row('Average depth', m1(d.avgDepth), k),
    row('Bottom time', fmtDuration(d.durationSec), k),
    row('Water', [temps, L.water].filter(Boolean).join(' · '), k),
    row('Visibility', [L.visibilityM ? `${L.visibilityM} m` : '', L.visibility].filter(Boolean).join(' · '), k),
    row('Heart rate', heartText(d)),
    row('Entry', [L.entry, L.current ? `current ${L.current}` : ''].filter(Boolean).join(' · '), k),
    ...(full ? [row('Weather', L.weather ?? '', k), row('Surface', L.surface ?? '', k), row('Air temp', L.airTemp != null ? c0(L.airTemp) : '', k)] : []),
  ].join('');
  const right = [
    row('Gas', gasName, k),
    row('Tank', tank ? [tank.sizeL != null ? `${tank.sizeL} L` : '', L.tankMaterial, tank.startBar != null && tank.endBar != null ? `${Math.round(tank.startBar)} → ${Math.round(tank.endBar)} bar` : ''].filter(Boolean).join(' · ') : '', k),
    row('Weight', L.weightKg != null ? `${L.weightKg} kg` : '', k),
    row('Suit', L.suit ?? '', k),
    row('Buddy', d.buddy ?? '', k),
    ...(full ? [row('Boat', L.boat ?? '', k), row('Trip', L.trip ?? '', k), row('Instructor', L.instructor ?? '', k)] : []),
    row('Operator', [L.operator, L.divemaster ? `DM ${L.divemaster}` : ''].filter(Boolean).join(' · '), k),
  ].join('');
  const signed = [
    ...(d.handSignatures ?? []).map((s) => `<div class="sig"><svg viewBox="0 0 300 120" width="150" height="60"><path d="${esc(s.path)}" fill="none" stroke="#061826" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><div>${esc(s.name)}${s.role ? ` · ${esc(s.role)}` : ''}${s.cert ? ` · ${esc(s.cert)}` : ''}</div></div>`),
    ...(d.signatures ?? []).map((s) => `<div class="sig"><div class="seal">✓ Signed in Logged</div><div>${esc(s.name)}</div></div>`),
  ].join('');
  const species = d.species?.length ? `<p class="small"><b>Seen:</b> ${esc(d.species.join(', '))}</p>` : '';
  const extra = full ? [
    L.activities?.length ? `<p class="small"><b>Dive type:</b> ${esc(L.activities.join(', '))}</p>` : '',
    L.equipment?.length ? `<p class="small"><b>Equipment:</b> ${esc(L.equipment.join(', '))}</p>` : '',
  ].join('') : '';
  if (full) {
    return `<section class="dive page">
  <header><span class="no">#${no}</span><span class="site">${esc(place || 'Dive')}</span><span class="date">${esc(date)} · ${esc(time)}</span></header>
  ${profileSvg(d, 520, 210)}
  <div class="cols"><table class="form">${left}</table><table class="form">${right}</table></div>
  ${species}${extra}
  <div class="box notesbox"><div class="label">Notes</div><p class="notes">${esc(d.notes ?? '')}</p></div>
  <div class="box verify"><div class="label">Verified by</div>${signed || '<div class="blank"></div><div class="small">Signature · name · certification number</div>'}</div>
  ${sofar ? `<div class="totals-line">Dives to date: <b>${sofar.dives}</b> · Time underwater to date: <b>${esc(fmtDuration(sofar.sec))}</b></div>` : ''}
</section>`;
  }
  return `<section class="dive">
  <header><span class="no">#${no}</span><span class="site">${esc(place || 'Dive')}</span><span class="date">${esc(date)} · ${esc(time)}</span></header>
  ${profileSvg(d)}
  <div class="cols"><table>${left}</table><table>${right}</table></div>
  ${species}
  ${d.notes ? `<p class="notes">${esc(d.notes)}</p>` : ''}
  ${signed ? `<div class="sigs">${signed}</div>` : ''}
</section>`;
}

/** The whole logbook as one printable HTML page (A4), ready for expo-print. */
export function logbookHtml(dives: Dive[], owner: LogbookOwner = {}, now = new Date(), layout: LogbookLayout = 'compact'): string {
  const list = numbered(dives);
  const total = dives.reduce((t, d) => t + d.durationSec, 0);
  const deepest = dives.reduce((m, d) => Math.max(m, d.maxDepth || 0), 0);
  const first = list[0] ? startDate(list[0].dive) : undefined;
  const last = list.length ? startDate(list[list.length - 1].dive) : undefined;
  const range = first && last ? `${first.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })} to ${last.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` : '';
  const certs = (owner.certs ?? []).map((c) => `<li>${esc(c.agency)} ${esc(c.level)}${c.number ? ` · ${esc(c.number)}` : ''}</li>`).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Logbook</title><style>
@page { size: A4; margin: 14mm 12mm; }
* { box-sizing: border-box; }
body { font-family: -apple-system, 'Helvetica Neue', Roboto, Arial, sans-serif; color: #061826; font-size: 10.5pt; margin: 0; }
.cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; page-break-after: always; }
.cover h1 { font-size: 34pt; margin: 0; color: #0a5c87; } .cover h2 { font-size: 16pt; margin: 6px 0 24px; font-weight: 500; }
.totals { display: flex; gap: 28px; margin: 12px 0 20px; } .totals b { display: block; font-size: 20pt; color: #0a7f8c; }
.dive { border: 1px solid #c7dbe2; border-radius: 8px; padding: 10px 12px; margin-bottom: 10px; page-break-inside: avoid; }
.dive header { display: flex; gap: 10px; align-items: baseline; margin-bottom: 4px; }
.no { font-weight: 800; color: #ff7a59; font-size: 14pt; } .site { font-weight: 700; font-size: 12pt; flex: 1; } .date { color: #4a6470; }
.cols { display: flex; gap: 16px; } .cols table { flex: 1; border-collapse: collapse; }
th { text-align: left; font-weight: 500; color: #4a6470; padding: 1px 8px 1px 0; width: 42%; } td { padding: 1px 0; }
.profile { display: block; margin: 4px 0 6px; }
.notes { margin: 6px 0 0; white-space: pre-wrap; } .small { margin: 6px 0 0; font-size: 9.5pt; }
.sigs { display: flex; gap: 18px; margin-top: 6px; border-top: 1px dashed #c7dbe2; padding-top: 4px; font-size: 9pt; }
.seal { color: #0a7f8c; font-weight: 700; height: 60px; display: flex; align-items: center; }
.page { page-break-after: always; border: none; padding: 0; min-height: 260mm; display: flex; flex-direction: column; gap: 6px; }
.page:last-of-type { page-break-after: auto; }
.page header .site { font-size: 15pt; } .page .no { font-size: 20pt; }
table.form th, table.form td { border-bottom: 1px solid #e3edf1; padding: 4px 8px 4px 0; height: 18px; }
.box { border: 1px solid #c7dbe2; border-radius: 8px; padding: 8px 10px; }
.box .label { font-size: 8.5pt; letter-spacing: 1px; text-transform: uppercase; color: #4a6470; font-weight: 700; }
.page .notesbox { min-height: 60mm; }
.verify .blank { height: 22mm; border-bottom: 1px solid #9fb6bf; margin-bottom: 4px; }
.totals-line { color: #4a6470; font-size: 9.5pt; text-align: right; }
footer { color: #4a6470; font-size: 9pt; margin-top: 18px; }
</style></head><body>
<div class="cover">
  <h1>Dive logbook</h1>
  <h2>${esc(owner.name || '')}</h2>
  <div class="totals"><div><b>${dives.length}</b>dives</div><div><b>${esc(fmtDuration(total))}</b>underwater</div><div><b>${esc(m1(deepest))}</b>deepest</div></div>
  ${range ? `<p>${esc(range)}</p>` : ''}
  ${certs ? `<ul>${certs}</ul>` : ''}
  <footer>Made with Logged on ${esc(now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }))}</footer>
</div>
${layout === 'page'
    ? list.map((x, i) => diveBlock(x, true, { dives: i + 1, sec: list.slice(0, i + 1).reduce((t, y) => t + y.dive.durationSec, 0) })).join('\n')
    : list.map((x) => diveBlock(x)).join('\n')}
</body></html>`;
}
