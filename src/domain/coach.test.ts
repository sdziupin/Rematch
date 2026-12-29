import test from 'node:test';
import assert from 'node:assert/strict';
import { WORKOUT_SEEDS } from '../content/seed';
import { buildRounds } from '../engine/workoutEngine';
import { COACH_WORKOUT_MAX, checkCoachWorkout, coachBests, coachCatalog, coachHealth, coachLimits, coachProfile, expandedSteps, isCoachWorkoutId, longestMinutes, parseCoachLink, type BestSource } from './coach';

const link = (origin: string, rest = '&c=abc-123') => `rematch://coach?v=1&u=${encodeURIComponent(origin)}${rest}`;

test('a pairing link gives the origin, the host and the code', () => {
  const good = { ok: true, origin: 'https://coach.example.com', host: 'coach.example.com', code: 'abc-123' };
  assert.deepEqual(parseCoachLink(link('https://coach.example.com')), good);
  assert.deepEqual(parseCoachLink(link('https://Coach.Example.com:443/')), good, 'normalised');
  assert.deepEqual(parseCoachLink(`  ${link('https://coach.example.com').replace('&c=', '\n &c=')} \n`), good, 'pasted with spaces and a line break');
  assert.deepEqual(parseCoachLink(link('https://coach.example.com:8443')), { ...good, origin: 'https://coach.example.com:8443', host: 'coach.example.com:8443' });
});

test('a link that could send statistics to the wrong place is refused', () => {
  const reason = (text: string) => {
    const r = parseCoachLink(text);
    return r.ok ? 'accepted' : r.reason;
  };
  assert.equal(reason(link('http://coach.example.com')), 'insecure');
  assert.equal(reason(link('https://coach.example.com').replace('v=1', 'v=2')), 'wrong-version');
  assert.equal(reason(link('https://coach.example.com').replace('v=1&', '')), 'wrong-version');
  assert.equal(reason(link('https://coach.example.com', '')), 'missing-code');
  assert.equal(reason(link('https://coach.example.com', '&c=')), 'missing-code');
  for (const text of ['', 'hello', 'https://coach.example.com', 'rematch://workout?v=1', 'rematch://coach?v=1&u=%E0%A4%A&c=1']) assert.equal(reason(text), 'not-a-link', text);
  for (const origin of ['https://good.com@evil.com', 'https://evil.com/path', 'https://evil.com?x=1', 'https://', 'ftp://evil.com', 'https://a..b', 'https://évil.com', 'https://evil.com:99999']) {
    assert.equal(reason(link(origin)), 'bad-address', origin);
  }
});

const context = { exerciseIds: new Set(['push-up', 'plank-hold']), problems: () => [], now: 5 };
const workout = (patch: object = {}, structure: object = {}) => ({
  id: 'coach-1',
  revision: 1,
  publishedAt: 1,
  name: 'Steady',
  description: '',
  notes: [],
  difficulty: 'beginner',
  suggestedDay: null,
  structure: { format: 'fixed_rounds', rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 5 }] }], ...structure },
  ...patch,
});

test('a coach workout is saved only inside the agreed bounds', () => {
  const check = (raw: unknown) => checkCoachWorkout(raw, context);
  assert.equal(check(workout())?.ok, true);
  const step = (s: object) => workout({}, { rounds: [{ steps: [{ exerciseId: 'push-up', ...s }] }] });
  const steps = (n: number) => ({ steps: Array.from({ length: n }, () => ({ exerciseId: 'push-up', reps: 1 })) });
  const bad: Record<string, unknown> = {
    id: workout({ id: 'w-tempest' }),
    revision: workout({ revision: 0 }),
    fraction: workout({ revision: 1.5 }),
    'no name': workout({ name: '   ' }),
    'long name': workout({ name: 'x'.repeat(41) }),
    difficulty: workout({ difficulty: 'godlike' }),
    format: workout({}, { format: 'constructor' }),
    'no structure': workout({ structure: null }),
    'no rounds': workout({}, { rounds: [] }),
    '61 rounds': workout({}, { rounds: Array.from({ length: 61 }, () => steps(1)) }),
    '21 steps': workout({}, { rounds: [steps(21)] }),
    exercise: step({ exerciseId: 'moonwalk', reps: 1 }),
    reps: step({ reps: 1001 }),
    'half a rep': step({ reps: 2.5 }),
    'reps as text': step({ reps: '5' }),
    seconds: step({ durationSec: 3601 }),
    rest: workout({}, { restBetweenRoundsSec: 901 }),
    'interval rest': workout({}, { intervalRestSec: -1 }),
    'short cap': workout({}, { timeCapSec: 59 }),
    'long cap': workout({}, { timeCapSec: 5401 }),
    intervals: workout({}, { intervalRounds: 61 }),
  };
  for (const [what, raw] of Object.entries(bad)) {
    const r = check(raw);
    assert.equal(r?.ok, false, what);
    assert.ok(r && !r.ok && r.reason.length > 0 && r.reason.length <= 120, what);
  }
  assert.equal(check({}), null, 'nothing to answer about');
  assert.equal(checkCoachWorkout(workout(), { ...context, problems: () => ['Too odd.'] })?.ok, false, 'the builder has the last word');
});

test('a coach workout is measured as the engine unrolls it', () => {
  for (const { id, structure } of WORKOUT_SEEDS) {
    assert.equal(expandedSteps(structure), buildRounds(structure).reduce((n, r) => n + r.exercises.length, 0), id);
    assert.ok(expandedSteps(structure) * 4 <= COACH_WORKOUT_MAX.steps && longestMinutes(structure) * 2 <= COACH_WORKOUT_MAX.minutes, `${id} is far from the limit`);
  }
  const check = (structure: object, rounds: number, steps: number, step: object = { reps: 1 }) =>
    checkCoachWorkout(workout({}, { rounds: Array.from({ length: rounds }, () => ({ steps: Array.from({ length: steps }, () => ({ exerciseId: 'push-up', ...step })) })), ...structure }), context);
  const reason = (r: ReturnType<typeof check>) => (r && !r.ok ? r.reason : 'accepted');
  assert.match(reason(check({ format: 'tabata', intervalWorkSec: 5, intervalRounds: 60 }, 60, 20)), /steps/);
  assert.match(reason(check({ format: 'death_by', intervalWorkSec: 60, intervalRounds: 60 }, 1, 7)), /steps/);
  assert.match(reason(check({ format: 'emom', intervalWorkSec: 60, intervalRounds: 60 }, 1, 7)), /steps/);
  assert.match(reason(check({ format: 'fixed_rounds' }, 21, 20)), /steps/);
  assert.equal(reason(check({ format: 'fixed_rounds' }, 20, 20)), 'accepted');
  assert.match(reason(check({ format: 'intervals', intervalWorkSec: 300, intervalRounds: 60 }, 1, 1)), /minutes/);
  assert.match(reason(check({ format: 'tabata', intervalWorkSec: 3600, intervalRounds: 8 }, 1, 1)), /minutes/);
  assert.match(reason(check({ format: 'death_by', intervalWorkSec: 3600, intervalRounds: 60 }, 1, 1)), /minutes/);
  assert.match(reason(check({ format: 'emom', intervalWorkSec: 3600, intervalRounds: 60 }, 1, 1)), /minutes/);
  assert.match(reason(check({ format: 'ladder' }, 10, 10, { reps: 1000 })), /minutes/);
  assert.equal(reason(check({ format: 'chipper', timeCapSec: 1200 }, 1, 20, { reps: 1000 })), 'accepted', 'the cap ends it');
});

test('a coach workout keeps only the fields the app knows', () => {
  const r = checkCoachWorkout(
    workout({ notes: [' Breathe ', 7, 'x'.repeat(200)], suggestedDay: 'soon', extra: 1 }, { surprise: true, timeCapSec: null, rounds: [{ roundNumber: 9, steps: [{ reps: 5, exerciseId: 'push-up', evil: 1 }] }] }),
    context,
  );
  assert.ok(r?.ok);
  assert.deepEqual(r.workout.notes, ['Breathe', 'x'.repeat(160)]);
  assert.equal(r.workout.suggestedDay, null);
  assert.deepEqual(r.workout.structure, { format: 'fixed_rounds', rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 5 }] }] });
  assert.equal(isCoachWorkoutId(r.workout.id), true);
  assert.equal(isCoachWorkoutId('c-1'), false);
});

test('one best per workout, size and scaling, from the version the app offers now', () => {
  const row = (patch: Partial<BestSource>): BestSource => ({ workoutId: 'w', variantId: 'w-v1-half', workoutName: 'W', partialKey: 'half', isCurrent: true, scaling: 'rx', scoreType: 'time', scoreReps: null, completionMs: 9, achievedAt: 1, ...patch });
  const bests = coachBests([row({ isCurrent: false, achievedAt: 9, completionMs: 1 }), row({}), row({ workoutId: 'x', partialKey: null, scoreType: 'reps', scoreReps: 80, achievedAt: 5 })]);
  assert.deepEqual(
    bests.map((b) => [b.workoutId, b.size, b.score]),
    [
      ['x', 'half', { type: 'reps', value: 80 }],
      ['w', 'half', { type: 'time', value: 9 }],
    ],
  );
});

test('limits read like the questionnaire, and assumed answers are not passed on', () => {
  assert.deepEqual(coachLimits({ areas: ['neck'], needs: ['asthma'] }), ['Neck: go easy', 'Asthma: Longer warm-ups, no surprise sprints']);
  assert.deepEqual(coachLimits(null), []);
  const profile = { goal: 'conditioning', level: 'intermediate', typicalMinutes: 15, frequencyDays: 3, onboardingComplete: false };
  const nothing = coachProfile({ profile, weeklyGoal: 3, equipment: [], limits: null });
  assert.deepEqual([nothing.goal, nothing.level, nothing.typicalMinutes, nothing.frequencyDays], [null, null, null, null]);
});

test('health covers 28 days, oldest first, and only what other apps recorded', () => {
  const now = new Date(2026, 5, 30, 12).getTime();
  const dayStart = (ago: number) => new Date(2026, 5, 30 - ago).getTime();
  const sample = { id: 'a', start: now - 3_600_000, end: now, activeMs: 1_800_000, kind: 'run' as const, energyKcal: 300.4, distanceM: 5000.2, source: "Anna's Watch", own: false };
  const health = coachHealth({ days: Array.from({ length: 40 }, (_, i) => ({ start: dayStart(i), steps: i, activeKcal: null, exerciseMin: 1.6 })), vitals: null, workouts: [sample, { ...sample, own: true }, { ...sample, start: dayStart(35) }] }, now);
  assert.equal(health.days.length, 28);
  assert.deepEqual(health.days[27], { day: '2026-06-30', steps: 0, activeKcal: null, exerciseMin: 2 });
  assert.deepEqual(health.workouts, [{ start: sample.start, day: '2026-06-30', durationMin: 30, kind: 'run', kcal: 300, distanceM: 5000 }]);
});

test('an exercise is timed when the built-in workouts never count it', () => {
  const e = (id: string) => ({ id, name: id, category: 'core', equipment: [], primaryMuscles: [], secondaryMuscles: [], impact: 'low', easierId: null, harderId: null });
  const steps = [{ exerciseId: 'plank-hold', durationSec: 30 }, { exerciseId: 'march', durationSec: 30 }, { exerciseId: 'march', reps: 30 }];
  const catalog = coachCatalog([e('plank-hold'), e('march'), e('unused')], [{ format: 'chipper', rounds: [{ roundNumber: 1, steps }] }]);
  assert.deepEqual(catalog.exercises.map((x) => [x.id, x.timed]), [['march', false], ['plank-hold', true], ['unused', false]]);
  assert.equal(catalog.formats.length, 8);
});
