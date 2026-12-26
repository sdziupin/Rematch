/**
 * Small 2D toolkit for the drawn figure: vectors, smooth curves and shaded tubes.
 * Coordinates are view box units, y grows downward. Angles follow the skeleton:
 * 0 = down, 90 = right, 180 = up.
 */
export interface Pt {
  x: number;
  y: number;
}

export const RAD = Math.PI / 180;
export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const smoothstep = (lo: number, hi: number, v: number) => {
  const k = clamp((v - lo) / (hi - lo), 0, 1);
  return k * k * (3 - 2 * k);
};

export const dirOf = (deg: number): Pt => ({ x: Math.sin(deg * RAD), y: Math.cos(deg * RAD) });
export const angleOf = (from: Pt, to: Pt) => Math.atan2(to.x - from.x, to.y - from.y) / RAD;
export const move = (p: Pt, d: Pt, len: number): Pt => ({ x: p.x + d.x * len, y: p.y + d.y * len });
export const mixPt = (a: Pt, b: Pt, k: number): Pt => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) });
export const distance = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
export const unit = (a: Pt, b: Pt): Pt => {
  const len = distance(a, b);
  return len < 1e-6 ? { x: 0, y: 1 } : { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
};
/** Signed difference b - a, in (-180, 180]. */
export const turn = (a: number, b: number) => ((((b - a) % 360) + 540) % 360) - 180;

const num = (v: number) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
};
const at = (p: Pt) => `${num(p.x)} ${num(p.y)}`;

/** A local frame: `u` runs along a part (forearm, foot), `v` across it. */
export interface Frame {
  o: Pt;
  u: Pt;
  v: Pt;
}
export const place = (f: Frame, x: number, y: number): Pt => ({ x: f.o.x + f.u.x * x + f.v.x * y, y: f.o.y + f.u.y * x + f.v.y * y });

function area(points: Pt[]): number {
  let sum = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    sum += p.x * q.y - q.x * p.y;
  });
  return sum;
}

/**
 * A smooth curve through the points. Handles follow the neighbours' direction but their
 * length depends only on their own span, so uneven spacing never overshoots.
 * Closed curves all wind the same way, so overlapping parts of one path never cancel out.
 */
export function curve(input: Pt[], closed = true, tension = 1): string {
  const pts = closed && area(input) < 0 ? [...input].reverse() : input;
  const n = pts.length;
  if (n < 2) return '';
  const pick = (i: number) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  const out = [`M${at(pts[0])}`];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p1 = pick(i);
    const p2 = pick(i + 1);
    const reach = (distance(p1, p2) / 3) * tension;
    const t1 = unit(pick(i - 1), p2);
    const t2 = unit(p1, pick(i + 2));
    out.push(`C${at(move(p1, t1, reach))} ${at(move(p2, t2, -reach))} ${at(p2)}`);
  }
  if (closed) out.push('Z');
  return out.join('');
}

/** Straight-edged closed outline. */
export function polygon(input: Pt[]): string {
  const pts = area(input) < 0 ? [...input].reverse() : input;
  return `M${pts.map(at).join('L')}Z`;
}

export function ellipse(c: Pt, rx: number, ry: number, deg = 0): string {
  const cos = Math.cos(deg * RAD);
  const sin = Math.sin(deg * RAD);
  const a = { x: c.x - rx * cos, y: c.y - rx * sin };
  const b = { x: c.x + rx * cos, y: c.y + rx * sin };
  const r = `A${num(rx)} ${num(ry)} ${num(deg)} 0 1 `;
  return `M${at(a)}${r}${at(b)}${r}${at(a)}Z`;
}

// ---------------------------------------------------------------------------
// Tubes: limbs and torsos as a centre line with a width on each side
// ---------------------------------------------------------------------------

/** Position along a bone (0–1) and the half-widths on its front and back side. */
export type Ring = readonly [s: number, front: number, back: number];

export interface Station {
  p: Pt;
  /** Unit normal pointing to the front side. */
  n: Pt;
  f: number;
  b: number;
  /** The side whose edge is buried in the crook of a bent joint: 1 front, -1 back. */
  fold?: 1 | -1;
}

/** Normal on the front side of a bone that points along `d` (a hanging limb of a figure facing right). */
export const frontOf = (d: Pt): Pt => ({ x: d.y, y: -d.x });

const blendNormal = (a: Pt, b: Pt, k: number): Pt => {
  const x = mix(a.x, b.x, k);
  const y = mix(a.y, b.y, k);
  const len = Math.hypot(x, y);
  // Folded flat: pass through the direction the first bone was heading.
  return len < 1e-3 ? { x: -a.y, y: a.x } : { x: x / len, y: y / len };
};

/** Cross-sections along a chain of bones, fanned around each joint so elbows and knees stay round. */
export function tube(joints: Pt[], rings: readonly (readonly Ring[])[], flip = false): Station[] {
  const out: Station[] = [];
  const dirs = joints.slice(1).map((p, i) => unit(joints[i], p));
  const normals = dirs.map((d) => {
    const n = frontOf(d);
    return flip ? { x: -n.x, y: -n.y } : n;
  });
  /** Bend at the joint after bone i: which side closes, and how much of each bone it swallows. */
  const bends = dirs.slice(1).map((d, i) => {
    const toward = normals[i].x * d.x + normals[i].y * d.y;
    const cos = clamp(dirs[i].x * d.x + dirs[i].y * d.y, -1, 1);
    const [, f, b] = rings[i][rings[i].length - 1];
    const half = Math.tan(Math.acos(cos) / 2);
    return { side: (toward >= 0 ? 1 : -1) as 1 | -1, trim: Math.min(9, (toward >= 0 ? f : b) * half), sharp: cos < 0.985 };
  });
  rings.forEach((profile, i) => {
    const a = joints[i];
    const b = joints[i + 1];
    const len = distance(a, b);
    for (const [s, f, k] of profile) {
      const before = i > 0 && bends[i - 1].sharp && s * len < bends[i - 1].trim ? bends[i - 1].side : undefined;
      const after = i < bends.length && bends[i].sharp && (1 - s) * len < bends[i].trim ? bends[i].side : undefined;
      out.push({ p: mixPt(a, b, s), n: normals[i], f, b: k, fold: before ?? after });
    }
    if (i + 1 < rings.length) {
      const [, f, k] = profile[profile.length - 1];
      for (const w of [0.3, 0.5, 0.7]) out.push({ p: b, n: blendNormal(normals[i], normals[i + 1], w), f, b: k, fold: bends[i].sharp ? bends[i].side : undefined });
    }
  });
  return out;
}

export const frontEdge = (s: Station) => move(s.p, s.n, s.f);
export const backEdge = (s: Station) => move(s.p, s.n, -s.b);

/** Direction a tube leaves its first or last station. */
function outward(st: Station[], end: boolean): Pt {
  const tip = end ? st[st.length - 1] : st[0];
  const order = end ? [...st].reverse() : st;
  const inner = order.find((s) => distance(s.p, tip.p) > 1e-3) ?? tip;
  return unit(inner.p, tip.p);
}

/** Three points that round off an end, listed from the front side to the back side. */
function cap(s: Station, d: Pt, bulge: number): Pt[] {
  if (bulge <= 0) return [];
  const half = (s.f + s.b) / 2;
  const c = move(s.p, s.n, (s.f - s.b) / 2);
  const shoulder = move(c, d, half * bulge * 0.68);
  return [move(shoulder, s.n, half * 0.74), move(c, d, half * bulge), move(shoulder, s.n, -half * 0.74)];
}

/** Closed outline of a tube with round ends. `caps` scales how far the ends bulge (0 = cut flat). */
export function outline(st: Station[], caps: { start?: number; end?: number } = {}): string {
  const last = st[st.length - 1];
  return curve([
    ...st.filter((s) => s.fold !== 1).map(frontEdge),
    ...cap(last, outward(st, true), caps.end ?? 1),
    ...st.filter((s) => s.fold !== -1).reverse().map(backEdge),
    ...cap(st[0], outward(st, false), caps.start ?? 1).reverse(),
  ]);
}

/** Where the light comes from: above, slightly ahead of a figure facing right, and toward the viewer. */
export const LIGHT = { x: 0.4, y: -0.78, z: 0.48 };
const TERMINATOR = 0.2;

/** Edges of the lit band across a round cross-section, in -1 (back) to 1 (front). */
function litBand(n: Pt): [number, number] {
  const s = n.x * LIGHT.x + n.y * LIGHT.y;
  const a = s * s + LIGHT.z * LIGHT.z;
  const root = LIGHT.z * Math.sqrt(Math.max(0, a - TERMINATOR * TERMINATOR));
  const lo = (TERMINATOR * s - root) / a;
  const hi = (TERMINATOR * s + root) / a;
  return [TERMINATOR - lo * s >= 0 ? clamp(lo, -1, 1) : -1, TERMINATOR - hi * s >= 0 ? clamp(hi, -1, 1) : 1];
}

/** The part of a tube that faces away from the light, as a hard-edged cel shadow. */
export function shadow(st: Station[]): string {
  const band = st.map((s) => {
    const [lo, hi] = litBand(s.n);
    const c = move(s.p, s.n, (s.f - s.b) / 2);
    const r = (s.f + s.b) / 2;
    return { fold: s.fold, back: move(c, s.n, -r), lo: move(c, s.n, lo * r), hi: move(c, s.n, hi * r), front: move(c, s.n, r), tb: 1 + lo, tf: 1 - hi };
  });
  const parts: string[] = [];
  const onBack = band.filter((s) => s.fold !== -1);
  const onFront = band.filter((s) => s.fold !== 1);
  if (onBack.some((s) => s.tb > 0.16)) parts.push(curve([...onBack.map((s) => s.back), ...onBack.reverse().map((s) => s.lo)]));
  if (onFront.some((s) => s.tf > 0.16)) parts.push(curve([...onFront.map((s) => s.front), ...onFront.reverse().map((s) => s.hi)]));
  return parts.join('');
}
