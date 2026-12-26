import { angleOf, clamp, curve, distance, mix, mixPt, move, smoothstep, turn, unit, type Pt } from './geometry';
import type { Shape } from './figure';
import { GROUND_Y, type Joints, type Motion, type View } from './skeleton';

/**
 * The cape: a short strip of cloth on a chain of points (Verlet integration), pinned at the
 * shoulders. It hangs, trails behind jumps, lies along the back in a plank and settles on the
 * floor. Side views simulate its middle line, front views its two edges.
 */

const LINKS = 8;
/** Mid-thigh from the side, where it trails behind; to the knees from the front, where the body covers it. */
const LENGTH = { side: 29, front: 36 };
/** Units are roughly 43 to the metre; cloth falls slower than a stone. */
const GRAVITY = 300;
const DRAG = 3.2;
const STEP = 1 / 60;
const SPINE_GAP = 4.7;

interface Node extends Pt {
  px: number;
  py: number;
  /** How much the node rests on something (0 free, 1 lying). */
  rest: number;
}

export interface CapeState {
  view: View;
  chains: Node[][];
  /** Seconds into the movement, and how long one repetition takes: the breeze repeats with it. */
  time: number;
  cycle: number;
}

/** What the cloth needs to know about the body, in drawn coordinates. */
export interface CapeBody {
  hip: Pt;
  neck: Pt;
  /** Middle of the back, off the hip-neck line when the spine is rounded or arched. */
  spine: Pt;
  knees: [Pt, Pt];
  ankles: [Pt, Pt];
  shoulders: [Pt, Pt];
  /** Walls (x) and blocks standing on the floor that the cloth can't pass through. */
  walls: number[];
  blocks: { left: number; right: number; top: number }[];
}

export function capeBody(j: Joints, motion: Pick<Motion, 'props'>, dx: number): CapeBody {
  const props = motion.props ?? [];
  return {
    hip: j.hip,
    neck: j.neck,
    spine: j.spine,
    knees: [j.kneeL, j.kneeR],
    ankles: [j.ankleL, j.ankleR],
    shoulders: [j.shoulderL, j.shoulderR],
    walls: props.flatMap((p) => (p.kind === 'wall' ? [p.x + dx] : [])),
    blocks: props.flatMap((p) => (p.kind === 'bench' || p.kind === 'box' ? [{ left: p.x + dx, right: p.x + dx + p.width, top: GROUND_Y - p.height }] : [])),
  };
}

function anchors(b: CapeBody, view: View): Pt[] {
  const down = unit(b.neck, b.hip);
  if (view === 'side') {
    const back = { x: -down.y, y: down.x };
    return [move(move(b.neck, back, 2.6), down, 0.6)];
  }
  return b.shoulders.map((s) => move(mixPt(s, b.neck, 0.12), down, 0.6));
}

/**
 * How much the cloth sticks to the back (side view, 0 to 1): lying on it, face down over the
 * floor, or upside down, where loose cloth would only bunch up or cover the face.
 */
function clinging(b: CapeBody): { cling: number; supine: number } {
  const down = unit(b.neck, b.hip);
  const supine = smoothstep(0.6, 0.95, down.x);
  const prone = smoothstep(0.74, 0.95, -down.x);
  const inverted = smoothstep(0, 0.35, -down.y);
  return { cling: Math.max(supine, prone, inverted), supine };
}

/** A point on the back, `s` of the way from the neck to the hips (a little past 1 follows the seat). */
function onBack(b: CapeBody, s: number, gap: number): Pt {
  const c = { x: 2 * b.spine.x - (b.hip.x + b.neck.x) / 2, y: 2 * b.spine.y - (b.hip.y + b.neck.y) / 2 };
  const k = Math.min(1, s);
  const p = { x: (1 - k) ** 2 * b.neck.x + 2 * k * (1 - k) * c.x + k * k * b.hip.x, y: (1 - k) ** 2 * b.neck.y + 2 * k * (1 - k) * c.y + k * k * b.hip.y };
  const d = unit({ x: 0, y: 0 }, { x: (1 - k) * (c.x - b.neck.x) + k * (b.hip.x - c.x), y: (1 - k) * (c.y - b.neck.y) + k * (b.hip.y - c.y) });
  return move(move(p, d, (s - k) * distance(b.neck, b.hip)), { x: -d.y, y: d.x }, gap);
}

/** Rest shape: straight along the back toward the hips. */
export function createCape(b: CapeBody, view: View, cycle: number): CapeState {
  const down = unit(b.neck, b.hip);
  const back = { x: -down.y, y: down.x };
  const LINK = LENGTH[view] / LINKS;
  const chains = anchors(b, view).map((a, c) => {
    const spread = view === 'side' ? back : { x: (c === 0 ? -1 : 1) * Math.abs(down.y), y: (c === 0 ? 1 : -1) * down.x * Math.sign(down.y || 1) };
    return Array.from({ length: LINKS + 1 }, (_, i): Node => {
      const p = move(move(a, down, i * LINK), spread, i * 0.35);
      const y = Math.min(p.y, GROUND_Y - 0.6);
      return { x: p.x, y, px: p.x, py: y, rest: 0 };
    });
  });
  return { view, chains, time: 0, cycle };
}

/** Keeps a node on the back side of a body segment. */
function keepBehind(n: Node, from: Pt, to: Pt, gap: number, reach: number) {
  const d = unit(from, to);
  const len = distance(from, to);
  const along = (n.x - from.x) * d.x + (n.y - from.y) * d.y;
  if (along < 0 || along > len) return;
  const back = { x: -d.y, y: d.x };
  const off = (n.x - from.x) * back.x + (n.y - from.y) * back.y;
  if (off >= gap || off < -reach) return;
  const push = gap - off;
  n.x += back.x * push;
  n.y += back.y * push;
  // The body moves the cloth aside without flinging it.
  n.px += back.x * push;
  n.py += back.y * push;
  // Only surfaces that face up carry the cloth.
  n.rest = Math.max(n.rest, smoothstep(0.25, 0.9, -back.y));
}

/** Advances the cloth by `dt` seconds toward the given body position. */
export function stepCape(cape: CapeState, b: CapeBody, dt: number): void {
  const steps = clamp(Math.round(dt / STEP), 1, 4);
  const h = Math.min(dt / steps, 1 / 40);
  const from = cape.chains.map((c) => ({ x: c[0].x, y: c[0].y }));
  const to = anchors(b, cape.view);
  const keep = Math.exp(-DRAG * h);
  const { cling, supine } = cape.view === 'side' ? clinging(b) : { cling: 0, supine: 0 };
  // Cloth lying on the back follows its curve and ends at the hips instead of bunching up there.
  const lying = cling > 0 ? Array.from({ length: LINKS + 1 }, (_, i) => onBack(b, (i / LINKS) * 1.05, SPINE_GAP)) : [];
  const spread = lying.slice(1).reduce((sum, p, i) => sum + distance(p, lying[i]), 0);
  const LINK = mix(LENGTH[cape.view], spread, cling) / LINKS;
  // Legs only hold the cloth up while they are behind the body, not when a knee drives forward.
  const trunkDown = angleOf(b.neck, b.hip);
  const spineDown = unit(b.neck, b.hip);
  const spineBack = { x: -spineDown.y, y: spineDown.x };
  const trailing = b.knees.map((knee) => turn(trunkDown, angleOf(b.hip, knee)) < 48);
  // Whole waves per repetition, so a loop closes without a jump.
  const wave = (rate: number) => (2 * Math.PI * Math.max(1, Math.round((rate * cape.cycle) / (2 * Math.PI)))) / cape.cycle;
  const [slow, quick] = [wave(2.1), wave(3.7)];
  for (let s = 1; s <= steps; s++) {
    cape.time += h;
    cape.chains.forEach((chain, c) => {
      const pin = mixPt(from[c], to[c], s / steps);
      const breeze = Math.sin(cape.time * slow + c) * 7 + Math.sin(cape.time * quick) * 4;
      chain.forEach((n, i) => {
        if (i === 0) {
          n.x = pin.x;
          n.y = pin.y;
          return;
        }
        const vx = clamp((n.x - n.px) * keep, -3.4, 3.4);
        const vy = clamp((n.y - n.py) * keep, -3.4, 3.4);
        n.px = n.x;
        n.py = n.y;
        // The free end catches more air; the two edges of a front view drift apart.
        const wind = cape.view === 'side' ? (-26 + breeze) * (1 - cling) : (c === 0 ? -1 : 1) * 95 + breeze;
        n.x += vx + (wind * i * h * h) / LINKS;
        n.y += vy + GRAVITY * h * h;
        n.rest *= 0.7;
      });
      if (cape.view === 'side') {
        chain.forEach((n, i) => {
          if (i === 0) return;
          if (cling > 0) {
            const home = lying[i];
            n.x = mix(n.x, home.x, cling * 0.35);
            n.y = mix(n.y, home.y, cling * 0.35);
            n.rest = Math.max(n.rest, supine, cling * 0.85);
          }
          // It billows, but keeps a clean shape: never over the head or straight up from the back.
          const along = (n.x - b.neck.x) * spineDown.x + (n.y - b.neck.y) * spineDown.y;
          const off = (n.x - b.neck.x) * spineBack.x + (n.y - b.neck.y) * spineBack.y;
          const firm = 0.4 * (1 - cling);
          const low = Math.max(0, i * LINK * 0.5 - along) * firm;
          const high = Math.max(0, off - (SPINE_GAP + i * LINK * 0.55)) * firm;
          n.x += spineDown.x * low - spineBack.x * high;
          n.y += spineDown.y * low - spineBack.y * high;
        });
      }
      for (let k = 0; k < 5; k++) {
        for (let i = 1; i < chain.length; i++) {
          const a = chain[i - 1];
          const n = chain[i];
          const d = distance(a, n) || 1e-3;
          const err = (d - LINK) / d;
          const share = i === 1 ? 1 : 0.55;
          n.x -= (n.x - a.x) * err * share;
          n.y -= (n.y - a.y) * err * share;
          if (i > 1) {
            a.x += (n.x - a.x) * err * (1 - share);
            a.y += (n.y - a.y) * err * (1 - share);
          }
        }
        for (let i = 1; i < chain.length; i++) {
          const n = chain[i];
          if (cape.view === 'side') {
            const gap = mix(2.7, SPINE_GAP, smoothstep(0, 3, i));
            keepBehind(n, b.neck, b.spine, gap, 14);
            keepBehind(n, b.spine, b.hip, gap, 14);
            for (let l = 0; l < 2; l++) {
              if (!trailing[l]) continue;
              keepBehind(n, b.hip, b.knees[l], 4.8, 5);
              keepBehind(n, b.knees[l], b.ankles[l], 4.2, 4);
            }
            const d = distance(b.hip, n);
            if (d < 5) {
              const out = unit(b.hip, n);
              n.x = b.hip.x + out.x * 5;
              n.y = b.hip.y + out.y * 5;
            }
          }
          for (const x of b.walls) {
            const side = b.hip.x > x ? 1 : -1;
            if ((n.x - x) * side < 0.8) n.x = x + 0.8 * side;
          }
          for (const o of b.blocks) {
            if (n.x < o.left || n.x > o.right || n.y < o.top - 0.6) continue;
            // Cloth that was beside the block stays beside it instead of hopping on top.
            if (n.px <= o.left || n.px >= o.right) n.x = n.px <= o.left ? o.left - 0.5 : o.right + 0.5;
            else if (n.y - o.top < 6) {
              n.y = o.top - 0.6;
              n.rest = 1;
            } else n.x = n.x - o.left < o.right - n.x ? o.left - 0.5 : o.right + 0.5;
          }
          if (n.y > GROUND_Y - 0.6) {
            n.y = GROUND_Y - 0.6;
            n.px = mix(n.px, n.x, 0.5);
            n.rest = 1;
          }
        }
      }
    });
  }
}

/** The cloth as drawn: a flowing strip with a shaded lining and a couple of folds. */
export function drawCape(cape: CapeState, small: boolean, ink: number): Shape[] {
  const floor = GROUND_Y - 0.1;
  const flat = (p: Pt): Pt => ({ x: p.x, y: Math.min(p.y, floor) });
  if (cape.view === 'side') {
    const c = cape.chains[0];
    const normals = c.map((_, i) => {
      const d = unit(c[Math.max(0, i - 1)], c[Math.min(c.length - 1, i + 1)]);
      return { x: -d.y, y: d.x };
    });
    const half = c.map((n, i) => {
      const s = i / LINKS;
      const d = unit(c[Math.max(0, i - 1)], c[Math.min(c.length - 1, i + 1)]);
      const hanging = mix(1.5, 5.4, Math.pow(s, 0.8));
      return mix(hanging, 1.1 + s * 0.7, n.rest * (1 - Math.abs(d.y) * 0.5));
    });
    const outer = c.map((n, i) => flat(move(n, normals[i], half[i])));
    const inner = c.map((n, i) => flat(move(n, normals[i], -half[i])));
    const end = c.length - 1;
    const tail = unit(c[end - 1], c[end]);
    const lift = half[end] * 0.28;
    const hem = [
      flat(move(mixPt(outer[end], inner[end], 0.28), tail, -lift)),
      flat(move(mixPt(outer[end], inner[end], 0.5), tail, lift * 0.5)),
      flat(move(mixPt(outer[end], inner[end], 0.76), tail, -lift)),
    ];
    const d = curve([...outer, ...hem, ...[...inner].reverse()], true, 0.95);
    const mid = (k: number, i: number) => mixPt(outer[i], inner[i], k);
    const shade = curve([...c.map((_, i) => mid(0.42, i)).slice(1), flat(move(mid(0.6, end), tail, -lift * 0.6)), ...[...inner].reverse().slice(0, end)], true, 0.95);
    const out: Shape[] = [{ d, fill: 'ink', stroke: 'ink', width: ink }, { d, fill: 'cape' }, { d: shade, fill: 'capeShade' }];
    if (!small) out.push({ d: curve(c.map((_, i) => mid(0.2 + i * 0.012, i)).slice(3), false), stroke: 'capeShade', width: 0.5 });
    return out;
  }

  const [l, r] = cape.chains;
  const end = LINKS;
  const waves = 5;
  const hem = Array.from({ length: waves - 1 }, (_, i) => {
    const k = (i + 1) / waves;
    const p = mixPt(l[end], r[end], k);
    return flat({ x: p.x, y: p.y + (i % 2 === 0 ? -1.5 : 0.7) + Math.sin(k * Math.PI) * 0.8 });
  });
  const d = curve([...l.map(flat), ...hem, ...[...r].reverse().map(flat)], true, 0.95);
  const fold = (k: number, start: number) => curve(l.slice(start).map((p, i) => flat(mixPt(p, r[i + start], k + Math.sin((i + start) * 0.7) * 0.012))), false);
  const out: Shape[] = [{ d, fill: 'ink', stroke: 'ink', width: ink }, { d, fill: 'capeShade' }];
  if (!small) out.push({ d: fold(0.16, 4) + fold(0.84, 4) + fold(0.4, 5) + fold(0.62, 5), stroke: 'ink', width: 0.4, opacity: 0.55 });
  return out;
}
