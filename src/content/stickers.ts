import type { Medal } from '../domain/medals';
import type { RaceStory, SessionFacts } from '../domain/facts';
import type { WorkoutFormat } from '../domain/types';
import type { Mood } from '../monsters/face';
import { ANIMALS } from '../monsters/cast/animals';
import { WEATHER } from '../monsters/cast/weather';

/** Everything a sticker can be judged on: this session, and everything before it. */
export interface StickerEvidence {
  workout: { id: string; kind: string; format: WorkoutFormat; custom: boolean; partial: string };
  /** The workout was finished: not abandoned, not stopped by a cap. */
  finished: boolean;
  facts: SessionFacts;
  race: RaceStory | null;
  medal: Medal | null;
  /** Local time it ended. */
  at: Date;
  activeMs: number;
  /** All counts include this session. */
  so: {
    /** Different monsters beaten, by workout id. */
    beaten: ReadonlySet<string>;
    /** Wins against this one. */
    wins: number;
    /** Monsters with a gold medal. */
    golds: number;
    formats: ReadonlySet<string>;
    reps: number;
    dares: number;
    /** Weekday themes whose monster was beaten on its day. */
    themes: ReadonlySet<string>;
    /** Days since the session before this one; null for the first. */
    away: number | null;
    /** Walked away from this one before. */
    fled: boolean;
    /** Warm-up, fight and cool-down on this local day. */
    courses: boolean;
    /** Beat the monster of a special day on that day. */
    party: boolean;
  };
}

export interface Sticker {
  id: string;
  name: string;
  /** How to get it. */
  how: string;
  /** The monster on it. */
  slug: string;
  mood?: Mood;
  check: (e: StickerEvidence) => boolean;
}

export const FOOD: readonly string[] = ['shrimp', 'lobster', 'noodle', 'popcorn', 'gingerbread', 'pumpkin', 'scorch', 'pinnacle', 'ronin', 'plumb', 'burger', 'pie'];

const fight = (e: StickerEvidence) => e.finished && e.workout.kind === 'benchmark';
const count = (beaten: ReadonlySet<string>, slugs: readonly string[]) => slugs.filter((s) => beaten.has(`w-${s}`)).length;
const animals = Object.keys(ANIMALS);
const weather = Object.keys(WEATHER);

export const STICKERS: readonly Sticker[] = [
  { id: 'day-one', name: 'Day One', how: 'Beat your first monster.', slug: 'hatchling', mood: 'laugh', check: (e) => fight(e) },
  { id: 'strong-finish', name: 'Strong Finish', how: 'Make the last of three or more rounds the fastest.', slug: 'turbo', mood: 'laugh', check: (e) => fight(e) && e.facts.even && e.facts.rounds.length >= 3 && e.facts.rounds[e.facts.rounds.length - 1] < Math.min(...e.facts.rounds.slice(0, -1)) },
  { id: 'metronome', name: 'Metronome', how: 'Keep four or more rounds within five seconds of each other.', slug: 'tide', mood: 'idle', check: (e) => fight(e) && e.facts.even && e.facts.rounds.length >= 4 && Math.max(...e.facts.rounds) - Math.min(...e.facts.rounds) <= 5000 },
  { id: 'photo-finish', name: 'Photo Finish', how: 'Finish within three seconds, or three reps, of the past you.', slug: 'peacock', mood: 'idle', check: (e) => fight(e) && !!e.race && e.race.gap <= 3 },
  { id: 'comeback', name: 'Comeback', how: 'Be behind the past you at halfway and win anyway.', slug: 'goose', mood: 'laugh', check: (e) => fight(e) && !!e.race?.comeback },
  { id: 'wire', name: 'Never Looked Back', how: 'Lead the past you in every round, start to finish.', slug: 'crag', mood: 'idle', check: (e) => fight(e) && !!e.race?.wire },
  { id: 'early-bird', name: 'Early Bird', how: 'Finish a workout before seven in the morning.', slug: 'daybreak', mood: 'laugh', check: (e) => e.finished && e.at.getHours() >= 4 && e.at.getHours() < 7 },
  { id: 'night-shift', name: 'Night Shift', how: 'Finish a fight after ten in the evening.', slug: 'trench', mood: 'idle', check: (e) => fight(e) && (e.at.getHours() >= 22 || e.at.getHours() < 4) },
  { id: 'three-courses', name: 'Three Courses', how: 'Warm-up, fight and cool-down, all on one day.', slug: 'kiln', mood: 'laugh', check: (e) => e.so.courses },
  { id: 'clean-sheet', name: 'Clean Sheet', how: 'Finish every set of an EMOM before its minute runs out.', slug: 'drift', mood: 'laugh', check: (e) => fight(e) && e.workout.format === 'emom' && e.facts.clean },
  { id: 'double-digits', name: 'Double Digits', how: 'Get through minute ten of a Death by.', slug: 'popcorn', mood: 'idle', check: (e) => fight(e) && e.workout.format === 'death_by' && e.facts.windows >= 10 },
  { id: 'accountant', name: 'Accountant', how: 'Count your reps in every interval, all eight or more of them.', slug: 'hundred', mood: 'idle', check: (e) => fight(e) && e.facts.countable >= 8 && e.facts.counted === e.facts.countable },
  { id: 'unfinished', name: 'Unfinished Business', how: 'Beat a monster you once walked away from.', slug: 'undertow', mood: 'worried', check: (e) => fight(e) && e.so.fled },
  { id: 'old-friends', name: 'Old Friends', how: 'Beat the same monster five times.', slug: 'couch', mood: 'laugh', check: (e) => fight(e) && e.so.wins >= 5 },
  { id: 'gold', name: 'Struck Gold', how: 'Win a gold medal.', slug: 'jackpot', mood: 'hurt', check: (e) => e.medal === 'gold' },
  { id: 'hoard', name: "Dragon's Hoard", how: 'Win gold against ten different monsters.', slug: 'hydra', mood: 'worried', check: (e) => e.so.golds >= 10 },
  { id: 'zookeeper', name: 'Zookeeper', how: 'Beat twelve different animals.', slug: 'tiger', mood: 'idle', check: (e) => fight(e) && count(e.so.beaten, animals) >= 12 },
  { id: 'full-menu', name: 'Full Menu', how: 'Beat six monsters you could eat.', slug: 'burger', mood: 'laugh', check: (e) => count(e.so.beaten, FOOD) >= 6 },
  { id: 'forecast', name: 'Weather Report', how: 'Beat ten kinds of weather.', slug: 'tempest', mood: 'idle', check: (e) => fight(e) && count(e.so.beaten, weather) >= 10 },
  { id: 'party-crasher', name: 'Party Crasher', how: 'Beat the monster of a special day on that very day.', slug: 'midnight', mood: 'laugh', check: (e) => e.so.party },
  { id: 'full-week', name: 'All Seven', how: 'Beat the daily monster on every weekday, in any weeks you like.', slug: 'elevator', mood: 'idle', check: (e) => e.so.themes.size >= 7 },
  { id: 'long-haul', name: 'Long Haul', how: 'Stay in one fight for half an hour.', slug: 'mammoth', mood: 'idle', check: (e) => fight(e) && e.activeMs >= 30 * 60_000 },
  { id: 'small', name: 'Small but Real', how: 'Finish a quarter size. It counts.', slug: 'mast-lite', mood: 'laugh', check: (e) => fight(e) && e.workout.partial === 'quarter' },
  { id: 'welcome-back', name: 'Welcome Back', how: 'Train again after two weeks away.', slug: 'snooze', mood: 'laugh', check: (e) => e.finished && (e.so.away ?? 0) >= 14 },
  { id: 'polyglot', name: 'Polyglot', how: 'Finish a workout in all eight formats.', slug: 'joker', mood: 'idle', check: (e) => e.so.formats.size >= 8 },
  { id: 'mad-scientist', name: 'Mad Scientist', how: 'Beat a monster you built yourself.', slug: 'crucible', mood: 'laugh', check: (e) => fight(e) && e.workout.custom },
  { id: 'daredevil', name: 'Daredevil', how: 'Do ten daily dares.', slug: 'ninja', mood: 'idle', check: (e) => e.so.dares >= 10 },
  { id: 'ten-thousand', name: 'Ten Thousand', how: 'Do ten thousand reps in total.', slug: 'titan', mood: 'worried', check: (e) => e.so.reps >= 10_000 },
];

export const stickerById = (id: string): Sticker | null => STICKERS.find((s) => s.id === id) ?? null;
