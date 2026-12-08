import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Button, Card, Chip, Field, H2, Muted, Row } from '@/components/ui';
import { C } from '@/constants/palette';
import { cleanDate, num, today } from '@/lib/dates';
import { newId } from '@/lib/db';
import { CATEGORIES, diveCount, divesSinceService, monthYear, serviceState, type GearCategory, type GearItem } from '@/lib/gear';
import { useDives } from '@/lib/use-dives';
import { deletePhoto, keepPhoto, useGear } from '@/lib/use-gear';

const str = (n?: number) => (n === undefined ? '' : String(n));

export default function GearItemScreen() {
  const { id, photo: startWith } = useLocalSearchParams<{ id: string; photo?: string }>();
  const { dives } = useDives();
  const { items, kits, saveItem, removeItem, saveKit } = useGear();
  const existing = items.find((i) => i.id === id);
  const isNew = id === 'new';

  const [f, setF] = useState(() => ({
    name: existing?.name ?? '',
    category: (existing?.category ?? 'other') as GearCategory,
    brand: existing?.brand ?? '',
    model: existing?.model ?? '',
    serial: existing?.serial ?? '',
    bought: existing?.bought ?? '',
    weight: str(existing?.weightKg),
    prior: str(existing?.priorDives),
    notes: existing?.notes ?? '',
    everyDives: str(existing?.service?.everyDives),
    everyMonths: str(existing?.service?.everyMonths),
    last: existing?.service?.last ?? '',
    photo: existing?.photo,
    kitIds: kits.filter((k) => existing && k.itemIds.includes(existing.id)).map((k) => k.id),
  }));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));

  const count = existing ? diveCount(existing, kits, dives) : num(f.prior) ?? 0;

  const pickPhoto = async (camera: boolean) => {
    setProblem(null);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setProblem(camera ? 'Logged needs camera access to photograph gear. You can allow it in Settings.' : 'Logged needs photo access to pick a picture. You can allow it in Settings.');
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6, allowsEditing: true, aspect: [1, 1] };
    const res = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;
    try {
      const kept = keepPhoto(res.assets[0].uri);
      if (f.photo && f.photo !== existing?.photo) deletePhoto(f.photo);
      set({ photo: kept });
    } catch (e) {
      setProblem(`Couldn't save that photo: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  const launched = useRef(false);
  useEffect(() => {
    if (isNew && startWith === 'camera' && !launched.current) {
      launched.current = true;
      pickPhoto(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!isNew && !existing) return <View style={{ flex: 1, backgroundColor: C.bg, padding: 20 }}><Muted>This item is no longer in your locker.</Muted></View>;

  const save = async () => {
    if (!f.name.trim()) { setProblem('Give it a name first, like "Regulator set".'); return; }
    if (f.last.trim() && !cleanDate(f.last)) { setProblem('Write the last service date as YYYY-MM-DD.'); return; }
    if (f.bought.trim() && !cleanDate(f.bought)) { setProblem('Write the purchase date as YYYY, YYYY-MM or YYYY-MM-DD.'); return; }
    const everyDives = num(f.everyDives), everyMonths = num(f.everyMonths);
    const item: GearItem = {
      id: existing?.id ?? newId(),
      name: f.name.trim(),
      category: f.category,
      brand: f.brand.trim() || undefined,
      model: f.model.trim() || undefined,
      serial: f.serial.trim() || undefined,
      bought: cleanDate(f.bought),
      weightKg: num(f.weight),
      priorDives: num(f.prior) !== undefined ? Math.round(num(f.prior)!) : undefined,
      notes: f.notes.trim() || undefined,
      photo: f.photo,
      service: everyDives || everyMonths || f.last.trim()
        ? { everyDives: everyDives ? Math.round(everyDives) : undefined, everyMonths: everyMonths ? Math.round(everyMonths) : undefined, last: cleanDate(f.last) }
        : undefined,
    };
    if (existing?.photo && existing.photo !== item.photo) deletePhoto(existing.photo);
    await saveItem(item);
    for (const k of kits) {
      const has = k.itemIds.includes(item.id), want = f.kitIds.includes(k.id);
      if (has !== want) await saveKit({ ...k, itemIds: want ? [...k.itemIds, item.id] : k.itemIds.filter((x) => x !== item.id) });
    }
    router.back();
  };

  // Live preview of the service status from what's typed so far.
  const draft: GearItem | null = existing ? { ...existing, service: { everyDives: num(f.everyDives), everyMonths: num(f.everyMonths), last: cleanDate(f.last) } } : null;
  const since = draft ? divesSinceService(draft, kits, dives) : 0;
  const st = draft ? serviceState(draft, since, today()) : null;

  return (
    <ScrollView style={{ backgroundColor: C.bg }} contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 48 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
      <Stack.Screen options={{ title: isNew ? 'New gear' : existing!.name }} />

      <Card style={{ alignItems: 'center' }}>
        {f.photo
          ? <Image source={{ uri: f.photo }} style={{ width: 200, height: 200, borderRadius: 16 }} contentFit="cover" accessibilityLabel="Photo of this item" />
          : <Muted style={{ textAlign: 'center' }}>Add a photo of the item or its label, so you have the serial number for insurance and customs.</Muted>}
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          <View style={{ flex: 1 }}><Button title="Take photo" onPress={() => pickPhoto(true)} /></View>
          <View style={{ flex: 1 }}><Button title="From photos" kind="ghost" onPress={() => pickPhoto(false)} /></View>
        </View>
        {f.photo ? <Button title="Remove photo" kind="ghost" onPress={() => { if (f.photo !== existing?.photo) deletePhoto(f.photo!); set({ photo: undefined }); }} /> : null}
      </Card>

      {problem ? <Text style={{ color: C.coral, fontSize: 15 }}>{problem}</Text> : null}

      <Card>
        <Field label="Name" value={f.name} onChange={(v) => set({ name: v })} placeholder="Regulator set" />
        <Muted>Type</Muted>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {CATEGORIES.map((c) => <Chip key={c.key} label={c.label} on={f.category === c.key} onPress={() => set({ category: c.key })} />)}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Field label="Brand" value={f.brand} onChange={(v) => set({ brand: v })} />
          <Field label="Model" value={f.model} onChange={(v) => set({ model: v })} />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Field label="Serial number" value={f.serial} onChange={(v) => set({ serial: v })} />
          <Field label="Bought (YYYY-MM)" value={f.bought} onChange={(v) => set({ bought: v })} keyboard="numbers-and-punctuation" />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Field label="Weight in kg" value={f.weight} onChange={(v) => set({ weight: v })} keyboard="decimal-pad" placeholder="For bag weight" />
          <Field label="Dives before Logged" value={f.prior} onChange={(v) => set({ prior: v })} keyboard="number-pad" placeholder="e.g. 50" />
        </View>
        <Field label="Notes" value={f.notes} onChange={(v) => set({ notes: v })} multiline placeholder="O-rings greased 5 Dec, spare strap packed…" />
      </Card>

      <Card>
        <H2>Kits</H2>
        {kits.length === 0 ? <Muted>No kits yet. Make one in the locker, like “Tropical kit”.</Muted> : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {kits.map((k) => (
              <Chip key={k.id} label={k.name} on={f.kitIds.includes(k.id)}
                onPress={() => set({ kitIds: f.kitIds.includes(k.id) ? f.kitIds.filter((x) => x !== k.id) : [...f.kitIds, k.id] })} />
            ))}
          </View>
        )}
        {existing ? <Row left="Dives with this item" right={String(count)} /> : null}
      </Card>

      <Card>
        <H2>Service</H2>
        <Muted>Fill in either or both. Logged warns you by whichever comes first.</Muted>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Field label="Every … dives" value={f.everyDives} onChange={(v) => set({ everyDives: v })} keyboard="number-pad" placeholder="e.g. 100" />
          <Field label="Every … months" value={f.everyMonths} onChange={(v) => set({ everyMonths: v })} keyboard="number-pad" placeholder="e.g. 12" />
        </View>
        <Field label="Last serviced (YYYY-MM-DD)" value={f.last} onChange={(v) => { set({ last: v }); }} keyboard="numbers-and-punctuation" />
        {draft && cleanDate(f.last) ? <Muted>{since} logged {since === 1 ? 'dive' : 'dives'} since {monthYear(cleanDate(f.last)!)}.</Muted> : null}
        {st ? <Text style={{ color: st.level === 'due' ? C.coral : st.level === 'soon' ? C.sand : C.cyan, fontSize: 16, fontWeight: '700' }}>{st.label}</Text> : null}
        <Button title="Serviced today" kind="ghost" onPress={() => set({ last: today() })} />
      </Card>

      <Button title={isNew ? 'Add to locker' : 'Save'} onPress={save} />

      {!isNew && (confirmDelete ? (
        <Card style={{ borderColor: C.coral, borderWidth: 1 }}>
          <Text style={{ color: C.text, fontSize: 15 }}>Remove {existing!.name} from your locker and its kits? Your dives stay as they are.</Text>
          <Button title="Remove" onPress={async () => { await removeItem(existing!.id); router.back(); }} />
          <Button title="Keep it" kind="ghost" onPress={() => setConfirmDelete(false)} />
        </Card>
      ) : <Button title="Remove from locker" kind="ghost" onPress={() => setConfirmDelete(true)} />)}
    </ScrollView>
  );
}
