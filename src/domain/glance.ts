/**
 * What REMATCH shows outside the app: the home/lock screen widget and the training
 * reminders. Pure functions over result timestamps, so a widget timeline can be
 * computed ahead (the week rolls over, "today" becomes "yesterday") without the app.
 */
import { relativeDay } from './utils';
import { dayStreak, startOfDay, startOfWeek, weeklyCounts, weeklyGoalStreak } from './stats';

/** When a reminder can come: before work, at lunch, after work, in the evening. */
export const REMINDER_HOURS = [7, 12, 17, 19] as const;
export const hourLabel = (h: number) => new Date(2000, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

export interface LastRace {
  name: string;
  score: string;
  isPb: boolean;
  at: number;
  color: string;
}

export interface GlanceInput {
  /** When each counted result was recorded. */
  timestamps: number[];
  /** The ones that count towards the weekly goal: everything but warm-ups and cool-downs. All of them if left out. */
  workouts?: number[];
  weeklyGoal: number;
  weekStartsOn: number;
  last: LastRace | null;
}

/** Widget props. Plain values only: they cross into the widget's own JS runtime. */
export interface WeekWidgetProps {
  count: number;
  goal: number;
  weekStreak: number;
  dayStreak: number;
  trainedToday: boolean;
  lastName: string;
  lastScore: string;
  lastWhen: string;
  lastPb: boolean;
  lastColor: string;
}

function addDays(ts: number, days: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function weekWidgetProps(input: GlanceInput, now = Date.now()): WeekWidgetProps {
  const past = input.timestamps.filter((t) => t <= now);
  const workouts = (input.workouts ?? input.timestamps).filter((t) => t <= now);
  const today = startOfDay(now);
  return {
    count: weeklyCounts(workouts, 1, now, input.weekStartsOn)[0]?.count ?? 0,
    goal: Math.max(1, input.weeklyGoal),
    weekStreak: weeklyGoalStreak(workouts, input.weeklyGoal, now, input.weekStartsOn),
    dayStreak: dayStreak(past, now),
    trainedToday: past.some((t) => t >= today),
    lastName: input.last?.name ?? '',
    lastScore: input.last?.score ?? '',
    lastWhen: input.last ? relativeDay(input.last.at, now) : '',
    lastPb: input.last?.isPb ?? false,
    lastColor: input.last?.color ?? '#D6F45B',
  };
}

/** Now, then every midnight for `days` days: enough for the widget to stay right for a week untouched. */
export function weekWidgetTimeline(input: GlanceInput, now = Date.now(), days = 7): { date: Date; props: WeekWidgetProps }[] {
  const entries = [{ date: new Date(now), props: weekWidgetProps(input, now) }];
  let midnight = startOfDay(now);
  for (let i = 0; i < days; i++) {
    midnight = addDays(midnight, 1);
    entries.push({ date: new Date(midnight), props: weekWidgetProps(input, midnight) });
  }
  return entries;
}

/** Who is waiting on a given day, for the reminder to quote. */
export interface Waiting {
  theme: string;
  name: string;
  taunt: string;
  /** The dare that goes with it. */
  dare?: string;
}

export interface PlannedReminder {
  at: number;
  title: string;
  body: string;
}

/**
 * Upcoming training reminders at `hour` o'clock: skips today once trained, days off, and any
 * day in a week whose goal is already met. Rescheduled whenever results change.
 */
export function planReminders(input: GlanceInput & { hour: number; waiting?: (at: Date) => Waiting | null; isOff?: (at: Date) => boolean }, now = Date.now(), max = 3): PlannedReminder[] {
  const out: PlannedReminder[] = [];
  const goal = Math.max(1, input.weeklyGoal);
  const today = startOfDay(now);
  const trainedToday = input.timestamps.some((t) => t >= today && t <= now);
  const currentWeek = startOfWeek(now, input.weekStartsOn);
  for (let d = 0; d < 7 && out.length < max; d++) {
    const day = new Date(addDays(today, d));
    day.setHours(input.hour, 0, 0, 0);
    const at = day.getTime();
    if (at <= now || (d === 0 && trainedToday) || input.isOff?.(day)) continue;
    const week = startOfWeek(at, input.weekStartsOn);
    const count = (input.workouts ?? input.timestamps).filter((t) => t <= now && startOfWeek(t, input.weekStartsOn) === week).length;
    if (count >= goal) continue;
    const left = week !== currentWeek ? 'new week, new monsters' : goal - count === 1 ? 'one to go this week' : `${goal - count} to go this week`;
    const who = input.waiting?.(day);
    out.push(
      who
        ? { at, title: `${who.theme}: ${left}`, body: `${who.name} says: "${who.taunt}"${who.dare ? ` The dare: ${who.dare}` : ''}` }
        : { at, title: left.charAt(0).toUpperCase() + left.slice(1), body: `${week !== currentWeek ? 0 : count} of ${goal} done.` },
    );
  }
  return out;
}
