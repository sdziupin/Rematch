/**
 * How long one rep takes at a pace an ordinary person can keep up, in seconds. Estimates of a
 * workout's length and a monster's health both come from here, so they agree with the clock.
 */
const REP_SECONDS: Record<string, number> = {
  // Push
  'wall-push-up': 2.2, 'knee-push-up': 2.2, 'push-up': 2.3, 'decline-push-up': 2.5, 'pike-push-up': 2.6, 'diamond-push-up': 2.6, 'tricep-dip': 2.2,
  'archer-push-up': 3.4, 'hindu-push-up': 4, 'dumbbell-press': 2.8, 'dumbbell-floor-press': 2.8, 'knuckle-push-up': 2.4, 'explosive-push-up': 2.8,
  'tempo-push-up': 5.6, 'band-chest-press': 2.6,
  // Pull
  'negative-pull-up': 6, 'chin-up': 3.6, 'pull-up': 3.6, 'dumbbell-row': 2.4, 'renegade-row': 3.2, 'band-pull-apart': 2.4, 'band-row': 3.4,
  // Squat
  'air-squat': 2.2, 'tempo-squat': 5.4, 'jump-squat': 2.2, 'step-up': 2.4, 'cossack-squat': 3.2, 'pistol-squat': 4, 'goblet-squat': 3, 'dumbbell-thruster': 3.2, 'duck-walk': 1.8, 'sumo-squat': 2.8,
  // Hinge
  'hip-hinge': 3, 'glute-bridge': 2.6, 'single-leg-bridge': 2.8, 'hip-thrust': 2.4, 'single-leg-deadlift': 3, 'dumbbell-deadlift': 3, 'dumbbell-snatch': 3, 'kettlebell-deadlift': 3, 'kettlebell-swing': 1.9,
  'bridge-march': 1.9, 'band-deadlift': 3,
  // Lunge
  'walking-lunge': 2.1, 'reverse-lunge': 2.3, 'jumping-lunge': 1.4, 'lateral-lunge': 2.4, 'curtsy-lunge': 2.4, 'bulgarian-split-squat': 2.8, 'dumbbell-lunge': 2.6, 'lunge-knee-drive': 3,
  // Core
  'mountain-climber': 0.8, 'sit-up': 2.6, 'bicycle-crunch': 1.2, 'leg-raise': 3, 'v-up': 2.8, 'hollow-rock': 1.6, 'flutter-kick': 0.7, 'russian-twist': 1.1, 'dead-bug': 2.4, 'bird-dog': 2.8,
  'plank-to-push-up': 2.6, 'shoulder-tap': 1.2, 'hanging-knee-raise': 2.8, 'toes-to-bar': 3.2, 'toe-tap': 1.8, 'band-twist': 3,
  // Cardio and conditioning
  'high-knees': 0.5, 'butt-kicks': 0.5, 'jumping-jack': 1, 'star-jump': 1.9, 'seal-jack': 1, 'skater-hop': 1.4, 'side-shuffle': 1, 'jump-rope': 0.5, march: 0.9, 'step-jack': 1.1, 'skater-step': 1.6,
  'victory-dance': 1.2, 'rope-pull': 1, 'top-shelf': 3.4, burpee: 4.6, 'half-burpee': 3.4, 'bear-crawl': 1, 'crab-walk': 1, inchworm: 6, 'broad-jump': 3, 'plank-jack': 1.1, sprawl: 3, 'squat-thrust': 2.4, 'tuck-jump': 2.2, 'devil-press': 7, 'farmer-carry': 1,
  // Accessory
  'calf-raise': 1.5, 'dumbbell-curl': 2.6, 'lateral-raise': 2.6, 'kettlebell-halo': 3, 'sneak-walk': 2, 'band-curl': 2.8,
  // Gentle
  'sit-to-stand': 3.2, 'incline-push-up': 2.3, 'standing-crunch': 1.6, 'side-leg-raise': 2.4, clamshell: 2.4, 'side-bend': 3,
  // Combat
  'jab-cross': 0.7, hook: 0.8, 'fencing-lunge': 2.4, 'squat-uppercut': 2.6, 'knee-strike': 1.4, 'front-kick': 1.6, 'side-kick': 2, 'roundhouse-kick': 2, 'horse-stance-punch': 1, 'bob-and-weave': 1.6, 'sit-up-punch': 3.4, 'dumbbell-punch': 1,
  // Mobility
  'chin-tuck': 5, 'cat-cow': 4, 'wall-slide': 4, 'head-turn': 4, 'open-book': 5, 'arm-circles': 1.4, 'leg-swings': 1.5, 'worlds-greatest-stretch': 6,
};

export const secondsPerRep = (exerciseId: string): number => REP_SECONDS[exerciseId] ?? 2.6;
export const hasPace = (exerciseId: string): boolean => exerciseId in REP_SECONDS;

/**
 * Movements that are only worth doing slowly: tempo work, loaded pulls and presses, balance, bands
 * and anything for the neck and spine. The app never rewards rushing them.
 */
const CONTROLLED = new Set([
  'tempo-push-up', 'hindu-push-up', 'dumbbell-press', 'dumbbell-floor-press', 'band-chest-press',
  'negative-pull-up', 'dumbbell-row', 'renegade-row', 'band-pull-apart', 'band-row',
  'tempo-squat', 'cossack-squat', 'pistol-squat', 'goblet-squat', 'sumo-squat',
  'hip-hinge', 'glute-bridge', 'single-leg-bridge', 'hip-thrust', 'single-leg-deadlift', 'dumbbell-deadlift', 'kettlebell-deadlift', 'bridge-march', 'band-deadlift',
  'bulgarian-split-squat', 'dumbbell-lunge', 'lunge-knee-drive',
  'leg-raise', 'dead-bug', 'bird-dog', 'hanging-knee-raise', 'toes-to-bar', 'toe-tap', 'band-twist',
  'farmer-carry', 'dumbbell-curl', 'lateral-raise', 'kettlebell-halo', 'sneak-walk', 'band-curl',
  'sit-to-stand', 'side-leg-raise', 'clamshell', 'side-bend',
  'chin-tuck', 'cat-cow', 'wall-slide', 'head-turn', 'open-book', 'arm-circles', 'leg-swings', 'worlds-greatest-stretch',
]);
export const isControlled = (exerciseId: string): boolean => CONTROLLED.has(exerciseId);

/** Getting from one movement to the next, or onto the mat. */
export const CHANGEOVER_SEC = 4;
