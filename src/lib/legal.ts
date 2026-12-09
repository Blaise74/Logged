/**
 * The in-app legal pages. Plain text with "## " headings, rendered by
 * app/legal/[doc].tsx. Keep the hosted privacy policy in step with PRIVACY.
 */
export const OWNER = 'The Fall Guy Creative (Pty) Ltd';
export const APP = 'Logged';
export const UPDATED = '9 December 2026';
/** Filled in once the owner confirms a contact address. */
export const CONTACT = 'privacy@thefallguy.co.za'; // placeholder: confirm with the owner before store submission
const contact = CONTACT ? `email ${CONTACT}` : 'use the support link on Logged’s App Store or Google Play page';

/** Raise this when the terms, disclaimer or privacy policy change in a way people must agree to again. */
export const AGREEMENT_VERSION = 1;

export type LegalDoc = 'privacy' | 'terms' | 'disclaimer' | 'copyright';

export const TITLES: Record<LegalDoc, string> = {
  privacy: 'Privacy policy',
  terms: 'Terms of use',
  disclaimer: 'Safety disclaimer and E&OE',
  copyright: 'Copyright and credits',
};

const PRIVACY = `Last updated ${UPDATED}

${APP} is a dive logbook made by ${OWNER} ("we", "us"). This policy explains what the app does with your information. We wrote it to meet South Africa’s Protection of Personal Information Act (POPIA) and the EU and UK General Data Protection Regulation (GDPR).

## The short version
Your logbook lives on your phone. ${APP} has no advertising and no analytics, and you don’t need an account. Signing in is optional. Unless you use an online feature, we don’t receive your dives, photos or recordings, and we never sell or share them.

## What stays on your phone
Everything you put into ${APP}: dives and their depth profiles, dive sites and their GPS positions, buddies, notes, species, gear, photos you add and voice notes you record. It is stored in the app’s private storage on your device. Your phone’s own backup (iCloud or Google) may include it, under Apple’s or Google’s terms.

On iPhone, a short summary (your dive count, hours, last dive site and no-fly time) is shown in the Home Screen widget and the Lock Screen timer, and is sent to the Logged app on your paired Apple Watch. It goes from phone to watch directly through Apple’s WatchConnectivity and is not sent to us.

## When the app goes online
Some features fetch information from other services. They see your phone’s internet address and the request, as any website would:
- **Conditions forecast** (Plan tab): the position of the dive site you pick is sent to Open-Meteo (open-meteo.com) to get the weather and sea forecast.
- **Adding a dive site**: when you search for a place, the words you type are sent to Photon (photon.komoot.io, run by Komoot) and, if that doesn't answer, to Open-Meteo's place search.
- **Dive map**: on iPhone and iPad the map comes from Apple Maps. On Android it loads map pictures from OpenFreeMap (openfreemap.org) and the MapLibre map code from unpkg.com, for the area you look at.
These services don’t receive your name, your dives or anything else from your logbook.

## Logged Pro online features
These only run if you have Logged Pro and use them. They go to Logged’s own server, run on Cloudflare (cloudflare.com). Your phone proves who it is with its signing key.
- **Backup and sync**: your dives, gear and settings are encrypted on your phone before they’re sent, with a key made from your recovery code. We store them but can’t read them. Photos and voice notes aren’t backed up.
- **Signing in (optional)**: if you sign in with Apple, Google or an emailed code, we keep an ID from Apple or Google (or your email address), the email address they share with us, and your phone’s key locked with your backup password on your phone. We never see the password, so we can’t open it. With email sign-in, the code is sent through Cloudflare’s email service. Delete your account in Settings › Your account.
- **Linking a phone**: when your old phone scans your new phone’s code, its key is sent through our server encrypted so only the new phone can open it, and deleted within 10 minutes.
- **Live buddy sync**: a dive you send to a buddy (the same details as a buddy code) waits on the server until their phone collects it, then is deleted. Unclaimed dives are deleted after 60 days.
- **Fish ID**: the photo you pick is made smaller and sent to Anthropic (anthropic.com) to name the marine life in it. It isn’t stored by us, and Anthropic doesn’t use it to train its models.
- **Voice notes to text**: the voice note you pick is sent to Cloudflare’s speech service to turn it into text. It isn’t stored.
- **Garmin sync**: if you link your Garmin account, Garmin sends us your new activity files. We keep them only until your phone collects them, and delete them within 7 days. Unlinking removes the link and any files waiting.
- **Dive shop stamps**: when you scan a stamp, we’re asked whether that dive centre is verified. Your stamps stay on your phone.
- **Subscriptions**: Apple, Google or Huawei handle payment. We use RevenueCat (revenuecat.com) to check your subscription; it sees an anonymous ID made by your phone and your purchase history, not your name or card.
To delete what’s on the server, use Settings › Delete all my data, or delete your account, unlink Garmin and contact us; we delete it within 30 days.

## Camera, photos and microphone
${APP} uses the camera, your photo library or the microphone only when you tap a button to take a picture, scan a buddy’s code, add photos, pick a background or record a voice note. Copies are kept inside the app. Nothing is uploaded unless you use Fish ID or Voice notes to text on that photo or recording.

## Location
${APP} doesn’t track or collect your location. Dive site positions come from your dive computer’s files or what you type in, and stay on your phone.

## Buddy codes
When you sign a buddy’s dive, ${APP} makes a QR code with the dive details, the name you entered and a signature. The secret half of your signing key stays in your phone’s Keychain or Keystore. The code goes only to the buddy whose phone scans it, never through us.

## Files you import and share
When you import a file from a dive computer or another logbook, it is read on your phone. When you export or share a dive, you choose where it goes; that app’s or person’s own privacy terms then apply.

## Your rights
Under POPIA and the GDPR you may ask what personal information we hold about you, and ask us to correct or delete it. Because we don’t hold your logbook, you control it directly: edit or delete dives in the app, use Settings › Delete all my data, or delete the app to remove everything. If you contact us, we use your message only to reply. You may also complain to South Africa’s Information Regulator (inforegulator.org.za) or your local data protection authority.

## What we don’t do
${APP} has no advertising, no analytics or crash reporting, and no tracking across other apps or websites. We don’t sell personal information or share it beyond the services named above, and nothing is used to profile you.

## Security
Your logbook is protected by your phone’s own security: its passcode and storage encryption. You can also lock ${APP} with Face ID, Touch ID or your fingerprint in Settings; that check happens on your phone and nothing about it is sent to us. Requests to the online services above use encrypted HTTPS connections.

## Children
${APP} is not aimed at children under 13 and we don’t knowingly collect their information.

## Changes
If this policy changes, the new version will be in the app with a new date.

## Contact
${OWNER}, South Africa. To reach us, ${contact}.`;

const TERMS = `Last updated ${UPDATED}

By using ${APP} you agree to these terms. If you don’t agree, please don’t use the app.

## Your licence
${OWNER} gives you a personal, non-exclusive, non-transferable licence to use ${APP} on devices you own or control, under these terms and the rules of the store you got it from. You may not copy, modify, resell or reverse-engineer the app except where the law allows.

## Your content
Your dives, photos, notes and recordings are yours. They stay on your device. You’re responsible for keeping your own backups; if you delete the app or lose your phone, your logbook may be lost.

## Fair use
Don’t use ${APP} to break the law, or to harm, harass or mislead anyone. Don’t log or share other people’s personal information without their permission.

## Not a dive computer
${APP} is a logbook and a reference tool. Read the Safety disclaimer, which forms part of these terms.

## Other services
Forecasts, maps and imports rely on other companies’ services and file formats. We don’t control them, and they may change, be unavailable or be wrong.

## Logged Pro
Logged Pro is an optional subscription, or a one-off purchase for life, sold through the App Store, Google Play or Huawei AppGallery under their terms. Subscriptions renew automatically unless you cancel at least 24 hours before the end of the period, in your store account settings. The free logbook keeps working without it. Online features depend on other services and may change; if we stop offering one, we’ll tell you in the app.

## No warranty
${APP} is provided "as is" and "as available". As far as the law allows, we make no promises that it is error-free, always available or fit for any particular purpose.

## Limits on our liability
As far as the law allows, ${OWNER} is not liable for any loss, injury or damage arising from your use of ${APP}, or from relying on anything it shows. Nothing in these terms limits rights you have under South Africa’s Consumer Protection Act or other law that can’t be excluded.

## Changes and ending
We may update the app and these terms. If you keep using ${APP} after a change, the new terms apply. You can stop at any time by deleting the app.

## Law
These terms are governed by the laws of the Republic of South Africa.

## Contact
To reach us, ${contact}.`;

const DISCLAIMER = `Last updated ${UPDATED}

## Not a dive computer
${APP} is a logbook. It is not a dive computer, a decompression planner or a safety device, and must never be used underwater or in place of one. Always dive with your own dive computer or tables, within your training and certification, and follow your dive computer, your instructor and the dive centre.

## Plan tab estimates
No-stop times, surface intervals, gas use and weighting in the Plan tab are rough estimates from general models and rules of thumb, based on what you logged. They can be wrong. They are for interest and conversation, not for planning a real dive. Your dive computer has the final say underwater, and your training has the final say before you get in.

## Forecasts and maps
Conditions come from third-party forecasts and can be wrong or out of date. Visibility and local currents are not forecast. Check with the dive centre or skipper and judge conditions yourself on the day.

## Flying after diving
The no-fly guide follows widely published guidelines. It is not medical advice. If you have any symptoms after a dive, stop flying plans and get medical help.

## Emergencies
In an emergency, call your local emergency number or the DAN emergency line first. Don’t rely on ${APP} for emergency information being complete or current.

## Gear service reminders
Service intervals are reminders only. Follow your gear manufacturer’s manual and a qualified technician.

## E&OE
Errors and omissions excepted. We work to make ${APP} accurate, but data imported from dive computers and other logbooks, calculations, species names and gear details may contain mistakes.

## Your responsibility
Diving carries real risks of injury and death. You dive at your own risk and are responsible for your own decisions. As far as the law allows, ${OWNER} accepts no responsibility for any loss, injury or death arising from using ${APP} or relying on anything it shows.`;

const COPYRIGHT = `© 2026 ${OWNER}. All rights reserved.

${APP}, its name, logo, design and code belong to ${OWNER}. You may not copy or reuse them without our written permission.

## Map data
Map data © OpenStreetMap contributors, available under the Open Database Licence (openstreetmap.org/copyright). Android map pictures are served by OpenFreeMap using OpenMapTiles. On iPhone and iPad, maps are provided by Apple Maps.

## Forecasts
Weather and sea forecasts by Open-Meteo (open-meteo.com), under the CC BY 4.0 licence. Place search by Photon (photon.komoot.io), using OpenStreetMap data.

## Software
${APP} is built with open-source software, including React Native, Expo and MapLibre GL JS, each under its own licence.

## Trademarks
Garmin, Shearwater, Suunto, Apple and other names mentioned in the app are trademarks of their owners. ${APP} is not made by or endorsed by them.`;

export const DOCS: Record<LegalDoc, string> = { privacy: PRIVACY, terms: TERMS, disclaimer: DISCLAIMER, copyright: COPYRIGHT };
