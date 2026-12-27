import test from 'node:test';
import assert from 'node:assert/strict';
import { WORKOUT_SEEDS } from '../content/seed';
import { completeStep, createActiveState, startWorkout, tick } from '../engine/workoutEngine';
import { battleMood, battleStyle, damageFor, finalMood, healthOf, roundNotches } from './battle';
import { RANKS, rankFor } from './ranks';
import type { ActiveWorkoutState } from './types';

const begin = (slug: string): ActiveWorkoutState => {
  const w = WORKOUT_SEEDS.find((s) => s.slug === slug)!;
  return startWorkout(createActiveState(w.id, 'v', 'v-full', 'full', 'rx', w.structure), 0).state;
};

test('every rep takes a point, and holds take one every three seconds', () => {
  let s = begin('jackpot');
  // 7 × (7 + 14 + 21)
  assert.deepEqual(healthOf(s, 0), { max: 294, left: 294, ratio: 1 });
  s = completeStep(s, 40_000).state;
  assert.equal(healthOf(s, 40_000).left, 287);

  const stone = begin('gargoyle');
  // 45 s wall sit: 15 points, drained while it is held.
  assert.equal(healthOf(stone, 0).max - healthOf(stone, 9_000).left, 3);
  assert.equal(healthOf(stone, 0).max - healthOf(stone, 60_000).left, 15);
});

test('an AMRAP monster runs out with the clock', () => {
  const s = begin('ufo');
  assert.equal(healthOf(s, 0).max, 18 * 60);
  assert.equal(healthOf(s, 9 * 60_000).ratio, 0.5);
});

test('health only goes down, and only finishing knocks the monster out', () => {
  for (const w of WORKOUT_SEEDS) {
    let s = begin(w.slug);
    let t = 0;
    let before = healthOf(s, t);
    assert.ok(before.max > 0, w.slug);
    assert.equal(before.ratio, 1, w.slug);
    for (let i = 0; i < 900 && s.phase !== 'completed'; i++) {
      t += 5_000;
      s = tick(s, t).state;
      if (s.phase === 'active' && i % 4 === 3) s = completeStep(s, t).state;
      const now = healthOf(s, t);
      assert.equal(now.max, before.max, `${w.slug}: its size changed`);
      assert.ok(now.left <= before.left, `${w.slug}: healed from ${before.left} to ${now.left}`);
      if (s.phase !== 'completed' && s.structure.format !== 'amrap') assert.ok(now.left >= 1, `${w.slug}: fell before the end`);
      before = now;
    }
    assert.equal(s.phase, 'completed', `${w.slug} never ends`);
    assert.equal(healthOf(s, t).left, 0, w.slug);
  }
});

test('moods follow the fight', () => {
  assert.equal(battleStyle('benchmark'), 'fight');
  assert.equal(battleStyle(null), 'fight');
  assert.equal(battleStyle('warmup'), 'wake');
  assert.equal(battleStyle('flow'), 'calm');
  assert.equal(battleMood('fight', 1, true), 'laugh');
  assert.equal(battleMood('fight', 1, false), 'idle');
  assert.equal(battleMood('fight', 0.2, true), 'worried');
  assert.equal(battleMood('fight', 0, false), 'ko');
  assert.equal(battleMood('wake', 1, false), 'sleep');
  assert.equal(battleMood('wake', 0.1, false), 'laugh');
  assert.equal(battleMood('calm', 0.1, false), 'sleep');
  assert.deepEqual([1, 0.5, 0.1].map(damageFor), [0, 1, 2]);
  assert.equal(finalMood('fight', true), 'ko');
  assert.equal(finalMood('fight', false), 'laugh');
  assert.equal(finalMood('calm', true), 'sleep');
});

test('ranks climb with every new monster', () => {
  assert.equal(rankFor(0).rank.title, 'Civilian');
  assert.equal(rankFor(1).rank.title, 'Sidekick');
  assert.deepEqual([rankFor(3).toNext, rankFor(3).next?.title], [1, 'Neighbourhood Hero']);
  assert.equal(rankFor(7).progress, 0.7);
  assert.equal(rankFor(500).next, null);
  assert.equal(rankFor(500).progress, 1);
  RANKS.forEach((r, i) => i && assert.ok(r.from > RANKS[i - 1].from));
  const fights = WORKOUT_SEEDS.filter((w) => ['benchmark', 'flow'].includes(w.kind ?? 'benchmark')).length;
  assert.ok(RANKS.at(-1)!.from <= fights, 'the last rank can be reached');
});

test('the health bar is marked where the rounds end', () => {
  // Five equal rounds: four marks, evenly spread, and the bar gets to each one as its round ends.
  const marks = roundNotches(begin('tempest'));
  assert.deepEqual(marks.map((m) => Math.round(m * 100)), [80, 60, 40, 20]);
  let s = begin('tempest');
  const steps = s.rounds[0].exercises.length;
  for (let i = 0; i < steps; i++) s = completeStep(s, (i + 1) * 20_000).state;
  assert.ok(Math.abs(healthOf(s, steps * 20_000).ratio - marks[0]) < 1e-9);
  // Nothing to mark on a clock, and too many rounds would only be noise.
  assert.deepEqual(roundNotches(begin('ufo')), []);
  for (const w of WORKOUT_SEEDS) {
    const list = roundNotches(begin(w.slug));
    assert.ok(list.length < 16, w.slug);
    list.forEach((m, i) => assert.ok(m > 0 && m < (i ? list[i - 1] : 1), `${w.slug} mark ${i}`));
  }
});
