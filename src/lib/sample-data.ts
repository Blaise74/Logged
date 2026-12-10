import type { SQLiteDatabase } from 'expo-sqlite';
import { deleteDive, deleteDoc, getKv, saveDive, saveDoc, setKv } from './db';
import { SAMPLE_CERTS, SAMPLE_KIT, sampleDives, sampleGear } from './sample-dives';

type Cert = { id: string };

/** Adds the sample dives, certification cards and gear locker. Safe to run twice. */
export async function loadSampleData(db: SQLiteDatabase) {
  for (const d of sampleDives()) await saveDive(db, d);
  const { items, kit } = sampleGear();
  for (const i of items) await saveDoc(db, 'gear', i);
  await saveDoc(db, 'kits', kit);
  const certs = await getKv<Cert[]>(db, 'certs', []);
  await setKv(db, 'certs', [...certs.filter((c) => !c.id.startsWith('sample-')), ...SAMPLE_CERTS]);
}

/** Takes every sample thing out again, leaving the diver's own data alone. */
export async function clearSampleData(db: SQLiteDatabase) {
  for (const d of sampleDives()) await deleteDive(db, d.id);
  for (const i of sampleGear().items) await deleteDoc(db, 'gear', i.id);
  await deleteDoc(db, 'kits', SAMPLE_KIT);
  const certs = await getKv<Cert[]>(db, 'certs', []);
  await setKv(db, 'certs', certs.filter((c) => !c.id.startsWith('sample-')));
}
