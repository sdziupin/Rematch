import type { Drawing } from '../draw';
import type { Eyes, Look, Mouth } from '../face';
import type { ArmPose, Kit } from '../kit';
import { box, ring, spiked, type Dot } from '../pen';

/** Monsters for workouts the athlete built: a body, a face and some headgear picked from the name. */

interface Body {
  points: Dot[];
  face: readonly [x: number, y: number, s: number];
  top: number;
  side: number;
  shoulder: number;
  hip: number;
}

const BODIES: readonly Body[] = [
  { points: [[50, 20], [66, 24], [76, 38], [79, 58], [76, 76], [66, 87], [50, 90], [34, 87], [24, 76], [21, 58], [24, 38], [34, 24]], face: [50, 44, 1.08], top: 21, side: 27, shoulder: 60, hip: 84 },
  { points: [[50, 18], [64, 26], [72, 44], [80, 66], [78, 82], [64, 90], [36, 90], [22, 82], [20, 66], [28, 44], [36, 26]], face: [50, 50, 1.02], top: 20, side: 26, shoulder: 64, hip: 86 },
  { points: box(24, 20, 52, 68, 9), face: [50, 43, 1.1], top: 20, side: 25, shoulder: 58, hip: 84 },
  { points: spiked(50, 55, 36, 36, 17, 0.13), face: [50, 49, 1.08], top: 20, side: 30, shoulder: 60, hip: 84 },
  { points: ring(50, 56, 34, 31, 12), face: [50, 50, 1.16], top: 25, side: 31, shoulder: 60, hip: 82 },
  { points: [[50, 14], [62, 17], [69, 30], [70, 50], [70, 70], [68, 86], [50, 90], [32, 86], [30, 70], [30, 50], [31, 30], [38, 17]], face: [50, 35, 0.98], top: 15, side: 19, shoulder: 54, hip: 85 },
];
const EYES: readonly Eyes[] = ['two', 'two', 'close', 'one', 'odd', 'three', 'wide'];
const LOOKS: readonly Look[] = ['angry', 'angry', 'smug', 'round', 'sleepy'];
const MOUTHS: readonly Mouth[] = ['grin', 'gape', 'fangs', 'tusks', 'zig', 'smirk'];
const ARMS: readonly ArmPose[] = ['hips', 'flex', 'up', 'out', 'down'];
const TOPS = ['horns', 'bull', 'antennas', 'spikes', 'ears', 'tuft', 'band', 'none'] as const;
const SKINS = ['spots', 'belly', 'stripes', 'plain'] as const;

function hash(text: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

export function strayMonster(id: string): Drawing {
  const roll = hash(id);
  const pick = <T,>(from: readonly T[]): T => from[Math.floor(roll() * from.length) % from.length];
  const body = pick(BODIES);
  const eyes = pick(EYES);
  const look = pick(LOOKS);
  const mouth = pick(MOUTHS);
  const arms = pick(ARMS);
  const top = pick(TOPS);
  const skin = pick(SKINS);
  const claws = roll() > 0.6;

  return (k: Kit) => {
    const [fx, fy, fs] = body.face;
    k.crown = [50, body.top - 10, body.side];
    k.legs(10, body.hip, { w: 5.5, size: 1.1 });
    k.arms(arms, body.side, body.shoulder, { w: 5.5, hand: claws ? 'claw' : arms === 'flex' ? 'fist' : 'mitt' });
    const t = body.top;
    if (top === 'horns') k.horns(13, t + 7, 8, -18, 10, -5);
    if (top === 'bull') k.horns(16, t + 10, 18, -12, 10, -8);
    if (top === 'spikes') for (const [dx, h] of [[-13, 13], [0, 17], [13, 13]] as const) k.horn(50 + dx, t + 5, dx * 0.4, -h, 10);
    if (top === 'antennas')
      for (const s of [-1, 1]) {
        k.pen.limb([[50 + s * 8, t + 4], [50 + s * 11, t - 8], [50 + s * 17, t - 12]], 2.4, 'body', null);
        k.pen.solid(ring(50 + s * 18, t - 12, 4, 4, 8), { fill: 'extra' });
      }
    if (top === 'ears') k.pair([[58, t + 3, 1], [70, t - 12, 1], [75, t + 16, 1]], (e) => k.pen.solid(e));
    k.pen.solid(body.points);
    if (skin === 'spots') k.spots([[50 - body.side * 0.72, fy + 30, 4.4], [50 + body.side * 0.7, fy + 26, 3.4], [50 + body.side * 0.42, fy + 36, 2.6]]);
    if (skin === 'belly') k.pen.fill(ring(50, 78, body.side * 0.62, 9, 10), 'belly');
    if (skin === 'stripes') for (const y of [fy + 27, fy + 34]) k.pen.line([[50 - body.side * 0.8, y], [50, y + 3], [50 + body.side * 0.8, y]], 3.2, 'shade');
    if (top === 'tuft') k.pen.solid([[41, t + 6, 1], [39, t - 7, 1], [47, t - 1, 1], [51, t - 13, 1], [55, t - 1, 1], [63, t - 6, 1], [59, t + 6, 1], [50, t + 8]], { fill: 'extra' });
    if (top === 'band') k.hat('band', 50, t + 9, body.side / 20);
    k.face(fx, fy, fs, { eyes, look, mouth });
  };
}
