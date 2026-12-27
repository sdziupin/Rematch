import type { Kit } from '../kit';
import { box, puffs, ring, spiked, type Dot, type Tone } from '../pen';

/** Sky, fire and water: the workouts named after the elements. */

const CLOUD: readonly (readonly [number, number, number])[] = [[29, 58, 16], [44, 42, 20], [63, 45, 18], [75, 60, 14], [56, 63, 19], [37, 66, 15]];

export const WEATHER = {
  tempest(k: Kit) {
    k.crown = [52, 20, 24];
    k.bolt(35, 85, 0.95, 'hot', 10);
    k.bolt(66, 85, 0.95, 'hot', -4);
    k.arms('out', 27, 58, { w: 5.5, hand: 'fist' });
    k.pen.solid(puffs(51, 55, CLOUD));
    k.face(51, 47, 1.05, { look: 'angry', mouth: 'gape' });
  },
  stratus(k: Kit) {
    k.crown = [50, 34, 28];
    k.legs(12, 74, { w: 4.5 });
    k.pen.solid(puffs(50, 62, [[20, 64, 12], [34, 56, 15], [51, 52, 17], [68, 56, 15], [81, 65, 11], [50, 68, 14], [33, 68, 11], [67, 68, 11]]));
    k.face(50, 56, 0.95, { look: 'sleepy', mouth: 'flat', eyes: 'wide', drop: 10 });
  },
  ember(k: Kit) {
    k.crown = [50, 16, 20];
    k.legs(9, 84, { w: 4.5 });
    k.arms('hips', 23, 66, { w: 4.5 });
    k.pen.solid([[50, 90], [32, 87], [22, 72], [25, 56], [33, 44, 1], [36, 52], [41, 44], [42, 28], [52, 10, 1], [57, 26], [66, 36], [70, 28, 1], [77, 46], [79, 64], [72, 82]], { lit: [62, 40, 0.86] });
    k.pen.fill([[50, 88], [36, 84], [31, 72], [36, 60], [44, 53], [51, 38, 1], [58, 52], [66, 60], [68, 73], [62, 85]], 'light');
    k.face(50.5, 63, 0.92, { look: 'smug', mouth: 'smirk' });
  },
  riptide(k: Kit) {
    k.crown = [58, 14, 20];
    k.pen.solid([[6, 92, 1], [12, 72], [20, 50], [36, 28], [58, 17], [80, 22], [92, 40, 1], [80, 37], [72, 41], [74, 47, 1], [66, 47], [64, 53], [72, 66], [86, 78], [96, 92, 1]], { lit: [66, 34, 0.88] });
    k.pen.fill([[36, 33], [57, 21], [78, 25], [88, 35, 1], [77, 32], [68, 36], [66, 42, 1], [60, 38], [52, 38], [48, 44, 1], [44, 38]], 'white');
    k.arms('out', 20, 66, { w: 5.5, hand: 'claw', len: 0.95 });
    k.face(47, 58, 1.02, { look: 'angry', mouth: 'fangs' });
    if (!k.small) for (const [x, y, w] of [[20, 86, 10], [70, 85, 14], [44, 89, 8]] as const) k.pen.line([[x, y], [x + w / 2, y - 2.4], [x + w, y]], 1.3, 'light');
  },
  avalanche(k: Kit) {
    k.crown = [50, 14, 28];
    k.legs(13, 82, { tone: 'extra', foot: 'extra', w: 5.5 });
    k.arms('up', 30, 50, { tone: 'extra', w: 5, hand: 'mitt' });
    k.pen.solid(ring(50, 51, 35, 35, 16, (i) => 1 + (i % 3 === 0 ? 0.03 : i % 3 === 1 ? -0.025 : 0)));
    if (!k.small) {
      k.crack([[22, 40], [27, 35], [33, 33]], 1.3, 'shade');
      k.crack([[72, 72], [66, 77], [58, 79]], 1.3, 'shade');
    }
    k.face(50, 46, 1.15, { look: 'angry', mouth: 'zig' });
    // A ski it picked up on the way down.
    k.pen.limb([[72, 20], [84, 4]], 3.4, 'extra');
  },
  summit(k: Kit) {
    k.crown = [50, 8, 18];
    k.arms('hips', 26, 66, { w: 6 });
    k.pen.solid([[4, 92, 1], [16, 72], [26, 56, 1], [32, 48], [46, 14, 1], [52, 9], [58, 18, 1], [68, 44], [76, 52, 1], [84, 70], [96, 92, 1]], { lit: [64, 48, 0.88] });
    k.pen.solid([[33.4, 45, 1], [46, 14, 1], [52, 9], [58, 18, 1], [67.6, 43, 1], [61, 38, 1], [56, 45, 1], [50, 37, 1], [44, 46, 1], [39, 39, 1]], { fill: 'white', ink: 0.7 });
    k.face(50, 60, 1.12, { look: 'smug', mouth: 'flat', drop: 15 });
    if (!k.small) {
      k.crack([[18, 82], [24, 77], [27, 80]], 1.3);
      k.crack([[78, 80], [73, 75], [70, 78]], 1.3);
    }
  },
  drift(k: Kit) {
    k.crown = [50, 12, 24];
    k.arms('up', 25, 52, { w: 6, hand: 'none' });
    k.pen.solid([[50, 14], [67, 19], [77, 34], [79, 54], [80, 74], [83, 86, 1], [74, 82], [67, 90, 1], [58, 83], [50, 91, 1], [42, 83], [33, 90, 1], [26, 82], [17, 86, 1], [20, 74], [21, 54], [23, 34], [33, 19]], { lit: [62, 38, 0.88] });
    k.face(50, 41, 1.08, { look: 'round', mouth: 'oh', cheeks: true });
  },
  flare(k: Kit) {
    k.crown = [50, 8, 24];
    k.legs(9, 76, { w: 4.5 });
    k.pen.solid(spiked(50, 48, 42, 42, 11, 0.24, 0.05), { fill: 'extra' });
    k.pen.solid(ring(50, 48, 27, 27, 12));
    k.face(50, 45, 0.98, { look: 'angry', mouth: 'grin' });
  },
  cascade(k: Kit) {
    k.crown = [50, 14, 25];
    k.arms('down', 25, 54, { w: 6 });
    k.pen.solid([[50, 14], [66, 18], [76, 32], [78, 54], [81, 72], [90, 84], [94, 92, 1], [6, 92, 1], [10, 84], [19, 72], [22, 54], [24, 32], [34, 18]], { lit: [63, 40, 0.88] });
    // Runny edges.
    for (const [x, y, h, w] of [[30, 24, 15, 4.6], [39, 19, 8, 4], [66, 22, 20, 4.6]] as const) k.pen.fill([[x - w, y, 1], [x + w, y - 1, 1], [x + w * 0.7, y + h * 0.7], [x, y + h], [x - w * 0.7, y + h * 0.7]], 'light');
    k.face(50, 48, 1.1, { eyes: 'odd', look: 'round', mouth: 'gape' });
    k.drop(16, 66, 0.9, 'light');
    k.drop(88, 60, 1.1, 'light');
  },
  gale(k: Kit) {
    k.crown = [50, 10, 32];
    k.arms('out', 26, 46, { w: 4.5, hand: 'claw' });
    const band = (y: number, w: number, h: number, dx: number): Dot[] => ring(50 + dx, y, w, h, 12);
    k.pen.solid(band(84, 9, 6, 6));
    k.pen.solid(band(73, 16, 8.5, 1));
    k.pen.solid(band(59, 25, 11, -2));
    k.pen.solid(band(39, 33, 16, 1));
    k.pen.solid(band(20, 39, 10, 0));
    k.pen.fill(ring(51, 18, 29, 5.4, 12), 'shade');
    k.face(50, 40, 1.02, { look: 'angry', mouth: 'zig', drop: 15 });
  },
  frost(k: Kit) {
    k.crown = [50, 8, 18];
    k.legs(9, 82, { w: 4.5 });
    k.arms('hips', 21, 58, { w: 4.5, hand: 'claw' });
    k.pen.solid([[24, 46, 1], [12, 24, 1], [32, 30, 1]], { fill: 'extra' });
    k.pen.solid([[76, 46, 1], [88, 24, 1], [68, 30, 1]], { fill: 'extra' });
    k.pen.solid([[50, 6, 1], [70, 28, 1], [76, 60, 1], [62, 88, 1], [38, 88, 1], [24, 60, 1], [30, 28, 1]], { lit: [60, 38, 0.86] });
    k.pen.fill([[50, 10, 1], [66, 29, 1], [52, 33, 1], [36, 28, 1]], 'light');
    if (!k.small) k.pen.line([[62, 80, 1], [70, 60, 1]], 1.6, 'light');
    k.face(50, 50, 0.98, { look: 'smug', mouth: 'flat' });
  },
  surge(k: Kit) {
    k.crown = [50, 12, 22];
    k.legs(10, 84, { w: 5 });
    k.arms('flex', 21, 48, { w: 5.5, hand: 'fist' });
    k.pen.solid(box(40, 7, 20, 13, 3), { fill: 'whiteShade', shade: null });
    k.pen.solid(box(28, 15, 44, 72, 7));
    k.pen.fill([[29.4, 62, 1], [50, 63.5], [70.6, 62, 1], [70.6, 80], [66, 85.6], [34, 85.6], [29.4, 80]], 'extra');
    k.pen.line([[29, 62], [50, 63.5], [71, 62]], 1.6);
    k.face(50, 37, 1, { look: 'angry', mouth: 'grin' });
    k.bolt(50, 74.5, 0.85, 'hot');
  },
  horizon(k: Kit) {
    k.crown = [50, 30, 30];
    const rays = spiked(50, 84, 48, 60, 17, 0.17).filter(([, y]) => y < 92);
    k.pen.solid(rays, { fill: 'extra' });
    k.arms('hips', 34, 72, { w: 5.5 });
    k.pen.solid([[12, 92, 1], [14, 74], [23, 57], [36, 48], [50, 45], [64, 48], [77, 57], [86, 74], [88, 92, 1]]);
    for (const [y, x] of [[84, 14.6], [89, 13]] as const) k.pen.line([[x, y], [100 - x, y]], 1.8, 'extra');
    k.cool(50, 62, 1.12, { mouth: 'smirk', drop: 15 });
  },
  eclipse(k: Kit) {
    k.crown = [50, 14, 26];
    k.pen.solid(spiked(50, 50, 45, 45, 13, 0.2, 0.06), { fill: 'extra', shade: 'hot', lit: [50, 50, 0.999] });
    k.pen.fill(ring(50, 50, 35, 35, 12), 'hot');
    k.legs(10, 80, { w: 5 });
    k.pen.solid(ring(50, 51, 31, 31, 12));
    k.spots([[31, 63, 4.4], [66, 70, 5.4], [68, 33, 3.4]]);
    k.face(50, 47, 1.05, { look: 'angry', mouth: 'smirk' });
  },
  nova(k: Kit) {
    k.crown = [50, 12, 18];
    k.star(14, 22, 5, 'hot', 12);
    k.star(88, 26, 4, 'white', -10);
    k.star(90, 78, 4.4, 'hot', 20);
    const tips = spiked(50, 53, 45, 45, 5, 0.42);
    k.pen.solid(tips, { lit: [56, 46, 0.86] });
    k.face(50, 50, 0.96, { eyes: 'close', look: 'round', mouth: 'gape' });
  },
  squall(k: Kit) {
    k.crown = [50, 10, 20];
    bird(k, { wing: 'whiteShade', look: 'angry' });
    // The chip was yours.
    k.pen.turned(-28, 58, 56, () => k.pen.solid(box(50, 53, 22, 5.4, 1.4), { fill: 'hot', shade: null }));
  },
  thunder(k: Kit) {
    k.crown = [50, 6, 22];
    k.bolt(50, 13, 1.05, 'hot', 4);
    k.bolt(39, 17, 0.72, 'hot', -22);
    k.bolt(61, 17, 0.72, 'hot', 26);
    bird(k, { wing: 'body', look: 'angry' });
    k.pen.solid([[47, 55, 1], [53, 55, 1], [55, 63], [50, 67], [45, 63]], { fill: 'tongue', shade: null });
  },
  monsoon(k: Kit) {
    k.crown = [50, 24, 26];
    // Umbrella, for what it is worth.
    k.pen.limb([[84, 66], [84, 26]], 2.6, 'whiteShade', null);
    k.pen.solid([[60, 27, 1], [66, 14], [84, 5], [102, 14], [108, 27, 1], [100, 24], [92, 28, 1], [84, 24.5], [76, 28, 1], [68, 24]], { fill: 'extra' });
    for (const d of [-1, 1]) k.pen.solid(ring(50 + d * 27, 81, 15, 10, 10));
    k.pen.solid([[50, 34], [63, 30], [74, 34], [80, 48], [82, 66], [78, 82], [66, 90], [34, 90], [22, 82], [18, 66], [20, 48], [26, 34], [37, 30]], { lit: [62, 50, 0.88] });
    k.pen.solid(ring(50, 74, 20, 14, 10), { fill: 'belly', ink: 0 });
    k.arms('out', 27, 66, { w: 5, side: 1, fixed: true, len: 0.55, hand: 'fist' });
    k.arms('down', 27, 62, { w: 5, side: -1 });
    k.face(50, 39, 1.06, { eyes: 'wide', look: 'sleepy', mouth: 'flat', drop: 16, bite: 1.5 });
    for (const [x, y] of [[14, 22], [30, 12], [8, 50], [46, 14]] as const) k.drop(x, y, 0.6);
  },
  cyclone(k: Kit) {
    k.crown = [50, 8, 20];
    k.pen.solid(box(45, 6, 10, 20, 3), { fill: 'extra' });
    k.pen.solid([[24, 28, 1], [50, 22], [76, 28, 1], [72, 36, 1], [28, 36, 1]], { fill: 'extra' });
    k.arms('out', 32, 48, { w: 4.6, hand: 'fist' });
    k.pen.solid([[14, 44], [22, 34], [50, 31], [78, 34], [86, 44], [80, 58], [62, 76], [53, 91, 1], [47, 91, 1], [38, 76], [20, 58]], { lit: [62, 44, 0.88] });
    k.pen.fill([[24.4, 64, 1], [50, 69], [75.6, 64, 1], [68, 71, 1], [50, 75], [32, 71, 1]], 'extra');
    k.face(50, 46, 1.02, { eyes: 'odd', look: 'round', mouth: 'zig', drop: 13.5 });
    if (!k.small) for (const [x, y, w] of [[14, 82, 14], [70, 86, 16], [22, 90, 10]] as const) k.pen.line([[x, y], [x + w / 2, y + 2], [x + w, y]], 1.8, 'fx', 0.6);
  },
  meteor(k: Kit) {
    k.crown = [42, 24, 24];
    k.pen.solid([[30, 34, 1], [52, 16], [92, 2, 1], [76, 20], [98, 22, 1], [80, 38], [92, 48, 1], [74, 66], [60, 86, 1]], { fill: 'extra', lit: [70, 30, 0.86] });
    k.pen.fill([[38, 38, 1], [58, 25], [80, 14, 1], [70, 32], [82, 36, 1], [66, 56], [58, 76, 1]], 'hot');
    k.pen.solid(ring(42, 58, 31, 31, 11, (i) => 1 + (i % 2 ? 0.035 : -0.03)));
    k.spots([[24, 72, 5], [55, 80, 4.4], [60, 40, 4]]);
    k.face(41, 55, 1.1, { eyes: 'odd', look: 'angry', mouth: 'gape' });
  },
  aurora(k: Kit) {
    k.crown = [50, 14, 26];
    jelly(k);
    k.pen.fill([[24.6, 40, 1], [50, 45], [75.4, 40, 1], [76.6, 47, 1], [50, 52], [23.4, 47, 1]], 'extra', 0.9);
    k.cool(50, 37, 1.05, { mouth: 'grin', drop: 15 });
    k.star(14, 26, 4.4, 'hot', 8);
    k.star(88, 34, 3.6, 'white', 24);
  },
  ebb(k: Kit) {
    k.crown = [50, 14, 26];
    jelly(k);
    k.face(50, 40, 1, { eyes: 'dots', look: 'round', mouth: 'smile', cheeks: true });
  },
  zephyr(k: Kit) {
    k.crown = [50, 6, 24];
    k.pen.line([[50, 74], [46, 80], [54, 85], [49, 92]], 1.8, 'fx');
    k.arms('hips', 27, 46, { w: 4.4 });
    k.pen.solid([[50, 68, 1], [56, 77, 1], [44, 77, 1]], { shade: null });
    k.pen.solid([[50, 6], [68, 11], [79, 27], [78, 46], [66, 62], [50, 71], [34, 62], [22, 46], [21, 27], [32, 11]], { lit: [61, 30, 0.87] });
    k.pen.fill(ring(66, 22, 4.6, 7, 8), 'light');
    k.face(49, 37, 1.02, { look: 'smug', mouth: 'smile', cheeks: true });
  },
  tide(k: Kit) {
    k.crown = [44, 26, 28];
    k.pen.solid([[78, 66, 1], [90, 52], [88, 38], [80, 28, 1], [92, 30], [96, 36], [100, 28], [108, 26, 1], [106, 40], [100, 50], [96, 70], [86, 84, 1]]);
    // Spout.
    for (const [a, b] of [[-12, 8], [0, 3], [12, 8]] as const) k.pen.limb([[44, 28], [44 + a * 0.4, 14], [44 + a, b + 4], [44 + a * 1.35, b + 10]], 3, 'sweat', null);
    k.pen.solid([[44, 27], [62, 30], [78, 42], [90, 62], [90, 80], [76, 90], [44, 92], [16, 89], [6, 74], [8, 54], [16, 38], [28, 30]], { lit: [56, 48, 0.9] });
    k.pen.solid([[9, 74, 1], [26, 68], [46, 68], [66, 74], [82, 86, 1], [66, 90.4], [40, 91], [18, 88]], { fill: 'belly', ink: 0.6 });
    if (!k.small) for (const [x, y] of [[24, 73], [40, 73], [56, 76]] as const) k.pen.line([[x, y], [x + 2, 81], [x + 7, 88]], 1, 'ink', 0.45);
    k.pen.solid([[70, 66, 1], [84, 70], [88, 82, 1], [76, 82]], { fill: 'body' });
    k.face(38, 49, 1.02, { eyes: 'wide', look: 'smug', mouth: 'smirk', drop: 11, bite: 1.25 });
  },
  torrent(k: Kit) {
    k.crown = [50, 16, 26];
    // Tail and back plates.
    k.pen.solid([[68, 72, 1], [86, 82], [96, 64, 1], [98, 82], [84, 92], [64, 91, 1]]);
    k.legs(14, 80, { w: 8, size: 1.15 });
    k.arms('down', 24, 58, { w: 5.5, hand: 'claw' });
    k.pen.solid([[50, 30], [66, 34], [74, 50], [76, 70], [68, 86], [50, 89], [32, 86], [24, 70], [26, 50], [34, 34]]);
    k.pen.solid(ring(50, 73, 16, 14, 10), { fill: 'belly', ink: 0.4 });
    for (const d of [-1, 1]) k.pen.solid(ring(50 + d * 13, 25, 11, 11, 9));
    k.pen.solid([[50, 24], [70, 28], [78, 42], [88, 50], [86, 60], [70, 64], [50, 65], [30, 64], [14, 60], [12, 50], [22, 42], [30, 28]], { lit: [62, 38, 0.88] });
    k.face(50, 27, 1.02, { look: 'angry', mouth: 'zig', drop: 27, bite: 2.1, eyes: 'wide' });
    for (const d of [-1, 1]) k.pen.oval(50 + d * 7, 42, 1.8, 1.3, 'ink');
  },
  undertow(k: Kit) {
    k.crown = [50, 12, 26];
    k.legs(11, 82, { w: 5 });
    k.arms('flex', 29, 52, { w: 5, hand: 'fist' });
    k.pen.solid(ring(50, 51, 34, 34, 12));
    const band = (pts: Dot[], tone: 'extra' | 'light' | 'hot' | 'tongue') => k.pen.line(pts, 4.2, tone);
    band([[22, 34], [44, 22], [72, 28]], 'extra');
    band([[19, 62], [36, 78], [62, 81]], 'tongue');
    band([[80, 40], [76, 64], [60, 82]], 'extra');
    band([[27, 28], [22, 46], [24, 68]], 'hot');
    band([[36, 20], [58, 18], [76, 32]], 'light');
    k.pen.solid(ring(50, 52, 23, 19, 10), { ink: 0.6 });
    k.face(50, 48, 1.02, { look: 'angry', mouth: 'grin', drop: 14 });
  },
  current(k: Kit) {
    k.crown = [54, 10, 20];
    k.pen.limb([[6, 78], [22, 88], [52, 88], [74, 80], [72, 64], [50, 58], [40, 48], [48, 34]], 21, 'body');
    k.pen.line([[24, 80], [52, 80], [66, 74], [64, 69], [46, 65], [32, 50]], 2.4, 'extra');
    k.pen.solid(ring(55, 30, 23, 19, 11));
    k.horn(74, 22, 11, -9, 8, 2);
    k.horn(36, 22, -11, -8, 8, -2);
    k.face(56, 27, 1, { look: 'angry', mouth: 'zig', drop: 13.5 });
    k.bolt(18, 58, 0.8, 'hot', -14);
    k.bolt(90, 52, 0.95, 'hot', 12);
  },
  spindrift(k: Kit) {
    k.crown = [50, 26, 24];
    k.pair([[56, 32, 1], [58, 14], [66, 1], [73, 6], [71, 22], [66, 35, 1]], (e) => {
      k.pen.solid(e);
      k.pen.fill(e.map(([x, y, c]): Dot => [e[1][0] + (x - e[1][0]) * 0.45 + (x > 50 ? 3 : -3), 16 + (y - 16) * 0.62, c]), 'extra');
    });
    k.legs(11, 84, { w: 5.5, size: 1.25 });
    k.arms('up', 20, 66, { w: 5 });
    k.pen.solid([[50, 28], [64, 31], [74, 42], [75, 54], [70, 64], [72, 78], [64, 88], [50, 90], [36, 88], [28, 78], [30, 64], [25, 54], [26, 42], [36, 31]], { lit: [60, 48, 0.88] });
    k.pen.fill(ring(50, 78, 13, 9, 10), 'light');
    k.face(50, 48, 1, { eyes: 'odd', look: 'round', mouth: 'off' });
    k.pen.oval(50, 58, 2.8, 2.1, 'extra', { ink: true });
    if (k.mood === 'idle') for (const d of [-1, 1]) k.pen.solid([[50 + d * 0.2, 62.4, 1], [50 + d * 4.6, 62.4, 1], [50 + d * 4.2, 69.4, 1], [50 + d * 0.2, 69.4, 1]], { fill: 'tooth', shade: null, ink: 0.7 });
    else k.face(50, 48, 1, { eyes: 'none', mouth: 'gape', drop: 18, bite: 0.7 });
  },
} satisfies Record<string, (k: Kit) => void>;

function jelly(k: Kit) {
  const wave = (x: number, d: number): Dot[] => [[x, 56], [x + d, 66], [x - d * 0.7, 77], [x + d * 0.9, 88]];
  for (const [x, d, w] of [[31, -4, 5], [69, 4, 5], [40, 4, 4.4], [60, -4, 4.4]] as const) k.pen.limb(wave(x, d), w, 'extra');
  k.pen.solid([[50, 13], [68, 18], [80, 34], [81, 54, 1], [74, 61], [66, 55, 1], [58, 62], [50, 55, 1], [42, 62], [34, 55, 1], [26, 61], [19, 54, 1], [20, 34], [32, 18]], { lit: [62, 32, 0.88] });
}

export interface BirdOptions {
  wing?: Tone;
  look?: 'angry' | 'smug' | 'sleepy' | 'round';
  eyes?: 'close' | 'two' | 'dots' | 'odd';
  cheeks?: boolean;
  belly?: boolean;
}

/** Upright bird: folded wings that fly up when something happens. */
export function bird(k: Kit, o: BirdOptions = {}) {
  k.claws(9, 84, { tone: 'extra' });
  const up = k.mood === 'laugh' || k.mood === 'hurt' || k.mood === 'ko';
  const wing: Dot[] = up
    ? [[70, 50, 1], [80, 36], [94, 30, 1], [92, 42], [97, 50, 1], [86, 56], [86, 64, 1], [72, 66, 1]]
    : [[69, 46, 1], [79, 54], [85, 68], [86, 80, 1], [78, 75], [76, 82, 1], [68, 74]];
  k.pair(wing, (w) => k.pen.solid(w, { fill: o.wing ?? 'body' }));
  k.pen.solid([[50, 13], [63, 16], [71, 28], [73, 44], [76, 62], [73, 77], [62, 86], [50, 88], [38, 86], [27, 77], [24, 62], [27, 44], [29, 28], [37, 16]], { lit: [61, 38, 0.88] });
  if (o.belly !== false) k.pen.fill(ring(51, 70, 17, 14, 10), 'belly');
  k.face(50, 34, 1, { eyes: o.eyes ?? 'close', look: o.look ?? 'angry', mouth: 'beak', drop: 13, cheeks: o.cheeks });
}

