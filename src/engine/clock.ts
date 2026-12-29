import { getElapsedActiveMs, holdTimer, resumeTimer, type TimerSnapshot } from '../domain/timer';
import type { ActiveWorkoutState } from '../domain/types';
import { endSwitch, getCurrentExercise, tick, type EngineEvent, type EngineResult } from './workoutEngine';

export interface ClockResult extends EngineResult {
  timer: TimerSnapshot;
}

/** How long the athlete gets to change sides in this movement, in ms. */
export type SwitchTime = (exerciseId: string) => number;

const workingOn = (state: ActiveWorkoutState) => getCurrentExercise(state)?.scaledExerciseId ?? '';

/**
 * Brings a running session up to the moment `now`.
 *
 * The engine only knows active time, which stands still while the athlete changes sides. Here the
 * two meet: when a step reaches its middle the timer is held from that very moment, and when the
 * hold is over the session goes on. An app that slept through several of them catches up with all
 * of them, each with its own time off the clock.
 */
export function advanceClock(state: ActiveWorkoutState, timer: TimerSnapshot, now: number, switchTime: SwitchTime): ClockResult {
  const events: EngineEvent[] = [];
  let s = state;
  let t = timer;
  for (let guard = 0; guard < 1000; guard++) {
    if (s.phase === 'switch') {
      // Nobody holds the clock (the session came back from storage): the whole change starts now.
      if (t.resumesAt == null) t = holdTimer(t, now, switchTime(workingOn(s)));
      if (now < t.resumesAt!) break;
      const atMs = getElapsedActiveMs(t, t.resumesAt!);
      t = resumeTimer(t, now);
      s = endSwitch(s);
      events.push({ type: 'SideReady', atMs, exerciseId: workingOn(s) });
    }
    const elapsed = getElapsedActiveMs(t, now);
    const r = tick(s, elapsed, true);
    s = r.state;
    events.push(...r.events);
    const last = r.events[r.events.length - 1];
    if (s.phase !== 'switch' || last?.type !== 'SideSwitch') break;
    t = holdTimer(t, now - (elapsed - last.atMs), switchTime(last.exerciseId));
  }
  return { state: s, timer: t, events };
}

/** The athlete is on the other side already: no need to wait for the rest of the hold. */
export function readyNow(state: ActiveWorkoutState, timer: TimerSnapshot, now: number): ClockResult {
  if (state.phase !== 'switch') return { state, timer, events: [] };
  const t = resumeTimer(timer, now);
  return { state: endSwitch(state), timer: t, events: [{ type: 'SideReady', atMs: getElapsedActiveMs(t, now), exerciseId: workingOn(state) }] };
}

/** Ms left to change sides, or null when nobody is. */
export function switchRemainingMs(state: ActiveWorkoutState, timer: TimerSnapshot, now: number): number | null {
  if (state.phase !== 'switch' || timer.resumesAt == null) return null;
  return Math.max(0, timer.resumesAt - now);
}
