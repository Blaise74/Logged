import type { SQLiteDatabase } from 'expo-sqlite';
import { Alert } from 'react-native';
import { getKv, setKv } from './db';

/** Features that send something to another company's AI. Each needs its own yes, once, before anything is sent. */
export type AiUse = 'fish' | 'voice';

export const AI_USES: Record<AiUse, { title: string; ask: string; setting: string }> = {
  fish: {
    title: 'Use Fish ID?',
    ask: 'Fish ID sends this photo, made smaller, and the dive site’s area to Anthropic’s Claude AI to name the marine life. Anthropic doesn’t keep it or use it to train its models. Nothing else from your logbook is sent.',
    setting: 'Fish ID: photos go to Anthropic’s Claude AI',
  },
  voice: {
    title: 'Turn voice notes into text?',
    ask: 'Turn into notes sends this voice note to Cloudflare’s speech AI to write it out as text. It isn’t stored or used for training. Nothing else from your logbook is sent.',
    setting: 'Voice notes: audio goes to Cloudflare’s speech AI',
  },
};

const kvKey = (use: AiUse) => `aiConsent.${use}`;

export const getAiConsent = (db: SQLiteDatabase, use: AiUse) => getKv<boolean>(db, kvKey(use), false);
export const setAiConsent = (db: SQLiteDatabase, use: AiUse, on: boolean) => setKv(db, kvKey(use), on);

/** True once the diver has said yes. Asks the first time; "Not now" sends nothing and asks again next time. */
export async function askAiConsent(db: SQLiteDatabase, use: AiUse): Promise<boolean> {
  if (await getAiConsent(db, use)) return true;
  const yes = await new Promise<boolean>((done) => {
    Alert.alert(AI_USES[use].title, `${AI_USES[use].ask}\n\nYou can turn this off any time in Settings.`, [
      { text: 'Not now', style: 'cancel', onPress: () => done(false) },
      { text: 'Allow', onPress: () => done(true) },
    ], { cancelable: true, onDismiss: () => done(false) });
  });
  if (yes) await setAiConsent(db, use, true);
  return yes;
}
