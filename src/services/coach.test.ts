import test from 'node:test';
import assert from 'node:assert/strict';
import { configureDatabase, getDb } from '../db/client';
import { syncContent } from '../db/contentSync';
import { openNodeDriver } from '../db/nodeDriver';
import { getMetaValue, getWorkoutById, loadWorkoutPlan, setMetaValue, updateProfile } from '../db/repository';
import * as schema from '../db/schema';
import { COACH_API_PATH, type CoachSyncRequest, type CoachSyncResponse, type CoachWorkout } from '../domain/coachWire';
import { completeStep, startWorkout } from '../engine/workoutEngine';
import { createBackup, resetAllData, serializeBackup } from './backupService';
import {
  configureCoach,
  disconnectCoach,
  getCoachConnection,
  getCoachWorkoutInfo,
  listCoachWorkouts,
  markCoachWorkoutSeen,
  pairWithCoach,
  removeCoachWorkout,
  setCoachShareHealth,
  syncWithCoach,
} from './coachService';
import { archiveCustomWorkout } from './customWorkoutService';
import type { HealthSnapshot } from './healthService';
import { createSession, finishSession, recordEngineEvents, saveFeedback } from './sessionService';

const ORIGIN = 'https://coach.example.com';
const TOKEN = 'rmt_top-secret';
const MINUTE = 60_000;

interface Call {
  method: string;
  path: string;
  auth: string | null;
  text: string;
  body: CoachSyncRequest;
}
type Reply = Partial<CoachSyncResponse> | Response | Error;

/** A fresh database, an empty token store, a clock and a coach that answers what it is told to. */
async function setup() {
  await configureDatabase(openNodeDriver(':memory:'));
  await syncContent();
  const world = {
    now: Date.now(),
    token: null as string | null,
    calls: [] as Call[],
    /** Answers to the next /sync calls; after that the coach has nothing new. */
    replies: [] as Reply[],
    health: null as HealthSnapshot | null,
    syncs: () => world.calls.filter((c) => c.path === '/sync').map((c) => c.body),
    last: () => world.syncs().at(-1)!,
  };
  configureCoach({
    now: () => world.now,
    tokens: {
      get: async () => world.token,
      set: async (t) => void (world.token = t),
      delete: async () => void (world.token = null),
    },
    health: async () => world.health,
    app: { version: '9.9.9', platform: 'ios' },
    fetch: (async (url: string, init: RequestInit) => {
      assert.ok(url.startsWith(ORIGIN + COACH_API_PATH), url);
      const path = url.slice((ORIGIN + COACH_API_PATH).length);
      const text = String(init.body ?? '');
      world.calls.push({ method: init.method!, path, auth: new Headers(init.headers).get('Authorization'), text, body: text ? JSON.parse(text) : null });
      if (path === '/pair') return Response.json({ token: TOKEN, deviceId: 'd_1' });
      if (path === '/device') return new Response(null, { status: 204 });
      const reply = world.replies.shift() ?? {};
      if (reply instanceof Error) throw reply;
      if (reply instanceof Response) return reply;
      return Response.json({ accepted: true, seq: world.last().seq, needCatalog: false, workouts: [], withdrawn: [], ...reply });
    }) as typeof fetch,
  });
  return world;
}

const pair = (shareHealth = false) => pairWithCoach({ origin: ORIGIN, code: 'code' }, { shareHealth });
const status = (code: number, headers?: Record<string, string>) => Response.json({ error: 'x', message: 'why' }, { status: code, headers });

async function play(workoutId: string, stepMs: number, abandonAfter = Infinity) {
  const plan = (await loadWorkoutPlan(workoutId, 'quarter'))!;
  const { sessionId, state } = await createSession({ workoutId, workoutVersionId: plan.version.id, workoutVariantId: plan.variant.id, scalingCategory: 'rx', structure: plan.structure, partialKey: 'quarter' });
  let s = startWorkout(state, 0).state;
  let t = 0;
  for (let i = 0; s.phase === 'active' && i < abandonAfter; i++) {
    t += stepMs;
    const r = completeStep(s, t);
    s = r.state;
    await recordEngineEvents(sessionId, r.events);
  }
  await finishSession(sessionId, s, t, { abandoned: s.phase === 'active' });
  return { sessionId, ms: t };
}

const coachWorkout = (patch: Partial<CoachWorkout> = {}, reps = 5): CoachWorkout => ({
  id: 'coach-1',
  revision: 1,
  publishedAt: 1000,
  name: 'Steady hands',
  description: 'Slow and tidy.',
  notes: ['Breathe out on the way up.'],
  difficulty: 'beginner',
  suggestedDay: '2027-01-04',
  structure: { format: 'fixed_rounds', rounds: [1, 2].map((roundNumber) => ({ roundNumber, steps: [{ exerciseId: 'push-up', reps }, { exerciseId: 'goblet-squat', reps: 10 }] })) },
  ...patch,
});

const allMeta = async () => JSON.stringify(await getDb().select().from(schema.appMeta));

test('pairing keeps the token out of the database and the first sync carries everything', async () => {
  const world = await setup();
  await play('w-tempest', 20_000);
  const result = await pair();
  assert.deepEqual(result, { ok: true, skipped: false, installed: [], updated: [], archived: [], rejected: [] });

  assert.equal(world.token, TOKEN);
  assert.equal((await allMeta()).includes(TOKEN), false);
  assert.equal(serializeBackup(await createBackup()).includes(TOKEN), false);
  assert.deepEqual(JSON.parse(world.calls[0].text), { code: 'code', device: { name: 'iPhone', platform: 'ios', appVersion: '9.9.9' } });
  assert.equal(world.calls[0].auth, null);
  assert.equal(world.calls[1].auth, `Bearer ${TOKEN}`);
  assert.equal(world.calls.length, 2, 'nothing to acknowledge, so no second sync');

  const body = world.last();
  assert.equal(body.seq, world.now);
  assert.equal(body.stats?.sessions.length, 1);
  assert.equal(body.catalog?.exercises.length, (await getDb().select().from(schema.exercises)).length);
  assert.equal(body.catalog?.exercises.find((e) => e.id === 'plank-hold')?.timed, true);
  assert.equal(body.catalog?.exercises.find((e) => e.id === 'push-up')?.timed, false);
  const connection = await getCoachConnection();
  assert.deepEqual(connection, { origin: ORIGIN, host: 'coach.example.com', deviceId: 'd_1', pairedAt: world.now, lastSyncAt: world.now, lastError: null, shareHealth: false });

  await syncWithCoach({ force: true });
  assert.equal(world.last().catalog, undefined, 'confirmed, so not sent again');
  world.replies.push({ needCatalog: true });
  await syncWithCoach({ force: true });
  await syncWithCoach({ force: true });
  assert.ok(world.last().catalog, 'the coach asked for it');
});

test('a code that no longer works, or an unsafe address, changes nothing', async () => {
  const world = await setup();
  assert.deepEqual(await pairWithCoach({ origin: 'http://coach.example.com', code: 'code' }, { shareHealth: false }), { ok: false, reason: 'invalid' });
  assert.equal(world.calls.length, 0);
  configureCoach({ fetch: (async () => status(404)) as typeof fetch });
  assert.deepEqual(await pair(), { ok: false, reason: 'not-found', message: 'why' });
  assert.equal(await getCoachConnection(), null);
  assert.equal(world.token, null);
  assert.deepEqual(await syncWithCoach({ force: true }), { ok: false, reason: 'not-connected' });
});

test('a coach workout is installed, acknowledged, updated and withdrawn', async () => {
  const world = await setup();
  world.replies.push({ workouts: [coachWorkout()] });
  const first = await pair();
  assert.deepEqual(first.ok && first.installed, ['coach-1']);
  const plan = (await loadWorkoutPlan('coach-1'))!;
  assert.equal(plan.workout.name, 'STEADY HANDS');
  assert.equal(plan.workout.source, 'custom');
  assert.deepEqual(JSON.parse(plan.workout.equipmentJson), ['dumbbells']);
  assert.deepEqual(plan.fullStructure, coachWorkout().structure);
  assert.equal(world.syncs().length, 2);
  assert.equal(world.last().stats, undefined, 'the acknowledgement carries no statistics');
  assert.deepEqual(world.last().coachWorkouts, [{ id: 'coach-1', revision: 1, state: 'installed' }]);
  assert.deepEqual(await listCoachWorkouts(), [
    { workoutId: 'coach-1', revision: 1, notes: ['Breathe out on the way up.'], suggestedDay: '2027-01-04', publishedAt: 1000, installedAt: world.now, seen: false, state: 'installed' },
  ]);
  await markCoachWorkoutSeen('coach-1');
  assert.equal((await getCoachWorkoutInfo('coach-1'))?.seen, true);
  await play('coach-1', 5_000);

  world.replies.push({ workouts: [coachWorkout({ name: 'Same number' })] });
  const same = await syncWithCoach({ force: true });
  assert.ok(same.ok && !same.updated.length);
  assert.equal((await loadWorkoutPlan('coach-1'))!.workout.name, 'STEADY HANDS', 'the same revision is ignored');
  assert.equal(world.last().stats?.sessions[0].origin, 'coach');

  world.replies.push({ workouts: [coachWorkout({ revision: 2 }, 8)] });
  const second = await syncWithCoach({ force: true });
  assert.deepEqual(second.ok && second.updated, ['coach-1']);
  const updated = (await loadWorkoutPlan('coach-1'))!;
  assert.equal(updated.version.version, 2, 'a changed structure is a new version');
  assert.equal(updated.workout.symbol, plan.workout.symbol);
  assert.equal((await getCoachWorkoutInfo('coach-1'))?.seen, false);

  world.replies.push({ withdrawn: ['coach-1', 'w-tempest'] });
  const third = await syncWithCoach({ force: true });
  assert.deepEqual(third.ok && third.archived, ['coach-1']);
  assert.deepEqual(world.last().coachWorkouts, [{ id: 'coach-1', revision: 2, state: 'archived' }]);
  assert.equal((await getWorkoutById('coach-1'))?.archived, true);
  assert.equal((await getWorkoutById('w-tempest'))?.archived, false, "the coach can't take the app's own workouts away");
  assert.equal((await getDb().select().from(schema.workoutResults)).length, 1, 'history stays');
  assert.deepEqual(await listCoachWorkouts(), []);
});

test('a workout that cannot be used is rejected and never saved', async () => {
  const world = await setup();
  const unknown = coachWorkout({ id: 'coach-unknown', structure: { format: 'fixed_rounds', rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'moonwalk', reps: 5 }] }] } });
  const broken = coachWorkout({ id: 'coach-broken', structure: { format: 'amrap', rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 5 }] }] } });
  world.replies.push({ workouts: [unknown, broken, coachWorkout({ id: 'w-tempest' }), coachWorkout()] });
  const result = await pair();
  assert.deepEqual(result.ok && result.rejected, ['coach-unknown', 'coach-broken', 'w-tempest']);
  const acks = new Map(world.last().coachWorkouts.map((a) => [a.id, a]));
  assert.deepEqual(acks.get('coach-unknown'), { id: 'coach-unknown', revision: 1, state: 'rejected', error: 'Unknown exercise: moonwalk' });
  assert.deepEqual(acks.get('coach-broken'), { id: 'coach-broken', revision: 1, state: 'rejected', error: 'An AMRAP needs a time of at least 1 minute.' });
  assert.equal(await getWorkoutById('coach-unknown'), null);
  assert.equal(await getWorkoutById('coach-broken'), null);
  assert.equal((await getWorkoutById('w-tempest'))?.source, 'library');

  // A bad update leaves the workout that is already here alone.
  world.replies.push({ workouts: [{ ...unknown, id: 'coach-1', revision: 2 }] });
  await syncWithCoach({ force: true });
  assert.deepEqual(world.last().coachWorkouts.find((a) => a.id === 'coach-1'), { id: 'coach-1', revision: 2, state: 'rejected', error: 'Unknown exercise: moonwalk' });
  assert.deepEqual((await listCoachWorkouts()).map((w) => [w.workoutId, w.revision]), [['coach-1', 1]]);
  world.replies.push({ workouts: [coachWorkout({ revision: 3 })] });
  await syncWithCoach({ force: true });
  assert.equal(world.last().coachWorkouts.find((a) => a.id === 'coach-1')?.state, 'installed');
});

test('the athlete can remove a coach workout, here or on its own screen', async () => {
  const world = await setup();
  world.replies.push({ workouts: [coachWorkout(), coachWorkout({ id: 'coach-2' })] });
  await pair();
  await removeCoachWorkout('coach-1');
  await archiveCustomWorkout('coach-2');
  assert.deepEqual(await listCoachWorkouts(), []);
  const result = await syncWithCoach();
  assert.ok(result.ok && !result.skipped, 'the coach hears about it without the 15 minutes');
  assert.deepEqual(world.last().coachWorkouts.map((a) => a.state), ['archived', 'archived']);
});

test('a change made while a sync is running reaches the coach with the next one', async () => {
  const world = await setup();
  world.replies.push({ workouts: [coachWorkout()] });
  await pair();
  let answer!: (r: Response) => void;
  const asked = new Promise<void>((resolve) => {
    const usual = Response.json({ accepted: true, seq: 1, needCatalog: false, workouts: [], withdrawn: [] });
    configureCoach({ fetch: (() => (resolve(), new Promise<Response>((r) => (answer = () => r(usual))))) as unknown as typeof fetch });
  });
  const slow = syncWithCoach({ force: true });
  await asked;
  await removeCoachWorkout('coach-1');
  answer(new Response());
  assert.equal((await slow).ok, true);
  let acks: unknown;
  configureCoach({
    fetch: (async (_: string, init: RequestInit) => {
      acks = JSON.parse(String(init.body)).coachWorkouts;
      return Response.json({ accepted: true, seq: 1, needCatalog: false, workouts: [], withdrawn: [] });
    }) as typeof fetch,
  });
  const next = await syncWithCoach();
  assert.ok(next.ok && !next.skipped);
  assert.deepEqual(acks, [{ id: 'coach-1', revision: 1, state: 'archived' }]);
});

test('statistics say what was trained and nothing about who trained', async () => {
  const world = await setup();
  await updateProfile({
    displayName: 'Zebedee',
    onboardingComplete: true,
    goal: 'fat_loss',
    frequencyDays: 4,
    restrictions: JSON.stringify({ v: 1, days: [1, 3], areas: ['knees'], needs: ['asthma'], why: 'Zebedee wants abs', at: 1 }),
  });
  const slow = await play('w-tempest', 20_000);
  const fast = await play('w-tempest', 18_000);
  await saveFeedback(fast.sessionId, 'good', undefined, true, 'n'.repeat(400));
  const quit = await play('w-ridge', 40_000, 2);
  world.health = {
    fetchedAt: world.now,
    days: [{ start: world.now - 3_600_000, steps: 8000, activeKcal: 400, exerciseMin: 30 }],
    vitals: { bodyMassKg: 80, bodyMassAt: 1, restingBpm: 55, restingBpmAt: 2, sleepMin: 420, sleepEndedAt: 3 },
    workouts: [{ id: 'x', start: world.now - 7_200_000, end: world.now, activeMs: 30 * MINUTE, kind: 'run', energyKcal: 300, distanceM: 5000, source: "Zebedee's Watch", own: false }],
  };
  await pair();

  const { stats } = world.last();
  assert.ok(stats);
  assert.equal(stats.sessions.length, 3);
  const byId = new Map(stats.sessions.map((s) => [s.id, s]));
  const s = byId.get(fast.sessionId)!;
  assert.deepEqual(
    [s.workoutName, s.kind, s.origin, s.format, s.size, s.scaling, s.durationMs, s.outcome, s.score],
    ['TEMPEST', 'benchmark', 'library', 'fixed_rounds', 'quarter', 'rx', fast.ms, 'complete', { type: 'time', value: fast.ms }],
  );
  assert.ok(s.totalReps! > 0 && s.rounds! > 0);
  assert.deepEqual(s.feedback, { intensity: 'good', technique: null, pain: true, note: 'n'.repeat(300) });
  assert.equal(byId.get(slow.sessionId)!.feedback, null);
  assert.equal(byId.get(quit.sessionId)!.outcome, 'abandoned');
  assert.deepEqual(stats.bests.map((b) => [b.workoutId, b.size, b.score.value]), [['w-tempest', 'quarter', fast.ms]]);
  assert.deepEqual(stats.profile.limits, ['Knees: go easy', 'Asthma: Longer warm-ups, no surprise sprints']);
  assert.deepEqual([stats.profile.goal, stats.profile.frequencyDays], ['fat_loss', 4]);
  assert.equal(stats.summary.sessions7d, 3);
  assert.equal(stats.summary.activeMin7d, Math.round((slow.ms + fast.ms + quit.ms) / MINUTE));
  assert.ok(Object.keys(stats.summary.muscleLoad).length > 0);

  const sent = () => world.calls.at(-1)!.text;
  assert.equal(stats.health, undefined);
  assert.equal(sent().includes('kcal'), false);
  assert.equal(/zebedee/i.test(sent()), false);

  await setCoachShareHealth(true);
  await syncWithCoach();
  const shared = world.last().stats!;
  assert.equal(shared.health?.days[0].steps, 8000);
  assert.equal(shared.health?.vitals?.weightKg, 80);
  assert.equal(shared.health?.workouts[0].kind, 'run');
  assert.ok(shared.sessions.find((x) => x.id === fast.sessionId)!.kcal! > 0);
  assert.equal(/zebedee|watch/i.test(sent()), false, 'no source name');

  await setCoachShareHealth(false);
  await syncWithCoach();
  assert.equal(world.last().stats!.health, undefined);
  assert.equal(sent().includes('kcal'), false);
});

test('automatic syncs keep 15 minutes apart and never overlap', async () => {
  const world = await setup();
  await pair();
  const skipped = await syncWithCoach();
  assert.ok(skipped.ok && skipped.skipped);
  assert.equal(world.syncs().length, 1);
  await syncWithCoach({ force: true });
  assert.equal(world.syncs().length, 2);
  assert.ok(world.syncs()[1].seq > world.syncs()[0].seq, 'grows even when the clock stands still');
  world.now += 15 * MINUTE;
  await Promise.all([syncWithCoach(), syncWithCoach({ force: true }), syncWithCoach()]);
  assert.equal(world.syncs().length, 3);
});

test('a token the coach no longer accepts is forgotten, the workouts are not', async () => {
  const world = await setup();
  world.replies.push({ workouts: [coachWorkout()] });
  await pair();
  world.replies.push(status(401));
  assert.deepEqual(await syncWithCoach({ force: true }), { ok: false, reason: 'unauthorized', message: 'why' });
  assert.equal(world.token, null);
  assert.equal(await getCoachConnection(), null);
  assert.ok(await loadWorkoutPlan('coach-1'));
  assert.equal((await listCoachWorkouts()).length, 1);
});

test('Retry-After is respected, even when forced', async () => {
  const world = await setup();
  await pair();
  world.replies.push(status(429, { 'Retry-After': '120' }));
  const limited = await syncWithCoach({ force: true });
  assert.equal(!limited.ok && limited.reason, 'rate-limited');
  const calls = world.calls.length;
  world.now += 119_000;
  assert.equal((await syncWithCoach({ force: true })).ok, false);
  assert.equal(world.calls.length, calls);
  world.now += 2_000;
  assert.equal((await syncWithCoach({ force: true })).ok, true);
  assert.equal((await getCoachConnection())?.lastError, null);
});

test('without a network or a healthy coach, the next trigger tries again', async () => {
  const world = await setup();
  await pair();
  world.now += 15 * MINUTE;
  world.replies.push(new TypeError(`failed to reach with ${TOKEN}`), status(503), new Response('<html>', { status: 200 }));
  assert.deepEqual(await syncWithCoach(), { ok: false, reason: 'offline' });
  assert.equal((await getCoachConnection())?.lastError, 'offline');
  const down = await syncWithCoach();
  assert.equal(!down.ok && down.reason, 'server');
  const odd = await syncWithCoach();
  assert.equal(!odd.ok && odd.reason, 'server');
  assert.equal(world.token, TOKEN);
  assert.equal((await syncWithCoach()).ok, true);
  assert.equal((await getCoachConnection())?.lastError, null);
});

test('a snapshot that is too large goes again once with half the sessions', async () => {
  const world = await setup();
  for (let i = 0; i < 4; i++) await play('w-ridge', 10_000 + i);
  world.replies.push(status(413));
  assert.equal((await pair()).ok, true);
  assert.deepEqual(world.syncs().map((b) => b.stats?.sessions.length), [4, 2]);
  assert.equal(world.syncs()[0].stats!.sessions[0].id, world.syncs()[1].stats!.sessions[0].id, 'the newest ones stay');
  world.replies.push(status(413), status(413));
  const refused = await syncWithCoach({ force: true });
  assert.equal(!refused.ok && refused.reason, 'invalid');
  assert.equal(world.syncs().length, 4);
});

test('disconnecting tells the coach and keeps the workouts', async () => {
  const world = await setup();
  world.replies.push({ workouts: [coachWorkout()] });
  await pair();
  await disconnectCoach();
  assert.deepEqual([world.calls.at(-1)!.method, world.calls.at(-1)!.path, world.calls.at(-1)!.auth], ['DELETE', '/device', `Bearer ${TOKEN}`]);
  assert.equal(await getCoachConnection(), null);
  assert.equal(world.token, null);
  assert.equal((await listCoachWorkouts()).length, 1);
});

test('erasing everything forgets the coach, also while a sync is running', async () => {
  const world = await setup();
  world.replies.push({ workouts: [coachWorkout()] });
  await pair();
  await setMetaValue('health.snapshot', '{}');
  await setMetaValue('health.scope', '2');

  let answer!: (r: Response) => void;
  let asked!: () => void;
  const waiting = new Promise<void>((resolve) => (asked = resolve));
  configureCoach({
    fetch: (() => {
      asked();
      return new Promise<Response>((resolve) => (answer = resolve));
    }) as unknown as typeof fetch,
  });
  const late = syncWithCoach({ force: true });
  await waiting;
  await resetAllData();
  answer(Response.json({ accepted: true, seq: 1, needCatalog: false, workouts: [coachWorkout({ id: 'coach-late' })], withdrawn: [] }));
  assert.deepEqual(await late, { ok: false, reason: 'not-connected' });

  assert.equal(world.token, null);
  assert.equal(await getCoachConnection(), null);
  for (const key of ['coach.connection', 'coach.workouts', 'health.snapshot', 'health.scope']) assert.equal(await getMetaValue(key), null, key);
  assert.equal(await getWorkoutById('coach-1'), null);
  assert.equal(await getWorkoutById('coach-late'), null, 'a late reply installs nothing');
});
