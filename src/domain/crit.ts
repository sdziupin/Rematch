import { getCurrentExercise } from '../engine/workoutEngine';
import { hasPace, isControlled, secondsPerRep } from './pace';
import type { ActiveWorkoutState, SessionExerciseState } from './types';

/**
 * Critical hits: a movement that came round again and went clearly better than ever before in
 * this workout. The first time sets the mark, so nobody has to sprint from the start, and slow
 * movements never land one: there is nothing to win by rushing them.
 */
export type Marks = Readonly<Record<string, number>>;

/** Sets have to be this much quicker per rep; a hair's breadth is only noise. */
const QUICKER = 0.95;
/** Much quicker than anybody moves: a tap by mistake, not a set. */
const IMPLAUSIBLE = 0.4;

export interface Verdict {
  crit: boolean;
  marks: Marks;
}

/** Intervals count if the athlete counted, during the set or right after it. `marks` are the best ones from before it. */
export function judgeCount(ex: SessionExerciseState, marks: Marks): Verdict {
  if (!ex.durationSec || ex.completedReps <= 0 || !hasPace(ex.scaledExerciseId) || isControlled(ex.scaledExerciseId)) return { crit: false, marks };
  const key = `${ex.scaledExerciseId}/${ex.durationSec}s`;
  const mark = marks[key];
  return { crit: mark !== undefined && ex.completedReps > mark, marks: { ...marks, [key]: Math.max(mark ?? 0, ex.completedReps) } };
}

/** Judges the current movement as it ends at `atMs`. `marks` are the best ones so far. */
export function judgeBlow(before: ActiveWorkoutState, atMs: number, marks: Marks): Verdict {
  const ex = getCurrentExercise(before);
  const none = { crit: false, marks };
  if (!ex || before.phase !== 'active' || !hasPace(ex.scaledExerciseId) || isControlled(ex.scaledExerciseId)) return none;
  if (ex.durationSec) return judgeCount(ex, marks);

  if (ex.targetReps <= 0) return none;
  const perRep = (atMs - (before.stepStartedAtMs ?? 0)) / ex.targetReps;
  if (perRep < secondsPerRep(ex.scaledExerciseId) * 1000 * IMPLAUSIBLE) return none;
  const key = ex.scaledExerciseId;
  const mark = marks[key];
  return { crit: mark !== undefined && perRep <= mark * QUICKER, marks: { ...marks, [key]: Math.min(mark ?? Infinity, perRep) } };
}
