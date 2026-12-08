import Constants from 'expo-constants';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import Purchases, { type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';

/** The entitlement id set up in RevenueCat for Logged Pro. */
export const ENTITLEMENT = 'pro';

/** RevenueCat's public SDK keys (safe to ship in the app). Empty until the store products exist. */
function apiKey(): string {
  const extra = (Constants.expoConfig?.extra ?? {}) as { revenuecat?: { ios?: string; android?: string } };
  return (Platform.OS === 'ios' ? extra.revenuecat?.ios : extra.revenuecat?.android) ?? '';
}

export interface Plan { id: string; pkg: PurchasesPackage; period: 'month' | 'year'; price: string; trial?: string; perMonth?: string }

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
}

const Ctx = createContext<ProCtx>({
  pro: false, available: false, plans: [],
  buy: async () => 'cancelled', restore: async () => false, manage: async () => {},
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
    const period = pkg.packageType === 'ANNUAL' ? 'year' : pkg.packageType === 'MONTHLY' ? 'month' : null;
    if (!period) continue;
    out.push({
      id: pkg.identifier, pkg, period, price: pkg.product.priceString, trial: trialText(pkg),
      perMonth: period === 'year' ? pkg.product.pricePerMonthString ?? undefined : undefined,
    });
  }
  return out.sort((a) => (a.period === 'year' ? -1 : 1));
}

export function ProProvider({ children }: { children: ReactNode }) {
  const [info, setInfo] = useState<CustomerInfo | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const key = apiKey();
    if (!key || Platform.OS === 'web') return;
    let live = true;
    try {
      Purchases.configure({ apiKey: key });
    } catch {
      return;
    }
    const onInfo = (i: CustomerInfo) => { if (live) setInfo(i); };
    Purchases.addCustomerInfoUpdateListener(onInfo);
    Purchases.getCustomerInfo().then(onInfo).catch(() => {});
    Purchases.getOfferings()
      .then((o) => { if (!live) return; const p = toPlans(o.current?.availablePackages ?? []); setPlans(p); setAvailable(p.length > 0); })
      .catch(() => { if (live) setAvailable(false); });
    return () => { live = false; Purchases.removeCustomerInfoUpdateListener(onInfo); };
  }, []);

  const buy = useCallback(async (plan: Plan) => {
    try {
      const { customerInfo } = await Purchases.purchasePackage(plan.pkg);
      setInfo(customerInfo);
      return active(customerInfo) ? 'bought' : 'cancelled';
    } catch (e) {
      if ((e as { userCancelled?: boolean }).userCancelled) return 'cancelled';
      throw e;
    }
  }, []);
  const restore = useCallback(async () => {
    const i = await Purchases.restorePurchases();
    setInfo(i);
    return !!active(i);
  }, []);
  const manage = useCallback(() => Purchases.showManageSubscriptions(), []);

  const ent = info ? active(info) : undefined;
  return (
    <Ctx.Provider value={{ pro: !!ent, available, plans, expires: ent?.expirationDate, willRenew: ent?.willRenew, buy, restore, manage }}>
      {children}
    </Ctx.Provider>
  );
}

export const usePro = () => useContext(Ctx);

/** What Logged Pro adds. Shown on the paywall and in Settings. */
export const PRO_FEATURES: { title: string; text: string; soon?: boolean }[] = [
  { title: 'Conditions forecast', text: 'Wind, swell, sea temperature and a go or no-go verdict for every dive site.' },
  { title: 'Garmin sync', text: 'New dives from your Garmin arrive on their own.', soon: true },
  { title: 'Cloud backup and sync', text: 'Your whole logbook safely backed up and on all your devices.', soon: true },
  { title: 'Live buddy sync', text: 'Swap dives with your buddy over the internet, not just face to face.', soon: true },
  { title: 'Fish ID and voice notes to text', text: 'Name the fish in your photos and turn voice notes into dive notes.', soon: true },
  { title: 'Dive shop stamps', text: 'Collect verified stamps from the dive centres you visit.', soon: true },
];
