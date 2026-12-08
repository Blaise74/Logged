import { useEffect, useMemo, useRef, type ComponentType, type Ref } from 'react';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';
import { C } from '@/constants/palette';
import type { Site } from '@/lib/sites';

import { MAP_VIEWS, UNDER_TABS, type MapView, type SiteMapProps } from './site-map-shared';

export { MAP_VIEWS, UNDER_TABS, type MapView, type SiteMapProps };

/**
 * MapLibre with OpenFreeMap's dark OpenStreetMap style, in a WebView. No API
 * key and no Google services, so it works on Android and Huawei phones.
 */
function mapHtml(sites: Site[], UNDER_TABS: number, view: MapView) {
  const features = sites.map((x) => ({
    type: 'Feature', id: sites.indexOf(x),
    properties: { k: x.key, c: Math.max(1, x.dives.length), p: x.planned ? 1 : 0 },
    geometry: { type: 'Point', coordinates: [x.lon, x.lat] },
  }));
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.css" integrity="sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK" crossorigin="anonymous">
<script src="https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.js" integrity="sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL" crossorigin="anonymous"></script>
<style>
html,body,#m{margin:0;height:100%;background:${C.bg}}
.maplibregl-ctrl-attrib{background:rgba(6,24,38,.8)!important;color:${C.muted};font:11px -apple-system,Roboto,sans-serif}
.maplibregl-ctrl-attrib-inner{color:${C.muted}}
.maplibregl-ctrl-attrib a{color:${C.cyan}}
.maplibregl-ctrl-attrib-button{filter:invert(1)}
.maplibregl-ctrl-bottom-right{bottom:${UNDER_TABS}px}
#off{position:absolute;inset:0;display:none;align-items:center;justify-content:center;color:${C.muted};text-align:center;padding:24px;font:15px -apple-system,Roboto,sans-serif}
</style></head><body><div id="m"></div><div id="off">The map needs a connection to load.<br>Your dives are all still on this phone.</div>
<script>
const post = (o) => window.ReactNativeWebView.postMessage(JSON.stringify(o));
const data = { type: 'FeatureCollection', features: ${JSON.stringify(features)} };
if (!window.maplibregl) { document.getElementById('off').style.display = 'flex'; }
else {
const m = new maplibregl.Map({ container: 'm', style: 'https://tiles.openfreemap.org/styles/${view === 'standard' ? 'liberty' : 'dark'}',
  center: [20, 10], zoom: 1, attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false });
m.touchZoomRotate.disableRotation();
let sel = null;
window.unpad = () => m.easeTo({ padding: { top: 0, left: 0, right: 0, bottom: ${UNDER_TABS} }, duration: 400 });
window.select = (k) => {
  if (sel !== null) m.setFeatureState({ source: 'sites', id: sel }, { on: false });
  const f = data.features.find((x) => x.properties.k === k);
  sel = f ? f.id : null;
  if (sel !== null) m.setFeatureState({ source: 'sites', id: sel }, { on: true });
};
m.on('load', () => {
  m.addSource('sites', { type: 'geojson', data });
  m.addLayer({ id: 'sites', type: 'circle', source: 'sites', paint: {
    'circle-radius': ['interpolate', ['linear'], ['sqrt', ['get', 'c']], 1, 7, 6, 18],
    'circle-color': ['case', ['boolean', ['feature-state', 'on'], false], '${C.coral}', ['==', ['get', 'p'], 1], '${C.sand}', '${C.cyan}'],
    'circle-opacity': 0.88,
    'circle-stroke-color': ['case', ['boolean', ['feature-state', 'on'], false], '#ffffff', '${C.bg}'],
    'circle-stroke-width': ['case', ['boolean', ['feature-state', 'on'], false], 3, 1.5],
  } });
  m.on('click', (e) => {
    const hit = m.queryRenderedFeatures([[e.point.x - 12, e.point.y - 12], [e.point.x + 12, e.point.y + 12]], { layers: ['sites'] })[0];
    const k = hit ? hit.properties.k : null;
    select(k); post({ site: k });
    // Bring the chosen site above the card that opens over the map.
    if (hit) m.easeTo({ center: hit.geometry.coordinates, zoom: Math.max(m.getZoom(), 9),
      padding: { top: 0, left: 0, right: 0, bottom: 360 + ${UNDER_TABS} }, duration: 600 });
    else unpad();
  });
  if (data.features.length) {
    const b = new maplibregl.LngLatBounds();
    data.features.forEach((f) => b.extend(f.geometry.coordinates));
    m.fitBounds(b, { padding: { top: 40, left: 40, right: 40, bottom: 40 + ${UNDER_TABS} }, maxZoom: 11, duration: 0 });
  }
});
}
</script></body></html>`;
}

// The package's class typing intersects its props with `undefined`, which
// TypeScript reads as `never`; this alias restores the real props.
type WebHandle = { injectJavaScript: (js: string) => void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebHandle> }>;

/** Android and Huawei: OpenStreetMap through MapLibre. iOS uses Apple Maps (site-map.ios.tsx). */
export function SiteMap({ sites, selected, onSelect, underTabs, view = 'dark' }: SiteMapProps) {
  const html = useMemo(() => mapHtml(sites, underTabs, view), [sites, underTabs, view]);
  const web = useRef<WebHandle>(null);
  useEffect(() => {
    web.current?.injectJavaScript(selected ? `window.select && select(${JSON.stringify(selected)}); true;` : 'window.select && (select(null), unpad()); true;');
  }, [selected]);
  const onMessage = (e: WebViewMessageEvent) => {
    try { onSelect(JSON.parse(e.nativeEvent.data).site ?? null); } catch { /* ignore */ }
  };
  return (
    <WebView ref={web} source={{ html, baseUrl: 'https://logged.app/' }} onMessage={onMessage}
      originWhitelist={['*']} style={{ flex: 1, backgroundColor: C.bg }} setSupportMultipleWindows={false}
      onShouldStartLoadWithRequest={(r: WebViewNavigation) => r.url.startsWith('https://logged.app') || r.url === 'about:blank'}
      accessibilityLabel={`Map with ${sites.length} dive sites`} />
  );
}

