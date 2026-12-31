import { and, asc, eq, inArray } from 'drizzle-orm';
import { localDateKey, specialDay, themeOn } from '../content/daily';
import { dareById, dareFor, type Dare } from '../content/dares';
import { hatsFor, type Hat, type HatProgress } from '../content/hats';
import { STICKERS, stickerById, type Sticker, type StickerEvidence } from '../content/stickers';
import { getDb, withTransaction, type Db } from '../db/client';
import { getMetaValue, setMetaValue } from '../db/repository';
import * as schema from '../db/schema';
import { withSwaps } from '../domain/body';
import { readFacts, readRace, type SessionFacts, type StoredEvent } from '../domain/facts';
import { createId } from '../domain/id';
import { betterMedal, hasMedals, medalFor, medalTargets, missingFor, nextMedal, type Medal, type MedalTargets } from '../domain/medals';
import { isPbEligible, type OpponentCheckpoint } from '../domain/rematch';
import type { ActiveWorkoutState, PartialKey, ScoreType, WorkoutFormat, WorkoutStructure } from '../domain/types';
import { limitsFor } from './athleteService';
import { pickedOn } from './dailyService';
import { toScore } from './sessionService';

/**
 * Medals, dares, stickers and hats. Medals are always worked out from the results. The rest is
 * written into the session's own event log, so it travels with a backup and goes away with the
 * session it was earned in.
 */
const DARE_TAKEN = 'DareTaken';
const DARE_DONE = 'DareDone';
const SETTLED = 'RewardsSettled';
const HAUL = 'rewards.haul';
/** Written by the fight itself when a set beats the best one so far. */
export const CRITICAL = 'CriticalHit';

const DAY_MS = 86_400_000;
/** Sessions this close together are one training, whatever the calendar says. */
const EVENING_MS = 3 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

interface Record_ {
  result: schema.ResultRow;
  kind: string;
  format: WorkoutFormat;
  custom: boolean;
  partial: PartialKey;
  targets: MedalTargets | null;
  medal: Medal | null;
}

/** Parsed once per size: a structure never changes under a result. */
const structures = new Map<string, { json: string; structure: WorkoutStructure; targets: MedalTargets | null }>();

function structureOf(variant: { id: string; structureJson: string }) {
  const known = structures.get(variant.id);
  if (known?.json === variant.structureJson) return known;
  const structure = JSON.parse(variant.structureJson) as WorkoutStructure;
  const entry = { json: variant.structureJson, structure, targets: medalTargets(structure) };
  structures.set(variant.id, entry);
  return entry;
}

const chunks = <T>(list: T[], size = 200): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

function parseState(json: string): ActiveWorkoutState | null {
  try {
    return JSON.parse(json) as ActiveWorkoutState;
  } catch {
    return null;
  }
}

/** What was swapped for what, by session. A finished session never changes. */
const swapped = new Map<string, Record<string, string>>();

/** Every result with its medal, oldest first. */
async function loadRecords(workoutId?: string): Promise<Record_[]> {
  const db = getDb();
  const { workoutResults: r, workouts: w, workoutVariants: v, workoutSessions: s } = schema;
  const rows = await db
    .select({ result: r, kind: w.kind, format: w.format, source: w.source })
    .from(r)
    .leftJoin(w, eq(w.id, r.workoutId))
    .where(workoutId ? eq(r.workoutId, workoutId) : undefined)
    .orderBy(asc(r.createdAt));
  const variants = new Map<string, { partial: PartialKey } & ReturnType<typeof structureOf>>();
  for (const ids of chunks([...new Set(rows.map((x) => x.result.workoutVariantId))])) {
    const found = await db.select({ id: v.id, partialKey: v.partialKey, structureJson: v.structureJson }).from(v).where(inArray(v.id, ids));
    for (const row of found) variants.set(row.id, { partial: row.partialKey as PartialKey, ...structureOf(row) });
  }
  // Scaled attempts are judged by the movements that were really done.
  for (const ids of chunks(rows.filter((x) => x.result.scalingCategory !== 'rx' && x.result.isComplete && !swapped.has(x.result.sessionId)).map((x) => x.result.sessionId), 50)) {
    for (const row of await db.select({ id: s.id, state: s.currentStateJson }).from(s).where(inArray(s.id, ids))) swapped.set(row.id, parseState(row.state)?.exerciseSwaps ?? {});
  }
  return rows.map(({ result, kind, format, source }) => {
    const variant = variants.get(result.workoutVariantId);
    const swaps = swapped.get(result.sessionId);
    const targets = !variant || !hasMedals(kind) ? null : swaps && Object.keys(swaps).length ? medalTargets(variant.structure, swaps) : variant.targets;
    return {
      result,
      kind: kind ?? 'benchmark',
      format: (format ?? variant?.structure.format ?? 'fixed_rounds') as WorkoutFormat,
      custom: source === 'custom',
      partial: variant?.partial ?? 'full',
      targets,
      medal: medalFor(toScore(result), targets),
    };
  });
}

// ---------------------------------------------------------------------------
// Medals
// ---------------------------------------------------------------------------

export interface MedalCase {
  /** The best one, in any size. */
  best: Medal;
  sizes: Partial<Record<PartialKey, Medal>>;
}

/** The best medal of every monster that has one, by workout id. */
export async function getMedals(): Promise<Map<string, MedalCase>> {
  const out = new Map<string, MedalCase>();
  for (const { result, partial, medal } of await loadRecords()) {
    if (!medal) continue;
    const at = out.get(result.workoutId) ?? { best: medal, sizes: {} };
    at.best = betterMedal(at.best, medal)!;
    at.sizes[partial] = betterMedal(at.sizes[partial] ?? null, medal)!;
    out.set(result.workoutId, at);
  }
  return out;
}

export async function getMedalCase(workoutId: string): Promise<MedalCase | null> {
  let out: MedalCase | null = null;
  for (const { partial, medal } of await loadRecords(workoutId)) {
    if (!medal) continue;
    out ??= { best: medal, sizes: {} };
    out.best = betterMedal(out.best, medal)!;
    out.sizes[partial] = betterMedal(out.sizes[partial] ?? null, medal)!;
  }
  return out;
}

export interface Grudge {
  workoutId: string;
  /** The size it was last fought in. */
  partial: PartialKey;
  medal: Medal;
  targets: MedalTargets;
  /** Seconds or reps between the best attempt and that medal. */
  missing: number;
}

/** A monster beaten yesterday may rest; after that it is fair game again. */
const TRUCE_MS = 2 * DAY_MS;
/** Further away than this share of the target, a medal is not an invitation. */
const IN_REACH = 0.5;

/** Fights worth another go: the ones where the next medal is closest come first. */
export async function getGrudges(limit = 8, at = Date.now()): Promise<Grudge[]> {
  const fights = new Map<string, Record_[]>();
  for (const r of await loadRecords()) {
    if (!r.targets || !isPbEligible(toScore(r.result))) continue;
    fights.set(r.result.workoutId, [...(fights.get(r.result.workoutId) ?? []), r]);
  }
  const out: (Grudge & { share: number })[] = [];
  for (const [workoutId, all] of fights) {
    const last = all[all.length - 1];
    if (at - last.result.createdAt < TRUCE_MS) continue;
    const same = all.filter((r) => r.partial === last.partial);
    const medal = nextMedal(same.reduce<Medal | null>((best, r) => betterMedal(best, r.medal), null));
    if (!medal) continue;
    const [closest] = same.map((r) => ({ targets: r.targets!, missing: missingFor(toScore(r.result), r.targets!, medal) })).sort((a, b) => a.missing / a.targets[medal] - b.missing / b.targets[medal]);
    const share = closest.missing / closest.targets[medal];
    if (share <= IN_REACH) out.push({ workoutId, partial: last.partial, medal, ...closest, share });
  }
  return out.sort((a, b) => a.share - b.share).slice(0, limit).map(({ share: _share, ...grudge }) => grudge);
}

// ---------------------------------------------------------------------------
// Dares
// ---------------------------------------------------------------------------

type EventRow = typeof schema.workoutSessionEvents.$inferSelect;
const payloadOf = (e: Pick<EventRow, 'payloadJson'>): Record<string, unknown> => {
  try {
    return JSON.parse(e.payloadJson) as Record<string, unknown>;
  } catch {
    return {};
  }
};

const eventsOf = (type: string) => getDb().select().from(schema.workoutSessionEvents).where(eq(schema.workoutSessionEvents.type, type)).orderBy(asc(schema.workoutSessionEvents.createdAt));

const record = (sessionId: string, type: string, payload: Record<string, unknown>, at = Date.now()) =>
  getDb().insert(schema.workoutSessionEvents).values({ id: createId(), sessionId, type, payloadJson: JSON.stringify(payload), elapsedActiveMs: 0, createdAt: at });

/** A dare about push-ups is no use to somebody whose push-ups were swapped for something else. */
const asDone = async <W extends { structure: WorkoutStructure }>(workout: W): Promise<W> => ({ ...workout, structure: withSwaps(workout.structure, (await limitsFor(workout.structure)).swaps) });

/** Remembers what was dared when the day's monster is fought, so midnight or a swap cannot change it. */
export async function takeDare(sessionId: string, workout: { id: string; kind?: string | null; structure: WorkoutStructure }, at: Date = new Date()): Promise<Dare | null> {
  const date = localDateKey(at);
  if ((await pickedOn(date)) !== workout.id) return null;
  if ((await daresDone()).dates.has(date)) return null;
  const dare = dareFor(date, await asDone(workout));
  await record(sessionId, DARE_TAKEN, { dare: dare.id, date });
  return dare;
}

/** What this session was dared to do, if it is the day's fight. */
export async function dareOf(sessionId: string): Promise<Dare | null> {
  const e = schema.workoutSessionEvents;
  const [taken] = await getDb().select().from(e).where(and(eq(e.sessionId, sessionId), eq(e.type, DARE_TAKEN))).limit(1);
  return taken ? dareById(String(payloadOf(taken).dare)) : null;
}

export interface DareTally {
  /** One a day at most. */
  count: number;
  dates: Set<string>;
}

export async function daresDone(): Promise<DareTally> {
  const dates = new Set((await eventsOf(DARE_DONE)).map((e) => String(payloadOf(e).date)));
  return { count: dates.size, dates };
}

export type DareState =
  /** Seen by the app, or confirmed by the athlete. */
  | 'done'
  /** The app looked, and no. */
  | 'missed'
  /** Only the athlete knows. */
  | 'ask'
  /** The rest of the day's session is still ahead. */
  | 'open';

export interface DareOutcome {
  dare: Dare;
  date: string;
  state: DareState;
}

async function dareOutcome(sessionId: string): Promise<DareOutcome | null> {
  const db = getDb();
  const e = schema.workoutSessionEvents;
  const own = await db.select().from(e).where(and(eq(e.sessionId, sessionId), inArray(e.type, [DARE_TAKEN, DARE_DONE])));
  // The last course of the day shares its moment with the dare it finished.
  const [result] = await db.select({ at: schema.workoutResults.createdAt }).from(schema.workoutResults).where(eq(schema.workoutResults.sessionId, sessionId)).limit(1);
  const done = own.find((x) => x.type === DARE_DONE) ?? (result && (await db.select().from(e).where(and(eq(e.type, DARE_DONE), eq(e.createdAt, result.at))).limit(1))[0]);
  const taken = done ?? own.find((x) => x.type === DARE_TAKEN);
  if (!taken) return null;
  const { dare: id, date } = payloadOf(taken) as { dare: string; date: string };
  const dare = dareById(id);
  if (!dare) return null;
  return { dare, date, state: done ? 'done' : !dare.check ? 'ask' : dare.id === 'three-courses' && (date === localDateKey() || (result && Date.now() - result.at <= EVENING_MS)) ? 'open' : 'missed' };
}

export interface DareToday extends Omit<DareOutcome, 'state'> {
  /** 'new': the day's monster is still standing. */
  state: DareState | 'new';
  /** The fight it was settled in, once there was one. */
  sessionId: string | null;
  hats: HatProgress;
}

/** The dare that goes with the day's monster, or null for any other workout. Pass the full size: the smaller ones share its dare. */
export async function dareToday(workout: { id: string; kind?: string | null; structure: WorkoutStructure }, at: Date = new Date()): Promise<DareToday | null> {
  const date = localDateKey(at);
  if ((await pickedOn(date)) !== workout.id) return null;
  const hats = hatsFor((await daresDone()).count);
  const fought = [...new Set((await eventsOf(DARE_TAKEN)).filter((e) => payloadOf(e).date === date).map((e) => e.sessionId))].reverse();
  const finished = fought.length
    ? new Set((await getDb().select({ id: schema.workoutResults.sessionId }).from(schema.workoutResults).where(and(inArray(schema.workoutResults.sessionId, fought), eq(schema.workoutResults.isComplete, true)))).map((r) => r.id))
    : new Set<string>();
  for (const sessionId of fought) {
    const outcome = finished.has(sessionId) ? await dareOutcome(sessionId) : null;
    if (outcome) return { ...outcome, sessionId, hats };
  }
  return { dare: dareFor(date, await asDone(workout)), date, state: 'new', sessionId: null, hats };
}

/** The athlete says the silly one happened. */
export async function confirmDare(sessionId: string): Promise<void> {
  const outcome = await dareOutcome(sessionId);
  if (outcome?.state !== 'ask') return;
  await record(sessionId, DARE_DONE, { dare: outcome.dare.id, date: outcome.date });
  const { count } = await daresDone();
  const daredevil = stickerById('daredevil');
  if (daredevil && count >= 10 && !(await getStickers()).has(daredevil.id)) await record(sessionId, SETTLED, { stickers: [daredevil.id] });
}

// ---------------------------------------------------------------------------
// Stickers
// ---------------------------------------------------------------------------

export interface EarnedSticker {
  at: number;
  sessionId: string;
}

export async function getStickers(): Promise<Map<string, EarnedSticker>> {
  const out = new Map<string, EarnedSticker>();
  for (const e of await eventsOf(SETTLED)) {
    for (const id of (payloadOf(e).stickers as string[] | undefined) ?? []) if (!out.has(id)) out.set(id, { at: e.createdAt, sessionId: e.sessionId });
  }
  return out;
}

interface Log {
  events: Map<string, StoredEvent[]>;
  checkpoints: Map<string, OpponentCheckpoint[]>;
  sessions: Map<string, schema.SessionRow>;
}

async function loadLogs(sessionIds: string[]): Promise<Log> {
  const db = getDb();
  const log: Log = { events: new Map(), checkpoints: new Map(), sessions: new Map() };
  const push = <T>(map: Map<string, T[]>, key: string, value: T) => void (map.get(key)?.push(value) ?? map.set(key, [value]));
  for (const ids of chunks([...new Set(sessionIds)], 40)) {
    for (const s of await db.select().from(schema.workoutSessions).where(inArray(schema.workoutSessions.id, ids))) log.sessions.set(s.id, s);
    for (const e of await db.select().from(schema.workoutSessionEvents).where(inArray(schema.workoutSessionEvents.sessionId, ids))) push(log.events, e.sessionId, { type: e.type, elapsedActiveMs: e.elapsedActiveMs, payload: payloadOf(e) });
    for (const c of await db.select().from(schema.workoutCheckpoints).where(inArray(schema.workoutCheckpoints.sessionId, ids)).orderBy(asc(schema.workoutCheckpoints.elapsedActiveMs))) {
      push(log.checkpoints, c.sessionId, { checkpointKey: c.checkpointKey, label: c.label, elapsedActiveMs: c.elapsedActiveMs, reps: c.reps });
    }
  }
  return log;
}

const NO_FACTS: SessionFacts = { rounds: [], even: false, pauses: 0, rests: 0, restsSkipped: 0, countable: 0, counted: 0, windows: 0, clean: false };

/**
 * Judges every session nobody has looked at yet, oldest first: its dare, then its stickers. Normally
 * that is the one that just ended; after an update or a restored backup it is the whole history.
 */
async function settleAll(): Promise<void> {
  const settled = new Set((await eventsOf(SETTLED)).map((e) => e.sessionId));
  const records = await loadRecords();
  const fresh = records.filter((r) => !settled.has(r.result.sessionId));
  if (fresh.length === 0) return;

  const bySession = new Map(records.map((r) => [r.result.sessionId, r]));
  const finishedFresh = fresh.filter((r) => r.result.isComplete).map((r) => r.result.sessionId);
  const log = await loadLogs(finishedFresh);
  const rivals = [...log.sessions.values()].flatMap((s) => (s.opponentSessionId && bySession.has(s.opponentSessionId) ? [s.opponentSessionId] : []));
  const past = await loadLogs(rivals.filter((id) => !log.sessions.has(id)));
  const taken = (await eventsOf(DARE_TAKEN)).map((e) => ({ sessionId: e.sessionId, ...(payloadOf(e) as { dare: string; date: string }) }));
  const dares = (await daresDone()).dates;
  const have = new Set((await getStickers()).keys());

  const beaten = new Set<string>();
  const fled = new Set<string>();
  const formats = new Set<string>();
  const themes = new Set<string>();
  const golds = new Set<string>();
  const wins = new Map<string, number>();
  const trained: { at: number; date: string; kind: string }[] = [];
  /** Warm-up, fight and cool-down of one day, or of one long evening. */
  const threeCourses = (date: string, near: number) => {
    const kinds = new Set<string>();
    for (let i = trained.length - 1; i >= 0 && (trained[i].date >= date || near - trained[i].at <= EVENING_MS); i--) {
      if (trained[i].date === date || Math.abs(near - trained[i].at) <= EVENING_MS) kinds.add(trained[i].kind);
    }
    return ['warmup', 'benchmark', 'cooldown'].every((k) => kinds.has(k));
  };
  let reps = 0;
  let lastAt: number | null = null;
  const writes: { sessionId: string; type: string; payload: Record<string, unknown>; at: number }[] = [];

  for (const r of records) {
    const { result } = r;
    const id = result.workoutId;
    const at = new Date(result.createdAt);
    const date = localDateKey(at);
    const finished = result.isComplete && !result.isAbandoned;
    const away = lastAt === null ? null : (result.createdAt - lastAt) / DAY_MS;
    const fledBefore = fled.has(id);
    lastAt = result.createdAt;
    reps += result.totalReps ?? 0;
    let courses = false;
    if (finished) {
      const fight = r.kind === 'benchmark';
      beaten.add(id);
      formats.add(r.format);
      wins.set(id, (wins.get(id) ?? 0) + 1);
      if (r.medal === 'gold') golds.add(id);
      if (fight || r.kind === 'flow') {
        const theme = themeOn(at, id);
        if (theme) themes.add(theme);
      }
      trained.push({ at: result.createdAt, date, kind: r.kind });
      courses = threeCourses(date, result.createdAt);
    } else fled.add(id);
    if (settled.has(result.sessionId)) continue;

    const stickers: string[] = [];
    if (finished) {
      const session = log.sessions.get(result.sessionId);
      const state = session && parseState(session.currentStateJson);
      const mine = log.checkpoints.get(result.sessionId) ?? [];
      const facts = state ? readFacts(state, log.events.get(result.sessionId) ?? [], mine) : NO_FACTS;
      const rival = session?.opponentSessionId ? bySession.get(session.opponentSessionId) : undefined;
      const race = rival
        ? readRace(
            { checkpoints: mine, ms: result.completionMs, reps: result.scoreReps },
            { checkpoints: (log.checkpoints.get(rival.result.sessionId) ?? past.checkpoints.get(rival.result.sessionId)) ?? [], ms: rival.result.completionMs, reps: rival.result.scoreReps },
            (result.scoreType as ScoreType) ?? 'time',
          )
        : null;

      for (const t of taken) {
        // A cool-down can finish the dare its fight started, even with midnight in between.
        const fought = bySession.get(t.sessionId)?.result.createdAt ?? NaN;
        const own = t.sessionId === result.sessionId || (t.dare === 'three-courses' && (t.date === date || Math.abs(result.createdAt - fought) <= EVENING_MS));
        if (!own || dares.has(t.date) || !dareById(t.dare)?.check?.({ facts, medal: r.medal, courses: threeCourses(t.date, fought) })) continue;
        dares.add(t.date);
        writes.push({ sessionId: t.sessionId, type: DARE_DONE, payload: { dare: t.dare, date: t.date }, at: result.createdAt });
      }

      const evidence: StickerEvidence = {
        workout: { id, kind: r.kind, format: r.format, custom: r.custom, partial: r.partial },
        finished,
        facts,
        race,
        medal: r.medal,
        at,
        activeMs: result.completionMs,
        so: {
          beaten,
          wins: wins.get(id) ?? 0,
          golds: golds.size,
          formats,
          reps,
          dares: [...dares].filter((d) => d <= date).length,
          themes,
          away,
          fled: fledBefore,
          courses,
          party: specialDay(at)?.workout === id.replace(/^w-/, ''),
        },
      };
      for (const s of STICKERS) {
        if (have.has(s.id) || !s.check(evidence)) continue;
        have.add(s.id);
        stickers.push(s.id);
      }
    }
    writes.push({ sessionId: result.sessionId, type: SETTLED, payload: { stickers }, at: result.createdAt });
  }
  await withTransaction(async (tx) => {
    for (const w of writes) await tx.insert(schema.workoutSessionEvents).values({ id: createId(), sessionId: w.sessionId, type: w.type, payloadJson: JSON.stringify(w.payload), elapsedActiveMs: 0, createdAt: w.at });
  });
  if (settled.size === 0 && fresh.length > 1) await setMetaValue(HAUL, 'new');
}

export interface Haul {
  medals: number;
  stickers: number;
}

/** What a history from before there were medals turned out to be worth. Told once: the second time it is no news. */
export async function takeHaul(): Promise<Haul | null> {
  if ((await getMetaValue(HAUL)) !== 'new') return null;
  await setMetaValue(HAUL, 'told');
  const haul = { medals: (await getMedals()).size, stickers: (await getStickers()).size };
  return haul.medals + haul.stickers > 0 ? haul : null;
}

let running: Promise<void> | null = null;
let queued: Promise<void> | null = null;

/**
 * Safe to call from anywhere and as often as you like. A run under way may have read the results
 * before the newest one was saved, so later callers share a second run right behind it.
 */
export function settleRewards(): Promise<void> {
  if (running) {
    queued ??= running
      .catch(() => undefined)
      .then(() => {
        queued = null;
        return settleRewards();
      });
    return queued;
  }
  running = settleAll().finally(() => {
    running = null;
  });
  return running;
}

/** Resolves once nobody is judging anything, or about to. */
export async function settlingDone(): Promise<void> {
  while (running || queued) await (queued ?? running)?.catch(() => undefined);
}

/**
 * The reps of this session were put right, so it is judged again on the new number. What the
 * athlete swore to stays, and so does a dare that took more than one session.
 */
export async function forgetVerdict(tx: Db, sessionId: string): Promise<void> {
  const e = schema.workoutSessionEvents;
  const own = await tx.select().from(e).where(and(eq(e.sessionId, sessionId), inArray(e.type, [SETTLED, DARE_DONE])));
  const stale = own.filter((x) => {
    const { dare } = payloadOf(x);
    return x.type === SETTLED || (dare !== 'three-courses' && !!dareById(String(dare))?.check);
  });
  if (stale.length) await tx.delete(e).where(inArray(e.id, stale.map((x) => x.id)));
}

// ---------------------------------------------------------------------------
// What a session brought home
// ---------------------------------------------------------------------------

export interface Rewards {
  targets: MedalTargets | null;
  medal: Medal | null;
  /** The best medal of this monster in this size before today. */
  before: Medal | null;
  dare: DareOutcome | null;
  stickers: Sticker[];
  /** Critical hits landed in this fight. */
  crits: number;
  /** Work time of every finished round in ms, rests left out. */
  rounds: number[];
  hats: HatProgress;
  /** The hat this session's dare unlocked. */
  newHat: Hat | null;
}

export async function getRewards(sessionId: string): Promise<Rewards | null> {
  await settleRewards();
  const result = (await getDb().select().from(schema.workoutResults).where(eq(schema.workoutResults.sessionId, sessionId)).limit(1))[0];
  if (!result) return null;
  const records = await loadRecords(result.workoutId);
  const at = records.findIndex((r) => r.result.sessionId === sessionId);
  const mine = records[at];
  const before = records.slice(0, at).filter((r) => r.partial === mine.partial).reduce<Medal | null>((best, r) => betterMedal(best, r.medal), null);
  const stickers = [...(await getStickers())].filter(([, s]) => s.sessionId === sessionId).flatMap(([id]) => stickerById(id) ?? []);
  const dare = result.isComplete ? await dareOutcome(sessionId) : null;
  const e = schema.workoutSessionEvents;
  const crits = await getDb().select({ id: e.id }).from(e).where(and(eq(e.sessionId, sessionId), eq(e.type, CRITICAL)));
  const log = await loadLogs([sessionId]);
  const session = log.sessions.get(sessionId);
  const state = session && parseState(session.currentStateJson);
  const { rounds } = state ? readFacts(state, log.events.get(sessionId) ?? [], log.checkpoints.get(sessionId) ?? []) : NO_FACTS;
  const { count, dates } = await daresDone();
  const hats = hatsFor(count);
  // Dares are one a day, so the dare of this date was number so-and-so.
  const nth = dare?.state === 'done' ? [...dates].filter((d) => d <= dare.date).length : 0;
  return { targets: mine.targets, medal: mine.medal, before, dare, stickers, crits: crits.length, rounds, hats, newHat: hats.unlocked.find((h) => h.from === nth) ?? null };
}
