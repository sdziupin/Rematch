import test from 'node:test';
import assert from 'node:assert/strict';
import { HATS } from '../content/hats';
import { ACCENTS, buildPalette } from '../theme/colors';
import { costumeTones } from './costume';
import { buildHat, HAT_RISE } from './hats';
import { MOTIONS } from './motions';
import { HERO_ACTS } from './motions/hero';
import { Reel, frameBox, sceneAt, stillOf } from './scene';
import { centreOffset } from './skeleton';

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const ys = (d: string) => numbers(d).filter((_, i) => i % 2 === 1);
/** Upright head at the origin, so the drawing is in the head's own units. */
const upright = { at: { x: 0, y: 0 }, deg: 180, small: false, ink: 1 };

test('every hat is drawn from every side, at every moment, big and small', () => {
  for (const { id } of HATS) {
    for (const yaw of [-90, -40, 0, 20, 50, 68, 90]) {
      for (const t of [0, 0.3, 0.77]) {
        for (const small of [false, true]) {
          const { back, front } = buildHat(id, { ...upright, yaw, t, small });
          assert.ok(front.length > 0, id);
          for (const s of [...back, ...front]) {
            assert.doesNotMatch(s.d, /NaN|undefined|Infinity/, `${id} ${yaw}`);
            assert.ok(s.fill || s.stroke, `${id} has a part without a colour`);
          }
        }
      }
    }
  }
});

test('a hat sits on the head and leaves the eyes alone', () => {
  for (const { id } of HATS.filter((h) => h.id !== 'hair')) {
    for (const yaw of [0, 50, 90]) {
      const solid = buildHat(id, { ...upright, yaw, t: 0.2 }).front.filter((s) => s.fill);
      const low = Math.max(...solid.flatMap((s) => ys(s.d)));
      // The eyes are at 0, the crown at -7.
      assert.ok(low < -0.6, `${id} at ${yaw} comes down to ${low}`);
      assert.ok(low > -6, `${id} at ${yaw} floats at ${low}`);
    }
  }
});

test('the frame makes room for every hat, whatever the hero is doing', () => {
  const some = ['air-squat', 'push-up', 'glute-bridge', 'jumping-jack', 'chin-tuck', 'dumbbell-deadlift', 'burpee', 'victory-dance'];
  for (const { id } of HATS) {
    for (const name of some) {
      const motion = MOTIONS[name];
      assert.ok(motion, name);
      const box = frameBox(motion, id);
      const plain = frameBox(motion);
      assert.ok(box.size >= plain.size - 0.01, `${id} ${name} got closer`);
      for (const t of [0, 0.25, 0.5, 0.75]) {
        const hat = sceneAt(motion, t, { offset: centreOffset(motion), hat: id }).filter((s) => s.fill?.startsWith('hat'));
        const top = Math.min(...hat.flatMap((s) => ys(s.d)));
        assert.ok(top > box.y - 1, `${id} in ${name} is ${(box.y - top).toFixed(1)} above the frame`);
      }
    }
  }
});

test('in a fight scene the hat sticks out by no more than its height', () => {
  const heads = Object.values(HERO_ACTS);
  for (const { id } of HATS) {
    const plain = Math.min(...heads.flatMap((m) => sceneAt(m, 0.2, { offset: 0 }).flatMap((s) => ys(s.d))));
    const worn = Math.min(...heads.flatMap((m) => sceneAt(m, 0.2, { offset: 0, hat: id }).flatMap((s) => ys(s.d))));
    assert.ok(plain - worn <= HAT_RISE[id] + 1.2, `${id} is ${(plain - worn).toFixed(1)} taller`);
  }
});

test('changing hats redraws the stills, taking it off brings the old one back', () => {
  const m = MOTIONS['push-up'];
  const bald = stillOf(m, false);
  const duck = stillOf(m, false, 'duck');
  assert.equal(stillOf(m, false, 'duck'), duck);
  assert.ok(duck.length > bald.length);
  assert.ok(bald.every((s) => !s.fill?.startsWith('hat')));
  assert.deepEqual(stillOf(m, false), bald);
});

test('a loop with a hat still comes full circle', () => {
  for (const id of ['propeller', 'headband', 'duck', 'hair'] as const) {
    const reel = new Reel(MOTIONS['jumping-jack'], 24, false, undefined, id);
    for (let i = 0; i < 48; i++) reel.frame(i);
    const lap = Array.from({ length: 24 }, (_, i) => reel.frame(48 + i));
    lap.forEach((shapes, i) => assert.equal(reel.frame(72 + i), shapes, `${id} ${i}`));
  }
});

test('every hat has its colours in every look', () => {
  for (const { id } of HATS) {
    for (const accent of ACCENTS) {
      const tones = costumeTones(accent, buildPalette('light', accent), id) as Record<string, string>;
      for (const tone of ['hat', 'hatShade', 'hatTrim', 'hatTrimShade', 'hatLight', 'hatLightShade']) assert.match(tones[tone], /^#[0-9A-F]{6}$/i, `${id} ${tone}`);
    }
  }
});
