// Builds on app.json. LOGGED_STORE=huawei makes the Huawei AppGallery build:
// no Google Maps key (Huawei phones have no Google services), so the map stays OpenStreetMap.
module.exports = ({ config }) => {
  const huawei = process.env.LOGGED_STORE === 'huawei';
  if (huawei && config.android?.config) delete config.android.config.googleMaps;
  const googleMaps = !!config.android?.config?.googleMaps?.apiKey;
  config.extra = { ...config.extra, store: huawei ? 'huawei' : 'standard', googleMaps };
  return config;
};
