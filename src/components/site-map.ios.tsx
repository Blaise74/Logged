import { AppleMaps } from 'expo-maps';
import { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { C } from '@/constants/palette';
import { MAP_VIEWS, UNDER_TABS, type MapView, type SiteMapProps } from './site-map-shared';

export { MAP_VIEWS, UNDER_TABS, type MapView, type SiteMapProps };

const CARD_PX = 140; // how far up to nudge a chosen site so the card doesn't cover it

/**
 * expo-maps turns zoom into a square region 360 / 2^zoom degrees wide, and
 * MapKit fits that across the view's width on a phone.
 */
const degPerPt = (zoom: number, w: number) => 360 / (2 ** zoom * w);

/** The zoom that fits every site, leaving room for the tab bar. */
function fitZoom(lats: number[], lons: number[], h: number, underTabs: number) {
  const lonSpan = Math.max(Math.max(...lons) - Math.min(...lons), 0.02);
  const latSpan = Math.max(Math.max(...lats) - Math.min(...lats), 0.02);
  const room = h > underTabs ? h / (h - underTabs) : 1;
  const span = Math.max(lonSpan * 1.25, latSpan * 1.3 * room);
  return Math.max(0, Math.min(14, Math.log2(360 / span)));
}

/** iPhone and iPad: Apple Maps, with a pin per dive site. */
const APPLE_TYPE: Record<MapView, AppleMaps.MapType> = {
  dark: AppleMaps.MapType.STANDARD, standard: AppleMaps.MapType.STANDARD,
  satellite: AppleMaps.MapType.IMAGERY, hybrid: AppleMaps.MapType.HYBRID,
};

export function SiteMap({ sites, selected, onSelect, underTabs, view = 'dark' }: SiteMapProps) {
  const ref = useRef<AppleMaps.MapView>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const start = useMemo(() => {
    if (!sites.length || !size.w) return undefined;
    const lats = sites.map((x) => x.lat), lons = sites.map((x) => x.lon);
    const zoom = fitZoom(lats, lons, size.h, underTabs);
    const lat = (Math.max(...lats) + Math.min(...lats)) / 2;
    // Nudge the centre down so the pins sit above the floating tab bar.
    const down = (underTabs / 2) * degPerPt(zoom, size.w) * Math.cos((lat * Math.PI) / 180);
    return { coordinates: { latitude: lat - down, longitude: (Math.max(...lons) + Math.min(...lons)) / 2 }, zoom };
  }, [sites, size, underTabs]);

  const markers = useMemo(() => sites.map((x) => ({
    id: x.key,
    coordinates: { latitude: x.lat, longitude: x.lon },
    title: x.name,
    ...(x.planned ? { systemImage: 'star.fill' } : { monogram: x.dives.length > 99 ? '99+' : String(x.dives.length) }),
    tintColor: x.key === selected ? C.coral : x.planned ? C.sand : '#1aa6b3',
  })), [sites, selected]);

  useEffect(() => {
    const s = sites.find((x) => x.key === selected);
    if (!s) return;
    const zoom = 12;
    const down = (CARD_PX + underTabs / 2) * degPerPt(zoom, size.w || 400) * Math.cos((s.lat * Math.PI) / 180);
    ref.current?.setCameraPosition({ coordinates: { latitude: s.lat - down, longitude: s.lon }, zoom });
  }, [selected, sites, underTabs, size.w]);

  return (
    <View style={{ flex: 1 }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      accessibilityLabel={`Map with ${sites.length} dive sites`}>
      {start && (
        <AppleMaps.View ref={ref} style={{ flex: 1 }} cameraPosition={start} markers={markers}
          colorScheme={view === 'standard' ? AppleMaps.MapColorScheme.LIGHT : AppleMaps.MapColorScheme.DARK}
          properties={{ mapType: APPLE_TYPE[view] }}
          uiSettings={{ compassEnabled: true, scaleBarEnabled: true, myLocationButtonEnabled: false, togglePitchEnabled: false }}
          onMarkerClick={(m) => onSelect(m.id ?? null)}
          onMapClick={() => onSelect(null)} />
      )}
    </View>
  );
}
