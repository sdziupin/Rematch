import { and, eq, getTableColumns, inArray } from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { getDb, withTransaction, type Db } from '../db/client';
import { NOTHING_ANSWERED, versionIdentity } from '../db/contentSync';
import { SCHEMA_VERSION } from '../db/migrations';
import { setMetaValue } from '../db/repository';
import * as schema from '../db/schema';
import { needsLongerChange, parseAthlete } from '../domain/athlete';
import { isCoachWorkoutId } from '../domain/coach';
import { isBetterScore } from '../domain/rematch';
import { SWITCH_PACES } from '../domain/sides';
import type { WorkoutStructure } from '../domain/types';
import { createId } from '../domain/id';
import { useSettings } from '../store/settingsStore';
import { forgetCoach } from './coachService';
import { saveDeviceSettings, type DeviceSettings } from './deviceSettings';
import { forgetHealthValues } from './healthRecords';
import { toScore } from './sessionService';

export const BACKUP_FORMAT = 'rematch-backup';
export const BACKUP_VERSION = 1;

type Rows<T extends keyof typeof TABLES> = (typeof TABLES)[T]['$inferSelect'][];

const TABLES = {
  profile: schema.userProfile,
  workouts: schema.workouts,
  versions: schema.workoutVersions,
  variants: schema.workoutVariants,
  sessions: schema.workoutSessions,
  events: schema.workoutSessionEvents,
  checkpoints: schema.workoutCheckpoints,
  results: schema.workoutResults,
  feedback: schema.postWorkoutFeedback,
  enrollments: schema.programEnrollments,
} as const;

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  schemaVersion: number;
  exportedAt: number;
  /** Device settings that change how somebody trains. Backups from before 1.8.0 have none. */
  settings?: Partial<Pick<DeviceSettings, 'neckFriendly' | 'switchPace'>>;
  data: {
    profile: Rows<'profile'>;
    workouts: Rows<'workouts'>;
    versions: Rows<'versions'>;
    variants: Rows<'variants'>;
    sessions: Rows<'sessions'>;
    events: Rows<'events'>;
    checkpoints: Rows<'checkpoints'>;
    results: Rows<'results'>;
    feedback: Rows<'feedback'>;
    enrollments: Rows<'enrollments'>;
  };
}

export class BackupError extends Error {}

/** Everything the athlete created. Shipped library content is re-synced, not exported. */
export async function createBackup(): Promise<Backup> {
  const db = getDb();
  const sessions = await db.select().from(schema.workoutSessions);
  const results = await db.select().from(schema.workoutResults);
  const custom = await db.select().from(schema.workouts).where(eq(schema.workouts.source, 'custom'));
  const referencedWorkouts = new Set([...sessions.map((s) => s.workoutId), ...results.map((r) => r.workoutId), ...custom.map((w) => w.id)]);
  const referencedVersions = new Set([...sessions.map((s) => s.workoutVersionId), ...results.map((r) => r.workoutVersionId)]);
  const workouts = referencedWorkouts.size ? await db.select().from(schema.workouts).where(inArray(schema.workouts.id, [...referencedWorkouts])) : [];
  const allVersions = await db.select().from(schema.workoutVersions);
  const versions = allVersions.filter((v) => referencedVersions.has(v.id) || custom.some((w) => w.id === v.workoutId));
  const versionIds = new Set(versions.map((v) => v.id));
  const variants = (await db.select().from(schema.workoutVariants)).filter((v) => versionIds.has(v.workoutVersionId));
  const { neckFriendly, switchPace } = useSettings.getState();
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    settings: { neckFriendly, switchPace },
    data: {
      profile: await db.select().from(schema.userProfile),
      workouts,
      versions,
      variants,
      sessions: sessions.filter((s) => ['completed', 'abandoned'].includes(s.status)),
      events: await db.select().from(schema.workoutSessionEvents),
      checkpoints: await db.select().from(schema.workoutCheckpoints),
      results,
      feedback: await db.select().from(schema.postWorkoutFeedback),
      enrollments: await db.select().from(schema.programEnrollments),
    },
  };
}

export function serializeBackup(backup: Backup): string {
  return JSON.stringify(backup);
}

export function backupFileName(ts = Date.now()): string {
  const d = new Date(ts);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return `rematch-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/** Validates an imported file. Throws `BackupError` with a message fit for the athlete. */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupError('That file is not a REMATCH backup (it is not valid JSON).');
  }
  const b = raw as Partial<Backup>;
  if (!b || typeof b !== 'object' || b.format !== BACKUP_FORMAT) throw new BackupError('That file is not a REMATCH backup.');
  if (typeof b.version !== 'number' || b.version > BACKUP_VERSION) throw new BackupError('This backup was made by a newer version of REMATCH. Update the app and try again.');
  const data = b.data as Partial<Backup['data']> | undefined;
  if (!data) throw new BackupError('The backup is missing its data.');
  for (const key of Object.keys(TABLES) as (keyof typeof TABLES)[]) {
    if (!Array.isArray(data[key])) throw new BackupError(`The backup is incomplete (missing ${key}).`);
  }
  const sessionIds = new Set(data.sessions!.map((s) => s.id));
  for (const r of data.results!) {
    if (!sessionIds.has(r.sessionId)) throw new BackupError('The backup is damaged: a result points to a missing session.');
  }
  return b as Backup;
}

function identityOf(v: Backup['data']['versions'][number]): string {
  if (v.contentHash) return v.contentHash;
  let scoring = 'time';
  try {
    scoring = (JSON.parse(v.rulesJson) as { scoring?: string }).scoring ?? 'time';
  } catch {
    // default
  }
  return versionIdentity(JSON.parse(v.structureJson) as WorkoutStructure, scoring);
}

/** SQLite builds before 3.32 take no more than 999 values per statement. */
const MAX_VALUES = 999;
const MAX_ROWS = 50;

/** Inserts many rows with few statements: a long history has tens of thousands of events, and everything else waits for them. */
async function insertAll<T extends SQLiteTable>(tx: Db, table: T, rows: T['$inferInsert'][]) {
  const size = Math.min(MAX_ROWS, Math.floor(MAX_VALUES / Object.keys(getTableColumns(table)).length));
  for (let i = 0; i < rows.length; i += size) await tx.insert(table).values(rows.slice(i, i + size));
}

async function recomputeAllPbs(tx: Db) {
  const results = await tx.select().from(schema.workoutResults);
  const best = new Map<string, schema.ResultRow>();
  for (const r of [...results].sort((a, b) => a.createdAt - b.createdAt)) {
    const key = `${r.workoutId}|${r.workoutVersionId}|${r.workoutVariantId}|${r.scalingCategory}`;
    const current = best.get(key);
    if (isBetterScore(toScore(r), current ? toScore(current) : null)) best.set(key, r);
  }
  await tx.delete(schema.personalBests);
  await insertAll(
    tx,
    schema.personalBests,
    [...best.values()].map((r) => ({
      id: createId(),
      workoutId: r.workoutId,
      workoutVersionId: r.workoutVersionId,
      workoutVariantId: r.workoutVariantId,
      scalingCategory: r.scalingCategory,
      resultId: r.id,
      sessionId: r.sessionId,
      completionMs: r.completionMs,
      scoreType: r.scoreType,
      scoreReps: r.scoreReps,
      achievedAt: r.createdAt,
    })),
  );
}

/** The device settings a backup brings along. What older backups leave out follows from the answers, as it did when they were given. */
function settingsFrom({ settings, data }: Backup): Partial<DeviceSettings> {
  const athlete = parseAthlete(data.profile[0]?.restrictions);
  const neck = athlete ? athlete.areas.includes('neck') : settings?.neckFriendly;
  const pace = SWITCH_PACES.find((p) => p === settings?.switchPace) ?? (athlete && needsLongerChange(athlete.needs) ? 'long' : undefined);
  return { ...(typeof neck === 'boolean' && { neckFriendly: neck }), ...(pace && { switchPace: pace }) };
}

/**
 * Replaces all personal data with the backup's. Library content stays as shipped, and so does what
 * a coach has sent to this phone since: the coach was told it arrived and would not send it again.
 */
export async function restoreBackup(backup: Backup, { keepCoachWorkouts = true } = {}): Promise<{ sessions: number; results: number }> {
  const d = backup.data;
  const restored = await withTransaction(async (tx) => {
    // 1. Clear personal data.
    await tx.delete(schema.personalBests);
    await tx.delete(schema.postWorkoutFeedback);
    await tx.delete(schema.workoutCheckpoints);
    await tx.delete(schema.workoutSessionEvents);
    await tx.delete(schema.workoutResults);
    await tx.delete(schema.workoutSessions);
    await tx.delete(schema.programEnrollments);
    const custom = (await tx.select({ id: schema.workouts.id }).from(schema.workouts).where(eq(schema.workouts.source, 'custom'))).map((w) => w.id);
    const kept = new Set(custom.filter((id) => keepCoachWorkouts && isCoachWorkoutId(id)));
    const ids = custom.filter((id) => !kept.has(id));
    if (ids.length) {
      const versions = await tx.select({ id: schema.workoutVersions.id }).from(schema.workoutVersions).where(inArray(schema.workoutVersions.workoutId, ids));
      if (versions.length) await tx.delete(schema.workoutVariants).where(inArray(schema.workoutVariants.workoutVersionId, versions.map((v) => v.id)));
      await tx.delete(schema.workoutVersions).where(inArray(schema.workoutVersions.workoutId, ids));
      await tx.delete(schema.workouts).where(inArray(schema.workouts.id, ids));
    }

    // 2. Profile: keep the local row id, take the backup's preferences.
    const backupProfile = d.profile[0];
    const local = (await tx.select().from(schema.userProfile).limit(1))[0];
    if (backupProfile) {
      const { id: _id, createdAt: _c, ...prefs } = backupProfile;
      if (local) await tx.update(schema.userProfile).set({ ...prefs, updatedAt: Date.now() }).where(eq(schema.userProfile.id, local.id));
      else await tx.insert(schema.userProfile).values(backupProfile);
    }

    // 3. Workouts the backup refers to that this install doesn't have (custom ones, retired content).
    const localWorkouts = new Set((await tx.select({ id: schema.workouts.id }).from(schema.workouts)).map((w) => w.id));
    for (const w of d.workouts) {
      if (!localWorkouts.has(w.id)) {
        await tx.insert(schema.workouts).values(w);
        localWorkouts.add(w.id);
      }
    }

    // 4. Versions: match by identity so ids from another install map onto ours.
    const versionMap = new Map<string, string>();
    const raced = new Set(d.sessions.map((s) => s.workoutVariantId));
    const localVersions = await tx.select().from(schema.workoutVersions);
    const usedIds = new Set(localVersions.map((v) => v.id));
    for (const v of d.versions) {
      const identity = identityOf(v);
      const match = localVersions.find((l) => l.workoutId === v.workoutId && (l.contentHash ?? identityOf(l)) === identity);
      if (match) {
        versionMap.set(v.id, match.id);
        // Sizes are cut better from time to time. A time only means something against the cut it was raced with.
        for (const variant of d.variants.filter((x) => x.workoutVersionId === v.id && raced.has(x.id))) {
          await tx
            .update(schema.workoutVariants)
            .set({ structureJson: variant.structureJson })
            .where(and(eq(schema.workoutVariants.workoutVersionId, match.id), eq(schema.workoutVariants.partialKey, variant.partialKey)));
        }
        continue;
      }
      let id = v.id;
      let versionNumber = v.version;
      if (usedIds.has(id)) {
        // Renumber so the id and the version number agree (content sync relies on it).
        versionNumber = localVersions.filter((l) => l.workoutId === v.workoutId).reduce((m, l) => Math.max(m, l.version), v.version) + 1;
        while (usedIds.has(`${v.workoutId}-v${versionNumber}`)) versionNumber += 1;
        id = `${v.workoutId}-v${versionNumber}`;
      }
      usedIds.add(id);
      versionMap.set(v.id, id);
      const isCustom = !kept.has(v.workoutId) && d.workouts.find((w) => w.id === v.workoutId)?.source === 'custom';
      const row = { ...v, id, version: versionNumber, contentHash: identity, isCurrent: isCustom ? v.isCurrent : false };
      await tx.insert(schema.workoutVersions).values(row);
      localVersions.push(row);
      for (const variant of d.variants.filter((x) => x.workoutVersionId === v.id)) {
        await tx.insert(schema.workoutVariants).values({ ...variant, id: `${id}-${variant.partialKey}`, workoutVersionId: id });
      }
    }
    const mapVersion = (id: string) => versionMap.get(id) ?? id;
    const variantPartial = new Map(d.variants.map((v) => [v.id, v.partialKey]));
    const mapVariant = (variantId: string, oldVersionId: string) => {
      const partial = variantPartial.get(variantId) ?? variantId.slice(oldVersionId.length + 1);
      return `${mapVersion(oldVersionId)}-${partial}`;
    };

    // 5. History.
    const onLocalVersion = <T extends { workoutVersionId: string; workoutVariantId: string }>(row: T): T => ({
      ...row,
      workoutVersionId: mapVersion(row.workoutVersionId),
      workoutVariantId: mapVariant(row.workoutVariantId, row.workoutVersionId),
    });
    await insertAll(tx, schema.workoutSessions, d.sessions.map(onLocalVersion));
    const sessionIds = new Set(d.sessions.map((s) => s.id));
    const ofKnownSession = (row: { sessionId: string }) => sessionIds.has(row.sessionId);
    await insertAll(tx, schema.workoutSessionEvents, d.events.filter(ofKnownSession));
    await insertAll(tx, schema.workoutCheckpoints, d.checkpoints.filter(ofKnownSession));
    await insertAll(tx, schema.workoutResults, d.results.map(onLocalVersion));
    await insertAll(tx, schema.postWorkoutFeedback, d.feedback.filter(ofKnownSession));
    await insertAll(tx, schema.programEnrollments, d.enrollments);

    // 6. PBs are derived data: rebuild them.
    await recomputeAllPbs(tx);
    return { sessions: d.sessions.length, results: d.results.length };
  });
  await saveDeviceSettings(settingsFrom(backup));
  return restored;
}

/** Wipes personal data (history, PBs, programs, custom workouts, everything the athlete said about themselves, the coach connection, what Health told us) and resets onboarding. */
export async function resetAllData() {
  // First, so a sync that is still running has nothing left to write to.
  await forgetCoach();
  const empty: Backup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    data: { profile: [], workouts: [], versions: [], variants: [], sessions: [], events: [], checkpoints: [], results: [], feedback: [], enrollments: [] },
  };
  await restoreBackup(empty, { keepCoachWorkouts: false });
  await setMetaValue('health.snapshot', null);
  await setMetaValue('health.scope', null);
  await forgetHealthValues();
  const now = Date.now();
  await getDb().update(schema.userProfile).set({ ...NOTHING_ANSWERED, displayName: null, createdAt: now, updatedAt: now });
}
