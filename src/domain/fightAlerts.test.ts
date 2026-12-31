import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceClock } from '../engine/clock';
import { completeStep, createActiveState, startWorkout, tick } from '../engine/workoutEngine';
import { planAlerts } from './fightAlerts';
import { createTimerSnapshot, startTimer } from './timer';
import type { WorkoutStructure } from './types';

const T0 = 1_000_000;
const words = { step: (ex: { scaledExerciseId: string }) => ex.scaledExerciseId, name: (id: string) => id, switchTime: () => 5000 };
const running = () => startTimer(createTimerSnapshot(), T0);
const begin = (structure: WorkoutStructure) => startWorkout(createActiveState('w', 'w-v1', 'w-v1-full', 'full', 'rx', structure)).state;
const plan = (state: Parameters<typeof planAlerts>[0], afterMs: number) => planAlerts(state, running(), T0 + afterMs, words).map((a) => [a.at - T0, a.title, a.body]);

test('a rest says when it is over and who is next', () => {
  const s = tick(begin({ format: 'intervals', intervalWorkSec: 30, intervalRestSec: 15, intervalRounds: 2, rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'air-squat' }, { exerciseId: 'push-up' }] }] }), 30_000).state;
  assert.deepEqual(plan(s, 32_000), [[45_000, 'Rest is over', 'Next: push-up']]);
});

test('an EMOM announces the next minute and never that a set is done', () => {
  const s = begin({ format: 'emom', intervalRounds: 2, rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 10 }] }, { roundNumber: 2, steps: [{ exerciseId: 'air-squat', reps: 10 }] }] });
  assert.deepEqual(plan(s, 10_000), [[60_000, 'Minute 1 is over', 'Next: air-squat']]);
  assert.deepEqual(plan(tick(s, 60_000).state, 70_000), [[120_000, 'Minute 2 is over', 'Did you make it?']]);
});

test('Death by asks whether you made it', () => {
  const s = begin({ format: 'death_by', rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 1 }] }] });
  assert.deepEqual(plan(s, 5000), [[60_000, 'Minute 1 is over', 'Did you make it?']]);
});

test('the bell of an AMRAP rings in a pocket too, and nothing is announced for after it', () => {
  const amrap = begin({ format: 'amrap', timeCapSec: 600, rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 10 }] }] });
  assert.deepEqual(plan(amrap, 100_000).map(([at, title]) => [at, title]), [[600_000, 'That was the bell']]);
  const capped = completeStep(begin({ format: 'fixed_rounds', timeCapSec: 60, restBetweenRoundsSec: 60, rounds: [1, 2].map((n) => ({ roundNumber: n, steps: [{ exerciseId: 'push-up', reps: 10 }] })) }), 30_000).state;
  assert.equal(capped.phase, 'rest');
  assert.deepEqual(plan(capped, 35_000).map(([at, title]) => [at, title]), [[60_000, 'That was the bell']]);
});

test('a one-sided hold says when to change sides and waits for it', () => {
  const s = begin({ format: 'fixed_rounds', rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'side-plank', durationSec: 60 }] }] });
  const [turn, done] = plan(s, 10_000);
  assert.equal(turn[0], 30_000);
  assert.deepEqual([done[0], done[1]], [65_000, 'Time']);
  const turning = advanceClock(s, running(), T0 + 31_000, () => 5000);
  assert.equal(turning.state.phase, 'switch');
  const [go, end] = planAlerts(turning.state, turning.timer, T0 + 31_000, words);
  assert.deepEqual([go.at - T0, go.title, end.at - T0], [35_000, 'Go', 65_000]);
});

test('nobody is told anything about a paused fight', () => {
  const s = begin({ format: 'amrap', timeCapSec: 600, rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 10 }] }] });
  assert.deepEqual(plan({ ...s, phase: 'paused', resumePhase: 'active' }, 1000), []);
});
