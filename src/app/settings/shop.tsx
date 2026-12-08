import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { QrCode } from '@/components/qr';
import { Card, Field, H2, Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { getKv, setKv } from '@/lib/db';
import { identity, type Identity } from '@/lib/identity';
import { stampCode, today } from '@/lib/stamps-core';

/** Shop mode: a dive centre shows today's stamp for divers to scan. Free for shops. */
export default function ShopScreen() {
  const db = useSQLiteContext();
  const { width } = useWindowDimensions();
  const [me, setMe] = useState<Identity>();
  const [shop, setShop] = useState('');
  const [place, setPlace] = useState('');
  useEffect(() => {
    identity(db).then(setMe);
    getKv<{ name: string; place: string }>(db, 'shopMode', { name: '', place: '' }).then((s) => { setShop(s.name); setPlace(s.place); });
  }, [db]);
  const save = (name: string, p: string) => setKv(db, 'shopMode', { name, place: p });
  const date = today();
  const code = useMemo(() => (me && shop.trim() ? stampCode(shop, place, date, me.secret, me.key) : ''), [me, shop, place, date]);

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      <Text style={ui.h1} accessibilityRole="header">Shop mode</Text>
      <Muted>For dive centres. Show this stamp after a dive and divers scan it into their Logged stamp passport. It changes every day.</Muted>
      <Card style={{ gap: 4 }}>
        <Field label="Dive centre name" value={shop} onChange={(v) => { setShop(v); save(v, place); }} placeholder="e.g. Blue Water Divers" />
        <Field label="Town or area" value={place} onChange={(v) => { setPlace(v); save(shop, v); }} placeholder="e.g. Sodwana Bay" />
      </Card>
      {code ? (
        <View style={{ alignItems: 'center', gap: 8 }}>
          <QrCode value={code} size={Math.min(width - 40, 340)} />
          <Muted>{shop} · {new Date().toLocaleDateString()}</Muted>
        </View>
      ) : null}
      <Card style={{ gap: 6 }}>
        <H2>Get your stamps verified</H2>
        <Muted>Stamps show as verified once we’ve checked your dive centre. Send us your centre’s name and this shop ID:</Muted>
        <Text selectable style={{ color: C.text, fontFamily: 'Menlo', fontSize: 13 }}>{me?.key ?? ''}</Text>
      </Card>
    </ScrollView>
  );
}
