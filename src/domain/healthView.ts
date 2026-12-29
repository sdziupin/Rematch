/**
 * What the health store told us, made ready to show: which day is today, what the week adds
 * up to, and how the numbers read. Pure, so it runs in tests; reading is services/healthService.
 */
import type { HealthDay, HealthVitals, HealthWorkoutKind, HealthWorkoutSample } from '../../modules/rematch-health';
import { DAY_NAMES } from './athlete';
import { startOfDay, startOfWeek } from './stats';
import { formatMinutes, relativeDay } from './utils';

const DAY = 86_400_000;

export const WORKOUT_KIND_LABELS: Record<HealthWorkoutKind, string> = {
  strength: 'Strength',
  hiit: 'HIIT',
  cardio: 'Cardio',
  run: 'Run',
  walk: 'Walk',
  ride: 'Ride',
  swim: 'Swim',
  combat: 'Combat',
  mobility: 'Mobility',
  sport: 'Sport',
  other: 'Workout',
};

/** The entry that covers the calendar day of `ts`. */
export function dayAt(days: readonly HealthDay[], ts: number): HealthDay | null {
  const start = startOfDay(ts);
  return days.find((d) => startOfDay(d.start) === start) ?? null;
}

export interface HealthBar {
  /** Local midnight. */
  start: number;
  /** Null when nothing was recorded that day. */
  value: number | null;
  isToday: boolean;
}

export interface HealthStrip {
  metric: 'activeKcal' | 'steps';
  /** Always seven, today last. */
  bars: HealthBar[];
}

/** The last seven days: active energy, or steps when no day has any energy. */
export function lastSevenDays(days: readonly HealthDay[], now: number): HealthStrip {
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(startOfDay(now));
    // Calendar days, not 24 hours: a day around a DST change is 23 or 25 hours long.
    d.setDate(d.getDate() - (6 - i));
    return { start: d.getTime(), day: dayAt(days, d.getTime()) };
  });
  const metric = week.some(({ day }) => (day?.activeKcal ?? 0) > 0) ? 'activeKcal' : 'steps';
  return { metric, bars: week.map(({ start, day }, i) => ({ start, value: day?.[metric] ?? null, isToday: i === 6 })) };
}

export interface HealthWeek {
  count: number;
  activeMs: number;
  kcal: number;
}

/** More than half of the shorter one happened during the other: one workout, recorded twice. */
function isSameWorkout(a: HealthWorkoutSample, b: HealthWorkoutSample): boolean {
  const shared = Math.min(a.end, b.end) - Math.max(a.start, b.start);
  return shared > Math.min(a.end - a.start, b.end - b.start) / 2;
}

/** Each workout once, though a watch or another app may have recorded it too. REMATCH's own record wins. */
function withoutDoubles(workouts: readonly HealthWorkoutSample[]): HealthWorkoutSample[] {
  const kept = workouts.filter((w) => w.own);
  for (const w of workouts) {
    if (!w.own && !kept.some((k) => isSameWorkout(k, w))) kept.push(w);
  }
  return kept;
}

/** This week's training, whoever recorded it. */
export function weekTotals(workouts: readonly HealthWorkoutSample[], now: number, weekStartsOn = 1): HealthWeek {
  const from = startOfWeek(now, weekStartsOn);
  const week = withoutDoubles(workouts).filter((w) => w.start >= from && w.start <= now);
  return {
    count: week.length,
    activeMs: week.reduce((sum, w) => sum + w.activeMs, 0),
    kcal: week.reduce((sum, w) => sum + (w.energyKcal ?? 0), 0),
  };
}

/** Workouts REMATCH did not save itself, newest first. */
export function otherWorkouts(workouts: readonly HealthWorkoutSample[]): HealthWorkoutSample[] {
  return workouts.filter((w) => !w.own).sort((a, b) => b.start - a.start);
}

/** A reading, unless it is older than `days` or nobody knows when it was taken. */
export function freshReading(value: number | null, at: number | null, now: number, days: number): number | null {
  return value !== null && at !== null && now - at <= days * DAY ? value : null;
}

export function hasHealthData(snapshot: { days: readonly HealthDay[]; vitals: HealthVitals | null; workouts: readonly unknown[] } | null): boolean {
  if (!snapshot) return false;
  const { days, vitals, workouts } = snapshot;
  return (
    workouts.length > 0 ||
    days.some((d) => d.steps !== null || d.activeKcal !== null || d.exerciseMin !== null) ||
    (vitals !== null && (vitals.bodyMassKg !== null || vitals.restingBpm !== null || vitals.sleepMin !== null))
  );
}

/** "8,412", whatever the phone's own habits are. */
export function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** "7 h 20 min". */
export function formatSleep(minutes: number): string {
  return formatMinutes(minutes * 60_000);
}

/** "Run · 42 min · 410 kcal"; energy only when there is some. */
export function workoutLine(w: Pick<HealthWorkoutSample, 'kind' | 'activeMs' | 'energyKcal'>): string {
  return [WORKOUT_KIND_LABELS[w.kind] ?? WORKOUT_KIND_LABELS.other, ...amounts(w.activeMs, w.energyKcal)].join(' · ');
}

/** "4 workouts · 2 h 10 min · 1,240 kcal". */
export function weekLine(week: HealthWeek): string {
  if (week.count === 0) return 'no workouts yet';
  return [`${week.count} workout${week.count === 1 ? '' : 's'}`, ...amounts(week.activeMs, week.kcal)].join(' · ');
}

const amounts = (activeMs: number, kcal: number | null): string[] => [formatMinutes(activeMs), ...(kcal && Math.round(kcal) > 0 ? [`${formatCount(kcal)} kcal`] : [])];

/** "Today", "Tue", and a date once the weekday alone would be ambiguous. */
export function shortDay(ts: number, now: number): string {
  const day = relativeDay(ts, now);
  return day === 'Yesterday' || day.endsWith('days ago') ? DAY_NAMES[new Date(ts).getDay()].slice(0, 3) : day;
}

/** "updated 5 min ago". */
export function updatedLabel(at: number, now: number): string {
  const min = Math.floor((now - at) / 60_000);
  if (min < 1) return 'updated just now';
  if (min < 60) return `updated ${min} min ago`;
  if (min < 24 * 60) return `updated ${Math.floor(min / 60)} h ago`;
  const day = relativeDay(at, now);
  return `updated ${day === 'Yesterday' ? 'yesterday' : day}`;
}
