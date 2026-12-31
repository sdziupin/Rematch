import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { arenaTint, Bubble, FocusLines, HealthBar } from '../../src/components/Arena';
import { Button } from '../../src/components/Button';
import { confirmAction, showToast } from '../../src/components/Dialogs';
import { headroom, Monster } from '../../src/components/Monster';
import { Text } from '../../src/components/Text';
import { Screen } from '../../src/components/ui';
import { banter } from '../../src/content/monsters';
import { getWorkoutById } from '../../src/db/repository';
import type { WorkoutRow } from '../../src/db/schema';
import { battleMood, battleStyle, damageFor, finalMood, healthOf } from '../../src/domain/battle';
import { restoreTimerFromElapsed } from '../../src/domain/timer';
import type { ActiveWorkoutState } from '../../src/domain/types';
import { formatDuration, relativeDay } from '../../src/domain/utils';
import { normalizeState } from '../../src/engine/workoutEngine';
import { afterSessionEnded } from '../../src/services/sessionEffects';
import { dropSplash } from '../../src/services/splash';
import { abandonSession, finishSession, getActiveSession, getCheckpoints } from '../../src/services/sessionService';
import { useWorkoutStore } from '../../src/store/workoutStore';
import { colors, elevation, makeStyles, radius, readable, spacing, typography, withAlpha } from '../../src/theme';

const MONSTER = 190;

interface Pending {
  sessionId: string;
  workout: WorkoutRow | null;
  updatedAt: number;
  elapsed: number;
  state: ActiveWorkoutState;
  opponentSessionId: string | null;
}

export default function RecoveryScreen() {
  const styles = useStyles();
  const router = useRouter();
  const [info, setInfo] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const session = await getActiveSession();
      if (!session) {
        router.replace('/today');
        return;
      }
      const w = await getWorkoutById(session.workoutId);
      setInfo({
        sessionId: session.id,
        workout: w ?? null,
        updatedAt: session.updatedAt,
        elapsed: session.elapsedActiveMs,
        state: normalizeState(JSON.parse(session.currentStateJson) as ActiveWorkoutState),
        opponentSessionId: session.opponentSessionId,
      });
    })().catch(() => router.replace('/today'));
  }, [router]);

  useEffect(() => {
    if (info) dropSplash();
  }, [info]);

  if (!info) return <Screen>{null}</Screen>;

  /** One thing at a time, and never a button that spins for good. */
  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      console.error('[rematch] recovery failed', error);
      showToast('That did not work. Your fight is still saved, so try again.', { tone: 'error' });
      setBusy(false);
    }
  };

  const resume = async () => {
    let state = info.state;
    if (state.phase === 'completed') {
      // The app closed between the last movement and saving the result: it ended
      // at the cap, or at its last recorded checkpoint.
      const checkpoints = await getCheckpoints(info.sessionId);
      const endedAt =
        state.endedBy === 'time_cap' && state.timeCapMs != null
          ? state.timeCapMs
          : checkpoints.reduce((max, c) => Math.max(max, c.elapsedActiveMs), 0) || info.elapsed;
      await finishSession(info.sessionId, state, endedAt);
      afterSessionEnded(info.sessionId);
      router.replace({ pathname: '/workout/result', params: { sessionId: info.sessionId, fresh: '1' } });
      return;
    }
    // Resume paused: the athlete decides when the clock runs again.
    if (state.phase === 'active' || state.phase === 'switch' || state.phase === 'rest') state = { ...state, phase: 'paused', resumePhase: state.phase };
    const paused = state.phase === 'paused';
    const checkpoints = await getCheckpoints(info.sessionId);
    const timer = state.phase === 'countdown' ? undefined : restoreTimerFromElapsed(info.elapsed, paused);
    useWorkoutStore.getState().setSession(info.sessionId, state, info.opponentSessionId, timer, checkpoints);
    router.replace('/workout/active');
  };

  const end = async () => {
    const ok = await confirmAction({ title: 'End this workout?', message: 'It will be saved as unfinished.', confirmLabel: 'End workout', destructive: true });
    if (!ok) return;
    await attempt(async () => {
      await abandonSession(info.sessionId, info.state, info.elapsed);
      afterSessionEnded(info.sessionId);
      router.replace('/today');
    });
  };

  const { workout: w } = info;
  const name = w?.name ?? 'Workout';
  const color = w?.identityColor ?? colors.accent;
  const tint = readable(color);
  const style = battleStyle(w?.kind ?? 'benchmark');
  const health = healthOf(info.state, info.elapsed);
  // The app closed after the last movement: there is only the result left to look at.
  const over = info.state.phase === 'completed';
  const capped = over && info.state.scoring !== 'reps' && info.state.endedBy === 'time_cap';
  const mood = over ? finalMood(style, !capped) : battleMood(style, health.ratio, true);
  const line = !over ? 'paused' : capped ? 'capped' : style === 'fight' ? 'ko' : style === 'wake' ? 'awake' : 'asleep';
  const where = !over
    ? `is still ${style === 'fight' ? 'standing' : 'waiting'} where you left it`
    : capped
      ? 'was saved by the bell as the app closed'
      : `${style === 'fight' ? 'went down' : 'was done'} just as the app closed`;

  return (
    <Screen narrow scroll={false} contentStyle={styles.center}>
      <View style={[styles.arena, { backgroundColor: arenaTint(color, 0.13), borderColor: withAlpha(tint, 0.28) }]}>
        <FocusLines color={tint} y={42} inner={26} opacity={colors.scheme === 'light' ? 0.2 : 0.13} />
        <Bubble>{banter(line, info.sessionId)}</Bubble>
        <Monster workoutId={w?.id ?? ''} color={color} size={MONSTER} mood={mood} damage={damageFor(health.ratio)} alive style={{ marginTop: 12 - headroom(w?.id ?? '', color, mood) * MONSTER }} />
        <Text style={styles.name} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
          {name}
        </Text>
        <Text style={styles.sub}>{where}</Text>
        {over ? null : <HealthBar ratio={health.ratio} color={color} height={12} style={styles.bar} accessibilityLabel={`${Math.round((1 - health.ratio) * 100)}% done`} />}
        <Text style={styles.time}>
          {formatDuration(info.elapsed)} on the clock · last active {relativeDay(info.updatedAt).toLowerCase()}
        </Text>
      </View>
      <View style={styles.actions}>
        <Button title={over ? 'See the result' : info.opponentSessionId ? 'Resume the rematch' : 'Resume'} icon={over ? 'trophy' : 'play'} size="lg" onPress={() => void attempt(resume)} loading={busy} />
        {over ? null : <Button title="End workout" variant="ghost" onPress={end} disabled={busy} />}
      </View>
    </Screen>
  );
}

const useStyles = makeStyles(() => ({
  center: { justifyContent: 'center', gap: spacing.lg },
  arena: { alignItems: 'center', borderRadius: radius.xl + 6, borderWidth: 1, overflow: 'hidden', paddingVertical: spacing.lg, paddingHorizontal: spacing.lg, ...elevation(1) },
  name: { ...typography.display, fontSize: 40, lineHeight: 46, color: colors.text, textAlign: 'center' },
  sub: { ...typography.callout, color: colors.textSecondary, textAlign: 'center' },
  bar: { alignSelf: 'stretch', marginTop: spacing.lg },
  time: { ...typography.caption, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm },
  actions: { gap: spacing.sm },
}));
