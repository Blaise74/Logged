import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, randomBytes } from '@noble/hashes/utils.js';
import { isKey, type Authed } from './auth';

/**
 * Accounts, the easy way to get your logbook onto a new phone.
 *
 * Signing in (Apple, Google or a code sent by email) only proves who you are.
 * What the account keeps is a "vault": your phone's key, locked on the phone
 * with your backup password. The server never sees the password or the key,
 * so backups stay end-to-end encrypted.
 */

export interface AccountEnv {
  DB: D1Database;
  FEATURE_ACCOUNT?: string;
  /** Audiences Apple's identity token may be issued for (the iOS bundle id). */
  APPLE_AUDIENCES?: string;
  /** Comma-separated Google OAuth client ids (iOS, Android, web). Empty switches Google off. */
  GOOGLE_CLIENT_IDS?: string;
  /** Cloudflare Email Service binding, and the address codes come from. Missing switches email off. */
  EMAIL?: { send(m: { to: string; from: string | { email: string; name?: string }; subject: string; text: string; html?: string }): Promise<unknown> };
  EMAIL_FROM?: string;
}

export function accountFeatures(env: AccountEnv) {
  const on = env.FEATURE_ACCOUNT === '1';
  return {
    account: on,
    google: on && !!(env.GOOGLE_CLIENT_IDS ?? '').trim(),
    email: on && !!env.EMAIL && !!env.EMAIL_FROM,
  };
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const fail = (status: number, error: string) => json({ error }, status);
const enc = new TextEncoder();
const hash = (s: string) => bytesToHex(sha256(enc.encode(s)));
const TICKET_MS = 15 * 60_000;
const CODE_MS = 15 * 60_000;
const LINK_MS = 10 * 60_000;
const MAX_VAULT = 2_000;

// ---------- ID tokens (Apple, Google) ----------

function b64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}

const jwksCache = new Map<string, { at: number; keys: (JsonWebKey & { kid?: string })[] }>();
async function jwks(url: string, kid: string) {
  let c = jwksCache.get(url);
  if (!c || Date.now() - c.at > 3_600_000 || !c.keys.some((k) => k.kid === kid)) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`jwks ${r.status}`);
    c = { at: Date.now(), keys: ((await r.json()) as { keys: (JsonWebKey & { kid?: string })[] }).keys };
    jwksCache.set(url, c);
  }
  return c.keys.find((k) => k.kid === kid);
}

export interface JwtRules { jwksUrl: string; issuers: string[]; audiences: string[]; now?: number }

/** Checks an RS256 ID token's signature, issuer, audience and expiry. Returns its claims, or null. */
export async function verifyIdToken(token: string, rules: JwtRules, keyFor = jwks): Promise<Record<string, unknown> | null> {
  try {
    const [h, p, s] = token.split('.');
    if (!h || !p || !s) return null;
    const header = JSON.parse(new TextDecoder().decode(b64url(h))) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || !header.kid) return null;
    const jwk = await keyFor(rules.jwksUrl, header.kid);
    if (!jwk) return null;
    const { kty, n, e } = jwk;
    const key = await crypto.subtle.importKey('jwk', { kty, n, e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    if (!(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), enc.encode(`${h}.${p}`)))) return null;
    const c = JSON.parse(new TextDecoder().decode(b64url(p))) as Record<string, unknown>;
    const now = (rules.now ?? Date.now()) / 1000;
    if (typeof c.exp !== 'number' || c.exp < now - 60) return null;
    if (typeof c.iss !== 'string' || !rules.issuers.includes(c.iss)) return null;
    const aud = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (!aud.some((a) => typeof a === 'string' && rules.audiences.includes(a))) return null;
    if (typeof c.sub !== 'string' || !c.sub) return null;
    return c;
  } catch {
    return null;
  }
}

const list = (s?: string) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export const normalEmail = (e: unknown) => (typeof e === 'string' ? e.trim().toLowerCase() : '');
export const validEmail = (e: string) => e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

type Proof = { apple?: string; google?: string; email?: string; code?: string };
type Who = { account: string; label: string };

/** Works out which account a sign-in proves, or why it doesn't. */
async function whoIs(env: AccountEnv, p: Proof): Promise<Who | string> {
  const f = accountFeatures(env);
  if (p.apple) {
    const c = await verifyIdToken(p.apple, { jwksUrl: 'https://appleid.apple.com/auth/keys', issuers: ['https://appleid.apple.com'], audiences: list(env.APPLE_AUDIENCES || 'app.logged.divelog') });
    if (!c) return 'apple sign-in failed';
    return { account: `apple:${c.sub}`, label: typeof c.email === 'string' ? c.email : 'Apple ID' };
  }
  if (p.google) {
    if (!f.google) return 'google off';
    const c = await verifyIdToken(p.google, { jwksUrl: 'https://www.googleapis.com/oauth2/v3/certs', issuers: ['https://accounts.google.com', 'accounts.google.com'], audiences: list(env.GOOGLE_CLIENT_IDS) });
    if (!c) return 'google sign-in failed';
    return { account: `google:${c.sub}`, label: typeof c.email === 'string' ? c.email : 'Google account' };
  }
  if (p.email !== undefined) {
    if (!f.email) return 'email off';
    const email = normalEmail(p.email);
    const code = typeof p.code === 'string' ? p.code.replace(/\D/g, '') : '';
    const row = await env.DB.prepare('SELECT hash, tries, created FROM email_codes WHERE email = ?').bind(email).first<{ hash: string; tries: number; created: number }>();
    if (!row || Date.now() - row.created > CODE_MS || row.tries >= 5) return 'code expired';
    if (code.length !== 6 || hash(`${email}|${code}`) !== row.hash) {
      await env.DB.prepare('UPDATE email_codes SET tries = tries + 1 WHERE email = ?').bind(email).run();
      return 'wrong code';
    }
    await env.DB.prepare('DELETE FROM email_codes WHERE email = ?').bind(email).run();
    return { account: `email:${email}`, label: email };
  }
  return 'no sign-in';
}

// ---------- Endpoints ----------

/** POST /v1/account/email {email}: sends a 6-digit code. At most one a minute and five an hour per address. */
export async function emailStart(req: Request, env: AccountEnv) {
  if (!accountFeatures(env).email) return fail(404, 'off');
  const b = (await req.json().catch(() => ({}))) as { email?: string };
  const email = normalEmail(b.email);
  if (!validEmail(email)) return fail(400, 'bad email');
  const now = Date.now();
  const prev = await env.DB.prepare('SELECT sent, created FROM email_codes WHERE email = ?').bind(email).first<{ sent: number; created: number }>();
  const recent = prev && now - prev.created < 3_600_000;
  if (recent && now - prev.created < 60_000) return fail(429, 'wait a minute');
  if (recent && prev.sent >= 5) return fail(429, 'too many codes');
  const n = new DataView(randomBytes(4).buffer).getUint32(0) % 1_000_000;
  const code = String(n).padStart(6, '0');
  await env.DB.prepare('INSERT OR REPLACE INTO email_codes (email, hash, tries, sent, created) VALUES (?, ?, 0, ?, ?)')
    .bind(email, hash(`${email}|${code}`), recent ? prev.sent + 1 : 1, now).run();
  await env.EMAIL!.send({
    to: email,
    from: { email: env.EMAIL_FROM!, name: 'Logged' },
    subject: `${code} is your Logged code`,
    text: `Your Logged sign-in code is ${code}\n\nIt works for 15 minutes. If you didn't ask for it, you can ignore this email.`,
    html: `<p>Your Logged sign-in code is</p><p style="font-size:28px;font-weight:700;letter-spacing:4px">${code}</p><p>It works for 15 minutes. If you didn’t ask for it, you can ignore this email.</p>`,
  });
  return json({ ok: true });
}

/**
 * POST /v1/account/open {apple | google | email+code}: proves who you are.
 * Returns whether the account exists, its phone key and locked vault (for a new
 * phone to unlock with the backup password), and a ticket for /v1/account/save.
 */
export async function accountOpen(req: Request, env: AccountEnv) {
  if (!accountFeatures(env).account) return fail(404, 'off');
  const who = await whoIs(env, (await req.json().catch(() => ({}))) as Proof);
  if (typeof who === 'string') return fail(who.endsWith('off') ? 404 : 403, who);
  const row = await env.DB.prepare('SELECT key, vault FROM accounts WHERE account = ?').bind(who.account).first<{ key: string; vault: string }>();
  const ticket = bytesToHex(randomBytes(32));
  await env.DB.prepare('INSERT INTO account_tickets (hash, account, label, created) VALUES (?, ?, ?, ?)').bind(hash(ticket), who.account, who.label, Date.now()).run();
  return json({ label: who.label, provider: who.account.split(':')[0], exists: !!row, key: row?.key, vault: row?.vault, ticket });
}

/**
 * POST /v1/account/save {ticket, vault, replace?} signed by the phone: keeps this
 * phone's locked key in the account. If the account already holds another
 * phone's key it's refused unless `replace` is set (the app asks first).
 */
export async function accountSave(env: AccountEnv, { key, body }: Authed) {
  if (!accountFeatures(env).account) return fail(404, 'off');
  const b = JSON.parse(new TextDecoder().decode(body)) as { ticket?: string; vault?: string; replace?: boolean };
  if (typeof b.ticket !== 'string' || typeof b.vault !== 'string' || b.vault.length > MAX_VAULT) return fail(400, 'bad request');
  const t = await env.DB.prepare('SELECT account, label, created FROM account_tickets WHERE hash = ?').bind(hash(b.ticket)).first<{ account: string; label: string | null; created: number }>();
  if (!t || Date.now() - t.created > TICKET_MS) return fail(403, 'sign in again');
  const row = await env.DB.prepare('SELECT key FROM accounts WHERE account = ?').bind(t.account).first<{ key: string }>();
  if (row && row.key !== key && !b.replace) return fail(409, 'linked to another phone key');
  const now = Date.now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO accounts (account, label, key, vault, created, updated) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(account) DO UPDATE SET label = excluded.label, key = excluded.key, vault = excluded.vault, updated = excluded.updated`)
      .bind(t.account, t.label, key, b.vault, now, now),
    env.DB.prepare('DELETE FROM account_tickets WHERE hash = ?').bind(hash(b.ticket)),
  ]);
  return json({ ok: true });
}

/** POST /v1/account/delete, signed: removes every account that holds this phone's key. */
export async function accountDelete(env: AccountEnv, { key }: Authed) {
  await env.DB.prepare('DELETE FROM accounts WHERE key = ?').bind(key).run();
  return json({ ok: true });
}

/** POST /v1/link {id, from, box}, signed by the old phone: leaves its key, encrypted to the new phone's QR key. */
export async function linkPut(env: AccountEnv, { key, body }: Authed) {
  const b = JSON.parse(new TextDecoder().decode(body)) as { id?: string; from?: string; box?: string };
  if (typeof b.id !== 'string' || !/^[0-9a-f]{32}$/.test(b.id) || !isKey(b.from) || typeof b.box !== 'string' || b.box.length > 1_000) return fail(400, 'bad link');
  const r = await env.DB.prepare('INSERT OR IGNORE INTO link_drops (id, sender, box, created) VALUES (?, ?, ?, ?)')
    .bind(b.id, key, JSON.stringify({ from: b.from, box: b.box }), Date.now()).run();
  if (r.meta.changes === 0) return fail(409, 'already used');
  return json({ ok: true });
}

/** GET /v1/link/<id>, open: the new phone collects the box once. 204 until it's there. */
export async function linkTake(env: AccountEnv, id: string) {
  if (!/^[0-9a-f]{32}$/.test(id)) return fail(400, 'bad link');
  const row = await env.DB.prepare('SELECT box, created FROM link_drops WHERE id = ?').bind(id).first<{ box: string; created: number }>();
  if (!row || Date.now() - row.created > LINK_MS) return new Response(null, { status: 204 });
  await env.DB.prepare('DELETE FROM link_drops WHERE id = ?').bind(id).run();
  return json(JSON.parse(row.box));
}

/** Hourly tidy-up. */
export function accountCleanup(env: AccountEnv, now: number) {
  return [
    env.DB.prepare('DELETE FROM email_codes WHERE created < ?').bind(now - 3_600_000),
    env.DB.prepare('DELETE FROM account_tickets WHERE created < ?').bind(now - TICKET_MS),
    env.DB.prepare('DELETE FROM link_drops WHERE created < ?').bind(now - LINK_MS),
  ];
}
