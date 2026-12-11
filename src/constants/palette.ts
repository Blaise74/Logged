import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';

/**
 * Logged colours. There are four themes; Night Dive is the default. A saved theme
 * that has been retired (Daylight, Lagoon) falls back to Night Dive.
 * `C` always holds the current theme's colours. Screens read it while they
 * render, and stylesheets made at load time are wrapped in `themed()`, so a
 * theme change only needs the app to redraw (see ThemedRoot in _layout).
 */
export type Palette = {
  /** The page colour behind everything. */
  ground: string;
  /** Kept for older code: same as ground. */
  bg: string;
  card: string;
  cardHi: string;
  line: string;
  lineHi: string;
  /** Opaque card colour for panels that float over a map or photo. */
  solid: string;
  text: string;
  muted: string;
  soft: string;
  /** The main accent: links, selected things, primary numbers. */
  cyan: string;
  coral: string;
  sand: string;
  nav: string;
  /** Tab bar labels and icons that are not selected. */
  navText: string;
  /** The selected tab's label (and icon on iOS), on the tab bar colour. */
  navActive: string;
  /** Text and icons on top of an accent (cyan, coral or sand) fill. */
  ink: string;
  /** A pale accent fill for chips, badges and the selected tab. */
  tint: string;
  tintText: string;
  /** The big header. */
  headerBg: string;
  headerText: string;
  headerNum: string;
  headerLabel: string;
  headerPill: string;
};

export type ThemeId = 'nightdive' | 'zest' | 'shallows' | 'deep';

export type Theme = {
  id: ThemeId;
  name: string;
  blurb: string;
  /** Light text on a dark page: the status bar follows this. */
  dark: boolean;
  /** band: a coloured header with rounded corners; plain: no band, stat chips; open: no band, a line above big stats. */
  header: 'band' | 'plain' | 'open';
  /** Which wordmark image sits in the header. */
  wordmark: 'lime' | 'purple' | 'white';
  /** Status bar text over the header: dark only on a light header. */
  headerStatus: 'light' | 'dark';
  p: Palette;
};

const PURPLE = '#270A71';
const LIME = '#DBFC04';
const CORAL = '#FC5658';

/** Night Dive and Zest share their pages; only the header and tab bar differ. */
const LILAC_PAGES = {
  ground: '#F5F2FC', bg: '#F5F2FC', card: '#FFFFFF', cardHi: '#E6E0F7', line: '#E6E0F7', lineHi: '#CFC5EE', solid: '#FFFFFF',
  text: '#1B0A4A', muted: '#5E5585', soft: '#3C3068', cyan: PURPLE, coral: CORAL, sand: '#8A5A00', ink: '#FFFFFF',
};

export const THEMES: Theme[] = [
  {
    id: 'nightdive', name: 'Night Dive', blurb: 'Deep purple header, lime highlights', dark: false, header: 'band', wordmark: 'lime', headerStatus: 'light',
    p: {
      ...LILAC_PAGES, nav: PURPLE, navText: '#E6E0F7', navActive: LIME, tint: LIME, tintText: PURPLE,
      headerBg: PURPLE, headerText: '#E6E0F7', headerNum: LIME, headerLabel: '#E6E0F7', headerPill: '#3A1A92',
    },
  },
  {
    id: 'zest', name: 'Zest', blurb: 'Lime header, purple highlights', dark: false, header: 'band', wordmark: 'purple', headerStatus: 'dark',
    p: {
      ...LILAC_PAGES, ground: '#FFFFFF', bg: '#FFFFFF', nav: '#FFFFFF', navText: '#4A4170', navActive: PURPLE, tint: PURPLE, tintText: LIME,
      headerBg: LIME, headerText: '#E6E0F7', headerNum: LIME, headerLabel: '#E6E0F7', headerPill: PURPLE,
    },
  },
  {
    // Was Shallows: the id stays so a saved choice still works.
    id: 'shallows', name: 'Ocean', blurb: 'Blue header, light pages', dark: false, header: 'band', wordmark: 'white', headerStatus: 'light',
    p: {
      ground: '#F3F6F9', bg: '#F3F6F9', card: '#FFFFFF', cardHi: '#DCE9EF', line: '#DCE9EF', lineHi: '#BCCED9', solid: '#FFFFFF',
      text: '#0E1B26', muted: '#55697A', soft: '#324250', cyan: '#156A8C', coral: CORAL, sand: '#8A5A00', ink: '#FFFFFF',
      nav: '#FFFFFF', navText: '#55697A', navActive: '#156A8C', tint: '#DCE9EF', tintText: '#156A8C',
      headerBg: '#156A8C', headerText: '#DCE9EF', headerNum: '#FFFFFF', headerLabel: '#DCE9EF', headerPill: '#2F7FA0',
    },
  },
  {
    id: 'deep', name: 'Deep', blurb: 'Dark all over', dark: true, header: 'band', wordmark: 'lime', headerStatus: 'light',
    p: {
      ground: '#140538', bg: '#140538', card: '#1E0A52', cardHi: '#2E1180', line: '#2E1180', lineHi: '#4A2AA8', solid: '#1E0A52',
      text: '#F5F2FC', muted: '#B9AEDF', soft: '#D7CEEE', cyan: LIME, coral: CORAL, sand: '#F4C86A', ink: PURPLE,
      nav: PURPLE, navText: '#E6E0F7', navActive: LIME, tint: LIME, tintText: PURPLE,
      headerBg: PURPLE, headerText: '#E6E0F7', headerNum: LIME, headerLabel: '#E6E0F7', headerPill: '#3A1A92',
    },
  },
];

export const DEFAULT_THEME: ThemeId = 'nightdive';
const KEY = 'logged.theme';

const find = (id: string | null | undefined) => THEMES.find((t) => t.id === id) ?? THEMES.find((t) => t.id === DEFAULT_THEME)!;

let current: Theme = (() => {
  try { return find(Storage.getItemSync(KEY)); } catch { return find(DEFAULT_THEME); }
})();
let version = 0;

/** Native parts (tab bar glass, keyboards, alerts) follow the theme's light or dark. */
const syncNative = () => { try { Appearance.setColorScheme(current.dark ? 'dark' : 'light'); } catch { /* older platforms */ } };
syncNative();

export const C: Palette = { ...current.p };

/** The theme in use. */
export const theme = () => current;

/** Switch theme: updates C straight away and remembers the choice. The caller redraws the app. */
export function applyTheme(id: ThemeId) {
  current = find(id);
  Object.assign(C, current.p);
  version++;
  syncNative();
  try { Storage.setItemSync(KEY, current.id); } catch { /* the choice just won't survive a restart */ }
}

/**
 * Wraps something built from C at load time (a StyleSheet, a colour map) so
 * it is rebuilt after a theme change.
 */
export function themed<T extends object>(make: () => T): T {
  let built = make();
  let at = version;
  const get = () => { if (at !== version) { built = make(); at = version; } return built; };
  return new Proxy({} as T, {
    get: (_, k) => (get() as Record<string | symbol, unknown>)[k],
    has: (_, k) => k in get(),
    ownKeys: () => Reflect.ownKeys(get()),
    getOwnPropertyDescriptor: (_, k) => {
      const d = Reflect.getOwnPropertyDescriptor(get(), k);
      return d ? { ...d, configurable: true } : undefined;
    },
  });
}

export const fonts = { title: 34, h2: 22, body: 16, small: 13 };
