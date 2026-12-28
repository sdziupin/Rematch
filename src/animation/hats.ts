import type { HatId } from '../content/hats';
import { Pen, box, puffs, ring, type Dot, type SolidOptions, type Tone as PenTone } from '../monsters/pen';
import type { Shape, Tone } from './figure';
import { RAD, clamp, mix, type Pt } from './geometry';

/**
 * What the hero can wear on his head. Hats are drawn with the monsters' pen in the head's own
 * frame: origin at the centre of the skull, x toward the face, y down, one unit per view box
 * unit. The crown is at y = -7 and the brows at y = -2.2. Outlines are given for a face that
 * looks at the viewer and for a profile; anything in between is a blend, like the head itself.
 */
export interface HatPose {
  at: Pt;
  /** Direction from the neck to the crown, skeleton degrees. */
  deg: number;
  yaw: number;
  /** Where the motion is in its cycle, for the parts that move by themselves. */
  t: number;
  small: boolean;
  ink: number;
}

export interface HatDrawing {
  /** Behind the head, over the shoulders. */
  back: Shape[];
  front: Shape[];
}

/** Six named colours are enough for any of them: main, trim and light, each with its shadow. */
interface HatLook {
  hat: string;
  hatShade: string;
  hatTrim: string;
  hatTrimShade: string;
  hatLight: string;
  hatLightShade: string;
}

const LIGHT = { hatLight: '#FFFFFF', hatLightShade: '#C6CAD8' };

export const HAT_LOOKS: Record<HatId, HatLook> = {
  headband: { hat: '#FF4D5A', hatShade: '#C42F45', hatTrim: '#FF4D5A', hatTrimShade: '#C42F45', ...LIGHT },
  party: { hat: '#8C5BFF', hatShade: '#6338CC', hatTrim: '#FFD84A', hatTrimShade: '#D9A41E', ...LIGHT },
  cone: { hat: '#FF7A2F', hatShade: '#CF5218', hatTrim: '#FF7A2F', hatTrimShade: '#CF5218', ...LIGHT },
  chef: { hat: '#FFFFFF', hatShade: '#C6CAD8', hatTrim: '#FFFFFF', hatTrimShade: '#C6CAD8', ...LIGHT },
  cat: { hat: '#FFAA4F', hatShade: '#D67F26', hatTrim: '#FF9FB8', hatTrimShade: '#D9708E', ...LIGHT },
  viking: { hat: '#A3AEC4', hatShade: '#6F7A94', hatTrim: '#C98A3C', hatTrimShade: '#94601F', hatLight: '#F7E9C8', hatLightShade: '#CDB486' },
  duck: { hat: '#FFD33D', hatShade: '#DFA01C', hatTrim: '#FF8A2B', hatTrimShade: '#D0621A', ...LIGHT },
  propeller: { hat: '#F0453F', hatShade: '#B72C33', hatTrim: '#3E8BFF', hatTrimShade: '#2A63C4', hatLight: '#FFD84A', hatLightShade: '#D9A41E' },
  top: { hat: '#474B6E', hatShade: '#2C2F4A', hatTrim: '#E5484D', hatTrimShade: '#AC2E35', ...LIGHT },
  crown: { hat: '#FFC93C', hatShade: '#D4931A', hatTrim: '#E5484D', hatTrimShade: '#AC2E35', ...LIGHT },
  plant: { hat: '#DB7549', hatShade: '#A9502C', hatTrim: '#57BD70', hatTrimShade: '#2F8750', ...LIGHT },
  hair: { hat: '#B5632F', hatShade: '#7C3E1C', hatTrim: '#E8A062', hatTrimShade: '#B5632F', ...LIGHT },
};

/** How far each one stands above the crown, so a frame can make room for it. */
export const HAT_RISE: Record<HatId, number> = { headband: 0, party: 9.6, cone: 9.4, chef: 8.8, cat: 4.4, viking: 7.4, duck: 8, propeller: 4.8, top: 9, crown: 5.6, plant: 9.4, hair: 4.2 };

const TONES: Partial<Record<PenTone, Tone>> = {
  ink: 'ink', pupil: 'ink', body: 'hat', shade: 'hatShade', extra: 'hatTrim', extraShade: 'hatTrimShade', belly: 'hatLight', bellyShade: 'hatLightShade', white: 'white', whiteShade: 'hatLightShade', fx: 'white',
};

interface Turned {
  /** Blends the front view into the profile. */
  mix(front: number, profile: number): number;
  dots(front: readonly Dot[], profile: readonly Dot[]): Dot[];
  /** Skull edge at a height: behind (negative) and in front. */
  edge(y: number): [back: number, front: number];
  /** -1 to 1, `n` times per cycle of the motion. */
  sway(n?: number, phase?: number): number;
  t: number;
  small: boolean;
}

/** Half-widths of the skull from the crown down: front view, then the two sides of the profile. */
const LEVELS = [-6.95, -6.2, -5.4, -4.6, -3.8, -3, -2, -1, 0];
const HALF = [0.6, 2.9, 3.95, 4.5, 4.8, 5.02, 5.14, 5.15, 5.08];
const AHEAD = [0.6, 2.75, 3.95, 4.65, 4.9, 5.1, 5.3, 5.15, 4.93];
const BEHIND = [1.2, 3.4, 4.5, 5.2, 5.6, 5.8, 5.95, 5.99, 5.8];

const level = (table: number[], y: number) => {
  const i = clamp(LEVELS.findIndex((l) => l >= y), 1, LEVELS.length - 1);
  return mix(table[i - 1], table[i], clamp((y - LEVELS[i - 1]) / (LEVELS[i] - LEVELS[i - 1]), 0, 1));
};

type Draw = (pen: Pen, v: Turned) => void;
const flat: SolidOptions = { shade: null };

/** A cap that hugs the skull down to `rim`, `rise` above the crown. */
const dome = (v: Turned, rim: number, rise: number, fat = 0.35): Dot[] => {
  const [b, f] = v.edge(rim);
  const [bu, fu] = v.edge(rim - 1.9);
  const mid = v.mix(0, -0.2);
  return [[b - fat, rim, 1], [bu - fat * 0.8, rim - 1.9], [mid - 3.1, -6.6 - rise * 0.62], [mid, -7 - rise], [mid + 3.1, -6.6 - rise * 0.62], [fu + fat * 0.8, rim - 1.9], [f + fat, rim, 1], [mid, rim + 0.6]];
};

const leaf = (x: number, y: number, len: number, half: number, deg: number): Dot[] => {
  const cos = Math.cos(deg * RAD);
  const sin = Math.sin(deg * RAD);
  return ([[0, 0, 1], [half, -len * 0.45], [half * 0.5, -len * 0.82], [0, -len, 1], [-half * 0.5, -len * 0.82], [-half, -len * 0.45]] as Dot[]).map(([dx, dy, c]): Dot => [x + dx * cos - dy * sin, y + dx * sin + dy * cos, c]);
};

const HATS: Record<HatId, { back?: Draw; front: Draw }> = {
  headband: {
    back(p, v) {
      const x = v.edge(-2.4)[0] + 0.8;
      const y = v.mix(-3.6, -1.9);
      const s = v.sway();
      p.solid([[x, y - 0.5, 1], [x - 3, y - 1.7 - s * 0.5], [x - 6.4, y - 1.2 - s * 1.3, 1], [x - 5.6, y + 0.6 - s * 1.2, 1], [x - 2.8, y + 0.2 - s * 0.4], [x, y + 0.7, 1]], flat);
      p.solid([[x, y - 0.3, 1], [x - 2.4, y + 0.9 - s * 0.4], [x - 5, y + 2.7 - s, 1], [x - 4, y + 4.1 - s * 0.9, 1], [x - 1.8, y + 2.3 - s * 0.3], [x, y + 1, 1]]);
    },
    front(p, v) {
      const low = v.mix(-2.75, -0.95);
      const [b] = v.edge(low);
      const [bu] = v.edge(low - 1.9);
      const [, f] = v.edge(-2.8);
      const [, fu] = v.edge(-4.7);
      p.solid([[b - 0.25, low, 1], [v.mix(0, -0.6), v.mix(-2.45, -2.1)], [f + 0.25, -2.8, 1], [fu + 0.25, -4.75, 1], [v.mix(0, -0.6), v.mix(-4.5, -4.1)], [bu - 0.25, low - 1.95, 1]], { lit: [3, -4.6, 0.86] });
      if (v.small) return;
      const x = v.mix(-4.6, b + 0.4);
      if (v.mix(0, 1) > 0.35) p.solid(ring(x, low - 0.9, 0.95, 1.2, 7));
    },
  },
  party: {
    front(p, v) {
      const c = v.mix(0.5, 0.1);
      p.turned(v.mix(9, 5), c, -5.6, () => {
        p.solid([[c - 3.7, -5.5, 1], [c, -15, 1], [c + 3.7, -5.5, 1], [c, -4.5]], { lit: [c + 0.9, -9, 0.84] });
        for (const [y, w] of [[-7.6, 2.8], [-10.6, 1.62]] as const) p.line([[c - w, y], [c, y + 0.8], [c + w, y]], 1.05, 'extra');
        p.solid(ring(c, -15.2, 1.7, 1.7, 8, (i) => (i % 2 ? 0.86 : 1.1)), { fill: 'extra', shade: null });
      });
      // The elastic that never fitted anybody.
      if (!v.small && v.mix(0, 1) > 0.4) p.line([[c - 3, -5], [c - 4, -1.6], [c - 3.2, 2.2], [c - 0.4, 5]], 0.28);
    },
  },
  cone: {
    front(p, v) {
      const c = v.mix(0, -0.2);
      p.turned(v.mix(-5, -4), c, -5.4, () => {
        p.solid([[c - 4, -6.4, 1], [c - 1.1, -16, 1], [c, -16.4], [c + 1.1, -16, 1], [c + 4, -6.4, 1], [c, -5.8]], { lit: [c + 1.2, -10, 0.84] });
        p.fill([[c - 3, -9.4, 1], [c, -8.8], [c + 3, -9.4, 1], [c + 2.1, -12.4, 1], [c, -11.9], [c - 2.1, -12.4, 1]], 'whiteShade');
        p.fill([[c - 1.7, -9.05, 1], [c, -8.8], [c + 3, -9.4, 1], [c + 2.1, -12.4, 1], [c, -11.9], [c - 1.2, -12.1, 1]], 'white');
        p.solid([[c - 6.3, -4.9, 1], [c + 6.3, -4.9, 1], [c + 5.2, -6.9, 1], [c - 5.2, -6.9, 1]], { lit: [c + 2, -6.8, 0.8] });
      });
    },
  },
  chef: {
    front(p, v) {
      const c = v.mix(0, -0.3);
      const lean = v.mix(0, -1.4);
      p.solid(puffs(c + lean, -11, [[c + lean - 4, -10.8, 3.5], [c + lean - 0.4, -12.6, 3.6], [c + lean + 3.7, -11, 3.4], [c, -8.8, 4.2]], 40), { fill: 'white', lit: [c + 2, -12, 0.86] });
      const [b, f] = v.edge(-3.6);
      p.solid([[b - 0.3, -3.5, 1], [c, -3], [f + 0.3, -3.6, 1], [f + 0.1, -7.6, 1], [c, -7.2], [b + 0.1, -7.6, 1]], { fill: 'white', lit: [c + 2.6, -5.8, 0.88] });
      if (!v.small) for (const x of [-2.9, -0.9, 1.1, 3.1]) p.line([[c + x, -4.2], [c + x, -6.4]], 0.34, 'whiteShade');
    },
  },
  cat: {
    back(p, v) {
      p.solid(v.dots([[1.5, -5.4, 1], [2.6, -7.6], [5, -10.6, 1], [5.6, -7.4], [5.2, -3.6, 1]], [[1, -5.6, 1], [2, -8.4], [4.4, -10.4, 1], [4.7, -7.4], [4.2, -4, 1]]));
      if (v.mix(0, 1) < 0.35) p.solid(nearEar(v));
    },
    front(p, v) {
      if (v.mix(0, 1) >= 0.35) p.solid(nearEar(v));
      if (!v.small) {
        p.fill(v.dots([[-4.6, -5.6], [-4.8, -9, 1], [-3, -6.8]], [[-1.7, -6.8], [-1.2, -9.4, 1], [0.6, -6.9]]), 'extra');
        if (v.mix(0, 1) < 0.7) p.fill(v.dots([[3, -6.8], [4.8, -9, 1], [4.6, -5.6]], [[2.6, -7.2], [4, -9, 1], [4.1, -6.4]]), 'extra');
        for (const [y, dy] of [[2.2, -0.7], [3.2, 0.5]] as const) {
          p.line(v.dots([[-2.2, y], [-6.6, y + dy]], [[2.2, y], [-1.2, y + dy]]), 0.3);
          if (v.mix(0, 1) < 0.5) p.line([[2.4, y], [v.mix(6.6, 5.4), y + dy]], 0.3);
        }
      }
      // From ear to ear over the crown. The far half slips out of sight as the head turns.
      const end = 90 - clamp(v.mix(0, 1) / 0.42, 0, 1) * 82;
      const wide = v.mix(5.25, 0.5);
      p.limb(
        Array.from({ length: 8 }, (_, i): Dot => {
          const a = mix(-90, end, i / 7) * RAD;
          return [v.mix(0, -0.5) + wide * Math.sin(a), v.mix(-1.4, -2.2) - v.mix(5.8, 5) * Math.cos(a)];
        }),
        1.05,
        'body',
        null,
      );
    },
  },
  viking: {
    back(p, v) {
      p.solid(v.dots([[4.4, -4, 1], [8.2, -4.6], [10.8, -8.6], [10.4, -12.8, 1], [8.8, -9], [4.6, -7.6, 1]], [[5, -6, 1], [5.4, -8.8], [6.4, -11], [8.2, -13.6, 1], [3.2, -11.4], [1.2, -6, 1]]), { fill: 'belly' });
      if (v.mix(0, 1) < 0.35) p.solid(nearHorn(v), { fill: 'belly' });
    },
    front(p, v) {
      p.solid(dome(v, -3.1, 1.9, 0.5), { lit: [2.2, -6, 0.86] });
      const c = v.mix(0, -0.4);
      if (!v.small) p.line([[c, -8.8], [c, -4.4]], 0.9, 'shade');
      const [b, f] = v.edge(-3);
      p.solid([[b - 0.7, -2.4, 1], [c, -1.9], [f + 0.7, -2.7, 1], [f + 0.6, -4.5, 1], [c, -4], [b - 0.6, -4.3, 1]], { fill: 'extra', lit: [2.4, -3.8, 0.86] });
      if (!v.small) for (const x of [-3.4, -0.6, 2.2]) p.oval(c + x + 0.5, -3.1, 0.42, 0.42, 'belly');
      if (v.mix(0, 1) >= 0.35) p.solid(nearHorn(v), { fill: 'belly' });
    },
  },
  duck: {
    front(p, v) {
      const c = v.mix(-0.6, -0.6);
      p.turned(v.sway(2) * 3.5, c, -6.6, () => {
        p.solid([[c - 3.6, -8], [c - 5.4, -11, 1], [c - 2.6, -10.2], [c + 0.8, -10.2], [c + 3.8, -9.4], [c + 3.9, -7.2], [c + 1.6, -5.8], [c - 2, -5.9]], { lit: [c + 1.4, -9.2, 0.84] });
        p.solid([[c + 3.6, -13.2, 1], [c + 6.6, -12.4], [c + 6.2, -11.4], [c + 3.6, -11.2, 1]], { fill: 'extra', shade: null });
        p.solid(ring(c + 1.9, -12.2, 2.6, 2.5, 9), { lit: [c + 2.7, -13, 0.86] });
        p.oval(c + 2.9, -12.8, 0.44, 0.62, 'ink');
        if (!v.small) p.line([[c - 2.4, -8.4], [c - 0.6, -7.4], [c + 1, -8.6]], 0.5, 'shade');
      });
    },
  },
  propeller: {
    front(p, v) {
      const c = v.mix(0, -0.2);
      // Five turns a rep, whatever the rep is.
      const turn = Math.cos(v.t * 10 * Math.PI);
      if (!v.small) p.oval(c, -11, 5.6, 1, 'white', { opacity: 0.2 });
      p.line([[c, -8], [c, -11]], 1);
      for (const s of [1, -1]) {
        const l = 5.6 * turn * s;
        p.solid([[c, -11, 1], [c + l * 0.55, -12], [c + l, -11.3], [c + l * 0.6, -10.5]], { fill: 'belly', ...flat, ink: 0.8 });
      }
      p.solid(dome(v, -3.4, 0.9), { lit: [2, -6, 0.87] });
      p.fill([[c - 1.9, -3.05, 1], [c - 1.7, -5.8], [c, -7.7, 1], [c + 1.9, -5.8], [c + 2.2, -3.05, 1]], 'extra');
      const [, f] = v.edge(-3.4);
      p.solid(v.dots([[-3.8, -3.5, 1], [0, -3.1], [3.8, -3.5, 1], [2.8, -1.9], [0, -1.4], [-2.8, -1.9]], [[1.6, -3.4, 1], [f - 0.4, -4, 1], [f + 2.2, -3.4], [f + 3.6, -2.5], [f + 1, -2.3], [2.6, -2.6]]), { fill: 'extra' });
      p.solid(ring(c, -8, 0.9, 0.8, 7), { fill: 'belly', ...flat, ink: 0.8 });
    },
  },
  top: {
    front(p, v) {
      const c = v.mix(0, -0.3);
      p.turned(v.mix(7, 5), c, -5.6, () => {
        p.solid([[c - 4.1, -5.4, 1], [c - 4.7, -14.6, 1], [c, -15.4], [c + 4.7, -14.6, 1], [c + 4.1, -5.4, 1]], { lit: [c + 2, -11, 0.84] });
        p.fill([[c - 4.1, -6, 1], [c, -5.4], [c + 4.1, -6, 1], [c + 4.25, -8.4, 1], [c, -7.8], [c - 4.25, -8.4, 1]], 'extra');
        p.solid([[c - 7.2, -5.6], [c - 4, -6.3, 1], [c, -5.7], [c + 4, -6.3, 1], [c + 7.2, -5.6], [c + 4.2, -4.3], [c - 4.2, -4.3]], { lit: [c + 2, -5.8, 0.86] });
      });
    },
  },
  crown: {
    back(p, v) {
      const c = v.mix(0, -0.3);
      p.solid([[c - 5, -5, 1], [c - 3.4, -9.4, 1], [c - 1.4, -7, 1], [c + 1.4, -9.8, 1], [c + 3.2, -7, 1], [c + 5, -9, 1], [c + 5, -5, 1]], { fill: 'shade' });
    },
    front(p, v) {
      const c = v.mix(0, -0.3);
      p.solid([[c - 5, -4.4, 1], [c - 6, -10, 1], [c - 3.2, -7.6, 1], [c, -11.4, 1], [c + 3.2, -7.6, 1], [c + 6, -10, 1], [c + 5, -4.4, 1], [c, -3.8]], { lit: [c + 1.8, -6.6, 0.87] });
      for (const [x, y] of [[-6, -10.4], [0, -11.9], [6, -10.4]] as const) p.solid(ring(c + x, y, 0.95, 0.95, 7), { ...flat, ink: 0.8 });
      if (!v.small) for (const [x, r] of [[-3, 0.62], [0.1, 0.9], [3.2, 0.62]] as const) p.oval(c + x, -5.9, r, r * 1.1, 'extra', { ink: true });
    },
  },
  plant: {
    front(p, v) {
      const c = v.mix(0, -0.3);
      const s = v.sway();
      p.turned(v.sway(1, 0.25) * 2, c, -6.6, () => {
        for (const [deg, len, half] of [[-66, 5.6, 1.5], [62, 5.8, 1.5], [-32, 6.8, 1.6], [30, 6.6, 1.6], [-2, 7, 1.7]] as const) {
          const a = deg + s * (3 + Math.abs(deg) * 0.06);
          p.solid(leaf(c + deg * 0.02, -9.4, len, half, a), { fill: 'extra' });
          if (!v.small) p.line([[c + deg * 0.02, -9.4], [c + deg * 0.02 + Math.sin(a * RAD) * len * 0.72, -9.4 - Math.cos(a * RAD) * len * 0.72]], 0.34, 'extraShade');
        }
        p.solid([[c - 3.4, -9.4, 1], [c + 3.4, -9.4, 1], [c + 2.6, -5.8], [c - 2.6, -5.8]], { lit: [c + 1.4, -8.4, 0.85] });
        p.solid(box(c - 4, -10.6, 8, 1.9, 0.5), { lit: [c + 1.6, -10.2, 0.88] });
      });
    },
  },
  hair: {
    back(p, v) {
      const s = v.sway();
      const w = v.sway(1, 0.3);
      p.solid(
        v.dots(
          [[0, -8.4], [-5.6, -6.6], [-7.4, -1], [-7.4, 4.4], [-9.2 + s * 0.6, 9.8, 1], [-5.4, 8.8], [-3.4 + s * 0.5, 11, 1], [0, 8.4], [3.4 + s * 0.5, 11, 1], [5.4, 8.8], [9.2 + s * 0.6, 9.8, 1], [7.4, 4.4], [7.4, -1], [5.6, -6.6]],
          [[0, -8.4], [-5, -8], [-8.2, -4], [-8.8, 0.8], [-12.6 - s, 5.4 - w, 1], [-9.4, 6], [-11.4 - s * 1.2, 11.2 - w, 1], [-7, 9.2], [-6.4 - s * 0.8, 13, 1], [-3.2, 8.6], [-1.4, 9.6, 1], [-0.6, 4], [0, -1], [1, -6]],
        ),
        { lit: [-1, -3, 0.9] },
      );
      if (!v.small) p.line(v.dots([[-5.8, 0], [-6, 4], [-6.6, 7.6]], [[-6.8, -1], [-7.6, 4], [-9.2 - s, 8.6]]), 0.5, 'extra');
    },
    front(p, v) {
      p.solid(
        v.dots(
          [[-5.4, 0.6, 1], [-6.4, -3.4], [-5, -8], [-1.2, -10.4], [3.4, -10], [6.4, -6.6], [5.9, -1.2], [5.4, 0.4, 1], [4.6, -2.4], [2.6, -3.7], [-0.4, -4.6], [-2.6, -5.8, 1], [-4.2, -3.2]],
          [[-4.6, 3.4, 1], [-7, -1.6], [-6.6, -6.6], [-2.6, -10], [3, -11], [7.2, -9], [7.4, -5.6], [5.4, -3.4, 1], [4.6, -5], [2.6, -4.8], [0.9, -3.2], [0.6, 0.6, 1], [-1.2, -1.2]],
        ),
        { lit: [1.6, -6.6, 0.9] },
      );
      if (v.small) return;
      p.line(v.dots([[-2.2, -6.6], [0.6, -7.6], [3.8, -6.2], [5.2, -3.4]], [[-4.6, -5.6], [-1, -8.6], [3, -8.8], [5.8, -6.6]]), 0.62, 'extra');
      p.line(v.dots([[-3.4, -7.4], [-5, -5], [-5.2, -2.4]], [[-5.2, -4], [-3, -6], [0, -6.6]]), 0.5, 'shade');
    },
  },
};

const nearEar = (v: Turned): Dot[] => v.dots([[-5.2, -3.6, 1], [-5.6, -7.4], [-5, -10.6, 1], [-2.6, -7.6], [-1.5, -5.4, 1]], [[-2.7, -5.4, 1], [-2.6, -8], [-1.3, -11.4, 1], [0.7, -8.4], [1.7, -5.6, 1]]);
const nearHorn = (v: Turned): Dot[] => v.dots([[-4.6, -7.6, 1], [-8.8, -9], [-10.4, -12.8, 1], [-10.8, -8.6], [-8.2, -4.6], [-4.4, -4, 1]], [[1.6, -4.4, 1], [0.8, -10.4], [2, -14.4, 1], [-2, -12.4], [-3.7, -8.6], [-2.4, -4.2, 1]]);

export function buildHat(id: HatId, h: HatPose): HatDrawing {
  const k = clamp(Math.abs(h.yaw), 0, 90) / 90;
  const side = h.yaw < 0 ? -1 : 1;
  const up = { x: Math.sin(h.deg * RAD), y: Math.cos(h.deg * RAD) };
  // The same frame as the head's, with y pointing down.
  const across = { x: -up.y * side, y: up.x * side };
  const map = (x: number, y: number): Pt => ({ x: h.at.x + across.x * x - up.x * y, y: h.at.y + across.y * x - up.y * y });
  const v: Turned = {
    mix: (front, profile) => mix(front, profile, k),
    dots: (front, profile) => front.map(([x, y, c], i): Dot => [mix(x, profile[i][0], k), mix(y, profile[i][1], k), c]),
    edge: (y) => [-mix(level(HALF, y), level(BEHIND, y), k), mix(level(HALF, y), level(AHEAD, y), k)],
    sway: (n = 1, phase = 0) => Math.sin((h.t * n + phase) * 2 * Math.PI),
    t: h.t,
    small: h.small,
  };
  const draw = (part?: Draw): Shape[] => {
    if (!part) return [];
    const pen = new Pen(map, h.small, h.ink * 0.92);
    part(pen, v);
    return pen.out.map((s) => ({ ...s, fill: s.fill && TONES[s.fill], stroke: s.stroke && TONES[s.stroke] }) as Shape);
  };
  return { back: draw(HATS[id].back), front: draw(HATS[id].front) };
}
