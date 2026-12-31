import { desc, eq } from 'drizzle-orm';
import { localDateKey, planDay } from '../content/daily';
import { dareFor } from '../content/dares';
import { monsterCard } from '../content/monsters';
import { WORKOUT_SEEDS } from '../content/seed';
import { getDb } from '../db/client';
import * as schema from '../db/schema';
import { limitSwaps, withSwaps } from '../domain/body';
import { planReminders, weekWidgetTimeline, type GlanceInput, type Waiting } from '../domain/glance';
import { isSession } from '../domain/stats';
import { formatScore } from '../domain/utils';
import { useSettings } from '../store/settingsStore';
import { readable } from '../theme';
import { updateWeekWidget } from '../widgets';
import { getDaily, isExtra, prefsAhead } from './dailyService';
import { scheduleReminders } from './notificationService';
import { helperWorkoutIds, racedWorkoutIds } from './statsService';

/** Counted results (as in the stats) and the latest finished race. */
export async function loadGlanceInput(): Promise<GlanceInput> {
  const db = getDb();
  const results = await db.select().from(schema.workoutResults).orderBy(desc(schema.workoutResults.createdAt));
  const counted = results.filter(isSession);
  const raced = await racedWorkoutIds();
  const lastResult = results.find((r) => raced.has(r.workoutId) && !r.isAbandoned && (r.isComplete || r.timeCapped)) ?? null;
  let last: GlanceInput['last'] = null;
  if (lastResult) {
    const workout = (await db.select().from(schema.workouts).where(eq(schema.workouts.id, lastResult.workoutId)).limit(1))[0];
    const pb = (await db.select({ id: schema.personalBests.id }).from(schema.personalBests).where(eq(schema.personalBests.resultId, lastResult.id)).limit(1))[0];
    last = {
      name: workout?.name ?? 'Workout',
      score: formatScore(lastResult),
      isPb: !!pb,
      at: lastResult.createdAt,
      color: readable(workout?.identityColor ?? '#D6F45B'),
    };
  }
  const { weeklyGoal, weekStartsOn } = useSettings.getState();
  const helpers = await helperWorkoutIds();
  return {
    timestamps: counted.map((r) => r.createdAt),
    workouts: counted.filter((r) => !helpers.has(r.workoutId)).map((r) => r.createdAt),
    weeklyGoal,
    weekStartsOn,
    last,
  };
}

/** The monster of any day, with today's swap respected, and whether anybody is expected at all. */
async function whoIsWaiting() {
  const today = (await getDaily()).plan;
  const prefs = await prefsAhead();
  const planFor = (at: Date) => (localDateKey(at) === today.date ? today : planDay(at, prefs));
  return {
    isOff: (at: Date): boolean => {
      const plan = planFor(at);
      // Whoever asked for a fight on a day off is expected after all.
      return !!plan.off && !isExtra(plan);
    },
    waiting: (at: Date): Waiting | null => {
      const plan = planFor(at);
      const seed = WORKOUT_SEEDS.find((w) => w.id === plan.workoutId);
      if (!seed) return null;
      const structure = withSwaps(seed.structure, limitSwaps(seed.structure, prefs.limits, prefs.equipment));
      return { theme: plan.theme.title, name: seed.name, taunt: monsterCard(seed.id).taunt, dare: dareFor(plan.date, { ...seed, structure }).text };
    },
  };
}

let pending: Promise<void> | null = null;
let again = false;

/**
 * Brings the widget and the training reminders up to date. Cheap enough to call after
 * anything that changes results or settings; overlapping calls collapse into one rerun.
 */
export function refreshGlances(): Promise<void> {
  if (pending) {
    again = true;
    return pending;
  }
  pending = (async () => {
    do {
      again = false;
      try {
        const input = await loadGlanceInput();
        updateWeekWidget(weekWidgetTimeline(input));
        const { reminders, reminderHour } = useSettings.getState();
        await scheduleReminders(reminders ? planReminders({ ...input, hour: reminderHour, ...(await whoIsWaiting()) }) : []);
      } catch (error) {
        console.warn('[rematch] glance refresh failed', error);
      }
    } while (again);
  })().finally(() => {
    pending = null;
  });
  return pending;
}
