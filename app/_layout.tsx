import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { Stack, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { useFonts } from 'expo-font';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { InterTight_600SemiBold, InterTight_700Bold } from '@expo-google-fonts/inter-tight';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { openExpoDriver } from '../src/db/expoDriver';
import { claimTab, takeOverTab } from '../src/db/tabLock';
import { localDateKey } from '../src/content/daily';
import { initDatabase } from '../src/db/seed';
import { getProfile } from '../src/db/repository';
import { configureCoach, syncWithCoach } from '../src/services/coachService';
import { coachTokens } from '../src/services/coachToken';
import { loadDeviceSettings } from '../src/services/deviceSettings';
import { initTheme } from '../src/services/themeService';
import { refreshGlances } from '../src/services/glanceService';
import { getCachedHealthSnapshot, refreshHealthSnapshot, syncRecentSessionsToHealth } from '../src/services/healthService';
import { configureNotifications, observeNotificationTaps } from '../src/services/notificationService';
import { settleRewards } from '../src/services/rewardService';
import { useSettings } from '../src/store/settingsStore';
import { useWorkoutStore } from '../src/store/workoutStore';
import { dropSplash, holdSplash } from '../src/services/splash';
import { syncWorkoutActivity } from '../src/widgets';
import { DialogHost } from '../src/components/Dialogs';
import { PictureHost } from '../src/components/PictureHost';
import { Button } from '../src/components/Button';
import { Text } from '../src/components/Text';
import { colors, spacing, makeStyles, useScheme } from '../src/theme';

type Boot = { status: 'loading' } | { status: 'ready' } | { status: 'error'; message: string } | { status: 'elsewhere' } | { status: 'no-storage' };

/** A screen that shows nothing by now is not going to: then whatever is there will do. */
const SPLASH_MAX_MS = 1500;

holdSplash();

export { AppError as ErrorBoundary } from '../src/components/ErrorScreen';

let bootPromise: Promise<'ready' | 'elsewhere' | 'no-storage'> | null = null;

function registerServiceWorker() {
  // Production web builds work offline after the first visit (see public/sw.js).
  if (Platform.OS !== 'web' || __DEV__ || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js').catch(() => undefined);
}

async function boot(): Promise<'ready' | 'elsewhere' | 'no-storage'> {
  registerServiceWorker();
  const tab = await claimTab();
  if (tab !== 'owner') return tab;
  const driver = await openExpoDriver();
  await initDatabase(driver);
  useSettings.getState().applyProfile(await getProfile());
  const device = await loadDeviceSettings();
  initTheme(device.appearance, device.accent);
  configureNotifications();
  configureCoach({
    tokens: coachTokens,
    // The coach asks at any time, not only after a visit to Progress.
    health: async () => (await refreshHealthSnapshot()) ?? (await getCachedHealthSnapshot()),
    app: {
      version: Constants.expoConfig?.version ?? '0.0.0',
      platform: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web',
    },
  });
  return 'ready';
}

export default function RootLayout() {
  const styles = useStyles();
  const scheme = useScheme();
  const [boot_, setBoot] = useState<Boot>({ status: 'loading' });
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    InterTight_600SemiBold,
    InterTight_700Bold,
  });

  const start = useCallback(() => {
    setBoot({ status: 'loading' });
    bootPromise ??= boot();
    bootPromise
      .then((status) => setBoot({ status }))
      .catch((error: unknown) => {
        bootPromise = null;
        console.error('[rematch] startup failed', error);
        setBoot({ status: 'error', message: error instanceof Error ? error.message : String(error) });
      });
  }, []);

  useEffect(() => {
    start();
  }, [start]);

  // Fonts that fail to load fall back to system fonts rather than blocking the app.
  const fontsReady = fontsLoaded || !!fontError;

  // The first screen takes the launch picture down itself, once it has something to show.
  const { status } = boot_;
  useEffect(() => {
    if (status === 'loading') return;
    if (status !== 'ready') {
      dropSplash();
      return;
    }
    if (!fontsReady) return;
    const t = setTimeout(dropSplash, SPLASH_MAX_MS);
    return () => clearTimeout(t);
  }, [status, fontsReady]);

  if (boot_.status === 'elsewhere') {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>REMATCH is open in another tab</Text>
        <Text style={styles.body}>Your data can only be open in one tab at a time.</Text>
        <Button title="Use REMATCH here" onPress={() => void takeOverTab()} style={{ marginTop: spacing.lg }} />
      </View>
    );
  }

  if (boot_.status === 'no-storage') {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Storage isn’t available</Text>
        <Text style={styles.body}>
          REMATCH keeps your workouts in this browser’s private storage, which this window doesn’t allow (private browsing often blocks it). Open REMATCH in a regular window.
        </Text>
      </View>
    );
  }

  if (boot_.status === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>REMATCH couldn’t start</Text>
        <Text style={styles.body}>Your local database failed to open. Nothing has been deleted.</Text>
        <Text style={styles.detail}>{boot_.message}</Text>
        <Button title="Try again" onPress={() => (Platform.OS === 'web' ? window.location.reload() : start())} style={{ marginTop: spacing.lg }} />
      </View>
    );
  }

  if (!fontsReady || boot_.status !== 'ready') {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.textMuted} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style={scheme === 'light' ? 'dark' : 'light'} />
      <PictureHost />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          // Native push on iOS (with a full-width swipe back); a soft rise elsewhere.
          animation: Platform.OS === 'ios' ? 'default' : 'fade_from_bottom',
          fullScreenGestureEnabled: true,
        }}
      >
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="(tabs)" options={{ animation: 'none' }} />
        <Stack.Screen name="challenge" options={{ presentation: 'modal' }} />
        <Stack.Screen name="workout/[id]" />
        <Stack.Screen name="workout/active" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="workout/result" options={{ gestureEnabled: false }} />
        <Stack.Screen name="workout/recovery" />
        <Stack.Screen name="opponent/[workoutId]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="exercise/[id]" />
        <Stack.Screen name="program/[id]" />
        <Stack.Screen name="builder" />
        <Stack.Screen name="coach" />
        <Stack.Screen name="recap" />
      </Stack>
      <DialogHost />
      <Glances />
    </SafeAreaProvider>
  );
}

/** Keeps the widget and reminders current, and opens what a tapped notification points at. */
function Glances() {
  const router = useRouter();
  const revision = useSettings((s) => s.revision);

  // Results, goal, week start, reminder settings, restores and erases all bump the revision.
  useEffect(() => {
    const t = setTimeout(() => void refreshGlances(), 300);
    return () => clearTimeout(t);
  }, [revision]);

  // Phones keep the app around overnight. A new day has a new monster, a new week and maybe
  // a broken streak, so every open screen reloads the first time it is looked at that day.
  useEffect(() => {
    let day = localDateKey();
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active') return;
      const today = localDateKey();
      if (today === day) {
        void refreshGlances();
        return;
      }
      day = today;
      useSettings.getState().touch();
    });
    return () => sub.remove();
  }, []);

  // The coach gets the latest training and hands over new workouts. Does nothing until the phone
  // is paired, and at most every 15 minutes after that.
  useEffect(() => {
    const t = setTimeout(() => void syncWithCoach(), 3000);
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void syncWithCoach();
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, []);

  useEffect(() => observeNotificationTaps((url) => router.navigate(url as Href)), [router]);

  // Fights from before there were stickers are judged once, out of everybody's way.
  useEffect(() => {
    const t = setTimeout(() => void settleRewards().catch((error) => console.warn('[rematch] rewards not settled', error)), 1500);
    return () => clearTimeout(t);
  }, []);

  // Whatever the Lock Screen still shows belongs to an app that was closed in the middle of a fight.
  useEffect(() => {
    if (!useWorkoutStore.getState().sessionId) void syncWorkoutActivity(null);
  }, []);

  // Catch up on anything that didn't reach Apple Health / Health Connect (access was off,
  // the phone was offline from the store's point of view). Quiet, once per launch.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const t = setTimeout(() => {
      if (useSettings.getState().healthSync) void syncRecentSessionsToHealth({ days: 14 }).catch(() => undefined);
    }, 6000);
    return () => clearTimeout(t);
  }, []);

  return null;
}

// Fonts may still be loading here, so these screens use the system font.
const useStyles = makeStyles(() => ({
  center: { flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.4, color: colors.text, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm, maxWidth: 420 },
  detail: { fontSize: 13, lineHeight: 18, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
}));
