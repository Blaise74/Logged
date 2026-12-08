import { getRandomBytes } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { newSecret } from './buddy-core';
import { getKv, setKv } from './db';

const SECRET = 'logged.signing-key';

export interface Identity { name: string; key: string; secret: string }

/**
 * This phone's signing key, made the first time it's needed. The secret half
 * stays in the iOS Keychain or Android Keystore; only the public half goes in
 * codes you show a buddy.
 */
export async function identity(db: SQLiteDatabase): Promise<Identity> {
  const name = await getKv<string>(db, 'diverName', '');
  let secret = await readSecret(db);
  let key = await getKv<string>(db, 'signingKey', '');
  if (!secret || !key) {
    const made = newSecret(getRandomBytes(32));
    await writeSecret(db, made.secret);
    await setKv(db, 'signingKey', made.key);
    secret = made.secret;
    key = made.key;
  }
  return { name, key, secret };
}

/**
 * The Keychain needs a signed app. Unsigned test builds (the simulator) can't
 * reach it, so there the key falls back to the app's own database.
 */
async function readSecret(db: SQLiteDatabase): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(SECRET);
  } catch {
    return getKv<string | null>(db, 'signingSecretFallback', null);
  }
}
async function writeSecret(db: SQLiteDatabase, secret: string) {
  try {
    await SecureStore.setItemAsync(SECRET, secret, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  } catch {
    await setKv(db, 'signingSecretFallback', secret);
  }
}

export const setDiverName = (db: SQLiteDatabase, name: string) => setKv(db, 'diverName', name.trim());

/**
 * Moves this phone onto the identity in a recovery code, so it can read the
 * backup made by your old phone. Buddy signatures you made before keep working.
 */
export async function restoreIdentity(db: SQLiteDatabase, secretHex: string, publicHex: string) {
  await writeSecret(db, secretHex);
  await setKv(db, 'signingKey', publicHex);
  await setKv(db, 'cloudSync', { cursor: 0, hashes: {} });
}
