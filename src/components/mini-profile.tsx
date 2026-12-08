import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { C } from '@/constants/palette';
import type { Sample } from '@/lib/types';

/** A small, non-interactive depth profile: surface at the top, depth downwards. */
export function MiniProfile({ samples, width, height, maxDepth, grid = false }: {
  samples: Sample[]; width: number; height: number; maxDepth?: number; grid?: boolean;
}) {
  const { line, area } = useMemo(() => {
    if (samples.length < 2 || width <= 0) return { line: '', area: '' };
    const step = Math.max(1, Math.floor(samples.length / Math.max(30, Math.round(width / 3))));
    const pts = samples.filter((_, i) => i % step === 0 || i === samples.length - 1);
    const end = pts[pts.length - 1].t || 1;
    const max = Math.max(maxDepth ?? 0, ...pts.map((p) => p.depth), 1);
    const pad = 2;
    const X = (t: number) => (t / end) * width;
    const Y = (d: number) => pad + (d / max) * (height - pad * 2);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.t).toFixed(1)} ${Y(p.depth).toFixed(1)}`).join(' ');
    return { line, area: `${line} L${width} ${pad} L0 ${pad} Z` };
  }, [samples, width, height, maxDepth]);

  if (!line) return <View style={{ width, height }} />;
  return (
    <Svg width={width} height={height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {grid && [0.5, 1].map((f) => (
        <Line key={f} x1={0} x2={width} y1={2 + f * (height - 4)} y2={2 + f * (height - 4)} stroke={C.line} strokeDasharray="3 4" />
      ))}
      <Path d={area} fill={C.cyan} opacity={0.15} />
      <Path d={line} stroke={C.cyan} strokeWidth={grid ? 2 : 1.5} fill="none" strokeLinejoin="round" />
    </Svg>
  );
}
