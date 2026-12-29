import type { Motion, Prop } from '../skeleton';
import { FLOOR, LEG, SEAT, STAND_Y, animate, holdBody, key, lineFrom, onTop, type Body, type Target } from '../poses';
import { LEG_SHAPES } from './legs';

/**
 * Moves for the days, joints and flats that cannot take the usual ones: nothing jumps, most of them
 * never go near the floor, and all the equipment is a chair and a wall.
 */

const { standSide, ankle } = LEG_SHAPES;
const MAT: Prop[] = [{ kind: 'mat' }];

// --- On and against a chair ---------------------------------------------------------------

const CHAIR_H = 18;
/** Hip height when sitting on it. */
const ON_CHAIR = SEAT - CHAIR_H;

// Sit-to-stand: lean, drive through the feet, stand tall, and come back down without falling.
const SIT_CHAIR: Prop = { kind: 'chair', x: 31, width: 20, height: CHAIR_H };
const feet = { legL: ankle(59), legR: ankle(58) };
const sat: Body = { x: 41, y: ON_CHAIR, torso: 178, head: 180, armL: [48, 82], armR: [44, 78], ...feet };
const leaning: Body = { x: 43.5, y: ON_CHAIR - 1.5, torso: 143, head: 160, armL: [84, 90], armR: [80, 86], ...feet };
const stood: Body = { x: 56.5, y: STAND_Y, torso: 180, head: 180, armL: [8, 14], armR: [2, 8], ...feet };
const sitToStand = animate(
  'side',
  3200,
  [key(0, sat), key(0.06, sat), key(0.2, leaning), key(0.46, stood), key(0.58, stood), key(0.86, leaning)],
  { props: [SIT_CHAIR], thumbT: 0.24, mood: 'focus' },
);

// Incline push-up: the floor version with the front half lifted onto something solid.
const LEDGE = { x: 61, width: 23, height: 22 };
const inclineAnkle = { x: 23, y: 86.2 };
const inclineHand: Target = { x: 65.5, y: onTop(LEDGE.height) };
const incline = (angle: number, head: number): Body => {
  const l = lineFrom(inclineAnkle, angle);
  return {
    x: l.x,
    y: l.y,
    pivot: l.pivot,
    torso: l.torso,
    head,
    armL: { ...inclineHand, x: inclineHand.x + 0.8 },
    armR: inclineHand,
    legL: [l.legAngle + 1.5, l.legAngle + 1.5],
    legR: [l.legAngle, l.legAngle],
    footL: 45,
    footR: 45,
  };
};
const inclinePushUp = animate('side', 1900, [key(0, incline(137.5, 134)), key(0.5, incline(118.5, 116))], {
  props: [{ kind: 'box', ...LEDGE }],
  thumbT: 0.5,
  mood: 'focus',
  grit: [0.5, 0.85],
});

// Seated figure four, from the front: one ankle rests across the other knee, the back stays long.
const FOUR_CHAIR: Prop = { kind: 'chair', x: 37, width: 26, height: 21 };
const four = (k: number): Body => ({
  x: 50,
  y: SEAT - 21,
  torso: 180 - k * 1.5,
  head: 180 + k * 3,
  look: 0,
  armL: { x: 40, y: 62 },
  armR: { x: 66, y: 68.5 + k * 1.8 },
  legL: ankle(44.5),
  legR: { x: 48.6, y: 76 + k * 0.4 },
  near: { legL: 0.36, legR: 0.78 },
});
const figureFour = holdBody('front', four(0), four(1), { props: [FOUR_CHAIR], durationMs: 4400, mood: 'rest' });

// --- Against a wall -----------------------------------------------------------------------

// Wall plank: the forearm plank stood on its end.
const PLANK_WALL = 74;
const wallAnkle = { x: 34, y: FLOOR };
const wallPlankAt = (angle: number): Body => {
  const l = lineFrom(wallAnkle, angle);
  const hand: Target = { x: PLANK_WALL - 2.6, y: l.neck.y - 10.6 };
  return { x: l.x, y: l.y, pivot: l.pivot, torso: l.torso, head: l.torso + 16, armL: { ...hand, x: hand.x - 0.4 }, armR: hand, legL: [l.legAngle + 1.5, l.legAngle + 1.5], legR: [l.legAngle, l.legAngle] };
};
const wallPlank = holdBody('side', wallPlankAt(152), wallPlankAt(151.2), { props: [{ kind: 'wall', x: PLANK_WALL }], mood: 'focus' });

// Calf stretch: the near leg stays long behind with its heel down, the far knee bends toward the wall.
const CALF_WALL = 76;
const calfLean = (k: number): Body => ({
  x: 46 + k * 1.6,
  y: 60 + k * 0.5,
  torso: 156 - k,
  head: 160 - k,
  armL: { x: CALF_WALL - 2.4, y: 37 },
  armR: { x: CALF_WALL - 2.6, y: 38.5 },
  legL: ankle(60),
  legR: ankle(28.5),
});
const calfStretch = holdBody('side', calfLean(0), calfLean(1), { props: [{ kind: 'wall', x: CALF_WALL }], durationMs: 4400, mood: 'rest' });

// Quad stretch: one hand on the wall, the other holds the near foot behind, knees side by side.
const QUAD_WALL = 74;
const quad = (k: number): Body => ({
  x: 50,
  y: STAND_Y,
  torso: 182,
  head: 180,
  twist: -24,
  armL: { x: QUAD_WALL - 2.6, y: 36 },
  armR: { x: 41.4 - k * 0.5, y: 55.2 },
  legL: ankle(50.5),
  legR: [-1 - k * 3, -151 + k],
  footR: -132,
});
const quadStretch = holdBody('side', quad(0), quad(1), { props: [{ kind: 'wall', x: QUAD_WALL }], durationMs: 4400, mood: 'rest' });

// --- Standing -----------------------------------------------------------------------------

// Standing crunch: reach up, then pull both elbows down to meet the knee. Nobody lies down.
const reachUp = standSide(50, { torso: 182, head: 186, armL: [172, 178], armR: [166, 172] });
const crunch = (knee: 'L' | 'R'): Body => {
  const up: [number, number] = [114, 10];
  return {
    x: 48.5,
    y: STAND_Y + 0.8,
    torso: 164,
    head: 150,
    spine: 34,
    twist: knee === 'R' ? -30 : 10,
    armL: [knee === 'R' ? 48 : 40, 142],
    armR: [knee === 'L' ? 48 : 40, 136],
    legL: knee === 'L' ? up : ankle(51),
    legR: knee === 'R' ? up : ankle(50),
    footL: knee === 'L' ? 78 : undefined,
    footR: knee === 'R' ? 78 : undefined,
  };
};
const standingCrunch = animate(
  'side',
  2800,
  [key(0, reachUp), key(0.2, crunch('R')), key(0.28, crunch('R')), key(0.5, reachUp), key(0.7, crunch('L')), key(0.78, crunch('L'))],
  { thumbT: 0.24, mood: 'focus', hands: { L: 'fist', R: 'fist' } },
);

// Side leg raise, from the front: the body stays a post, only one leg moves.
const sideRaise = (k: number): Body => ({
  x: 48.5 - k * 0.6,
  y: STAND_Y,
  torso: 180 + k * 3,
  head: 180,
  armL: { x: 41.5, y: 51.5 },
  armR: { x: 55.5, y: 51.5 },
  legL: ankle(46.5),
  legR: [3 + k * 33, 3 + k * 33],
});
const sideLegRaise = animate('front', 2600, [key(0, sideRaise(0)), key(0.42, sideRaise(1)), key(0.55, sideRaise(1)), key(0.95, sideRaise(0))], { thumbT: 0.48, mood: 'focus' });

// Side bend, from the front: one arm sails over, the ribs open, the feet stay where they are.
const bend = (dir: 1 | -1): Body => ({
  x: 50 - dir * 2.4,
  y: STAND_Y + 1.6,
  torso: 180 - dir * 22,
  head: 180 - dir * 26,
  spine: dir * 24,
  armL: dir > 0 ? [168, 138] : [-26, 6],
  armR: dir > 0 ? [26, -6] : [-168, -138],
  legL: ankle(41),
  legR: ankle(59),
});
const between: Body = { x: 50, y: STAND_Y + 1.2, torso: 180, head: 180, armL: [-14, -9], armR: [14, 9], legL: ankle(41), legR: ankle(59) };
const sideBend = animate(
  'front',
  5600,
  [key(0, between), key(0.18, bend(1)), key(0.36, bend(1)), key(0.5, between), key(0.68, bend(-1)), key(0.86, bend(-1))],
  { thumbT: 0.27, mood: 'rest' },
);

// --- On the floor, quietly ----------------------------------------------------------------

// Clamshell (front view of a side-lying body, head to the right): heels together, the top knee opens.
const clam = (k: number): Body => ({
  x: 47,
  y: 83.5,
  torso: 90,
  head: 92,
  armR: [90, 90],
  armL: { x: 59, y: 87.5 },
  legL: { x: 21.5, y: 85.4, bend: 1 },
  legR: { x: 22, y: 88.6, bend: 1 },
  near: { legL: 0.5 + k * 0.5, legR: 0.52 },
});
const clamshell = animate('front', 2800, [key(0, clam(0)), key(0.42, clam(1)), key(0.56, clam(1)), key(0.95, clam(0))], { props: MAT, thumbT: 0.5, mood: 'focus' });

export const GENTLE_MOTIONS: Record<string, Motion> = {
  'sit-to-stand': sitToStand,
  'incline-push-up': inclinePushUp,
  'figure-four': figureFour,
  'wall-plank': wallPlank,
  'calf-stretch': calfStretch,
  'quad-stretch': quadStretch,
  'standing-crunch': standingCrunch,
  'side-leg-raise': sideLegRaise,
  'side-bend': sideBend,
  clamshell,
};
