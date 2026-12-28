import { desc, eq, lt } from 'drizzle-orm';
import { dailySize, localDateKey, nextStage, planDay, sessionStages, weekDates, type DailyPlan, type DailyPrefs, type SessionStage } from '../content/daily';
import type { EquipmentId } from '../content/types';
import { getDb } from '../db/client';
import { getMetaValue, getProfile, parseJsonArray, profileEquipment, setMetaValue, updateProfile } from '../db/repository';
import * as schema from '../db/schema';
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
async function equipmentInUse(): Promise<EquipmentId[]> {
  const profile = await getProfile();
  const db = getDb();
  const recent = await db.select({ workoutId: schema.workoutResults.workoutId, at: schema.workoutResults.createdAt }).from(schema.workoutResults).orderBy(desc(schema.workoutResults.createdAt)).limit(60);
  const ids = new Set(recent.filter((r) => r.at > Date.now() - 60 * DAY_MS).map((r) => r.workoutId));
  const rows = ids.size ? await db.select({ id: schema.workouts.id, equipment: schema.workouts.equipmentJson }).from(schema.workouts) : [];
  return [...new Set([...profileEquipment(profile), ...rows.filter((w) => ids.has(w.id)).flatMap((w) => parseJsonArray(w.equipment) as EquipmentId[])])];
}

/** Two sessions in a row that were too easy ask for more; one that was too hard asks for less. */
async function pushFromFeedback(before: number): Promise<-1 | 0 | 1> {
  const rows = await getDb()
    .select({ intensity: schema.postWorkoutFeedback.intensity })
    .from(schema.postWorkoutFeedback)
    .where(lt(schema.postWorkoutFeedback.createdAt, before))
    .orderBy(desc(schema.postWorkoutFeedback.createdAt))
    .limit(2);
  if (rows[0]?.intensity === 'too_hard') return -1;
  return rows.length === 2 && rows.every((r) => r.intensity === 'too_easy') ? 1 : 0;
}

export async function dailyPrefs(at: Date = new Date()): Promise<DailyPrefs> {
  const startOfToday = new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();
  const [profile, equipment, push, painAt] = await Promise.all([getProfile(), equipmentInUse(), pushFromFeedback(startOfToday), lastPainAt()]);
  return {
    level: (profile?.level ?? 'intermediate') as Difficulty,
    minutes: profile?.typicalMinutes || 15,
    equipment,
    neck: useSettings.getState().neckFriendly,
    push,
    painAt,
  };
}

const dayAfter = (at: Date) => new Date(at.getFullYear(), at.getMonth(), at.getDate() + 1, 12);

/** What the days after `at` are planned with: how today felt counts from tomorrow on. */
export const prefsAhead = (at: Date = new Date()): Promise<DailyPrefs> => dailyPrefs(dayAfter(at));

/** Who is coming tomorrow, with everything known by now. */
export async function getTomorrow(at: Date = new Date()): Promise<DailyPlan> {
  return planDay(dayAfter(at), await prefsAhead(at));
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
  // What hurt during today's monster softens the days after it, not the one it was beaten on.
  if (beaten && !plan.options.includes(pick.workoutId)) plan = planDay(at, { ...prefs, painAt: null });
  if (pick && (beaten || plan.options.includes(pick.workoutId))) {
    plan = { ...plan, workoutId: pick.workoutId, partialKey: pick.partialKey ?? dailySize(pick.workoutId, prefs) };
  } else {
    await savePick({ date: plan.date, workoutId: plan.workoutId });
  }
  const stages = sessionStages(plan, done);
  return { plan, prefs, stages, next: nextStage(stages) };
}

/** Sends today's monster home and brings the next one that fits the day. */
export async function swapDaily(daily: Daily): Promise<void> {
  const { options, workoutId, date } = daily.plan;
  const next = options[(options.indexOf(workoutId) + 1) % options.length];
  await savePick({ date, workoutId: next });
}

export async function setDailySize(daily: Daily, partialKey: PartialKey): Promise<void> {
  await savePick({ date: daily.plan.date, workoutId: daily.plan.workoutId, partialKey });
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
  state: 'done' | 'missed' | 'today' | 'ahead';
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
  const later = await prefsAhead(at);
  return dates.map((date) => {
    const key = localDateKey(date);
    const plan = key === today ? daily.plan : planDay(date, key > today ? later : daily.prefs);
    const done = rows.filter((r) => localDateKey(new Date(r.at)) === key);
    const main = done.find((r) => r.workoutId === plan.workoutId) ?? done.find((r) => r.kind === 'benchmark') ?? done.find((r) => r.kind === 'flow');
    return { date, key, plan, doneId: main?.workoutId ?? null, state: main ? 'done' : key === today ? 'today' : key < today ? 'missed' : 'ahead' };
  });
}
