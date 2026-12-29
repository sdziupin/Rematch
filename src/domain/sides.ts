/**
 * Movements that work one side of the body at a time. Half of the set belongs to the left and half
 * to the right, so somewhere in the middle the athlete has to change over. A timed set stops its
 * clock for that; in a set of reps the athlete says when.
 *
 * Everybody starts on the left, always, so nobody has to remember where they were. The sides are the
 * hero's own left and right: in a side view the limbs closer to the viewer are the right ones.
 */
export type Side = 1 | 2;

/** What it takes to get to the other side: a hop, a few steps, or rolling over on the floor. */
export type Change = 'quick' | 'stand' | 'floor';

type Unit = 'leg' | 'arm' | 'side' | 'stance' | 'way';

interface OneSided {
  /** The side the drawing shows. Null when there is nothing to mirror and only the direction changes. */
  demo: 'left' | 'right' | null;
  change: Change;
  unit: Unit;
  /** The side in two words, left first: "Left leg". */
  short: readonly [string, string];
  /** What to do with it: "Stand on your left leg". */
  say: readonly [string, string];
}

const UNITS: Record<Unit, { each: string; cue: string; note: string }> = {
  leg: { each: 'each leg', cue: 'Switch legs', note: 'The clock waits while you switch legs' },
  arm: { each: 'each arm', cue: 'Switch arms', note: 'The clock waits while you switch arms' },
  side: { each: 'each side', cue: 'Switch sides', note: 'The clock waits while you switch sides' },
  stance: { each: 'each side', cue: 'Switch your stance', note: 'The clock waits while you switch your stance' },
  way: { each: 'each way', cue: 'Now the other way', note: 'Then the same the other way round' },
};

/** `{S}` and `{s}` become this side, `{o}` the other one. */
const fill = (text: string, side: 'left' | 'right') =>
  text
    .replace(/\{S\}/g, side === 'left' ? 'Left' : 'Right')
    .replace(/\{s\}/g, side)
    .replace(/\{o\}/g, side === 'left' ? 'right' : 'left');
const both = (text: string): [string, string] => [fill(text, 'left'), fill(text, 'right')];
const sided = (demo: 'left' | 'right', change: Change, unit: Unit, short: string, say: string): OneSided => ({ demo, change, unit, short: both(short), say: both(say) });

const ONE_SIDED: Record<string, OneSided> = {
  // Legs
  'pistol-squat': sided('right', 'stand', 'leg', '{S} leg', 'Stand on your {s} leg'),
  'bulgarian-split-squat': sided('right', 'stand', 'leg', '{S} leg', '{S} foot in front, {o} foot on the bench'),
  'single-leg-bridge': sided('left', 'quick', 'leg', '{S} leg', '{S} foot on the floor, {o} leg up'),
  'single-leg-deadlift': sided('left', 'stand', 'leg', '{S} leg', 'Stand on your {s} leg'),
  'lunge-knee-drive': sided('right', 'quick', 'leg', '{S} leg', '{S} foot stays put, {o} knee drives up'),
  'crane-stance': sided('left', 'stand', 'leg', '{S} leg', 'Stand on your {s} leg'),
  // Hips and core
  'side-leg-raise': sided('left', 'quick', 'leg', '{S} leg', 'Lift your {s} leg'),
  clamshell: sided('right', 'floor', 'side', '{S} knee', 'Lie on your {o} side, {s} knee opens'),
  'side-plank': sided('left', 'floor', 'side', '{S} side', '{S} elbow on the floor'),
  'band-twist': sided('right', 'stand', 'side', '{S} side', '{S} side to the anchor'),
  // Fight moves
  'knee-strike': sided('right', 'quick', 'leg', '{S} knee', 'Strike with your {s} knee'),
  'front-kick': sided('right', 'quick', 'leg', '{S} leg', 'Kick with your {s} leg'),
  'roundhouse-kick': sided('right', 'quick', 'leg', '{S} leg', 'Kick with your {s} leg'),
  'fencing-lunge': sided('left', 'quick', 'side', '{S} foot', '{S} foot and {s} hand forward'),
  'jab-cross': sided('left', 'quick', 'stance', '{S} foot', '{S} foot in front'),
  'dumbbell-punch': sided('left', 'quick', 'stance', '{S} foot', '{S} foot in front'),
  'band-chest-press': sided('left', 'quick', 'stance', '{S} foot', '{S} foot in front'),
  // Stretches
  'hip-flexor-stretch': sided('left', 'floor', 'side', '{S} hip', '{S} knee on the floor'),
  'calf-stretch': sided('right', 'stand', 'leg', '{S} calf', '{S} foot back, heel down'),
  'quad-stretch': sided('right', 'stand', 'leg', '{S} leg', 'Hold your {s} foot'),
  'figure-four': sided('left', 'quick', 'leg', '{S} hip', '{S} ankle on the {o} knee'),
  'leg-swings': sided('right', 'stand', 'leg', '{S} leg', 'Swing your {s} leg'),
  'open-book': sided('left', 'floor', 'side', '{S} side', 'Lie on your {s} side'),
  'doorway-chest-stretch': sided('right', 'stand', 'arm', '{S} arm', '{S} forearm on the frame'),
  'arm-circles': { demo: null, change: 'quick', unit: 'way', short: ['Forward', 'Backward'], say: ['Circle forward', 'Circle backward'] },
};

export const isOneSided = (exerciseId: string): boolean => exerciseId in ONE_SIDED;
export const ONE_SIDED_IDS: readonly string[] = Object.keys(ONE_SIDED);

/** "Left leg". */
export const sideName = (exerciseId: string, side: Side): string => ONE_SIDED[exerciseId]?.short[side - 1] ?? '';
/** "Stand on your left leg". */
export const sideLine = (exerciseId: string, side: Side): string => ONE_SIDED[exerciseId]?.say[side - 1] ?? '';
/** "Switch legs". */
export const switchCue = (exerciseId: string): string => UNITS[ONE_SIDED[exerciseId]?.unit ?? 'side'].cue;
/** What happens in the middle of a timed set: "The clock waits while you switch legs". */
export const switchNote = (exerciseId: string): string => UNITS[ONE_SIDED[exerciseId]?.unit ?? 'side'].note;

/** Whether the drawing has to be turned round to show this side. */
export function isMirrored(exerciseId: string, side: Side | null | undefined): boolean {
  const demo = ONE_SIDED[exerciseId]?.demo;
  return !!demo && !!side && (demo === 'left' ? 1 : 2) !== side;
}

/** Reps that belong to one side. An odd one goes to the first. */
export const repsOnSide = (reps: number, side: Side): number => (side === 1 ? Math.ceil(reps / 2) : Math.floor(reps / 2));

/** "8 each leg" and "20 s each side", or null when the movement uses both sides anyway. */
export function eachSide(exerciseId: string, target: { reps?: number; durationSec?: number }): string | null {
  const one = ONE_SIDED[exerciseId];
  if (!one) return null;
  const { each } = UNITS[one.unit];
  const total = target.durationSec || target.reps || 0;
  if (total < 2) return null;
  const half = total / 2;
  if (target.durationSec) return Number.isInteger(half) ? `${half} s ${each}` : `${total} s, half ${each}`;
  return Number.isInteger(half) ? `${half} ${each}` : `${total}, half ${each}`;
}

// ---------------------------------------------------------------------------
// Changing over
// ---------------------------------------------------------------------------

/** How much time the athlete wants for it. */
export const SWITCH_PACES = ['short', 'normal', 'long'] as const;
export type SwitchPace = (typeof SWITCH_PACES)[number];

const SECONDS: Record<SwitchPace, Record<Change, number>> = {
  short: { quick: 2, stand: 3, floor: 6 },
  normal: { quick: 3, stand: 5, floor: 10 },
  long: { quick: 6, stand: 10, floor: 20 },
};

/** Seconds the clock waits while the athlete changes sides. Zero for movements that use both. */
export const switchSeconds = (exerciseId: string, pace: SwitchPace = 'normal'): number => {
  const one = ONE_SIDED[exerciseId];
  return one ? SECONDS[pace][one.change] : 0;
};
