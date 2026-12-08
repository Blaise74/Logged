import Constants from 'expo-constants';
import type { ComponentType } from 'react';
import { MAP_VIEWS as OSM_VIEWS, SiteMap as WebMap } from './site-map-web';
import { UNDER_TABS, type MapView, type SiteMapProps } from './site-map-shared';

export { UNDER_TABS, type MapView, type SiteMapProps };

/**
 * Play Store builds carry a Google Maps key and use Google Maps (with satellite).
 * Huawei builds have no key and no Google code, so they keep the OpenStreetMap map.
 */
const cfg = Constants.expoConfig;
// android.config is stripped from the public config at build time, so app.config.js sets this flag.
const wantGoogle = cfg?.extra?.googleMaps === true;

let Google: ComponentType<SiteMapProps> | null = null;
if (wantGoogle) {
  try {
    // Loaded lazily so a build without the native module never touches it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Google = require('./site-map-google').GoogleSiteMap;
  } catch {
    Google = null;
  }
}

export const MAP_VIEWS: { id: MapView; label: string }[] = Google
  ? [{ id: 'dark', label: 'Dark' }, { id: 'standard', label: 'Standard' }, { id: 'satellite', label: 'Satellite' }, { id: 'hybrid', label: 'Hybrid' }]
  : OSM_VIEWS;

export function SiteMap(props: SiteMapProps) {
  return Google ? <Google {...props} /> : <WebMap {...props} />;
}
