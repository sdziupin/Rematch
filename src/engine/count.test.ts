import test from 'node:test';
import assert from 'node:assert/strict';
import { judgeCount } from '../domain/crit';
import type { OpponentCheckpoint } from '../domain/rematch';
import type { ActiveWorkoutState, WorkoutStructure } from '../domain/types';
import { guessReps, openSets, recount, repsInSet, restingFrom, shiftCheckpoints } from './count';
import { advanceRep, completeStep, createActiveState, normalizeState, startWorkout, tick, type EngineEvent } from './workoutEngine';

const make = (structure: WorkoutStructure) => createActiveState('w', 'w-v1', 'w-v1-full', 'full', 'rx', structure);
const stored = (events: EngineEvent[]): OpponentCheckpoint[] =>
  events.flatMap((e) => (e.type === 'Checkpoint' && e.kind !== 'cap' ? [{ checkpointKey: e.key, label: e.label, elapsedActiveMs: e.atMs, reps: e.reps }] : []));

const INTERVALS: WorkoutStructure = {
  format: 'intervals',
  intervalWorkSec: 30,
  intervalRestSec: 15,
  intervalRounds: 4,
  rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'air-squat' }, { exerciseId: 'horse-stance' }] }],
};

test('a set can be counted in the rest behind it, and the total and the splits follow', () => {
  const log: EngineEvent[] = [];
  let s = startWorkout(make(INTERVALS)).state;
  assert.equal(restingFrom(s), null, 'nothing to count while it is still going on');

  let r = tick(s, 30_000);
  log.push(...r.events);
  const set = restingFrom(r.state)!;
  assert.deepEqual([set.roundNumber, set.exerciseId, set.reps, set.counted], [1, 'air-squat', 0, false]);
  s = recount(r.state, set, 14);
  assert.equal(s.totalReps, 14);
  assert.equal(restingFrom(s)!.counted, true);
  assert.deepEqual(stored(log).map((c) => c.reps), [0, 0]);
  const mine = shiftCheckpoints(stored(log), set, 14);
  assert.deepEqual(mine.map((c) => c.reps), [14, 14]);

  s = recount(s, set, 12);
  assert.equal(s.totalReps, 12, 'changing your mind replaces the number, it does not add to it');

  // The hold that follows has nothing to count, however long it rests.
  r = tick(s, 75_000);
  assert.equal(r.state.phase, 'rest');
  assert.equal(restingFrom(r.state), null);

  // The third interval: what was done in the first one is the best guess, a tapped count beats it.
  s = tick(r.state, 90_000).state;
  s = advanceRep(advanceRep(s, 1), 1);
  r = tick(s, 120_000);
  assert.deepEqual([restingFrom(r.state)!.reps, restingFrom(r.state)!.counted], [2, true]);
  assert.equal(r.state.totalReps, 14);
  assert.deepEqual(openSets(r.state).map((x) => [x.roundNumber, x.reps]), [[1, 12], [3, 2]]);
});

test('nought is an answer, and nobody does three hundred squats in half a minute', () => {
  const rest = tick(startWorkout(make(INTERVALS)).state, 30_000).state;
  const set = restingFrom(rest)!;
  assert.deepEqual([recount(rest, set, 0).rounds[0].exercises[0].counted, recount(rest, set, 0).totalReps], [true, 0]);
  assert.equal(recount(rest, set, 300).totalReps, set.most);
  assert.equal(recount(rest, set, -4).totalReps, 0);
  assert.equal(recount(rest, { round: 1, step: 0 }, 9), rest, 'a set that has not happened cannot be counted');
});

test('the first number on offer: the same movement earlier, then the rival, then an ordinary pace', () => {
  const rest = tick(startWorkout(make(INTERVALS)).state, 30_000).state;
  const set = restingFrom(rest)!;
  assert.equal(guessReps(rest, set), Math.round(30 / 2.2));
  const rival = [
    { checkpointKey: 'r1-e1', label: '', elapsedActiveMs: 30_000, reps: 17 },
    { checkpointKey: 'round-1', label: '', elapsedActiveMs: 30_000, reps: 17 },
    { checkpointKey: 'r2-e1', label: '', elapsedActiveMs: 75_000, reps: 17 },
    { checkpointKey: 'r3-e1', label: '', elapsedActiveMs: 120_000, reps: 33 },
  ];
  assert.equal(guessReps(rest, set, rival), 17);
  assert.equal(repsInSet(rival, { roundNumber: 3, step: 0 }), 16);
  assert.equal(repsInSet(rival, { roundNumber: 4, step: 0 }), null);
  const later = tick(recount(rest, set, 11), 120_000).state;
  assert.equal(guessReps(later, restingFrom(later)!, rival), 11);
  assert.equal(guessReps(recount(rest, set, 21), restingFrom(recount(rest, set, 21))!, rival), 21);
});

test('the bell cuts the last set of an AMRAP short, and it still counts', () => {
  const amrap: WorkoutStructure = { format: 'amrap', timeCapSec: 60, rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 10 }, { exerciseId: 'air-squat', reps: 15 }] }] };
  const log: EngineEvent[] = [];
  let r = startWorkout(make(amrap));
  for (const at of [20_000, 40_000, 55_000]) {
    r = completeStep(r.state, at);
    log.push(...r.events);
  }
  const end = tick(r.state, 60_000).state;
  assert.equal(end.phase, 'completed');
  const [set, ...others] = openSets(end);
  assert.equal(others.length, 0);
  assert.deepEqual([set.exerciseId, set.roundNumber, set.targetReps, set.reps, set.most], ['air-squat', 2, 15, 0, 15]);
  const fixed = recount(end, set, 9);
  assert.equal(fixed.totalReps, 44);
  assert.deepEqual(shiftCheckpoints(stored(log), set, 9).map((c) => c.reps), stored(log).map((c) => c.reps), 'the splits before it stay');
  // It can be changed again, even once the whole set was credited.
  assert.equal(recount(recount(fixed, set, 15), set, 7).totalReps, 42);
});

test('a missed minute can be put right, a finished one is nobody\'s business', () => {
  const emom: WorkoutStructure = { format: 'emom', intervalRounds: 3, rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'push-up', reps: 10 }] }] };
  let r = completeStep(startWorkout(make(emom)).state, 30_000);
  r = tick(r.state, 120_000);
  r = completeStep(r.state, 150_000);
  assert.equal(r.state.phase, 'completed');
  assert.deepEqual(openSets(r.state).map((x) => [x.roundNumber, x.reps, x.most]), [[2, 0, 10]]);
  const fixed = recount(r.state, openSets(r.state)[0], 8);
  assert.equal(fixed.totalReps, 28);
});

test('a race on the clock has nothing to recount', () => {
  const forTime: WorkoutStructure = { format: 'fixed_rounds', rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'high-knees', durationSec: 30 }, { exerciseId: 'push-up', reps: 10 }] }] };
  const r = completeStep(tick(startWorkout(make(forTime)).state, 30_000).state, 50_000);
  assert.equal(r.state.phase, 'completed');
  assert.deepEqual(openSets(r.state), []);
});

test('sessions from before sets were counted late open up as well', () => {
  const old = tick(startWorkout(make(INTERVALS)).state, 600_000).state;
  const { totalReps: _total, ...raw } = old;
  const state = normalizeState(JSON.parse(JSON.stringify(raw)) as ActiveWorkoutState);
  assert.deepEqual(openSets(state).map((x) => x.roundNumber), [1, 3]);
  assert.equal(recount(state, openSets(state)[1], 13).totalReps, 13);
});

test('a set counted late can still be a critical hit', () => {
  const ex = (reps: number) => ({ exerciseId: 'jumping-jack', scaledExerciseId: 'jumping-jack', targetReps: 0, completedReps: reps, durationSec: 20 });
  const first = judgeCount(ex(20), {});
  assert.equal(first.crit, false);
  assert.equal(judgeCount(ex(20), first.marks).crit, false);
  assert.equal(judgeCount(ex(23), first.marks).crit, true);
  assert.equal(judgeCount(ex(0), first.marks).crit, false);
});
