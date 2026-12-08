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
check('fish ID off until the key exists', (await call(A, 'POST', '/v1/fish', { image: 'x' })).status === 404);
check('garmin off until approved', (await call(A, 'GET', '/v1/garmin/files')).status === 404);
check('forget deletes the backup', (await call(A, 'POST', '/v1/forget')).status === 200 && (await call(A, 'GET', '/v1/records?since=0')).json.records.length === 0);
const put = await fetch(BASE + '/v1/drop', { method: 'POST', body: new Uint8Array([1, 2, 3]) });
const { id } = (await put.json()) as any;
check('computer drop: allowed from a browser', put.headers.get('access-control-allow-origin') === '*');
const take1 = await fetch(`${BASE}/v1/drop/${id}`);
check('computer drop: the phone collects it once', take1.status === 200 && new Uint8Array(await take1.arrayBuffer()).join() === '1,2,3');
check('computer drop: then it’s gone', (await fetch(`${BASE}/v1/drop/${id}`)).status === 404);
