import { Link, type Href } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { Muted } from '@/components/ui';
import { C } from '@/constants/palette';

/** A full-width row that opens another screen. Plain style objects: Link asChild drops function styles. */
export function NavCard({ href, title, sub, badge }: { href: Href; title: string; sub?: string; badge?: string }) {
  return (
    <Link href={href} asChild>
      <Pressable accessibilityRole="link" style={{ backgroundColor: C.card, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700' }}>{title}</Text>
          {sub ? <Muted>{sub}</Muted> : null}
        </View>
        {badge ? <Text style={{ color: C.cyan, fontSize: 15, fontWeight: '700' }}>{badge}</Text> : null}
        <Text style={{ color: C.muted, fontSize: 24 }}>›</Text>
      </Pressable>
    </Link>
  );
}
