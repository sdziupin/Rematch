import type { Kit } from '../kit';
import { ring, spiked, type Dot } from '../pen';

/** The second lot of animals: the ones who only come out for the daily workout. */

export const ZOO = {
  squirrel(k: Kit) {
    k.crown = [44, 16, 22];
    // The tail is most of it.
    k.pen.solid([[58, 90, 1], [80, 90], [96, 74], [96, 50], [86, 28], [72, 20], [60, 28], [62, 40], [74, 42, 1], [78, 56], [72, 70], [56, 74, 1]], { lit: [84, 54, 0.86] });
    if (!k.small) k.pen.line([[70, 82], [84, 72], [87, 54], [79, 36], [70, 30]], 3.4, 'light', 0.8);
    k.legs(10, 80, { w: 6, size: 1.2 });
    k.pen.solid([[44, 52], [58, 56], [65, 70], [61, 84], [44, 90], [27, 84], [23, 70], [30, 56]]);
    k.pen.fill(ring(44, 74, 12.5, 12, 10), 'belly');
    for (const [x, d] of [[28, -1], [60, 1]] as const) {
      k.pen.solid([[x - 7, 30, 1], [x + d * 5, 6, 1], [x + 7, 28, 1]]);
      if (!k.small) k.pen.line([[x + d * 3.4, 12], [x + d * 6.4, 3]], 2.4, 'ink');
    }
    k.pen.solid([[44, 17], [58, 20], [67, 32], [66, 45], [57, 55], [44, 58], [31, 55], [22, 45], [21, 32], [30, 20]]);
    k.pen.fill([[44, 42], [55, 44], [60, 50], [54, 56], [44, 57.4], [34, 56], [28, 50], [33, 44]], 'belly');
    k.face(44, 34, 0.98, { eyes: 'odd', look: 'round', mouth: 'grin', drop: 15, bite: 0.7 });
    if (!k.out) k.pen.solid([[41, 53, 1], [47, 53, 1], [46.6, 58.6, 1], [44, 57.6, 1], [41.4, 58.6, 1]], { fill: 'tooth', shade: null, ink: 0.7 });
    // One nut, held like a trophy.
    k.pen.solid([[44, 84, 1], [36.6, 78], [36.4, 70, 1], [51.6, 70, 1], [51.4, 78]], { fill: 'extra' });
    k.pen.solid([[34.6, 71], [37, 65.6], [44, 64], [51, 65.6], [53.4, 71], [44, 72.6]], { fill: 'extraShade', shade: null });
    k.pen.line([[44, 64], [45.4, 60.6]], 2.2);
    for (const s of [-1, 1] as const) k.pen.limb([[44 + s * 18, 63], [44 + s * 20, 73], [44 + s * 10, 76]], 6);
  },
  meerkat(k: Kit) {
    k.crown = [50, 8, 19];
    // The rest of the lookout.
    for (const [x, y, s] of [[15, 74, 1], [86, 70, -1]] as const) {
      k.pen.solid([[x - 8, 93, 1], [x - 9, y + 4], [x - 4, y - 6], [x + 4, y - 6], [x + 9, y + 4], [x + 8, 93, 1]], { fill: 'shade', shade: null });
      if (!k.out) for (const d of [-3, 3]) k.pen.oval(x + d + s, y + 2, 1.7, k.mood === 'sleep' ? 0.5 : 2, 'ink');
    }
    k.pen.limb([[60, 84], [74, 90], [80, 84]], 4.4);
    k.legs(9, 78, { w: 7, size: 1.25 });
    k.pen.solid([[50, 40], [60, 44], [67, 60], [68, 76], [60, 88], [50, 90], [40, 88], [32, 76], [33, 60], [40, 44]]);
    k.pen.fill([[50, 52], [58, 56], [60, 70], [56, 84], [50, 86], [44, 84], [40, 70], [42, 56]], 'belly');
    k.pair([[64, 21], [72, 17], [75, 25], [70, 31]], (e) => k.pen.solid(e, { fill: 'extra' }));
    k.pen.solid([[50, 8], [62, 11], [71, 22], [71, 34], [61, 44], [50, 50], [39, 44], [29, 34], [29, 22], [38, 11]]);
    k.pair([[56, 21], [66, 20], [72, 28], [66, 36], [56, 34], [53, 27]], (e) => k.pen.fill(e, 'extra'));
    k.pen.fill([[50, 33], [58, 36], [58, 43], [50, 49], [42, 43], [42, 36]], 'belly');
    k.face(50, 27, 0.92, { look: 'round', mouth: 'flat', drop: 17, bite: 0.8, dark: 'eyes' });
    k.pen.solid([[46, 35.4, 1], [54, 35.4, 1], [50, 40, 1]], { fill: 'pupil', shade: null, ink: 0.6 });
    // One paw over the eyes, scanning the horizon.
    const looking = k.mood === 'idle' || k.mood === 'laugh';
    if (looking) k.pen.limb([[66, 58], [82, 46], [70, 17]], 5.4);
    k.arms('hug', 15, 60, { w: 5.4, side: looking ? -1 : undefined });
  },
  cobra(k: Kit) {
    k.crown = [50, 6, 26];
    const down = k.mood === 'ko' ? 12 : k.mood === 'sleep' ? 8 : 0;
    k.pen.limb([[50, 78], [40, 66 + down * 0.4], [50, 50 + down]], 14);
    k.pen.solid([[50, 7], [64, 9], [77, 20], [84, 38], [76, 54], [60, 62], [50, 63], [40, 62], [24, 54], [16, 38], [23, 20], [36, 9]].map(([x, y]): Dot => [x, y + down]), { lit: [62, 30 + down, 0.88] });
    k.pen.fill([[50, 32], [59, 38], [62, 50], [57, 60], [50, 62], [43, 60], [38, 50], [41, 38]].map(([x, y]): Dot => [x, y + down]), 'belly');
    if (!k.small) for (const y of [47, 53, 58]) k.pen.line([[42 + (y - 47) * 0.3, y + down], [50, y + 1.4 + down], [58 - (y - 47) * 0.3, y + down]], 1.3, 'bellyShade');
    k.pair([[71, 26], [78, 36], [73, 47], [66, 38]].map(([x, y]): Dot => [x, y + down]), (e) => k.pen.fill(e, 'extra'));
    k.face(50, 24 + down, 1, { look: 'sleepy', mouth: 'smirk', drop: 14.5, bite: 0.85 });
    if (k.calm && k.mood !== 'sleep') {
      k.pen.line([[52, 42 + down], [53, 49 + down]], 2.4, 'tongue');
      k.pen.line([[49.6, 53 + down], [53, 49 + down], [56, 53 + down]], 1.8, 'tongue');
    }
    // The basket it promised to stay in.
    k.pen.solid([[22, 68, 1], [78, 68, 1], [80, 80], [73, 92, 1], [27, 92, 1], [20, 80]], { fill: 'extra', lit: [62, 76, 0.9] });
    k.pen.solid([[17, 66], [20, 62], [80, 62], [83, 66], [80, 71], [20, 71]], { fill: 'extra' });
    if (!k.small) for (const [y, n] of [[77, 0], [84, 1]] as const) for (let x = 27 + n * 5; x < 74; x += 10) k.pen.line([[x, y], [x + 5, y + 1.2]], 1.8, 'extraShade');
  },
  raccoon(k: Kit) {
    k.crown = [50, 14, 26];
    // Striped tail on one side, the evidence on the other.
    const tail: Dot[] = [[64, 84, 1], [78, 88], [92, 78], [97, 58], [89, 46], [80, 52], [82, 66], [74, 74], [62, 74, 1]];
    k.pen.solid(tail);
    for (const [a, b, c, d] of [[79, 50, 98, 53], [82, 63, 96, 70], [77, 74, 87, 84]] as const) k.pen.line([[a, b], [(a + c) / 2, (b + d) / 2 + 1.6], [c - 1.6, d - 1]], 4.6, 'extra');
    k.legs(12, 80, { w: 7, size: 1.2, foot: 'extra' });
    k.pen.solid([[50, 52], [64, 57], [70, 72], [64, 86], [50, 90], [36, 86], [30, 72], [36, 57]]);
    k.pen.fill(ring(50, 74, 12, 12, 10), 'belly');
    k.pair([[60, 24], [64, 10], [74, 9], [79, 20], [74, 33]], (e) => k.pen.solid(e, { fill: 'extra' }));
    if (!k.small) k.pair([[66, 22], [68, 15], [73, 15], [75, 22], [71, 27]], (e) => k.pen.fill(e, 'belly'));
    k.pen.solid([[50, 15], [66, 18], [78, 30], [84, 43, 1], [76, 51], [64, 58], [50, 60], [36, 58], [24, 51], [16, 43, 1], [22, 30], [34, 18]]);
    k.pen.fill([[50, 30], [63, 25], [76, 31], [80, 42], [66, 50], [55, 46], [50, 40], [45, 46], [34, 50], [20, 42], [24, 31], [37, 25]], 'extra');
    k.pen.fill([[50, 42], [59, 46], [60, 53], [50, 58.6], [40, 53], [41, 46]], 'belly');
    k.face(50, 37, 1, { look: 'smug', mouth: 'smirk', drop: 17, bite: 0.8, dark: 'eyes' });
    k.pen.solid([[45.6, 44, 1], [54.4, 44, 1], [50, 49, 1]], { fill: 'pupil', shade: null, ink: 0.6 });
    // 1786. A very good year.
    k.arms('hips', 19, 64, { w: 6, handTone: 'extra', side: 1 });
    k.pen.limb([[32, 66], [22, 74], [18, 66]], 6);
    k.pen.solid([[3, 62, 1], [27, 50, 1], [30, 61, 1], [30, 69, 1], [4, 73, 1]], { fill: 'hot', shade: null });
    k.pen.line([[3, 62, 1], [30, 60, 1]], 1.5);
    for (const [x, y, r] of [[11, 67, 2.2], [20, 65.4, 1.6], [25, 57, 1.5]] as const) k.pen.oval(x, y, r, r, 'ink', { opacity: 0.55 });
    k.hand(18, 71, -1.2, -1, 'mitt', 1.1, 'extra');
  },
  kangaroo(k: Kit) {
    k.crown = [50, 14, 17];
    k.pen.solid([[62, 78, 1], [80, 84], [97, 78, 1], [94, 90], [78, 93], [60, 90, 1]]);
    k.legs(15, 74, { w: 9, size: 1.7, out: 3 });
    k.pen.solid([[50, 42], [62, 46], [72, 62], [74, 76], [64, 88], [50, 90], [36, 88], [26, 76], [28, 62], [38, 46]]);
    k.pen.fill([[50, 52], [60, 58], [62, 74], [56, 85], [50, 86], [44, 85], [38, 74], [40, 58]], 'belly');
    k.pair([[53, 16, 1], [56, 2], [64, -3], [68, 6], [63, 18, 1]], (e) => k.pen.solid(e));
    if (!k.small) k.pair([[57, 13], [59, 4], [63, 2], [64.6, 7], [61, 15]], (e) => k.pen.fill(e, 'blush'));
    k.pen.solid([[50, 12], [62, 15], [67, 25], [64, 36], [58, 47], [50, 50], [42, 47], [36, 36], [33, 25], [38, 15]]);
    k.pen.fill([[50, 33], [58, 36], [58, 44], [50, 48.6], [42, 44], [42, 36]], 'belly');
    k.face(50, 26, 0.86, { eyes: 'close', look: 'angry', mouth: 'grin', drop: 19.5, bite: 0.66 });
    k.pen.solid([[45.4, 34.4, 1], [54.6, 34.4, 1], [50, 39, 1]], { fill: 'pupil', shade: null, ink: 0.6 });
    // The referee.
    const ref = k.mood === 'sleep';
    for (const s of [-1, 1]) k.pen.solid([[50 + s * 2, 66, 1], [50 + s * 6, 56], [50 + s * 8, 66, 1]], { ink: 0.8 });
    k.pen.solid(ring(50, 71, 8, 7.4, 9), { ink: 0.8 });
    for (const s of [-1, 1]) k.pen.oval(50 + s * 3, 70, 1.4, ref ? 0.5 : 1.8, 'ink');
    k.pen.solid([[35, 73, 1], [50, 77], [65, 73, 1], [63, 84], [50, 88], [37, 84]], { fill: 'belly', ink: 0.8 });
    k.arms('guard', 21, 55, { w: 6, hand: 'fist', handTone: 'extra', size: 1.5 });
  },
  cerberus(k: Kit) {
    k.crown = [50, 12, 36];
    k.pen.solid([[72, 74, 1], [86, 70], [93, 56, 1], [96, 70], [88, 82], [72, 86, 1]]);
    k.legs(17, 78, { w: 11, size: 1.55 });
    k.pen.solid([[50, 48], [68, 52], [79, 66], [77, 82], [64, 90], [36, 90], [23, 82], [21, 66], [32, 52]]);
    k.pen.fill([[50, 66], [60, 70], [62, 82], [50, 88], [38, 82], [40, 70]], 'belly');
    const head = (x: number, y: number, deg: number, draw: () => void) =>
      k.pen.turned(deg, x, y, () => {
        for (const s of [-1, 1]) {
          const ear: Dot[] = [[x + s * 9, y - 12], [x + s * 18, y - 13], [x + s * 21, y], [x + s * 17, y + 9], [x + s * 12, y + 1]];
          k.pen.solid(s > 0 ? ear : ear.reverse(), { fill: 'extra' });
        }
        k.pen.solid([[x, y - 15], [x + 10, y - 13], [x + 14.6, y - 2], [x + 12, y + 9], [x + 8, y + 16], [x, y + 18.4], [x - 8, y + 16], [x - 12, y + 9], [x - 14.6, y - 2], [x - 10, y - 13]]);
        k.pen.fill([[x, y + 2], [x + 7.6, y + 5], [x + 8.6, y + 12], [x, y + 17], [x - 8.6, y + 12], [x - 7.6, y + 5]], 'belly');
        draw();
        k.pen.solid([[x - 4, y + 3.4, 1], [x + 4, y + 3.4, 1], [x, y + 7.2, 1]], { fill: 'pupil', shade: null, ink: 0.6 });
      });
    // Play, walk, fight. The one on the right is asleep until phase three.
    head(23, 45, -10, () => k.face(23, 41, 0.7, { look: 'round', mouth: 'smile', drop: 17.5, bite: 0.9 }));
    head(77, 45, 10, () => k.face(77, 41, 0.7, { look: 'sleepy', mouth: 'flat', drop: 18, bite: 0.8 }));
    head(50, 28, 0, () => k.face(50, 24, 0.78, { look: 'angry', mouth: 'fangs', drop: 18, bite: 0.86 }));
    k.pen.solid([[35, 58, 1], [50, 63], [65, 58, 1], [66, 64, 1], [50, 69.6], [34, 64, 1]], { fill: 'tongue', shade: null, ink: 0.8 });
    for (const [x, y] of [[40, 63.6], [50, 66.4], [60, 63.6]] as const) k.pen.solid(spiked(x, y, 2.9, 2.9, 4, 0.5), { fill: 'white', shade: null, ink: 0.6 });
  },
};
