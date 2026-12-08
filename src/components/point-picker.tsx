import { useEffect, useMemo, useRef, type ComponentType, type Ref } from 'react';
import { View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewNavigation, type WebViewProps } from 'react-native-webview';
import { C } from '@/constants/palette';
import type { PointPickerProps } from './point-picker-shared';

export type { PointPickerProps };

type WebHandle = { injectJavaScript: (js: string) => void };
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebHandle> }>;

function html(start?: { lat: number; lon: number }, pinned = false) {
  return `<!DOCTYPE html><html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.css" integrity="sha384-uTttxo/aOKbdE5RlD/SPzSDoDmNvGlUYPjONi2MN/b7c9HPSvW07OIuyP7uL6jxK" crossorigin="anonymous">
<script src="https://unpkg.com/maplibre-gl@5.24.1/dist/maplibre-gl.js" integrity="sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL" crossorigin="anonymous"></script>
<style>html,body,#m{margin:0;height:100%;background:${C.bg}}.maplibregl-ctrl-attrib{font:10px sans-serif}</style></head>
<body><div id="m"></div><script>
const post = (o) => window.ReactNativeWebView.postMessage(JSON.stringify(o));
if (window.maplibregl) {
const m = new maplibregl.Map({ container: 'm', style: 'https://tiles.openfreemap.org/styles/dark',
  center: ${start ? `[${start.lon}, ${start.lat}]` : '[20, 0]'}, zoom: ${start ? (pinned ? 12 : 9) : 1}, attributionControl: { compact: true }, dragRotate: false });
let pin = ${pinned && start ? `new maplibregl.Marker({ color: '${C.sand}' }).setLngLat([${start.lon}, ${start.lat}]).addTo(m)` : 'null'};
window.setPin = (lat, lon) => { if (!pin) pin = new maplibregl.Marker({ color: '${C.sand}' }).addTo(m); pin.setLngLat([lon, lat]); };
window.look = (lat, lon) => m.jumpTo({ center: [lon, lat], zoom: 10 });
m.on('click', (e) => { setPin(e.lngLat.lat, e.lngLat.lng); post({ lat: e.lngLat.lat, lon: e.lngLat.lng }); });
}
</script></body></html>`;
}

/** Android and Huawei: tap an OpenStreetMap map to place the pin. */
export function PointPicker({ point, center, onPick, height = 280 }: PointPickerProps) {
  const web = useRef<WebHandle>(null);
  // Built once; later changes go in through injectJavaScript so the map doesn't reload.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const page = useMemo(() => html(point ?? center, !!point), []);
  useEffect(() => { if (center) web.current?.injectJavaScript(`window.look && look(${center.lat}, ${center.lon}); true;`); }, [center]);
  useEffect(() => { if (point) web.current?.injectJavaScript(`window.setPin && setPin(${point.lat}, ${point.lon}); true;`); }, [point]);
  const onMessage = (e: WebViewMessageEvent) => {
    try { const p = JSON.parse(e.nativeEvent.data); onPick({ lat: p.lat, lon: p.lon }); } catch { /* ignore */ }
  };
  return (
    <View style={{ height, borderRadius: 16, overflow: 'hidden' }}>
      <WebView ref={web} source={{ html: page, baseUrl: 'https://logged.app/' }} onMessage={onMessage} originWhitelist={['*']}
        style={{ flex: 1, backgroundColor: C.bg }} setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={(r: WebViewNavigation) => r.url.startsWith('https://logged.app') || r.url === 'about:blank'}
        accessibilityLabel="Map. Tap where the dive site is." />
    </View>
  );
}
