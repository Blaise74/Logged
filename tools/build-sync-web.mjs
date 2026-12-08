// Builds the computer companion (site/sync) from the app's own dive file readers.
// Usage: node tools/build-sync-web.mjs
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
const cloud = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo.extra?.cloud?.url ?? '';
await build({
  entryPoints: [new URL('./sync-web/main.ts', import.meta.url).pathname],
  bundle: true, minify: true, format: 'iife', target: 'es2020', platform: 'browser',
  outfile: new URL('../site/sync/app.js', import.meta.url).pathname,
  define: { CLOUD_URL: JSON.stringify(cloud) },
});
console.log(`Built site/sync/app.js${cloud ? ` (sends through ${cloud})` : ' (Send to my phone appears once Logged cloud is set up)'}`);
