import React, { useEffect } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useRouter, type ErrorBoundaryProps } from 'expo-router';
import { Text } from './Text';
import { dropSplash } from '../services/splash';
import { colors, fonts, makeStyles, radius, spacing, typography } from '../theme';

/** What went wrong, rather than the whole query it went wrong in. */
const reasonOf = (error: Error): string => (error.cause instanceof Error ? error.cause.message : error.message);

/**
 * What is left when a screen breaks. Plain views only: whatever broke must not be needed here.
 */
function Fallen({ error, title, body, actions }: { error: Error; title: string; body: string; actions: { label: string; onPress: () => void }[] }) {
  const styles = useStyles();
  useEffect(() => {
    dropSplash();
    console.error('[rematch] a screen broke', error);
  }, [error]);
  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.body}>{body}</Text>
      <View style={styles.actions}>
        {actions.map(({ label, onPress }, i) => (
          <Pressable key={label} onPress={onPress} accessibilityRole="button" style={[styles.button, i === 0 && styles.main]}>
            <Text style={[styles.label, i === 0 && styles.mainLabel]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.detail} selectable>
        {reasonOf(error)}
      </Text>
    </ScrollView>
  );
}

/** For the whole app. There may be nothing left to go back to. */
export function AppError({ error, retry }: ErrorBoundaryProps) {
  return <Fallen error={error} title="REMATCH tripped over its own cape" body="Your fights, medals and settings are safe on this device. Only the screen fell over." actions={[{ label: 'Get back up', onPress: () => (Platform.OS === 'web' ? window.location.reload() : void retry()) }]} />;
}

/** For one screen: the rest of the app is still standing. */
export function ScreenError({ error, retry }: ErrorBoundaryProps) {
  const router = useRouter();
  return (
    <Fallen
      error={error}
      title="This screen tripped over its own cape"
      body="Nothing you did is lost. Only this screen fell over."
      actions={[
        { label: 'Try again', onPress: () => void retry() },
        { label: 'Back to today', onPress: () => router.replace('/today') },
      ]}
    />
  );
}

/** In the middle of a fight. Every set was written down as it happened, so it can go on where it stopped. */
export function FightError({ error }: ErrorBoundaryProps) {
  const router = useRouter();
  return (
    <Fallen
      error={error}
      title="The arena lost its lights"
      body="Your fight is saved up to the last set. Pick it up where it stopped, or later from Today."
      actions={[
        { label: 'Back into the fight', onPress: () => router.replace('/workout/recovery') },
        { label: 'Later', onPress: () => router.replace('/today') },
      ]}
    />
  );
}

const useStyles = makeStyles(() => ({
  page: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  title: { ...typography.title, color: colors.text, textAlign: 'center', maxWidth: 420 },
  body: { ...typography.body, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.sm, maxWidth: 420 },
  actions: { alignSelf: 'stretch', maxWidth: 420, width: '100%', gap: spacing.sm + 2, marginTop: spacing.xl, marginHorizontal: 'auto' },
  button: { minHeight: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.surfaceRaised },
  main: { backgroundColor: colors.accent },
  label: { fontFamily: fonts.semibold, fontSize: 17, color: colors.text },
  mainLabel: { color: colors.onAccent },
  detail: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl, maxWidth: 420 },
}));
