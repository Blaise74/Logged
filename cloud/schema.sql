-- Logged cloud database (Cloudflare D1). Safe to run again.

-- Encrypted backup records. The server can't read blob: it's encrypted on the phone.
CREATE TABLE IF NOT EXISTS records (
  owner TEXT NOT NULL,          -- the diver's public key (hex)
  kind TEXT NOT NULL,           -- dive, gear, kit, pack, kv
  id TEXT NOT NULL,
  updated INTEGER NOT NULL,     -- server time in ms, used as the sync cursor
  deleted INTEGER NOT NULL DEFAULT 0,
  blob TEXT,                    -- base64 ciphertext
  PRIMARY KEY (owner, kind, id)
);
CREATE INDEX IF NOT EXISTS records_since ON records (owner, updated);

-- Dives a buddy sent you over the internet: the same signed codes as the QR swap.
CREATE TABLE IF NOT EXISTS buddy_inbox (
  id TEXT PRIMARY KEY,
  recipient TEXT NOT NULL,
  sender TEXT NOT NULL,
  sender_name TEXT,
  payload TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS buddy_inbox_to ON buddy_inbox (recipient, created);

-- Pro granted outside the app stores: Pro for life from Blaise, and Huawei subscriptions.
CREATE TABLE IF NOT EXISTS grants (
  owner TEXT PRIMARY KEY,
  kind TEXT NOT NULL,           -- life, huawei, gift
  expires INTEGER,              -- ms, NULL = never
  note TEXT,
  created INTEGER NOT NULL
);

-- Short cache of RevenueCat answers, so every request doesn't ask RevenueCat.
CREATE TABLE IF NOT EXISTS pro_cache (
  owner TEXT PRIMARY KEY,
  pro INTEGER NOT NULL,
  checked INTEGER NOT NULL
);

-- Dive shops whose stamps count as verified. Added by Blaise with the admin token.
CREATE TABLE IF NOT EXISTS shops (
  key TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  place TEXT,
  country TEXT,
  verified INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL
);

-- Garmin: which Garmin user is which diver, and FIT files waiting to be picked up.
CREATE TABLE IF NOT EXISTS garmin_links (
  garmin_user TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  expires INTEGER
);
CREATE INDEX IF NOT EXISTS garmin_owner ON garmin_links (owner);
CREATE TABLE IF NOT EXISTS garmin_pending (
  state TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  verifier TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS garmin_files (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  name TEXT,
  r2key TEXT NOT NULL,
  created INTEGER NOT NULL,
  fetched INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS garmin_files_owner ON garmin_files (owner, fetched);

-- Stops a signed request being replayed.
CREATE TABLE IF NOT EXISTS seen_sigs (
  sig TEXT PRIMARY KEY,
  at INTEGER NOT NULL
);

-- Dives sent from the computer companion (logged…/sync) to a phone. Encrypted in the browser; the key is only in the QR code.
CREATE TABLE IF NOT EXISTS drops (
  id TEXT PRIMARY KEY,
  created INTEGER NOT NULL
);

-- Small files: computer drops and Garmin FIT files (kept in the database, no paid storage needed).
CREATE TABLE IF NOT EXISTS blobs (
  key TEXT PRIMARY KEY,
  data BLOB NOT NULL,
  created INTEGER NOT NULL
);

-- Accounts (sign in with Apple, Google or an emailed code). The vault is this
-- diver's phone key locked with their backup password on the phone; the server
-- can't open it. `key` is the public half, so a phone can tell if it's already linked.
CREATE TABLE IF NOT EXISTS accounts (
  account TEXT PRIMARY KEY,
  label TEXT,
  key TEXT NOT NULL,
  vault TEXT NOT NULL,
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS accounts_key ON accounts (key);

-- One-time codes for email sign-in, stored hashed.
CREATE TABLE IF NOT EXISTS email_codes (
  email TEXT PRIMARY KEY,
  hash TEXT NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 1,
  created INTEGER NOT NULL
);

-- Short-lived proof that a phone just signed in to an account (15 minutes).
CREATE TABLE IF NOT EXISTS account_tickets (
  hash TEXT PRIMARY KEY,
  account TEXT NOT NULL,
  label TEXT,
  created INTEGER NOT NULL
);

-- "Link a phone": the old phone leaves its key here, encrypted to the new
-- phone's one-time QR key, for up to 10 minutes.
CREATE TABLE IF NOT EXISTS link_drops (
  id TEXT PRIMARY KEY,
  sender TEXT NOT NULL,
  box TEXT NOT NULL,
  created INTEGER NOT NULL
);
