import { curve, distance, ellipse, mix, move, polygon, unit, type Pt } from './geometry';
import type { Shape } from './figure';
import { GROUND_Y } from './skeleton';

/** Manga shorthand: a burst where a strike lands, a streak behind it, dust under a landing, a drop of sweat. */

const phase = (t: number, at: number, life: number) => {
  const since = (((t - at) % 1) + 1) % 1;
  return since < life ? since / life : null;
};

/** Burst with uneven spikes, biggest just after contact, then gone in a snap. */
export function impact(p: Pt, t: number, at: number, size = 1, life = 0.14): Shape[] {
  const k = phase(t, at, life);
  if (k === null) return [];
  const snap = k < 0.6 ? 1 : 1 - ((k - 0.6) / 0.4) ** 2;
  const grow = (0.55 + 0.45 * Math.sin(Math.min(1, k * 1.6) * (Math.PI / 2))) * size * Math.max(0.05, snap);
  const spikes = 9;
  const star = (outer: number, inner: number, turn: number) =>
    polygon(
      Array.from({ length: spikes * 2 }, (_, i) => {
        const a = (i / (spikes * 2)) * Math.PI * 2 + turn;
        const r = (i % 2 ? inner : outer * (1 + 0.28 * Math.sin(i * 2.4))) * grow;
        return { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
      }),
    );
  const rays = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + 0.35;
    const from = mix(9.5, 13, k) * size;
    const to = from + mix(4.2, 1, k) * size;
    return `M${(p.x + Math.cos(a) * from).toFixed(2)} ${(p.y + Math.sin(a) * from).toFixed(2)}L${(p.x + Math.cos(a) * to).toFixed(2)} ${(p.y + Math.sin(a) * to).toFixed(2)}`;
  }).join('');
  return [
    { d: star(8.6, 4.1, 0.2), fill: 'fxHot', stroke: 'ink', width: 0.8 },
    { d: star(5.1, 2.5, 0.5), fill: 'white' },
    { d: rays, stroke: 'fx', width: 0.9 * snap, opacity: 0.9 },
  ];
}

/** A tapering streak through the last positions of a fast hand or foot, newest first. */
export function trail(points: Pt[], width = 3): Shape[] {
  const path = points.filter((p, i) => i === 0 || distance(p, points[i - 1]) > 0.35);
  if (path.length < 3) return [];
  const length = path.slice(1).reduce((sum, p, i) => sum + distance(p, path[i]), 0);
  if (length < 6) return [];
  const left: Pt[] = [];
  const right: Pt[] = [];
  path.forEach((p, i) => {
    const d = unit(path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]);
    const w = width * (1 - i / (path.length - 1)) ** 0.8;
    left.push(move(p, { x: -d.y, y: d.x }, w));
    right.push(move(p, { x: d.y, y: -d.x }, w * 0.55));
  });
  return [{ d: curve([...left, ...right.reverse()]), fill: 'fx', opacity: Math.min(0.5, length / 50) }];
}

/** Two puffs rolling away from a landing. */
export function dust(x: number, t: number, at: number, spread = 1): Shape[] {
  const k = phase(t, at, 0.2);
  if (k === null) return [];
  const out = 1 - (1 - k) ** 2;
  const puffs = [-1, 1].flatMap((s) =>
    [0, 1, 2].map((i) => {
      const r = mix(1.1, 2.3 - i * 0.5, out) * spread;
      return ellipse({ x: x + s * (6 + out * 7 * spread - i * 2.6), y: GROUND_Y - r * 0.55 - i * 0.7 * out }, r * 1.25, r);
    }),
  );
  return [{ d: puffs.join(''), fill: 'fx', opacity: 0.55 * (1 - k) }];
}

/** One drop that forms at the temple, falls and is gone. */
export function sweat(head: Pt, t: number): Shape[] {
  const drop = (from: number, dx: number, size: number): Shape[] => {
    const k = phase(t, from, 0.42);
    if (k === null) return [];
    const p = { x: head.x + dx, y: head.y - 1.5 + 13 * k * k };
    const s = size * Math.min(1, k * 5);
    const d = curve([{ x: p.x, y: p.y - 2.1 * s }, { x: p.x + 0.95 * s, y: p.y }, { x: p.x + 0.55 * s, y: p.y + 0.95 * s }, { x: p.x - 0.55 * s, y: p.y + 0.95 * s }, { x: p.x - 0.95 * s, y: p.y }], true, 0.8);
    return [{ d, fill: 'sweat', stroke: 'ink', width: 0.45, opacity: k > 0.8 ? (1 - k) * 5 : 1 }];
  };
  return [...drop(0.08, 6.4, 1), ...drop(0.55, 4.6, 0.8)];
}
