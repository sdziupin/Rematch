import { switchRemainingMs } from '../engine/clock';
import { capRemainingMs, getCurrentExercise, restRemainingMs, roundNoun, stepRemainingMs, windowRemainingMs } from '../engine/workoutEngine';
import { sideLine, switchCue } from './sides';
import { getElapsedActiveMs, type TimerSnapshot } from './timer';
import type { ActiveWorkoutState, SessionExerciseState } from './types';

export interface WorkoutAlert {
  at: number;
  title: string;
  body: string;
}

interface Words {
  /** "10 Push-up", "Plank, 30 seconds". */
  step: (ex: SessionExerciseState) => string;
  name: (exerciseId: string) => string;
  /** How long a change of sides takes, in ms. */
  switchTime: (exerciseId: string) => number;
}

/**
 * What the phone has to say by itself while the app sleeps: the next moment that ends something,
 * and the bell if it rings before anybody is back. Nothing is announced for after the bell.
 */
export function planAlerts(s: ActiveWorkoutState, timer: TimerSnapshot, now: number, words: Words): WorkoutAlert[] {
  if (s.phase !== 'rest' && s.phase !== 'active' && s.phase !== 'switch') return [];
  const elapsed = getElapsedActiveMs(timer, now);
  const cap = capRemainingMs(s, elapsed);
  const out: WorkoutAlert[] = [];
  /** The clock stands still for a change of sides, and everything behind it moves back. */
  let held = 0;
  const say = (left: number, title: string, body: string) => {
    if (left > 0 && (cap === null || left < cap)) out.push({ at: now + held + left, title, body });
  };
  const next = s.rounds[s.currentRoundIndex + 1]?.exercises[0];

  if (s.phase === 'rest') {
    say(restRemainingMs(s, elapsed) ?? 0, 'Rest is over', next ? `Next: ${words.step(next)}` : 'Back to work.');
  } else {
    const id = getCurrentExercise(s)?.scaledExerciseId ?? '';
    if (s.phase === 'switch') {
      held = switchRemainingMs(s, timer, now) ?? 0;
      out.push({ at: now + held, title: 'Go', body: `${sideLine(id, 2)}.` });
    } else if (s.switchAtMs != null) {
      say(s.switchAtMs - elapsed, switchCue(id), `${sideLine(id, 2)}. The clock is waiting.`);
      held = words.switchTime(id);
    }
    const step = stepRemainingMs(s, elapsed);
    const window = windowRemainingMs(s, elapsed);
    if (step !== null && (window === null || step <= window)) say(step, 'Time', `${words.name(id)} is done.`);
    // A minute that ran out says nothing about the set in it: only the athlete knows how that went.
    else if (window !== null) say(window, `${roundNoun(s.structure)} ${s.currentRoundIndex + 1} is over`, s.structure.format === 'death_by' || !next ? 'Did you make it?' : `Next: ${words.step(next)}`);
  }
  if (cap !== null && cap > 0) out.push({ at: now + held + cap, title: 'That was the bell', body: 'Put it down and come see how it went.' });
  return out;
}
