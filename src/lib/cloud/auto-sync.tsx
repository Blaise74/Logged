import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { getKv } from '../db';
import { usePro } from '../pro';
import { useDives } from '../use-dives';
import { syncNow } from './backup';
import { cloudFeatures } from './client';

/** Backs up quietly when the app opens, if you've turned that on. At most every ten minutes. */
export function AutoSync() {
  const db = useSQLiteContext();
  const { pro } = usePro();
  const { reload } = useDives();
  const last = useRef(0);
  useEffect(() => {
    if (!pro) return;
    const go = async () => {
      if (Date.now() - last.current < 10 * 60_000) return;
      last.current = Date.now();
      try {
        if (!(await getKv<boolean>(db, 'cloudAuto', false))) return;
        if (!(await cloudFeatures()).backup) return;
        const r = await syncNow(db);
        if (r.received) await reload();
      } catch { /* offline: try next time */ }
    };
    go();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') go(); });
    return () => sub.remove();
  }, [db, pro, reload]);
  return null;
}
