import { SEGMENT, type Motion, type Prop } from '../skeleton';
import { ARM, TORSO, alignX, animate, holdBody, jointsOf, key, type Body } from '../poses';

const bar = (y: number): Prop[] => [{ kind: 'bar', y }];
const BAR = 6.5;
/** Wrist height of a hand gripping the bar. */
const GRIP = BAR + 1.2;

// --- Pull-ups (front view): the hands stay on the bar and the body travels between them. ---

/** Hanging from both hands, `half` apart from the middle, with the shoulders at `neckY`. */
const hangFront = (neckY: number, half: number, extra: Partial<Body> = {}): Body => ({
  x: 50,
  y: neckY + TORSO,
  torso: 180,
  head: 180,
  armL: { x: 50 - half, y: GRIP },
  armR: { x: 50 + half, y: GRIP },
  legL: [-5, 3],
  legR: [5, -3],
  ...extra,
});
/** Shoulder height of a hang on straight arms. */
const hangY = (half: number) => GRIP + Math.sqrt((ARM - 0.3) ** 2 - (half - SEGMENT.shoulderHalf) ** 2);
/** Shoulders just under the bar: the chin clears it. */
const TOP_Y = BAR + 3;

const WIDE = 12;
const CHIN = 7;
const pull = (half: number, tuck: number) => ({
  low: hangFront(hangY(half), half),
  high: hangFront(TOP_Y, half, { legL: [-7 - tuck, 6 + tuck], legR: [7 + tuck, -6 - tuck] }),
});

const wide = pull(WIDE, 3);
const pullUp = animate('front', 2400, [key(0, wide.low), key(0.42, wide.high), key(0.56, wide.high)], { props: bar(BAR), thumbT: 0.5 });

const close = pull(CHIN, 0);
const chinUp = animate('front', 2400, [key(0, close.low), key(0.42, close.high), key(0.56, close.high)], { props: bar(BAR), thumbT: 0.5 });

// Negative: quick to the top, slow controlled lowering.
const negativePullUp = animate('front', 4400, [key(0, wide.high), key(0.1, wide.high), key(0.78, wide.low), key(0.88, wide.low)], { props: bar(BAR), thumbT: 0.35 });

const sway = (dx: number) => hangFront(hangY(9.5), 9.5, { x: 50 + dx, torso: 180 + dx * 1.6, legL: [-4 + dx * 1.5, 1 + dx], legR: [4 + dx * 1.5, -1 + dx] });
const deadHang = holdBody('front', sway(-1), sway(1), { props: bar(BAR), durationMs: 4000 });

// --- Leg raises (side view) --------------------------------------------------------------------

/** The bar runs away from the viewer; hands are pinned to it, so the body swings under them. */
const BAR_X = 52;
type HangShape = Omit<Body, 'x' | 'y' | 'anchorY'>;

/** A hanging body with the near hand on the bar at BAR_X. */
function hangAt(b: HangShape): Body {
  const seed = alignX('side', { ...b, x: 50, y: 0 }, 'wristR', BAR_X);
  const j = jointsOf('side', seed);
  return { ...seed, y: GRIP - (j.wristL.y + j.wristR.y) / 2, anchorY: GRIP };
}
/** Shoulders open to the viewer, so the raised near arm doesn't cover the face. */
const OPEN = -26;

const legsDown: HangShape = {
  torso: 180,
  head: 172,
  twist: OPEN,
  armL: [181, 181],
  armR: [180, 180],
  legL: [12, -50],
  legR: [8, -55],
  footL: -20,
  footR: -25,
};

const hangingKneeRaise = animate(
  'side',
  2200,
  [
    key(0, hangAt(legsDown)),
    key(0.45, hangAt({ torso: -172, head: 172, twist: OPEN, armL: [175, 175], armR: [174, 174], legL: [112, 8], legR: [108, 4], footL: 40, footR: 40 })),
    key(0.55, hangAt({ torso: -172, head: 172, twist: OPEN, armL: [175, 175], armR: [174, 174], legL: [112, 8], legR: [108, 4], footL: 40, footR: 40 })),
  ],
  { props: bar(BAR), thumbT: 0.5 },
);

const t2bTop: HangShape = { torso: -124, head: -150, spine: 18, twist: OPEN, armL: [161, 161], armR: [160, 160], legL: [-161, -161], legR: [-163, -163], footL: -168, footR: -170 };
const toesToBar = animate(
  'side',
  2400,
  [
    key(0, hangAt(legsDown)),
    key(0.25, hangAt({ torso: -168, head: 178, twist: OPEN, armL: [172, 172], armR: [171, 171], legL: [96, 96], legR: [94, 94], footL: 110, footR: 110 })),
    key(0.48, hangAt(t2bTop)),
    key(0.56, hangAt(t2bTop)),
    key(0.78, hangAt({ torso: -168, head: 178, twist: OPEN, armL: [172, 172], armR: [171, 171], legL: [96, 96], legR: [94, 94], footL: 110, footR: 110 })),
  ],
  { props: bar(BAR), thumbT: 0.52 },
);

export const PULL_MOTIONS: Record<string, Motion> = {
  'pull-up': pullUp,
  'chin-up': chinUp,
  'negative-pull-up': negativePullUp,
  'dead-hang': deadHang,
  'hanging-knee-raise': hangingKneeRaise,
  'toes-to-bar': toesToBar,
};
