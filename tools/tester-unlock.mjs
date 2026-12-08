// Switches the tester Pro unlock in app.json on (TestFlight builds) or off (store builds).
// Usage: node tools/tester-unlock.mjs on|off
import { readFileSync, writeFileSync } from 'node:fs';
const mode = process.argv[2];
if (mode !== 'on' && mode !== 'off') { console.error('Usage: node tools/tester-unlock.mjs on|off'); process.exit(1); }
const path = new URL('../app.json', import.meta.url);
const j = JSON.parse(readFileSync(path, 'utf8'));
j.expo.extra = { ...j.expo.extra, testerUnlock: mode === 'on' };
writeFileSync(path, JSON.stringify(j, null, 2) + '\n');
console.log(`Tester Pro unlock is ${mode}. ${mode === 'off' ? 'This build is safe to send for store review.' : 'Use this build on TestFlight only.'}`);
