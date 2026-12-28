import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISE_SEEDS, PARTIAL_FRACTIONS, WORKOUT_SEEDS, scaleStructure } from '../content/seed';
import { chipper, deathBy, emom, hold, intervals, rep, rounds } from '../content/structures';
import { CHANGEOVER_SEC, hasPace, isControlled, secondsPerRep } from './pace';
import { estimateStructureSeconds, minutesRange } from '../engine/workoutEngine';
import { MEDALS, betterMedal, hasMedals, medalFor, medalPacer, medalTargets, missingFor, nextMedal, type MedalTargets } from './medals';
import type { ScoreLike } from './types';

const FIGHTS = WORKOUT_SEEDS.filter((w) => hasMedals(w.kind));
const SIZES = PARTIAL_FRACTIONS.map((p) => p.fraction);
const time = (sec: number, over: Partial<ScoreLike> = {}): ScoreLike => ({ completionMs: sec * 1000, scoreType: 'time', scoreReps: null, isComplete: true, isAbandoned: false, ...over });
const reps = (n: number, over: Partial<ScoreLike> = {}): ScoreLike => ({ completionMs: 600_000, scoreType: 'reps', scoreReps: n, isComplete: true, isAbandoned: false, ...over });

test('every fight has three different medals in every size', () => {
  for (const w of FIGHTS) {
    for (const size of SIZES) {
      const t = medalTargets(scaleStructure(w.structure, size));
      assert.ok(t, `${w.slug} ×${size} has no medals`);
      const order = t.type === 'time' ? [t.gold, t.silver, t.bronze] : [t.bronze, t.silver, t.gold];
      assert.ok(order[0] > 0 && order[0] < order[1] && order[1] < order[2], `${w.slug} ×${size}: ${JSON.stringify(t)}`);
    }
  }
});

test('warm-ups, cool-downs and flows are not in a hurry', () => {
  assert.equal(hasMedals('warmup'), false);
  assert.equal(hasMedals('cooldown'), false);
  assert.equal(hasMedals('flow'), false);
  assert.equal(hasMedals('benchmark'), true);
  assert.equal(hasMedals(undefined), true);
});

test('gold is faster than the steady pace and bronze is within reach of it', () => {
  for (const w of FIGHTS) {
    const t = medalTargets(w.structure)!;
    if (t.type !== 'time') continue;
    const steady = estimateStructureSeconds(w.structure, secondsPerRep, CHANGEOVER_SEC);
    assert.ok(t.gold < steady, `${w.slug}: gold ${t.gold} is not faster than ${steady}`);
    assert.ok(t.gold > steady * 0.65, `${w.slug}: gold ${t.gold} asks for a sprint, steady is ${steady}`);
    assert.ok(t.bronze > steady && t.bronze <= minutesRange(w.structure).max * 60 + 30, `${w.slug}: bronze ${t.bronze}, steady ${steady}`);
  }
});

test('a controlled movement never has to be rushed for gold', () => {
  const slow = medalTargets(rounds(3, [rep('tempo-squat', 10)]))!;
  const work = 3 * (10 * secondsPerRep('tempo-squat'));
  assert.ok(slow.gold >= work * 0.95, `${slow.gold} s for ${work} s of tempo work`);
  const quick = medalTargets(rounds(3, [rep('air-squat', 10)]))!;
  assert.ok(quick.gold < 3 * 10 * secondsPerRep('air-squat'));
  for (const e of EXERCISE_SEEDS) if (hasPace(e.id) && /^(tempo|band)-|chin-tuck|deadlift/.test(e.id)) assert.ok(isControlled(e.id), e.id);
});

test('holds and rests are never shortened', () => {
  const t = medalTargets(rounds(4, [hold('plank-hold', 60), rep('air-squat', 10)], 60))!;
  assert.ok(t.gold > 4 * 60 + 3 * 60);
  assert.equal(medalTargets(rounds(4, [hold('plank-hold', 60)], 60)), null);
});

test('AMRAP medals are whole sets when the sets are small enough', () => {
  for (const w of FIGHTS.filter((f) => f.structure.format === 'amrap')) {
    const t = medalTargets(w.structure)!;
    const steps = w.structure.rounds.flatMap((r) => r.steps).filter((s) => s.reps);
    const marks = new Set<number>();
    let sum = 0;
    for (let i = 0; i < 2000; i++) marks.add((sum += steps[i % steps.length].reps!));
    for (const m of MEDALS) assert.ok(marks.has(t[m]), `${w.slug} ${m} ${t[m]} ends inside a set`);
  }
});

test('an EMOM is about every rep, a Death by about whole minutes', () => {
  const e = medalTargets(emom(10, [[rep('air-squat', 10)]]))!;
  assert.deepEqual([e.gold, e.silver, e.bronze], [100, 95, 85]);
  const d = medalTargets(deathBy([rep('burpee', 1)], 20))!;
  const whole = (n: number) => (n * (n + 1)) / 2;
  const minutes = [d.gold, d.silver, d.bronze].map((total) => Array.from({ length: 20 }, (_, i) => i + 1).find((n) => whole(n) === total));
  assert.ok(minutes.every(Boolean), JSON.stringify(d));
  assert.ok(minutes[0]! > minutes[1]! && minutes[1]! > minutes[2]!);
});

test('medalFor reads the clock the way the screen shows it', () => {
  const t: MedalTargets = { type: 'time', gold: 300, silver: 360, bronze: 420 };
  assert.equal(medalFor(time(300.9), t), 'gold', '5:00 on the screen is 5:00');
  assert.equal(medalFor(time(301), t), 'silver');
  assert.equal(medalFor(time(400), t), 'bronze');
  assert.equal(medalFor(time(421), t), null);
  assert.equal(medalFor(time(200, { isAbandoned: true, isComplete: false }), t), null);
  assert.equal(medalFor(time(200, { timeCapped: true, isComplete: false }), t), null);
  const r: MedalTargets = { type: 'reps', gold: 100, silver: 90, bronze: 80 };
  assert.equal(medalFor(reps(100), r), 'gold');
  assert.equal(medalFor(reps(89), r), 'bronze');
  assert.equal(medalFor(reps(0), r), null, 'nobody counted');
  assert.equal(medalFor(time(10), r), null, 'a time cannot win a medal for reps');
  assert.equal(medalFor(time(10), null), null);
});

test('what is missing for the next medal', () => {
  const t: MedalTargets = { type: 'time', gold: 300, silver: 360, bronze: 420 };
  assert.equal(nextMedal(null), 'bronze');
  assert.equal(nextMedal('silver'), 'gold');
  assert.equal(nextMedal('gold'), null);
  assert.equal(missingFor(time(372.4), t, 'silver'), 12);
  assert.equal(missingFor(reps(70), { type: 'reps', gold: 100, silver: 90, bronze: 80 }, 'bronze'), 10);
  assert.equal(betterMedal('bronze', 'gold'), 'gold');
  assert.equal(betterMedal(null, 'silver'), 'silver');
  assert.equal(betterMedal('gold', null), 'gold');
});

test('swaps change the marks: an easier movement is judged by its own pace', () => {
  const s = chipper([rep('pull-up', 50)]);
  assert.ok(medalTargets(s, { 'pull-up': 'band-row' })!.gold !== medalTargets(s)!.gold);
});

test('the pacer wins exactly its own medal, in every fight and size', () => {
  for (const w of FIGHTS) {
    for (const size of SIZES) {
      const s = scaleStructure(w.structure, size);
      const t = medalTargets(s)!;
      for (const medal of MEDALS) {
        const line = medalPacer(s, medal);
        const where = `${w.slug} ×${size} ${medal}`;
        assert.ok(line.length > 0, `${where}: no checkpoints`);
        const last = line[line.length - 1];
        for (let i = 1; i < line.length; i++) {
          assert.ok(line[i].elapsedActiveMs >= line[i - 1].elapsedActiveMs, `${where}: time runs back`);
          assert.ok((line[i].reps ?? 0) >= (line[i - 1].reps ?? 0), `${where}: reps run back`);
        }
        if (t.type === 'time') assert.equal(last.elapsedActiveMs, t[medal] * 1000, where);
        else assert.equal(last.reps, t[medal], where);
      }
    }
  }
});

test('the pacer works the same intervals an athlete does', () => {
  const s = intervals(30, 15, 4, ['air-squat', 'plank-hold']);
  const line = medalPacer(s, 'gold').filter((c) => c.checkpointKey.startsWith('round-'));
  assert.deepEqual(line.map((c) => c.elapsedActiveMs), [30_000, 75_000, 120_000, 165_000]);
  assert.equal(line[0].reps, line[1].reps, 'nobody counts reps of a plank');
});
