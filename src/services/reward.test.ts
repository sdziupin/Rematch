import test from 'node:test';
import assert from 'node:assert/strict';
import { and, eq } from 'drizzle-orm';
import { localDateKey } from '../content/daily';
import { dareById, dareFor } from '../content/dares';
import { WORKOUT_SEEDS } from '../content/seed';
import { configureDatabase, getDb } from '../db/client';
import { syncContent } from '../db/contentSync';
import { openNodeDriver } from '../db/nodeDriver';
import { loadWorkoutPlan, setMetaValue } from '../db/repository';
import * as schema from '../db/schema';
import { medalTargets } from '../domain/medals';
import type { PartialKey } from '../domain/types';
import { completeStep, skipRest, startWorkout, tick, type EngineEvent } from '../engine/workoutEngine';
import { useSettings } from '../store/settingsStore';
import { createBackup, parseBackup, restoreBackup, serializeBackup } from './backupService';
import { confirmDare, dareOf, daresDone, dareToday, getGrudges, getMedalCase, getMedals, getRewards, getStickers, settleRewards, settlingDone, takeDare, takeHaul } from './rewardService';
import { abandonSession, appendEvent, createSession, deleteSession, finishSession, forgetWritten, getCheckpoints, recordEngineEvents } from './sessionService';

async function freshDb() {
  await configureDatabase(openNodeDriver(':memory:'));
  await syncContent();
  useSettings.getState().update({ neckFriendly: true, weekStartsOn: 1 });
}

const seed = (slug: string) => WORKOUT_SEEDS.find((w) => w.slug === slug)!;
const pick = (slug: string, at: Date) => setMetaValue('daily.pick', JSON.stringify({ date: localDateKey(at), workoutId: `w-${slug}` }));

interface Fight {
  partial?: PartialKey;
  /** Seconds per movement; a function gets the round index. */
  pace?: number | ((round: number) => number);
  pause?: boolean;
  opponent?: string;
  dare?: boolean;
  quit?: boolean;
  skipRests?: boolean;
}

/** Fights a workout through the real engine and telemetry, ending at `at`. */
async function fight(slug: string, at: Date, o: Fight = {}): Promise<string> {
  const plan = (await loadWorkoutPlan(`w-${slug}`, o.partial ?? 'full'))!;
  const { sessionId, state } = await createSession({
    workoutId: plan.workout.id, workoutVersionId: plan.version.id, workoutVariantId: plan.variant.id, scalingCategory: 'rx', structure: plan.structure, partialKey: o.partial ?? 'full', opponentSessionId: o.opponent,
  });
  if (o.dare) await takeDare(sessionId, { id: plan.workout.id, kind: plan.workout.kind, structure: seed(slug).structure }, at);
  const log: EngineEvent[] = [];
  let r = startWorkout(state, 0);
  log.push(...r.events);
  let t = 0;
  if (o.pause) await appendEvent(sessionId, 'WorkoutPaused', {}, 0);
  while (r.state.phase !== 'completed') {
    const s = r.state;
    const e = s.rounds[s.currentRoundIndex].exercises[s.currentExerciseIndex];
    if (s.phase === 'rest') t = o.skipRests ? t + 1000 : s.restEndsAtMs!;
    else if (e.durationSec) t = s.stepStartedAtMs! + e.durationSec * 1000;
    else t += (typeof o.pace === 'function' ? o.pace(s.currentRoundIndex) : (o.pace ?? 30)) * 1000;
    r = s.phase === 'rest' && o.skipRests ? skipRest(s, t) : s.phase === 'rest' || e.durationSec ? tick(s, t) : completeStep(s, t);
    log.push(...r.events);
    if (o.quit) break;
  }
  await recordEngineEvents(sessionId, log);
  if (o.quit) await abandonSession(sessionId, r.state, t);
  else await finishSession(sessionId, r.state, t);
  await getDb().update(schema.workoutResults).set({ createdAt: at.getTime() }).where(eq(schema.workoutResults.sessionId, sessionId));
  return sessionId;
}

/** Local noon, so many days from a Monday long ago. */
const day = (n: number, hour = 12) => new Date(2026, 5, 1 + n, hour);

test('medals come from the results, in every size, and history counts', async () => {
  await freshDb();
  const t = medalTargets(seed('jackpot').structure)!;
  const steps = 21;
  await fight('jackpot', day(0), { pace: (t.bronze - 4) / steps });
  assert.deepEqual(await getMedalCase('w-jackpot'), { best: 'bronze', sizes: { full: 'bronze' } });
  await fight('jackpot', day(1), { pace: (t.gold - 4) / steps });
  await fight('jackpot', day(2), { pace: 200, partial: 'half' });
  await fight('jackpot', day(3), { pace: (t.silver - 4) / steps });
  const cases = await getMedals();
  assert.deepEqual(cases.get('w-jackpot'), { best: 'gold', sizes: { full: 'gold' } }, 'a worse day does not take a medal away');
  assert.equal(cases.size, 1);
});

test('the result knows the medal, what was there before, and what is new', async () => {
  await freshDb();
  const t = medalTargets(seed('jackpot').structure)!;
  const first = await getRewards(await fight('jackpot', day(0), { pace: (t.silver - 4) / 21 }));
  assert.deepEqual([first?.medal, first?.before], ['silver', null]);
  assert.ok(first!.stickers.some((s) => s.id === 'day-one'));
  const second = await getRewards(await fight('jackpot', day(1), { pace: (t.gold - 4) / 21 }));
  assert.deepEqual([second?.medal, second?.before], ['gold', 'silver']);
  assert.ok(second!.stickers.some((s) => s.id === 'gold'));
  assert.ok(!second!.stickers.some((s) => s.id === 'day-one'), 'a sticker is earned once');
  // Looking at it again changes nothing.
  assert.deepEqual((await getRewards(second!.stickers[0] ? (await getStickers()).get('gold')!.sessionId : ''))?.stickers.map((s) => s.id), second!.stickers.map((s) => s.id));
});

test('somebody new is not congratulated on their past', async () => {
  await freshDb();
  await settleRewards();
  assert.equal(await takeHaul(), null);
  await getRewards(await fight('jackpot', day(0)));
  await getRewards(await fight('jackpot', day(1)));
  assert.equal(await takeHaul(), null);
});

test('stickers read how the fight went', async () => {
  await freshDb();
  const slow = await fight('jackpot', day(0), { pace: 30 });
  const ids = async (id: string) => (await getRewards(id))!.stickers.map((s) => s.id);
  await ids(slow);
  // Behind at halfway, then flying; the last round is the fastest.
  const comeback = await ids(await fight('jackpot', day(1), { pace: (r) => (r < 4 ? 32 : 20), opponent: slow }));
  assert.ok(comeback.includes('comeback') && !comeback.includes('wire') && !comeback.includes('strong-finish'), comeback.join());
  const wire = await ids(await fight('jackpot', day(2), { pace: (r) => 25 - r, opponent: slow }));
  assert.ok(wire.includes('wire') && wire.includes('strong-finish'), wire.join());
  const close = await ids(await fight('jackpot', day(20), { pace: 30.1, opponent: slow }));
  assert.ok(close.includes('photo-finish') && close.includes('welcome-back'), close.join());
  await fight('couch', day(21), { quit: true });
  const back = await ids(await fight('couch', day(22, 23), { pace: 20 }));
  assert.ok(back.includes('unfinished') && back.includes('clean-sheet') && back.includes('night-shift'), back.join());
});

test('a dare the app can see settles itself, a silly one waits for a word', async () => {
  await freshDb();
  // Find a day of each kind for the same monster.
  const days = Array.from({ length: 60 }, (_, i) => i);
  const strong = days.find((d) => dareFor(localDateKey(day(d)), seed('jackpot')).id === 'strong-finish')!;
  const silly = days.find((d) => !dareFor(localDateKey(day(d)), seed('jackpot')).check)!;

  await pick('jackpot', day(strong));
  const missed = await getRewards(await fight('jackpot', day(strong, 9), { dare: true, pace: 30 }));
  assert.equal(missed?.dare?.state, 'missed');
  assert.equal((await daresDone()).count, 0);
  // Same day, second try: the dare is still on.
  const won = await getRewards(await fight('jackpot', day(strong, 18), { dare: true, pace: (r) => 30 - r }));
  assert.equal(won?.dare?.state, 'done');
  assert.equal(won?.newHat?.id, 'headband');
  assert.equal((await daresDone()).count, 1);

  await pick('jackpot', day(silly));
  const id = await fight('jackpot', day(silly), { dare: true });
  assert.equal((await getRewards(id))?.dare?.state, 'ask');
  await confirmDare(id);
  await confirmDare(id);
  assert.equal((await getRewards(id))?.dare?.state, 'done');
  assert.equal((await daresDone()).count, 2);
  // Once a day: the next fight has none.
  assert.equal((await getRewards(await fight('jackpot', day(silly, 20), { dare: true })))?.dare, null);
});

test('only the monster of the day comes with a dare', async () => {
  await freshDb();
  await pick('jackpot', day(0));
  assert.equal((await getRewards(await fight('ufo', day(0), { dare: true })))?.dare, null);
  assert.equal((await getRewards(await fight('jackpot', day(0), { dare: true, quit: true })))?.dare, null, 'an unfinished fight settles nothing');
});

test('three courses finish with whichever comes last', async () => {
  await freshDb();
  const now = new Date();
  const at = (minutes: number) => new Date(now.getTime() + minutes * 1000);
  await pick('jackpot', now);
  const fightId = await fight('jackpot', at(1));
  await getDb().insert(schema.workoutSessionEvents).values({ id: 'dare', sessionId: fightId, type: 'DareTaken', payloadJson: JSON.stringify({ dare: 'three-courses', date: localDateKey(now) }), elapsedActiveMs: 0, createdAt: now.getTime() });
  assert.equal((await getRewards(fightId))?.dare?.state, 'open');
  await fight('toaster', at(2));
  const last = await getRewards(await fight('bathtub', at(3)));
  assert.equal(last?.dare?.state, 'done');
  assert.ok(last!.stickers.some((s) => s.id === 'three-courses'));
  assert.equal((await getRewards(fightId))?.dare?.state, 'done');
});

const dared = (sessionId: string, dare: string, at: Date) =>
  getDb().insert(schema.workoutSessionEvents).values({ id: `dare-${sessionId}`, sessionId, type: 'DareTaken', payloadJson: JSON.stringify({ dare, date: localDateKey(at) }), elapsedActiveMs: 0, createdAt: at.getTime() });

test('midnight does not eat the last course', async () => {
  await freshDb();
  const evening = day(3, 23);
  const after = (minutes: number) => new Date(evening.getTime() + minutes * 60_000);
  await fight('toaster', after(20));
  const fightId = await fight('jackpot', after(65));
  await dared(fightId, 'three-courses', evening);
  assert.notEqual((await getRewards(fightId))?.dare?.state, 'done');
  const last = await getRewards(await fight('bathtub', after(80)));
  assert.equal(last?.dare?.state, 'done');
  assert.deepEqual([...(await daresDone()).dates], [localDateKey(evening)]);
});

test('a rest that runs out on its own was not skipped', async () => {
  await freshDb();
  const patient = await fight('zephyr', day(0));
  await dared(patient, 'full-rest', day(0));
  assert.equal((await getRewards(patient))?.dare?.state, 'done');
  const hasty = await fight('zephyr', day(1), { skipRests: true });
  await dared(hasty, 'full-rest', day(1));
  assert.equal((await getRewards(hasty))?.dare?.state, 'missed');
});

test('whoever asks while the history is being judged gets a fresh look right after', async () => {
  await freshDb();
  await fight('jackpot', day(0));
  const first = settleRewards();
  const second = settleRewards();
  assert.notEqual(second, first, 'the run under way may have missed the newest result');
  assert.equal(settleRewards(), second, 'one more run is enough for everybody waiting');
  await second;
  const id = await fight('jackpot', day(1), { pace: 20 });
  assert.ok((await getRewards(id))!.rounds.length > 0);
});

test('waiting for the verdicts includes the run that was asked for in the meantime', async () => {
  await freshDb();
  const first = settleRewards();
  const waiting = settlingDone();
  let judged = false;
  const second = settleRewards().then(() => {
    judged = true;
  });
  await waiting;
  assert.equal(judged, true);
  await Promise.all([first, second]);
});

test('rewards travel with a backup and go away with their session', async () => {
  await freshDb();
  await pick('jackpot', day(0));
  const id = await fight('jackpot', day(0), { pace: 25 });
  await getRewards(id);
  await getDb().insert(schema.workoutSessionEvents).values({ id: 'done', sessionId: id, type: 'DareDone', payloadJson: JSON.stringify({ dare: 'bow', date: localDateKey(day(0)) }), elapsedActiveMs: 0, createdAt: 1 });
  const before = [...(await getStickers()).keys()];
  assert.ok(before.length > 0);
  const file = serializeBackup(await createBackup());
  await freshDb();
  await restoreBackup(parseBackup(file));
  assert.deepEqual([...(await getStickers()).keys()], before);
  assert.equal((await daresDone()).count, 1);
  await deleteSession(id);
  assert.equal((await getStickers()).size, 0);
  assert.equal((await daresDone()).count, 0);
});

test('a history from before stickers is judged once, in order', async () => {
  await freshDb();
  for (let i = 0; i < 6; i++) await fight('jackpot', day(i), { pace: 40 - i });
  await Promise.all([settleRewards(), settleRewards()]);
  const have = await getStickers();
  assert.equal(have.get('day-one')?.at, day(0).getTime());
  assert.equal(have.get('old-friends')?.at, day(4).getTime());
  const rows = await getDb().select().from(schema.workoutSessionEvents).where(and(eq(schema.workoutSessionEvents.type, 'RewardsSettled')));
  assert.equal(rows.length, 6);
  assert.ok(dareById('bow'));
  // It is news once.
  assert.deepEqual(await takeHaul(), { medals: (await getMedals()).size, stickers: have.size });
  assert.equal(await takeHaul(), null);
});

test('a set ticked off by mistake leaves no trace once it is taken back', async () => {
  await freshDb();
  const plan = (await loadWorkoutPlan('w-jackpot', 'full'))!;
  const { sessionId, state } = await createSession({ workoutId: plan.workout.id, workoutVersionId: plan.version.id, workoutVariantId: plan.variant.id, scalingCategory: 'rx', structure: plan.structure, partialKey: 'full' });
  const trail = async () => ({
    checkpoints: (await getCheckpoints(sessionId)).map((c) => c.checkpointKey),
    events: (await getDb().select().from(schema.workoutSessionEvents).where(eq(schema.workoutSessionEvents.sessionId, sessionId))).map((e) => e.type).sort(),
  });
  const go = startWorkout(state, 0);
  await recordEngineEvents(sessionId, go.events);
  const one = completeStep(go.state, 20_000);
  await recordEngineEvents(sessionId, one.events);
  const before = await trail();
  assert.equal(before.checkpoints.length, 1);

  const slip = completeStep(one.state, 20_400);
  const written = await recordEngineEvents(sessionId, slip.events);
  const crit = await appendEvent(sessionId, 'CriticalHit', {}, 20_400);
  assert.equal((await trail()).checkpoints.length, 2);
  await forgetWritten({ ...written, events: [...written.events, crit] });
  assert.deepEqual(await trail(), before);

  // The same set, done for real this time, is recorded once.
  await recordEngineEvents(sessionId, completeStep(one.state, 41_000).events);
  assert.deepEqual((await getCheckpoints(sessionId)).map((c) => c.elapsedActiveMs), [20_000, 41_000]);
});

test('the fight remembers which dare it was started with', async () => {
  await freshDb();
  const at = day(2);
  await pick('jackpot', at);
  const dared = await fight('jackpot', at, { dare: true });
  assert.deepEqual(await dareOf(dared), dareFor(localDateKey(at), seed('jackpot')));
  assert.equal(await dareOf(await fight('jackpot', at)), null);
});

test('Today knows the dare before, during and after the fight', async () => {
  await freshDb();
  // Dares take turns: one of these two days has a silly one, the other one the app can check.
  const states: string[] = [];
  for (const at of [day(8), day(9)]) {
    await pick('jackpot', at);
    const jackpot = { id: 'w-jackpot', kind: seed('jackpot').kind, structure: seed('jackpot').structure };
    const before = await dareToday(jackpot, at);
    assert.equal(before?.state, 'new');
    assert.deepEqual(before?.dare, dareFor(localDateKey(at), jackpot));
    assert.equal(await dareToday({ ...jackpot, id: 'w-toaster' }, at), null, 'only the monster of the day has one');

    await fight('jackpot', at, { dare: true, quit: true });
    assert.equal((await dareToday(jackpot, at))?.state, 'new', 'walking away settles nothing');

    const sessionId = await fight('jackpot', at, { dare: true });
    await getRewards(sessionId);
    const after = (await dareToday(jackpot, at))!;
    assert.equal(after.sessionId, sessionId);
    states.push(before!.dare.check ? 'checked' : after.state);
    if (after.state !== 'ask') continue;
    await confirmDare(sessionId);
    const done = (await dareToday(jackpot, at))!;
    assert.equal(done.state, 'done');
    assert.equal(done.hats.toNext, after.hats.toNext === 1 ? 2 : after.hats.toNext - 1);
  }
  assert.deepEqual([...states].sort(), ['ask', 'checked']);
});

test('the library asks for a rematch where the next medal is close', async () => {
  await freshDb();
  const t = medalTargets(seed('jackpot').structure)!;
  const steps = 21;
  const now = day(10).getTime();
  assert.deepEqual(await getGrudges(8, now), []);
  await fight('jackpot', day(1), { pace: (t.bronze - 4) / steps });
  await fight('jackpot', day(3), { pace: (t.silver + 25) / steps });
  assert.deepEqual(await getGrudges(8, day(4).getTime()), [], 'beaten yesterday, left alone today');
  const [grudge, ...others] = await getGrudges(8, now);
  assert.equal(others.length, 0);
  assert.deepEqual({ id: grudge.workoutId, partial: grudge.partial, medal: grudge.medal }, { id: 'w-jackpot', partial: 'full', medal: 'silver' });
  assert.ok(grudge.missing > 0 && grudge.missing <= 26, `${grudge.missing} seconds`);
  await fight('jackpot', day(5), { pace: (t.gold - 4) / steps });
  assert.deepEqual(await getGrudges(8, now), [], 'gold is as good as it gets');
  // Miles away is not an invitation either.
  await fight('couch', day(5), { pace: 900 });
  assert.deepEqual((await getGrudges(8, now)).map((g) => g.workoutId), []);
});
