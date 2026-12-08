import { Text, View } from 'react-native';
import { C } from '@/constants/palette';
import { stats } from '@/lib/dive-math';
import type { Dive } from '@/lib/types';

/** A compact row of logbook totals: deepest, longest, coldest, sites and air use. */
export function TotalsStrip({ dives }: { dives: Dive[] }) {
  if (!dives.length) return null;
  const s = stats(dives);
  const cells: [string, string][] = [
    ['Deepest', s.deepest ? `${s.deepest.maxDepth.toFixed(1)} m` : '—'],
    ['Longest', s.longest ? `${Math.round(s.longest.durationSec / 60)} min` : '—'],
    ['Coldest', s.coldest?.minTemp !== undefined ? `${s.coldest.minTemp.toFixed(0)}°` : '—'],
    ['Sites', String(s.sites)],
    ['Air use', s.avgSac !== undefined ? `${Math.round(s.avgSac)} L⁠/⁠min` : '—'],
  ];
  return (
    <View style={{ flexDirection: 'row', backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.line, paddingVertical: 8 }}
      accessible accessibilityLabel={cells.map(([l, v]) => `${l} ${v}`).join(', ')}>
      {cells.map(([label, value], i) => (
        <View key={label} style={{ flex: 1, alignItems: 'center', paddingHorizontal: 4, borderLeftWidth: i ? 1 : 0, borderLeftColor: C.line }}>
          <Text style={{ color: C.muted, fontSize: 11 }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{label}</Text>
          <Text style={{ color: C.text, fontSize: 15, fontWeight: '700' }} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{value}</Text>
        </View>
      ))}
    </View>
  );
}
