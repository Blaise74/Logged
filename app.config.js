// Builds on app.json. LOGGED_STORE=huawei makes the Huawei AppGallery build:
// no Google Maps key (Huawei phones have no Google services), so the map stays OpenStreetMap.
const fs = require('node:fs');
const path = require('node:path');

// The Google Maps Android key stays out of git: set GOOGLE_MAPS_ANDROID_KEY, or put it in .maps-key (ignored by git).
function mapsKey() {
  if (process.env.GOOGLE_MAPS_ANDROID_KEY) return process.env.GOOGLE_MAPS_ANDROID_KEY.trim();
  try { return fs.readFileSync(path.join(__dirname, '.maps-key'), 'utf8').trim(); } catch { return ''; }
}

module.exports = ({ config }) => {
  if (config.android?.config?.googleMaps) config.android.config.googleMaps.apiKey = mapsKey();
  const huawei = process.env.LOGGED_STORE === 'huawei';
  if (huawei && config.android?.config) delete config.android.config.googleMaps;
  const googleMaps = !!config.android?.config?.googleMaps?.apiKey;
  config.extra = { ...config.extra, store: huawei ? 'huawei' : 'standard', googleMaps };
  return config;
};
