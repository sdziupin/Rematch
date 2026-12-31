import { planDay, type DailyPlan, type DailyPrefs } from '../content/daily';
import { EXERCISE_SEEDS } from '../content/exercises';
import type { EquipmentId } from '../content/types';
import { getProfile, profileEquipment, updateProfile, type Profile } from '../db/repository';
import { isEasingIn, isGoal, isLevel, needsLongerChange, parseAthlete, spreadDays, type Athlete, type Goal, type Level } from '../domain/athlete';
import { limitSwaps } from '../domain/body';
import { categoryForSwaps, easierChain } from '../domain/scaling';
import type { Difficulty, ScalingCategory, WorkoutStructure } from '../domain/types';
import { DEFAULT_SETTINGS, useSettings } from '../store/settingsStore';
import { resetAllData } from './backupService';
import { dailyPrefs, equipmentInUse, getDaily, setExtra } from './dailyService';
import { saveDeviceSettings } from './deviceSettings';

const easier = new Map(EXERCISE_SEEDS.map((e) => [e.id, e.easierVariantId]));
const chainOf = (rx: string) => easierChain(rx, (id) => easier.get(id));

/** Everything the questionnaire asks. */
export interface Answers {
  goal: Goal;
  level: Level;
  minutes: number;
  equipment: EquipmentId[];
  days: number[];
  areas: Athlete['areas'];
  needs: Athlete['needs'];
  why?: string;
  note?: string;
}

/** Where the questionnaire starts: what is already known, and the rest of what plans a day. */
export interface Questionnaire {
  answers: Answers;
  /** Somebody who has been through it before, and gets to change single answers. */
  returning: boolean;
  /** Set up already, by the short form this questionnaire replaced or by skipping it. */
  known: boolean;
  /** How the last sessions felt, and equipment used lately that the profile does not list. */
  base: Pick<DailyPrefs, 'push' | 'painAt'>;
  used: EquipmentId[];
  /** What saving will be measured against. */
  before: { level: string | null; athlete: Athlete | null };
}

/** The questionnaire has no box for the elite. Whoever was there stays there. */
const levelAfter = (level: Level, before: string | null | undefined): Difficulty => (level === 'advanced' && before === 'elite' ? 'elite' : level);
/** Two gentle weeks start when somebody says they are back, not every time they edit their plan. */
const startedAt = (needs: Athlete['needs'], before: Athlete | null, now: number): number => (before && before.needs.includes('comeback') === needs.includes('comeback') ? before.at : now);

/** What the profile already answers. The rest starts from sensible defaults. */
export function answersFrom(profile: Profile | null): Answers {
  const athlete = parseAthlete(profile?.restrictions);
  const neck = !!profile?.onboardingComplete && useSettings.getState().neckFriendly;
  return {
    goal: isGoal(profile?.goal) ? profile.goal : 'general_fitness',
    level: isLevel(profile?.level) ? profile.level : profile?.level === 'elite' ? 'advanced' : 'intermediate',
    minutes: profile?.typicalMinutes || 15,
    equipment: profileEquipment(profile),
    days: athlete?.days ?? spreadDays(profile?.frequencyDays ?? 3),
    areas: athlete?.areas ?? (neck ? ['neck'] : []),
    needs: athlete?.needs ?? [],
    why: athlete?.why,
    note: athlete?.note,
  };
}

export async function openQuestionnaire(at = new Date()): Promise<Questionnaire> {
  const [profile, prefs] = await Promise.all([getProfile(), dailyPrefs(at)]);
  const answers = answersFrom(profile);
  return {
    known: !!profile?.onboardingComplete,
    returning: !!parseAthlete(profile?.restrictions),
    base: { push: prefs.push, painAt: prefs.painAt },
    used: prefs.equipment.filter((e) => !answers.equipment.includes(e)),
    before: { level: profile?.level ?? null, athlete: parseAthlete(profile?.restrictions) },
    answers,
  };
}

/** The seven days these answers lead to, starting today, before anything is saved. */
export function previewWeek(a: Answers, { base, used, before }: Pick<Questionnaire, 'base' | 'used' | 'before'>, from = new Date()): DailyPlan[] {
  const athlete: Athlete = { v: 1, days: a.days, areas: a.areas, needs: a.needs, at: startedAt(a.needs, before.athlete, from.getTime()) };
  const prefs: DailyPrefs = {
    ...base,
    level: levelAfter(a.level, before.level),
    minutes: a.minutes,
    equipment: [...a.equipment, ...used],
    neck: a.areas.includes('neck'),
    week: { days: a.days, goal: a.goal },
    limits: { areas: a.areas, needs: a.needs },
  };
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, 12);
    return planDay(day, { ...prefs, easy: isEasingIn(athlete, day.getTime()) });
  });
}

/** Somebody who has just set everything up wants a fight, whatever day it is. */
export async function fightToday(at: Date = new Date()): Promise<void> {
  const daily = await getDaily(at);
  if (daily.plan.off) await setExtra(daily, true);
}

/** Saves the questionnaire and everything that follows from it. */
export async function saveAnswers(a: Answers, now = Date.now()): Promise<void> {
  const profile = await getProfile();
  const before = parseAthlete(profile?.restrictions);
  const at = startedAt(a.needs, before, now);
  const athlete: Athlete = { v: 1, days: a.days, areas: a.areas, needs: a.needs, ...(a.why?.trim() && { why: a.why.trim() }), ...(a.note?.trim() && { note: a.note.trim() }), at };
  await updateProfile({
    goal: a.goal,
    level: levelAfter(a.level, profile?.level),
    typicalMinutes: a.minutes,
    frequencyDays: a.days.length,
    equipmentJson: JSON.stringify(a.equipment),
    restrictions: JSON.stringify(athlete),
    onboardingComplete: true,
  });
  await saveDeviceSettings({ neckFriendly: a.areas.includes('neck'), ...(needsLongerChange(a.needs) && !needsLongerChange(before?.needs ?? []) && { switchPace: 'long' as const }) });
  useSettings.getState().applyProfile(await getProfile());
}

/** Back to the day the app was installed: nothing done, nothing said, no setting that followed from an answer, and no hat that was earned. */
export async function startOver(): Promise<void> {
  await resetAllData();
  await saveDeviceSettings({ neckFriendly: DEFAULT_SETTINGS.neckFriendly, switchPace: DEFAULT_SETTINGS.switchPace, hat: DEFAULT_SETTINGS.hat });
  useSettings.getState().applyProfile(await getProfile());
}

/** What the athlete's limits change about a workout, and the category its result goes to. */
export async function limitsFor(structure: WorkoutStructure): Promise<{ swaps: Record<string, string>; scalingCategory: ScalingCategory }> {
  const athlete = parseAthlete((await getProfile())?.restrictions);
  const swaps = athlete ? limitSwaps(structure, athlete, await equipmentInUse()) : {};
  return { swaps, scalingCategory: categoryForSwaps(swaps, chainOf) };
}
