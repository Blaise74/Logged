import { AppleMaps } from 'expo-maps';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { C } from '@/constants/palette';
import type { PointPickerProps } from './point-picker-shared';

/** Tap the map to put the pin where the site is. */
export function PointPicker({ point, center, onPick, height = 280 }: PointPickerProps) {
  const ref = useRef<AppleMaps.MapView>(null);
  // Only the first camera position; after that the map stays where the user moved it.
  const [start] = useState(() => point ?? center);
  useEffect(() => {
    if (center) ref.current?.setCameraPosition({ coordinates: { latitude: center.lat, longitude: center.lon }, zoom: 10 });
  }, [center]);
  return (
    <View style={{ height, borderRadius: 16, overflow: 'hidden' }} accessibilityLabel="Map. Tap where the dive site is.">
      <AppleMaps.View ref={ref} style={{ flex: 1 }}
        cameraPosition={start ? { coordinates: { latitude: start.lat, longitude: start.lon }, zoom: point ? 12 : 9 } : { coordinates: { latitude: 0, longitude: 20 }, zoom: 1 }}
        markers={point ? [{ id: 'pin', coordinates: { latitude: point.lat, longitude: point.lon }, tintColor: C.sand, systemImage: 'star.fill' }] : []}
        colorScheme={AppleMaps.MapColorScheme.DARK}
        uiSettings={{ compassEnabled: false, myLocationButtonEnabled: false, togglePitchEnabled: false }}
        onMapClick={(e) => {
          const c = e.coordinates;
          if (c.latitude !== undefined && c.longitude !== undefined) onPick({ lat: c.latitude, lon: c.longitude });
        }} />
    </View>
  );
}

export type { PointPickerProps };
