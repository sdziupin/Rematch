import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY_NAMES, NEEDS, NOTE_MAX, coachNote, daysLabel, isEasingIn, mustWarmUp, needsLongerChange, parseAthlete, spreadDays, weekInWords, weekOrder, type Athlete, type Need } from './athlete';

const DAY = 86_400_000;
const athlete = (over: Partial<Athlete> = {}): Athlete => ({ v: 1, days: [1, 3, 5], areas: [], needs: [], at: 0, ...over });

test('a saved profile reads back the way it was written', () => {
  const full = athlete({ areas: ['back', 'knees'], needs: ['quiet', 'senior'], why: 'Stairs', note: 'Water first', at: 42 });
  assert.deepEqual(parseAthlete(JSON.stringify(full)), full);
});

test('anything that is not a profile counts as unanswered, and nonsense inside one is dropped', () => {
  for (const junk of [null, undefined, '', 'bad knee', '{', '[]', 'null', '{"v":2}', '{"days":[1]}']) assert.equal(parseAthlete(junk), null, String(junk));
  const odd = parseAthlete(JSON.stringify({ v: 1, days: [9, 'x'], areas: ['knees', 'elbow'], needs: 'quiet', why: '  ', note: 'x'.repeat(500), at: 'never' }))!;
  assert.deepEqual(odd.days, [0, 1, 2, 3, 4, 5, 6], 'no usable day means every day');
  assert.deepEqual(odd.areas, ['knees']);
  assert.deepEqual(odd.needs, []);
  assert.equal(odd.why, undefined);
  assert.equal(odd.note?.length, NOTE_MAX);
  assert.equal(odd.at, 0);
});

test('training days are spread out and read naturally', () => {
  for (let n = 1; n <= 7; n++) assert.equal(new Set(spreadDays(n)).size, n);
  assert.deepEqual([spreadDays(0).length, spreadDays(12).length], [1, 7]);
  // Up to three sessions there is always a day in between.
  for (const n of [2, 3]) {
    const days = spreadDays(n);
    assert.ok(days.every((d) => !days.includes((d + 1) % 7)), `${n} a week`);
  }
  assert.equal(daysLabel([0, 1, 2, 3, 4, 5, 6]), 'Every day');
  assert.equal(daysLabel([5, 4, 3, 2, 1]), 'Weekdays');
  assert.equal(daysLabel([0, 6]), 'Weekends');
  assert.equal(daysLabel([3]), 'Wednesday');
  assert.equal(daysLabel([0, 1, 3]), 'Mon, Wed, Sun', 'in the order of the calendar');
  assert.equal(daysLabel([0, 1, 3], 0), 'Sun, Mon, Wed');
  assert.deepEqual(weekOrder(1).map((d) => DAY_NAMES[d][0]).join(''), 'MTWTFSS');
  const lines = [10, 45, 90, 140, 315].map(weekInWords);
  assert.equal(new Set(lines).size, lines.length);
});

test('two gentle weeks after a long break, and only then', () => {
  const back = athlete({ needs: ['comeback'], at: 100 * DAY });
  assert.ok(isEasingIn(back, 100 * DAY));
  assert.ok(isEasingIn(back, 113 * DAY));
  assert.ok(!isEasingIn(back, 114 * DAY));
  assert.ok(!isEasingIn(athlete({ at: 100 * DAY }), 100 * DAY));
  assert.ok(!isEasingIn(null, 0));
});

test('the corner speaks up when there is something to say', () => {
  assert.equal(coachNote(null), null);
  assert.equal(coachNote(athlete()), null);
  // Whatever changes how somebody should move has a line; the two about rooms and floors do not need one.
  const silent: Need[] = ['quiet', 'floor'];
  for (const need of NEEDS) assert.equal(!!coachNote(athlete({ needs: [need] })), !silent.includes(need), need);
  // With several, the most serious one goes first.
  assert.equal(coachNote(athlete({ needs: ['comeback', 'pregnant'] })), coachNote(athlete({ needs: ['pregnant'] })));
  assert.ok(mustWarmUp(['asthma']) && !mustWarmUp(['quiet']));
  assert.ok(needsLongerChange(['floor']) && !needsLongerChange(['asthma']));
});
