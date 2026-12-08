import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Check, Field, Muted } from '@/components/ui';
import { C } from '@/constants/palette';
import { CATEGORIES, subtitle, weightOf } from '@/lib/gear';
import { useDives } from '@/lib/use-dives';
import { useGear } from '@/lib/use-gear';

export default function KitScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { dives } = useDives();
  const { items, kits, lastKitId, saveKit, removeKit, setLastKit } = useGear();
  const kit = kits.find((k) => k.id === id);
  const [name, setName] = useState(kit?.name ?? '');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!kit) return <View style={{ flex: 1, backgroundColor: 'transparent', padding: 20 }}><Muted>This kit has been removed.</Muted></View>;

  const toggle = (itemId: string) =>
    saveKit({ ...kit, itemIds: kit.itemIds.includes(itemId) ? kit.itemIds.filter((x) => x !== itemId) : [...kit.itemIds, itemId] });
  const used = dives.filter((d) => d.kitId === kit.id).length;
  const weight = weightOf(kit.itemIds, items);

  return (
    <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <Stack.Screen options={{ title: kit.name }} />
      <Card>
        <Field label="Kit name" value={name} onChange={setName} placeholder="Tropical kit" />
        {name.trim() && name.trim() !== kit.name ? <Button title="Save name" onPress={() => saveKit({ ...kit, name: name.trim() })} /> : null}
        <Muted>{kit.itemIds.length} items{weight ? ` · ${weight} kg` : ''} · used on {used} {used === 1 ? 'dive' : 'dives'}</Muted>
        {lastKitId === kit.id
          ? <Text style={{ color: C.cyan, fontWeight: '600' }}>Dives you import from your watch get this kit.</Text>
          : <Button title="Use this kit for new dives" kind="ghost" onPress={() => setLastKit(kit.id)} />}
      </Card>

      {items.length === 0 ? <Muted>Add gear to your locker first, then tick what goes in this kit.</Muted> : CATEGORIES.map((c) => {
        const list = items.filter((i) => i.category === c.key);
        if (!list.length) return null;
        return (
          <Card key={c.key}>
            <Text style={{ color: C.muted, fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5 }}>{c.label}</Text>
            {list.map((i) => <Check key={i.id} label={i.name} sub={subtitle(i)} on={kit.itemIds.includes(i.id)} onPress={() => toggle(i.id)} />)}
          </Card>
        );
      })}

      {confirmDelete ? (
        <Card style={{ borderColor: C.coral, borderWidth: 1 }}>
          <Text style={{ color: C.text, fontSize: 15 }}>Delete the {kit.name}? The gear stays in your locker, but the {used} dives logged with this kit stop counting towards it.</Text>
          <Button title="Delete kit" onPress={async () => { await removeKit(kit.id); router.back(); }} />
          <Button title="Keep it" kind="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : <Button title="Delete kit" kind="ghost" onPress={() => setConfirmDelete(true)} />}
    </ScrollView>
  );
}
