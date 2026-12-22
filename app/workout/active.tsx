import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Redirect, useNavigation, useRouter, type Href } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Button, IconButton } from '../../src/components/Button';
import { ExerciseAnimation } from '../../src/components/ExerciseAnimation';
import { RematchBar, TimerDisplay } from '../../src/components/RematchBar';
import { RaceRails } from '../../src/components/RaceRails';
import { Bump, fadeIn, popIn, ProgressRing, riseIn, useFlash } from '../../src/components/motion';
import { confirmAction, isConfirmOpen } from '../../src/components/Dialogs';
import { Icon } from '../../src/components/Icon';
import { StepSegments } from '../../src/components/StepSegments';
import { getExercisesByIds, getWorkoutById, parseJsonArray } from '../../src/db/repository';
import type { ExerciseRow } from '../../src/db/schema';
import { getLiveRace, getOpponentProgress, opponentRepsAt, type OpponentCheckpoint } from '../../src/domain/rematch';
import { getElapsedActiveMs, pauseTimer, resumeTimer, startTimer } from '../../src/domain/timer';
import type { ActiveWorkoutState } from '../../src/domain/types';
import { formatCountdown, formatDelta, formatDuration, formatRepDelta, formatRoundsAndReps } from '../../src/domain/utils';
import {
  advanceRep,
  canCompleteManually,
  capRemainingMs,
  completeStep,
  completedStepCount,
  extendRest,
  getCheckpointKey,
  getCurrentExercise,
  getCurrentRound,
  isWindowed,
  liveReps,
  roundNoun,
  pauseState,
  restRemainingMs,
  resumeState,
  skipRest,
  startWorkout,
  stepRemainingMs,
  stepsPerPass,
  structureLabel,
  swapExercise,
  tick,
  windowRemainingMs,
  type EngineEvent,
  type EngineResult,
} from '../../src/engine/workoutEngine';
import { useLayout } from '../../src/hooks/useLayout';
import { haptic, playSound, prepareAudio, speak, stopSpeaking } from '../../src/services/cues';
import { cancelRestAlert, scheduleRestAlert } from '../../src/services/notificationService';
import { afterSessionEnded } from '../../src/services/sessionEffects';
import {
  abandonSession,
  appendEvent,
  finishSession,
  getCheckpoints,
  getResultBySession,
  recordEngineEvents,
  saveSessionState,
} from '../../src/services/sessionService';
import { useSettings } from '../../src/store/settingsStore';
import { useWorkoutStore } from '../../src/store/workoutStore';
import { colors, fonts, radius, readable, spacing, typography, withAlpha, makeStyles } from '../../src/theme';
import { syncWorkoutActivity } from '../../src/widgets';
import type { WorkoutActivityProps } from '../../src/widgets/types';

const TICK_MS = 200;
const SAVE_EVERY_MS = 5000;
/** Live Activity updates that only move the race delta are throttled to this. */
const ACTIVITY_DELTA_EVERY_MS = 15_000;

type Meta = Map<string, ExerciseRow>;

function describeTarget(ex: ActiveWorkoutState['rounds'][number]['exercises'][number] | undefined, scoring: string | undefined): string {
  if (!ex) return '';
  if (ex.durationSec) return scoring === 'reps' && !ex.targetReps ? `${ex.durationSec}s · max reps` : `${ex.durationSec} seconds`;
  return `${ex.targetReps} reps`;
}

/** The one coaching cue worth reading mid-set. */
function firstCue(ex: ActiveWorkoutState['rounds'][number]['exercises'][number] | undefined, meta: Meta): string {
  const cues = ex ? meta.get(ex.scaledExerciseId)?.cuesJson : undefined;
  return cues ? parseJsonArray(cues)[0] ?? '' : '';
}

function spokenStep(ex: ActiveWorkoutState['rounds'][number]['exercises'][number] | undefined, meta: Meta): string {
  if (!ex) return '';
  const name = meta.get(ex.scaledExerciseId)?.name ?? ex.scaledExerciseId.replace(/-/g, ' ');
  return ex.durationSec ? `${name}, ${ex.durationSec} seconds` : `${ex.targetReps} ${name}`;
}

export default function ActiveWorkoutScreen() {
  const styles = useStyles();
  const router = useRouter();
  const { isWide, gutter } = useLayout();
  const sessionId = useWorkoutStore((s) => s.sessionId);
  const state = useWorkoutStore((s) => s.state);
  const timer = useWorkoutStore((s) => s.timer);
  const opponentSessionId = useWorkoutStore((s) => s.opponentSessionId);
  const yourCheckpoints = useWorkoutStore((s) => s.yourCheckpoints);
  const keepAwake = useSettings((s) => s.keepAwake);
  const liveDemos = useSettings((s) => s.liveDemos);
  const restStepSec = useSettings((s) => s.restStepSec);

  const [now, setNow] = useState(Date.now());
  const [meta, setMeta] = useState<Meta>(new Map());
  const [workoutName, setWorkoutName] = useState('');
  const [workoutColor, setWorkoutColor] = useState<string>(colors.accent);
  const [opponent, setOpponent] = useState<{ checkpoints: OpponentCheckpoint[]; finalMs: number; finalReps: number } | null>(null);
  const navigation = useNavigation();
  const finishing = useRef(false);
  const lastSave = useRef(0);
  const lastBeep = useRef<string>('');
  const { style: flashStyle, flash } = useFlash();
  const [flashTone, setFlashTone] = useState<string>(colors.accent);
  /** Set when the screen leaves on purpose; navigation happens in an effect so the leave guard is already off. */
  const [exitTo, setExitTo] = useState<Href | null>(null);

  const elapsed = getElapsedActiveMs(timer, now);

  // ---------------------------------------------------------------- setup
  useEffect(() => {
    void prepareAudio();
    let awake = false;
    let disposed = false;
    const release = () => deactivateKeepAwake('rematch-workout').catch(() => undefined);
    if (keepAwake) {
      activateKeepAwakeAsync('rematch-workout')
        .then(() => {
          awake = true;
          // The screen went away before the lock arrived: give it straight back.
          if (disposed) void release();
        })
        .catch(() => undefined);
    }
    return () => {
      disposed = true;
      stopSpeaking();
      // Only release a lock we actually hold (the web API rejects otherwise).
      if (awake) void release();
    };
  }, [keepAwake]);

  useEffect(() => {
    const s = useWorkoutStore.getState().state;
    if (!s) return;
    const ids = new Set<string>();
    for (const r of s.rounds) for (const e of r.exercises) ids.add(e.scaledExerciseId).add(e.exerciseId);
    getExercisesByIds([...ids]).then((m) => {
      // Easier variants, for the "make it easier" option.
      const easier = [...m.values()].map((e) => e.easierVariantId).filter((x): x is string => !!x && !m.has(x));
      return easier.length ? getExercisesByIds(easier).then((extra) => setMeta(new Map([...m, ...extra]))) : setMeta(m);
    });
    getWorkoutById(s.workoutId).then((w) => {
      setWorkoutName(w?.name ?? '');
      if (w) setWorkoutColor(readable(w.identityColor));
    });
  }, [sessionId]);

  useEffect(() => {
    if (!opponentSessionId) {
      setOpponent(null);
      return;
    }
    Promise.all([getCheckpoints(opponentSessionId), getResultBySession(opponentSessionId)]).then(([checkpoints, result]) =>
      setOpponent({ checkpoints, finalMs: result?.completionMs ?? checkpoints[checkpoints.length - 1]?.elapsedActiveMs ?? 0, finalReps: result?.scoreReps ?? result?.totalReps ?? 0 }),
    );
  }, [opponentSessionId]);

  // ---------------------------------------------------------------- persistence + cues
  const persist = useCallback((s: ActiveWorkoutState, force = false) => {
    const { sessionId: id, timer: t } = useWorkoutStore.getState();
    // Once finishing starts, the result transaction owns the session row.
    if (!id || finishing.current || s.phase === 'completed') return;
    const at = Date.now();
    if (!force && at - lastSave.current < SAVE_EVERY_MS) return;
    lastSave.current = at;
    void saveSessionState(id, s, {
      elapsedActiveMs: getElapsedActiveMs(t, at),
      pausedAccumulatedMs: t.pausedAccumulatedMs,
      lastPausedAt: t.lastPausedAt,
      status: s.phase === 'paused' ? 'paused' : s.phase === 'countdown' ? 'countdown' : 'active',
      startedAt: t.startedAt,
    }).catch(() => undefined);
  }, []);

  const finish = useCallback(
    async (s: ActiveWorkoutState, atMs: number) => {
      if (finishing.current) return;
      finishing.current = true;
      const id = useWorkoutStore.getState().sessionId;
      if (!id) return;
      try {
        const outcome = await finishSession(id, s, atMs);
        playSound(outcome.isNewPb ? 'pb' : 'finish');
        haptic('success');
        speak(outcome.isNewPb ? 'New personal best!' : 'Workout complete.');
        afterSessionEnded(id);
      } catch (error) {
        console.error('[rematch] finish failed', error);
      }
      setExitTo({ pathname: '/workout/result', params: { sessionId: id, fresh: '1' } });
    },
    [],
  );

  const pulse = useCallback(
    (tone: string) => {
      // A visual cue for loud gyms and muted phones, tinted by what just happened.
      setFlashTone(tone);
      flash(colors.scheme === 'light' ? 0.16 : 0.2);
    },
    [flash],
  );

  const cues = useCallback(
    (events: EngineEvent[], s: ActiveWorkoutState) => {
      if (events.some((e) => e.type === 'RestStarted')) pulse(colors.rest);
      else if (events.some((e) => e.type === 'RestEnded' || (e.type === 'Checkpoint' && e.kind === 'round'))) pulse(colors.accent);
      for (const e of events) {
        if (e.type === 'Checkpoint' && e.kind === 'round') {
          playSound('done');
          haptic('success');
        } else if (e.type === 'Checkpoint' && e.kind === 'step') {
          haptic('medium');
        } else if (e.type === 'RestStarted') {
          playSound('rest');
          const next = s.rounds[Math.min(s.currentRoundIndex + 1, s.rounds.length - 1)]?.exercises[0];
          speak(`Rest. Next, ${spokenStep(next, meta)}`);
        } else if (e.type === 'RestEnded') {
          playSound('go');
        } else if (e.type === 'StepStarted' && s.phase === 'active') {
          speak(spokenStep(getCurrentExercise(s), meta));
        } else if (e.type === 'TimeCapReached') {
          haptic('warning');
        }
      }
    },
    [meta, pulse],
  );

  const apply = useCallback(
    (r: EngineResult) => {
      const id = useWorkoutStore.getState().sessionId;
      if (!id || finishing.current) return;
      useWorkoutStore.getState().setState(r.state);
      if (r.events.length) {
        const cps = r.events.flatMap((e) =>
          e.type === 'Checkpoint' && e.kind !== 'cap' ? [{ checkpointKey: e.key, label: e.label, elapsedActiveMs: e.atMs, reps: e.reps }] : [],
        );
        if (cps.length) useWorkoutStore.getState().addCheckpoints(cps);
        void recordEngineEvents(id, r.events).catch((err) => console.error('[rematch] telemetry write failed', err));
        cues(r.events, r.state);
      }
      const done = r.events.find((e) => e.type === 'WorkoutCompleted');
      if (r.state.phase === 'completed' && done) {
        void finish(r.state, done.atMs);
        return;
      }
      persist(r.state, r.events.length > 0);
    },
    [cues, finish, persist],
  );

  const metaRef = useRef(meta);
  metaRef.current = meta;

  // ---------------------------------------------------------------- background alerts
  // JS sleeps in the background, so the end of a rest or a timed step is handed to a
  // local notification. Coming back cancels it; the clock catches up on its own.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        void cancelRestAlert();
        return;
      }
      if (next !== 'background' || !useSettings.getState().restAlerts) return;
      const { state: s, timer: t } = useWorkoutStore.getState();
      if (!s || finishing.current || (s.phase !== 'rest' && s.phase !== 'active')) return;
      const el = getElapsedActiveMs(t);
      if (s.phase === 'rest') {
        const left = restRemainingMs(s, el);
        const upcoming = s.rounds[s.currentRoundIndex + 1]?.exercises[0];
        if (left && left > 0) void scheduleRestAlert(Date.now() + left, 'Rest is over', upcoming ? `Next: ${spokenStep(upcoming, metaRef.current)}` : 'Back to work.');
        return;
      }
      const left = stepRemainingMs(s, el) ?? windowRemainingMs(s, el);
      if (left && left > 0) void scheduleRestAlert(Date.now() + left, 'Time', `${spokenStep(getCurrentExercise(s), metaRef.current)} is done.`);
    });
    return () => {
      sub.remove();
      void cancelRestAlert();
    };
  }, []);

  const applyRef = useRef(apply);
  applyRef.current = apply;
  const persistRef = useRef(persist);
  persistRef.current = persist;

  // ---------------------------------------------------------------- clock
  useEffect(() => {
    const id = setInterval(() => {
      const at = Date.now();
      setNow(at);
      const { state: s, timer: t } = useWorkoutStore.getState();
      if (!s || finishing.current) return;
      if (s.phase === 'active' || s.phase === 'rest') {
        const el = getElapsedActiveMs(t, at);
        const r = tick(s, el);
        if (r.state !== s) applyRef.current(r);
        if (finishing.current) return;
        // 3-2-1 beeps before a timed step, rest or window ends.
        const remaining = r.state.phase === 'rest' ? restRemainingMs(r.state, el) : stepRemainingMs(r.state, el) ?? windowRemainingMs(r.state, el);
        if (remaining !== null && remaining > 0 && remaining <= 3000) {
          const key = `${r.state.phase}-${r.state.currentRoundIndex}-${r.state.currentExerciseIndex}-${Math.ceil(remaining / 1000)}`;
          if (key !== lastBeep.current) {
            lastBeep.current = key;
            playSound('tick');
            haptic('light');
          }
        }
        persistRef.current(r.state);
      }
    }, TICK_MS);
    return () => clearInterval(id);
  }, []);

  // Countdown: one step per second, then GO.
  useEffect(() => {
    if (!state || state.phase !== 'countdown' || !sessionId) return;
    const t = setInterval(() => {
      const current = useWorkoutStore.getState().state;
      if (!current || current.phase !== 'countdown') return;
      if (current.countdownRemaining <= 1) {
        const started = startTimer(useWorkoutStore.getState().timer);
        useWorkoutStore.getState().setTimer(started);
        playSound('go');
        haptic('heavy');
        void appendEvent(sessionId, 'WorkoutStarted', {}, 0);
        applyRef.current(startWorkout(current, 0));
        return;
      }
      useWorkoutStore.getState().setState({ ...current, countdownRemaining: current.countdownRemaining - 1 });
      playSound('tick');
      haptic('light');
    }, 1000);
    playSound('tick');
    return () => clearInterval(t);
  }, [state?.phase, sessionId]);

  // ---------------------------------------------------------------- actions
  const onDone = useCallback(() => {
    const { state: s, timer: t } = useWorkoutStore.getState();
    if (!s || finishing.current || !canCompleteManually(s)) return;
    apply(completeStep(s, getElapsedActiveMs(t)));
  }, [apply]);

  const onRep = useCallback((delta: number) => {
    const s = useWorkoutStore.getState().state;
    if (!s || finishing.current || (s.phase !== 'active' && s.phase !== 'rest')) return;
    const next = advanceRep(s, delta);
    if (next !== s) {
      useWorkoutStore.getState().setState(next);
      haptic('light');
    }
  }, []);

  const onSkipRest = useCallback(() => {
    const { state: s, timer: t } = useWorkoutStore.getState();
    if (!s || finishing.current || s.phase !== 'rest') return;
    apply(skipRest(s, getElapsedActiveMs(t)));
  }, [apply]);

  const onExtendRest = useCallback(() => {
    const { state: s, timer: t } = useWorkoutStore.getState();
    if (!s || finishing.current) return;
    // If the rest already ran out, that boundary wins over the tap.
    const due = tick(s, getElapsedActiveMs(t));
    if (due.events.length > 0) {
      apply(due);
      return;
    }
    const next = extendRest(s, useSettings.getState().restStepSec);
    useWorkoutStore.getState().setState(next);
    persist(next, true);
  }, [apply, persist]);

  const onPause = useCallback(() => {
    const { state: s, timer: t, sessionId: id } = useWorkoutStore.getState();
    if (!s || !id || finishing.current || (s.phase !== 'active' && s.phase !== 'rest')) return;
    const paused = pauseTimer(t);
    useWorkoutStore.getState().setTimer(paused);
    const next = pauseState(s);
    useWorkoutStore.getState().setState(next);
    stopSpeaking();
    void appendEvent(id, 'WorkoutPaused', {}, getElapsedActiveMs(paused));
    persist(next, true);
  }, [persist]);

  const onResume = useCallback(() => {
    const { state: s, timer: t, sessionId: id } = useWorkoutStore.getState();
    if (!s || !id || finishing.current || s.phase !== 'paused') return;
    const resumed = resumeTimer(t);
    useWorkoutStore.getState().setTimer(resumed);
    const next = resumeState(s);
    useWorkoutStore.getState().setState(next);
    playSound('go');
    void appendEvent(id, 'WorkoutResumed', {}, getElapsedActiveMs(resumed));
    persist(next, true);
  }, [persist]);

  const onEnd = useCallback(async () => {
    const ok = await confirmAction({
      title: 'End this workout?',
      message: 'It will be saved as unfinished and won’t count as a personal best.',
      confirmLabel: 'End workout',
      destructive: true,
    });
    if (!ok) return;
    const { state: s, timer: t, sessionId: id } = useWorkoutStore.getState();
    finishing.current = true;
    if (id) {
      await abandonSession(id, s, getElapsedActiveMs(t)).catch(() => undefined);
      afterSessionEnded(id);
    }
    setExitTo('/today');
  }, []);

  const onEasier = useCallback(() => {
    const { state: s, sessionId: id, timer: t } = useWorkoutStore.getState();
    const ex = s ? getCurrentExercise(s) : undefined;
    if (!s || !ex || !id || ex.done || finishing.current) return;
    const current = meta.get(ex.scaledExerciseId);
    const easierId = current?.easierVariantId;
    if (!easierId) return;
    const category = ex.scaledExerciseId === ex.exerciseId ? 'scaled' : 'modified';
    const next = swapExercise(s, ex.exerciseId, easierId, category);
    useWorkoutStore.getState().setState(next);
    void appendEvent(id, 'ExerciseScaled', { from: ex.scaledExerciseId, to: easierId, category }, getElapsedActiveMs(t));
    persist(next, true);
  }, [meta, persist]);

  // Guard against leaving mid-workout (Android back, browser back, swipe).
  const live = !!state && state.phase !== 'completed';
  usePreventRemove(live && !exitTo, ({ data }) => {
    onPause();
    void confirmAction({
      title: 'Leave the workout?',
      message: 'It stays paused and you can resume it from the home screen.',
      confirmLabel: 'Leave',
      cancelLabel: 'Stay',
    }).then((ok) => {
      if (ok) navigation.dispatch(data.action);
    });
  });

  useEffect(() => {
    if (!exitTo) return;
    router.replace(exitTo);
    // With exitTo set this screen renders a blank view, so clearing now can't trigger its redirect.
    useWorkoutStore.getState().clear();
  }, [exitTo, router]);

  // Keyboard shortcuts on the web.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handler = (e: KeyboardEvent) => {
      if (e.target && ['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) return;
      // Dialogs own the keyboard while open; holding a key must not fire repeatedly.
      if (isConfirmOpen() || e.repeat) return;
      const s = useWorkoutStore.getState().state;
      if (!s) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (s.phase === 'rest') onSkipRest();
        else if (s.phase === 'paused') onResume();
        else onDone();
      } else if (e.key === 'ArrowUp' || e.key === '+' || e.key === '=') {
        e.preventDefault();
        onRep(1);
      } else if (e.key === 'ArrowDown' || e.key === '-') {
        e.preventDefault();
        onRep(-1);
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (s.phase === 'paused') onResume();
        else onPause();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onDone, onRep, onSkipRest, onPause, onResume]);

  // ---------------------------------------------------------------- derived view data
  const race = useMemo(() => {
    if (!opponent || !state) return null;
    return getLiveRace(state.raceMode ?? 'pace', elapsed, yourCheckpoints, opponent.checkpoints, getCheckpointKey(state));
  }, [opponent, state, elapsed, yourCheckpoints]);

  // ---------------------------------------------------------------- Live Activity (iOS)
  const activity = useMemo<WorkoutActivityProps | null>(() => {
    if (!state || !sessionId || exitTo || state.phase === 'countdown' || state.phase === 'completed') return null;
    const paused = state.phase === 'paused';
    const resting = state.phase === 'rest' || (paused && state.resumePhase === 'rest');
    const current = getCurrentExercise(state);
    const upcoming = state.rounds[state.currentRoundIndex + 1]?.exercises[0];
    const nameOf = (e: NonNullable<typeof current>) => meta.get(e.scaledExerciseId)?.name ?? e.scaledExerciseId.replace(/-/g, ' ');
    const roundLabel =
      state.structure.format === 'amrap'
        ? `Round ${(state.roundsCompleted ?? 0) + 1}`
        : state.structure.format === 'death_by'
          ? `${roundNoun(state.structure)} ${state.currentRoundIndex + 1}`
          : `${roundNoun(state.structure)} ${state.currentRoundIndex + 1} of ${state.rounds.length}`;
    const live = race && race.status !== 'none' && race.delta !== null ? race : null;
    return {
      name: workoutName,
      color: workoutColor,
      step: resting ? 'Rest' : current ? nameOf(current) : workoutName,
      detail: resting ? (upcoming ? `Next: ${nameOf(upcoming)}` : roundLabel) : current ? `${describeTarget(current, state.scoring)} · ${roundLabel}` : roundLabel,
      anchor: Date.now() - elapsed,
      paused,
      elapsedLabel: formatDuration(elapsed),
      delta: !live ? '' : live.status === 'tied' ? '±0' : live.unit === 'reps' ? formatRepDelta(live.delta!) : formatDelta(live.delta!),
      deltaTone: live?.status === 'ahead' ? 'ahead' : live?.status === 'behind' ? 'behind' : 'even',
    };
  }, [state, sessionId, exitTo, meta, workoutName, workoutColor, race, elapsed]);

  const lastActivity = useRef<{ key: string; delta: string; at: number } | null>(null);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    if (!activity) {
      if (lastActivity.current) {
        lastActivity.current = null;
        void syncWorkoutActivity(null);
      }
      return;
    }
    // The clock runs on its own; only push what a glance would notice.
    const key = [activity.name, activity.color, activity.step, activity.detail, activity.paused, activity.paused ? activity.elapsedLabel : ''].join('|');
    const prev = lastActivity.current;
    const at = Date.now();
    if (prev && prev.key === key && (prev.delta === activity.delta || at - prev.at < ACTIVITY_DELTA_EVERY_MS)) return;
    lastActivity.current = { key, delta: activity.delta, at };
    void syncWorkoutActivity(activity);
  }, [activity]);

  useEffect(
    () => () => {
      if (Platform.OS === 'ios') void syncWorkoutActivity(null);
    },
    [],
  );

  if (!state || !sessionId) return exitTo ? <View style={styles.safe} /> : <Redirect href="/today" />;

  const ex = getCurrentExercise(state);
  const exMeta = ex ? meta.get(ex.scaledExerciseId) : undefined;
  const round = getCurrentRound(state);
  const isAmrap = state.structure.format === 'amrap';
  const totalSteps = stepsPerPass(state);
  const doneSteps = completedStepCount(state);
  const reps = liveReps(state);
  const lastRoundReps = [...yourCheckpoints].reverse().find((c) => c.checkpointKey.startsWith('round-'))?.reps ?? 0;

  let youProgress = 0;
  let oppProgress = 0;
  if (opponent) {
    if (state.raceMode === 'volume' || isAmrap) {
      const target = Math.max(opponent.finalReps, reps, 1);
      youProgress = reps / target;
      oppProgress = opponentRepsAt(opponent.checkpoints, elapsed) / target;
    } else {
      youProgress = doneSteps / Math.max(1, totalSteps);
      oppProgress = getOpponentProgress(opponent.checkpoints, opponent.finalMs, elapsed, totalSteps, state.rounds.length);
    }
  }

  // ---------------------------------------------------------------- countdown
  if (state.phase === 'countdown') {
    const first = state.rounds[0]?.exercises[0];
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.countdownWrap}>
          <Text style={styles.kicker}>{workoutName}</Text>
          <ProgressRing progress={state.countdownRemaining / Math.max(1, useSettings.getState().countdownSec)} size={240} stroke={4} glideMs={1000}>
            <Animated.Text key={state.countdownRemaining} entering={popIn()} style={styles.countdown}>
              {state.countdownRemaining > 0 ? state.countdownRemaining : 'Go'}
            </Animated.Text>
          </ProgressRing>
          {first && (
            <View style={styles.upFirst}>
              <ExerciseAnimation exerciseId={first.scaledExerciseId} category={meta.get(first.scaledExerciseId)?.category} size={64} />
              <View>
                <Text style={styles.label}>Up first</Text>
                <Text style={styles.upFirstName}>{meta.get(first.scaledExerciseId)?.name ?? first.scaledExerciseId}</Text>
                <Text style={styles.secondary}>{describeTarget(first, state.scoring)}</Text>
              </View>
            </View>
          )}
          {opponentSessionId ? <Text style={styles.secondary}>Racing your past self. Every movement is a split.</Text> : null}
        </View>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------- shared pieces
  const capLeft = capRemainingMs(state, elapsed);
  const windowLeft = windowRemainingMs(state, elapsed);
  const stepLeft = stepRemainingMs(state, elapsed);
  const restLeft = restRemainingMs(state, elapsed);
  const nextEx =
    state.currentExerciseIndex < (round?.exercises.length ?? 0) - 1
      ? round?.exercises[state.currentExerciseIndex + 1]
      : state.rounds[(state.currentRoundIndex + 1) % Math.max(1, state.rounds.length)]?.exercises[0];
  const hasNext = isAmrap || state.currentRoundIndex < state.rounds.length - 1 || state.currentExerciseIndex < (round?.exercises.length ?? 0) - 1;

  const header = (
    <View style={styles.top}>
      <View style={styles.flex}>
        <Text style={styles.workoutName} numberOfLines={1}>
          {workoutName}
        </Text>
        <Text style={styles.progressLabel}>
          {structureLabel(state.structure)} ·{' '}
          {isAmrap
            ? formatRoundsAndReps(state.roundsCompleted ?? 0, Math.max(0, reps - lastRoundReps))
            : state.structure.format === 'death_by'
              ? `${roundNoun(state.structure)} ${state.currentRoundIndex + 1} · miss one and it's over`
              : state.structure.format === 'fixed_rounds' || state.structure.format === 'chipper' || state.structure.format === 'ladder'
                ? `${roundNoun(state.structure)} ${round?.roundNumber ?? 1} of ${state.rounds.length}`
                : `${roundNoun(state.structure)} ${state.currentRoundIndex + 1} of ${state.rounds.length}`}
        </Text>
      </View>
      {state.phase !== 'paused' && <IconButton icon="pause" label="Pause workout" size={44} onPress={onPause} />}
    </View>
  );

  const stepFraction = ex?.durationSec && stepLeft !== null && state.phase !== 'rest' ? 1 - stepLeft / (ex.durationSec * 1000) : 0;
  const progressBar = !isAmrap && (totalSteps <= 60 ? (
    <StepSegments done={doneSteps} total={totalSteps} current={stepFraction} perRound={state.rounds.map((r) => r.exercises.length)} />
  ) : (
    <View style={styles.segments} accessibilityLabel={`${doneSteps} of ${totalSteps} movements done`}>
      {Array.from({ length: Math.min(totalSteps, 60) }, (_, i) => (
        <View key={i} style={[styles.segment, { backgroundColor: i < Math.round((doneSteps / totalSteps) * Math.min(totalSteps, 60)) ? colors.accent : colors.surfaceHover }]} />
      ))}
    </View>
  ));

  const clock = (
    <View style={styles.clockRow}>
      <TimerDisplay ms={elapsed} large />
      <View style={styles.clockSide}>
        {capLeft !== null && (
          <Text style={styles.capText}>
            {formatDuration(capLeft)} <Text style={styles.capLabel}>left</Text>
          </Text>
        )}
        {state.scoring === 'reps' && (
          <Text style={styles.capText}>
            {reps} <Text style={styles.capLabel}>reps</Text>
          </Text>
        )}
      </View>
    </View>
  );

  const raceBlock = opponent && (
    <View style={styles.race}>
      <RematchBar race={race} />
      <RaceRails youProgress={youProgress} opponentProgress={oppProgress} />
    </View>
  );

  // ---------------------------------------------------------------- stage
  let stage: React.ReactNode;
  let controls: React.ReactNode;

  if (state.phase === 'rest' || (state.phase === 'paused' && state.resumePhase === 'rest')) {
    const total = Math.max(1, (state.restEndsAtMs ?? 0) - (state.restStartedAtMs ?? elapsed));
    const upcoming = state.rounds[state.currentRoundIndex + 1]?.exercises[0];
    stage = (
      <Animated.View key={`rest-${state.currentRoundIndex}`} entering={fadeIn(0, 260)} style={styles.stage}>
        <Text style={[styles.kicker, { color: colors.rest }]}>{isWindowed(state.structure.format) ? (roundNoun(state.structure) === 'Minute' ? 'Rest until the minute' : 'Rest until the next set') : 'Rest'}</Text>
        <ProgressRing progress={(restLeft ?? 0) / total} size={isWide ? 280 : 230} stroke={4} color={colors.rest} glideMs={TICK_MS + 40}>
          <Text style={styles.ringNumber}>{formatCountdown(restLeft ?? 0)}</Text>
        </ProgressRing>
        {upcoming && (
          <View style={styles.upFirst}>
            <ExerciseAnimation exerciseId={upcoming.scaledExerciseId} category={meta.get(upcoming.scaledExerciseId)?.category} size={84} color={colors.rest} playing={liveDemos} />
            <View style={styles.flex}>
              <Text style={styles.label}>Next</Text>
              <Text style={styles.upFirstName}>{meta.get(upcoming.scaledExerciseId)?.name ?? upcoming.scaledExerciseId}</Text>
              <Text style={[styles.secondary, styles.left]}>{describeTarget(upcoming, state.scoring)}</Text>
              {firstCue(upcoming, meta) ? <Text style={styles.restCue}>{firstCue(upcoming, meta)}</Text> : null}
            </View>
          </View>
        )}
      </Animated.View>
    );
    controls =
      !isWindowed(state.structure.format) && state.phase === 'rest' ? (
        <View style={styles.row}>
          <Button title={`${restStepSec} sec`} variant="secondary" icon="plus" size="lg" onPress={onExtendRest} style={styles.flex} accessibilityLabel={`Add ${restStepSec} seconds of rest`} />
          <Button title="Skip rest" icon="skip" size="lg" onPress={onSkipRest} style={styles.flex} />
        </View>
      ) : null;
  } else {
    const timed = !!ex?.durationSec;
    const countReps = timed ? state.scoring === 'reps' : true;
    const animSize = isWide ? 320 : 200;
    const stepKey = `${state.loop ?? 0}-${state.currentRoundIndex}-${state.currentExerciseIndex}`;
    stage = (
      <View style={styles.stage}>
        <Animated.View key={stepKey} entering={riseIn(0)} style={styles.stepHead}>
          <Text style={[styles.exerciseName, !liveDemos && styles.exerciseNameLarge]} numberOfLines={2} adjustsFontSizeToFit accessibilityRole="header">
            {exMeta?.name ?? ex?.scaledExerciseId ?? ''}
          </Text>
          <Text style={styles.target}>{describeTarget(ex, state.scoring)}</Text>
          {firstCue(ex, meta) ? (
            <Text style={styles.cue} numberOfLines={2}>
              {firstCue(ex, meta)}
            </Text>
          ) : null}
        </Animated.View>
        {timed && stepLeft !== null ? (
          <>
            <ProgressRing progress={stepLeft / ((ex?.durationSec ?? 1) * 1000)} size={liveDemos ? animSize + 24 : animSize} stroke={4} glideMs={TICK_MS + 40}>
              {liveDemos ? (
                <ExerciseAnimation exerciseId={ex!.scaledExerciseId} category={exMeta?.category} size={animSize - 48} background={null} color={colors.accent} playing={state.phase === 'active'} />
              ) : (
                <Text style={styles.ringNumber}>{formatCountdown(stepLeft)}</Text>
              )}
            </ProgressRing>
            {liveDemos && (
              <Text style={styles.stepCountdown} accessibilityLabel={`${Math.ceil(stepLeft / 1000)} seconds left`}>
                {formatCountdown(stepLeft)}
              </Text>
            )}
          </>
        ) : (
          ex &&
          liveDemos && (
            <Animated.View key={`fig-${stepKey}`} entering={fadeIn(80, 300)}>
              <ExerciseAnimation exerciseId={ex.scaledExerciseId} category={exMeta?.category} size={animSize} playing={state.phase === 'active'} color={colors.accent} background={null} style={styles.figure} />
            </Animated.View>
          )
        )}
        {windowLeft !== null && (
          <Text style={styles.windowText}>
            {formatCountdown(windowLeft)}s <Text style={styles.capLabel}>left in this {roundNoun(state.structure) === 'Minute' ? 'minute' : 'set'}</Text>
          </Text>
        )}
        {nextEx && hasNext && (
          <Animated.View key={`next-${stepKey}`} entering={fadeIn(160, 260)} style={styles.nextUp}>
            <ExerciseAnimation exerciseId={nextEx.scaledExerciseId} category={meta.get(nextEx.scaledExerciseId)?.category} size={36} playing={false} />
            <Text style={styles.nextText} numberOfLines={1}>
              <Text style={styles.nextLabel}>Next </Text>
              {describeTarget(nextEx, state.scoring)} · {meta.get(nextEx.scaledExerciseId)?.name ?? nextEx.scaledExerciseId}
            </Text>
          </Animated.View>
        )}
      </View>
    );
    controls = (
      <View style={styles.controls}>
        {countReps && ex && (
          <View style={styles.repControls}>
            <IconButton icon="minus" label="One rep less" size={52} onPress={() => onRep(-1)} />
            <View style={styles.repCountWrap}>
              <Bump trigger={ex.completedReps}>
                <Text style={styles.repCount}>{ex.completedReps}</Text>
              </Bump>
              <Text style={styles.capLabel}>{ex.targetReps ? `of ${ex.targetReps}` : 'counted'}</Text>
            </View>
            <IconButton icon="plus" label="One more rep" size={52} onPress={() => onRep(1)} />
          </View>
        )}
        {canCompleteManually(state) ? (
          <Button title={hasNext ? 'Done, next' : 'Finish'} size="lg" icon={hasNext ? 'forward' : 'check'} onPress={onDone} accessibilityHint="Marks this movement complete" />
        ) : timed ? (
          <Text style={styles.autoNote}>Moves on automatically when the timer ends</Text>
        ) : null}
      </View>
    );
  }

  const paused = state.phase === 'paused';
  const easier = ex && !ex.done ? meta.get(ex.scaledExerciseId)?.easierVariantId : undefined;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, { paddingHorizontal: gutter }]}>
        {header}
        {progressBar}
        {isWide ? (
          <View style={styles.wide}>
            <View style={[styles.flex, styles.wideStage]}>{stage}</View>
            <View style={styles.wideSide}>
              {clock}
              {raceBlock}
              <UpNext state={state} meta={meta} />
              <View style={styles.flex} />
              {controls}
              <Text style={styles.shortcuts}>Space next · ↑ ↓ reps · P pause</Text>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.flex}>{stage}</View>
            <View style={styles.bottom}>
              {clock}
              {raceBlock}
              {controls}
            </View>
          </>
        )}
      </View>

      <Animated.View pointerEvents="none" style={[styles.flash, { backgroundColor: flashTone }, flashStyle]} />
      {paused && (
        <Animated.View entering={fadeIn(0, 180)} style={styles.pauseOverlay} accessibilityViewIsModal>
          <View style={styles.pauseCard}>
            <Text style={[styles.label, styles.centered]}>Paused</Text>
            <View style={styles.centeredBox}>
              <TimerDisplay ms={elapsed} large />
            </View>
            <Text style={styles.secondary}>The clock is stopped. Paused time never counts.</Text>
            <View style={{ height: spacing.md }} />
            <Button title="Resume" icon="play" size="lg" onPress={onResume} />
            {easier && (
              <Button
                title={`Make it easier: ${meta.get(easier)?.name ?? easier}`}
                variant="secondary"
                icon="swap"
                onPress={onEasier}
                accessibilityHint="Swaps this movement for the rest of the workout. The result is saved as scaled."
              />
            )}
            <Button title="End workout" variant="ghost" icon="flag" onPress={onEnd} />
          </View>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

/** The next few movements (wide layouts). */
function UpNext({ state, meta }: { state: ActiveWorkoutState; meta: Meta }) {
  const styles = useStyles();
  const upcoming: { key: string; ex: ActiveWorkoutState['rounds'][number]['exercises'][number]; round: number }[] = [];
  const isAmrap = state.structure.format === 'amrap';
  for (let r = state.currentRoundIndex, guard = 0; upcoming.length < 4 && guard < 40; guard++) {
    const round = state.rounds[r % Math.max(1, state.rounds.length)];
    if (!round || (!isAmrap && r >= state.rounds.length)) break;
    round.exercises.forEach((e, i) => {
      if (upcoming.length >= 4) return;
      if (r === state.currentRoundIndex && i <= state.currentExerciseIndex) return;
      upcoming.push({ key: `${r}-${i}`, ex: e, round: r + 1 });
    });
    r += 1;
  }
  if (upcoming.length === 0) return null;
  return (
    <View style={styles.upNext}>
      <Text style={styles.label}>Up next</Text>
      {upcoming.map(({ key, ex, round }) => (
        <View key={key} style={styles.upNextRow}>
          <ExerciseAnimation exerciseId={ex.scaledExerciseId} category={meta.get(ex.scaledExerciseId)?.category} size={40} playing={false} />
          <Text style={styles.upNextText} numberOfLines={1}>
            {describeTarget(ex, state.scoring)} · {meta.get(ex.scaledExerciseId)?.name ?? ex.scaledExerciseId}
          </Text>
          {round !== state.currentRoundIndex + 1 && (
            <Text style={styles.capLabel}>
              {roundNoun(state.structure)[0]}
              {round}
            </Text>
          )}
        </View>
      ))}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  upNext: { gap: 10, backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.md, borderWidth: 1, borderColor: colors.border },
  upNextRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
  upNextText: { ...typography.callout, color: colors.textSecondary, flex: 1 },
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  container: { flex: 1, paddingTop: spacing.sm, paddingBottom: spacing.md, width: '100%', maxWidth: 1180, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  workoutName: { ...typography.heading, letterSpacing: 0.4, color: colors.text },
  progressLabel: { ...typography.caption, color: colors.textSecondary, marginTop: 2 },
  segments: { flexDirection: 'row', gap: 3, marginTop: spacing.md },
  segment: { flex: 1, height: 3, borderRadius: 2 },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  stepHead: { alignItems: 'center', gap: spacing.sm },
  exerciseName: { ...typography.display, textAlign: 'center', color: colors.text },
  exerciseNameLarge: { fontSize: 52, lineHeight: 56, letterSpacing: -1.8 },
  target: { ...typography.subheading, color: colors.accent },
  cue: { ...typography.callout, color: colors.textSecondary, textAlign: 'center', maxWidth: 420 },
  figure: { marginVertical: spacing.sm },
  ringNumber: { ...typography.numeral, color: colors.text },
  stepCountdown: { ...typography.numeral, fontSize: 56, lineHeight: 60, color: colors.text },
  windowText: { ...typography.figure, fontSize: 18, color: colors.behind },
  nextUp: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: spacing.sm, paddingVertical: 5, paddingLeft: 5, paddingRight: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, maxWidth: '100%' },
  nextText: { ...typography.callout, color: colors.textSecondary, flexShrink: 1 },
  left: { textAlign: 'left' },
  restCue: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  nextLabel: { color: colors.textMuted },
  bottom: { gap: spacing.md },
  clockRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  clockSide: { alignItems: 'flex-end', gap: 2, paddingBottom: 8 },
  capText: { fontFamily: fonts.displaySemi, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: colors.text, fontVariant: ['tabular-nums'] },
  capLabel: { ...typography.caption, color: colors.textMuted },
  race: { gap: spacing.md },
  controls: { gap: spacing.md },
  repControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  repCountWrap: { alignItems: 'center', minWidth: 72 },
  repCount: { fontFamily: fonts.displaySemi, fontSize: 40, lineHeight: 44, letterSpacing: -1, color: colors.text, fontVariant: ['tabular-nums'] },
  autoNote: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  countdownWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, padding: spacing.lg },
  countdown: { ...typography.numeral, fontSize: 120, lineHeight: 128, letterSpacing: -5, color: colors.accent },
  kicker: { ...typography.overline, color: colors.textSecondary, letterSpacing: 2 },
  upFirst: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: 10, paddingRight: spacing.lg, maxWidth: 420 },
  upFirstName: { ...typography.subheading, color: colors.text, marginTop: 2 },
  label: { ...typography.overline, color: colors.textMuted },
  centered: { textAlign: 'center' },
  centeredBox: { alignItems: 'center' },
  secondary: { ...typography.callout, color: colors.textSecondary, textAlign: 'center' },
  wide: { flex: 1, flexDirection: 'row', gap: spacing.xl, marginTop: spacing.lg },
  wideStage: { backgroundColor: colors.surface, borderRadius: radius.xl + 6, borderWidth: 1, borderColor: colors.border },
  wideSide: { width: 380, gap: spacing.lg, paddingVertical: spacing.sm },
  shortcuts: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  flash: { ...StyleSheet.absoluteFill, opacity: 0 },
  pauseOverlay: { ...StyleSheet.absoluteFill, backgroundColor: withAlpha(colors.background, 0.94), alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  pauseCard: { width: '100%', maxWidth: 400, gap: spacing.sm + 2, alignItems: 'stretch' },
}));
