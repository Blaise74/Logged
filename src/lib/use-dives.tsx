import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { allDives } from './db';
import type { Dive } from './types';
import { syncWidget, tidySurfaceTimer } from './widgets';

const Ctx = createContext<{ dives: Dive[]; loading: boolean; reload: () => Promise<void> }>({
  dives: [], loading: true, reload: async () => {},
});

export function DivesProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [dives, setDives] = useState<Dive[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    setDives(await allDives(db));
    setLoading(false);
  }, [db]);
  useEffect(() => { reload(); }, [reload]);
  useEffect(() => {
    if (loading) return;
    syncWidget(dives);
    tidySurfaceTimer(dives);
  }, [dives, loading]);
  return <Ctx.Provider value={{ dives, loading, reload }}>{children}</Ctx.Provider>;
}

export const useDives = () => useContext(Ctx);
