import test from 'node:test';
import assert from 'node:assert/strict';
import { monthOf, neighbour, periodOf, pileIn, pileRows, recapInSeason, recapOf, seasonRecap, yearOf } from './recap';

const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h).getTime();
let n = 0;
function entry(name: string, createdAt: number, more: { kind?: string; ms?: number; reps?: number; left?: boolean; capped?: boolean; scaling?: string } = {}) {
  const { kind = 'benchmark', ms = 600_000, reps, left = false, capped = false, scaling = 'rx' } = more;
  n += 1;
  return {
    result: {
      id: `r${n}`, createdAt, completionMs: ms, totalReps: 50, scoreType: reps === undefined ? 'time' : 'reps', scoreReps: reps ?? null,
      isComplete: !left, isAbandoned: left, timeCapped: capped, workoutId: `w-${name}`, workoutVersionId: 'v1', workoutVariantId: 'full', scalingCategory: scaling,
    },
    workout: { name: name.toUpperCase(), kind, identityColor: '#123456' },
  };
}

test('periods have a name, an end and neighbours', () => {
  assert.equal(monthOf(at(2026, 12, 31, 23)).key, '2026-12');
  assert.equal(neighbour(periodOf('2026-12')!, 1).title, 'January 2027');
  assert.equal(neighbour(periodOf('2026-01')!, -1).key, '2025-12');
  assert.equal(neighbour(yearOf(at(2026, 5, 1)), -1).title, '2025');
  assert.equal(periodOf('2026')!.to, periodOf('2027')!.from);
  for (const nonsense of [undefined, '', '2026-13', '2026-00', '26', 'may']) assert.equal(periodOf(nonsense), null);
});

test('the year comes up around New Year, a month right after it ended', () => {
  assert.equal(recapInSeason(at(2026, 12, 25)), null);
  assert.equal(recapInSeason(at(2026, 12, 31, 23))!.key, '2026');
  assert.equal(recapInSeason(at(2027, 1, 2))!.key, '2026');
  assert.equal(recapInSeason(at(2027, 1, 8)), null);
  assert.equal(recapInSeason(at(2027, 3, 3))!.key, '2027-02');
  assert.equal(recapInSeason(at(2027, 3, 4)), null);
});

test('a year in which nobody fell is not brought up again', () => {
  const thisYear = [entry('fridge', at(2027, 1, 3)), entry('ufo', at(2026, 12, 20), { left: true })];
  assert.equal(seasonRecap(thisYear, at(2027, 1, 5)), null);
  const both = [...thisYear, entry('yeti', at(2026, 12, 21))];
  assert.equal(seasonRecap(both, at(2027, 1, 5))!.period.key, '2026');
  assert.deepEqual(seasonRecap(both, at(2027, 1, 5))!.recap.downed.map((d) => d.workoutId), ['w-yeti']);
  assert.equal(seasonRecap(both, at(2027, 1, 9)), null);
});

test('a month counts its own sessions and knows what is new in it', () => {
  const all = [
    entry('fridge', at(2026, 11, 3)),
    entry('fridge', at(2026, 12, 2), { ms: 540_000 }),
    entry('fridge', at(2026, 12, 20), { ms: 480_000 }),
    entry('ufo', at(2026, 12, 20, 10), { ms: 900_000 }),
    entry('plumb', at(2026, 12, 20, 8), { kind: 'warmup', ms: 240_000 }),
    entry('yeti', at(2026, 12, 21), { left: true, ms: 200_000 }),
    entry('yeti', at(2026, 12, 21, 10), { left: true, ms: 20_000 }),
    entry('ufo', at(2027, 1, 1, 0), { ms: 1000 }),
  ];
  const r = recapOf([...all].reverse(), periodOf('2026-12')!);
  assert.equal(r.sessions, 5, 'given up within a minute is not a session');
  assert.equal(r.days, 3);
  assert.equal(r.reps, 250);
  assert.equal(r.activeMs, 540_000 + 480_000 + 900_000 + 240_000 + 200_000);
  assert.deepEqual(r.downed.map((d) => [d.name, d.wins]), [['UFO', 1], ['FRIDGE', 2]], 'the latest win first, no helpers, nobody who is still standing');
  assert.equal(r.fresh, 1, 'the fridge was beaten in November already');
  assert.equal(r.records, 2);
  assert.deepEqual([r.favourite?.name, r.favourite?.times], ['FRIDGE', 2]);
  assert.deepEqual([r.leap?.name, r.leap?.ms], ['FRIDGE', 120_000], 'from the best of November');
  assert.deepEqual(r.busiest, { day: at(2026, 12, 20, 0), activeMs: 1_620_000 });
});

test('reps and seconds are both steps forward, the bigger one wins', () => {
  const time = [entry('ufo', at(2026, 12, 1), { ms: 600_000 }), entry('ufo', at(2026, 12, 2), { ms: 570_000 })];
  const reps = [entry('fuse', at(2026, 12, 3), { reps: 100 }), entry('fuse', at(2026, 12, 4), { reps: 130 })];
  assert.deepEqual(recapOf([...time, ...reps], periodOf('2026')!).leap, { workoutId: 'w-fuse', name: 'FUSE', color: '#123456', ms: 0, reps: 30 });
  // Another size of the same workout is another race.
  assert.equal(recapOf([time[0], entry('ufo', at(2026, 12, 5), { ms: 300_000, scaling: 'scaled' })], periodOf('2026')!).leap, null);
});

test('nothing at all is a recap too', () => {
  const r = recapOf([], periodOf('2026')!);
  assert.deepEqual([r.sessions, r.downed, r.favourite, r.leap, r.busiest], [0, [], null, null, null]);
});

test('a pile gets narrower towards the top and holds everybody', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 7, 10, 11].map(pileRows), [[], [1], [2], [2, 1], [3, 1], [4, 3], [4, 3, 2, 1], [5, 4, 2]]);
  for (let i = 1; i <= 60; i++) {
    const rows = pileRows(i);
    assert.equal(rows.reduce((a, b) => a + b, 0), i);
    assert.ok(rows.every((r, k) => k === 0 || r < rows[k - 1]));
  }
});

test('a pile of any size stays in its room', () => {
  const room = { left: 12, right: 348, floor: 406, tall: 168 };
  assert.deepEqual(pileIn(0, room), { size: 0, places: [], top: 406 });
  for (let i = 1; i <= 55; i++) {
    const { size, places, top } = pileIn(i, room);
    assert.equal(places.length, i);
    assert.ok(size >= 40, `${i} monsters are ${size} wide`);
    assert.ok(places.every((p) => p.x - size / 2 >= room.left && p.x + size / 2 <= room.right), `${i} monsters stick out at the side`);
    assert.ok(top >= room.floor - room.tall && top < room.floor);
    assert.ok(places.every((p, k) => k === 0 || p.y >= places[k - 1].y - size * 0.06), 'whoever lies higher is drawn first');
  }
});
