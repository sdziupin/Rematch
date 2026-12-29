import type { Difficulty, PartialKey } from '../domain/types';
import type { Athlete, Goal } from '../domain/athlete';
import { limitedShare } from '../domain/body';
import { isNeckFriendly } from '../domain/neck';
import { minutesRange } from '../engine/workoutEngine';
import { PARTIAL_FRACTIONS, WORKOUT_SEEDS, scaleStructure } from './seed';
import type { EquipmentId, WorkoutSeed } from './types';

/**
 * One workout for every day, forever. Each weekday has a theme with its own small cast, and the
 * weeks rotate through it, so a monster comes back about seven weeks later for its rematch. The plan
 * is a pure function of the date and the athlete's settings: nothing to download, nothing to run out.
 *
 * An athlete who named their training days gets a week of their own: the themes their goal needs most,
 * on those days, and days off in between.
 */
type HomeKey = 'slow' | 'strong' | 'turbo' | 'tall' | 'fight' | 'flex' | 'boss';
export type ThemeKey = HomeKey | 'holiday' | 'off';

export interface DayTheme {
  key: ThemeKey;
  title: string;
  /** One short line under the title. */
  line: string;
}

interface ThemeSpec extends DayTheme {
  key: HomeKey;
  /** Rotation order. Easy on the neck, at most a mat and a band. */
  pool: string[];
  /** Steps in when the athlete's equipment leaves too few of the pool. */
  spare: string[];
  /** Joins the rotation when the neck-friendly setting is off. */
  wild: string[];
  /** On your feet, with a chair and a wall: for beginners, and for anybody with something to go easy on. */
  gentle: string;
  warmup?: string[];
  cooldown?: string[];
}

/** By weekday, Sunday first, so `getDay()` is the index. Hard days for the same muscles never touch. */
const THEMES: readonly ThemeSpec[] = [
  { key: 'slow', title: 'Slow Sunday', line: 'Stretch, breathe, win nothing.', pool: ['lava-lamp', 'sloth', 'bonsai', 'teapot', 'puddle', 'pillow'], spare: [], wild: [], gentle: 'sunflower' },
  {
    key: 'strong', title: 'Strong Monday', line: 'Slow, heavy, weirdly satisfying.',
    pool: ['snooze', 'inbox', 'keel', 'piano', 'mammoth', 'gargoyle', 'couch'], spare: ['dune'], wild: ['basalt', 'rust', 'mesa', 'titan', 'pebble', 'obsidian', 'bastion'], gentle: 'fridge',
    warmup: ['plumb', 'radiator'], cooldown: ['bathtub'],
  },
  {
    key: 'turbo', title: 'Turbo Tuesday', line: 'Heart up, feet quiet.',
    pool: ['parcel', 'turbo', 'squirrel', 'popcorn', 'traffic', 'buzz', 'elevator'], spare: [], wild: ['current', 'fuse', 'squall', 'riptide', 'surge', 'drift', 'scorch', 'inferno'], gentle: 'jukebox',
    warmup: ['toaster'], cooldown: ['still'],
  },
  {
    key: 'tall', title: 'Tall Wednesday', line: 'Back, shoulders, posture. Somebody is drawing you.',
    pool: ['umbrella', 'shrimp', 'meerkat', 'mast', 'cobra', 'turtle', 'beacon'], spare: ['mirage', 'zephyr', 'shoal'], wild: ['undertow', 'aurora', 'stratus', 'horizon', 'crag'], gentle: 'scarecrow',
    warmup: ['plumb', 'radiator'], cooldown: ['swivel'],
  },
  {
    key: 'fight', title: 'Fight Thursday', line: 'Kicks, balance, dramatic poses.',
    pool: ['ninja', 'raccoon', 'goose', 'knight', 'bouncer', 'kangaroo', 'crane'], spare: [], wild: ['dojo', 'spar', 'ronin', 'tiger', 'katana', 'shogun'], gentle: 'pinata',
    warmup: ['bow-in', 'toaster'], cooldown: ['bow-out', 'bathtub'],
  },
  {
    key: 'flex', title: 'Flex Friday', line: 'Arms and core. Sleeves optional.',
    pool: ['noodle', 'burger', 'lobster', 'accordion', 'joker', 'shaker', 'peacock'], spare: ['reef'], wild: ['cairn', 'flare', 'frost', 'eclipse', 'crucible', 'cinder', 'trench'], gentle: 'printer',
    warmup: ['plumb', 'toaster'], cooldown: ['swivel'],
  },
  {
    key: 'boss', title: 'Boss Saturday', line: 'The big one. Bring water.',
    pool: ['manager', 'kraken', 'cerberus', 'ufo', 'wizard', 'jackpot', 'hydra'], spare: ['abyss', 'dune'], wild: ['ledge', 'vortex', 'hundred', 'tempest', 'cyclone', 'gale', 'avalanche', 'sandbar', 'apex', 'kaiju', 'pinnacle'], gentle: 'cuckoo',
    warmup: ['plumb', 'toaster'], cooldown: ['still'],
  },
];

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const HOME = Object.fromEntries(THEMES.map((t, day) => [t.key, day])) as Record<HomeKey, number>;
const themeNamed = (key: HomeKey) => THEMES[HOME[key]];
/** The theme whose day this workout can turn up on. */
const themeOf = (slug: string) => THEMES.find((t) => [...t.pool, ...t.spare, ...t.wild, t.gentle].includes(slug));
/** "Strong Monday" at home, "Strong Wednesday" when the athlete's week moves it. */
const titleOn = (key: HomeKey, day: number) => themeNamed(key).title.replace(WEEKDAY_NAMES[HOME[key]], WEEKDAY_NAMES[day]);

/** What each goal needs most, first things first. An athlete with three days gets the first three. */
const MENUS: Record<Goal, readonly HomeKey[]> = {
  strength_endurance: ['strong', 'flex', 'boss', 'tall', 'fight', 'turbo', 'slow'],
  fat_loss: ['turbo', 'strong', 'boss', 'fight', 'flex', 'tall', 'slow'],
  conditioning: ['turbo', 'fight', 'boss', 'strong', 'flex', 'tall', 'slow'],
  mobility: ['slow', 'tall', 'strong', 'slow', 'flex', 'tall', 'fight'],
  consistency: ['strong', 'turbo', 'flex', 'slow', 'fight', 'tall', 'boss'],
  general_fitness: ['strong', 'turbo', 'flex', 'boss', 'tall', 'fight', 'slow'],
};
/** Two days in a row that would ask the same muscles twice. */
const CLASHES = ['strong boss', 'strong fight', 'flex tall', 'turbo fight', 'turbo boss'];
const clash = (a: HomeKey | null, b: HomeKey | null) => (!a || !b ? 0 : a === b ? 3 : CLASHES.includes(`${a} ${b}`) || CLASHES.includes(`${b} ${a}`) ? 1 : 0);

export interface OwnWeek {
  /** Training days, 0 Sunday to 6 Saturday. */
  days: readonly number[];
  goal: Goal;
}

type Week = readonly (HomeKey | null)[];
/** The themes that are left on the days that are left, in whichever order keeps hard days for the same muscles apart. */
function arrange(week: Week, left: readonly HomeKey[], days: readonly number[]): { week: Week; cost: number } {
  const free = [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d) && !week[d]);
  let best: { week: Week; cost: number } = { week, cost: Infinity };
  const place = (at: number, rest: readonly HomeKey[], built: Week) => {
    if (at === free.length) {
      const cost = built.reduce((sum, t, d) => sum + clash(t, built[(d + 1) % 7]), 0);
      if (cost < best.cost) best = { week: built, cost };
      return;
    }
    rest.forEach((theme, i) => place(at + 1, rest.filter((_, j) => j !== i), built.map((t, d) => (d === free[at] ? theme : t))));
  };
  place(0, left, week);
  return best;
}

const weeks = new Map<string, Week>();
/** The theme of each weekday, Sunday first; null on a day off. A theme stays on its own weekday when that is a training day. */
export function weekThemes({ days, goal }: OwnWeek): Week {
  const id = `${goal} ${[...days].sort().join('')}`;
  const known = weeks.get(id);
  if (known) return known;
  const none: Week = Array(7).fill(null);
  const menu = MENUS[goal].slice(0, new Set(days).size);
  const home = none.map((_, d) => (days.includes(d) && menu.includes(THEMES[d].key) ? THEMES[d].key : null));
  const left = [...menu];
  for (const theme of home) if (theme) left.splice(left.indexOf(theme), 1);
  let best = arrange(home, left, days);
  // The same thing two days running is worse than a theme away from home.
  if (best.cost >= 3) best = arrange(none, menu, days);
  weeks.set(id, best.week);
  return best.week;
}

const DAY_OFF: DayTheme = { key: 'off', title: 'Day off', line: 'Stretch if you feel like it, or do absolutely nothing. Both count.' };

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
  /** The athlete's own training days. Without them every day is one. */
  week?: OwnWeek;
  /** What to go easy on. Monsters that fit as they are come first; the rest get their moves swapped. */
  limits?: Pick<Athlete, 'areas' | 'needs'>;
  /** Back after a long break: one size smaller. */
  easy?: boolean;
}

export interface DailyPlan {
  /** Local date, YYYY-MM-DD. */
  date: string;
  theme: DayTheme;
  workoutId: string;
  partialKey: PartialKey;
  /** Everything that fits the day, the pick first. Swapping walks down this list. */
  options: string[];
  /** Not a training day: nothing is expected, and nothing can be missed. */
  off?: boolean;
  /** On a day off: who would come if the athlete asked for a fight anyway. */
  extra?: string[];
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

const isTender = ({ level, easy, limits }: DailyPrefs) => level === 'beginner' || !!easy || (!!limits && limits.areas.length + limits.needs.length > 0);

/** With limits: what can be fought nearly as written, or failing that whatever needs the fewest swaps. */
function fitting(slugs: string[], prefs: DailyPrefs): string[] {
  if (!prefs.limits) return slugs;
  const share = new Map(slugs.map((s) => [s, limitedShare(SEEDS.get(`w-${s}`)!.structure, prefs.limits)]));
  const easy = slugs.filter((s) => share.get(s)! <= 0.34);
  if (easy.length >= 3) return easy;
  const enough = [...slugs].sort((a, b) => share.get(a)! - share.get(b)!).slice(0, 4);
  return slugs.filter((s) => enough.includes(s));
}

/** The first of them, or with limits whichever keeps most of its own moves. */
function wholest(slugs: readonly string[], limits: DailyPrefs['limits']): string | undefined {
  const share = new Map(slugs.map((s) => [s, limitedShare(SEEDS.get(`w-${s}`)!.structure, limits)]));
  return slugs.length ? slugs.reduce((best, s) => (share.get(s)! < share.get(best)! ? s : best)) : undefined;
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
  const step = (fits < 0 ? 2 : fits) + (RANK[w.difficulty] > (RANK[prefs.level] ?? 2) ? 1 : 0) + (prefs.push === -1 || prefs.easy ? 1 : 0);
  return sizes[Math.min(2, step)].key;
}

/** Everybody a theme can send on that date, whose turn it is first. */
function castOf(spec: ThemeSpec, turn: number, prefs: DailyPrefs, { tame = false }: { tame?: boolean } = {}): string[] {
  const level = RANK[prefs.level] ?? 2;
  let pool = usable(spec.pool, prefs);
  if (!prefs.neck && !tame) {
    const wild = usable(spec.wild, prefs).filter((s) => RANK[SEEDS.get(`w-${s}`)!.difficulty] >= level - 1);
    pool = level > 2 ? zip(wild, pool) : zip(pool, wild);
  }
  if (pool.length < 3) pool = [...pool, ...usable(spec.spare, prefs)];
  if (isTender(prefs)) pool = [...pool, ...usable([spec.gentle], prefs)];
  pool = fitting(pool, prefs);
  const start = ((turn % pool.length) + pool.length) % pool.length;
  return [...pool.slice(start), ...pool.slice(0, start)];
}

export function planDay(date: Date, prefs: DailyPrefs): DailyPlan {
  const day = date.getDay();
  const themes = prefs.week ? weekThemes(prefs.week) : null;
  const theme = themes ? themes[day] : THEMES[day].key;
  const off = theme === null;
  const sore = isSore(date, prefs.painAt);
  const holiday = sore ? null : specialDay(date);
  const spec = themeNamed(theme ?? 'slow');
  const soft = sore && spec.key !== 'slow';
  const week = Math.floor(dayIndex(date) / 7);
  // A theme that comes twice a week sends somebody else the second time.
  const same = themes ? themes.map((t, d) => (t === theme ? d : -1)).filter((d) => d >= 0) : [day];
  // Soft days and days off come in a row, so they rotate by the day; everything else by the week.
  const turn = soft || off ? dayIndex(date) : week * same.length + same.indexOf(day);

  let options = castOf(soft ? THEMES[0] : spec, turn, prefs, { tame: soft || off });
  if (holiday) options = [holiday.workout, ...options.filter((s) => s !== holiday.workout)];

  const ids = options.map((s) => `w-${s}`);
  const base = { date: localDateKey(date), workoutId: ids[0], partialKey: dailySize(ids[0], prefs), options: ids, ...(off && { off }) };
  if (off && !holiday) {
    // The weekday's own cast waits outside, or the first theme this week has no day for.
    const bonus = THEMES[day].key !== 'slow' ? THEMES[day] : themeNamed(MENUS[prefs.week!.goal].find((t) => t !== 'slow' && !themes!.includes(t)) ?? 'boss');
    return { ...base, theme: DAY_OFF, ...(!sore && { extra: castOf(bonus, week, prefs).map((s) => `w-${s}`) }) };
  }

  const helper = (own: string[] = [], onFeet: string) => `w-${wholest(usable([...own, onFeet], prefs), prefs.limits) ?? onFeet}`;
  const warm = soft || spec.key === 'slow' ? {} : { warmupId: helper(spec.warmup, 'radiator'), cooldownId: helper(spec.cooldown, 'slippers') };
  // A holiday can land on a Sunday, which has no warm-up of its own.
  const party = holiday && spec.key === 'slow' ? { warmupId: 'w-toaster', cooldownId: 'w-still' } : {};
  return {
    ...base,
    theme: holiday
      ? { key: 'holiday', title: holiday.title, line: holiday.line }
      : { key: spec.key, title: titleOn(spec.key, day), line: soft ? 'Something hurt lately, so today is a soft one.' : spec.line },
    ...warm,
    ...party,
  };
}

/** The warm-up and cool-down that go with a workout: the ones of its day, needing nothing the workout does not, and kind to whatever the athlete goes easy on. */
export function helpersFor(workoutId: string, limits?: DailyPrefs['limits']): { warmupId: string; cooldownId: string } | null {
  const w = SEEDS.get(workoutId);
  if ((w?.kind ?? 'benchmark') !== 'benchmark') return null;
  const slug = workoutId.replace(/^w-/, '');
  const spec = themeOf(slug);
  const pick = (own: string[] = [], usual: string, onFeet: string) => {
    if (spec?.gentle === slug) return `w-${onFeet}`;
    const fits = own.filter((s) => owns(SEEDS.get(`w-${s}`)!, w?.equipment ?? []));
    return `w-${wholest([...fits, usual, onFeet], limits)}`;
  };
  return { warmupId: pick(spec?.warmup, 'toaster', 'radiator'), cooldownId: pick(spec?.cooldown, 'bathtub', 'slippers') };
}

/** The theme a workout stands for on that date: the one whose cast it belongs to, whichever weekday it came. */
export function themeOn(date: Date, workoutId: string): HomeKey | null {
  const slug = workoutId.replace(/^w-/, '');
  if (specialDay(date)?.workout === slug) return THEMES[date.getDay()].key;
  return themeOf(slug)?.key ?? null;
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
