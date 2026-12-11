import { useCallback, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { C, theme } from '@/constants/palette';
import { useDives } from '@/lib/use-dives';

const ICON = require('@/assets/images/icon.png');
/** The wordmark, trimmed to 407 x 192, in the colour each header needs. */
const WORDMARK = {
  lime: require('@/assets/images/wordmark-lime.png'),
  purple: require('@/assets/images/wordmark-purple.png'),
  white: require('@/assets/images/wordmark-white.png'),
} as const;

/** Total time underwater as "87 h 30". */
function hours(sec: number) {
  const m = Math.round(sec / 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
}

function Stat({ value, label, flex }: { value: string; label: string; flex?: number }) {
  const t = theme();
  const num = <Text style={{ color: C.headerNum, fontSize: t.header === 'open' ? 32 : 20, fontWeight: '700', fontVariant: ['tabular-nums'], letterSpacing: -0.3 }}>{value}</Text>;
  const lab = <Text style={{ color: C.headerLabel, fontSize: 14, fontWeight: '600' }}>{label}</Text>;
  if (t.header === 'open') return <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>{num}{lab}</View>;
  return (
    <View style={{ flex, borderRadius: 12, backgroundColor: C.headerPill, paddingVertical: 6, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 }}>{num}{lab}</View>
    </View>
  );
}

/**
 * The big logo, name and dive totals at the top of every tab, in the
 * current theme's style, followed by the page title in the same place on
 * every tab.
 */
export function TabHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  const t = theme();
  const insets = useSafeAreaInsets();
  const { dives } = useDives();
  const total = dives.reduce((a, d) => a + d.durationSec, 0);
  const count = `${dives.length}`;
  const label = dives.length === 1 ? 'dive' : 'dives';
  const band = t.header === 'band';
  // Status bar text over the band (dark on Zest's lime, light on the others); other screens use the theme's own.
  const status = t.headerStatus;
  useFocusEffect(useCallback(() => {
    if (!band) return;
    // A frame later, so it lands after the app-wide default is set.
    const id = requestAnimationFrame(() => setStatusBarStyle(status));
    return () => { cancelAnimationFrame(id); setStatusBarStyle(theme().dark ? 'light' : 'dark'); };
  }, [band, status]));

  return (
    <View>
      <View accessible accessibilityRole="header" accessibilityLabel={`Logged. ${count} ${label}, ${hours(total).replace(' h ', ' hours ')} minutes underwater`}
        style={{
          paddingTop: insets.top + 6, paddingHorizontal: 20, paddingBottom: band ? 14 : 0, gap: 10,
          backgroundColor: C.headerBg, borderBottomLeftRadius: band ? 24 : 0, borderBottomRightRadius: band ? 24 : 0, overflow: 'hidden',
        }}>
        {band && (
          <Svg width={420} height={220} viewBox="0 0 390 200" style={{ position: 'absolute', left: 0, top: insets.top - 40 }} pointerEvents="none">
            <Path d="M-20 30 L40 30 L70 150 L190 140 L230 175 L330 40 L420 40" fill="none" stroke={status === 'dark' ? 'rgba(39,10,113,0.08)' : 'rgba(255,255,255,0.1)'} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image source={ICON} style={{ width: 34, height: 34, borderRadius: 9 }} accessibilityIgnoresInvertColors />
          <Image source={WORDMARK[t.wordmark]} style={{ height: 32, width: Math.round(32 * 407 / 192) }} contentFit="contain" accessibilityLabel="logged" />
        </View>
        {t.header === 'plain' ? (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Text style={{ backgroundColor: C.headerPill, color: C.headerNum, borderRadius: 16, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 6, fontSize: 15, fontWeight: '700' }}>{count} {label}</Text>
            <Text style={{ backgroundColor: C.headerPill, color: C.headerNum, borderRadius: 16, overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 6, fontSize: 15, fontWeight: '700' }}>{hours(total)} min underwater</Text>
          </View>
        ) : t.header === 'open' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, borderTopWidth: 1, borderTopColor: C.headerPill, paddingTop: 6 }}>
            <Stat value={count} label={label} />
            <Stat value={hours(total).replace(' h ', ':')} label="hours underwater" />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat value={count} label={label} flex={1} />
            <Stat value={hours(total)} label="underwater" flex={1.6} />
          </View>
        )}
      </View>
      <View style={{ minHeight: 44, marginTop: 18, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Text style={{ color: C.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.4, flexShrink: 1 }} numberOfLines={1} adjustsFontSizeToFit
          accessibilityRole="header">{title}</Text>
        {actions ? <View style={{ flexDirection: 'row', gap: 8 }}>{actions}</View> : null}
      </View>
    </View>
  );
}

const ICONS = {
  plus: 'M12 5v14M5 12h14',
  gear: 'M12 15a3 3 0 1 0 0-6a3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  sliders: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  upload: 'M12 16V4M7 9l5-5 5 5M5 20h14',
} as const;

/** A round 44 pt button for the title row. */
export function HeaderButton({ icon, label, onPress, on }: { icon: keyof typeof ICONS; label: string; onPress: () => void; on?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={on === undefined ? undefined : { expanded: on }} hitSlop={4}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: on ? C.cyan : C.cardHi, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={on ? C.ink : C.text} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={ICONS[icon]} />
      </Svg>
    </Pressable>
  );
}
