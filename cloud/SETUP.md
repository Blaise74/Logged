# Switching on Logged Pro

All Pro features are built. Each sign-up below switches more of them on. In most cases you sign up, then paste one key into one command.

| Order | Sign-up | What it switches on | Cost to you |
|---|---|---|---|
| 1 | **Cloudflare** | Backup and sync, live buddy sync, voice notes to text, dive shop stamps, Pro for life for anyone (Huawei too) | Free to start. Workers Paid ($5 a month) once Logged grows |
| 2 | **App Store Paid Apps agreement and RevenueCat** | Selling Pro on iPhone (and Google Play once that account exists) | Apple takes 15% (Small Business Program) or 30%. RevenueCat is free up to $2,500 a month in sales, then 1% |
| 3 | **Anthropic API key** | Fish ID | Pay per photo, a few US cents at most. Set a monthly limit in the Anthropic console |
| 4 | **Garmin Connect Developer Program** | One-tap Garmin sync | Free, but Garmin must approve Logged. Apply early, approval can take weeks or months |
| 5 | **Huawei AppGallery Connect** | Selling Pro on Huawei phones | Huawei takes its store fee |

## 1. Cloudflare (do this first)

1. Make a free account at https://dash.cloudflare.com/sign-up.
2. In Terminal:

```bash
cd ~/Documents/Logged && bash cloud/setup.sh
```

The script logs you in through the browser, makes the database and storage, puts Logged cloud online, and writes its address into `app.json`. Your admin password is saved in `cloud/.admin-token`. Keep it private.

To check it end to end afterwards (it makes two test IDs and deletes their backup at the end):

```bash
cd ~/Documents/Logged/cloud && LOGGED_CLOUD=$(node -p 'require("../app.json").expo.extra.cloud.url') ADMIN_TOKEN=$(cat .admin-token) npm run test:e2e
```

## Giving someone Pro for life

Ask them for the **Pro ID** at the bottom of the Logged Pro page on their phone. Then:

```bash
cd ~/Documents/Logged && node tools/grant-pro.mjs <Pro ID> "Roxy"
```

- For a set time instead: `node tools/grant-pro.mjs <Pro ID> 365 "Dive club prize"`
- See everyone: `node tools/grant-pro.mjs list`
- Take it away: `node tools/grant-pro.mjs remove <Pro ID>`

This is allowed by Apple and Google, because Pro is switched on by the server, not by a code typed into the app. Once Pro is on sale you can also give App Store offer codes, or grant a "promotional entitlement" in the RevenueCat dashboard (the Pro ID is the RevenueCat customer ID).

## 2. Selling Pro (App Store, Google Play)

1. App Store Connect › Business: accept the Paid Apps agreement and add your bank and tax details.
2. App Store Connect › Logged › Subscriptions: make a group "Logged Pro" with `logged_pro_monthly` ($2.99) and `logged_pro_yearly` ($24.99, with a free trial). Optional: an in-app purchase `logged_pro_lifetime` (non-consumable, for example $69.99).
3. Make a RevenueCat account (https://app.revenuecat.com), add the iOS app, make an entitlement called `pro`, attach the products, and put them in the default offering.
4. Paste the RevenueCat **public** Apple key into `app.json` under `expo.extra.revenuecat.ios`.
5. So the server knows who has Pro, in Terminal:

```bash
cd ~/Documents/Logged/cloud && npx wrangler secret put REVENUECAT_SECRET
```

and paste the RevenueCat **secret** API key (Project settings › API keys). Then in RevenueCat › Integrations › Webhooks, add `<your cloud address>/v1/revenuecat` and set an authorization header; save the same text with `npx wrangler secret put REVENUECAT_WEBHOOK_AUTH`.

Google Play works the same way once the Play account exists: `expo.extra.revenuecat.android`.

## 3. Fish ID

1. Make an account at https://console.anthropic.com and add a payment method and a monthly limit.
2. Make an API key, then:

```bash
cd ~/Documents/Logged/cloud && npx wrangler secret put ANTHROPIC_API_KEY
```

3. In `cloud/wrangler.toml` set `FEATURE_FISH = "1"`, then `npx wrangler deploy`.

`FISH_MODEL` picks the model. The default is the most accurate; `claude-haiku-5-5` costs about a fifth as much per photo.

## 4. Garmin

1. Apply at https://developer.garmin.com/gc-developer-program/ for the Activity API. Say Logged is a dive logbook that imports the diver's own dive FIT files.
2. Once approved, set these in the Garmin developer portal:
   - Redirect address: `<your cloud address>/v1/garmin/callback`
   - Activity files push address: `<your cloud address>/v1/garmin/push`
3. Then:

```bash
cd ~/Documents/Logged/cloud && npx wrangler secret put GARMIN_CLIENT_ID && npx wrangler secret put GARMIN_CLIENT_SECRET
```

4. Set `FEATURE_GARMIN = "1"` in `wrangler.toml` and `npx wrangler deploy`. Test with Garmin's evaluation environment first. The Garmin addresses in `src/index.ts` follow Garmin's published OAuth 2.0 PKCE guide; check them against the documents Garmin gives you on approval.

## 5. Huawei

1. In AppGallery Connect, turn on In-App Purchases for Logged and make subscriptions `logged_pro_monthly` and `logged_pro_yearly`.
2. Add `@hmscore/react-native-hms-iap` and `agconnect-services.json` to the Huawei build, and set `expo.extra.huawei.enabled` to `true` in that build only.
3. Then:

```bash
cd ~/Documents/Logged/cloud && npx wrangler secret put HUAWEI_CLIENT_ID && npx wrangler secret put HUAWEI_CLIENT_SECRET
```

4. Set `FEATURE_HUAWEI = "1"` (and `HUAWEI_SUBSCR_URL` for your app's data region) and `npx wrangler deploy`.

## 6. Signing in (Apple, Google, email)

Signing in only proves who someone is. The account keeps their phone key locked with their backup password on the phone, so Logged cloud still can't read anyone's backup. It's switched on with `FEATURE_ACCOUNT = "1"` in `wrangler.toml`, and the new tables come from `schema.sql`:

```bash
cd ~/Developer/Logged/cloud && npx wrangler d1 execute logged --remote --file=schema.sql && npx wrangler deploy
```

**Apple** (iPhone): nothing else to do. The build turns on Sign in with Apple for `app.logged.divelog`. If Xcode complains, tick **Sign In with Apple** under developer.apple.com › Identifiers › app.logged.divelog.

**Google** (iPhone and Android, also works on Huawei through the browser):
1. console.cloud.google.com › new project "Logged" › Google Auth Platform › set up the consent screen (External, app name Logged).
2. Clients › Create client three times: **iOS** (bundle ID `app.logged.divelog`), **Android** (package `app.logged.divelog` plus the SHA-1 of each signing key: the test key from `cd android && ./gradlew signingReport`, and later Play's app signing key), and **Web application**.
3. Put the three client IDs in `app.json` under `expo.extra.google` (`iosClientId`, `androidClientId`, `webClientId`). Add the reversed iOS client ID (`com.googleusercontent.apps.…`) and `app.logged.divelog` to `expo.scheme`, so `"scheme": ["logged", "app.logged.divelog", "com.googleusercontent.apps.…"]`.
4. Put all three IDs, comma-separated, in `GOOGLE_CLIENT_IDS` in `wrangler.toml` and deploy. The Google button shows once both are in.

**Email codes**: needs a domain you own on Cloudflare Email Service.
1. Cloudflare dashboard › Email › Email Service › onboard a sending domain (e.g. thefallguy.co.za) and add the DNS records it shows.
2. In `wrangler.toml` add
   ```toml
   [[send_email]]
   name = "EMAIL"
   ```
   and set `EMAIL_FROM = "logged@thefallguy.co.za"`. Deploy. The email button shows once the binding and address are there.

## Tester Pro (TestFlight only)

TestFlight builds have a hidden switch: Settings, tap the version line at the bottom 7 times. Every Pro screen unlocks on that phone. Before a build goes to App Store review:

```bash
cd ~/Documents/Logged && npm run tester:off
```

then build. After the review build, `npm run tester:on` again for TestFlight.

## Privacy and store answers

Once any online Pro feature is live, the App Store and Play privacy answers change. Backups are encrypted so we can't read them, but you'll declare "Purchases" (RevenueCat), and "Photos" and "Audio" for Fish ID and voice-to-text (sent for processing, not stored). The in-app privacy policy already describes all of this.
