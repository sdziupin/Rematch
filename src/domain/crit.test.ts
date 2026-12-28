import test from 'node:test';
import assert from 'node:assert/strict';
import { WORKOUT_SEEDS } from '../content/seed';
import { advanceRep, completeStep, createActiveState, startWorkout, tick } from '../engine/workoutEngine';
import { judgeBlow, type Marks } from './crit';
import type { WorkoutStructure } from './types';

const rounds = (n: number, exerciseId: string, reps: number): WorkoutStructure => ({ format: 'fixed_rounds', rounds: Array.from({ length: n }, () => ({ steps: [{ exerciseId, reps }] })) }) as WorkoutStructure;

/** Plays sets of the given lengths and says which of them were critical. */
function sets(structure: WorkoutStructure, seconds: number[]): boolean[] {
  let { state } = startWorkout(createActiveState('w', 'v', 'x', 'full', 'rx', structure));
  let marks: Marks = {};
  let at = 0;
  return seconds.map((sec) => {
    if (state.phase === 'rest') ({ state } = tick(state, (at = state.restEndsAtMs!)));
    at += sec * 1000;
    const verdict = judgeBlow(state, at, marks);
    marks = verdict.marks;
    ({ state } = completeStep(state, at));
    return verdict.crit;
  });
}

test('the first set is the mark, a clearly quicker one is critical', () => {
  assert.deepEqual(sets(rounds(4, 'push-up', 10), [30, 29, 27, 26.5]), [false, false, true, false]);
});

test('sets of different lengths are compared rep by rep', () => {
  const ladder = { format: 'fixed_rounds', rounds: [21, 15, 9].map((reps) => ({ steps: [{ exerciseId: 'air-squat', reps }] })) } as unknown as WorkoutStructure;
  assert.deepEqual(sets(ladder, [63, 45, 20]), [false, false, true]);
});

test('a slow movement is never rushed, and a slip of the thumb is not a set', () => {
  assert.deepEqual(sets(rounds(3, 'glute-bridge', 10), [40, 30, 20]), [false, false, false]);
  // Two seconds for ten push-ups: ignored, and it does not become the mark either.
  assert.deepEqual(sets(rounds(3, 'push-up', 10), [30, 2, 27]), [false, false, true]);
});

test('intervals are critical when more reps were counted than ever before', () => {
  const structure = { format: 'tabata', rounds: Array.from({ length: 4 }, () => ({ steps: [{ exerciseId: 'burpee', durationSec: 20 }] })) } as unknown as WorkoutStructure;
  let { state } = startWorkout(createActiveState('w', 'v', 'x', 'full', 'rx', structure));
  let marks: Marks = {};
  const got = [5, 5, 6, 0].map((reps) => {
    if (state.phase === 'rest') ({ state } = tick(state, state.restEndsAtMs!));
    state = advanceRep(state, reps);
    const end = state.stepStartedAtMs! + 20_000;
    const verdict = judgeBlow(state, end, marks);
    marks = verdict.marks;
    ({ state } = tick(state, end));
    return verdict.crit;
  });
  assert.deepEqual(got, [false, false, true, false]);
});

test('an even pace through any workout never lands one', () => {
  for (const w of WORKOUT_SEEDS) {
    let { state } = startWorkout(createActiveState(w.id, 'v', 'x', 'full', 'rx', w.structure));
    let marks: Marks = {};
    let at = 0;
    for (let guard = 0; guard < 400 && state.phase !== 'completed'; guard++) {
      const ex = state.rounds[state.currentRoundIndex].exercises[state.currentExerciseIndex];
      if (state.phase === 'rest') ({ state } = tick(state, (at = state.restEndsAtMs!)));
      else {
        at = ex.durationSec ? state.stepStartedAtMs! + ex.durationSec * 1000 : at + ex.targetReps * 2500;
        const verdict = judgeBlow(state, at, marks);
        assert.equal(verdict.crit, false, `${w.slug} ${ex.exerciseId}`);
        marks = verdict.marks;
        ({ state } = ex.durationSec ? tick(state, at) : completeStep(state, at));
      }
    }
  }
});
