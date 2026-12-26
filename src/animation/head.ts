import { clamp, curve, ellipse, mix, place, type Frame, type Pt } from './geometry';
import type { Shape } from './figure';

/**
 * The hero's head: a smooth bald dome, heavy brows and a deadpan look.
 *
 * It is drawn three times by hand (front, three-quarter, profile) with matching points, and
 * any other angle is a blend of the two nearest drawings, so the head really turns.
 * Local units: origin at the centre of the skull, x toward the face, y toward the crown.
 */

/** What the face is doing. Calm is the default; effort is for the hard part of a rep. */
export type Mood = 'calm' | 'focus' | 'effort' | 'rest';

interface Eye {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface HeadKey {
  yaw: number;
  skull: [number, number][];
  near: Eye;
  far: Eye;
  /** Brow ends relative to the eye: inner and outer half-lengths. */
  nose: [number, number][];
  mouth: [number, number, number];
  ear: Eye;
  farEar: Eye;
  shine: [number, number, number, number];
}

const KEYS: HeadKey[] = [
  {
    yaw: 0,
    skull: [
      [0, -6.5], [1.9, -5.95], [3.5, -4.5], [4.5, -2.6], [4.95, -0.8], [5.15, 0.9], [5.1, 2.6], [4.4, 4.8], [2.6, 6.4],
      [0, 6.95], [-2.6, 6.4], [-4.4, 4.8], [-5.1, 2.6], [-5.15, 0.9], [-4.95, -0.8], [-4.5, -2.6], [-3.5, -4.5], [-1.9, -5.95],
    ],
    near: { x: -2.35, y: 0.05, w: 1.28, h: 1.02 },
    far: { x: 2.35, y: 0.05, w: 1.28, h: 1.02 },
    nose: [[0.05, -1.35], [0.5, -1.95], [0, -2.1]],
    mouth: [0, -3.95, 1.15],
    ear: { x: -5.25, y: -0.45, w: 0.85, h: 1.5 },
    farEar: { x: 5.25, y: -0.45, w: 0.85, h: 1.5 },
    shine: [2.3, 4.7, 1.5, 0.75],
  },
  {
    yaw: 50,
    skull: [
      [2.3, -6.4], [3.45, -5.9], [4.3, -4.5], [4.7, -2.9], [5.05, -1.4], [4.72, 0.5], [5.1, 2.2], [4.7, 4.5], [2.7, 6.3],
      [-0.5, 6.95], [-3.5, 6.1], [-5.3, 4.1], [-5.85, 1.6], [-5.5, -0.8], [-4.5, -2.6], [-2.7, -3.9], [-0.7, -4.9], [1, -5.9],
    ],
    near: { x: 0.95, y: 0, w: 1.3, h: 1.02 },
    far: { x: 3.95, y: 0.05, w: 0.74, h: 0.96 },
    nose: [[3.3, -0.9], [4.15, -1.85], [3.35, -2.05]],
    mouth: [2.55, -3.95, 1.05],
    ear: { x: -2.7, y: -0.55, w: 1.05, h: 1.55 },
    farEar: { x: 4.6, y: -0.45, w: 0.05, h: 1 },
    shine: [2.5, 4.7, 1.4, 0.75],
  },
  {
    yaw: 90,
    skull: [
      [3.7, -6.15], [4.75, -5.5], [4.7, -4.2], [5.1, -3], [6.15, -1.75], [4.95, 0.3], [5.3, 2], [4.75, 4.4], [2.7, 6.25],
      [-0.4, 6.95], [-3.7, 6], [-5.6, 3.8], [-6, 1.2], [-5.45, -1.4], [-4.1, -3.2], [-2, -4], [0.1, -4.7], [2.1, -5.75],
    ],
    near: { x: 3.55, y: -0.05, w: 0.8, h: 0.98 },
    far: { x: 4.95, y: 0, w: 0.02, h: 0.9 },
    nose: [[5.3, -0.9], [5.9, -1.75], [5.3, -2.15]],
    mouth: [4.05, -3.85, 0.75],
    ear: { x: -1, y: -0.65, w: 1.2, h: 1.6 },
    farEar: { x: 3.4, y: -0.45, w: 0.05, h: 1 },
    shine: [2.4, 4.75, 1.4, 0.75],
  },
];

const mixEye = (a: Eye, b: Eye, k: number): Eye => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), w: mix(a.w, b.w, k), h: mix(a.h, b.h, k) });

function headAt(yaw: number): HeadKey {
  const y = clamp(Math.abs(yaw), 0, 90);
  const i = y < KEYS[1].yaw ? 0 : 1;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const k = (y - a.yaw) / (b.yaw - a.yaw);
  const pairs = (p: [number, number][], q: [number, number][]) => p.map((v, n): [number, number] => [mix(v[0], q[n][0], k), mix(v[1], q[n][1], k)]);
  return {
    yaw: y,
    skull: pairs(a.skull, b.skull),
    near: mixEye(a.near, b.near, k),
    far: mixEye(a.far, b.far, k),
    nose: pairs(a.nose, b.nose),
    mouth: [mix(a.mouth[0], b.mouth[0], k), mix(a.mouth[1], b.mouth[1], k), mix(a.mouth[2], b.mouth[2], k)],
    ear: mixEye(a.ear, b.ear, k),
    farEar: mixEye(a.farEar, b.farEar, k),
    shine: a.shine.map((v, n) => mix(v, b.shine[n], k)) as HeadKey['shine'],
  };
}

export interface HeadPose {
  /** Centre of the skull. */
  at: Pt;
  /** Direction from the neck to the crown, skeleton degrees. */
  deg: number;
  /** 0 faces the viewer, 90 faces screen right, -90 screen left. */
  yaw: number;
  mood: Mood;
  /** 0 open, 1 closed. */
  blink?: number;
  /** Fewer lines for thumbnails. */
  small?: boolean;
}

export interface HeadDrawing {
  /** Skull and ears, to be merged into an ink underlay. */
  contour: string;
  shapes: Shape[];
}

export function buildHead(h: HeadPose): HeadDrawing {
  const key = headAt(h.yaw);
  const side = h.yaw < 0 ? -1 : 1;
  const rad = (h.deg * Math.PI) / 180;
  const up = { x: Math.sin(rad), y: Math.cos(rad) };
  // Perpendicular to "up": screen right when the head is upright.
  const across = { x: -up.y * side, y: up.x * side };
  const f: Frame = { o: h.at, u: across, v: up };
  const pt = (x: number, y: number) => place(f, x, y);
  const pts = (list: [number, number][]) => list.map(([x, y]) => pt(x, y));
  const tilt = (Math.atan2(across.y, across.x) * 180) / Math.PI;

  const skull = curve(pts(key.skull));
  const ear = (e: Eye) => (e.w > 0.2 ? ellipse(pt(e.x, e.y), e.w, e.h, tilt - 6 * side) : '');
  const shapes: Shape[] = [];
  const outerEars = key.yaw < 35 ? ear(key.ear) + ear(key.farEar) : '';
  if (outerEars) shapes.push({ d: outerEars, fill: 'skin' });
  shapes.push({ d: skull, fill: 'skin' });

  // Shadow side of the face: a band along the back of the skull and under the jaw.
  const back = key.skull.slice(10).concat(key.skull.slice(0, 2));
  const inner = back.map(([x, y], i): [number, number] => {
    const k = Math.sin(((i + 0.6) / back.length) * Math.PI);
    return [x + 2.1 * k * (1 - i / (back.length + 6)) + 0.1, y + 1.5 * k * (i / back.length)];
  });
  shapes.push({ d: curve([...pts(back), ...pts(inner).reverse()]), fill: 'skinShade' });

  if (key.yaw >= 35) {
    shapes.push({ d: ear(key.ear), fill: 'skin', stroke: 'ink', width: 0.42 });
    if (!h.small) {
      const e = key.ear;
      shapes.push({ d: curve([pt(e.x + e.w * 0.35, e.y + e.h * 0.45), pt(e.x - e.w * 0.35, e.y + e.h * 0.2), pt(e.x + e.w * 0.05, e.y - e.h * 0.45)], false), stroke: 'ink', width: 0.32 });
    }
  }

  // Eyes: white, a small iris, and a heavy flat lid that carries the expression.
  const calm = h.mood === 'calm';
  const rest = h.mood === 'rest';
  const open = rest ? 0 : 1 - (h.blink ?? 0);
  const whites: string[] = [];
  const irises: string[] = [];
  const lids: string[] = [];
  const brows: string[] = [];
  const eyes: [Eye, number][] = [[key.near, -1], [key.far, 1]];
  for (const [e, out] of eyes) {
    if (e.w < 0.5) continue;
    // `inner` is the end of the eye next to the nose.
    const inner = -out;
    const slant = h.mood === 'effort' ? 0.5 : h.mood === 'focus' ? 0.26 : 0;
    const top = calm ? 0.62 : h.mood === 'focus' ? 0.6 : 0.55;
    const lidIn = pt(e.x + inner * e.w * 1.05, e.y + e.h * (top - slant));
    const lidOut = pt(e.x - inner * e.w * 1.08, e.y + e.h * (top + slant * 0.45));
    if (open > 0.25) {
      const bottom = calm ? -0.95 : -0.8;
      whites.push(
        curve([
          lidIn,
          pt(e.x, e.y + e.h * (top + 0.12)),
          lidOut,
          pt(e.x - inner * e.w * 0.86, e.y + e.h * bottom * 0.45),
          pt(e.x, e.y + e.h * bottom),
          pt(e.x + inner * e.w * 0.86, e.y + e.h * bottom * 0.5),
        ]),
      );
      irises.push(ellipse(pt(e.x + (key.yaw > 20 ? 0.22 * e.w : 0), e.y - 0.08), Math.min(0.46, e.w * 0.52), 0.52, tilt));
      lids.push(curve([lidIn, pt(e.x, e.y + e.h * (top + 0.14)), lidOut], false));
    } else {
      lids.push(curve([pt(e.x + inner * e.w, e.y - e.h * 0.1), pt(e.x, e.y - e.h * 0.5), pt(e.x - inner * e.w, e.y - e.h * 0.1)], false));
    }
    const by = e.y + (calm ? 2.15 : rest ? 2 : h.mood === 'focus' ? 1.62 : 1.42);
    const drop = calm ? 0.05 : rest ? -0.12 : h.mood === 'focus' ? 0.5 : 0.85;
    brows.push(curve([pt(e.x + inner * e.w * 1.05, by - drop), pt(e.x, by + 0.12), pt(e.x - inner * e.w * 1.15, by - 0.1 + drop * 0.35)], false));
  }
  if (whites.length) shapes.push({ d: whites.join(''), fill: 'white' }, { d: irises.join(''), fill: 'ink' });
  shapes.push({ d: lids.join(''), stroke: 'ink', width: 0.5 });
  shapes.push({ d: brows.join(''), stroke: 'ink', width: h.small ? 0.8 : 0.72 });

  if (!h.small) {
    if (key.yaw < 84) shapes.push({ d: curve(pts(key.nose), false), stroke: 'ink', width: 0.34 });
    // The shine every bald hero deserves.
    const [sx, sy, sw, sh] = key.shine;
    shapes.push({ d: ellipse(pt(sx, sy), sw, sh, tilt + 38 * side), fill: 'white', opacity: 0.85 });
  }
  const [mx, my, mw] = key.mouth;
  if (h.mood === 'effort') {
    const grit = [pt(mx - mw, my + 0.42), pt(mx, my + 0.55), pt(mx + mw, my + 0.5), pt(mx + mw * 0.9, my - 0.5), pt(mx, my - 0.62), pt(mx - mw * 0.9, my - 0.45)];
    shapes.push({ d: curve(grit), fill: 'white', stroke: 'ink', width: 0.36 });
    if (!h.small) shapes.push({ d: curve([pt(mx - mw * 0.9, my), pt(mx + mw * 0.9, my)], false), stroke: 'ink', width: 0.26 });
  } else {
    const smile = rest ? -0.32 : 0;
    shapes.push({ d: curve([pt(mx - mw, my), pt(mx, my + smile), pt(mx + mw, my + 0.05)], false), stroke: 'ink', width: 0.42 });
  }
  return { contour: skull + outerEars, shapes };
}
