import { hasMedals } from './medals';
import { dayLabel, formatMinutes, relativeDay } from './utils';

/** What History can be narrowed to. Monsters come first: the warm-ups around them are most of the list. */
export const HISTORY_FILTERS = ['monsters', 'bests', 'helpers', 'all'] as const;
export type HistoryFilter = (typeof HISTORY_FILTERS)[number];
export const HISTORY_FILTER_LABEL: Record<HistoryFilter, string> = { monsters: 'Monsters', bests: 'Personal bests', helpers: 'Helpers', all: 'Everything' };

interface Entry {
  result: { createdAt: number; completionMs: number };
  workout: { kind: string } | null;
  isPb: boolean;
}

export interface HistoryMonth<T> {
  key: string;
  title: string;
  line: string;
  data: T[];
}

const isHelper = (e: Entry) => e.workout?.kind === 'warmup' || e.workout?.kind === 'cooldown';

export function filterHistory<T extends Entry>(entries: T[], filter: HistoryFilter): T[] {
  if (filter === 'all') return entries;
  if (filter === 'bests') return entries.filter((e) => e.isPb && hasMedals(e.workout?.kind));
  return entries.filter((e) => isHelper(e) === (filter === 'helpers'));
}

/** "Today", "Yesterday", then the date: the month above it already names the year. */
export function dayInMonth(ts: number, now = Date.now()): string {
  const near = relativeDay(ts, now);
  return near === 'Today' || near === 'Yesterday' ? near : dayLabel(ts);
}

/** Entries, newest first, under the month they belong to, each month with what it adds up to. */
export function byMonth<T extends Entry>(entries: T[]): HistoryMonth<T>[] {
  const months: HistoryMonth<T>[] = [];
  for (const entry of entries) {
    const at = new Date(entry.result.createdAt);
    const key = `${at.getFullYear()}-${at.getMonth() + 1}`;
    const current = months[months.length - 1];
    if (current?.key === key) current.data.push(entry);
    else months.push({ key, title: at.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }), line: '', data: [entry] });
  }
  for (const m of months) m.line = `${m.data.length} ${m.data.length === 1 ? 'session' : 'sessions'} · ${formatMinutes(m.data.reduce((sum, e) => sum + e.result.completionMs, 0))}`;
  return months;
}
