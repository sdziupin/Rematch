import { desc, eq, inArray } from 'drizzle-orm';
import { WORKOUT_SEEDS } from '../content/seed';
import { getDb } from '../db/client';
import { hashString } from '../db/contentSync';
import { getMetaValue, getProfile, listExercises, parseJsonArray, profileEquipment, setMetaValue } from '../db/repository';
import * as schema from '../db/schema';
import { parseAthlete } from '../domain/athlete';
import { checkCoachWorkout, coachBests, coachCatalog, coachHealth, coachProfile, coachSession, coachSummary, isCoachWorkoutId, parseCoachOrigin } from '../domain/coach';
import {
  COACH_API_PATH,
  COACH_LIMITS,
  type CoachCatalog,
  type CoachPairRequest,
  type CoachPlatform,
  type CoachStats,
  type CoachSyncRequest,
  type CoachSyncResponse,
  type CoachWorkoutAck,
} from '../domain/coachWire';
import { useSettings } from '../store/settingsStore';
import { archiveCustomWorkout, saveCoachWorkout, validateStructure } from './customWorkoutService';
import type { HealthSnapshot } from './healthService';
import { getTrainingStats, helperWorkoutIds } from './statsService';

/**
 * Coach sync: pairs this phone with the owner's coach server, sends training statistics and
 * installs the workouts the coach made. The wire format is domain/coachWire. Nothing here throws
 * into the UI, and the token never leaves the token store except in the Authorization header.
 */

export interface CoachTokenStore {
  get(): Promise<string | null>;
  set(token: string): Promise<void>;
  delete(): Promise<void>;
}

export type CoachFailure = 'offline' | 'unauthorized' | 'rate-limited' | 'server' | 'invalid' | 'not-found';

export interface CoachConnection {
  origin: string;
  host: string;
  deviceId: string;
  pairedAt: number;
  lastSyncAt: number | null;
  lastError: CoachFailure | null;
  shareHealth: boolean;
}

export type CoachSyncResult =
  | { ok: true; skipped: boolean; installed: string[]; updated: string[]; archived: string[]; rejected: string[] }
  | { ok: false; reason: 'not-connected' | CoachFailure; message?: string };

export interface CoachWorkoutInfo {
  workoutId: string;
  revision: number;
  notes: string[];
  suggestedDay: string | null;
  publishedAt: number;
  installedAt: number;
  seen: boolean;
  state: 'installed' | 'archived' | 'rejected';
}

export interface CoachDeps {
  fetch?: typeof fetch;
  tokens?: CoachTokenStore;
  now?: () => number;
  /** The health snapshot to share when the athlete allows it (healthService needs native modules, tests don't have them). */
  health?: () => Promise<HealthSnapshot | null>;
  app?: { version: string; platform: CoachPlatform };
  /** How long `syncWithCoachSoon` waits for more news. */
  soonMs?: number;
}

function memoryTokens(): CoachTokenStore {
  let token: string | null = null;
  return {
    get: async () => token,
    set: async (next) => void (token = next),
    delete: async () => void (token = null),
  };
}

const deps: Required<CoachDeps> = {
  fetch: (...args) => globalThis.fetch(...args),
  tokens: memoryTokens(),
  now: () => Date.now(),
  health: async () => null,
  app: { version: '0.0.0', platform: 'web' },
  soonMs: 5000,
};

/** Wires what depends on the platform. The app does it once at startup, tests once per case. */
export function configureCoach(next: CoachDeps): void {
  Object.assign(deps, Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined)));
}

const AUTO_SYNC_MS = 15 * 60_000;
const REQUEST_TIMEOUT_MS = 30_000;
const GOODBYE_TIMEOUT_MS = 8_000;
const MAX_RETRY_AFTER_MS = 24 * 3_600_000;
/** What one reply may bring. The coach repeats whatever was not acknowledged, so the rest comes later. */
const REPLY_MAX = { chars: 1024 * 1024, workouts: 20, withdrawn: 60 } as const;
/** Generic on purpose: a phone is often named after its owner. */
const DEVICE_NAMES: Record<CoachPlatform, string> = { ios: 'iPhone', android: 'Android phone', web: 'Browser' };

// ---------------------------------------------------------------- state (app_meta)

const CONNECTION_KEY = 'coach.connection';
const WORKOUTS_KEY = 'coach.workouts';
/** The host that stopped accepting this phone, until the athlete connects again or lets go. */
const LOST_KEY = 'coach.lost';

interface StoredConnection {
  origin: string;
  deviceId: string;
  pairedAt: number;
  lastSyncAt: number | null;
  lastError: CoachFailure | null;
  shareHealth: boolean;
  /** The catalogue the server confirmed it holds. */
  catalogVersion: string | null;
  /** The server asked not to be called before this moment. */
  retryAt: number | null;
  lastAttemptAt: number | null;
  /** The newest snapshot number used, so a clock set back can't make new statistics look old. */
  lastSeq: number;
  /** Something the coach should hear about without waiting out the 15 minutes. */
  due: boolean;
}

interface StoredWorkout {
  revision: number;
  notes: string[];
  suggestedDay: string | null;
  publishedAt: number;
  installedAt: number;
  seen: boolean;
  state: CoachWorkoutInfo['state'];
  /** Withdrawn before it was ever installed: its revision says nothing about what this phone has seen. */
  neverInstalled?: boolean;
  error?: string;
  /** A newer revision that could not be used; the older one stays as it is. */
  refused?: { revision: number; error: string };
  /** When anything about it last changed: the freshest are acknowledged first. */
  changedAt: number;
}
type WorkoutMap = Map<string, StoredWorkout>;

/** Read-change-write of the two JSON values, one at a time. Never nest. */
let tail: Promise<unknown> = Promise.resolve();
function locked<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work);
  tail = run.catch(() => undefined);
  return run;
}

async function readJson<T>(key: string): Promise<T | null> {
  const raw = await getMetaValue(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

async function readConnection(): Promise<StoredConnection | null> {
  const c = await readJson<StoredConnection>(CONNECTION_KEY);
  return c && typeof c.origin === 'string' && typeof c.deviceId === 'string' ? c : null;
}

/**
 * Goes up the moment the athlete disconnects or erases everything. Whatever was under way for an
 * earlier one may neither store a connection nor send anything more.
 */
let generation = 0;

/** The token is kept with the address and the device it was issued for, and is of no use to any other connection. */
const sealToken = (origin: string, deviceId: string, token: string) => JSON.stringify({ origin, deviceId, token });

/** The token of this very connection, or null. Rejects when the token store can't be read. */
async function tokenOf(connection: Pick<StoredConnection, 'origin' | 'deviceId'>): Promise<string | null> {
  const raw = await deps.tokens.get();
  if (!raw) return null;
  try {
    const sealed = JSON.parse(raw) as { origin?: unknown; deviceId?: unknown; token?: unknown } | null;
    return sealed?.origin === connection.origin && sealed.deviceId === connection.deviceId && typeof sealed.token === 'string' ? sealed.token : null;
  } catch {
    return null;
  }
}

/** Changes the connection, unless it has been replaced or forgotten since. */
function updateConnection(deviceId: string, change: (current: StoredConnection) => Partial<StoredConnection>): Promise<StoredConnection | null> {
  return locked(async () => {
    const current = await readConnection();
    if (current?.deviceId !== deviceId) return null;
    const next = { ...current, ...change(current) };
    await setMetaValue(CONNECTION_KEY, JSON.stringify(next));
    return next;
  });
}

const readWorkouts = async (): Promise<WorkoutMap> => new Map(Object.entries((await readJson<Record<string, StoredWorkout>>(WORKOUTS_KEY)) ?? {}));
const writeWorkouts = (map: WorkoutMap) => setMetaValue(WORKOUTS_KEY, JSON.stringify(Object.fromEntries(map)));

/**
 * What the phone knows about coach workouts, squared with the workouts themselves: they can also
 * be removed on their own screen, brought back by a restored backup, or lost to one.
 */
function currentWorkouts(): Promise<WorkoutMap> {
  return locked(async () => {
    const map = await readWorkouts();
    if (!map.size) return map;
    const rows = await getDb().select({ id: schema.workouts.id, archived: schema.workouts.archived }).from(schema.workouts).where(inArray(schema.workouts.id, [...map.keys()]));
    const archived = new Map(rows.map((r) => [r.id, r.archived]));
    let changed = false;
    for (const [id, w] of map) {
      const isArchived = archived.get(id);
      if (w.state === 'installed' && isArchived === undefined) map.delete(id);
      else if (w.state === 'installed' && isArchived) map.set(id, { ...w, revision: knownRevision(w), refused: undefined, state: 'archived', changedAt: deps.now() });
      else if (w.state === 'archived' && isArchived === false) map.set(id, { ...w, state: 'installed', neverInstalled: undefined, changedAt: deps.now() });
      else continue;
      changed = true;
    }
    if (changed) await writeWorkouts(map);
    return map;
  });
}

/** At least 1, the lowest the server takes. */
const knownRevision = (w: StoredWorkout) => Math.max(1, w.revision, w.refused?.revision ?? 0);
const wasInstalled = (w: StoredWorkout | undefined): boolean => !!w && w.state !== 'rejected' && !w.neverInstalled;

function acksOf(map: WorkoutMap): CoachWorkoutAck[] {
  return [...map]
    .sort(([, a], [, b]) => b.changedAt - a.changedAt)
    .slice(0, COACH_LIMITS.acks)
    .map(([id, w]) => {
      if (w.refused) return { id, revision: Math.max(1, w.refused.revision), state: 'rejected', error: w.refused.error };
      return { id, revision: knownRevision(w), state: w.state, ...(w.state === 'rejected' && w.error ? { error: w.error } : {}) };
    });
}

/** A note for the screens. Failing to write it must not get in the way of connecting or forgetting. */
const setLostHost = (host: string | null) => setMetaValue(LOST_KEY, host).catch(() => console.warn('[rematch] the lost coach could not be noted'));

/** Forgets the connection and its token, each even if the other fails. Only inside `locked`. */
async function clearConnection(lostHost: string | null = null): Promise<void> {
  try {
    await setMetaValue(CONNECTION_KEY, null);
  } finally {
    await deps.tokens.delete().catch(() => console.warn('[rematch] coach token could not be deleted'));
  }
  await setLostHost(lostHost);
}

async function dropConnection(deviceId?: string, lostHost: string | null = null): Promise<void> {
  await locked(async () => {
    if (deviceId !== undefined && (await readConnection())?.deviceId !== deviceId) return;
    await clearConnection(lostHost);
  });
}

// ---------------------------------------------------------------- requests

class CoachError extends Error {
  constructor(
    readonly reason: CoachFailure,
    readonly status: number | null = null,
    readonly detail?: string,
    readonly retryAfterMs?: number,
  ) {
    super(reason);
  }
}

/** The athlete disconnected or erased everything while something was under way. */
class Disconnected extends Error {}

function retryAfter(header: string | null): number {
  const seconds = Number(header);
  const ms = header && Number.isFinite(seconds) ? seconds * 1000 : header ? Date.parse(header) - deps.now() : NaN;
  return Number.isFinite(ms) ? Math.min(MAX_RETRY_AFTER_MS, Math.max(1000, ms)) : 60_000;
}

function failureFor(status: number): CoachFailure {
  if (status === 401) return 'unauthorized';
  if (status === 404) return 'not-found';
  if (status === 429) return 'rate-limited';
  return status >= 400 && status < 500 ? 'invalid' : 'server';
}

/** One call to the coach. Resolves with the reply's JSON (null when it has none), rejects only with `CoachError`. */
async function call(origin: string, method: 'POST' | 'DELETE', path: string, options: { token?: string; json?: string; timeoutMs?: number } = {}): Promise<unknown> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      abort.abort();
      reject(new CoachError('offline'));
    }, options.timeoutMs ?? REQUEST_TIMEOUT_MS);
  });
  const request = async () => {
    const response = await deps.fetch(`${origin}${COACH_API_PATH}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(options.json !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      },
      ...(options.json !== undefined ? { body: options.json } : {}),
      // The statistics are for this server only, wherever it might point.
      redirect: 'error',
      credentials: 'omit',
      signal: abort.signal,
    });
    let text = Number(response.headers.get('Content-Length')) > REPLY_MAX.chars ? null : await response.text();
    if (text === null || text.length > REPLY_MAX.chars) {
      abort.abort();
      if (response.ok) throw new CoachError('server', response.status);
      text = '';
    }
    let body: unknown = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      if (response.ok) throw new CoachError('server', response.status);
    }
    if (response.ok) return body;
    const message = (body as { message?: unknown } | null)?.message;
    throw new CoachError(
      failureFor(response.status),
      response.status,
      typeof message === 'string' ? message.slice(0, 200) : undefined,
      response.status === 429 ? retryAfter(response.headers.get('Retry-After')) : undefined,
    );
  };
  try {
    return await Promise.race([request(), timeout]);
  } catch (error) {
    // Whatever fetch says about a failed connection, it is not worth the risk of repeating it.
    throw error instanceof CoachError ? error : new CoachError('offline');
  } finally {
    clearTimeout(timer);
  }
}

function utf8Bytes(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    // Each half of a surrogate pair counts two of the four bytes.
    bytes += c < 0x80 ? 1 : c < 0x800 || (c >= 0xd800 && c <= 0xdfff) ? 2 : 3;
  }
  return bytes;
}

// ---------------------------------------------------------------- what the phone sends

async function buildCatalog(): Promise<{ catalog: CoachCatalog; version: string }> {
  const catalog = coachCatalog(
    (await listExercises()).map((e) => ({
      id: e.id,
      name: e.name,
      category: e.category,
      equipment: parseJsonArray(e.equipmentJson),
      primaryMuscles: parseJsonArray(e.primaryMusclesJson),
      secondaryMuscles: parseJsonArray(e.secondaryMusclesJson),
      impact: e.impactLevel,
      easierId: e.easierVariantId,
      harderId: e.harderVariantId,
    })),
    WORKOUT_SEEDS.map((w) => w.structure),
  );
  return { catalog, version: hashString(JSON.stringify(catalog)) };
}

async function buildStats(shareHealth: boolean, now: number): Promise<CoachStats> {
  const db = getDb();
  const { workoutResults: r, workoutSessions: s, workouts: w, workoutVariants: v, workoutVersions, postWorkoutFeedback: f, personalBests: p } = schema;
  const snapshot = shareHealth ? await deps.health().catch(() => null) : null;

  const sessions = await db
    .select({
      sessionId: r.sessionId,
      workoutId: r.workoutId,
      variantId: r.workoutVariantId,
      scaling: r.scalingCategory,
      startedAt: s.startedAt,
      createdAt: r.createdAt,
      completionMs: r.completionMs,
      isAbandoned: r.isAbandoned,
      timeCapped: r.timeCapped,
      scoreType: r.scoreType,
      scoreReps: r.scoreReps,
      totalReps: r.totalReps,
      rounds: r.roundsCompleted,
      stateJson: s.currentStateJson,
      partialKey: v.partialKey,
      workout: { name: w.name, kind: w.kind, focus: w.focus, format: w.format, source: w.source },
      feedback: { intensity: f.intensity, technique: f.technique, painReported: f.painReported, note: f.note },
    })
    .from(r)
    .innerJoin(s, eq(s.id, r.sessionId))
    .leftJoin(w, eq(w.id, r.workoutId))
    .leftJoin(v, eq(v.id, r.workoutVariantId))
    .leftJoin(f, eq(f.sessionId, r.sessionId))
    .orderBy(desc(r.createdAt))
    .limit(COACH_LIMITS.sessions);

  const bests = await db
    .select({
      workoutId: p.workoutId,
      variantId: p.workoutVariantId,
      workoutName: w.name,
      partialKey: v.partialKey,
      isCurrent: workoutVersions.isCurrent,
      scaling: p.scalingCategory,
      scoreType: p.scoreType,
      scoreReps: p.scoreReps,
      completionMs: p.completionMs,
      achievedAt: p.achievedAt,
    })
    .from(p)
    .leftJoin(w, eq(w.id, p.workoutId))
    .leftJoin(v, eq(v.id, p.workoutVariantId))
    .leftJoin(workoutVersions, eq(workoutVersions.id, p.workoutVersionId));

  const activity = await db.select({ workoutId: r.workoutId, at: r.createdAt, activeMs: r.completionMs, isAbandoned: r.isAbandoned }).from(r);
  const helpers = await helperWorkoutIds();
  const { weeklyGoal, weekStartsOn, neckFriendly } = useSettings.getState();
  const training = await getTrainingStats({ weeklyGoal, weekStartsOn });
  const profile = await getProfile();
  // People who set the app up before the questionnaire only ever answered about their neck.
  const limits = parseAthlete(profile?.restrictions) ?? (profile?.onboardingComplete && neckFriendly ? { areas: ['neck' as const], needs: [] } : null);

  return {
    profile: coachProfile({ profile, weeklyGoal, equipment: profileEquipment(profile), limits }),
    summary: coachSummary(activity.map((a) => ({ ...a, helper: helpers.has(a.workoutId) })), training, now),
    sessions: sessions.map((row) => coachSession(row, snapshot?.vitals?.bodyMassKg ?? null)),
    bests: coachBests(bests),
    ...(snapshot ? { health: coachHealth(snapshot, now) } : {}),
  };
}

function whereAndWhen(): { timeZone: string; locale: string } {
  try {
    const { timeZone, locale } = Intl.DateTimeFormat().resolvedOptions();
    return { timeZone: timeZone || 'UTC', locale: locale || 'en' };
  } catch {
    return { timeZone: 'UTC', locale: 'en' };
  }
}

const withSessions = (body: CoachSyncRequest, count: number): CoachSyncRequest => (body.stats ? { ...body, stats: { ...body.stats, sessions: body.stats.sessions.slice(0, count) } } : body);

function withoutHealth(body: CoachSyncRequest): CoachSyncRequest {
  if (!body.stats) return body;
  const { health: _health, ...stats } = body.stats;
  return { ...body, stats: { ...stats, sessions: stats.sessions.map(({ kcal: _kcal, ...session }) => session) } };
}

/** The connection as it is now, after every change already asked for. Null when it is no longer the same one. */
async function stillConnected(connection: StoredConnection, since: number): Promise<StoredConnection | null> {
  const current = await locked(readConnection);
  return since === generation && current?.deviceId === connection.deviceId && current.origin === connection.origin ? current : null;
}

/** Sends one /sync, with fewer sessions when they don't fit. `since` is the generation the exchange began in. */
async function postSync(connection: StoredConnection, since: number, token: string, request: CoachSyncRequest): Promise<CoachSyncResponse> {
  let body = request;
  let json = JSON.stringify(body);
  const halve = () => {
    body = withSessions(body, Math.floor((body.stats?.sessions.length ?? 0) / 2));
    json = JSON.stringify(body);
  };
  while (body.stats?.sessions.length && utf8Bytes(json) > COACH_LIMITS.bodyBytes) halve();
  const send = async () => {
    // Every time, because the athlete may have changed their mind while the last request was out.
    const current = await stillConnected(connection, since);
    if (!current) throw new Disconnected();
    if (!current.shareHealth) {
      body = withoutHealth(body);
      json = JSON.stringify(body);
    }
    return call(current.origin, 'POST', '/sync', { token, json });
  };
  let reply: unknown;
  try {
    reply = await send();
  } catch (error) {
    if (!(error instanceof CoachError) || error.status !== 413 || !body.stats?.sessions.length) throw error;
    halve();
    reply = await send();
  }
  const r = reply as Partial<CoachSyncResponse> | null;
  // Something else answered, a web page for instance: as good as no answer.
  if (!r || typeof r.accepted !== 'boolean' || typeof r.needCatalog !== 'boolean' || typeof r.seq !== 'number' || !Number.isSafeInteger(r.seq) || !Array.isArray(r.workouts) || !Array.isArray(r.withdrawn)) {
    throw new CoachError('server');
  }
  return { accepted: r.accepted, seq: r.seq, needCatalog: r.needCatalog, workouts: r.workouts, withdrawn: r.withdrawn };
}

// ---------------------------------------------------------------- what the coach sends

type Changes = Omit<Extract<CoachSyncResult, { ok: true }>, 'ok' | 'skipped'>;
const noChanges = (): Changes => ({ installed: [], updated: [], archived: [], rejected: [] });
const anyChange = (c: Changes) => c.installed.length + c.updated.length + c.archived.length + c.rejected.length > 0;

/** Runs `work` on the workout list while the connection is still the one the reply came from. */
function whileConnected(deviceId: string, work: (map: WorkoutMap) => Promise<void>): Promise<void> {
  return locked(async () => {
    if ((await readConnection())?.deviceId !== deviceId) return;
    const map = await readWorkouts();
    await work(map);
    await writeWorkouts(map);
  });
}

async function applyReply(deviceId: string, reply: CoachSyncResponse): Promise<Changes> {
  const workouts = reply.workouts.slice(0, REPLY_MAX.workouts);
  // Only the coach's own workouts are the coach's to take away.
  const withdrawn = [...new Set(reply.withdrawn.filter((id) => typeof id === 'string' && isCoachWorkoutId(id) && id.length <= 200))].slice(0, REPLY_MAX.withdrawn);
  const changes = noChanges();
  if (!workouts.length && !withdrawn.length) return changes;
  const exerciseIds = workouts.length ? new Set((await listExercises()).map((e) => e.id)) : new Set<string>();
  try {
    await whileConnected(deviceId, async (map) => {
      for (const raw of workouts) {
        try {
          await applyWorkout(map, raw, exerciseIds, changes);
        } catch {
          // Not saved and not acknowledged, so the server sends it again.
          console.warn('[rematch] a coach workout could not be saved');
        }
      }
      for (const id of withdrawn) {
        try {
          await applyWithdrawal(map, id, changes);
        } catch {
          console.warn('[rematch] a coach workout could not be archived');
        }
      }
    });
  } catch {
    // Nothing was noted, so nothing is acknowledged and the server sends it all again.
    console.warn('[rematch] the coach workouts could not be noted');
    return noChanges();
  }
  return changes;
}

async function applyWorkout(map: WorkoutMap, raw: unknown, exerciseIds: ReadonlySet<string>, changes: Changes): Promise<void> {
  const now = deps.now();
  const check = checkCoachWorkout(raw, { exerciseIds, problems: validateStructure, now });
  if (!check) return;
  const id = check.ok ? check.workout.id : check.id;
  const revision = check.ok ? check.workout.revision : check.revision;
  const known = map.get(id);
  // One that never made it onto this phone is welcome under any number, once it can be used.
  if (known && revision <= knownRevision(known) && (wasInstalled(known) || (!check.ok && known.state === 'rejected'))) {
    // Already dealt with; the server just hasn't heard, so it is acknowledged first next time.
    map.set(id, { ...known, changedAt: now });
    return;
  }
  if (!check.ok) {
    const error = check.reason.slice(0, 200);
    map.set(
      id,
      known && wasInstalled(known)
        ? { ...known, refused: { revision, error }, changedAt: now }
        : { revision, notes: [], suggestedDay: null, publishedAt: now, installedAt: now, seen: true, state: 'rejected', error, changedAt: now },
    );
    changes.rejected.push(id);
    return;
  }
  const { workout } = check;
  await saveCoachWorkout(workout);
  map.set(id, {
    revision,
    notes: workout.notes,
    suggestedDay: workout.suggestedDay,
    publishedAt: workout.publishedAt,
    installedAt: now,
    seen: false,
    state: 'installed',
    changedAt: now,
  });
  (wasInstalled(known) ? changes.updated : changes.installed).push(id);
}

async function applyWithdrawal(map: WorkoutMap, id: string, changes: Changes): Promise<void> {
  const now = deps.now();
  const known = map.get(id);
  await archiveCustomWorkout(id);
  map.set(id, {
    ...(known ?? { notes: [], suggestedDay: null, publishedAt: now, installedAt: now, seen: true }),
    revision: known ? knownRevision(known) : 1,
    refused: undefined,
    state: 'archived',
    ...(wasInstalled(known) ? {} : { neverInstalled: true }),
    changedAt: now,
  });
  if (known?.state !== 'archived') changes.archived.push(id);
}

// ---------------------------------------------------------------- sync

/** The one exchange with the coach that may be running. Whoever asks meanwhile gets its result. */
let running: Promise<CoachSyncResult> | null = null;
function exclusively(work: () => Promise<CoachSyncResult>): Promise<CoachSyncResult> {
  const run: Promise<CoachSyncResult> = work()
    .catch((): CoachSyncResult => {
      console.warn('[rematch] coach sync failed');
      return { ok: false, reason: 'invalid' };
    })
    .finally(() => {
      if (running === run) running = null;
    });
  running = run;
  return run;
}

/** Remembers what went wrong and turns it into a result. */
async function settleFailure(connection: StoredConnection, error: unknown): Promise<CoachSyncResult> {
  if (error instanceof Disconnected) return { ok: false, reason: 'not-connected' };
  if (!(error instanceof CoachError)) throw error;
  const { reason, detail, retryAfterMs } = error;
  if (reason === 'unauthorized') await dropConnection(connection.deviceId, hostOf(connection.origin));
  else await updateConnection(connection.deviceId, () => ({ lastError: reason, due: true, ...(retryAfterMs !== undefined ? { retryAt: deps.now() + retryAfterMs } : {}) }));
  return { ok: false, reason, ...(detail ? { message: detail } : {}) };
}

async function runSync(force: boolean): Promise<CoachSyncResult> {
  const since = generation;
  const connection = await readConnection();
  if (!connection) return { ok: false, reason: 'not-connected' };
  const now = deps.now();
  // Further ahead than was ever agreed to: the clock has been set back since.
  if (connection.retryAt !== null && now < connection.retryAt && connection.retryAt - now <= MAX_RETRY_AFTER_MS) return { ok: false, reason: 'rate-limited' };
  const isRecent = (at: number | null) => at !== null && now >= at && now - at < AUTO_SYNC_MS;
  if (!force) {
    if (!connection.due && isRecent(connection.lastAttemptAt)) return { ok: true, skipped: true, ...noChanges() };
    // A refused request is not worth repeating every time the app is opened.
    if (connection.lastError === 'invalid' && isRecent(connection.lastAttemptAt)) return { ok: false, reason: 'invalid' };
  }

  let token: string | null;
  try {
    token = await tokenOf(connection);
  } catch {
    // The keychain is locked or busy. The token may well still be there.
    return { ok: false, reason: 'offline' };
  }
  // This happens on a phone set up from another one's backup: the token stays behind, by design.
  if (!token) return settleFailure(connection, new CoachError('unauthorized'));

  // Before the snapshot is made, so that news arriving meanwhile is due again. `lastSeq` covers the replies as well.
  const seq = Math.max(now, (connection.lastSeq ?? 0) + 1);
  const latest = await updateConnection(connection.deviceId, () => ({ lastAttemptAt: now, lastSeq: seq, due: false }));
  if (!latest) return { ok: false, reason: 'not-connected' };
  const { catalog, version: catalogVersion } = await buildCatalog();
  const base = { seq, app: { version: deps.app.version, catalogVersion }, ...whereAndWhen() };
  const needsCatalog = connection.catalogVersion !== catalogVersion;
  const stats = await buildStats(latest.shareHealth, now);
  const coachWorkouts = acksOf(await currentWorkouts());

  let reply: CoachSyncResponse;
  try {
    reply = await postSync(connection, since, token, { ...base, ...(needsCatalog ? { catalog } : {}), stats, coachWorkouts });
  } catch (error) {
    return settleFailure(connection, error);
  }
  const changes = await applyReply(connection.deviceId, reply);
  const synced = await updateConnection(connection.deviceId, (c) => ({
    lastSyncAt: deps.now(),
    lastError: null,
    retryAt: null,
    catalogVersion: reply.needCatalog ? null : catalogVersion,
    lastSeq: Math.max(c.lastSeq, reply.seq),
  }));
  if (!synced) return { ok: false, reason: 'not-connected' };
  if (!anyChange(changes)) return { ok: true, skipped: false, ...changes };

  useSettings.getState().touch();
  // Tell the coach right away what became of it. The snapshot is the one just sent, so its number stays.
  try {
    const followUp = await postSync(connection, since, token, { ...base, ...(reply.needCatalog ? { catalog } : {}), coachWorkouts: acksOf(await currentWorkouts()) });
    const more = await applyReply(connection.deviceId, followUp);
    await updateConnection(connection.deviceId, (c) => ({ catalogVersion: followUp.needCatalog ? null : catalogVersion, lastSeq: Math.max(c.lastSeq, followUp.seq) }));
    if (anyChange(more)) useSettings.getState().touch();
    for (const key of Object.keys(changes) as (keyof Changes)[]) changes[key] = [...new Set([...changes[key], ...more[key]])];
  } catch (error) {
    // The workouts are here and the statistics are there: only the acknowledgement waits for the next sync.
    const failure = await settleFailure(connection, error);
    if (!failure.ok && (failure.reason === 'unauthorized' || failure.reason === 'not-connected')) return failure;
  }
  return { ok: true, skipped: false, ...changes };
}

/** Sends the statistics and installs what the coach made. Without `force`, at most every 15 minutes. Never throws. */
export async function syncWithCoach(options: { force?: boolean } = {}): Promise<CoachSyncResult> {
  return running ?? exclusively(() => runSync(!!options.force));
}

let soon: ReturnType<typeof setTimeout> | undefined;

/**
 * There is news for the coach, a finished workout or what the athlete said about it: syncs a moment
 * later, whenever the last one was. Calls close together make one sync, and if the app is closed
 * first, the next start sends it. Never throws.
 */
export function syncWithCoachSoon(): Promise<void> {
  return quietly('noting news', undefined, async () => {
    const connected = await locked(async () => {
      const c = await readConnection();
      if (c) await setMetaValue(CONNECTION_KEY, JSON.stringify({ ...c, due: true }));
      return !!c;
    });
    if (!connected) return;
    clearTimeout(soon);
    soon = setTimeout(async () => {
      // A sync already under way may have made its snapshot before the news.
      while (running) await running;
      await syncWithCoach();
    }, deps.soonMs);
  });
}

// ---------------------------------------------------------------- connection

/** A screen can live without an answer, not with an exception. */
async function quietly<T>(what: string, fallback: T, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch {
    console.warn(`[rematch] coach: ${what} failed`);
    return fallback;
  }
}

const hostOf = (origin: string) => origin.replace(/^https:\/\//, '');

/** The host of a coach that no longer accepts this phone. Null while connected, and after disconnecting on purpose. */
export function getLostCoach(): Promise<string | null> {
  return quietly('reading the lost connection', null, () => getMetaValue(LOST_KEY));
}

export async function getCoachConnection(): Promise<CoachConnection | null> {
  const c = await quietly('reading the connection', null, readConnection);
  if (!c) return null;
  const { origin, deviceId, pairedAt, lastSyncAt, lastError, shareHealth } = c;
  return { origin, host: hostOf(origin), deviceId, pairedAt, lastSyncAt, lastError, shareHealth };
}

async function goodbye(origin: string, token: string): Promise<void> {
  await call(origin, 'DELETE', '/device', { token, timeoutMs: GOODBYE_TIMEOUT_MS }).catch(() => undefined);
}

async function runPairing(link: { origin: string; code: string }, shareHealth: boolean, since: number): Promise<CoachSyncResult> {
  const address = parseCoachOrigin(link.origin);
  if (!address.ok || !link.code) return { ok: false, reason: 'invalid' };
  if (since !== generation) return { ok: false, reason: 'not-connected' };
  const request: CoachPairRequest = { code: link.code, device: { name: DEVICE_NAMES[deps.app.platform], platform: deps.app.platform, appVersion: deps.app.version } };
  let token: string;
  let deviceId: string;
  try {
    const reply = (await call(address.origin, 'POST', '/pair', { json: JSON.stringify(request) })) as { token?: unknown; deviceId?: unknown } | null;
    // Printable and short: the token has to fit into a header and into the keychain.
    if (typeof reply?.token !== 'string' || !/^[\x21-\x7e]{1,1000}$/.test(reply.token) || typeof reply.deviceId !== 'string' || !reply.deviceId || reply.deviceId.length > 200) throw new CoachError('server');
    ({ token, deviceId } = reply as { token: string; deviceId: string });
  } catch (error) {
    if (!(error instanceof CoachError)) throw error;
    return { ok: false, reason: error.reason, ...(error.detail ? { message: error.detail } : {}) };
  }

  let replaced: { origin: string; token: string } | null = null;
  try {
    replaced = await locked(async () => {
      if (since !== generation) throw new Disconnected();
      const before = await readConnection();
      const oldToken = before ? await tokenOf(before).catch(() => null) : null;
      const connection: StoredConnection = {
        origin: address.origin,
        deviceId,
        pairedAt: deps.now(),
        lastSyncAt: null,
        lastError: null,
        shareHealth,
        catalogVersion: null,
        retryAt: null,
        lastAttemptAt: null,
        lastSeq: 0,
        due: false,
      };
      try {
        await deps.tokens.set(sealToken(address.origin, deviceId, token));
        await setMetaValue(CONNECTION_KEY, JSON.stringify(connection));
      } catch (error) {
        // Both or neither: the connection from before keeps the token from before.
        const undo = before && oldToken ? deps.tokens.set(sealToken(before.origin, before.deviceId, oldToken)) : deps.tokens.delete();
        await undo.catch(() => console.warn('[rematch] coach token could not be put back'));
        throw error;
      }
      await setLostHost(null);
      return before && oldToken ? { origin: before.origin, token: oldToken } : null;
    });
  } catch (error) {
    await goodbye(address.origin, token);
    if (error instanceof Disconnected) return { ok: false, reason: 'not-connected' };
    return { ok: false, reason: 'invalid', message: 'This device could not store the connection safely.' };
  }
  // The device this replaces has nothing left to say.
  if (replaced && replaced.token !== token) await goodbye(replaced.origin, replaced.token);
  return runSync(true);
}

/** Exchanges the code for a token, then runs the first sync. Paired but not synced is possible: see `getCoachConnection`. */
export async function pairWithCoach(link: { origin: string; code: string }, options: { shareHealth: boolean }): Promise<CoachSyncResult> {
  const since = generation;
  while (running) await running;
  return exclusively(() => runPairing(link, options.shareHealth, since));
}

/** Takes effect with the next sync, which no longer waits its 15 minutes. */
export function setCoachShareHealth(on: boolean): Promise<void> {
  // Queued at once, so that no request can slip out before it.
  return quietly('changing health sharing', undefined, () =>
    locked(async () => {
      const c = await readConnection();
      if (c && c.shareHealth !== on) await setMetaValue(CONNECTION_KEY, JSON.stringify({ ...c, shareHealth: on, due: true }));
    }),
  );
}

/** Ends the connection here first, then tells the coach. Installed workouts stay. */
export function disconnectCoach(): Promise<void> {
  generation += 1;
  return quietly('disconnecting', undefined, async () => {
    const last = await locked(async () => {
      const c = await readConnection();
      const token = c ? await tokenOf(c).catch(() => null) : null;
      await clearConnection();
      return c && token ? { origin: c.origin, token } : null;
    });
    if (last) await goodbye(last.origin, last.token);
  });
}

/** Erasing everything: the connection, its token and what is known about coach workouts. Calls nobody. */
export async function forgetCoach(): Promise<void> {
  generation += 1;
  await dropConnection();
  await locked(() => setMetaValue(WORKOUTS_KEY, null));
}

// ---------------------------------------------------------------- workouts

const infoOf = (workoutId: string, w: StoredWorkout): CoachWorkoutInfo => ({
  workoutId,
  revision: w.revision,
  notes: w.notes,
  suggestedDay: w.suggestedDay,
  publishedAt: w.publishedAt,
  installedAt: w.installedAt,
  seen: w.seen,
  state: w.state,
});

/** The installed ones, newest first. */
export function listCoachWorkouts(): Promise<CoachWorkoutInfo[]> {
  return quietly('listing workouts', [], async () =>
    [...(await currentWorkouts())]
      .filter(([, w]) => w.state === 'installed')
      .map(([id, w]) => infoOf(id, w))
      .sort((a, b) => b.publishedAt - a.publishedAt || b.installedAt - a.installedAt),
  );
}

export function getCoachWorkoutInfo(workoutId: string): Promise<CoachWorkoutInfo | null> {
  return quietly('reading a workout', null, async () => {
    const w = (await currentWorkouts()).get(workoutId);
    return w ? infoOf(workoutId, w) : null;
  });
}

export function markCoachWorkoutSeen(workoutId: string): Promise<void> {
  return quietly('marking a workout as seen', undefined, () =>
    locked(async () => {
      const map = await readWorkouts();
      const w = map.get(workoutId);
      if (!w || w.seen) return;
      map.set(workoutId, { ...w, seen: true });
      await writeWorkouts(map);
    }),
  );
}

/** Hides a coach workout and lets the coach know with the next sync. History and bests stay. */
export function removeCoachWorkout(workoutId: string): Promise<void> {
  return quietly('removing a workout', undefined, async () => {
    if (!isCoachWorkoutId(workoutId)) return;
    await locked(async () => {
      await archiveCustomWorkout(workoutId);
      const map = await readWorkouts();
      const w = map.get(workoutId);
      if (!w) return;
      map.set(workoutId, { ...w, revision: knownRevision(w), refused: undefined, state: 'archived', changedAt: deps.now() });
      await writeWorkouts(map);
    });
    const c = await readConnection();
    if (c) await updateConnection(c.deviceId, () => ({ due: true }));
    useSettings.getState().touch();
  });
}
