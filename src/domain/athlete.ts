/**
 * What the athlete told us in the questionnaire, on top of the plain profile columns (goal, level,
 * minutes, equipment). Kept as JSON in `user_profile.restrictions`, so it travels with backups.
 * Nobody has to answer: without it the app plans one workout for every day, as it always did.
 */
export const GOALS = ['strength_endurance', 'fat_loss', 'conditioning', 'mobility', 'consistency', 'general_fitness'] as const;
export type Goal = (typeof GOALS)[number];

interface GoalInfo {
  label: string;
  /** What it changes, under the label. */
  line: string;
}
export const GOAL_INFO: Record<Goal, GoalInfo> = {
  strength_endurance: { label: 'Get stronger', line: 'Strength days come first. Jars will open.' },
  fat_loss: { label: 'Lose fat', line: 'Heart-up days first, strength right behind them.' },
  conditioning: { label: 'Build stamina', line: 'Quick feet and long fights. Stairs will notice.' },
  mobility: { label: 'Feel less stiff', line: 'Stretching and posture first, sweat second.' },
  consistency: { label: 'Make it a habit', line: 'Varied and hard to say no to.' },
  general_fitness: { label: 'A bit of everything', line: 'A different kind of day every time.' },
};
export const isGoal = (v: unknown): v is Goal => typeof v === 'string' && (GOALS as readonly string[]).includes(v);

export const LEVELS = ['beginner', 'intermediate', 'advanced'] as const;
export type Level = (typeof LEVELS)[number];
export const isLevel = (v: unknown): v is Level => typeof v === 'string' && (LEVELS as readonly string[]).includes(v);
/** People are bad at naming their level and good at saying what they did last month. */
export const LEVEL_INFO: Record<Level, { label: string; line: string }> = {
  beginner: { label: 'Hardly at all', line: 'New to this, or it has been a while.' },
  intermediate: { label: 'Now and then', line: 'Once or twice a week, most weeks.' },
  advanced: { label: 'All the time', line: 'Three times a week or more, for months.' },
};
/** Short names for places with no room for the question. */
export const LEVEL_NAMES: Record<Level, string> = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' };

/** Parts of the body to go easy on. */
export const AREAS = ['neck', 'shoulders', 'wrists', 'back', 'hips', 'knees', 'ankles'] as const;
export type Area = (typeof AREAS)[number];
export const AREA_LABELS: Record<Area, string> = { neck: 'Neck', shoulders: 'Shoulders', wrists: 'Wrists', back: 'Lower back', hips: 'Hips', knees: 'Knees', ankles: 'Ankles' };

/** Everything else that changes what a good workout looks like. */
export const NEEDS = ['quiet', 'floor', 'comeback', 'asthma', 'pressure', 'dizzy', 'pregnant', 'postpartum', 'senior'] as const;
export type Need = (typeof NEEDS)[number];
export const NEED_INFO: Record<Need, { label: string; line: string }> = {
  quiet: { label: 'No jumping', line: 'Neighbours below, or a baby asleep next door' },
  floor: { label: 'Stay off the floor', line: 'Everything standing, or on a chair' },
  comeback: { label: 'Back after a long break', line: 'Smaller sizes for the first two weeks' },
  asthma: { label: 'Asthma', line: 'Longer warm-ups, no surprise sprints' },
  pressure: { label: 'High blood pressure or heart trouble', line: 'Head stays up, no dropping to the floor and back' },
  dizzy: { label: 'I get dizzy easily', line: 'No quick head turns, no balancing acts' },
  pregnant: { label: 'Pregnant', line: 'No jumps, no lying flat, no sit-ups' },
  postpartum: { label: 'Had a baby lately', line: 'Gentle on the middle, no jumps' },
  senior: { label: '65 or older', line: 'Steady footing and time to change sides' },
};

export interface Athlete {
  v: 1;
  /** Training days, 0 Sunday to 6 Saturday. */
  days: number[];
  areas: Area[];
  needs: Need[];
  /** The goal in their own words. */
  why?: string;
  /** A reminder to themselves, shown before a workout. */
  note?: string;
  /** When the plan started: a comeback counts its two weeks from here. */
  at: number;
}

export const WHY_MAX = 90;
export const NOTE_MAX = 140;

const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
const known = <T extends string>(all: readonly T[], value: unknown): T[] => (Array.isArray(value) ? all.filter((x) => value.includes(x)) : []);
const text = (value: unknown, max: number) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);

/** Reads whatever is in the column. Anything that is not a profile (an old note, a broken file) counts as unanswered. */
export function parseAthlete(json: string | null | undefined): Athlete | null {
  if (!json) return null;
  try {
    const raw = JSON.parse(json) as Partial<Athlete> | null;
    if (!raw || raw.v !== 1) return null;
    const days = WEEKDAYS.filter((d) => Array.isArray(raw.days) && raw.days.includes(d));
    const why = text(raw.why, WHY_MAX);
    const note = text(raw.note, NOTE_MAX);
    return { v: 1, days: days.length ? days : WEEKDAYS, areas: known(AREAS, raw.areas), needs: known(NEEDS, raw.needs), ...(why && { why }), ...(note && { note }), at: typeof raw.at === 'number' ? raw.at : 0 };
  } catch {
    return null;
  }
}

/** The usual days for a number of sessions a week, spread out so there is a day between them. */
const SPREAD: Record<number, number[]> = { 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 6], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: WEEKDAYS };
export const spreadDays = (perWeek: number): number[] => SPREAD[Math.min(7, Math.max(1, Math.round(perWeek)))];

export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
/** The seven days in the order the athlete's calendar shows them. */
export const weekOrder = (weekStartsOn: number): number[] => WEEKDAYS.map((i) => (i + weekStartsOn) % 7);

/** Training days in words: "Every day", "Weekdays", "Mon, Wed, Fri". */
export function daysLabel(days: readonly number[], weekStartsOn = 1): string {
  const on = weekOrder(weekStartsOn).filter((d) => days.includes(d));
  if (on.length === 7) return 'Every day';
  if (on.length === 5 && !on.includes(0) && !on.includes(6)) return 'Weekdays';
  if (on.length === 2 && on.includes(0) && on.includes(6)) return 'Weekends';
  return on.map((d) => (on.length === 1 ? DAY_NAMES[d] : DAY_NAMES[d].slice(0, 3))).join(', ');
}

/** What a week of it adds up to, in something people can picture. */
export function weekInWords(minutes: number): string {
  if (minutes <= 30) return 'Less time than choosing what to watch.';
  if (minutes <= 60) return 'About one episode of anything.';
  if (minutes <= 105) return 'One film, credits included.';
  if (minutes <= 150) return 'One long film. The kind with elves.';
  return 'A film and its sequel. Respect.';
}

const COMEBACK_DAYS = 14;
/** The first two weeks back run one size smaller. */
export const isEasingIn = (athlete: Athlete | null, now: number): boolean => !!athlete?.needs.includes('comeback') && now - athlete.at < COMEBACK_DAYS * 86_400_000;

/** Changing sides takes longer when getting up and down does. */
export const needsLongerChange = (needs: readonly Need[]): boolean => needs.some((n) => n === 'floor' || n === 'senior' || n === 'pregnant');
/** For some people the warm-up is not a suggestion. */
export const mustWarmUp = (needs: readonly Need[]): boolean => needs.some((n) => n === 'asthma' || n === 'pressure' || n === 'senior');

/** One line from the corner before the bell. The first that applies is the one that matters most. */
const NOTES: readonly [Need, string][] = [
  ['pregnant', 'Move at a pace you could hold a conversation at. Anything that feels wrong is a reason to stop.'],
  ['postpartum', 'If your middle domes or anything pulls, make it smaller. There is no hurry.'],
  ['pressure', 'Breathe out on the hard part and never hold your breath. Finish slowly instead of stopping dead.'],
  ['asthma', 'Do the whole warm-up and keep your inhaler within reach.'],
  ['dizzy', 'Turn slowly, look at one spot, and sit down the moment the room moves.'],
  ['senior', 'Keep a chair or a wall within reach. Using it is not cheating.'],
  ['comeback', 'Leave some for next time. The point this week is to come back.'],
];
export const coachNote = (athlete: Athlete | null): string | null => (athlete ? (NOTES.find(([need]) => athlete.needs.includes(need))?.[1] ?? null) : null);
