import { and, desc, eq, isNotNull, lt } from 'drizzle-orm';
import { dailySize, localDateKey, nextStage, planDay, sessionStages, weekDates, type DailyPlan, type DailyPrefs, type SessionStage } from '../content/daily';
import type { EquipmentId } from '../content/types';
import { getDb } from '../db/client';
import { getMetaValue, getProfile, parseJsonArray, profileEquipment, setMetaValue, updateProfile } from '../db/repository';
import * as schema from '../db/schema';
import { isEasingIn, isGoal, parseAthlete } from '../domain/athlete';
import type { Difficulty, PartialKey } from '../domain/types';
import { useSettings } from '../store/settingsStore';
import { lastPainAt } from './sessionService';

/** What the athlete settled on today, so the day does not change under them. */
const PICK_KEY = 'daily.pick';
const DAY_MS = 86_400_000;

interface Pick {
  date: string;
  workoutId: string;
  /** Only when the athlete chose it. Otherwise the size follows their profile. */
  partialKey?: PartialKey;
  /** Asked for on a day off. A plan that turns today into one sends everybody else home. */
  extra?: boolean;
  /** Whether "easy on the neck" was on when this was picked. Picks from before 1.7.0 don't say. */
  neck?: boolean;
}

async function readPick(date: string): Promise<Pick | null> {
  try {
    const pick = JSON.parse((await getMetaValue(PICK_KEY)) ?? 'null') as Pick | null;
    return pick?.date === date && pick.workoutId ? pick : null;
  } catch {
    return null;
  }
}

/** The monster picked for that day, once Today has been opened. */
export const pickedOn = async (date: string): Promise<string | null> => (await readPick(date))?.workoutId ?? null;

const savePick = (pick: Pick) => setMetaValue(PICK_KEY, JSON.stringify(pick));

/** Equipment from Profile, plus whatever was used in the last two months. */
export async function equipmentInUse(): Promise<EquipmentId[]> {
  const profile = await getProfile();
  const db = getDb();
  const recent = await db.select({ workoutId: schema.workoutResults.workoutId, at: schema.workoutResults.createdAt }).from(schema.workoutResults).orderBy(desc(schema.workoutResults.createdAt)).limit(60);
  const ids = new Set(recent.filter((r) => r.at > Date.now() - 60 * DAY_MS).map((r) => r.workoutId));
  const rows = ids.size ? await db.select({ id: schema.workouts.id, equipment: schema.workouts.equipmentJson }).from(schema.workouts) : [];
  return [...new Set([...profileEquipment(profile), ...rows.filter((w) => ids.has(w.id)).flatMap((w) => parseJsonArray(w.equipment) as EquipmentId[])])];
}

/**
 * Two sessions in a row that were too easy ask for more; one that was too hard asks for less. In the
 * order they were trained, whenever they were rated. A note without a rating is no answer.
 */
async function pushFromFeedback(before: number): Promise<-1 | 0 | 1> {
  const rows = await getDb()
    .select({ intensity: schema.postWorkoutFeedback.intensity })
    .from(schema.postWorkoutFeedback)
    .innerJoin(schema.workoutResults, eq(schema.workoutResults.sessionId, schema.postWorkoutFeedback.sessionId))
    .where(and(lt(schema.workoutResults.createdAt, before), isNotNull(schema.postWorkoutFeedback.intensity)))
    .orderBy(desc(schema.workoutResults.createdAt))
    .limit(2);
  if (rows[0]?.intensity === 'too_hard') return -1;
  return rows.length === 2 && rows.every((r) => r.intensity === 'too_easy') ? 1 : 0;
}

export async function dailyPrefs(at: Date = new Date()): Promise<DailyPrefs> {
  const startOfToday = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  const [profile, equipment, push, painAt] = await Promise.all([getProfile(), equipmentInUse(), pushFromFeedback(startOfToday), lastPainAt()]);
  const athlete = parseAthlete(profile?.restrictions);
  return {
    level: (profile?.level ?? 'intermediate') as Difficulty,
    minutes: profile?.typicalMinutes || 15,
    equipment,
    neck: useSettings.getState().neckFriendly,
    push,
    painAt,
    ...(athlete && {
      week: { days: athlete.days, goal: isGoal(profile?.goal) ? profile.goal : 'general_fitness' },
      limits: { areas: athlete.areas, needs: athlete.needs },
      easy: isEasingIn(athlete, at.getTime()),
    }),
  };
}

const dayAfter = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, 12);

/** What the days after `at` are planned with: how today felt counts from tomorrow on. */
export const prefsAhead = (at: Date = new Date()): Promise<DailyPrefs> => dailyPrefs(dayAfter(at));

export interface NextUp {
  plan: DailyPlan;
  /** "Tomorrow", or the weekday when there are days off in between. */
  when: string;
}
/** Who is coming next, with everything known by now: tomorrow, or on the next training day. */
export async function getNextUp(at: Date = new Date()): Promise<NextUp> {
  const prefs = await prefsAhead(at);
  let date = dayAfter(at);
  for (let i = 1; i < 7 && planDay(date, prefs).off; i++) date = dayAfter(date);
  const plan = planDay(date, prefs);
  const tomorrow = localDateKey(dayAfter(at)) === plan.date;
  return { plan, when: tomorrow ? 'Tomorrow' : date.toLocaleDateString('en-US', { weekday: 'long' }) };
}

export interface Daily {
  plan: DailyPlan;
  prefs: DailyPrefs;
  stages: SessionStage[];
  next: SessionStage | null;
}

/** Workouts with a counted result on that local day. */
export async function finishedOn(at: Date): Promise<Set<string>> {
  const rows = await getDb()
    .select({ workoutId: schema.workoutResults.workoutId, at: schema.workoutResults.createdAt })
    .from(schema.workoutResults)
    .where(eq(schema.workoutResults.isAbandoned, false))
    .orderBy(desc(schema.workoutResults.createdAt))
    .limit(30);
  const day = localDateKey(at);
  return new Set(rows.filter((r) => localDateKey(new Date(r.at)) === day).map((r) => r.workoutId));
}

/** Today's session: the plan with the athlete's own choice applied and the finished parts ticked off. */
export async function getDaily(at: Date = new Date()): Promise<Daily> {
  const [prefs, pick, done] = await Promise.all([dailyPrefs(at), readPick(localDateKey(at)), finishedOn(at)]);
  const beaten = !!pick && done.has(pick.workoutId);
  let plan = planDay(at, prefs);
  const fits = (id: string) => plan.options.includes(id) || (!!pick?.extra && !!plan.extra?.includes(id));
  // Saying the neck is fine widens the choice from tomorrow on; whoever was picked while it was on stays today.
  // Everything else that changed since (limits, equipment, pain) still counts: only the neck setting is put back.
  const careful = pick?.neck && !prefs.neck ? planDay(at, { ...prefs, neck: true }) : null;
  const fromNeckFriendlyDay = (id: string) => !!careful && (careful.options.includes(id) || (!!pick?.extra && !!careful.extra?.includes(id)));
  // What hurt during today's monster softens the days after it, not the one it was beaten on.
  if (beaten && !fits(pick.workoutId)) plan = planDay(at, { ...prefs, painAt: null });
  if (pick && (beaten || fits(pick.workoutId) || fromNeckFriendlyDay(pick.workoutId))) {
    // A fight asked for on a day off stays a fight, even when the wider cast would have offered somebody else.
    const extra = pick.extra && !fits(pick.workoutId) && !beaten ? [pick.workoutId, ...(plan.extra ?? [])] : plan.extra;
    plan = { ...plan, extra, workoutId: pick.workoutId, partialKey: pick.partialKey ?? dailySize(pick.workoutId, prefs) };
  } else {
    await savePick({ date: plan.date, workoutId: plan.workoutId, neck: prefs.neck });
  }
  const stages = sessionStages(plan, done);
  return { plan, prefs, stages, next: nextStage(stages) };
}

/** Sends today's monster home and brings the next one that fits the day. */
export async function swapDaily(daily: Daily): Promise<void> {
  const { workoutId, date } = daily.plan;
  const list = isExtra(daily.plan) ? daily.plan.extra! : daily.plan.options;
  await savePick({ date, workoutId: list[(list.indexOf(workoutId) + 1) % list.length], extra: isExtra(daily.plan), neck: daily.prefs.neck });
}

/** A day off on which the athlete asked for a fight anyway. */
export const isExtra = (plan: DailyPlan): boolean => !!plan.extra?.includes(plan.workoutId);

/** Turns a day off into a fight, or back again. */
export async function setExtra(daily: Daily, fight: boolean): Promise<void> {
  const [first] = fight ? (daily.plan.extra ?? []) : daily.plan.options;
  if (first) await savePick({ date: daily.plan.date, workoutId: first, extra: fight, neck: daily.prefs.neck });
}

export async function setDailySize(daily: Daily, partialKey: PartialKey): Promise<void> {
  // The same monster in another size: it keeps the neck setting it was picked under.
  const neck = (await readPick(daily.plan.date))?.neck ?? daily.prefs.neck;
  await savePick({ date: daily.plan.date, workoutId: daily.plan.workoutId, partialKey, extra: isExtra(daily.plan), neck });
}

export async function addBand(): Promise<void> {
  const owned = profileEquipment(await getProfile());
  await updateProfile({ equipmentJson: JSON.stringify([...new Set([...owned, 'band'])]) });
  useSettings.getState().touch();
}

export interface WeekDay {
  date: Date;
  key: string;
  plan: DailyPlan;
  /** What was trained that day, the race first; null when nothing was. */
  doneId: string | null;
  /** 'before': the app was not on this device yet, so nothing was missed. */
  state: 'done' | 'missed' | 'today' | 'ahead' | 'off' | 'before';
}

/** The whole week at a glance: what was beaten, what is on today, and who is coming. */
export async function getWeek(daily: Daily, at: Date = new Date()): Promise<WeekDay[]> {
  const dates = weekDates(at, useSettings.getState().weekStartsOn);
  const from = new Date(dates[0]).setHours(0, 0, 0, 0);
  const db = getDb();
  const rows = (
    await db
      .select({ workoutId: schema.workoutResults.workoutId, at: schema.workoutResults.createdAt, kind: schema.workouts.kind })
      .from(schema.workoutResults)
      .leftJoin(schema.workouts, eq(schema.workouts.id, schema.workoutResults.workoutId))
      .where(eq(schema.workoutResults.isAbandoned, false))
      .orderBy(desc(schema.workoutResults.createdAt))
      .limit(80)
  ).filter((r) => r.at >= from);
  const today = localDateKey(at);
  const [later, profile] = await Promise.all([prefsAhead(at), getProfile()]);
  const joined = localDateKey(new Date(profile?.createdAt ?? 0));
  return dates.map((date) => {
    const key = localDateKey(date);
    const plan = key === today ? daily.plan : planDay(date, key > today ? later : daily.prefs);
    const done = rows.filter((r) => localDateKey(new Date(r.at)) === key);
    const main = done.find((r) => r.workoutId === plan.workoutId) ?? done.find((r) => r.kind === 'benchmark') ?? done.find((r) => r.kind === 'flow');
    return { date, key, plan, doneId: main?.workoutId ?? null, state: main ? 'done' : key === today ? 'today' : plan.off ? 'off' : key < joined ? 'before' : key < today ? 'missed' : 'ahead' };
  });
}
