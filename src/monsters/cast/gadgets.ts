import type { Kit } from '../kit';
import { box, puffs, ring, type Dot } from '../pen';

/** The second lot of objects with opinions, all of them from the daily plan. */

export const GADGETS = {
  inbox(k: Kit) {
    k.crown = [48, 14, 30];
    const letter = (deg: number, x: number, y: number) =>
      k.pen.turned(deg, x + 14, y + 20, () => {
        k.pen.solid(box(x, y, 28, 36, 2), { fill: 'white' });
        if (!k.small) for (const l of [7, 12.4, 17.8]) k.pen.line([[x + 5, y + l], [x + 23 - (l > 17 ? 8 : 0), y + l]], 1.6, 'whiteShade');
      });
    k.pen.solid([[14, 42, 1], [50, 16], [86, 42, 1]], { fill: 'shade', shade: null });
    letter(-17, 17, 13);
    letter(15, 52, 12);
    letter(-2, 34, 7);
    k.legs(15, 82, { w: 5.4, size: 1.1 });
    k.arms('hips', 35, 60, { w: 5.4 });
    k.pen.solid(box(13, 38, 74, 49, 4), { lit: [62, 56, 0.92] });
    k.pen.line([[15, 85], [34, 70]], 1.8, 'shade');
    k.pen.line([[85, 85], [66, 70]], 1.8, 'shade');
    k.face(50, 56, 1.08, { look: 'angry', mouth: 'grin', drop: 15.5 });
    // Forty more since you started reading this.
    k.pen.solid(ring(85, 36, 10.4, 10.4, 10), { fill: 'tongue', shade: null });
    if (!k.small) for (const x of [80.6, 88.2]) {
      k.pen.line([[x + 2.2, 34], [x, 36.4], [x - 2, 34], [x, 31.4], [x + 2.2, 34], [x + 1.6, 38.6], [x - 1, 41]], 1.7, 'white');
    } else k.pen.line([[85, 31], [85, 37]], 3, 'white');
  },
  piano(k: Kit) {
    k.crown = [50, 8, 34];
    k.arms('flex', 36, 44, { w: 6, hand: 'fist' });
    for (const x of [20, 72]) k.pen.solid(box(x, 78, 8, 14, 1.4), { fill: 'shade', shade: null });
    k.pen.solid(box(16, 14, 68, 70, 3), { lit: [62, 36, 0.92] });
    k.pen.solid(box(11, 7, 78, 9, 2.4));
    if (!k.small) k.pair([[64, 20], [78, 20], [78, 26]], (l) => k.pen.line(l, 1.6, 'light', 0.7));
    k.face(50, 34, 1.12, { look: 'angry', mouth: 'off' });
    // The keyboard is the grin.
    const open = k.mood === 'laugh' || k.mood === 'hurt' ? 5 : 0;
    if (open) k.pen.solid(box(12, 52, 76, 26, 4), { fill: 'mouth', shade: null });
    k.pen.solid(box(9, 53 + open, 82, 22, 4), { fill: 'shade', shade: null });
    k.pen.solid(box(13, 55.6 + open, 74, 15, 1.4), { fill: 'white', shade: 'whiteShade', lit: [50, 57 + open, 0.95] });
    const gone = k.out ? [2, 6] : k.damage > 1 ? [6] : [];
    const w = 74 / 9;
    for (let i = 0; i < 9; i++) {
      if (gone.includes(i)) k.pen.fill([[13 + i * w, 56.4 + open, 1], [13 + (i + 1) * w, 56.4 + open, 1], [13 + (i + 1) * w, 70 + open, 1], [13 + i * w, 70 + open, 1]], 'ink');
      if (i > 0) k.pen.line([[13 + i * w, 56 + open], [13 + i * w, 70.4 + open]], 1.3);
    }
    for (const i of [1, 2, 4, 5, 6, 8]) if (!gone.includes(i)) k.pen.fill([[13 + i * w - 2, 55.6 + open, 1], [13 + i * w + 2, 55.6 + open, 1], [13 + i * w + 2, 64.4 + open, 1], [13 + i * w - 2, 64.4 + open, 1]], 'ink');
    if (!k.small) for (const x of [45, 55]) k.pen.solid([[x - 2.4, 84, 1], [x + 2.4, 84, 1], [x + 3, 90], [x - 3, 90]], { fill: 'hot', shade: null, ink: 0.7 });
  },
  parcel(k: Kit) {
    k.crown = [50, 14, 32];
    k.arms('flex', 32, 54, { w: 5.4, tone: 'extra' });
    k.legs(13, 78, { w: 5.4, tone: 'extra', foot: 'tongue', size: 1.25, out: 4 });
    k.pen.solid([[18, 30, 1], [5, 19, 1], [33, 13, 1], [47, 29, 1]], { fill: 'shade', shade: null });
    k.pen.solid([[82, 30, 1], [95, 19, 1], [67, 13, 1], [53, 29, 1]]);
    k.pen.solid(box(16, 28, 68, 54, 2), { lit: [62, 48, 0.92] });
    // Packing tape, and a sticker nobody has ever read.
    k.pen.fill([[43, 28.6, 1], [57, 28.6, 1], [57, 39, 1], [53.6, 36.6, 1], [50, 39, 1], [46.4, 36.6, 1], [43, 39, 1]], 'extra');
    k.pen.solid(box(62, 68, 18, 10, 1), { fill: 'white', shade: null, ink: 0.7 });
    if (!k.small) for (const [x, w] of [[65, 1.8], [68, 0.9], [70.4, 1.8], [73.4, 0.9], [76.4, 1.8]] as const) k.pen.line([[x, 70.4], [x, 75.6]], w);
    k.face(48, 51, 1.1, { look: 'smug', mouth: 'grin', drop: 15 });
    if (k.mood === 'idle' && !k.small) for (const [y, w] of [[44, 9], [56, 13], [68, 8]] as const) k.pen.line([[2, y], [2 + w, y]], 2.2, 'fx', 0.8);
  },
  traffic(k: Kit) {
    k.crown = [50, 5, 22];
    k.arms('out', 24, 50, { w: 5, handTone: 'white', size: 1.25 });
    k.legs(9, 80, { w: 6, size: 1.2 });
    k.pen.solid(box(26, 4, 48, 82, 9), { lit: [60, 40, 0.92] });
    // The face goes where the light is: green while it is winning, yellow when it worries, red when it hurts.
    const lit = k.mood === 'worried' || k.mood === 'sleep' ? 1 : k.mood === 'hurt' || k.mood === 'ko' ? 0 : 2;
    ([['tongue', 18.6], ['hot', 45], ['extra', 71.4]] as const).forEach(([tone, y], i) => {
      k.pen.oval(50, y, 12.2, 11.8, 'pupil', { ink: true });
      k.pen.oval(50, y, 11.6, 11.2, tone, { opacity: i === lit ? 1 : 0.3 });
      if (i !== lit && !k.small) k.pen.line([[43, y - 5], [48, y - 8]], 2, 'white', 0.35);
    });
    const y = [18.6, 45, 71.4][lit];
    k.pen.oval(50, y, 16.4, 15.6, (['tongue', 'hot', 'extra'] as const)[lit], { ink: true });
    k.face(50, y - 4, 0.76, { look: 'angry', mouth: 'grin', drop: 14, bite: 0.95, lid: 'pupil' });
    if (!k.small) for (const s of [-1, 1]) k.pen.line([[50 + s * 21, y - 9], [50 + s * 25, y - 11]], 1.8, 'fx', 0.7);
  },
  umbrella(k: Kit) {
    k.crown = [50, 8, 38];
    const flipped = k.mood === 'ko' || k.mood === 'hurt';
    // The handle does the standing.
    k.pen.line([[50, 40], [50, 80], [46, 90], [38, 90], [35, 82]], 7.4);
    k.pen.line([[50, 40], [50, 80], [46, 90], [38, 90], [35, 82]], 3.6, 'extra');
    k.arms(flipped ? 'up' : 'hips', 2, 62, { w: 4.6, tone: 'extra', len: 1.25 });
    const dome: Dot[] = [[6, 52, 1], [10, 34], [26, 16], [50, 9], [74, 16], [90, 34], [94, 52, 1], [84, 46], [72, 53, 1], [61, 47], [50, 54, 1], [39, 47], [28, 53, 1], [16, 46]];
    const panel = (a: Dot[], at: (p: Dot) => Dot) => k.pen.fill(a.map(at), 'white', 0.9);
    // A gust, and it is a satellite dish.
    const turn = ([x, y, c]: Dot): Dot => (flipped ? [x, 62 - y, c] : [x, y, c]);
    k.pen.solid(flipped ? dome.map(turn).reverse() : dome, { lit: flipped ? [58, 36, 0.92] : [62, 30, 0.92] });
    panel([[28, 52, 1], [30, 30], [46, 10], [26, 17], [12, 34], [8, 49, 1], [16, 45]], turn);
    panel([[72, 52, 1], [70, 30], [54, 10], [74, 17], [88, 34], [92, 49, 1], [84, 45]], turn);
    k.pen.line([[50, flipped ? 54 : 9], [50, flipped ? 58 : 3]], 3.4);
    k.face(50, flipped ? 30 : 29, 1.02, { look: 'smug', mouth: 'smirk', drop: 14.5, bite: 0.8 });
    if (!k.small && !flipped && k.mood !== 'sleep') for (const [x, y] of [[14, 66], [24, 80], [78, 64], [88, 78]] as const) k.drop(x, y, 0.7);
  },
  knight(k: Kit) {
    k.crown = [50, 12, 26];
    // Plume first, dignity second.
    k.pen.solid([[48, 16, 1], [50, 4], [64, -4], [82, 2], [90, 16], [86, 28, 1], [78, 18], [66, 16]], { fill: 'extra' });
    k.legs(11, 80, { w: 8, size: 1.3, tone: 'body' });
    k.pen.solid([[74, 74, 1], [77, 74, 1], [80, 20, 1], [76, 12, 1], [72, 20, 1]].map(([x, y, c]): Dot => [x + 14, y - 4, c as 1]), { fill: 'white' });
    k.arms('flex', 24, 64, { w: 7, hand: 'fist', side: 1, len: 0.98, fixed: k.mood !== 'ko' });
    k.pen.solid(box(82, 57, 16, 4.6, 2), { fill: 'hot', shade: null });
    k.pen.solid([[50, 54], [68, 56], [75, 66], [70, 84], [50, 90], [30, 84], [25, 66], [32, 56]]);
    k.pen.line([[50, 60], [50, 88]], 1.8, 'shade');
    k.pen.solid([[22, 34], [25, 20], [38, 12], [50, 10], [62, 12], [75, 20], [78, 34], [76, 50], [62, 60], [50, 62], [38, 60], [24, 50]], { lit: [60, 30, 0.9] });
    k.pen.solid([[24, 30], [50, 27], [76, 30], [75, 43], [50, 46], [25, 43]], { fill: 'pupil', shade: null });
    k.face(50, 36, 0.86, { look: 'angry', mouth: 'off', dark: 'eyes' });
    if (!k.small) for (const x of [40, 45, 50, 55, 60]) k.pen.line([[x, 50.4], [x, 56]], 1.8);
    k.pen.line([[50, 11], [50, 26]], 2.2, 'shade');
    // A shield with a goose on it would be too much. A star will do.
    k.pen.solid([[4, 56, 1], [17, 52], [30, 56, 1], [29, 72], [17, 84, 1], [5, 72]], { fill: 'extra' });
    k.star(17, 66, 7.4, 'white');
  },
  burger(k: Kit) {
    k.crown = [50, 14, 32];
    k.legs(14, 84, { w: 6, size: 1.2 });
    k.arms('flex', 34, 58, { w: 6, hand: 'fist' });
    k.pen.solid([[17, 76, 1], [83, 76, 1], [80, 86], [66, 90], [34, 90], [20, 86]]);
    // Patty, cheese, lettuce, all with an edge.
    k.pen.solid(box(13, 63, 74, 15, 6), { fill: 'extra' });
    k.pen.solid([[14, 63, 1], [86, 63, 1], [74, 65], [68, 74, 1], [60, 65], [38, 65], [31, 72, 1], [25, 65]], { fill: 'hot', shade: null });
    k.pen.solid([[10, 57], [16, 53], [84, 53], [90, 57], [84, 63], [76, 59], [67, 64], [58, 59], [49, 64], [40, 59], [31, 64], [22, 59], [15, 63]], { fill: 'belly' });
    k.pen.solid([[12, 53, 1], [12, 38], [25, 20], [50, 14], [75, 20], [88, 38], [88, 53, 1], [50, 57]]);
    if (!k.small) for (const [x, y, d] of [[30, 25, -30], [42, 19.5, -10], [57, 19.6, 14], [70, 25, 34], [80, 34, 50], [21, 33, -46]] as const) k.pen.oval(x, y, 2.5, 1.5, 'white', { tilt: d });
    k.face(50, 34, 1.12, { look: 'smug', mouth: 'grin', drop: 14.5 });
    k.pen.line([[50, 15], [50, 1]], 1.9, 'tooth');
    k.pen.solid([[50.6, -1, 1], [66, 3, 1], [50.6, 8, 1]], { fill: 'tongue', shade: null, ink: 0.8 });
  },
  accordion(k: Kit) {
    // It breathes: stretched out while it is winning, folded flat when it is done.
    const y = k.mood === 'ko' ? 32 : k.mood === 'sleep' ? 26 : k.mood === 'worried' ? 18 : k.mood === 'laugh' ? 4 : 9;
    k.crown = [50, y, 32];
    k.legs(14, 84, { w: 5.6, size: 1.2 });
    const top = y + 38;
    const folds = 5;
    const step = (76 - top) / folds;
    const side = (s: 1 | -1): Dot[] => Array.from({ length: folds * 2 + 1 }, (_, i): Dot => [50 + s * (i % 2 ? 33 : 26), top + (i * step) / 2, 1]);
    k.pen.solid([...side(1), ...side(-1).reverse()], { fill: 'extra', lit: [58, top + 14, 0.94] });
    for (let i = 1; i < folds * 2; i += 2) k.pen.line([[50 - 32, top + (i * step) / 2], [50, top + (i * step) / 2 + 1.2], [50 + 32, top + (i * step) / 2]], 1.5, 'extraShade');
    k.pen.solid(box(18, 74, 64, 13, 3));
    if (!k.small) for (const x of [30, 40, 50, 60, 70]) k.pen.oval(x, 80.4, 2.1, 2.1, 'white', { ink: true });
    k.arms('hips', 31, y + 22, { w: 5.4 });
    k.pen.solid(box(17, y, 66, 41, 5), { lit: [62, y + 16, 0.92] });
    k.face(50, y + 14, 1.02, { look: 'smug', mouth: 'moustache', drop: 11.5 });
    k.pen.solid(box(22, y + 31, 56, 7.6, 1), { fill: 'white', shade: null, ink: 0.7 });
    for (let x = 29; x < 78; x += 7) k.pen.line([[x, y + 31.6], [x, y + 38]], 1.2);
    if (!k.small) for (const x of [29, 36, 50, 57, 64]) k.pen.fill([[x - 1.6, y + 31.4, 1], [x + 1.6, y + 31.4, 1], [x + 1.6, y + 35.4, 1], [x - 1.6, y + 35.4, 1]], 'ink');
  },
  shaker(k: Kit) {
    k.crown = [50, 12, 24];
    k.legs(9, 86, { w: 5, size: 1.1, tone: 'extra' });
    k.arms('flex', 23, 58, { w: 5.4, tone: 'extra', hand: 'fist' });
    k.pen.solid([[25, 32, 1], [75, 32, 1], [69, 88, 1], [31, 88, 1]], { fill: 'light', shade: null });
    // Whatever that is, it used to be vanilla.
    k.pen.fill([[27.6, 47], [38, 44], [50, 48], [62, 44], [72.4, 47], [68, 86.6, 1], [32, 86.6, 1]], 'body');
    k.pen.fill([[31, 66], [36, 78], [34, 86, 1], [32, 86, 1]], 'shade');
    if (!k.small) for (const [x, y, r] of [[36, 53, 1.8], [64, 80, 2.2], [59, 85, 1.4], [41, 83, 1.6]] as const) k.pen.oval(x, y, r, r, 'light');
    k.pen.solid(box(21, 19, 58, 14, 3), { fill: 'extra' });
    if (!k.small) for (const x of [31, 40, 50, 60, 69]) k.pen.line([[x, 22], [x, 30.6]], 1.5, 'extraShade');
    const cap = k.mood === 'hurt' || k.mood === 'laugh' ? 24 : 0;
    k.pen.turned(cap, 60, 19, () => k.pen.solid(box(39, 8, 22, 11, 3), { fill: 'extra' }));
    k.face(50, 56, 1.06, { look: 'sleepy', mouth: 'zig', drop: 15.5, lid: 'shade' });
    if (k.mood !== 'ko' && !k.small) for (const [x, y, s] of [[14, 30, 1], [86, 26, -1]] as const) k.pen.line([[x, y], [x + s * 3, y - 6], [x - s * 1, y - 12], [x + s * 3, y - 18]], 2.4, 'belly');
  },
  manager(k: Kit) {
    k.crown = [48, 10, 22];
    k.legs(10, 80, { w: 7, tone: 'body', foot: 'pupil', size: 1.2 });
    k.arms('hips', 25, 62, { w: 7, side: -1, handTone: 'white' });
    k.pen.solid([[50, 52, 1], [66, 54], [76, 64], [73, 84, 1], [27, 84, 1], [24, 64], [34, 54]]);
    k.pen.solid([[39, 53, 1], [61, 53, 1], [50, 74, 1]], { fill: 'white', shade: null, ink: 0.8 });
    k.pen.solid([[46.6, 55, 1], [53.4, 55, 1], [52, 60, 1], [55, 74], [50, 80, 1], [45, 74], [48, 60, 1]], { fill: 'tongue', ink: 0.7 });
    k.pair([[61, 53, 1], [68, 57, 1], [51.6, 78, 1]], (l) => k.pen.solid(l, { ink: 0.8 }));
    // World's Okayest Boss.
    k.pen.line([[70, 20], [83, 20], [85, 32], [76, 40], [69, 40]], 8.6);
    k.pen.line([[70, 20], [83, 20], [85, 32], [76, 40], [69, 40]], 4.6, 'white');
    k.pen.solid([[24, 14, 1], [72, 14, 1], [70, 46], [62, 53], [34, 53], [26, 46]], { fill: 'white', lit: [54, 30, 0.9] });
    k.pen.oval(48, 14, 24, 5.4, 'extra', { ink: true });
    k.pen.oval(48, 15, 19, 3.2, 'extraShade');
    if (k.mood !== 'ko' && !k.small) for (const [x, s] of [[40, 1], [54, -1]] as const) k.pen.line([[x, 7], [x + s * 3, 2], [x, -3]], 2.2, 'fx', 0.8);
    k.face(48, 29, 0.98, { look: 'smug', mouth: 'moustache', drop: 13, lid: 'whiteShade' });
    k.arms('down', 25, 62, { w: 7, side: 1, handTone: 'white' });
    if (!k.out) {
      k.pen.line([[78, 77], [79, 73], [87, 73], [88, 77]], 2.6);
      k.pen.solid(box(70, 77, 26, 16, 2), { fill: 'extra' });
      k.pen.line([[71, 84], [95, 84]], 1.6);
      k.pen.oval(83, 84.4, 1.8, 1.8, 'hot', { ink: true });
    }
  },
  wizard(k: Kit) {
    k.crown = [50, 8, 24];
    k.pen.limb([[88, 92], [86, 50], [88, 26]], 3.6, 'extra', null);
    k.star(88, 20, 9.4, k.out ? 'whiteShade' : 'hot', 8);
    k.legs(12, 84, { w: 6, size: 1.2, foot: 'extra' });
    k.pen.solid([[50, 46], [66, 54], [76, 74], [80, 90, 1], [20, 90, 1], [24, 74], [34, 54]]);
    k.pen.solid([[29, 44], [50, 38], [71, 44], [72, 54], [50, 60], [28, 54]], { fill: 'belly', shade: null });
    k.face(50, 45, 0.94, { look: 'round', mouth: 'off' });
    // The beard hides the parts of the spell that are missing.
    k.pen.solid([[24, 52, 1], [36, 55], [44, 52], [50, 55, 1], [56, 52], [64, 55], [76, 52, 1], [72, 70], [58, 82], [50, 92, 1], [42, 82], [28, 70]], { fill: 'white' });
    if (k.mood === 'laugh' || k.mood === 'hurt' || k.mood === 'ko') k.pen.oval(50, 63, k.mood === 'laugh' ? 6.4 : 4.6, 4.2, 'mouth', { ink: true });
    else k.pen.line([[45, 63], [50, 64.6], [55, 63]], 2);
    if (!k.small) for (const x of [42, 58]) k.pen.line([[x, 70], [x + (50 - x) * 0.4, 79]], 1.5, 'whiteShade');
    const tip: Dot[] = k.calm ? [[42, 10], [58, -4], [72, 2, 1]] : [[40, 14], [28, 2], [14, 8, 1]];
    k.pen.solid(k.calm ? [[29, 34, 1], [36, 20], tip[0], tip[1], tip[2], [64, 8], [68, 22], [71, 34, 1]] : [[29, 34, 1], [32, 20], [26, 14], tip[2], tip[1], [52, 4], [66, 18], [71, 34, 1]]);
    k.pen.solid([[14, 38], [30, 31], [50, 29], [70, 31], [86, 38], [70, 41], [50, 39.4], [30, 41]]);
    k.star(47, 20, 5.2, 'hot', -8);
    if (!k.small) k.star(60, 25, 3.2, 'hot', 14);
    k.arms('hips', 25, 64, { w: 6, side: -1 });
    k.pen.limb([[72, 64], [82, 66], [87, 58]], 6);
    k.hand(87, 56, -1.4, 1, 'fist', 1.05);
  },
  'lava-lamp'(k: Kit) {
    k.crown = [50, 5, 16];
    k.arms('down', 21, 56, { w: 4, tone: 'extra', len: 0.95 });
    k.pen.solid([[37, 13, 1], [63, 13, 1], [70, 34], [76, 60], [72, 74, 1], [28, 74, 1], [24, 60], [30, 34]], { fill: 'light', shade: 'body', lit: [58, 44, 0.9] });
    // Wax: up when it is fine, all at the bottom when it is not.
    const low = k.out || k.mood === 'sleep';
    k.pen.fill([[29, 73, 1], [28, 66], [38, 62], [50, low ? 58 : 65], [62, 62], [72, 66], [71, 73, 1]], 'hot');
    if (!low) {
      k.pen.fill(ring(43, 21, 4.6, 5.6, 8), 'hot');
      k.pen.fill(ring(57, 27, 3.2, 3.8, 8), 'hot');
      if (!k.small) for (const [x, y, r] of [[34, 56, 3], [66, 52, 3.8]] as const) k.pen.fill(ring(x, y, r, r * 1.2, 8), 'hot');
    }
    k.face(50, 40, 0.98, { look: 'sleepy', mouth: 'smile', drop: 15 });
    if (!k.small) k.pen.line([[33.6, 30], [30, 44], [28.6, 56]], 2.2, 'white', 0.7);
    k.pen.solid([[39, 3], [61, 3], [65, 14, 1], [35, 14, 1]], { fill: 'extra' });
    k.pen.solid([[26, 73, 1], [74, 73, 1], [64, 82], [75, 92, 1], [25, 92, 1], [36, 82]], { fill: 'extra' });
  },
  bonsai(k: Kit) {
    k.crown = [50, 8, 30];
    // An old trunk in a small pot.
    k.pen.limb([[52, 74], [43, 64], [52, 52]], 10, 'extra');
    k.pen.limb([[46, 62], [28, 60], [18, 54]], 5, 'extra', null);
    k.pen.limb([[50, 60], [70, 60], [82, 50]], 5, 'extra', null);
    k.pen.solid(puffs(17, 50, [[11, 51, 7], [18, 46, 8], [24, 51, 7]]));
    k.pen.solid(puffs(83, 45, [[77, 47, 7], [84, 41, 8], [91, 46, 7]]));
    k.pen.solid(puffs(50, 34, [[28, 38, 13], [36, 24, 13], [50, 18, 13], [64, 24, 13], [72, 38, 13], [58, 46, 12], [42, 46, 12], [50, 34, 20]]), { lit: [60, 26, 0.9] });
    k.face(50, 32, 1.02, { look: 'sleepy', mouth: 'moustache', drop: 13.5 });
    if (!k.small && k.mood === 'hurt') for (const [x, y] of [[20, 70], [80, 66], [30, 78]] as const) k.pen.solid([[x - 4, y, 1], [x, y - 3], [x + 4, y, 1], [x, y + 3]], { shade: null, ink: 0.7 });
    k.pen.solid([[22, 74, 1], [78, 74, 1], [73, 89], [27, 89]], { fill: 'belly', lit: [60, 79, 0.9] });
    k.pen.solid(box(18, 71, 64, 7, 2), { fill: 'belly' });
    for (const x of [30, 64]) k.pen.solid(box(x, 88, 7, 4.6, 1), { fill: 'bellyShade', shade: null });
  },
  pie(k: Kit) {
    k.crown = [50, 20, 34];
    if (k.mood !== 'ko' && k.mood !== 'sleep' && !k.small) for (const [x, s] of [[34, 1], [50, -1], [66, 1]] as const) k.pen.line([[x, 17], [x + s * 3.4, 11], [x - s * 1, 5], [x + s * 2.4, -1]], 2.4, 'fx', 0.8);
    k.legs(14, 84, { w: 6, size: 1.2, tone: 'extra' });
    k.arms('hips', 35, 62, { w: 5.6, tone: 'extra' });
    k.pen.solid([[13, 48, 1], [87, 48, 1], [79, 84], [68, 88], [32, 88], [21, 84]], { fill: 'extra', lit: [60, 60, 0.9] });
    // A crust with the only number that fits on it.
    k.pen.solid([[12, 46], [18, 32], [34, 23], [50, 21], [66, 23], [82, 32], [88, 46], [50, 50]]);
    k.pen.solid([[7, 47], [12, 42.6], [20, 46], [28, 42.6], [36, 46], [43, 42.6], [50, 46], [57, 42.6], [64, 46], [72, 42.6], [80, 46], [88, 42.6], [93, 47], [88, 53], [80, 50.6], [72, 54], [64, 50.6], [57, 54], [50, 50.6], [43, 54], [36, 50.6], [28, 54], [20, 50.6], [12, 53]]);
    k.pen.line([[39, 31.4], [42, 28.6], [61, 28.6]], 3);
    k.pen.line([[46, 29], [44.6, 39.4]], 3);
    k.pen.line([[54.6, 29], [54.4, 37], [58, 39.4]], 3);
    k.face(50, 63, 1, { look: 'smug', mouth: 'grin', drop: 14.5, bite: 0.95, cheeks: true });
  },
  mirror(k: Kit) {
    k.crown = [50, 6, 28];
    k.legs(13, 80, { w: 6, size: 1.25, tone: 'extra' });
    k.arms('hips', 29, 50, { w: 5.6, tone: 'extra' });
    k.pen.solid(ring(50, 45, 34, 40, 14), { fill: 'extra', lit: [60, 34, 0.9] });
    k.pair([[56, 6, 1], [62, 0], [70, 3], [68, 10], [62, 11, 1]], (c) => k.pen.solid(c, { fill: 'extra' }));
    k.pen.solid(ring(50, 4.6, 4.4, 4.4, 8), { fill: 'tongue', shade: null });
    k.pen.solid(ring(50, 46, 26, 32, 14), { lit: [60, 36, 0.92], ink: 0.8 });
    k.pen.fill([[33, 24, 1], [44, 17, 1], [28, 52, 1], [25, 41, 1]], 'white', 0.55);
    if (!k.small) k.pen.fill([[48, 15.4, 1], [52, 14.6, 1], [31, 62, 1], [29.4, 57, 1]], 'white', 0.4);
    k.face(50, 44, 1, { look: 'smug', mouth: 'smirk', drop: 15 });
    // One crack to begin with. It gets worse from there.
    k.crack([[73, 33], [66, 29], [68, 24], [61, 21], [62, 16]], 1.7, 'ink');
    k.crack([[66, 29], [61, 31]], 1.4);
    if (k.damage > 0 || k.out || k.mood === 'hurt') k.crack([[30, 68], [37, 64], [35, 59], [42, 57]], 1.7);
    if (k.damage > 1 || k.out) k.crack([[56, 77], [58, 69], [64, 68], [65, 60], [71, 58]], 1.7);
  },
};
