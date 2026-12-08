/** A dive site you want to dive, added before you've been there. */
export interface PlannedSite {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** Expected max depth, metres. */
  depth?: number;
  notes?: string;
  added: string;
}

/** Planned sites share the site picker with dived sites; their keys start with "p:". */
export const plannedKey = (id: string) => `p:${id}`;
