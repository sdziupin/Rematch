/**
 * Stick-figure skeleton used for REMATCH's exercise animations.
 *
 * A pose is a set of absolute segment angles in degrees:
 *   0 = pointing down, 90 = pointing right (forward in side view), 180 = up, -90 = left.
 * The solver turns angles into joint positions and then grounds the figure:
 * the lowest visible point rests on the floor (raised by `lift` for jumps), or,
 * for hanging/supported movements, the hands are pinned to `anchorY`.
 */

import type { Mood } from './head';

export const VIEWBOX = 100;
export const GROUND_Y = 92;

/** Real-life proportions: half the height is legs, and hanging wrists reach just past the hip. */
export const SEGMENT = {
  torso: 21,
  neck: 4,
  headR: 6,
  upperArm: 12,
  forearm: 11,
  thigh: 18,
  shin: 17,
  foot: 5,
  shoulderHalf: 6,
  hipHalf: 3.5,
} as const;

export const STROKE = { torso: 7, limb: 5, foot: 4 } as const;

export type View = 'side' | 'front';
export type Limb = [number, number];
/** 'auto' picks a flat hand on the floor or a wall, a relaxed one hanging, an open one reaching. */
export type HandPose = 'auto' | 'open' | 'fist' | 'floor' | 'wall';
/** Default half-turn of a side view: a little chest shows, which reads as depth. */
export const SIDE_TWIST = -12;

export type LimbName = 'armL' | 'armR' | 'legL' | 'legR';
/** Front view: visible share (0 to 1) of an upper arm or thigh that points toward the viewer. */
export type Near = Partial<Record<LimbName, number>>;

export interface Pose {
  /** Horizontal hip position (viewBox units). Whole motions are re-centred. */
  x?: number;
  /** Height of the lowest point above the floor (jumps). */
  lift?: number;
  /** Pin the hands (average of both wrists) to this y instead of grounding. */
  anchorY?: number;
  torso: number;
  head?: number;
  /** How far the head is turned: front view -1 (screen left) to 1 (screen right); side view negative looks at the viewer. */
  look?: number;
  /**
   * Side view: shoulders turned about the spine, degrees. Negative opens the chest to the
   * viewer (near shoulder back), positive brings the near shoulder forward, as in a cross.
   */
  twist?: number;
  /** Same for the hips; by default they follow the shoulders a little. */
  hipTwist?: number;
  /**
   * Spine curve in degrees (bend between the lower and upper back). Positive rounds the back
   * (flexion: the middle of the spine moves toward torso+90°, the back of a right-facing figure),
   * negative arches it (extension). The hip and neck stay where `torso` puts them.
   */
  spine?: number;
  /** [upper arm, forearm]. Side view: L is the far arm. */
  armL: Limb;
  armR: Limb;
  /** [thigh, shin]. Side view: L is the far leg. */
  legL: Limb;
  legR: Limb;
  near?: Near;
  /** Optional foot angles; defaults keep feet flat when standing. */
  footL?: number;
  footR?: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Joints {
  hip: Point;
  /** Middle of the (possibly curved) spine. */
  spine: Point;
  neck: Point;
  head: Point;
  shoulderL: Point;
  shoulderR: Point;
  elbowL: Point;
  elbowR: Point;
  wristL: Point;
  wristR: Point;
  hipL: Point;
  hipR: Point;
  kneeL: Point;
  kneeR: Point;
  ankleL: Point;
  ankleR: Point;
  toeL: Point;
  toeR: Point;
}
export type JointName = keyof Joints;

const rad = (deg: number) => (deg * Math.PI) / 180;
const dir = (deg: number): Point => ({ x: Math.sin(rad(deg)), y: Math.cos(rad(deg)) });
const add = (p: Point, deg: number, len: number): Point => {
  const d = dir(deg);
  return { x: p.x + d.x * len, y: p.y + d.y * len };
};

function defaultFoot(shin: number): number {
  // Standing or kneeling-ish: keep the foot flat and pointing forward. Once the shin tilts
  // past ~45° the foot turns to stay perpendicular to it (toes down in a plank, up when the
  // leg is raised), blending smoothly so it never snaps.
  const normalized = ((shin % 360) + 540) % 360 - 180;
  const k = Math.max(0, Math.min(1, (Math.abs(normalized) - 45) / 30));
  const blend = k * k * (3 - 2 * k);
  return 90 + normalized * blend;
}

/** Joint positions before grounding, with the hip at (x, 0). */
export function solveRaw(pose: Pose, view: View = 'side'): Joints {
  const hip: Point = { x: pose.x ?? 50, y: 0 };
  const neck = add(hip, pose.torso, SEGMENT.torso);
  const head = add(neck, pose.head ?? pose.torso, SEGMENT.neck + SEGMENT.headR);
  const bend = Math.max(-120, Math.min(120, pose.spine ?? 0));
  const spine = add({ x: (hip.x + neck.x) / 2, y: (hip.y + neck.y) / 2 }, pose.torso + 90, (SEGMENT.torso / 2) * Math.tan(rad(bend / 2)));

  let shoulderL = neck;
  let shoulderR = neck;
  let hipL = hip;
  let hipR = hip;
  if (view === 'front') {
    // Unit vector toward screen-right for an upright torso, so L is screen-left.
    const across = pose.torso - 90;
    shoulderL = add(neck, across, -SEGMENT.shoulderHalf);
    shoulderR = add(neck, across, SEGMENT.shoulderHalf);
    hipL = add(hip, across, -SEGMENT.hipHalf);
    hipR = add(hip, across, SEGMENT.hipHalf);
  }

  const elbowL = add(shoulderL, pose.armL[0], SEGMENT.upperArm * (pose.near?.armL ?? 1));
  const elbowR = add(shoulderR, pose.armR[0], SEGMENT.upperArm * (pose.near?.armR ?? 1));
  const wristL = add(elbowL, pose.armL[1], SEGMENT.forearm);
  const wristR = add(elbowR, pose.armR[1], SEGMENT.forearm);
  const kneeL = add(hipL, pose.legL[0], SEGMENT.thigh * (pose.near?.legL ?? 1));
  const kneeR = add(hipR, pose.legR[0], SEGMENT.thigh * (pose.near?.legR ?? 1));
  const ankleL = add(kneeL, pose.legL[1], SEGMENT.shin);
  const ankleR = add(kneeR, pose.legR[1], SEGMENT.shin);
  const footLen = view === 'front' ? SEGMENT.foot * 0.6 : SEGMENT.foot;
  const toeL = add(ankleL, view === 'front' ? -90 : pose.footL ?? defaultFoot(pose.legL[1]), footLen);
  const toeR = add(ankleR, view === 'front' ? 90 : pose.footR ?? defaultFoot(pose.legR[1]), footLen);

  return { hip, spine, neck, head, shoulderL, shoulderR, elbowL, elbowR, wristL, wristR, hipL, hipR, kneeL, kneeR, ankleL, ankleR, toeL, toeR };
}

/** Lowest visible point (largest y), including stroke thickness. */
export function lowestPoint(j: Joints): number {
  const limbR = STROKE.limb / 2;
  const candidates = [
    j.hip.y + STROKE.torso / 2,
    j.spine.y + STROKE.torso / 2,
    j.neck.y + STROKE.torso / 2,
    j.head.y + SEGMENT.headR,
    j.elbowL.y + limbR,
    j.elbowR.y + limbR,
    j.wristL.y + limbR,
    j.wristR.y + limbR,
    j.kneeL.y + limbR,
    j.kneeR.y + limbR,
    j.ankleL.y + limbR,
    j.ankleR.y + limbR,
    j.toeL.y + STROKE.foot / 2,
    j.toeR.y + STROKE.foot / 2,
  ];
  return Math.max(...candidates);
}

function shift(j: Joints, dx: number, dy: number): Joints {
  const out = {} as Joints;
  for (const key of Object.keys(j) as (keyof Joints)[]) out[key] = { x: j[key].x + dx, y: j[key].y + dy };
  return out;
}

/** Solves and grounds a pose. */
export function solvePose(pose: Pose, view: View = 'side', groundY = GROUND_Y): Joints {
  const raw = solveRaw(pose, view);
  if (pose.anchorY !== undefined) {
    const handsY = (raw.wristL.y + raw.wristR.y) / 2;
    return shift(raw, 0, pose.anchorY - handsY);
  }
  return shift(raw, 0, groundY - (pose.lift ?? 0) - lowestPoint(raw));
}

// ---------------------------------------------------------------------------
// Interpolation
// ---------------------------------------------------------------------------

export type Ease = 'inOut' | 'linear' | 'in' | 'out';

export function ease(kind: Ease, k: number): number {
  const t = Math.max(0, Math.min(1, k));
  switch (kind) {
    case 'linear':
      return t;
    case 'in':
      return t * t;
    case 'out':
      return 1 - (1 - t) * (1 - t);
    default:
      return 0.5 - Math.cos(Math.PI * t) / 2;
  }
}

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Angles rotate the short way round (170° → -170° passes through 180°, not 0°). */
export const lerpAngle = (a: number, b: number, k: number) => {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return a + diff * k;
};
const lerpLimb = (a: Limb, b: Limb, k: number): Limb => [lerpAngle(a[0], b[0], k), lerpAngle(a[1], b[1], k)];
const lerpOpt = (a: number | undefined, b: number | undefined, k: number, fallback: number) =>
  a === undefined && b === undefined ? undefined : lerpAngle(a ?? fallback, b ?? fallback, k);

export const lerpNear = (a: Near = {}, b: Near = {}, k: number): Near => {
  const at = (limb: LimbName) => lerp(a[limb] ?? 1, b[limb] ?? 1, k);
  return { armL: at('armL'), armR: at('armR'), legL: at('legL'), legR: at('legR') };
};

export function interpolatePose(a: Pose, b: Pose, k: number): Pose {
  return {
    x: lerp(a.x ?? 50, b.x ?? 50, k),
    lift: lerp(a.lift ?? 0, b.lift ?? 0, k),
    anchorY: a.anchorY === undefined && b.anchorY === undefined ? undefined : lerp(a.anchorY ?? b.anchorY!, b.anchorY ?? a.anchorY!, k),
    torso: lerpAngle(a.torso, b.torso, k),
    head: lerpAngle(a.head ?? a.torso, b.head ?? b.torso, k),
    spine: a.spine === undefined && b.spine === undefined ? undefined : lerp(a.spine ?? 0, b.spine ?? 0, k),
    look: a.look === undefined && b.look === undefined ? undefined : lerp(a.look ?? 0, b.look ?? 0, k),
    twist: a.twist === undefined && b.twist === undefined ? undefined : lerp(a.twist ?? SIDE_TWIST, b.twist ?? SIDE_TWIST, k),
    hipTwist: a.hipTwist === undefined && b.hipTwist === undefined ? undefined : lerp(a.hipTwist ?? (a.twist ?? SIDE_TWIST) * 0.45, b.hipTwist ?? (b.twist ?? SIDE_TWIST) * 0.45, k),
    armL: lerpLimb(a.armL, b.armL, k),
    armR: lerpLimb(a.armR, b.armR, k),
    legL: lerpLimb(a.legL, b.legL, k),
    legR: lerpLimb(a.legR, b.legR, k),
    near: a.near || b.near ? lerpNear(a.near, b.near, k) : undefined,
    footL: lerpOpt(a.footL, b.footL, k, defaultFoot(lerp(a.legL[1], b.legL[1], k))),
    footR: lerpOpt(a.footR, b.footR, k, defaultFoot(lerp(a.legR[1], b.legR[1], k))),
  };
}

// ---------------------------------------------------------------------------
// Motions
// ---------------------------------------------------------------------------

export type Prop =
  /** Side view: seen end-on at `x`. Front view: spans the frame. */
  | { kind: 'bar'; y: number; x?: number }
  | { kind: 'bench'; x: number; width: number; height: number }
  | { kind: 'box'; x: number; width: number; height: number }
  /** `x` is its back edge in a side view (it faces right) and its left edge from the front. */
  | { kind: 'chair'; x: number; width: number; height: number }
  | { kind: 'wall'; x: number }
  | { kind: 'mat' }
  /** `upright` stands it on end between both hands, goblet style. */
  | { kind: 'dumbbell'; hands: 'L' | 'R' | 'both'; upright?: boolean }
  | { kind: 'kettlebell'; hands: 'both' | 'R' }
  | { kind: 'rope' }
  | { kind: 'band'; hands: 'both' }
  /** A band fixed at (x, y), e.g. a door anchor, running to both hands. */
  | { kind: 'anchored-band'; x: number; y: number };

/** Manga effects. Times are cycle positions; places are authored coordinates. */
export type Fx =
  | { kind: 'impact'; at: number; x: number; y: number; size?: number }
  | { kind: 'trail'; on: JointName; from: number; to: number; width?: number }
  /** Under the feet unless `x` says otherwise. */
  | { kind: 'dust'; at: number; x?: number; spread?: number }
  | { kind: 'sweat' };

export interface Keyframe {
  /** Position in the cycle, 0–1. */
  t: number;
  pose: Pose;
  /** Easing into this keyframe from the previous one. */
  ease?: Ease;
}

export interface Motion {
  view: View;
  /** Length of one repetition, ms (of two when `twice` is set). */
  durationMs: number;
  keyframes: Keyframe[];
  props?: Prop[];
  /** The cycle holds a repetition for each side. Grit and effects are timed within one and repeat for the other. */
  twice?: boolean;
  /** Cycle position used for still thumbnails (default 0.5). */
  thumbT?: number;
  /** Close-up for small movements (a head turn): the square of the view box to show. */
  crop?: { x: number; y: number; size: number };
  /** Keep the authored x instead of re-centring the motion. */
  fixedX?: boolean;
  /** Face for the whole motion (default calm). */
  mood?: Mood;
  /** Part of the cycle where the face shows the effort. */
  grit?: [from: number, to: number];
  /** Fixed hand shapes; by default they follow what the hands are doing. */
  hands?: { L?: HandPose; R?: HandPose };
  fx?: Fx[];
}

/** Pose at cycle position t (0–1, wraps). */
export function samplePose(motion: Motion, t: number): Pose {
  const frames = motion.keyframes;
  if (frames.length === 1) return frames[0].pose;
  const k = ((t % 1) + 1) % 1;
  for (let i = 0; i < frames.length - 1; i++) {
    const a = frames[i];
    const b = frames[i + 1];
    if (k >= a.t && k <= b.t) {
      const span = b.t - a.t || 1;
      return interpolatePose(a.pose, b.pose, ease(b.ease ?? 'inOut', (k - a.t) / span));
    }
  }
  // Between the last keyframe and the end of the cycle, blend back to the first.
  const last = frames[frames.length - 1];
  const first = frames[0];
  const span = 1 - last.t + first.t || 1;
  return interpolatePose(last.pose, first.pose, ease(first.ease ?? 'inOut', (k - last.t) / span));
}

function propBounds(motion: Motion): { min: number; max: number } | null {
  let min = Infinity;
  let max = -Infinity;
  for (const p of motion.props ?? []) {
    if (p.kind === 'bench' || p.kind === 'box') {
      min = Math.min(min, p.x);
      max = Math.max(max, p.x + p.width);
    } else if (p.kind === 'wall') {
      min = Math.min(min, p.x);
      max = Math.max(max, p.x);
    }
  }
  return Number.isFinite(min) ? { min, max } : null;
}

/** Horizontal offset that centres the motion (figure + props) in the view box. */
export function centreOffset(motion: Motion): number {
  if (motion.fixedX) return 0;
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i <= 12; i++) {
    const j = solvePose(samplePose(motion, i / 12), motion.view);
    for (const p of Object.values(j)) {
      min = Math.min(min, p.x);
      max = Math.max(max, p.x);
    }
    min = Math.min(min, j.head.x - SEGMENT.headR);
    max = Math.max(max, j.head.x + SEGMENT.headR);
  }
  const props = propBounds(motion);
  if (props) {
    min = Math.min(min, props.min);
    max = Math.max(max, props.max);
  }
  return VIEWBOX / 2 - (min + max) / 2;
}
