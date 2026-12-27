import { ring, type Dot, type Pen, type Tone } from './pen';

/** How a monster feels: smug before the fight, less so as its health runs out. */
export type Mood = 'idle' | 'laugh' | 'hurt' | 'worried' | 'ko' | 'sleep';

export type Eyes = 'two' | 'close' | 'wide' | 'one' | 'three' | 'odd' | 'many' | 'dots' | 'none';
/** What the eyelids say when nothing is happening. */
export type Look = 'angry' | 'smug' | 'sleepy' | 'round' | 'sad';
/** 'none' only shows up when something hurts; 'off' never does, for faces whose mouth is drawn elsewhere. */
export type Mouth = 'grin' | 'gape' | 'fangs' | 'tusks' | 'zig' | 'smirk' | 'beak' | 'flat' | 'oh' | 'smile' | 'moustache' | 'none' | 'off';

export interface FaceSpec {
  eyes?: Eyes;
  look?: Look;
  mouth?: Mouth;
  /** The eyes stand on their own, on stalks: shut, they are still a ball with its lid down. */
  balls?: boolean;
  /** What sits on something dark: shut eyes, or thin mouths too, are drawn in white there. */
  dark?: 'eyes' | 'face';
}

export interface FaceAt {
  x: number;
  y: number;
  /** 1 fits a body about 56 wide. */
  s: number;
  /** Mouth height below the eyes, before scaling. */
  drop?: number;
  /** Mouth size relative to the eyes. */
  bite?: number;
}

const LAYOUT: Record<Exclude<Eyes, 'dots'>, readonly (readonly [x: number, y: number, r: number])[]> = {
  two: [[-10.8, 0, 8.4], [10.8, 0, 8.4]],
  close: [[-8.6, 0, 9.2], [8.6, 0, 9.2]],
  wide: [[-17, 0, 6.6], [17, 0, 6.6]],
  one: [[0, -1, 13]],
  three: [[-12.5, 2, 6.8], [12.5, 2, 6.8], [0, -8.5, 6.8]],
  odd: [[-9.5, -0.5, 10.2], [11, 2, 6.6]],
  none: [],
  many: [[-6.6, -10.5, 4], [6.6, -10.5, 4], [-18, 1.5, 4.6], [18, 1.5, 4.6], [-7.4, 0.5, 6.6], [7.4, 0.5, 6.6]],
};
const DOTS: readonly (readonly [number, number, number])[] = [[-9.5, 0, 3], [9.5, 0, 3]];

/** Lid line as height at the centre of the eye (-1 top, 1 bottom) and slope toward the nose. */
const LIDS: Record<Look, [height: number, slope: number] | null> = {
  angry: [-0.24, 0.52],
  smug: [-0.12, 0.08],
  sleepy: [0.16, -0.12],
  sad: [-0.42, -0.42],
  round: null,
};

/** The part of a circle above a slanted line. */
function lidOf(cx: number, cy: number, r: number, height: number, slope: number): { cap: Dot[]; edge: Dot[] } | null {
  // Intersections of y = height·r + slope·x with the circle.
  const h = height * r;
  const a = 1 + slope * slope;
  const b = 2 * slope * h;
  const root = b * b - 4 * a * (h * h - r * r);
  if (root <= 0) return null;
  const x1 = (-b - Math.sqrt(root)) / (2 * a);
  const x2 = (-b + Math.sqrt(root)) / (2 * a);
  const p1: [number, number] = [x1, h + slope * x1];
  const p2: [number, number] = [x2, h + slope * x2];
  let from = Math.atan2(p1[1], p1[0]);
  const to = Math.atan2(p2[1], p2[0]);
  if (from > to) from -= Math.PI * 2;
  const arc = Array.from({ length: 7 }, (_, i): Dot => {
    const t = from + ((to - from) * i) / 6;
    return [cx + Math.cos(t) * r, cy + Math.sin(t) * r, i === 0 || i === 6 ? 1 : 0];
  });
  return { cap: arc, edge: [[cx + p1[0] * 1.06, cy + p1[1] * 1.06], [cx + p2[0] * 1.06, cy + p2[1] * 1.06]] };
}

export interface FaceOptions extends FaceSpec {
  mood: Mood;
  /** 1 closed. */
  blink?: number;
  /** Where the eyes look: -1 left to 1 right, -1 up to 1 down. */
  gaze?: readonly [number, number];
  /** Eyelid colour; the body by default. */
  lid?: Tone;
}

export function drawFace(pen: Pen, at: FaceAt, o: FaceOptions) {
  const eyes = o.eyes ?? 'two';
  drawEyes(pen, at, eyes, o);
  const low = eyes === 'one' ? 19.5 : eyes === 'dots' ? 9 : eyes === 'many' || eyes === 'three' ? 16 : 16.5;
  drawMouth(pen, { x: at.x, y: at.y + (at.drop ?? low) * at.s, s: at.s * (at.bite ?? 1) }, o.mouth ?? 'grin', o.mood, o.dark === 'face');
}

function drawEyes(pen: Pen, at: FaceAt, kind: Eyes, o: FaceOptions) {
  const { mood } = o;
  const look = o.look ?? 'angry';
  const spots = kind === 'dots' ? DOTS : LAYOUT[kind];
  const lidTone = o.lid ?? 'shade';
  const line: Tone = o.dark ? 'white' : 'ink';
  const shut = mood === 'laugh' || mood === 'sleep' || mood === 'hurt' || mood === 'ko' || (o.blink ?? 0) > 0.5;
  for (const [ex, ey, er] of spots) {
    const x = at.x + ex * at.s;
    const y = at.y + ey * at.s;
    const r = er * at.s;
    /** Toward the nose: 1 for an eye on the left. */
    const nose = ex < -0.5 ? 1 : ex > 0.5 ? -1 : 0;
    const bold = Math.max(1.7, Math.min(2.6, r * 0.3));
    if (shut) {
      const k = kind === 'dots' ? r * 1.7 : r * 0.72;
      if (o.balls) pen.oval(x, y, r, r, o.lid ?? 'body', { ink: true });
      if (mood === 'ko') {
        pen.line([[x - k * 0.75, y - k * 0.75], [x + k * 0.75, y + k * 0.75]], bold, line);
        pen.line([[x + k * 0.75, y - k * 0.75], [x - k * 0.75, y + k * 0.75]], bold, line);
      } else if (mood === 'hurt') {
        const dir = nose || 1;
        pen.line([[x - dir * k * 0.85, y - k * 0.72], [x + dir * k * 0.6, y, 1], [x - dir * k * 0.85, y + k * 0.72]], bold, line);
      } else {
        const up = mood === 'laugh' ? -1 : 1;
        pen.line([[x - k, y - up * k * 0.32], [x, y + up * k * 0.42], [x + k, y - up * k * 0.32]], bold, line);
      }
      continue;
    }
    if (kind === 'dots') {
      pen.oval(x, y, r, r * 1.25, 'pupil');
      if (!pen.small) pen.oval(x + r * 0.35, y - r * 0.5, r * 0.34, r * 0.34, 'white');
      const [height, slope] = LIDS[mood === 'worried' ? 'sad' : look] ?? [0, 0];
      if (height || slope) pen.line([[x - r * 1.5, y - r * 2.2 - slope * r * 2 * nose], [x + r * 1.5, y - r * 2.2 + slope * r * 2 * nose]], bold * 0.9);
      continue;
    }
    pen.oval(x, y, r, r, 'white', { ink: true });
    const [gx, gy] = o.gaze ?? [-0.3, 0.12];
    const scared = mood === 'worried';
    const p = r * (scared ? 0.26 : 0.44);
    const px = x + gx * r * 0.62 + nose * r * 0.1;
    const py = y + gy * r * 0.62 + (scared ? 0 : r * 0.08);
    pen.oval(px, py, p, p, 'pupil');
    if (!pen.small || r > 7) pen.oval(px + p * 0.32, py - p * 0.36, p * 0.34, p * 0.34, 'white');
    const lid = LIDS[scared ? 'sad' : look];
    if (lid) {
      const cut = lidOf(x, y, r + pen.ink * 0.12, lid[0], lid[1] * nose);
      if (cut) {
        pen.fill(cut.cap, lidTone);
        pen.line(cut.edge, Math.max(1.4, bold * 0.92));
      }
    }
  }
}

const tooth = (pen: Pen, x: number, y: number, w: number, h: number, ink = 1) => {
  const t: Dot[] = [[x - w, y, 1], [x + w, y, 1], [x + w * 0.1, y + h, 1]];
  const d = pen.path(t);
  pen.out.push({ d, fill: 'tooth', stroke: 'ink', width: pen.ink * 0.55 * ink });
};

function drawMouth(pen: Pen, at: FaceAt, kind: Mouth, mood: Mood, dark = false) {
  const p = (x: number, y: number, c?: 0 | 1): Dot => [at.x + x * at.s, at.y + y * at.s, c];
  const s = at.s;
  const inky = (points: Dot[], fill: Tone = 'mouth') => {
    const d = pen.path(points);
    pen.out.push({ d, fill, stroke: 'ink', width: pen.ink * 0.8 });
  };
  const lip = Math.max(1.4, 2 * s);

  if (kind === 'off') return;
  if (kind === 'moustache') {
    // Whatever happens under it, the moustache stays on.
    if (mood === 'idle') pen.line([p(-3.6, 5.4), p(0, 6.4), p(3.6, 5.4)], lip * 0.8);
    else drawMouth(pen, { x: at.x, y: at.y + 6 * s, s: s * 0.68 }, 'gape', mood, dark);
    pen.solid([p(0, -3), p(6, -4.4), p(12.4, -1), p(18.5, -6.4, 1), p(16, 3.6), p(8, 5), p(0, 0.8, 1), p(-8, 5), p(-16, 3.6), p(-18.5, -6.4, 1), p(-12.4, -1), p(-6, -4.4)], { fill: 'extra' });
    return;
  }
  if (kind === 'beak') {
    const open = mood === 'hurt' || mood === 'ko' || mood === 'laugh';
    if (open) inky([p(-6, -3, 1), p(6, -3, 1), p(1, 9)], 'mouth');
    pen.solid([p(-9.5, -4, 1), p(0, -8.5), p(9.5, -4, 1), p(0, open ? 1 : 7, 1)], { fill: 'extra' });
    if (!open) pen.line([p(-6.5, -2.4), p(0, 0.6), p(6.5, -2.4)], 1.1);
    return;
  }

  if (mood === 'hurt') {
    inky([p(-8, -2), p(-3, -4.5), p(3, -3.6), p(8, -4.4), p(10, 1.5), p(5, 6.4), p(-1, 5), p(-7, 6.4), p(-10, 2.4)]);
    if (!pen.small) pen.fill([p(-6, -2.2), p(-2, -3.4), p(3, -2.6), p(6.6, -3), p(6.4, -0.6), p(0, -0.8), p(-6.2, 0)], 'tooth');
    return;
  }
  if (mood === 'worried') {
    if (kind === 'none') return;
    pen.line([p(-9, 1.6), p(-5, -1.4), p(-1.5, 1.4), p(2, -1.4), p(5.5, 1.4), p(9, -1.2)], lip, dark ? 'white' : 'ink');
    return;
  }
  if (mood === 'ko') {
    inky([p(-7, -2), p(0, -4), p(7, -2), p(6, 3.4), p(0, 5), p(-6, 3.4)]);
    pen.solid([p(-0.5, 0), p(5.6, 0.6), p(7.4, 6), p(5.4, 10.6), p(1.4, 9.4), p(0, 5)], { fill: 'tongue', shade: null, ink: 0.8 });
    return;
  }
  if (mood === 'sleep') {
    if (dark) pen.oval(at.x + 1 * s, at.y + 0.5 * s, 3.8 * s, 4.4 * s, 'white');
    pen.oval(at.x + 1 * s, at.y + 0.5 * s, 2.8 * s, 3.4 * s, 'mouth', { ink: !dark });
    return;
  }
  const shape = mood === 'laugh' && kind !== 'none' ? 'gape' : kind;

  switch (shape) {
    case 'grin': {
      const w = 14;
      inky([p(-w, -3.2, 1), p(-6, -1), p(6, -1), p(w, -3.2, 1), p(10.4, 6), p(0, 10.4), p(-10.4, 6)]);
      pen.fill([p(-w + 1.8, -2, 1), p(-6, -0.4), p(6, -0.4), p(w - 1.8, -2, 1), p(w - 3.4, 2.6, 1), p(0, 4.6), p(-w + 3.4, 2.6, 1)], 'tooth');
      if (!pen.small) for (const x of [-7.6, -2.6, 2.6, 7.6]) pen.line([p(x, -0.8), p(x * 0.94, 4 - Math.abs(x) * 0.12)], 0.9);
      break;
    }
    case 'gape': {
      inky([p(-12, -4.5), p(0, -6.5), p(12, -4.5), p(13, 3), p(8, 11.5), p(0, 13.6), p(-8, 11.5), p(-13, 3)]);
      pen.oval(at.x + 1 * s, at.y + 9 * s, 6.4 * s, 3.4 * s, 'tongue');
      if (pen.small) {
        pen.fill([p(-9.6, -4.4), p(0, -5.6), p(9.6, -4.4), p(8.4, -1.4), p(0, -2.2), p(-8.4, -1.4)], 'tooth');
      } else {
        for (const x of [-8, -2.8, 2.8, 8]) tooth(pen, at.x + x * s, at.y + (-5.6 + Math.abs(x) * 0.09) * s, 2.5 * s, 5 * s, 0.8);
        for (const x of [-5.6, 5.6]) tooth(pen, at.x + x * s, at.y + 11.6 * s, 2 * s, -4.4 * s, 0.8);
      }
      break;
    }
    case 'fangs':
      tooth(pen, at.x - 6.6 * s, at.y + 0.6 * s, 2.3 * s, 6.2 * s);
      tooth(pen, at.x + 6.6 * s, at.y + 0.6 * s, 2.3 * s, 6.2 * s);
      pen.line([p(-12.5, -3), p(-6.5, 0.8), p(0, -0.4), p(6.5, 0.8), p(12.5, -3)], lip);
      break;
    case 'tusks':
      tooth(pen, at.x - 7 * s, at.y + 1.4 * s, 2.5 * s, -7 * s);
      tooth(pen, at.x + 7 * s, at.y + 1.4 * s, 2.5 * s, -7 * s);
      pen.line([p(-12, 3.4), p(-5, 0.8), p(0, 0.4), p(5, 0.8), p(12, 3.4)], lip);
      break;
    case 'zig': {
      const top: Dot[] = [];
      const bottom: Dot[] = [];
      for (let i = 0; i <= 8; i++) {
        const x = -14 + i * 3.5;
        const arch = 2.4 - (x * x) / 60;
        top.push(p(x, arch - 3.4 + (i % 2 ? 3 : 0), 1));
        bottom.push(p(x, arch + 1.2 + (i % 2 ? 3 : 0), 1));
      }
      inky([...top, ...bottom.reverse()], 'mouth');
      break;
    }
    case 'smirk':
      tooth(pen, at.x + 6.4 * s, at.y - 1.6 * s, 2.1 * s, 5.4 * s);
      pen.line([p(-8.5, 2), p(-2, 2.6), p(5.5, -0.8), p(11.5, -5.4)], lip);
      break;
    case 'smile':
      pen.line([p(-8, -2.4), p(-4, 1.8), p(0, 2.9), p(4, 1.8), p(8, -2.4)], lip);
      break;
    case 'oh':
      pen.oval(at.x, at.y, 3.6 * s, 4.4 * s, 'mouth', { ink: true });
      break;
    case 'flat':
      pen.line([p(-6.5, 0), p(6.5, 0)], lip);
      break;
    case 'none':
      break;
  }
}

/** Cheeks for the friendly ones. */
export function blush(pen: Pen, at: FaceAt) {
  for (const x of [-17.5, 17.5]) pen.fill(ring(at.x + x * at.s, at.y + 8.5 * at.s, 3.8 * at.s, 2.4 * at.s, 8), 'blush', 0.75);
}
