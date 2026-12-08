/** Today's local date as YYYY-MM-DD. */
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Accepts YYYY-MM-DD, YYYY-MM or YYYY; returns it if it parses, else undefined. */
export function cleanDate(v: string): string | undefined {
  const t = v.trim();
  if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(t)) return undefined;
  const m = Number(t.slice(5, 7));
  if (t.length >= 7 && (m < 1 || m > 12)) return undefined;
  return t;
}

/** "12", "12.5" or "12,5" -> number; blank or junk -> undefined. */
export function num(v: string): number | undefined {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}
