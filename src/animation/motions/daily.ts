import type { Limb, Motion } from '../skeleton';
import { FLOOR, SEAT, STAND_Y, TORSO, animate, holdBody, key, loop, neckAt, type Body, type Target } from '../poses';
import { BRIDGE, LEG_SHAPES } from './legs';
import { PLANK } from './push';

/**
 * Quiet moves for everyday training: nothing leaves the floor, nothing loads the neck, and all
 * the equipment is a band and a mat.
 */

const { standSide, ankle, toe, lungeR } = LEG_SHAPES;

// --- Steps instead of jumps ---------------------------------------------------------------

const swing = (front: 'L' | 'R', fwd: Limb = [38, 112], back: Limb = [-34, 34]) => (front === 'L' ? { armL: fwd, armR: back } : { armL: back, armR: fwd });
const marchUp = (knee: 'L' | 'R'): Body => ({
  x: 50,
  torso: 180,
  head: 180,
  ...swing(knee === 'R' ? 'L' : 'R'),
  legR: knee === 'R' ? [91, 3] : [1, 0],
  legL: knee === 'L' ? [91, 3] : [1, 0],
  footR: knee === 'R' ? 82 : 90,
  footL: knee === 'L' ? 82 : 90,
});
const marchDown = standSide(50, { armL: [6, 26], armR: [2, 22] });
const march = animate('side', 1500, [key(0, marchUp('R')), key(0.25, marchDown), key(0.5, marchUp('L')), key(0.75, marchDown)], { thumbT: 0, mood: 'focus' });

const inStep: Body = { x: 50, y: STAND_Y, torso: 180, head: 180, armL: [-9, -5], armR: [9, 5], legL: ankle(46.5), legR: ankle(53.5) };
const outStep: Body = { x: 55, y: STAND_Y + 2.6, torso: 180, head: 180, armL: [-142, -160], armR: [142, 160], legL: ankle(46.5), legR: ankle(69) };
const stepJack = animate(
  'front',
  1700,
  [key(0, inStep), key(0.25, outStep), key(0.5, inStep), key(0.75, { ...outStep, x: 45, legL: ankle(31), legR: ankle(53.5) })],
  { thumbT: 0.25, mood: 'focus' },
);

const skateOver = (dir: 1 | -1): Body => {
  const x = 50 + dir * 9;
  const planted = x + dir * 3;
  return {
    x,
    y: 68,
    torso: 180 - dir * 10,
    head: 180 - dir * 4,
    armL: dir > 0 ? [-58, -84] : [-6, -52],
    armR: dir > 0 ? [6, 52] : [58, 84],
    legL: dir > 0 ? { x: planted + 11, y: 86.4, bend: 1 } : ankle(planted),
    legR: dir > 0 ? ankle(planted) : { x: planted - 11, y: 86.4, bend: -1 },
  };
};
const skateMid: Body = { x: 50, y: STAND_Y + 4, torso: 180, head: 180, armL: [-24, -30], armR: [24, 30], legL: ankle(40), legR: ankle(60) };
const skaterStep = animate('front', 2200, [key(0, skateOver(1)), key(0.25, skateMid), key(0.5, skateOver(-1)), key(0.75, skateMid)], { thumbT: 0, mood: 'focus' });

// Tiptoe past a sleeping monster: huge slow steps, paws up.
const paws = (y: number) => {
  const n = neckAt(48, y, 168);
  return { armL: { x: n.x + 14, y: n.y + 7 } as Target, armR: { x: n.x + 11, y: n.y + 10 } as Target };
};
const sneakHigh = (up: 'L' | 'R'): Body => {
  const down = toe(53, 46);
  return { x: 48, y: STAND_Y - 1.4, torso: 168, head: 174, ...paws(STAND_Y - 1.4), legR: up === 'R' ? [104, 14] : down, legL: up === 'L' ? [104, 14] : down, footR: up === 'R' ? 40 : undefined, footL: up === 'L' ? 40 : undefined };
};
const sneakReach = (lead: 'L' | 'R'): Body => {
  const front = toe(66, 56);
  const back = toe(41, 40);
  return { x: 48, y: STAND_Y + 4.6, torso: 166, head: 174, ...paws(STAND_Y + 4.6), legR: lead === 'R' ? front : back, legL: lead === 'L' ? front : back };
};
const sneakWalk = loop('side', 3600, [sneakHigh('R'), sneakReach('R'), sneakHigh('L'), sneakReach('L')], { thumbT: 0, mood: 'focus' });

// The hero celebrates the only way he knows: with full commitment and no expression.
const groove = (x: number, dip: number, lean: number, armL: Limb, armR: Limb): Body => ({ x, y: STAND_Y + dip, torso: 180 - lean, head: 180 + lean * 0.6, armL, armR, legL: ankle(41), legR: ankle(59), near: { legL: 0.9, legR: 0.9 } });
const victoryDance = animate(
  'front',
  2400,
  [
    key(0, groove(54.5, 7, 9, [-52, -150], [128, 168])),
    key(0.125, groove(50, 4, 0, [-70, -165], [70, 165])),
    key(0.25, groove(45.5, 7, -9, [-128, -168], [52, 150])),
    key(0.375, groove(50, 4, 0, [-70, -165], [70, 165])),
    key(0.5, groove(54.5, 7, 9, [22, 58], [44, 12])),
    key(0.625, groove(45.5, 7, -9, [-44, -12], [-22, -58])),
    key(0.75, groove(54.5, 7, 9, [22, 58], [44, 12])),
    key(0.875, groove(50, 3, 0, [-150, -178], [150, 178])),
  ],
  { thumbT: 0, hands: { L: 'fist', R: 'fist' } },
);

// --- Legs ---------------------------------------------------------------------------------------

const pray = (x: number, neckY: number) => ({ armL: { x: x - 0.5, y: neckY + 9 } as Target, armR: { x: x + 0.5, y: neckY + 9 } as Target });
const sumoTop: Body = { x: 50, y: 57.6, torso: 180, head: 180, ...pray(50, 57.6 - TORSO), legL: ankle(35), legR: ankle(65) };
const sumoLow: Body = { ...sumoTop, y: 73.5, ...pray(50, 73.5 - TORSO), near: { legL: 0.84, legR: 0.84 } };
const sumoSquat = animate('front', 2400, [key(0, sumoTop), key(0.45, sumoLow), key(0.58, sumoLow)], { thumbT: 0.5, mood: 'focus', grit: [0.58, 0.9] });

const kneeDrive = animate(
  'side',
  2600,
  [
    key(0, lungeR(37, { legR: toe(55, 90), legL: toe(18, 38) })),
    key(0.14, lungeR(37, { legR: toe(55, 90), legL: toe(18, 38) })),
    key(0.46, { x: 50.5, y: STAND_Y, torso: 181, head: 180, armL: [-36, 26], armR: [42, 116], legR: toe(55, 90), legL: [98, 4], footL: 80 }, 'in'),
    key(0.6, { x: 50.5, y: STAND_Y, torso: 181, head: 180, armL: [-36, 26], armR: [42, 116], legR: toe(55, 90), legL: [98, 4], footL: 80 }),
  ],
  { thumbT: 0.52, mood: 'focus', grit: [0.16, 0.44] },
);

const craneBody = (drop: number): Body => ({
  x: 50,
  y: STAND_Y,
  torso: 180,
  head: 180,
  twist: -16,
  armL: [112 - drop, 146 - drop * 1.6],
  armR: [-(112 - drop), -(146 - drop * 1.6)],
  legL: ankle(50.5),
  legR: [96, 12],
  footR: 58,
});
const craneStance = holdBody('side', craneBody(0), craneBody(9), { durationMs: 3600, mood: 'focus' });

// --- On the mat ------------------------------------------------------------------------------

const HIP = { x: 56, y: SEAT };
const table: Body = { x: HIP.x, y: SEAT, torso: -90, head: -104, armL: [92, 95], armR: [91, 94], legL: [178, 92], legR: [177, 90], footL: 92, footR: 90 };
const TAP: Target = { x: HIP.x + 24, y: FLOOR };
const tap = (side: 'L' | 'R'): Body => ({ ...table, ...(side === 'R' ? { legR: TAP, footR: 90 } : { legL: TAP, footL: 90 }) });
const toeTap = animate('side', 2800, [key(0, table), key(0.25, tap('R')), key(0.5, table), key(0.75, tap('L'))], { props: [{ kind: 'mat' }], thumbT: 0.25, mood: 'focus' });

const bridge = BRIDGE.body(BRIDGE.top);
const bridgeMarch = animate(
  'side',
  3000,
  [key(0, bridge), key(0.25, { ...bridge, legR: [172, 84], footR: 90 }), key(0.5, bridge), key(0.75, { ...bridge, legL: [172, 84], footL: 90 })],
  { props: [{ kind: 'mat' }], thumbT: 0.25, mood: 'focus' },
);

/** Three seconds down, a pause just above the floor, one strong push. */
const hands = { L: PLANK.hand(PLANK.handX + 1), R: PLANK.hand(PLANK.handX) };
const pushTop = PLANK.plankAt(PLANK.ankle, PLANK.up, hands, 104);
const pushLow = PLANK.plankAt(PLANK.ankle, PLANK.down, hands, 92);
const tempoPushUp = animate('side', 5000, [key(0, pushTop), key(0.06, pushTop), key(0.62, pushLow), key(0.78, pushLow)], { thumbT: 0.7, mood: 'focus', grit: [0.62, 0.96] });

// --- Band ------------------------------------------------------------------------------------------

// Pressing away from an anchor behind the back.
const PRESS_Y = STAND_Y + 1.4;
const pressBody = (out: boolean): Body => {
  const n = neckAt(47, PRESS_Y, 174);
  return {
    x: 47,
    y: PRESS_Y,
    torso: 174,
    head: 178,
    twist: -18,
    armL: out ? [89, 89] : { x: n.x + 7.5, y: n.y + 9 },
    armR: out ? [86, 88] : { x: n.x + 5.5, y: n.y + 10 },
    legL: ankle(57),
    legR: toe(43, 66),
  };
};
const bandChestPress = animate('side', 2400, [key(0, pressBody(false)), key(0.34, pressBody(true)), key(0.5, pressBody(true))], {
  props: [{ kind: 'wall', x: 14 }, { kind: 'anchored-band', x: 14, y: 52 }],
  thumbT: 0.42,
  mood: 'focus',
  grit: [0.06, 0.42],
  hands: { L: 'fist', R: 'fist' },
});

const underfoot = { kind: 'anchored-band', x: 52, y: 90.4 } as const;
const curlDown = standSide(50, { armL: [6, 10], armR: [4, 8] });
const curlUp = standSide(50, { armL: [6, 148], armR: [4, 146] });
const bandCurl = animate('side', 2600, [key(0, curlDown), key(0.34, curlUp), key(0.5, curlUp)], { props: [underfoot], thumbT: 0.42, mood: 'focus', grit: [0.08, 0.46], hands: { L: 'fist', R: 'fist' } });

const pullTop = standSide(50, { armL: [5, 7], armR: [3, 5] });
const pullLow: Body = { x: 40.5, y: STAND_Y + 5.4, torso: 108, head: 116, armL: { x: 57, y: 73 }, armR: { x: 56, y: 73 }, legL: ankle(51.5), legR: ankle(50.5) };
const bandDeadlift = animate('side', 2800, [key(0, pullTop), key(0.5, pullLow), key(0.6, pullLow)], { props: [underfoot], thumbT: 0.55, mood: 'focus', grit: [0.6, 0.92], hands: { L: 'fist', R: 'fist' } });

// Trunk rotation away from an anchor at the side.
const CHEST = STAND_Y - TORSO + 9;
const twistTo = (k: number): Body => ({
  x: 50,
  y: STAND_Y + 1.6,
  torso: 180,
  head: 180,
  look: 0.75 * k,
  armL: { x: 50 + 17 * k - 1.2, y: CHEST, bend: -1 },
  armR: { x: 50 + 17 * k + 1.2, y: CHEST, bend: 1 },
  legL: ankle(42),
  legR: ankle(58),
});
const bandTwist = animate('front', 2800, [key(0, twistTo(-1)), key(0.36, twistTo(1)), key(0.52, twistTo(1))], {
  props: [{ kind: 'wall', x: 14 }, { kind: 'anchored-band', x: 14, y: CHEST }],
  thumbT: 0.44,
  mood: 'focus',
  grit: [0.08, 0.44],
});

// --- Things that are not there: a rope, a box, a sword ---------------------------------------

/** Low and leaning back, one hand long on the rope, the other elbow already past the ribs. */
const tug = (long: 'L' | 'R', give = 0): Body => {
  const x = 43 - give;
  const y = STAND_Y + 11.5;
  const torso = 189;
  const n = neckAt(x, y, torso);
  const reaching: Target = { x: n.x + 23.5, y: n.y + 7 };
  const pulled: Target = { x: n.x + 5.5, y: n.y + 16 };
  return {
    x, y, torso, head: 180,
    twist: long === 'L' ? -34 : 30,
    hipTwist: long === 'L' ? -10 : 8,
    armL: long === 'L' ? reaching : pulled,
    armR: long === 'L' ? pulled : reaching,
    legL: ankle(59),
    legR: ankle(36),
  };
};
const ropePull = animate('side', 1700, [key(0, tug('L')), key(0.12, tug('L')), key(0.42, tug('R', 1.2)), key(0.62, tug('R')), key(0.92, tug('L', 1.2))], {
  thumbT: 0.05,
  mood: 'focus',
  grit: [0.14, 0.44],
  hands: { L: 'fist', R: 'fist' },
});

const shelfFloor: Body = { x: 40.5, y: 72.5, torso: 143, head: 156, armL: { x: 58.5, y: 83 }, armR: { x: 57, y: 83.5 }, legL: ankle(51.5), legR: ankle(50) };
const shelfChest = standSide(50, { armL: [38, 118], armR: [34, 114] });
const shelfTop: Body = { x: 50, y: STAND_Y - 3.4, torso: 181, head: 188, twist: -38, hipTwist: -10, armL: [158, 170], armR: [170, 178], legL: toe(56.5, 46), legR: toe(55, 46) };
const topShelf = animate(
  'side',
  3400,
  [key(0, standSide(50)), key(0.22, shelfFloor), key(0.3, shelfFloor), key(0.48, shelfChest), key(0.62, shelfTop, 'out'), key(0.76, shelfTop), key(0.88, shelfChest)],
  { thumbT: 0.7, mood: 'focus', grit: [0.3, 0.5] },
);

const enGarde: Body = { x: 45, y: STAND_Y + 5, torso: 178, head: 180, twist: -44, hipTwist: -24, armL: [56, 100], armR: [-112, -168], legL: toe(60), legR: toe(41, 70) };
const fenceHit: Body = { x: 52, y: 70, torso: 170, head: 176, twist: -58, hipTwist: -30, armL: [92, 92], armR: [-78, -86], legL: toe(83), legR: toe(28, 62) };
const fencingLunge = animate('side', 2400, [key(0, enGarde), key(0.1, { ...enGarde, y: STAND_Y + 6.4, x: 44 }), key(0.32, fenceHit, 'in'), key(0.5, fenceHit), key(0.82, enGarde)], {
  thumbT: 0.42,
  mood: 'focus',
  grit: [0.12, 0.5],
  hands: { L: 'fist' },
  fx: [{ kind: 'trail', on: 'wristL', from: 0.14, to: 0.34, width: 3 }],
});

export const DAILY_MOTIONS: Record<string, Motion> = {
  march,
  'step-jack': stepJack,
  'skater-step': skaterStep,
  'sneak-walk': sneakWalk,
  'victory-dance': victoryDance,
  'sumo-squat': sumoSquat,
  'lunge-knee-drive': kneeDrive,
  'crane-stance': craneStance,
  'toe-tap': toeTap,
  'bridge-march': bridgeMarch,
  'tempo-push-up': tempoPushUp,
  'band-chest-press': bandChestPress,
  'band-curl': bandCurl,
  'band-deadlift': bandDeadlift,
  'band-twist': bandTwist,
  'rope-pull': ropePull,
  'top-shelf': topShelf,
  'fencing-lunge': fencingLunge,
};
