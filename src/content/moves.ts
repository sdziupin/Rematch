import { isNeckFriendly } from '../domain/neck';
import type { WorkoutStructure } from '../domain/types';
import { EXERCISE_SEEDS } from './exercises';
import { WORKOUT_SEEDS } from './seed';

const NAMES = new Map(EXERCISE_SEEDS.map((e) => [e.id, e.name]));

/** What a movement is called, for the moment before the library has been read. */
export const moveName = (id: string): string => NAMES.get(id) ?? id;

interface Inside {
  /** "Air Squat, Push-up, Burpee": the movements in the order they first come up. */
  moves: string;
  loadsNeck: boolean;
}

/** The movements of any structure in one line. */
export const movesOf = (structure: WorkoutStructure): string =>
  [...new Set(structure.rounds.flatMap((r) => r.steps.map((s) => s.exerciseId)))].map(moveName).join(', ');

const INSIDE = new Map<string, Inside>(WORKOUT_SEEDS.map((w) => [w.id, { moves: movesOf(w.structure), loadsNeck: !isNeckFriendly(w.structure) }]));

/** What a built-in workout is made of. Workouts the athlete built are not known here. */
export const insideOf = (workoutId: string): Inside | null => INSIDE.get(workoutId) ?? null;
