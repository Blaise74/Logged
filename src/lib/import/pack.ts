import type { ParsedDive } from '../types';

/**
 * A Logged dive pack: dives read on a computer (logged.thefallguy.co.za/sync),
 * saved as a file to AirDrop or share to the phone, or sent through Logged cloud.
 */
export const PACK_MAGIC = 'logged-dives';

export interface DivePack { format: typeof PACK_MAGIC; version: 1; made: string; source?: string; dives: ParsedDive[] }

export const makePack = (dives: ParsedDive[], source?: string): DivePack => ({ format: PACK_MAGIC, version: 1, made: new Date().toISOString(), source, dives });

export function readPack(text: string): ParsedDive[] {
  const j = JSON.parse(text) as Partial<DivePack>;
  if (j.format !== PACK_MAGIC || !Array.isArray(j.dives)) throw new Error('Not a Logged dive pack');
  return j.dives.filter((d) => d && typeof d.start === 'string' && typeof d.maxDepth === 'number' && Array.isArray(d.samples));
}
