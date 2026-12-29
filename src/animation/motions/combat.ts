import type { Limb, Motion, Near, Prop } from '../skeleton';
import { FLOOR, SEAT, STAND_Y, TWICE, animate, armRel, bothSides, holdBody, key, lineFrom, loop, neckAt, type Body, type LimbSpec, type Target } from '../poses';
import { LEG_SHAPES } from './legs';
import { PLANK } from './push';

/**
 * Fight-style strength work. The hero stands in an orthodox stance facing right: the far side
 * leads (jab), the near side is the power side (cross, kicks). `twist` turns the shoulders:
 * negative opens the chest to the viewer, positive throws the near shoulder forward.
 */

const { ankle, toe } = LEG_SHAPES;
const FISTS = { hands: { L: 'fist', R: 'fist' } } as const;
const MAT: Prop[] = [{ kind: 'mat' }];

interface Stance {
  x?: number;
  y?: number;
  torso?: number;
  twist?: number;
}

/** Fists by the chin, relative to the neck. The drawn hands follow the turned shoulders. */
function guard(x: number, y: number, torso: number, twist: number): { armL: Target; armR: Target } {
  const n = neckAt(x, y, torso);
  const turn = 6 * Math.sin((twist * Math.PI) / 180);
  // Undo the shoulder turn, so both fists stay in front of the chin.
  return { armL: { x: n.x + 8.5 + turn, y: n.y - 3.5 }, armR: { x: n.x + 7.5 - turn, y: n.y - 3 } };
}

/** Fighting stance: lead foot flat, rear heel light, knees soft. */
function stance({ x = 46, y = STAND_Y + 3.4, torso = 173, twist = -40 }: Stance = {}, extra: Partial<Body> = {}): Body {
  return { x, y, torso, head: 173, twist, hipTwist: twist * 0.55, ...guard(x, y, torso, twist), legL: toe(61), legR: toe(43, 62), ...extra };
}

// --- Punches ------------------------------------------------------------------------------

const jab = stance({ x: 48, twist: -64, torso: 171 }, { armL: [91, 91] });
const cross = stance({ x: 50, twist: 44, torso: 167 }, { armR: [90, 90], hipTwist: 32, legR: toe(43.5, 40) });
const jabCross = animate(
  'side',
  1500,
  [
    key(0, stance()),
    key(0.1, stance({ x: 45.4, twist: -34 })),
    key(0.17, jab, 'in'),
    key(0.24, jab),
    key(0.36, stance({ twist: -46 })),
    key(0.43, stance({ x: 45.4, twist: -52, y: STAND_Y + 4 })),
    key(0.51, cross, 'in'),
    key(0.59, cross),
    key(0.76, stance()),
    key(0.88, stance({ y: STAND_Y + 4.2 })),
  ],
  {
    ...FISTS,
    thumbT: 0.55,
    mood: 'focus',
    grit: [0.44, 0.62],
    fx: [
      { kind: 'trail', on: 'wristL', from: 0.1, to: 0.22 },
      { kind: 'trail', on: 'wristR', from: 0.44, to: 0.57 },
      { kind: 'impact', at: 0.51, x: 85.5, y: 38.2, size: 0.8 },
    ],
  },
);

// Squat to uppercut: sink with the fist loaded at the hip, then drive up through the legs.
const loaded = (y: number): Body => {
  const n = neckAt(41, y, 152);
  return { x: 41, y, torso: 152, head: 168, twist: -44, hipTwist: -24, armL: { x: n.x + 5, y: n.y - 1 }, armR: { x: n.x + 6, y: n.y + 15 }, legL: ankle(53), legR: ankle(47) };
};
const rising: Body = { x: 49, y: STAND_Y - 8, torso: 184, head: 192, twist: 40, hipTwist: 26, armL: [30, 120], armR: [122, 176], legL: [22, -34], legR: [4, -12], footL: 40, footR: 25 };
const squatUppercut = animate(
  'side',
  3400,
  bothSides(
    [
      key(0, loaded(73.5)),
      key(0.1, loaded(74)),
      key(0.24, { ...rising, y: undefined, x: 48, twist: 30, armR: [98, 160], legL: [6, 2], legR: [2, -2], footL: 30, footR: 30 }, 'in'),
      key(0.36, rising, 'out'),
      key(0.46, rising),
      key(0.6, { ...rising, y: undefined, x: 47, twist: 10, armR: [70, 140], legL: [6, 2], legR: [2, -2], footL: 35, footR: 35 }, 'in'),
      key(0.74, stance({ x: 44, y: 64, torso: 164 }, { legL: ankle(53), legR: ankle(47) }), 'out'),
    ],
    { legs: false },
  ),
  { ...FISTS, ...TWICE, thumbT: 0.2, mood: 'focus', grit: [0.18, 0.5], fx: [{ kind: 'trail', on: 'wristR', from: 0.14, to: 0.4, width: 3.6 }, { kind: 'dust', at: 0.66 }] },
);

// Horse stance: thighs near parallel, back tall, fists at the hips.
const horse = (y: number): Body => ({
  x: 50,
  y,
  torso: 180,
  head: 180,
  armL: { x: 40.5, y: y - 5 },
  armR: { x: 59.5, y: y - 5 },
  legL: ankle(32),
  legR: ankle(68),
  near: { legL: 0.86, legR: 0.86 },
});
const horseStance = holdBody('front', horse(68), horse(68.9), { ...FISTS, durationMs: 4000, mood: 'focus', fx: [{ kind: 'sweat' }] });

// The same stance from the side, punching straight ahead with alternate hands.
const horsePunch = (side: 'L' | 'R', reach = 1): Body => {
  const [x, y, torso] = [39, 72, 166];
  const n = neckAt(x, y, torso);
  const back: Target = { x: n.x + 3, y: n.y + 14.5 };
  const out: LimbSpec = reach === 1 ? [90, 90] : { x: n.x + 12, y: n.y + 5 };
  return { x, y, torso, head: 174, twist: side === 'R' ? 34 : -46, hipTwist: -14, armL: side === 'L' ? out : back, armR: side === 'R' ? out : back, legL: ankle(54), legR: ankle(50) };
};
const horseStancePunch = animate(
  'side',
  1500,
  [key(0, horsePunch('R')), key(0.12, horsePunch('R')), key(0.36, horsePunch('L'), 'in'), key(0.62, horsePunch('L')), key(0.86, horsePunch('R'), 'in')],
  {
    ...FISTS,
    thumbT: 0.04,
    mood: 'focus',
    fx: [
      { kind: 'trail', on: 'wristR', from: 0.7, to: 0.92 },
      { kind: 'trail', on: 'wristL', from: 0.2, to: 0.42 },
    ],
  },
);

// Straight punches holding light dumbbells: slower, with a full return to guard.
const dumbbellPunch = animate(
  'side',
  1900,
  [key(0, stance()), key(0.2, jab), key(0.28, jab), key(0.5, stance({ twist: -46 })), key(0.7, cross), key(0.78, cross)],
  { ...FISTS, props: [{ kind: 'dumbbell', hands: 'both' }], thumbT: 0.74, mood: 'focus', grit: [0.56, 0.82] },
);

// --- Front view: hooks and weaving ---------------------------------------------------------

/** Mirrors a front-view body about the middle of the frame. */
function flip(b: Body): Body {
  const limb = (s: LimbSpec): LimbSpec => (Array.isArray(s) ? ([-s[0], -s[1]] as Limb) : { ...s, x: 100 - s.x, bend: s.bend ? ((-s.bend) as 1 | -1) : undefined });
  const near = b.near && { armL: b.near.armR, armR: b.near.armL, legL: b.near.legR, legR: b.near.legL };
  return { ...b, near, x: 100 - b.x, torso: 360 - b.torso, head: b.head === undefined ? undefined : 360 - b.head, look: b.look === undefined ? undefined : -b.look, armL: limb(b.armR), armR: limb(b.armL), legL: limb(b.legR), legR: limb(b.legL) };
}

/** Facing the viewer, fists by the cheeks and elbows tucked (`tuck` is how much of an upper arm shows). */
const TUCK = 0.7;
function facing(x: number, y: number, lean = 0, extra: Partial<Body> = {}, near: Near = {}): Body {
  return {
    x,
    y,
    torso: 180 - lean,
    head: 180 - lean * 0.5,
    armL: [-18, -204],
    armR: [18, 204],
    legL: ankle(38),
    legR: ankle(62),
    near: { armL: TUCK, armR: TUCK, legL: 0.9, legR: 0.9, ...near },
    ...extra,
  };
}
const hookLoad = facing(53, 60, 7, { look: 0.15, armR: [58, 196] }, { armR: 1 });
const hookHit = facing(47, 59.5, -7, { look: -0.35, armR: [96, 258] }, { armR: 1 });
const hook = animate(
  'front',
  2000,
  [
    key(0, facing(50, 59)),
    key(0.1, hookLoad),
    key(0.19, hookHit, 'in'),
    key(0.27, hookHit),
    key(0.42, facing(50, 59)),
    key(0.52, facing(50, 59.6)),
    key(0.61, flip(hookLoad)),
    key(0.7, flip(hookHit), 'in'),
    key(0.78, flip(hookHit)),
    key(0.92, facing(50, 59)),
  ],
  {
    ...FISTS,
    thumbT: 0.23,
    mood: 'focus',
    fx: [
      { kind: 'trail', on: 'wristR', from: 0.11, to: 0.25, width: 3.4 },
      { kind: 'trail', on: 'wristL', from: 0.62, to: 0.76, width: 3.4 },
    ],
  },
);

// Bob and weave: duck under a rope, moving in a U from side to side.
const weave = (x: number, y: number, lean: number): Body => facing(x, y, lean, { legL: ankle(35), legR: ankle(65) }, { legL: 0.86, legR: 0.86 });
const bobAndWeave = animate(
  'front',
  2000,
  [key(0, weave(57, 60, 9)), key(0.25, weave(50, 73, 0)), key(0.5, weave(43, 60, -9)), key(0.75, weave(50, 73, 0))],
  { ...FISTS, thumbT: 0.12, mood: 'focus' },
);

// --- Kicks and knees ------------------------------------------------------------------------

const LEAD = toe(55);
const frontChamber = (extra: Partial<Body> = {}): Body => stance({ x: 48, y: STAND_Y + 1.6, torso: 183, twist: -14 }, { head: 178, legL: LEAD, legR: [104, 4], footR: 70, ...extra });
const frontSnap = frontChamber({ x: 50, torso: 197, head: 184, armL: [40, 128], armR: [-28, 34], twist: -4, legR: [98, 95], footR: 172, legL: toe(55, 78) });
const frontKick = animate(
  'side',
  1700,
  [key(0, stance()), key(0.08, stance({ y: STAND_Y + 4.4 })), key(0.24, frontChamber()), key(0.33, frontSnap, 'in'), key(0.42, frontSnap), key(0.54, frontChamber()), key(0.78, stance())],
  { ...FISTS, thumbT: 0.37, mood: 'focus', grit: [0.26, 0.46], fx: [{ kind: 'trail', on: 'toeR', from: 0.25, to: 0.38, width: 3.2 }, { kind: 'impact', at: 0.33, x: 92, y: 48.5, size: 0.8 }] },
);

const roundChamber = stance({ x: 49, y: STAND_Y + 1.4, torso: 192, twist: 16 }, { head: 182, legL: toe(54, 74), legR: [96, -34], footR: 0, armR: [18, 130] });
const roundHit = stance({ x: 51, y: STAND_Y + 0.6, torso: 208, twist: 46 }, { head: 186, hipTwist: 40, legL: toe(54, 60), legR: [116, 118], footR: 136, armL: [62, 146], armR: [-42, -10] });
const roundhouseKick = animate(
  'side',
  1800,
  [
    key(0, stance()),
    key(0.1, stance({ y: STAND_Y + 4.2, twist: -52 })),
    key(0.26, roundChamber),
    key(0.35, roundHit, 'in'),
    key(0.43, roundHit),
    key(0.56, roundChamber),
    key(0.78, stance()),
  ],
  { ...FISTS, thumbT: 0.39, mood: 'focus', grit: [0.27, 0.48], fx: [{ kind: 'trail', on: 'toeR', from: 0.22, to: 0.41, width: 4 }, { kind: 'impact', at: 0.35, x: 90, y: 34.5, size: 0.95 }] },
);

// Side kick, seen from the front: chamber across, thrust the heel out, lean away.
const sideStart = facing(50, 58);
const sideChamber = facing(45, 56.5, -12, { legL: ankle(43), legR: [78, -38], look: 0.55 }, { legR: 1 });
const sideHit = facing(43.5, 56, -34, { head: 196, legL: ankle(43), legR: [94, 94], look: 0.8, armR: [40, 176] }, { legR: 1, armR: 1 });
const sideKick = animate(
  'front',
  3000,
  [
    key(0, sideStart),
    key(0.12, sideChamber),
    key(0.18, sideHit, 'in'),
    key(0.25, sideHit),
    key(0.33, sideChamber),
    key(0.46, sideStart),
    key(0.54, sideStart),
    key(0.64, flip(sideChamber)),
    key(0.7, flip(sideHit), 'in'),
    key(0.77, flip(sideHit)),
    key(0.85, flip(sideChamber)),
    key(0.96, sideStart),
  ],
  { ...FISTS, thumbT: 0.21, mood: 'focus', fx: [{ kind: 'trail', on: 'toeR', from: 0.13, to: 0.22 }, { kind: 'trail', on: 'toeL', from: 0.65, to: 0.74 }] },
);

// Knee strike: hold high, then pull down while the knee drives up.
const clinch = (() => {
  const b = stance({ x: 46, torso: 172, twist: -18 });
  const n = neckAt(46, STAND_Y + 3.4, 172);
  return { ...b, armL: { x: n.x + 17, y: n.y - 4 }, armR: { x: n.x + 16, y: n.y - 3 } } satisfies Body;
})();
const kneeUp = (() => {
  const [x, y, torso] = [51, STAND_Y - 1.4, 178];
  const n = neckAt(x, y, torso);
  return { x, y, torso, head: 170, spine: 10, twist: 12, hipTwist: 18, armL: { x: n.x + 12, y: n.y + 11 }, armR: { x: n.x + 9, y: n.y + 11 }, legL: toe(56, 52), legR: [126, 8], footR: 40 } satisfies Body;
})();
const kneeStrike = animate(
  'side',
  1300,
  [key(0, clinch), key(0.12, { ...clinch, x: 45.4, y: STAND_Y + 4.4 }), key(0.32, kneeUp, 'in'), key(0.44, kneeUp), key(0.74, clinch)],
  { ...FISTS, thumbT: 0.38, mood: 'focus', grit: [0.2, 0.5], fx: [{ kind: 'trail', on: 'kneeR', from: 0.16, to: 0.38, width: 3.6 }, { kind: 'impact', at: 0.32, x: 71, y: 42, size: 0.75 }] },
);

// --- Strength on the floor -----------------------------------------------------------------------

/** Wrist height of a fist standing on its knuckles. */
const KNUCKLES = FLOOR - 1.7;
const knuckles = (x: number): Target => ({ x, y: KNUCKLES });
const knuckleHands = { L: knuckles(PLANK.handX + 1), R: knuckles(PLANK.handX) };
const knucklePushUp = animate(
  'side',
  2100,
  [key(0, PLANK.plankAt(PLANK.ankle, PLANK.up + 1.5, knuckleHands, 105)), key(0.45, PLANK.plankAt(PLANK.ankle, PLANK.down + 1.4, knuckleHands, 93)), key(0.55, PLANK.plankAt(PLANK.ankle, PLANK.down + 1.4, knuckleHands, 93))],
  { ...FISTS, thumbT: 0.5, mood: 'focus', grit: [0.5, 0.85] },
);

// Explosive push-up: the push is hard enough for the hands to leave the floor and clap.
const planted = { L: PLANK.hand(PLANK.handX + 1), R: PLANK.hand(PLANK.handX) };
const airborne = (() => {
  const angle = PLANK.up + 7;
  const n = lineFrom(PLANK.ankle, angle).neck;
  return PLANK.plankAt(PLANK.ankle, angle, { L: { x: n.x + 1.5, y: n.y + 17 }, R: { x: n.x + 0.5, y: n.y + 17 } }, 108);
})();
const explosivePushUp = animate(
  'side',
  1500,
  [
    key(0, PLANK.plankAt(PLANK.ankle, PLANK.up - 3, planted, 104)),
    key(0.34, PLANK.plankAt(PLANK.ankle, PLANK.down, planted, 94)),
    key(0.52, PLANK.plankAt(PLANK.ankle, PLANK.up, planted, 106), 'in'),
    key(0.66, airborne, 'out'),
    key(0.8, PLANK.plankAt(PLANK.ankle, PLANK.up, planted, 105), 'in'),
  ],
  { thumbT: 0.66, mood: 'focus', grit: [0.36, 0.7], fx: [{ kind: 'dust', at: 0.8, x: PLANK.handX + 3, spread: 0.7 }] },
);

// Sit-up with two straight punches at the top.
const SIT = { x: 56, y: SEAT };
const sitUp = (torso: number, extra: Partial<Body> & Pick<Body, 'armL' | 'armR'>): Body => ({ ...SIT, torso, head: torso < 0 ? torso - 14 : 164, legL: ankle(76), legR: ankle(75), ...extra });
const chinGuard = (torso: number) => ({ armL: armRel(torso, 52, 118), armR: armRel(torso, 48, 118) });
const punchL = sitUp(168, { twist: -58, spine: 10, armL: [88, 88], armR: armRel(168, 40, 122) });
const punchR = sitUp(168, { twist: 42, spine: 10, armL: armRel(168, 44, 122), armR: [88, 88] });
const sitUpPunch = animate(
  'side',
  2800,
  [
    key(0, sitUp(-90, chinGuard(-90))),
    key(0.2, sitUp(-130, { spine: 24, ...chinGuard(-130) })),
    key(0.38, sitUp(168, { spine: 10, ...chinGuard(168) })),
    key(0.46, punchL, 'in'),
    key(0.52, punchL),
    key(0.6, punchR, 'in'),
    key(0.66, punchR),
    key(0.74, sitUp(168, { spine: 10, ...chinGuard(168) })),
  ],
  {
    ...FISTS,
    props: MAT,
    thumbT: 0.63,
    mood: 'focus',
    grit: [0.12, 0.36],
    fx: [
      { kind: 'trail', on: 'wristL', from: 0.4, to: 0.5 },
      { kind: 'trail', on: 'wristR', from: 0.54, to: 0.64 },
    ],
  },
);

// Duck walk: stay in a deep squat and step; the planted foot glides back like on a treadmill.
const duck = (lead: 'L' | 'R', phase: 'plant' | 'pass'): Body => {
  const [x, y, torso] = [46, phase === 'plant' ? 78 : 77, 158];
  const ahead: Target = toe(61);
  const behind: Target = toe(47, 46);
  const under: Target = toe(54, 70);
  const swing: Target = toe(54, 58, 87);
  const near = phase === 'plant' ? (lead === 'R' ? ahead : behind) : lead === 'R' ? under : swing;
  const far = phase === 'plant' ? (lead === 'L' ? ahead : behind) : lead === 'L' ? under : swing;
  return { x, y, torso, head: 172, twist: -30, hipTwist: -14, ...guard(x, y, torso, -30), legL: far, legR: near };
};
const duckWalk = loop('side', 1800, [duck('R', 'plant'), duck('R', 'pass'), duck('L', 'plant'), duck('L', 'pass')], { ...FISTS, ease: 'linear', thumbT: 0, mood: 'focus' });

export const COMBAT_MOTIONS: Record<string, Motion> = {
  'jab-cross': jabCross,
  hook,
  'squat-uppercut': squatUppercut,
  'front-kick': frontKick,
  'side-kick': sideKick,
  'roundhouse-kick': roundhouseKick,
  'knee-strike': kneeStrike,
  'horse-stance': horseStance,
  'horse-stance-punch': horseStancePunch,
  'bob-and-weave': bobAndWeave,
  'knuckle-push-up': knucklePushUp,
  'explosive-push-up': explosivePushUp,
  'sit-up-punch': sitUpPunch,
  'duck-walk': duckWalk,
  'dumbbell-punch': dumbbellPunch,
};

/** The hero's guard, for scenes outside the exercise library. */
export const FIGHT = { stance, cross };
