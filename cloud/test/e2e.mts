import { backupKey, open, publicKeyOf, seal, signRequest } from '../../src/lib/cloud/core';
import { stampCode } from '../../src/lib/stamps-core';
const BASE = process.env.LOGGED_CLOUD ?? 'http://localhost:8799';
const A = 'aa'.repeat(32), B = 'bb'.repeat(32);
const kA = publicKeyOf(A), kB = publicKeyOf(B);
async function call(secret: string, method: string, path: string, body?: unknown, replay?: { time: string; sig: string }) {
  const bytes = body === undefined ? new Uint8Array() : new TextEncoder().encode(JSON.stringify(body));
  const s = replay ?? signRequest(method, path, bytes, secret);
  const r = await fetch(BASE + path, { method, headers: { 'x-logged-key': publicKeyOf(secret), 'x-logged-time': s.time, 'x-logged-sig': s.sig, 'content-type': 'application/json' }, body: body === undefined ? undefined : bytes });
  return { status: r.status, json: (await r.json().catch(() => null)) as any, s };
}
const admin = (path: string, body: unknown) => fetch(BASE + '/v1/admin/' + path, { method: 'POST', headers: { authorization: `Bearer ${process.env.ADMIN_TOKEN ?? 'test-admin'}` }, body: JSON.stringify(body) }).then((r) => r.status);
const check = (name: string, ok: boolean) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}`); if (!ok) process.exitCode = 1; };

const me0 = await call(A, 'GET', '/v1/me');
check('not Pro before a grant', me0.status === 200 && me0.json.pro === false);
check('backup refused without Pro', (await call(A, 'POST', '/v1/records', { records: [] })).status === 402);
check('admin needs the token', (await fetch(BASE + '/v1/admin/grants', { method: 'POST', body: '{}' })).status === 401);
check('admin grants Pro for life', (await admin('grants', { key: kA, note: 'Blaise' })) === 200);
const me1 = await call(A, 'GET', '/v1/me');
check('Pro for life shows up', me1.json.pro === true && me1.json.grant === 'life');

const k = backupKey(A);
const push = await call(A, 'POST', '/v1/records', { records: [{ kind: 'dive', id: 'd1', blob: seal(k, '{"id":"d1","maxDepth":18}', crypto.getRandomValues(new Uint8Array(24))) }, { kind: 'kv', id: 'diverName', blob: seal(k, '"Blaise"', crypto.getRandomValues(new Uint8Array(24))) }] });
check('backup push', push.status === 200);
const pull = await call(A, 'GET', '/v1/records?since=0');
check('backup pull decrypts on the other phone', pull.json.records.length === 2 && open(k, pull.json.records.find((r: any) => r.id === 'd1').blob).includes('"maxDepth":18'));
check('server only holds ciphertext', !JSON.stringify(pull.json).includes('maxDepth'));
await call(A, 'POST', '/v1/records', { records: [{ kind: 'dive', id: 'd1', deleted: true }] });
const pull2 = await call(A, 'GET', `/v1/records?since=${pull.json.cursor}`);
check('deletes sync', pull2.json.records.length === 1 && pull2.json.records[0].deleted === true);
const again = await call(A, 'GET', '/v1/me', undefined, me1.s);
check('a replayed request is refused', again.status === 401);
check('other divers can’t read your backup', (await call(B, 'GET', '/v1/records?since=0')).status === 402);

check('buddy send', (await call(A, 'POST', '/v1/buddy/send', { to: kB, name: 'Blaise', payload: 'LOGGED1:{"test":1}' })).status === 200);
const inbox = await call(B, 'GET', '/v1/buddy/inbox');
check('buddy inbox (free users can receive)', inbox.status === 200 && inbox.json.dives.length === 1 && inbox.json.dives[0].name === 'Blaise');
await call(B, 'POST', '/v1/buddy/ack', { ids: [inbox.json.dives[0].id] });
check('buddy ack empties the inbox', (await call(B, 'GET', '/v1/buddy/inbox')).json.dives.length === 0);
check('sending needs Pro', (await call(B, 'POST', '/v1/buddy/send', { to: kA, payload: 'LOGGED1:{}' })).status === 402);

check('unknown shop', ((await (await fetch(`${BASE}/v1/shops/${kB}`)).json()) as any).known === false);
await admin('shops', { key: kB, name: 'Blue Water Divers', place: 'Sodwana' });
const shop = (await (await fetch(`${BASE}/v1/shops/${kB}`)).json()) as any;
check('verified shop', shop.known && shop.verified && shop.name === 'Blue Water Divers');
check('stamp code builds', stampCode('Blue Water Divers', 'Sodwana', '2026-12-08', B, kB).startsWith('LOGGEDSTAMP1:'));
const fishOn = (await (await fetch(BASE + '/v1/status')).json()).features.fish;
const TINY = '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';
const fish = await call(A, 'POST', '/v1/fish', { image: fishOn ? TINY : 'x' });
check(fishOn ? 'fish ID answers' : 'fish ID off until the key exists', fishOn ? fish.status === 200 && Array.isArray(fish.json?.species) : fish.status === 404);
if (fishOn && fish.status !== 200) console.log('fish said', fish.status, JSON.stringify(fish.json));
check('garmin off until approved', (await call(A, 'GET', '/v1/garmin/files')).status === 404);
check('forget deletes the backup', (await call(A, 'POST', '/v1/forget')).status === 200 && (await call(A, 'GET', '/v1/records?since=0')).json.records.length === 0);
const put = await fetch(BASE + '/v1/drop', { method: 'POST', body: new Uint8Array([1, 2, 3]) });
const { id } = (await put.json()) as any;
check('computer drop: allowed from a browser', put.headers.get('access-control-allow-origin') === '*');
const take1 = await fetch(`${BASE}/v1/drop/${id}`);
check('computer drop: the phone collects it once', take1.status === 200 && new Uint8Array(await take1.arrayBuffer()).join() === '1,2,3');
check('computer drop: then it’s gone', (await fetch(`${BASE}/v1/drop/${id}`)).status === 404);
