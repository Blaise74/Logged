import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { C } from '@/constants/palette';
import { migrate } from '@/lib/db';
import { DivesProvider } from '@/lib/use-dives';
import { GearProvider } from '@/lib/use-gear';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.nav, text: C.text, primary: C.cyan, border: C.line } };

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <SQLiteProvider databaseName="logged.db" onInit={migrate}>
        <DivesProvider>
          <GearProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.text, contentStyle: { backgroundColor: C.bg }, headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Logbook' }} />
            <Stack.Screen name="dive/[id]" options={{ title: '' }} />
            <Stack.Screen name="emergency" options={{ title: 'Emergency' }} />
            <Stack.Screen name="gear/index" options={{ title: '' }} />
            <Stack.Screen name="gear/locker" options={{ title: '' }} />
            <Stack.Screen name="gear/item/[id]" options={{ title: '' }} />
            <Stack.Screen name="gear/kit/[id]" options={{ title: '' }} />
            <Stack.Screen name="gear/pack/[id]" options={{ title: '' }} />
          </Stack>
          </GearProvider>
        </DivesProvider>
      </SQLiteProvider>
    </ThemeProvider>
  );
}
