import type { WorkoutExerciseStep, WorkoutStructure } from '../domain/types';

// ---------------------------------------------------------------------------
// Structure builders
// ---------------------------------------------------------------------------

export type Step = WorkoutExerciseStep;

export const rep = (exerciseId: string, reps: number): Step => ({ exerciseId, reps });
export const hold = (exerciseId: string, durationSec: number): Step => ({ exerciseId, durationSec });

/** Same steps every round, scored for time. */
export function rounds(count: number, steps: Step[], restBetweenRoundsSec?: number): WorkoutStructure {
  const structure: WorkoutStructure = {
    format: 'fixed_rounds',
    rounds: Array.from({ length: count }, (_, i) => ({ roundNumber: i + 1, steps: steps.map((s) => ({ ...s })) })),
  };
  if (restBetweenRoundsSec) structure.restBetweenRoundsSec = restBetweenRoundsSec;
  return structure;
}

/** One pass through a long list, for time. */
export function chipper(steps: Step[]): WorkoutStructure {
  return { format: 'chipper', rounds: [{ roundNumber: 1, steps }] };
}

/** A boss: phases with a list each, fought once from the first to the last, for time. */
export function boss(phases: Step[][], restBetweenRoundsSec: number): WorkoutStructure {
  return { format: 'chipper', phases: true, restBetweenRoundsSec, rounds: phases.map((steps, i) => ({ roundNumber: i + 1, steps })) };
}

/** Rungs whose reps change with the rung number (1-based), for time. */
export function ladder(rungs: number, stepsFor: (rung: number) => Step[]): WorkoutStructure {
  return { format: 'ladder', rounds: Array.from({ length: rungs }, (_, i) => ({ roundNumber: i + 1, steps: stepsFor(i + 1) })) };
}

/** As many rounds as possible of one round, scored by reps. */
export function amrap(minutes: number, steps: Step[]): WorkoutStructure {
  return { format: 'amrap', timeCapSec: minutes * 60, rounds: [{ roundNumber: 1, steps }] };
}

/** Every minute on the minute; templates are cycled minute by minute. */
export function emom(minutes: number, templates: Step[][]): WorkoutStructure {
  return {
    format: 'emom',
    intervalRounds: minutes,
    intervalWorkSec: 60,
    rounds: templates.map((steps, i) => ({ roundNumber: i + 1, steps })),
  };
}

/** `count` work intervals cycling through the exercises; the athlete counts max reps. */
export function intervals(workSec: number, restSec: number, count: number, exerciseIds: string[]): WorkoutStructure {
  return {
    format: 'intervals',
    intervalWorkSec: workSec,
    intervalRestSec: restSec,
    intervalRounds: count,
    rounds: [{ roundNumber: 1, steps: exerciseIds.map((id) => hold(id, workSec)) }],
  };
}

/** One Tabata block per movement: 8 × 20 s on / 10 s off, a minute between movements. */
export function tabata(exerciseIds: string[], options: { intervals?: number; workSec?: number; restSec?: number; blockRestSec?: number } = {}): WorkoutStructure {
  return {
    format: 'tabata',
    intervalWorkSec: options.workSec ?? 20,
    intervalRestSec: options.restSec ?? 10,
    intervalRounds: options.intervals ?? 8,
    restBetweenRoundsSec: options.blockRestSec ?? 60,
    rounds: [{ roundNumber: 1, steps: exerciseIds.map((exerciseId) => ({ exerciseId })) }],
  };
}

/** Minute n asks for n × each base rep count, until a minute is missed (or `maxMinutes`). */
export function deathBy(steps: Step[], maxMinutes = 20): WorkoutStructure {
  return { format: 'death_by', intervalWorkSec: 60, intervalRounds: maxMinutes, rounds: [{ roundNumber: 1, steps }] };
}

/** One set at the top of every `everyMin`-minute window. */
export function everyMinutes(everyMin: number, sets: number, steps: Step[]): WorkoutStructure {
  return { format: 'emom', intervalRounds: sets, intervalWorkSec: everyMin * 60, rounds: [{ roundNumber: 1, steps }] };
}

/** Reps climb rung by rung to `peak`, then come back down; rung n asks for base × n. */
export function pyramid(peak: number, base: Step[]): WorkoutStructure {
  const order = [...Array.from({ length: peak }, (_, i) => i + 1), ...Array.from({ length: peak - 1 }, (_, i) => peak - 1 - i)];
  return {
    format: 'ladder',
    rounds: order.map((n, i) => ({ roundNumber: i + 1, steps: base.map((st) => (st.reps ? { ...st, reps: st.reps * n } : { ...st })) })),
  };
}
