/** Detect a dive file's format and parse it. Handles Garmin's .zip exports. */
import { unzipSync } from 'fflate';
import type { ParsedDive } from '../types';
import { parseFitDive } from './fit';
import { PACK_MAGIC, readPack } from './pack';
import { parseSubsurface } from './subsurface';
import { parseUddf } from './uddf';

export interface ImportResult {
  dives: ParsedDive[];
  errors: { file: string; message: string }[];
}

const isZip = (b: Uint8Array) => b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
const isFit = (b: Uint8Array) => b.length > 12 && String.fromCharCode(b[8], b[9], b[10], b[11]) === '.FIT';

export function importFile(bytes: Uint8Array, fileName: string, depth = 0): ImportResult {
  const res: ImportResult = { dives: [], errors: [] };
  try {
    if (isZip(bytes)) {
      if (depth > 2) throw new Error('Too many nested zip files');
      const entries = unzipSync(bytes);
      for (const [name, data] of Object.entries(entries)) {
        if (name.endsWith('/') || name.startsWith('__MACOSX')) continue;
        const inner = importFile(data, name, depth + 1);
        res.dives.push(...inner.dives);
        res.errors.push(...inner.errors);
      }
      return res;
    }
    if (isFit(bytes)) {
      res.dives.push(parseFitDive(bytes, fileName));
      return res;
    }
    const head = new TextDecoder().decode(bytes.subarray(0, 4096)).toLowerCase();
    const xml = () => new TextDecoder().decode(bytes);
    if (head.includes(`"format":"${PACK_MAGIC}"`) || head.includes(`"format": "${PACK_MAGIC}"`)) res.dives.push(...readPack(xml()));
    else if (head.includes('<uddf')) res.dives.push(...parseUddf(xml(), fileName));
    else if (head.includes('<divelog')) res.dives.push(...parseSubsurface(xml(), fileName));
    else throw new Error('Unknown file type. Logged reads .fit, Garmin .zip, .uddf, Subsurface .ssrf or .xml, and Logged dive packs');
  } catch (e) {
    res.errors.push({ file: fileName, message: e instanceof Error ? e.message : String(e) });
  }
  return res;
}

/** Local wall-clock minutes since epoch, ignoring any zone offset in the string. */
export function wallMinutes(iso: string): number {
  return Math.round(Date.parse(iso.slice(0, 19) + 'Z') / 60000);
}

/** Same dive from two sources: local start within 2 minutes and max depth within 1 m. */
export function isSameDive(a: { start: string; maxDepth: number }, b: { start: string; maxDepth: number }): boolean {
  return Math.abs(wallMinutes(a.start) - wallMinutes(b.start)) <= 2 && Math.abs(a.maxDepth - b.maxDepth) <= 1;
}
