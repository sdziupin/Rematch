import { confirmAction } from '../components/Dialogs';
import { featuredFor, localDateKey, nextStage, sessionStages, type FeaturedDay, type SessionStage } from '../content/featured';
import { getWorkoutById } from '../db/repository';
import { useSettings } from '../store/settingsStore';
import { getWorkoutStatsMap } from './sessionService';
import { beginWorkout, resolveDanglingSession } from './startWorkout';

type StatsMap = Awaited<ReturnType<typeof getWorkoutStatsMap>>;

/** Today's featured session with its finished parts ticked off, or null on an ordinary day. */
export function dailySession(stats: StatsMap, at: Date = new Date()): { day: FeaturedDay; stages: SessionStage[]; next: SessionStage | null } | null {
  const day = featuredFor(at);
  if (!day) return null;
  const today = localDateKey(at);
  const doneIds = new Set(Object.entries(stats).filter(([, s]) => s.last && localDateKey(new Date(s.last.createdAt)) === today).map(([id]) => id));
  const stages = sessionStages(day, doneIds);
  return { day, stages, next: nextStage(stages) };
}

/**
 * Starts the full workout straight away, racing whoever Profile picks as the default
 * opponent. Returns false if an unfinished workout was kept instead.
 */
export async function quickStart(workoutId: string): Promise<boolean> {
  const proceed = await resolveDanglingSession((name) =>
    confirmAction({
      title: `${name} is still in progress`,
      message: 'Starting a new workout ends it. What you did is kept as an unfinished result.',
      confirmLabel: 'Start new',
    }),
  );
  if (!proceed) return false;
  const [workout, stats] = await Promise.all([getWorkoutById(workoutId), getWorkoutStatsMap()]);
  const { pb } = stats[workoutId] ?? {};
  const last = stats[workoutId]?.last;
  // A best only compares with full, as-prescribed attempts, so the last attempt has to be one too.
  const comparable = last && last.workoutVariantId.endsWith('-full') && last.scalingCategory === 'rx' ? last : undefined;
  const raced = (workout?.kind ?? 'benchmark') === 'benchmark';
  const opponent = useSettings.getState().defaultOpponent === 'last' ? comparable ?? pb : pb ?? comparable;
  await beginWorkout({ workoutId, partialKey: 'full', scalingCategory: 'rx', opponentSessionId: raced ? opponent?.sessionId ?? null : null });
  return true;
}
