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
};

/** Wires what depends on the platform. The app does it once at startup, tests once per case. */
export function configureCoach(next: CoachDeps): void {
  Object.assign(deps, Object.fromEntries(Object.entries(next).filter(([, value]) => value !== undefined)));
}

const AUTO_SYNC_MS = 15 * 60_000;
const REQUEST_TIMEOUT_MS = 30_000;
const GOODBYE_TIMEOUT_MS = 8_000;
const MAX_RETRY_AFTER_MS = 24 * 3_600_000;
/** Generic on purpose: a phone is often named after its owner. */
const DEVICE_NAMES: Record<CoachPlatform, string> = { ios: 'iPhone', android: 'Android phone', web: 'Browser' };

// ---------------------------------------------------------------- state (app_meta)

const CONNECTION_KEY = 'coach.connection';
const WORKOUTS_KEY = 'coach.workouts';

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
      else if (w.state === 'archived' && isArchived === false) map.set(id, { ...w, state: 'installed', changedAt: deps.now() });
      else continue;
      changed = true;
    }
    if (changed) await writeWorkouts(map);
    return map;
  });
}

const knownRevision = (w: StoredWorkout) => Math.max(w.revision, w.refused?.revision ?? 0);

function acksOf(map: WorkoutMap): CoachWorkoutAck[] {
  return [...map]
    .sort(([, a], [, b]) => b.changedAt - a.changedAt)
    .slice(0, COACH_LIMITS.acks)
    .map(([id, w]) => {
      if (w.refused) return { id, revision: w.refused.revision, state: 'rejected', error: w.refused.error };
      return { id, revision: knownRevision(w), state: w.state, ...(w.state === 'rejected' && w.error ? { error: w.error } : {}) };
    });
}

/** Deletes the connection first: without it a token is of no use to anybody here. */
async function dropConnection(deviceId?: string): Promise<void> {
  await locked(async () => {
    if (deviceId !== undefined && (await readConnection())?.deviceId !== deviceId) return;
    await setMetaValue(CONNECTION_KEY, null);
    await deps.tokens.delete().catch(() => console.warn('[rematch] coach token could not be deleted'));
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
    const text = await response.text();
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

/** Sends one /sync, with fewer sessions when they don't fit. */
async function postSync(connection: StoredConnection, token: string, request: CoachSyncRequest): Promise<CoachSyncResponse> {
  let body = request;
  let json = JSON.stringify(body);
  const halve = () => {
    body = withSessions(body, Math.floor((body.stats?.sessions.length ?? 0) / 2));
    json = JSON.stringify(body);
  };
  while (body.stats?.sessions.length && utf8Bytes(json) > COACH_LIMITS.bodyBytes) halve();
  const send = () => call(connection.origin, 'POST', '/sync', { token, json });
  let reply: unknown;
  try {
    reply = await send();
  } catch (error) {
    if (!(error instanceof CoachError) || error.status !== 413 || !body.stats?.sessions.length) throw error;
    halve();
    reply = await send();
  }
  const r = reply as Partial<CoachSyncResponse> | null;
  if (!r || typeof r !== 'object' || !Array.isArray(r.workouts) || !Array.isArray(r.withdrawn)) throw new CoachError('server');
  return { accepted: r.accepted !== false, seq: Number.isSafeInteger(r.seq) ? r.seq! : 0, needCatalog: r.needCatalog === true, workouts: r.workouts, withdrawn: r.withdrawn };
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
  const changes = noChanges();
  const exerciseIds = reply.workouts.length ? new Set((await listExercises()).map((e) => e.id)) : new Set<string>();
  for (const raw of reply.workouts) {
    const check = checkCoachWorkout(raw, { exerciseIds, problems: validateStructure, now: deps.now() });
    if (!check) continue;
    const id = check.ok ? check.workout.id : check.id;
    const revision = check.ok ? check.workout.revision : check.revision;
    try {
      await whileConnected(deviceId, async (map) => {
        const now = deps.now();
        const known = map.get(id);
        if (known && revision <= knownRevision(known)) {
          // Already dealt with; the server just hasn't heard, so it is acknowledged first next time.
          map.set(id, { ...known, changedAt: now });
          return;
        }
        if (!check.ok) {
          const error = check.reason.slice(0, 200);
          map.set(
            id,
            known && known.state !== 'rejected'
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
        (known && known.state !== 'rejected' ? changes.updated : changes.installed).push(id);
      });
    } catch {
      // Not saved and not acknowledged, so the server sends it again.
      console.warn('[rematch] a coach workout could not be saved');
    }
  }
  for (const id of reply.withdrawn) {
    // Only the coach's own workouts are the coach's to take away.
    if (typeof id !== 'string' || !isCoachWorkoutId(id) || id.length > 200) continue;
    try {
      await whileConnected(deviceId, async (map) => {
        const now = deps.now();
        const known = map.get(id);
        await archiveCustomWorkout(id);
        map.set(id, {
          ...(known ?? { notes: [], suggestedDay: null, publishedAt: now, installedAt: now, seen: true }),
          revision: known ? knownRevision(known) : 1,
          refused: undefined,
          state: 'archived',
          changedAt: now,
        });
        if (known?.state !== 'archived') changes.archived.push(id);
      });
    } catch {
      console.warn('[rematch] a coach workout could not be archived');
    }
  }
  return changes;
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
  if (!(error instanceof CoachError)) throw error;
  const { reason, detail, retryAfterMs } = error;
  if (reason === 'unauthorized') await dropConnection(connection.deviceId);
  else await updateConnection(connection.deviceId, () => ({ lastError: reason, due: true, ...(retryAfterMs !== undefined ? { retryAt: deps.now() + retryAfterMs } : {}) }));
  return { ok: false, reason, ...(detail ? { message: detail } : {}) };
}

async function runSync(force: boolean): Promise<CoachSyncResult> {
  const connection = await readConnection();
  if (!connection) return { ok: false, reason: 'not-connected' };
  const now = deps.now();
  if (connection.retryAt !== null && now < connection.retryAt) return { ok: false, reason: 'rate-limited' };
  const isRecent = (at: number | null) => at !== null && now >= at && now - at < AUTO_SYNC_MS;
  if (!force) {
    if (!connection.due && isRecent(connection.lastSyncAt)) return { ok: true, skipped: true, ...noChanges() };
    // A refused request is not worth repeating every time the app is opened.
    if (connection.lastError === 'invalid' && isRecent(connection.lastAttemptAt)) return { ok: false, reason: 'invalid' };
  }

  let token: string | null;
  try {
    token = await deps.tokens.get();
  } catch {
    // The keychain is locked or busy. The token may well still be there.
    return { ok: false, reason: 'offline' };
  }
  // This happens on a phone set up from another one's backup: the token stays behind, by design.
  if (!token) return settleFailure(connection, new CoachError('unauthorized'));

  const { catalog, version: catalogVersion } = await buildCatalog();
  const seq = Math.max(now, (connection.lastSeq ?? 0) + 1);
  const base = { seq, app: { version: deps.app.version, catalogVersion }, ...whereAndWhen() };
  const needsCatalog = connection.catalogVersion !== catalogVersion;
  const stats = await buildStats(connection.shareHealth, now);
  const coachWorkouts = acksOf(await currentWorkouts());
  // Disconnected, erased or changed its mind about health data while this was being put together.
  const latest = await updateConnection(connection.deviceId, () => ({ lastAttemptAt: now, lastSeq: seq, due: false }));
  if (!latest) return { ok: false, reason: 'not-connected' };
  if (!latest.shareHealth) {
    delete stats.health;
    for (const session of stats.sessions) delete session.kcal;
  }

  let reply: CoachSyncResponse;
  try {
    reply = await postSync(connection, token, { ...base, ...(needsCatalog ? { catalog } : {}), stats, coachWorkouts });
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
    // Still due when the snapshot was refused as old, or something changed since it was made.
    due: c.due || !reply.accepted,
  }));
  if (!synced) return { ok: false, reason: 'not-connected' };
  if (!anyChange(changes)) return { ok: true, skipped: false, ...changes };

  useSettings.getState().touch();
  // Tell the coach right away what became of it. The snapshot is the one just sent, so its number stays.
  try {
    const followUp = await postSync(connection, token, { ...base, ...(reply.needCatalog ? { catalog } : {}), coachWorkouts: acksOf(await currentWorkouts()) });
    const more = await applyReply(connection.deviceId, followUp);
    await updateConnection(connection.deviceId, () => ({ catalogVersion: followUp.needCatalog ? null : catalogVersion, ...(anyChange(more) ? { due: true } : {}) }));
    if (anyChange(more)) useSettings.getState().touch();
    for (const key of Object.keys(changes) as (keyof Changes)[]) changes[key] = [...new Set([...changes[key], ...more[key]])];
  } catch (error) {
    // The workouts are here and the statistics are there: only the acknowledgement waits for the next sync.
    const failure = await settleFailure(connection, error);
    if (!failure.ok && failure.reason === 'unauthorized') return failure;
  }
  return { ok: true, skipped: false, ...changes };
}

/** Sends the statistics and installs what the coach made. Without `force`, at most every 15 minutes. Never throws. */
export async function syncWithCoach(options: { force?: boolean } = {}): Promise<CoachSyncResult> {
  return running ?? exclusively(() => runSync(!!options.force));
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

export async function getCoachConnection(): Promise<CoachConnection | null> {
  const c = await quietly('reading the connection', null, readConnection);
  if (!c) return null;
  const { origin, deviceId, pairedAt, lastSyncAt, lastError, shareHealth } = c;
  return { origin, host: origin.replace(/^https:\/\//, ''), deviceId, pairedAt, lastSyncAt, lastError, shareHealth };
}

async function goodbye(origin: string, token: string): Promise<void> {
  await call(origin, 'DELETE', '/device', { token, timeoutMs: GOODBYE_TIMEOUT_MS }).catch(() => undefined);
}

async function runPairing(link: { origin: string; code: string }, shareHealth: boolean): Promise<CoachSyncResult> {
  const address = parseCoachOrigin(link.origin);
  if (!address.ok || !link.code) return { ok: false, reason: 'invalid' };
  const request: CoachPairRequest = { code: link.code, device: { name: DEVICE_NAMES[deps.app.platform], platform: deps.app.platform, appVersion: deps.app.version } };
  let token: string;
  let deviceId: string;
  try {
    const reply = (await call(address.origin, 'POST', '/pair', { json: JSON.stringify(request) })) as { token?: unknown; deviceId?: unknown } | null;
    if (typeof reply?.token !== 'string' || !reply.token || typeof reply.deviceId !== 'string' || !reply.deviceId) throw new CoachError('server');
    ({ token, deviceId } = reply as { token: string; deviceId: string });
  } catch (error) {
    if (!(error instanceof CoachError)) throw error;
    return { ok: false, reason: error.reason, ...(error.detail ? { message: error.detail } : {}) };
  }

  const before = await readConnection();
  const oldToken = before ? await deps.tokens.get().catch(() => null) : null;
  try {
    await locked(async () => {
      await deps.tokens.set(token);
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
      await setMetaValue(CONNECTION_KEY, JSON.stringify(connection));
    });
  } catch {
    await goodbye(address.origin, token);
    return { ok: false, reason: 'invalid', message: 'This device could not store the connection safely.' };
  }
  // The device this replaces has nothing left to say.
  if (before && oldToken && oldToken !== token) await goodbye(before.origin, oldToken);
  return runSync(true);
}

/** Exchanges the code for a token, then runs the first sync. Paired but not synced is possible: see `getCoachConnection`. */
export async function pairWithCoach(link: { origin: string; code: string }, options: { shareHealth: boolean }): Promise<CoachSyncResult> {
  while (running) await running;
  return exclusively(() => runPairing(link, options.shareHealth));
}

/** Takes effect with the next sync, which no longer waits its 15 minutes. */
export function setCoachShareHealth(on: boolean): Promise<void> {
  return quietly('changing health sharing', undefined, async () => {
    const c = await readConnection();
    if (c && c.shareHealth !== on) await updateConnection(c.deviceId, () => ({ shareHealth: on, due: true }));
  });
}

/** Ends the connection on both sides. Installed workouts stay. */
export function disconnectCoach(): Promise<void> {
  return quietly('disconnecting', undefined, async () => {
    const c = await readConnection();
    const token = c ? await deps.tokens.get().catch(() => null) : null;
    if (c && token) await goodbye(c.origin, token);
    await dropConnection();
  });
}

/** Erasing everything: the connection, its token and what is known about coach workouts. Calls nobody. */
export async function forgetCoach(): Promise<void> {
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
