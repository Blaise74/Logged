#!/usr/bin/env bash
# Sets up Logged cloud on your Cloudflare account. Run once, from the Logged folder:
#   bash cloud/setup.sh
# It asks you to log in to Cloudflare in the browser the first time.
set -euo pipefail
cd "$(dirname "$0")"

echo "1/6  Installing tools"
npm install --silent

echo "2/6  Logging in to Cloudflare (a browser window opens)"
npx wrangler whoami >/dev/null 2>&1 || npx wrangler login

echo "3/6  Making the database and file storage"
if grep -q REPLACE_WITH_D1_ID wrangler.toml; then
  ID=$(npx wrangler d1 create logged 2>&1 | grep -oE '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}' | head -1)
  [ -n "$ID" ] || { echo "Couldn't make the database. If it already exists, put its id in wrangler.toml."; exit 1; }
  sed -i.bak "s/REPLACE_WITH_D1_ID/$ID/" wrangler.toml && rm wrangler.toml.bak
fi
npx wrangler r2 bucket create logged-files 2>/dev/null || true
npx wrangler d1 execute logged --remote --file=schema.sql

echo "4/6  Making your admin password (for Pro for life and dive shops)"
if [ ! -f .admin-token ]; then
  openssl rand -hex 24 > .admin-token
  npx wrangler secret put ADMIN_TOKEN < .admin-token
fi

echo "5/6  Putting Logged cloud online"
URL=$(npx wrangler deploy 2>&1 | tee /dev/stderr | grep -oE 'https://[a-z0-9.-]+\.workers\.dev' | head -1)
[ -n "$URL" ] || { echo "Deploy didn't print an address. Look above for the error."; exit 1; }

echo "6/6  Telling the app where Logged cloud is"
node -e '
const fs = require("fs"); const p = "../app.json"; const j = JSON.parse(fs.readFileSync(p, "utf8"));
j.expo.extra = { ...j.expo.extra, cloud: { ...(j.expo.extra.cloud || {}), url: process.argv[1] } };
fs.writeFileSync(p, JSON.stringify(j, null, 2) + "\n");' "$URL"

curl -s "$URL/v1/status"; echo
echo
echo "Done. Logged cloud is at $URL"
echo "Backup and sync, live buddy sync, voice notes to text and shop stamps are on."
echo "Your admin password is in cloud/.admin-token. Keep it private."
