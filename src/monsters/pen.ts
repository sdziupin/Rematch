import { RAD, unit, type Pt } from '../animation/geometry';

/**
 * Drawing kit for the monsters: the same look as the hero (ink contour, flat colour, one hard
 * shadow), but built from whole silhouettes instead of a skeleton. Coordinates live in a
 * 100 × 100 box with the floor at y = 92, and every point passes through `map`, so a monster can
 * be squashed or leaned without bending its line weight.
 */
export type Tone =
  | 'ink'
  | 'body'
  | 'shade'
  | 'light'
  | 'belly'
  | 'bellyShade'
  | 'extra'
  | 'extraShade'
  | 'white'
  | 'whiteShade'
  | 'pupil'
  | 'mouth'
  | 'tongue'
  | 'tooth'
  | 'blush'
  | 'sweat'
  | 'hot'
  | 'shadow'
  | 'fx';

export interface Shape {
  d: string;
  fill?: Tone;
  stroke?: Tone;
  width?: number;
  opacity?: number;
}

/** A point of an outline. A third value of 1 makes it a corner; everything else is smoothed. */
export type Dot = readonly [x: number, y: number, corner?: 0 | 1];

const num = (v: number) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};
const at = (p: Pt) => `${num(p.x)} ${num(p.y)}`;

/** A curve through the points with optional corners. Handles never overshoot uneven spacing. */
export function spline(points: { p: Pt; corner: boolean }[], closed: boolean): string {
  const n = points.length;
  if (n < 2) return '';
  const pick = (i: number) => points[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const out = [`M${at(points[0].p)}`];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = pick(i);
    const b = pick(i + 1);
    const reach = Math.hypot(b.p.x - a.p.x, b.p.y - a.p.y) / 3;
    const ta = a.corner ? unit(a.p, b.p) : unit(pick(i - 1).p, b.p);
    const tb = b.corner ? unit(a.p, b.p) : unit(a.p, pick(i + 2).p);
    out.push(`C${at({ x: a.p.x + ta.x * reach, y: a.p.y + ta.y * reach })} ${at({ x: b.p.x - tb.x * reach, y: b.p.y - tb.y * reach })} ${at(b.p)}`);
  }
  if (closed) out.push('Z');
  return out.join('');
}

/** Points on an ellipse; `f` pushes each one in or out. Starts at the top, goes clockwise. */
export function ring(cx: number, cy: number, rx: number, ry: number, n = 10, f: (i: number, angle: number) => number = () => 1): Dot[] {
  return Array.from({ length: n }, (_, i) => {
    const a = -90 + (i * 360) / n;
    const k = f(i, a);
    return [cx + Math.cos(a * RAD) * rx * k, cy + Math.sin(a * RAD) * ry * k] as Dot;
  });
}

/** A ring with `tips` pointed spikes: fur, stars, burrs. `depth` is how far the valleys sit in. */
export function spiked(cx: number, cy: number, rx: number, ry: number, tips: number, depth: number, wobble = 0): Dot[] {
  return ring(cx, cy, rx, ry, tips * 2, (i) => (i % 2 ? 1 - depth : 1 + wobble * Math.sin(i * 2.7))).map(([x, y], i): Dot => [x, y, i % 2 ? 0 : 1]);
}

/** The outer edge of overlapping circles, seen from (cx, cy): clouds, popcorn, foam. */
export function puffs(cx: number, cy: number, circles: readonly (readonly [number, number, number])[], n = 64): Dot[] {
  const far = Array.from({ length: n }, (_, i) => {
    const a = (-90 + (i * 360) / n) * RAD;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let best = 0;
    let who = -1;
    circles.forEach(([x, y, r], c) => {
      const ox = x - cx;
      const oy = y - cy;
      const along = ox * dx + oy * dy;
      const off = ox * ox + oy * oy - along * along;
      if (off > r * r) return;
      const t = along + Math.sqrt(r * r - off);
      if (t > best) {
        best = t;
        who = c;
      }
    });
    return { x: cx + dx * best, y: cy + dy * best, who };
  });
  // Where one circle hands over to the next there is a crease.
  return far.map((p, i): Dot => [p.x, p.y, p.who !== far[(i + 1) % n].who || p.who !== far[(i + n - 1) % n].who ? 1 : 0]);
}

/** A box with soft corners; long sides bulge a little, like a cushion. */
export function box(x: number, y: number, w: number, h: number, r: number): Dot[] {
  return [[x + r, y], [x + w - r, y], [x + w, y + r], [x + w, y + h - r], [x + w - r, y + h], [x + r, y + h], [x, y + h - r], [x, y + r]];
}

export interface SolidOptions {
  fill?: Tone;
  /** Colour of the side away from the light. Omit for a flat part. */
  shade?: Tone | null;
  /** The lit area is the outline shrunk by `k` toward (x, y), which should sit up and to the right. */
  lit?: readonly [x: number, y: number, k: number];
  /** Contour thickness, relative to the default. */
  ink?: number;
}

export class Pen {
  readonly out: Shape[] = [];
  /** Contour stroke; half of it shows. */
  readonly ink: number;

  constructor(
    private map: (x: number, y: number) => Pt,
    readonly small: boolean,
    ink = small ? 3.4 : 2.1,
  ) {
    this.ink = ink;
  }

  /** Draws a part rotated about a point: a cocked head, a tipped hat. */
  turned(deg: number, cx: number, cy: number, draw: () => void) {
    const outer = this.map;
    const cos = Math.cos(deg * RAD);
    const sin = Math.sin(deg * RAD);
    this.map = (x, y) => outer(cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos);
    draw();
    this.map = outer;
  }

  /** Draws a part scaled about a point. */
  scaled(k: number, cx: number, cy: number, draw: () => void) {
    const outer = this.map;
    this.map = (x, y) => outer(cx + (x - cx) * k, cy + (y - cy) * k);
    draw();
    this.map = outer;
  }

  path(points: readonly Dot[], closed = true): string {
    return spline(
      points.map(([x, y, corner]) => ({ p: this.map(x, y), corner: !!corner })),
      closed,
    );
  }

  /** A part with an ink contour and a hard shadow. */
  solid(points: readonly Dot[], o: SolidOptions = {}) {
    const fill = o.fill ?? 'body';
    const shade = o.shade === undefined ? shadeOf(fill) : o.shade;
    const d = this.path(points);
    this.out.push({ d, fill: 'ink', stroke: 'ink', width: this.ink * (o.ink ?? 1) });
    if (!shade) {
      this.out.push({ d, fill });
      return;
    }
    this.out.push({ d, fill: shade });
    const box = bounds(points);
    const [x, y, k] = o.lit ?? [box.x + box.w * 0.68, box.y + box.h * 0.3, 0.87];
    this.fill(shrink(points, x, y, k), fill);
  }

  /** Flat colour, no contour. */
  fill(points: readonly Dot[], fill: Tone, opacity?: number) {
    this.out.push({ d: this.path(points), fill, ...(opacity !== undefined && { opacity }) });
  }

  line(points: readonly Dot[], width = 1.5, stroke: Tone = 'ink', opacity?: number) {
    this.out.push({ d: this.path(points, false), stroke, width: this.small ? width * 1.35 : width, ...(opacity !== undefined && { opacity }) });
  }

  oval(cx: number, cy: number, rx: number, ry: number, fill: Tone, o: { ink?: boolean; opacity?: number; tilt?: number } = {}) {
    const dots = tilt(ring(cx, cy, rx, ry, 8), cx, cy, o.tilt ?? 0);
    const d = this.path(dots);
    if (o.ink) this.out.push({ d, fill: 'ink', stroke: 'ink', width: this.ink });
    this.out.push({ d, fill, ...(o.opacity !== undefined && { opacity: o.opacity }) });
  }

  /** A rubber-hose limb: a fat line with a contour, a shadow under it and the lit side on top. */
  limb(points: readonly Dot[], width: number, fill: Tone = 'body', shade: Tone | null = shadeOf(fill)) {
    const d = this.path(points, false);
    this.out.push({ d, stroke: 'ink', width: width + this.ink });
    this.out.push({ d, stroke: shade ?? fill, width });
    if (shade && !this.small) {
      const lift = width * 0.16;
      this.out.push({ d: this.path(points.map(([x, y, c]): Dot => [x + lift * 0.6, y - lift, c]), false), stroke: fill, width: width * 0.66 });
    } else if (shade) this.out[this.out.length - 1].stroke = fill;
  }
}

const SHADES: Partial<Record<Tone, Tone>> = { body: 'shade', extra: 'extraShade', belly: 'bellyShade', white: 'whiteShade', light: 'body', tooth: 'whiteShade' };
export const shadeOf = (t: Tone): Tone | null => SHADES[t] ?? null;

export const shrink = (points: readonly Dot[], x: number, y: number, k: number): Dot[] => points.map(([px, py, c]): Dot => [x + (px - x) * k, y + (py - y) * k, c]);
export const shift = (points: readonly Dot[], dx: number, dy: number): Dot[] => points.map(([x, y, c]): Dot => [x + dx, y + dy, c]);
export const flip = (points: readonly Dot[], about = 50): Dot[] => points.map(([x, y, c]): Dot => [2 * about - x, y, c]).reverse();
export function tilt(points: readonly Dot[], cx: number, cy: number, deg: number): Dot[] {
  if (!deg) return [...points];
  const cos = Math.cos(deg * RAD);
  const sin = Math.sin(deg * RAD);
  return points.map(([x, y, c]): Dot => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos, c]);
}

export function bounds(points: readonly Dot[]) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
