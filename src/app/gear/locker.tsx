import { mediaUri } from '@/lib/media';
import { Image } from 'expo-image';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Button, Card, H1, H2, Muted, s as ui } from '@/components/ui';
import { C, themed } from '@/constants/palette';
import { CATEGORIES, diveCount, divesSinceService, matches, packProgress, serviceState, subtitle, weightOf, type GearItem } from '@/lib/gear';
import { today } from '@/lib/dates';
import { newId } from '@/lib/db';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';

const LEVEL = themed(() => ({ due: C.coral, soon: C.sand, ok: C.muted }));

export default function Locker() {
  const { dives } = useDives();
  const { items, kits, packs, lastKitId, saveKit, savePack } = useGear();
  const [q, setQ] = useState('');
  const now = today();
  const shown = items.filter((i) => matches(i, q));

  const newKit = async () => {
    const id = newId();
    await saveKit({ id, name: `Kit ${kits.length + 1}`, itemIds: [] });
    router.push({ pathname: '/gear/kit/[id]', params: { id } });
  };
  const newPack = async () => {
    const id = newId();
    await savePack({ id, name: 'Next trip', itemIds: [], packedIds: [], extras: [], limitKg: 23 });
    router.push({ pathname: '/gear/pack/[id]', params: { id } });
  };

  const row = (i: GearItem) => {
    const count = diveCount(i, kits, dives);
    const st = serviceState(i, divesSinceService(i, kits, dives), now);
    const inKits = kits.filter((k) => k.itemIds.includes(i.id)).map((k) => k.name);
    return (
      <Link key={i.id} href={{ pathname: '/gear/item/[id]', params: { id: i.id } }} asChild>
        <Pressable accessibilityRole="link" style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.line }}>
          {i.photo
            ? <Image source={{ uri: mediaUri(i.photo) }} style={{ width: 48, height: 48, borderRadius: 10 }} contentFit="cover" accessibilityIgnoresInvertColors />
            : <View style={{ width: 48, height: 48, borderRadius: 10, backgroundColor: C.cardHi }} />}
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.text, fontSize: 16, fontWeight: '600' }}>{i.name}</Text>
            <Muted>{[subtitle(i), inKits.join(', ')].filter(Boolean).join(' · ') || ' '}</Muted>
            {st && st.level !== 'ok' ? <Text style={{ color: LEVEL[st.level], fontSize: 13, fontWeight: '600' }}>{st.label}</Text> : null}
          </View>
          <Text style={{ color: C.muted, fontSize: 14 }}>{count} {count === 1 ? 'dive' : 'dives'}</Text>
        </Pressable>
      </Link>
    );
  };

  return (
    <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <View>
        <Muted>{items.length} {items.length === 1 ? 'item' : 'items'} · {kits.length} {kits.length === 1 ? 'kit' : 'kits'}</Muted>
        <H1>Gear locker</H1>
      </View>

      <H2>Kits</H2>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {kits.map((k) => (
          <Link key={k.id} href={{ pathname: '/gear/kit/[id]', params: { id: k.id } }} asChild>
            <Pressable accessibilityRole="link" style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, width: 170, gap: 4, borderWidth: 1, borderColor: k.id === lastKitId ? C.cyan : C.card }}>
              <Text style={{ color: C.text, fontSize: 16, fontWeight: '700' }} numberOfLines={1}>{k.name}</Text>
              <Muted>{k.itemIds.length} items{weightOf(k.itemIds, items) ? ` · ${weightOf(k.itemIds, items)} kg` : ''}</Muted>
              {k.id === lastKitId ? <Text style={{ color: C.cyan, fontSize: 12, fontWeight: '600' }}>Used for new dives</Text> : null}
            </Pressable>
          </Link>
        ))}
        <Pressable onPress={newKit} accessibilityRole="button" style={{ borderRadius: 16, padding: 14, width: 120, borderWidth: 1, borderStyle: 'dashed', borderColor: C.lineHi, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: C.cyan, fontWeight: '700' }}>+ New kit</Text>
        </Pressable>
      </ScrollView>
      <Muted>Pick a kit when you log a dive and every item in it gets the dive counted. Dives you import from your watch use your last kit.</Muted>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}><Button title="Snap gear" onPress={() => router.push({ pathname: '/gear/item/[id]', params: { id: 'new', photo: 'camera' } })} /></View>
        <View style={{ flex: 1 }}><Button title="Add by hand" kind="ghost" onPress={() => router.push({ pathname: '/gear/item/[id]', params: { id: 'new' } })} /></View>
      </View>

      <TextInput value={q} onChangeText={setQ} placeholder="Search name, brand or serial" placeholderTextColor={C.muted}
        accessibilityLabel="Search gear" style={ui.input} clearButtonMode="while-editing" />

      {items.length === 0 ? (
        <Card><Muted>Your locker is empty. Add your computer, regulator, suit and the rest, then group them into kits.</Muted></Card>
      ) : CATEGORIES.map((c) => {
        const list = shown.filter((i) => i.category === c.key);
        if (!list.length) return null;
        return (
          <Card key={c.key}>
            <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 }}>{c.label}</Text>
            {list.map(row)}
          </Card>
        );
      })}
      {items.length > 0 && shown.length === 0 ? <Muted>Nothing matches “{q}”.</Muted> : null}

      <H2>Packing lists</H2>
      {packs.map((p) => {
        const pr = packProgress(p, items);
        const over = p.limitKg !== undefined && pr.weightKg > p.limitKg;
        return (
          <Link key={p.id} href={{ pathname: '/gear/pack/[id]', params: { id: p.id } }} asChild>
            <Pressable accessibilityRole="link" style={{ backgroundColor: C.card, borderRadius: 16, padding: 14, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ color: C.text, fontSize: 16, fontWeight: '700', flexShrink: 1 }}>{p.name}</Text>
                <Text style={{ color: C.cyan, fontWeight: '700' }}>{pr.done} of {pr.total}</Text>
              </View>
              <View style={{ height: 6, backgroundColor: C.cardHi, borderRadius: 3 }}>
                <View style={{ height: 6, borderRadius: 3, backgroundColor: C.cyan, width: `${pr.total ? (pr.done / pr.total) * 100 : 0}%` }} />
              </View>
              <Muted>
                Bag {pr.weightKg} kg{p.limitKg ? ` of ${p.limitKg} kg` : ''}{over ? ' · over the limit' : ''}
                {pr.left.length ? ` · still to pack: ${pr.left.slice(0, 3).join(', ')}${pr.left.length > 3 ? '…' : ''}` : ''}
              </Muted>
            </Pressable>
          </Link>
        );
      })}
      <Button title="New packing list" kind="ghost" onPress={newPack} />
    </ScrollView>
  );
}
