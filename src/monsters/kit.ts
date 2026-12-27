import { blush, drawFace, type FaceSpec, type Mood } from './face';
import { box, flip, ring, spiked, tilt, type Dot, type Pen, type Tone } from './pen';

export type ArmPose = 'down' | 'hips' | 'up' | 'flex' | 'out' | 'guard' | 'hug' | 'limp';
export type Hand = 'mitt' | 'claw' | 'fist' | 'none' | 'leaf';

export interface ArmOptions {
  w?: number;
  len?: number;
  tone?: Tone;
  hand?: Hand;
  handTone?: Tone;
  /** Hand size. */
  size?: number;
  /** Keep the pose whatever the mood is. */
  fixed?: boolean;
  /** Draw only one side: 1 right, -1 left. */
  side?: 1 | -1;
}

export interface FaceOptions extends FaceSpec {
  drop?: number;
  bite?: number;
  lid?: Tone;
  gaze?: readonly [number, number];
  cheeks?: boolean;
}

export type Hat = 'captain' | 'hard' | 'straw' | 'cowboy' | 'crown' | 'party' | 'band' | 'night' | 'chef' | 'top';

/** Shoulder at the origin, pointing right. */
const POSES: Record<ArmPose, readonly (readonly [number, number])[]> = {
  down: [[0, 0], [6, 6], [7, 14]],
  hips: [[0, 0], [11, 5], [4, 13]],
  up: [[0, 0], [10, -3], [12, -15]],
  flex: [[0, 0], [13, 2], [11, -11]],
  out: [[0, 0], [8, 4], [16, 0]],
  guard: [[0, 0], [10, 7], [9, -5]],
  hug: [[0, 0], [7, 8], [-5, 7]],
  limp: [[0, 0], [9, 6], [15, 15]],
};

const MOOD_POSE: Partial<Record<Mood, ArmPose>> = { laugh: 'hips', hurt: 'up', worried: 'hug', ko: 'limp', sleep: 'down' };

/** Parts every monster is assembled from. Everything is symmetric about x = 50 unless told otherwise. */
export class Kit {
  /** Where stars, sweat and sleep marks go: centre, top and half-width of the head. */
  crown: readonly [x: number, y: number, w: number] = [50, 20, 22];

  constructor(
    readonly pen: Pen,
    readonly mood: Mood,
    readonly blink: number,
    /** How beaten up it is: 0 fresh, 1 one plaster, 2 two plasters and a bump. */
    readonly damage: 0 | 1 | 2 = 0,
  ) {}

  get small() {
    return this.pen.small;
  }

  get out() {
    return this.mood === 'ko';
  }

  /** True while the monster is winning, or asleep. */
  get calm() {
    return this.mood === 'idle' || this.mood === 'laugh' || this.mood === 'sleep';
  }

  face(x: number, y: number, s: number, o: FaceOptions = {}) {
    const at = { x, y, s, drop: o.drop, bite: o.bite };
    if (o.cheeks) blush(this.pen, at);
    drawFace(this.pen, at, { ...o, mood: this.mood, blink: this.blink });
  }

  /** A face behind sunglasses, which get pushed up as soon as the fight goes wrong. */
  cool(x: number, y: number, s: number, o: FaceOptions = {}) {
    this.face(x, y, s, { ...o, eyes: this.calm ? 'none' : (o.eyes ?? 'two') });
    const up = this.calm ? 0 : -15;
    const p = (dx: number, dy: number, c?: 0 | 1): Dot => [x + dx * s, y + (dy + up) * s, c];
    this.pen.line([p(-20, -4), p(20, -4)], 2.6);
    for (const d of [-1, 1]) {
      const lens = [p(d * 2.6, -5.4, 1), p(d * 19.5, -6.2, 1), p(d * 18, 3), p(d * 11, 7), p(d * 4.4, 3.4)];
      this.pen.solid(d > 0 ? lens : lens.reverse(), { fill: 'pupil', shade: null });
      if (!this.small) this.pen.line([p(d * 11 + 1, -2.6), p(d * 11 - 2.4, 2.4)], 1.7, 'white', 0.75);
    }
  }

  /** Two short legs with shoes. `y` is where they leave the body. */
  legs(dx: number, y: number, o: { w?: number; tone?: Tone; foot?: Tone; size?: number; out?: number; floor?: number } = {}) {
    const floor = o.floor ?? 92;
    const size = o.size ?? 1;
    for (const s of [-1, 1] as const) {
      const x = 50 + s * dx;
      const fx = x + s * (o.out ?? 1.5);
      if (floor - 4 * size > y) this.pen.limb([[x, y], [(x + fx) / 2 + s * 0.6, (y + floor) / 2], [fx, floor - 3 * size]], o.w ?? 5, o.tone ?? 'body');
      this.foot(fx, floor, s, size, o.foot ?? o.tone ?? 'body');
    }
  }

  foot(x: number, y: number, dir: 1 | -1, size = 1, tone: Tone = 'body') {
    const p = (dx: number, dy: number, c?: 0 | 1): Dot => [x + dir * dx * size, y + dy * size, c];
    const points = [p(-4.4, -0.4), p(-4.8, -4.6), p(-0.6, -7), p(5.2, -5.4), p(9.4, -2.2), p(8.4, 0.2), p(2, 0.4)];
    this.pen.solid(dir > 0 ? points : points.reverse(), { fill: tone });
  }

  /** Three-toed bird or lizard feet. */
  claws(dx: number, y: number, o: { w?: number; tone?: Tone; floor?: number; size?: number } = {}) {
    const floor = o.floor ?? 92;
    const k = o.size ?? 1;
    const tone = o.tone ?? 'extra';
    for (const s of [-1, 1] as const) {
      const x = 50 + s * dx;
      this.pen.limb([[x, y], [x + s, (y + floor) / 2], [x + s * 0.6, floor - 2]], o.w ?? 3, tone, null);
      for (const t of [-5.5, 0, 5.5]) this.pen.limb([[x + s * 0.6, floor - 3 * k], [x + s * 0.6 + t * k, floor - 0.6]], (o.w ?? 3) * 0.92, tone, null);
    }
  }

  arms(pose: ArmPose, dx: number, y: number, o: ArmOptions = {}) {
    const use = o.fixed ? pose : (MOOD_POSE[this.mood] ?? pose);
    const len = o.len ?? 1;
    const w = o.w ?? 5;
    const tone = o.tone ?? 'body';
    for (const s of o.side ? [o.side] : ([-1, 1] as const)) {
      const points = POSES[use].map(([ax, ay]): Dot => [50 + s * (dx + ax * len), y + ay * len]);
      this.pen.limb(points, w, tone);
      const [ex, ey] = points[2];
      const [mx, my] = points[1];
      this.hand(ex, ey, Math.atan2(ey - my, ex - mx), s, o.hand ?? 'mitt', (o.size ?? 1) * Math.max(0.8, w / 5), o.handTone ?? tone);
    }
  }

  hand(x: number, y: number, angle: number, side: 1 | -1, kind: Hand, size = 1, tone: Tone = 'body') {
    if (kind === 'none') return;
    const deg = (angle * 180) / Math.PI;
    const put = (points: Dot[]): Dot[] => tilt(points.map(([px, py, c]): Dot => [x + px * size, y + py * size * side, c]), x, y, deg);
    if (kind === 'claw') {
      for (const t of [-1, 0, 1]) this.pen.solid(put([[1, t * 3 - 1.6, 1], [6.8 - Math.abs(t), t * 4.4, 1], [1, t * 3 + 1.6, 1]]), { fill: 'tooth', shade: null, ink: 0.8 });
      this.pen.solid(put(ring(0.6, 0, 3.7, 4.3, 8)), { fill: tone });
      return;
    }
    if (kind === 'leaf') {
      this.pen.solid(put([[-2, 0, 1], [3, -4.6], [11, 0, 1], [3, 4.6]]), { fill: tone });
      return;
    }
    const r = kind === 'fist' ? 5.2 : 4.1;
    this.pen.solid(put([[-r * 0.6, -r * 0.8], [r * 0.5, -r], [r * 1.25, 0], [r * 0.5, r], [-r * 0.6, r * 0.8]]), { fill: tone });
    if (!this.small && kind === 'fist') this.pen.line(put([[r * 0.95, -r * 0.45], [r * 0.2, -r * 0.35]]), 1.1);
  }

  /** A curved cone. `bend` pushes its middle to the left of the direction it points. */
  horn(x: number, y: number, dx: number, dy: number, w: number, bend = 0, tone: Tone = 'extra') {
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const bx = x + dx * 0.5 + nx * bend;
    const by = y + dy * 0.5 + ny * bend;
    const h = w / 2;
    this.pen.solid([[x + nx * h, y + ny * h, 1], [bx + nx * h * 0.72, by + ny * h * 0.72], [x + dx, y + dy, 1], [bx - nx * h * 0.72, by - ny * h * 0.72], [x - nx * h, y - ny * h, 1]], { fill: tone });
  }

  horns(dx: number, y: number, hx: number, hy: number, w: number, bend = 0, tone: Tone = 'extra') {
    this.horn(50 + dx, y, hx, hy, w, bend, tone);
    this.horn(50 - dx, y, -hx, hy, w, -bend, tone);
  }

  /** Both sides of the same outline, drawn for the right. */
  pair(points: readonly Dot[], draw: (points: Dot[], side: 1 | -1) => void) {
    draw([...points], 1);
    draw(flip(points), -1);
  }

  batWings(dx: number, y: number, size: number, tone: Tone = 'extra') {
    const p = (x: number, yy: number, c?: 0 | 1): Dot => [50 + dx + x * size, y + yy * size, c];
    this.pair([p(0, 2), p(7, -9), p(15, -17, 1), p(23, -11), p(27, 1, 1), p(21, -1), p(18, 6, 1), p(12.5, 3), p(9, 10, 1), p(4, 7), p(0, 9)], (w) => this.pen.solid(w, { fill: tone }));
    if (!this.small) this.pair([p(1, 3), p(8, -5), p(15, -14)], (w) => this.pen.line(w, 1, 'ink', 0.55));
  }

  wings(dx: number, y: number, size: number, tone: Tone = 'white') {
    const p = (x: number, yy: number, c?: 0 | 1): Dot => [50 + dx + x * size, y + yy * size, c];
    this.pair([p(0, 0), p(6, -10), p(15, -15), p(24, -13), p(22, -6, 1), p(20, -1), p(17, 1, 1), p(15, 6), p(10.5, 6, 1), p(7, 9), p(1, 8)], (w) => this.pen.solid(w, { fill: tone }));
  }

  spots(list: readonly (readonly [x: number, y: number, r: number])[], tone: Tone = 'shade') {
    for (const [x, y, r] of list) this.pen.fill(ring(x, y, r, r * 0.86, 7), tone);
  }

  crack(points: readonly (readonly [number, number])[], w = 1.5, tone: Tone = 'ink') {
    this.pen.line(points.map(([x, y]): Dot => [x, y, 1]), w, tone);
  }

  bolt(x: number, y: number, s: number, tone: Tone = 'hot', deg = 0) {
    const points: Dot[] = [[2, -10, 1], [-5.4, 1.4, 1], [-0.6, 1.4, 1], [-3, 10, 1], [5.6, -2.6, 1], [0.8, -2.6, 1], [4.6, -10, 1]];
    this.pen.solid(tilt(points.map(([px, py, c]): Dot => [x + px * s, y + py * s, c]), x, y, deg), { fill: tone, shade: null, ink: 0.9 });
  }

  star(x: number, y: number, r: number, tone: Tone = 'hot', deg = 0) {
    this.pen.solid(tilt(spiked(x, y, r, r, 5, 0.5), x, y, deg), { fill: tone, shade: null, ink: 0.85 });
  }

  drop(x: number, y: number, s: number, tone: Tone = 'sweat') {
    this.pen.solid([[x, y - 6 * s, 1], [x + 3 * s, y], [x, y + 3.4 * s], [x - 3 * s, y]], { fill: tone, shade: null, ink: 0.8 });
  }

  /** Flames licking up from a base line. */
  fire(x: number, y: number, w: number, h: number, tone: Tone = 'extra', core: Tone = 'hot') {
    const p = (px: number, py: number, c?: 0 | 1): Dot => [x + px * w, y - py * h, c];
    this.pen.solid([p(-0.5, 0), p(-0.56, 0.3), p(-0.36, 0.72, 1), p(-0.24, 0.44), p(-0.06, 0.62), p(0.06, 1, 1), p(0.24, 0.62), p(0.27, 0.42), p(0.42, 0.66, 1), p(0.55, 0.28), p(0.5, 0)], { fill: tone });
    this.pen.fill([p(-0.3, 0), p(-0.32, 0.22), p(-0.14, 0.3), p(0.04, 0.6, 1), p(0.18, 0.28), p(0.32, 0.2), p(0.3, 0)], core);
  }

  /** Sits on the head at (x, y); slips when its owner is knocked out. */
  hat(kind: Hat, x: number, y: number, s = 1, tone: Tone = 'extra') {
    const draw = () => {
      const p = (dx: number, dy: number, c?: 0 | 1): Dot => [x + dx * s, y + dy * s, c];
      switch (kind) {
        case 'captain':
          this.pen.solid([p(-13, -3), p(-18, -12), p(-9, -18), p(9, -18), p(18, -12), p(13, -3)], { fill: 'white' });
          this.pen.solid([p(-14, 1, 1), p(-14, -6, 1), p(0, -7.5), p(14, -6, 1), p(14, 1, 1), p(0, 0)], { fill: 'pupil', shade: null });
          this.pen.solid([p(-14, 0.5, 1), p(0, -0.6), p(14, 0.5, 1), p(8, 5), p(-8, 5)], { fill: 'pupil', shade: null, ink: 0.8 });
          this.star(x, y - 9 * s, 4.4 * s);
          break;
        case 'hard':
          this.pen.solid([p(-17, 0, 1), p(-16, -10), p(-6, -17), p(6, -17), p(16, -10), p(17, 0, 1)], { fill: tone });
          this.pen.solid([p(-3.6, -1, 1), p(-3.6, -17.6), p(3.6, -17.6), p(3.6, -1, 1)], { fill: tone, ink: 0.7 });
          this.pen.solid([p(-21, 1), p(-17, -2.6), p(17, -2.6), p(21, 1), p(17, 3), p(-17, 3)], { fill: tone });
          break;
        case 'straw':
          this.pen.solid([p(-29, 2, 1), p(-12, -9), p(0, -18, 1), p(12, -9), p(29, 2, 1), p(0, 6)], { fill: tone });
          if (!this.small) for (const d of [-14, -5, 5, 14]) this.pen.line([p(d * 0.2, -14), p(d, 2.6)], 0.9, 'ink', 0.5);
          break;
        case 'cowboy':
          this.pen.solid([p(-12, 0, 1), p(-12, -11), p(-6, -17), p(0, -13.5), p(6, -17), p(12, -11), p(12, 0, 1)], { fill: tone });
          this.pen.solid([p(-29, -7, 1), p(-17, -2), p(0, -1), p(17, -2), p(29, -7, 1), p(20, 4), p(0, 5.4), p(-20, 4)], { fill: tone });
          this.pen.line([p(-12, -3.6), p(0, -2.4), p(12, -3.6)], 2.2);
          break;
        case 'crown':
          this.pen.solid([p(-13, 0, 1), p(-16, -13, 1), p(-7.4, -6.6, 1), p(0, -17, 1), p(7.4, -6.6, 1), p(16, -13, 1), p(13, 0, 1), p(0, 2)], { fill: 'hot', shade: null });
          break;
        case 'party':
          this.pen.solid([p(-11, 1, 1), p(0, -25, 1), p(11, 1, 1), p(0, 4)], { fill: tone });
          this.pen.line([p(-7.4, -6), p(0, -3.4), p(7.4, -6)], 2.4, 'hot');
          this.pen.line([p(-4, -14), p(0, -12.6), p(4, -14)], 2.2, 'hot');
          this.pen.solid(ring(x, y - 25 * s, 4 * s, 4 * s, 8), { fill: 'white' });
          break;
        case 'band':
          this.pen.solid([p(16, -2, 1), p(30, -9, 1), p(27, -2), p(32, 5, 1), p(17, 3, 1)], { fill: tone });
          this.pen.solid([p(-19, -3.6), p(0, -5), p(19, -3.6), p(20, 2.4), p(0, 1.6), p(-20, 2.4)], { fill: tone });
          break;
        case 'night':
          this.pen.solid([p(-15, 1, 1), p(-10, -13), p(4, -20), p(18, -15), p(25, 0, 1), p(16, -7), p(14, 1, 1), p(0, 3)], { fill: tone });
          this.pen.solid([p(-17, 2), p(0, -1.6), p(16, 2), p(15, 6), p(0, 3.4), p(-16, 6)], { fill: 'white' });
          this.pen.solid(ring(x + 25 * s, y + 2 * s, 4.4 * s, 4.4 * s, 8), { fill: 'white' });
          break;
        case 'chef':
          this.pen.solid([p(-11, 1, 1), p(-12, -8, 1), p(-19, -14), p(-13, -23), p(-3, -23), p(4, -27), p(13, -22), p(19, -14), p(12, -8, 1), p(11, 1, 1), p(0, 3)], { fill: 'white' });
          break;
        case 'top':
          this.pen.solid([p(-11, 0, 1), p(-12, -20, 1), p(0, -22), p(12, -20, 1), p(11, 0, 1)], { fill: 'pupil', shade: null });
          this.pen.line([p(-10.6, -5), p(0, -4), p(10.6, -5)], 3, 'extra');
          this.pen.solid([p(-19, -1), p(0, -2), p(19, -1), p(17, 3), p(0, 3), p(-17, 3)], { fill: 'pupil', shade: null });
          break;
      }
    };
    if (this.out) this.pen.turned(16, x, y, () => draw());
    else draw();
  }

  bow(x: number, y: number, s = 1, tone: Tone = 'extra') {
    for (const d of [-1, 1]) {
      const wing: Dot[] = [[x + d * 1.6 * s, y - 1.6 * s, 1], [x + d * 11 * s, y - 6 * s, 1], [x + d * 11.6 * s, y + 5.4 * s, 1], [x + d * 1.6 * s, y + 1.6 * s, 1]];
      this.pen.solid(d > 0 ? wing : wing.reverse(), { fill: tone });
    }
    this.pen.solid(ring(x, y, 3 * s, 3.2 * s, 8), { fill: tone });
  }

  private plaster(x: number, y: number, deg: number, s = 1) {
    this.pen.turned(deg, x, y, () => {
      this.pen.solid(box(x - 7 * s, y - 2.7 * s, 14 * s, 5.4 * s, 2 * s), { fill: 'tooth', shade: null, ink: 0.7 });
      if (!this.small) for (const d of [-1, 1]) this.pen.line([[x + d * 2.4 * s, y - 2.2 * s], [x + d * 2.4 * s, y + 2.2 * s]], 0.9, 'ink', 0.5);
    });
  }

  /** What the mood and the beating so far add around the head. */
  mark() {
    const [x, , w] = this.crown;
    if (this.damage > 0) this.plaster(x + w * 0.44, this.crown[1] + 13, 32);
    if (this.damage > 1) this.plaster(x - w * 0.52, this.crown[1] + 17, -38, 0.9);
    const y = Math.max(this.mood === 'ko' ? 4 : 15, this.crown[1]);
    if (this.mood === 'ko') {
      for (const [dx, dy, r] of [[-w * 0.95, 0, 4.6], [0, -5.5, 5.4], [w * 0.95, 0.5, 4.6]] as const) this.star(x + dx, y + dy, r, 'hot', dx * 0.8);
    } else if (this.mood === 'worried') {
      this.drop(x + w * 0.96, y + 9, 1.05);
      if (!this.small) this.drop(x - w * 1.08, y + 15, 0.75);
    } else if (this.mood === 'sleep') {
      const zed = (zx: number, zy: number, s: number) => this.pen.line([[zx, zy, 1], [zx + 5 * s, zy, 1], [zx, zy + 5.4 * s, 1], [zx + 5 * s, zy + 5.4 * s, 1]], 1.5 * Math.min(1.1, s + 0.2), 'fx');
      zed(x + w * 0.7, y - 5, 1);
      zed(x + w * 1.15, y - 13, 0.72);
    } else if (this.mood === 'hurt') {
      for (const [dx, dy] of [[-1.15, 2], [-0.8, -8], [0.8, -8], [1.15, 2]] as const) this.pen.line([[x + dx * w, y + dy], [x + dx * w * 1.24, y + dy * 1.35 - 2.5]], 2, 'fx');
    }
  }
}
