import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { C } from '@/constants/palette';
import { migrate } from '@/lib/db';
import { DivesProvider } from '@/lib/use-dives';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: C.bg, card: C.nav, text: C.text, primary: C.cyan, border: C.line } };

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <SQLiteProvider databaseName="logged.db" onInit={migrate}>
        <DivesProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerStyle: { backgroundColor: C.bg }, headerTintColor: C.text, contentStyle: { backgroundColor: C.bg }, headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Logbook' }} />
            <Stack.Screen name="dive/[id]" options={{ title: '' }} />
            <Stack.Screen name="emergency" options={{ title: 'Emergency' }} />
          </Stack>
        </DivesProvider>
      </SQLiteProvider>
    </ThemeProvider>
  );
}
