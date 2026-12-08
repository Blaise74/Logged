import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Check, Chip, Field, H2, Muted, Tile } from '@/components/ui';
import { C } from '@/constants/palette';
import { num } from '@/lib/dates';
import { packProgress, subtitle, type PackList } from '@/lib/gear';
import { useGear } from '@/lib/use-gear';

export default function PackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, kits, packs, savePack, removePack } = useGear();
  const p = packs.find((x) => x.id === id);
  const [name, setName] = useState(p?.name ?? '');
  const [limit, setLimit] = useState(p?.limitKg !== undefined ? String(p.limitKg) : '');
  const [extra, setExtra] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!p) return <View style={{ flex: 1, backgroundColor: 'transparent', padding: 20 }}><Muted>This packing list has been removed.</Muted></View>;

  const save = (patch: Partial<PackList>) => savePack({ ...p, ...patch });
  const pr = packProgress(p, items);
  const inList = items.filter((i) => p.itemIds.includes(i.id));
  const notIn = items.filter((i) => !p.itemIds.includes(i.id));
  const over = p.limitKg !== undefined && pr.weightKg > p.limitKg;
  const togglePacked = (itemId: string) =>
    save({ packedIds: p.packedIds.includes(itemId) ? p.packedIds.filter((x) => x !== itemId) : [...p.packedIds, itemId] });

  return (
    <ScrollView style={{ backgroundColor: 'transparent' }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <Stack.Screen options={{ title: p.name }} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Tile label="Packed" value={`${pr.done} of ${pr.total}`} />
        <Tile label="Bag weight" value={`${pr.weightKg} kg`} />
        <Tile label="Airline limit" value={p.limitKg !== undefined ? `${p.limitKg} kg` : '—'} />
      </View>
      {over ? <Text style={{ color: C.coral, fontSize: 15, fontWeight: '600' }}>{Math.round((pr.weightKg - p.limitKg!) * 10) / 10} kg over the limit.</Text> : null}
      <Muted>Bag weight adds up the packed items that have a weight set in the locker.</Muted>

      <Card>
        <H2>In the bag</H2>
        {inList.length === 0 && p.extras.length === 0 ? <Muted>Nothing on the list yet. Add a whole kit or single items below.</Muted> : null}
        {inList.map((i) => (
          <Check key={i.id} label={i.name} sub={[subtitle(i), i.weightKg ? `${i.weightKg} kg` : '', i.serial ? `S/N ${i.serial}` : ''].filter(Boolean).join(' · ')}
            on={p.packedIds.includes(i.id)} onPress={() => togglePacked(i.id)} />
        ))}
        {p.extras.map((e, n) => (
          <Check key={`x${n}`} label={e.text} on={e.packed}
            onPress={() => save({ extras: p.extras.map((x, k) => (k === n ? { ...x, packed: !x.packed } : x)) })} />
        ))}
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
          <Field label="Something else to bring" value={extra} onChange={setExtra} placeholder="Defog, spare O-rings…" />
          <View style={{ width: 90 }}>
            <Button title="Add" kind="ghost" disabled={!extra.trim()} onPress={() => { save({ extras: [...p.extras, { text: extra.trim(), packed: false }] }); setExtra(''); }} />
          </View>
        </View>
      </Card>

      {kits.length > 0 && (
        <Card>
          <H2>Add a kit</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {kits.map((k) => (
              <Chip key={k.id} label={`+ ${k.name}`} on={false}
                onPress={() => save({ itemIds: [...p.itemIds, ...k.itemIds.filter((x) => !p.itemIds.includes(x))] })} />
            ))}
          </View>
        </Card>
      )}

      {notIn.length > 0 && (
        <Card>
          <H2>Add from the locker</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {notIn.map((i) => <Chip key={i.id} label={`+ ${i.name}`} on={false} onPress={() => save({ itemIds: [...p.itemIds, i.id] })} />)}
          </View>
        </Card>
      )}

      {inList.length > 0 && (
        <Card>
          <H2>Take off the list</H2>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {inList.map((i) => (
              <Chip key={i.id} label={`− ${i.name}`} on={false}
                onPress={() => save({ itemIds: p.itemIds.filter((x) => x !== i.id), packedIds: p.packedIds.filter((x) => x !== i.id) })} />
            ))}
            {p.extras.map((e, n) => <Chip key={`x${n}`} label={`− ${e.text}`} on={false} onPress={() => save({ extras: p.extras.filter((_, k) => k !== n) })} />)}
          </View>
        </Card>
      )}

      <Card>
        <Field label="List name" value={name} onChange={setName} placeholder="Lembeh, March" />
        <Field label="Airline limit in kg" value={limit} onChange={setLimit} keyboard="decimal-pad" />
        <Button title="Save" kind="ghost" disabled={!name.trim()} onPress={() => save({ name: name.trim(), limitKg: num(limit) })} />
        <Button title="Unpack everything" kind="ghost" onPress={() => save({ packedIds: [], extras: p.extras.map((e) => ({ ...e, packed: false })) })} />
      </Card>

      {confirmDelete ? (
        <Card style={{ borderColor: C.coral, borderWidth: 1 }}>
          <Text style={{ color: C.text, fontSize: 15 }}>Delete this packing list? Your gear stays in the locker.</Text>
          <Button title="Delete list" onPress={async () => { await removePack(p.id); router.back(); }} />
          <Button title="Keep it" kind="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : <Button title="Delete packing list" kind="ghost" onPress={() => setConfirmDelete(true)} />}
    </ScrollView>
  );
}
