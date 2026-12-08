import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { getKv, setKv } from './db';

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

interface Ctx {
  planned: PlannedSite[];
  savePlanned: (p: PlannedSite) => Promise<void>;
  removePlanned: (id: string) => Promise<void>;
  /** The site the Plan tab is planning for: a dived site's key or a planned key. */
  planSite: string | null;
  setPlanSite: (key: string | null) => void;
}

const C = createContext<Ctx | null>(null);

export function PlannedProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [planned, setPlanned] = useState<PlannedSite[]>([]);
  const [planSite, setSite] = useState<string | null>(null);
  useEffect(() => {
    getKv<PlannedSite[]>(db, 'plannedSites', []).then(setPlanned);
    // Older builds kept the chosen site inside the plan settings.
    Promise.all([getKv<string | null>(db, 'planSite', null), getKv<{ siteKey?: string }>(db, 'plan', {})])
      .then(([k, old]) => setSite(k ?? old.siteKey ?? null));
  }, [db]);

  const write = useCallback(async (next: PlannedSite[]) => {
    next.sort((a, b) => a.name.localeCompare(b.name));
    setPlanned(next);
    await setKv(db, 'plannedSites', next);
  }, [db]);
  const savePlanned = useCallback((p: PlannedSite) => write([...planned.filter((x) => x.id !== p.id), p]), [planned, write]);
  const removePlanned = useCallback((id: string) => write(planned.filter((x) => x.id !== id)), [planned, write]);
  const setPlanSite = useCallback((key: string | null) => {
    setSite(key);
    setKv(db, 'planSite', key);
  }, [db]);

  return <C.Provider value={{ planned, savePlanned, removePlanned, planSite, setPlanSite }}>{children}</C.Provider>;
}

export function usePlanned() {
  const v = useContext(C);
  if (!v) throw new Error('usePlanned outside PlannedProvider');
  return v;
}
