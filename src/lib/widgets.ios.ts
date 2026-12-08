import { after } from 'expo-widgets';
import DiveStatus from '../../widgets/dive-status';
import SurfaceInterval from '../../widgets/surface-interval';
import { endDate, noFly } from './dive-math';
import type { Dive } from './types';
import { sendToWatch } from '../../modules/watch-bridge';

export const widgetsSupported = true;

function lastDive(dives: Dive[]): Dive | undefined {
  let best: Dive | undefined;
  for (const d of dives) if (!best || endDate(d) > endDate(best)) best = d;
  return best;
}

/** Pushes the latest totals to the home screen widget. Safe to call often. */
export function syncWidget(dives: Dive[]) {
  try {
    const last = lastDive(dives);
    const nf = noFly(dives);
    const props = {
      dives: dives.length,
      hours: Math.round(dives.reduce((s, d) => s + d.durationSec, 0) / 360) / 10,
      lastSite: last?.site ?? '',
      lastAt: last ? endDate(last).getTime() : 0,
      noFlyUntil: nf ? nf.clearAt.getTime() : 0,
    };
    const now = new Date();
    // A second entry at the clear time flips the widget from the countdown back to totals.
    DiveStatus.updateTimeline(nf
      ? [{ date: now, props }, { date: nf.clearAt, props }]
      : [{ date: now, props }]);
  } catch (e) {
    console.warn('Widget update failed', e);
  }
  const nf = noFly(dives);
  const recent = [...dives].sort((a, b) => endDate(b).getTime() - endDate(a).getTime()).slice(0, 8);
  sendToWatch({
    dives: dives.length,
    hours: Math.round(dives.reduce((s, d) => s + d.durationSec, 0) / 360) / 10,
    noFlyUntil: nf ? nf.clearAt.getTime() : 0,
    noFlyHours: nf?.hours ?? 0,
    lastSite: recent[0]?.site ?? '',
    lastAt: recent[0] ? endDate(recent[0]).getTime() : 0,
    recent: recent.map((d) => ({
      id: d.id, number: d.number ?? null, site: d.site ?? '', at: new Date(d.start).getTime(),
      depth: Math.round(d.maxDepth * 10) / 10, minutes: Math.round(d.durationSec / 60),
    })),
  });
}

/** Whether the Lock Screen surface interval timer is showing. */
export function surfaceTimerRunning(): boolean {
  try { return SurfaceInterval.getInstances().length > 0; } catch { return false; }
}

/** Starts the Lock Screen and Dynamic Island timer counting up from the last dive. */
export function startSurfaceTimer(dives: Dive[]): boolean {
  const last = lastDive(dives);
  const nf = noFly(dives);
  if (!last || !nf) return false;
  stopSurfaceTimer();
  try {
    SurfaceInterval.start(
      { site: last.site ?? '', endedAt: endDate(last).getTime(), clearAt: nf.clearAt.getTime() },
      'logged://plan',
      nf.clearAt,
    );
    return true;
  } catch (e) {
    console.warn('Live Activity failed', e);
    return false;
  }
}

export function stopSurfaceTimer() {
  try {
    for (const a of SurfaceInterval.getInstances()) a.end('immediate');
  } catch {}
}

/** Ends a timer whose no-fly window has passed, so it doesn't linger. */
export function tidySurfaceTimer(dives: Dive[]) {
  if (!noFly(dives)) {
    try { for (const a of SurfaceInterval.getInstances()) a.end(after(new Date())); } catch {}
  }
}
