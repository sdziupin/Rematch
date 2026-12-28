import { secondsPerRep } from '../domain/pace';
import type { WorkoutExerciseStep, WorkoutRound, WorkoutStructure } from '../domain/types';

export { EXERCISE_SEEDS } from './exercises';
export { WORKOUT_SEEDS } from './workouts';
export { PROGRAM_SEEDS } from './programs';
export type { ExerciseSeed, WorkoutSeed, ProgramSeed } from './types';

/** Formats sized by the clock (cap, windows, intervals) rather than by dropping rounds. */
export function isTimeBoxed(format: WorkoutStructure['format']): boolean {
  return format === 'amrap' || format === 'emom' || format === 'intervals' || format === 'tabata' || format === 'death_by';
}

/** Bump when scaleStructure cuts sizes differently, so installs pick it up. */
export const SIZES_VERSION = 2;

export const PARTIAL_FRACTIONS = [
  { key: 'full', label: 'FULL', fraction: 1 },
  { key: 'three_quarter', label: '3/4', fraction: 0.75 },
  { key: 'half', label: '1/2', fraction: 0.5 },
  { key: 'quarter', label: '1/4', fraction: 0.25 },
] as const;

/** Work in a round, in seconds, without the rest around it. */
const effort = (round: WorkoutRound) => round.steps.reduce((sum, st) => sum + (st.durationSec ?? 0) + (st.reps ?? 0) * secondsPerRep(st.exerciseId), 0);

/** Fewer reps or a shorter hold. Bigger sets stay even, so both sides get the same. */
function shrinkStep(step: WorkoutExerciseStep, k: number): WorkoutExerciseStep {
  if (step.durationSec) return { ...step, durationSec: Math.max(10, Math.round((step.durationSec * k) / 5) * 5) };
  const reps = step.reps ?? 0;
  if (!reps) return step;
  const even = reps % 2 === 0 && reps >= 8;
  return { ...step, reps: Math.max(1, even ? 2 * Math.round((reps * k) / 2) : Math.round(reps * k)) };
}

/**
 * A shorter size of the same workout.
 * Formats run by the clock get less time; their rounds are templates that rotate, so dropping
 * one would drop movements. Ladders and countdowns lose their biggest rungs first, so a half is
 * really half the work and the shape survives. With three rounds or fewer there is nothing left
 * to drop, so the sets get smaller instead. So do the sets of a boss: every phase has to happen.
 */
export function scaleStructure(structure: WorkoutStructure, fraction: number): WorkoutStructure {
  if (fraction >= 1) return structure;
  const scaled = {
    ...structure,
    timeCapSec: structure.timeCapSec ? Math.round(structure.timeCapSec * fraction) : undefined,
    intervalRounds: structure.intervalRounds ? Math.max(1, Math.round(structure.intervalRounds * fraction)) : undefined,
  };
  if (isTimeBoxed(structure.format)) return scaled;

  const { rounds } = structure;
  if (structure.phases) {
    // Less work needs less rest: a quarter of a boss is not mostly breaks.
    const rest = Math.max(20, Math.round(((structure.restBetweenRoundsSec ?? 0) * fraction) / 5) * 5);
    return { ...scaled, restBetweenRoundsSec: rest, rounds: rounds.map((r) => ({ ...r, steps: r.steps.map((st) => shrinkStep(st, fraction)) })) };
  }
  const efforts = rounds.map(effort);
  const uneven = Math.max(...efforts) > Math.min(...efforts) * 1.25;
  if (uneven && rounds.length > 3) {
    const target = efforts.reduce((a, b) => a + b, 0) * fraction;
    const order = rounds.map((_, i) => i).sort((a, b) => efforts[a] - efforts[b] || a - b);
    const keep = new Set<number>();
    let sum = 0;
    for (const i of order) {
      // Stop where adding the next rung would miss the target by more than leaving it out.
      if (keep.size > 0 && sum + efforts[i] / 2 > target) break;
      keep.add(i);
      sum += efforts[i];
    }
    return { ...scaled, rounds: rounds.filter((_, i) => keep.has(i)).map((r, i) => ({ ...r, roundNumber: i + 1 })) };
  }

  const count = Math.max(1, Math.round(rounds.length * fraction));
  const left = (rounds.length * fraction) / count;
  const kept = rounds.slice(0, count);
  if (rounds.length > 3 || left > 0.9) return { ...scaled, rounds: kept };
  return { ...scaled, rounds: kept.map((r) => ({ ...r, steps: r.steps.map((st) => shrinkStep(st, left)) })) };
}
