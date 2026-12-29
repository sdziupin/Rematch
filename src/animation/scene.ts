import { capeBody, createCape, drawCape, stepCape, type CapeState } from './cape';
import { buildFigure, inkWidth, type FigureOptions, type Shape, type Tone } from './figure';
import { dust, impact, sweat, trail } from './fx';
import { buildGear } from './gear';
import { HAT_RISE } from './hats';
import type { HatId } from '../content/hats';
import { dirOf, ellipse, move, type Pt } from './geometry';
import type { Mood } from './head';
import { GROUND_Y, SEGMENT, centreOffset, samplePose, solvePose, type JointName, type Joints, type Motion } from './skeleton';

export interface SceneOptions {
  /** Horizontal offset; pass a cached `centreOffset(motion)` when drawing many moments. */
  offset?: number;
  /** The cloth at this moment; settled from scratch when omitted. */
  cape?: CapeState;
  /** Thumbnail detail. */
  small?: boolean;
  hat?: HatId | null;
}

function jointsAt(motion: Motion, t: number, dx: number): Joints {
  const raw = solvePose(samplePose(motion, t), motion.view);
  const out = {} as Joints;
  for (const key of Object.keys(raw) as JointName[]) out[key] = { x: raw[key].x + dx, y: raw[key].y };
  return out;
}

function supportOf(motion: Motion, dx: number): NonNullable<FigureOptions['support']> {
  const floors = [GROUND_Y];
  const walls: number[] = [];
  let pinned = false;
  for (const p of motion.props ?? []) {
    if (p.kind === 'bench' || p.kind === 'box' || p.kind === 'chair') floors.push(GROUND_Y - p.height);
    if (p.kind === 'wall') walls.push(p.x + dx);
    if (p.kind === 'bar') pinned = true;
  }
  return { floors, walls, pinned };
}

const holds = (motion: Motion) => (motion.props ?? []).some((p) => ['dumbbell', 'kettlebell', 'rope', 'band', 'anchored-band', 'bar'].includes(p.kind));

/** Where a moment falls within its own repetition, and which of the two it is. */
const within = (motion: Motion, t: number): { t: number; second: boolean } => (motion.twice ? { t: (t * 2) % 1, second: t % 1 >= 0.5 } : { t, second: false });
const OTHER = (joint: JointName): JointName => (joint.endsWith('L') ? `${joint.slice(0, -1)}R` : joint.endsWith('R') ? `${joint.slice(0, -1)}L` : joint) as JointName;

function moodAt(motion: Motion, at: number): Mood {
  const { t } = within(motion, at);
  if (motion.grit && t >= motion.grit[0] && t <= motion.grit[1]) return 'effort';
  return motion.mood ?? 'calm';
}

/** The cape as it would hang at `t` had the motion been playing for a moment. */
function settledCape(motion: Motion, t: number, dx: number): CapeState {
  const steps = 13;
  const dt = 1 / 26;
  const cycle = motion.durationMs / 1000;
  const start = t - (steps * dt) / cycle;
  const cape = createCape(capeBody(jointsAt(motion, start, dx), motion, dx), motion.view, cycle);
  cape.time = start * cycle;
  for (let i = 1; i <= steps; i++) stepCape(cape, capeBody(jointsAt(motion, start + (i * dt) / cycle, dx), motion, dx), dt);
  return cape;
}

/** Everything on screen for one moment of a motion, back to front. Shared by the app and the contact sheets. */
export function sceneAt(motion: Motion, t: number, o: SceneOptions = {}): Shape[] {
  const dx = o.offset ?? centreOffset(motion);
  const small = !!o.small;
  const pose = samplePose(motion, t);
  const j = jointsAt(motion, t, dx);
  const ink = inkWidth(small);
  const support = supportOf(motion, dx);
  const mood = moodAt(motion, t);
  const fist = holds(motion) ? 'fist' : undefined;
  const fig = buildFigure(j, {
    view: motion.view,
    headDeg: pose.head ?? pose.torso,
    look: pose.look,
    twist: pose.twist,
    hipTwist: pose.hipTwist,
    mood,
    // Slow movements get a blink, so the face never freezes.
    blink: motion.durationMs >= 2400 && t > 0.9 && t < 0.9 + 130 / motion.durationMs ? 1 : 0,
    hands: { L: motion.hands?.L ?? fist, R: motion.hands?.R ?? fist },
    support,
    small,
    hat: o.hat,
    t,
  });
  const cape = o.cape ?? settledCape(motion, t, dx);
  const gear = buildGear({ motion, t, dx, grips: fig.grips, head: j.head, feet: Math.max(j.toeL.y, j.toeR.y) + 2, hipX: j.hip.x, box: frameBox(motion, o.hat), ink, small });

  const out: Shape[] = [];
  if (fig.shadow.opacity > 0.02) out.push({ d: ellipse({ x: fig.shadow.cx, y: GROUND_Y + 0.4 }, fig.shadow.rx, 2.1), fill: 'shadow', opacity: fig.shadow.opacity });
  out.push(...gear.back, ...fig.far, ...gear.left, ...fig.farHand);
  out.push(...drawCape(cape, small, ink));
  out.push(...fig.body, ...fig.arms, ...gear.right, ...fig.hands, ...gear.front);
  if (!small) out.push(...effects(motion, t, dx, j, fig.drawn));
  return joined(out);
}

/** Neighbours painted the same way become one path, so there is less to draw. */
function joined(shapes: Shape[]): Shape[] {
  const out: Shape[] = [];
  for (const s of shapes) {
    const last = out[out.length - 1];
    if (last && !s.opacity && !last.opacity && s.fill === last.fill && s.stroke === last.stroke && s.width === last.width) last.d += s.d;
    else out.push({ ...s });
  }
  return out;
}

/** Kept per motion for the hat being worn; a new hat replaces what was drawn for the old one. */
interface Worn<T> {
  hat: HatId | null;
  value: T;
}
function kept<T>(cache: WeakMap<Motion, Worn<T>>, motion: Motion, hat: HatId | null, make: () => T): T {
  const found = cache.get(motion);
  if (found?.hat === hat) return found.value;
  const value = make();
  cache.set(motion, { hat, value });
  return value;
}

/** The representative still of a motion, kept because lists show the same ones again and again. */
const stills = new WeakMap<Motion, Worn<{ full?: Shape[]; small?: Shape[] }>>();
export function stillOf(motion: Motion, small: boolean, hat: HatId | null = null): Shape[] {
  const both = kept(stills, motion, hat, () => ({}) as { full?: Shape[]; small?: Shape[] });
  return (both[small ? 'small' : 'full'] ??= sceneAt(motion, motion.thumbT ?? 0.5, { small, hat }));
}

/**
 * One repetition as a strip of `count` drawings. The cloth is simulated as the strip is played
 * for the first time; once it has come full circle every drawing is kept, and the loop replays
 * without any further work (a workout keeps the same movement on screen for minutes).
 */
export class Reel {
  readonly count: number;
  private readonly dx: number;
  private readonly dt: number;
  private readonly drawings = new Map<number, Shape[]>();
  private cloth: CapeState | null = null;
  private at = 0;
  private played = 0;

  /** `dx` moves the figure sideways; by default it is centred in its frame. */
  constructor(private readonly motion: Motion, count: number, private readonly small: boolean, dx = centreOffset(motion), private readonly hat: HatId | null = null) {
    this.count = Math.max(2, Math.round(count));
    this.dx = dx;
    this.dt = motion.durationMs / 1000 / this.count;
  }

  frame(index: number): Shape[] {
    const i = ((index % this.count) + this.count) % this.count;
    const kept = this.drawings.get(i);
    if (kept) return kept;
    this.drape(i);
    const shapes = sceneAt(this.motion, i / this.count, { offset: this.dx, cape: this.cloth!, small: this.small, hat: this.hat });
    // The first lap starts from resting cloth; from then on each lap repeats the last.
    if (this.played >= this.count) this.drawings.set(i, shapes);
    return shapes;
  }

  /** Carries the cloth forward to drawing `i`. */
  private drape(i: number) {
    if (!this.cloth) {
      this.cloth = settledCape(this.motion, i / this.count, this.dx);
      this.at = i;
      return;
    }
    // A long gap (another screen was open) needs no catching up beyond the last moments.
    const ahead = (i - this.at + this.count) % this.count;
    const steps = Math.min(ahead, Math.ceil(0.6 / this.dt));
    this.cloth.time = (i - steps) * this.dt;
    for (let k = steps - 1; k >= 0; k--) stepCape(this.cloth, capeBody(jointsAt(this.motion, (i - k) / this.count, this.dx), this.motion, this.dx), this.dt);
    this.at = i;
    this.played += ahead;
  }
}

function effects(motion: Motion, at: number, dx: number, raw: Joints, drawn: Partial<Record<JointName, Pt>>): Shape[] {
  const out: Shape[] = [];
  const { t, second } = within(motion, at);
  const laps = motion.twice ? 2 : 1;
  for (const f of motion.fx ?? []) {
    switch (f.kind) {
      case 'impact':
        out.push(...impact({ x: f.x + dx, y: f.y }, t, f.at, f.size));
        break;
      case 'trail': {
        if (t < f.from || t > f.to) break;
        // Earlier positions come from the skeleton, shifted to where the limb is drawn now.
        const on = second ? OTHER(f.on) : f.on;
        const now = drawn[on] ?? raw[on];
        const shift = { x: now.x - raw[on].x, y: now.y - raw[on].y };
        const span = Math.min((t - f.from) / laps, 110 / motion.durationMs);
        const points = Array.from({ length: 9 }, (_, i) => {
          const p = jointsAt(motion, at - (span * i) / 8, dx)[on];
          return { x: p.x + shift.x, y: p.y + shift.y };
        });
        out.push(...trail(points, f.width));
        break;
      }
      case 'dust':
        out.push(...dust(f.x === undefined ? (raw.ankleL.x + raw.ankleR.x) / 2 : f.x + dx, t, f.at, f.spread));
        break;
      case 'sweat':
        out.push(...sweat(raw.head, t));
        break;
    }
  }
  return out;
}

export interface Box {
  x: number;
  y: number;
  size: number;
  /** The highest thing drawn at any moment, when it is known. */
  top?: number;
}

const boxes = new WeakMap<Motion, Worn<Box>>();
/** Square of the view box that shows the whole motion as large as it goes, floor and hat included. */
export const frameBox = (motion: Motion, hat: HatId | null = null): Box => kept(boxes, motion, hat, () => (motion.crop ? closeUp(motion, motion.crop, hat) : fit(motion, centreOffset(motion), hat)));

/** How far the top of a hat is from the centre of the skull. */
const hatReach = (hat: HatId | null) => SEGMENT.headR + (hat ? HAT_RISE[hat] : 0);
const crownAt = (motion: Motion, t: number, head: Pt, hat: HatId | null): Pt => {
  const pose = samplePose(motion, t);
  return move(head, dirOf(pose.head ?? pose.torso), hatReach(hat));
};

/** A close-up steps back just far enough for the hat. */
function closeUp(motion: Motion, crop: Box, hat: HatId | null): Box {
  if (!hat || !HAT_RISE[hat]) return crop;
  const tops = Array.from({ length: 16 }, (_, i) => crownAt(motion, i / 16, jointsAt(motion, i / 16, centreOffset(motion)).head, hat).y - 1.5);
  const more = Math.max(0, crop.y - Math.min(...tops));
  return { x: crop.x - more / 2, y: crop.y - more, size: crop.size + more };
}

function fit(motion: Motion, dx: number, hat: HatId | null): Box {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  const grow = (x: number, y: number, r: number) => {
    left = Math.min(left, x - r);
    right = Math.max(right, x + r);
    top = Math.min(top, y - r);
  };
  const kettlebell = (motion.props ?? []).some((p) => p.kind === 'kettlebell');
  for (let i = 0; i < 16; i++) {
    const j = jointsAt(motion, i / 16, dx);
    const { torso, twist = 0 } = samplePose(motion, i / 16);
    // Turned shoulders carry a punch further than the skeleton says.
    const reach = 6.5 + 2.5 * Math.abs(Math.sin((twist * Math.PI) / 180));
    for (const w of [j.wristL, j.wristR]) grow(w.x, w.y, kettlebell ? 11 : reach);
    // Room for the cape behind an upright body.
    if (motion.view === 'side') grow(j.hip.x - 9 * Math.max(0, Math.cos((torso * Math.PI) / 180) * -1), j.hip.y, 4);
    for (const a of [j.toeL, j.toeR, j.ankleL, j.ankleR]) grow(a.x, a.y, 3.5);
    grow(j.head.x, j.head.y, SEGMENT.headR + 1.5);
    if (hat && HAT_RISE[hat]) {
      const crown = crownAt(motion, i / 16, j.head, hat);
      grow(crown.x, crown.y, 1.5);
    }
    grow(j.hip.x, j.hip.y, 6);
  }
  for (const p of motion.props ?? []) {
    if (p.kind === 'bench' || p.kind === 'box') {
      grow(p.x + dx, GROUND_Y - p.height, 1);
      grow(p.x + dx + p.width + 3, GROUND_Y - p.height, 1);
    }
    if (p.kind === 'chair') {
      grow(p.x + dx, GROUND_Y - p.height - 21, 1);
      grow(p.x + dx + p.width + 3, GROUND_Y - p.height - 21, 1);
    }
    if (p.kind === 'wall') grow(p.x + dx, 60, 7);
    if (p.kind === 'bar') top = Math.min(top, 2);
    if (p.kind === 'anchored-band') grow(p.x + dx, p.y, 2);
  }
  for (const f of motion.fx ?? []) if (f.kind === 'impact') grow(f.x + dx, f.y, 13.5 * (f.size ?? 1));
  const bottom = GROUND_Y + 5;
  const height = bottom - top + 2;
  const size = Math.max(58, Math.min(110, Math.max(right - left + 5, height)));
  // A low movement (a plank, a stretch) sits nearer the middle instead of along the bottom edge.
  const slack = Math.max(0, size - height) * 0.34;
  return { x: (left + right) / 2 - size / 2, y: bottom - size + slack, size, top };
}

/** Share of the frame that stays empty above the movement: a plank leaves half of it. */
export function airAbove(motion: Motion, hat: HatId | null = null): number {
  const { y, size, top = y } = frameBox(motion, hat);
  return Math.max(0, (top - y) / size);
}

/** The patch of floor under the athlete. */
export const stageOf = (b: Box) => ({ cx: b.x + b.size / 2, cy: GROUND_Y, rx: b.size * 0.46, ry: b.size * 0.036 });

/** Standalone SVG markup for one moment (contact sheets and tests). */
export function sceneToSvg(shapes: Shape[], tones: Record<Tone, string>, o: { size?: number; box?: Box; background?: string } = {}): string {
  const size = o.size ?? 160;
  const b = o.box ?? { x: 0, y: 0, size: 100 };
  const n = (v: number) => v.toFixed(2);
  const body = shapes
    .map(
      (s) =>
        `<path d="${s.d}" fill="${s.fill ? tones[s.fill] : 'none'}"${s.stroke ? ` stroke="${tones[s.stroke]}" stroke-width="${s.width ?? 1}" stroke-linecap="round" stroke-linejoin="round"` : ''}${s.opacity !== undefined ? ` opacity="${n(s.opacity)}"` : ''}/>`,
    )
    .join('');
  const st = stageOf(b);
  const stage = `<ellipse cx="${n(st.cx)}" cy="${st.cy}" rx="${n(st.rx)}" ry="${n(st.ry)}" fill="${tones.stage}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${n(b.x)} ${n(b.y)} ${n(b.size)} ${n(b.size)}">${o.background ? `<rect x="${n(b.x)}" y="${n(b.y)}" width="${n(b.size)}" height="${n(b.size)}" fill="${o.background}"/>` : ''}${stage}${body}</svg>`;
}
