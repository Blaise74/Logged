import { Image } from 'expo-image';
import { setStatusBarStyle } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';
import { theme } from '@/constants/palette';

const ICON = require('@/assets/images/icon.png');
/** The wordmark, trimmed to 407 x 192, in the three colours it comes in. */
const WORDMARK = {
  lime: require('@/assets/images/wordmark-lime.png'),
  purple: require('@/assets/images/wordmark-purple.png'),
  white: require('@/assets/images/wordmark-white.png'),
} as const;
export type WordmarkColour = keyof typeof WORDMARK;
const ASPECT = 407 / 192;

/** The Logged app icon, rounded like it is on the home screen. */
export function LoggedMark({ size = 28 }: { size?: number }) {
  return <Image source={ICON} style={{ width: size, height: size, borderRadius: Math.round(size * 0.26) }} accessibilityLabel="Logged logo" />;
}

/** The "logged" wordmark image, sized by its height. */
export function Wordmark({ height, colour }: { height: number; colour: WordmarkColour }) {
  return <Image source={WORDMARK[colour]} style={{ height, width: Math.round(height * ASPECT) }} contentFit="contain" accessibilityLabel="logged" />;
}

/**
 * The wordmark colour for the current theme: on its header band, the theme's
 * own; on a page, lime only when the page is dark, otherwise purple (never
 * lime on a light page).
 */
export function wordmarkFor(onBand: boolean): WordmarkColour {
  const t = theme();
  if (onBand) return t.wordmark;
  return t.dark ? 'lime' : 'purple';
}

/** Icon and wordmark side by side, for the welcome, sign-in and lock screens. */
export function BrandLockup({ icon = 96, word = 64, onBand = false }: { icon?: number; word?: number; onBand?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: Math.round(icon * 0.14) }} accessible accessibilityLabel="Logged">
      <LoggedMark size={icon} />
      <Wordmark height={word} colour={wordmarkFor(onBand)} />
    </View>
  );
}

/**
 * For full-screen covers (welcome, lock) on the page colour: dark status bar
 * text on a light page. Set a moment after mounting, so it lands after the tab
 * header's own setting for its band.
 */
export function useCoverStatusBar(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const style = theme().dark ? 'light' : 'dark';
    const ids = [50, 400].map((ms) => setTimeout(() => setStatusBarStyle(style), ms));
    return () => { ids.forEach(clearTimeout); setStatusBarStyle(theme().headerStatus); };
  }, [active]);
}
