import { Text, View } from 'react-native';
import { s as ui } from '@/components/ui';
import { C } from '@/constants/palette';

/** One paragraph; **text** is bold. */
function Para({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return (
    <Text style={{ color: C.soft, fontSize: 15, lineHeight: 22 }}>
      {parts.map((p, i) => (p.startsWith('**') ? <Text key={i} style={{ fontWeight: '700', color: C.text }}>{p.slice(2, -2)}</Text> : p))}
    </Text>
  );
}

/** A legal text: "## " lines are headings, "- " lines are bullets. */
export function LegalBody({ body }: { body: string }) {
  const blocks = body.split('\n').filter((l) => l.trim() !== '');
  return (
    <View style={{ gap: 10 }}>
      {blocks.map((l, i) =>
        l.startsWith('## ') ? <Text key={i} style={[ui.h2, { marginTop: 10 }]} accessibilityRole="header">{l.slice(3)}</Text>
        : l.startsWith('- ') ? <Para key={i} text={`•  ${l.slice(2)}`} />
        : <Para key={i} text={l} />)}
    </View>
  );
}
