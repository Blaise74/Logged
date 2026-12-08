import { useLocalSearchParams } from 'expo-router';
import { ScrollView, Text } from 'react-native';
import { Muted, s as ui } from '@/components/ui';
import { C } from '@/constants/palette';
import { DOCS, TITLES, type LegalDoc } from '@/lib/legal';

/** One paragraph; **text** is bold. */
function Para({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={{ color: C.soft, fontSize: 15, lineHeight: 22 }}>
      {parts.map((p, i) => (p.startsWith('**') ? <Text key={i} style={{ fontWeight: '700', color: C.text }}>{p.slice(2, -2)}</Text> : p))}
    </Text>
  );
}

/** A legal page: "## " lines are headings, "- " lines are bullets. */
export default function LegalScreen() {
  const { doc } = useLocalSearchParams<{ doc: LegalDoc }>();
  const body = DOCS[doc];
  if (!body) return <Muted style={{ padding: 20 }}>Page not found.</Muted>;
  const blocks = body.split('\n').filter((l) => l.trim() !== '');
  return (
    <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 60, gap: 10 }}>
      <Text style={ui.h1} accessibilityRole="header">{TITLES[doc]}</Text>
      {blocks.map((l, i) =>
        l.startsWith('## ') ? <Text key={i} style={[ui.h2, { marginTop: 10 }]} accessibilityRole="header">{l.slice(3)}</Text>
        : l.startsWith('- ') ? <Para key={i} text={`•  ${l.slice(2)}`} />
        : <Para key={i} text={l} />)}
    </ScrollView>
  );
}
