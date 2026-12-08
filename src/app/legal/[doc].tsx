import { useLocalSearchParams } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { LegalBody } from '@/components/legal-body';
import { Muted, s as ui } from '@/components/ui';
import { DOCS, TITLES, type LegalDoc } from '@/lib/legal';

export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: LegalDoc }>();
  const body = DOCS[doc];
  if (!body) return <Muted style={{ padding: 20 }}>Page not found.</Muted>;
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 10 }}>
      <Text style={ui.h1} accessibilityRole="header">{TITLES[doc]}</Text>
      <LegalBody body={body} />
    </ScrollView>
  );
}
