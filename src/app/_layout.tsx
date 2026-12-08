import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { Backdrop } from '@/components/backdrop';
import { C } from '@/constants/palette';
import { AppearanceProvider, baseOf, useAppearance } from '@/lib/appearance';
import { migrate } from '@/lib/db';
import { DivesProvider } from '@/lib/use-dives';
import { GearProvider } from '@/lib/use-gear';

const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, background: 'transparent', card: C.nav, text: C.text, primary: C.cyan, border: C.line } };

/** Every screen draws the chosen background under itself, so pushes slide a whole page in, background and all. */
function WithBackdrop({ children }: { children: ReactNode }) {
  const { appearance } = useAppearance();
  return (
    <View style={{ flex: 1 }}>
      <Backdrop appearance={appearance} />
      {children}
    </View>
  );
}

function AppStack() {
  const { appearance } = useAppearance();
  return (
          <Stack screenLayout={({ children }) => <WithBackdrop>{children}</WithBackdrop>} screenOptions={{ headerStyle: { backgroundColor: baseOf(appearance) }, headerTintColor: C.text, contentStyle: { backgroundColor: 'transparent' }, headerBackButtonDisplayMode: 'minimal' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Logbook' }} />
            <Stack.Screen name="dive/[id]" options={{ title: '' }} />
            <Stack.Screen name="dive/after/[id]" options={{ title: '' }} />
            <Stack.Screen name="life" options={{ title: '' }} />
            <Stack.Screen name="emergency" options={{ title: 'Emergency' }} />
            <Stack.Screen name="gear/index" options={{ title: '' }} />
            <Stack.Screen name="gear/locker" options={{ title: '' }} />
            <Stack.Screen name="gear/item/[id]" options={{ title: '' }} />
            <Stack.Screen name="gear/kit/[id]" options={{ title: '' }} />
            <Stack.Screen name="gear/pack/[id]" options={{ title: '' }} />
            <Stack.Screen name="settings/index" options={{ title: '' }} />
            <Stack.Screen name="settings/appearance" options={{ title: '' }} />
            <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
            <Stack.Screen name="me/buddies" options={{ title: '' }} />
            <Stack.Screen name="me/certs" options={{ title: '' }} />
            <Stack.Screen name="me/challenges" options={{ title: '' }} />
            <Stack.Screen name="me/recap" options={{ title: '' }} />
            <Stack.Screen name="me/trips" options={{ title: '' }} />
          </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider value={theme}>
      <SQLiteProvider databaseName="logged.db" onInit={migrate}>
        <AppearanceProvider>
          <DivesProvider>
            <GearProvider>
              <StatusBar style="light" />
              <AppStack />
            </GearProvider>
          </DivesProvider>
        </AppearanceProvider>
      </SQLiteProvider>
    </ThemeProvider>
  );
}
