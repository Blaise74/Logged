/** A point on the signature pad, in the stored 300 × 120 box. */
export type Pt = [number, number];

/** Turns finger strokes into SVG path data. A tap with no movement becomes a dot. */
export function strokesToPath(strokes: Pt[][]): string {
  return strokes
    .filter((s) => s.length)
    .map((s) => {
      const [x0, y0] = s[0];
      if (s.length === 1) return `M${x0.toFixed(1)} ${y0.toFixed(1)}l0.1 0`;
      return `M${x0.toFixed(1)} ${y0.toFixed(1)}` + s.slice(1).map(([x, y]) => `L${x.toFixed(1)} ${y.toFixed(1)}`).join('');
    })
    .join('');
}
