// Marks a dive centre's stamps as verified.
// Usage: node tools/add-shop.mjs <shop ID> "<name>" "<town>" "<country>"
//   Shop ID: shown in Logged › Me › Stamp passport › Shop mode on the dive centre's phone.
import { readFileSync } from 'node:fs';
const token = readFileSync(new URL('../cloud/.admin-token', import.meta.url), 'utf8').trim();
const url = JSON.parse(readFileSync(new URL('../app.json', import.meta.url), 'utf8')).expo.extra?.cloud?.url;
const [key, name, place, country] = process.argv.slice(2);
if (!url || !key || !name) { console.error('Usage: node tools/add-shop.mjs <shop ID> "<name>" "<town>" "<country>"'); process.exit(1); }
const r = await fetch(`${url}/v1/admin/shops`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ key: key.trim().toLowerCase(), name, place, country }) });
console.log(r.ok ? `${name} is verified.` : `Failed: ${await r.text()}`);
