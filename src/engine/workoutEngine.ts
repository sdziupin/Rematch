import { CHANGEOVER_SEC, hasPace, secondsPerRep } from '../domain/pace';
import { isOneSided, repsOnSide, switchSeconds, type Side } from '../domain/sides';
import type {
  ActiveWorkoutState,
  PartialKey,
  RaceMode,
  ScalingCategory,
  ScoreType,
  SessionExerciseState,
  SessionRoundState,
  WorkoutExerciseStep,
  WorkoutFormat,
  WorkoutStructure,
} from '../domain/types';

/**
 * Deterministic workout state machine.
 *
 * Every transition takes the current elapsed *active* time (pauses excluded) and
 * returns the next state plus the events it produced. Timed transitions land on
 * their exact boundary (not on the tick that noticed them), so a late tick or a
 * backgrounded app never stretches an interval or a rest.
 *
 * Changing sides in the middle of a timed step takes no active time, so to the engine it is only a
 * moment. Whoever has a real clock asks it to stop there: the state then waits in the `switch`
 * phase until the athlete is on the other side (see `advanceClock`).
 */

export const ENGINE_VERSION = 3;
const DEFAULT_AMRAP_SEC = 600;
const DEFAULT_EMOM_WINDOW_SEC = 60;
const MAX_OPEN_REPS = 9999;

/** The classic protocol: 8 × 20 s on / 10 s off for each movement, a minute between movements. */
export const TABATA_DEFAULTS = { workSec: 20, restSec: 10, intervals: 8, blockRestSec: 60 } as const;
/** "Death by": minute N asks for N × the base reps; it ends the first time a minute beats you. */
export const DEATH_BY_DEFAULTS = { windowSec: 60, maxWindows: 20 } as const;

/** Formats whose rounds are minute windows: finish early and the rest of the window is rest. */
export function isWindowed(format: WorkoutFormat): boolean {
  return format === 'emom' || format === 'death_by';
}

/** Formats whose work is on the clock: a fixed time per interval, max reps counted. */
export function isTimedIntervals(format: WorkoutFormat): boolean {
  return format === 'intervals' || format === 'tabata';
}

export type CheckpointKind = 'step' | 'round' | 'cap';

export type EngineEvent =
  | { type: 'StepStarted'; atMs: number; roundNumber: number; exerciseIndex: number; exerciseId: string }
  | { type: 'Checkpoint'; atMs: number; kind: CheckpointKind; key: string; label: string; reps: number; exerciseId?: string }
  | { type: 'RestStarted'; atMs: number; durationMs: number }
  | { type: 'RestEnded'; atMs: number; skipped: boolean }
  /** Half of a timed one-sided step is over: the clock stops until the athlete is on the other side. */
  | { type: 'SideSwitch'; atMs: number; exerciseId: string }
  | { type: 'SideReady'; atMs: number; exerciseId: string }
  | { type: 'TimeCapReached'; atMs: number }
  | { type: 'WorkoutCompleted'; atMs: number; reason: 'finished' | 'time_cap' };

export interface EngineResult {
  state: ActiveWorkoutState;
  events: EngineEvent[];
}

export function scoringFor(format: WorkoutFormat): ScoreType {
  return format === 'amrap' || format === 'intervals' || format === 'emom' || format === 'tabata' || format === 'death_by' ? 'reps' : 'time';
}

export function raceModeFor(format: WorkoutFormat): RaceMode {
  return format === 'intervals' || format === 'emom' || format === 'tabata' || format === 'death_by' ? 'volume' : 'pace';
}

export function formatLabel(format: WorkoutFormat): string {
  switch (format) {
    case 'fixed_rounds':
      return 'For time';
    case 'chipper':
      return 'Chipper';
    case 'ladder':
      return 'Ladder';
    case 'intervals':
      return 'Intervals';
    case 'amrap':
      return 'AMRAP';
    case 'emom':
      return 'EMOM';
    case 'tabata':
      return 'Tabata';
    case 'death_by':
      return 'Death by';
  }
}

/** The label for a specific structure: an EMOM on two-minute windows is an E2MOM, a chipper with phases is a boss. */
export function structureLabel(structure: WorkoutStructure): string {
  if (structure.format === 'emom') {
    const w = structure.intervalWorkSec ?? DEFAULT_EMOM_WINDOW_SEC;
    if (w !== 60 && w % 60 === 0) return `E${w / 60}MOM`;
  }
  if (structure.phases) return 'Boss fight';
  return formatLabel(structure.format);
}

/** One-line explanation of a format, for pickers and filters. */
export function formatBlurb(format: WorkoutFormat): string {
  switch (format) {
    case 'fixed_rounds':
      return 'The same round several times, as fast as you can.';
    case 'chipper':
      return 'One long list, worked through once, for time.';
    case 'ladder':
      return 'Reps climb (or climb and fall) rung by rung, for time.';
    case 'intervals':
      return 'Fixed work and rest; count your reps in every interval.';
    case 'amrap':
      return 'As many rounds as possible before the clock runs out.';
    case 'emom':
      return 'A set at the top of every window; what you save is rest.';
    case 'tabata':
      return '8 × 20 s all-out, 10 s rest, for each movement.';
    case 'death_by':
      return 'Minute one: one rep. Minute two: two. Until a minute beats you.';
  }
}

// ---------------------------------------------------------------------------
// Building a session
// ---------------------------------------------------------------------------

function toExercise(step: WorkoutExerciseStep, swaps: Record<string, string>, override?: Partial<SessionExerciseState>): SessionExerciseState {
  return {
    exerciseId: step.exerciseId,
    scaledExerciseId: swaps[step.exerciseId] ?? step.exerciseId,
    targetReps: step.reps ?? 0,
    completedReps: 0,
    durationSec: step.durationSec,
    done: false,
    ...override,
  };
}

/** Whose turn it is in a Tabata, for the movements as they are now. Any other format changes sides inside the step. */
function withTurns(rounds: SessionRoundState[], structure: WorkoutStructure, swaps: Record<string, string>): SessionRoundState[] {
  if (structure.format !== 'tabata') return rounds;
  const plan = buildRounds(structure, swaps);
  return rounds.map((r, ri) => ({ ...r, exercises: r.exercises.map((e, ei) => (e.done ? e : { ...e, side: plan[ri]?.exercises[ei]?.side })) }));
}

/** Expands a structure into the concrete rounds a session walks through. */
export function buildRounds(structure: WorkoutStructure, swaps: Record<string, string> = {}): SessionRoundState[] {
  if (structure.format === 'intervals') {
    const steps = structure.rounds.flatMap((r) => r.steps);
    if (steps.length === 0) return [];
    const count = Math.max(1, structure.intervalRounds ?? steps.length);
    const rest = structure.intervalRestSec ?? 0;
    return Array.from({ length: count }, (_, i) => {
      const step = steps[i % steps.length];
      const durationSec = structure.intervalWorkSec ?? step.durationSec ?? 30;
      return {
        roundNumber: i + 1,
        completed: false,
        restAfterSec: i < count - 1 ? rest : 0,
        exercises: [toExercise(step, swaps, { durationSec, targetReps: step.reps ?? 0 })],
      };
    });
  }

  if (structure.format === 'tabata') {
    // One block per movement, in order: N intervals of the same movement, short rests
    // inside the block and a longer one before the next movement.
    const steps = structure.rounds.flatMap((r) => r.steps);
    if (steps.length === 0) return [];
    const per = Math.max(1, structure.intervalRounds ?? TABATA_DEFAULTS.intervals);
    const work = structure.intervalWorkSec ?? TABATA_DEFAULTS.workSec;
    const rest = structure.intervalRestSec ?? TABATA_DEFAULTS.restSec;
    const blockRest = structure.restBetweenRoundsSec ?? TABATA_DEFAULTS.blockRestSec;
    const out: SessionRoundState[] = [];
    steps.forEach((step, b) => {
      // Twenty seconds are too short to cut in half: the sides take turns instead.
      const turns = per % 2 === 0 && isOneSided(swaps[step.exerciseId] ?? step.exerciseId);
      for (let i = 0; i < per; i++) {
        const lastInBlock = i === per - 1;
        const lastOverall = lastInBlock && b === steps.length - 1;
        out.push({
          roundNumber: out.length + 1,
          completed: false,
          restAfterSec: lastOverall ? 0 : lastInBlock ? blockRest : rest,
          exercises: [toExercise(step, swaps, { durationSec: work, targetReps: 0, ...(turns ? { side: i % 2 === 0 ? 1 : 2 } : {}) })],
        });
      }
    });
    return out;
  }

  if (structure.format === 'death_by') {
    // Window N asks for N × each movement's base reps.
    const steps = structure.rounds.flatMap((r) => r.steps).filter((s) => (s.reps ?? 0) > 0);
    if (steps.length === 0) return [];
    const count = Math.max(1, structure.intervalRounds ?? DEATH_BY_DEFAULTS.maxWindows);
    const windowSec = structure.intervalWorkSec ?? DEATH_BY_DEFAULTS.windowSec;
    return Array.from({ length: count }, (_, i) => ({
      roundNumber: i + 1,
      completed: false,
      windowSec,
      restAfterSec: 0,
      exercises: steps.map((s) => toExercise(s, swaps, { targetReps: (s.reps ?? 1) * (i + 1) })),
    }));
  }

  if (structure.format === 'emom') {
    const templates = structure.rounds.filter((r) => r.steps.length > 0);
    if (templates.length === 0) return [];
    const count = Math.max(1, structure.intervalRounds ?? templates.length);
    const windowSec = structure.intervalWorkSec ?? DEFAULT_EMOM_WINDOW_SEC;
    return Array.from({ length: count }, (_, i) => ({
      roundNumber: i + 1,
      completed: false,
      windowSec,
      restAfterSec: 0,
      exercises: templates[i % templates.length].steps.map((s) => toExercise(s, swaps)),
    }));
  }

  const rest = structure.restBetweenRoundsSec ?? 0;
  return structure.rounds.map((round, i, all) => ({
    roundNumber: round.roundNumber,
    completed: false,
    restAfterSec: i < all.length - 1 ? rest : 0,
    exercises: round.steps.map((s) => toExercise(s, swaps)),
  }));
}

function timeCapFor(structure: WorkoutStructure): number | null {
  if (structure.format === 'amrap') return (structure.timeCapSec ?? DEFAULT_AMRAP_SEC) * 1000;
  // Windowed formats end with their last window (or, Death by, a missed one); intervals end with their last interval.
  if (isWindowed(structure.format) || isTimedIntervals(structure.format)) return null;
  return structure.timeCapSec ? structure.timeCapSec * 1000 : null;
}

export function createActiveState(
  workoutId: string,
  workoutVersionId: string,
  workoutVariantId: string,
  partialKey: PartialKey,
  scalingCategory: ScalingCategory,
  structure: WorkoutStructure,
  options: { swaps?: Record<string, string>; countdownSec?: number } = {},
): ActiveWorkoutState {
  const swaps = options.swaps ?? {};
  const rounds = buildRounds(structure, swaps);
  return {
    workoutId,
    workoutVersionId,
    workoutVariantId,
    partialKey,
    scalingCategory,
    structure,
    currentRoundIndex: 0,
    currentExerciseIndex: 0,
    rounds,
    phase: 'countdown',
    countdownRemaining: options.countdownSec ?? 3,
    engineVersion: ENGINE_VERSION,
    scoring: scoringFor(structure.format),
    raceMode: raceModeFor(structure.format),
    stepStartedAtMs: 0,
    side: 1,
    switchAtMs: null,
    roundStartedAtMs: 0,
    restEndsAtMs: null,
    loop: 0,
    totalReps: 0,
    roundsCompleted: 0,
    timeCapMs: timeCapFor(structure),
    exerciseSwaps: { ...swaps },
  };
}

/**
 * Upgrades a persisted state (possibly written by an older engine) so every
 * optional field has a value. Old states keep their original round layout and
 * time scoring so an in-flight session resumes exactly where it was.
 */
export function normalizeState(raw: ActiveWorkoutState): ActiveWorkoutState {
  const legacy = raw.engineVersion === undefined;
  const saved = raw.rounds.map((round, ri) => ({
    ...round,
    exercises: round.exercises.map((ex, ei) => {
      const before = ri < raw.currentRoundIndex || (ri === raw.currentRoundIndex && ei < raw.currentExerciseIndex);
      return { ...ex, done: ex.done ?? (round.completed || before) };
    }),
  }));
  // Versions before 3 knew nothing about sides.
  const rounds = raw.side === undefined ? withTurns(saved, raw.structure, raw.exerciseSwaps ?? {}) : saved;
  const state: ActiveWorkoutState = {
    ...raw,
    rounds,
    engineVersion: ENGINE_VERSION,
    scoring: raw.scoring ?? (legacy ? 'time' : scoringFor(raw.structure.format)),
    raceMode: raw.raceMode ?? (legacy ? 'pace' : raceModeFor(raw.structure.format)),
    stepStartedAtMs: raw.stepStartedAtMs ?? 0,
    side: raw.side ?? 1,
    switchAtMs: raw.switchAtMs !== undefined ? raw.switchAtMs : raw.phase === 'countdown' ? null : switchPoint(rounds[raw.currentRoundIndex]?.exercises[raw.currentExerciseIndex], raw.stepStartedAtMs ?? 0),
    roundStartedAtMs: raw.roundStartedAtMs ?? raw.stepStartedAtMs ?? 0,
    restEndsAtMs: raw.restEndsAtMs ?? null,
    loop: raw.loop ?? 0,
    roundsCompleted: raw.roundsCompleted ?? rounds.filter((r) => r.completed).length,
    timeCapMs: raw.timeCapMs !== undefined ? raw.timeCapMs : legacy ? null : timeCapFor(raw.structure),
    exerciseSwaps: raw.exerciseSwaps ?? {},
  };
  if (state.totalReps === undefined) {
    state.totalReps = rounds.reduce(
      (sum, r) => sum + r.exercises.reduce((s, e) => s + (e.done ? e.completedReps : 0), 0),
      0,
    );
  }
  return state;
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function getCurrentExercise(state: ActiveWorkoutState): SessionExerciseState | undefined {
  return state.rounds[state.currentRoundIndex]?.exercises[state.currentExerciseIndex];
}

export function getCurrentRound(state: ActiveWorkoutState): SessionRoundState | undefined {
  return state.rounds[state.currentRoundIndex];
}

/** Round number across AMRAP passes (1-based). */
export function absoluteRoundNumber(state: ActiveWorkoutState): number {
  return (state.loop ?? 0) * state.rounds.length + state.currentRoundIndex + 1;
}

/** Key of the checkpoint the athlete is currently working toward. */
export function getCheckpointKey(state: ActiveWorkoutState): string {
  // Resting (or paused in a rest): the current movement is done, the next target is the next round.
  if (getCurrentExercise(state)?.done) return `r${absoluteRoundNumber(state) + 1}-e1`;
  return `r${absoluteRoundNumber(state)}-e${state.currentExerciseIndex + 1}`;
}

export function stepsPerPass(state: ActiveWorkoutState): number {
  return state.rounds.reduce((sum, r) => sum + r.exercises.length, 0);
}

export function completedStepCount(state: ActiveWorkoutState): number {
  const inPass = state.rounds.reduce((sum, r) => sum + r.exercises.filter((e) => e.done).length, 0);
  return (state.loop ?? 0) * stepsPerPass(state) + inPass;
}

/** Reps banked so far, including the partial count on the current step. */
export function liveReps(state: ActiveWorkoutState): number {
  const current = getCurrentExercise(state);
  const partial = current && !current.done && state.phase !== 'completed' ? current.completedReps : 0;
  return (state.totalReps ?? 0) + partial;
}

/** Timed step: ms left. `null` for rep-based steps. */
export function stepRemainingMs(state: ActiveWorkoutState, atMs: number): number | null {
  const ex = getCurrentExercise(state);
  if (!ex?.durationSec || state.phase === 'rest') return null;
  return Math.max(0, (state.stepStartedAtMs ?? 0) + ex.durationSec * 1000 - atMs);
}

/** Timed step: ms left on this side. The same as `stepRemainingMs` when there is nothing to change. */
export function sideRemainingMs(state: ActiveWorkoutState, atMs: number): number | null {
  const left = stepRemainingMs(state, atMs);
  return left === null || state.switchAtMs == null ? left : Math.max(0, state.switchAtMs - atMs);
}

/** The side being worked right now, or null when the movement uses both. */
export function sideOf(state: ActiveWorkoutState): Side | null {
  const ex = getCurrentExercise(state);
  if (!ex || !isOneSided(ex.scaledExerciseId)) return null;
  if (ex.side) return ex.side;
  if (ex.durationSec) return state.side ?? 1;
  return ex.targetReps > 1 && ex.completedReps >= repsOnSide(ex.targetReps, 1) ? 2 : 1;
}

/** A set of reps with its other side still to come: the next tap changes sides instead of ending it. */
export function hasOtherSide(state: ActiveWorkoutState): boolean {
  const ex = getCurrentExercise(state);
  return state.phase === 'active' && !!ex && !ex.durationSec && ex.targetReps > 1 && sideOf(state) === 1;
}

export function restRemainingMs(state: ActiveWorkoutState, atMs: number): number | null {
  if (state.restEndsAtMs == null) return null;
  if (state.phase !== 'rest' && state.resumePhase !== 'rest') return null;
  return Math.max(0, state.restEndsAtMs - atMs);
}

export function capRemainingMs(state: ActiveWorkoutState, atMs: number): number | null {
  if (state.timeCapMs == null) return null;
  return Math.max(0, state.timeCapMs - atMs);
}

/** EMOM: ms left in the current minute window. */
export function windowRemainingMs(state: ActiveWorkoutState, atMs: number): number | null {
  const round = getCurrentRound(state);
  if (!round?.windowSec) return null;
  return Math.max(0, (state.roundStartedAtMs ?? 0) + round.windowSec * 1000 - atMs);
}

export function isExerciseComplete(state: ActiveWorkoutState): boolean {
  const ex = getCurrentExercise(state);
  if (!ex) return false;
  if (ex.done) return true;
  if (ex.durationSec) return false;
  return ex.targetReps > 0 && ex.completedReps >= ex.targetReps;
}

/** Whether the athlete may end the current step by tapping. Timed steps run their clock. */
export function canCompleteManually(state: ActiveWorkoutState): boolean {
  const ex = getCurrentExercise(state);
  return state.phase === 'active' && !!ex && !ex.durationSec;
}

// ---------------------------------------------------------------------------
// Transitions
// ---------------------------------------------------------------------------

function updateCurrentExercise(state: ActiveWorkoutState, patch: (e: SessionExerciseState) => SessionExerciseState): ActiveWorkoutState {
  return {
    ...state,
    rounds: state.rounds.map((r, ri) =>
      ri !== state.currentRoundIndex
        ? r
        : { ...r, exercises: r.exercises.map((e, ei) => (ei === state.currentExerciseIndex ? patch(e) : e)) },
    ),
  };
}

/** When a timed one-sided step changes sides, if it does. */
function switchPoint(ex: SessionExerciseState | undefined, fromMs: number): number | null {
  if (!ex?.durationSec || ex.side || !isOneSided(ex.scaledExerciseId)) return null;
  return fromMs + ex.durationSec * 500;
}

/** The clock of the current step starts here, on its first side. */
const beginStep = (state: ActiveWorkoutState, atMs: number): ActiveWorkoutState => ({
  ...state,
  stepStartedAtMs: atMs,
  side: 1,
  switchAtMs: switchPoint(getCurrentExercise(state), atMs),
});

function stepStarted(state: ActiveWorkoutState, atMs: number): EngineEvent {
  const ex = getCurrentExercise(state);
  return {
    type: 'StepStarted',
    atMs,
    roundNumber: absoluteRoundNumber(state),
    exerciseIndex: state.currentExerciseIndex,
    exerciseId: ex?.scaledExerciseId ?? '',
  };
}

/** What one round of a format is called: "Round", "Minute", "Interval"… */
export function roundNoun(structure: WorkoutStructure): string {
  if (isTimedIntervals(structure.format)) return 'Interval';
  if (isWindowed(structure.format)) return (structure.intervalWorkSec ?? DEFAULT_EMOM_WINDOW_SEC) === 60 ? 'Minute' : 'Set';
  if (structure.format === 'ladder') return 'Rung';
  if (structure.phases) return 'Phase';
  return 'Round';
}

function roundLabel(state: ActiveWorkoutState, n: number): string {
  return `${roundNoun(state.structure)} ${n}`;
}

export function startWorkout(state: ActiveWorkoutState, atMs = 0): EngineResult {
  if (state.phase !== 'countdown') return { state, events: [] };
  if (state.rounds.length === 0) {
    return {
      state: { ...state, phase: 'completed', endedBy: 'finished', countdownRemaining: 0 },
      events: [{ type: 'WorkoutCompleted', atMs, reason: 'finished' }],
    };
  }
  const next = beginStep({ ...state, phase: 'active', countdownRemaining: 0, roundStartedAtMs: atMs, restEndsAtMs: null }, atMs);
  return { state: next, events: [stepStarted(next, atMs)] };
}

/** The first side of a set of reps is done; the rest of them belong to the other one. */
export function switchSide(state: ActiveWorkoutState): ActiveWorkoutState {
  if (!hasOtherSide(state)) return state;
  return updateCurrentExercise(state, (e) => ({ ...e, completedReps: repsOnSide(e.targetReps, 1) }));
}

/** The athlete is on the other side: the step goes on. */
export function endSwitch(state: ActiveWorkoutState): ActiveWorkoutState {
  return state.phase === 'switch' ? { ...state, phase: 'active' } : state;
}

/** Rep counter. Rep-based steps stop at their target; timed steps count freely, and a hold has nothing to count. */
export function advanceRep(state: ActiveWorkoutState, delta: number): ActiveWorkoutState {
  const ex = getCurrentExercise(state);
  if (!ex || ex.done || (ex.durationSec && !hasPace(ex.scaledExerciseId))) return state;
  const max = !ex.durationSec && ex.targetReps > 0 ? ex.targetReps : MAX_OPEN_REPS;
  const nextReps = Math.max(0, Math.min(max, ex.completedReps + delta));
  if (nextReps === ex.completedReps) return state;
  return updateCurrentExercise(state, (e) => ({ ...e, completedReps: nextReps }));
}

function finishRound(state: ActiveWorkoutState, atMs: number, events: EngineEvent[]): ActiveWorkoutState {
  let s = state;
  const roundNo = absoluteRoundNumber(s);
  const round = s.rounds[s.currentRoundIndex];
  s = {
    ...s,
    roundsCompleted: (s.roundsCompleted ?? 0) + 1,
    rounds: s.rounds.map((r, i) => (i === s.currentRoundIndex ? { ...r, completed: true } : r)),
  };
  events.push({ type: 'Checkpoint', atMs, kind: 'round', key: `round-${roundNo}`, label: roundLabel(s, roundNo), reps: s.totalReps ?? 0 });

  const isLast = s.currentRoundIndex >= s.rounds.length - 1;

  if (s.structure.format === 'amrap') {
    if (isLast) {
      s = {
        ...s,
        loop: (s.loop ?? 0) + 1,
        currentRoundIndex: 0,
        currentExerciseIndex: 0,
        rounds: s.rounds.map((r) => ({
          ...r,
          completed: false,
          // A new pass: every movement follows the current swaps, including ones finished before a swap.
          exercises: r.exercises.map((e) => ({ ...e, scaledExerciseId: s.exerciseSwaps?.[e.exerciseId] ?? e.scaledExerciseId, completedReps: 0, done: false })),
        })),
      };
    } else {
      s = { ...s, currentRoundIndex: s.currentRoundIndex + 1, currentExerciseIndex: 0 };
    }
    s = beginStep({ ...s, roundStartedAtMs: atMs }, atMs);
    events.push(stepStarted(s, atMs));
    return s;
  }

  if (isLast) {
    events.push({ type: 'WorkoutCompleted', atMs, reason: 'finished' });
    return { ...s, phase: 'completed', endedBy: 'finished', restEndsAtMs: null };
  }

  if (round.windowSec) {
    // EMOM: the rest of the minute is rest; the next round starts on the boundary.
    const windowEnd = (s.roundStartedAtMs ?? 0) + round.windowSec * 1000;
    if (windowEnd > atMs) {
      events.push({ type: 'RestStarted', atMs, durationMs: windowEnd - atMs });
      return { ...s, phase: 'rest', restStartedAtMs: atMs, restEndsAtMs: windowEnd };
    }
    return beginNextRound(s, atMs, events);
  }

  const restSec = round.restAfterSec ?? 0;
  if (restSec > 0) {
    events.push({ type: 'RestStarted', atMs, durationMs: restSec * 1000 });
    return { ...s, phase: 'rest', restStartedAtMs: atMs, restEndsAtMs: atMs + restSec * 1000 };
  }
  return beginNextRound(s, atMs, events);
}

function beginNextRound(state: ActiveWorkoutState, atMs: number, events: EngineEvent[]): ActiveWorkoutState {
  const s = beginStep(
    { ...state, phase: 'active', restEndsAtMs: null, restStartedAtMs: null, currentRoundIndex: state.currentRoundIndex + 1, currentExerciseIndex: 0, roundStartedAtMs: atMs },
    atMs,
  );
  events.push(stepStarted(s, atMs));
  return s;
}

function completeStepAt(state: ActiveWorkoutState, atMs: number, events: EngineEvent[]): ActiveWorkoutState {
  const ex = getCurrentExercise(state);
  if (!ex || state.phase !== 'active') return state;
  // "Done" on a rep step means the prescribed reps; timed steps keep what was counted.
  const credited = !ex.durationSec && ex.targetReps > 0 ? ex.targetReps : ex.completedReps;
  let s = updateCurrentExercise(state, (e) => ({ ...e, completedReps: credited, done: true }));
  s = { ...s, totalReps: (s.totalReps ?? 0) + credited };
  const roundNo = absoluteRoundNumber(s);
  const round = s.rounds[s.currentRoundIndex];
  events.push({
    type: 'Checkpoint',
    atMs,
    kind: 'step',
    key: `r${roundNo}-e${s.currentExerciseIndex + 1}`,
    label: `${roundLabel(s, roundNo)} · ${s.currentExerciseIndex + 1}/${round.exercises.length}`,
    reps: s.totalReps ?? 0,
    exerciseId: ex.scaledExerciseId,
  });

  if (s.currentExerciseIndex < round.exercises.length - 1) {
    s = beginStep({ ...s, currentExerciseIndex: s.currentExerciseIndex + 1 }, atMs);
    events.push(stepStarted(s, atMs));
    return s;
  }
  return finishRound(s, atMs, events);
}

/**
 * The athlete finished the current step (tap on DONE / NEXT).
 * Boundaries that already passed are applied first; if one fired (the minute
 * ended, the cap hit), the tap belonged to a moment that is over and is dropped.
 */
export function completeStep(state: ActiveWorkoutState, atMs: number): EngineResult {
  const due = tick(state, atMs);
  if (due.events.length > 0) return due;
  const events: EngineEvent[] = [];
  const next = completeStepAt(state, atMs, events);
  return { state: next, events };
}

function endAtCap(state: ActiveWorkoutState, capMs: number, events: EngineEvent[]): ActiveWorkoutState {
  const ex = getCurrentExercise(state);
  let s = state;
  if (ex && !ex.done && state.phase === 'active' && ex.completedReps > 0) {
    s = updateCurrentExercise(s, (e) => ({ ...e, done: true }));
    s = { ...s, totalReps: (s.totalReps ?? 0) + ex.completedReps };
  }
  events.push({ type: 'TimeCapReached', atMs: capMs });
  events.push({ type: 'Checkpoint', atMs: capMs, kind: 'cap', key: 'cap', label: 'Time cap', reps: s.totalReps ?? 0 });
  events.push({ type: 'WorkoutCompleted', atMs: capMs, reason: 'time_cap' });
  return { ...s, phase: 'completed', endedBy: 'time_cap', restEndsAtMs: null };
}

/**
 * EMOM: the minute ran out before the round was finished. Partial reps count and the
 * next minute starts. Death by: a missed minute is the end of the workout.
 */
function expireWindow(state: ActiveWorkoutState, windowEnd: number, events: EngineEvent[]): ActiveWorkoutState {
  const round = state.rounds[state.currentRoundIndex];
  const partial = round.exercises.reduce((sum, e) => sum + (e.done ? 0 : e.completedReps), 0);
  let s: ActiveWorkoutState = {
    ...state,
    totalReps: (state.totalReps ?? 0) + partial,
    rounds: state.rounds.map((r, i) =>
      i === state.currentRoundIndex ? { ...r, exercises: r.exercises.map((e) => ({ ...e, done: true })) } : r,
    ),
  };
  const roundNo = absoluteRoundNumber(s);
  s = {
    ...s,
    roundsCompleted: (s.roundsCompleted ?? 0) + 1,
    rounds: s.rounds.map((r, i) => (i === s.currentRoundIndex ? { ...r, completed: true } : r)),
  };
  if (s.structure.format === 'death_by') {
    // The failed minute is not a completed round: only its partial reps count.
    s = { ...s, roundsCompleted: Math.max(0, (s.roundsCompleted ?? 1) - 1) };
    events.push({ type: 'Checkpoint', atMs: windowEnd, kind: 'round', key: `round-${roundNo}`, label: roundLabel(s, roundNo), reps: s.totalReps ?? 0 });
    events.push({ type: 'WorkoutCompleted', atMs: windowEnd, reason: 'finished' });
    return { ...s, phase: 'completed', endedBy: 'finished' };
  }
  events.push({ type: 'Checkpoint', atMs: windowEnd, kind: 'round', key: `round-${roundNo}`, label: roundLabel(s, roundNo), reps: s.totalReps ?? 0 });
  if (s.currentRoundIndex >= s.rounds.length - 1) {
    events.push({ type: 'WorkoutCompleted', atMs: windowEnd, reason: 'finished' });
    return { ...s, phase: 'completed', endedBy: 'finished' };
  }
  return beginNextRound(s, windowEnd, events);
}

/** One automatic transition, if one is due. Returns null when nothing is due. */
function autoStep(state: ActiveWorkoutState, atMs: number, events: EngineEvent[], stopAtSides: boolean): ActiveWorkoutState | null {
  if (state.phase !== 'active' && state.phase !== 'rest') return null;

  // The next boundary that is due, in chronological order.
  const cap = state.timeCapMs ?? Infinity;
  let boundary = Infinity;
  let kind: 'cap' | 'rest' | 'window' | 'step' | 'side' | null = null;

  if (state.phase === 'rest' && state.restEndsAtMs != null) {
    boundary = state.restEndsAtMs;
    kind = 'rest';
  } else if (state.phase === 'active') {
    const round = getCurrentRound(state);
    const ex = getCurrentExercise(state);
    if (round?.windowSec) {
      boundary = (state.roundStartedAtMs ?? 0) + round.windowSec * 1000;
      kind = 'window';
    }
    if (ex?.durationSec) {
      const stepEnd = (state.stepStartedAtMs ?? 0) + ex.durationSec * 1000;
      if (stepEnd < boundary) {
        boundary = stepEnd;
        kind = 'step';
      }
    }
    if (state.switchAtMs != null && state.switchAtMs < boundary) {
      boundary = state.switchAtMs;
      kind = 'side';
    }
  }

  if (cap <= boundary && cap <= atMs) return endAtCap(state, cap, events);
  if (kind === null || boundary > atMs) return null;

  switch (kind) {
    case 'rest':
      events.push({ type: 'RestEnded', atMs: boundary, skipped: false });
      return beginNextRound(state, boundary, events);
    case 'window':
      return expireWindow(state, boundary, events);
    case 'step':
      return completeStepAt(state, boundary, events);
    case 'side':
      events.push({ type: 'SideSwitch', atMs: boundary, exerciseId: getCurrentExercise(state)?.scaledExerciseId ?? '' });
      return { ...state, phase: stopAtSides ? 'switch' : 'active', side: 2, switchAtMs: null };
    default:
      return null;
  }
}

/**
 * Applies every automatic transition due by `atMs` (timed steps, rests, windows, caps). With
 * `stopAtSides` it goes no further than a change of sides, for which the real clock has to wait.
 */
export function tick(state: ActiveWorkoutState, atMs: number, stopAtSides = false): EngineResult {
  const events: EngineEvent[] = [];
  let s = stopAtSides ? state : endSwitch(state);
  for (let guard = 0; guard < 10_000; guard++) {
    const next = autoStep(s, atMs, events, stopAtSides);
    if (!next) break;
    s = next;
  }
  return { state: s, events };
}

export function skipRest(state: ActiveWorkoutState, atMs: number): EngineResult {
  const due = tick(state, atMs);
  if (due.events.length > 0) return due;
  if (state.phase !== 'rest' || isWindowed(state.structure.format)) return { state, events: [] };
  const events: EngineEvent[] = [{ type: 'RestEnded', atMs, skipped: true }];
  return { state: beginNextRound(state, atMs, events), events };
}

export function extendRest(state: ActiveWorkoutState, seconds: number): ActiveWorkoutState {
  if (state.phase !== 'rest' || state.restEndsAtMs == null || isWindowed(state.structure.format)) return state;
  return { ...state, restEndsAtMs: state.restEndsAtMs + seconds * 1000 };
}

export function pauseState(state: ActiveWorkoutState): ActiveWorkoutState {
  if (state.phase !== 'active' && state.phase !== 'switch' && state.phase !== 'rest') return state;
  return { ...state, phase: 'paused', resumePhase: state.phase };
}

export function resumeState(state: ActiveWorkoutState): ActiveWorkoutState {
  if (state.phase !== 'paused') return state;
  return { ...state, phase: state.resumePhase ?? 'active', resumePhase: undefined };
}

const SCALING_RANK: Record<ScalingCategory, number> = { rx: 0, scaled: 1, modified: 2 };

export function worseScaling(a: ScalingCategory, b: ScalingCategory): ScalingCategory {
  return SCALING_RANK[a] >= SCALING_RANK[b] ? a : b;
}

/**
 * Swaps a movement for the rest of the session. Every not-yet-finished
 * occurrence changes, and the session can only move down the scaling ladder
 * so an easier attempt never lands on an RX leaderboard. `atMs` is when: a timed step that is
 * already running shares what is left of it between the sides of its new movement.
 */
export function swapExercise(
  state: ActiveWorkoutState,
  rxExerciseId: string,
  newExerciseId: string,
  category: ScalingCategory,
  atMs?: number,
): ActiveWorkoutState {
  const swapped = swapEverywhere(state, rxExerciseId, newExerciseId, category);
  const ex = getCurrentExercise(swapped);
  if (!ex?.durationSec || ex.done || ex.exerciseId !== rxExerciseId) return swapped;
  const end = (state.stepStartedAtMs ?? 0) + ex.durationSec * 1000;
  // Already on the second side, or with too little left to share: it runs out as it is.
  if (isOneSided(newExerciseId) && !ex.side && state.switchAtMs == null && state.side !== 2 && atMs !== undefined && end - atMs >= MIN_SHARED_MS) {
    return { ...swapped, side: 1, switchAtMs: atMs + (end - atMs) / 2 };
  }
  if (isOneSided(newExerciseId)) return swapped;
  // Nothing to change sides for any more, not even a change that has just begun.
  return { ...swapped, side: 1, switchAtMs: null, phase: swapped.phase === 'switch' ? 'active' : swapped.phase, resumePhase: swapped.resumePhase === 'switch' ? 'active' : swapped.resumePhase };
}

/** Less than this is not worth changing sides for. */
const MIN_SHARED_MS = 8000;

function swapEverywhere(state: ActiveWorkoutState, rxExerciseId: string, newExerciseId: string, category: ScalingCategory): ActiveWorkoutState {
  const exerciseSwaps = { ...(state.exerciseSwaps ?? {}), [rxExerciseId]: newExerciseId };
  const rounds = state.rounds.map((r) => ({
    ...r,
    exercises: r.exercises.map((e) => (e.exerciseId === rxExerciseId && !e.done ? { ...e, scaledExerciseId: newExerciseId } : e)),
  }));
  return { ...state, scalingCategory: worseScaling(state.scalingCategory, category), exerciseSwaps, rounds: withTurns(rounds, state.structure, exerciseSwaps) };
}

/** @deprecated kept for older callers; prefer `completeStep`. */
export function nextStep(state: ActiveWorkoutState, atMs = 0): { state: ActiveWorkoutState; checkpoint?: { key: string; label: string } } {
  const { state: next, events } = completeStep(state.phase === 'countdown' ? { ...state, phase: 'active' } : state, atMs);
  const round = events.find((e): e is Extract<EngineEvent, { type: 'Checkpoint' }> => e.type === 'Checkpoint' && e.kind === 'round');
  return { state: next, checkpoint: round ? { key: round.key, label: round.label } : undefined };
}

/** Plain-language summary of what a structure asks for. */
export function describeStructure(structure: WorkoutStructure): string {
  switch (structure.format) {
    case 'amrap':
      return `As many rounds as possible in ${Math.round((structure.timeCapSec ?? DEFAULT_AMRAP_SEC) / 60)} min`;
    case 'emom': {
      const n = structure.intervalRounds ?? structure.rounds.length;
      const w = structure.intervalWorkSec ?? DEFAULT_EMOM_WINDOW_SEC;
      if (w === 60) return `Every minute on the minute for ${n} min`;
      return w % 60 === 0 ? `Every ${w / 60} min for ${Math.round((n * w) / 60)} min` : `Every ${w}s, ${n} sets`;
    }
    case 'tabata': {
      const moves = structure.rounds.flatMap((r) => r.steps).length;
      const per = structure.intervalRounds ?? TABATA_DEFAULTS.intervals;
      const work = structure.intervalWorkSec ?? TABATA_DEFAULTS.workSec;
      const rest = structure.intervalRestSec ?? TABATA_DEFAULTS.restSec;
      return `${moves} Tabata${moves === 1 ? '' : 's'}: ${per} × ${work}s on / ${rest}s off`;
    }
    case 'death_by': {
      const w = structure.intervalWorkSec ?? DEATH_BY_DEFAULTS.windowSec;
      const unit = w === 60 ? 'minute' : `${w}s window`;
      return `One more rep every ${unit}, until you miss one (max ${structure.intervalRounds ?? DEATH_BY_DEFAULTS.maxWindows})`;
    }
    case 'intervals': {
      const n = structure.intervalRounds ?? structure.rounds.flatMap((r) => r.steps).length;
      return `${n} × ${structure.intervalWorkSec ?? 30}s work / ${structure.intervalRestSec ?? 0}s rest`;
    }
    case 'chipper':
      return structure.phases ? `${structure.rounds.length} phases, for time` : 'Work through the list once, for time';
    case 'ladder':
      return `${structure.rounds.length} rungs, for time`;
    default: {
      const rest = structure.restBetweenRoundsSec ? ` · ${structure.restBetweenRoundsSec}s rest` : '';
      const n = structure.rounds.length;
      return `${n} round${n === 1 ? '' : 's'} for time${rest}`;
    }
  }
}

/** Seconds per rep: one number for everything, or a pace per exercise. */
export type Pace = number | ((exerciseId: string) => number);

/** How long a structure takes on the clock, in seconds. `changeoverSec` is added for every movement. */
export function estimateStructureSeconds(structure: WorkoutStructure, pace: Pace = 3, changeoverSec = 0): number {
  const secFor = typeof pace === 'number' ? () => pace : pace;
  const rounds = buildRounds(structure);
  if (structure.format === 'amrap') return (timeCapFor(structure) ?? 0) / 1000;
  if (structure.format === 'emom') return rounds.reduce((sum, r) => sum + (r.windowSec ?? DEFAULT_EMOM_WINDOW_SEC), 0);
  if (structure.format === 'death_by') {
    // Lasts until the work no longer fits in the window (about two thirds of it, tired).
    let windows = 0;
    for (const r of rounds) {
      const work = r.exercises.reduce((sum, e) => sum + e.targetReps * secFor(e.exerciseId), 0);
      if (work > (r.windowSec ?? DEFAULT_EMOM_WINDOW_SEC) * 0.85) break;
      windows += 1;
    }
    return (windows + 1) * (rounds[0]?.windowSec ?? DEFAULT_EMOM_WINDOW_SEC);
  }
  const changeover = structure.format === 'intervals' || structure.format === 'tabata' ? 0 : changeoverSec;
  let sec = 0;
  for (const r of rounds) {
    for (const e of r.exercises) sec += (e.durationSec ?? e.targetReps * secFor(e.exerciseId)) + changeover;
    sec += r.restAfterSec ?? 0;
  }
  return sec;
}

/** Real time spent changing sides while the clock stands still. An AMRAP has no fixed number of sets to count. */
function switchingSeconds(structure: WorkoutStructure): number {
  if (structure.format === 'amrap') return 0;
  return buildRounds(structure).reduce((sum, r) => sum + r.exercises.reduce((s, e) => s + (switchPoint(e, 0) === null ? 0 : switchSeconds(e.exerciseId)), 0), 0);
}

/** Rough length of a structure in minutes at one flat pace, for comparing structures. */
export function estimateStructureMinutes(structure: WorkoutStructure, pace: Pace = 3): number {
  return Math.max(1, Math.round(estimateStructureSeconds(structure, pace) / 60));
}

/** How long to set aside: exact for formats run by the clock, a range for the rest. */
export function minutesRange(structure: WorkoutStructure): { min: number; max: number } {
  const minutes = (estimateStructureSeconds(structure, secondsPerRep, CHANGEOVER_SEC) + switchingSeconds(structure)) / 60;
  if (structure.format === 'amrap' || structure.format === 'emom' || structure.format === 'intervals' || structure.format === 'tabata') {
    const exact = Math.max(1, Math.round(minutes));
    return { min: exact, max: exact };
  }
  if (structure.format === 'death_by') return { min: Math.max(1, Math.round(minutes - 2)), max: Math.round(minutes + 2) };
  const min = Math.max(1, Math.round(minutes * 0.9));
  return { min, max: Math.max(min + 1, Math.round(minutes * 1.3)) };
}
