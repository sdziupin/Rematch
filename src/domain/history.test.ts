import test from 'node:test';
import assert from 'node:assert/strict';
import { byMonth, dayInMonth, filterHistory } from './history';
import { dayLabel, formatDuration, formatGap, searchable, weekLabel } from './utils';

const entry = (at: Date, kind = 'benchmark', isPb = false) => ({ result: { createdAt: at.getTime(), completionMs: 10 * 60_000 }, workout: { kind }, isPb });
const jan1 = new Date(2027, 0, 1, 0, 5);
const dec31 = new Date(2026, 11, 31, 23, 50);

test('a month holds its own days, also around midnight on the last one', () => {
  const months = byMonth([entry(jan1), entry(dec31), entry(new Date(2026, 11, 1)), entry(new Date(2025, 11, 24))]);
  assert.deepEqual(months.map((m) => [m.title, m.line]), [
    ['January 2027', '1 session · 10 min'],
    ['December 2026', '2 sessions · 20 min'],
    ['December 2025', '1 session · 10 min'],
  ]);
  assert.deepEqual(byMonth([]), []);
});

test('the filters keep helpers and monsters apart', () => {
  const all = [entry(jan1, 'warmup', true), entry(jan1, 'benchmark', true), entry(jan1, 'flow'), entry(jan1, 'cooldown'), { ...entry(jan1), workout: null }];
  assert.equal(filterHistory(all, 'all').length, 5);
  assert.deepEqual(filterHistory(all, 'monsters').map((e) => e.workout?.kind), ['benchmark', 'flow', undefined]);
  assert.deepEqual(filterHistory(all, 'helpers').map((e) => e.workout?.kind), ['warmup', 'cooldown']);
  assert.deepEqual(filterHistory(all, 'bests').map((e) => e.workout?.kind), ['benchmark'], 'nobody races a warm-up');
});

test('the gap between two times on the screen adds up', () => {
  // 8:31 against 10:34, with parts of a second behind both.
  assert.deepEqual([511_900, 634_100].map(formatDuration), ['8:31', '10:34']);
  assert.equal(formatGap(511_900, 634_100), '−2:03');
  assert.equal(formatGap(634_100, 511_900), '+2:03');
  assert.equal(formatGap(45_000, 60_900), '−15 sec');
  // Close races are told in tenths.
  assert.equal(formatGap(511_900, 513_300), '−1.4 sec');
  assert.equal(formatGap(600_000, 590_050), '+9.9 sec');
});

test('search finds both kinds of apostrophe', () => {
  const names = ['World’s Greatest Stretch'];
  assert.deepEqual(names.filter((n) => searchable(n).includes(searchable("world's"))), ['World’s Greatest Stretch']);
  assert.deepEqual(names.filter((n) => searchable(n).includes(searchable('world’s'))), ['World’s Greatest Stretch']);
  assert.equal(searchable('DON’T “STOP”'), 'don\'t "stop"');
});

test('days and weeks are named in one language', () => {
  assert.equal(dayLabel(dec31.getTime()), 'Thu, Dec 31');
  assert.equal(weekLabel(new Date(2026, 11, 28).getTime()), 'Dec 28 – Jan 3');
  assert.equal(weekLabel(new Date(2026, 11, 7).getTime()), 'Dec 7 – 13');
  const now = new Date(2027, 0, 1, 9).getTime();
  assert.deepEqual([jan1, dec31, new Date(2026, 11, 29)].map((d) => dayInMonth(d.getTime(), now)), ['Today', 'Yesterday', 'Tue, Dec 29']);
});
