import type { Difficulty, PartialKey } from '../domain/types';
import { isNeckFriendly } from '../domain/neck';
import { minutesRange } from '../engine/workoutEngine';
import { PARTIAL_FRACTIONS, WORKOUT_SEEDS, scaleStructure } from './seed';
import type { EquipmentId, WorkoutSeed } from './types';

/**
 * One workout for every day, forever. Each weekday has a theme with its own small cast, and the
 * weeks rotate through it, so a monster comes back about seven weeks later for its rematch. The plan
 * is a pure function of the date and the athlete's settings: nothing to download, nothing to run out.
 */
export type ThemeKey = 'slow' | 'strong' | 'turbo' | 'tall' | 'fight' | 'flex' | 'boss' | 'holiday';

export interface DayTheme {
  key: ThemeKey;
  title: string;
  /** One short line under the title. */
  line: string;
}

interface ThemeSpec extends DayTheme {
  /** Rotation order. Easy on the neck, at most a mat and a band. */
  pool: string[];
  /** Steps in when the athlete's equipment leaves too few of the pool. */
  spare: string[];
  /** Joins the rotation when the neck-friendly setting is off. */
  wild: string[];
  warmup?: string[];
  cooldown?: string[];
}

/** By weekday, Sunday first, so `getDay()` is the index. Hard days for the same muscles never touch. */
const THEMES: readonly ThemeSpec[] = [
  { key: 'slow', title: 'Slow Sunday', line: 'Stretch, breathe, win nothing.', pool: ['lava-lamp', 'sloth', 'bonsai', 'teapot', 'puddle', 'pillow'], spare: [], wild: [] },
  {
    key: 'strong', title: 'Strong Monday', line: 'Slow, heavy, weirdly satisfying.',
    pool: ['snooze', 'inbox', 'keel', 'piano', 'mammoth', 'gargoyle', 'couch'], spare: ['dune'], wild: ['basalt', 'rust', 'mesa', 'titan', 'pebble', 'obsidian', 'bastion'],
    warmup: ['plumb', 'toaster'], cooldown: ['bathtub'],
  },
  {
    key: 'turbo', title: 'Turbo Tuesday', line: 'Heart up, feet quiet.',
    pool: ['parcel', 'turbo', 'squirrel', 'popcorn', 'traffic', 'buzz', 'elevator'], spare: [], wild: ['current', 'fuse', 'squall', 'riptide', 'surge', 'drift', 'scorch', 'inferno'],
    warmup: ['toaster'], cooldown: ['still'],
  },
  {
    key: 'tall', title: 'Tall Wednesday', line: 'Back, shoulders, posture. Somebody is drawing you.',
    pool: ['umbrella', 'shrimp', 'meerkat', 'mast', 'cobra', 'turtle', 'beacon'], spare: ['mirage', 'zephyr', 'shoal'], wild: ['undertow', 'aurora', 'stratus', 'horizon', 'crag'],
    warmup: ['plumb', 'toaster'], cooldown: ['swivel'],
  },
  {
    key: 'fight', title: 'Fight Thursday', line: 'Kicks, balance, dramatic poses.',
    pool: ['ninja', 'raccoon', 'goose', 'knight', 'bouncer', 'kangaroo', 'crane'], spare: [], wild: ['dojo', 'spar', 'ronin', 'tiger', 'katana', 'shogun'],
    warmup: ['bow-in', 'toaster'], cooldown: ['bow-out', 'bathtub'],
  },
  {
    key: 'flex', title: 'Flex Friday', line: 'Arms and core. Sleeves optional.',
    pool: ['noodle', 'burger', 'lobster', 'accordion', 'joker', 'shaker', 'peacock'], spare: ['reef'], wild: ['cairn', 'flare', 'frost', 'eclipse', 'crucible', 'cinder', 'trench'],
    warmup: ['plumb', 'toaster'], cooldown: ['swivel'],
  },
  {
    key: 'boss', title: 'Boss Saturday', line: 'The big one. Bring water.',
    pool: ['manager', 'kraken', 'cerberus', 'ufo', 'wizard', 'jackpot', 'hydra'], spare: ['abyss', 'dune'], wild: ['ledge', 'vortex', 'hundred', 'tempest', 'cyclone', 'gale', 'avalanche', 'sandbar', 'apex', 'kaiju', 'pinnacle'],
    warmup: ['plumb', 'toaster'], cooldown: ['still'],
  },
];

interface SpecialDay {
  title: string;
  line: string;
  workout: string;
}

/** Days that bring their own monster. Keys are MM-DD. */
const HOLIDAYS: Record<string, SpecialDay> = {
  '01-01': { title: "New Year's Day", line: 'Day one. Nobody sets records today.', workout: 'hatchling' },
  '02-14': { title: "Valentine's Day", line: 'Fourteen of everything. With love.', workout: 'cupid' },
  '03-14': { title: 'Pi Day', line: 'Three, one, four, and so on, forever. We stop after three laps.', workout: 'pie' },
  '04-01': { title: "April Fools' Day", line: 'Pick a card, any card.', workout: 'joker' },
  '10-31': { title: 'Halloween', line: 'Something is knocking. It has a candle in it.', workout: 'pumpkin' },
  '12-24': { title: 'Christmas Eve', line: 'Earn the biscuits before they earn you.', workout: 'gingerbread' },
  '12-25': { title: 'Christmas Day', line: 'Twelve minutes, then back to the biscuits.', workout: 'gingerbread' },
  '12-31': { title: "New Year's Eve", line: 'Ten, nine, eight. You know the rest.', workout: 'midnight' },
};

const FRIDAY_13: SpecialDay = { title: 'Friday the 13th', line: 'Nothing bad will happen. Thirteen times.', workout: 'mirror' };

/** The occasion on this local date, if it has one. */
export function specialDay(date: Date): SpecialDay | null {
  if (date.getDay() === 5 && date.getDate() === 13) return FRIDAY_13;
  return HOLIDAYS[localDateKey(date).slice(5)] ?? null;
}

export interface DailyPrefs {
  level: Difficulty;
  /** Minutes the athlete usually has for the workout itself. */
  minutes: number;
  equipment: readonly EquipmentId[];
  /** Only movements that are easy on the neck. */
  neck: boolean;
  /** From how the last sessions felt: 1 they were too easy, -1 too hard. */
  push?: -1 | 0 | 1;
  /** When something last hurt. That day and the next three are slow flows only. */
  painAt?: number | null;
}

export interface DailyPlan {
  /** Local date, YYYY-MM-DD. */
  date: string;
  theme: DayTheme;
  workoutId: string;
  partialKey: PartialKey;
  /** Everything that fits the day, the pick first. Swapping walks down this list. */
  options: string[];
  warmupId?: string;
  cooldownId?: string;
}

const SEEDS = new Map(WORKOUT_SEEDS.map((w) => [w.id, w]));
const RANK: Record<string, number> = { beginner: 1, intermediate: 2, advanced: 3, elite: 4 };
/** The first week of the rotation starts on this Monday. */
const FIRST_MONDAY = Date.UTC(2026, 11, 28) / 86_400_000;

/** The device's local date as YYYY-MM-DD. */
export function localDateKey(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Days since the rotation began, counted on the calendar so time zones and clock changes do not matter. */
const dayIndex = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000 - FIRST_MONDAY;

/** Whole days, so a plan never changes at the hour something started to hurt. */
function isSore(date: Date, painAt: number | null | undefined): boolean {
  if (painAt == null) return false;
  const since = dayIndex(date) - dayIndex(new Date(painAt));
  return since >= 0 && since <= 3;
}

const owns = (w: WorkoutSeed, equipment: readonly EquipmentId[]) => w.equipment.every((e) => e === 'bodyweight' || e === 'mat' || equipment.includes(e));

function usable(slugs: readonly string[], prefs: DailyPrefs): string[] {
  const level = (RANK[prefs.level] ?? 2) + (prefs.push === 1 ? 1 : 0);
  return slugs.filter((slug) => {
    const w = SEEDS.get(`w-${slug}`);
    if (!w || !owns(w, prefs.equipment)) return false;
    if (prefs.neck && !isNeckFriendly(w.structure)) return false;
    return (w.kind ?? 'benchmark') !== 'benchmark' || RANK[w.difficulty] <= level + 1;
  });
}

/** a1, b1, a2, b2, … and whatever is left of the longer one. */
const zip = (a: string[], b: string[]) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]]).flat().filter(Boolean);

const middle = (w: WorkoutSeed, fraction: number) => {
  const { min, max } = minutesRange(scaleStructure(w.structure, fraction));
  return (min + max) / 2;
};

/** The biggest size that fits the athlete's time, one smaller when the workout is above their level or things felt too hard. */
export function dailySize(workoutId: string, prefs: DailyPrefs): PartialKey {
  const w = SEEDS.get(workoutId);
  if (!w || (w.kind ?? 'benchmark') !== 'benchmark') return 'full';
  const sizes = PARTIAL_FRACTIONS.slice(0, 3);
  const limit = prefs.minutes + (prefs.push === 1 ? 6 : 3);
  const fits = sizes.findIndex((s) => middle(w, s.fraction) <= limit);
  const step = (fits < 0 ? 2 : fits) + (RANK[w.difficulty] > (RANK[prefs.level] ?? 2) ? 1 : 0) + (prefs.push === -1 ? 1 : 0);
  return sizes[Math.min(2, step)].key;
}

export function planDay(date: Date, prefs: DailyPrefs): DailyPlan {
  const key = localDateKey(date);
  const spec = THEMES[date.getDay()];
  const sore = isSore(date, prefs.painAt);
  const holiday = sore ? null : specialDay(date);
  const soft = sore && spec.key !== 'slow';
  const level = RANK[prefs.level] ?? 2;

  let pool = usable(soft ? THEMES[0].pool : spec.pool, prefs);
  if (!prefs.neck && !soft) {
    const wild = usable(spec.wild, prefs).filter((s) => RANK[SEEDS.get(`w-${s}`)!.difficulty] >= level - 1);
    pool = level > 2 ? zip(wild, pool) : zip(pool, wild);
  }
  if (pool.length < 3) pool = [...pool, ...usable(spec.spare, prefs)];
  // Soft days come in a row, so they rotate by the day; everything else by the week.
  const turn = soft ? dayIndex(date) : Math.floor(dayIndex(date) / 7);
  const start = ((turn % pool.length) + pool.length) % pool.length;
  let options = [...pool.slice(start), ...pool.slice(0, start)];
  if (holiday) options = [holiday.workout, ...options.filter((s) => s !== holiday.workout)];

  const ids = options.map((s) => `w-${s}`);
  const first = (slugs?: string[]) => {
    const slug = usable(slugs ?? [], prefs)[0];
    return slug ? `w-${slug}` : undefined;
  };
  const warm = soft || spec.key === 'slow' ? {} : { warmupId: first(spec.warmup), cooldownId: first(spec.cooldown) };
  // A holiday can land on a Sunday, which has no warm-up of its own.
  const party = holiday && spec.key === 'slow' ? { warmupId: 'w-toaster', cooldownId: 'w-still' } : {};
  return {
    date: key,
    theme: holiday
      ? { key: 'holiday', title: holiday.title, line: holiday.line }
      : { key: spec.key, title: spec.title, line: soft ? 'Something hurt lately, so today is a soft one.' : spec.line },
    workoutId: ids[0],
    partialKey: dailySize(ids[0], prefs),
    options: ids,
    ...warm,
    ...party,
  };
}

/** The warm-up and cool-down that go with a workout: the ones of its day, needing nothing the workout does not. */
export function helpersFor(workoutId: string): { warmupId: string; cooldownId: string } | null {
  const w = SEEDS.get(workoutId);
  if ((w?.kind ?? 'benchmark') !== 'benchmark') return null;
  const slug = workoutId.replace(/^w-/, '');
  const spec = THEMES.find((t) => [t.pool, t.spare, t.wild].some((list) => list.includes(slug)));
  const pick = (slugs: string[], fallback: string) => {
    const fits = slugs.find((s) => owns(SEEDS.get(`w-${s}`)!, w?.equipment ?? []));
    return `w-${fits ?? fallback}`;
  };
  return { warmupId: pick(spec?.warmup ?? [], 'toaster'), cooldownId: pick(spec?.cooldown ?? [], 'bathtub') };
}

/** The theme a workout stood for on that date: it was one of the day's own monsters. */
export function themeOn(date: Date, workoutId: string): ThemeKey | null {
  const spec = THEMES[date.getDay()];
  const slug = workoutId.replace(/^w-/, '');
  if (specialDay(date)?.workout === slug) return spec.key;
  return [spec.pool, spec.spare, spec.wild].some((list) => list.includes(slug)) ? spec.key : null;
}

/** The seven local dates of the week that contains `d`. `weekStartsOn`: 0 Sunday, 1 Monday. */
export function weekDates(d: Date, weekStartsOn = 1): Date[] {
  const back = (d.getDay() - weekStartsOn + 7) % 7;
  return Array.from({ length: 7 }, (_, i) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - back + i, 12));
}

export type StageKey = 'warmup' | 'workout' | 'cooldown';
export interface SessionStage {
  key: StageKey;
  workoutId: string;
  done: boolean;
}

/** The day as an ordered session. `doneIds` are the workouts finished that day, in any size. */
export function sessionStages(day: Pick<DailyPlan, 'workoutId' | 'warmupId' | 'cooldownId'>, doneIds: ReadonlySet<string>): SessionStage[] {
  const stages: SessionStage[] = [];
  if (day.warmupId) stages.push({ key: 'warmup', workoutId: day.warmupId, done: doneIds.has(day.warmupId) });
  stages.push({ key: 'workout', workoutId: day.workoutId, done: doneIds.has(day.workoutId) });
  if (day.cooldownId) stages.push({ key: 'cooldown', workoutId: day.cooldownId, done: doneIds.has(day.cooldownId) });
  return stages;
}

/**
 * What to do next. A skipped warm-up isn't offered again once the workout is done, an early
 * cool-down doesn't end the day, and a finished session has no next stage.
 */
export function nextStage(stages: SessionStage[]): SessionStage | null {
  const beaten = stages.some((s) => s.key === 'workout' && s.done);
  return stages.find((s) => !s.done && (s.key === 'cooldown') === beaten) ?? null;
}
