import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { Redirect, useNavigation, useRouter, type Href } from 'expo-router';
import { usePreventRemove } from 'expo-router/react-navigation';
import { SafeAreaView } from 'react-native-safe-area-context';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Button, IconButton } from '../../src/components/Button';
import { ExerciseAnimation } from '../../src/components/ExerciseAnimation';
import { Bubble, FocusLines } from '../../src/components/Arena';
import { BattleStrip, type Blow } from '../../src/components/BattleStrip';
import { CountStrip } from '../../src/components/CountStrip';
import { RestScene, TapStage, UndoPill, stageTalks } from '../../src/components/FightStage';
import { VersusScene } from '../../src/components/FightScene';
import { Icon } from '../../src/components/Icon';
import { Monster } from '../../src/components/Monster';
import { RaceTrack } from '../../src/components/RaceRails';
import { Flip, SidePips } from '../../src/components/Sides';
import { Bump, fadeIn, popIn, ProgressRing, riseIn, useFlash } from '../../src/components/motion';
import { confirmAction, isConfirmOpen } from '../../src/components/Dialogs';
import { Text, TextLimit } from '../../src/components/Text';
import { banter, monsterCard } from '../../src/content/monsters';
import { phaseAt, sceneAt, storyOf } from '../../src/content/stories';
import { getExercisesByIds, getWorkoutById, parseJsonArray } from '../../src/db/repository';
import type { ExerciseRow } from '../../src/db/schema';
import { battleMood, battleStyle, cost, damageFor, healthOf, roundNotches } from '../../src/domain/battle';
import { isTooMuch } from '../../src/domain/body';
import { judgeBlow, judgeCount, type Marks } from '../../src/domain/crit';
import { planAlerts } from '../../src/domain/fightAlerts';
import { hasMedals, medalPacer, nextMedal, type Medal } from '../../src/domain/medals';
import { getLiveRace, getOpponentProgress, opponentRepsAt, type OpponentCheckpoint } from '../../src/domain/rematch';
import { hasPace } from '../../src/domain/pace';
import { eachSide, isMirrored, repsOnSide, sideLine, sideName, switchCue, switchNote, switchSeconds } from '../../src/domain/sides';
import { getElapsedActiveMs, holdTimer, pauseTimer, resumeTimer, startTimer } from '../../src/domain/timer';
import type { ActiveWorkoutState } from '../../src/domain/types';
import { formatCountdown, formatDelta, formatDuration, formatRepDelta, formatRoundsAndReps, plural, titleCase } from '../../src/domain/utils';
import { advanceClock, readyNow, switchRemainingMs } from '../../src/engine/clock';
import { guessReps, isOpenEnded, recount, repsInSet, restingFrom } from '../../src/engine/count';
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
  hasOtherSide,
  isExerciseComplete,
  isWindowed,
  liveReps,
  roundNoun,
  pauseState,
  restRemainingMs,
  resumeState,
  sideOf,
  sideRemainingMs,
  skipRest,
  startWorkout,
  stepsPerPass,
  structureLabel,
  swapExercise,
  switchSide,
  windowRemainingMs,
  type EngineEvent,
  type EngineResult,
} from '../../src/engine/workoutEngine';
import { useLayout } from '../../src/hooks/useLayout';
import { saveCount } from '../../src/services/countService';
import { growl, haptic, playSound, prepareAudio, say, stopSpeaking } from '../../src/services/cues';
import { cancelRestAlerts, scheduleRestAlerts } from '../../src/services/notificationService';
import { CRITICAL, dareOf, getMedalCase } from '../../src/services/rewardService';
import { afterSessionEnded } from '../../src/services/sessionEffects';
import {
  abandonSession,
  appendEvent,
  finishSession,
  forgetWritten,
  getBeaten,
  getCheckpoints,
  getResultBySession,
  recordEngineEvents,
  saveSessionState,
  type Written,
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

/** How long a set that was ticked off can be taken back. */
const UNDO_MS = 6000;
/** Finding a button by ear takes longer. */
const UNDO_SLOW_MS = 20_000;
/** A tap this soon after the last rep of a set was meant for that set, not for the next one. */
const SETTLE_MS = 600;
/** A break shorter than this has no room for a monster's opinion, spoken after the coach's. */
const TALK_MS = 10_000;
/** A fight paused for longer than this was put down, and the screen may go dark. */
const PAUSE_AWAKE_MS = 2 * 60_000;
/** What the "more time" button adds while changing sides. */
const MORE_SWITCH_MS = 10_000;

/** How long the clock waits for the other side of this movement. */
const switchTime = (exerciseId: string) => switchSeconds(exerciseId, useSettings.getState().switchPace) * 1000;

/** Who the athlete is racing: a past attempt or, when there is none, the pace of a medal. */
interface Rival {
  medal: Medal | null;
  checkpoints: OpponentCheckpoint[];
  finalMs: number;
  finalReps: number;
}

/** The word on a blow: a finished round, and a movement that takes no points of its own. */
const WORDS = {
  round: ['POW!', 'BONK!', 'WHAM!', 'BIFF!', 'THWACK!', 'KAPOW!'],
  step: ['Bop!', 'Zap!', 'Oof!', 'Pow!', 'Bam!'],
  wake: ['Huh?', 'Hm?', 'Eh?', 'What?', 'Mmf?'],
  calm: ['Yawn', 'Zzz', 'Mmm', 'Aaah'],
} as const;

type Meta = Map<string, ExerciseRow>;

const nameIn = (meta: Meta, id: string) => meta.get(id)?.name ?? titleCase(id);

/** How worried the monster is: not at all, a little, a lot. */
const troubleOf = (ratio: number) => (ratio > 0.5 ? 0 : ratio > 0.25 ? 1 : 2);

/** What it says between rounds; a boss announces its next phase. */
const restWords = (s: ActiveWorkoutState, seed: number, trouble: number) =>
  phaseAt(s.workoutId, s.currentRoundIndex + 1)?.line ?? banter(trouble === 0 ? 'rest' : trouble === 1 ? 'half' : 'low', seed + s.currentRoundIndex + 1);

/** What it says before the first blow. */
const openingWords = (workoutId: string, seed: number, rematch: boolean) => phaseAt(workoutId, 0)?.line ?? (rematch ? banter('rematch', seed) : monsterCard(workoutId).taunt);

function describeTarget(ex: ActiveWorkoutState['rounds'][number]['exercises'][number] | undefined, scoring: string | undefined): string {
  if (!ex) return '';
  // An interval that belongs to one side says which; any other one-sided set is shared.
  const each = ex.side ? `${ex.durationSec} s · ${sideName(ex.scaledExerciseId, ex.side).toLowerCase()}` : eachSide(ex.scaledExerciseId, { reps: ex.targetReps, durationSec: ex.durationSec });
  if (ex.durationSec) {
    const open = scoring === 'reps' && !ex.targetReps && hasPace(ex.scaledExerciseId);
    return each ? `${each}${open ? ' · max reps' : ''}` : open ? `${ex.durationSec}s · max reps` : `${ex.durationSec} seconds`;
  }
  return each ?? `${ex.targetReps} ${repWord(ex.targetReps)}`;
}

const repWord = (n: number) => (n === 1 ? 'rep' : 'reps');

/** The one coaching cue worth reading mid-set. */
function firstCue(ex: ActiveWorkoutState['rounds'][number]['exercises'][number] | undefined, meta: Meta): string {
  const cues = ex ? meta.get(ex.scaledExerciseId)?.cuesJson : undefined;
  return cues ? parseJsonArray(cues)[0] ?? '' : '';
}

/** `now`: it starts this second, so it also says which side goes first. */
function spokenStep(ex: ActiveWorkoutState['rounds'][number]['exercises'][number] | undefined, meta: Meta, now = false): string {
  if (!ex) return '';
  const name = nameIn(meta, ex.scaledExerciseId);
  if (ex.side) return `${name}, ${ex.durationSec} seconds. ${sideLine(ex.scaledExerciseId, ex.side)}`;
  const each = eachSide(ex.scaledExerciseId, { reps: ex.targetReps, durationSec: ex.durationSec });
  if (each) return `${name}, ${each.replace(/ s\b/, ' seconds')}.${now ? ` ${sideLine(ex.scaledExerciseId, 1)} first.` : ''}`;
  return ex.durationSec ? `${name}, ${ex.durationSec} seconds` : `${ex.targetReps} ${name}`;
}

export { FightError as ErrorBoundary } from '../../src/components/ErrorScreen';

/** The fight cannot scroll: its text grows only as far as the screen has room. */
export default function ActiveWorkoutScreen() {
  const { height } = useWindowDimensions();
  return (
    <TextLimit max={height < 700 ? 1.15 : 1.35}>
      <Fight />
    </TextLimit>
  );
}

function Fight() {
  const styles = useStyles();
  const router = useRouter();
  const { isWide, gutter, width, height, bigText } = useLayout();
  const sessionId = useWorkoutStore((s) => s.sessionId);
  const state = useWorkoutStore((s) => s.state);
  const timer = useWorkoutStore((s) => s.timer);
  const opponentSessionId = useWorkoutStore((s) => s.opponentSessionId);
  const yourCheckpoints = useWorkoutStore((s) => s.yourCheckpoints);
  const keepAwake = useSettings((s) => s.keepAwake);
  const liveDemos = useSettings((s) => s.liveDemos);
  const restStepSec = useSettings((s) => s.restStepSec);
  const athlete = useSettings((s) => s.athlete);

  const [now, setNow] = useState(Date.now());
  const [meta, setMeta] = useState<Meta>(new Map());
  const [workout, setWorkout] = useState<{ id: string; name: string; color: string; kind: string } | null>(null);
  /** How many times this monster has gone down before. */
  const [wins, setWins] = useState<number | null>(null);
  const [blow, setBlow] = useState<Blow | null>(null);
  /** Something the monster lets slip mid-fight. */
  const [aside, setAside] = useState<string | null>(null);
  const [room, setRoom] = useState({ w: 0, h: 0 });
  /** How much of the stage its bottom row takes, so the undo button can sit right above it. */
  const [foot, setFoot] = useState(0);
  const [opponent, setOpponent] = useState<Rival | null>(null);
  const rivalRef = useRef<OpponentCheckpoint[]>([]);
  rivalRef.current = opponent?.checkpoints ?? [];
  const [dare, setDare] = useState<string | null>(null);
  /** Nobody needs to be told twice that the stage counts reps. */
  const [tapped, setTapped] = useState(false);
  /** The interval that just ended: the best ones from before it, and the critical hit it landed. Its count may still change. */
  const lastSet = useRef<{ marks: Marks; crit: Promise<string | null> | null }>({ marks: {}, crit: null });
  /** When something ended that a finger may still be on its way to. */
  const settledAt = useRef(0);
  const undo = useRef<{ state: ActiveWorkoutState; keep: number; written: Promise<Written | null> } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoMs = useRef(UNDO_MS);
  const [undoLabel, setUndoLabel] = useState<string | null>(null);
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
    return stopSpeaking;
  }, []);

  const isPaused = state?.phase === 'paused';
  /** Paused and put down: no reason to keep the screen on for anybody. */
  const [dozing, setDozing] = useState(false);
  useEffect(() => {
    if (!isPaused) {
      setDozing(false);
      return;
    }
    const t = setTimeout(() => setDozing(true), PAUSE_AWAKE_MS);
    return () => clearTimeout(t);
  }, [isPaused]);

  useEffect(() => {
    if (!keepAwake || dozing) return;
    let awake = false;
    let disposed = false;
    const release = () => deactivateKeepAwake('rematch-workout').catch(() => undefined);
    activateKeepAwakeAsync('rematch-workout')
      .then(() => {
        awake = true;
        // The screen went away before the lock arrived: give it straight back.
        if (disposed) void release();
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      // Only release a lock we actually hold (the web API rejects otherwise).
      if (awake) void release();
    };
  }, [keepAwake, dozing]);

  useEffect(() => {
    const s = useWorkoutStore.getState().state;
    if (!s) return;
    const ids = new Set<string>();
    for (const r of s.rounds) for (const e of r.exercises) ids.add(e.scaledExerciseId).add(e.exerciseId);
    void (async () => {
      const m = await getExercisesByIds([...ids]);
      // Easier variants all the way down, for the "make it easier" option: it can be asked for twice.
      for (let guard = 0; guard < 6; guard++) {
        const easier = [...m.values()].flatMap((e) => (e.easierVariantId && !m.has(e.easierVariantId) ? [e.easierVariantId] : []));
        if (easier.length === 0) break;
        for (const [id, e] of await getExercisesByIds(easier)) m.set(id, e);
      }
      setMeta(m);
    })().catch((error) => console.warn('[rematch] movements failed to load', error));
    getWorkoutById(s.workoutId).then((w) => w && setWorkout({ id: w.id, name: w.name, color: w.identityColor, kind: w.kind }));
    getBeaten().then((all) => setWins(all.get(s.workoutId)?.wins ?? 0)).catch(() => setWins(0));
  }, [sessionId]);

  const structure = state?.structure;
  const swaps = state?.exerciseSwaps;
  const size = state?.partialKey;
  useEffect(() => {
    let live = true;
    const meet = (rival: Rival | null) => {
      if (live) setOpponent(rival);
    };
    if (opponentSessionId) {
      void Promise.all([getCheckpoints(opponentSessionId), getResultBySession(opponentSessionId)]).then(([checkpoints, result]) =>
        meet({ medal: null, checkpoints, finalMs: result?.completionMs ?? checkpoints[checkpoints.length - 1]?.elapsedActiveMs ?? 0, finalReps: result?.scoreReps ?? result?.totalReps ?? 0 }),
      );
    } else if (workout && structure && size && hasMedals(workout.kind)) {
      // Nobody to race yet: the next medal sets the pace.
      void getMedalCase(workout.id)
        .catch(() => null)
        .then((medals) => {
          const medal = nextMedal(medals?.sizes[size] ?? null) ?? 'gold';
          const checkpoints = medalPacer(structure, medal, swaps);
          const last = checkpoints[checkpoints.length - 1];
          meet(last ? { medal, checkpoints, finalMs: last.elapsedActiveMs, finalReps: last.reps ?? 0 } : null);
        });
    } else meet(null);
    return () => {
      live = false;
    };
  }, [opponentSessionId, workout, structure, swaps, size]);

  useEffect(() => {
    if (sessionId) void dareOf(sessionId).then((d) => setDare(d?.text ?? null)).catch(() => undefined);
  }, [sessionId]);

  const dropUndo = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    undo.current = null;
    setUndoLabel(null);
  }, []);
  /** Counts down only while the fight goes on: whoever pauses to sort out a mistake still finds the button. */
  const holdUndo = useCallback(() => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
  }, []);
  const armUndo = useCallback(() => {
    holdUndo();
    if (undo.current) undoTimer.current = setTimeout(dropUndo, undoMs.current);
  }, [dropUndo, holdUndo]);
  useEffect(() => holdUndo, [holdUndo]);
  useEffect(() => {
    // On the web this always answers yes, whoever is there.
    if (Platform.OS !== 'web') void AccessibilityInfo.isScreenReaderEnabled().then((on) => on && (undoMs.current = UNDO_SLOW_MS)).catch(() => undefined);
  }, []);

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
        say(outcome.isNewPb ? 'New personal best!' : 'Workout complete.');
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
  const land = useCallback((damage: number, round: boolean, crit: boolean) => {
    const fight = styleRef.current === 'fight';
    setBlow((last) => {
      const n = (last?.n ?? 0) + 1;
      const words = styleRef.current !== 'fight' ? WORDS[styleRef.current] : round ? WORDS.round : WORDS.step;
      return { n, label: crit ? 'CRIT!' : fight && !round && damage > 0 ? `−${damage}` : words[n % words.length], big: fight && (round || crit) };
    });
    if (!fight) return;
    playSound(crit ? 'crit' : 'hit');
    if (crit) haptic('heavy');
  }, []);

  /** Picks this session's lines out of the many. */
  const seed = useMemo(() => [...(sessionId ?? '')].reduce((sum, c) => sum + c.charCodeAt(0), 0), [sessionId]);

  /** Half of a one-sided set is done: heard, felt, seen and said. */
  const otherSide = useCallback(
    (exerciseId: string) => {
      const words = `${switchCue(exerciseId)}. ${sideLine(exerciseId, 2)}.`;
      pulse(colors.rest);
      playSound('switch');
      haptic('warning');
      say(words);
    },
    [pulse],
  );

  const cues = useCallback(
    (events: EngineEvent[], s: ActiveWorkoutState) => {
      if (events.some((e) => e.type === 'RestStarted')) pulse(colors.rest);
      else if (events.some((e) => e.type === 'RestEnded' || (e.type === 'Checkpoint' && e.kind === 'round'))) pulse(colors.accent);
      // Back from the pocket several things can have happened at once. Only the step that is on now is worth a word.
      const latest = events.map((e) => e.type).lastIndexOf('StepStarted');
      const turned = events.slice(latest + 1).some((e) => e.type === 'SideSwitch');
      for (const [i, e] of events.entries()) {
        if (e.type === 'Checkpoint' && e.kind === 'round') {
          playSound('done');
          haptic('success');
        } else if (e.type === 'Checkpoint' && e.kind === 'step') {
          haptic('medium');
        } else if (e.type === 'RestStarted') {
          playSound('rest');
          const next = s.rounds[Math.min(s.currentRoundIndex + 1, s.rounds.length - 1)]?.exercises[0];
          if (s.phase === 'rest') say(`Rest. Next, ${spokenStep(next, meta)}`);
          // Long enough to hear the monster out as well.
          if (s.phase === 'rest' && styleRef.current === 'fight' && (restRemainingMs(s, e.atMs) ?? 0) >= TALK_MS) growl(s.workoutId, restWords(s, seed, troubleOf(healthOf(s, e.atMs).ratio)));
        } else if (e.type === 'RestEnded') {
          playSound('go');
        } else if (e.type === 'StepStarted' && s.phase === 'active' && i === latest) {
          const ex = getCurrentExercise(s);
          say(turned && ex ? `${nameIn(meta, ex.scaledExerciseId)}. ${sideLine(ex.scaledExerciseId, 2)}.` : spokenStep(ex, meta, true));
        } else if (e.type === 'SideSwitch' && s.phase === 'switch') {
          otherSide(e.exerciseId);
        } else if (e.type === 'SideReady' && s.phase === 'active') {
          playSound('go');
          haptic('medium');
        } else if (e.type === 'TimeCapReached') {
          haptic('warning');
        }
      }
    },
    [meta, otherSide, pulse, seed],
  );

  const apply = useCallback(
    (r: EngineResult, /** Where to go back to if this was a mistake. */ back?: { state: ActiveWorkoutState; label: string }) => {
      const { sessionId: id, state: before, yourCheckpoints: earlier } = useWorkoutStore.getState();
      if (!id || finishing.current) return;
      let after = r.state;
      if (r.events.length) {
        dropUndo();
        const round = r.events.some((e) => e.type === 'Checkpoint' && e.kind === 'round');
        const steps = r.events.filter((e) => e.type === 'Checkpoint' && e.kind === 'step').length;
        const at = r.events[0].atMs;
        const known = before?.marks ?? {};
        let crit = false;
        // The button that ended a rest is gone, and "Done" is where it was.
        if (r.events.some((e) => e.type === 'RestEnded')) settledAt.current = Date.now();
        if (before && (round || steps > 0)) {
          settledAt.current = Date.now();
          // A minute that ran out ends a round without its set. Coming back from the background can
          // end several at once; none of those was seen.
          if (styleRef.current === 'fight' && steps === 1) {
            const verdict = judgeBlow(back?.state ?? before, at, known);
            crit = verdict.crit;
            after = { ...after, marks: verdict.marks };
          }
          // The very last blow belongs to the result screen.
          const ended = getCurrentExercise(before);
          if (steps > 0 && r.state.phase !== 'completed') land(r.state.structure.format === 'amrap' || !ended ? 0 : cost(ended), round, crit);
        }
        const cps = r.events.flatMap((e) =>
          e.type === 'Checkpoint' && e.kind !== 'cap' ? [{ checkpointKey: e.key, label: e.label, elapsedActiveMs: e.atMs, reps: e.reps }] : [],
        );
        if (cps.length) useWorkoutStore.getState().addCheckpoints(cps);
        const written = recordEngineEvents(id, r.events)
          .then(async (w) => (crit ? { ...w, events: [...w.events, await appendEvent(id, CRITICAL, {}, at)] } : w))
          .catch((err) => {
            console.error('[rematch] telemetry write failed', err);
            return null;
          });
        lastSet.current = { marks: known, crit: crit ? written.then((w) => w?.events[w.events.length - 1] ?? null) : null };
        // The clock can beat the tap to it. Then the set was not ticked off, and there is nothing to take back.
        if (back && steps > 0 && r.state.phase !== 'completed') {
          undo.current = { state: back.state, keep: earlier.length, written };
          setUndoLabel(back.label);
          armUndo();
        }
      }
      useWorkoutStore.getState().setState(after);
      if (r.events.length) cues(r.events, after);
      const done = r.events.find((e) => e.type === 'WorkoutCompleted');
      if (after.phase === 'completed' && done) {
        void finish(after, done.atMs);
        return;
      }
      persist(after, r.events.length > 0);
    },
    [armUndo, cues, dropUndo, finish, land, persist],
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
        void cancelRestAlerts();
        return;
      }
      if (next !== 'background' || !useSettings.getState().restAlerts) return;
      const { state: s, timer: t } = useWorkoutStore.getState();
      if (!s || finishing.current) return;
      const known = metaRef.current;
      const alerts = planAlerts(s, t, Date.now(), { step: (ex) => spokenStep(ex, known), name: (id) => nameIn(known, id), switchTime });
      if (alerts.length) void scheduleRestAlerts(alerts);
    });
    return () => {
      sub.remove();
      void cancelRestAlerts();
    };
  }, []);

  const applyRef = useRef(apply);
  applyRef.current = apply;
  const persistRef = useRef(persist);
  persistRef.current = persist;

  // ---------------------------------------------------------------- clock
  /** Everything the clock has done on its own by now. True when a moment passed that a tap could have been meant for. */
  const catchUp = useCallback((at = Date.now()): boolean => {
    const { state: s, timer: t } = useWorkoutStore.getState();
    if (!s || finishing.current || (s.phase !== 'active' && s.phase !== 'switch' && s.phase !== 'rest')) return false;
    const r = advanceClock(s, t, at, switchTime);
    if (r.timer !== t) useWorkoutStore.getState().setTimer(r.timer);
    if (r.state !== s) applyRef.current(r);
    return r.events.length > 0;
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      // Nothing moves while the fight is paused, so nothing has to be drawn either.
      if (useWorkoutStore.getState().state?.phase === 'paused') return;
      const at = Date.now();
      setNow(at);
      catchUp(at);
      const { state: s, timer: t } = useWorkoutStore.getState();
      if (!s || finishing.current || (s.phase !== 'active' && s.phase !== 'switch' && s.phase !== 'rest')) return;
      const el = getElapsedActiveMs(t, at);
      // 3-2-1 beeps before a timed step, a side, a rest or a window ends. A quick change of sides has no room for three.
      const remaining = s.phase === 'rest' ? restRemainingMs(s, el) : s.phase === 'switch' ? switchRemainingMs(s, t, at) : sideRemainingMs(s, el) ?? windowRemainingMs(s, el);
      const from = s.phase === 'switch' ? Math.min(3000, switchTime(getCurrentExercise(s)?.scaledExerciseId ?? '') - 1000) : 3000;
      if (remaining !== null && remaining > 0 && remaining <= from) {
        const key = `${s.phase}-${s.side}-${s.currentRoundIndex}-${s.currentExerciseIndex}-${Math.ceil(remaining / 1000)}`;
        if (key !== lastBeep.current) {
          lastBeep.current = key;
          playSound('tick');
          haptic('light');
        }
      }
      persistRef.current(s);
    }, TICK_MS);
    return () => clearInterval(id);
  }, [catchUp]);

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

  // The taunt is spoken as well when the countdown leaves time to hear it out.
  const opening = workout && wins !== null && style === 'fight' && state?.phase === 'countdown' ? openingWords(workout.id, seed, wins > 0) : null;
  useEffect(() => {
    if (opening && workout && useSettings.getState().countdownSec * 1000 >= TALK_MS / 2) growl(workout.id, opening);
  }, [opening, workout]);

  // ---------------------------------------------------------------- actions
  /** Ends the current set. `from` is what an undo brings back. */
  const complete = useCallback(
    (s: ActiveWorkoutState, from: ActiveWorkoutState) => {
      const ex = getCurrentExercise(s);
      const name = ex ? nameIn(metaRef.current, ex.scaledExerciseId) : 'the last set';
      apply(completeStep(s, getElapsedActiveMs(useWorkoutStore.getState().timer)), { state: from, label: ex?.targetReps ? `${ex.targetReps} ${name}` : name });
    },
    [apply],
  );

  /** The first side of a set of reps is done. The clock runs on: how long the change takes is up to the athlete. */
  const turnRound = useCallback(
    (s: ActiveWorkoutState) => {
      settledAt.current = Date.now();
      useWorkoutStore.getState().setState(s);
      dropUndo();
      otherSide(getCurrentExercise(s)?.scaledExerciseId ?? '');
      persist(s, true);
    },
    [dropUndo, otherSide, persist],
  );

  const onDone = useCallback(() => {
    if (catchUp()) return;
    const { state: s } = useWorkoutStore.getState();
    // Two taps in a row are one: the second would tick off a set nobody has done.
    if (!s || finishing.current || !canCompleteManually(s) || Date.now() - settledAt.current < SETTLE_MS) return;
    if (hasOtherSide(s)) turnRound(switchSide(s));
    else complete(s, s);
  }, [catchUp, complete, turnRound]);

  /** On the other side already. */
  const onReady = useCallback(() => {
    const { state: s, timer: t } = useWorkoutStore.getState();
    if (!s || finishing.current || s.phase !== 'switch') return;
    const r = readyNow(s, t, Date.now());
    useWorkoutStore.getState().setTimer(r.timer);
    apply(r);
  }, [apply]);

  const onMoreSwitch = useCallback(() => {
    const { state: s, timer: t } = useWorkoutStore.getState();
    if (!s || s.phase !== 'switch' || t.resumesAt == null) return;
    useWorkoutStore.getState().setTimer({ ...t, resumesAt: Math.max(Date.now(), t.resumesAt) + MORE_SWITCH_MS });
    haptic('selection');
  }, []);

  /** The interval is over and this is how many it were. Any number can be changed until the next one starts. */
  const onCount = useCallback(
    (reps: number) => {
      if (catchUp()) return;
      const { state: s, sessionId: id, timer: t } = useWorkoutStore.getState();
      const set = s?.phase === 'rest' && !finishing.current ? restingFrom(s) : null;
      if (!s || !id || !set) return;
      const counted = recount(s, set, reps);
      if (counted === s) return;
      const by = (counted.totalReps ?? 0) - (s.totalReps ?? 0);
      const { marks: known, crit: landed } = lastSet.current;
      const verdict = judgeCount(counted.rounds[set.round].exercises[set.step], known);
      const next = { ...counted, marks: verdict.marks };
      useWorkoutStore.getState().recount(next, set, by);
      haptic('selection');
      void saveCount(id, set, by).catch((err) => console.error('[rematch] count not saved', err));
      if (verdict.crit && !landed) {
        lastSet.current = { marks: known, crit: appendEvent(id, CRITICAL, {}, getElapsedActiveMs(t)).catch(() => null) };
        setBlow((last) => ({ n: (last?.n ?? 0) + 1, label: 'CRIT!', big: true }));
        playSound('crit');
      } else {
        // It was not that many after all.
        if (!verdict.crit && landed) {
          lastSet.current = { marks: known, crit: null };
          void landed.then((event) => (event ? forgetWritten({ events: [event], checkpoints: [] }) : undefined)).catch(() => undefined);
        }
        setBlow((last) => ({ n: (last?.n ?? 0) + 1, label: `×${reps}` }));
      }
      persist(next, true);
    },
    [catchUp, persist],
  );

  /** Counts a rep, or takes one back. The last one of a set ends it. Says which rep it was. */
  const onRep = useCallback(
    (delta: number): number | null => {
      const s = useWorkoutStore.getState().state;
      if (!s || finishing.current) return null;
      const over = restingFrom(s);
      if (over && styleRef.current === 'fight') {
        onCount(over.counted ? over.reps + delta : guessReps(s, over, rivalRef.current));
        return null;
      }
      if (s.phase !== 'active') return null;
      const doing = getCurrentExercise(s);
      if (doing?.durationSec && !(styleRef.current === 'fight' && isOpenEnded(s, doing))) return null;
      if (delta > 0 && Date.now() - settledAt.current < SETTLE_MS) return null;
      const next = advanceRep(s, delta);
      if (next === s) return null;
      const n = getCurrentExercise(next)?.completedReps ?? 0;
      if (delta > 0 && canCompleteManually(next) && isExerciseComplete(next)) {
        complete(next, s);
        return n;
      }
      // Every counted rep makes it flinch.
      if (delta > 0) setBlow((last) => ({ n: (last?.n ?? 0) + 1, label: '' }));
      // Counted to the last rep of the first side.
      if (hasOtherSide(s) && sideOf(next) === 2) {
        turnRound(next);
        return n;
      }
      useWorkoutStore.getState().setState(next);
      haptic('light');
      // Both sides count from one.
      const ex = getCurrentExercise(next);
      return ex && !ex.durationSec && sideOf(next) === 2 ? n - repsOnSide(ex.targetReps, 1) : n;
    },
    [complete, onCount, turnRound],
  );

  const onTap = useCallback(() => {
    const n = onRep(1);
    if (n !== null) setTapped(true);
    return n;
  }, [onRep]);

  const onUndo = useCallback(() => {
    const last = undo.current;
    if (!last || finishing.current || useWorkoutStore.getState().state?.phase === 'paused') return;
    dropUndo();
    const { timer: t } = useWorkoutStore.getState();
    // Back to a set that was running: nobody is changing sides any more.
    if (t.resumesAt != null) useWorkoutStore.getState().setTimer(resumeTimer(t));
    useWorkoutStore.getState().rewind(last.state, last.keep);
    void last.written.then((w) => w && forgetWritten(w)).catch(() => undefined);
    stopSpeaking();
    haptic('selection');
    setBlow(null);
    persist(last.state, true);
  }, [dropUndo, persist]);

  // If the rest already ran out, that boundary wins over the tap.
  const onSkipRest = useCallback(() => {
    if (catchUp()) return;
    const { state: s, timer: t } = useWorkoutStore.getState();
    if (!s || finishing.current || s.phase !== 'rest') return;
    apply(skipRest(s, getElapsedActiveMs(t)));
  }, [apply, catchUp]);

  const onExtendRest = useCallback(() => {
    if (catchUp()) return;
    const { state: s } = useWorkoutStore.getState();
    if (!s || finishing.current) return;
    const next = extendRest(s, useSettings.getState().restStepSec);
    useWorkoutStore.getState().setState(next);
    persist(next, true);
  }, [catchUp, persist]);

  const onPause = useCallback(() => {
    catchUp();
    const { state: s, timer: t, sessionId: id } = useWorkoutStore.getState();
    if (!s || !id || finishing.current || (s.phase !== 'active' && s.phase !== 'switch' && s.phase !== 'rest')) return;
    const paused = pauseTimer(t);
    useWorkoutStore.getState().setTimer(paused);
    const next = pauseState(s);
    useWorkoutStore.getState().setState(next);
    stopSpeaking();
    holdUndo();
    void appendEvent(id, 'WorkoutPaused', {}, getElapsedActiveMs(paused));
    persist(next, true);
  }, [catchUp, holdUndo, persist]);

  const onResume = useCallback(() => {
    const { state: s, timer: t, sessionId: id } = useWorkoutStore.getState();
    if (!s || !id || finishing.current || s.phase !== 'paused') return;
    const next = resumeState(s);
    // Paused half way to the other side: the whole change starts again, still off the clock.
    const changing = next.phase === 'switch';
    const resumed = changing ? holdTimer(t, Date.now(), switchTime(getCurrentExercise(next)?.scaledExerciseId ?? '')) : resumeTimer(t);
    useWorkoutStore.getState().setTimer(resumed);
    useWorkoutStore.getState().setState(next);
    if (!changing) playSound('go');
    // The stage was under the button all along.
    settledAt.current = Date.now();
    armUndo();
    void appendEvent(id, 'WorkoutResumed', {}, getElapsedActiveMs(resumed));
    persist(next, true);
  }, [armUndo, persist]);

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
    // Easier on the arms can be harder on the back: what the athlete asked to avoid stays out.
    if (!easierId || isTooMuch(easierId, useSettings.getState().athlete)) return;
    const category = ex.scaledExerciseId === ex.exerciseId ? 'scaled' : 'modified';
    const next = swapExercise(s, ex.exerciseId, easierId, category, getElapsedActiveMs(t));
    // Going back past the swap would quietly undo that too.
    dropUndo();
    useWorkoutStore.getState().setState(next);
    void appendEvent(id, 'ExerciseScaled', { from: ex.scaledExerciseId, to: easierId, category }, getElapsedActiveMs(t));
    persist(next, true);
  }, [dropUndo, meta, persist]);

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
      // Dialogs own the keyboard while open; holding a key must not fire repeatedly. Ctrl+U is the browser's.
      if (isConfirmOpen() || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const s = useWorkoutStore.getState().state;
      if (!s) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (s.phase === 'rest') onSkipRest();
        else if (s.phase === 'switch') onReady();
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
      } else if (e.key === 'u' || e.key === 'U' || e.key === 'Backspace') {
        onUndo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onDone, onReady, onRep, onSkipRest, onPause, onResume, onUndo]);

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
    const changing = state.phase === 'switch';
    const current = getCurrentExercise(state);
    const upcoming = state.rounds[state.currentRoundIndex + 1]?.exercises[0];
    const nameOf = (e: NonNullable<typeof current>) => nameIn(meta, e.scaledExerciseId);
    const roundLabel =
      state.structure.format === 'amrap'
        ? `Round ${(state.roundsCompleted ?? 0) + 1}`
        : state.structure.format === 'death_by'
          ? `${roundNoun(state.structure)} ${state.currentRoundIndex + 1}`
          : `${roundNoun(state.structure)} ${state.currentRoundIndex + 1} of ${state.rounds.length}`;
    const live = race && race.status !== 'none' && race.delta !== null ? race : null;
    const side = sideRemainingMs(state, elapsed);
    const window = windowRemainingMs(state, elapsed);
    // Whatever ends next is what somebody glances at a locked phone for.
    const [left, afterwards] = paused
      ? [null, '']
      : resting
        ? [restRemainingMs(state, elapsed), 'Rest is over']
        : changing
          ? [switchRemainingMs(state, timer, now), 'Go']
          : side !== null
            ? [side, 'Time']
            : window !== null
              ? [window, `${roundNoun(state.structure)} over`]
              : state.structure.format === 'amrap'
                ? [capRemainingMs(state, elapsed), 'Time is up']
                : [null, 'Still fighting?'];
    return {
      name: workout?.name ?? '',
      color: readable(workout?.color ?? colors.accent),
      step: paused ? 'Paused' : resting ? 'Rest' : current ? (changing ? switchCue(current.scaledExerciseId) : nameOf(current)) : workout?.name ?? '',
      detail: changing && current ? sideLine(current.scaledExerciseId, 2) : resting ? (upcoming ? `Next: ${nameOf(upcoming)}` : roundLabel) : current ? `${describeTarget(current, scoring)} · ${roundLabel}` : roundLabel,
      anchor: now - elapsed,
      until: left ? now + left : null,
      resting: resting || changing,
      afterwards,
      paused,
      elapsedLabel: formatDuration(elapsed),
      delta: !live ? '' : live.status === 'tied' ? '±0' : live.unit === 'reps' ? formatRepDelta(live.delta!) : formatDelta(live.delta!),
      deltaTone: live?.status === 'ahead' ? 'ahead' : live?.status === 'behind' ? 'behind' : 'even',
    };
  }, [state, sessionId, exitTo, meta, workout, scoring, race, elapsed, timer, now]);

  const lastActivity = useRef<{ key: string; until: number; delta: string; at: number } | null>(null);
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
    const until = activity.until ?? 0;
    if (prev && prev.key === key && Math.abs(prev.until - until) < 700 && (prev.delta === activity.delta || at - prev.at < ACTIVITY_DELTA_EVERY_MS)) return;
    lastActivity.current = { key, until, delta: activity.delta, at };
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
  const trouble = health ? troubleOf(health.ratio) : 0;
  const lastTrouble = useRef(trouble);
  useEffect(() => {
    const worse = trouble > lastTrouble.current;
    lastTrouble.current = trouble;
    if (!worse || styleRef.current !== 'fight') {
      setAside(null);
      return;
    }
    const words = banter(trouble === 1 ? 'half' : 'low', seed);
    setAside(words);
    if (useWorkoutStore.getState().state?.phase === 'active') growl(useWorkoutStore.getState().state!.workoutId, words);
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
  const nameOf = (id: string) => nameIn(meta, id);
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
    return (
      <SafeAreaView style={styles.safe}>
        {workout ? <FocusLines color={readable(color)} y={36} inner={26} opacity={colors.scheme === 'light' ? 0.2 : 0.13} /> : null}
        <View style={[styles.countdownWrap, height < 720 && styles.countdownTight]}>
          {workout ? (
            <VersusScene workoutId={workout.id} name={workout.name} color={color} style={style} width={Math.min(420, width - gutter * 2)} line={openingWords(state.workoutId, seed, !!wins && style === 'fight')} />
          ) : null}
          <ProgressRing progress={state.countdownRemaining / Math.max(1, useSettings.getState().countdownSec)} size={height < 720 ? 116 : 148} stroke={5} glideMs={1000}>
            <Animated.Text key={state.countdownRemaining} entering={popIn()} style={styles.countdown} maxFontSizeMultiplier={1.15}>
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
          {opponentSessionId ? <Text style={styles.secondary}>Past you is running too. Every movement is a split.</Text> : opponent?.medal ? <Text style={styles.secondary}>{`You are racing the ${opponent.medal} pace.`}</Text> : null}
        </View>
      </SafeAreaView>
    );
  }

  // ---------------------------------------------------------------- shared pieces
  const paused = state.phase === 'paused';
  const resting = state.phase === 'rest' || (paused && state.resumePhase === 'rest');
  const changing = state.phase === 'switch' || (paused && state.resumePhase === 'switch');
  const capLeft = capRemainingMs(state, elapsed);
  const windowLeft = windowRemainingMs(state, elapsed);
  const stepLeft = sideRemainingMs(state, elapsed);
  const restLeft = restRemainingMs(state, elapsed);
  const nextEx =
    state.currentExerciseIndex < (round?.exercises.length ?? 0) - 1
      ? round?.exercises[state.currentExerciseIndex + 1]
      : state.rounds[(state.currentRoundIndex + 1) % Math.max(1, state.rounds.length)]?.exercises[0];
  const hasNext = isAmrap || state.currentRoundIndex < state.rounds.length - 1 || state.currentExerciseIndex < (round?.exercises.length ?? 0) - 1;
  const noun = roundNoun(state.structure);
  const space = Math.min(room.w, room.h);

  const story = storyOf(state.workoutId);
  const phase = phaseAt(state.workoutId, state.currentRoundIndex);
  const restLine = style === 'fight' ? restWords(state, seed, trouble) : null;
  const mood = battleMood(style, health.ratio, resting);

  const strip = (
    <BattleStrip
      workoutId={state.workoutId}
      name={workout?.name ?? ''}
      color={color}
      style={style}
      health={health}
      notches={notches}
      mood={mood}
      line={style !== 'fight' ? null : !resting ? aside : stageTalks(room.h) ? null : restLine}
      portrait={!resting}
      blow={blow}
      points={!isAmrap}
      onPause={paused ? undefined : onPause}
      label={
        isAmrap
          ? `${structureLabel(state.structure)} · ${formatRoundsAndReps(state.roundsCompleted ?? 0, Math.max(0, reps - lastRoundReps))}`
          : state.structure.format === 'death_by'
            ? `${noun} ${state.currentRoundIndex + 1}, until you miss one`
            : phase
              ? `${noun} ${state.currentRoundIndex + 1} of ${state.rounds.length}. ${phase.title}`
              : story?.scenes && state.rounds.length === 1
                ? `Scene ${state.currentExerciseIndex + 1} of ${story.scenes.length}`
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
        : { ms: elapsed, text: formatDuration(elapsed), note: changing ? 'the clock waits' : capLeft !== null ? `${formatDuration(capLeft)} to the cap` : '' };
  /** The interval behind us, while its reps can still be told. Until they are, nobody knows who is ahead. */
  const over = resting && style === 'fight' ? restingFrom(state) : null;
  const pending = !!over && !over.counted;
  const split = !pending && race && race.status !== 'none' && race.delta !== null ? race : null;
  const rivalName = opponent?.medal ? `${opponent.medal} pace` : 'past you';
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
          <View style={styles.clockSide} accessible accessibilityLiveRegion="polite" accessibilityLabel={split ? `${split.status === 'tied' ? 'Level with' : split.status === 'ahead' ? 'Ahead of' : 'Behind'} ${rivalName}` : pending ? 'The race waits for your count' : 'First split pending'}>
            {/* Overtaking (or being overtaken) lands with a small bump. */}
            <Bump trigger={split?.status ?? 'none'} amount={1.12}>
              <Text style={[styles.delta, { color: splitColor }]}>{pending ? '?' : !split ? '±0' : split.status === 'tied' ? '±0' : split.unit === 'reps' ? formatRepDelta(split.delta!) : formatDelta(split.delta!)}</Text>
            </Bump>
            <Text style={styles.capLabel}>{pending ? 'waiting for your count' : !split ? `vs ${rivalName}` : split.status === 'tied' ? 'dead even' : split.status === 'ahead' ? `ahead of ${rivalName}` : `behind ${rivalName}`}</Text>
          </View>
        ) : scoring === 'reps' ? (
          <View style={styles.clockSide}>
            <Text style={styles.delta}>{reps}</Text>
            <Text style={styles.capLabel}>{repWord(reps)} so far</Text>
          </View>
        ) : null}
      </View>
      {opponent ? <RaceTrack you={youProgress} opponent={oppProgress} behind={split?.status === 'behind'} medal={opponent.medal} /> : null}
    </View>
  );

  // ---------------------------------------------------------------- stage
  let stage: React.ReactNode;
  let controls: React.ReactNode;

  if (resting) {
    const total = Math.max(1, (state.restEndsAtMs ?? 0) - (state.restStartedAtMs ?? elapsed));
    const upcoming = state.rounds[state.currentRoundIndex + 1]?.exercises[0];
    const nextPhase = phaseAt(state.workoutId, state.currentRoundIndex + 1);
    const theirs = over && opponent ? repsInSet(opponent.checkpoints, over) : null;
    const nextText = upcoming ? `${describeTarget(upcoming, scoring)} · ${nameOf(upcoming.scaledExerciseId)}` : '';
    // A small phone has no height for the question, the monster and a line of its own for what comes next.
    const cramped = !!over && height < 640;
    stage = (
      <Animated.View key={`rest-${state.currentRoundIndex}`} entering={fadeIn(0, 260)} style={styles.stage}>
        <Text style={styles.restTitle} numberOfLines={cramped ? 1 : 2}>
          {cramped && nextText ? `Next: ${nextText}` : nextPhase ? `Next, phase ${state.currentRoundIndex + 2}: ${nextPhase.title}` : windowed ? (noun === 'Minute' ? 'Rest until the minute' : 'Rest until the next set') : 'Breathe'}
        </Text>
        <View style={styles.room} onLayout={(e) => setRoom({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
          {space > 0 ? (
            <RestScene
              workoutId={state.workoutId}
              name={workout?.name ?? 'the monster'}
              color={color}
              mood={mood}
              damage={style === 'fight' ? damageFor(health.ratio) : 0}
              line={restLine}
              blow={blow}
              leftMs={restLeft ?? 0}
              totalMs={total}
              width={room.w}
              height={room.h}
              max={isWide ? 360 : 260}
              glideMs={TICK_MS + 40}
              seed={seed}
              onPoke={() => haptic('light')}
            />
          ) : null}
        </View>
        <View style={styles.foot} onLayout={(e) => setFoot(e.nativeEvent.layout.height)}>
          {over ? (
            <CountStrip
              key={`count-${over.roundNumber}`}
              title={over.counted ? `${over.reps}. ${over.reps === 0 ? 'Honest.' : 'Noted.'}` : width < 360 ? 'How many?' : 'How many did you get?'}
              note={theirs === null ? undefined : `${rivalName} ${theirs}`}
              value={over.counted ? over.reps : null}
              guess={guessReps(state, over, opponent?.checkpoints)}
              most={over.most}
              onPick={onCount}
              label={`Reps of ${nameOf(over.exerciseId)} in the set that just ended`}
              style={styles.counting}
            />
          ) : dare && height >= 760 ? (
            <DareReminder text={dare} />
          ) : null}
          {upcoming && over && !cramped ? <NextUp text={nextText} exerciseId={upcoming.scaledExerciseId} category={meta.get(upcoming.scaledExerciseId)?.category} /> : null}
          {upcoming && !over && (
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
        </View>
      </Animated.View>
    );
    controls =
      !windowed && state.phase === 'rest' ? (
        <View style={styles.row}>
          <Button title={`${restStepSec} sec`} variant="secondary" icon="plus" size="lg" onPress={onExtendRest} style={styles.flex} accessibilityLabel={`Add ${restStepSec} seconds of rest`} />
          <Button title={width < 360 && bigText ? 'Skip' : 'Skip rest'} accessibilityLabel="Skip rest" icon="skip" size="lg" onPress={onSkipRest} style={styles.flex} />
        </View>
      ) : null;
  } else {
    const timed = !!ex?.durationSec;
    const countReps = timed ? scoring === 'reps' && isOpenEnded(state, ex) : true;
    const stepKey = `${state.loop ?? 0}-${state.currentRoundIndex}-${state.currentExerciseIndex}`;
    const id = ex?.scaledExerciseId ?? '';
    const side = sideOf(state);
    const halves = side !== null && !ex?.side;
    const waitMs = switchTime(id);
    const waitLeft = switchRemainingMs(state, timer, now) ?? waitMs;
    const stepMs = (ex?.durationSec ?? 0) * (halves ? 500 : 1000);
    // Each side counts from one to its own half of the set.
    const target = halves && !timed ? repsOnSide(ex?.targetReps ?? 0, side!) : (ex?.targetReps ?? 0);
    const counted = halves && !timed && side === 2 ? (ex?.completedReps ?? 0) - repsOnSide(ex?.targetReps ?? 0, 1) : (ex?.completedReps ?? 0);
    const cue = changing ? `${sideLine(id, 2)}.` : [side ? `${sideLine(id, side)}.` : '', firstCue(ex, meta)].filter(Boolean).join(' ');
    const secondsLeft = Math.ceil((changing ? waitLeft : (stepLeft ?? 0)) / 1000);
    const figure = Math.max(84, Math.min(space, isWide ? 400 : 270));
    const scene = state.currentRoundIndex === 0 ? sceneAt(state.workoutId, state.currentExerciseIndex) : null;
    const last = style === 'fight' && !hasNext;
    const hint = !tapped && countReps && state.phase === 'active' && state.currentRoundIndex === 0 && state.currentExerciseIndex < 2 && !ex?.completedReps;
    stage = (
      <View style={styles.stage}>
        <TapStage onTap={countReps && state.phase === 'active' ? onTap : undefined} style={styles.tapStage}>
          <Animated.View key={`${stepKey}-${changing ? 'switch' : (side ?? '')}`} entering={riseIn(0)} style={styles.stepHead}>
            <View style={styles.count} accessible accessibilityLabel={changing ? `${plural(secondsLeft, 'second')} to change over` : timed ? `${plural(secondsLeft, 'second')} left` : describeTarget(ex, scoring)}>
              <Text style={[styles.countNumber, changing ? { color: colors.rest } : timed && secondsLeft <= 3 && { color: colors.behind }]}>
                {changing ? secondsLeft : timed && stepLeft !== null ? formatCountdown(stepLeft) : target || ''}
              </Text>
              <Text style={styles.capLabel}>{timed ? (secondsLeft >= 60 ? 'min' : 'sec') : repWord(target)}</Text>
            </View>
            <View style={styles.flex}>
              {scene ? (
                <Text style={styles.scene} numberOfLines={2}>
                  {scene}
                </Text>
              ) : null}
              <Text style={[styles.exerciseName, changing && { color: colors.rest }]} numberOfLines={2} adjustsFontSizeToFit accessibilityRole="header">
                {changing ? switchCue(id) : ex ? nameOf(id) : ''}
              </Text>
              {side ? <SidePips exerciseId={id} side={side} changing={changing} /> : null}
              {timed && countReps && !changing ? <Text style={styles.maxReps}>As many as you can</Text> : null}
              {cue ? (
                <Text style={styles.cue} numberOfLines={scene && height < 760 ? 1 : 2}>
                  {cue}
                </Text>
              ) : null}
            </View>
          </Animated.View>
          <View style={styles.room} onLayout={(e) => setRoom({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
            {last && space > 0 ? (
              <View pointerEvents="none" style={[styles.halo, { width: space * 1.12, height: space * 1.12 }]}>
                <FocusLines halo color={readable(color)} inner={25} opacity={colors.scheme === 'light' ? 0.34 : 0.26} />
              </View>
            ) : null}
            {space > 0 && ex && liveDemos ? (
              <Animated.View key={`fig-${stepKey}`} entering={fadeIn(80, 300)}>
                {timed && stepLeft !== null ? (
                  <ProgressRing
                    progress={changing ? waitLeft / Math.max(waitMs, waitLeft, 1) : Math.min(1, stepLeft / stepMs)}
                    color={changing ? colors.rest : undefined}
                    size={figure}
                    stroke={6}
                    glideMs={TICK_MS + 40}
                  >
                    <Flip mirrored={isMirrored(id, side)}>
                      <ExerciseAnimation exerciseId={id} category={exMeta?.category} size={Math.round(figure * 0.76)} background={null} playing={!paused} />
                    </Flip>
                  </ProgressRing>
                ) : (
                  <Flip mirrored={isMirrored(id, side)}>
                    <ExerciseAnimation exerciseId={id} category={exMeta?.category} size={figure} playing={!paused} background={null} />
                  </Flip>
                )}
              </Animated.View>
            ) : space > 0 && timed && stepLeft !== null ? (
              <ProgressRing progress={changing ? waitLeft / Math.max(waitMs, waitLeft, 1) : Math.min(1, stepLeft / stepMs)} color={changing ? colors.rest : undefined} size={figure} stroke={6} glideMs={TICK_MS + 40}>
                <Text style={styles.ringNumber}>{changing ? secondsLeft : formatCountdown(stepLeft)}</Text>
              </ProgressRing>
            ) : null}
            {hint && room.h >= 210 ? (
              <View style={styles.hint}>
                <Icon name="tap" size={16} color={colors.textSecondary} />
                <Text style={styles.hintText}>Tap here for every rep</Text>
              </View>
            ) : null}
          </View>
        </TapStage>
        <View style={styles.foot} onLayout={(e) => setFoot(e.nativeEvent.layout.height)}>
          {last ? (
            <View style={[styles.nextUp, styles.lastUp]}>
              <Text style={styles.lastText}>{timed ? 'Last one. Hang on.' : 'Last one. Make it count.'}</Text>
            </View>
          ) : null}
          {nextEx && hasNext && (
            <Animated.View key={`next-${stepKey}`} entering={fadeIn(160, 260)}>
              <NextUp text={`${describeTarget(nextEx, scoring)} · ${nameOf(nextEx.scaledExerciseId)}`} exerciseId={nextEx.scaledExerciseId} category={meta.get(nextEx.scaledExerciseId)?.category} />
            </Animated.View>
          )}
        </View>
      </View>
    );
    controls = changing ? (
      <View style={styles.row}>
        <Button title="10 sec" variant="secondary" icon="plus" size="lg" onPress={onMoreSwitch} style={styles.flex} accessibilityLabel="Ten more seconds to change over" />
        <Button title="I’m ready" icon="play" size="lg" onPress={onReady} style={styles.flex} />
      </View>
    ) : (
      <View style={styles.controls}>
        {countReps && ex && (
          <View style={styles.repControls}>
            <IconButton icon="minus" label="One rep less" size={48} onPress={() => onRep(-1)} />
            <View style={styles.repCountWrap}>
              <Bump trigger={ex.completedReps}>
                <Text style={styles.repCount}>{counted}</Text>
              </Bump>
              <Text style={styles.capLabel}>{ex.targetReps ? `of ${target}` : 'counted'}</Text>
            </View>
            <IconButton icon="plus" label="One more rep" size={48} onPress={() => onRep(1)} />
          </View>
        )}
        {hasOtherSide(state) ? (
          <Button title={switchCue(id)} size="lg" icon="swap" onPress={onDone} accessibilityHint={`The first half is done. ${sideLine(id, 2)}.`} />
        ) : canCompleteManually(state) ? (
          <Button title={hasNext ? 'Done, next' : style === 'fight' ? 'Finish it' : 'Finish'} size="lg" icon={hasNext ? 'forward' : 'check'} onPress={onDone} accessibilityHint="Marks this movement complete" />
        ) : timed ? (
          <Text style={styles.autoNote}>{halves && side === 1 ? switchNote(id) : !countReps ? 'Moves on by itself when the time is up' : hasNext ? 'Hands busy? Count them in the rest.' : 'Hands busy? Count them on the next screen.'}</Text>
        ) : null}
      </View>
    );
  }

  const undoPill = undoLabel && !paused ? <UndoPill label={undoLabel} onPress={onUndo} style={[styles.undoSpot, isWide && styles.undoWide, { bottom: foot + spacing.lg + spacing.sm }]} /> : null;
  const easierId = ex && !ex.done ? meta.get(ex.scaledExerciseId)?.easierVariantId : undefined;
  const easier = easierId && meta.has(easierId) && !isTooMuch(easierId, athlete) ? easierId : undefined;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={[styles.container, { paddingHorizontal: gutter }]}>
        {isWide ? (
          <View style={styles.wide}>
            <View style={[styles.flex, styles.wideStage]}>
              {stage}
              {undoPill}
            </View>
            <View style={styles.wideSide}>
              {strip}
              {clock}
              <UpNext state={state} meta={meta} scoring={scoring} count={height < 780 ? 2 : 4} />
              <View style={styles.flex} />
              {controls}
              <Text style={styles.shortcuts}>Space next, ↑ ↓ reps, U undo, P pause</Text>
            </View>
          </View>
        ) : (
          <>
            {strip}
            <View style={styles.flex}>
              {stage}
              {undoPill}
            </View>
            <View style={styles.bottom}>
              {clock}
              {controls}
            </View>
          </>
        )}
      </View>

      <Animated.View pointerEvents="none" style={[styles.flash, { backgroundColor: flashTone }, flashStyle]} />
      {paused && (
        <Animated.View entering={fadeIn(0, 180)} style={styles.pauseOverlay} accessibilityViewIsModal aria-modal>
          <ScrollView contentContainerStyle={styles.pauseContent} showsVerticalScrollIndicator={false}>
            <View style={styles.pauseCard}>
              <View style={styles.centeredBox}>
                <Bubble>{banter('paused', seed + doneSteps)}</Bubble>
                <Monster workoutId={state.workoutId} color={color} size={Math.round(Math.min(132, height * 0.19))} mood={style === 'calm' ? 'sleep' : 'idle'} alive accessibilityLabel={workout?.name} />
                <Text style={styles.clock} accessibilityLabel={`Elapsed time ${formatDuration(elapsed)}`}>
                  {formatDuration(elapsed)}
                </Text>
              </View>
              <Text style={styles.secondary}>The clock is stopped. Paused time never counts.</Text>
              {dare ? <DareReminder text={dare} /> : null}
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
          </ScrollView>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

/** The day's dare, for whoever forgot it three rounds ago. */
function DareReminder({ text }: { text: string }) {
  const styles = useStyles();
  return (
    <View style={styles.dare} accessible accessibilityLabel={`Today’s dare: ${text}`}>
      <Icon name="dare" size={16} color={colors.accent} />
      <Text style={styles.dareText} numberOfLines={3}>
        {text}
      </Text>
    </View>
  );
}

/** What comes next, in one line. */
function NextUp({ text, exerciseId, category }: { text: string; exerciseId: string; category?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.nextUp}>
      <ExerciseAnimation exerciseId={exerciseId} category={category} size={36} playing={false} />
      <Text style={styles.nextText} numberOfLines={1}>
        <Text style={styles.nextLabel}>Next </Text>
        {text}
      </Text>
    </View>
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
            {describeTarget(ex, scoring)} · {nameIn(meta, ex.scaledExerciseId)}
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
  nextUp: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5, paddingLeft: 5, paddingRight: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, maxWidth: '100%' },
  nextText: { ...typography.callout, color: colors.textSecondary, flexShrink: 1 },
  left: { textAlign: 'left' },
  restCue: { ...typography.caption, color: colors.textMuted, marginTop: 4 },
  nextLabel: { color: colors.textMuted },
  counting: { alignSelf: 'center', width: '100%', maxWidth: 480, backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, paddingTop: 10, paddingBottom: 6, paddingHorizontal: 14 },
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
  restTitle: { ...typography.subheading, color: colors.rest, textAlign: 'center' },
  tapStage: { flex: 1, alignSelf: 'stretch' },
  halo: { position: 'absolute' },
  scene: { ...typography.callout, fontFamily: fonts.semibold, color: colors.accent, marginBottom: 3 },
  hint: { position: 'absolute', bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.full, backgroundColor: withAlpha(colors.background, 0.82) },
  hintText: { ...typography.caption, color: colors.textSecondary },
  lastUp: { paddingHorizontal: 18, paddingVertical: 11, borderColor: colors.accent },
  lastText: { ...typography.callout, fontFamily: fonts.semibold, color: colors.accent },
  undoSpot: { position: 'absolute', right: 0 },
  undoWide: { right: spacing.md },
  foot: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.sm },
  dare: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 420, alignSelf: 'center', paddingHorizontal: spacing.sm },
  dareText: { ...typography.callout, color: colors.textSecondary, flexShrink: 1 },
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
  pauseOverlay: { ...StyleSheet.absoluteFill, backgroundColor: withAlpha(colors.background, 0.97) },
  pauseContent: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  pauseCard: { width: '100%', maxWidth: 400, gap: spacing.sm + 2, alignItems: 'stretch' },
}));
