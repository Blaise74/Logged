import Storage from 'expo-sqlite/kv-store';
import { Appearance } from 'react-native';

/**
 * Logged colours. There are four themes; Shallows is the default.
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

export type ThemeId = 'shallows' | 'daylight' | 'lagoon' | 'deep';

export type Theme = {
  id: ThemeId;
  name: string;
  blurb: string;
  /** Light text on a dark page: the status bar follows this. */
  dark: boolean;
  /** band: a coloured header with rounded corners; plain: no band, stat chips; open: no band, a line above big stats. */
  header: 'band' | 'plain' | 'open';
  p: Palette;
};

const LIGHT = {
  card: '#FFFFFF',
  cardHi: '#E6EFF3',
  lineHi: '#BCCED9',
  solid: '#FFFFFF',
  text: '#0B2233',
  muted: '#526879',
  soft: '#3E5463',
  cyan: '#0A6F94',
  coral: '#B8462A',
  sand: '#8A5A00',
  nav: '#FFFFFF',
  ink: '#FFFFFF',
  tint: '#DFF0F6',
  tintText: '#08597A',
};

export const THEMES: Theme[] = [
  {
    id: 'shallows', name: 'Shallows', blurb: 'Bold blue header, light pages', dark: false, header: 'band',
    p: {
      ...LIGHT, ground: '#F6F9FB', bg: '#F6F9FB', line: '#DDE7ED',
      headerBg: '#0F6A8E', headerText: '#FFFFFF', headerNum: '#FFFFFF', headerLabel: '#D6EEF6', headerPill: 'rgba(255,255,255,0.14)',
    },
  },
  {
    id: 'daylight', name: 'Daylight', blurb: 'Light all over', dark: false, header: 'plain',
    p: {
      ...LIGHT, ground: '#F4F8FA', bg: '#F4F8FA', line: '#DCE6EC',
      headerBg: 'transparent', headerText: '#0B2233', headerNum: '#08597A', headerLabel: '#08597A', headerPill: '#DFF0F6',
    },
  },
  {
    id: 'lagoon', name: 'Lagoon', blurb: 'Mid-tone ocean blue', dark: true, header: 'open',
    p: {
      ground: '#17607F', bg: '#17607F', card: '#226E8F', cardHi: '#2C7C9E', line: '#3A86A6', lineHi: '#5A9EBB', solid: '#1B6888',
      text: '#FFFFFF', muted: '#CFE6F0', soft: '#E0F0F6', cyan: '#8EEBF2', coral: '#FF9C80', sand: '#F5C451', nav: '#0F4F6B',
      ink: '#0B2233', tint: '#8EEBF2', tintText: '#0B2233',
      headerBg: 'transparent', headerText: '#FFFFFF', headerNum: '#8EEBF2', headerLabel: '#E0F0F6', headerPill: 'rgba(255,255,255,0.22)',
    },
  },
  {
    id: 'deep', name: 'Deep', blurb: 'The original dark look, with wallpapers and photos', dark: true, header: 'open',
    p: {
      ground: '#061826', bg: '#061826',
      // Cards are nearly solid, so text stays readable over busy wallpapers and photos.
      card: 'rgba(10, 34, 50, 0.9)', cardHi: 'rgba(26, 60, 82, 0.92)',
      line: 'rgba(110, 190, 235, 0.22)', lineHi: 'rgba(110, 190, 235, 0.38)', solid: '#0c2638',
      text: '#e8f4f8', muted: '#8fb3c4', soft: '#c7dde6', cyan: '#4fd6e0', coral: '#ff7a59', sand: '#f4c86a', nav: '#081f30',
      ink: '#061826', tint: 'rgba(79, 214, 224, 0.16)', tintText: '#4fd6e0',
      headerBg: 'transparent', headerText: '#FFFFFF', headerNum: '#4fd6e0', headerLabel: '#c7dde6', headerPill: 'rgba(110, 190, 235, 0.3)',
    },
  },
];

export const DEFAULT_THEME: ThemeId = 'shallows';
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
