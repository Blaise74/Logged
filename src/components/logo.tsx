import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/** The Logged mark: a dive profile whose ascent ends as a tick. */
export function LoggedMark({ size = 28 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 350 350" accessibilityLabel="Logged logo">
      <Defs>
        <LinearGradient id="lg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1a7fa6" />
          <Stop offset="1" stopColor="#062a44" />
        </LinearGradient>
      </Defs>
      <Rect width={350} height={350} rx={80} fill="url(#lg)" />
      <Path d="M44 104 L68 208 L162 202 L194 240 L306 110" stroke="#ffffff" strokeWidth={28}
        strokeLinejoin="round" strokeLinecap="round" fill="none" />
      <Circle cx={306} cy={110} r={18} fill="#ff7a59" />
    </Svg>
  );
}
