import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { applyTheme, C, theme, type ThemeId } from '@/constants/palette';
import { getKv, setKv } from './db';

/** Solid backgrounds. All dark, so the light text keeps its contrast. */
export const COLOURS = [
  { id: 'ocean', name: 'Deep purple', hex: '#140538' },
  { id: 'midnight', name: 'Midnight', hex: '#05070c' },
  { id: 'teal', name: 'Deep teal', hex: '#04201f' },
  { id: 'abyss', name: 'Abyss', hex: '#120a24' },
  { id: 'kelp', name: 'Kelp', hex: '#0a1a10' },
  { id: 'slate', name: 'Slate', hex: '#12171d' },
] as const;

export const WALLPAPERS = [
  { id: 'rays', name: 'Sun rays', base: '#06263a' },
  { id: 'reef', name: 'Reef', base: '#062a30' },
  { id: 'night', name: 'Night dive', base: '#03060b' },
  { id: 'kelpforest', name: 'Kelp forest', base: '#071c14' },
  { id: 'bubbles', name: 'Bubbles', base: '#071a2c' },
] as const;

/** A photo wallpaper's id is its path in the documents folder (see media.ts). */
export type Appearance = { kind: 'colour' | 'wallpaper' | 'photo'; id: string };
const DEFAULT: Appearance = { kind: 'colour', id: 'ocean' };

/** Wallpapers, photos and the dark colours belong to the Deep theme; the others have their own page colour. */
export const usesBackdrops = () => theme().id === 'deep';

/** The flat colour behind headers and under a wallpaper. */
export function baseOf(a: Appearance): string {
  if (!usesBackdrops()) return C.ground;
  if (a.kind === 'photo') return '#03101a';
  if (a.kind === 'wallpaper') return WALLPAPERS.find((w) => w.id === a.id)?.base ?? COLOURS[0].hex;
  return COLOURS.find((c) => c.id === a.id)?.hex ?? COLOURS[0].hex;
}

type Value = {
  appearance: Appearance; setAppearance: (a: Appearance) => void; night: boolean; setNight: (on: boolean) => void;
  themeId: ThemeId; setTheme: (id: ThemeId) => void;
};
const Ctx = createContext<Value>({ appearance: DEFAULT, setAppearance: () => {}, night: false, setNight: () => {}, themeId: theme().id, setTheme: () => {} });

export function AppearanceProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [appearance, set] = useState<Appearance>(DEFAULT);
  const [night, setNightState] = useState(false);
  const [themeId, setThemeId] = useState<ThemeId>(theme().id);
  useEffect(() => {
    getKv<Appearance>(db, 'appearance', DEFAULT).then(set);
    getKv<boolean>(db, 'night', false).then(setNightState);
  }, [db]);
  const setAppearance = useCallback((a: Appearance) => { set(a); setKv(db, 'appearance', a); }, [db]);
  const setNight = useCallback((on: boolean) => { setNightState(on); setKv(db, 'night', on); }, [db]);
  // The palette changes at once; ThemedRoot redraws the app because themeId changed.
  const setTheme = useCallback((id: ThemeId) => { applyTheme(id); setThemeId(id); }, []);
  return <Ctx.Provider value={{ appearance, setAppearance, night, setNight, themeId, setTheme }}>{children}</Ctx.Provider>;
}

export const useAppearance = () => useContext(Ctx);
