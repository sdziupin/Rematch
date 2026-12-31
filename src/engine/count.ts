import { hasPace, secondsPerRep } from '../domain/pace';
import { checkpointOrder, type OpponentCheckpoint } from '../domain/rematch';
import type { ActiveWorkoutState, SessionExerciseState } from '../domain/types';

/**
 * Nobody taps a phone in the middle of a push-up. A set that ended on the clock can be counted
 * once it is over: in the rest that follows it, or on the result.
 */
export interface SetRef {
  /** Position in `state.rounds` and in the round's exercises. */
  round: number;
  step: number;
}

export interface OpenSet extends SetRef {
  /** The round as the athlete knows it, counting on through the passes of an AMRAP. */
  roundNumber: number;
  exerciseId: string;
  side?: 1 | 2;
  durationSec?: number;
  /** What the set asked for, when it asked for anything. */
  targetReps: number;
  reps: number;
  /** Nobody gets more than this into the set. */
  most: number;
  /** Somebody gave a number. Nought is an answer too. */
  counted: boolean;
}

/** A set against the clock with something to count in it. A hold has nothing, however hard somebody taps. */
export const isOpenEnded = (state: ActiveWorkoutState, ex: SessionExerciseState | undefined): boolean =>
  !!ex?.durationSec && state.scoring === 'reps' && hasPace(ex.scaledExerciseId);

const isCounted = (ex: SessionExerciseState) => !!ex.counted || ex.completedReps > 0;

/** Three a second is faster than anybody moves, and a short set still leaves room to scroll. */
const mostReps = (ex: SessionExerciseState) => (ex.durationSec ? Math.max(30, Math.round(ex.durationSec * 3)) : ex.targetReps);

/** The bell cut this set short: whatever was done of it only the athlete knows. */
function wasCut(state: ActiveWorkoutState, ex: SessionExerciseState, at: SetRef): boolean {
  if (ex.durationSec || ex.targetReps <= 0 || state.scoring !== 'reps') return false;
  const atCap = state.structure.format === 'amrap' && state.endedBy === 'time_cap' && at.round === state.currentRoundIndex && at.step === state.currentExerciseIndex;
  // "Done" credits the whole set, so anything less than that ran out of time.
  return !!ex.counted || atCap || (state.structure.format !== 'amrap' && !!ex.done && ex.completedReps < ex.targetReps);
}

function openSet(state: ActiveWorkoutState, at: SetRef): OpenSet | null {
  const ex = state.rounds[at.round]?.exercises[at.step];
  if (!ex || !((ex.done && isOpenEnded(state, ex)) || wasCut(state, ex, at))) return null;
  return {
    ...at,
    roundNumber: (state.loop ?? 0) * state.rounds.length + at.round + 1,
    exerciseId: ex.scaledExerciseId,
    side: ex.side,
    durationSec: ex.durationSec,
    targetReps: ex.targetReps,
    reps: ex.completedReps,
    most: mostReps(ex),
    counted: isCounted(ex),
  };
}

/** Every set whose reps can still be put right, in order. */
export function openSets(state: ActiveWorkoutState): OpenSet[] {
  return state.rounds.flatMap((r, round) => r.exercises.flatMap((_, step) => openSet(state, { round, step }) ?? []));
}

/** The set the athlete is resting from, if it is one to count. */
export function restingFrom(state: ActiveWorkoutState): OpenSet | null {
  if (state.phase !== 'rest' && !(state.phase === 'paused' && state.resumePhase === 'rest')) return null;
  const last = (state.rounds[state.currentRoundIndex]?.exercises.length ?? 0) - 1;
  return openSet(state, { round: state.currentRoundIndex, step: last });
}

/** Puts the reps of one finished set right, and the total with them. */
export function recount(state: ActiveWorkoutState, at: SetRef, reps: number): ActiveWorkoutState {
  const set = openSet(state, at);
  if (!set) return state;
  const n = Math.max(0, Math.min(set.most, Math.round(reps)));
  if (n === set.reps && state.rounds[at.round].exercises[at.step].counted) return state;
  return {
    ...state,
    totalReps: Math.max(0, (state.totalReps ?? 0) + n - set.reps),
    rounds: state.rounds.map((r, round) =>
      round !== at.round ? r : { ...r, exercises: r.exercises.map((e, step) => (step !== at.step ? e : { ...e, completedReps: n, counted: true, done: e.done || n > 0 })) },
    ),
  };
}

/** The first checkpoint that has this set in its total. Later ones have it too. */
export const orderOf = (set: Pick<OpenSet, 'roundNumber' | 'step'>): number => checkpointOrder(`r${set.roundNumber}-e${set.step + 1}`);

/** Checkpoints hold totals, so every one from this set on is off by the same number. */
export function shiftCheckpoints<T extends OpponentCheckpoint>(checkpoints: T[], set: Pick<OpenSet, 'roundNumber' | 'step'>, by: number): T[] {
  if (by === 0) return checkpoints;
  const from = orderOf(set);
  return checkpoints.map((c) => (c.reps != null && checkpointOrder(c.checkpointKey) >= from ? { ...c, reps: Math.max(0, c.reps + by) } : c));
}

/** What somebody else got into the same set, from the totals they left behind. */
export function repsInSet(checkpoints: OpponentCheckpoint[], set: Pick<OpenSet, 'roundNumber' | 'step'>): number | null {
  const at = orderOf(set);
  let before = 0;
  let after: number | null = null;
  for (const c of checkpoints) {
    if (c.reps == null) continue;
    const order = checkpointOrder(c.checkpointKey);
    if (order < at) before = Math.max(before, c.reps);
    else if (order === at) after = c.reps;
  }
  return after === null ? null : Math.max(0, after - before);
}

/** The number to offer first: the same movement a few minutes ago, then the rival, then an ordinary pace. */
export function guessReps(state: ActiveWorkoutState, set: OpenSet, rival: OpponentCheckpoint[] = []): number {
  if (set.counted) return set.reps;
  if (!set.durationSec) return Math.max(0, Math.min(set.targetReps, Math.round(set.targetReps * 0.6)));
  for (let r = set.round - 1; r >= 0; r--) {
    const ex = state.rounds[r].exercises.find((e) => e.scaledExerciseId === set.exerciseId && e.durationSec === set.durationSec);
    if (ex && isCounted(ex)) return ex.completedReps;
  }
  const theirs = repsInSet(rival, set);
  return Math.min(set.most, theirs || Math.max(1, Math.round(set.durationSec / secondsPerRep(set.exerciseId))));
}
