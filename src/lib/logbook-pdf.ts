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

/** A small depth profile as SVG, depth downwards. */
export function profileSvg(d: Dive, w = 300, h = 90): string {
  const s = downsample(d.samples ?? [], 120);
  if (s.length < 2) return '';
  const tMax = Math.max(1, s[s.length - 1].t), dMax = Math.max(1, ...s.map((x) => x.depth));
  const pts = s.map((x) => `${((x.t / tMax) * w).toFixed(1)},${((x.depth / dMax) * (h - 4) + 2).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" preserveAspectRatio="none"><polyline points="0,0 ${pts} ${w},0" fill="#d9f3f6" stroke="#0a7f8c" stroke-width="1.5"/></svg>`;
}

/** Average and highest heart rate, only when the watch recorded it. */
export function heartText(d: Dive): string {
  const hr = (d.samples ?? []).map((x) => x.heartRate).filter((v): v is number => !!v && v > 0);
  if (!hr.length) return '';
  return `avg ${Math.round(hr.reduce((a, b) => a + b, 0) / hr.length)} · max ${Math.round(Math.max(...hr))} bpm`;
}

const row = (label: string, value: string) => (value ? `<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>` : '');

function diveBlock({ dive: d, no }: { dive: Dive; no: number }): string {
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
    row('Max depth', m1(d.maxDepth)),
    row('Average depth', m1(d.avgDepth)),
    row('Bottom time', fmtDuration(d.durationSec)),
    row('Water', [temps, L.water].filter(Boolean).join(' · ')),
    row('Visibility', [L.visibilityM ? `${L.visibilityM} m` : '', L.visibility].filter(Boolean).join(' · ')),
    row('Heart rate', heartText(d)),
    row('Entry', [L.entry, L.current ? `current ${L.current}` : ''].filter(Boolean).join(' · ')),
  ].join('');
  const right = [
    row('Gas', gasName),
    row('Tank', tank ? [tank.sizeL != null ? `${tank.sizeL} L` : '', L.tankMaterial, tank.startBar != null && tank.endBar != null ? `${Math.round(tank.startBar)} → ${Math.round(tank.endBar)} bar` : ''].filter(Boolean).join(' · ') : ''),
    row('Weight', L.weightKg != null ? `${L.weightKg} kg` : ''),
    row('Suit', L.suit ?? ''),
    row('Buddy', d.buddy ?? ''),
    row('Operator', [L.operator, L.divemaster ? `DM ${L.divemaster}` : ''].filter(Boolean).join(' · ')),
  ].join('');
  const signed = [
    ...(d.handSignatures ?? []).map((s) => `<div class="sig"><svg viewBox="0 0 300 120" width="150" height="60"><path d="${esc(s.path)}" fill="none" stroke="#061826" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg><div>${esc(s.name)}${s.role ? ` · ${esc(s.role)}` : ''}${s.cert ? ` · ${esc(s.cert)}` : ''}</div></div>`),
    ...(d.signatures ?? []).map((s) => `<div class="sig"><div class="seal">✓ Signed in Logged</div><div>${esc(s.name)}</div></div>`),
  ].join('');
  const species = d.species?.length ? `<p class="small"><b>Seen:</b> ${esc(d.species.join(', '))}</p>` : '';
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
export function logbookHtml(dives: Dive[], owner: LogbookOwner = {}, now = new Date()): string {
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
.notes { margin: 6px 0 0; white-space: pre-wrap; } .small { margin: 6px 0 0; font-size: 9.5pt; }
.sigs { display: flex; gap: 18px; margin-top: 6px; border-top: 1px dashed #c7dbe2; padding-top: 4px; font-size: 9pt; }
.seal { color: #0a7f8c; font-weight: 700; height: 60px; display: flex; align-items: center; }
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
${list.map(diveBlock).join('\n')}
</body></html>`;
}
