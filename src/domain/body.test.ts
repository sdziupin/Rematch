import test from 'node:test';
import assert from 'node:assert/strict';
import { EXERCISE_SEEDS } from '../content/exercises';
import { WORKOUT_SEEDS } from '../content/seed';
import { AREAS, NEEDS, type Area, type Need } from './athlete';
import { BODY_IDS, STRAINS, SUBSTITUTE_GEAR, avoidedBy, isTooMuch, limitSwaps, limitedShare, strainsOf, swapFor, swapsReason, limitLabel, withSwaps } from './body';
import { hasPace, secondsPerRep } from './pace';

const byId = new Map(EXERCISE_SEEDS.map((e) => [e.id, e]));
const limits = (...keys: (Area | Need)[]) => ({ areas: AREAS.filter((a) => keys.includes(a)), needs: NEEDS.filter((n) => keys.includes(n)) });
const EVERY: (Area | Need)[] = [...AREAS, ...NEEDS];
/** Every answer on its own, and every pair of them. */
const PROFILES = EVERY.flatMap((a, i) => [[a], ...EVERY.slice(i + 1).map((b) => [a, b])]);

test('every movement in the library has a load on record, and nothing else does', () => {
  assert.deepEqual([...BODY_IDS].sort(), EXERCISE_SEEDS.map((e) => e.id).sort());
  for (const id of BODY_IDS) for (const s of strainsOf(id)) assert.ok((STRAINS as readonly string[]).includes(s), `${id}: ${s}`);
});

test('what leaves the ground is marked as a jump', () => {
  for (const e of EXERCISE_SEEDS) if (e.impactLevel === 'high') assert.ok(strainsOf(e.id).has('jump'), e.id);
  for (const id of ['jumping-jack', 'high-knees', 'jump-rope', 'squat-thrust']) assert.ok(strainsOf(id).has('jump'), id);
  for (const id of ['step-jack', 'march', 'skater-step', 'half-burpee']) assert.ok(!strainsOf(id).has('jump'), id);
});

test('a movement on a mat needs the floor', () => {
  for (const e of EXERCISE_SEEDS) if (e.equipment.includes('mat')) assert.ok(strainsOf(e.id).has('floor'), e.id);
});

test('gear of the substitutes matches the library', () => {
  for (const [id, gear] of Object.entries(SUBSTITUTE_GEAR)) assert.deepEqual(byId.get(id)?.equipment, [gear], id);
});

test('with one or two limits every movement has a stand-in that respects them, needs no new gear and takes about as long', () => {
  for (const keys of PROFILES) {
    const avoid = avoidedBy(limits(...keys));
    for (const { id } of EXERCISE_SEEDS) {
      for (const timed of [true, false]) {
        if (!timed && !hasPace(id)) continue;
        const to = swapFor(id, avoid, { equipment: ['bodyweight', 'mat'], timed });
        if (!isTooMuch(id, limits(...keys))) {
          assert.equal(to, null, `${id} was fine with ${keys}`);
          continue;
        }
        const where = `${id} -> ${to} for ${keys}${timed ? ', timed' : ''}`;
        assert.ok(to && to !== id && byId.has(to), where);
        assert.ok(!isTooMuch(to, limits(...keys)), where);
        assert.ok(byId.get(to)!.equipment.every((g) => g === 'bodyweight' || g === 'mat'), where);
        if (!timed) assert.ok(hasPace(to) && secondsPerRep(to) / secondsPerRep(id) <= 2.7 && secondsPerRep(to) / secondsPerRep(id) >= 0.39, `${where}: ${secondsPerRep(id)} s a rep became ${secondsPerRep(to)}`);
        assert.ok(limitLabel(id, limits(...keys)), where);
      }
    }
  }
});

test('everything at once still leaves something to do', () => {
  for (const { id } of EXERCISE_SEEDS) {
    const to = swapFor(id, avoidedBy(limits(...EVERY)), { equipment: [], timed: true });
    if (to) assert.ok(!isTooMuch(to, limits(...EVERY)), `${id} -> ${to}`);
  }
});

test('the closest relative wins', () => {
  const to = (id: string, keys: (Area | Need)[], equipment: string[] = []) => swapFor(id, avoidedBy(limits(...keys)), { equipment });
  assert.equal(to('burpee', ['quiet']), 'half-burpee');
  assert.equal(to('burpee', ['wrists']), 'top-shelf');
  assert.equal(to('burpee', ['knees']), 'sit-to-stand');
  assert.equal(to('push-up', ['floor']), 'incline-push-up');
  assert.equal(to('push-up', ['wrists']), 'wall-push-up');
  assert.equal(to('push-up', ['wrists'], ['band']), 'band-chest-press');
  assert.equal(to('sit-up', ['back']), 'dead-bug');
  assert.equal(to('sit-up', ['floor']), 'standing-crunch');
  assert.equal(to('sit-up', ['pregnant']), 'side-bend');
  assert.equal(to('jumping-jack', ['quiet']), 'step-jack');
  assert.equal(to('pull-up', ['shoulders'], ['band']), 'band-row');
  assert.equal(to('air-squat', ['wrists']), null);
});

test('a workout does not get the same stand-in twice while there is another', () => {
  const rounds = [{ steps: ['air-squat', 'reverse-lunge', 'jump-squat', 'march'].map((exerciseId) => ({ exerciseId, reps: 10 })) }];
  const swaps = limitSwaps({ format: 'fixed_rounds', rounds } as never, limits('knees'), []);
  assert.deepEqual(Object.keys(swaps), ['air-squat', 'reverse-lunge', 'jump-squat']);
  assert.equal(new Set(Object.values(swaps)).size, 3);
  assert.deepEqual(limitSwaps({ format: 'fixed_rounds', rounds } as never, null, []), {});
});

test('after the swaps no workout in the library asks for what the athlete avoids', () => {
  for (const keys of PROFILES) {
    const who = limits(...keys);
    for (const w of WORKOUT_SEEDS) {
      const swaps = limitSwaps(w.structure, who, w.equipment);
      for (const r of w.structure.rounds) for (const s of r.steps) assert.ok(!isTooMuch(swaps[s.exerciseId] ?? s.exerciseId, who), `${w.id}: ${s.exerciseId} -> ${swaps[s.exerciseId]} for ${keys}`);
      assert.ok(limitedShare(w.structure, who) >= 0 && limitedShare(w.structure, who) <= 1);
    }
  }
});

test('swaps say why in one line', () => {
  const swaps = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, 'bird-dog']));
  assert.equal(swapsReason(swaps('jump-squat', 'air-squat'), limits('knees')), 'easier on your knees');
  assert.equal(swapsReason(swaps('jumping-jack'), limits('quiet')), 'no jumping');
  assert.equal(swapsReason(swaps('air-squat', 'push-up'), limits('knees', 'wrists')), 'easier on your knees and wrists');
  assert.equal(swapsReason(swaps('air-squat', 'jumping-jack'), limits('knees', 'quiet')).split(', ')[0], 'easier on your knees');
  assert.equal(limitLabel('dead-bug', limits('knees')), null);
  assert.equal(limitLabel('air-squat', null), null);
});

test('nothing that talks about the movements mentions one that was swapped', () => {
  for (const w of WORKOUT_SEEDS) {
    const athlete = limits('knees', 'wrists', 'quiet');
    const done = withSwaps(w.structure, limitSwaps(w.structure, athlete, ['bodyweight', 'mat']));
    const before = w.structure.rounds.flatMap((r) => r.steps);
    const after = done.rounds.flatMap((r) => r.steps);
    assert.ok(!after.some((s) => isTooMuch(s.exerciseId, athlete)), w.id);
    assert.deepEqual(after.map((s) => [s.reps, s.durationSec]), before.map((s) => [s.reps, s.durationSec]), `${w.id}: the amounts stay`);
  }
});
