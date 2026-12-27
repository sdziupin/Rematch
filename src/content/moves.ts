import { isNeckFriendly } from '../domain/neck';
import { EXERCISE_SEEDS } from './exercises';
import { WORKOUT_SEEDS } from './seed';

const NAMES = new Map(EXERCISE_SEEDS.map((e) => [e.id, e.name]));

interface Inside {
  /** "Air Squat, Push-up, Burpee": the movements in the order they first come up. */
  moves: string;
  loadsNeck: boolean;
}

const INSIDE = new Map<string, Inside>(
  WORKOUT_SEEDS.map((w) => {
    const ids = [...new Set(w.structure.rounds.flatMap((r) => r.steps.map((s) => s.exerciseId)))];
    return [w.id, { moves: ids.map((id) => NAMES.get(id) ?? id).join(', '), loadsNeck: !isNeckFriendly(w.structure) }];
  }),
);

/** What a built-in workout is made of. Workouts the athlete built are not known here. */
export const insideOf = (workoutId: string): Inside | null => INSIDE.get(workoutId) ?? null;
