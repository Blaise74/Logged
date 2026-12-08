import { Directory, File, Paths } from 'expo-file-system';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { allDocs, deleteDoc, getKv, newId, saveDoc, setKv } from './db';
import type { GearItem, Kit, PackList } from './gear';

interface GearCtx {
  items: GearItem[];
  kits: Kit[];
  packs: PackList[];
  lastKitId: string | null;
  saveItem: (i: GearItem) => Promise<void>;
  removeItem: (id: string) => Promise<void>;
  saveKit: (k: Kit) => Promise<void>;
  removeKit: (id: string) => Promise<void>;
  savePack: (p: PackList) => Promise<void>;
  removePack: (id: string) => Promise<void>;
  setLastKit: (id: string | null) => Promise<void>;
}

const Ctx = createContext<GearCtx | null>(null);

export function GearProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [items, setItems] = useState<GearItem[]>([]);
  const [kits, setKits] = useState<Kit[]>([]);
  const [packs, setPacks] = useState<PackList[]>([]);
  const [lastKitId, setLastKitId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [i, k, p, last] = await Promise.all([
      allDocs<GearItem>(db, 'gear'), allDocs<Kit>(db, 'kits'), allDocs<PackList>(db, 'packs'), getKv<string | null>(db, 'lastKitId', null),
    ]);
    setItems(i.sort((a, b) => a.name.localeCompare(b.name)));
    setKits(k.sort((a, b) => a.name.localeCompare(b.name)));
    setPacks(p);
    setLastKitId(last);
  }, [db]);
  // load() sets state only after its awaits resolve, so this doesn't cascade renders.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const value: GearCtx = {
    items, kits, packs, lastKitId,
    saveItem: async (i) => { await saveDoc(db, 'gear', i); await load(); },
    removeItem: async (id) => {
      const item = items.find((x) => x.id === id);
      if (item?.photo) deletePhoto(item.photo);
      await db.withTransactionAsync(async () => {
        await deleteDoc(db, 'gear', id);
        for (const k of kits.filter((k) => k.itemIds.includes(id))) await saveDoc(db, 'kits', { ...k, itemIds: k.itemIds.filter((x) => x !== id) });
      });
      await load();
    },
    saveKit: async (k) => { await saveDoc(db, 'kits', k); await load(); },
    removeKit: async (id) => {
      await deleteDoc(db, 'kits', id);
      if (lastKitId === id) await setKv(db, 'lastKitId', null);
      await load();
    },
    savePack: async (p) => { await saveDoc(db, 'packs', p); await load(); },
    removePack: async (id) => { await deleteDoc(db, 'packs', id); await load(); },
    setLastKit: async (id) => { await setKv(db, 'lastKitId', id); setLastKitId(id); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGear() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useGear needs GearProvider');
  return v;
}

/** Copy a picked or camera photo into the app's own documents so it survives cache clean-ups. */
export function keepPhoto(uri: string): string {
  const dir = new Directory(Paths.document, 'gear');
  dir.create({ idempotent: true, intermediates: true });
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase();
  const dest = new File(dir, `${newId()}.${ext && ext.length <= 4 ? ext : 'jpg'}`);
  new File(uri).copy(dest);
  return dest.uri;
}

export function deletePhoto(uri: string) {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // Already gone.
  }
}
