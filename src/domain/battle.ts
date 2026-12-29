import type { Mood } from '../monsters/face';
import { CHANGEOVER_SEC, secondsPerRep } from './pace';
import type { ActiveWorkoutState, SessionExerciseState, SessionRoundState } from './types';

/**
 * The workout as a fight. One rep takes one point, a hold one point every three seconds, and an
 * AMRAP runs on the clock. Nothing here is stored: health is always worked out from the session
 * state, so a restored workout picks the fight up exactly where it stopped.
 */
export interface Health {
  max: number;
  left: number;
  /** left / max. */
  ratio: number;
}

/** Races are fights. A warm-up wakes its monster up, a cool-down or a flow puts it to sleep. */
export type BattleStyle = 'fight' | 'wake' | 'calm';

export function battleStyle(kind: string | null | undefined): BattleStyle {
  return kind === 'warmup' ? 'wake' : kind === 'cooldown' || kind === 'flow' ? 'calm' : 'fight';
}

const HOLD_SEC_PER_POINT = 3;
/** What a whole set takes off, however much of it was counted along the way. */
export const cost = (e: SessionExerciseState) => (e.durationSec ? Math.max(1, Math.round(e.durationSec / HOLD_SEC_PER_POINT)) : e.targetReps);
const costOf = (rounds: SessionRoundState[]) => rounds.reduce((sum, r) => sum + r.exercises.reduce((s, e) => s + cost(e), 0), 0);

/** A Death by has no last round, so its monster gets the health of the minutes an ordinary try lasts, plus one. */
function expectedWindows(rounds: SessionRoundState[]): number {
  const fits = rounds.findIndex((r) => r.exercises.reduce((sum, e) => sum + e.targetReps * secondsPerRep(e.exerciseId) + CHANGEOVER_SEC, 0) > (r.windowSec ?? 60) * 0.85);
  return fits < 0 ? rounds.length : fits + 1;
}

export function healthOf(state: ActiveWorkoutState, elapsedMs: number): Health {
  const of = (max: number, done: number, floor = 0): Health => {
    const left = Math.max(floor, Math.min(max, Math.ceil(max - done)));
    return { max, left, ratio: max > 0 ? left / max : 0 };
  };
  const over = state.phase === 'completed';

  if (state.structure.format === 'amrap') {
    const max = Math.round((state.timeCapMs ?? 600_000) / 1000);
    return over ? of(max, max) : of(max, elapsedMs / 1000);
  }

  const deathBy = state.structure.format === 'death_by';
  const max = costOf(deathBy ? state.rounds.slice(0, expectedWindows(state.rounds)) : state.rounds);
  if (over) return of(max, max);

  let done = 0;
  state.rounds.forEach((round, ri) => {
    round.exercises.forEach((e, ei) => {
      if (round.completed || e.done) done += cost(e);
      else if (ri === state.currentRoundIndex && ei === state.currentExerciseIndex) {
        const held = state.phase === 'active' || state.phase === 'switch' || state.phase === 'paused' ? Math.max(0, elapsedMs - (state.stepStartedAtMs ?? 0)) / 1000 : 0;
        done += e.durationSec ? Math.min(cost(e), Math.floor(held / HOLD_SEC_PER_POINT)) : Math.min(cost(e), e.completedReps);
      }
    });
  });
  // It only goes down for good when the workout ends.
  return of(max, done, 1);
}

/** Health left at the end of every round, 0-1, for the marks on the bar. Too many rounds would only be noise. */
export function roundNotches(state: ActiveWorkoutState): number[] {
  if (state.structure.format === 'amrap') return [];
  const rounds = state.structure.format === 'death_by' ? state.rounds.slice(0, expectedWindows(state.rounds)) : state.rounds;
  if (rounds.length > 16) return [];
  const max = costOf(rounds);
  let left = max;
  return rounds.slice(0, -1).map((r) => (left -= costOf([r])) / max);
}

/** Plasters: none, one, two. */
export function damageFor(ratio: number): 0 | 1 | 2 {
  return ratio > 0.66 ? 0 : ratio > 0.33 ? 1 : 2;
}

/** How the monster looks right now. `resting` is when it has time to gloat. */
export function battleMood(style: BattleStyle, ratio: number, resting: boolean): Mood {
  if (style === 'wake') return ratio > 0.66 ? 'sleep' : ratio > 0.2 ? 'idle' : 'laugh';
  if (style === 'calm') return ratio > 0.2 ? 'idle' : 'sleep';
  if (ratio <= 0) return 'ko';
  if (ratio <= 0.25) return 'worried';
  return resting && ratio > 0.5 ? 'laugh' : 'idle';
}

/** The monster once the workout is over. */
export function finalMood(style: BattleStyle, finished: boolean): Mood {
  if (!finished) return style === 'fight' ? 'laugh' : 'idle';
  return style === 'fight' ? 'ko' : style === 'wake' ? 'laugh' : 'sleep';
}
