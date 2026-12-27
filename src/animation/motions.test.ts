import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTING } from './acting';
import { CATEGORY_FALLBACK, MOTIONS, getMotion, hasDedicatedMotion } from './motions';
import { Reel, frameBox } from './scene';
import { GROUND_Y, SEGMENT, centreOffset, lowestPoint, samplePose, solvePose } from './skeleton';
import { EXERCISE_SEEDS } from '../content/exercises';
import { EXERCISE_CATEGORIES } from '../content/types';

const EXISTING = [
  'wall-push-up', 'knee-push-up', 'push-up', 'decline-push-up', 'pike-push-up', 'diamond-push-up', 'air-squat', 'jump-squat',
  'walking-lunge', 'reverse-lunge', 'jumping-lunge', 'burpee', 'half-burpee', 'mountain-climber', 'plank-hold', 'side-plank',
  'sit-up', 'bicycle-crunch', 'leg-raise', 'v-up', 'hollow-hold', 'superman-hold', 'glute-bridge', 'single-leg-bridge',
  'high-knees', 'butt-kicks', 'jumping-jack', 'seal-jack', 'skater-hop', 'step-up', 'calf-raise', 'tricep-dip', 'bear-crawl',
  'crab-walk', 'inchworm', 'broad-jump', 'squat-hold', 'wall-sit', 'flutter-kick', 'russian-twist', 'dead-bug', 'bird-dog',
  'plank-jack', 'sprawl', 'squat-thrust', 'plank-to-push-up', 'side-shuffle', 'jump-rope', 'shoulder-tap', 'single-leg-deadlift',
  'cossack-squat', 'box-breather',
];

const ADDED = [
  'pull-up', 'chin-up', 'negative-pull-up', 'dead-hang', 'hanging-knee-raise', 'toes-to-bar',
  'goblet-squat', 'dumbbell-thruster', 'dumbbell-snatch', 'dumbbell-row', 'dumbbell-press', 'dumbbell-curl', 'dumbbell-lunge',
  'dumbbell-deadlift', 'renegade-row', 'devil-press', 'dumbbell-floor-press', 'lateral-raise', 'farmer-carry',
  'kettlebell-swing', 'kettlebell-deadlift', 'kettlebell-halo', 'band-pull-apart', 'bulgarian-split-squat', 'hip-thrust',
  'pistol-squat', 'lateral-lunge', 'curtsy-lunge', 'tuck-jump', 'star-jump', 'archer-push-up', 'hindu-push-up', 'hollow-rock',
  'reverse-plank', 'cat-cow', 'worlds-greatest-stretch', 'hip-flexor-stretch', 'downward-dog', 'child-pose', 'cobra-stretch',
  'arm-circles', 'leg-swings', 'open-book',
];

const COMBAT = [
  'jab-cross', 'hook', 'squat-uppercut', 'knee-strike', 'front-kick', 'side-kick', 'roundhouse-kick', 'horse-stance',
  'horse-stance-punch', 'bob-and-weave', 'knuckle-push-up', 'explosive-push-up', 'sit-up-punch', 'duck-walk', 'dumbbell-punch',
];

const SAMPLES = 24;
/** Nothing but path commands and plain numbers: no NaN, Infinity, undefined or exponents. */
const CLEAN_PATH = /^M[-\d. MLCQAZ]+$/;
/** Colours of the athlete, without the cape, gear and effects around them. */
const BODY = new Set(['skin', 'skinShade', 'suit', 'suitShade', 'trim', 'trimShade', 'sole']);
/** Every absolute point a path goes through or bends toward; arc radii are not places. */
function pointsOf(d: string): [number, number][] {
  const n = (d.replace(/A[^A-Z]*/g, ' ').match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  return n.flatMap((v, i) => (i % 2 ? [] : [[v, n[i + 1]] as [number, number]]));
}

test('every exercise has a dedicated motion', () => {
  const missing = [...EXISTING, ...ADDED, ...COMBAT].filter((id) => !hasDedicatedMotion(id));
  assert.deepEqual(missing, []);
});

test('every exercise in the content seed has a dedicated motion', () => {
  const missing = EXERCISE_SEEDS.map((e) => e.id).filter((id) => !hasDedicatedMotion(id));
  assert.deepEqual(missing, []);
});

test('category fallbacks point at real motions', () => {
  for (const [category, id] of Object.entries(CATEGORY_FALLBACK)) assert.ok(hasDedicatedMotion(id), `${category} -> ${id}`);
  assert.deepEqual(EXERCISE_CATEGORIES.filter((c) => !(c in CATEGORY_FALLBACK)), []);
  assert.equal(getMotion('not-an-exercise', 'push'), MOTIONS['push-up']);
  assert.equal(getMotion('not-an-exercise'), MOTIONS['air-squat']);
  assert.equal(hasDedicatedMotion('toString'), false);
});

for (const [id, motion] of Object.entries(MOTIONS)) {
  test(`${id}: timing and keyframes are well formed`, () => {
    assert.ok(motion.durationMs >= 400 && motion.durationMs <= 6000, `durationMs ${motion.durationMs}`);
    assert.ok(motion.keyframes.length >= 1);
    let prev = -Infinity;
    for (const k of motion.keyframes) {
      assert.ok(k.t >= 0 && k.t < 1, `t=${k.t} outside [0, 1)`);
      assert.ok(k.t > prev, `t=${k.t} not after ${prev}`);
      prev = k.t;
    }
    const thumb = motion.thumbT ?? 0.5;
    assert.ok(thumb >= 0 && thumb < 1, `thumbT ${thumb}`);
  });

  test(`${id}: every drawing is clean`, () => {
    const reel = new Reel(motion, SAMPLES, false);
    for (let i = 0; i < SAMPLES; i++) {
      const shapes = reel.frame(i);
      assert.ok(shapes.length > 20, `only ${shapes.length} shapes in drawing ${i}`);
      for (const s of shapes) {
        assert.match(s.d, CLEAN_PATH, `broken path in drawing ${i}`);
        assert.ok(s.fill || s.stroke, `invisible shape in drawing ${i}`);
        for (const v of [s.width, s.opacity]) assert.ok(v === undefined || (Number.isFinite(v) && v >= 0), `bad width or opacity in drawing ${i}`);
      }
    }
  });

  test(`${id}: the athlete stays inside the frame`, () => {
    const box = frameBox(motion);
    const dx = centreOffset(motion);
    const inside = (x: number, y: number, r: number, what: string, t: number) =>
      assert.ok(x - r >= box.x && x + r <= box.x + box.size && y - r >= box.y && y + r <= box.y + box.size, `${what} leaves the frame at t=${t}`);
    const reel = new Reel(motion, SAMPLES, false);
    for (let i = 0; i < SAMPLES; i++) {
      const t = i / SAMPLES;
      const j = solvePose(samplePose(motion, t), motion.view);
      inside(j.head.x + dx, j.head.y, SEGMENT.headR, 'head', t);
      // A close-up of the head leaves the rest of the body outside on purpose.
      if (motion.crop) continue;
      for (const s of reel.frame(i)) {
        if (!s.fill || !BODY.has(s.fill)) continue;
        for (const [x, y] of pointsOf(s.d)) inside(x, y, 0, s.fill, t);
      }
    }
  });

  test(`${id}: grounded poses rest on the floor`, () => {
    for (let i = 0; i < SAMPLES; i++) {
      const t = i / SAMPLES;
      const pose = samplePose(motion, t);
      const joints = solvePose(pose, motion.view);
      if (pose.anchorY !== undefined) {
        // Hanging: hands are pinned and nothing goes through the floor.
        assert.ok(Math.abs((joints.wristL.y + joints.wristR.y) / 2 - pose.anchorY) < 1e-6);
        assert.ok(lowestPoint(joints) <= GROUND_Y + 0.5, `${id} hangs through the floor at t=${t}`);
        continue;
      }
      const lift = pose.lift ?? 0;
      assert.ok(lift >= 0, `negative lift at t=${t}`);
      assert.ok(Math.abs(lowestPoint(joints) - (GROUND_Y - lift)) < 1e-6, `lowest point off the floor at t=${t}`);
    }
  });
}

test('every motion touches the floor at some point unless it hangs from a bar', () => {
  for (const [id, motion] of Object.entries(MOTIONS)) {
    if (motion.props?.some((p) => p.kind === 'bar')) continue;
    const poses = Array.from({ length: SAMPLES }, (_, i) => samplePose(motion, i / SAMPLES));
    assert.ok(
      poses.some((p) => (p.lift ?? 0) < 0.5),
      `${id} never lands`,
    );
  }
});

test('hands stay on the bar while hanging', () => {
  for (const [id, motion] of Object.entries(MOTIONS)) {
    const bar = motion.props?.find((p) => p.kind === 'bar');
    if (!bar || bar.kind !== 'bar') continue;
    for (let i = 0; i < SAMPLES; i++) {
      const j = solvePose(samplePose(motion, i / SAMPLES), motion.view);
      for (const w of [j.wristL, j.wristR]) assert.ok(Math.abs(w.y - bar.y) < 3, `${id}: a hand is ${(w.y - bar.y).toFixed(1)} away from the bar`);
    }
  }
});

test('acting directions belong to real motions and moments', () => {
  assert.deepEqual(Object.keys(ACTING).filter((id) => !hasDedicatedMotion(id)), []);
  for (const [id, m] of Object.entries(MOTIONS)) {
    if (m.grit) assert.ok(m.grit[0] >= 0 && m.grit[0] < m.grit[1] && m.grit[1] <= 1, `${id}: grit ${m.grit}`);
    for (const f of m.fx ?? []) {
      if (f.kind === 'trail') assert.ok(f.from >= 0 && f.from < f.to && f.to <= 1, `${id}: trail ${f.from}-${f.to}`);
      if (f.kind === 'impact' || f.kind === 'dust') assert.ok(f.at >= 0 && f.at < 1, `${id}: ${f.kind} at ${f.at}`);
    }
  }
});
