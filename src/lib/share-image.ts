import * as Sharing from 'expo-sharing';
import type { ComponentRef, RefObject } from 'react';
import { Alert, type View } from 'react-native';

export type ViewRef = ComponentRef<typeof View>;
import { captureRef } from 'react-native-view-shot';

/** Saves a view as a 1080-wide PNG and opens the share sheet (Instagram, Messages, Save Image…). */
export async function shareView(ref: RefObject<ViewRef | null>, aspect: number, title: string) {
  try {
    const uri = await captureRef(ref, { format: 'png', quality: 1, width: 1080, height: Math.round(1080 * aspect), result: 'tmpfile' });
    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
  } catch {
    Alert.alert('Could not make the image', 'Try again in a moment.');
  }
}
