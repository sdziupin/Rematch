import { battleStyle, type BattleStyle } from './battle';
import { hasMedals } from './medals';
import { compareScores, isBetterScore, isPbEligible } from './rematch';
import { isSession, startOfDay } from './stats';
import type { ScoreLike, ScoreType } from './types';

/** A calendar month or a whole year, looked back on. */
export interface Period {
  /** "2026" or "2026-12". */
  key: string;
  unit: 'month' | 'year';
  from: number;
  /** The first moment that is not part of it any more. */
  to: number;
  title: string;
}

const month = (year: number, index: number): Period => {
  const from = new Date(year, index, 1);
  return {
    key: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}`,
    unit: 'month',
    from: from.getTime(),
    to: new Date(year, index + 1, 1).getTime(),
    title: from.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  };
};
const year = (y: number): Period => ({ key: String(y), unit: 'year', from: new Date(y, 0, 1).getTime(), to: new Date(y + 1, 0, 1).getTime(), title: String(y) });

export const monthOf = (ts: number): Period => month(new Date(ts).getFullYear(), new Date(ts).getMonth());
export const yearOf = (ts: number): Period => year(new Date(ts).getFullYear());

export function periodOf(key: string | undefined): Period | null {
  const m = /^(\d{4})(?:-(\d{2}))?$/.exec(key ?? '');
  if (!m) return null;
  if (!m[2]) return year(Number(m[1]));
  const index = Number(m[2]) - 1;
  return index >= 0 && index < 12 ? month(Number(m[1]), index) : null;
}

/** The period next to this one: -1 the one before, 1 the one after. */
export function neighbour(p: Period, by: -1 | 1): Period {
  const d = new Date(p.from);
  return p.unit === 'year' ? year(d.getFullYear() + by) : month(d.getFullYear(), d.getMonth() + by);
}

/** What is worth looking back on today: the year around New Year, a month in the days after it ended. */
export function recapInSeason(now: number): Period | null {
  const d = new Date(now);
  if (d.getMonth() === 11 && d.getDate() >= 26) return yearOf(now);
  if (d.getMonth() === 0 && d.getDate() <= 7) return neighbour(yearOf(now), -1);
  return d.getDate() <= 3 ? neighbour(monthOf(now), -1) : null;
}

interface Entry {
  result: Omit<ScoreLike, 'scoreType'> & { scoreType: string | null; createdAt: number; totalReps: number | null; workoutId: string; workoutVersionId: string; workoutVariantId: string; scalingCategory: string };
  workout: { name: string; kind: string; identityColor: string } | null;
}

export interface Downed {
  workoutId: string;
  name: string;
  color: string;
  style: BattleStyle;
  /** Times beaten in the period. */
  wins: number;
}

export interface Recap {
  sessions: number;
  days: number;
  activeMs: number;
  reps: number;
  /** Every monster beaten, each once, the latest first. */
  downed: Downed[];
  /** How many of them had never been beaten before. */
  fresh: number;
  /** Times an earlier score was beaten. */
  records: number;
  /** Who was fought most, once it is more than a coincidence. */
  favourite: { workoutId: string; name: string; color: string; times: number } | null;
  /** The biggest step forward at one monster: from the best before the period, or else from the first attempt in it. */
  leap: { workoutId: string; name: string; color: string; ms: number; reps: number } | null;
  /** The day with the most time on the clock. */
  busiest: { day: number; activeMs: number } | null;
}

/** What a stretch of training adds up to. `entries` is everything there is, in any order: what is new depends on what came before. */
export function recapOf(entries: readonly Entry[], { from, to }: Pick<Period, 'from' | 'to'>): Recap {
  const all = entries.filter((e) => e.result.createdAt < to).sort((a, b) => a.result.createdAt - b.result.createdAt);
  const recap: Recap = { sessions: 0, days: 0, activeMs: 0, reps: 0, downed: [], fresh: 0, records: 0, favourite: null, leap: null, busiest: null };
  const beatenBefore = new Set<string>();
  const downed = new Map<string, Downed>();
  const visits = new Map<string, NonNullable<Recap['favourite']>>();
  const days = new Map<number, number>();
  const best = new Map<string, ScoreLike>();
  /** Where each race stood when the period began, or with the first attempt in it. */
  const start = new Map<string, ScoreLike>();
  let leap = 0;

  for (const { result, workout } of all) {
    const r = { ...result, scoreType: (result.scoreType ?? 'time') as ScoreType };
    const inside = r.createdAt >= from;
    const who = { workoutId: r.workoutId, name: workout?.name ?? 'A monster', color: workout?.identityColor ?? '#8A8A93' };
    const helper = workout?.kind === 'warmup' || workout?.kind === 'cooldown';

    if (inside && isSession(r)) {
      recap.sessions += 1;
      recap.activeMs += r.completionMs;
      recap.reps += r.totalReps ?? 0;
      const day = startOfDay(r.createdAt);
      days.set(day, (days.get(day) ?? 0) + r.completionMs);
      if (!helper) visits.set(r.workoutId, { ...who, times: (visits.get(r.workoutId)?.times ?? 0) + 1 });
    }

    if (!helper && r.isComplete && !r.isAbandoned) {
      if (inside) {
        if (!beatenBefore.has(r.workoutId)) recap.fresh += 1;
        const wins = (downed.get(r.workoutId)?.wins ?? 0) + 1;
        // Taken out and put back, so the order is that of the latest win.
        downed.delete(r.workoutId);
        downed.set(r.workoutId, { ...who, style: battleStyle(workout?.kind), wins });
      }
      beatenBefore.add(r.workoutId);
    }

    if (!hasMedals(workout?.kind) || !isPbEligible(r)) continue;
    const key = [r.workoutId, r.workoutVersionId, r.workoutVariantId, r.scalingCategory].join('|');
    const standing = best.get(key);
    if (inside && !start.has(key)) start.set(key, standing ?? r);
    if (!isBetterScore(r, standing)) continue;
    best.set(key, r);
    if (!inside || !standing) continue;
    recap.records += 1;
    const base = start.get(key)!;
    const ms = r.scoreType === 'reps' ? 0 : base.completionMs - r.completionMs;
    const reps = r.scoreType === 'reps' ? compareScores(r, base) : 0;
    // Seconds and reps cannot be compared, how much better it got can.
    const step = r.scoreType === 'reps' ? reps / Math.max(1, base.scoreReps ?? 1) : ms / Math.max(1, base.completionMs);
    if (step > leap) {
      leap = step;
      recap.leap = { ...who, ms, reps };
    }
  }

  recap.days = days.size;
  recap.downed = [...downed.values()].reverse();
  const most = [...visits.values()].reverse().sort((a, b) => b.times - a.times)[0];
  if (most && most.times > 1) recap.favourite = most;
  const [busy] = [...days].sort((a, b) => b[1] - a[1]);
  if (busy) recap.busiest = { day: busy[0], activeMs: busy[1] };
  return recap;
}

/** What the season asks to look back on, once there is somebody to look back at. */
export function seasonRecap(entries: readonly Entry[], now: number): { period: Period; recap: Recap } | null {
  const period = recapInSeason(now);
  const recap = period && recapOf(entries, period);
  return period && recap?.downed.length ? { period, recap } : null;
}

/** How a pile of `n` stands, the bottom row first: 4 is 3 + 1, 7 is 4 + 3. No row is wider than the one under it. */
export function pileRows(n: number): number[] {
  if (n <= 0) return [];
  let wide = 1;
  while ((wide * (wide + 1)) / 2 < n) wide += 1;
  const rows: number[] = [];
  for (let left = n, row = wide; left > 0; row -= 1) {
    rows.push(Math.min(row, left));
    left -= row;
  }
  return rows;
}

/** How far a row lies above the one under it, how far apart its monsters are, and how tall a lying one is: all in parts of its size. */
const ROW = 0.37;
const APART = 0.63;
const BODY = 0.56;

export interface Pile {
  /** The box every monster is drawn in. */
  size: number;
  /** Where the middle of its floor goes. The top row comes first: whoever lies lower is closer, and covers the feet of those above. */
  places: { x: number; y: number; tilt: number }[];
  /** Where somebody can stand on it. */
  top: number;
}

/** A pile of `count` monsters, as big as the room allows. A little untidy, and the same every time. */
export function pileIn(count: number, room: { left: number; right: number; floor: number; tall: number }): Pile {
  const rows = pileRows(count);
  if (!rows.length) return { size: 0, places: [], top: room.floor };
  const size = Math.min(150, room.tall / ((rows.length - 1) * ROW + BODY), (room.right - room.left) / ((rows[0] - 1) * APART + 1.08));
  const middle = (room.left + room.right) / 2;
  const places: Pile['places'] = [];
  for (let r = rows.length - 1; r >= 0; r--) {
    for (let i = 0; i < rows[r]; i++) {
      const seed = Math.sin((r * 31 + i * 17 + 5) * 12.9898) * 43758.5453;
      const noise = seed - Math.floor(seed) - 0.5;
      places.push({ x: middle + (i - (rows[r] - 1) / 2) * size * APART + noise * size * 0.08, y: room.floor - r * size * ROW + noise * size * 0.05, tilt: noise * 12 });
    }
  }
  return { size, places, top: room.floor - (rows.length - 1) * size * ROW - size * 0.36 };
}
