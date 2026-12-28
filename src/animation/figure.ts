import {
  angleOf, backEdge, clamp, curve, dirOf, distance, frontEdge, frontOf, mix, mixPt, move, outline, place, polygon, RAD, shadow, smoothstep, tube, turn, unit,
  type Frame, type Pt, type Ring, type Station,
} from './geometry';
import type { HatId } from '../content/hats';
import { buildHat } from './hats';
import { buildHead, type Mood } from './head';
import { GROUND_Y, SEGMENT, SIDE_TWIST, type HandPose, type JointName, type Joints, type View } from './skeleton';

/**
 * Dresses the skeleton as the REMATCH hero: a bald, caped, very calm athlete drawn in an
 * anime cel style (ink contour, flat colour, one hard shadow). Everything is a list of
 * filled or stroked paths in named tones, so the app and the contact sheets draw the same
 * picture and a costume is only a palette.
 */
export type Tone =
  | 'ink'
  | 'skin'
  | 'skinShade'
  | 'white'
  | 'suit'
  | 'suitShade'
  | 'suitLine'
  | 'trim'
  | 'trimShade'
  | 'sole'
  | 'cape'
  | 'capeShade'
  | 'belt'
  | 'buckle'
  | 'gear'
  | 'gearShade'
  | 'gearLight'
  | 'iron'
  | 'ironShade'
  | 'ironLight'
  | 'wood'
  | 'woodShade'
  | 'woodLight'
  | 'mat'
  | 'matShade'
  | 'wall'
  | 'wallShade'
  | 'stage'
  | 'shadow'
  | 'sweat'
  | 'fx'
  | 'fxHot'
  | 'hat'
  | 'hatShade'
  | 'hatTrim'
  | 'hatTrimShade'
  | 'hatLight'
  | 'hatLightShade';

export interface Shape {
  d: string;
  fill?: Tone;
  stroke?: Tone;
  /** Stroke width; a filled shape with an ink stroke is a contour. */
  width?: number;
  opacity?: number;
}

export interface FigureOptions {
  view: View;
  /** Neck-to-crown direction, skeleton degrees. */
  headDeg: number;
  /** Head turn: front view -1 to 1; side view adds to the default three-quarter look. */
  look?: number;
  /** Side view: shoulders turned about the spine, degrees. Negative opens the chest to the viewer. */
  twist?: number;
  /** Same for the hips; follows the shoulders a little by default. */
  hipTwist?: number;
  mood?: Mood;
  blink?: number;
  hands?: { L?: HandPose; R?: HandPose };
  /** What hands and feet can rest on: floor and bench heights, wall positions, or a bar. */
  support?: { floors: number[]; walls: number[]; pinned: boolean };
  /** Thumbnail: fewer lines, bolder contour. */
  small?: boolean;
  hat?: HatId | null;
  /** Where the motion is in its cycle, for a hat with a life of its own. */
  t?: number;
}

/** Contour thickness; half of it shows outside the fill. */
const INK = 1.15;
const INK_SMALL = 1.9;

export const inkWidth = (small: boolean) => (small ? INK_SMALL : INK);

const contour = (d: string, width: number): Shape => ({ d, fill: 'ink', stroke: 'ink', width });

// ---------------------------------------------------------------------------
// Muscle profiles: [position along the bone, front half-width, back half-width]
// ---------------------------------------------------------------------------

const UPPER_ARM: Ring[] = [[0, 2.75, 2.85], [0.16, 3.05, 3.1], [0.36, 2.75, 2.75], [0.6, 2.6, 2.45], [0.85, 2.05, 2], [1, 1.95, 1.95]];
const FOREARM: Ring[] = [[0, 1.95, 1.95], [0.18, 2.35, 2.2], [0.4, 2.15, 2], [0.7, 1.65, 1.6], [1, 1.45, 1.45]];
const CUFF: Ring[] = [[0.36, 2.85, 2.8], [0.5, 2.5, 2.45], [0.75, 2, 1.95], [1, 1.75, 1.75]];
const THIGH: Ring[] = [[0, 3.8, 4.1], [0.15, 4.15, 4.15], [0.38, 4.1, 3.75], [0.62, 3.6, 3.1], [0.86, 2.95, 2.55], [1, 2.85, 2.3]];
const SHIN: Ring[] = [[0, 2.85, 2.3], [0.12, 2.6, 2.65], [0.3, 2.3, 3.2], [0.52, 2.05, 2.85], [0.8, 1.75, 1.9], [1, 1.7, 1.7]];
const BOOT: Ring[] = [[0.4, 2.95, 3.65], [0.52, 2.6, 3.25], [0.68, 2.25, 2.6], [0.86, 2.05, 2.1], [1, 2.1, 2.1]];
const FRONT_THIGH: Ring[] = [[0, 3.5, 3.3], [0.15, 3.85, 3.45], [0.4, 3.75, 3.35], [0.65, 3.2, 3], [0.88, 2.6, 2.6], [1, 2.55, 2.5]];
const FRONT_SHIN: Ring[] = [[0, 2.55, 2.5], [0.14, 2.6, 2.5], [0.32, 2.95, 2.75], [0.56, 2.45, 2.4], [0.82, 1.75, 1.8], [1, 1.65, 1.65]];
const FRONT_BOOT: Ring[] = [[0.4, 3.25, 3.15], [0.52, 2.85, 2.75], [0.68, 2.4, 2.35], [0.86, 2.05, 2.05], [1, 2, 2]];

/** The torso is an egg-shaped column: [t from hip to neck, half-width, depth to the front, depth to the back]. */
type Slab = readonly [t: number, across: number, front: number, back: number];
const TORSO: Slab[] = [
  [-0.09, 4.3, 2.9, 3.3], [0, 5.7, 3.6, 4.3], [0.1, 6, 3.75, 4.2], [0.23, 5.3, 3.45, 3.4], [0.37, 4.95, 3.4, 3], [0.51, 5.3, 3.8, 3.35],
  [0.66, 6.3, 4.55, 3.95], [0.8, 7, 4.8, 4.2], [0.9, 6.3, 4.15, 4], [0.97, 4.4, 3.2, 3.4], [1.04, 2.9, 2.4, 2.6],
];
const BELT: [number, number] = [0.2, 0.295];

// ---------------------------------------------------------------------------
// Joints as drawn
// ---------------------------------------------------------------------------

/** Re-solves the middle joint after the root or end moved, keeping bone lengths and the side it bends to. */
function rebend(root: Pt, end: Pt, was: { root: Pt; mid: Pt; end: Pt }, natural: 1 | -1): Pt {
  const l1 = distance(was.root, was.mid);
  const l2 = distance(was.mid, was.end);
  const d = distance(root, end);
  const stretch = Math.max(1, d / (l1 + l2 - 0.02));
  const a = l1 * stretch;
  const b = l2 * stretch;
  const cross = (was.mid.x - was.root.x) * (was.end.y - was.root.y) - (was.mid.y - was.root.y) * (was.end.x - was.root.x);
  const side = Math.abs(cross) < 1.5 ? natural : Math.sign(cross);
  const cos = clamp((a * a + d * d - b * b) / (2 * a * Math.max(d, 1e-3)), -1, 1);
  const u = unit(root, end);
  const off = a * Math.sqrt(1 - cos * cos) * side;
  return { x: root.x + u.x * a * cos + u.y * off, y: root.y + u.y * a * cos - u.x * off };
}

/** Torso cross-sections along the curved spine, for a body turned by `twist` at each height. */
class Trunk {
  readonly st: Station[];
  private readonly phi: number[];

  constructor(j: Joints, twistAt: (t: number) => number) {
    const c = { x: 2 * j.spine.x - (j.hip.x + j.neck.x) / 2, y: 2 * j.spine.y - (j.hip.y + j.neck.y) / 2 };
    this.phi = TORSO.map(([t]) => twistAt(clamp(t, 0, 1)));
    this.st = TORSO.map(([t, a, front, back], i) => {
      const u = 1 - t;
      const p = { x: u * u * j.hip.x + 2 * u * t * c.x + t * t * j.neck.x, y: u * u * j.hip.y + 2 * u * t * c.y + t * t * j.neck.y };
      const tangent = unit({ x: 0, y: 0 }, { x: u * (c.x - j.hip.x) + t * (j.neck.x - c.x), y: u * (c.y - j.hip.y) + t * (j.neck.y - c.y) });
      // The spine runs upward, so its front is on the other side than a hanging limb's.
      const n = frontOf(tangent);
      const cos = Math.cos(this.phi[i] * RAD);
      const sin = Math.sin(this.phi[i] * RAD);
      return { p, n: { x: -n.x, y: -n.y }, f: Math.hypot(front * cos, a * sin), b: Math.hypot(back * cos, a * sin) };
    });
  }

  private at<T>(t: number, pick: (i: number, k: number) => T): T {
    let i = 0;
    while (i < TORSO.length - 2 && TORSO[i + 1][0] < t) i++;
    return pick(i, (t - TORSO[i][0]) / (TORSO[i + 1][0] - TORSO[i][0]));
  }

  section(t: number): Station {
    return this.at(t, (i, k) => {
      const a = this.st[i];
      const b = this.st[i + 1];
      return { p: mixPt(a.p, b.p, k), n: unit({ x: 0, y: 0 }, { x: mix(a.n.x, b.n.x, k), y: mix(a.n.y, b.n.y, k) }), f: mix(a.f, b.f, k), b: mix(a.b, b.b, k) };
    });
  }

  /**
   * A point on the skin at height `t` and azimuth `deg`: 0 is the breastbone, 90 the near flank,
   * 180 the spine, negative the far side. Points that turned out of sight stop at the contour.
   */
  skin(t: number, deg: number): Pt {
    return this.at(t, (i, k) => {
      const [, a0, f0, b0] = TORSO[i];
      const [, a1, f1, b1] = TORSO[i + 1];
      const phi = mix(this.phi[i], this.phi[i + 1], k) * RAD;
      const a = mix(a0, a1, k);
      const depth = Math.cos(deg * RAD) >= 0 ? mix(f0, f1, k) : mix(b0, b1, k);
      const s = this.section(t);
      const x = depth * Math.cos(deg * RAD) * Math.cos(phi) + a * Math.sin(deg * RAD) * Math.sin(phi);
      const z = -depth * Math.cos(deg * RAD) * Math.sin(phi) + a * Math.sin(deg * RAD) * Math.cos(phi);
      return move(s.p, s.n, z >= 0 ? clamp(x, -s.b, s.f) : x >= 0 ? s.f : -s.b);
    });
  }

  band(from: number, to: number, grow = 0): string {
    const wide = (s: Station): Station => ({ ...s, f: s.f + grow, b: s.b + grow });
    const a = wide(this.section(from));
    const b = wide(this.section(to));
    return polygon([frontEdge(a), frontEdge(b), backEdge(b), backEdge(a)]);
  }
}

// ---------------------------------------------------------------------------
// Hands and feet
// ---------------------------------------------------------------------------

interface Part {
  contour: string;
  /** Fill shapes and lines, in order. */
  shapes: Shape[];
}
type Path2 = [number, number][];

/** One hand drawn in three states with matching points, so fingers curl and open smoothly. */
interface HandKey {
  palm: Path2;
  thumb: Path2;
  lines: Path2[];
}
const HAND: Record<'open' | 'loose' | 'fist', HandKey> = {
  open: {
    palm: [[-0.6, 1.5], [1, 1.75], [2.6, 1.6], [4.2, 1.25], [5.5, 0.6], [5.8, -0.3], [4.8, -1.1], [2.9, -1.7], [1.1, -1.9], [-0.6, -1.5]],
    thumb: [[0.5, 0.8], [1.3, 2], [2.7, 2.85], [3.4, 2.5], [2.9, 1.5], [1.9, 0.5]],
    lines: [[[3.2, 0.62], [4.3, 0.5], [5.3, 0.3]], [[3.3, -0.3], [4.4, -0.35], [5.4, -0.4]]],
  },
  loose: {
    palm: [[-0.6, 1.5], [1, 1.8], [2.5, 1.8], [3.8, 1.55], [4.7, 0.8], [4.75, -0.3], [4, -1.2], [2.7, -1.75], [1.1, -1.85], [-0.6, -1.5]],
    thumb: [[0.5, 0.7], [1.1, 1.7], [2.4, 2.25], [3.5, 1.75], [3.1, 1], [1.9, 0.4]],
    lines: [[[2.9, 0.35], [3.8, 0.4], [4.5, 0.35]], [[2.8, -0.5], [3.7, -0.45], [4.4, -0.45]]],
  },
  fist: {
    palm: [[-0.6, 1.55], [0.9, 2], [2.3, 2.15], [3.5, 1.7], [4.15, 0.7], [4.15, -0.4], [3.6, -1.4], [2.4, -2], [1, -1.95], [-0.6, -1.55]],
    thumb: [[0.5, 0.75], [1, 1.75], [2.1, 2.15], [3.1, 1.5], [2.8, 0.75], [1.8, 0.45]],
    lines: [[[2.7, 0.25], [3.4, 0.3], [4, 0.25]], [[2.6, -0.65], [3.2, -0.6], [3.85, -0.65]]],
  },
};
const mixPath = (a: Path2, b: Path2, k: number): Path2 => a.map(([x, y], i) => [mix(x, b[i][0], k), mix(y, b[i][1], k)]);

const FLOOR_HAND: Path2 = [[-1.8, 0.1], [-2, 1.3], [-1.6, 2.9], [1.5, 3], [2.5, 1.9], [4.5, 1.35], [5.9, 0.85], [6.2, 0.2], [5.4, 0], [2, 0]];

function handPart(pose: HandPose, wrist: Pt, forearm: Pt, normal: Pt, tones: LimbTones, small: boolean, ahead: 1 | -1, facing: boolean): Part {
  const put = (f: Frame, list: Path2) => list.map(([x, y]) => place(f, x, y));
  const shapes: Shape[] = [];
  if (pose === 'floor' || pose === 'wall') {
    const f: Frame =
      pose === 'floor'
        ? { o: { x: wrist.x, y: wrist.y + 2.5 }, u: { x: ahead, y: 0 }, v: { x: 0, y: -1 } }
        : { o: { x: wrist.x + 2.5, y: wrist.y + 1 }, u: { x: 0, y: -1 }, v: { x: -1, y: 0 } };
    const d = curve(put(f, FLOOR_HAND));
    shapes.push({ d, fill: tones.trim }, { d: curve(put(f, [[-1.7, 0.15], [2, 0.1], [5.9, 0.2], [4, 0.62], [1.4, 0.8], [-1.75, 1]])), fill: tones.trimShade });
    if (!small) shapes.push({ d: curve(put(f, [[3.1, 1.05], [4.2, 0.85], [5.3, 0.6]]), false) + curve(put(f, [[0.7, 1.9], [1.9, 1.05], [3, 0.75]]), false), stroke: 'ink', width: 0.36 });
    return { contour: d, shapes };
  }
  const f: Frame = { o: wrist, u: forearm, v: normal };
  // A hanging hand relaxes; a hand that reaches opens.
  const reach = pose === 'fist' ? 0 : pose === 'open' ? 1 : smoothstep(25, 70, Math.abs(turn(0, Math.atan2(forearm.x, forearm.y) / RAD)));
  const from = pose === 'fist' ? HAND.fist : HAND.loose;
  // Seen from the front, a hanging hand shows its thumb over the fingers instead of beside them.
  const roll = facing ? smoothstep(0.55, 0.95, forearm.y) : 0;
  const palm = curve(put(f, mixPath(from.palm, HAND.open.palm, reach)));
  const thumb = curve(put(f, mixPath(from.thumb, HAND.open.thumb, reach).map(([x, y]) => [x, y - 1.75 * roll])));
  shapes.push({ d: palm, fill: tones.trim });
  shapes.push({ d: curve(put(f, [[-0.5, -1.4], [1, -1.78], [2.5, -1.75], [3.7, -1.15], [2.4, -0.9], [0.8, -0.75]])), fill: tones.trimShade });
  if (small) {
    shapes.push({ d: thumb, fill: tones.trim });
  } else {
    shapes.push({ d: from.lines.map((l, i) => curve(put(f, mixPath(l, HAND.open.lines[i], reach)), false)).join(''), stroke: 'ink', width: 0.34 });
    shapes.push({ d: thumb, fill: tones.trim, stroke: 'ink', width: 0.36 });
  }
  return { contour: thumb + palm, shapes };
}

const FOOT: Path2 = [[-1.9, 1.2], [-2.45, -0.4], [-2.3, -2.2], [0.8, -2.3], [4.2, -2.3], [6.8, -2.2], [7.5, -1.2], [6.6, 0.1], [4.6, 0.95], [2.4, 2.1], [0.4, 2.8]];
const SOLE: Path2 = [[-2.45, -1.5], [-2.35, -2.5], [1, -2.5], [4.2, -2.5], [6.9, -2.45], [7.55, -1.5], [6.8, -1.45], [4.2, -1.6], [1, -1.55]];
const FOOT_FRONT: Path2 = [[-1.95, 1.4], [-2.1, -1], [-1.5, -2.35], [1.6, -2.4], [3.7, -2.3], [4.5, -1.3], [3.7, 0], [2.1, 1.5]];
const SOLE_FRONT: Path2 = [[-2.05, -1.5], [-1.5, -2.5], [1.6, -2.5], [3.8, -2.45], [4.5, -1.5], [3.2, -1.6], [0, -1.65]];
const BALL = { x: 4.1, y: -1.6 };

/** Keeps the toes flat on the ground when the heel comes up. */
function bendToes(list: Path2, deg: number): Path2 {
  if (Math.abs(deg) < 1) return list;
  const c = Math.cos(deg * RAD);
  const s = Math.sin(deg * RAD);
  return list.map(([x, y]) => {
    const dx = x - BALL.x;
    const dy = y - BALL.y;
    return dx <= 0.2 ? [x, y] : [BALL.x + dx * c - dy * s, BALL.y + dx * s + dy * c];
  });
}

interface LegJoints {
  hip: Pt;
  knee: Pt;
  ankle: Pt;
  toe: Pt;
}

function footPart(leg: LegJoints, view: View, tones: LimbTones, floors: number[], outer: 1 | -1): Part {
  let f: Frame;
  let foot = FOOT_FRONT;
  let sole = SOLE_FRONT;
  if (view === 'front') {
    const shin = unit(leg.knee, leg.ankle);
    const height = Math.min(...floors.map((h) => Math.abs(h - 2.5 - leg.ankle.y)));
    const standing = smoothstep(0.55, 0.85, shin.y) * smoothstep(5, 1.5, height);
    const up = unit({ x: 0, y: 0 }, { x: mix(-shin.x, 0, standing), y: mix(-shin.y, -1, standing) });
    f = { o: leg.ankle, u: { x: -up.y * outer, y: up.x * outer }, v: up };
  } else {
    const deg = angleOf(leg.ankle, leg.toe);
    f = { o: leg.ankle, u: dirOf(deg), v: dirOf(deg + 90) };
    const resting = floors.some((h) => Math.abs(leg.toe.y + 2 - h) < 1.3);
    const heelUp = turn(deg, 90);
    const bend = resting && heelUp > 0 && heelUp < 130 ? Math.min(heelUp, 62) : 0;
    foot = bendToes(FOOT, bend);
    sole = bendToes(SOLE, bend);
  }
  const d = curve(foot.map(([x, y]) => place(f, x, y)));
  return { contour: d, shapes: [{ d, fill: tones.trim }, { d: curve(sole.map(([x, y]) => place(f, x, y))), fill: 'sole' }] };
}

// ---------------------------------------------------------------------------
// Limbs
// ---------------------------------------------------------------------------

interface LimbTones {
  suit: Tone;
  suitShade: Tone | null;
  trim: Tone;
  trimShade: Tone;
}
const NEAR: LimbTones = { suit: 'suit', suitShade: 'suitShade', trim: 'trim', trimShade: 'trimShade' };
/** Far limbs sit entirely in shadow, which pushes them back without extra lines. */
const FAR: LimbTones = { suit: 'suitShade', suitShade: null, trim: 'trimShade', trimShade: 'trimShade' };

const edge = (st: Station[], side: 'f' | 'b') => curve(st.map(side === 'f' ? frontEdge : backEdge), false);

interface ArmDrawing {
  /** Upper-body contour the arm adds, merged with the torso so the shoulder has no seam. */
  outline: string;
  arm: Shape[];
  hand: Shape[];
}
interface ArmJoints {
  s: Pt;
  e: Pt;
  w: Pt;
}

function drawArm({ s, e, w }: ArmJoints, pose: HandPose, tones: LimbTones, o: { flip: boolean; small: boolean; ink: number; ahead: 1 | -1; seam: boolean; facing: boolean }): ArmDrawing {
  const st = tube([s, e, w], [UPPER_ARM, FOREARM], o.flip);
  const d = outline(st);
  const cuff = tube([e, w], [CUFF], o.flip);
  const cuffD = outline(cuff, { start: 0.22, end: 0.6 });
  const u = unit(e, w);
  const n = frontOf(u);
  const part = handPart(pose, w, u, o.flip ? { x: -n.x, y: -n.y } : n, tones, o.small, o.ahead, o.facing);
  // Over the torso only the sides of the arm are inked, so the deltoid flows into the chest.
  const arm: Shape[] = o.seam ? [contour(d, o.ink)] : [{ d: edge(st.slice(2), 'f') + edge(st.slice(2), 'b'), stroke: 'ink', width: o.ink }];
  arm.push({ d, fill: tones.suit });
  const shade = tones.suitShade && shadow(st);
  if (shade) arm.push({ d: shade, fill: tones.suitShade! });
  const bend = turn(angleOf(s, e), angleOf(e, w));
  if (!o.small && Math.abs(bend) > 70) arm.push({ d: edge(st.slice(2, 5), bend > 0 === !o.flip ? 'f' : 'b'), stroke: 'ink', width: 0.45 });
  const hand: Shape[] = [contour(cuffD + part.contour, o.ink), { d: cuffD, fill: tones.trim }];
  const cuffShade = tones.trim === tones.trimShade ? '' : shadow(cuff);
  if (cuffShade) hand.push({ d: cuffShade, fill: tones.trimShade });
  hand.push(...part.shapes);
  return { outline: d, arm, hand };
}

interface LegDrawing {
  outline: string;
  body: Shape[];
  boot: Shape[];
}

function drawLeg(leg: LegJoints, view: View, tones: LimbTones, o: { flip: boolean; small: boolean; ink: number; floors: number[]; outer: 1 | -1; hipFlex: number }): LegDrawing {
  const side = view === 'side';
  const st = tube([leg.hip, leg.knee, leg.ankle], side ? [THIGH, SHIN] : [FRONT_THIGH, FRONT_SHIN], o.flip);
  const d = outline(st, { start: 0.85 });
  const shaft = tube([leg.knee, leg.ankle], [side ? BOOT : FRONT_BOOT], o.flip);
  const shaftD = outline(shaft, { start: 0.2, end: 0.7 });
  const foot = footPart(leg, view, tones, o.floors, o.outer);
  const body: Shape[] = [{ d, fill: tones.suit }];
  const shade = tones.suitShade && shadow(st);
  if (shade) body.push({ d: shade, fill: tones.suitShade! });
  // Folds: behind a bent knee, and where a raised thigh crosses the belly.
  const line = o.small ? 0.9 : 0.55;
  const bend = turn(angleOf(leg.hip, leg.knee), angleOf(leg.knee, leg.ankle));
  if (Math.abs(bend) > 112) body.push({ d: edge(st.slice(1, 5), bend < 0 === !o.flip ? 'b' : 'f'), stroke: 'ink', width: line });
  if (side && o.hipFlex > 30 && tones.suitShade) body.push({ d: edge(st.slice(0, 4), 'f'), stroke: 'ink', width: line });
  const boot: Shape[] = [contour(shaftD + foot.contour, o.ink), { d: shaftD, fill: tones.trim }, foot.shapes[0]];
  const shaftShade = tones.trim === tones.trimShade ? '' : shadow(shaft);
  if (shaftShade) boot.push({ d: shaftShade, fill: tones.trimShade });
  boot.push(foot.shapes[1]);
  return { outline: d, body, boot };
}

// ---------------------------------------------------------------------------
// The whole figure
// ---------------------------------------------------------------------------

export interface FigureBody {
  /** Limbs on the far side of the body (side view), drawn first; its glove comes after what it holds. */
  far: Shape[];
  farHand: Shape[];
  /** Torso, legs, neck and head. */
  body: Shape[];
  /** Near arm (both arms in a front view), without the gloves. */
  arms: Shape[];
  /** Gloves, drawn after whatever they hold. */
  hands: Shape[];
  /** Soft contact shadow on the floor. */
  shadow: { cx: number; rx: number; opacity: number };
  /** Drawn wrists and the direction of each forearm, for whatever the hands hold. */
  grips: { L: Grip; R: Grip };
  /** Where the hands and feet ended up, for effects that follow them. */
  drawn: Partial<Record<JointName, Pt>>;
}

export interface Grip {
  at: Pt;
  /** Elbow to wrist. */
  along: Pt;
}

function contactShadow(j: Joints): FigureBody['shadow'] {
  // It spans whatever is on the floor. A joint that lifts off counts as further inside the
  // shape, so the edges glide instead of jumping when a hand or foot leaves the ground.
  const pts = [j.hip, j.neck, j.head, j.elbowL, j.elbowR, j.wristL, j.wristR, j.kneeL, j.kneeR, j.ankleL, j.ankleR, j.toeL, j.toeR];
  const contact = pts.map((p) => smoothstep(18, 3, GROUND_Y - p.y));
  const lo = Math.min(...pts.map((p, i) => p.x + (1 - contact[i]) * 34));
  const hi = Math.max(...pts.map((p, i) => p.x - (1 - contact[i]) * 34));
  return { cx: (lo + hi) / 2, rx: 5 + Math.max(0, hi - lo) * 0.51, opacity: Math.max(...contact) };
}

/** The far side of the body sits a little higher and ahead, as if seen from slightly above. */
export const DEPTH = { x: 1.9, y: -1.25 };
const SIDE_YAW = 68;

export function buildFigure(j: Joints, o: FigureOptions): FigureBody {
  const small = !!o.small;
  const ink = inkWidth(small);
  const { floors, walls, pinned } = o.support ?? { floors: [GROUND_Y], walls: [], pinned: false };
  const side = o.view === 'side';
  const torsoDeg = angleOf(j.hip, j.neck);
  const down = dirOf(torsoDeg + 180);
  const twist = side ? (o.twist ?? SIDE_TWIST) : -90;
  const hipTwist = side ? (o.hipTwist ?? twist * 0.45) : -90;
  const trunk = new Trunk(j, (t) => mix(hipTwist, twist, smoothstep(0.1, 0.85, t)));
  const forward = trunk.section(0.95).n;

  /** How firmly a wrist is attached to something that must not move with the drawn shoulder. */
  const planted = (w: Pt) =>
    pinned ? 1 : Math.max(0, ...floors.map((h) => smoothstep(9, 2.5, Math.abs(h - 2.5 - w.y))), ...walls.map((x) => smoothstep(9, 3.5, Math.abs(x - w.x))));

  /**
   * The rig hinges side-view arms at the base of the neck. Draw them from a shoulder socket:
   * lower for a hanging arm, shrugged up for a raised one, and turned with the chest.
   */
  const armFrom = (root: Pt, elbow: Pt, wrist: Pt, lateral: number, natural: 1 | -1, back = 0): ArmJoints => {
    const raised = smoothstep(70, 170, Math.abs(turn(torsoDeg + 180, angleOf(root, elbow))));
    const s = move(move(root, down, mix(side ? 2.6 : 3.5, side ? 0.6 : 0.2, raised)), forward, lateral);
    const free = 1 - planted(wrist);
    const w = { x: wrist.x + (s.x - root.x) * free + DEPTH.x * back, y: wrist.y + (s.y - root.y) * free + DEPTH.y * back };
    const deep = move(s, DEPTH, back * 0.7);
    return { s: deep, e: rebend(deep, w, { root, mid: elbow, end: wrist }, natural), w };
  };
  const gripOf = (a: ArmJoints): Grip => ({ at: a.w, along: unit(a.e, a.w) });
  const pose = (which: 'L' | 'R', a: ArmJoints): HandPose => {
    const asked = o.hands?.[which] ?? 'auto';
    if (asked !== 'auto') return asked;
    if (pinned) return 'fist';
    const back = side && which === 'L' ? Math.cos(twist * RAD) : 0;
    if (walls.some((x) => Math.abs(x + DEPTH.x * back - a.w.x) < 4)) return 'wall';
    const rests = floors.some((h) => Math.abs(a.w.y + 2.5 - h - DEPTH.y * back) < 1.1);
    return rests && Math.abs(turn(angleOf(a.e, a.w), 0)) < 62 ? 'floor' : 'auto';
  };

  const headYaw = side ? SIDE_YAW + (o.look ?? 0) * 60 : (o.look ?? 0) * 78;
  const face = buildHead({ at: j.head, deg: o.headDeg, yaw: headYaw, mood: o.mood ?? 'calm', blink: o.blink, small });
  const hat = o.hat ? buildHat(o.hat, { at: j.head, deg: o.headDeg, yaw: headYaw, t: o.t ?? 0, small, ink }) : null;
  const head: Shape[] = [...(hat?.back ?? []), contour(face.contour, ink), ...face.shapes, ...(hat?.front ?? [])];
  const neckSt = tube([trunk.section(0.97).p, mixPt(j.neck, j.head, 0.62)], [[[0, 2.45, 2.55], [0.5, 2.1, 2.25], [1, 2.2, 2.35]]]);
  const neckD = outline(neckSt, { start: 0.2, end: 0.4 });
  const neck: Shape[] = [contour(neckD, ink), { d: neckD, fill: 'skinShade' }];
  const collar: Shape = { d: collarPath(trunk, side), fill: 'trim', stroke: 'ink', width: small ? 0.8 : 0.5 };
  const torsoD = outline(trunk.st, { start: 0.8, end: 0 });
  const torso: Shape[] = [{ d: torsoD, fill: 'suit' }];
  const torsoShade = shadow(trunk.st);
  if (torsoShade) torso.push({ d: torsoShade, fill: 'suitShade' });
  torso.push(...torsoDetails(trunk, side, small));

  const limb = { small, ink, floors };
  const flexOf = (hip: Pt, knee: Pt) => turn(torsoDeg + 180, angleOf(hip, knee));

  if (side) {
    const h = Math.sin(twist * RAD) * SEGMENT.shoulderHalf;
    const p = Math.sin(hipTwist * RAD) * SEGMENT.hipHalf;
    const hipN = trunk.section(0).n;
    const legFrom = (hip: Pt, knee: Pt, ankle: Pt, toe: Pt, lateral: number, back = 0): LegJoints => {
      const root = move(move(hip, hipN, lateral), DEPTH, back * 0.6);
      const a = move(ankle, DEPTH, back);
      return { hip: root, knee: rebend(root, a, { root: hip, mid: knee, end: ankle }, 1), ankle: a, toe: move(toe, DEPTH, back) };
    };
    const depth = Math.cos(twist * RAD);
    const farA = armFrom(j.neck, j.elbowL, j.wristL, -h, -1, depth);
    const nearA = armFrom(j.neck, j.elbowR, j.wristR, h, -1);
    const farL = legFrom(j.hipL, j.kneeL, j.ankleL, j.toeL, -p, depth);
    const nearL = legFrom(j.hipR, j.kneeR, j.ankleR, j.toeR, p);
    const farArm = drawArm(farA, pose('L', farA), FAR, { flip: false, small, ink, ahead: 1, seam: true, facing: false });
    const nearArm = drawArm(nearA, pose('R', nearA), NEAR, { flip: false, small, ink, ahead: 1, seam: false, facing: false });
    const farLeg = drawLeg(farL, 'side', FAR, { ...limb, floors: floors.map((y) => y + DEPTH.y * depth), flip: false, outer: 1, hipFlex: 0 });
    const nearLeg = drawLeg(nearL, 'side', NEAR, { ...limb, flip: false, outer: 1, hipFlex: flexOf(nearL.hip, nearL.knee) });
    return {
      far: [contour(farLeg.outline, ink), ...farLeg.body, ...farLeg.boot, ...farArm.arm],
      farHand: farArm.hand,
      body: [contour(torsoD + nearLeg.outline + nearArm.outline, ink), ...neck, ...torso, ...nearLeg.body, ...nearLeg.boot, collar, ...head],
      arms: nearArm.arm,
      hands: nearArm.hand,
      shadow: contactShadow(j),
      grips: { L: gripOf(farA), R: gripOf(nearA) },
      drawn: { wristL: farA.w, wristR: nearA.w, elbowL: farA.e, elbowR: nearA.e, kneeL: farL.knee, kneeR: nearL.knee, toeL: farL.toe, toeR: nearL.toe },
    };
  }

  const legL = drawLeg({ hip: j.hipL, knee: j.kneeL, ankle: j.ankleL, toe: j.toeL }, 'front', NEAR, { ...limb, flip: true, outer: -1, hipFlex: 0 });
  const legR = drawLeg({ hip: j.hipR, knee: j.kneeR, ankle: j.ankleR, toe: j.toeR }, 'front', NEAR, { ...limb, flip: false, outer: 1, hipFlex: 0 });
  const aL = armFrom(j.shoulderL, j.elbowL, j.wristL, 0, 1);
  const aR = armFrom(j.shoulderR, j.elbowR, j.wristR, 0, -1);
  const armL = drawArm(aL, pose('L', aL), NEAR, { flip: true, small, ink, ahead: -1, seam: false, facing: true });
  const armR = drawArm(aR, pose('R', aR), NEAR, { flip: false, small, ink, ahead: 1, seam: false, facing: true });
  // When the legs cross, the one with the higher foot is behind.
  const crossed = (j.ankleR.x - j.ankleL.x) * (j.hipR.x - j.hipL.x) < 0;
  const order = crossed && j.ankleR.y < j.ankleL.y ? [legR, legL] : [legL, legR];
  return {
    far: [],
    farHand: [],
    body: [
      contour(torsoD + armL.outline + armR.outline, ink),
      ...order.flatMap((l) => [contour(l.outline, ink), ...l.body, ...l.boot]),
      ...neck,
      ...torso,
      collar,
      ...head,
    ],
    arms: [...armL.arm, ...armR.arm],
    hands: [...armL.hand, ...armR.hand],
    shadow: contactShadow(j),
    grips: { L: gripOf(aL), R: gripOf(aR) },
    drawn: { wristL: aL.w, wristR: aR.w, elbowL: aL.e, elbowR: aR.e },
  };
}

/** A stand-up collar: dips at the throat, higher at the nape. */
function collarPath(trunk: Trunk, side: boolean): string {
  const lo = trunk.section(0.965);
  const hi = trunk.section(1.04);
  const at = (s: Station, u: number, rise: number) => move(move(s.p, s.n, u >= 0 ? s.f * u : s.b * u), { x: -s.n.y, y: s.n.x }, rise);
  if (side) return curve([at(lo, 0.95, 0.5), at(hi, 1.12, -0.1), at(hi, 0.2, -0.4), at(hi, -1.02, -1.1), at(lo, -0.92, -0.5), at(lo, 0, 0.35)], true, 0.8);
  return curve([at(lo, 1, -0.2), at(hi, 1.12, -0.7), at(hi, 0, 0.55), at(hi, -1.12, -0.7), at(lo, -1, -0.2), at(lo, 0, 1.3)], true, 0.8);
}

/** Chest and stomach modelling, belt and buckle, wrapped around the turned torso. */
function torsoDetails(trunk: Trunk, side: boolean, small: boolean): Shape[] {
  const p = (t: number, deg: number) => trunk.skin(t, deg);
  const out: Shape[] = [];
  if (!small) {
    const lines: string[] = [];
    for (const s of side ? [1] : [1, -1]) {
      lines.push(curve([p(0.665, 3 * s), p(0.63, 26 * s), p(0.655, 48 * s), p(0.74, 62 * s)], false));
      lines.push(curve([p(0.505, 8 * s), p(0.495, 20 * s), p(0.5, 32 * s)], false), curve([p(0.405, 8 * s), p(0.395, 20 * s), p(0.4, 32 * s)], false));
      if (side) lines.push(curve([p(0.8, 128), p(0.68, 116), p(0.54, 122)], false));
      else lines.push(curve([p(0.38, 62 * s), p(0.32, 42 * s)], false));
    }
    if (!side) lines.push(curve([p(0.33, 0), p(0.46, 0), p(0.6, 0)], false), curve([p(0.665, 0), p(0.74, 0), p(0.82, 0)], false));
    out.push({ d: lines.join(''), stroke: 'suitLine', width: 0.5 });
  }
  out.push({ d: trunk.band(BELT[0], BELT[1], 0.18), fill: 'belt' });
  const [lo, hi] = [BELT[0] - 0.014, BELT[1] + 0.014];
  out.push({ d: polygon([p(lo, -15), p(hi, -15), p(hi, 15), p(lo, 15)]), fill: 'buckle' });
  return out;
}
