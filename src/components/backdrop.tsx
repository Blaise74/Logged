import type { ReactNode } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, RadialGradient, Rect, Stop } from 'react-native-svg';
import { baseOf, COLOURS, useAppearance, usesBackdrops, WALLPAPERS, type Appearance } from '@/lib/appearance';
import { mediaUri } from '@/lib/media';

// Fixed pseudo-random points, so the night sky of plankton doesn't change between renders.
const rand = (i: number) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
const DOTS = Array.from({ length: 90 }, (_, i) => ({ x: rand(i) * 400, y: rand(i + 500) * 860, r: 0.6 + rand(i + 900) * 1.6, o: 0.15 + rand(i + 1300) * 0.5 }));
const BUBBLES = Array.from({ length: 28 }, (_, i) => ({ x: 30 + rand(i + 40) * 340, y: 80 + rand(i + 80) * 760, r: 3 + rand(i + 120) * 14 }));

function Art({ id }: { id: string }) {
  switch (id) {
    case 'rays':
      return (
        <>
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0f5a7e" /><Stop offset="0.45" stopColor="#06263a" /><Stop offset="1" stopColor="#020b14" /></LinearGradient>
            <LinearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#bfefff" stopOpacity="0.22" /><Stop offset="1" stopColor="#bfefff" stopOpacity="0" /></LinearGradient>
          </Defs>
          <Rect width="400" height="860" fill="url(#g)" />
          <Polygon points="120,0 170,0 90,620 30,620" fill="url(#ray)" />
          <Polygon points="230,0 260,0 250,700 200,700" fill="url(#ray)" />
          <Polygon points="300,0 360,0 420,560 350,560" fill="url(#ray)" />
          <Polygon points="40,0 70,0 -20,460 -60,460" fill="url(#ray)" />
        </>
      );
    case 'reef':
      return (
        <>
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0b4a52" /><Stop offset="0.6" stopColor="#062a30" /><Stop offset="1" stopColor="#03161a" /></LinearGradient>
          </Defs>
          <Rect width="400" height="860" fill="url(#g)" />
          <Path d="M0 760 C40 700 60 720 80 680 C95 650 110 690 130 660 C150 630 170 700 200 690 C230 680 240 640 270 650 C300 660 310 700 340 680 C365 664 380 690 400 670 L400 860 L0 860 Z" fill="#0d3a3a" opacity="0.9" />
          <Path d="M60 700 C55 660 40 640 50 610 M60 700 C70 650 90 640 85 600 M300 670 C295 630 310 610 305 580 M300 670 C320 640 330 620 340 600" stroke="#ff7a59" strokeOpacity="0.18" strokeWidth="6" strokeLinecap="round" fill="none" />
          <Path d="M0 820 C80 790 140 810 200 795 C260 780 330 805 400 790 L400 860 L0 860 Z" fill="#0a2e2e" />
        </>
      );
    case 'night':
      return (
        <>
          <Defs>
            <RadialGradient id="torch" cx="0.7" cy="0.25" r="0.55"><Stop offset="0" stopColor="#7fd8ff" stopOpacity="0.16" /><Stop offset="1" stopColor="#7fd8ff" stopOpacity="0" /></RadialGradient>
          </Defs>
          <Rect width="400" height="860" fill="#03060b" />
          <Rect width="400" height="860" fill="url(#torch)" />
          {DOTS.map((d, i) => <Circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#a9e8ff" opacity={d.o} />)}
        </>
      );
    case 'kelpforest':
      return (
        <>
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#1d4a33" /><Stop offset="0.5" stopColor="#0b2418" /><Stop offset="1" stopColor="#040e09" /></LinearGradient>
          </Defs>
          <Rect width="400" height="860" fill="url(#g)" />
          {[30, 95, 170, 250, 330, 385].map((x, i) => (
            <Path key={x} d={`M${x} 860 C${x - 25} 700 ${x + 25} 560 ${x - 10} 420 C${x - 30} 300 ${x + 20} 180 ${x} ${40 + i * 25}`}
              stroke="#3f7a3a" strokeOpacity={0.22 + (i % 3) * 0.06} strokeWidth={10 + (i % 2) * 6} strokeLinecap="round" fill="none" />
          ))}
        </>
      );
    case 'bubbles':
      return (
        <>
          <Defs>
            <LinearGradient id="g" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#0c3150" /><Stop offset="1" stopColor="#040d18" /></LinearGradient>
          </Defs>
          <Rect width="400" height="860" fill="url(#g)" />
          {BUBBLES.map((b, i) => <Circle key={i} cx={b.x} cy={b.y} r={b.r} fill="none" stroke="#bfefff" strokeOpacity={0.16} strokeWidth={1.5} />)}
        </>
      );
    default:
      return null;
  }
}

const previewBase = (a: Appearance) => (a.kind === 'photo' ? '#03101a' : a.kind === 'wallpaper' ? WALLPAPERS.find((w) => w.id === a.id)?.base : COLOURS.find((c) => c.id === a.id)?.hex) ?? '#061826';

/** The app's background: a flat colour or a drawn wallpaper, behind every screen. */
export function Backdrop({ appearance, style, preview }: { appearance: Appearance; style?: object; preview?: boolean }) {
  // Outside the Deep theme the page is the theme's own colour (a swatch preview always shows the backdrop itself).
  if (!preview && !usesBackdrops()) return <View style={[StyleSheet.absoluteFill, { backgroundColor: baseOf(appearance) }, style]} pointerEvents="none" />;
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: preview ? previewBase(appearance) : baseOf(appearance) }, style]} pointerEvents="none"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {appearance.kind === 'wallpaper' && (
        <Svg width="100%" height="100%" viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">
          <Art id={appearance.id} />
        </Svg>
      )}
      {appearance.kind === 'photo' && (
        <>
          <Image source={{ uri: mediaUri(appearance.id) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
          {/* Darken the photo so light text and the cards stay readable. */}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(2, 12, 20, 0.35)' }]} />
        </>
      )}
    </View>
  );
}

/**
 * The chosen backdrop behind a tab screen. Native tabs paint their own
 * background over the stack's backdrop, so each tab draws it again.
 */
export function TabBackdrop() {
  const { appearance } = useAppearance();
  return <Backdrop appearance={appearance} />;
}

/**
 * How wide a screen's content may be. Phones use their full width; iPads
 * and wide tablets use about 92% of the screen, up to 1100 pt.
 */
export function columnWidth(screen: number) {
  return screen >= 900 ? Math.min(1100, Math.round(screen * 0.92)) : Math.min(screen, 760);
}

/** The content width for this window (see columnWidth). */
export function useColumnWidth() {
  return columnWidth(useWindowDimensions().width);
}

/** Wide enough to set content side by side in two columns. */
export const TWO_COLUMNS = 900;

/**
 * Keeps a screen's content to the column width on iPad and wide tablets,
 * centred over the full-width background. Phones are unaffected.
 */
export function Column({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, width: '100%', maxWidth: useColumnWidth(), alignSelf: 'center' }}>{children}</View>;
}
