import React, { useCallback, useState } from 'react';
import { Platform, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { Button } from '../../src/components/Button';
import { CoachSection } from '../../src/components/CoachSection';
import { confirmAction, showToast } from '../../src/components/Dialogs';
import { Icon } from '../../src/components/Icon';
import { Setting } from '../../src/components/Setting';
import { Text } from '../../src/components/Text';
import { Wordmark } from '../../src/components/Wordmark';
import { Card, ChipRow, Grid, Screen, ScreenHeader, SectionTitle } from '../../src/components/ui';
import { AppearancePicker } from '../../src/components/AppearancePicker';
import { PlanRows } from '../../src/components/PlanSteps';
import { getDriverInfo } from '../../src/db/client';
import { getProfile, updateProfile, type Profile } from '../../src/db/repository';
import { REMINDER_HOURS, hourLabel } from '../../src/domain/glance';
import { SWITCH_PACES, type SwitchPace } from '../../src/domain/sides';
import { plural } from '../../src/domain/utils';
import { useLayout } from '../../src/hooks/useLayout';
import { useLoadFailed } from '../../src/hooks/useLoadFailed';
import { answersFrom, startOver } from '../../src/services/athleteService';
import { BackupError, backupFileName, createBackup, parseBackup, restoreBackup, serializeBackup } from '../../src/services/backupService';
import { getCoachConnection, setCoachShareHealth, type CoachConnection } from '../../src/services/coachService';
import { haptic, playSound, prepareAudio, speak } from '../../src/services/cues';
import { saveDeviceSettings } from '../../src/services/deviceSettings';
import { HEALTH_PROVIDER, connectHealth, disconnectHealth, getHealthAvailability, isHealthSupported, openHealthApp, refreshHealthSnapshot, syncRecentSessionsToHealth } from '../../src/services/healthService';
import { askForNotifications } from '../../src/services/notificationAccess';
import { notificationsSupported } from '../../src/services/notificationService';
import { pickTextFile, saveTextFile } from '../../src/services/fileTransfer';
import { useSettings } from '../../src/store/settingsStore';
import { colors, spacing, typography, makeStyles } from '../../src/theme';

const COUNTDOWNS = [3, 5, 10] as const;
const REST_STEPS = [10, 15, 30] as const;
const OPPONENTS = ['best', 'last'] as const;
const SWITCH_LABELS: Record<SwitchPace, string> = { short: 'Short', normal: 'Normal', long: 'Long' };

export { ScreenError as ErrorBoundary } from '../../src/components/ErrorScreen';

export default function ProfileScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { isWide } = useLayout();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [coach, setCoach] = useState<CoachConnection | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const storage = getDriverInfo();
  const healthSync = useSettings((s) => s.healthSync);
  const restAlerts = useSettings((s) => s.restAlerts);
  const reminders = useSettings((s) => s.reminders);
  const reminderHour = useSettings((s) => s.reminderHour);
  const liveDemos = useSettings((s) => s.liveDemos);
  const restStepSec = useSettings((s) => s.restStepSec);
  const defaultOpponent = useSettings((s) => s.defaultOpponent);
  const switchPace = useSettings((s) => s.switchPace);
  const athlete = useSettings((s) => s.athlete);
  const weekStartsOn = useSettings((s) => s.weekStartsOn);
  const revision = useSettings((s) => s.revision);
  const healthSupported = isHealthSupported();

  const failed = useLoadFailed(!profile);
  const refresh = useCallback(async () => {
    const p = await getProfile();
    setProfile(p);
    useSettings.getState().applyProfile(p);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh().catch(failed);
    }, [refresh, failed]),
  );

  const refreshCoach = useCallback(async () => setCoach(await getCoachConnection()), []);
  useFocusEffect(
    useCallback(() => {
      void refreshCoach();
      // `revision` reloads after a restore or a sync that brought something.
    }, [refreshCoach, revision]),
  );

  const save = async (patch: Parameters<typeof updateProfile>[0]) => {
    setProfile((p) => (p ? ({ ...p, ...patch } as Profile) : p));
    await updateProfile(patch);
    await refresh();
  };

  if (!profile) return <Screen>{null}</Screen>;

  const exportData = async () => {
    setBusy('export');
    try {
      const backup = await createBackup();
      const outcome = await saveTextFile(backupFileName(), serializeBackup(backup));
      showToast(outcome === 'shared' ? 'Backup ready to save' : `Backup saved · ${plural(backup.data.results.length, 'result')}`, { tone: 'success' });
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Export failed', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const importData = async () => {
    setBusy('import');
    try {
      const text = await pickTextFile();
      if (!text) return;
      const backup = parseBackup(text);
      const ok = await confirmAction({
        title: 'Restore this backup?',
        message: `It replaces your current history with ${plural(backup.data.results.length, 'result')} from ${new Date(backup.exportedAt).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}. Export first if you want to keep what’s here.`,
        confirmLabel: 'Restore',
        destructive: true,
      });
      if (!ok) return;
      const { results } = await restoreBackup(backup);
      await refresh();
      useSettings.getState().touch();
      showToast(`Restored ${plural(results, 'result')}`, { tone: 'success' });
    } catch (error) {
      showToast(error instanceof BackupError ? error.message : 'That backup could not be restored.', { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const reset = async () => {
    const ok = await confirmAction({
      title: 'Erase everything?',
      message: 'Your results, personal bests, programs, custom workouts and your plan with all its answers are deleted from this device. This cannot be undone.',
      confirmLabel: 'Erase',
      destructive: true,
    });
    if (!ok) return;
    await startOver();
    router.replace('/onboarding');
  };

  const plan = (
    <View>
      <SectionTitle style={styles.first}>Your plan</SectionTitle>
      {athlete ? (
        <PlanRows answers={answersFrom(profile)} weekStartsOn={weekStartsOn} onOpen={(only) => router.push({ pathname: '/onboarding', params: { only } })} />
      ) : (
        <Card style={styles.pitch}>
          <Text style={styles.settingLabel}>Right now it fits anybody</Text>
          <Text style={styles.hint}>Six questions make it yours: your goal, your days, the equipment you have, and whatever your knees have to say about it.</Text>
          <Button title="Make this plan yours" onPress={() => router.push('/onboarding')} style={styles.pitchButton} />
        </Card>
      )}
    </View>
  );

  const behaviour = (
    <View>
      <SectionTitle>During a workout</SectionTitle>
      <Card style={styles.group}>
        <Setting
          label="Sound cues"
          hint="Countdown beeps and round chimes, mixed with your music."
          value={profile.soundEnabled}
          onChange={(v) => {
            void save({ soundEnabled: v }).then(() => {
              if (v) void prepareAudio().then(() => playSound('done'));
            });
          }}
        />
        <Setting
          label="Voice coach"
          hint="Announces each movement and rest. Monsters talk back between rounds."
          value={profile.voiceEnabled}
          onChange={(v) => {
            void save({ voiceEnabled: v }).then(() => v && speak('Voice coach on. Ten burpees.'));
          }}
        />
        <Setting
          label="Haptics"
          hint="Vibration on reps, rounds and countdowns."
          value={profile.hapticsEnabled}
          onChange={(v) => {
            void save({ hapticsEnabled: v }).then(() => v && haptic('success'));
          }}
        />
        <Setting label="Keep screen awake" hint="While a workout is running." value={profile.keepAwakeEnabled} onChange={(v) => save({ keepAwakeEnabled: v })} />
        <Setting
          label="Movement demos"
          hint="Show the animated demo of each movement while you work. Off gives the clock and the movement name more room."
          value={liveDemos}
          onChange={(v) => void saveDeviceSettings({ liveDemos: v })}
        />
        <Field label="Time to change sides">
          <ChipRow label="Time to change sides" options={SWITCH_PACES} value={switchPace} onChange={(v) => void saveDeviceSettings({ switchPace: v })} format={(v) => SWITCH_LABELS[v]} />
          <Text style={styles.hint}>When a timed movement works one side, the clock stops halfway for you to turn around. A little longer when that means getting off the floor.</Text>
        </Field>
        <Field label="Countdown">
          <ChipRow label="Countdown" options={COUNTDOWNS} value={(profile.countdownSec ?? 3) as (typeof COUNTDOWNS)[number]} onChange={(countdownSec) => save({ countdownSec })} format={(s) => `${s} seconds`} />
        </Field>
        <Field label="Extra rest button">
          <ChipRow label="Extra rest button" options={REST_STEPS} value={(REST_STEPS as readonly number[]).includes(restStepSec) ? (restStepSec as (typeof REST_STEPS)[number]) : 15} onChange={(v) => void saveDeviceSettings({ restStepSec: v })} format={(v) => `+${v} sec`} />
        </Field>
        <Field label="Rematch button races">
          <ChipRow label="Rematch button races" options={OPPONENTS} value={defaultOpponent} onChange={(v) => void saveDeviceSettings({ defaultOpponent: v })} format={(v) => (v === 'best' ? 'Your best' : 'Your last attempt')} />
        </Field>
        <Field label="Week starts on" last>
          <ChipRow label="Week starts on" options={[1, 0] as const} value={(profile.weekStartsOn ?? 1) as 0 | 1} onChange={(weekStartsOn) => save({ weekStartsOn })} format={(d) => (d === 1 ? 'Monday' : 'Sunday')} />
        </Field>
      </Card>
    </View>
  );

  const appearance = (
    <View>
      <SectionTitle>Appearance</SectionTitle>
      <Card>
        <AppearancePicker />
      </Card>
    </View>
  );


  const provider = HEALTH_PROVIDER ?? 'Health';
  const healthAvailability = getHealthAvailability();
  const deniedHint =
    Platform.OS === 'ios' ? 'Allow REMATCH in the Health app: Sharing › Apps › REMATCH' : 'Allow REMATCH in Health Connect: App permissions › REMATCH';

  const toggleHealth = async (on: boolean) => {
    if (!on) {
      await disconnectHealth();
      // Turning it on again one day is no answer to whether the coach may see it.
      await setCoachShareHealth(false);
      await refreshCoach();
      return;
    }
    try {
      const status = await connectHealth();
      if (status === 'authorized') {
        void refreshHealthSnapshot();
        haptic('success');
        showToast(`Workouts will be saved to ${provider}`, { tone: 'success' });
      } else if (status === 'denied') showToast(deniedHint, { tone: 'error', actionLabel: 'Open', onAction: () => void openHealthApp() });
      else if (healthAvailability !== 'available') showToast(healthAvailability === 'needsUpdate' ? 'Update Health Connect, then turn this on again.' : 'Install Health Connect, then turn this on again.', { tone: 'info' });
    } catch {
      showToast(`${provider} is not available right now.`, { tone: 'error' });
    }
  };

  const syncNow = async () => {
    setBusy('health');
    try {
      const { saved, failed } = await syncRecentSessionsToHealth();
      if (failed) showToast(`${saved} saved, ${failed} could not be written to ${provider}`, { tone: 'error' });
      else showToast(saved ? `${saved} workout${saved === 1 ? '' : 's'} saved to ${provider}` : `${provider} is up to date`, { tone: 'success' });
    } catch {
      showToast(`${provider} is not available right now.`, { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  /** Notification toggles share one permission; without it they stay off. */
  const toggleNotifications = async (patch: { restAlerts?: boolean; reminders?: boolean }) => {
    const on = Object.values(patch).some(Boolean);
    if (on && !(await askForNotifications())) return;
    await saveDeviceSettings(patch);
    if (on) haptic('success');
  };

  const connected = (healthSupported || notificationsSupported) && (
    <View>
      <SectionTitle>Health and phone</SectionTitle>
      <Card style={styles.group}>
        {healthSupported && (
          <>
            <Setting
              label={`Sync with ${provider}`}
              hint={
                Platform.OS === 'ios'
                  ? 'Finished workouts appear in Health and Fitness with the right workout type and their active time. Calories are estimated from your weight in Health, and heart rate from your Apple Watch shows on each result. Steps, energy, sleep and other training show on Progress.'
                  : healthAvailability === 'available'
                    ? 'Finished workouts are written to Health Connect, so Google Fit, Fitbit and other apps see them. Calories are estimated from your weight there, and heart rate from your watch shows on each result. Steps, energy, sleep and other training show on Progress.'
                    : 'Needs the Health Connect app from Google Play. Workouts then reach Google Fit, Fitbit and other apps, and steps, energy, sleep and other training show on Progress.'
              }
              value={healthSync}
              onChange={(v) => void toggleHealth(v)}
            />
            {healthSync && (
              <View style={[styles.field, styles.row]}>
                <Button title="Sync now" icon="sync" variant="secondary" size="sm" onPress={syncNow} loading={busy === 'health'} style={styles.flex} />
                <Button title={`Open ${Platform.OS === 'ios' ? 'Health' : 'Health Connect'}`} variant="secondary" size="sm" onPress={() => void openHealthApp()} style={styles.flex} />
              </View>
            )}
          </>
        )}
        {notificationsSupported && (
          <>
            <Setting
              label="Rest alerts"
              hint="A notification when a rest or timed interval ends while REMATCH is in the background."
              value={restAlerts}
              onChange={(v) => void toggleNotifications({ restAlerts: v })}
            />
            <Setting
              label="Training reminders"
              hint="A nudge on your fight days if you haven’t trained yet, until this week’s goal is met."
              value={reminders}
              onChange={(v) => void toggleNotifications({ reminders: v })}
            />
            {reminders && (
              <Field label="Remind me at">
                <ChipRow
                  options={REMINDER_HOURS}
                  value={reminderHour as (typeof REMINDER_HOURS)[number]}
                  onChange={(h) => void saveDeviceSettings({ reminderHour: h })}
                  format={hourLabel}
                />
              </Field>
            )}
          </>
        )}
        {Platform.OS === 'ios' && (
          <View style={[styles.field, styles.fieldLast, styles.storage]}>
            <Icon name="info" size={17} color={colors.textMuted} />
            <Text style={styles.hint}>Add the REMATCH widget to your Home Screen or Lock Screen to see this week at a glance. A running workout shows on the Lock Screen and in the Dynamic Island.</Text>
          </View>
        )}
      </Card>
    </View>
  );

  const data = (
    <View>
      <SectionTitle>Your data</SectionTitle>
      <Card style={styles.group}>
        <View style={[styles.field, styles.storage]}>
          <Icon name="info" size={17} color={colors.textMuted} />
          <Text style={styles.hint}>Stored {storage?.description ?? 'on this device'}. {coach ? 'Your coach gets a copy of your training.' : 'No account, no server.'} Export a backup to move it.</Text>
        </View>
        <View style={[styles.field, styles.fieldLast, styles.row]}>
          <Button title="Export" icon="download" variant="secondary" onPress={exportData} loading={busy === 'export'} style={styles.flex} />
          <Button title="Import" icon="upload" variant="secondary" onPress={importData} loading={busy === 'import'} style={styles.flex} />
        </View>
      </Card>
      <Button title="Erase all data" variant="ghost" onPress={reset} style={styles.erase} />
    </View>
  );

  const about = (
    <View>
      <SectionTitle>About</SectionTitle>
      <Card style={styles.about}>
        <Wordmark size={14} />
        <Text style={styles.hint}>Warm up first, scale anything that hurts, and stop if you feel sharp pain. REMATCH does not provide medical advice.</Text>
        <Text style={styles.version}>Version {Constants.expoConfig?.version ?? ''} · MIT licensed · Original animations and sounds</Text>
      </Card>
    </View>
  );

  return (
    <Screen>
      <ScreenHeader title="Profile" />
      {isWide ? (
        <Grid columns={2} gap={spacing.lg}>
          <View>
            {plan}
            {appearance}
            {about}
          </View>
          <View style={styles.second}>
            {behaviour}
            {connected}
            <CoachSection connection={coach} onChange={refreshCoach} />
            {data}
          </View>
        </Grid>
      ) : (
        <View>
          {plan}
          {behaviour}
          {connected}
          {appearance}
          <CoachSection connection={coach} onChange={refreshCoach} />
          {data}
          {about}
        </View>
      )}
    </Screen>
  );
}

function Field({ label, last, children }: { label: string; last?: boolean; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.field, last && styles.fieldLast]}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  first: { marginTop: 0 },
  /** The first title of the other column sits level with ours. */
  second: { marginTop: -spacing.xl },
  group: { padding: 0, overflow: 'hidden' },
  field: { gap: spacing.sm + 2, paddingHorizontal: spacing.md + 2, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  fieldLast: { borderBottomWidth: 0 },
  label: { ...typography.overline, color: colors.textMuted },
  pitch: { gap: spacing.xs, padding: spacing.md + 2 },
  pitchButton: { marginTop: spacing.sm + 4 },
  settingLabel: { ...typography.bodyStrong, color: colors.text },
  hint: { ...typography.caption, color: colors.textSecondary, flex: 1, marginTop: 1 },
  storage: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm + 2 },
  row: { flexDirection: 'row', gap: spacing.sm },
  erase: { alignSelf: 'flex-start', marginTop: spacing.sm, marginLeft: -6 },
  about: { gap: spacing.sm + 4 },
  version: { ...typography.caption, color: colors.textMuted },
}));
