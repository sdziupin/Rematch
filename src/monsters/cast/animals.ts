import type { Kit } from '../kit';
import { box, puffs, ring, shift, spiked, type Dot, type Tone } from '../pen';
import { bird } from './weather';

/** Beasts, fish, bugs and birds. */

export const ANIMALS = {
  ridge(k: Kit) {
    k.crown = [50, 6, 22];
    lizard(k, 'extra');
    k.face(50, 30, 1, { look: 'smug', mouth: 'fangs', drop: 16 });
  },
  kaiju(k: Kit) {
    k.crown = [50, 6, 22];
    lizard(k, 'extra');
    k.face(50, 30, 1.04, { look: 'angry', mouth: 'gape', drop: 17 });
    // Downtown, briefly.
    const tower = (x: number, y: number, w: number) => {
      k.pen.solid([[x, y, 1], [x + w, y, 1], [x + w, 93, 1], [x, 93, 1]], { fill: 'whiteShade', shade: null });
      if (!k.small) for (let wy = y + 3.4; wy < 90; wy += 5) for (let wx = x + 2.4; wx < x + w - 1.6; wx += 3.6) k.pen.fill([[wx, wy, 1], [wx + 1.7, wy, 1], [wx + 1.7, wy + 2.5, 1], [wx, wy + 2.5, 1]], (wx + wy) % 3 < 1 ? 'hot' : 'pupil');
    };
    tower(4, 74, 9);
    tower(12, 80, 10);
    tower(80, 78, 8);
    tower(87, 71, 9);
  },
  mammoth(k: Kit) {
    k.crown = [50, 10, 26];
    for (const d of [-1, 1]) k.pen.limb([[50 + d * 19, 74], [50 + d * 20, 87]], 14, 'body');
    k.pair([[68, 30], [82, 26], [90, 38], [84, 54], [72, 52]], (e) => k.pen.solid(e));
    const coat: Dot[] = [[50, 22], [68, 26], [80, 42], [84, 62], [86, 80, 1], [76, 76], [72, 86, 1], [64, 79], [57, 88, 1], [50, 80], [43, 88, 1], [36, 79], [28, 86, 1], [24, 76], [14, 80, 1], [16, 62], [20, 42], [32, 26]];
    k.pen.solid(coat, { lit: [62, 46, 0.89] });
    k.pen.solid([[34, 30, 1], [32, 18], [41, 20, 1], [44, 8], [51, 15, 1], [58, 7], [60, 19, 1], [69, 18], [66, 30, 1], [50, 34]], { fill: 'extra' });
    k.horns(10, 60, 22, 2, 8, 17, 'tooth');
    k.pen.limb(k.mood === 'hurt' || k.mood === 'laugh' ? [[50, 52], [50, 66], [62, 70], [66, 56]] : [[50, 52], [50, 68], [46, 80], [36, 82]], 10.5, 'body');
    if (!k.small) for (const y of [59, 65, 71]) k.pen.line([[45.6, y], [50, y + 1.6], [54.4, y]], 1.2, 'shade');
    k.face(50, 42, 1.02, { look: 'angry', mouth: 'off' });
  },
  apex(k: Kit) {
    k.crown = [48, 6, 22];
    k.legs(10, 82, { w: 6, size: 1.2 });
    k.pen.solid([[70, 34, 1], [94, 24, 1], [90, 42], [80, 56, 1]]);
    k.pair([[72, 54, 1], [86, 60], [92, 74, 1], [80, 72], [70, 68, 1]], (f) => k.pen.solid(k.mood === 'hurt' || k.mood === 'laugh' ? f.map(([x, y, c]): Dot => [x, 116 - y, c]) : f));
    k.pen.solid([[48, 5], [60, 14], [71, 32], [77, 54], [73, 76], [60, 88], [40, 88], [26, 76], [23, 54], [28, 32], [37, 14]], { lit: [60, 36, 0.88] });
    k.pen.fill([[50, 46], [64, 48], [71, 60], [68, 74], [58, 84], [42, 84], [32, 74], [29, 60], [36, 48]], 'white');
    k.face(50, 34, 1.02, { look: 'angry', mouth: 'gape', drop: 21, bite: 1.25 });
    if (!k.small) for (const d of [0, 4]) k.pen.line([[73.4 - d, 44 + d * 0.4], [71.4 - d, 51]], 1.4);
  },
  dune(k: Kit) {
    k.crown = [50, 8, 20];
    k.pen.solid([[27, 92, 1], [27, 58], [29, 34], [37, 18], [50, 12], [63, 18], [71, 34], [73, 58], [73, 92, 1]], { lit: [62, 40, 0.88] });
    for (const y of [64, 74, 84]) k.pen.line([[27.6, y - 3], [50, y + 2], [72.4, y - 3]], 1.8, 'shade');
    k.face(50, 30, 1, { eyes: 'three', look: 'smug', mouth: 'gape', drop: 20, bite: 1.05 });
    k.pen.solid([[2, 92, 1], [12, 84], [26, 87], [40, 82], [58, 87], [76, 82], [90, 86], [98, 92, 1]], { fill: 'extra' });
  },
  shoal(k: Kit) {
    k.crown = [50, 14, 26];
    k.pair([[78, 50, 1], [92, 40, 1], [90, 52], [95, 62, 1], [80, 62, 1]], (f) => k.pen.solid(f, { fill: 'extra' }));
    k.pen.solid(spiked(50, 52, 41, 38, 15, 0.21), { fill: 'extra' });
    k.pen.solid(ring(50, 52, 32, 30, 12));
    k.pen.fill([[24, 64, 1], [50, 58], [76, 64, 1], [66, 76], [50, 81], [34, 76]], 'belly');
    k.face(50, 45, 1.06, { eyes: 'wide', look: 'sad', mouth: 'oh', drop: 15, bite: 1.2, cheeks: true });
  },
  onyx(k: Kit) {
    k.crown = [50, 20, 24];
    cat(k, { collar: true });
    k.face(50, 42, 1.02, { look: 'smug', mouth: 'smirk', drop: 15, bite: 0.8 });
    whiskers(k, 'fx');
  },
  tiger(k: Kit) {
    k.crown = [50, 20, 24];
    cat(k, { stripes: true });
    k.pen.fill(ring(50, 56, 11, 6.6, 9), 'white');
    k.face(50, 41, 1.02, { look: 'angry', mouth: 'fangs', drop: 15, bite: 0.9 });
    k.pen.solid([[46.4, 50, 1], [53.6, 50, 1], [50, 54, 1]], { fill: 'tongue', shade: null, ink: 0.7 });
    whiskers(k, 'ink');
  },
  reef(k: Kit) {
    k.crown = [50, 24, 24];
    crab(k, false);
    k.face(50, 67, 1, { eyes: 'none', mouth: 'flat', drop: 0 });
  },
  lobster(k: Kit) {
    k.crown = [50, 16, 24];
    for (const [a, b] of [[-26, 5], [26, 3]] as const) k.pen.line([[50 + a * 0.24, 40], [50 + a * 0.8, 14], [50 + a * 1.7, b]], 2.2, 'body');
    crab(k, true);
    k.face(50, 64, 1.05, { eyes: 'none', mouth: 'grin', drop: 0 });
  },
  echo(k: Kit) {
    k.crown = [50, 18, 22];
    k.batWings(20, 48, 1.12);
    k.claws(7, 78, { tone: 'extra', w: 2.8 });
    k.pair([[56, 32, 1], [66, 8, 1], [73, 36, 1]], (e) => {
      k.pen.solid(e);
      k.pen.fill([[e[1][0] + (e[0][0] - e[1][0]) * 0.62, 30, 1], [e[1][0], 15, 1], [e[1][0] + (e[2][0] - e[1][0]) * 0.62, 31, 1]], 'extra');
    });
    k.pen.solid(ring(50, 53, 25, 28, 12));
    k.pen.fill(ring(51, 68, 14, 11, 10), 'belly');
    k.face(50, 46, 1.04, { look: 'round', eyes: 'two', mouth: 'fangs', drop: 15 });
  },
  abyss(k: Kit) {
    k.crown = [46, 16, 26];
    k.pen.solid([[76, 56, 1], [96, 38, 1], [91, 56], [97, 76, 1], [76, 64, 1]], { fill: 'extra' });
    k.pen.limb([[46, 26], [40, 8], [24, 6], [16, 18]], 2.2, 'extra', null);
    k.pen.fill(ring(15, 24, 11, 11, 10), 'hot', 0.28);
    k.pen.solid(ring(15, 24, 5.8, 5.8, 9), { fill: 'hot', shade: null });
    k.pen.solid([[46, 22], [64, 27], [78, 42], [82, 60], [74, 78], [54, 89], [32, 88], [14, 76], [8, 58], [14, 40], [28, 27]], { lit: [58, 44, 0.89] });
    k.pen.solid([[62, 66, 1], [76, 68], [80, 80, 1], [66, 78]], { fill: 'extra' });
    k.face(43, 43, 0.98, { look: 'angry', mouth: 'zig', drop: 22, bite: 2 });
  },
  lagoon(k: Kit) {
    k.crown = [50, 14, 24];
    k.legs(11, 82, { w: 6, size: 1.5, tone: 'body' });
    k.pair([[70, 30, 1], [90, 20, 1], [85, 32], [92, 42, 1], [83, 44], [84, 54, 1], [71, 48, 1]], (f) => k.pen.solid(f, { fill: 'shade', shade: null }));
    k.arms('out', 25, 60, { w: 5.5, hand: 'claw' });
    k.pen.solid([[50, 14], [66, 18], [75, 32], [75, 52], [78, 70], [68, 86], [50, 89], [32, 86], [22, 70], [25, 52], [25, 32], [34, 18]], { lit: [62, 38, 0.88] });
    k.face(50, 37, 1.06, { eyes: 'odd', look: 'round', mouth: 'gape', drop: 17 });
    // Rubber ring, size S.
    k.pen.solid([[18, 72], [26, 66, 1], [50, 72], [74, 66, 1], [82, 72], [80, 80], [66, 86], [50, 87.6], [34, 86], [20, 80]], { fill: 'extra' });
    if (!k.small) for (const x of [28, 50, 72]) k.pen.fill([[x - 4, x === 50 ? 73 : 69, 1], [x + 4, x === 50 ? 73 : 69, 1], [x + 3.4, x === 50 ? 86 : 83, 1], [x - 3.4, x === 50 ? 86 : 83, 1]], 'white');
  },
  trench(k: Kit) {
    k.crown = [50, 8, 24];
    k.pen.fill([[50, 18, 1], [16, 0, 1], [84, 0, 1]], 'hot', 0.22);
    k.pen.solid([[50, 24], [66, 28], [76, 44], [78, 64], [76, 92, 1], [24, 92, 1], [22, 64], [24, 44], [34, 28]], { lit: [62, 48, 0.88] });
    k.pen.solid(ring(50, 58, 15, 11, 10), { fill: 'belly', ink: 0.5 });
    k.face(50, 45, 1.05, { eyes: 'dots', look: 'angry', mouth: 'off' });
    k.pen.solid(ring(50, 52, 6.4, 4.8, 9), { fill: 'tongue', shade: null });
    if (k.mood === 'idle' || k.mood === 'worried') for (const d of [-1, 1]) k.pen.solid([[50 + d * 0.2, 61, 1], [50 + d * 4, 61, 1], [50 + d * 3.6, 68, 1], [50 + d * 0.2, 68, 1]], { fill: 'tooth', shade: null, ink: 0.7 });
    else k.face(50, 45, 1, { eyes: 'none', mouth: 'gape', drop: 19, bite: 0.7 });
    k.hat('hard', 50, 30, 1.15, 'extra');
    k.pen.solid(ring(50, 18, 5.4, 5.4, 9), { fill: 'hot', shade: null });
    k.pen.solid([[2, 92, 1], [10, 82], [28, 78], [50, 82], [72, 78], [90, 82], [98, 92, 1]], { fill: 'extraShade', shade: null });
    for (const s of [-1, 1]) {
      const x = 50 + s * 27;
      for (const t of [-5.4, 0, 5.4]) k.pen.solid([[x + t - 2.4, 80, 1], [x + t, 90, 1], [x + t + 2.4, 80, 1]], { fill: 'tooth', shade: null, ink: 0.8 });
      k.pen.solid(ring(x, 77, 10, 6.4, 9));
    }
  },
  overhang(k: Kit) {
    k.crown = [50, 26, 24];
    k.pen.line([[50, 0], [50, 30]], 1.8, 'fx');
    for (const [y, up, reach, end] of [[42, -20, 38, 16], [48, -10, 45, 40], [56, 0, 45, 68], [63, 8, 36, 88]] as const)
      for (const s of [-1, 1]) k.pen.limb([[50 + s * 18, y], [50 + s * reach * 0.86, y + up, 1], [50 + s * reach, end]], 3.6, 'body', null);
    k.pen.solid(ring(50, 52, 26, 25, 12));
    k.pen.fill([[50, 66, 1], [56, 72, 1], [50, 76, 1], [44, 72, 1]], 'extra');
    k.face(50, 50, 1.02, { eyes: 'many', look: 'angry', mouth: 'fangs', drop: 13, bite: 0.9 });
  },
  keel(k: Kit) {
    k.crown = [50, 8, 24];
    k.pen.solid([[72, 80, 1], [88, 76], [98, 82, 1], [92, 88], [76, 92, 1]]);
    k.arms('hips', 30, 60, { w: 7, hand: 'none' });
    k.pen.solid([[50, 24], [66, 28], [76, 42], [84, 62], [86, 80], [76, 91], [24, 91], [14, 80], [16, 62], [24, 42], [34, 28]], { lit: [62, 52, 0.89] });
    k.horns(8, 58, 3, 26, 7, 1.5, 'tooth');
    k.face(50, 41, 0.98, { look: 'smug', mouth: 'off' });
    k.pen.solid([[50, 51], [60, 49], [68, 55], [64, 64], [54, 64], [50, 61, 1], [46, 64], [36, 64], [32, 55], [40, 49]], { fill: 'belly' });
    if (!k.small) for (const d of [-1, 1]) for (const [x, y] of [[8, 56], [12, 59], [7, 60]] as const) k.pen.oval(50 + d * x, y, 0.9, 0.9, 'ink');
    k.pen.oval(50, 51, 4.4, 3, 'ink');
    if (k.mood === 'ko' || k.mood === 'hurt' || k.mood === 'laugh') k.pen.solid(ring(50, 68, 5, 4, 8), { fill: 'mouth', shade: null });
    k.hat('captain', 50, 28, 1.12);
  },
  'keel-lite'(k: Kit) {
    k.crown = [50, 22, 22];
    k.pen.solid([[66, 82, 1], [84, 76], [94, 82, 1], [86, 87], [70, 91, 1]]);
    k.pair([[68, 66, 1], [82, 74], [84, 86, 1], [72, 80]], (f) => k.pen.solid(f));
    k.pen.solid([[50, 30], [64, 34], [72, 48], [74, 66], [74, 82], [64, 91], [36, 91], [26, 82], [26, 66], [28, 48], [36, 34]], { lit: [60, 54, 0.88] });
    k.pen.fill(ring(51, 77, 15, 10, 10), 'light');
    k.face(50, 50, 0.98, { eyes: 'close', look: 'round', mouth: 'smile', drop: 17, cheeks: true });
    k.pen.oval(50, 60, 3.6, 2.6, 'ink');
    k.pen.solid([[38, 35, 1], [36, 26], [50, 21], [64, 26], [62, 35, 1], [50, 38]], { fill: 'white' });
    k.pen.line([[38, 33], [50, 36], [62, 33]], 2.6, 'extra');
  },
  mast(k: Kit) {
    k.crown = [50, 10, 22];
    bird(k, { wing: 'extra', look: 'smug', eyes: 'two' });
    k.pen.line([[30, 24], [50, 28], [71, 34]], 2);
    k.pen.solid(ring(61, 34, 9.4, 9, 9), { fill: 'pupil', shade: null });
    // Bandana.
    k.pen.solid([[72, 22, 1], [84, 16, 1], [82, 24], [87, 31, 1], [72, 27, 1]], { fill: 'tongue', shade: null });
    k.pen.solid([[27, 27, 1], [31, 15], [42, 9], [58, 9], [69, 15], [73, 27, 1], [50, 21]], { fill: 'tongue', shade: null });
    if (!k.small) for (const [x, y] of [[38, 16.4], [50, 13.6], [62, 16.4]] as const) k.pen.oval(x, y, 1.5, 1.5, 'white');
  },
  'mast-lite'(k: Kit) {
    k.crown = [50, 14, 22];
    k.claws(8, 84, { tone: 'extra' });
    k.pen.solid([[50, 14], [64, 21], [74, 40], [77, 60], [70, 80], [50, 89], [30, 80], [23, 60], [26, 40], [36, 21]], { lit: [60, 44, 0.88] });
    k.spots([[33, 74, 3], [66, 76, 3.6], [58, 24, 2.6]], 'extra');
    const gap = k.calm ? 0 : 3;
    k.pen.solid([[25, 46, 1], [32, 40 - gap, 1], [38, 45 - gap, 1], [45, 38 - gap, 1], [52, 44 - gap, 1], [59, 38 - gap, 1], [66, 44 - gap, 1], [75, 41, 1], [77, 60, 1], [70, 64, 1], [63, 59, 1], [56, 65, 1], [49, 60, 1], [42, 65, 1], [35, 60, 1], [29, 64, 1], [23, 58, 1]], { fill: 'pupil', shade: null });
    k.face(50, 50, 0.92, { eyes: 'close', look: 'round', mouth: 'off', gaze: [0.3, 0], dark: 'eyes' });
    const open = k.mood === 'laugh' || k.mood === 'hurt' || k.out;
    if (open) k.pen.solid([[45, 57, 1], [55, 57, 1], [50, 68, 1]], { fill: 'tongue', shade: null });
    k.pen.solid([[44, 57, 1], [50, 54], [56, 57, 1], [50, open ? 60 : 65, 1]], { fill: 'hot' });
  },
  katana(k: Kit) {
    k.crown = [50, 14, 24];
    for (const s of [-1, 1]) {
      k.pen.limb([[50 + s * 5, 76], [50 + s * 18, 72, 1], [50 + s * 22, 91]], 3.4, 'body', null);
      k.pen.limb([[50 + s * 3, 80], [50 + s * 8, 84, 1], [50 + s * 10, 92]], 3.4, 'body', null);
      k.pen.limb([[50 + s * 6, 18], [50 + s * 14, 5], [50 + s * 24, 6]], 1.6, 'body', null);
    }
    k.pen.solid([[50, 42], [57, 50], [59, 68], [55, 84], [50, 90, 1], [45, 84], [41, 68], [43, 50]]);
    if (!k.small) for (const y of [62, 70, 78]) k.pen.line([[42.6, y], [50, y + 2], [57.4, y]], 1.3, 'shade');
    const lift = k.mood === 'worried' || k.mood === 'ko' || k.mood === 'sleep' ? 16 : 0;
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, c?: 0 | 1): Dot => [50 + s * x, y + lift, c];
      k.pen.limb([p(6, 52), p(22, 60, 1), p(30, 44)], 5, 'body');
      const blade = [p(26, 46, 1), p(33, 47, 1), p(40, 30), p(36, 10, 1), p(31, 26)];
      k.pen.solid(s > 0 ? blade : blade.reverse(), { fill: 'white' });
    }
    k.pen.solid([[50, 46], [40, 40], [26, 26], [27, 15], [40, 14], [50, 17], [60, 14], [73, 15], [74, 26], [60, 40]], { lit: [58, 25, 0.86] });
    k.face(50, 24, 1.02, { eyes: 'wide', look: 'angry', mouth: 'flat', drop: 13.5, bite: 0.6 });
  },
  shogun(k: Kit) {
    k.crown = [50, 8, 26];
    for (const s of [-1, 1]) k.pen.limb([[50 + s * 20, 74], [50 + s * 34, 72, 1], [50 + s * 36, 91]], 4.6, 'extra', null);
    k.legs(10, 82, { w: 6, tone: 'extra' });
    k.arms('flex', 27, 58, { w: 6, tone: 'extra', hand: 'fist' });
    k.pen.solid([[45, 36, 1], [46, 21], [42, 15], [33, 11, 1], [36, 5, 1], [46, 7], [50, 11], [54, 7], [64, 5, 1], [67, 11, 1], [58, 15], [54, 21], [55, 36, 1]], { fill: 'extra' });
    k.pen.solid([[50, 31], [68, 35], [79, 50], [80, 68], [70, 83], [50, 88], [30, 83], [20, 68], [21, 50], [32, 35]], { lit: [62, 50, 0.88] });
    k.pen.line([[50, 70], [50, 87]], 1.8);
    k.pen.line([[23, 68], [36, 72], [50, 70], [64, 72], [77, 68]], 1.8);
    k.pair([[56, 40, 1], [72, 35, 1], [88, 26, 1], [82, 44], [70, 46, 1]], (c) => k.pen.solid(c, { fill: 'hot', shade: null }));
    k.pen.solid([[28, 42, 1], [50, 36], [72, 42, 1], [70, 48, 1], [50, 43], [30, 48, 1]], { fill: 'hot', shade: null });
    k.face(50, 54, 0.98, { look: 'angry', mouth: 'fangs', drop: 13 });
  },
  hundred(k: Kit) {
    k.crown = [66, 14, 20];
    const body: readonly (readonly [number, number, number])[] = [[10, 82, 7], [21, 80, 9], [34, 78, 10.5], [48, 77, 11.5], [62, 74, 12], [70, 60, 12.5]];
    for (const [x, y, r] of body) {
      if (y > 70) for (const d of [-3.4, 3.4]) {
        k.pen.limb([[x + d, y + r * 0.5], [x + d * 1.15, 90]], 2.6, 'body', null);
        k.foot(x + d * 1.15, 92.4, 1, 0.58, 'extra');
      }
      k.pen.solid(ring(x, y, r, r * 0.94, 9));
    }
    for (const d of [-1, 1]) {
      k.pen.limb([[66 + d * 7, 22], [66 + d * 13, 10], [66 + d * 20, 9]], 1.8, 'body', null);
      k.pen.solid(ring(66 + d * 21, 9, 3.4, 3.4, 7), { fill: 'extra' });
    }
    k.pen.solid(ring(66, 39, 23, 21, 11));
    k.face(66, 35, 1.02, { look: 'smug', mouth: 'grin', drop: 14 });
  },
  lull(k: Kit) {
    k.crown = [50, 16, 22];
    k.legs(14, 80, { tone: 'extra', w: 5.5 });
    k.pen.solid(puffs(50, 54, [[26, 56, 13], [32, 38, 13], [50, 30, 14], [68, 38, 13], [74, 56, 13], [66, 72, 13], [50, 76, 13], [34, 72, 13]], 72));
    k.pair([[68, 46, 1], [80, 43], [87, 50, 1], [78, 55], [68, 53, 1]], (e) => k.pen.solid(e, { fill: 'extra' }));
    k.pen.solid([[50, 34], [64, 38], [69, 50], [64, 63], [50, 69], [36, 63], [31, 50], [36, 38]], { fill: 'extra' });
    k.pen.solid(puffs(50, 34, [[41, 36, 6.4], [50, 32, 7.4], [59, 36, 6.4]], 40), { shade: null });
    k.face(50, 50, 0.96, { eyes: 'two', look: 'sleepy', mouth: 'smile', drop: 14, lid: 'extraShade' });
  },
  swivel(k: Kit) {
    k.crown = [50, 10, 26];
    k.claws(8, 85, { tone: 'hot' });
    const up = !k.calm || k.mood === 'laugh';
    k.pair(up ? [[70, 52, 1], [84, 38], [95, 34, 1], [92, 48], [94, 58, 1], [72, 68, 1]] : [[70, 48, 1], [82, 58], [84, 76, 1], [76, 78], [70, 86, 1], [64, 74]], (w) => k.pen.solid(w, { fill: 'extra' }));
    k.pen.solid([[50, 34], [66, 40], [75, 58], [71, 78], [60, 88], [40, 88], [29, 78], [25, 58], [34, 40]]);
    k.pen.fill(ring(51, 70, 16, 14, 10), 'belly');
    if (!k.small) for (const [x, y] of [[43, 66], [51, 66], [59, 66], [47, 73], [55, 73]] as const) k.pen.line([[x - 2.6, y], [x, y + 2.4], [x + 2.6, y]], 1.3, 'shade');
    k.pen.turned(k.mood === 'ko' ? 40 : 17, 50, 44, () => {
      k.pen.solid([[50, 17], [62, 16], [76, 7, 1], [78, 28], [76, 44], [64, 55], [50, 57], [36, 55], [24, 44], [22, 28], [24, 7, 1], [38, 16]], { lit: [60, 32, 0.88] });
      for (const d of [-1, 1]) k.pen.fill(ring(50 + d * 12.4, 34, 14.6, 14.6, 10), 'belly');
      k.face(50, 34, 1.12, { eyes: 'two', look: 'round', mouth: 'none' });
      k.pen.solid([[45.4, 40, 1], [50, 37.6], [54.6, 40, 1], [50, 49, 1]], { fill: 'hot' });
    });
  },
  'bow-in'(k: Kit) {
    k.crown = [50, 10, 22];
    penguin(k);
    k.face(50, 33, 1, { eyes: 'close', look: 'round', mouth: 'beak', drop: 13, cheeks: true });
    k.bow(50, 58, 0.95, 'tongue');
  },
  'bow-out'(k: Kit) {
    k.crown = [50, 12, 26];
    bear(k, { patches: 'pupil', limbs: 'extra' });
    // Towel, well earned.
    k.pen.solid([[27, 56, 1], [50, 63], [73, 56, 1], [77, 63], [76, 84, 1], [66, 85, 1], [66, 68], [50, 72], [34, 68], [34, 85, 1], [24, 84, 1], [23, 63]], { fill: 'sweat', shade: null });
  },
  sloth(k: Kit) {
    k.crown = [50, 24, 24];
    k.pen.limb([[0, 14], [50, 11], [100, 15]], 7, 'extra');
    if (!k.small) k.pen.solid([[78, 11, 1], [86, 2], [94, 4, 1], [88, 11]], { fill: 'light', shade: null });
    for (const s of [-1, 1]) {
      k.pen.limb([[50 + s * 17, 58], [50 + s * 27, 38], [50 + s * 25, 14]], 9, 'body');
      if (!k.small) for (const t of [-3, 0, 3]) k.pen.limb([[50 + s * 25 + t, 9], [50 + s * 25 + t, 18]], 1.6, 'tooth', null);
      k.pen.limb([[50 + s * 13, 82], [50 + s * 18, 92]], 9, 'body');
    }
    k.pen.solid([[50, 44], [66, 52], [72, 68], [67, 84], [50, 90], [33, 84], [28, 68], [34, 52]]);
    k.pen.solid(ring(50, 44, 25, 21, 11));
    k.pen.solid([[50, 33], [62, 32], [69, 42], [64, 54], [50, 58], [36, 54], [31, 42], [38, 32]], { fill: 'belly', ink: 0.5 });
    k.pair([[53, 38], [62, 36], [71, 46, 1], [61, 48], [54, 45]], (m) => k.pen.fill(m, 'shade'));
    k.face(50, 42, 0.82, { look: 'sleepy', mouth: 'smile', drop: 14, bite: 1.1 });
    k.pen.oval(50, 48, 3.2, 2.2, 'ink');
  },
  turbo(k: Kit) {
    k.crown = [28, 12, 20];
    // Engine first: this snail has priorities.
    k.pen.turned(98, 88, 44, () => k.fire(88, 44, 15, k.mood === 'worried' || k.mood === 'sleep' ? 7 : 22));
    k.pen.solid([[72, 33, 1], [88, 35, 1], [90, 53, 1], [74, 54, 1]], { fill: 'whiteShade', shade: null });
    k.pen.solid([[4, 92, 1], [6, 82], [15, 72], [17, 56], [26, 48], [37, 54], [41, 72], [58, 80], [82, 84], [98, 92, 1]], { lit: [40, 66, 0.9] });
    k.pen.solid(ring(62, 57, 26, 26, 12), { fill: 'extra' });
    k.pen.line([[62, 57], [68, 53], [72, 60], [64, 69], [51, 64], [49, 50], [62, 41], [78, 48]], 2.4);
    for (const [x, y] of [[20, 34], [36, 32]] as const) k.pen.limb([[27 + (x - 28) * 0.4, 54], [x, y]], 4, 'body');
    k.face(28, 30, 0.92, { look: 'smug', mouth: 'off', lid: 'body', balls: true });
    k.face(27, 62, 0.7, { eyes: 'none', mouth: 'grin', drop: 0 });
    if (!k.small) for (const [y, w] of [[24, 12], [68, 9], [80, 12]] as const) k.pen.line([[98 - w, y], [98, y]], 1.8, 'fx', 0.6);
  },
  buzz(k: Kit) {
    k.crown = [50, 12, 22];
    k.pair([[56, 48, 1], [70, 24], [90, 14], [97, 26], [84, 42], [62, 54, 1]], (w) => k.pen.solid(w, { fill: 'white', lit: [66, 34, 0.86] }));
    for (const [x, y] of [[13, 86], [20, 76], [9, 92]] as const) for (const s of [-1, 1]) k.pen.limb([[50 + s * 6, 60], [50 + s * (x + 4), 62 + x * 0.2, 1], [50 + s * x, y]], 1.6, 'body', null);
    k.pen.solid([[50, 46], [61, 54], [62, 68], [55, 82], [50, 90, 1], [45, 82], [38, 68], [39, 54]]);
    for (const y of [62, 70, 78]) k.pen.line([[39.6 + (y - 62) * 0.22, y], [50, y + 2], [60.4 - (y - 62) * 0.22, y]], 2.6, 'extra');
    for (const s of [-1, 1]) k.pen.limb([[50 + s * 6, 20], [50 + s * 11, 8], [50 + s * 19, 6]], 1.6, 'body', null);
    k.pen.solid(ring(50, 34, 21, 18, 11));
    k.face(50, 30, 1.14, { eyes: 'close', look: 'angry', mouth: 'none' });
    const tip = k.mood === 'ko' ? [64, 62] : k.mood === 'worried' ? [58, 70] : [50, 76];
    k.pen.solid([[46.4, 42, 1], [53.6, 42, 1], [tip[0], tip[1], 1]], { fill: 'extra', shade: null });
  },
  shrimp(k: Kit) {
    k.crown = [40, 14, 20];
    for (const [a, b, c, d] of [[34, 20, 10, 10], [44, 18, 24, 3]] as const) k.pen.line([[a, b], [(a + c) / 2, b - 12], [c, d]], 2, 'body');
    k.pen.solid([[30, 84, 1], [16, 76, 1], [14, 86], [20, 91], [15, 96, 1], [32, 92, 1]], { fill: 'extra' });
    const back: readonly (readonly [number, number, number])[] = [[35, 85, 9], [49, 86, 11], [63, 80, 13], [71, 66, 15], [68, 50, 17]];
    for (const [x, y, r] of back) k.pen.solid(ring(x, y, r, r, 9));
    for (const [x, y] of [[44, 72], [52, 70], [57, 63]] as const) k.pen.limb([[x + 5, y + 4], [x - 5, y + 2]], 2.8, 'extra', null);
    k.pen.solid(ring(45, 35, 23, 20, 11));
    k.face(43, 31, 1, { look: 'sleepy', mouth: 'flat', drop: 14 });
    // The laptop that started it.
    k.pen.solid([[2, 46, 1], [15, 44, 1], [21, 63, 1], [8, 65, 1]], { fill: 'whiteShade', shade: null });
    k.pen.fill([[4.4, 48, 1], [13.6, 46.6, 1], [18.4, 61, 1], [9.4, 62.4, 1]], 'sweat');
    k.pen.solid([[8, 63, 1], [35, 61, 1], [38, 66, 1], [10, 68, 1]], { fill: 'whiteShade', shade: null });
  },
  turtle(k: Kit) {
    k.crown = [50, 6, 20];
    k.legs(20, 78, { w: 9, size: 1.35 });
    k.arms('flex', 27, 58, { w: 7, hand: 'fist', len: 0.86 });
    k.pen.solid(ring(50, 60, 34, 29, 12), { fill: 'extra' });
    k.pen.solid(ring(50, 64, 25, 21, 11), { fill: 'belly', ink: 0.7 });
    k.pen.line([[26.4, 60], [50, 63], [73.6, 60]], 1.6, 'bellyShade');
    k.pen.line([[50, 63], [50, 84]], 1.6, 'bellyShade');
    k.pen.solid([[50, 8], [63, 12], [69, 26], [65, 42], [57, 50], [43, 50], [35, 42], [31, 26], [37, 12]]);
    k.hat('band', 50, 17, 0.86, 'tongue');
    k.face(50, 29, 0.92, { look: 'smug', mouth: 'smirk', drop: 15 });
  },
  crane(k: Kit) {
    k.crown = [46, 8, 16];
    k.pen.limb([[52, 70], [52, 91]], 2.8, 'extra', null);
    k.pen.limb([[46, 91], [60, 91]], 2.8, 'extra', null);
    k.pen.limb([[60, 70], [74, 74, 1], [62, 84]], 2.8, 'extra', null);
    const up = k.mood !== 'worried' && k.mood !== 'ko' && k.mood !== 'sleep';
    k.pair(up ? [[62, 56, 1], [76, 40], [94, 34, 1], [90, 46], [96, 54, 1], [85, 57], [86, 66, 1], [68, 68, 1]] : [[62, 52, 1], [76, 60], [84, 78, 1], [72, 76], [66, 72, 1]], (w) => {
      k.pen.solid(w, { fill: 'white' });
      if (!k.small) k.pen.fill([w[2], [w[3][0], w[3][1]], w[4], [(w[2][0] + w[3][0]) / 2, (w[2][1] + w[4][1]) / 2]].map(([x, y]): Dot => [x, y, 1]), 'pupil');
    });
    k.pen.solid([[50, 48], [66, 52], [73, 64], [64, 77], [48, 79], [34, 72], [31, 60], [38, 51]]);
    k.pen.limb([[46, 58], [40, 44], [48, 34], [46, 24]], 9, 'body');
    k.pen.solid(ring(47, 21, 16.5, 14, 10));
    k.pen.solid([[34, 14, 1], [40, 7], [54, 7], [60, 14, 1], [47, 11]], { fill: 'tongue', shade: null });
    k.pen.solid([[45, 25, 1], [52, 25, 1], [50, 45, 1]].map(([x, y, c]): Dot => [x, y, c as 1]), { fill: 'extra' });
    k.face(48, 20, 0.76, { eyes: 'close', look: 'smug', mouth: 'off' });
  },
  goose(k: Kit) {
    k.crown = [44, 8, 15];
    k.claws(10, 82, { tone: 'extra', w: 3.6, size: 1.15 });
    k.pen.solid([[72, 60, 1], [84, 52], [97, 40, 1], [92, 54], [98, 58, 1], [86, 72], [74, 76, 1]]);
    const up = k.mood !== 'worried' && k.mood !== 'ko' && k.mood !== 'sleep';
    if (up) k.pen.solid([[36, 62, 1], [22, 50], [4, 46, 1], [10, 56], [3, 62, 1], [13, 67], [9, 75, 1], [24, 76], [38, 76, 1]], { fill: 'white' });
    k.pen.solid([[52, 47], [70, 50], [80, 62], [76, 77], [60, 85], [42, 83], [30, 73], [31, 58], [40, 50]], { lit: [62, 58, 0.88] });
    // The neck comes at you first.
    k.pen.limb([[46, 64], [34, 52], [35, 40], [44, 26]], 12.5, 'body');
    k.pen.solid(up ? [[56, 54, 1], [70, 44], [92, 34, 1], [88, 47], [97, 52, 1], [86, 59], [90, 68, 1], [74, 70], [58, 70, 1]] : [[54, 56, 1], [68, 54], [84, 68, 1], [76, 71], [76, 78, 1], [60, 74]], { fill: 'white' });
    k.pen.solid(ring(44, 21, 16.5, 13.5, 10));
    k.face(44, 18, 0.84, { eyes: 'close', look: 'angry', mouth: 'beak', drop: 14, bite: 1.25 });
    if (k.mood === 'idle' && !k.small) for (const [x, y, a] of [[21, 26, -4], [18, 34, 0], [22, 42, 4]] as const) k.pen.line([[x, y], [x - 9, y + a]], 2.2, 'fx');
  },
  peacock(k: Kit) {
    k.crown = [50, 16, 14];
    const flat = k.mood === 'ko' || k.mood === 'sleep' || k.mood === 'worried';
    const spread = flat ? 0.62 : 1;
    const long = flat ? 0.82 : 1;
    const feathers = [-84, -56, -28, 0, 28, 56, 84].map((a) => (a * spread * Math.PI) / 180);
    for (const a of [...feathers].sort((m, n) => Math.abs(n) - Math.abs(m))) {
      const tipX = 50 + Math.sin(a) * 43 * long;
      const tipY = 62 - Math.cos(a) * 52 * long;
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      const mid = (f: number, w: number): Dot => [50 + (tipX - 50) * f + nx * w, 62 + (tipY - 62) * f + ny * w];
      k.pen.solid([[50, 66, 1], mid(0.5, 6.4), mid(0.86, 9.4), mid(1.1, 0), mid(0.86, -9.4), mid(0.5, -6.4)], { fill: 'extra' });
      const [ex, ey] = mid(0.86, 0);
      k.pen.oval(ex, ey, 5.6, 5.6, 'hot');
      k.pen.oval(ex, ey, 3.4, 3.4, 'body');
      if (!k.small) k.pen.oval(ex, ey, 1.6, 1.6, 'pupil');
    }
    k.claws(6, 84, { tone: 'hot', w: 3 });
    k.pen.solid([[50, 24], [61, 27], [66, 38], [64, 50], [70, 64], [67, 79], [58, 87], [50, 88], [42, 87], [33, 79], [30, 64], [36, 50], [34, 38], [39, 27]], { lit: [59, 44, 0.86] });
    for (const [x, y] of [[41, 9], [50, 5], [59, 9]] as const) {
      k.pen.line([[50, 25], [x, y]], 1.8);
      k.pen.oval(x, y, 2.7, 2.7, 'hot', { ink: true });
    }
    k.arms('hips', 15, 58, { w: 4.4, hand: 'leaf', size: 0.9 });
    k.face(50, 38, 0.84, { eyes: 'close', look: 'smug', mouth: 'beak', drop: 13, cheeks: true });
  },
  ledge(k: Kit) {
    k.pen.solid(box(14, 88, 72, 8, 1), { fill: 'whiteShade' });
    bird(k, { wing: 'shade', look: 'sleepy', eyes: 'odd' });
    // The oily collar every pigeon is so proud of.
    if (!k.out) {
      k.pen.fill([[27.4, 49], [38, 54], [50, 55.6], [62, 54], [72.6, 49], [74, 55], [62, 60.4], [50, 62], [38, 60.4], [26, 55]], 'fx', 0.75);
      k.pen.line([[27, 55], [38, 60], [50, 61.6], [62, 60], [73.4, 55]], 1.5, 'light');
    }
  },
  kraken(k: Kit) {
    k.crown = [50, 6, 26];
    const arm = (pts: Dot[], w: number) => {
      k.pen.limb(pts, w, 'body');
      if (!k.small) for (const [x, y] of pts.slice(1, -1)) k.pen.oval(x, y, w * 0.24, w * 0.24, 'belly');
    };
    for (const s of [-1, 1]) {
      const p = (x: number, y: number): Dot => [50 + s * x, y];
      const lift = k.mood === 'ko' || k.mood === 'sleep' ? 26 : 0;
      arm([p(18, 58), p(34, 60), p(45, 48 + lift), p(38, 34 + lift), p(32, 41 + lift)], 7);
      arm([p(14, 66), p(30, 78), p(44, 72), p(47, 82), p(38, 90)], 7.4);
      arm([p(6, 70), p(12, 84), p(24, 91), p(30, 86)], 7.4);
    }
    k.pen.solid([[50, 6], [68, 11], [78, 28], [75, 46], [68, 58], [66, 72], [50, 78], [34, 72], [32, 58], [25, 46], [22, 28], [32, 11]], { lit: [62, 32, 0.88] });
    k.spots([[36, 18, 3.4], [44, 12, 2.2], [67, 22, 2.8]]);
    k.face(50, 43, 1.1, { look: 'angry', mouth: 'gape', drop: 16 });
  },
  hydra(k: Kit) {
    k.crown = [50, 6, 34];
    k.pen.solid([[72, 80, 1], [88, 82], [97, 66, 1], [97, 84], [84, 92], [68, 91, 1]]);
    k.legs(14, 80, { w: 9, size: 1.3 });
    const neck = (x: number, y: number) => k.pen.limb([[50 + (x - 50) * 0.4, 68], [50 + (x - 50) * 0.86, 52], [x, y]], 11, 'body');
    neck(20, 32);
    neck(80, 32);
    k.pen.solid([[50, 54], [66, 58], [75, 72], [70, 86], [50, 90], [30, 86], [25, 72], [34, 58]]);
    k.pen.fill(ring(50, 76, 15, 11, 10), 'belly');
    neck(50, 24);
    const looks = ['angry', 'sleepy', 'smug'] as const;
    ([[20, 27, -8], [80, 27, 8], [50, 17, 0]] as const).forEach(([x, y, deg], i) =>
      k.pen.turned(deg, x, y, () => {
        for (const d of [-1, 1]) k.horn(x + d * 8, y - 8, d * 5, -9, 5, d * 1.5);
        k.pen.solid([[x, y - 13], [x + 12, y - 9], [x + 15, y + 2], [x + 10, y + 13], [x, y + 16], [x - 10, y + 13], [x - 15, y + 2], [x - 12, y - 9]]);
        k.face(x, y - 1, 0.68, { look: looks[i], mouth: i === 0 ? 'fangs' : i === 1 ? 'flat' : 'gape', drop: 14, bite: i === 2 ? 0.9 : 1 });
      }),
    );
  },
  gargoyle(k: Kit) {
    k.crown = [50, 10, 24];
    k.batWings(18, 48, 1.16, 'extra');
    k.pen.solid([[8, 82, 1], [92, 82, 1], [88, 92, 1], [12, 92, 1]], { fill: 'whiteShade', shade: null });
    k.pen.solid([[50, 40], [66, 46], [74, 62], [76, 82, 1], [24, 82, 1], [26, 62], [34, 46]]);
    for (const s of [-1, 1]) {
      k.pen.limb([[50 + s * 20, 58], [50 + s * 24, 70], [50 + s * 13, 79]], 7, 'body');
      for (const t of [-3.4, 0, 3.4]) k.pen.solid([[50 + s * 13 + t - 1.6, 80, 1], [50 + s * 13 + t, 86, 1], [50 + s * 13 + t + 1.6, 80, 1]], { fill: 'tooth', shade: null, ink: 0.7 });
    }
    k.horns(12, 22, 8, -15, 9, -5, 'extra');
    k.pair([[70, 30, 1], [88, 20, 1], [82, 36], [70, 42, 1]], (e) => k.pen.solid(e));
    k.pen.solid([[50, 15], [64, 18], [73, 30], [70, 46], [60, 57], [50, 60], [40, 57], [30, 46], [27, 30], [36, 18]], { lit: [60, 34, 0.88] });
    k.face(50, 35, 1.02, { look: 'angry', mouth: 'tusks', drop: 15 });
  },
} satisfies Record<string, (k: Kit) => void>;

function lizard(k: Kit, plates: Tone) {
  const tail: Dot[] = [[68, 72, 1], [82, 80], [92, 70], [94, 54, 1], [100, 72], [94, 88], [80, 92], [62, 91, 1]];
  for (const [x, y, dx, dy, w] of [[90, 62, 9, -6, 7], [88, 74, 10, -3, 8], [50, 14, 0, -13, 10], [38, 18, -6, -10, 9], [62, 18, 6, -10, 9]] as const) k.horn(x, y, dx, dy, w, 0, plates);
  k.pen.solid(tail);
  k.legs(15, 78, { w: 10, size: 1.4 });
  k.pen.solid([[50, 12], [64, 15], [73, 27], [73, 42], [79, 60], [77, 78], [66, 89], [50, 91], [34, 89], [23, 78], [21, 60], [27, 42], [27, 27], [36, 15]], { lit: [62, 40, 0.88] });
  k.pen.solid([[50, 57], [62, 60], [67, 74], [61, 86], [50, 88], [39, 86], [33, 74], [38, 60]], { fill: 'belly', ink: 0.4 });
  if (!k.small) for (const y of [67, 74, 81]) k.pen.line([[36.4, y], [50, y + 2], [63.6, y]], 1.2, 'bellyShade');
  k.arms('down', 24, 56, { w: 5.5, hand: 'claw', len: 0.7 });
}

function cat(k: Kit, o: { stripes?: boolean; collar?: boolean }) {
  k.pen.limb([[66, 86], [84, 86], [90, 68], [82, 54]], 7.5, 'body');
  if (o.stripes) {
    k.pen.line([[88, 78], [94, 76]], 3);
    k.pen.line([[85, 63], [92, 60]], 3);
  }
  k.pen.solid([[50, 54], [64, 60], [71, 76], [70, 91, 1], [30, 91, 1], [29, 76], [36, 60]]);
  k.pen.fill([[50, 64], [59, 70], [60, 86], [50, 89], [40, 86], [41, 70]], 'belly');
  k.arms('guard', 17, 70, { w: 7, hand: 'mitt', len: 0.8, side: 1 });
  k.arms('guard', 17, 70, { w: 7, hand: 'mitt', len: 0.8, side: -1 });
  for (const d of [-1, 1]) k.pen.solid(ring(50 + d * 13, 89, 8.4, 5, 8));
  k.pen.solid([[50, 21], [60, 22], [74, 4, 1], [77, 27], [79, 42], [71, 57], [50, 65], [29, 57], [21, 42], [23, 27], [26, 4, 1], [40, 22]], { lit: [60, 38, 0.88] });
  k.pair([[65, 21, 1], [72, 11, 1], [73.4, 27, 1]], (e) => k.pen.fill(e, 'tongue'));
  if (o.stripes) {
    k.pen.fill([[47.4, 21.6, 1], [52.6, 21.6, 1], [50, 32, 1]], 'ink');
    k.pair([[56, 21.6, 1], [60.4, 22.4, 1], [56.6, 29, 1]], (s) => k.pen.fill(s, 'ink'));
    for (const y of [44, 51]) k.pair([[78.6, y - 2.4, 1], [70, y, 1], [77.4, y + 2.2, 1]], (s) => k.pen.fill(s, 'ink'));
  }
  if (o.collar) {
    k.pen.line([[37, 64.6], [50, 68], [63, 64.6]], 3.4, 'extra');
    k.pen.solid(ring(50, 71.4, 3.4, 3.4, 8), { fill: 'hot', shade: null });
  }
}

function whiskers(k: Kit, tone: Tone) {
  if (k.small) return;
  for (const d of [-1, 1]) for (const [a, b] of [[52, 49], [56, 57]] as const) k.pen.line([[50 + d * 21, a], [50 + d * 36, b]], 1.2, tone, 0.8);
}

/** A claw pointing up from its wrist at (x, y). */
function pincer(k: Kit, x: number, y: number, s: 1 | -1, size: number, deg: number) {
  const claw: Dot[] = [[0, 5], [-7, 1], [-9.6, -8], [-6.4, -16], [-0.6, -20, 1], [-1.6, -13], [0.4, -8, 1], [4, -12], [7.4, -18, 1], [10, -9], [6.6, 1]];
  k.pen.turned(deg * s, x, y, () => {
    const pts = claw.map(([px, py, c]): Dot => [x + px * size * s, y + py * size, c]);
    k.pen.solid(s > 0 ? pts : pts.reverse());
  });
}

function crab(k: Kit, strong: boolean) {
  for (const s of [-1, 1] as const) {
    for (const [x, y, e] of [[24, 72, 38], [20, 78, 32], [14, 82, 24]] as const) k.pen.limb([[50 + s * x, y], [50 + s * (e - 1), y - 2, 1], [50 + s * (e + 3), 91]], 3.8, 'body', null);
    const down = k.mood === 'ko' || k.mood === 'worried' || k.mood === 'sleep';
    const wrist: [number, number] = strong ? (down ? [38, 74] : [37, 36]) : down ? [37, 72] : [36, 46];
    k.pen.limb([[50 + s * 23, 62], [50 + s * 38, strong ? 58 : 62], [50 + s * wrist[0], wrist[1]]], 5.4, 'body');
    pincer(k, 50 + s * wrist[0], wrist[1], s, strong ? 1.3 : 1.02, down ? 120 : -8);
    k.pen.limb([[50 + s * 10, 52], [50 + s * 11, 36]], 4, 'body');
  }
  k.pen.solid(strong ? [[50, 44], [66, 48], [75, 62], [70, 78], [58, 88], [42, 88], [30, 78], [25, 62], [34, 48]] : [[50, 48], [68, 51], [80, 64], [74, 78], [60, 85], [40, 85], [26, 78], [20, 64], [32, 51]], { lit: [60, 58, 0.88] });
  if (strong && !k.small) for (const y of [76, 82]) k.pen.line([[33 + (y - 76) * 0.8, y], [50, y + 2.4], [67 - (y - 76) * 0.8, y]], 1.5, 'shade');
  k.face(50, 34, 1, { look: 'angry', mouth: 'off', lid: 'body', balls: true });
}

function penguin(k: Kit) {
  k.pen.solid(ring(38, 90, 9, 4, 8), { fill: 'extra' });
  k.pen.solid(ring(62, 90, 9, 4, 8), { fill: 'extra' });
  const up = k.mood === 'laugh' || k.mood === 'hurt';
  const wing: Dot[] = up ? [[70, 48, 1], [84, 38], [93, 24, 1], [90, 46], [73, 62, 1]] : [[70, 46, 1], [82, 58], [85, 76, 1], [76, 72], [70, 64, 1]];
  k.pair(wing, (w) => k.pen.solid(w));
  k.pen.solid([[50, 11], [65, 15], [74, 30], [76, 56], [73, 78], [62, 89], [38, 89], [27, 78], [24, 56], [26, 30], [35, 15]], { lit: [62, 40, 0.89] });
  k.pen.fill([[50, 30, 1], [58, 21], [68, 28], [68, 42], [66, 50], [70, 66], [65, 80], [50, 87], [35, 80], [30, 66], [34, 50], [32, 42], [32, 28], [42, 21]], 'white');
}

function bear(k: Kit, o: { patches: Tone; limbs: Tone }) {
  k.legs(14, 78, { w: 10, size: 1.35, tone: o.limbs });
  k.arms('hips', 25, 58, { w: 8.5, tone: o.limbs, len: 0.95 });
  k.pair(ring(71, 19, 9, 9, 9), (e) => k.pen.solid(e, { fill: o.limbs }));
  k.pen.solid([[50, 50], [68, 54], [76, 70], [70, 86], [50, 91], [30, 86], [24, 70], [32, 54]]);
  k.pen.solid([[50, 13], [68, 17], [79, 34], [74, 52], [60, 61], [40, 61], [26, 52], [21, 34], [32, 17]], { lit: [62, 32, 0.88] });
  k.pair(shift(ring(0, 0, 10.4, 12.4, 9), 61.6, 38), (p) => k.pen.fill(p, o.patches));
  k.face(50, 37, 0.9, { look: 'sleepy', mouth: 'smile', drop: 18.5, lid: 'extraShade', dark: 'eyes' });
  k.pen.oval(50, 47.4, 4, 2.7, 'ink');
}


