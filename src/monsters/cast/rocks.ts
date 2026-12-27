import type { Kit } from '../kit';
import { box, puffs, ring, type Dot } from '../pen';

/** Stone, metal and masonry. */

const BOULDER: Dot[] = [[32, 24, 1], [57, 18, 1], [76, 31, 1], [84, 55, 1], [80, 77, 1], [65, 89, 1], [34, 89, 1], [18, 78, 1], [15, 53, 1], [21, 35, 1]];

export const ROCKS = {
  quake(k: Kit) {
    k.crown = [50, 10, 28];
    if (!k.small) {
      k.crack([[4, 92], [13, 88], [18, 92]], 2, 'fx');
      k.crack([[96, 91], [88, 87], [83, 92]], 2, 'fx');
    }
    k.legs(15, 74, { w: 9, size: 1.9, out: 2 });
    k.arms('flex', 31, 46, { w: 7, hand: 'fist', len: 0.95 });
    k.pen.solid([[32, 16, 1], [57, 11, 1], [77, 24, 1], [84, 46, 1], [79, 68, 1], [64, 79, 1], [35, 79, 1], [20, 68, 1], [15, 46, 1], [22, 27, 1]], { lit: [62, 36, 0.86] });
    k.crack([[57, 11], [53, 20], [59, 25]], 1.8);
    k.crack([[20, 66], [29, 63], [32, 70]], 1.8);
    k.crack([[79, 60], [71, 63], [70, 71]], 1.8);
    k.face(49, 43, 1.18, { look: 'angry', mouth: 'gape' });
  },
  cinder(k: Kit) {
    k.crown = [50, 14, 26];
    k.legs(11, 84, { w: 5 });
    k.arms('hips', 30, 58, { w: 5 });
    k.pen.solid(BOULDER);
    for (const c of [[[24, 38], [31, 46], [27, 55]], [[75, 40], [69, 34], [71, 25]], [[80, 70], [72, 68], [66, 78], [58, 76]], [[21, 72], [30, 74], [34, 84]]] as const) {
      k.crack(c, 3.4, 'extra');
      if (!k.small) k.crack(c, 1.3, 'hot');
    }
    k.fire(38, 23, 13, 15);
    k.fire(55, 20, 11, 12);
    k.face(50, 50, 1.08, { look: 'smug', mouth: 'smirk' });
  },
  flint(k: Kit) {
    k.crown = [48, 10, 22];
    // Club over the shoulder.
    k.pen.solid([[73, 60, 1], [80, 40], [80, 18], [89, 10], [97, 20], [92, 42], [80, 62, 1]], { fill: 'extra' });
    k.legs(10, 84, { w: 5.5 });
    k.arms('guard', 24, 60, { w: 5.5, hand: 'fist', side: 1, fixed: true, len: 0.7 });
    k.arms('hips', 24, 60, { w: 5.5, side: -1 });
    k.pen.solid([[50, 14, 1], [64, 24, 1], [75, 48, 1], [73, 74, 1], [62, 88, 1], [36, 88, 1], [25, 74, 1], [23, 48, 1], [35, 24, 1]], { lit: [60, 42, 0.87] });
    k.pen.solid([[34, 30, 1], [30, 17, 1], [39, 20, 1], [42, 7, 1], [50, 16, 1], [57, 6, 1], [59, 19, 1], [68, 17, 1], [65, 31, 1], [50, 25]], { fill: 'extra' });
    k.pen.line([[33, 38], [49, 42, 1], [66, 38]], 4.6, 'extra');
    k.face(49, 50, 1, { eyes: 'close', look: 'round', mouth: 'tusks', drop: 17 });
  },
  granite(k: Kit) {
    k.crown = [50, 10, 20];
    hulk(k);
    k.pen.solid([[50, 11], [63, 14], [70, 26], [68, 42], [60, 52], [50, 54], [40, 52], [32, 42], [30, 26], [37, 14]]);
    k.pen.solid([[50, 24], [58, 21], [64, 28], [61, 37], [64, 46], [58, 52], [50, 53], [42, 52], [36, 46], [39, 37], [36, 28], [42, 21]], { fill: 'belly', ink: 0.5 });
    k.face(50, 31, 0.72, { eyes: 'close', look: 'angry', mouth: 'flat', drop: 18, bite: 1.5 });
    for (const d of [-1.8, 1.8]) k.pen.oval(50 + d, 38.6, 1, 0.8, 'ink');
  },
  cairn(k: Kit) {
    k.crown = [50, 8, 16];
    k.arms('out', 25, 56, { w: 4.6 });
    k.pen.solid(ring(50, 81, 34, 11.5, 10, (i) => 1 + (i % 2 ? 0.03 : -0.02)), { fill: 'shade', shade: null });
    k.pen.fill(ring(53, 78.6, 28, 7.6, 10), 'extra');
    k.pen.solid(ring(49, 53, 28, 20, 11, (i) => 1 + (i % 2 ? 0.03 : -0.02)));
    k.pen.solid(ring(53, 27, 18, 9, 10), { fill: 'extra' });
    k.pen.solid(ring(48, 13, 10, 6, 9));
    k.face(49, 51, 0.98, { look: 'sad', mouth: 'flat', eyes: 'two', drop: 13 });
  },
  pebble(k: Kit) {
    k.crown = [50, 34, 20];
    k.legs(9, 80, { w: 5, size: 1.5, foot: 'extra' });
    k.arms('hips', 24, 62, { w: 5 });
    k.pen.solid([[50, 37], [66, 41], [77, 54], [76, 70], [64, 82], [46, 84], [29, 79], [22, 65], [25, 50], [36, 40]], { lit: [60, 54, 0.88] });
    k.face(50, 58, 1.05, { look: 'smug', mouth: 'smirk', drop: 14 });
    if (!k.small) k.spots([[30, 72, 1.6], [68, 74, 1.4], [33, 49, 1.3], [36, 77, 1.1]]);
  },
  basalt(k: Kit) {
    k.crown = [50, 8, 24];
    const column = (x: number, y: number, w: number) => {
      k.pen.solid([[x, y + 4, 1], [x + w * 0.28, y, 1], [x + w * 0.74, y, 1], [x + w, y + 4, 1], [x + w, 92, 1], [x, 92, 1]], { lit: [x + w * 0.8, 40, 0.9] });
      k.pen.solid([[x, y + 4, 1], [x + w * 0.28, y, 1], [x + w * 0.74, y, 1], [x + w, y + 4, 1], [x + w * 0.72, y + 8.4, 1], [x + w * 0.27, y + 8.4, 1]], { fill: 'light', shade: null, ink: 0.7 });
    };
    column(14, 44, 21);
    column(65, 34, 22);
    k.arms('flex', 34, 60, { w: 7, hand: 'fist', len: 0.8 });
    column(29, 10, 42);
    k.face(50, 42, 1.12, { look: 'angry', mouth: 'flat', drop: 17, bite: 1.3 });
  },
  mesa(k: Kit) {
    k.crown = [50, 8, 26];
    k.arms('hips', 29, 62, { w: 6 });
    k.pen.solid([[24, 32, 1], [76, 32, 1], [79, 48, 1], [75, 56, 1], [84, 78, 1], [92, 92, 1], [8, 92, 1], [16, 78, 1], [25, 56, 1], [21, 48, 1]], { lit: [62, 50, 0.9] });
    for (const [a, b, y] of [[23, 77, 72], [18, 82, 81]] as const) k.pen.line([[a, y, 1], [38, y + 2, 1], [62, y - 1, 1], [b, y + 1, 1]], 2.2, 'shade');
    k.hat('cowboy', 50, 31, 1.12);
    k.face(50, 48, 1, { look: 'smug', mouth: 'moustache', drop: 15 });
  },
  obsidian(k: Kit) {
    k.crown = [50, 6, 20];
    k.pen.solid([[22, 62, 1], [8, 40, 1], [16, 30, 1], [32, 48, 1]]);
    k.pen.solid([[78, 62, 1], [92, 36, 1], [83, 26, 1], [68, 46, 1]]);
    k.legs(10, 84, { w: 5.5 });
    k.pen.solid([[46, 5, 1], [60, 13, 1], [77, 44, 1], [74, 74, 1], [58, 90, 1], [40, 90, 1], [25, 72, 1], [24, 44, 1], [36, 16, 1]], { lit: [60, 40, 0.85] });
    k.pen.fill([[47, 9, 1], [58, 16, 1], [62, 30, 1], [46, 28, 1]], 'light');
    k.pen.fill([[28, 48, 1], [34, 40, 1], [33, 66, 1], [30, 70, 1]], 'light', 0.7);
    k.face(50, 48, 1.08, { eyes: 'one', look: 'angry', mouth: 'zig', lid: 'shade' });
  },
  quarry(k: Kit) {
    k.crown = [50, 6, 22];
    hulk(k);
    k.pen.solid([[34, 24, 1], [66, 24, 1], [70, 38, 1], [64, 53, 1], [36, 53, 1], [30, 38, 1]]);
    k.hat('hard', 50, 25, 1.05, 'hot');
    k.face(50, 36, 0.84, { look: 'sleepy', mouth: 'flat', drop: 13.5 });
    k.crack([[30, 60], [37, 64], [35, 72]], 1.6);
    k.crack([[70, 57], [63, 62], [66, 70]], 1.6);
  },
  magma(k: Kit) {
    k.crown = [50, 12, 22];
    k.fire(50, 30, 34, 27, 'extra');
    for (const [x, y, s] of [[22, 20, 0.8], [79, 15, 1], [84, 32, 0.6]] as const) k.pen.solid(ring(x, y, 4.4 * s, 4.4 * s, 7), { fill: 'extra' });
    k.arms('up', 27, 66, { w: 6.5, hand: 'fist' });
    k.pen.solid([[34, 27, 1], [66, 27, 1], [73, 48], [83, 72], [96, 92, 1], [4, 92, 1], [17, 72], [27, 48]], { lit: [62, 50, 0.9] });
    k.pen.solid([[32.6, 30, 1], [36, 24], [50, 22], [64, 24], [67.4, 30, 1], [69, 41], [64, 45], [61, 36], [56, 37], [54, 52], [48, 52], [47, 37], [41, 36], [37, 47], [31, 43]], { fill: 'extra', ink: 0.7 });
    k.face(50, 62, 1.12, { look: 'angry', mouth: 'gape', drop: 15 });
  },
  bastion(k: Kit) {
    k.crown = [50, 6, 26];
    k.legs(14, 80, { w: 7, size: 1.3 });
    k.arms('hips', 30, 54, { w: 6 });
    k.pen.solid([[18, 14, 1], [27, 14, 1], [27, 21, 1], [36, 21, 1], [36, 14, 1], [45, 14, 1], [45, 21, 1], [55, 21, 1], [55, 14, 1], [64, 14, 1], [64, 21, 1], [73, 21, 1], [73, 14, 1], [82, 14, 1], [82, 33, 1], [77, 38, 1], [77, 85, 1], [23, 85, 1], [23, 38, 1], [18, 33, 1]], { lit: [62, 40, 0.9] });
    if (!k.small) for (const [x, y, w] of [[27, 44, 9], [64, 48, 10], [28, 76, 8], [62, 78, 11]] as const) k.pen.line([[x, y], [x + w, y]], 1.5, 'shade');
    k.face(50, 44, 1.04, { look: 'smug', mouth: 'off' });
    // The gate is the mouth.
    const drop = k.mood === 'worried' || k.mood === 'ko' ? 6 : 0;
    k.pen.solid([[37, 84.6, 1], [37, 70], [43, 61 + drop], [50, 59 + drop], [57, 61 + drop], [63, 70], [63, 84.6, 1]], { fill: 'mouth', shade: null });
    for (const x of [43.5, 50, 56.5]) k.pen.line([[x, 62 + drop], [x, 84]], 1.8, 'extra');
    k.pen.line([[38, 72], [62, 72]], 1.8, 'extra');
  },
  sandbar(k: Kit) {
    k.crown = [50, 14, 24];
    k.pen.line([[50, 24], [50, 4]], 2, 'fx');
    k.pen.solid([[50, 4, 1], [68, 9, 1], [50, 14, 1]], { fill: 'extra' });
    k.pen.solid([[4, 92, 1], [16, 82], [50, 78], [84, 82], [96, 92, 1]]);
    k.arms('hips', 26, 62, { w: 5.5 });
    k.pen.solid([[27, 24, 1], [36, 24, 1], [37, 30, 1], [45, 30, 1], [45, 24, 1], [55, 24, 1], [55, 30, 1], [63, 30, 1], [64, 24, 1], [73, 24, 1], [80, 86, 1], [20, 86, 1]], { lit: [62, 46, 0.89] });
    if (!k.small) k.spots([[28, 78, 1.2], [36, 82, 1], [70, 79, 1.3], [62, 83, 1], [31, 42, 1.1], [69, 40, 1.1]]);
    k.face(50, 52, 1.05, { look: 'smug', mouth: 'grin' });
    k.star(28, 87, 5.6, 'extra', 10);
  },
  beacon(k: Kit) {
    k.crown = [50, 8, 18];
    k.pen.fill([[50, 26, 1], [2, 12, 1], [2, 40, 1]], 'hot', 0.55);
    k.pen.fill([[50, 26, 1], [98, 12, 1], [98, 40, 1]], 'hot', 0.55);
    k.legs(8, 84, { w: 5 });
    k.arms('hips', 17, 60, { w: 4.8 });
    k.pen.solid([[37, 40, 1], [63, 40, 1], [70, 87, 1], [30, 87, 1]], { fill: 'white' });
    k.pen.fill([[35.4, 52, 1], [64.6, 52, 1], [66.8, 65, 1], [33.4, 65, 1]], 'extra');
    k.pen.fill([[31.6, 76, 1], [68.4, 76, 1], [70, 87, 1], [30, 87, 1]], 'extra');
    k.pen.solid(box(30, 36, 40, 6, 2), { fill: 'pupil', shade: null });
    k.pen.solid([[31, 13, 1], [69, 13, 1], [66, 37, 1], [34, 37, 1]], { fill: 'hot', shade: null });
    k.pen.solid([[28, 14, 1], [50, 2], [72, 14, 1]], { fill: 'extra' });
    k.face(50, 26, 0.82, { eyes: 'one', look: 'round', mouth: 'off' });
    k.face(50, 58.5, 0.9, { eyes: 'none', mouth: 'smirk', drop: 0 });
  },
  anvil(k: Kit) {
    k.crown = [48, 20, 26];
    k.arms('flex', 26, 52, { w: 6, hand: 'fist' });
    k.pen.solid([[4, 32, 1], [22, 27, 1], [88, 27, 1], [90, 46, 1], [76, 50], [67, 60], [69, 74, 1], [80, 80, 1], [82, 91, 1], [20, 91, 1], [22, 80, 1], [32, 74, 1], [32, 62], [22, 50], [10, 42]], { lit: [60, 44, 0.9] });
    k.pen.fill([[23, 29, 1], [87, 29, 1], [87.4, 33, 1], [21, 33, 1]], 'light');
    k.face(50, 46, 1, { look: 'angry', mouth: 'flat', drop: 16, bite: 1.2 });
  },
  forge(k: Kit) {
    k.crown = [50, 12, 24];
    hulk(k);
    // Apron.
    k.pen.solid([[37, 56, 1], [63, 56, 1], [68, 84, 1], [32, 84, 1]], { fill: 'extra', ink: 0.7 });
    k.horns(15, 24, 14, -14, 9, -5, 'tooth');
    k.pen.solid([[50, 13], [64, 17], [68, 32], [63, 46], [58, 56], [50, 58], [42, 56], [37, 46], [32, 32], [36, 17]]);
    k.pen.solid(ring(50, 49, 13, 9, 10), { fill: 'belly', ink: 0.6 });
    k.face(50, 30, 0.84, { look: 'angry', mouth: 'off' });
    if (k.mood !== 'idle') k.face(50, 53.6, 0.56, { eyes: 'none', mouth: 'gape', drop: 0 });
    for (const d of [-4.6, 4.6]) k.pen.oval(50 + d, 47.6, 1.9, 1.5, 'ink');
    k.pen.line([[46, 51.4], [46.6, 57], [50, 59], [53.4, 57], [54, 51.4]], 2.2, 'hot');
  },
  kiln(k: Kit) {
    k.crown = [48, 14, 26];
    k.pen.solid(box(64, 8, 13, 26, 2), { fill: 'extra' });
    k.pen.solid(puffs(76, 5, [[74, 6, 5], [81, 2, 4]], 32), { fill: 'whiteShade', shade: null });
    k.arms('hips', 33, 60, { w: 5.5 });
    k.pen.solid([[14, 90, 1], [14, 56], [24, 34], [40, 23], [60, 23], [76, 34], [86, 56], [86, 90, 1]], { lit: [62, 46, 0.9] });
    if (!k.small) for (const [x, y] of [[20, 60], [27, 38], [70, 36], [74, 62], [18, 76], [75, 78], [47, 27]] as const) k.pen.line([[x, y, 1], [x + 7, y, 1], [x + 7, y + 5, 1]], 1.4, 'shade');
    k.face(50, 43, 1.02, { look: 'angry', mouth: 'off' });
    const wide = k.mood === 'laugh' || k.mood === 'hurt' ? 2 : 0;
    k.pen.solid([[27, 88, 1], [28, 71], [38, 60 - wide], [50, 57 - wide], [62, 60 - wide], [72, 71], [73, 88, 1]], { fill: 'mouth', shade: null });
    if (k.mood === 'ko') k.pen.solid(puffs(50, 80, [[42, 82, 7], [55, 80, 8]], 32), { fill: 'whiteShade', shade: null });
    else k.fire(50, 88, 34, k.mood === 'worried' ? 13 : 24);
  },
  crucible(k: Kit) {
    k.crown = [50, 16, 28];
    k.legs(20, 82, { w: 6, tone: 'body' });
    k.pen.solid(puffs(50, 34, [[34, 30, 8], [48, 26, 10], [63, 30, 8.6], [50, 38, 14], [30, 38, 7], [70, 38, 7]], 48), { fill: 'extra' });
    k.pen.solid(ring(77, 16, 4, 4, 7), { fill: 'extra' });
    k.pen.solid(ring(26, 13, 3, 3, 7), { fill: 'extra' });
    k.arms('hips', 33, 56, { w: 5.5 });
    k.pen.solid([[22, 42, 1], [78, 42, 1], [85, 60], [80, 78], [64, 89], [36, 89], [20, 78], [15, 60]], { lit: [62, 56, 0.89] });
    k.pen.solid(box(16, 36, 68, 9, 4));
    k.face(50, 58, 1.06, { look: 'smug', mouth: 'gape', drop: 14 });
  },
  rust(k: Kit) {
    k.crown = [50, 8, 24];
    k.pen.line([[50, 18], [50, 7]], 2.4);
    k.pen.solid(ring(50, 6, 4, 4, 8), { fill: 'hot', shade: null });
    k.legs(11, 78, { w: 6, size: 1.2, tone: 'extra', foot: 'body' });
    k.arms('out', 23, 62, { w: 5, hand: 'claw', tone: 'extra', handTone: 'body' });
    k.pen.solid(box(28, 54, 44, 30, 4));
    k.pen.solid(box(22, 17, 56, 41, 5));
    k.pen.solid(box(25, 24, 50, 21, 5), { fill: 'extra', ink: 0.6 });
    k.spots([[70, 53, 3.6], [33, 78, 4.4], [29, 21, 2.4]], 'extraShade');
    k.face(50, 34, 1, { look: 'sleepy', mouth: 'none' });
    k.pen.solid(box(37, 48.4, 26, 6.4, 1.6), { fill: k.calm ? 'tooth' : 'mouth', shade: null, ink: 0.7 });
    for (const x of [43.5, 50, 56.5]) k.pen.line([[x, 49], [x, 54.4]], 1.2);
    for (const [x, t] of [[40, 'tongue'], [49, 'hot'], [58, 'light']] as const) k.pen.oval(x, 68, 2.6, 2.6, t, { ink: true });
    for (const [x, y] of [[25.6, 20.6], [74.4, 20.6]] as const) k.pen.oval(x, y, 1.2, 1.2, 'ink');
  },
  crag(k: Kit) {
    k.crown = [50, 10, 24];
    k.legs(10, 80, { w: 5.5, foot: 'extra' });
    k.arms('flex', 18, 60, { w: 5, handTone: 'extra', hand: 'fist' });
    k.pen.solid([[50, 46], [66, 52], [71, 68], [66, 84], [50, 88], [34, 84], [29, 68], [34, 52]]);
    k.horns(9, 20, 13, 5, 10, -13, 'extra');
    k.pair([[64, 33, 1], [77, 30], [86, 38, 1], [75, 42], [64, 40, 1]], (e) => k.pen.solid(e));
    k.pen.solid([[50, 12], [62, 16], [67, 30], [62, 46], [58, 58], [50, 61], [42, 58], [38, 46], [33, 30], [38, 16]], { lit: [59, 32, 0.87] });
    k.pen.solid([[43, 58, 1], [50, 62], [57, 58, 1], [54, 72], [49, 80, 1], [46, 70]], { fill: 'extra' });
    k.face(50, 30, 0.9, { look: 'round', eyes: 'odd', mouth: 'flat', drop: 25, bite: 0.9 });
    for (const d of [-2.4, 2.4]) k.pen.oval(50 + d, 46.5, 1.1, 0.9, 'ink');
  },
} satisfies Record<string, (k: Kit) => void>;

/** Shoulders first: a wide torso, thick arms that hang to the ground and a place for a head at (50, 32). */
export function hulk(k: Kit) {
  k.legs(12, 78, { w: 10, size: 1.35 });
  const calm = k.mood === 'idle' || k.mood === 'sleep' || k.mood === 'worried';
  for (const s of [-1, 1] as const) {
    const up = !calm && k.mood !== 'ko';
    const arm: Dot[] = up ? [[50 + s * 28, 44], [50 + s * 43, 42], [50 + s * 38, 18]] : k.mood === 'ko' ? [[50 + s * 28, 46], [50 + s * 40, 66], [50 + s * 46, 86]] : [[50 + s * 29, 45], [50 + s * 41, 59], [50 + s * 36, 77]];
    k.pen.limb(arm, 13, 'body');
    k.pen.solid(ring(arm[2][0], arm[2][1], 9, 8.4, 9));
    if (!k.small) for (const d of [-3, 0.4, 3.8]) k.pen.line([[arm[2][0] + d, arm[2][1] + 3.4], [arm[2][0] + d, arm[2][1] + 7]], 1.1);
  }
  k.pen.solid([[50, 27], [68, 27], [83, 35], [84, 50], [73, 66], [68, 82], [50, 86], [32, 82], [27, 66], [16, 50], [17, 35], [32, 27]], { lit: [62, 46, 0.89] });
  if (!k.small) {
    k.pen.line([[33, 58], [41, 62], [50, 59], [59, 62], [67, 58]], 1.5, 'shade');
    k.pen.line([[50, 62], [50, 78]], 1.4, 'shade');
  }
}
