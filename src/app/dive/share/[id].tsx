import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { CARD_STYLES, H, ShareCard, W, type CardStyle } from '@/components/share-card';
import { Button, Chip, H1, Muted } from '@/components/ui';
import { shareView, type ViewRef } from '@/lib/share-image';
import { useDives } from '@/lib/use-dives';

export default function ShareDiveScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { dives } = useDives();
  const d = dives.find((x) => x.id === id);
  const photo = d?.photos?.[0]?.file;
  const [look, setLook] = useState<CardStyle>(photo ? 'photo' : 'ocean');
  const ref = useRef<ViewRef>(null);
  if (!d) return <View style={{ padding: 20 }}><Muted>Dive not found.</Muted></View>;

  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 16, paddingBottom: 60, alignItems: 'center' }}>
      <View style={{ alignSelf: 'stretch' }}><H1>Share this dive</H1></View>
      <View style={{ borderRadius: 20, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 16 }}>
        <ShareCard ref={ref} dive={d} look={look} photo={photo} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ alignSelf: 'stretch' }}>
        {photo ? <Chip label="My photo" on={look === 'photo'} onPress={() => setLook('photo')} /> : null}
        {CARD_STYLES.map((s) => <Chip key={s.id} label={s.name} on={look === s.id} onPress={() => setLook(s.id)} />)}
      </ScrollView>
      <View style={{ alignSelf: 'stretch', gap: 8 }}>
        <Button title="Share image" onPress={() => shareView(ref, H / W, 'Share your dive')} />
        <Muted style={{ textAlign: 'center' }}>Saved at Instagram&apos;s portrait size. Pick Instagram, Messages, or Save Image.</Muted>
      </View>
    </ScrollView>
  );
}
