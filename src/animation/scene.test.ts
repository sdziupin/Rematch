import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS, buildPalette, type Appearance } from '../theme/colors';
import { costumeTones } from './costume';
import { MOTIONS } from './motions';
import { STAND } from './poses';
import { Reel, frameBox, sceneAt, sceneToSvg, stillOf } from './scene';
import { solvePose, type Motion } from './skeleton';

/** Average position of a path made of absolute coordinate pairs. */
function centreOf(d: string): { x: number; y: number } {
  const n = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  return { x: mean(xs), y: mean(ys) };
}

test('a reel repeats exactly once its cape has come full circle', () => {
  const reel = new Reel(MOTIONS['burpee'], 30, false);
  for (let i = 0; i < 60; i++) reel.frame(i);
  const third = Array.from({ length: 30 }, (_, i) => reel.frame(60 + i));
  third.forEach((shapes, i) => assert.equal(reel.frame(90 + i), shapes, `drawing ${i} was made again`));
});

test('a reel can be entered anywhere and skip drawings', () => {
  const reel = new Reel(MOTIONS['roundhouse-kick'], 40, false);
  for (const i of [17, 18, 25, 39, 3, 4, 38]) {
    const shapes = reel.frame(i);
    assert.ok(shapes.length > 20 && shapes.every((s) => !/NaN|undefined/.test(s.d)), `drawing ${i}`);
  }
  assert.equal(reel.frame(-1).length > 0, true);
});

test('stills are drawn once per size', () => {
  const m = MOTIONS['push-up'];
  assert.equal(stillOf(m, true), stillOf(m, true));
  assert.notEqual(stillOf(m, true), stillOf(m, false));
  assert.ok(stillOf(m, true).length < stillOf(m, false).length, 'thumbnails have less detail');
});

test('held gear follows the hands', () => {
  const motion: Motion = {
    view: 'side',
    durationMs: 1000,
    keyframes: [
      { t: 0, pose: { ...STAND, armR: [0, 0], armL: [0, 0] } },
      { t: 0.5, pose: { ...STAND, armR: [90, 90], armL: [90, 90] } },
    ],
    props: [{ kind: 'kettlebell', hands: 'both' }],
  };
  const bell = (t: number) => {
    const shape = sceneAt(motion, t, { offset: 0 }).find((s) => s.fill === 'iron');
    assert.ok(shape, `no kettlebell at t=${t}`);
    return centreOf(shape.d);
  };
  // Hanging arms: the bell is below the hands. Arms forward: it is out in front of them.
  const down = solvePose(motion.keyframes[0].pose);
  const forward = solvePose(motion.keyframes[1].pose);
  assert.ok(bell(0).y > down.wristR.y + 2, 'below the hanging hands');
  assert.ok(bell(0.5).x > forward.wristR.x + 2, 'in front of the reaching hands');
});

test('every accent and appearance colours the whole costume', () => {
  const used = new Set<string>();
  for (const m of Object.values(MOTIONS)) for (const s of stillOf(m, false)) for (const tone of [s.fill, s.stroke]) if (tone) used.add(tone);
  for (const appearance of ['dark', 'midnight', 'light'] as Appearance[]) {
    for (const accent of ACCENTS) {
      const tones = costumeTones(accent, buildPalette(appearance, accent)) as Record<string, string>;
      for (const tone of [...used, 'stage']) assert.match(tones[tone] ?? 'missing', /^(#[0-9a-fA-F]{6}|rgba?\([\d., ]+\))$/, `${appearance}/${accent}: ${tone}`);
    }
  }
});

test('the exported markup is a self-contained square svg', () => {
  const m = MOTIONS['jab-cross'];
  const svg = sceneToSvg(stillOf(m, false), costumeTones('volt', buildPalette('dark', 'volt')), { size: 200, box: frameBox(m), background: '#000000' });
  assert.match(svg, /^<svg [^>]*width="200" height="200"/);
  assert.doesNotMatch(svg, /undefined|NaN/);
});
