import Constants from 'expo-constants';
import { NativeModules, Platform } from 'react-native';

/**
 * Huawei In-App Purchases for phones without Google Play (Huawei AppGallery).
 * RevenueCat doesn't support Huawei, so Huawei subscriptions are checked by
 * Logged cloud (/v1/huawei/verify), which then turns Pro on for this phone's key.
 *
 * Needs the HMS IAP native module (@hmscore/react-native-hms-iap) and
 * agconnect-services.json in a Huawei build. Until those are added it reports
 * "not available" and the app behaves exactly as before.
 */
interface HmsIap {
  isEnvReady(isSupportAccountPendingIntent?: boolean): Promise<{ returnCode: number }>;
  obtainProductInfo(req: { priceType: number; productList: string[] }): Promise<{ productInfoList?: HuaweiProduct[] }>;
  createPurchaseIntent(req: { priceType: number; productId: string; developerPayload?: string }): Promise<{ returnCode: number; inAppPurchaseData?: string }>;
  obtainOwnedPurchases(req: { priceType: number }): Promise<{ inAppPurchaseDataList?: string[] }>;
}
export interface HuaweiProduct { productId: string; productName: string; price: string; subPeriod?: string; subFreeTrialPeriod?: string }

/** Huawei's price type for auto-renewing subscriptions. */
const SUBSCRIPTION = 2;

function config(): { enabled?: boolean; products?: string[] } {
  return ((Constants.expoConfig?.extra ?? {}) as { huawei?: { enabled?: boolean; products?: string[] } }).huawei ?? {};
}

function module(): HmsIap | null {
  if (Platform.OS !== 'android' || !config().enabled) return null;
  return (NativeModules.HMSIapModule as HmsIap | undefined) ?? null;
}

export async function huaweiAvailable(): Promise<boolean> {
  const iap = module();
  if (!iap) return false;
  try { return (await iap.isEnvReady()).returnCode === 0; } catch { return false; }
}

export async function huaweiProducts(): Promise<HuaweiProduct[]> {
  const iap = module();
  if (!iap) return [];
  const res = await iap.obtainProductInfo({ priceType: SUBSCRIPTION, productList: config().products ?? ['logged_pro_monthly', 'logged_pro_yearly'] });
  return res.productInfoList ?? [];
}

/** Returns what the server needs to check the purchase, or null if cancelled. */
export async function huaweiBuy(productId: string): Promise<{ subscriptionId: string; purchaseToken: string } | null> {
  const iap = module();
  if (!iap) return null;
  const res = await iap.createPurchaseIntent({ priceType: SUBSCRIPTION, productId });
  if (res.returnCode !== 0 || !res.inAppPurchaseData) return null;
  return toCheck(res.inAppPurchaseData);
}

/** Subscriptions this Huawei ID already has, for Restore purchases. */
export async function huaweiOwned(): Promise<{ subscriptionId: string; purchaseToken: string }[]> {
  const iap = module();
  if (!iap) return [];
  const res = await iap.obtainOwnedPurchases({ priceType: SUBSCRIPTION });
  return (res.inAppPurchaseDataList ?? []).map(toCheck).filter((x): x is { subscriptionId: string; purchaseToken: string } => !!x);
}

function toCheck(raw: string) {
  try {
    const d = JSON.parse(raw) as { subscriptionId?: string; purchaseToken?: string };
    return d.subscriptionId && d.purchaseToken ? { subscriptionId: d.subscriptionId, purchaseToken: d.purchaseToken } : null;
  } catch {
    return null;
  }
}
