import { eq } from 'drizzle-orm';
import { withTransaction } from '../db/client';
import { ensureWorkoutVersion, hashString } from '../db/contentSync';
import { getExercisesByIds, parseJsonArray } from '../db/repository';
import * as schema from '../db/schema';
import type { CoachWorkout } from '../domain/coachWire';
import { createId } from '../domain/id';
import type { Difficulty, WorkoutFormat, WorkoutStructure } from '../domain/types';
import { DEATH_BY_DEFAULTS, TABATA_DEFAULTS, isTimedIntervals, minutesRange } from '../engine/workoutEngine';

export const CUSTOM_SYMBOLS = ['◆', '▲', '●', '■', '✦', '⬢', '◉', '✚', '⚑', '☄'];
/** What a home-made monster can be painted in. */
export const CUSTOM_COLORS = [
  { hex: '#4ECDC4', name: 'Turquoise' },
  { hex: '#F4A261', name: 'Sand' },
  { hex: '#6BCB77', name: 'Green' },
  { hex: '#5B8DEF', name: 'Blue' },
  { hex: '#C9B1FF', name: 'Lilac' },
  { hex: '#FB7185', name: 'Pink' },
  { hex: '#FDE047', name: 'Yellow' },
  { hex: '#F97316', name: 'Orange' },
] as const;

export interface CustomWorkoutInput {
  id?: string;
  name: string;
  symbol: string;
  identityColor: string;
  difficulty: Difficulty;
  description?: string;
  structure: WorkoutStructure;
}

/** Problems that would make a structure unplayable, phrased for the builder UI. */
export function validateStructure(structure: WorkoutStructure, name: string): string[] {
  const errors: string[] = [];
  if (!name.trim()) errors.push('Give your workout a name.');
  const steps = structure.rounds.flatMap((r) => r.steps);
  if (structure.rounds.length === 0 || steps.length === 0) errors.push('Add at least one movement.');
  for (const s of steps) {
    const timed = isTimedIntervals(structure.format);
    if (structure.format === 'death_by' && !(s.reps && s.reps > 0)) {
      errors.push('Every movement needs a starting number of reps.');
      break;
    }
    if (!timed && !(s.reps && s.reps > 0) && !(s.durationSec && s.durationSec > 0)) {
      errors.push('Every movement needs reps or seconds.');
      break;
    }
  }
  if (structure.format === 'tabata' && !(structure.intervalWorkSec && structure.intervalWorkSec >= 5)) errors.push('A Tabata needs at least 5 seconds of work.');
  if (structure.format === 'ladder' && structure.rounds.length < 2) errors.push('A ladder needs at least 2 rungs.');
  if (structure.format === 'amrap' && !(structure.timeCapSec && structure.timeCapSec >= 60)) errors.push('An AMRAP needs a time of at least 1 minute.');
  if (structure.format === 'intervals' && !(structure.intervalWorkSec && structure.intervalWorkSec >= 5)) errors.push('Intervals need at least 5 seconds of work.');
  if ((structure.format === 'intervals' || structure.format === 'emom') && !(structure.intervalRounds && structure.intervalRounds >= 1)) {
    errors.push(structure.format === 'emom' ? 'Set how many minutes the EMOM runs.' : 'Set how many intervals to do.');
  }
  return errors;
}

/** Repeats one list of movements into N rounds (how the builder edits round-based formats). */
export function buildStructure(
  format: WorkoutFormat,
  steps: WorkoutStructure['rounds'][number]['steps'],
  options: { rounds?: number; timeCapSec?: number; restBetweenRoundsSec?: number; intervalWorkSec?: number; intervalRestSec?: number; intervalRounds?: number; pyramid?: boolean },
): WorkoutStructure {
  const clean = steps.map((s) => ({ exerciseId: s.exerciseId, ...(s.reps ? { reps: s.reps } : {}), ...(s.durationSec ? { durationSec: s.durationSec } : {}) }));
  switch (format) {
    case 'amrap':
      return { format, timeCapSec: options.timeCapSec ?? 600, rounds: [{ roundNumber: 1, steps: clean }] };
    case 'emom':
      return { format, intervalRounds: options.intervalRounds ?? 10, intervalWorkSec: 60, rounds: [{ roundNumber: 1, steps: clean }] };
    case 'intervals':
      return {
        format,
        intervalWorkSec: options.intervalWorkSec ?? 40,
        intervalRestSec: options.intervalRestSec ?? 20,
        intervalRounds: options.intervalRounds ?? clean.length * 2,
        rounds: [{ roundNumber: 1, steps: clean.map((s) => ({ exerciseId: s.exerciseId })) }],
      };
    case 'chipper':
      return { format, rounds: [{ roundNumber: 1, steps: clean }] };
    case 'tabata':
      return {
        format,
        intervalWorkSec: options.intervalWorkSec ?? TABATA_DEFAULTS.workSec,
        intervalRestSec: options.intervalRestSec ?? TABATA_DEFAULTS.restSec,
        intervalRounds: options.intervalRounds ?? TABATA_DEFAULTS.intervals,
        restBetweenRoundsSec: options.restBetweenRoundsSec ?? TABATA_DEFAULTS.blockRestSec,
        rounds: [{ roundNumber: 1, steps: clean.map((s) => ({ exerciseId: s.exerciseId })) }],
      };
    case 'death_by':
      return {
        format,
        intervalWorkSec: options.intervalWorkSec ?? DEATH_BY_DEFAULTS.windowSec,
        intervalRounds: options.intervalRounds ?? DEATH_BY_DEFAULTS.maxWindows,
        rounds: [{ roundNumber: 1, steps: clean.map((s) => ({ exerciseId: s.exerciseId, reps: Math.max(1, s.reps ?? 1) })) }],
      };
    case 'ladder': {
      // Rung n asks for base × n reps (timed steps keep their seconds); a pyramid climbs and comes back down.
      const rungs = Math.max(2, options.rounds ?? 5);
      const order = options.pyramid ? [...Array.from({ length: rungs }, (_, i) => i + 1), ...Array.from({ length: rungs - 1 }, (_, i) => rungs - 1 - i)] : Array.from({ length: rungs }, (_, i) => i + 1);
      return {
        format,
        ...(options.restBetweenRoundsSec ? { restBetweenRoundsSec: options.restBetweenRoundsSec } : {}),
        ...(options.timeCapSec ? { timeCapSec: options.timeCapSec } : {}),
        rounds: order.map((n, i) => ({
          roundNumber: i + 1,
          steps: clean.map((s) => (s.reps ? { exerciseId: s.exerciseId, reps: s.reps * n } : { ...s })),
        })),
      };
    }
    default: {
      const count = Math.max(1, options.rounds ?? 3);
      return {
        format: 'fixed_rounds',
        ...(options.restBetweenRoundsSec ? { restBetweenRoundsSec: options.restBetweenRoundsSec } : {}),
        ...(options.timeCapSec ? { timeCapSec: options.timeCapSec } : {}),
        rounds: Array.from({ length: count }, (_, i) => ({ roundNumber: i + 1, steps: clean })),
      };
    }
  }
}

/** Creates or updates a custom workout. Changing its structure starts a new version, so old PBs stay honest. */
export async function saveCustomWorkout(input: CustomWorkoutInput, equipment: string[]): Promise<string> {
  const id = input.id ?? `c-${createId()}`;
  const minutes = minutesRange(input.structure);
  const ts = Date.now();
  await withTransaction(async (tx) => {
    const values = {
      slug: `custom-${id}`,
      name: input.name.trim().toUpperCase(),
      symbol: input.symbol,
      focus: 'mixed',
      difficulty: input.difficulty,
      estimatedMinutesMin: minutes.min,
      estimatedMinutesMax: minutes.max,
      equipmentJson: JSON.stringify(equipment),
      format: input.structure.format,
      identityColor: input.identityColor,
      visualAsset: `workouts/custom-${id}`,
      progressionTier: 'custom',
      description: input.description?.trim() || null,
      kind: 'benchmark',
      source: 'custom',
      archived: false,
      updatedAt: ts,
    };
    await tx
      .insert(schema.workouts)
      .values({ id, createdAt: ts, ...values })
      .onConflictDoUpdate({ target: schema.workouts.id, set: values });
    await ensureWorkoutVersion(tx, id, input.structure, ts);
  });
  return id;
}

/**
 * Saves a workout the coach sent, already checked, as a custom one under the coach's id. It gets a
 * symbol and a colour that stay the same through its revisions, and the equipment its movements use.
 */
export async function saveCoachWorkout(workout: CoachWorkout): Promise<string> {
  const { id, name, difficulty, description, structure } = workout;
  const used = await getExercisesByIds(structure.rounds.flatMap((r) => r.steps.map((s) => s.exerciseId)));
  const equipment = [...new Set([...used.values()].flatMap((e) => parseJsonArray(e.equipmentJson)))].filter((e) => e !== 'bodyweight').sort();
  const look = parseInt(hashString(id).slice(0, 8), 16);
  const symbol = CUSTOM_SYMBOLS[look % CUSTOM_SYMBOLS.length];
  const identityColor = CUSTOM_COLORS[Math.floor(look / CUSTOM_SYMBOLS.length) % CUSTOM_COLORS.length].hex;
  return saveCustomWorkout({ id, name, symbol, identityColor, difficulty, description, structure }, equipment.length ? equipment : ['bodyweight']);
}

/** Hides a custom workout. Its history and PBs are kept. */
export async function archiveCustomWorkout(id: string) {
  await withTransaction(async (tx) => {
    await tx.update(schema.workouts).set({ archived: true, updatedAt: Date.now() }).where(eq(schema.workouts.id, id));
  });
}
