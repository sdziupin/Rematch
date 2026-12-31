import test from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import { configureDatabase, getDb } from '../db/client';
import { syncContent } from '../db/contentSync';
import { openNodeDriver } from '../db/nodeDriver';
import { loadWorkoutPlan } from '../db/repository';
import * as schema from '../db/schema';
import { medalTargets } from '../domain/medals';
import { restingFrom } from '../engine/count';
import { startWorkout, tick, type EngineEvent } from '../engine/workoutEngine';
import { useSettings } from '../store/settingsStore';
import { correctCounts, countable, saveCount } from './countService';
import { getRewards, getStickers } from './rewardService';
import { createSession, finishSession, getCheckpoints, getPb, getResultSummary, getSession, recordEngineEvents } from './sessionService';

async function freshDb() {
  await configureDatabase(openNodeDriver(':memory:'));
  await syncContent();
  useSettings.getState().update({ neckFriendly: true, weekStartsOn: 1 });
}

/** Runs a fight on its own clock without anybody counting anything. */
async function uncounted(slug: string, at: Date): Promise<string> {
  const plan = (await loadWorkoutPlan(`w-${slug}`, 'full'))!;
  const { sessionId, state } = await createSession({ workoutId: plan.workout.id, workoutVersionId: plan.version.id, workoutVariantId: plan.variant.id, scalingCategory: 'rx', structure: plan.structure, partialKey: 'full' });
  const log: EngineEvent[] = [];
  let r = startWorkout(state, 0);
  log.push(...r.events);
  while (r.state.phase !== 'completed') {
    const s = r.state;
    const e = s.rounds[s.currentRoundIndex].exercises[s.currentExerciseIndex];
    r = tick(s, s.phase === 'rest' ? s.restEndsAtMs! : s.stepStartedAtMs! + e.durationSec! * 1000);
    log.push(...r.events);
  }
  await recordEngineEvents(sessionId, log);
  await finishSession(sessionId, r.state, log[log.length - 1].atMs);
  await getDb().update(schema.workoutResults).set({ createdAt: at.getTime() }).where(eq(schema.workoutResults.sessionId, sessionId));
  return sessionId;
}

const sets = async (id: string) => countable((await getSession(id))!.currentStateJson)!.sets;

test('counting a fight afterwards brings its score, splits, best and medal', async () => {
  await freshDb();
  const id = await uncounted('pulse', new Date(2026, 5, 1, 12));
  const before = (await getResultSummary(id))!;
  assert.equal(before.result.scoreReps, 0);
  assert.equal(before.isPb, false);
  assert.equal((await getRewards(id))!.medal, null);

  const open = await sets(id);
  assert.equal(open.length, 6);
  const gold = Math.ceil(medalTargets((await loadWorkoutPlan('w-pulse', 'full'))!.structure)!.gold / 6);
  assert.equal(await correctCounts(id, open.map((s) => ({ round: s.round, step: s.step, reps: gold }))), true);

  const after = (await getResultSummary(id))!;
  assert.equal(after.result.scoreReps, gold * 6);
  assert.equal(after.result.totalReps, gold * 6);
  assert.equal(after.isPb, true);
  assert.equal(after.pb!.scoreReps, gold * 6);
  assert.equal(after.session.updatedAt, before.session.updatedAt, 'remembering a number is not training');
  assert.deepEqual(after.checkpoints.filter((c) => c.checkpointKey.startsWith('round-')).map((c) => c.reps), [1, 2, 3, 4, 5, 6].map((n) => n * gold));
  assert.equal((await getRewards(id))!.medal, 'gold');
  assert.equal(await correctCounts(id, [{ round: 0, step: 0, reps: gold }]), false, 'the same number again changes nothing');
});

test('one number put right moves the best with it, and hands it on when it no longer is one', async () => {
  await freshDb();
  const first = await uncounted('pulse', new Date(2026, 5, 1, 12));
  const second = await uncounted('pulse', new Date(2026, 5, 3, 12));
  await correctCounts(first, [{ round: 0, step: 0, reps: 20 }]);
  await correctCounts(second, [{ round: 0, step: 0, reps: 25 }]);
  const { result: r } = (await getResultSummary(second))!;
  const best = () => getPb(r.workoutId, r.workoutVersionId, r.workoutVariantId, r.scalingCategory);
  assert.deepEqual([(await best())!.sessionId, (await best())!.scoreReps], [second, 25]);
  await correctCounts(second, [{ round: 0, step: 0, reps: 27 }]);
  assert.deepEqual([(await best())!.sessionId, (await best())!.scoreReps], [second, 27]);
  await correctCounts(second, [{ round: 0, step: 0, reps: 12 }]);
  assert.deepEqual([(await best())!.sessionId, (await best())!.scoreReps], [first, 20]);
});

test('stickers that hung on a slip of the finger go when it is put right', async () => {
  await freshDb();
  const id = await uncounted('pulse', new Date(2026, 5, 1, 12));
  await getRewards(id);
  const clean = [...(await getStickers()).keys()].sort();
  const open = await sets(id);
  await correctCounts(id, open.map((s) => ({ round: s.round, step: s.step, reps: s.most })));
  const lucky = (await getRewards(id))!;
  assert.equal(lucky.medal, 'gold');
  assert.ok((await getStickers()).size > clean.length, 'a gold medal is worth a sticker');
  await correctCounts(id, open.map((s) => ({ round: s.round, step: s.step, reps: 0 })));
  assert.equal((await getRewards(id))!.medal, null);
  assert.deepEqual([...(await getStickers()).keys()].sort(), clean);
});

test('a count during the rest moves the splits that were already written', async () => {
  await freshDb();
  const plan = (await loadWorkoutPlan('w-pulse', 'full'))!;
  const { sessionId, state } = await createSession({ workoutId: plan.workout.id, workoutVersionId: plan.version.id, workoutVariantId: plan.variant.id, scalingCategory: 'rx', structure: plan.structure, partialKey: 'full' });
  const start = startWorkout(state, 0);
  const rest = tick(start.state, 30_000);
  await recordEngineEvents(sessionId, [...start.events, ...rest.events]);
  await saveCount(sessionId, restingFrom(rest.state)!, 16);
  assert.deepEqual((await getCheckpoints(sessionId)).map((c) => [c.checkpointKey, c.reps]), [['r1-e1', 16], ['round-1', 16]]);
});
