import type { Area, Athlete, Need } from './athlete';
import { loadsTheNeck } from './neck';
import { hasPace, secondsPerRep } from './pace';
import type { WorkoutStructure } from './types';

/**
 * What every movement asks of the body, and what to do instead when that is too much to ask.
 * Areas name the joints that carry the work; the rest are situations some people have to stay out
 * of. It is coaching, not medicine: a swap is an offer, and the original is always one tap away.
 */
export const STRAINS = [
  'neck', 'shoulders', 'wrists', 'back', 'hips', 'knees', 'ankles',
  /** Leaves the ground, or lands loudly. */
  'jump',
  /** Needs getting down there and back up. */
  'floor',
  'supine', 'prone',
  /** Folds the middle, or holds a lot of weight on it. */
  'crunch', 'brace',
  /** Head below the heart; down to the floor and up again, over and over; hanging from the hands. */
  'headdown', 'updown', 'hang',
  /** One foot; and one foot with something else going on. */
  'balance', 'fall',
  'headturn',
] as const;
export type Strain = (typeof STRAINS)[number];

const BODY: Record<string, string> = {
  // Push
  'wall-push-up': '', 'incline-push-up': 'shoulders wrists', 'knee-push-up': 'shoulders wrists floor', 'push-up': 'shoulders wrists floor brace', 'tempo-push-up': 'shoulders wrists floor brace',
  'knuckle-push-up': 'shoulders wrists floor brace', 'diamond-push-up': 'shoulders wrists floor brace', 'archer-push-up': 'shoulders wrists floor brace', 'explosive-push-up': 'shoulders wrists floor brace jump',
  'decline-push-up': 'shoulders wrists floor brace headdown', 'pike-push-up': 'shoulders wrists floor brace headdown', 'hindu-push-up': 'shoulders wrists back floor brace headdown',
  'tricep-dip': 'shoulders wrists', 'dumbbell-press': 'shoulders', 'dumbbell-floor-press': 'shoulders floor supine', 'band-chest-press': '',
  // Pull
  'dead-hang': 'shoulders wrists hang', 'negative-pull-up': 'shoulders wrists hang', 'chin-up': 'shoulders wrists hang', 'pull-up': 'shoulders wrists hang',
  'dumbbell-row': 'back', 'renegade-row': 'shoulders wrists floor brace', 'band-pull-apart': '', 'band-row': '',
  // Squat
  'sit-to-stand': '', 'air-squat': 'knees', 'tempo-squat': 'knees', 'goblet-squat': 'knees', 'sumo-squat': 'knees hips', 'squat-hold': 'knees hips', 'wall-sit': 'knees', 'top-shelf': 'knees', 'rope-pull': 'knees',
  'step-up': 'knees fall', 'cossack-squat': 'knees hips ankles', 'pistol-squat': 'knees hips ankles balance fall', 'duck-walk': 'knees hips ankles fall', 'jump-squat': 'knees ankles jump', 'dumbbell-thruster': 'knees shoulders',
  // Lunge
  'reverse-lunge': 'knees', 'walking-lunge': 'knees', 'dumbbell-lunge': 'knees', 'lateral-lunge': 'knees hips', 'fencing-lunge': 'knees hips', 'curtsy-lunge': 'knees hips fall',
  'lunge-knee-drive': 'knees balance fall', 'bulgarian-split-squat': 'knees hips balance fall', 'jumping-lunge': 'knees hips ankles jump fall',
  // Hinge
  'hip-hinge': '', 'glute-bridge': 'floor supine', 'bridge-march': 'floor supine', 'single-leg-bridge': 'hips floor supine', 'hip-thrust': 'floor',
  'single-leg-deadlift': 'back balance fall', 'dumbbell-deadlift': 'back', 'kettlebell-deadlift': 'back', 'band-deadlift': 'back', 'kettlebell-swing': 'back', 'dumbbell-snatch': 'back shoulders knees',
  // Core
  'wall-plank': '', 'standing-crunch': 'crunch', 'dead-bug': 'floor supine', 'toe-tap': 'floor supine', 'bird-dog': 'wrists floor',
  'plank-hold': 'shoulders floor brace', 'side-plank': 'shoulders floor', 'reverse-plank': 'shoulders wrists floor', 'shoulder-tap': 'shoulders wrists floor brace', 'plank-to-push-up': 'shoulders wrists floor brace', 'mountain-climber': 'shoulders wrists floor brace',
  'sit-up': 'back floor supine crunch', 'bicycle-crunch': 'back floor supine crunch', 'russian-twist': 'back floor crunch', 'leg-raise': 'back hips floor supine brace', 'flutter-kick': 'back hips floor supine brace',
  'hollow-hold': 'back floor supine brace', 'hollow-rock': 'back floor supine brace', 'v-up': 'back hips floor supine crunch brace', 'superman-hold': 'back floor prone',
  'hanging-knee-raise': 'shoulders wrists hips hang', 'toes-to-bar': 'shoulders wrists back hips hang headdown', 'band-twist': 'back',
  // Cardio and conditioning
  march: '', 'step-jack': '', 'victory-dance': '', 'skater-step': 'knees', 'sneak-walk': 'ankles balance', 'farmer-carry': 'wrists',
  'high-knees': 'ankles jump', 'butt-kicks': 'ankles jump', 'jumping-jack': 'ankles jump', 'seal-jack': 'ankles jump', 'jump-rope': 'ankles jump', 'star-jump': 'knees ankles jump', 'side-shuffle': 'knees ankles jump',
  'skater-hop': 'knees ankles jump balance fall', 'broad-jump': 'knees ankles jump', 'tuck-jump': 'knees hips ankles jump', 'plank-jack': 'shoulders wrists ankles floor brace jump',
  'bear-crawl': 'shoulders wrists floor brace', 'crab-walk': 'shoulders wrists floor', inchworm: 'shoulders wrists back floor brace headdown updown',
  'half-burpee': 'shoulders wrists back knees floor brace updown', 'squat-thrust': 'shoulders wrists back knees floor brace updown jump', sprawl: 'shoulders wrists back knees floor prone brace updown jump',
  burpee: 'shoulders wrists back knees ankles floor brace updown jump', 'devil-press': 'shoulders wrists back knees ankles floor brace updown jump',
  // Accessory
  'calf-raise': 'ankles', 'side-leg-raise': '', clamshell: 'floor', 'dumbbell-curl': '', 'band-curl': '', 'lateral-raise': 'shoulders', 'kettlebell-halo': 'shoulders',
  // Combat
  'jab-cross': 'shoulders', hook: 'shoulders', 'dumbbell-punch': 'shoulders', 'squat-uppercut': 'shoulders knees jump', 'knee-strike': 'hips balance',
  'front-kick': 'knees hips balance fall', 'side-kick': 'knees hips balance fall', 'roundhouse-kick': 'knees hips balance fall', 'horse-stance': 'knees hips', 'horse-stance-punch': 'shoulders knees hips',
  'bob-and-weave': 'knees headturn', 'crane-stance': 'balance', 'sit-up-punch': 'shoulders back floor supine crunch',
  // Mobility
  'box-breather': '', 'chin-tuck': '', 'wall-slide': '', 'arm-circles': '', 'leg-swings': '', 'doorway-chest-stretch': '', 'side-bend': '', 'calf-stretch': '', 'figure-four': '', 'quad-stretch': 'knees',
  'head-turn': 'headturn', 'side-neck-stretch': 'headturn', 'cat-cow': 'floor', 'open-book': 'floor', 'child-pose': 'knees floor', 'hip-flexor-stretch': 'knees floor', 'cobra-stretch': 'back floor prone',
  'downward-dog': 'shoulders wrists floor headdown', 'worlds-greatest-stretch': 'knees hips floor balance',
};

const strains = new Map<string, ReadonlySet<Strain>>(
  Object.entries(BODY).map(([id, tags]) => {
    const set = new Set(tags.split(' ').filter(Boolean) as Strain[]);
    // The neck has its own list, shared with the neck-friendly setting.
    if (loadsTheNeck(id)) set.add('neck');
    return [id, set];
  }),
);
const NOTHING: ReadonlySet<Strain> = new Set();
export const BODY_IDS: readonly string[] = Object.keys(BODY);
/** What a movement asks for. */
export const strainsOf = (exerciseId: string): ReadonlySet<Strain> => strains.get(exerciseId) ?? NOTHING;

/** What each answer keeps an athlete out of. */
const AVOIDS: Record<Area | Need, readonly Strain[]> = {
  neck: ['neck'], shoulders: ['shoulders'], wrists: ['wrists'], back: ['back'], hips: ['hips'], knees: ['knees', 'jump'], ankles: ['ankles', 'jump'],
  quiet: ['jump'],
  floor: ['floor'],
  pregnant: ['jump', 'supine', 'prone', 'crunch', 'brace', 'headdown', 'updown', 'hang', 'fall'],
  postpartum: ['jump', 'crunch', 'brace', 'updown'],
  pressure: ['headdown', 'updown', 'hang'],
  dizzy: ['headdown', 'updown', 'headturn', 'balance', 'fall'],
  senior: ['jump', 'updown', 'fall'],
  asthma: [],
  comeback: [],
};

type Limits = Pick<Athlete, 'areas' | 'needs'>;
export function avoidedBy(athlete: Limits | null | undefined): ReadonlySet<Strain> {
  return athlete ? new Set([...athlete.areas, ...athlete.needs].flatMap((k) => AVOIDS[k])) : NOTHING;
}

const hits = (exerciseId: string, avoid: ReadonlySet<Strain>) => {
  for (const s of strainsOf(exerciseId)) if (avoid.has(s)) return true;
  return false;
};
export const isTooMuch = (exerciseId: string, athlete: Limits | null | undefined): boolean => hits(exerciseId, avoidedBy(athlete));

/** Who can step in for whom, the closest relative first. */
const INSTEAD: readonly [who: string, instead: string][] = [
  // Push and pull
  ['push-up tempo-push-up knuckle-push-up diamond-push-up archer-push-up explosive-push-up decline-push-up pike-push-up hindu-push-up knee-push-up incline-push-up tricep-dip dumbbell-floor-press', 'push-up knee-push-up incline-push-up band-chest-press wall-push-up'],
  ['dumbbell-press lateral-raise kettlebell-halo', 'dumbbell-curl band-pull-apart wall-slide wall-push-up'],
  ['pull-up chin-up negative-pull-up dead-hang', 'band-row dumbbell-row band-pull-apart wall-slide'],
  ['dumbbell-row renegade-row', 'band-row dumbbell-row band-pull-apart wall-slide'],
  // Legs
  ['jump-squat sumo-squat cossack-squat pistol-squat air-squat tempo-squat goblet-squat top-shelf step-up duck-walk', 'air-squat sit-to-stand hip-hinge glute-bridge side-leg-raise'],
  ['squat-uppercut broad-jump tuck-jump', 'top-shelf air-squat sit-to-stand march'],
  ['squat-hold wall-sit horse-stance', 'wall-sit sit-to-stand glute-bridge side-leg-raise'],
  ['dumbbell-thruster', 'goblet-squat sit-to-stand hip-hinge'],
  ['jumping-lunge lateral-lunge curtsy-lunge fencing-lunge bulgarian-split-squat lunge-knee-drive walking-lunge reverse-lunge dumbbell-lunge', 'reverse-lunge sit-to-stand side-leg-raise glute-bridge hip-hinge'],
  ['single-leg-deadlift dumbbell-deadlift kettlebell-deadlift band-deadlift kettlebell-swing', 'hip-hinge glute-bridge sit-to-stand'],
  ['dumbbell-snatch devil-press', 'goblet-squat hip-hinge sit-to-stand'],
  ['single-leg-bridge glute-bridge bridge-march hip-thrust', 'glute-bridge hip-hinge side-leg-raise sit-to-stand'],
  ['calf-raise clamshell', 'side-leg-raise sit-to-stand hip-hinge'],
  // Middle
  ['sit-up v-up leg-raise hollow-hold hollow-rock sit-up-punch hanging-knee-raise toes-to-bar band-twist', 'dead-bug standing-crunch side-bend wall-plank'],
  ['bicycle-crunch russian-twist flutter-kick', 'toe-tap standing-crunch march'],
  ['dead-bug toe-tap', 'bird-dog standing-crunch side-bend'],
  ['bird-dog', 'dead-bug standing-crunch hip-hinge wall-plank'],
  ['superman-hold', 'bird-dog glute-bridge hip-hinge'],
  ['plank-hold reverse-plank', 'wall-plank'],
  ['side-plank', 'wall-plank side-bend'],
  ['plank-jack', 'shoulder-tap standing-crunch march'],
  ['mountain-climber shoulder-tap bear-crawl crab-walk', 'standing-crunch toe-tap march'],
  ['plank-to-push-up', 'incline-push-up wall-push-up standing-crunch'],
  // Heart
  ['burpee half-burpee squat-thrust sprawl inchworm', 'half-burpee top-shelf sit-to-stand'],
  ['high-knees butt-kicks jump-rope farmer-carry', 'march step-jack'],
  ['jumping-jack seal-jack star-jump side-shuffle skater-step', 'step-jack march'],
  ['skater-hop', 'skater-step step-jack march'],
  ['sneak-walk', 'side-leg-raise march'],
  ['rope-pull', 'band-row march'],
  // Fights
  ['jab-cross hook dumbbell-punch knee-strike horse-stance-punch', 'march step-jack'],
  ['front-kick side-kick roundhouse-kick', 'knee-strike side-leg-raise step-jack march'],
  ['bob-and-weave', 'step-jack march'],
  ['crane-stance', 'calf-raise side-leg-raise'],
  // Stretches
  ['cat-cow open-book', 'side-bend wall-slide'],
  ['child-pose', 'side-bend figure-four'],
  ['cobra-stretch', 'doorway-chest-stretch side-bend'],
  ['downward-dog', 'calf-stretch side-bend'],
  ['hip-flexor-stretch', 'quad-stretch figure-four calf-stretch'],
  ['quad-stretch', 'calf-stretch figure-four'],
  ['worlds-greatest-stretch', 'side-bend leg-swings figure-four'],
  ['head-turn side-neck-stretch', 'chin-tuck wall-slide'],
];
const instead = new Map(INSTEAD.flatMap(([who, list]) => who.split(' ').map((id) => [id, list.split(' ')] as const)));
/** Asks for nothing at all, so there is always something left to do. */
const LAST_RESORT = ['march', 'side-bend', 'wall-slide', 'box-breather'];
/** The few substitutes that need more than a chair and a wall. */
export const SUBSTITUTE_GEAR: Record<string, string> = { 'band-chest-press': 'band', 'band-row': 'band', 'band-pull-apart': 'band', 'dumbbell-row': 'dumbbells', 'dumbbell-curl': 'dumbbells', 'goblet-squat': 'dumbbells' };

/** The same number of reps should take roughly as long as it did. */
const NEAR = { min: 0.38, max: 2.6 };

interface SwapContext {
  equipment: readonly string[];
  /** Done for time only, so the substitute does not have to be countable. */
  timed?: boolean;
  /** Already in this workout; twice the same thing is the second choice. */
  taken?: ReadonlySet<string>;
}

/** The closest movement that asks for nothing on the list, or null when the original is fine. */
export function swapFor(exerciseId: string, avoid: ReadonlySet<Strain>, { equipment, timed = false, taken }: SwapContext): string | null {
  if (!hits(exerciseId, avoid)) return null;
  const pace = secondsPerRep(exerciseId);
  const allowed = [...(instead.get(exerciseId) ?? []), ...LAST_RESORT].filter((id) => {
    const gear = SUBSTITUTE_GEAR[id];
    return id !== exerciseId && !hits(id, avoid) && (!gear || equipment.includes(gear)) && (timed || hasPace(id));
  });
  const near = timed ? allowed : allowed.filter((id) => secondsPerRep(id) >= pace * NEAR.min && secondsPerRep(id) <= pace * NEAR.max);
  return near.find((id) => !taken?.has(id)) ?? near[0] ?? allowed[0] ?? null;
}

/** Every movement of a workout that is too much for this athlete, and what they do instead. */
export function limitSwaps(structure: WorkoutStructure, athlete: Limits | null | undefined, equipment: readonly string[]): Record<string, string> {
  const avoid = avoidedBy(athlete);
  const swaps: Record<string, string> = {};
  if (!avoid.size) return swaps;
  const counted = new Set<string>();
  const taken = new Set<string>();
  for (const s of structure.rounds.flatMap((r) => r.steps)) {
    if (!s.durationSec) counted.add(s.exerciseId);
    if (!hits(s.exerciseId, avoid)) taken.add(s.exerciseId);
  }
  for (const { exerciseId } of structure.rounds.flatMap((r) => r.steps)) {
    if (exerciseId in swaps) continue;
    const chosen = swapFor(exerciseId, avoid, { equipment, timed: !counted.has(exerciseId), taken });
    if (!chosen) continue;
    swaps[exerciseId] = chosen;
    taken.add(chosen);
  }
  return swaps;
}

/** The workout the way it is really done, for anything that talks about its movements. */
export const withSwaps = (structure: WorkoutStructure, swaps: Record<string, string>): WorkoutStructure =>
  Object.keys(swaps).length ? { ...structure, rounds: structure.rounds.map((r) => ({ ...r, steps: r.steps.map((s) => ({ ...s, exerciseId: swaps[s.exerciseId] ?? s.exerciseId })) })) } : structure;

/** How much of a workout would have to be swapped, 0 to 1. The daily plan looks for the ones that fit as they are. */
export function limitedShare(structure: WorkoutStructure, athlete: Limits | null | undefined): number {
  const avoid = avoidedBy(athlete);
  if (!avoid.size) return 0;
  const ids = [...new Set(structure.rounds.flatMap((r) => r.steps.map((s) => s.exerciseId)))];
  return ids.filter((id) => hits(id, avoid)).length / Math.max(1, ids.length);
}

const EASIER_ON: Record<Area, string> = { neck: 'neck', shoulders: 'shoulders', wrists: 'wrists', back: 'back', hips: 'hips', knees: 'knees', ankles: 'ankles' };
const REASONS: Record<Need, string> = {
  quiet: 'no jumping', floor: 'no floor needed', pregnant: 'picked for pregnancy', postpartum: 'gentler on the middle', pressure: 'your head stays up', dizzy: 'the room stays still', senior: 'steadier footing',
  asthma: '', comeback: '',
};
/** The first thing on the list that a movement gets in the way of. */
const conflict = (exerciseId: string, athlete: Limits): Area | Need | undefined => {
  const tags = strainsOf(exerciseId);
  return [...athlete.areas, ...athlete.needs].find((k) => AVOIDS[k].some((s) => tags.has(s)));
};
const isArea = (k: Area | Need): k is Area => k in EASIER_ON;
/** What a workout's swaps have in common: "easier on your knees and wrists, no jumping". */
export function swapsReason(swaps: Record<string, string>, athlete: Limits): string {
  const why = [...new Set(Object.keys(swaps).map((id) => conflict(id, athlete)))].filter((k) => k !== undefined);
  const areas = why.filter(isArea).map((k) => EASIER_ON[k]);
  const needs = why.filter((k): k is Need => !isArea(k)).map((k) => REASONS[k]);
  if (areas.length > 2 || needs.length + Math.min(1, areas.length) > 2) return 'to suit your plan';
  return [...(areas.length ? [`easier on your ${areas.join(' and ')}`] : []), ...needs].join(', ');
}

const LABELS: Record<Area | Need, string> = {
  neck: 'Loads the neck', shoulders: 'Loads the shoulders', wrists: 'Loads the wrists', back: 'Loads the lower back', hips: 'Loads the hips', knees: 'Loads the knees', ankles: 'Loads the ankles',
  quiet: 'Has a jump in it', floor: 'Down on the floor', pregnant: 'Not while pregnant', postpartum: 'Hard on the middle', pressure: 'Head goes down', dizzy: 'Can make the room spin', senior: 'Needs sure footing',
  asthma: '', comeback: '',
};
/** What about a movement is on the athlete's go-easy list, or null when nothing is. */
export function limitLabel(exerciseId: string, athlete: Limits | null | undefined): string | null {
  const why = athlete && conflict(exerciseId, athlete);
  return why ? LABELS[why] : null;
}
