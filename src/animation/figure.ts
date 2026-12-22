import { GROUND_Y, SEGMENT, type Joints, type Point, type View } from './skeleton';

/**
 * Turns solved joints into the body that gets drawn: tapered limbs, a torso that follows
 * the spine, a neck, hands, shoes and a face mark that shows where the head points.
 * Each depth layer is a single path, so overlapping parts never show seams and a frame
 * costs a handful of nodes instead of one per bone.
 */
export interface FigureBody {
  /** Limbs on the far side of the body (side view only), drawn first and dimmer. */
  far: string;
  /** Torso, neck, head and legs. */
  body: string;
  /** Arms on the near side, drawn last with a thin gap so they read over the torso. */
  near: string;
  /** Eyes, only for motions that turn the head (`look`). */
  eyes: { cx: number; cy: number }[];
  /** Soft contact shadow on the floor. */
  shadow: { cx: number; rx: number; opacity: number };
}

const n2 = (v: number) => (Math.round(v * 100) / 100).toString();
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** A closed outline around a line of points, with a radius at each point and round ends. */
export function ribbon(points: Point[], radii: number[]): string {
  const left: Point[] = [];
  const right: Point[] = [];
  let nx = 0;
  let ny = 1;
  points.forEach((p, i) => {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-6) {
      nx = -dy / len;
      ny = dx / len;
    }
    left.push({ x: p.x + nx * radii[i], y: p.y + ny * radii[i] });
    right.push({ x: p.x - nx * radii[i], y: p.y - ny * radii[i] });
  });
  const at = (p: Point) => `${n2(p.x)} ${n2(p.y)}`;
  const last = points.length - 1;
  const cap = (r: number, to: Point) => `A ${n2(r)} ${n2(r)} 0 0 0 ${at(to)}`;
  return [
    `M ${at(left[0])}`,
    ...left.slice(1).map((p) => `L ${at(p)}`),
    cap(radii[last], right[last]),
    ...right.slice(0, last).reverse().map((p) => `L ${at(p)}`),
    cap(radii[0], left[0]),
    'Z',
  ].join(' ');
}

const disc = (p: Point, r: number) => ribbon([p, { x: p.x + 0.01, y: p.y }], [r, r]);

/** Radii along the spine, hip to neck: hips, waist, chest. */
const TORSO_SIDE = [3.5, 3.4, 3.2, 3.1, 3.2, 3.5, 3.7, 3.7, 3.4];
const TORSO_FRONT = [4.6, 4.7, 4.6, 4.5, 4.7, 5.2, 5.8, 6.2, 5.2];

function spineCurve(j: Joints, steps: number): Point[] {
  // Quadratic through hip, mid-spine and neck.
  const c = { x: 2 * j.spine.x - (j.hip.x + j.neck.x) / 2, y: 2 * j.spine.y - (j.hip.y + j.neck.y) / 2 };
  return Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    const u = 1 - t;
    return { x: u * u * j.hip.x + 2 * u * t * c.x + t * t * j.neck.x, y: u * u * j.hip.y + 2 * u * t * c.y + t * t * j.neck.y };
  });
}

const arm = (s: Point, e: Point, w: Point) => [ribbon([s, e], [2.7, 2.2]), ribbon([e, w], [2.2, 1.7]), disc(w, 2.2)].join(' ');
const leg = (h: Point, k: Point, a: Point, t: Point) => [ribbon([h, k], [3.4, 2.6]), ribbon([k, a], [2.6, 2]), ribbon([a, t], [2.5, 1.9])].join(' ');

function contactShadow(j: Joints): FigureBody['shadow'] {
  // Joints count more the closer they are to the floor, so the shadow glides with the weight.
  let sum = 0;
  let mean = 0;
  let near = 0;
  const pts = [j.hip, j.neck, j.head, j.elbowL, j.elbowR, j.wristL, j.wristR, j.kneeL, j.kneeR, j.ankleL, j.ankleR, j.toeL, j.toeR];
  const weights = pts.map((p) => Math.max(0, 1 - (GROUND_Y - p.y) / 20) ** 2);
  pts.forEach((p, i) => {
    sum += weights[i];
    mean += weights[i] * p.x;
    near = Math.max(near, weights[i]);
  });
  if (sum < 1e-4) return { cx: j.hip.x, rx: 0, opacity: 0 };
  mean /= sum;
  const spread = Math.sqrt(pts.reduce((acc, p, i) => acc + weights[i] * (p.x - mean) ** 2, 0) / sum);
  // Never wider than the floor line (6 to 94).
  const rx = Math.max(0, Math.min(6 + spread * 1.25, mean - 6, 94 - mean));
  return { cx: mean, rx, opacity: Math.min(1, near * 1.2) };
}

/** `headDeg` is the neck-to-head direction; `look` turns the head in a front view (-1 to 1). */
export function buildFigure(j: Joints, view: View, headDeg: number, look?: number): FigureBody {
  const r = SEGMENT.headR;
  const headParts = [ribbon([j.neck, j.head], [2.5, 2.3]), disc(j.head, r)];
  const eyes: FigureBody['eyes'] = [];
  const nose = (deg: number, reach: number, size: number) => {
    const a = (deg * Math.PI) / 180;
    return disc({ x: j.head.x + Math.sin(a) * reach, y: j.head.y + Math.cos(a) * reach }, size);
  };
  if (view === 'side') {
    headParts.push(nose(headDeg - 84, r - 0.1, 1.35));
  } else if (look !== undefined) {
    const turn = Math.max(-1, Math.min(1, look));
    if (Math.abs(turn) > 0.02) headParts.push(nose(turn > 0 ? headDeg - 84 : headDeg + 84, mix(r - 1.6, r, Math.abs(turn)), 1.35));
    // Eyes slide with the turn, along the line of the ears so they tilt with the head too.
    const a = ((headDeg - 90) * Math.PI) / 180;
    const ear = { x: Math.sin(a), y: Math.cos(a) };
    const up = { x: ear.y, y: -ear.x };
    for (const side of [-1, 1]) {
      const along = side * 2.1 * (1 - 0.35 * Math.abs(turn)) + turn * 3.2;
      if (Math.abs(along) > r - 1) continue;
      eyes.push({ cx: j.head.x + ear.x * along + up.x * 0.7, cy: j.head.y + ear.y * along + up.y * 0.7 });
    }
  }

  const curve = spineCurve(j, 9);
  const legR = leg(j.hipR, j.kneeR, j.ankleR, j.toeR);
  const legL = leg(j.hipL, j.kneeL, j.ankleL, j.toeL);
  const armL = arm(j.shoulderL, j.elbowL, j.wristL);
  const armR = arm(j.shoulderR, j.elbowR, j.wristR);
  if (view === 'side') {
    return {
      far: `${legL} ${armL}`,
      body: [ribbon(curve, TORSO_SIDE), legR, ...headParts].join(' '),
      near: armR,
      eyes,
      shadow: contactShadow(j),
    };
  }
  return {
    far: '',
    body: [ribbon(curve, TORSO_FRONT), ribbon([j.shoulderL, j.shoulderR], [2.7, 2.7]), ribbon([j.hipL, j.hipR], [3.4, 3.4]), legL, legR, ...headParts].join(' '),
    near: `${armL} ${armR}`,
    eyes,
    shadow: contactShadow(j),
  };
}
