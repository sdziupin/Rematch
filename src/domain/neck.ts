import type { WorkoutStructure } from './types';

/**
 * Movements that ask a lot of the neck and upper traps: weight overhead or on the shoulders with
 * the head low, holding the head up off the floor, punching, hanging, and hard landings.
 * Easy-on-the-neck workouts have none of them. This is a training preference, not medical advice.
 */
const LOADS_THE_NECK = new Set([
  // Pressing overhead or with the head below the hips
  'pike-push-up', 'decline-push-up', 'hindu-push-up', 'archer-push-up', 'explosive-push-up', 'knuckle-push-up', 'diamond-push-up',
  'dumbbell-press', 'dumbbell-thruster', 'dumbbell-snatch', 'devil-press', 'renegade-row', 'kettlebell-halo', 'kettlebell-swing', 'lateral-raise', 'farmer-carry', 'dumbbell-punch', 'tricep-dip',
  // Hanging and pulling the body up
  'pull-up', 'chin-up', 'negative-pull-up', 'dead-hang', 'hanging-knee-raise', 'toes-to-bar',
  // The head held off the floor, or the whole body held up on the arms
  'sit-up', 'sit-up-punch', 'bicycle-crunch', 'v-up', 'leg-raise', 'hollow-hold', 'hollow-rock', 'superman-hold', 'flutter-kick', 'russian-twist',
  'plank-hold', 'side-plank', 'reverse-plank', 'plank-to-push-up', 'plank-jack', 'shoulder-tap', 'mountain-climber', 'bear-crawl', 'crab-walk', 'inchworm',
  // Jolts
  'burpee', 'half-burpee', 'sprawl', 'squat-thrust', 'broad-jump', 'tuck-jump', 'star-jump', 'jump-squat', 'jumping-lunge', 'skater-hop', 'jumping-jack', 'seal-jack', 'high-knees', 'butt-kicks', 'jump-rope', 'side-shuffle',
  'jab-cross', 'hook', 'bob-and-weave', 'squat-uppercut', 'horse-stance-punch', 'roundhouse-kick',
  // Stretches that load a bent-back or upside-down neck
  'downward-dog', 'cobra-stretch',
]);

export const loadsTheNeck = (exerciseId: string): boolean => LOADS_THE_NECK.has(exerciseId);

export function isNeckFriendly(structure: WorkoutStructure): boolean {
  return structure.rounds.every((r) => r.steps.every((s) => !LOADS_THE_NECK.has(s.exerciseId)));
}
