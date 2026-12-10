import Constants from 'expo-constants';

/** Where Logged cloud lives. Empty until the Cloudflare sign-up is done and the server is deployed. */
export function cloudUrl(): string {
  const extra = (Constants.expoConfig?.extra ?? {}) as { cloud?: { url?: string } };
  return (extra.cloud?.url ?? '').replace(/\/$/, '');
}
export const cloudConfigured = () => cloudUrl() !== '';

export type CloudFeature = 'backup' | 'buddy' | 'fish' | 'voice' | 'garmin' | 'stamps' | 'huawei' | 'account' | 'google' | 'email';

/** Google sign-in client ids (from Google Cloud). Empty until they're made; the Google button stays hidden. */
export function googleIds(): { iosClientId?: string; androidClientId?: string; webClientId?: string; published?: boolean } {
  const extra = (Constants.expoConfig?.extra ?? {}) as { google?: { iosClientId?: string; androidClientId?: string; webClientId?: string; published?: boolean } };
  return extra.google ?? {};
}
