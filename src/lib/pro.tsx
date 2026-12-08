import Constants from 'expo-constants';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import type { CloudFeature } from './cloud/config';
import { cloudJson } from './cloud/client';
import { cloudConfigured } from './cloud/config';
import { identity } from './identity';
import { huaweiAvailable, huaweiBuy, huaweiOwned, huaweiProducts } from './pro-huawei';
import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

/** The entitlement id set up in RevenueCat for Logged Pro. */
export const ENTITLEMENT = 'pro';

/** RevenueCat's public SDK keys (safe to ship in the app). Empty until the store products exist. */
function apiKey(): string {
  const extra = (Constants.expoConfig?.extra ?? {}) as { revenuecat?: { ios?: string; android?: string } };
  return (Platform.OS === 'ios' ? extra.revenuecat?.ios : extra.revenuecat?.android) ?? '';
}

/**
 * Tester unlock: lets Blaise try every Pro screen on a TestFlight build before the
 * store products exist. It only exists when app.json sets extra.testerUnlock to true,
 * which `npm run tester:off` switches off, so store builds can't contain it.
 */
export const TESTER_ALLOWED = __DEV__ || ((Constants.expoConfig?.extra ?? {}) as { testerUnlock?: boolean }).testerUnlock === true;
const TESTER_KEY = 'logged.tester-pro';
let testerMemory = false;
async function readTester(): Promise<boolean> {
  if (!TESTER_ALLOWED) return false;
  try { return (await SecureStore.getItemAsync(TESTER_KEY)) === '1'; } catch { return testerMemory; }
}
async function writeTester(on: boolean) {
  testerMemory = on;
  try { await SecureStore.setItemAsync(TESTER_KEY, on ? '1' : '0'); } catch { /* simulator: memory only */ }
}

/** A plan from the App Store or Google Play (pkg), or from Huawei (huaweiId). */
export interface Plan { id: string; pkg?: PurchasesPackage; huaweiId?: string; period: 'month' | 'year' | 'life'; price: string; trial?: string; perMonth?: string }

interface ProCtx {
  /** True when this person has an active Logged Pro subscription. */
  pro: boolean;
  /** False until the store is set up (no key) or when the store can't be reached. */
  available: boolean;
  plans: Plan[];
  expires?: string | null;
  willRenew?: boolean;
  buy: (plan: Plan) => Promise<'bought' | 'cancelled'>;
  restore: () => Promise<boolean>;
  manage: () => Promise<void>;
  /** Pro that never expires: a lifetime purchase, or Pro for life granted by Blaise. */
  lifetime: boolean;
  /** This person's id in the subscription service, so Blaise can grant Pro for life. */
  userId: string | null;
  /** True when Pro is on through the tester unlock rather than a subscription. */
  tester: boolean;
  setTester: (on: boolean) => Promise<void>;
}

const Ctx = createContext<ProCtx>({
  pro: false, available: false, plans: [],
  buy: async () => 'cancelled', restore: async () => false, manage: async () => {},
  tester: false, setTester: async () => {}, lifetime: false, userId: null,
});

const active = (info: CustomerInfo) => info.entitlements.active[ENTITLEMENT];

function trialText(pkg: PurchasesPackage): string | undefined {
  const intro = pkg.product.introPrice;
  if (!intro || intro.price !== 0) return undefined;
  const unit = intro.periodUnit.toLowerCase();
  const n = intro.periodNumberOfUnits * intro.cycles;
  return `${n}-${unit} free trial`;
}

function toPlans(pkgs: PurchasesPackage[]): Plan[] {
  const out: Plan[] = [];
  for (const pkg of pkgs) {
    const period = pkg.packageType === 'ANNUAL' ? 'year' : pkg.packageType === 'MONTHLY' ? 'month' : pkg.packageType === 'LIFETIME' ? 'life' : null;
    if (!period) continue;
    out.push({
      id: pkg.identifier, pkg, period, price: pkg.product.priceString, trial: trialText(pkg),
      perMonth: period === 'year' ? pkg.product.pricePerMonthString ?? undefined : undefined,
    });
  }
  const order = { year: 0, month: 1, life: 2 } as const;
  return out.sort((a, b) => order[a.period] - order[b.period]);
}

export function ProProvider({ children }: { children: ReactNode }) {
  const db = useSQLiteContext();
  const [info, setInfo] = useState<CustomerInfo | null>(null);
  /** Pro granted by Logged cloud: Pro for life from Blaise, or a Huawei subscription. */
  const [serverPro, setServerPro] = useState(false);
  const [serverLife, setServerLife] = useState(false);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [available, setAvailable] = useState(false);
  const [tester, setTesterState] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  useEffect(() => { readTester().then(setTesterState); }, []);
  const setTester = useCallback(async (on: boolean) => {
    if (!TESTER_ALLOWED) return;
    await writeTester(on);
    setTesterState(on);
  }, []);

  // Ask Logged cloud too, at launch and whenever the app comes back.
  const checkServer = useCallback(async () => {
    if (!cloudConfigured()) return;
    try {
      const me = await cloudJson<{ pro: boolean; grant?: string }>(db, 'GET', '/v1/me');
      setServerPro(me.pro);
      setServerLife(me.grant === 'life');
    } catch { /* offline: keep what we had */ }
  }, [db]);
  useEffect(() => { identity(db).then((me) => setUserId((u) => u ?? me.key)).catch(() => {}); }, [db]);
  useEffect(() => {
    checkServer();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') checkServer(); });
    return () => sub.remove();
  }, [checkServer]);

  // Huawei phones: Huawei's own store, checked by Logged cloud.
  useEffect(() => {
    let live = true;
    huaweiAvailable().then(async (ok) => {
      if (!ok || !live) return;
      const products = await huaweiProducts();
      const p: Plan[] = products.map((x) => ({
        id: x.productId, huaweiId: x.productId, price: x.price,
        period: /Y/.test(x.subPeriod ?? '') ? 'year' : 'month',
        trial: x.subFreeTrialPeriod ? 'Free trial' : undefined,
      }));
      if (live) { setPlans(p); setAvailable(p.length > 0); }
    });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    const key = apiKey();
    if (!key || Platform.OS === 'web') return;
    let live = true;
    const onInfo = (i: CustomerInfo) => { if (live) setInfo(i); };
    (async () => {
      // The subscription is tied to this phone's Logged key, so Logged cloud can check it and Blaise can grant Pro for life to it.
      const me = await identity(db);
      try {
        Purchases.configure({ apiKey: key, appUserID: me.key });
      } catch {
        return;
      }
      Purchases.addCustomerInfoUpdateListener(onInfo);
      Purchases.getCustomerInfo().then(onInfo).catch(() => {});
      Purchases.getAppUserID().then((id) => { if (live) setUserId(id); }).catch(() => {});
      Purchases.getOfferings()
        .then((o) => { if (!live) return; const p = toPlans(o.current?.availablePackages ?? []); setPlans(p); setAvailable(p.length > 0); })
        .catch(() => { if (live) setAvailable(false); });
    })();
    return () => { live = false; Purchases.removeCustomerInfoUpdateListener(onInfo); };
  }, [db]);

  const buy = useCallback(async (plan: Plan) => {
    if (plan.huaweiId) {
      const bought = await huaweiBuy(plan.huaweiId);
      if (!bought) return 'cancelled';
      const r = await cloudJson<{ pro: boolean }>(db, 'POST', '/v1/huawei/verify', bought);
      setServerPro(r.pro);
      return r.pro ? 'bought' : 'cancelled';
    }
    if (!plan.pkg) return 'cancelled';
    try {
      const { customerInfo } = await Purchases.purchasePackage(plan.pkg);
      setInfo(customerInfo);
      return active(customerInfo) ? 'bought' : 'cancelled';
    } catch (e) {
      if ((e as { userCancelled?: boolean }).userCancelled) return 'cancelled';
      throw e;
    }
  }, [db]);
  const restore = useCallback(async () => {
    if (plans.some((p) => p.huaweiId)) {
      let ok = false;
      for (const owned of await huaweiOwned()) ok = (await cloudJson<{ pro: boolean }>(db, 'POST', '/v1/huawei/verify', owned)).pro || ok;
      setServerPro(ok);
      return ok;
    }
    const i = await Purchases.restorePurchases();
    setInfo(i);
    return !!active(i);
  }, [db, plans]);
  const manage = useCallback(() => Purchases.showManageSubscriptions(), []);

  const ent = info ? active(info) : undefined;
  return (
    <Ctx.Provider value={{ pro: !!ent || serverPro || (TESTER_ALLOWED && tester), available, plans, expires: ent?.expirationDate, willRenew: ent?.willRenew, buy, restore, manage, tester: TESTER_ALLOWED && tester && !ent && !serverPro, setTester, lifetime: (!!ent && !ent.expirationDate) || (serverPro && serverLife), userId }}>
      {children}
    </Ctx.Provider>
  );
}

export const usePro = () => useContext(Ctx);

/** What Logged Pro adds. Shown on the paywall and in Settings. */
export const PRO_FEATURES: { title: string; text: string; needs?: CloudFeature[] }[] = [
  { title: 'Conditions forecast', text: 'Wind, swell, sea temperature and a go or no-go verdict for every dive site.' },
  { title: 'Cloud backup and sync', text: 'Your whole logbook backed up, encrypted so only your phones can read it, and on all your devices.', needs: ['backup'] },
  { title: 'Live buddy sync', text: 'Swap dives with your buddy over the internet, not just face to face.', needs: ['buddy'] },
  { title: 'Fish ID', text: 'Name the fish and marine life in your dive photos.', needs: ['fish'] },
  { title: 'Voice notes to text', text: 'Turn the voice note you recorded on the boat into dive notes.', needs: ['voice'] },
  { title: 'Garmin sync', text: 'New dives from your Garmin arrive on their own.', needs: ['garmin'] },
  { title: 'Dive shop stamps', text: 'Collect verified stamps from the dive centres you visit.', needs: ['stamps'] },
];

/** After restoring with a recovery code, the subscription service needs the restored key too. */
export async function proLogIn(key: string) {
  if (!apiKey()) return;
  try { await Purchases.logIn(key); } catch { /* not configured yet */ }
}
