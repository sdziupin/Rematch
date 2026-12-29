import type { Kit } from '../kit';
import { box, ring, spiked, type Dot, type Tone } from '../pen';

/** The ones who fight on their feet: household names, all of them. */

const lively = (k: Kit) => k.mood === 'idle' || k.mood === 'laugh';
const flat = (k: Kit) => k.mood === 'ko' || k.mood === 'sleep';

/** A strip of cut paper: straight on top, little tongues along the bottom. */
const fringe = (x: number, y: number, w: number, h: number, teeth: number): Dot[] => {
  const step = (w * 2) / teeth;
  const cut = Array.from({ length: teeth * 2 - 1 }, (_, i): Dot => [x + w - ((i + 1) * step) / 2, i % 2 ? y + h * 0.72 : y + h, 1]);
  return [[x - w, y, 1], [x + w, y, 1], [x + w, y + h * 0.72, 1], ...cut, [x - w, y + h * 0.72, 1]];
};

/** Somebody's old wrapped sweet. */
const sweet = (k: Kit, x: number, y: number, deg: number, tone: Tone) =>
  k.pen.turned(deg, x, y, () => {
    k.pen.solid([[x - 8, y - 3, 1], [x - 3, y, 1], [x - 8, y + 3, 1]], { fill: 'white', shade: null, ink: 0.7 });
    k.pen.solid([[x + 8, y - 3, 1], [x + 3, y, 1], [x + 8, y + 3, 1]], { fill: 'white', shade: null, ink: 0.7 });
    k.pen.oval(x, y, 4.2, 3.4, tone, { ink: true });
  });

const note = (k: Kit, x: number, y: number, s = 1) => {
  k.pen.line([[x + 2.6 * s, y], [x + 2.6 * s, y - 11 * s], [x + 9 * s, y - 13 * s], [x + 9 * s, y - 2 * s]], 1.9 * s, 'fx');
  k.pen.oval(x, y, 3 * s, 2.3 * s, 'fx', { tilt: -18 });
  k.pen.oval(x + 6.4 * s, y - 2 * s, 3 * s, 2.3 * s, 'fx', { tilt: -18 });
};

export const STANDERS = {
  fridge(k: Kit) {
    k.crown = [50, 7, 26];
    k.legs(14, 82, { w: 5.4, size: 1.1, tone: 'extra' });
    k.arms('hips', 26, 57, { w: 5.2 });
    if (k.mood === 'hurt' && !k.small) for (const [x, y, d] of [[16, 20, 18], [84, 14, -14], [90, 34, 30]] as const) k.pen.turned(d, x, y, () => k.pen.solid(box(x - 4, y - 4, 8, 8, 1.4), { fill: 'white', ink: 0.8 }));
    // One rounded 1950s cabinet, two doors.
    k.pen.solid([[27, 85], [23.4, 72], [22.6, 42], [23.6, 19], [30, 9.6], [50, 7.6], [70, 9.6], [76.4, 19], [77.4, 42], [76.6, 72], [73, 85], [50, 87.4]], { lit: [62, 40, 0.92] });
    k.pen.line([[23, 33], [50, 34.6], [77, 33]], 2.3);
    for (const [a, b] of [[18, 27], [41, 54]] as const) k.pen.limb([[30.4, a], [30.4, b]], 3.2, 'extra', null);
    if (!k.small) {
      // A shopping list under a magnet: the same three things as last week.
      k.pen.turned(-6, 59, 20, () => {
        k.pen.solid(box(51, 13.6, 17, 14.6, 1), { fill: 'white', shade: null, ink: 0.75 });
        for (const [y, w] of [[19, 11], [22, 8], [25, 10]] as const) k.pen.line([[54, y], [54 + w, y]], 1.2, 'whiteShade');
      });
      k.pen.oval(59, 14, 2.3, 2.3, 'tongue', { ink: true });
      k.pen.oval(43, 25, 2.2, 2.2, 'hot', { ink: true });
    }
    k.face(53, 52, 0.98, { look: 'smug', mouth: 'smirk', drop: 14 });
  },

  jukebox(k: Kit) {
    k.crown = [50, 5, 24];
    if (lively(k) && !k.small) {
      note(k, 5, 30, 0.95);
      note(k, 88, 24, 1.05);
    }
    k.arms(lively(k) ? 'flex' : 'down', 31, 52, { w: 5 });
    const arch = (d: number, foot: number): Dot[] => [[19 + d, foot, 1], [18.6 + d, 42], [23 + d * 0.9, 23 + d * 0.35], [35 + d * 0.55, 10.6 + d * 0.85], [50, 6.6 + d], [65 - d * 0.55, 10.6 + d * 0.85], [77 - d * 0.9, 23 + d * 0.35], [81.4 - d, 42], [81 - d, foot, 1]];
    k.pen.solid(arch(0, 88), { lit: [62, 42, 0.93] });
    // The tube of light that makes it a jukebox and not a wardrobe.
    k.pen.line(arch(6.2, 84), 6.6);
    k.pen.line(arch(6.2, 84), 4, flat(k) ? 'shade' : 'hot');
    if (!k.small && !flat(k)) k.pen.line(arch(6.2, 84).slice(3, 6), 1.6, 'white', 0.8);
    k.pen.solid(arch(12, 55), { fill: 'belly', lit: [60, 30, 0.9] });
    k.face(50, 34, 0.94, { eyes: 'two', look: 'smug', mouth: 'off' });
    // Song buttons, then a speaker with something to say.
    for (let i = 0; i < 5; i++) k.pen.oval(35.6 + i * 7.2, 60, 2.2, 1.7, i === 3 ? 'tongue' : 'white', { ink: true });
    k.pen.solid(box(31, 65, 38, 18, 5), { fill: 'shade', shade: null });
    if (!k.small) for (const x of [35.6, 64.4]) k.pen.line([[x, 69], [x, 79]], 1.7);
    k.face(50, 58.6, 0.96, { eyes: 'none', mouth: 'grin', drop: 13 });
    k.pen.solid(box(14, 85, 72, 7, 2), { fill: 'extra', shade: null });
  },

  scarecrow(k: Kit) {
    k.crown = [50, 5, 26];
    const low = flat(k) ? 9 : k.mood === 'worried' ? 4 : 0;
    k.pen.limb([[50, 60], [50, 91]], 5, 'extra');
    // One pole through both sleeves: excellent posture, no choice.
    k.pen.limb([[6, 56 + low], [50, 53], [94, 56 + low]], 4, 'extra');
    for (const s of [-1, 1] as const) {
      const x = (d: number) => 50 + s * d;
      const hand: Dot[] = [[x(34), 52 + low * 0.8, 1], [x(47), 47 + low, 1], [x(41), 53 + low, 1], [x(50), 55 + low, 1], [x(41.4), 57 + low, 1], [x(47), 64 + low, 1], [x(34), 60 + low * 0.8, 1]];
      k.pen.solid(s > 0 ? hand : hand.reverse(), { fill: 'hot', shade: null });
      const sleeve: Dot[] = [[x(8), 48, 1], [x(36), 49 + low * 0.8, 1], [x(38), 63 + low * 0.8, 1], [x(10), 65, 1]];
      k.pen.solid(s > 0 ? sleeve : sleeve.reverse());
    }
    k.pen.solid([[37, 47, 1], [63, 47, 1], [66, 63], [67, 79, 1], [60, 76, 1], [55, 81, 1], [50, 77, 1], [44, 81, 1], [40, 76, 1], [33, 79, 1], [34, 63]], { lit: [60, 57, 0.9] });
    if (!k.small) {
      k.pen.turned(9, 57, 65, () => k.pen.solid(box(52.6, 60.6, 9.6, 9, 0.8), { fill: 'tongue', shade: null, ink: 0.75 }));
      k.pen.line([[41, 57], [41, 63]], 1.4);
      k.pen.oval(50, 58, 1.5, 1.5, 'ink');
      k.pen.oval(50, 66, 1.5, 1.5, 'ink');
    }
    // Straw sticks out wherever the sack ends.
    k.pen.solid([[36, 45, 1], [33, 52, 1], [41, 49, 1], [45, 55, 1], [50, 50, 1], [56, 55, 1], [59, 49, 1], [67, 52, 1], [64, 45, 1]], { fill: 'hot', shade: null, ink: 0.8 });
    k.pen.solid([[50, 18], [65, 21], [70, 32], [66, 44], [50, 50], [34, 44], [30, 32], [35, 21]], { fill: 'belly', lit: [58, 31, 0.88] });
    k.face(50, 32.4, 0.9, { eyes: 'odd', look: 'smug', mouth: 'zig', drop: 11.6, bite: 0.85 });
    // A hat that has seen some weather.
    const slip = flat(k) ? 12 : 0;
    k.pen.turned(slip - 4, 50, 20, () => {
      k.pen.solid([[37, 19, 1], [39, 9], [45, 1], [54, -1.6], [63, 3, 1], [60, 8], [63, 19, 1]], { fill: 'extra' });
      k.pen.solid([[22, 23, 1], [34, 17.4], [50, 16.4], [66, 17], [79, 20.6, 1], [68, 24.4], [50, 25.4], [33, 25]], { fill: 'extra' });
      k.pen.line([[38.4, 15.4], [50, 14], [62, 15.2]], 2.6, 'tongue');
    });
    // The crow is not scared. The crow is a colleague.
    if (!flat(k)) {
      const hop = k.mood === 'hurt' ? -12 : 0;
      const [bx, by] = [84, 42 + low + hop];
      if (hop) k.pen.solid([[bx - 2, by - 2, 1], [bx + 1, by - 14], [bx + 9, by - 10, 1], [bx + 6, by - 1, 1]], { fill: 'shade', shade: null, ink: 0.8 });
      k.pen.solid([[bx - 8, by - 5], [bx - 3, by - 10], [bx + 3, by - 6], [bx + 12, by + 6, 1], [bx + 2, by + 6.6], [bx - 6, by + 3]], { fill: 'shade', shade: null, ink: 0.8 });
      k.pen.solid([[bx - 7.4, by - 6.4, 1], [bx - 15, by - 3, 1], [bx - 7, by - 1.6, 1]], { fill: 'hot', shade: null, ink: 0.7 });
      k.pen.oval(bx - 3.4, by - 5.4, 2.1, 2.1, 'white');
      k.pen.oval(bx - 3.9, by - 5.4, 1, 1.1, 'pupil');
    }
  },

  pinata(k: Kit) {
    k.crown = [50, 3, 28];
    const broken = k.mood === 'ko';
    const y0 = broken ? 6 : 0;
    const y = (v: number) => v + y0;
    k.pen.limb([[50, y(18)], [50.6, y(3)]], 2, 'white', null);
    // Four legs with nothing to stand on: it hangs, and hopes.
    for (const x of [30, 70, 41, 59]) {
      const back = x === 30 || x === 70;
      k.pen.solid([[x - 5.4, y(66), 1], [x + 5.4, y(66), 1], [x + 5, y(back ? 84 : 87), 1], [x - 5, y(back ? 84 : 87), 1]], { fill: back ? 'shade' : 'body', shade: null });
      k.pen.solid(fringe(x, y(back ? 78 : 80.6), 5.4, 7, 3), { fill: 'extra', shade: null, ink: 0.7 });
    }
    k.pen.solid(([[25, 48], [50, 42], [75, 48], [78, 60], [74, 73, 1], [26, 73, 1], [22, 60]] as Dot[]).map(([x, v, c]): Dot => [x, y(v), c]));
    for (const [v, w, tone] of [[65.4, 25.4, 'body'], [58.6, 27, 'belly'], [51.8, 26, 'extra']] as const) k.pen.solid(fringe(50, y(v), w, 9.6, 9), { fill: tone, shade: null, ink: 0.8 });
    // Donkey ears, good for hearing a stick coming.
    for (const s of [-1, 1] as const)
      k.pen.turned(s * (broken ? 62 : k.calm ? 20 : 38), 50 + s * 13, y(24), () => {
        const x = (d: number) => 50 + s * d;
        const ear: Dot[] = [[x(8), y(25), 1], [x(6.4), y(12)], [x(9), y(1)], [x(13), y(-4.4), 1], [x(18), y(2)], [x(20), y(13)], [x(19), y(25), 1]];
        k.pen.solid(s > 0 ? ear : ear.reverse());
        const inner: Dot[] = [[x(11), y(22)], [x(10), y(11)], [x(13.2), y(1), 1], [x(16.6), y(11)], [x(16), y(22)]];
        if (!k.small) k.pen.fill(s > 0 ? inner : inner.reverse(), 'tongue');
      });
    k.pen.solid(([[50, 15], [65, 18], [71, 29], [68, 41], [63, 51], [50, 55], [37, 51], [32, 41], [29, 29], [35, 18]] as Dot[]).map(([x, v]): Dot => [x, y(v)]), { lit: [59, 29 + y0, 0.88] });
    // A pale muzzle keeps it a donkey, and a paper fringe keeps it a party.
    k.pen.solid(ring(50, y(45.6), 17.4, 10.6, 10), { fill: 'white', lit: [54, y(43), 0.9], ink: 0.8 });
    k.pen.solid(fringe(50, y(14.6), 12, 9, 5), { fill: 'belly', shade: null, ink: 0.8 });
    k.face(50, y(31), 0.92, { look: 'round', mouth: 'grin', drop: 16, bite: 0.92 });
    if (k.mood === 'hurt' || broken) {
      const fallen: readonly [number, number, number, Tone][] = [[12, 88, 14, 'tongue'], [27, 91, -20, 'hot'], [74, 91, 24, 'extra'], [89, 87, -12, 'tongue']];
      for (const [x, v, d, tone] of k.small ? fallen.slice(1, 3) : fallen) sweet(k, x, v, d, tone);
      if (!broken && !k.small) sweet(k, 11, 64, 40, 'hot');
    }
  },

  printer(k: Kit) {
    k.crown = [50, 8, 28];
    k.legs(20, 82, { w: 5.4, size: 1.05 });
    k.arms('hips', 37, 60, { w: 5 });
    // Blank paper at the back, waiting to be blamed.
    k.pen.turned(k.mood === 'hurt' ? 7 : 0, 50, 40, () => {
      k.pen.solid([[30, 42, 1], [31.6, 12, 1], [36, 8.6], [66, 8.6], [68.6, 12, 1], [70, 42, 1]], { fill: 'white', lit: [58, 26, 0.9] });
      if (!k.small) for (const [y, w] of [[16, 24], [21, 18]] as const) k.pen.line([[38, y], [38 + w, y]], 1.5, 'whiteShade');
    });
    k.pen.solid([[22, 38, 1], [78, 38, 1], [84, 46], [12, 46]].map(([x, y, c]): Dot => [x === 12 ? 16 : x, y, (c ?? 0) as 0 | 1]), { fill: 'extra', shade: null });
    k.pen.solid([[17, 42], [50, 40.6], [83, 42], [89, 50], [89, 76], [83, 85], [50, 86.6], [17, 85], [11, 76], [11, 50]], { lit: [64, 54, 0.92] });
    k.face(50, 56, 0.98, { eyes: 'two', look: 'sleepy', mouth: 'off' });
    for (const [x, tone] of [[76, k.calm ? 'hot' : 'tongue'], [82, 'white']] as const) k.pen.oval(x, 50, 2.1, 2.1, k.out ? 'shade' : tone, { ink: true });
    // The slot is a mouth and the page is a tongue. It always was.
    k.pen.solid(box(27, 69, 46, 7, 3), { fill: 'pupil', shade: null });
    const out = k.mood === 'sleep' ? 5 : k.mood === 'ko' ? 21 : k.mood === 'laugh' ? 18 : 12;
    const jam = k.mood === 'hurt' || k.mood === 'worried';
    const page: Dot[] = jam
      ? [[33, 72, 1], [67, 72, 1], [69, 78, 1], [63, 80, 1], [68, 85, 1], [57, 84, 1], [50, 89, 1], [44, 83, 1], [34, 86, 1], [37, 80, 1], [31, 78, 1]]
      : [[33, 72, 1], [67, 72, 1], [68, 72 + out, 1], [32, 72 + out, 1]];
    k.pen.solid(page, { fill: 'white', shade: null });
    if (!k.small && !jam && out > 8) {
      k.pen.line([[38, 77], [62, 77]], 1.6, 'whiteShade');
      if (out > 16) k.pen.line([[38, 82], [54, 82]], 1.6, 'whiteShade');
    }
  },

  cuckoo(k: Kit) {
    k.crown = [50, 3, 30];
    // Two pine cones on chains, and a pendulum with somewhere to be.
    const swing = k.mood === 'idle' ? 7 : k.mood === 'laugh' ? -9 : k.mood === 'hurt' ? 14 : 0;
    for (const [x, y] of [[33, 84], [67, 79]] as const) {
      k.pen.line([[x, 70], [x, y]], 1.6, 'extraShade');
      k.pen.solid([[x, y - 3], [x + 4.4, y + 2], [x + 3, y + 8], [x, y + 11, 1], [x - 3, y + 8], [x - 4.4, y + 2]], { fill: 'extra', ink: 0.8 });
    }
    k.pen.line([[50, 70], [50 + swing, 85]], 2.6);
    k.pen.solid(ring(50 + swing, 86, 5.4, 5.4, 9), { fill: 'hot', shade: null });
    k.arms('hips', 26, 52, { w: 4.8 });
    k.pen.solid([[25, 36, 1], [75, 36, 1], [77, 73, 1], [50, 77], [23, 73, 1]], { lit: [62, 52, 0.92] });
    // Carved leaves, because it is that kind of clock.
    for (const s of [-1, 1] as const) {
      const leaf: Dot[] = [[50 + s * 26, 76, 1], [50 + s * 36, 71], [50 + s * 40, 62, 1], [50 + s * 30, 62], [50 + s * 24, 68]];
      k.pen.solid(s > 0 ? leaf : leaf.reverse(), { fill: 'belly' });
    }
    k.pen.solid([[50, 9, 1], [90, 39, 1], [84, 46, 1], [50, 22, 1], [16, 46, 1], [10, 39, 1]], { fill: 'extra', lit: [58, 22, 0.94] });
    k.pen.solid([[50, 20, 1], [73, 37, 1], [27, 37, 1]], { fill: 'shade', shade: null });
    // The bird finds this hilarious.
    const away = flat(k) || k.mood === 'worried';
    if (!away) {
      const reach = k.mood === 'hurt' ? -4 : 0;
      k.pen.solid(ring(50, 27 + reach, 7.6, 7.2, 9), { fill: 'hot', shade: null });
      k.pen.solid([[44, 27 + reach, 1], [34, 24.6 + reach, 1], [43, 30 + reach, 1]], { fill: 'tongue', shade: null, ink: 0.8 });
      if (k.mood !== 'idle') k.pen.solid([[43, 30 + reach, 1], [35, 33 + reach, 1], [46, 33 + reach, 1]], { fill: 'tongue', shade: null, ink: 0.8 });
      k.pen.oval(48, 25 + reach, 1.6, 1.8, 'pupil');
      k.pen.solid([[42, 33, 1], [58, 33, 1], [58, 36.4, 1], [42, 36.4, 1]], { fill: 'extra', shade: null, ink: 0.7 });
    } else k.pen.solid([[42, 26], [50, 22], [58, 26], [58, 36, 1], [42, 36, 1]], { fill: 'extra', shade: null, ink: 0.8 });
    k.pen.solid(ring(50, 54, 20, 18.6, 12), { fill: 'white', lit: [54, 51, 0.92], ink: 0.8 });
    if (!k.small)
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        k.pen.line([[50 + Math.cos(a) * 16.6, 54 + Math.sin(a) * 15.4], [50 + Math.cos(a) * 18.4, 54 + Math.sin(a) * 17]], 1.2);
      }
    k.face(50, 50.6, 0.76, { look: 'angry', mouth: 'gape', drop: 14.6, bite: 0.82, lid: 'body' });
  },

  sunflower(k: Kit) {
    k.crown = [50, 6, 30];
    const nod = k.mood === 'ko' ? 26 : k.mood === 'sleep' ? 14 : k.mood === 'worried' ? 8 : k.mood === 'laugh' ? -6 : 0;
    k.pen.limb([[50, 82], [49, 72], [50, 58]], 5, 'belly');
    // Leaves for arms.
    const lift = flat(k) ? 26 : k.mood === 'worried' ? 12 : k.mood === 'idle' ? -16 : -34;
    for (const s of [-1, 1] as const)
      k.pen.turned(s * lift, 50, 76, () => {
        const x = (d: number) => 50 + s * d;
        const leaf: Dot[] = [[x(1), 76, 1], [x(11), 68], [x(23), 67], [x(35), 73, 1], [x(23), 78.6], [x(11), 79]];
        k.pen.solid(s > 0 ? leaf : leaf.reverse(), { fill: 'belly' });
        if (!k.small) k.pen.line([[x(6), 75.6], [x(18), 73], [x(29), 73]], 1.2, 'bellyShade');
      });
    k.pen.solid([[33, 80, 1], [67, 80, 1], [63, 92, 1], [37, 92, 1]], { fill: 'extra' });
    k.pen.solid(box(30, 76, 40, 7, 1.6), { fill: 'extra' });
    k.pen.turned(nod, 50, 62, () => {
      // Two rows of petals: the back one peeks through.
      k.pen.solid(spiked(50, 36, 33, 31, 13, 0.3), { fill: 'shade', shade: null });
      for (let i = 0; i < 13; i++) k.pen.turned((i * 360) / 13 + 14, 50, 36, () => k.pen.solid([[45, 20], [44.4, 12], [50, 3.4, 1], [55.6, 12], [55, 20]], { shade: null, ink: 0.8 }));
      k.pen.solid(ring(50, 36, 21.4, 20.6, 12), { fill: 'extra', lit: [56, 31, 0.9] });
      if (!k.small) for (const [x, y] of [[35, 26], [50, 18.6], [65, 26], [34, 46], [66, 46]] as const) k.pen.oval(x, y, 1.1, 1.1, 'extraShade');
      k.face(50, 33.6, 0.86, { look: 'smug', mouth: 'smile', drop: 13, cheeks: true, dark: 'face' });
    });
  },

  radiator(k: Kit) {
    k.crown = [50, 12, 32];
    if (!flat(k) && !k.small)
      for (const [x, y] of [[27, 11], [50, 6], [73, 11]] as const) k.pen.line([[x, y + 9], [x - 3, y + 4], [x + 3, y - 1], [x, y - 6]], 2.4, 'fx', 0.85);
    k.legs(24, 80, { w: 5.4, size: 1.05 });
    k.arms('hug', 34, 56, { w: 5 });
    // Pipe and valve.
    k.pen.limb([[84, 74], [97, 74], [97, 90]], 3.6, 'whiteShade', null);
    k.pen.solid(box(88, 63, 7, 11, 2), { fill: 'extra', shade: null });
    // Cast-iron columns, the middle one in front.
    const column = (x: number, w: number, top: number, bottom: number) =>
      k.pen.solid([[x - w, top + 7], [x - w * 0.66, top + 1.6], [x, top], [x + w * 0.66, top + 1.6], [x + w, top + 7], [x + w, bottom - 7], [x + w * 0.66, bottom - 1.6], [x, bottom], [x - w * 0.66, bottom - 1.6], [x - w, bottom - 7]], { lit: [x + w * 0.4, 46, 0.86], ink: 0.9 });
    for (const x of [17, 83]) column(x, 6, 29, 81);
    for (const x of [28, 72]) column(x, 6.6, 26, 84);
    for (const x of [39, 61]) column(x, 6.8, 24, 86);
    column(50, 7, 23, 87);
    k.face(50, 43, 1.06, { look: 'sleepy', mouth: 'flat', drop: 13 });
    // Yes, a radiator with a scarf.
    k.pen.solid([[60, 68, 1], [70, 67, 1], [73, 86, 1], [69, 84.6, 1], [66.4, 88, 1], [63.4, 85, 1], [60.4, 87.4, 1]], { fill: 'extra' });
    k.pen.solid([[11, 61], [30, 65.4], [50, 66.6], [70, 65.4], [89, 61], [90, 68], [70, 73.4], [50, 74.8], [30, 73.4], [10, 68]], { fill: 'extra', lit: [58, 64, 0.94] });
    if (!k.small) for (const x of [24, 38, 52, 77]) k.pen.line([[x, 66], [x + 2, 72.4]], 1.4, 'extraShade');
  },

  slippers(k: Kit) {
    k.crown = [50, 26, 32];
    const one = (s: -1 | 1) => {
      const cx = 50 + s * 23.4;
      const x = (d: number) => cx + s * d;
      const put = (dots: Dot[]) => (s > 0 ? dots : dots.reverse());
      const droop = flat(k) || k.mood === 'worried';
      // Ears first: one always has an opinion of its own.
      for (const [dx, lean] of [[-8, s > 0 ? -6 : -10], [8, s > 0 ? 34 : 14]] as const) {
        k.pen.turned(s * (lean + (droop ? (dx > 0 ? 62 : -44) : k.mood === 'hurt' ? -6 : 0)), x(dx), 58, () => {
          k.pen.solid(put([[x(dx - 5), 60, 1], [x(dx - 7), 42], [x(dx - 3.4), 30], [x(dx), 27.6], [x(dx + 3.4), 30], [x(dx + 7), 42], [x(dx + 5), 60, 1]]));
          if (!k.small) k.pen.fill(put([[x(dx - 2.4), 57], [x(dx - 3.4), 43], [x(dx), 33], [x(dx + 3.4), 43], [x(dx + 2.4), 57]]), 'extra');
        });
      }
      // A foot goes in at the back, a face comes out at the front.
      k.pen.solid(put([[x(-19), 91, 1], [x(-21), 78], [x(-17), 62], [x(-7), 53.6], [x(7), 53.6], [x(17), 62], [x(21), 78], [x(19), 91, 1]]), { lit: [cx + 4, 70, 0.9] });
      k.pen.solid(box(cx - 21.6, 87.4, 43.2, 5, 2), { fill: 'extra', shade: null });
      if (!k.small) for (const d of [-1, 1]) for (const y of [77.6, 81]) k.pen.line([[cx + d * 11, y], [cx + d * 18.6, y - 1 + (y > 80 ? 2 : 0)]], 1, 'ink', 0.55);
      k.face(cx, 67.4, 0.74, { look: s > 0 ? 'sleepy' : 'angry', mouth: s > 0 ? 'flat' : 'smirk', drop: 17.4, cheeks: true });
      k.pen.solid(put([[x(-3.2), 74.6], [x(3.2), 74.6], [x(0), 78.4, 1]]), { fill: 'tongue', shade: null, ink: 0.7 });
    };
    one(1);
    one(-1);
  },
};
