import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { parseCoachLink } from '../domain/coach';
import { updatedLabel } from '../domain/healthView';
import { disconnectCoach, getLostCoach, setCoachShareHealth, syncWithCoach, type CoachConnection } from '../services/coachService';
import { useSettings } from '../store/settingsStore';
import { colors, elevation, makeStyles, radius, spacing, typography } from '../theme';
import { Button } from './Button';
import { FORGOTTEN, LINK_PROBLEM, syncProblem } from './coachText';
import { confirmAction, showToast } from './Dialogs';
import { Setting } from './Setting';
import { Text } from './Text';
import { Card, SectionTitle } from './ui';

const count = (n: number) => `${n} workout${n === 1 ? '' : 's'}`;

/** Profile › Coach: the connection to the coach's server, or the way to one. */
export function CoachSection({ connection, onChange }: { connection: CoachConnection | null; onChange: () => Promise<void> }) {
  const styles = useStyles();
  const healthSync = useSettings((s) => s.healthSync);
  const revision = useSettings((s) => s.revision);
  const [lost, setLost] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [busy, setBusy] = useState<'sync' | 'disconnect' | null>(null);
  const [share, setShare] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      void getLostCoach().then((host) => setLost(host !== null));
      // `revision` and a changed connection ask again.
    }, [revision, connection]),
  );

  const sync = async () => {
    setBusy('sync');
    const result = await syncWithCoach({ force: true });
    await onChange();
    setBusy(null);
    if (!result.ok) return showToast(syncProblem(result.reason), { tone: 'error' });
    const { installed, updated, rejected } = result;
    const news = [installed.length && `${count(installed.length)} arrived`, updated.length && `${count(updated.length)} updated`, rejected.length && `${count(rejected.length)} did not fit this version`].filter(Boolean).join(', ');
    showToast(news || 'Up to date', { tone: rejected.length ? 'info' : 'success' });
  };

  const toggleShare = async (on: boolean) => {
    setShare(on);
    await setCoachShareHealth(on);
    await syncWithCoach({ force: true });
    await onChange();
    setShare(null);
  };

  const disconnect = async () => {
    const ok = await confirmAction({
      title: 'Disconnect from your coach?',
      message: 'Your training is no longer sent and no new workouts arrive. The workouts already installed stay.',
      confirmLabel: 'Disconnect',
      destructive: true,
    });
    if (!ok) return;
    setBusy('disconnect');
    await disconnectCoach();
    await onChange();
    setBusy(null);
  };

  return (
    <View>
      <SectionTitle>Coach</SectionTitle>
      {connection ? (
        <Card style={styles.group}>
          <View style={styles.field}>
            <Text style={styles.title}>Connected to {connection.host}</Text>
            <Text style={styles.hint}>
              {connection.lastError ? syncProblem(connection.lastError) : connection.lastSyncAt ? updatedLabel(connection.lastSyncAt, Date.now()).replace('updated', 'Last synced') : 'Not synced yet.'}
            </Text>
          </View>
          {healthSync ? (
            <Setting
              label="Share Health data"
              hint="Daily steps, active energy, exercise minutes, weight, resting heart rate, sleep and other workouts."
              value={share ?? connection.shareHealth}
              onChange={(on) => void toggleShare(on)}
              disabled={share !== null || busy !== null}
            />
          ) : null}
          <View style={[styles.field, styles.row, styles.last]}>
            <Button title="Sync now" icon="sync" variant="secondary" size="sm" onPress={() => void sync()} loading={busy === 'sync'} disabled={busy !== null} style={styles.flex} />
            <Button title="Disconnect" variant="secondary" size="sm" onPress={() => void disconnect()} loading={busy === 'disconnect'} disabled={busy !== null} style={styles.flex} />
          </View>
        </Card>
      ) : (
        <Card style={styles.pitch}>
          {lost ? <Text style={styles.title}>{FORGOTTEN}</Text> : null}
          <Text style={styles.hint}>Connect to your coach’s server: they see your training, and the workouts they make for you appear under Workouts.</Text>
          <Button title="Paste link" variant="secondary" onPress={() => setPasting(true)} style={styles.pitchButton} />
        </Card>
      )}
      {pasting ? <PasteLink onClose={() => setPasting(false)} /> : null}
    </View>
  );
}

/** For whoever got the link as text. A wrong one is told here, where it can still be corrected. */
function PasteLink({ onClose }: { onClose: () => void }) {
  const styles = useStyles();
  const router = useRouter();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const go = () => {
    const link = parseCoachLink(text);
    if (!link.ok) return setProblem(LINK_PROBLEM[link.reason]);
    onClose();
    router.push({ pathname: '/coach', params: { v: '1', u: link.origin, c: link.code } });
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={styles.flex}>
        <Pressable style={styles.backdrop} onPress={onClose} accessible={false} focusable={false}>
          <Pressable style={styles.dialog} onPress={() => undefined} accessible={false} focusable={false} accessibilityViewIsModal aria-modal onAccessibilityEscape={onClose}>
            <Text style={styles.dialogTitle} accessibilityRole="header">
              Paste the link
            </Text>
            <Text style={styles.hint}>Your coach shows it next to the QR code. It starts with rematch://coach.</Text>
            <TextInput
              value={text}
              onChangeText={(next) => {
                setText(next);
                setProblem(null);
              }}
              placeholder="rematch://coach?…"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              returnKeyType="go"
              onSubmitEditing={go}
              keyboardAppearance={colors.scheme}
              selectionColor={colors.accent}
              accessibilityLabel="Link from your coach"
            />
            {problem ? (
              <Text style={styles.problem} accessibilityRole="alert">
                {problem}
              </Text>
            ) : null}
            <View style={styles.row}>
              <Button title="Cancel" variant="secondary" onPress={onClose} style={styles.flex} />
              <Button title="Continue" onPress={go} disabled={!text.trim()} style={styles.flex} />
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const useStyles = makeStyles(() => ({
  flex: { flex: 1 },
  group: { padding: 0, overflow: 'hidden' },
  field: { paddingHorizontal: spacing.md + 2, paddingVertical: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  last: { borderBottomWidth: 0 },
  row: { flexDirection: 'row', gap: spacing.sm },
  title: { ...typography.bodyStrong, color: colors.text },
  hint: { ...typography.caption, color: colors.textSecondary, marginTop: 1 },
  pitch: { gap: spacing.xs, padding: spacing.md + 2 },
  pitchButton: { marginTop: spacing.sm + 4 },
  backdrop: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  dialog: { width: '100%', maxWidth: 400, backgroundColor: colors.surface, borderRadius: radius.xl + 2, borderWidth: 1, borderColor: colors.scheme === 'light' ? colors.border : colors.borderStrong, padding: spacing.lg, gap: spacing.sm + 4, ...elevation(3) },
  dialogTitle: { ...typography.heading, color: colors.text },
  input: { ...typography.body, color: colors.text, minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: 14, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.surface },
  problem: { ...typography.caption, color: colors.danger },
}));
