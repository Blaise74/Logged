import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SQLiteProvider } from 'expo-sqlite';
import { setStatusBarStyle } from 'expo-status-bar';
import { Backdrop, Column } from '@/components/backdrop';
import { C, theme as currentTheme } from '@/constants/palette';
import { AppearanceProvider, baseOf, useAppearance } from '@/lib/appearance';
import { migrate } from '@/lib/db';
import { DivesProvider } from '@/lib/use-dives';
import { GearProvider } from '@/lib/use-gear';
import { PlannedProvider } from '@/lib/use-planned';
import { ResetBoundary } from '@/lib/reset';
import { ProProvider } from '@/lib/pro';
import { WelcomeGate } from '@/components/welcome-gate';
import { AutoSync } from '@/lib/cloud/auto-sync';
import { AppLock } from '@/lib/app-lock';

const navTheme = () => {
  const base = currentTheme().dark ? DarkTheme : DefaultTheme;
  return { ...base, colors: { ...base.colors, background: 'transparent', card: C.nav, text: C.text, primary: C.cyan, border: C.line } };
};

/** Every screen draws the chosen background under itself, so pushes slide a whole page in, background and all. */
function WithBackdrop({ children, wide }: { children: ReactNode; wide?: boolean }) {
  const { appearance } = useAppearance();
  return (
    <View style={{ flex: 1 }}>
      <Backdrop appearance={appearance} />
      {wide ? children : <Column>{children}</Column>}
    </View>
  );
}

/** Screens that use the whole width on iPad; the rest keep to a readable column. */
const FULL_WIDTH = new Set(['(tabs)', 'me/wrapped']);

/**
 * Night mode: a red filter over the whole app, so screens keep your night
 * vision on a dark boat deck. Multiply keeps blacks black and turns every
 * colour into a shade of red.
 */
function NightFilter() {
  const { night } = useAppearance();
  if (!night) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { backgroundColor: '#ff2a1a', mixBlendMode: 'multiply' }]} />
  );
}

function AppStack() {
  const { appearance } = useAppearance();
  return (
          <Stack screenLayout={({ children, route }) => <WithBackdrop wide={FULL_WIDTH.has(route.name)}>{children}</WithBackdrop>} screenOptions={{ headerStyle: { backgroundColor: baseOf(appearance) }, headerTintColor: C.text, contentStyle: { backgroundColor: 'transparent' }, headerBackButtonDisplayMode: 'minimal', statusBarStyle: currentTheme().dark ? 'light' : 'dark' }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Logbook', statusBarStyle: currentTheme().dark || currentTheme().header === 'band' ? 'light' : 'dark' }} />
            <Stack.Screen name="dive/[id]" options={{ title: '' }} />
            <Stack.Screen name="dive/after/[id]" options={{ title: '' }} />
            <Stack.Screen name="dive/share/[id]" options={{ title: '' }} />
            <Stack.Screen name="dive/replay/[id]" options={{ title: '' }} />
            <Stack.Screen name="dive/buddy/[id]" options={{ title: '' }} />
            <Stack.Screen name="dive/sign/[id]" options={{ title: '' }} />
            <Stack.Screen name="buddy/scan" options={{ title: '' }} />
            <Stack.Screen name="life" options={{ title: '' }} />
            <Stack.Screen name="emergency" options={{ title: 'Emergency' }} />
            <Stack.Screen name="gear/index" options={{ title: '' }} />
            <Stack.Screen name="gear/locker" options={{ title: '' }} />
            <Stack.Screen name="gear/item/[id]" options={{ title: '' }} />
            <Stack.Screen name="gear/kit/[id]" options={{ title: '' }} />
            <Stack.Screen name="gear/pack/[id]" options={{ title: '' }} />
            <Stack.Screen name="plan/sites" options={{ title: '' }} />
            <Stack.Screen name="plan/site/[id]" options={{ title: '' }} />
            <Stack.Screen name="settings/index" options={{ title: '' }} />
            <Stack.Screen name="settings/appearance" options={{ title: '' }} />
            <Stack.Screen name="legal/[doc]" options={{ title: '' }} />
            <Stack.Screen name="pro" options={{ title: '' }} />
            <Stack.Screen name="cloud" options={{ title: '' }} />
            <Stack.Screen name="account" options={{ title: '' }} />
            <Stack.Screen name="link" options={{ title: '' }} />
            <Stack.Screen name="export" options={{ title: '' }} />
            <Stack.Screen name="oauthredirect" options={{ headerShown: false, animation: 'none' }} />
            <Stack.Screen name="me/stamps" options={{ title: '' }} />
            <Stack.Screen name="settings/shop" options={{ title: '' }} />
            <Stack.Screen name="me/buddies" options={{ title: '' }} />
            <Stack.Screen name="me/certs" options={{ title: '' }} />
            <Stack.Screen name="me/challenges" options={{ title: '' }} />
            <Stack.Screen name="me/recap" options={{ title: '' }} />
            <Stack.Screen name="me/trips" options={{ title: '' }} />
            <Stack.Screen name="me/wrapped" options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }} />
          </Stack>
  );
}

/**
 * Redraws everything under it when the theme changes, so screens pick up the
 * new colours. Data providers sit above it and keep their state.
 */
function ThemedRoot({ children }: { children: ReactNode }) {
  const { themeId } = useAppearance();
  useEffect(() => { setStatusBarStyle(currentTheme().dark ? 'light' : 'dark'); }, [themeId]);
  return (
    <ThemeProvider key={themeId} value={navTheme()}>
      {children}
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
      <SQLiteProvider databaseName="logged.db" onInit={migrate}>
        <ProProvider>
        <ResetBoundary>
        <AppearanceProvider>
          <DivesProvider>
            <GearProvider>
            <PlannedProvider>
              <ThemedRoot>
              <View style={{ flex: 1 }}>
                <AppStack />
                <AutoSync />
                <WelcomeGate />
                <AppLock />
                <NightFilter />
              </View>
              </ThemedRoot>
            </PlannedProvider>
            </GearProvider>
          </DivesProvider>
        </AppearanceProvider>
        </ResetBoundary>
        </ProProvider>
      </SQLiteProvider>
  );
}
