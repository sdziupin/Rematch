import { confirmAction } from '../components/Dialogs';
import { loadWorkoutPlan } from '../db/repository';
import type { PartialKey } from '../domain/types';
import { useSettings } from '../store/settingsStore';
import { getLastResult, getPb } from './sessionService';
import { beginWorkout, resolveDanglingSession } from './startWorkout';

/**
 * Starts a workout straight away, as prescribed, racing whoever Profile picks as the default
 * opponent at that size. Returns false if an unfinished workout was kept instead.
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
  let opponentSessionId: string | null = null;
  if (plan && (plan.workout.kind ?? 'benchmark') === 'benchmark') {
    const [pb, last] = await Promise.all([getPb(workoutId, plan.version.id, plan.variant.id, 'rx'), getLastResult(workoutId, plan.variant.id, 'rx', plan.version.id)]);
    opponentSessionId = (useSettings.getState().defaultOpponent === 'last' ? last ?? pb : pb ?? last)?.sessionId ?? null;
  }
  await beginWorkout({ workoutId, partialKey, scalingCategory: 'rx', opponentSessionId });
  return true;
}
