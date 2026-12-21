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

export const FEATURED_DAYS: FeaturedDay[] = [
  {
    date: '2026-12-22',
    workoutId: 'w-keel',
    warmupId: 'w-plumb',
    cooldownId: 'w-still',
    easierId: 'w-keel-lite',
    note: 'PLUMB warm-up, KEEL, STILL cool-down: about 32 minutes of neck-safe strength. Rough morning? KEEL LITE is below.',
  },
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
