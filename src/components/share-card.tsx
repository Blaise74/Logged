import { Image } from 'expo-image';
import type { Ref } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { LoggedMark } from '@/components/logo';
import { MiniProfile } from '@/components/mini-profile';
import { mediaUri } from '@/lib/media';
import type { ViewRef } from '@/lib/share-image';
import type { Dive } from '@/lib/types';

export const CARD_STYLES = [
  { id: 'ocean', name: 'Ocean', top: '#0f6b8f', bottom: '#041a2a', accent: '#4fd6e0' },
  { id: 'sunset', name: 'Sunset', top: '#ff7a59', bottom: '#3a0f3d', accent: '#ffd08a' },
  { id: 'reef', name: 'Reef', top: '#18a39a', bottom: '#06302e', accent: '#f4c86a' },
  { id: 'night', name: 'Night', top: '#1b2140', bottom: '#020308', accent: '#a9e8ff' },
] as const;
export type CardStyle = (typeof CARD_STYLES)[number]['id'] | 'photo';

/** A 4:5 card (Instagram's portrait size) showing one dive. Drawn at 360 wide and saved at 1080. */
export const W = 360;
export const H = 450;

function Stat({ label, value, colour }: { label: string; value: string; colour: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: colour, fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>{label.toUpperCase()}</Text>
      <Text style={{ color: '#fff', fontSize: 26, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

export function ShareCard({ dive: d, look, photo, ref }: { dive: Dive; look: CardStyle; photo?: string; ref?: Ref<ViewRef> }) {
  const st = CARD_STYLES.find((x) => x.id === look) ?? CARD_STYLES[0];
  const when = new Date(d.start).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const usePhoto = look === 'photo' && photo;
  const accent = usePhoto ? '#ffffff' : st.accent;
  return (
    <View ref={ref} collapsable={false} style={{ width: W, height: H, borderRadius: 0, overflow: 'hidden', backgroundColor: st.bottom }}>
      {usePhoto ? (
        <>
          <Image source={{ uri: mediaUri(photo) }} style={{ position: 'absolute', width: W, height: H }} contentFit="cover" />
          <Svg width={W} height={H} style={{ position: 'absolute' }}>
            <Defs>
              <LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#000" stopOpacity="0.45" />
                <Stop offset="0.4" stopColor="#000" stopOpacity="0.05" />
                <Stop offset="1" stopColor="#000" stopOpacity="0.8" />
              </LinearGradient>
            </Defs>
            <Rect width={W} height={H} fill="url(#shade)" />
          </Svg>
        </>
      ) : (
        <Svg width={W} height={H} style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id="bg" x1="0" y1="0" x2="0.3" y2="1">
              <Stop offset="0" stopColor={st.top} />
              <Stop offset="1" stopColor={st.bottom} />
            </LinearGradient>
          </Defs>
          <Rect width={W} height={H} fill="url(#bg)" />
          <Circle cx={W - 30} cy={40} r={110} fill="none" stroke="#fff" strokeOpacity={0.08} strokeWidth={26} />
          <Path d={`M0 ${H - 70} C90 ${H - 100} 160 ${H - 50} 240 ${H - 80} C300 ${H - 100} 330 ${H - 70} ${W} ${H - 85} L${W} ${H} L0 ${H} Z`} fill="#000" opacity={0.18} />
        </Svg>
      )}
      <View style={{ flex: 1, padding: 22, justifyContent: 'space-between' }}>
        <View style={{ gap: 4 }}>
          <Text style={{ color: accent, fontSize: 13, fontWeight: '700' }}>{when}{d.number ? `  ·  Dive #${d.number}` : ''}</Text>
          <Text style={{ color: '#fff', fontSize: 34, lineHeight: 37, fontWeight: '800' }} numberOfLines={3}>{d.site ?? 'Somewhere wet'}</Text>
        </View>
        <View style={{ gap: 14 }}>
          {d.samples.length > 1 && !usePhoto && (
            <MiniProfile samples={d.samples} width={W - 44} height={90} maxDepth={d.maxDepth} />
          )}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Stat label="Max depth" value={`${d.maxDepth.toFixed(1)} m`} colour={accent} />
            <Stat label="Time" value={`${Math.round(d.durationSec / 60)} min`} colour={accent} />
            {d.minTemp !== undefined && <Stat label="Water" value={`${d.minTemp.toFixed(0)}°C`} colour={accent} />}
          </View>
          {(d.species?.length || d.buddy) ? (
            <Text style={{ color: '#fff', fontSize: 14, lineHeight: 19 }} numberOfLines={2}>
              {d.species?.length ? `Saw ${d.species.slice(0, 4).join(', ')}${d.species.length > 4 ? ` and ${d.species.length - 4} more` : ''}. ` : ''}
              {d.buddy ? `With ${d.buddy}.` : ''}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <LoggedMark size={22} />
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>Logged</Text>
          </View>
        </View>
      </View>
    </View>
  );
}
