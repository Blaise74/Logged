import type { Dive } from './types';

// Home screen widgets and Live Activities are iOS only for now.
export const widgetsSupported = false;
export function syncWidget(_dives: Dive[]) {}
export function surfaceTimerRunning(): boolean { return false; }
export function startSurfaceTimer(_dives: Dive[]): boolean { return false; }
export function stopSurfaceTimer() {}
export function tidySurfaceTimer(_dives: Dive[]) {}
