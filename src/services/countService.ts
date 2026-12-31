import { eq } from 'drizzle-orm';
import { withTransaction, type Db } from '../db/client';
import * as schema from '../db/schema';
import type { ActiveWorkoutState } from '../domain/types';
import { openSets, recount, shiftCheckpoints, type OpenSet, type SetRef } from '../engine/count';
import { normalizeState } from '../engine/workoutEngine';
import { forgetVerdict, settlingDone } from './rewardService';
import { recomputePb } from './sessionService';

/** Reps told after the fact: in the rest right behind a set, or later on its result. */
export interface Count extends SetRef {
  reps: number;
}

/** Every total written down from this set on moves along with it. */
async function shiftStored(tx: Db, sessionId: string, set: OpenSet, by: number) {
  if (by === 0) return;
  const c = schema.workoutCheckpoints;
  const rows = await tx.select().from(c).where(eq(c.sessionId, sessionId));
  const shifted = shiftCheckpoints(rows, set, by);
  for (let i = 0; i < rows.length; i++) if (shifted[i] !== rows[i]) await tx.update(c).set({ reps: shifted[i].reps }).where(eq(c.id, rows[i].id));
}

/** A set counted while the fight goes on. The session itself is saved by the fight. */
export function saveCount(sessionId: string, set: OpenSet, by: number): Promise<void> {
  return withTransaction((tx) => shiftStored(tx, sessionId, set, by));
}

/** The sets of a finished fight that can be counted, or null when there are none. */
export function countable(currentStateJson: string): { state: ActiveWorkoutState; sets: OpenSet[] } | null {
  try {
    const state = normalizeState(JSON.parse(currentStateJson) as ActiveWorkoutState);
    const sets = openSets(state);
    return sets.length ? { state, sets } : null;
  } catch {
    return null;
  }
}

/**
 * Puts the reps of a finished fight right, and with them everything that was worked out from the
 * old number: splits, score, personal best, medal and stickers.
 */
export async function correctCounts(sessionId: string, counts: Count[]): Promise<boolean> {
  // A verdict on its way in would still be about the old number.
  await settlingDone();
  return withTransaction(async (tx) => {
    const session = (await tx.select().from(schema.workoutSessions).where(eq(schema.workoutSessions.id, sessionId)).limit(1))[0];
    const result = (await tx.select().from(schema.workoutResults).where(eq(schema.workoutResults.sessionId, sessionId)).limit(1))[0];
    if (!session || !result) return false;
    let state = normalizeState(JSON.parse(session.currentStateJson) as ActiveWorkoutState);
    const before = state;
    for (const { reps, ...at } of counts) {
      const set = openSets(state).find((s) => s.round === at.round && s.step === at.step);
      const next = set ? recount(state, at, reps) : state;
      if (!set || next === state) continue;
      await shiftStored(tx, sessionId, set, (next.totalReps ?? 0) - (state.totalReps ?? 0));
      state = next;
    }
    if (state === before) return false;
    // `updatedAt` stays: it says when this was trained, not when somebody remembered the number.
    await tx.update(schema.workoutSessions).set({ currentStateJson: JSON.stringify(state) }).where(eq(schema.workoutSessions.id, sessionId));
    await tx
      .update(schema.workoutResults)
      .set({ totalReps: state.totalReps ?? 0, ...(result.scoreType === 'reps' && { scoreReps: state.totalReps ?? 0 }) })
      .where(eq(schema.workoutResults.id, result.id));
    await recomputePb(tx, result);
    await forgetVerdict(tx, sessionId);
    return true;
  });
}
