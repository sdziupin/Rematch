import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { MOTIONS } from '../animation/motions';
import { EXERCISE_SEEDS } from '../content/exercises';
import { ONE_SIDED_IDS, eachSide, isMirrored, repsOnSide, sideLine, sideName, switchCue, switchSeconds } from '../domain/sides';
import { createTimerSnapshot, getElapsedActiveMs, holdTimer, pauseTimer, resumeTimer, restoreTimerFromElapsed, startTimer } from '../domain/timer';
import type { ActiveWorkoutState, WorkoutStructure } from '../domain/types';
import { advanceClock, readyNow, switchRemainingMs } from './clock';
import {
  advanceRep,
  completeStep,
  createActiveState,
  getCurrentExercise,
  hasOtherSide,
  normalizeState,
  pauseState,
  resumeState,
  sideOf,
  sideRemainingMs,
  startWorkout,
  stepRemainingMs,
  swapExercise,
  switchSide,
  tick,
} from './workoutEngine';

const START = 1_000_000;
const FIVE = () => 5000;

const rounds = (...steps: WorkoutStructure['rounds'][number]['steps'][]): WorkoutStructure => ({ format: 'fixed_rounds', rounds: steps.map((s, i) => ({ roundNumber: i + 1, steps: s })) });

function begin(structure: WorkoutStructure, swaps?: Record<string, string>): ActiveWorkoutState {
  return startWorkout(createActiveState('w', 'v', 'x', 'full', 'rx', structure, { swaps }), 0).state;
}

const running = () => startTimer(createTimerSnapshot(), START);
const crane = (durationSec = 40) => ({ exerciseId: 'crane-stance', durationSec });

describe('a timed one-sided step', () => {
  test('stops in the middle, off the clock, and goes on by itself on the other side', () => {
    let state = begin(rounds([crane()], [{ exerciseId: 'air-squat', reps: 10 }]));
    let timer = running();
    assert.equal(sideOf(state), 1);
    assert.equal(sideRemainingMs(state, 5000), 15_000, 'counts down to the change, not to the end');
    assert.equal(stepRemainingMs(state, 5000), 35_000);

    // The tick notices it 150 ms late; the clock still stops at exactly 20 s.
    let r = advanceClock(state, timer, START + 20_150, FIVE);
    ({ state, timer } = r);
    assert.equal(state.phase, 'switch');
    assert.deepEqual(r.events, [{ type: 'SideSwitch', atMs: 20_000, exerciseId: 'crane-stance' }]);
    assert.equal(getElapsedActiveMs(timer, START + 20_150), 20_000);
    assert.equal(getElapsedActiveMs(timer, START + 24_000), 20_000);
    assert.equal(switchRemainingMs(state, timer, START + 22_000), 3000);
    assert.equal(sideOf(state), 2);
    assert.equal(sideRemainingMs(state, 20_000), 20_000, 'the whole second side is still ahead');

    r = advanceClock(state, timer, START + 24_999, FIVE);
    assert.equal(r.state.phase, 'switch');
    assert.equal(r.events.length, 0);

    r = advanceClock(state, timer, START + 25_200, FIVE);
    ({ state, timer } = r);
    assert.equal(state.phase, 'active');
    assert.deepEqual(r.events, [{ type: 'SideReady', atMs: 20_000, exerciseId: 'crane-stance' }]);
    assert.equal(getElapsedActiveMs(timer, START + 25_200), 20_200);

    // The set is as long on the clock as it always was: 40 s of work, 45 s of life.
    r = advanceClock(state, timer, START + 45_050, FIVE);
    assert.equal(r.events.find((e) => e.type === 'Checkpoint' && e.kind === 'step')?.atMs, 40_000);
    assert.equal(r.state.currentRoundIndex, 1);
    assert.equal(sideOf(r.state), null, 'a squat has no sides');
  });

  test('an app that slept through several changes gives each its own time', () => {
    const structure = rounds([crane(20), { exerciseId: 'side-plank', durationSec: 20 }, { exerciseId: 'air-squat', reps: 5 }]);
    // 20 s + 5 s, twice, and three more seconds of squats.
    const r = advanceClock(begin(structure), running(), START + 53_000, FIVE);
    assert.deepEqual(
      r.events.filter((e) => e.type === 'SideSwitch' || e.type === 'SideReady').map((e) => `${e.type} ${e.atMs}`),
      ['SideSwitch 10000', 'SideReady 10000', 'SideSwitch 30000', 'SideReady 30000'],
    );
    assert.equal(r.state.currentExerciseIndex, 2);
    assert.equal(getElapsedActiveMs(r.timer, START + 53_000), 43_000);
    assert.equal(r.state.stepStartedAtMs, 40_000);

    // Asleep until the middle of the second change: awake in the middle of it.
    const mid = advanceClock(begin(structure), running(), START + 37_000, FIVE);
    assert.equal(mid.state.phase, 'switch');
    assert.equal(switchRemainingMs(mid.state, mid.timer, START + 37_000), 3000);
  });

  test('"ready" goes on at once, and a pause in the middle of a change starts it over', () => {
    const half = advanceClock(begin(rounds([crane()])), running(), START + 20_000, FIVE);
    const quick = readyNow(half.state, half.timer, START + 21_500);
    assert.equal(quick.state.phase, 'active');
    assert.equal(getElapsedActiveMs(quick.timer, START + 23_500), 22_000);

    const paused = pauseTimer(half.timer, START + 22_000);
    const waiting = pauseState(half.state);
    assert.equal(waiting.resumePhase, 'switch');
    assert.equal(getElapsedActiveMs(paused, START + 90_000), 20_000, 'a pause does not run out');
    const back = advanceClock(resumeState(waiting), holdTimer(paused, START + 90_000, 5000), START + 94_000, FIVE);
    assert.equal(back.state.phase, 'switch');
    const on = advanceClock(back.state, back.timer, START + 96_000, FIVE);
    assert.equal(on.state.phase, 'active');
    assert.equal(getElapsedActiveMs(on.timer, START + 96_000), 21_000);
  });

  test('a session that comes back from storage in the middle of a change gets the change again', () => {
    const half = advanceClock(begin(rounds([crane()])), running(), START + 20_000, FIVE);
    const stored = normalizeState(JSON.parse(JSON.stringify({ ...half.state, phase: 'paused', resumePhase: 'switch' })));
    const timer = resumeTimer(restoreTimerFromElapsed(20_000, true, START), START + 500);
    const r = advanceClock(resumeState(stored), timer, START + 500, FIVE);
    assert.equal(r.state.phase, 'switch');
    assert.equal(switchRemainingMs(r.state, r.timer, START + 500), 5000);
    assert.equal(getElapsedActiveMs(r.timer, START + 5400), 20_000);
  });

  test('a session saved by an older version learns about sides', () => {
    const { side: _side, switchAtMs: _at, ...old } = begin(rounds([crane()]));
    const state = normalizeState({ ...old, engineVersion: 2 });
    assert.equal(state.switchAtMs, 20_000);
    assert.equal(sideOf(state), 1);
  });

  test('for whoever only knows active time, a change of sides is just a moment', () => {
    const state = begin(rounds([crane()], [{ exerciseId: 'air-squat', reps: 10 }]));
    const r = tick(state, 40_000);
    assert.deepEqual(r.events.map((e) => `${e.type} ${e.atMs}`).slice(0, 2), ['SideSwitch 20000', 'Checkpoint 40000']);
    assert.equal(r.state.currentRoundIndex, 1);
    const waiting = tick(state, 25_000, true).state;
    assert.equal(waiting.phase, 'switch');
    assert.equal(tick(waiting, 40_000).state.currentRoundIndex, 1);
  });

  test('the cap of an AMRAP and the end of an interval keep their moments', () => {
    const amrap: WorkoutStructure = { format: 'amrap', timeCapSec: 60, rounds: [{ roundNumber: 1, steps: [crane(40), { exerciseId: 'air-squat', reps: 10 }] }] };
    const r = advanceClock(begin(amrap), running(), START + 70_000, FIVE);
    assert.equal(r.state.phase, 'completed');
    assert.equal(r.events.at(-1)?.atMs, 60_000);

    const intervals: WorkoutStructure = { format: 'intervals', intervalRounds: 2, intervalWorkSec: 40, intervalRestSec: 20, rounds: [{ roundNumber: 1, steps: [{ exerciseId: 'front-kick' }] }] };
    const done = advanceClock(begin(intervals), running(), START + 200_000, FIVE);
    assert.deepEqual(done.events.filter((e) => e.type === 'SideSwitch').map((e) => e.atMs), [20_000, 80_000]);
    assert.equal(done.events.at(-1)?.atMs, 100_000);
  });
});

describe('Tabata', () => {
  const tabata = (exerciseId: string, intervalRounds?: number): WorkoutStructure => ({ format: 'tabata', intervalRounds, rounds: [{ roundNumber: 1, steps: [{ exerciseId }] }] });

  test('the sides take turns, so nothing stops in the middle of twenty seconds', () => {
    let state = begin(tabata('side-plank'));
    assert.deepEqual(state.rounds.map((r) => r.exercises[0].side), [1, 2, 1, 2, 1, 2, 1, 2]);
    assert.equal(state.switchAtMs, null);
    state = tick(state, 31_000).state;
    assert.equal(sideOf(state), 2);
    assert.equal(tick(begin(tabata('side-plank')), 10 * 60_000).events.filter((e) => e.type === 'SideSwitch').length, 0);
  });

  test('a movement swapped in the middle takes turns too, and one with two feet on the floor stops doing so', () => {
    const later = tick(begin(tabata('hook')), 31_000).state;
    const jabs = swapExercise(later, 'hook', 'jab-cross', 'modified', 31_000);
    assert.equal(jabs.switchAtMs, null, 'the interval that is running is not cut in half');
    assert.deepEqual(jabs.rounds.slice(1).map((r) => r.exercises[0].side), [2, 1, 2, 1, 2, 1, 2]);
    assert.equal(tick(jabs, 10 * 60_000).events.filter((e) => e.type === 'SideSwitch').length, 0);

    const planks = tick(begin(tabata('side-plank')), 31_000).state;
    const flat = swapExercise(planks, 'side-plank', 'plank', 'modified', 31_000);
    assert.deepEqual([...new Set(flat.rounds.slice(1).map((r) => r.exercises[0].side))], [undefined]);
    assert.equal(sideOf(flat), null);
  });

  test('one saved by an older version gets its turns back', () => {
    const { side: _side, switchAtMs: _at, ...old } = tick(begin(tabata('side-plank')), 31_000).state;
    const before = { ...old, engineVersion: 2, rounds: old.rounds.map((r) => ({ ...r, exercises: r.exercises.map(({ side: _s, ...e }) => e) })) };
    const state = normalizeState(before);
    assert.equal(state.switchAtMs, null);
    assert.equal(sideOf(state), 2);
    assert.deepEqual(state.rounds.slice(1).map((r) => r.exercises[0].side), [2, 1, 2, 1, 2, 1, 2]);
  });

  test('an odd number of intervals cannot be shared out, and a squat has nothing to share', () => {
    assert.equal(begin(tabata('side-plank', 7)).switchAtMs, 10_000);
    assert.equal(begin(tabata('air-squat')).rounds[0].exercises[0].side, undefined);
  });
});

describe('a one-sided set of reps', () => {
  test('changes sides when the athlete says so, and the clock runs on', () => {
    let state = begin(rounds([{ exerciseId: 'front-kick', reps: 12 }, { exerciseId: 'air-squat', reps: 5 }]));
    assert.equal(hasOtherSide(state), true);
    state = switchSide(state);
    assert.equal(getCurrentExercise(state)?.completedReps, 6);
    assert.equal(sideOf(state), 2);
    assert.equal(hasOtherSide(state), false);
    assert.equal(state.phase, 'active');
    // One rep less goes back over the line: it was a tap too early.
    assert.equal(sideOf(advanceRep(state, -1)), 1);
    const r = completeStep(state, 20_000);
    assert.equal(r.state.totalReps, 12);
    assert.equal(hasOtherSide(r.state), false);
    assert.equal(switchSide(r.state), r.state);
  });

  test('counting reaches the other side by itself; an odd rep goes to the first', () => {
    let state = begin(rounds([{ exerciseId: 'knee-strike', reps: 19 }]));
    for (let i = 0; i < 9; i++) state = advanceRep(state, 1);
    assert.equal(sideOf(state), 1);
    assert.equal(sideOf(advanceRep(state, 1)), 2);
    assert.deepEqual([repsOnSide(19, 1), repsOnSide(19, 2)], [10, 9]);
  });

  test('a single rep has no other side', () => {
    assert.equal(hasOtherSide(begin(rounds([{ exerciseId: 'pistol-squat', reps: 1 }]))), false);
  });
});

describe('swapping a movement in the middle of a hold', () => {
  test('what is left is shared between the sides of the new one, or runs out as it is', () => {
    const plank = begin(rounds([{ exerciseId: 'plank-hold', durationSec: 40 }]));
    const shared = swapExercise(plank, 'plank-hold', 'side-plank', 'modified', 10_000);
    assert.equal(shared.switchAtMs, 25_000);
    assert.equal(swapExercise(plank, 'plank-hold', 'side-plank', 'modified', 35_000).switchAtMs, null);

    const side = begin(rounds([{ exerciseId: 'side-plank', durationSec: 40 }]));
    const whole = swapExercise(side, 'side-plank', 'plank-hold', 'scaled', 10_000);
    assert.equal(whole.switchAtMs, null);
    assert.equal(sideOf(whole), null);
  });

  test('in the middle of a change nobody is left waiting', () => {
    const half = advanceClock(begin(rounds([{ exerciseId: 'side-plank', durationSec: 40 }])), running(), START + 20_000, FIVE);
    const swapped = swapExercise(pauseState(half.state), 'side-plank', 'plank-hold', 'scaled', 20_000);
    assert.equal(swapped.phase, 'paused');
    assert.equal(resumeState(swapped).phase, 'active');
    const kept = swapExercise(pauseState(half.state), 'side-plank', 'crane-stance', 'modified', 20_000);
    assert.equal(kept.resumePhase, 'switch');
    assert.equal(kept.side, 2);
  });
});

describe('the words', () => {
  const texts = new Map(EXERCISE_SEEDS.map((e) => [e.id, `${e.instructions} ${e.movementSequence}`.toLowerCase()]));

  test('every one-sided movement exists, is drawn, and says so in its own instructions', () => {
    for (const id of ONE_SIDED_IDS) {
      assert.ok(MOTIONS[id], `${id} has no drawing`);
      assert.match(texts.get(id) ?? '', /half|other side|each side|swap/, `${id} never mentions its other side`);
      assert.notEqual(sideName(id, 1), sideName(id, 2));
      assert.notEqual(sideLine(id, 1), sideLine(id, 2));
      assert.ok(switchCue(id).length > 0 && switchSeconds(id) > 0);
    }
  });

  test('nothing that changes sides halfway is missing from the list', () => {
    for (const [id, text] of texts) {
      if (/halfway|half the reps|half of the/.test(text)) assert.ok(ONE_SIDED_IDS.includes(id), `${id} says it changes sides, but the timer does not know`);
    }
  });

  test('a set is described per side', () => {
    assert.equal(eachSide('front-kick', { reps: 16 }), '8 each leg');
    assert.equal(eachSide('knee-strike', { reps: 19 }), '19, half each leg');
    assert.equal(eachSide('side-plank', { durationSec: 30 }), '15 s each side');
    assert.equal(eachSide('crane-stance', { durationSec: 31 }), '31 s, half each leg');
    assert.equal(eachSide('air-squat', { reps: 16 }), null);
  });

  test('left always comes first, and the drawing is turned round when it shows the right', () => {
    assert.equal(sideName('crane-stance', 1), 'Left leg');
    assert.equal(isMirrored('crane-stance', 1), false);
    assert.equal(isMirrored('crane-stance', 2), true);
    assert.equal(isMirrored('front-kick', 1), true);
    assert.equal(isMirrored('front-kick', 2), false);
    assert.equal(isMirrored('arm-circles', 2), false);
    assert.equal(isMirrored('air-squat', 1), false);
  });
});
