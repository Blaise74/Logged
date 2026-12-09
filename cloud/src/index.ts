import Anthropic from '@anthropic-ai/sdk';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js';
import { accountCleanup, accountDelete, accountFeatures, accountOpen, accountSave, emailStart, linkPut, linkTake, type AccountEnv } from './accounts';
import { authenticate, isKey, type Authed } from './auth';

/**
 * Logged cloud. One Worker serves every Pro feature:
 *   backup and sync (end-to-end encrypted), live buddy sync, fish ID,
 *   voice notes to text, Garmin sync, dive shop stamps, Pro for life grants
 *   and Huawei subscription checks.
 * Each feature is switched on in wrangler.toml once its sign-up is done.
 */
export interface Env extends AccountEnv {
  DB: D1Database;
  AI: Ai;
  FEATURE_BACKUP: string; FEATURE_BUDDY: string; FEATURE_FISH: string; FEATURE_VOICE: string;
  FEATURE_GARMIN: string; FEATURE_STAMPS: string; FEATURE_HUAWEI: string;
  FISH_MODEL: string;
  HUAWEI_SUBSCR_URL: string;
  // Secrets (wrangler secret put ...). Any that are missing switch their feature off.
  ADMIN_TOKEN?: string;
  REVENUECAT_SECRET?: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  ANTHROPIC_API_KEY?: string;
  GARMIN_CLIENT_ID?: string;
  GARMIN_CLIENT_SECRET?: string;
  HUAWEI_CLIENT_ID?: string;
  HUAWEI_CLIENT_SECRET?: string;
}

type Feature = 'backup' | 'buddy' | 'fish' | 'voice' | 'garmin' | 'stamps' | 'huawei' | 'account' | 'google' | 'email';

export function features(env: Env): Record<Feature, boolean> {
  return {
    ...accountFeatures(env),
    backup: env.FEATURE_BACKUP === '1',
    buddy: env.FEATURE_BUDDY === '1',
    fish: env.FEATURE_FISH === '1' && !!env.ANTHROPIC_API_KEY,
    voice: env.FEATURE_VOICE === '1',
    garmin: env.FEATURE_GARMIN === '1' && !!env.GARMIN_CLIENT_ID && !!env.GARMIN_CLIENT_SECRET,
    stamps: env.FEATURE_STAMPS === '1',
    huawei: env.FEATURE_HUAWEI === '1' && !!env.HUAWEI_CLIENT_ID && !!env.HUAWEI_CLIENT_SECRET,
  };
}

/**
 * Small files (dives sent from a computer, Garmin FIT files) live in the database,
 * so Logged cloud needs no paid storage. D1 holds up to about 2 MB per file.
 */
const MAX_FILE = 1_900_000;
const files = (env: Env) => ({
  put: (key: string, data: ArrayBuffer) => env.DB.prepare('INSERT OR REPLACE INTO blobs (key, data, created) VALUES (?, ?, ?)').bind(key, data, Date.now()).run(),
  get: async (key: string) => {
    const row = await env.DB.prepare('SELECT data FROM blobs WHERE key = ?').bind(key).first<{ data: ArrayBuffer | number[] }>();
    return row ? new Uint8Array(row.data as ArrayBuffer) : null;
  },
  delete: (key: string) => env.DB.prepare('DELETE FROM blobs WHERE key = ?').bind(key).run(),
});

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (status: number, error: string) => json({ error }, status);
const parse = <T>(body: Uint8Array): T => JSON.parse(new TextDecoder().decode(body)) as T;
const newId = () => bytesToHex(randomBytes(12));
const b64 = (bytes: Uint8Array) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      return await route(req, env, ctx);
    } catch (e) {
      console.error(e);
      return fail(500, 'server error');
    }
  },
  /** Tidy-up: old replay guards, uncollected drops, fetched Garmin files, stale buddy dives. */
  async scheduled(_: ScheduledController, env: Env) {
    const now = Date.now();
    await env.DB.batch([
      env.DB.prepare('DELETE FROM seen_sigs WHERE at < ?').bind(now - 15 * 60_000),
      env.DB.prepare('DELETE FROM garmin_pending WHERE created < ?').bind(now - 3_600_000),
      env.DB.prepare('DELETE FROM buddy_inbox WHERE created < ?').bind(now - 60 * 86_400_000),
      ...accountCleanup(env, now),
    ]);
    const drops = await env.DB.prepare('SELECT id FROM drops WHERE created < ?').bind(now - 3_600_000).all<{ id: string }>();
    for (const d of drops.results) {
      await files(env).delete(`drops/${d.id}`);
      await env.DB.prepare('DELETE FROM drops WHERE id = ?').bind(d.id).run();
    }
    const old = await env.DB.prepare('SELECT id, r2key FROM garmin_files WHERE fetched = 1 AND created < ?').bind(now - 7 * 86_400_000).all<{ id: string; r2key: string }>();
    for (const f of old.results) {
      await files(env).delete(f.r2key);
      await env.DB.prepare('DELETE FROM garmin_files WHERE id = ?').bind(f.id).run();
    }
  },
};

async function route(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const on = features(env);

  // The computer companion calls these from a browser.
  if (req.method === 'OPTIONS' && (path === '/v1/status' || path === '/v1/drop')) return new Response(null, { headers: CORS });
  // Open endpoints: no signature needed.
  if (path === '/v1/status' && req.method === 'GET') return withCors(json({ ok: true, features: on }));
  if (path === '/v1/drop' && req.method === 'POST') return withCors(await dropPut(req, env));
  if (path.startsWith('/v1/drop/') && req.method === 'GET') return dropTake(env, path.slice(9));
  if (path.startsWith('/v1/shops/') && req.method === 'GET') return shopInfo(env, path.slice(10));
  if (path === '/v1/revenuecat' && req.method === 'POST') return revenueCatWebhook(req, env);
  if ((path === '/v1/garmin/callback' || path === '/garmin/callback') && req.method === 'GET') return garminCallback(url, env);
  if (path === '/v1/garmin/push' && req.method === 'POST') return garminPush(req, env, ctx);
  if (path.startsWith('/v1/admin/')) return admin(req, env, path.slice(10));
  // Accounts: signing in proves who you are; nothing here can read a backup.
  if (path === '/v1/account/email' && req.method === 'POST') return emailStart(req, env);
  if (path === '/v1/account/open' && req.method === 'POST') return accountOpen(req, env);
  if (path.startsWith('/v1/link/') && req.method === 'GET') return linkTake(env, path.slice(9));

  // Everything else is signed by the diver's phone.
  const auth = await authenticate(req, Date.now(), async (sig) => {
    const r = await env.DB.prepare('INSERT OR IGNORE INTO seen_sigs (sig, at) VALUES (?, ?)').bind(sig, Date.now()).run();
    return r.meta.changes === 0;
  });
  if (typeof auth === 'string') return fail(401, auth);

  if (path === '/v1/me' && req.method === 'GET') {
    const grant = await env.DB.prepare('SELECT kind, expires FROM grants WHERE owner = ?').bind(auth.key).first<{ kind: string; expires: number | null }>();
    return json({ pro: await isPro(env, auth.key), grant: grant && (grant.expires === null || grant.expires > Date.now()) ? grant.kind : undefined, features: on });
  }
  if (path === '/v1/buddy/inbox' && req.method === 'GET') return on.buddy ? buddyInbox(env, auth) : fail(404, 'off');
  if (path === '/v1/buddy/ack' && req.method === 'POST') return on.buddy ? buddyAck(env, auth) : fail(404, 'off');
  if (path === '/v1/forget' && req.method === 'POST') return forget(env, auth);
  if (path === '/v1/account/save' && req.method === 'POST') return accountSave(env, auth);
  if (path === '/v1/account/delete' && req.method === 'POST') return accountDelete(env, auth);
  if (path === '/v1/link' && req.method === 'POST') return linkPut(env, auth);
  if (path === '/v1/huawei/verify' && req.method === 'POST') return on.huawei ? huaweiVerify(env, auth) : fail(404, 'off');

  // Pro only from here.
  if (!(await isPro(env, auth.key))) return fail(402, 'pro required');
  switch (`${req.method} ${path}`) {
    case 'POST /v1/records': return on.backup ? pushRecords(env, auth) : fail(404, 'off');
    case 'GET /v1/records': return on.backup ? pullRecords(env, auth, url) : fail(404, 'off');
    case 'POST /v1/buddy/send': return on.buddy ? buddySend(env, auth) : fail(404, 'off');
    case 'POST /v1/fish': return on.fish ? fishId(env, auth) : fail(404, 'off');
    case 'POST /v1/voice': return on.voice ? voiceToText(env, auth) : fail(404, 'off');
    case 'POST /v1/garmin/connect': return on.garmin ? garminConnect(env, auth, url) : fail(404, 'off');
    case 'GET /v1/garmin/files': return on.garmin ? garminFiles(env, auth) : fail(404, 'off');
    case 'POST /v1/garmin/disconnect': return on.garmin ? garminDisconnect(env, auth) : fail(404, 'off');
  }
  if (req.method === 'GET' && path.startsWith('/v1/garmin/file/')) return on.garmin ? garminFile(env, auth, path.slice(16)) : fail(404, 'off');
  return fail(404, 'not found');
}

// ---------- Computer companion drops ----------

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type' };
function withCors(r: Response) {
  for (const [k, v] of Object.entries(CORS)) r.headers.set(k, v);
  return r;
}

/** Holds an encrypted dive pack for up to an hour, until the phone scans the QR code and collects it. */
async function dropPut(req: Request, env: Env) {
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_FILE) return fail(413, 'too many dives at once');
  if (!body.byteLength) return fail(400, 'empty');
  const id = newId();
  await files(env).put(`drops/${id}`, body);
  await env.DB.prepare('INSERT INTO drops (id, created) VALUES (?, ?)').bind(id, Date.now()).run();
  return json({ id, expires: Date.now() + 3_600_000 });
}

async function dropTake(env: Env, id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) return fail(400, 'bad id');
  const row = await env.DB.prepare('SELECT created FROM drops WHERE id = ?').bind(id).first<{ created: number }>();
  if (!row || Date.now() - row.created > 3_600_000) return fail(404, 'gone');
  const data = await files(env).get(`drops/${id}`);
  if (!data) return fail(404, 'gone');
  await files(env).delete(`drops/${id}`);
  await env.DB.prepare('DELETE FROM drops WHERE id = ?').bind(id).run();
  return new Response(data, { headers: { 'content-type': 'application/octet-stream' } });
}

// ---------- Pro ----------

/**
 * Pro is on when RevenueCat says so (App Store and Google Play, including Pro
 * for life granted in the RevenueCat dashboard), or when there's a grant here
 * (Pro for life from the admin endpoint, and Huawei subscriptions).
 */
export async function isPro(env: Env, key: string): Promise<boolean> {
  const now = Date.now();
  const grant = await env.DB.prepare('SELECT expires FROM grants WHERE owner = ?').bind(key).first<{ expires: number | null }>();
  if (grant && (grant.expires === null || grant.expires > now)) return true;
  const cached = await env.DB.prepare('SELECT pro, checked FROM pro_cache WHERE owner = ?').bind(key).first<{ pro: number; checked: number }>();
  if (cached && now - cached.checked < (cached.pro ? 3_600_000 : 300_000)) return cached.pro === 1;
  if (!env.REVENUECAT_SECRET) return false;
  const r = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(key)}`, {
    headers: { authorization: `Bearer ${env.REVENUECAT_SECRET}` },
  });
  if (!r.ok) return cached?.pro === 1;
  const data = (await r.json()) as { subscriber?: { entitlements?: Record<string, { expires_date: string | null }> } };
  const ent = data.subscriber?.entitlements?.pro;
  const pro = !!ent && (ent.expires_date === null || Date.parse(ent.expires_date) > now);
  await env.DB.prepare('INSERT OR REPLACE INTO pro_cache (owner, pro, checked) VALUES (?, ?, ?)').bind(key, pro ? 1 : 0, now).run();
  return pro;
}

/** RevenueCat tells us when a subscription changes, so the cache doesn't lag. */
async function revenueCatWebhook(req: Request, env: Env) {
  if (!env.REVENUECAT_WEBHOOK_AUTH || req.headers.get('authorization') !== env.REVENUECAT_WEBHOOK_AUTH) return fail(401, 'no');
  const body = (await req.json()) as { event?: { app_user_id?: string; aliases?: string[] } };
  const ids = [body.event?.app_user_id, ...(body.event?.aliases ?? [])].filter(isKey);
  for (const id of ids) await env.DB.prepare('DELETE FROM pro_cache WHERE owner = ?').bind(id).run();
  return json({ ok: true });
}

// ---------- Admin (Blaise only, with ADMIN_TOKEN) ----------

async function admin(req: Request, env: Env, what: string) {
  if (!env.ADMIN_TOKEN || req.headers.get('authorization') !== `Bearer ${env.ADMIN_TOKEN}`) return fail(401, 'no');
  const now = Date.now();
  if (what === 'grants' && req.method === 'GET') {
    return json((await env.DB.prepare('SELECT * FROM grants ORDER BY created DESC').all()).results);
  }
  if (what === 'grants' && req.method === 'POST') {
    const b = (await req.json()) as { key: string; kind?: string; days?: number; note?: string };
    if (!isKey(b.key)) return fail(400, 'key must be the 64-character Pro ID');
    const expires = b.days ? now + b.days * 86_400_000 : null;
    await env.DB.prepare('INSERT OR REPLACE INTO grants (owner, kind, expires, note, created) VALUES (?, ?, ?, ?, ?)')
      .bind(b.key, b.kind ?? (expires ? 'gift' : 'life'), expires, b.note ?? null, now).run();
    return json({ ok: true, expires });
  }
  if (what.startsWith('grants/') && req.method === 'DELETE') {
    await env.DB.prepare('DELETE FROM grants WHERE owner = ?').bind(what.slice(7)).run();
    return json({ ok: true });
  }
  if (what === 'shops' && req.method === 'GET') {
    return json((await env.DB.prepare('SELECT * FROM shops ORDER BY name').all()).results);
  }
  if (what === 'shops' && req.method === 'POST') {
    const b = (await req.json()) as { key: string; name: string; place?: string; country?: string; verified?: boolean };
    if (!isKey(b.key) || !b.name) return fail(400, 'needs key and name');
    await env.DB.prepare('INSERT OR REPLACE INTO shops (key, name, place, country, verified, created) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(b.key, b.name, b.place ?? null, b.country ?? null, b.verified === false ? 0 : 1, now).run();
    return json({ ok: true });
  }
  return fail(404, 'not found');
}

// ---------- Backup and sync ----------

interface PushRecord { kind: string; id: string; blob?: string; deleted?: boolean }
const KINDS = new Set(['dive', 'gear', 'kit', 'pack', 'kv', 'file']);

/** Saves encrypted records. The server only ever sees ciphertext. */
async function pushRecords(env: Env, { key, body }: Authed) {
  if (body.length > 4_000_000) return fail(413, 'too big; send fewer at a time');
  const { records } = parse<{ records: PushRecord[] }>(body);
  if (!Array.isArray(records) || records.length > 500) return fail(400, 'up to 500 records at a time');
  const now = Date.now();
  const stmts = [];
  for (const r of records) {
    if (!KINDS.has(r.kind) || typeof r.id !== 'string' || r.id.length > 80) return fail(400, 'bad record');
    stmts.push(env.DB.prepare('INSERT OR REPLACE INTO records (owner, kind, id, updated, deleted, blob) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(key, r.kind, r.id, now, r.deleted ? 1 : 0, r.deleted ? null : r.blob ?? null));
  }
  if (stmts.length) await env.DB.batch(stmts);
  return json({ ok: true, cursor: now });
}

/** Records changed since the cursor, oldest first, a page at a time. */
async function pullRecords(env: Env, { key }: Authed, url: URL) {
  const since = Number(url.searchParams.get('since') ?? 0) || 0;
  const rows = await env.DB.prepare('SELECT kind, id, updated, deleted, blob FROM records WHERE owner = ? AND updated > ? ORDER BY updated LIMIT 300')
    .bind(key, since).all<{ kind: string; id: string; updated: number; deleted: number; blob: string | null }>();
  const list = rows.results;
  return json({ records: list.map((r) => ({ kind: r.kind, id: r.id, deleted: r.deleted === 1, blob: r.blob ?? undefined })), cursor: list.length ? list[list.length - 1].updated : since, more: list.length === 300 });
}

/** Delete all my data: everything the server holds for this key, except a Pro purchase. */
async function forget(env: Env, auth: Authed) {
  await garminDisconnect(env, auth);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM records WHERE owner = ?').bind(auth.key),
    env.DB.prepare('DELETE FROM buddy_inbox WHERE recipient = ? OR sender = ?').bind(auth.key, auth.key),
    env.DB.prepare('DELETE FROM pro_cache WHERE owner = ?').bind(auth.key),
    env.DB.prepare('DELETE FROM accounts WHERE key = ?').bind(auth.key),
  ]);
  return json({ ok: true });
}

// ---------- Live buddy sync ----------

/** Sends a signed dive code (the same one the QR swap uses) to a buddy's key. */
async function buddySend(env: Env, { key, body }: Authed) {
  const b = parse<{ to: string; name?: string; payload: string }>(body);
  if (!isKey(b.to) || typeof b.payload !== 'string' || !b.payload.startsWith('LOGGED1:') || b.payload.length > 20_000) return fail(400, 'bad dive');
  const waiting = await env.DB.prepare('SELECT COUNT(*) AS n FROM buddy_inbox WHERE recipient = ?').bind(b.to).first<{ n: number }>();
  if ((waiting?.n ?? 0) > 200) return fail(429, 'buddy inbox full');
  await env.DB.prepare('INSERT INTO buddy_inbox (id, recipient, sender, sender_name, payload, created) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(newId(), b.to, key, (b.name ?? '').slice(0, 60), b.payload, Date.now()).run();
  return json({ ok: true });
}

async function buddyInbox(env: Env, { key }: Authed) {
  const rows = await env.DB.prepare('SELECT id, sender, sender_name AS name, payload, created FROM buddy_inbox WHERE recipient = ? ORDER BY created LIMIT 50').bind(key).all();
  return json({ dives: rows.results });
}

async function buddyAck(env: Env, { key, body }: Authed) {
  const { ids } = parse<{ ids: string[] }>(body);
  for (const id of (ids ?? []).slice(0, 50)) await env.DB.prepare('DELETE FROM buddy_inbox WHERE id = ? AND recipient = ?').bind(id, key).run();
  return json({ ok: true });
}

// ---------- Fish ID ----------

const FISH_SCHEMA = {
  type: 'object',
  properties: {
    species: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Common English name, as divers say it' },
          scientific: { type: 'string' },
          confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
        },
        required: ['name', 'scientific', 'confidence'],
        additionalProperties: false,
      },
    },
  },
  required: ['species'],
  additionalProperties: false,
} as const;

/** Names the marine life in one dive photo. The photo is not stored. */
async function fishId(env: Env, { body }: Authed) {
  const b = parse<{ image: string; mediaType?: string; region?: string }>(body);
  if (!b.image || b.image.length > 6_000_000) return fail(400, 'photo missing or too big');
  const mediaType = b.mediaType === 'image/png' ? 'image/png' : 'image/jpeg';
  const client = new Anthropic({ apiKey: (env.ANTHROPIC_API_KEY ?? '').trim() });
  const msg = await client.messages.create({
    model: env.FISH_MODEL || 'claude-opus-5-5',
    max_tokens: 2000,
    output_config: { format: { type: 'json_schema', schema: FISH_SCHEMA } },
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: mediaType, data: b.image } },
        {
          type: 'text',
          text: `This is a diver's underwater photo${b.region ? `, taken in or near ${b.region}` : ''}. List the fish and other marine life you can see, most prominent first, up to 6. Use names a diver's logbook would use. Only list what is actually visible; if nothing is identifiable, return an empty list.`,
        },
      ],
    }],
  } as Anthropic.MessageCreateParamsNonStreaming);
  if (msg.stop_reason === 'refusal') return json({ species: [] });
  const text = msg.content.find((c) => c.type === 'text');
  try {
    return json(JSON.parse(text && text.type === 'text' ? text.text : '{"species":[]}'));
  } catch {
    return json({ species: [] });
  }
}

// ---------- Voice notes to text ----------

/** Turns a voice note into text with Cloudflare's speech model. The audio is not stored. */
async function voiceToText(env: Env, { body }: Authed) {
  if (body.length > 25_000_000) return fail(413, 'voice note too long');
  const { audio } = parse<{ audio: string }>(body);
  if (!audio) return fail(400, 'no audio');
  const out = (await env.AI.run('@cf/openai/whisper-large-v3-turbo' as keyof AiModels, { audio } as never)) as { text?: string };
  return json({ text: (out.text ?? '').trim() });
}

// ---------- Garmin ----------
// Garmin Connect Developer Program (Activity API, OAuth 2.0 with PKCE).
// Check the endpoints against Garmin's documentation once the program approves Logged.

/** Must match the redirect URL registered in Garmin's developer portal exactly. */
const GARMIN_CALLBACK = '/garmin/callback';
const GARMIN_AUTH = 'https://connect.garmin.com/oauth2Confirm';
const GARMIN_TOKEN = 'https://diauth.garmin.com/di-oauth2-service/oauth/token';
const GARMIN_USER = 'https://apis.garmin.com/wellness-api/rest/user/id';
const GARMIN_REG = 'https://apis.garmin.com/wellness-api/rest/user/registration';

const pkce = (verifier: string) => btoa(String.fromCharCode(...sha256(new TextEncoder().encode(verifier)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Starts linking: returns the Garmin page to open in the browser. */
async function garminConnect(env: Env, { key }: Authed, url: URL) {
  const state = newId();
  const verifier = bytesToHex(randomBytes(32));
  await env.DB.prepare('INSERT INTO garmin_pending (state, owner, verifier, created) VALUES (?, ?, ?, ?)').bind(state, key, verifier, Date.now()).run();
  const q = new URLSearchParams({
    client_id: env.GARMIN_CLIENT_ID!, response_type: 'code', state,
    code_challenge: pkce(verifier), code_challenge_method: 'S256',
    redirect_uri: `${url.origin}${GARMIN_CALLBACK}`,
  });
  return json({ url: `${GARMIN_AUTH}?${q}` });
}

async function garminCallback(url: URL, env: Env) {
  const state = url.searchParams.get('state') ?? '';
  const code = url.searchParams.get('code') ?? '';
  const pending = await env.DB.prepare('SELECT owner, verifier FROM garmin_pending WHERE state = ?').bind(state).first<{ owner: string; verifier: string }>();
  if (!pending || !code) return Response.redirect('logged://garmin?result=failed', 302);
  await env.DB.prepare('DELETE FROM garmin_pending WHERE state = ?').bind(state).run();
  const tok = await fetch(GARMIN_TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: env.GARMIN_CLIENT_ID!, client_secret: env.GARMIN_CLIENT_SECRET!,
      code, code_verifier: pending.verifier, redirect_uri: `${url.origin}${GARMIN_CALLBACK}`,
    }),
  });
  if (!tok.ok) return Response.redirect('logged://garmin?result=failed', 302);
  const t = (await tok.json()) as { access_token: string; refresh_token?: string; expires_in?: number };
  const who = await fetch(GARMIN_USER, { headers: { authorization: `Bearer ${t.access_token}` } });
  const { userId } = (await who.json()) as { userId: string };
  await env.DB.prepare('INSERT OR REPLACE INTO garmin_links (garmin_user, owner, access_token, refresh_token, expires) VALUES (?, ?, ?, ?, ?)')
    .bind(userId, pending.owner, t.access_token, t.refresh_token ?? null, t.expires_in ? Date.now() + t.expires_in * 1000 : null).run();
  return Response.redirect('logged://garmin?result=linked', 302);
}

async function garminToken(env: Env, link: { garmin_user: string; access_token: string; refresh_token: string | null; expires: number | null }) {
  if (!link.expires || link.expires > Date.now() + 60_000 || !link.refresh_token) return link.access_token;
  const r = await fetch(GARMIN_TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', client_id: env.GARMIN_CLIENT_ID!, client_secret: env.GARMIN_CLIENT_SECRET!, refresh_token: link.refresh_token }),
  });
  if (!r.ok) return link.access_token;
  const t = (await r.json()) as { access_token: string; refresh_token?: string; expires_in?: number };
  await env.DB.prepare('UPDATE garmin_links SET access_token = ?, refresh_token = ?, expires = ? WHERE garmin_user = ?')
    .bind(t.access_token, t.refresh_token ?? link.refresh_token, t.expires_in ? Date.now() + t.expires_in * 1000 : null, link.garmin_user).run();
  return t.access_token;
}

/** True only for https URLs on Garmin's own hosts (pushed files come from apis.garmin.com). */
function isGarminUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === 'https:' && (url.hostname === 'garmin.com' || url.hostname.endsWith('.garmin.com')) && !url.username && !url.password && (url.port === '' || url.port === '443');
  } catch { return false; }
}

/** Garmin pushes new activity files here. We fetch each FIT file and hold it until the app picks it up. */
async function garminPush(req: Request, env: Env, ctx: ExecutionContext) {
  const body = (await req.json()) as { activityFiles?: { userId: string; summaryId?: string; fileType?: string; activityName?: string; callbackURL: string }[] };
  const work = async () => {
    for (const f of body.activityFiles ?? []) {
      if ((f.fileType ?? 'FIT').toUpperCase() !== 'FIT') continue;
      // This endpoint is open to anyone, so only ever send a user's Garmin token back to Garmin itself.
      if (!isGarminUrl(f.callbackURL)) continue;
      const link = await env.DB.prepare('SELECT * FROM garmin_links WHERE garmin_user = ?').bind(f.userId)
        .first<{ garmin_user: string; owner: string; access_token: string; refresh_token: string | null; expires: number | null }>();
      if (!link) continue;
      const token = await garminToken(env, link);
      const r = await fetch(f.callbackURL, { headers: { authorization: `Bearer ${token}` } });
      if (!r.ok) continue;
      const id = newId();
      const r2key = `garmin/${link.owner}/${id}.fit`;
      const buf = await r.arrayBuffer();
      if (buf.byteLength > MAX_FILE) continue;
      await files(env).put(r2key, buf);
      await env.DB.prepare('INSERT INTO garmin_files (id, owner, name, r2key, created) VALUES (?, ?, ?, ?, ?)')
        .bind(id, link.owner, f.activityName ?? f.summaryId ?? 'Garmin dive', r2key, Date.now()).run();
    }
  };
  ctx.waitUntil(work());
  return json({ ok: true });
}

async function garminFiles(env: Env, { key }: Authed) {
  const linked = await env.DB.prepare('SELECT 1 FROM garmin_links WHERE owner = ?').bind(key).first();
  const rows = await env.DB.prepare('SELECT id, name, created FROM garmin_files WHERE owner = ? AND fetched = 0 ORDER BY created').bind(key).all();
  return json({ linked: !!linked, files: rows.results });
}

async function garminFile(env: Env, { key }: Authed, id: string) {
  const row = await env.DB.prepare('SELECT r2key FROM garmin_files WHERE id = ? AND owner = ?').bind(id, key).first<{ r2key: string }>();
  if (!row) return fail(404, 'not found');
  const data = await files(env).get(row.r2key);
  if (!data) return fail(404, 'gone');
  await env.DB.prepare('UPDATE garmin_files SET fetched = 1 WHERE id = ?').bind(id).run();
  return new Response(data, { headers: { 'content-type': 'application/octet-stream' } });
}

async function garminDisconnect(env: Env, { key }: Authed) {
  const links = await env.DB.prepare('SELECT * FROM garmin_links WHERE owner = ?').bind(key)
    .all<{ garmin_user: string; access_token: string; refresh_token: string | null; expires: number | null }>();
  for (const l of links.results) {
    const token = await garminToken(env, l);
    await fetch(GARMIN_REG, { method: 'DELETE', headers: { authorization: `Bearer ${token}` } }).catch(() => {});
  }
  const held = await env.DB.prepare("SELECT r2key FROM garmin_files WHERE owner = ?").bind(key).all<{ r2key: string }>();
  for (const f of held.results) await files(env).delete(f.r2key);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM garmin_links WHERE owner = ?').bind(key),
    env.DB.prepare('DELETE FROM garmin_files WHERE owner = ?').bind(key),
  ]);
  return json({ ok: true });
}

// ---------- Dive shop stamps ----------

/** Whether a shop's key belongs to a dive centre Blaise has verified. */
async function shopInfo(env: Env, key: string) {
  if (!isKey(key)) return fail(400, 'bad key');
  const shop = await env.DB.prepare('SELECT name, place, country, verified FROM shops WHERE key = ?').bind(key).first<{ name: string; place: string | null; country: string | null; verified: number }>();
  return json(shop ? { known: true, ...shop, verified: shop.verified === 1 } : { known: false });
}

// ---------- Huawei subscriptions ----------

async function huaweiToken(env: Env): Promise<string> {
  const r = await fetch('https://oauth-login.cloud.huawei.com/oauth2/v3/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: env.HUAWEI_CLIENT_ID!, client_secret: env.HUAWEI_CLIENT_SECRET! }),
  });
  return ((await r.json()) as { access_token: string }).access_token;
}

/** Checks a Huawei subscription with Huawei and turns Pro on until it ends. */
async function huaweiVerify(env: Env, { key, body }: Authed) {
  const b = parse<{ subscriptionId: string; purchaseToken: string }>(body);
  if (!b.subscriptionId || !b.purchaseToken) return fail(400, 'missing purchase');
  const token = await huaweiToken(env);
  const r = await fetch(`${env.HUAWEI_SUBSCR_URL}/sub/applications/v2/purchases/get`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Basic ${btoa(`APPAT:${token}`)}` },
    body: JSON.stringify({ subscriptionId: b.subscriptionId, purchaseToken: b.purchaseToken }),
  });
  const res = (await r.json()) as { responseCode: string; inappPurchaseData?: string };
  if (res.responseCode !== '0' || !res.inappPurchaseData) return json({ pro: false });
  const data = JSON.parse(res.inappPurchaseData) as { subIsvalid?: boolean; expirationDate?: number };
  if (!data.subIsvalid || !data.expirationDate) return json({ pro: false });
  const existing = await env.DB.prepare('SELECT kind FROM grants WHERE owner = ?').bind(key).first<{ kind: string }>();
  if (existing?.kind !== 'life') {
    await env.DB.prepare('INSERT OR REPLACE INTO grants (owner, kind, expires, note, created) VALUES (?, ?, ?, ?, ?)')
      .bind(key, 'huawei', data.expirationDate, b.subscriptionId, Date.now()).run();
  }
  return json({ pro: true, expires: data.expirationDate });
}

export { b64 };
