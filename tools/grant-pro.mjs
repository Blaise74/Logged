// Gives someone Logged Pro for life (or for a number of days), from Logged cloud.
// Usage: node tools/grant-pro.mjs <Pro ID> [days] [note]
//   Pro ID: the 64-character ID at the bottom of the Logged Pro page on their phone.
//   Remove:  node tools/grant-pro.mjs remove <Pro ID>
// Works for every store, Huawei included. Needs cloud/setup.sh to have run.
import { readFileSync } from 'node:fs';
const token = readFileSync(new URL('../cloud/.admin-token', import.meta.url), 'utf8').trim();
const url = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo.extra?.cloud?.url;
if (!url) { console.error('Logged cloud isn’t set up yet. Run: bash cloud/setup.sh'); process.exit(1); }
const [a, b, c] = process.argv.slice(2);
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
if (a === 'remove') {
  const r = await fetch(`${url}/v1/admin/grants/${b}`, { method: 'DELETE', headers });
  console.log(r.ok ? 'Removed.' : `Failed: ${await r.text()}`);
} else if (a === 'list' || !a) {
  console.table(await (await fetch(`${url}/v1/admin/grants`, { headers })).json());
} else {
  const days = Number(b) || undefined;
  const r = await fetch(`${url}/v1/admin/grants`, { method: 'POST', headers, body: JSON.stringify({ key: a.trim().toLowerCase(), days, note: days ? c : b }) });
  console.log(r.ok ? `Done: Pro ${days ? `for ${days} days` : 'for life'}. It shows on their phone next time they open Logged.` : `Failed: ${await r.text()}`);
}
