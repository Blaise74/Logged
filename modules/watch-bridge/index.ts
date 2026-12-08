import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';

const Native = Platform.OS === 'ios' ? requireOptionalNativeModule<{ send(json: string): void }>('WatchBridge') : null;

/** Sends a small summary to the Apple Watch app, if there is one. Never throws. */
export function sendToWatch(summary: object) {
  try { Native?.send(JSON.stringify(summary)); } catch {}
}
