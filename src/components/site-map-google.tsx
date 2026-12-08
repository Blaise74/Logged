import { GoogleMaps } from 'expo-maps';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { C } from '@/constants/palette';
import type { MapView, SiteMapProps } from './site-map-shared';

const CARD_PX = 140; // how far up to nudge a chosen site so the card doesn't cover it
const degPerPt = (zoom: number, w: number) => 360 / (2 ** zoom * w);

function fitZoom(lats: number[], lons: number[], w: number) {
  const span = Math.max(Math.max(...lons) - Math.min(...lons), (Math.max(...lats) - Math.min(...lats)) * 1.3, 0.02) * 1.3;
  return Math.max(0, Math.min(14, Math.log2((360 * Math.max(w, 1)) / (256 * span))));
}

const GOOGLE_TYPE: Record<MapView, GoogleMaps.MapType> = {
  dark: GoogleMaps.MapType.NORMAL, standard: GoogleMaps.MapType.NORMAL,
  satellite: GoogleMaps.MapType.SATELLITE, hybrid: GoogleMaps.MapType.HYBRID,
};

/** Play Store Android: Google Maps, with satellite and hybrid views. */
export function GoogleSiteMap({ sites, selected, onSelect, view = 'dark' }: SiteMapProps) {
  const ref = useRef<GoogleMaps.MapView>(null);
  const [w, setW] = useState(0);

  const start = useMemo(() => {
    if (!w) return undefined;
    if (!sites.length) return { coordinates: { latitude: 20, longitude: 20 }, zoom: 1 }; // whole world until there are sites
    const lats = sites.map((x) => x.lat), lons = sites.map((x) => x.lon);
    return {
      coordinates: { latitude: (Math.max(...lats) + Math.min(...lats)) / 2, longitude: (Math.max(...lons) + Math.min(...lons)) / 2 },
      zoom: fitZoom(lats, lons, w),
    };
  }, [sites, w]);

  const markers = useMemo(() => sites.map((x) => ({
    id: x.key,
    coordinates: { latitude: x.lat, longitude: x.lon },
    title: x.planned ? `★ ${x.name}` : x.name,
    snippet: x.planned ? 'Want to dive' : `${x.dives.length} ${x.dives.length === 1 ? 'dive' : 'dives'}`,
  })), [sites]);

  useEffect(() => {
    const s = sites.find((x) => x.key === selected);
    if (!s) return;
    const zoom = 12;
    const down = CARD_PX * degPerPt(zoom, w || 400);
    ref.current?.setCameraPosition({ coordinates: { latitude: s.lat - down, longitude: s.lon }, zoom });
  }, [selected, sites, w]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }} onLayout={(e) => setW(e.nativeEvent.layout.width)}
      accessibilityLabel={`Map with ${sites.length} dive sites`}>
      {start && (
        <GoogleMaps.View ref={ref} style={{ flex: 1 }} cameraPosition={start} markers={markers}
          colorScheme={view === 'dark' ? GoogleMaps.MapColorScheme.DARK : GoogleMaps.MapColorScheme.LIGHT}
          properties={{ mapType: GOOGLE_TYPE[view] }}
          uiSettings={{ compassEnabled: true, scaleBarEnabled: true, myLocationButtonEnabled: false, rotationGesturesEnabled: false }}
          onMarkerClick={(m) => onSelect(m.id ?? null)}
          onMapClick={() => onSelect(null)} />
      )}
    </View>
  );
}
