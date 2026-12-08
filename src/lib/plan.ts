import { sac } from './dive-math';
import type { Dive } from './types';

/** Average surface air use over the most recent dives that logged tank data. */
export function averageSac(dives: Dive[], take = 20): { lpm?: number; count: number } {
  const vals = [...dives].sort((a, b) => (a.start < b.start ? 1 : -1))
    .map(sac).filter((x): x is number => x !== undefined && x > 4 && x < 60).slice(0, take);
  if (!vals.length) return { count: 0 };
  return { lpm: Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10, count: vals.length };
}

export interface GasPlan { usedBar: number; turnBar: number; endBar: number; short: boolean }

/** Gas for a square dive with a reserve held back. Turn pressure is half the planned use. */
export function gasPlan(p: { sacLpm: number; tankL: number; startBar: number; depth: number; minutes: number; reserveBar?: number }): GasPlan {
  const reserve = p.reserveBar ?? 50;
  const litres = p.sacLpm * (p.depth / 10 + 1) * p.minutes;
  const usedBar = Math.round(litres / p.tankL);
  return {
    usedBar,
    turnBar: Math.round(p.startBar - usedBar / 2),
    endBar: Math.round(p.startBar - usedBar),
    short: p.startBar - usedBar < reserve,
  };
}

/** Longest square dive the tank allows while keeping the reserve. */
export function gasLimitMin(p: { sacLpm: number; tankL: number; startBar: number; depth: number; reserveBar?: number }) {
  const usable = (p.startBar - (p.reserveBar ?? 50)) * p.tankL;
  return Math.max(0, Math.floor(usable / (p.sacLpm * (p.depth / 10 + 1))));
}

export const SUITS = ['None', '3 mm', '5 mm', '7 mm', 'Semi-dry', 'Drysuit'] as const;
export type Suit = (typeof SUITS)[number];
export const TANKS = ['Aluminium', 'Steel'] as const;
export type TankKind = (typeof TANKS)[number];
export type Water = 'Salt' | 'Fresh';
export interface WeightSetup { suit: Suit; tank: TankKind; water: Water; bodyKg?: number }

const SUIT_KG: Record<Suit, number> = { None: 0, '3 mm': 2, '5 mm': 4, '7 mm': 6, 'Semi-dry': 7, Drysuit: 9 };

/**
 * A starting point for a buoyancy check, from common rules of thumb: the suit's
 * lift, about 2 kg more for an aluminium tank, and about 2.5% of body weight
 * more in salt water than fresh.
 */
export function weightStart(s: WeightSetup): number {
  const body = s.bodyKg ?? 75;
  let kg = SUIT_KG[s.suit] + (s.tank === 'Aluminium' ? 2 : 0);
  if (s.water === 'Salt') kg += body * 0.025;
  return Math.max(0, Math.round(kg * 2) / 2);
}

export const setupKey = (s: WeightSetup) => `${s.suit}|${s.tank}|${s.water}`;
