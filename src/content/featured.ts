/**
 * Workouts featured on Today for one local calendar day. A featured day replaces the
 * rotating pick, pairs its own warm-up and cool-down, and offers an easier version first.
 */
export interface FeaturedDay {
  /** Local date, YYYY-MM-DD. */
  date: string;
  workoutId: string;
  warmupId?: string;
  cooldownId?: string;
  /** Shown first under "Also a good fit", for a rough day. */
  easierId?: string;
  /** One short line shown on the Today card. */
  note: string;
}

const KEEL_DAY = { workoutId: 'w-keel', warmupId: 'w-plumb', cooldownId: 'w-still', easierId: 'w-keel-lite' };
const MAST_DAY = { workoutId: 'w-mast', warmupId: 'w-plumb', cooldownId: 'w-swivel', easierId: 'w-mast-lite' };
const BEACON_DAY = { workoutId: 'w-beacon', warmupId: 'w-plumb', cooldownId: 'w-swivel' };

/**
 * Weekdays of the neck-friendly block. KEEL (whole body), MAST (back of the body) and BEACON
 * (posture, light) alternate, so no muscle group works hard two days running.
 */
export const FEATURED_DAYS: FeaturedDay[] = [
  { date: '2026-12-22', ...KEEL_DAY, note: 'Neck-safe strength for the whole body.' },
  { date: '2026-12-23', ...MAST_DAY, note: 'Glutes, hamstrings and upper back. Yesterday’s muscles recover.' },
  { date: '2026-12-24', ...BEACON_DAY, note: 'A light day: upper back and posture.' },
  { date: '2026-12-25', ...KEEL_DAY, note: 'KEEL again. Race your splits from the last one.' },
  { date: '2026-12-28', ...MAST_DAY, note: 'Glutes, hamstrings and upper back.' },
  { date: '2026-12-29', ...BEACON_DAY, note: 'A light day: upper back and posture.' },
  { date: '2026-12-30', ...KEEL_DAY, note: 'Neck-safe strength for the whole body.' },
  { date: '2026-12-31', ...BEACON_DAY, note: 'A light one to close the year.' },
  { date: '2027-01-01', ...MAST_DAY, note: 'Glutes, hamstrings and upper back.' },
];

/** The device's local date as YYYY-MM-DD. */
export function localDateKey(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function featuredFor(d: Date = new Date(), days: FeaturedDay[] = FEATURED_DAYS): FeaturedDay | null {
  const key = localDateKey(d);
  return days.find((f) => f.date === key) ?? null;
}

export type StageKey = 'warmup' | 'workout' | 'cooldown';
export interface SessionStage {
  key: StageKey;
  workoutId: string;
  done: boolean;
}

/**
 * A featured day as an ordered session. `doneIds` are the workouts finished that day;
 * the easier version counts as the workout.
 */
export function sessionStages(day: FeaturedDay, doneIds: ReadonlySet<string>): SessionStage[] {
  const stages: SessionStage[] = [];
  if (day.warmupId) stages.push({ key: 'warmup', workoutId: day.warmupId, done: doneIds.has(day.warmupId) });
  stages.push({ key: 'workout', workoutId: day.workoutId, done: doneIds.has(day.workoutId) || (!!day.easierId && doneIds.has(day.easierId)) });
  if (day.cooldownId) stages.push({ key: 'cooldown', workoutId: day.cooldownId, done: doneIds.has(day.cooldownId) });
  return stages;
}

/**
 * What to do next. A skipped warm-up isn't offered again once the workout is done,
 * and a finished session has no next stage.
 */
export function nextStage(stages: SessionStage[]): SessionStage | null {
  const lastDone = stages.reduce((at, s, i) => (s.done ? i : at), -1);
  return stages.slice(lastDone + 1).find((s) => !s.done) ?? null;
}
