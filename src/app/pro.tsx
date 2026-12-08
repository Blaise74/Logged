import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button, Card, H2, Muted, s as ui } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { NavCard } from '@/components/nav-card';
import { cloudFeatures } from '@/lib/cloud/client';
import type { CloudFeature } from '@/lib/cloud/config';
import { PRO_FEATURES, usePro, type Plan } from '@/lib/pro';

const store = Platform.OS === 'ios' ? 'Apple ID' : 'Google Play';

/** The Logged Pro page: what it adds, the plans, and the terms the stores ask for. */
export default function ProScreen() {
  const { pro, available, plans, expires, willRenew, buy, restore, manage, tester, setTester, lifetime, userId } = usePro();
  const [chosen, setChosen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const plan = plans.find((p) => p.id === chosen) ?? plans[0];
  const [live, setLive] = useState<Record<CloudFeature, boolean> | null>(null);
  useEffect(() => { cloudFeatures().then(setLive); }, []);
  const ready = (f: (typeof PRO_FEATURES)[number]) => !f.needs || f.needs.every((n) => live?.[n]);
  const now = PRO_FEATURES.filter(ready);
  const soon = PRO_FEATURES.filter((f) => !ready(f));

  const onBuy = async (p: Plan) => {
    setBusy(true);
    try {
      if ((await buy(p)) === 'bought') Alert.alert('Welcome to Logged Pro', 'Thanks for supporting Logged. Your Pro features are on.');
    } catch {
      Alert.alert('That didn’t go through', 'Nothing was charged. Please try again in a moment.');
    } finally { setBusy(false); }
  };
  const onRestore = async () => {
    setBusy(true);
    try {
      const ok = await restore();
      Alert.alert(ok ? 'Logged Pro restored' : 'No subscription found', ok ? 'Your Pro features are on.' : `We found no Logged Pro subscription on this ${store}.`);
    } catch {
      Alert.alert('Couldn’t reach the store', 'Please check your connection and try again.');
    } finally { setBusy(false); }
  };

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
      <Text style={ui.h1} accessibilityRole="header">Logged Pro</Text>
      <Muted>Your logbook stays free, on your phone, for good. Pro adds the features that need the internet, and pays for the servers behind them.</Muted>

      <Card style={{ gap: 12 }}>
        <H2>Included in Pro</H2>
        {now.map((f) => <Feature key={f.title} {...f} />)}
        {soon.length > 0 && <>
          <Text style={[st.label, { marginTop: 6 }]}>COMING TO PRO</Text>
          {soon.map((f) => <Feature key={f.title} {...f} muted />)}
          <Muted style={{ fontSize: 13 }}>These are on the way. They’ll switch on for Pro members as each one is ready, at no extra cost.</Muted>
        </>}
      </Card>

      {pro && (
        <View style={{ gap: 10 }}>
          <NavCard href="/cloud" title="Backup, sync and Garmin" sub="Your logbook on all your phones" />
          <NavCard href="/me/buddies" title="Dives from buddies" sub="Swap dives over the internet" />
          <NavCard href="/me/stamps" title="Dive shop stamps" sub="Your stamp passport" />
        </View>
      )}
      {tester ? (
        <Card style={{ gap: 10 }}>
          <H2>Tester Pro is on</H2>
          <Muted>Every Pro screen is unlocked on this phone for testing. Features that need an online service say so until that service is set up. Test builds only: store builds don’t have this switch.</Muted>
          <Button title="Turn tester Pro off" kind="ghost" onPress={() => setTester(false)} />
        </Card>
      ) : pro ? (
        <Card style={{ gap: 10 }}>
          <H2>{lifetime ? 'You have Pro for life' : 'You’re a Pro member'}</H2>
          <Muted>{lifetime ? 'No subscription, nothing to renew. Thank you!' : expires ? `${willRenew ? 'Renews' : 'Ends'} on ${new Date(expires).toLocaleDateString()}.` : 'Thanks for supporting Logged.'}</Muted>
          {!lifetime && <Button title="Manage subscription" kind="ghost" onPress={manage} />}
        </Card>
      ) : !available ? (
        <Card style={{ gap: 8 }}>
          <H2>Coming soon</H2>
          <Muted>Logged Pro isn’t on sale yet. Everything else in Logged is free to use.</Muted>
        </Card>
      ) : (
        <View style={{ gap: 10 }}>
          {plans.map((p) => {
            const on = p.id === plan?.id;
            return (
              <Pressable key={p.id} onPress={() => setChosen(p.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[st.plan, on && { borderColor: C.cyan, backgroundColor: C.cardHi }]}>
                <View style={{ flex: 1 }}>
                  <Text style={st.planTitle}>{p.period === 'year' ? 'Yearly' : p.period === 'month' ? 'Monthly' : 'For life'}</Text>
                  {p.trial && <Text style={{ color: C.sand, fontWeight: '600' }}>{p.trial}</Text>}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={st.planTitle}>{p.price}{p.period !== 'life' && <Text style={{ fontSize: 14, color: C.muted }}> / {p.period}</Text>}</Text>
                  {p.period === 'life' && <Muted style={{ fontSize: 13 }}>Pay once</Muted>}
                  {p.perMonth && <Muted style={{ fontSize: 13 }}>{p.perMonth} a month</Muted>}
                </View>
              </Pressable>
            );
          })}
          {busy ? <ActivityIndicator color={C.cyan} style={{ padding: 14 }} /> : plan && (
            <Button title={plan.period === 'life' ? `Buy Pro for life, ${plan.price}` : plan.trial ? 'Start free trial' : `Subscribe for ${plan.price} a ${plan.period}`} onPress={() => onBuy(plan)} />
          )}
          {plan?.period === 'life' ? (
          <Muted style={{ fontSize: 12, lineHeight: 17 }}>A single payment of {plan.price}, charged to your {store}. No subscription and nothing renews.</Muted>
          ) : <Muted style={{ fontSize: 12, lineHeight: 17 }}>
            {plan?.trial ? `After the ${plan.trial}, ` : ''}Logged Pro costs {plan?.price} a {plan?.period}, charged to your {store}. It renews automatically unless you cancel at least 24 hours before the end of the period. You can cancel any time in your {store} subscription settings. Unused trial time ends when you subscribe.
          </Muted>}
        </View>
      )}

      {userId && (
        <Text style={{ fontSize: 12, color: C.muted }} selectable>Your Pro ID: {userId}</Text>
      )}
      <View style={st.links}>
        {!pro && available && <Link title="Restore purchases" onPress={onRestore} />}
        <Link title="Terms of use" onPress={() => router.push('/legal/terms')} />
        <Link title="Privacy policy" onPress={() => router.push('/legal/privacy')} />
      </View>
    </ScrollView>
  );
}

function Feature({ title, text, muted }: { title: string; text: string; muted?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ color: muted ? C.muted : C.cyan, fontSize: 16, lineHeight: 22 }}>{muted ? '○' : '✓'}</Text>
      <View style={{ flex: 1 }}>
        <Text style={{ color: muted ? C.soft : C.text, fontWeight: '700', fontSize: 16 }}>{title}</Text>
        <Muted>{text}</Muted>
      </View>
    </View>
  );
}

function Link({ title, onPress }: { title: string; onPress: () => void }) {
  return <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8}><Text style={{ color: C.cyan, fontWeight: '600' }}>{title}</Text></Pressable>;
}

const st = themed(() => StyleSheet.create({
  label: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card },
  planTitle: { color: C.text, fontSize: 18, fontWeight: '700' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 22, paddingTop: 8 },
}));
