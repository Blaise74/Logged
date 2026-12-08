import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentType, type Ref } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';
import { MiniProfile } from '@/components/mini-profile';
import { Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { fmtDuration } from '@/lib/dive-math';
import { groupSites, type Site } from '@/lib/sites';
import type { Dive } from '@/lib/types';
import { useDives } from '@/lib/use-dives';

/**
 * MapLibre with OpenFreeMap's dark OpenStreetMap style, in a WebView. No API
 * key and no Google services, so it works the same on iPhone, Android and
 * Huawei phones.
 */
// iOS draws the tab bar floating over the screen; keep pins and cards above it.
const UNDER_TABS = Platform.OS === 'ios' ? 96 : 0;

function mapHtml(sites: Site[]) {
  const features = sites.map((x) => ({
    type: 'Feature', id: sites.indexOf(x),
    properties: { k: x.key, c: x.dives.length },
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
const m = new maplibregl.Map({ container: 'm', style: 'https://tiles.openfreemap.org/styles/dark',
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
    'circle-color': ['case', ['boolean', ['feature-state', 'on'], false], '${C.coral}', '${C.cyan}'],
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

const day = (d: Dive) => new Date(d.start).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function MapScreen() {
  const { dives } = useDives();
  const { sites, unplaced } = useMemo(() => groupSites(dives), [dives]);
  const html = useMemo(() => mapHtml(sites), [sites]);
  const web = useRef<WebHandle>(null);
  const [key, setKey] = useState<string | null>(null);
  const site = sites.find((x) => x.key === key);

  const onMessage = (e: WebViewMessageEvent) => {
    try { setKey(JSON.parse(e.nativeEvent.data).site ?? null); } catch { /* ignore */ }
  };
  const close = () => { setKey(null); web.current?.injectJavaScript('window.select && (select(null), unpad()); true;'); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 10, gap: 2 }}>
        <Text style={ui.h1} accessibilityRole="header">Dive map</Text>
        <Muted>
          {sites.length} {sites.length === 1 ? 'site' : 'sites'} · {dives.length - unplaced} dives with a position
          {unplaced ? ` · ${unplaced} without` : ''}
        </Muted>
      </View>
      <View style={{ flex: 1 }}>
        <WebView ref={web} source={{ html, baseUrl: 'https://logged.app/' }} onMessage={onMessage}
          originWhitelist={['*']} style={{ flex: 1, backgroundColor: C.bg }} setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={(r: WebViewNavigation) => r.url.startsWith('https://logged.app') || r.url === 'about:blank'}
          accessibilityLabel={`Map with ${sites.length} dive sites`} />
        {site && (
          <View style={st.sheet}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={st.title} numberOfLines={1}>{site.name}</Text>
                <Muted>
                  {site.dives.length} {site.dives.length === 1 ? 'dive' : 'dives'} · deepest {site.deepest.toFixed(1)} m · last {day(site.dives[0])}
                </Muted>
              </View>
              <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
                <Text style={{ color: C.muted, fontSize: 20 }}>✕</Text>
              </Pressable>
            </View>
            <FlatList data={site.dives} keyExtractor={(d) => d.id} style={{ maxHeight: 220, marginTop: 8 }}
              renderItem={({ item: d }) => (
                <Pressable style={st.row} accessibilityRole="link"
                  onPress={() => router.push({ pathname: '/dive/[id]', params: { id: d.id } })}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.text, fontWeight: '600' }}>#{d.number ?? '–'} · {day(d)}</Text>
                    <Muted>{d.maxDepth.toFixed(1)} m · {fmtDuration(d.durationSec)}</Muted>
                  </View>
                  <MiniProfile samples={d.samples} width={64} height={28} maxDepth={site.deepest} />
                  <Text style={{ color: C.cyan, fontSize: 18 }}>›</Text>
                </Pressable>
              )} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  sheet: {
    position: 'absolute', left: 12, right: 12, bottom: 12 + UNDER_TABS, backgroundColor: C.card, borderRadius: 18,
    borderWidth: 1, borderColor: C.line, padding: 16,
  },
  title: { color: C.text, fontSize: 19, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: C.line },
});
