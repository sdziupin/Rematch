import { RAD, type Pt } from '../animation/geometry';
import { mixHex } from '../theme/colors';
import type { Mood } from './face';
import { Kit } from './kit';
import { Pen, type Dot, type Shape, type Tone } from './pen';

export type { Mood } from './face';
export type { Shape, Tone } from './pen';

export type Drawing = (k: Kit) => void;

export interface MonsterColors {
  body: string;
  /** Horns, props, clothes. */
  extra?: string;
  belly?: string;
}

export const FLOOR = 92;

/** Where a point lands when the monster is knocked flat. */
const FLATTENED = (x: number, y: number): Pt => {
  const up = FLOOR - y;
  const lean = 7 * RAD;
  const wide = 50 + (x - 50) * 1.1 - up * Math.sin(lean) * 0.9;
  return { x: wide, y: FLOOR - up * 0.7 + (x - 50) * 0.02 };
};
const STANDING = (x: number, y: number): Pt => ({ x, y });

export interface DrawOptions {
  mood?: Mood;
  /** 1 closes the eyes. */
  blink?: number;
  /** Fewer details and a bolder contour, for list sizes. */
  small?: boolean;
  /** Plasters collected so far. */
  damage?: 0 | 1 | 2;
}

/** Limbs are thick lines, so their points alone understate how far they reach. */
class Probe extends Pen {
  override limb(points: readonly Dot[], width: number, ...rest: [fill?: Tone, shade?: Tone | null]) {
    const r = width / 2;
    this.path(points.flatMap(([x, y]): Dot[] => [[x - r, y - r], [x + r, y + r]]));
    super.limb(points, width, ...rest);
  }
}

interface Fit {
  at: (x: number, y: number) => Pt;
  /** The highest point of the pose, once fitted. */
  top: number;
}
const fits = new WeakMap<Drawing, Partial<Record<Mood, Fit>>>();

/** Room kept free around the usual pose, and how far a waving or a fallen monster may reach past the box. */
const MARGIN = 1.6;
const REACH = 3.4;

/** How far a pose spreads when it is drawn through `at`. */
function spread(drawing: Drawing, mood: Mood, at: Fit['at']) {
  const s = { left: 50, right: 50, top: FLOOR };
  const probe = new Probe((x, y) => {
    const p = at(x, y);
    s.left = Math.min(s.left, p.x);
    s.right = Math.max(s.right, p.x);
    s.top = Math.min(s.top, p.y);
    return p;
  }, true);
  drawing(new Kit(probe, mood, 0));
  return s;
}

/** Scales a spread about the floor until it fits between `min` and 100 - `min`; centred, unless one side would still stick out. */
function squeeze({ left, right, top }: ReturnType<typeof spread>, min: number, at: Fit['at'], tall = Infinity) {
  const k = Math.min(1, (100 - 2 * min) / (right - left), tall / (FLOOR - top));
  const slide = Math.max(min - (50 + (left - 50) * k), Math.min(0, 100 - min - (50 + (right - 50) * k)));
  if (k === 1 && slide === 0) return at;
  return (x: number, y: number): Pt => {
    const p = at(x, y);
    return { x: 50 + (p.x - 50) * k + slide, y: FLOOR + (p.y - FLOOR) * k };
  };
}

/**
 * Wide monsters (umbrellas, wings, chopsticks) are scaled down until their usual pose fits the box.
 * Every other pose keeps that size, unless a raised claw or a knockout would leave the picture.
 */
function fitOf(drawing: Drawing, mood: Mood = 'idle'): Fit {
  const known = fits.get(drawing) ?? {};
  fits.set(drawing, known);
  if (known[mood]) return known[mood];
  if (mood === 'idle') {
    const usual = spread(drawing, mood, STANDING);
    const at = squeeze(usual, MARGIN, STANDING, FLOOR - MARGIN);
    return (known.idle = { at, top: at(50, usual.top).y });
  }
  const idle = fitOf(drawing);
  const pose: Fit['at'] =
    mood === 'ko'
      ? (x, y) => {
          const p = idle.at(x, y);
          return FLATTENED(p.x, p.y);
        }
      : idle.at;
  const at = squeeze(spread(drawing, mood, pose), -REACH, pose);
  return (known[mood] = { at, top: mood === 'ko' ? FLATTENED(50, idle.top).y : idle.top });
}

/** Where the top of its head is (0 is the top of the box), so a speech bubble can sit right above it. */
export function crownOf(drawing: Drawing, mood: Mood = 'idle'): number {
  // Stars circle above a monster that is out.
  return mood === 'ko' ? fitOf(drawing, mood).top - 13 : fitOf(drawing).top;
}

export function drawMonster(drawing: Drawing, o: DrawOptions = {}): Shape[] {
  const mood = o.mood ?? 'idle';
  const pen = new Pen(fitOf(drawing, mood).at, !!o.small);
  const kit = new Kit(pen, mood, o.blink ?? 0, o.damage ?? 0);
  pen.out.push({ d: `M16 93.4a34 3.4 0 1 0 68 0a34 3.4 0 1 0 -68 0Z`, fill: 'shadow' });
  drawing(kit);
  kit.mark();
  return pen.out;
}

type Box = readonly [left: number, top: number, right: number, bottom: number];

/** The box around a path's points and handles, with its stroke: never smaller than what is painted. */
function boxOf(s: Shape): Box {
  const n = (s.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const r = s.stroke ? (s.width ?? 1) / 2 : 0;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i + 1 < n.length; i += 2) {
    left = Math.min(left, n[i]);
    right = Math.max(right, n[i]);
    top = Math.min(top, n[i + 1]);
    bottom = Math.max(bottom, n[i + 1]);
  }
  return [left - r, top - r, right + r, bottom + r];
}
const touch = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/**
 * Joins shapes of one style into one path wherever nothing painted in between is in the way. The
 * picture stays the same with about half the nodes, which is what a long list of monsters pays for.
 */
export function joinShapes(shapes: readonly Shape[]): Shape[] {
  const out: { shape: Shape; boxes: Box[] }[] = [];
  for (const s of shapes) {
    // The shadow is written in relative numbers, and is first anyway.
    const box = s.fill === 'shadow' ? null : boxOf(s);
    let home: (typeof out)[number] | null = null;
    for (let i = out.length - 1; box && i >= 0; i--) {
      const o = out[i];
      // Overlapping subpaths of one path can cancel each other out, so a neighbour in the way ends the search even in its own style.
      if (!o.boxes.length || o.boxes.some((b) => touch(b, box))) break;
      if (o.shape.fill === s.fill && o.shape.stroke === s.stroke && o.shape.width === s.width && o.shape.opacity === s.opacity) {
        home = o;
        break;
      }
    }
    if (home && box) {
      home.shape = { ...home.shape, d: home.shape.d + s.d };
      home.boxes.push(box);
    } else out.push({ shape: s, boxes: box ? [box] : [] });
  }
  return out.map((o) => o.shape);
}

/** The same closed path, always clockwise. Subpaths that all turn one way add up instead of cancelling out. */
function clockwise(d: string): string {
  const n = (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
  const points: [number, number][] = [];
  for (let i = 0; i + 1 < n.length; i += 2) points.push([n[i], n[i + 1]]);
  const area = points.reduce((sum, [x, y], i) => sum + x * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * y, 0);
  if (area >= 0) return d;
  const [start, ...rest] = points.reverse().map((p) => p.join(' '));
  return `M${start}C${rest.join(' ')}Z`;
}

/** Only the outline, for a monster nobody has beaten yet: one path for the body and one for each width of its limbs. */
export function outlineShapes(shapes: readonly Shape[]): Shape[] {
  const groups = new Map<string, Shape>();
  for (const s of shapes) {
    // What has no contour of its own lies inside a part that has one, except for beams of light.
    if (s.fill === 'shadow' || (!s.stroke && s.opacity === undefined)) continue;
    const key = `${s.fill ? 'body' : 'limb'}|${s.stroke ? s.width : 0}`;
    const d = s.fill ? clockwise(s.d) : s.d;
    const known = groups.get(key);
    groups.set(key, known ? { ...known, d: known.d + d } : { d, ...(s.fill && { fill: 'ink' }), ...(s.stroke && { stroke: 'ink', width: s.width }) });
  }
  return [...groups.values()];
}

const NIGHT = '#1B1030';

/** Every tone of one monster on the given ground. */
export function monsterTones(c: MonsterColors, ground: { surface: string; light: boolean }): Record<Tone, string> {
  const extra = c.extra ?? mixHex(c.body, '#FFFFFF', 0.62);
  const belly = c.belly ?? mixHex(c.body, '#FFF6E0', 0.55);
  return {
    ink: '#141218',
    body: c.body,
    shade: mixHex(c.body, NIGHT, 0.27),
    light: mixHex(c.body, '#FFFFFF', 0.45),
    belly,
    bellyShade: mixHex(belly, NIGHT, 0.2),
    extra,
    extraShade: mixHex(extra, NIGHT, 0.27),
    white: '#FFFFFF',
    whiteShade: '#C9CBDC',
    pupil: '#17131C',
    mouth: '#4A1024',
    tongue: '#FF6F7D',
    tooth: '#FFFDF2',
    blush: '#FF8FA3',
    sweat: '#9FDCFF',
    hot: '#FFD84A',
    shadow: mixHex(ground.surface, '#000000', ground.light ? 0.16 : 0.5),
    fx: ground.light ? '#5E5E68' : '#FFFFFF',
  };
}

export function monsterToSvg(shapes: Shape[], tones: Record<Tone, string>, size: number, background?: string): string {
  const body = shapes
    .map((s) => {
      const fill = s.fill ? tones[s.fill] : 'none';
      const stroke = s.stroke ? ` stroke="${tones[s.stroke]}" stroke-width="${s.width}" stroke-linecap="round" stroke-linejoin="round"` : '';
      return `<path d="${s.d}" fill="${fill}"${stroke}${s.opacity !== undefined ? ` opacity="${s.opacity}"` : ''}/>`;
    })
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="-5 -8 110 110">${background ? `<rect x="-5" y="-8" width="110" height="110" fill="${background}"/>` : ''}${body}</svg>`;
}
