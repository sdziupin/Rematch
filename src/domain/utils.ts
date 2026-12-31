import type { CompatibilityKey, ScoreType } from './types';

/** Text as it is searched: the case and the shape of a quote do not matter. */
export const searchable = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"');

export function makeCompatibilityKey(key: CompatibilityKey): string {
  return `${key.workoutId}|${key.workoutVersionId}|${key.workoutVariantId}|${key.scalingCategory}`;
}

export function areCompatible(a: CompatibilityKey, b: CompatibilityKey): boolean {
  return (
    a.workoutId === b.workoutId &&
    a.workoutVersionId === b.workoutVersionId &&
    a.workoutVariantId === b.workoutVariantId &&
    a.scalingCategory === b.scalingCategory
  );
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  if (hours > 0) return `${hours}:${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  return `${min}:${sec.toString().padStart(2, '0')}`;
}

/** "12 min" or "12–17 min". */
export function minutesLabel(min: number, max: number): string {
  return min >= max ? `${max} min` : `${min}–${max} min`;
}

/** Countdown display: rounds up so "0:00" only shows when time is really up. */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  if (totalSec < 60) return `${totalSec}`;
  return formatDuration(totalSec * 1000);
}

export function formatDelta(ms: number): string {
  const sign = ms < 0 ? '−' : '+';
  const abs = Math.abs(ms);
  // Close races need tenths: "+0 sec" would hide who is actually ahead.
  if (abs < 10_000) return `${sign}${(Math.floor(abs / 100) / 10).toFixed(1)} sec`;
  const sec = Math.floor(abs / 1000);
  if (sec < 60) return `${sign}${sec} sec`;
  const min = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${sign}${min}:${rem.toString().padStart(2, '0')}`;
}

/** The gap between two times that are both on the screen. From ten seconds on it is that of the clocks as they read, so that it adds up. */
export function formatGap(ms: number, againstMs: number): string {
  const gap = ms - againstMs;
  return formatDelta(Math.abs(gap) < 10_000 ? gap : (Math.floor(ms / 1000) - Math.floor(againstMs / 1000)) * 1000);
}

export function formatRepDelta(reps: number): string {
  const sign = reps > 0 ? '+' : reps < 0 ? '−' : '±';
  return `${sign}${Math.abs(reps)} rep${Math.abs(reps) === 1 ? '' : 's'}`;
}

/** "1 session", "12 sessions". */
export const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export function formatReps(reps: number): string {
  return plural(reps, 'rep');
}

/** AMRAP style score: "5 rounds + 7 reps". */
export function formatRoundsAndReps(rounds: number, extraReps: number): string {
  const r = `${rounds} round${rounds === 1 ? '' : 's'}`;
  return extraReps > 0 ? `${r} + ${extraReps}` : r;
}

/** Reps nobody counted are no score: what is left to show is how long it took. */
export function formatScore(result: { scoreType?: string | null; completionMs: number; scoreReps?: number | null }): string {
  if ((result.scoreType as ScoreType) === 'reps' && result.scoreReps) return formatReps(result.scoreReps);
  return formatDuration(result.completionMs);
}

export function formatMinutes(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function titleCase(value: string): string {
  return value.replace(/[_-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function relativeDay(ts: number, now = Date.now()): string {
  const day = 24 * 60 * 60 * 1000;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  // Round, not floor: a day around a DST change is 23 or 25 hours long.
  const diff = Math.round((startOfToday.getTime() - new Date(ts).setHours(0, 0, 0, 0)) / day);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return `${diff} days ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: diff > 300 ? 'numeric' : undefined });
}

const inWords = (ts: number, options: Intl.DateTimeFormatOptions) => new Date(ts).toLocaleDateString('en-US', options);

/** "Thu, Dec 18" */
export const dayLabel = (ts: number): string => inWords(ts, { weekday: 'short', month: 'short', day: 'numeric' });

/** "Dec 8 – 14", "Dec 29 – Jan 4": from the first day of a week to its last. */
export function weekLabel(weekStart: number): string {
  const end = new Date(weekStart);
  end.setDate(end.getDate() + 6);
  const sameMonth = end.getMonth() === new Date(weekStart).getMonth();
  return `${inWords(weekStart, { month: 'short', day: 'numeric' })} – ${sameMonth ? end.getDate() : inWords(end.getTime(), { month: 'short', day: 'numeric' })}`;
}

/** One movement's amounts across the rounds: "21, 15, 9", "10 down to 1", "2 up to 10 and back". */
export function climbText(amounts: readonly number[], unit = ''): string {
  const n = amounts.length;
  const [first, last] = [amounts[0], amounts[n - 1]];
  if (amounts.every((a) => a === first)) return `${first}${unit} every time`;
  const steady = (list: readonly number[]) => list.length > 1 && list.every((a, i) => i < 2 || a - list[i - 1] === list[1] - list[0]);
  if (n > 4 && steady(amounts)) return `${first}${unit} ${last < first ? 'down' : 'up'} to ${last}${unit}`;
  const top = Math.max(...amounts);
  const peak = amounts.indexOf(top);
  if (n > 4 && first === last && peak > 0 && steady(amounts.slice(0, peak + 1)) && steady(amounts.slice(amounts.lastIndexOf(top)))) return `${first}${unit} up to ${top}${unit} and back`;
  return amounts.map((a) => `${a}${unit}`).join(', ');
}
