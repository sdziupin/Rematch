import type { Fx, Motion } from './skeleton';

/**
 * How the hero feels about each movement, on top of the movement itself. The default is a
 * perfectly calm face; hard phases get gritted teeth, stretches close the eyes, long holds
 * sweat and landings raise dust. Combat motions carry their own acting.
 */
type Acting = Pick<Motion, 'mood' | 'grit' | 'fx'>;

const SWEAT: Fx[] = [{ kind: 'sweat' }];
const dust = (...at: number[]): Fx[] => at.map((t) => ({ kind: 'dust', at: t }));

const focus: Acting = { mood: 'focus' };
const rest: Acting = { mood: 'rest' };
/** Focused, with gritted teeth from `from` to `to`. */
const push = (from: number, to: number, fx?: Fx[]): Acting => ({ mood: 'focus', grit: [from, to], ...(fx && { fx }) });
const endure: Acting = { mood: 'focus', fx: SWEAT };

export const ACTING: Record<string, Acting> = {
  // Push
  'push-up': push(0.5, 0.85),
  'diamond-push-up': push(0.5, 0.85),
  'decline-push-up': push(0.5, 0.85),
  'pike-push-up': push(0.5, 0.85),
  'archer-push-up': { mood: 'effort' },
  'hindu-push-up': focus,
  'tricep-dip': push(0.5, 0.85),
  // Legs
  'tempo-squat': push(0.79, 0.97),
  'squat-hold': endure,
  'wall-sit': endure,
  'jump-squat': { ...focus, fx: dust(0.6) },
  'pistol-squat': push(0.5, 0.88),
  'bulgarian-split-squat': push(0.5, 0.85),
  'jumping-lunge': { ...focus, fx: dust(0.02, 0.5) },
  'single-leg-deadlift': focus,
  'single-leg-bridge': focus,
  'hip-thrust': push(0.18, 0.62),
  'lateral-lunge': focus,
  'cossack-squat': focus,
  // Core
  'bicycle-crunch': focus,
  'v-up': push(0.2, 0.58),
  'leg-raise': focus,
  'hollow-hold': endure,
  'hollow-rock': focus,
  'superman-hold': focus,
  'plank-hold': endure,
  'side-plank': endure,
  'reverse-plank': focus,
  'shoulder-tap': focus,
  'plank-jack': focus,
  'plank-to-push-up': focus,
  'mountain-climber': focus,
  'russian-twist': focus,
  // Cardio and conditioning
  'star-jump': { ...focus, fx: dust(0.6) },
  'tuck-jump': { ...focus, fx: dust(0.7) },
  'high-knees': focus,
  'skater-hop': { ...focus, fx: dust(0, 0.5) },
  burpee: push(0.6, 0.78, dust(0.84)),
  'squat-thrust': focus,
  sprawl: { ...focus, fx: [{ kind: 'dust', at: 0.36, spread: 0.8 }] },
  'broad-jump': { ...focus, fx: dust(0.42) },
  'bear-crawl': focus,
  'crab-walk': focus,
  'box-breather': rest,
  // Pull
  'pull-up': push(0.12, 0.5),
  'chin-up': push(0.12, 0.5),
  'negative-pull-up': push(0.12, 0.78),
  'dead-hang': endure,
  'hanging-knee-raise': focus,
  'toes-to-bar': push(0.18, 0.56),
  // Weights
  'goblet-squat': push(0.5, 0.85),
  'dumbbell-thruster': push(0.32, 0.66),
  'dumbbell-snatch': push(0.04, 0.4),
  'dumbbell-row': push(0.1, 0.5),
  'dumbbell-press': push(0.1, 0.5),
  'dumbbell-curl': push(0.12, 0.5),
  'dumbbell-lunge': focus,
  'dumbbell-deadlift': push(0.5, 0.85),
  'renegade-row': focus,
  'devil-press': push(0.6, 0.86),
  'dumbbell-floor-press': push(0.1, 0.5),
  'lateral-raise': push(0.15, 0.55),
  'farmer-carry': focus,
  'kettlebell-swing': push(0.05, 0.36),
  'kettlebell-deadlift': push(0.5, 0.85),
  'band-row': focus,
  // Mobility and recovery
  'downward-dog': rest,
  'child-pose': rest,
  'cobra-stretch': rest,
  'hip-flexor-stretch': rest,
  'side-neck-stretch': rest,
  'open-book': rest,
  'doorway-chest-stretch': rest,
};
