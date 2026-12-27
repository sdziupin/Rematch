import type { Kit } from '../kit';
import { box, puffs, ring, type Dot, type Tone } from '../pen';
import { hulk } from './rocks';

/** Household objects with a grudge, food, and the people from the gym. */

const HEART: Dot[] = [[50, 30, 1], [57, 19], [72, 15], [86, 25], [87, 43], [76, 62], [50, 86, 1], [24, 62], [13, 43], [14, 25], [28, 15], [43, 19]];

export const THINGS = {
  vortex(k: Kit) {
    k.crown = [50, 10, 28];
    k.arms('hips', 29, 54, { w: 5.5 });
    for (const x of [30, 62]) k.pen.solid(box(x, 86, 8, 6, 1), { fill: 'extraShade', shade: null });
    k.pen.solid(box(20, 12, 60, 77, 5), { lit: [62, 40, 0.92] });
    k.pen.fill([[22.6, 15, 1], [77.4, 15, 1], [77.4, 23, 1], [22.6, 23, 1]], 'light');
    k.pen.line([[21, 24], [79, 24]], 1.4);
    k.pen.oval(70, 19, 2.8, 2.8, 'tongue', { ink: true });
    k.pen.oval(61, 19, 1.7, 1.7, 'hot', { ink: true });
    k.pen.solid(box(26, 17, 17, 4.4, 1), { fill: 'pupil', shade: null, ink: 0.5 });
    k.face(50, 36, 1.02, { look: 'angry', mouth: 'off' });
    k.pen.solid(ring(50, 66, 20.5, 19.5, 12), { fill: 'whiteShade', shade: null });
    k.pen.solid(ring(50, 66, 15.6, 15, 11), { fill: 'extra', ink: 0.7 });
    if (k.out) k.face(50, 63, 0.8, { eyes: 'none', mouth: 'gape', drop: 0 });
    else {
      k.pen.line([[37, 62], [45, 55], [58, 57], [61, 67], [53, 74], [44, 70], [46, 63], [53, 63]], 2.6, 'white');
      k.pen.solid([[55, 70, 1], [61, 66, 1], [64, 72], [59, 77], [52, 77, 1], [53, 73, 1]], { fill: 'tongue', shade: null, ink: 0.6 });
    }
  },
  inferno(k: Kit) {
    k.crown = [50, 6, 28];
    k.fire(50, 48, 60, 45, 'extra');
    k.arms('up', 34, 62, { w: 6, hand: 'fist' });
    k.pen.solid([[12, 47, 1], [3, 30, 1], [10, 26, 1], [21, 45, 1]], { fill: 'shade', shade: null });
    for (const x of [28, 72]) k.pen.solid(ring(x, 88, 5, 5, 8), { fill: 'pupil', shade: null });
    k.pen.solid([[13, 50, 1], [87, 50, 1], [80, 87, 1], [20, 87, 1]], { lit: [64, 60, 0.9] });
    k.pen.solid(box(9, 44, 82, 8, 2));
    if (!k.small) for (const x of [22, 78]) k.pen.line([[x, 57], [50 + (x - 50) * 0.92, 81]], 2, 'shade');
    k.face(50, 61, 1.1, { look: 'angry', mouth: 'gape', drop: 14, bite: 0.95 });
  },
  fuse(k: Kit) {
    k.crown = [48, 14, 26];
    k.legs(10, 82, { w: 5, tone: 'extra' });
    k.arms('hips', 27, 58, { w: 5, tone: 'extra' });
    k.pen.limb([[56, 28], [62, 14], [74, 14], [80, 20]], 3, 'whiteShade', null);
    k.star(82, 19, 8, 'hot', 10);
    k.pen.solid(ring(82, 19, 2.8, 2.8, 7), { fill: 'white', shade: null, ink: 0 });
    k.pen.solid([[46, 22, 1], [62, 25, 1], [60, 34, 1], [44, 31, 1]]);
    k.pen.solid(ring(48, 57, 30, 30, 12));
    k.pen.fill(ring(62, 41, 4.6, 6.4, 8), 'light');
    k.face(48, 54, 1.08, { look: 'angry', mouth: 'grin' });
  },
  pulse(k: Kit) {
    k.crown = [50, 12, 28];
    k.legs(9, 76, { w: 5, foot: 'white', size: 1.25 });
    k.arms('guard', 33, 50, { w: 5, side: 1 });
    k.arms('hips', 33, 50, { w: 5, side: -1 });
    k.pen.solid(HEART, { lit: [62, 36, 0.88] });
    k.pen.solid([[14.6, 27, 1], [32, 31], [50, 32], [68, 31], [85.4, 27, 1], [87, 34, 1], [68, 38.6], [50, 39.6], [32, 38.6], [13, 34, 1]], { fill: 'white', ink: 0.7 });
    k.face(50, 49, 1.02, { eyes: 'close', look: 'round', mouth: 'grin', drop: 15.5 });
  },
  ufo(k: Kit) {
    k.crown = [50, 6, 18];
    const down = k.mood === 'ko' || k.mood === 'sleep';
    const y = down ? 22 : 0;
    if (!down) {
      k.pen.fill([[36, 62, 1], [64, 62, 1], [82, 93, 1], [18, 93, 1]], 'hot', 0.26);
      k.pen.fill([[42, 62, 1], [58, 62, 1], [67, 93, 1], [33, 93, 1]], 'hot', 0.3);
      if (!k.small) for (const [x, ty] of [[38, 80], [62, 74], [52, 86]] as const) k.star(x, ty, 2.6, 'white');
    } else for (const [x, d] of [[30, -5], [70, 5]] as const) k.pen.limb([[x, 76], [x + d, 90]], 4, 'shade', null);
    // The pilot, then the glass over it.
    k.pen.solid([[50, 9 + y], [63, 12 + y], [70, 24 + y], [66, 38 + y], [50, 48 + y], [34, 38 + y], [30, 24 + y], [37, 12 + y]], { fill: 'extra', lit: [60, 24 + y, 0.88] });
    k.face(50, 21.5 + y, 0.86, { eyes: 'two', look: 'smug', mouth: 'smirk', drop: 13 });
    k.pen.line([[27, 47 + y], [24, 28 + y], [32, 12 + y], [50, 5 + y], [68, 12 + y], [76, 28 + y], [73, 47 + y]], 2.2, 'fx');
    if (!k.small) k.pen.line([[66, 14 + y], [71, 24 + y]], 3, 'white', 0.8);
    k.pen.solid([[4, 53 + y], [22, 44 + y], [50, 41 + y], [78, 44 + y], [96, 53 + y], [80, 62 + y], [50, 67 + y], [20, 62 + y]], { lit: [60, 46 + y, 0.88] });
    k.pen.line([[7, 53.5 + y], [28, 57 + y], [50, 58 + y], [72, 57 + y], [93, 53.5 + y]], 1.4);
    for (const x of [22, 36, 50, 64, 78]) k.pen.oval(x, 61 + y - Math.abs(x - 50) * 0.09, 2.5, 2.2, k.out ? 'shade' : 'hot', { ink: true });
  },
  jackpot(k: Kit) {
    k.crown = [50, 6, 26];
    const pulled = k.mood === 'hurt' || k.mood === 'ko';
    k.pen.limb(pulled ? [[80, 58], [90, 62], [92, 76]] : [[80, 58], [91, 54], [92, 34]], 3.6, 'whiteShade', null);
    k.pen.solid(ring(92, pulled ? 78 : 31, 5.4, 5.4, 9), { fill: 'tongue' });
    k.arms('hips', 29, 62, { w: 5, side: -1 });
    k.pen.solid([[22, 24, 1], [30, 10], [50, 5], [70, 10], [78, 24, 1]], { fill: 'extra' });
    for (const [x, y] of [[31, 17], [40, 12], [50, 10.4], [60, 12], [69, 17]] as const) k.pen.oval(x, y, 2.3, 2.3, k.out ? 'shade' : 'white', { ink: true });
    k.pen.solid(box(19, 22, 62, 70, 4), { lit: [62, 46, 0.92] });
    k.pen.solid(box(25, 29, 50, 26, 2), { fill: 'white', shade: null });
    k.pen.fill([[26.6, 30.6, 1], [73.4, 30.6, 1], [73.4, 35, 1], [26.6, 35, 1]], 'whiteShade');
    for (const x of [42, 58]) k.pen.line([[x, 30], [x, 54]], 1.8);
    if (k.out) k.pen.line([[46, 38, 1], [54, 48, 1]], 2.6, 'tongue');
    k.pen.line(k.out ? [[54, 38, 1], [46, 48, 1]] : [[45.6, 37, 1], [54.4, 37, 1], [48.4, 49.4, 1]], 3, 'tongue');
    k.face(50, 42.5, 0.98, { eyes: 'wide', look: 'angry', mouth: 'off' });
    k.pen.solid(box(27, 62, 46, 20, 3), { fill: 'shade', shade: null });
    k.face(50, 70, 1.06, { eyes: 'none', mouth: 'grin', drop: 1 });
    k.pen.solid(box(22, 86, 56, 6, 1), { fill: 'extra', shade: null });
  },
  teapot(k: Kit) {
    k.crown = [48, 16, 22];
    k.pen.scaled(0.92, 44, 92, () => {
      k.legs(10, 82, { w: 5.4, size: 1.05 });
      // Handle on one side, spout on the other.
      k.pen.line([[25, 42], [10, 40], [5, 54], [12, 68], [27, 70]], 8.4);
      k.pen.line([[25, 42], [10, 40], [5, 54], [12, 68], [27, 70]], 4.4, 'extra');
      k.pen.solid([[72, 56, 1], [84, 50], [87, 38], [93, 31, 1], [101, 35, 1], [98, 48], [90, 66], [74, 76, 1]]);
      const boiling = k.mood === 'idle' || k.mood === 'laugh' || k.mood === 'hurt';
      if (boiling && !k.small) {
        k.pen.line([[95, 27], [92, 21], [97, 15], [94, 8]], 2.4, 'fx');
        k.pen.line([[101, 28], [100, 22], [104, 17]], 2, 'fx', 0.7);
      }
      k.pen.solid([[50, 25], [68, 28], [79, 42], [80, 60], [72, 78], [50, 87], [28, 78], [20, 60], [21, 42], [32, 28]], { lit: [62, 46, 0.88] });
      const lift = k.mood === 'hurt' ? 7 : k.mood === 'laugh' ? 3 : 0;
      k.pen.solid([[29, 30 - lift, 1], [37, 20 - lift], [50, 17 - lift], [63, 20 - lift], [71, 30 - lift, 1], [50, 33 - lift]], { fill: 'extra' });
      k.pen.solid(ring(50, 14 - lift, 4.6, 4.4, 8), { fill: 'extra' });
      if (!k.small) for (const [x, y] of [[33, 70], [50, 77], [67, 70]] as const) k.pen.oval(x, y, 2.6, 2.6, 'belly');
      k.face(49, 49, 1.04, { look: 'smug', mouth: 'moustache', cheeks: true });
    });
  },
  toaster(k: Kit) {
    k.crown = [50, 12, 28];
    const pop = k.mood === 'hurt' || k.mood === 'laugh' ? -9 : k.mood === 'sleep' ? 11 : 0;
    k.pen.limb([[18, 80], [8, 83], [6, 90], [-2, 90]], 2, 'shade', null);
    for (const [x, d] of [[36, -5], [62, 5]] as const) {
      k.pen.turned(d, x, 40, () => {
        k.pen.solid([[x - 13, 46, 1], [x - 13, 22 + pop], [x - 16, 16 + pop], [x - 10, 9 + pop], [x, 8 + pop], [x + 10, 9 + pop], [x + 16, 16 + pop], [x + 13, 22 + pop], [x + 13, 46, 1]], { fill: 'extra' });
        k.pen.fill([[x - 9, 46, 1], [x - 9.4, 22 + pop], [x - 10, 15 + pop], [x, 12.4 + pop], [x + 10, 15 + pop], [x + 9.4, 22 + pop], [x + 9, 46, 1]], 'belly');
      });
    }
    k.legs(20, 84, { w: 5.6, foot: 'extra', size: 1 });
    k.pen.solid([[24, 37], [50, 35], [76, 37], [87, 46], [88, 78], [82, 86], [50, 87], [18, 86], [12, 78], [13, 46]], { lit: [64, 52, 0.92] });
    k.pen.line([[24, 42], [50, 40.4], [76, 42]], 2.6);
    const lever = k.mood === 'sleep' || k.mood === 'ko' ? 72 : 52 + pop * 0.4;
    k.pen.limb([[88, lever], [96, lever]], 5, 'tongue', null);
    if (!k.small) k.pen.line([[20, 80], [80, 80]], 1.4, 'shade');
    k.face(50, 57, 1.02, { look: 'angry', mouth: 'grin' });
  },
  bathtub(k: Kit) {
    k.crown = [50, 14, 30];
    for (const s of [-1, 1] as const) k.pen.solid([[50 + s * 20, 78, 1], [50 + s * 32, 78, 1], [50 + s * 36, 88], [50 + s * 40, 92, 1], [50 + s * 25, 92, 1], [50 + s * 26, 86]].map(([x, y, c]): Dot => [x, y, (c ?? 0) as 0 | 1]), { fill: 'extra' });
    // Tap over the far end.
    k.pen.limb([[84, 42], [84, 24], [76, 19], [69, 24]], 4.6, 'extra', null);
    k.pen.solid(puffs(47, 38, [[22, 38, 9], [34, 31, 11], [48, 28, 12], [62, 33, 10], [73, 39, 8], [48, 42, 14]]), { fill: 'white' });
    // The duck is in charge.
    const dive = k.mood === 'hurt' ? -4 : 0;
    k.pen.solid([[33, 22 + dive], [44, 19 + dive], [55, 14 + dive, 1], [55, 24 + dive], [48, 30 + dive], [35, 30 + dive]], { fill: 'hot', shade: null });
    k.pen.solid(ring(37, 14 + dive, 7.4, 7, 9), { fill: 'hot', shade: null });
    k.pen.solid([[31, 13 + dive, 1], [24, 15.4 + dive], [31, 18 + dive, 1]], { fill: 'tongue', shade: null, ink: 0.8 });
    k.pen.oval(36, 12.6 + dive, 1.5, 1.7, 'pupil');
    k.arms('hug', 30, 55, { w: 5 });
    k.pen.solid([[10, 45, 1], [90, 45, 1], [86, 66], [74, 81], [50, 85], [26, 81], [14, 66]], { lit: [62, 54, 0.9] });
    k.pen.solid(box(5, 40, 90, 8, 3.4));
    k.face(50, 58, 1.02, { look: 'sleepy', mouth: 'smile', cheeks: true });
    if (!k.small) for (const [x, y, r] of [[12, 28, 3.4], [6, 20, 2.2], [92, 32, 2.4]] as const) k.pen.oval(x, y, r, r, 'white', { ink: true });
  },
  cupid(k: Kit) {
    k.crown = [50, 12, 26];
    k.wings(27, 48, 1, 'white');
    k.pen.scaled(0.84, 50, 56, () => k.pen.solid(HEART, { lit: [62, 36, 0.88] }));
    // Bow, badly aimed.
    k.pen.line([[78, 54], [86, 86]], 1.2, 'fx');
    k.pen.limb([[78, 54], [93, 62], [97, 74], [86, 86]], 3.2, 'extra', null);
    k.pen.limb([[66, 78], [97, 68]], 2.2, 'whiteShade', null);
    k.pen.solid([[94, 63, 1], [105, 65, 1], [97, 74, 1]], { fill: 'tongue', shade: null });
    k.arms('out', 22, 60, { w: 4.8, side: 1, fixed: true, len: 0.9 });
    k.arms('hips', 24, 58, { w: 4.8, side: -1 });
    k.pen.line([[39, 14], [45, 10], [55, 10], [61, 14], [55, 17], [45, 17], [39, 14]], 3, 'hot');
    k.face(50, 47, 0.98, { look: 'smug', mouth: 'smirk', cheeks: true });
  },
  scorch(k: Kit) {
    k.crown = [48, 12, 24];
    k.legs(8, 82, { w: 4.8 });
    k.arms('flex', 20, 54, { w: 5, hand: 'fist' });
    k.pen.limb([[52, 20], [54, 10], [62, 4]], 5, 'extra');
    k.pen.solid([[50, 22], [64, 24], [73, 36], [75, 52], [68, 70], [54, 84], [34, 92], [16, 90, 1], [28, 80], [31, 66], [27, 52], [28, 36], [36, 24]], { lit: [60, 42, 0.87] });
    k.pen.solid([[28, 32, 1], [30, 22], [42, 16], [58, 16], [70, 22], [73, 33, 1], [65, 29], [58, 35, 1], [50, 29], [42, 35, 1], [35, 29]], { fill: 'extra' });
    k.face(50, 48, 1.02, { look: 'angry', mouth: 'gape' });
  },
  pinnacle(k: Kit) {
    k.crown = [50, 8, 26];
    k.legs(9, 84, { w: 5 });
    k.arms('hips', 24, 62, { w: 5 });
    for (const [dx, dy, w, b] of [[-21, -14, 9, 6], [21, -14, 9, -6], [-13, -24, 10, 4], [13, -24, 10, -4], [0, -29, 11, 0]] as const) k.horn(50 + dx * 0.25, 38, dx, dy, w, b, 'extra');
    k.pen.solid(ring(50, 61, 27, 29, 12), { lit: [60, 52, 0.88] });
    if (!k.small) {
      // Diamond pattern: both diagonals, cut where they leave the fruit.
      const edge = (c: number, dir: 1 | -1): Dot[] => {
        const inside: Dot[] = [];
        for (let y = 34; y <= 88; y += 3) {
          const x = 50 + c + dir * (y - 61) * 0.62;
          if (((x - 50) / 24.5) ** 2 + ((y - 61) / 26.5) ** 2 < 1) inside.push([x, y]);
        }
        return inside.length > 1 ? [inside[0], inside[inside.length - 1]] : [];
      };
      for (const c of [-26, -13, 0, 13, 26]) for (const dir of [1, -1] as const) if (edge(c, dir).length) k.pen.line(edge(c, dir), 1.2, 'shade');
    }
    k.cool(50, 56, 1.06, { mouth: 'grin' });
  },
  spar(k: Kit) {
    k.crown = [50, 14, 24];
    for (const d of [-9, 9]) k.pen.line([[50, 0], [50 + d, 18]], 2, 'fx');
    k.arms('guard', 20, 50, { w: 5, hand: 'none', len: 1.15 });
    const rest = k.mood === 'idle';
    k.pen.solid(box(29, 16, 42, 72, 11), { lit: [61, 44, 0.9] });
    k.pen.fill([[29.6, 28, 1], [70.4, 28, 1], [70.4, 32, 1], [29.6, 32, 1]], 'extra');
    k.pen.fill([[29.6, 74, 1], [70.4, 74, 1], [70.4, 78, 1], [29.6, 78, 1]], 'extra');
    k.pen.solid([[60, 34, 1], [68, 38, 1], [66, 43, 1], [58, 39, 1]], { fill: 'tooth', shade: null, ink: 0.6 });
    k.face(50, 48, 1, { look: 'sad', mouth: 'flat', drop: 16 });
    if (rest) for (const s of [-1, 1]) {
      k.pen.solid(ring(50 + s * 31, 45, 9.4, 10, 10), { fill: 'tongue', shade: 'extra' });
      k.pen.solid(box(50 + s * 31 - 6, 53, 12, 5, 1.4), { fill: 'white', ink: 0.7 });
    }
  },
  dojo(k: Kit) {
    k.crown = [50, 8, 20];
    k.pen.limb([[50, 74], [50, 90]], 7, 'extra');
    k.pen.solid([[30, 92, 1], [34, 86], [66, 86], [70, 92, 1]], { fill: 'extra' });
    k.pen.limb([[14, 50], [86, 50]], 7.5, 'extra');
    for (const s of [-1, 1]) for (const t of [-3.6, 0, 3.6]) k.pen.line([[50 + s * 35, 50 + t * 0.4], [50 + s * 43, 50 + t * 1.6]], 2, 'hot');
    k.pen.solid([[50, 40], [66, 42], [70, 56], [66, 78], [50, 81], [34, 78], [30, 56], [34, 42]]);
    k.pen.solid(ring(50, 58, 10, 9.6, 10), { fill: 'white', shade: null, ink: 0.6 });
    k.pen.fill(ring(50, 58, 6.6, 6.2, 9), 'tongue');
    k.pen.fill(ring(50, 58, 2.6, 2.4, 8), 'white');
    k.pen.solid([[32, 69.6, 1], [50, 72], [68, 69.6, 1], [67, 75, 1], [50, 77.6], [33, 75, 1]], { fill: 'pupil', shade: null });
    k.pen.solid([[50, 9], [64, 13], [69, 27], [63, 41], [50, 45], [37, 41], [31, 27], [36, 13]]);
    k.face(50, 25, 0.86, { look: 'sleepy', mouth: 'flat', drop: 13.5 });
    if (!k.small) for (const x of [-3, 0, 3]) k.pen.line([[50 + x, 34.6], [50 + x, 38.6]], 1.1);
  },
  ronin(k: Kit) {
    k.crown = [50, 8, 24];
    // Sword on the back.
    k.pen.limb([[20, 78], [84, 18]], 4.4, 'extra', null);
    k.pen.limb([[76, 25.4], [90, 12]], 5.6, 'tongue', null);
    k.legs(11, 86, { w: 5, size: 1.1 });
    k.arms('hips', 30, 66, { w: 5 });
    k.pen.solid([[50, 15], [63, 24], [76, 46], [86, 68], [82, 84], [66, 89], [34, 89], [18, 84], [14, 68], [24, 46], [37, 24]], { lit: [62, 52, 0.9] });
    k.pen.solid([[34, 72, 1], [50, 69], [66, 72, 1], [68, 88.6, 1], [50, 90], [32, 88.6, 1]], { fill: 'extra' });
    if (!k.small) k.spots([[27, 66, 1.5], [73, 62, 1.4], [77, 76, 1.5], [24, 78, 1.4]], 'shade');
    k.hat('straw', 50, 27, 1.05, 'hot');
    k.face(50, 48, 0.98, { look: 'smug', mouth: 'flat', drop: 14 });
  },
  thaw(k: Kit) {
    k.crown = [50, 10, 22];
    k.pen.solid([[2, 92, 1], [10, 84], [32, 81], [66, 81], [90, 85], [98, 92, 1]], { fill: 'sweat', shade: null });
    for (const s of [-1, 1]) {
      const lift = k.mood === 'hurt' || k.mood === 'laugh' ? -16 : k.calm ? -4 : 12;
      k.pen.limb([[50 + s * 21, 62], [50 + s * 40, 58 + lift]], 3, 'extraShade', null);
      k.pen.limb([[50 + s * 34, 59 + lift * 0.7], [50 + s * 38, 51 + lift]], 2.6, 'extraShade', null);
    }
    k.pen.solid([[50, 46], [66, 50], [75, 66], [80, 84], [70, 88], [50, 87], [30, 88], [20, 84], [25, 66], [34, 50]]);
    for (const y of [64, 73]) k.pen.oval(51, y, 2, 2, 'ink');
    k.pen.solid([[50, 12], [64, 16], [71, 30], [67, 44], [58, 51], [42, 51], [33, 44], [29, 30], [36, 16]]);
    k.drop(76, 40, 0.9);
    k.drop(27, 56, 0.7);
    k.face(50, 28, 0.94, { look: 'sad', eyes: 'close', mouth: 'smile', drop: 18 });
    k.pen.solid([[50, 33, 1], [68, 39, 1], [50, 38.6, 1]], { fill: 'hot' });
    k.pen.solid([[32, 48, 1], [50, 52], [68, 48, 1], [69, 55, 1], [50, 59], [31, 55, 1]], { fill: 'extra' });
    k.pen.solid([[58, 56, 1], [68, 55, 1], [70, 71, 1], [61, 72, 1]], { fill: 'extra' });
  },
  kindling(k: Kit) {
    k.crown = [50, 14, 24];
    k.legs(10, 84, { w: 5 });
    k.arms('hips', 24, 60, { w: 5 });
    k.pen.solid([[70, 40, 1], [84, 34, 1], [87, 41, 1], [72, 50, 1]]);
    k.pen.solid([[27, 28, 1], [73, 28, 1], [75, 60], [73, 87, 1], [27, 87, 1], [25, 60]], { lit: [62, 50, 0.9] });
    k.pen.solid(ring(50, 27, 23.4, 8.6, 11), { fill: 'extra' });
    k.pen.line([[36, 27], [44, 23.4], [58, 23.4], [64, 27], [56, 31], [44, 30.4]], 1.3, 'extraShade');
    k.pen.limb([[50, 27], [50, 14]], 2.6, 'light', null);
    k.pen.solid([[50, 15, 1], [40, 13], [36, 4, 1], [47, 6]], { fill: 'light', shade: null });
    k.pen.solid([[50, 15, 1], [59, 13], [66, 3, 1], [53, 5]], { fill: 'light', shade: null });
    if (!k.small) for (const [x, y, h] of [[32, 72, 10], [68, 68, 12], [44, 80, 5]] as const) k.pen.line([[x, y], [x + 0.8, y + h]], 1.4, 'shade');
    k.face(50, 52, 1, { eyes: 'close', look: 'round', mouth: 'smile', cheeks: true });
  },
  plumb(k: Kit) {
    k.crown = [50, 14, 24];
    k.legs(8, 84, { w: 4.8 });
    k.arms('down', 26, 58, { w: 4.8 });
    k.pen.limb([[50, 24], [51, 10]], 4, 'extraShade', null);
    k.pen.solid([[52, 15, 1], [62, 5], [78, 6, 1], [70, 17], [58, 19]], { fill: 'extra' });
    k.pen.solid([[50, 25, 1], [62, 20], [76, 32], [79, 56], [70, 78], [52, 87], [32, 78], [22, 56], [25, 32], [38, 20]], { lit: [61, 44, 0.88] });
    k.pen.line([[50, 26], [45, 34], [44, 40]], 1.8, 'shade');
    k.pen.fill(ring(66, 34, 4, 6, 8), 'light');
    k.face(50, 50, 1.02, { eyes: 'two', look: 'smug', mouth: 'smile', cheeks: true });
  },
  still(k: Kit) {
    k.crown = [50, 30, 26];
    k.pen.limb([[50, 40], [50, 27]], 2.6, 'extra', null);
    k.pen.solid([[50, 28, 1], [40, 26], [34, 16, 1], [47, 18]], { fill: 'extra' });
    k.pen.solid([[50, 28, 1], [60, 26], [67, 15, 1], [53, 18]], { fill: 'extra' });
    k.pen.solid([[50, 39], [68, 42], [83, 54], [90, 72], [84, 87], [62, 91], [36, 91], [16, 87], [10, 72], [18, 54], [33, 42]], { lit: [62, 58, 0.9] });
    if (!k.small) k.spots([[24, 78, 2.6], [31, 83, 1.6], [77, 80, 2.2], [73, 57, 1.8]]);
    const calm = k.mood === 'idle';
    if (calm) for (const d of [-13, 13]) k.pen.line([[50 + d - 6, 62], [50 + d, 65.4], [50 + d + 6, 62]], 2.5);
    k.face(50, 63, 1.08, { eyes: calm ? 'none' : 'two', look: 'round', mouth: 'smile', drop: 12, cheeks: true });
  },
  mirage(k: Kit) {
    k.crown = [50, 10, 22];
    k.pen.solid([[14, 92, 1], [26, 85], [50, 83], [74, 85], [86, 92, 1]], { fill: 'hot' });
    const side = k.mood === 'ko' || k.mood === 'worried' ? 22 : 0;
    k.pen.limb([[70, 62], [86, 62], [87, 42 + side]], 11, 'body');
    k.pen.limb([[30, 54], [14, 54], [13, 32 + side * 1.4]], 11, 'body');
    k.pen.solid([[50, 14], [63, 18], [71, 32], [72, 56], [71, 87, 1], [29, 87, 1], [28, 56], [29, 32], [37, 18]], { lit: [60, 44, 0.88] });
    if (!k.small) for (const [x, y] of [[34, 28], [44, 21], [66, 62], [35, 72], [44, 79], [62, 77], [85, 50], [15, 42]] as const) {
      k.pen.line([[x - 1.6, y - 1.6], [x + 1.6, y + 1.6]], 1.1, 'light');
      k.pen.line([[x + 1.6, y - 1.6], [x - 1.6, y + 1.6]], 1.1, 'light');
    }
    for (let i = 0; i < 5; i++) k.pen.solid(ring(60 + Math.cos(i * 1.257) * 4.6, 15 + Math.sin(i * 1.257) * 4.6, 3.6, 3.6, 7), { fill: 'extra', shade: null });
    k.pen.solid(ring(60, 15, 2.8, 2.8, 7), { fill: 'hot', shade: null, ink: 0.7 });
    k.face(50, 43, 1, { look: 'smug', mouth: 'moustache', drop: 16, bite: 0.9 });
  },
  meridian(k: Kit) {
    k.crown = [50, 8, 26];
    k.pen.solid([[34, 92, 1], [42, 85], [58, 85], [66, 92, 1]], { fill: 'extra' });
    k.pen.limb([[50, 78], [50, 87]], 5, 'extra', null);
    k.pen.line([[63, 6], [82, 20], [90, 42], [82, 66], [64, 80]], 4, 'extra');
    k.arms('hips', 29, 54, { w: 5 });
    k.pen.solid(ring(50, 46, 34, 34, 12));
    k.pen.fill([[24, 28], [34, 18], [44, 15], [42, 24], [34, 28], [30, 36], [20, 40]], 'belly');
    k.pen.fill([[62, 16], [74, 24], [81, 38], [74, 36], [68, 28]], 'belly');
    k.pen.fill([[24, 60], [34, 64], [40, 74], [36, 77], [26, 70]], 'belly');
    k.pen.fill([[66, 66], [76, 60], [78, 62], [70, 73], [62, 76]], 'belly');
    k.face(50, 43, 1.08, { look: 'sleepy', mouth: 'flat' });
  },
  maelstrom(k: Kit) {
    k.crown = [50, 6, 26];
    k.arms('flex', 28, 58, { w: 6, hand: 'fist' });
    k.pen.line([[34, 42], [30, 24], [38, 12], [62, 12], [70, 24], [66, 42]], 13.4, 'ink');
    k.pen.line([[34, 42], [30, 24], [38, 12], [62, 12], [70, 24], [66, 42]], 9.4, 'shade');
    k.pen.line([[36, 40], [32.6, 24], [39, 14], [62, 13], [71, 23], [68, 38]], 5, 'body');
    k.pen.solid([[50, 32], [68, 36], [80, 50], [82, 68], [72, 84], [62, 91, 1], [38, 91, 1], [28, 84], [18, 68], [20, 50], [32, 36]], { lit: [62, 52, 0.89] });
    k.face(50, 58, 1.1, { look: 'angry', mouth: 'grin' });
  },
  zenith(k: Kit) {
    k.crown = [50, 6, 18];
    for (const s of [-1, 1]) k.pen.limb([[50 + s * 9, 82], [50 + s * 11, 91]], 7, 'body');
    k.pen.solid([[43, 36, 1], [57, 36, 1], [60, 60], [68, 72], [68, 86], [50, 89], [32, 86], [32, 72], [40, 60]]);
    k.spots([[46, 52, 3], [54, 60, 3.4], [44, 67, 3.8], [59, 74, 4.4], [42, 80, 4], [54, 84, 2.6]], 'extra');
    for (const s of [-1, 1]) {
      k.pen.limb([[50 + s * 7, 12], [50 + s * 9, 3]], 3.4, 'body', null);
      k.pen.solid(ring(50 + s * 9.4, 3, 3.6, 3.2, 8), { fill: 'extra' });
    }
    k.pair([[64, 18, 1], [77, 11], [84, 17, 1], [75, 24], [65, 24, 1]], (e) => k.pen.solid(e));
    k.pen.solid([[50, 7], [64, 11], [68, 24], [64, 36], [62, 47], [50, 52], [38, 47], [36, 36], [32, 24], [36, 11]], { lit: [58, 26, 0.88] });
    k.pen.fill([[50, 33], [59, 36], [60, 45], [50, 50], [40, 45], [41, 36]], 'belly');
    k.face(50, 22, 0.9, { look: 'sleepy', mouth: 'flat', drop: 22.5, bite: 0.9 });
    for (const d of [-3, 3]) k.pen.oval(50 + d, 38, 1.2, 1, 'ink');
  },
  titan(k: Kit) {
    k.crown = [50, 12, 18];
    hulk(k);
    k.pen.solid([[32, 71, 1], [50, 74], [68, 71, 1], [67, 77, 1], [50, 80], [33, 77, 1]], { fill: 'extra', shade: null });
    k.star(50, 76, 4.6);
    k.pen.solid([[50, 13], [61, 16], [66, 27], [63, 40], [56, 47], [44, 47], [37, 40], [34, 27], [39, 16]]);
    k.pen.solid([[34, 24, 1], [35, 14], [50, 8], [65, 14], [66, 24, 1], [50, 19]], { fill: 'extra', shade: null });
    k.face(50, 29, 0.74, { look: 'angry', mouth: 'grin', drop: 14 });
  },
  bouncer(k: Kit) {
    k.crown = [50, 12, 20];
    hulk(k);
    k.pen.solid([[42, 46, 1], [58, 46, 1], [55, 62], [50, 72, 1], [45, 62]], { fill: 'white', ink: 0.7 });
    k.bow(50, 51, 0.62, 'tongue');
    k.pen.solid([[50, 12], [62, 15], [67, 27], [64, 41], [56, 48], [44, 48], [36, 41], [33, 27], [38, 15]], { fill: 'extra' });
    k.cool(50, 28, 0.8, { mouth: 'flat', drop: 16, lid: 'extraShade' });
    k.pen.line([[34, 26], [31, 32], [34, 40], [38, 46]], 1.6, 'whiteShade');
  },
  snooze(k: Kit) {
    k.crown = [50, 10, 28];
    k.legs(14, 82, { w: 5, size: 1.1, tone: 'extra' });
    k.arms('up', 31, 52, { w: 5 });
    k.pen.limb([[50, 20], [50, 10]], 4, 'extra', null);
    k.pen.solid(box(43, 6, 14, 6, 2), { fill: 'extra' });
    for (const s of [-1, 1] as const) k.pen.turned(s * 34, 50 + s * 21, 21, () => k.pen.solid([[50 + s * 21 - 11, 24, 1], [50 + s * 21 - 9, 15], [50 + s * 21, 11], [50 + s * 21 + 9, 15], [50 + s * 21 + 11, 24, 1]], { fill: 'extra' }));
    k.pen.solid(ring(50, 54, 33, 33, 12));
    k.pen.solid(ring(50, 54, 25.4, 25.4, 12), { fill: 'white', ink: 0.7 });
    if (!k.small) for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      k.pen.line([[50 + Math.cos(a) * 21.4, 54 + Math.sin(a) * 21.4], [50 + Math.cos(a) * 23.6, 54 + Math.sin(a) * 23.6]], 1.4);
    }
    k.face(50, 50, 0.98, { look: 'angry', mouth: 'gape', drop: 15, bite: 0.9, lid: 'body' });
    if (k.mood === 'idle' || k.mood === 'laugh') for (const s of [-1, 1]) for (const [x, y, dx, dy] of [[35, 8, 5, -5], [40, 16, 7, -2]] as const) k.pen.line([[50 + s * x, y], [50 + s * (x + dx), y + dy]], 2, 'fx');
  },
  couch(k: Kit) {
    k.crown = [50, 16, 30];
    for (const x of [20, 74]) k.pen.solid(box(x, 84, 7, 8, 1), { fill: 'extraShade', shade: null });
    k.pen.solid([[18, 74, 1], [17, 36], [26, 24], [50, 21], [74, 24], [83, 36], [82, 74, 1]], { lit: [62, 42, 0.92] });
    k.pen.line([[50, 22], [50, 34]], 1.6, 'shade');
    k.face(50, 46, 1.12, { look: 'sleepy', mouth: 'smirk', drop: 14 });
    k.pen.solid(box(18, 66, 64, 20, 5));
    k.pen.line([[50, 67], [50, 77]], 1.6, 'shade');
    for (const s of [-1, 1]) {
      // Armrests that turn out to be arms.
      const down = k.mood === 'ko' || k.mood === 'worried' || k.mood === 'sleep';
      if (!down) k.pen.limb([[50 + s * 38, 60], [50 + s * 48, 42], [50 + s * 38, 28]], 7.4, 'body');
      k.pen.solid([[50 + s * 30, 88, 1], [50 + s * 29, 60], [50 + s * 37, 52], [50 + s * 46, 58], [50 + s * 47, 88, 1]]);
      if (!down) k.pen.solid(ring(50 + s * 37, 26, 6.4, 6, 9));
    }
    k.pen.turned(74, 34, 79, () => k.pen.solid(box(31, 72, 6, 14, 1.6), { fill: 'pupil', shade: null }));
  },
  popcorn(k: Kit) {
    k.crown = [50, 8, 28];
    for (const [x, y, r] of [[14, 22, 5], [88, 16, 5.6], [80, 34, 4]] as const) k.pen.solid(puffs(x, y, [[x - r * 0.5, y, r * 0.8], [x + r * 0.5, y - r * 0.3, r * 0.8], [x, y + r * 0.6, r * 0.7]], 30), { fill: 'extra' });
    k.arms('up', 25, 60, { w: 5 });
    k.legs(10, 84, { w: 5, tone: 'body' });
    k.pen.solid(puffs(50, 34, [[28, 36, 9], [36, 25, 10], [49, 19, 11], [63, 24, 10], [72, 36, 9], [50, 36, 15]], 60), { fill: 'extra' });
    if (!k.small) for (const [x, y] of [[40, 27], [54, 23], [62, 31]] as const) k.pen.line([[x - 3, y], [x, y + 2.4], [x + 3, y]], 1.2, 'extraShade');
    k.pen.solid([[22, 38, 1], [36, 42, 1], [50, 38, 1], [64, 42, 1], [78, 38, 1], [71, 88, 1], [29, 88, 1]], { fill: 'white', lit: [64, 54, 0.94] });
    for (const [a, b, c, d] of [[22.6, 31, 29.4, 34.8], [43.4, 56.6, 45, 55], [69, 77.4, 65.2, 70.6]] as const) k.pen.fill([[a, 40.4, 1], [b, 41.4, 1], [d, 87, 1], [c, 87, 1]], 'body');
    k.face(50, 58, 1.02, { eyes: 'odd', look: 'round', mouth: 'gape', lid: 'body' });
  },
  elevator(k: Kit) {
    k.crown = [50, 6, 26];
    k.arms('out', 31, 56, { w: 5.5, hand: 'mitt' });
    k.legs(14, 86, { w: 6 });
    k.pen.solid(box(18, 8, 64, 81, 4), { lit: [62, 40, 0.93] });
    k.pen.solid(box(36, 12, 28, 9, 2), { fill: 'pupil', shade: null, ink: 0.6 });
    k.pen.fill([[42, 19, 1], [45.4, 14, 1], [48.8, 19, 1]], 'hot');
    k.pen.fill([[51.2, 14.4, 1], [58, 14.4, 1], [54.6, 19.2, 1]], 'tongue');
    k.pen.solid(box(25, 25, 50, 62, 1.5), { fill: 'mouth', shade: null });
    k.face(50, 45, 1.05, { look: 'smug', mouth: 'grin', drop: 18, lid: 'extra', dark: 'face' });
    const gap = k.mood === 'worried' ? 13 : k.mood === 'laugh' || k.mood === 'hurt' ? 22 : 19;
    for (const s of [-1, 1]) {
      const door: Dot[] = [[50 + s * 24.4, 26, 1], [50 + s * gap, 26, 1], [50 + s * gap, 86.4, 1], [50 + s * 24.4, 86.4, 1]];
      k.pen.solid(door, { fill: 'extra', ink: 0.7 });
    }
  },
  noodle(k: Kit) {
    k.crown = [50, 14, 30];
    k.legs(9, 84, { w: 5 });
    k.arms('flex', 34, 60, { w: 4.8, hand: 'fist', tone: 'extra' });
    k.pen.limb([[66, 44], [92, 4]], 3, 'tongue', null);
    k.pen.limb([[60, 44], [82, 1]], 3, 'tongue', null);
    k.pen.solid(puffs(50, 44, [[24, 43, 8], [36, 35, 10], [50, 31, 10], [64, 36, 10], [76, 43, 8], [50, 44, 16]], 56), { fill: 'extra' });
    if (!k.small) for (const [x, y] of [[30, 38], [44, 31], [58, 33], [70, 40]] as const) k.pen.line([[x - 6, y + 2], [x - 2, y - 2], [x + 2, y + 2], [x + 6, y - 2]], 1.5, 'extraShade');
    k.pen.solid(ring(34, 38, 7.6, 6, 9), { fill: 'white', shade: null });
    k.pen.fill(ring(34, 38, 3.8, 3, 8), 'hot');
    k.pen.solid([[12, 48, 1], [88, 48, 1], [82, 68], [68, 86, 1], [32, 86, 1], [18, 68]], { lit: [62, 58, 0.9] });
    k.pen.line([[14.6, 54], [50, 56], [85.4, 54]], 2.4, 'light');
    k.face(50, 65, 0.98, { eyes: 'close', look: 'round', mouth: 'smirk', drop: 14 });
  },
  joker(k: Kit) {
    k.crown = [50, 6, 24];
    k.legs(10, 84, { w: 5, tone: 'extra' });
    k.arms('hips', 25, 56, { w: 5, tone: 'extra' });
    k.pen.turned(-5, 50, 60, () => {
      k.pen.solid(box(25, 22, 50, 66, 5), { fill: 'white', lit: [60, 50, 0.93] });
      const suit = (x: number, y: number, tone: Tone) => k.pen.fill([[x, y - 5, 1], [x + 3.8, y, 1], [x, y + 5, 1], [x - 3.8, y, 1]], tone);
      suit(32.4, 80, 'extra');
      suit(67.6, 80, 'tongue');
      k.face(50, 47, 1, { eyes: 'odd', look: 'round', mouth: 'gape', lid: 'body' });
    });
    for (const [dx, dy, tone] of [[-24, -4, 'body'], [24, -4, 'extra'], [0, -19, 'tongue']] as const) {
      k.pen.solid([[50 + dx * 0.34 - 9, 29, 1], [50 + dx * 0.66 - 4, 16 + (dx ? 0 : -4)], [50 + dx, 20 + dy, 1], [50 + dx * 0.66 + 7, 21 + (dx ? 0 : -8)], [50 + dx * 0.34 + 9, 29, 1]], { fill: tone, shade: null });
      k.pen.solid(ring(50 + dx, 20 + dy, 3.8, 3.8, 8), { fill: 'hot', shade: null });
    }
    k.pen.solid([[27, 32, 1], [50, 27], [72, 30, 1], [72, 24, 1], [50, 21], [27, 26, 1]], { fill: 'hot', shade: null });
  },
  midnight(k: Kit) {
    k.crown = [50, 8, 26];
    k.star(12, 28, 5, 'hot', 10);
    k.star(90, 20, 4, 'white', -12);
    k.star(92, 66, 5, 'hot', 30);
    k.star(8, 70, 3.6, 'white', 4);
    k.legs(10, 82, { w: 5, foot: 'extra' });
    k.arms('flex', 28, 54, { w: 5 });
    k.pen.solid(ring(50, 55, 31, 31, 12));
    if (!k.small) {
      for (const y of [36, 46, 56, 66, 76]) {
        const w = Math.sqrt(31 * 31 - (y - 55) * (y - 55)) - 1;
        k.pen.line([[50 - w, y], [50, y + (y - 55) * 0.12], [50 + w, y]], 1.1, 'shade');
      }
      for (const w of [-22, -11, 0, 11, 22]) k.pen.line([[50 + w * 0.5, 26], [50 + w * 1.3, 55], [50 + w * 0.5, 84]], 1.1, 'shade');
      for (const [x, y] of [[60, 38], [70, 48], [34, 70], [64, 72], [30, 44]] as const) k.pen.fill([[x, y, 1], [x + 6, y + 0.4, 1], [x + 6.4, y + 6.4, 1], [x + 0.2, y + 6, 1]], 'white', 0.8);
    }
    k.hat('party', 50, 27, 0.92);
    k.cool(50, 52, 1.08, { mouth: 'grin' });
  },
  hatchling(k: Kit) {
    k.crown = [50, 10, 24];
    k.star(14, 30, 4.4, 'hot', 10);
    k.star(88, 34, 4.4, 'tongue', -8);
    k.pair([[68, 50, 1], [82, 40], [90, 42, 1], [86, 52], [70, 60, 1]], (w) => k.pen.solid(w));
    k.pen.solid([[50, 24], [65, 28], [73, 42], [74, 58], [70, 72], [30, 72], [26, 58], [27, 42], [35, 28]], { lit: [60, 42, 0.88] });
    k.hat('party', 50, 28, 0.86, 'extra');
    k.face(50, 45, 1.02, { eyes: 'close', look: 'round', mouth: 'beak', drop: 13.5, cheeks: true });
    k.pen.solid([[20, 66, 1], [28, 60, 1], [35, 67, 1], [43, 60, 1], [50, 67, 1], [58, 60, 1], [66, 67, 1], [73, 60, 1], [80, 66, 1], [77, 80], [66, 90], [50, 92], [34, 90], [23, 80]], { fill: 'white' });
    k.spots([[36, 80, 3.4], [62, 83, 2.8], [66, 74, 2]], 'extra');
  },
  pumpkin(k: Kit) {
    k.crown = [50, 14, 28];
    k.legs(11, 84, { w: 5, tone: 'extra' });
    k.arms('up', 34, 58, { w: 4.6, tone: 'extra', hand: 'claw' });
    k.pen.limb([[50, 30], [48, 18], [56, 10]], 7, 'extra');
    for (const d of [-1, 1]) k.pen.solid(ring(50 + d * 21, 59, 17, 26, 11));
    k.pen.solid(ring(50, 59, 20, 29, 12));
    for (const d of [-1, 1]) k.pen.line([[50 + d * 13, 36], [50 + d * 19, 58], [50 + d * 13, 82]], 1.4, 'shade');
    const lit: Tone = k.out ? 'pupil' : 'hot';
    if (k.mood === 'idle' || k.mood === 'laugh') {
      for (const s of [-1, 1]) k.pen.solid([[50 + s * 7, 56, 1], [50 + s * 24, 55, 1], [50 + s * 17, 42, 1]], { fill: lit, shade: null });
      k.pen.solid([[25, 63, 1], [33, 67, 1], [37, 63, 1], [44, 69, 1], [50, 64, 1], [56, 69, 1], [63, 63, 1], [67, 67, 1], [75, 63, 1], [68, 77], [50, 82], [32, 77]], { fill: lit, shade: null });
    } else k.face(50, 52, 1.1, { look: 'round', mouth: 'gape' });
  },
  gingerbread(k: Kit) {
    k.crown = [50, 8, 22];
    const wave = k.mood === 'worried' || k.mood === 'ko' || k.mood === 'sleep' ? 10 : -10;
    for (const s of [-1, 1]) {
      k.pen.limb([[50 + s * 14, 54], [50 + s * 34, 54 + wave]], 14, 'body');
      k.pen.limb([[50 + s * 9, 72], [50 + s * 15, 85]], 14, 'body');
    }
    k.pen.solid([[50, 42], [64, 46], [66, 62], [62, 80], [50, 84], [38, 80], [34, 62], [36, 46]]);
    k.pen.solid(ring(50, 29, 24, 21, 11));
    for (const s of [-1, 1]) {
      const y = 54 + wave;
      k.pen.line([[50 + s * 31, y - 6], [50 + s * 33.4, y - 1], [50 + s * 31, y + 3], [50 + s * 33.4, y + 7]], 2, 'white');
      k.pen.line([[50 + s * 8 - 1, 84], [50 + s * 13, 81], [50 + s * 17, 84], [50 + s * 22, 80]], 2, 'white');
    }
    for (const [y, t] of [[56, 'tongue'], [66, 'extra'], [75, 'tongue']] as const) k.pen.oval(50, y, 2.8, 2.8, t, { ink: true });
    k.pen.line([[32, 17], [38, 13], [43, 16], [50, 11], [57, 16], [62, 13], [68, 17]], 2.2, 'white');
    k.face(50, 27, 0.96, { eyes: 'close', look: 'round', mouth: 'grin', drop: 14, bite: 0.9 });
  },
  puddle(k: Kit) {
    k.crown = [50, 46, 26];
    k.drop(24, 48, 1);
    k.drop(78, 42, 0.8);
    k.pen.solid([[50, 54], [64, 55], [74, 64], [88, 72], [96, 82], [88, 91], [66, 90], [50, 93], [32, 90], [12, 91], [4, 82], [12, 72], [26, 64], [36, 55]], { lit: [60, 66, 0.89] });
    k.pen.fill([[70, 76], [80, 75], [87, 80], [78, 82]], 'light');
    k.face(48, 68, 1.02, { eyes: 'odd', look: 'sleepy', mouth: 'smile', drop: 13 });
  },
  pillow(k: Kit) {
    k.crown = [50, 24, 28];
    k.arms('hips', 33, 64, { w: 5 });
    k.legs(12, 84, { w: 5 });
    k.pen.solid([[12, 30, 1], [30, 35], [50, 32], [70, 35], [88, 28, 1], [84, 46], [86, 62], [90, 84, 1], [70, 81], [50, 84], [30, 81], [10, 86, 1], [15, 64], [14, 46]], { lit: [62, 50, 0.91] });
    if (!k.small) for (const [x, y, d] of [[20, 38, 1], [80, 37, -1], [19, 77, 1], [81, 75, -1]] as const) k.pen.line([[x, y], [x + d * 7, y + (y > 50 ? -4 : 5)]], 1.4, 'shade');
    k.hat('night', 50, 34, 1, 'extra');
    k.face(50, 55, 1.06, { look: 'sleepy', mouth: 'smile', cheeks: true });
  },
  ninja(k: Kit) {
    k.crown = [50, 12, 24];
    k.pen.limb([[24, 24], [80, 80]], 4, 'whiteShade', null);
    k.pen.limb([[18, 18], [28, 28]], 5.6, 'tongue', null);
    k.legs(10, 84, { w: 5.5 });
    k.arms('guard', 24, 60, { w: 5.5, side: 1 });
    k.arms('down', 24, 60, { w: 5.5, side: -1 });
    k.pen.solid([[50, 14], [66, 19], [76, 36], [77, 60], [70, 82], [50, 89], [30, 82], [23, 60], [24, 36], [34, 19]], { lit: [62, 42, 0.89] });
    k.pen.solid([[26, 36, 1], [50, 32], [74, 36, 1], [76, 52, 1], [50, 56], [24, 52, 1]], { fill: 'extra', ink: 0.7 });
    k.face(50, 44, 0.98, { look: 'angry', mouth: 'none', lid: 'body' });
    k.hat('band', 50, 30, 1.24, 'tongue');
    k.pen.solid([[25, 70, 1], [50, 74], [75, 70, 1], [74, 76, 1], [50, 80], [26, 76, 1]], { fill: 'tongue', shade: null, ink: 0.7 });
  },
  daybreak(k: Kit) {
    k.crown = [50, 10, 22];
    for (let i = 0; i < 9; i++) {
      const a = Math.PI + (i * Math.PI) / 8;
      k.pen.line([[50 + Math.cos(a) * 38, 58 + Math.sin(a) * 38], [50 + Math.cos(a) * 46, 58 + Math.sin(a) * 46]], 4, 'hot');
    }
    k.pair([[72, 60, 1], [84, 50], [93, 52, 1], [86, 62], [88, 70, 1], [72, 72, 1]], (w) => k.pen.solid(w));
    k.claws(8, 86, { tone: 'extra' });
    k.pen.solid(ring(50, 59, 28, 29, 12));
    for (const [dx, dy] of [[-5, -9], [1, -13], [7, -9]] as const) k.horn(50, 33, dx, dy, 5, 0, 'body');
    k.pen.fill(ring(51, 74, 15, 10, 10), 'belly');
    k.face(50, 53, 1.04, { eyes: 'close', look: 'round', mouth: 'beak', drop: 12.5, cheeks: true });
  },
  spark(k: Kit) {
    k.crown = [50, 10, 18];
    k.legs(7, 84, { w: 4.4, tone: 'extra' });
    k.arms('up', 13, 62, { w: 4.4, tone: 'extra' });
    k.pen.solid([[41, 46, 1], [59, 46, 1], [58, 87, 1], [42, 87, 1]], { fill: 'extra' });
    k.pen.solid([[50, 60], [33, 56], [25, 42], [30, 28], [40, 20], [47, 6, 1], [55, 18], [66, 26], [75, 40], [68, 55]], { lit: [58, 34, 0.87] });
    k.pen.fill([[50, 56], [37, 52], [33, 42], [42, 34], [48, 24, 1], [55, 34], [66, 42], [62, 53]], 'light');
    k.face(50, 41, 0.94, { eyes: 'close', look: 'round', mouth: 'smile', drop: 13.5, cheeks: true });
  },
  dusk(k: Kit) {
    k.crown = [48, 10, 26];
    k.star(88, 24, 4.4, 'hot', 8);
    k.star(12, 40, 3.4, 'white', 20);
    k.star(90, 74, 3.4, 'white', -10);
    k.pen.solid(ring(50, 56, 34, 34, 12));
    k.spots([[27, 66, 5], [70, 74, 6], [74, 52, 3.6], [36, 80, 3.4]]);
    k.hat('night', 48, 27, 1.2, 'extra');
    k.face(48, 54, 1.08, { look: 'sleepy', mouth: 'oh', drop: 15, bite: 1.2, cheeks: true });
  },
} satisfies Record<string, (k: Kit) => void>;
