import test from 'node:test';
import assert from 'node:assert/strict';
import type { HealthDay, HealthWorkoutSample } from '../../modules/rematch-health';
import { dayAt, formatCount, formatSleep, freshReading, hasHealthData, lastSevenDays, otherWorkouts, shortDay, updatedLabel, weekLine, weekTotals, workoutLine, WORKOUT_KIND_LABELS } from './healthView';

/** A Wednesday afternoon. */
const NOW = new Date(2027, 0, 6, 15, 30).getTime();
const at = (day: number, hour = 0) => new Date(2027, 0, day, hour).getTime();
const day = (date: number, over: Partial<HealthDay> = {}): HealthDay => ({ start: at(date), steps: null, activeKcal: null, exerciseMin: null, ...over });
const workout = (start: number, over: Partial<HealthWorkoutSample> = {}): HealthWorkoutSample => ({
  id: String(start), start, end: start + 1_800_000, activeMs: 1_800_000, kind: 'run', energyKcal: 300, distanceM: null, source: 'Watch', own: false, ...over,
});
const MIN = 60_000;

test('today is the entry that starts at this local midnight', () => {
  const days = [day(5, { steps: 1 }), day(6, { steps: 2 })];
  assert.equal(dayAt(days, NOW)?.steps, 2);
  assert.equal(dayAt(days, at(6))?.steps, 2);
  assert.equal(dayAt(days, at(7)), null, 'a snapshot from yesterday has no today');
});

test('the strip always has seven days, today last, with gaps left empty', () => {
  const { metric, bars } = lastSevenDays([day(1, { activeKcal: 200, steps: 9 }), day(6, { activeKcal: 0 })], NOW);
  assert.equal(metric, 'activeKcal');
  assert.deepEqual(bars.map((b) => new Date(b.start).getDate()), [31, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(bars.map((b) => b.value), [null, 200, null, null, null, null, 0]);
  assert.deepEqual(bars.map((b) => b.isToday), [false, false, false, false, false, false, true]);
});

test('without any energy this week the strip shows steps', () => {
  const { metric, bars } = lastSevenDays([day(5, { steps: 4000, activeKcal: 0 }), day(6, { steps: 8412 })], NOW);
  assert.equal(metric, 'steps');
  assert.deepEqual(bars.slice(5).map((b) => b.value), [4000, 8412]);
});

test('the week adds up every source and follows the first day of the week', () => {
  const list = [workout(at(6, 9), { own: true }), workout(at(4, 7), { energyKcal: null }), workout(at(3, 7)), workout(at(2, 7))];
  assert.deepEqual(weekTotals(list, NOW, 1), { count: 2, activeMs: 60 * MIN, kcal: 300 });
  assert.deepEqual(weekTotals(list, NOW, 0), { count: 3, activeMs: 90 * MIN, kcal: 600 });
  assert.deepEqual(weekTotals([], NOW), { count: 0, activeMs: 0, kcal: 0 });
});

test('a workout recorded twice counts once, as REMATCH saved it', () => {
  const own = workout(at(6, 9), { own: true, energyKcal: 200 });
  const watch = workout(at(6, 9) - 2 * MIN, { end: at(6, 9) + 33 * MIN, activeMs: 35 * MIN, energyKcal: 320 });
  const once = { count: 1, activeMs: 30 * MIN, kcal: 200 };
  assert.deepEqual(weekTotals([own, watch], NOW), once);
  assert.deepEqual(weekTotals([watch, own], NOW), once, 'whichever comes first');
  assert.deepEqual(weekTotals([watch, { ...watch, id: 'copy', source: 'Strava' }], NOW), { count: 1, activeMs: 35 * MIN, kcal: 320 }, 'two other apps');
});

test('different workouts on one day all count', () => {
  const morning = workout(at(6, 9), { own: true });
  const twice = { count: 2, activeMs: 60 * MIN, kcal: 600 };
  assert.deepEqual(weekTotals([workout(at(6, 12)), morning], NOW), twice);
  assert.deepEqual(weekTotals([workout(morning.end), morning], NOW), twice, 'back to back');
  assert.deepEqual(weekTotals([workout(morning.start + 15 * MIN), morning], NOW), twice, 'half is not most of it');
  assert.equal(weekTotals([workout(morning.start + 14 * MIN), morning], NOW).count, 1);
});

test('a warm-up and a workout inside one watch recording stay two', () => {
  const warmup = workout(at(6, 9), { own: true, end: at(6, 9) + 5 * MIN, activeMs: 5 * MIN, energyKcal: 20 });
  const main = workout(at(6, 9) + 6 * MIN, { own: true });
  const watch = workout(at(6, 9), { end: at(6, 9) + 40 * MIN, activeMs: 40 * MIN });
  assert.deepEqual(weekTotals([main, warmup, watch], NOW), { count: 2, activeMs: 35 * MIN, kcal: 320 });
});

test('workouts from other apps come newest first and leave the input alone', () => {
  const list = [workout(1), workout(3, { own: true }), workout(2)];
  assert.deepEqual(otherWorkouts(list).map((w) => w.start), [2, 1]);
  assert.deepEqual(list.map((w) => w.start), [1, 3, 2]);
});

test('an old or undated reading counts as missing', () => {
  const days = (n: number) => NOW - n * 86_400_000;
  assert.equal(freshReading(52, days(14), NOW, 14), 52);
  assert.equal(freshReading(52, days(14) - 1, NOW, 14), null);
  assert.equal(freshReading(52, null, NOW, 14), null);
  assert.equal(freshReading(null, NOW, NOW, 14), null);
});

test('a snapshot full of nulls holds nothing', () => {
  const vitals = { bodyMassKg: null, bodyMassAt: null, restingBpm: null, restingBpmAt: null, sleepMin: null, sleepEndedAt: null };
  assert.equal(hasHealthData(null), false);
  assert.equal(hasHealthData({ days: [day(5), day(6)], vitals, workouts: [] }), false);
  assert.equal(hasHealthData({ days: [], vitals: null, workouts: [] }), false);
  assert.equal(hasHealthData({ days: [day(6, { steps: 3 })], vitals, workouts: [] }), true);
  assert.equal(hasHealthData({ days: [], vitals: { ...vitals, sleepMin: 400 }, workouts: [] }), true);
  assert.equal(hasHealthData({ days: [], vitals: null, workouts: [workout(1)] }), true);
});

test('numbers read the same on every phone', () => {
  assert.deepEqual([0, 999, 1000, 8412.4, 1234567].map(formatCount), ['0', '999', '1,000', '8,412', '1,234,567']);
  assert.equal(formatSleep(440), '7 h 20 min');
  assert.equal(formatSleep(45), '45 min');
});

test('workouts and weeks in one line', () => {
  assert.equal(workoutLine(workout(1, { activeMs: 42 * MIN, energyKcal: 410 })), 'Run · 42 min · 410 kcal');
  assert.equal(workoutLine(workout(1, { kind: 'other', energyKcal: null })), 'Workout · 30 min');
  assert.equal(WORKOUT_KIND_LABELS.hiit, 'HIIT');
  assert.equal(weekLine({ count: 4, activeMs: 130 * MIN, kcal: 1240 }), '4 workouts · 2 h 10 min · 1,240 kcal');
  assert.equal(weekLine({ count: 1, activeMs: 20 * MIN, kcal: 0 }), '1 workout · 20 min');
  assert.equal(weekLine({ count: 0, activeMs: 0, kcal: 0 }), 'no workouts yet');
});

test('a workout is named by its weekday until that could mean two days', () => {
  assert.equal(shortDay(at(6, 8), NOW), 'Today');
  assert.equal(shortDay(at(5, 8), NOW), 'Tue');
  assert.equal(shortDay(new Date(2026, 11, 31, 8).getTime(), NOW), 'Thu');
  assert.notEqual(shortDay(new Date(2026, 11, 30, 8).getTime(), NOW), 'Wed');
});

test('the age of a snapshot', () => {
  assert.equal(updatedLabel(NOW + 5_000, NOW), 'updated just now');
  assert.equal(updatedLabel(NOW - 5 * MIN, NOW), 'updated 5 min ago');
  assert.equal(updatedLabel(NOW - 150 * MIN, NOW), 'updated 2 h ago');
  assert.equal(updatedLabel(at(5, 9), NOW), 'updated yesterday');
});
