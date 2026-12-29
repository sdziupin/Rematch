import type { Motion } from './skeleton';
import { ACTING } from './acting';
import { CARDIO_MOTIONS } from './motions/cardio';
import { COMBAT_MOTIONS } from './motions/combat';
import { CORE_MOTIONS } from './motions/core';
import { DAILY_MOTIONS } from './motions/daily';
import { GENTLE_MOTIONS } from './motions/gentle';
import { LEG_MOTIONS } from './motions/legs';
import { MOBILITY_MOTIONS } from './motions/mobility';
import { PULL_MOTIONS } from './motions/pull';
import { PUSH_MOTIONS } from './motions/push';
import { WEIGHT_MOTIONS } from './motions/weights';

/**
 * Exercise id -> motion. Every exercise in the content seed resolves to a dedicated motion;
 * `CATEGORY_FALLBACK` covers ids added later until they get their own.
 * Motions are authored in ./motions/* with the world-space kit in ./poses.
 */
export const MOTIONS: Record<string, Motion> = {
  ...PUSH_MOTIONS,
  ...LEG_MOTIONS,
  ...CORE_MOTIONS,
  ...CARDIO_MOTIONS,
  ...PULL_MOTIONS,
  ...WEIGHT_MOTIONS,
  ...MOBILITY_MOTIONS,
  ...COMBAT_MOTIONS,
  ...DAILY_MOTIONS,
  ...GENTLE_MOTIONS,
};

// Assigned in place: a motion solves its keyframes on first use, and copying it would do that now.
for (const [id, acting] of Object.entries(ACTING)) Object.assign(MOTIONS[id] ?? {}, acting);

/** Used when an exercise has no dedicated motion yet. */
export const CATEGORY_FALLBACK: Record<string, string> = {
  push: 'push-up',
  squat: 'air-squat',
  lunge: 'reverse-lunge',
  core: 'plank-hold',
  hinge: 'single-leg-deadlift',
  cardio: 'jumping-jack',
  conditioning: 'burpee',
  combat: 'jab-cross',
  pull: 'pull-up',
  accessory: 'air-squat',
  recovery: 'child-pose',
  mobility: 'cat-cow',
};

export function getMotion(exerciseId: string, category?: string): Motion {
  return MOTIONS[exerciseId] ?? MOTIONS[CATEGORY_FALLBACK[category ?? ''] ?? 'air-squat'] ?? MOTIONS['air-squat'];
}

export function hasDedicatedMotion(exerciseId: string): boolean {
  return Object.prototype.hasOwnProperty.call(MOTIONS, exerciseId);
}
