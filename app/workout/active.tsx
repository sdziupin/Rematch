import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Redirect, useNavigation, useRouter, type Href } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Button, IconButton } from '../../src/components/Button';
import { ExerciseAnimation } from '../../src/components/ExerciseAnimation';
import { Bubble, FocusLines } from '../../src/components/Arena';
import { BattleStrip, type Blow } from '../../src/components/BattleStrip';
import { VersusScene } from '../../src/components/FightScene';
import { Monster } from '../../src/components/Monster';
import { RaceTrack } from '../../src/components/RaceRails';
import { Bump, fadeIn, popIn, ProgressRing, riseIn, useFlash } from '../../src/components/motion';
import { confirmAction, isConfirmOpen } from '../../src/components/Dialogs';
import { banter, monsterCard } from '../../src/content/monsters';
import { getExercisesByIds, getWorkoutById, parseJsonArray } from '../../src/db/repository';
import type { ExerciseRow } from '../../src/db/schema';
import { battleMood, battleStyle, healthOf, roundNotches } from '../../src/domain/battle';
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
  getBeaten,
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

/** Quitting sooner than this is a false start; there is nothing to look back at. */
const FALSE_START_MS = 60_000;

/** The word on a blow: a finished round, and a movement that takes no points of its own. */
const WORDS = {
  round: ['POW!', 'BONK!', 'WHAM!', 'BIFF!', 'THWACK!', 'KAPOW!'],
  step: ['Bop!', 'Zap!', 'Oof!', 'Pow!', 'Bam!'],
  wake: ['Huh?', 'Hm?', 'Eh?', 'What?', 'Mmf?'],
  calm: ['Yawn', 'Zzz', 'Mmm', 'Aaah'],
} as const;

type Meta = Map<string, ExerciseRow>;

function describeTarget(ex: ActiveWorkoutState['rounds'][number]['exercises'][number] | undefined, scoring: string | undefined): string {
  if (!ex) return '';
  if (ex.durationSec) return scoring === 'reps' && !ex.targetReps ? `${ex.durationSec}s · max reps` : `${ex.durationSec} seconds`;
  return `${ex.targetReps} ${repWord(ex.targetReps)}`;
}

const repWord = (n: number) => (n === 1 ? 'rep' : 'reps');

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
  const { isWide, gutter, width, height } = useLayout();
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
  const [workout, setWorkout] = useState<{ id: string; name: string; color: string; kind: string } | null>(null);
  /** How many times this monster has gone down before. */
  const [wins, setWins] = useState(0);
  const [blow, setBlow] = useState<Blow | null>(null);
  /** Something the monster lets slip mid-fight. */
  const [aside, setAside] = useState<string | null>(null);
  const [room, setRoom] = useState(0);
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
  const style = battleStyle(workout?.kind);
  const styleRef = useRef(style);
  styleRef.current = style;
  // Reps are a score only in a fight; nobody counts how many times a cat turned into a cow.
  const scoring = style === 'fight' ? state?.scoring : undefined;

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
    getWorkoutById(s.workoutId).then((w) => w && setWorkout({ id: w.id, name: w.name, color: w.identityColor, kind: w.kind }));
    getBeaten().then((all) => setWins(all.get(s.workoutId)?.wins ?? 0)).catch(() => undefined);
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

  /** Finishing a movement lands on the monster; `damage` is what it took from its health. */
  const land = useCallback((damage: number, round: boolean) => {
    setBlow((last) => {
      const n = (last?.n ?? 0) + 1;
      const words = styleRef.current !== 'fight' ? WORDS[styleRef.current] : round ? WORDS.round : WORDS.step;
      return { n, label: styleRef.current === 'fight' && !round && damage > 0 ? `−${damage}` : words[n % words.length], big: round && styleRef.current === 'fight' };
    });
    if (styleRef.current === 'fight') playSound('hit');
  }, []);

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
      const { sessionId: id, state: before } = useWorkoutStore.getState();
      if (!id || finishing.current) return;
      useWorkoutStore.getState().setState(r.state);
      if (r.events.length) {
        const round = r.events.some((e) => e.type === 'Checkpoint' && e.kind === 'round');
        // The very last blow belongs to the result screen.
        if (before && r.state.phase !== 'completed' && (round || r.events.some((e) => e.type === 'Checkpoint' && e.kind === 'step'))) {
          const at = r.events[0].atMs;
          land(r.state.structure.format === 'amrap' ? 0 : healthOf(before, at).left - healthOf(r.state, at).left, round);
        }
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
    [cues, finish, land, persist],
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
      // Somebody is being asked whether to leave: the clock does not start behind the question.
      if (!current || current.phase !== 'countdown' || isConfirmOpen()) return;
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
      // Every counted rep makes it flinch.
      if (delta > 0) setBlow((last) => ({ n: (last?.n ?? 0) + 1, label: '' }));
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
      message: 'It is saved as unfinished and does not count as a personal best. The monster stays where it is.',
      confirmLabel: 'End workout',
      destructive: true,
    });
    if (!ok) return;
    const { state: s, timer: t, sessionId: id } = useWorkoutStore.getState();
    finishing.current = true;
    const ran = getElapsedActiveMs(t);
    if (id) {
      await abandonSession(id, s, ran).catch(() => undefined);
      afterSessionEnded(id);
    }
    setExitTo(id && ran >= FALSE_START_MS ? { pathname: '/workout/result', params: { sessionId: id, fresh: '1' } } : '/today');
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
      name: workout?.name ?? '',
      color: readable(workout?.color ?? colors.accent),
      step: resting ? 'Rest' : current ? nameOf(current) : workout?.name ?? '',
      detail: resting ? (upcoming ? `Next: ${nameOf(upcoming)}` : roundLabel) : current ? `${describeTarget(current, scoring)} · ${roundLabel}` : roundLabel,
      anchor: Date.now() - elapsed,
      paused,
      elapsedLabel: formatDuration(elapsed),
      delta: !live ? '' : live.status === 'tied' ? '±0' : live.unit === 'reps' ? formatRepDelta(live.delta!) : formatDelta(live.delta!),
      deltaTone: live?.status === 'ahead' ? 'ahead' : live?.status === 'behind' ? 'behind' : 'even',
    };
  }, [state, sessionId, exitTo, meta, workout, scoring, race, elapsed]);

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

  // ---------------------------------------------------------------- the monster
  const fresh = state ? healthOf(state, elapsed) : null;
  // The same object for as long as nothing changed, so the strip rests between ticks.
  const health = useMemo(() => fresh, [fresh?.left, fresh?.max]);
  const notches = useMemo(() => (state ? roundNotches(state) : []), [state?.rounds.length, state?.structure]);
  const seed = useMemo(() => [...(sessionId ?? '')].reduce((sum, c) => sum + c.charCodeAt(0), 0), [sessionId]);
  const trouble = !health || health.ratio > 0.5 ? 0 : health.ratio > 0.25 ? 1 : 2;
  const lastTrouble = useRef(trouble);
  useEffect(() => {
    const worse = trouble > lastTrouble.current;
    lastTrouble.current = trouble;
    if (!worse || styleRef.current !== 'fight') {
      setAside(null);
      return;
    }
    setAside(banter(trouble === 1 ? 'half' : 'low', seed));
    const timer = setTimeout(() => setAside(null), 4200);
    return () => clearTimeout(timer);
  }, [trouble, seed]);

  if (!state || !sessionId || !health) return exitTo ? <View style={styles.safe} /> : <Redirect href="/today" />;

  const ex = getCurrentExercise(state);
  const exMeta = ex ? meta.get(ex.scaledExerciseId) : undefined;
  const round = getCurrentRound(state);
  const isAmrap = state.structure.format === 'amrap';
  const windowed = isWindowed(state.structure.format);
  const totalSteps = stepsPerPass(state);
  const doneSteps = completedStepCount(state);
  const reps = liveReps(state);
  const lastRoundReps = [...yourCheckpoints].reverse().find((c) => c.checkpointKey.startsWith('round-'))?.reps ?? 0;
  const nameOf = (id: string) => meta.get(id)?.name ?? id.replace(/-/g, ' ');
  const color = workout?.color ?? colors.accent;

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
    const card = monsterCard(state.workoutId);
    return (
      <SafeAreaView style={styles.safe}>
        {workout ? <FocusLines color={readable(color)} y={36} inner={26} opacity={colors.scheme === 'light' ? 0.2 : 0.13} /> : null}
        <View style={[styles.countdownWrap, height < 720 && styles.countdownTight]}>
          {workout ? (
            <VersusScene workoutId={workout.id} name={workout.name} color={color} style={style} width={Math.min(420, width - gutter * 2)} line={wins > 0 && style === 'fight' ? banter('rematch', seed) : card.taunt} />
          ) : null}
          <ProgressRing progress={state.countdownRemaining / Math.max(1, useSettings.getState().countdownSec)} size={height < 720 ? 116 : 148} stroke={5} glideMs={1000}>
            <Animated.Text key={state.countdownRemaining} entering={popIn()} style={styles.countdown}>
              {state.countdownRemaining > 0 ? state.countdownRemaining : 'Go'}
            </Animated.Text>
          </ProgressRing>
          {first && (
            <View style={styles.upFirst}>
              <ExerciseAnimation exerciseId={first.scaledExerciseId} category={meta.get(first.scaledExerciseId)?.category} size={64} />
              <View style={styles.shrink}>
                <Text style={styles.label}>Up first</Text>
                <Text style={styles.upFirstName}>{nameOf(first.scaledExerciseId)}</Text>
                <Text style={[styles.secondary, styles.left]}>{describeTarget(first, scoring)}</Text>
              </View>
            </View>
          )}
          {opponentSessionId ? <Text style={styles.secondary}>Past you is running too. Every movement is a split.</Text> : null}
        </View>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------- shared pieces
  const paused = state.phase === 'paused';
  const resting = state.phase === 'rest' || (paused && state.resumePhase === 'rest');
  const capLeft = capRemainingMs(state, elapsed);
  const windowLeft = windowRemainingMs(state, elapsed);
  const stepLeft = stepRemainingMs(state, elapsed);
  const restLeft = restRemainingMs(state, elapsed);
  const nextEx =
    state.currentExerciseIndex < (round?.exercises.length ?? 0) - 1
      ? round?.exercises[state.currentExerciseIndex + 1]
      : state.rounds[(state.currentRoundIndex + 1) % Math.max(1, state.rounds.length)]?.exercises[0];
  const hasNext = isAmrap || state.currentRoundIndex < state.rounds.length - 1 || state.currentExerciseIndex < (round?.exercises.length ?? 0) - 1;
  const noun = roundNoun(state.structure);

  const strip = (
    <BattleStrip
      workoutId={state.workoutId}
      name={workout?.name ?? ''}
      color={color}
      style={style}
      health={health}
      notches={notches}
      mood={battleMood(style, health.ratio, resting)}
      line={style !== 'fight' ? null : resting ? banter(trouble === 0 ? 'rest' : trouble === 1 ? 'half' : 'low', seed + state.currentRoundIndex + 1) : aside}
      blow={blow}
      points={!isAmrap}
      onPause={paused ? undefined : onPause}
      label={
        isAmrap
          ? `${structureLabel(state.structure)} · ${formatRoundsAndReps(state.roundsCompleted ?? 0, Math.max(0, reps - lastRoundReps))}`
          : state.structure.format === 'death_by'
            ? `${noun} ${state.currentRoundIndex + 1} · miss one and it's over`
            : `${noun} ${state.currentRoundIndex + 1} of ${state.rounds.length}`
      }
    />
  );

  // The clock that matters most right now is the big one: what is left of an AMRAP or of
  // this minute, and otherwise the time so far.
  const mainClock =
    isAmrap && capLeft !== null
      ? { ms: capLeft, text: formatDuration(capLeft), note: 'left' }
      : windowLeft !== null && !resting
        ? { ms: windowLeft, text: formatCountdown(windowLeft), note: `left this ${noun === 'Minute' ? 'minute' : 'set'}` }
        : { ms: elapsed, text: formatDuration(elapsed), note: capLeft !== null ? `${formatDuration(capLeft)} to the cap` : '' };
  const split = race && race.status !== 'none' && race.delta !== null ? race : null;
  const splitColor = !split || split.status === 'tied' ? colors.textSecondary : split.status === 'ahead' ? colors.ahead : colors.behind;

  const clock = (
    <View style={styles.clockBlock}>
      <View style={styles.clockRow}>
        <View style={styles.clockMain}>
          <Text style={styles.clock} accessibilityLabel={`${mainClock.note ? '' : 'Elapsed time '}${formatDuration(mainClock.ms)} ${mainClock.note}`}>
            {mainClock.text}
          </Text>
          {mainClock.note ? <Text style={styles.capLabel}>{mainClock.note}</Text> : null}
        </View>
        {opponent ? (
          <View style={styles.clockSide} accessible accessibilityLiveRegion="polite" accessibilityLabel={split ? `${split.status === 'tied' ? 'Level with' : split.status === 'ahead' ? 'Ahead of' : 'Behind'} past you` : 'First split pending'}>
            {/* Overtaking (or being overtaken) lands with a small bump. */}
            <Bump trigger={split?.status ?? 'none'} amount={1.12}>
              <Text style={[styles.delta, { color: splitColor }]}>{!split ? '±0' : split.status === 'tied' ? '±0' : split.unit === 'reps' ? formatRepDelta(split.delta!) : formatDelta(split.delta!)}</Text>
            </Bump>
            <Text style={styles.capLabel}>{!split ? 'vs past you' : split.status === 'tied' ? 'dead even' : split.status === 'ahead' ? 'ahead of past you' : 'behind past you'}</Text>
          </View>
        ) : scoring === 'reps' ? (
          <View style={styles.clockSide}>
            <Text style={styles.delta}>{reps}</Text>
            <Text style={styles.capLabel}>{repWord(reps)} so far</Text>
          </View>
        ) : null}
      </View>
      {opponent ? <RaceTrack you={youProgress} opponent={oppProgress} behind={split?.status === 'behind'} /> : null}
    </View>
  );

  // ---------------------------------------------------------------- stage
  let stage: React.ReactNode;
  let controls: React.ReactNode;

  if (resting) {
    const total = Math.max(1, (state.restEndsAtMs ?? 0) - (state.restStartedAtMs ?? elapsed));
    const upcoming = state.rounds[state.currentRoundIndex + 1]?.exercises[0];
    stage = (
      <Animated.View key={`rest-${state.currentRoundIndex}`} entering={fadeIn(0, 260)} style={styles.stage}>
        <Text style={[styles.kicker, { color: colors.rest }]}>{windowed ? (noun === 'Minute' ? 'Rest until the minute' : 'Rest until the next set') : 'Breathe'}</Text>
        <View style={styles.room} onLayout={(e) => setRoom(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
          {room > 0 ? (
            <ProgressRing progress={(restLeft ?? 0) / total} size={Math.max(104, Math.min(room, isWide ? 300 : 230))} stroke={6} color={colors.rest} glideMs={TICK_MS + 40}>
              <Text style={[styles.ringNumber, room < 150 && styles.ringNumberSmall]}>{formatCountdown(restLeft ?? 0)}</Text>
            </ProgressRing>
          ) : null}
        </View>
        {upcoming && (
          <View style={styles.upFirst}>
            <ExerciseAnimation exerciseId={upcoming.scaledExerciseId} category={meta.get(upcoming.scaledExerciseId)?.category} size={84} playing={liveDemos} />
            <View style={styles.flex}>
              <Text style={styles.label}>Next</Text>
              <Text style={styles.upFirstName}>{nameOf(upcoming.scaledExerciseId)}</Text>
              <Text style={[styles.secondary, styles.left]}>{describeTarget(upcoming, scoring)}</Text>
              {firstCue(upcoming, meta) ? (
                <Text style={styles.restCue} numberOfLines={2}>
                  {firstCue(upcoming, meta)}
                </Text>
              ) : null}
            </View>
          </View>
        )}
      </Animated.View>
    );
    controls =
      !windowed && state.phase === 'rest' ? (
        <View style={styles.row}>
          <Button title={`${restStepSec} sec`} variant="secondary" icon="plus" size="lg" onPress={onExtendRest} style={styles.flex} accessibilityLabel={`Add ${restStepSec} seconds of rest`} />
          <Button title="Skip rest" icon="skip" size="lg" onPress={onSkipRest} style={styles.flex} />
        </View>
      ) : null;
  } else {
    const timed = !!ex?.durationSec;
    const countReps = timed ? scoring === 'reps' : true;
    const stepKey = `${state.loop ?? 0}-${state.currentRoundIndex}-${state.currentExerciseIndex}`;
    const cue = firstCue(ex, meta);
    const secondsLeft = Math.ceil((stepLeft ?? 0) / 1000);
    const figure = Math.max(84, Math.min(room, isWide ? 400 : 270));
    stage = (
      <View style={styles.stage}>
        <Animated.View key={stepKey} entering={riseIn(0)} style={styles.stepHead}>
          <View style={styles.count} accessible accessibilityLabel={timed ? `${secondsLeft} seconds left` : describeTarget(ex, scoring)}>
            <Text style={[styles.countNumber, timed && secondsLeft <= 3 && { color: colors.behind }]}>{timed && stepLeft !== null ? formatCountdown(stepLeft) : ex?.targetReps ?? ''}</Text>
            <Text style={styles.capLabel}>{timed ? (secondsLeft >= 60 ? 'min' : 'sec') : repWord(ex?.targetReps ?? 0)}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.exerciseName} numberOfLines={2} adjustsFontSizeToFit accessibilityRole="header">
              {ex ? nameOf(ex.scaledExerciseId) : ''}
            </Text>
            {timed && countReps ? <Text style={styles.maxReps}>As many as you can</Text> : null}
            {cue ? (
              <Text style={styles.cue} numberOfLines={2}>
                {cue}
              </Text>
            ) : null}
          </View>
        </Animated.View>
        <View style={styles.room} onLayout={(e) => setRoom(Math.min(e.nativeEvent.layout.width, e.nativeEvent.layout.height))}>
          {room > 0 && ex && liveDemos ? (
            <Animated.View key={`fig-${stepKey}`} entering={fadeIn(80, 300)}>
              {timed && stepLeft !== null ? (
                <ProgressRing progress={stepLeft / (ex.durationSec! * 1000)} size={figure} stroke={6} glideMs={TICK_MS + 40}>
                  <ExerciseAnimation exerciseId={ex.scaledExerciseId} category={exMeta?.category} size={Math.round(figure * 0.76)} background={null} playing={state.phase === 'active'} />
                </ProgressRing>
              ) : (
                <ExerciseAnimation exerciseId={ex.scaledExerciseId} category={exMeta?.category} size={figure} playing={state.phase === 'active'} background={null} />
              )}
            </Animated.View>
          ) : room > 0 && timed && stepLeft !== null ? (
            <ProgressRing progress={stepLeft / (ex!.durationSec! * 1000)} size={figure} stroke={6} glideMs={TICK_MS + 40}>
              <Text style={styles.ringNumber}>{formatCountdown(stepLeft)}</Text>
            </ProgressRing>
          ) : null}
        </View>
        {nextEx && hasNext && (
          <Animated.View key={`next-${stepKey}`} entering={fadeIn(160, 260)} style={styles.nextUp}>
            <ExerciseAnimation exerciseId={nextEx.scaledExerciseId} category={meta.get(nextEx.scaledExerciseId)?.category} size={36} playing={false} />
            <Text style={styles.nextText} numberOfLines={1}>
              <Text style={styles.nextLabel}>Next </Text>
              {describeTarget(nextEx, scoring)} · {nameOf(nextEx.scaledExerciseId)}
            </Text>
          </Animated.View>
        )}
      </View>
    );
    controls = (
      <View style={styles.controls}>
        {countReps && ex && (
          <View style={styles.repControls}>
            <IconButton icon="minus" label="One rep less" size={48} onPress={() => onRep(-1)} />
            <View style={styles.repCountWrap}>
              <Bump trigger={ex.completedReps}>
                <Text style={styles.repCount}>{ex.completedReps}</Text>
              </Bump>
              <Text style={styles.capLabel}>{ex.targetReps ? `of ${ex.targetReps}` : 'counted'}</Text>
            </View>
            <IconButton icon="plus" label="One more rep" size={48} onPress={() => onRep(1)} />
          </View>
        )}
        {canCompleteManually(state) ? (
          <Button title={hasNext ? 'Done, next' : style === 'fight' ? 'Finish it' : 'Finish'} size="lg" icon={hasNext ? 'forward' : 'check'} onPress={onDone} accessibilityHint="Marks this movement complete" />
        ) : timed ? (
          <Text style={styles.autoNote}>Moves on by itself when the time is up</Text>
        ) : null}
      </View>
    );
  }

  const easier = ex && !ex.done ? meta.get(ex.scaledExerciseId)?.easierVariantId : undefined;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, { paddingHorizontal: gutter }]}>
        {isWide ? (
          <View style={styles.wide}>
            <View style={[styles.flex, styles.wideStage]}>{stage}</View>
            <View style={styles.wideSide}>
              {strip}
              {clock}
              <UpNext state={state} meta={meta} scoring={scoring} count={height < 780 ? 2 : 4} />
              <View style={styles.flex} />
              {controls}
              <Text style={styles.shortcuts}>Space next · ↑ ↓ reps · P pause</Text>
            </View>
          </View>
        ) : (
          <>
            {strip}
            <View style={styles.flex}>{stage}</View>
            <View style={styles.bottom}>
              {clock}
              {controls}
            </View>
          </>
        )}
      </View>

      <Animated.View pointerEvents="none" style={[styles.flash, { backgroundColor: flashTone }, flashStyle]} />
      {paused && (
        <Animated.View entering={fadeIn(0, 180)} style={styles.pauseOverlay} accessibilityViewIsModal>
          <View style={styles.pauseCard}>
            <View style={styles.centeredBox}>
              <Bubble>{banter('paused', seed + doneSteps)}</Bubble>
              <Monster workoutId={state.workoutId} color={color} size={132} mood={style === 'calm' ? 'sleep' : 'idle'} alive accessibilityLabel={workout?.name} />
              <Text style={styles.clock} accessibilityLabel={`Elapsed time ${formatDuration(elapsed)}`}>
                {formatDuration(elapsed)}
              </Text>
            </View>
            <Text style={styles.secondary}>The clock is stopped. Paused time never counts.</Text>
            <View style={{ height: spacing.md }} />
            <Button title="Resume" icon="play" size="lg" onPress={onResume} />
            {easier && (
              <Button
                title={`Make it easier: ${nameOf(easier)}`}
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
function UpNext({ state, meta, scoring, count }: { state: ActiveWorkoutState; meta: Meta; scoring: string | undefined; count: number }) {
  const styles = useStyles();
  const upcoming: { key: string; ex: ActiveWorkoutState['rounds'][number]['exercises'][number]; round: number }[] = [];
  const isAmrap = state.structure.format === 'amrap';
  for (let r = state.currentRoundIndex, guard = 0; upcoming.length < count && guard < 40; guard++) {
    const round = state.rounds[r % Math.max(1, state.rounds.length)];
    if (!round || (!isAmrap && r >= state.rounds.length)) break;
    round.exercises.forEach((e, i) => {
      if (upcoming.length >= count) return;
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
            {describeTarget(ex, scoring)} · {meta.get(ex.scaledExerciseId)?.name ?? ex.scaledExerciseId}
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
  shrink: { flexShrink: 1 },
  stage: { flex: 1, alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md, paddingBottom: spacing.sm + 4 },
  stepHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, alignSelf: 'stretch', maxWidth: 620 },
  count: { alignItems: 'center', minWidth: 72 },
  countNumber: { ...typography.numeral, fontSize: 60, lineHeight: 60, color: colors.accent },
  exerciseName: { fontFamily: fonts.display, fontSize: 27, lineHeight: 31, letterSpacing: -0.7, color: colors.text },
  maxReps: { ...typography.callout, fontFamily: fonts.semibold, color: colors.accent, marginTop: 2 },
  cue: { ...typography.callout, color: colors.textSecondary, marginTop: 3 },
  // Whatever height is left goes to the demo, so nothing ever runs into anything else.
  room: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ringNumber: { ...typography.numeral, color: colors.text },
  ringNumberSmall: { fontSize: 44, lineHeight: 48, letterSpacing: -1.4 },
  nextUp: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5, paddingLeft: 5, paddingRight: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, maxWidth: '100%' },
  nextText: { ...typography.callout, color: colors.textSecondary, flexShrink: 1 },
  left: { textAlign: 'left' },
  restCue: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  nextLabel: { color: colors.textMuted },
  bottom: { gap: spacing.sm + 4 },
  clockBlock: { gap: 6 },
  clockRow: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.md },
  clockMain: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexShrink: 1 },
  clock: { ...typography.numeral, fontSize: 48, lineHeight: 52, letterSpacing: -1.8, color: colors.text },
  clockSide: { alignItems: 'flex-end' },
  delta: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, letterSpacing: -0.7, color: colors.text, fontVariant: ['tabular-nums'] },
  capLabel: { ...typography.caption, color: colors.textMuted },
  controls: { gap: spacing.sm + 4 },
  repControls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xl },
  repCountWrap: { alignItems: 'center', minWidth: 72 },
  repCount: { fontFamily: fonts.displaySemi, fontSize: 32, lineHeight: 36, letterSpacing: -0.8, color: colors.text, fontVariant: ['tabular-nums'] },
  autoNote: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  row: { flexDirection: 'row', gap: spacing.sm },
  countdownWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.md },
  countdownTight: { gap: spacing.sm + 4 },
  countdown: { ...typography.numeral, fontSize: 76, lineHeight: 84, letterSpacing: -3, color: colors.accent },
  kicker: { ...typography.overline, color: colors.textSecondary, letterSpacing: 2 },
  upFirst: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, padding: 10, paddingRight: spacing.lg, maxWidth: 420 },
  upFirstName: { ...typography.subheading, color: colors.text, marginTop: 2 },
  label: { ...typography.overline, color: colors.textMuted },
  centeredBox: { alignItems: 'center' },
  secondary: { ...typography.callout, color: colors.textSecondary, textAlign: 'center' },
  wide: { flex: 1, flexDirection: 'row', gap: spacing.xl, marginTop: spacing.md },
  wideStage: { backgroundColor: colors.surface, borderRadius: radius.xl + 6, borderWidth: 1, borderColor: colors.border, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, alignItems: 'stretch' },
  wideSide: { width: 380, gap: spacing.lg },
  shortcuts: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
  flash: { ...StyleSheet.absoluteFill, opacity: 0 },
  pauseOverlay: { ...StyleSheet.absoluteFill, backgroundColor: withAlpha(colors.background, 0.97), alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  pauseCard: { width: '100%', maxWidth: 400, gap: spacing.sm + 2, alignItems: 'stretch' },
}));
