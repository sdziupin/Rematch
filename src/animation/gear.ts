import { curve, ellipse, mixPt, move, place, polygon, unit, type Frame, type Pt } from './geometry';
import { DEPTH, type Grip, type Shape, type Tone } from './figure';
import { GROUND_Y, type Motion, type Prop } from './skeleton';

/** Equipment in the same ink-and-flat-colour style as the hero, sorted by what it passes behind. */
export interface Gear {
  /** Behind the whole figure: walls, benches, mats, bars. */
  back: Shape[];
  /** In the far (screen-left) hand. */
  left: Shape[];
  /** In the near (screen-right) hand, or in both. */
  right: Shape[];
  /** In front of everything. */
  front: Shape[];
}

export interface GearContext {
  motion: Motion;
  t: number;
  /** Horizontal offset that centres the motion. */
  dx: number;
  grips: { L: Grip; R: Grip };
  head: Pt;
  feet: number;
  /** Which side of a wall the athlete is on. */
  hipX: number;
  /** What the frame shows; a mat fills its width. */
  box: { x: number; size: number };
  ink: number;
  small: boolean;
}

const inked = (d: string, fill: Tone, ink: number): Shape[] => [{ d, fill: 'ink', stroke: 'ink', width: ink }, { d, fill }];
const rod = (points: Pt[], width: number, tone: Tone, ink: number): Shape[] => {
  const d = points.length === 2 ? `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}L${points[1].x.toFixed(2)} ${points[1].y.toFixed(2)}` : curve(points, false);
  return [{ d, stroke: 'ink', width: width + ink }, { d, stroke: tone, width }];
};
const rect = (x: number, y: number, w: number, h: number) => polygon([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]);
const deep = (p: Pt, k = 1): Pt => ({ x: p.x + DEPTH.x * 1.7 * k, y: p.y + DEPTH.y * 1.7 * k });

/** Front, top and right faces of a block seen slightly from above. */
function block(x: number, top: number, w: number, h: number, tones: [front: Tone, top: Tone, side: Tone], ink: number): Shape[] {
  const a = { x, y: top };
  const b = { x: x + w, y: top };
  const c = { x: x + w, y: top + h };
  const whole = polygon([a, deep(a), deep(b), deep(c), c, { x, y: top + h }]);
  return [
    { d: whole, fill: 'ink', stroke: 'ink', width: ink },
    { d: rect(x, top, w, h), fill: tones[0] },
    { d: polygon([a, deep(a), deep(b), b]), fill: tones[1] },
    { d: polygon([b, deep(b), deep(c), c]), fill: tones[2] },
  ];
}

function bench(p: Extract<Prop, { kind: 'bench' }>, x: number, ink: number): Shape[] {
  const top = GROUND_Y - p.height;
  const post = (px: number) => [...rod([{ x: px, y: top + 3 }, { x: px, y: GROUND_Y - 0.9 }], 1.5, 'gear', ink), ...rod([{ x: px - 2.2, y: GROUND_Y - 0.8 }, { x: px + 2.2, y: GROUND_Y - 0.8 }], 1.3, 'gear', ink)];
  return [...post(x + 4), ...post(x + p.width - 4), ...block(x, top, p.width, 3.4, ['iron', 'ironLight', 'ironShade'], ink)];
}

/** The kind that lives in every kitchen: four legs, a seat and a back. */
function chair(p: Extract<Prop, { kind: 'chair' }>, x: number, facing: boolean, ink: number): Shape[] {
  const top = GROUND_Y - p.height;
  const right = x + p.width;
  const leg = (px: number, from: number) => rod([{ x: px, y: from }, { x: px, y: GROUND_Y - 0.9 }], 1.6, 'woodShade', ink);
  const seat = block(x, top, p.width, 3, ['wood', 'woodLight', 'woodShade'], ink);
  const back: [Tone, Tone, Tone] = ['wood', 'woodLight', 'woodShade'];
  if (facing) {
    const posts = [x + 2, right - 2].flatMap((px) => rod([{ x: px, y: top - 18 }, { x: px, y: top }], 1.6, 'woodShade', ink));
    return [...posts, ...block(x + 0.6, top - 21, p.width - 1.2, 6.5, back, ink), ...leg(x + 2, top + 3), ...leg(right - 2, top + 3), ...seat];
  }
  return [...leg(x + 1.5, top - 16), ...leg(right - 1.8, top + 3), ...block(x, top - 21, 2.8, 8, back, ink), ...seat];
}

function box(p: Extract<Prop, { kind: 'box' }>, x: number, ink: number, small: boolean): Shape[] {
  const top = GROUND_Y - p.height;
  const out = block(x, top, p.width, p.height, ['wood', 'woodLight', 'woodShade'], ink);
  if (!small) out.push({ d: curve([{ x: x + p.width / 2 - 2.6, y: top + 5 }, { x: x + p.width / 2 + 2.6, y: top + 5 }], false), stroke: 'woodShade', width: 1.9 });
  return out;
}

function wall(x: number, onLeft: boolean): Shape[] {
  const w = 7;
  // The slab stands on the far side of its surface.
  const left = onLeft ? x - w : x;
  const edge = { x, y: 0 };
  return [
    { d: rect(left, 4, w, GROUND_Y - 4), fill: 'wall' },
    { d: polygon([{ x, y: 4 }, { x, y: GROUND_Y }, deep({ x, y: GROUND_Y }), deep({ x, y: 4 })]), fill: 'wallShade' },
    { d: `M${edge.x} 4L${edge.x} ${GROUND_Y}`, stroke: 'wallShade', width: 0.7 },
  ];
}

function mat({ x, size }: { x: number; size: number }): Shape[] {
  const near = GROUND_Y + 0.9;
  const far = GROUND_Y - 2.6;
  const [l, r] = [x + 1, x + size - 5];
  return [
    { d: polygon([{ x: l, y: near }, { x: r, y: near }, { x: r + 4, y: far }, { x: r + 4, y: far + 1.1 }, { x: r, y: near + 1.1 }, { x: l, y: near + 1.1 }]), fill: 'matShade' },
    { d: polygon([{ x: l, y: near }, { x: r, y: near }, { x: r + 4, y: far }, { x: l + 4, y: far }]), fill: 'mat' },
  ];
}

/** A dumbbell across the forearm, or end-on when the athlete faces the viewer. */
function dumbbell(g: Grip, facing: boolean, ink: number, upright: boolean): Shape[] {
  const c = upright ? { x: g.at.x + 1.4, y: g.at.y + 2.4 } : move(g.at, g.along, 1.9);
  if (facing) {
    const hex = Array.from({ length: 6 }, (_, i) => ({ x: c.x + 3.5 * Math.cos((i * Math.PI) / 3 + 0.26), y: c.y + 3.5 * Math.sin((i * Math.PI) / 3 + 0.26) }));
    return [...inked(polygon(hex), 'iron', ink), { d: ellipse(c, 2.1, 2.1), fill: 'ironLight' }, { d: ellipse(c, 0.9, 0.9), fill: 'ironShade' }];
  }
  const u = upright ? { x: 0, y: -1 } : { x: g.along.y, y: -g.along.x };
  const f: Frame = { o: c, u, v: upright ? { x: 1, y: 0 } : g.along };
  const head = (s: 1 | -1) => polygon([[2.4, -2.5], [3, -3.1], [5.4, -3.1], [6, -2.4], [6, 2.4], [5.4, 3.1], [3, 3.1], [2.4, 2.5]].map(([x, y]) => place(f, x * s, y)));
  const lit = f.v.y > 0 || (f.v.y === 0 && f.v.x < 0) ? -1 : 1;
  const shine = (s: 1 | -1) => polygon([[3.1, 1.3], [5.4, 1.3], [5.4, 2.4], [3.1, 2.4]].map(([x, y]) => place(f, x * s, y * lit)));
  return [
    ...rod([place(f, -3, 0), place(f, 3, 0)], 1.5, 'gear', ink),
    ...inked(head(1) + head(-1), 'iron', ink),
    { d: shine(1) + shine(-1), fill: 'ironLight' },
  ];
}

function kettlebell(hands: Pt, along: Pt, ink: number): Shape[] {
  const f: Frame = { o: hands, u: along, v: { x: -along.y, y: along.x } };
  const at = (x: number, y: number) => place(f, x, y);
  const handle = curve([at(4.6, 2.6), at(2, 2.9), at(0.4, 1.9), at(0, 0), at(0.4, -1.9), at(2, -2.9), at(4.6, -2.6)], false);
  const c = at(6.6, 0);
  const bell = curve([at(3, 1.8), at(4.4, 3.6), at(6.9, 4.3), at(9.3, 3.3), at(10.3, 1.7), at(10.3, -1.7), at(9.3, -3.3), at(6.9, -4.3), at(4.4, -3.6), at(3, -1.8)]);
  return [
    { d: handle, stroke: 'ink', width: 1.7 + ink },
    { d: handle, stroke: 'gear', width: 1.7 },
    ...inked(bell, 'iron', ink),
    { d: ellipse({ x: c.x + 0.9, y: c.y - 1.7 }, 1.5, 0.9, 30), fill: 'ironLight' },
  ];
}

/** Direction both forearms point on average; straight down when they cancel out. */
function shared(l: Grip, r: Grip): Pt {
  const sum = { x: l.along.x + r.along.x, y: l.along.y + r.along.y };
  return Math.hypot(sum.x, sum.y) > 0.2 ? unit({ x: 0, y: 0 }, sum) : { x: 0, y: 1 };
}

function rope({ motion, t, grips: { L, R }, head, feet, ink }: GearContext): { shapes: Shape[]; behind: boolean } {
  // One turn per cycle: under the feet at 0, up behind the back, overhead at 0.5, down in front.
  const l = move(L.at, L.along, 2);
  const r = move(R.at, R.along, 2);
  const mid = mixPt(l, r, 0.5);
  const top = head.y - 11;
  const bottom = feet + 0.6;
  const theta = 2 * Math.PI * t;
  const apex = (top + bottom) / 2 + ((bottom - top) / 2) * Math.cos(theta);
  // A cubic through the apex whose ends bow outward, so the rope arcs around the body.
  const d = (apex - mid.y) * (4 / 3);
  const bow = motion.view === 'front' ? 7 : 3;
  const n = (v: number) => v.toFixed(2);
  const path = `M${n(l.x)} ${n(l.y)}C${n(l.x - bow)} ${n(l.y + d)} ${n(r.x + bow)} ${n(r.y + d)} ${n(r.x)} ${n(r.y)}`;
  return {
    shapes: [{ d: path, stroke: 'ink', width: 1 + ink }, { d: path, stroke: 'cape', width: 1.1 }],
    behind: t > 0 && t < 0.5,
  };
}

export function buildGear(c: GearContext): Gear {
  const out: Gear = { back: [], left: [], right: [], front: [] };
  const { ink, small, dx } = c;
  const { L, R } = c.grips;
  const facing = c.motion.view === 'front';
  for (const p of c.motion.props ?? []) {
    switch (p.kind) {
      case 'mat':
        out.back.push(...mat(c.box));
        break;
      case 'bench':
        out.back.push(...bench(p, p.x + dx, ink));
        break;
      case 'box':
        out.back.push(...box(p, p.x + dx, ink, small));
        break;
      case 'chair':
        out.back.push(...chair(p, p.x + dx, facing, ink));
        break;
      case 'wall':
        out.back.push(...wall(p.x + dx, c.hipX > p.x + dx));
        break;
      case 'bar': {
        if (facing) {
          // Across the frame, between the athlete and the viewer: over the chest, under the gloves.
          const [a, b] = [{ x: 14, y: p.y }, { x: 86, y: p.y }];
          for (const x of [a.x + 4, b.x - 4]) out.back.push(...rod([{ x, y: -16 }, { x, y: p.y }], 1.7, 'gearShade', ink));
          out.right.push(...rod([a, b], 2, 'gear', ink), { d: `M${a.x} ${p.y - 0.5}L${b.x} ${p.y - 0.5}`, stroke: 'gearLight', width: 0.6 });
          break;
        }
        // Seen from the side the bar runs away from the viewer, through both hands.
        const x = (p.x ?? 52) + dx;
        const along = (k: number): Pt => ({ x: x + DEPTH.x * k, y: p.y + DEPTH.y * k });
        const [near, far] = [along(-3.4), along(4.6)];
        out.back.push(...rod([{ x: far.x, y: -16 }, far], 1.5, 'gearShade', ink), ...rod([near, far], 2.3, 'gear', ink));
        out.back.push(...rod([{ x: near.x, y: -16 }, near], 1.8, 'gear', ink), ...inked(ellipse(near, 1.7, 1.7), 'gearLight', ink * 0.8));
        break;
      }
      case 'dumbbell':
        if (p.hands !== 'R') (facing ? out.front : out.left).push(...dumbbell(L, facing, ink, false));
        if (p.hands !== 'L') (facing ? out.front : out.right).push(...dumbbell(R, facing, ink, !!p.upright));
        break;
      case 'kettlebell': {
        const one = p.hands === 'R';
        const along = one ? R.along : shared(L, R);
        const at = one ? R.at : mixPt(L.at, R.at, 0.5);
        out.right.push(...kettlebell(move(at, along, 1.4), along, ink));
        break;
      }
      case 'rope': {
        const { shapes, behind } = rope(c);
        (behind ? out.back : out.front).push(...shapes);
        break;
      }
      case 'band':
        out.right.push(...rod([move(L.at, L.along, 2), move(R.at, R.along, 2)], 1.3, 'cape', ink));
        break;
      case 'anchored-band': {
        const eye = { x: p.x + dx, y: p.y };
        out.left.push(...rod([eye, move(L.at, L.along, 2)], 1.1, 'capeShade', ink));
        out.right.push(...rod([eye, move(R.at, R.along, 2)], 1.1, 'cape', ink), ...inked(ellipse(eye, 1.5, 1.5), 'gear', ink));
        break;
      }
    }
  }
  return out;
}
