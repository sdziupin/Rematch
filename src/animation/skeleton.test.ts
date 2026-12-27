import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUND_Y, SEGMENT, interpolatePose, lerpAngle, lowestPoint, samplePose, solvePose, type Motion, type Pose } from './skeleton';
import { STAND, STAND_FRONT, reach } from './poses';

const close = (a: number, b: number, eps = 1e-6) => Math.abs(a - b) < eps;

test('lerpAngle takes the short way round', () => {
  assert.ok(close(lerpAngle(170, -170, 0.5), 180) || close(lerpAngle(170, -170, 0.5), -180));
  assert.ok(close(lerpAngle(-170, 170, 0.5) % 360, -180));
  assert.ok(close(lerpAngle(10, 350, 0.5), 0));
  assert.ok(close(lerpAngle(0, 90, 0.25), 22.5));
  assert.ok(close(lerpAngle(45, 45, 0.7), 45));
});

test('grounding puts the lowest point on the floor (and lift raises it)', () => {
  const crouch: Pose = { torso: 140, armL: [90, 90], armR: [90, 90], legL: [80, -30], legR: [82, -28] };
  for (const p of [STAND, crouch]) assert.ok(close(lowestPoint(solvePose(p)), GROUND_Y));
  assert.ok(close(lowestPoint(solvePose({ ...STAND, lift: 7 })), GROUND_Y - 7));
});

test('anchorY pins the hands', () => {
  const hang: Pose = { torso: 180, armL: [180, 180], armR: [178, 178], legL: [5, -20], legR: [0, -25], anchorY: 12 };
  const j = solvePose(hang);
  assert.ok(close((j.wristL.y + j.wristR.y) / 2, 12));
  assert.ok(j.hip.y > 12);
});

test('front view: L limbs are on screen-left', () => {
  const j = solvePose(STAND_FRONT, 'front');
  assert.ok(j.shoulderL.x < j.shoulderR.x);
  assert.ok(j.hipL.x < j.hipR.x);
  assert.ok(j.toeL.x < j.ankleL.x && j.toeR.x > j.ankleR.x);
});

test('spine curve moves the mid-back without moving hip or neck', () => {
  const flat = solvePose({ ...STAND, x: 50 });
  const round = solvePose({ ...STAND, x: 50, spine: 40 });
  assert.ok(close(flat.spine.x, flat.hip.x));
  assert.ok(round.spine.x < flat.spine.x, 'positive spine rounds toward the back of a right-facing figure');
  assert.ok(close(round.neck.x, flat.neck.x) && close(round.neck.y - round.hip.y, flat.neck.y - flat.hip.y));
  const mid = interpolatePose({ ...STAND }, { ...STAND, spine: 40 }, 0.5);
  assert.ok(close(mid.spine ?? 0, 20));
});

test('two-bone reach lands on reachable targets and bends the chosen way', () => {
  const root = { x: 0, y: 0 };
  const target = { x: 6, y: 14 };
  for (const bend of [1, -1] as const) {
    const [a, b] = reach(root, target, 16, 15, bend);
    const rad = Math.PI / 180;
    const end = { x: 16 * Math.sin(a * rad) + 15 * Math.sin(b * rad), y: 16 * Math.cos(a * rad) + 15 * Math.cos(b * rad) };
    assert.ok(close(end.x, target.x, 1e-6) && close(end.y, target.y, 1e-6));
  }
  const [knee] = reach(root, target, 16, 15, 1);
  assert.ok(knee > Math.atan2(6, 14) / (Math.PI / 180), 'bend +1 rotates the first segment to larger angles');
});

test('a limb pointing at the viewer is drawn shorter, and the change is gradual', () => {
  const facing: Pose = { ...STAND_FRONT, near: { legL: 0.5 } };
  const full = solvePose(STAND_FRONT, 'front');
  const short = solvePose(facing, 'front');
  const thigh = (j: ReturnType<typeof solvePose>) => Math.hypot(j.kneeL.x - j.hipL.x, j.kneeL.y - j.hipL.y);
  assert.ok(close(thigh(full), SEGMENT.thigh));
  assert.ok(close(thigh(short), SEGMENT.thigh / 2));
  assert.ok(close(thigh(solvePose(interpolatePose(STAND_FRONT, facing, 0.5), 'front')), SEGMENT.thigh * 0.75));
});

test('a cycle blends back into its first pose', () => {
  const motion: Motion = {
    view: 'side',
    durationMs: 1000,
    keyframes: [
      { t: 0, pose: { ...STAND, armR: [0, 0] } },
      { t: 0.5, pose: { ...STAND, armR: [90, 90] } },
    ],
  };
  assert.ok(close(samplePose(motion, 0.5).armR[0], 90));
  assert.ok(close(samplePose(motion, 0.75).armR[0], 45));
  assert.ok(samplePose(motion, 0.999).armR[0] < 0.1);
  assert.deepEqual(samplePose(motion, 1.25), samplePose(motion, 0.25));
});
