import { confirmAction } from '../components/Dialogs';
import { loadWorkoutPlan } from '../db/repository';
import type { PartialKey } from '../domain/types';
import { useSettings } from '../store/settingsStore';
import { limitsFor } from './athleteService';
import { getLastResult, getPb } from './sessionService';
import { beginWorkout, resolveDanglingSession } from './startWorkout';

/**
 * Starts a workout straight away, with only the swaps the athlete's limits ask for, racing whoever
 * Profile picks as the default opponent at that size. Returns false if an unfinished workout was
 * kept instead.
 */
export async function quickStart(workoutId: string, partialKey: PartialKey = 'full'): Promise<boolean> {
  const proceed = await resolveDanglingSession((name) =>
    confirmAction({
      title: `${name} is still in progress`,
      message: 'Starting a new workout ends it. What you did is kept as an unfinished result.',
      confirmLabel: 'Start new',
    }),
  );
  if (!proceed) return false;
  const plan = await loadWorkoutPlan(workoutId, partialKey);
  // Somebody who built a workout knows what is in it.
  const { swaps, scalingCategory } = plan && plan.workout.source !== 'custom' ? await limitsFor(plan.structure) : { swaps: {}, scalingCategory: 'rx' as const };
  let opponentSessionId: string | null = null;
  if (plan && (plan.workout.kind ?? 'benchmark') === 'benchmark') {
    const [pb, last] = await Promise.all([getPb(workoutId, plan.version.id, plan.variant.id, scalingCategory), getLastResult(workoutId, plan.variant.id, scalingCategory, plan.version.id)]);
    opponentSessionId = (useSettings.getState().defaultOpponent === 'last' ? last ?? pb : pb ?? last)?.sessionId ?? null;
  }
  await beginWorkout({ workoutId, partialKey, scalingCategory, swaps, opponentSessionId });
  return true;
}
