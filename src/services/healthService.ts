import { asc, eq, like } from 'drizzle-orm';
import { Linking, Platform } from 'react-native';
import {
  RematchHealth,
  type HealthAuthorization,
  type HealthAvailability,
  type HealthDay,
  type HealthVitals,
  type HealthWorkoutSample,
  type HeartRateSummary,
} from '../../modules/rematch-health';
import { getDb } from '../db/client';
import { getMetaValue, setMetaValue } from '../db/repository';
import * as schema from '../db/schema';
import { buildHealthWorkout, selectBackfill, sessionWindow, workoutNotes, type HealthWorkoutDraft } from '../domain/health';
import { hasHealthData } from '../domain/healthView';
import { SCALING_LABELS } from '../domain/scaling';
import { startOfDay } from '../domain/stats';
import type { ActiveWorkoutState, ScalingCategory } from '../domain/types';
import { formatScore } from '../domain/utils';
import { useSettings } from '../store/settingsStore';
import { saveDeviceSettings } from './deviceSettings';
import { HEART_PREFIX, REMOVAL_PREFIX, SAVED_PREFIX, forgetHealthValues } from './healthRecords';

export type { HeartRateSummary } from '../../modules/rematch-health';

/** The health store this platform writes to, by the name people know it. */
export const HEALTH_PROVIDER: string | null = Platform.OS === 'ios' ? 'Apple Health' : Platform.OS === 'android' ? 'Health Connect' : null;

const HEALTH_CONNECT_PACKAGE = 'com.google.android.apps.healthdata';

export function getHealthAvailability(): HealthAvailability {
  if (!RematchHealth) return 'unsupported';
  try {
    return RematchHealth.getAvailability();
  } catch {
    try {
      return RematchHealth.isAvailable() ? 'available' : 'unsupported';
    } catch {
      return 'unsupported';
    }
  }
}

/**
 * True where a health store exists or can be installed: an iPhone with Health, or an
 * Android phone with (or able to get) Health Connect. False on iPad, the web and in tests.
 */
export function isHealthSupported(): boolean {
  return getHealthAvailability() !== 'unsupported';
}

export async function getHealthAuthorization(): Promise<HealthAuthorization> {
  if (!RematchHealth || getHealthAvailability() !== 'available') return 'unavailable';
  try {
    return await RematchHealth.getAuthorizationStatus();
  } catch {
    return 'unavailable';
  }
}

/** Opens the health app (or its permissions), or the store page when Health Connect is missing. */
export async function openHealthApp(): Promise<void> {
  try {
    if (Platform.OS === 'ios') {
      await Linking.openURL('x-apple-health://');
      return;
    }
    if (Platform.OS === 'android') {
      if (getHealthAvailability() === 'available' && (await RematchHealth?.openSettings())) return;
      await Linking.openURL(`market://details?id=${HEALTH_CONNECT_PACKAGE}`).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${HEALTH_CONNECT_PACKAGE}`));
    }
  } catch {
    // Nothing to open: the toggle explains what to do.
  }
}

/**
 * Asks for access (iOS shows the system sheet only for types not asked about before) and
 * turns syncing on when workouts may be written. Recent sessions are caught up in the
 * background. Returns the resulting write status.
 */
export async function connectHealth(): Promise<HealthAuthorization> {
  const availability = getHealthAvailability();
  if (!RematchHealth || availability === 'unsupported') return 'unavailable';
  if (availability !== 'available') {
    // Health Connect missing or outdated: send them to the store, nothing to request yet.
    await openHealthApp();
    return 'unavailable';
  }
  const status = await RematchHealth.requestAuthorization();
  await saveDeviceSettings({ healthSync: status === 'authorized' });
  if (status === 'authorized') {
    await setMetaValue(SCOPE_KEY, String(HEALTH_READ_SCOPE));
    void syncRecentSessionsToHealth().catch((error) => console.warn('[rematch] Health catch-up failed', error));
  }
  return status;
}

export async function disconnectHealth() {
  await saveDeviceSettings({ healthSync: false });
  await setMetaValue(SNAPSHOT_KEY, null);
  await setMetaValue(SCOPE_KEY, null);
  await forgetHealthValues();
}

// ---------------------------------------------------------------- reading

export interface HealthSnapshot {
  fetchedAt: number;
  days: HealthDay[];
  vitals: HealthVitals | null;
  workouts: HealthWorkoutSample[];
}

/** 2 = the read types asked for since 1.7.0. Raise it when more are added, and people are asked once more. */
export const HEALTH_READ_SCOPE = 2;

/** 'needsAccess': syncing is on, but from before REMATCH asked to read what the card shows. */
export type HealthReadState = 'unsupported' | 'off' | 'needsAccess' | 'ready';

const SCOPE_KEY = 'health.scope';
const SNAPSHOT_KEY = 'health.snapshot';
const SNAPSHOT_DAYS = 28;
const SNAPSHOT_MAX_AGE_MS = 10 * 60_000;

export async function healthReadState(): Promise<HealthReadState> {
  if (!isHealthSupported()) return 'unsupported';
  if (!(await canWrite())) return 'off';
  return Number(await getMetaValue(SCOPE_KEY)) >= HEALTH_READ_SCOPE ? 'ready' : 'needsAccess';
}

/** Asks for the read types added since access was first given; the platform shows only those. */
export async function allowHealthReads(): Promise<boolean> {
  if (!RematchHealth || getHealthAvailability() !== 'available') return false;
  try {
    await RematchHealth.requestAuthorization();
    await setMetaValue(SCOPE_KEY, String(HEALTH_READ_SCOPE));
    return (await healthReadState()) === 'ready';
  } catch (error) {
    console.warn('[rematch] Health access request failed', error);
    return false;
  }
}

export async function getCachedHealthSnapshot(): Promise<HealthSnapshot | null> {
  try {
    const raw = await getMetaValue(SNAPSHOT_KEY);
    const s = raw ? (JSON.parse(raw) as HealthSnapshot) : null;
    return s && typeof s.fetchedAt === 'number' && Array.isArray(s.days) && Array.isArray(s.workouts) ? s : null;
  } catch {
    return null;
  }
}

/**
 * Young enough to show as it is. Yesterday's never is: it has no today in it. Nor is an empty
 * one: access may have been given a moment ago.
 */
function isCurrent(snapshot: HealthSnapshot, now: number, maxAgeMs: number): boolean {
  const age = now - snapshot.fetchedAt;
  return hasHealthData(snapshot) && age >= 0 && age < maxAgeMs && startOfDay(snapshot.fetchedAt) === startOfDay(now);
}

/**
 * Reads the last four weeks from the health store and keeps them for the next visit. A part
 * that could not be read keeps its cached value. Null unless reading is allowed; never throws.
 */
export async function refreshHealthSnapshot(options: { maxAgeMs?: number } = {}): Promise<HealthSnapshot | null> {
  try {
    if (!RematchHealth || (await healthReadState()) !== 'ready') return null;
    const native = RematchHealth;
    const cached = await getCachedHealthSnapshot();
    const now = Date.now();
    if (cached && isCurrent(cached, now, options.maxAgeMs ?? SNAPSHOT_MAX_AGE_MS)) return cached;

    // Async wrappers: a call that throws at once counts as a failed part as well.
    const [days, vitals, workouts] = await Promise.allSettled([
      (async () => native.getDailyActivity(SNAPSHOT_DAYS))(),
      (async () => native.getVitals())(),
      (async () => native.getWorkouts(now - SNAPSHOT_DAYS * 86_400_000, now))(),
    ]);
    const failed = [days, vitals, workouts].filter((part) => part.status === 'rejected');
    for (const part of failed) console.warn('[rematch] Health read failed', part.reason);
    if (failed.length === 3) return cached;
    // Turned off while reading: nothing may be left behind.
    if (!useSettings.getState().healthSync) return null;

    const snapshot: HealthSnapshot = {
      fetchedAt: now,
      days: days.status === 'fulfilled' ? days.value : cached?.days ?? [],
      vitals: vitals.status === 'fulfilled' ? vitals.value : cached?.vitals ?? null,
      workouts: workouts.status === 'fulfilled' ? workouts.value : cached?.workouts ?? [],
    };
    await setMetaValue(SNAPSHOT_KEY, JSON.stringify(snapshot)).catch((error) => console.warn('[rematch] Health snapshot was not kept', error));
    return snapshot;
  } catch (error) {
    console.warn('[rematch] Health refresh failed', error);
    return null;
  }
}

// ---------------------------------------------------------------- writing

const savedKey = (sessionId: string) => `${SAVED_PREFIX}${sessionId}`;

interface SavedRecord {
  /** The platform's record id; '' when it gave none. */
  id: string;
  /** The energy handed over with the workout; null when there was none, or for records from before it was kept. */
  kcal: number | null;
}

/** Null when the session was never written. Records used to be the bare platform id, or 'saved' without one. */
async function readSaved(sessionId: string): Promise<SavedRecord | null> {
  const raw = await getMetaValue(savedKey(sessionId));
  if (!raw) return null;
  if (!raw.startsWith('{')) return { id: raw === 'saved' ? '' : raw, kcal: null };
  try {
    const { id, kcal } = JSON.parse(raw) as Partial<SavedRecord>;
    return { id: typeof id === 'string' ? id : '', kcal: typeof kcal === 'number' ? kcal : null };
  } catch {
    return { id: '', kcal: null };
  }
}

const heartKey = (sessionId: string) => `${HEART_PREFIX}${sessionId}`;
/** A watch hands its samples over bit by bit. After an hour they are all here. */
const HEART_SETTLED_MS = 60 * 60_000;
const inFlight = new Set<string>();

async function canWrite(): Promise<boolean> {
  if (!RematchHealth || !useSettings.getState().healthSync) return false;
  return (await getHealthAuthorization()) === 'authorized';
}

function exerciseIdsOf(stateJson: string | null | undefined): string[] {
  if (!stateJson) return [];
  try {
    const state = JSON.parse(stateJson) as Partial<ActiveWorkoutState>;
    return [...new Set((state.rounds ?? []).flatMap((r) => r.exercises.map((e) => e.scaledExerciseId ?? e.exerciseId)))];
  } catch {
    return [];
  }
}

/** The workout a session becomes in the health store. Also where its energy on the result screen comes from, so the two agree. */
async function draftFor(sessionId: string, bodyMassKg: number | null): Promise<HealthWorkoutDraft | null> {
  const db = getDb();
  const session = (await db.select().from(schema.workoutSessions).where(eq(schema.workoutSessions.id, sessionId)).limit(1))[0];
  const result = (await db.select().from(schema.workoutResults).where(eq(schema.workoutResults.sessionId, sessionId)).limit(1))[0];
  if (!session || !result) return null;
  const workout = (await db.select().from(schema.workouts).where(eq(schema.workouts.id, result.workoutId)).limit(1))[0] ?? null;
  const events = await db
    .select({ type: schema.workoutSessionEvents.type, createdAt: schema.workoutSessionEvents.createdAt })
    .from(schema.workoutSessionEvents)
    .where(eq(schema.workoutSessionEvents.sessionId, sessionId))
    .orderBy(asc(schema.workoutSessionEvents.createdAt));

  return buildHealthWorkout({
    sessionId,
    startedAt: session.startedAt,
    pausedAccumulatedMs: session.pausedAccumulatedMs,
    result,
    workout: workout ? { name: workout.name, focus: workout.focus, kind: workout.kind, format: workout.format, exerciseIds: exerciseIdsOf(session.currentStateJson) } : null,
    events,
    bodyMassKg,
    notes: workoutNotes({
      scoreLabel: result.isAbandoned ? 'unfinished' : formatScore(result),
      scaling: SCALING_LABELS[result.scalingCategory as ScalingCategory] ?? null,
    }),
  });
}

const sessionExists = async (sessionId: string): Promise<boolean> =>
  (await getDb().select({ id: schema.workoutSessions.id }).from(schema.workoutSessions).where(eq(schema.workoutSessions.id, sessionId)).limit(1)).length > 0;

async function exportOne(sessionId: string, bodyMassKg: number | null): Promise<'saved' | 'skipped'> {
  if (!RematchHealth || inFlight.has(sessionId)) return 'skipped';
  // Before anything is waited for: two catch-ups at once would each write it.
  inFlight.add(sessionId);
  try {
    if (await getMetaValue(savedKey(sessionId))) return 'skipped';
    const draft = await draftFor(sessionId, bodyMassKg);
    if (!draft) return 'skipped';
    const id = await RematchHealth.saveWorkout(draft);
    const record: SavedRecord = { id, kcal: draft.energyKcal };
    await setMetaValue(savedKey(sessionId), JSON.stringify(record));
    if (await sessionExists(sessionId)) return 'saved';
    // Deleted here while it was on its way there.
    await removeSessionFromHealth(sessionId);
    return 'skipped';
  } finally {
    inFlight.delete(sessionId);
  }
}

/**
 * Writes a finished session to the health store once. Quietly does nothing when syncing is
 * off, access was withdrawn, or the session is too short to count.
 */
export async function exportSessionToHealth(sessionId: string): Promise<'saved' | 'skipped'> {
  if (!(await canWrite())) return 'skipped';
  const bodyMassKg = await RematchHealth!.getBodyMassKg().catch(() => null);
  return exportOne(sessionId, bodyMassKg);
}

export interface HealthSyncSummary {
  saved: number;
  skipped: number;
  failed: number;
}

/**
 * Catch-up: writes recent sessions that never reached the health store (finished before
 * syncing was on, or while access was off). Safe to run repeatedly.
 */
export async function syncRecentSessionsToHealth(options: { days?: number; limit?: number } = {}): Promise<HealthSyncSummary> {
  const summary: HealthSyncSummary = { saved: 0, skipped: 0, failed: 0 };
  if (!(await canWrite())) return summary;
  await retryRemovals().catch((error) => console.warn('[rematch] Health removals failed', error));
  const db = getDb();
  const [results, savedRows] = await Promise.all([
    db
      .select({
        sessionId: schema.workoutResults.sessionId,
        createdAt: schema.workoutResults.createdAt,
        completionMs: schema.workoutResults.completionMs,
        isAbandoned: schema.workoutResults.isAbandoned,
      })
      .from(schema.workoutResults),
    db.select({ key: schema.appMeta.key }).from(schema.appMeta).where(like(schema.appMeta.key, `${SAVED_PREFIX}%`)),
  ]);
  const saved = new Set(savedRows.map((r) => r.key.slice(SAVED_PREFIX.length)));
  const todo = selectBackfill(results, saved, { now: Date.now(), days: options.days ?? 90, limit: options.limit ?? 200 });
  const bodyMassKg = todo.length ? await RematchHealth!.getBodyMassKg().catch(() => null) : null;
  for (const r of todo) {
    try {
      const outcome = await exportOne(r.sessionId, bodyMassKg);
      summary[outcome] += 1;
    } catch (error) {
      summary.failed += 1;
      console.warn('[rematch] Health export failed', r.sessionId, error);
    }
  }
  return summary;
}

/**
 * Takes a deleted result back out of the health store, if REMATCH put it there. The phone may
 * refuse (it was just locked, or access was taken away), so what is left to do is written down first.
 */
export async function removeSessionFromHealth(sessionId: string): Promise<boolean> {
  const saved = await readSaved(sessionId);
  await setMetaValue(heartKey(sessionId), null).catch(() => undefined);
  if (!saved) return false;
  if (!RematchHealth || getHealthAvailability() !== 'available') {
    await setMetaValue(savedKey(sessionId), null);
    return false;
  }
  await setMetaValue(removalKey(sessionId), saved.id || 'saved');
  await setMetaValue(savedKey(sessionId), null);
  return finishRemoval(sessionId, saved.id);
}

const removalKey = (sessionId: string) => `${REMOVAL_PREFIX}${sessionId}`;

async function finishRemoval(sessionId: string, id: string): Promise<boolean> {
  try {
    const removed = await RematchHealth!.deleteWorkout(id, sessionId);
    await setMetaValue(removalKey(sessionId), null);
    return removed;
  } catch (error) {
    console.warn('[rematch] Health delete failed, trying again later', error);
    return false;
  }
}

/** Workouts the health store would not let go of the first time. */
async function retryRemovals(): Promise<void> {
  const rows = await getDb().select().from(schema.appMeta).where(like(schema.appMeta.key, `${REMOVAL_PREFIX}%`));
  for (const { key, value } of rows) {
    const sessionId = key.slice(REMOVAL_PREFIX.length);
    const id = value === 'saved' ? '' : value;
    if (await sessionExists(sessionId)) {
      // A restored backup brought the result back, and its workout never left.
      await setMetaValue(savedKey(sessionId), JSON.stringify({ id, kcal: null } satisfies SavedRecord));
      await setMetaValue(key, null);
    } else await finishRemoval(sessionId, id);
  }
}

/**
 * Average, peak and lowest heart rate a watch or band recorded during a session. Only
 * asked for while syncing is on (that is when read access was requested). Found values
 * are cached once the session is old enough for the watch to have sent everything.
 */
export async function getSessionHeartRate(sessionId: string): Promise<HeartRateSummary | null> {
  if (!RematchHealth || !useSettings.getState().healthSync || getHealthAvailability() !== 'available') return null;
  const cached = await getMetaValue(heartKey(sessionId));
  if (cached) {
    try {
      return JSON.parse(cached) as HeartRateSummary;
    } catch {
      // Re-read below.
    }
  }
  const db = getDb();
  const session = (await db.select().from(schema.workoutSessions).where(eq(schema.workoutSessions.id, sessionId)).limit(1))[0];
  const result = (await db.select().from(schema.workoutResults).where(eq(schema.workoutResults.sessionId, sessionId)).limit(1))[0];
  if (!session || !result || result.completionMs <= 0) return null;
  const { start, end } = sessionWindow({ startedAt: session.startedAt, pausedAccumulatedMs: session.pausedAccumulatedMs, completionMs: result.completionMs, endedAt: result.createdAt });
  const summary = await RematchHealth.getHeartRate(start, end).catch(() => null);
  if (summary && summary.avgBpm > 0) {
    // Turned off while reading: nothing may be left behind.
    const settled = Date.now() - result.createdAt > HEART_SETTLED_MS && useSettings.getState().healthSync;
    if (settled) await setMetaValue(heartKey(sessionId), JSON.stringify(summary)).catch(() => undefined);
    return summary;
  }
  return null;
}

/**
 * The active energy of a session, in kcal: what was handed to the health store, or an estimate
 * where that isn't known. Null while syncing is off or without a plausible weight.
 */
export async function getSessionEnergy(sessionId: string): Promise<number | null> {
  if (!RematchHealth || !useSettings.getState().healthSync) return null;
  const saved = await readSaved(sessionId);
  if (saved && saved.kcal !== null) return saved.kcal;
  // The weight the export reads comes first, so an export still under way ends up with the same number.
  const fresh = await RematchHealth.getBodyMassKg().catch(() => null);
  const bodyMassKg = fresh ?? (await getCachedHealthSnapshot())?.vitals?.bodyMassKg ?? null;
  return (await draftFor(sessionId, bodyMassKg))?.energyKcal ?? null;
}
