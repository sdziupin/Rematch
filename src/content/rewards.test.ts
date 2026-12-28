import test from 'node:test';
import assert from 'node:assert/strict';
import { CAST } from '../monsters/cast';
import { planDay, localDateKey, type DailyPrefs } from './daily';
import { CALM, PROOF, SILLY, dareById, dareFor, type DareEvidence } from './dares';
import { HATS, hatsFor } from './hats';
import { PARTIAL_FRACTIONS, WORKOUT_SEEDS, scaleStructure } from './seed';
import { FOOD, STICKERS } from './stickers';

const byId = new Map(WORKOUT_SEEDS.map((w) => [w.id, w]));
const prefs: DailyPrefs = { level: 'intermediate', minutes: 20, equipment: ['band'], neck: true };
const day = (i: number) => new Date(2026, 11, 28 + i, 12);

test('dares are short, unique, and each says one thing', () => {
  const all = [...PROOF, ...SILLY, ...CALM];
  assert.equal(new Set(all.map((d) => d.id)).size, all.length);
  assert.equal(new Set(all.map((d) => d.text)).size, all.length);
  for (const d of all) {
    assert.ok(d.text.length <= 84, `${d.id} is ${d.text.length} long`);
    assert.match(d.text, /^[A-Z].*[.?!]$/, d.id);
    assert.equal(dareById(d.id), d);
  }
  assert.ok(PROOF.every((d) => d.check) && [...SILLY, ...CALM].every((d) => !d.check));
});

test('every day of two years has a dare that fits its monster, and it does not come back within a month', () => {
  const last = new Map<string, number>();
  let silly = 0;
  for (let i = 0; i < 730; i++) {
    const plan = planDay(day(i), prefs);
    const w = byId.get(plan.workoutId)!;
    const dare = dareFor(plan.date, w);
    assert.ok(!dare.fits || dare.fits(w.structure), `${plan.date} ${w.slug}: ${dare.id}`);
    assert.equal(dareFor(plan.date, w).id, dare.id);
    if (SILLY.includes(dare)) {
      silly += 1;
      assert.ok(i - (last.get(dare.id) ?? -99) >= 14, `${dare.id} again after ${i - last.get(dare.id)!} days`);
    }
    if (i > 0) assert.notEqual(dare.id, dareFor(localDateKey(day(i - 1)), byId.get(planDay(day(i - 1), prefs).workoutId)!).id);
    last.set(dare.id, i);
  }
  assert.ok(silly > 250, 'plenty of silliness');
});

test('every dare that fits a workout has its day sooner or later', () => {
  for (const w of WORKOUT_SEEDS.filter((x) => (x.kind ?? 'benchmark') === 'benchmark')) {
    const seen = new Set(Array.from({ length: 1000 }, (_, i) => dareFor(localDateKey(day(i)), w).id));
    for (const d of [...PROOF, ...SILLY]) assert.equal(seen.has(d.id), !d.fits || d.fits(w.structure), `${w.slug} ${d.id}`);
  }
});

test('no weekday is always the serious one', () => {
  for (let weekday = 0; weekday < 6; weekday++) {
    const kinds = new Set<boolean>();
    for (let week = 0; week < 6; week++) {
      const plan = planDay(day(weekday + week * 7), prefs);
      const w = byId.get(plan.workoutId)!;
      if ((w.kind ?? 'benchmark') === 'benchmark') kinds.add(!!dareFor(plan.date, w).check);
    }
    assert.equal(kinds.size, 2, `weekday ${weekday}`);
  }
});

const evidence = (over: Partial<DareEvidence['facts']>, rest: Partial<DareEvidence> = {}): DareEvidence => ({
  facts: { rounds: [], even: true, pauses: 0, rests: 0, restsSkipped: 0, countable: 0, counted: 0, windows: 0, clean: false, ...over },
  medal: null,
  courses: false,
  ...rest,
});
const passes = (id: string, e: DareEvidence) => dareById(id)!.check!(e);

test('the app is a fair judge', () => {
  assert.equal(passes('strong-finish', evidence({ rounds: [90_000, 95_000, 89_000] })), true);
  assert.equal(passes('strong-finish', evidence({ rounds: [90_000, 95_000, 90_000] })), false);
  assert.equal(passes('second-wind', evidence({ rounds: [90_000, 80_000, 200_000, 85_000, 84_000] })), true, 'the middle round is nobody\'s half');
  assert.equal(passes('second-wind', evidence({ rounds: [90_000, 80_000, 85_000, 85_000] })), false);
  assert.equal(passes('metronome', evidence({ rounds: [90_000, 99_900, 81_000] })), true);
  assert.equal(passes('metronome', evidence({ rounds: [90_000, 101_000] })), false);
  for (const id of ['strong-finish', 'metronome', 'second-wind']) for (const rounds of [[], [90_000]]) assert.equal(passes(id, evidence({ rounds })), false, `${id} does itself with ${rounds.length} rounds`);
  assert.equal(passes('full-rest', evidence({ rests: 3 })), true);
  assert.equal(passes('full-rest', evidence({ rests: 0 })), false, 'no rest, nothing to sit out');
  assert.equal(passes('full-rest', evidence({ rests: 3, restsSkipped: 1 })), false);
  assert.equal(passes('count-them', evidence({ countable: 12, counted: 11 })), false);
  assert.equal(passes('count-them', evidence({ countable: 12, counted: 12 })), true);
  assert.equal(passes('minute-eight', evidence({ windows: 7 })), false);
  assert.equal(passes('minute-eight', evidence({ windows: 5, clean: true })), true, 'a small size has fewer minutes');
  assert.equal(passes('no-pause', evidence({ pauses: 1 })), false);
  assert.equal(passes('podium', evidence({}, { medal: 'bronze' })), true);
  assert.equal(passes('three-courses', evidence({}, { courses: true })), true);
});

test('a dare that fits the full size can be done in every size of the day', () => {
  for (const w of WORKOUT_SEEDS.filter((x) => (x.kind ?? 'benchmark') === 'benchmark')) {
    for (const d of PROOF.filter((x) => x.fits?.(w.structure))) {
      for (const p of PARTIAL_FRACTIONS) {
        const s = scaleStructure(w.structure, p.fraction);
        assert.equal(s.format, w.structure.format, `${w.slug} ${p.key} ${d.id}`);
        // Only a quarter can shrink to a single round, and Today does not offer that one.
        if (p.key !== 'quarter' && s.format !== 'amrap') assert.ok(s.rounds.length > 1 || !['strong-finish', 'metronome', 'second-wind', 'full-rest'].includes(d.id), `${w.slug} ${p.key} ${d.id}`);
        assert.ok(s.rounds.length > 0);
      }
    }
  }
});

test('hats unlock one by one, the first with the very first dare', () => {
  assert.equal(HATS[0].from, 1);
  for (let i = 1; i < HATS.length; i++) assert.ok(HATS[i].from > HATS[i - 1].from && HATS[i].from - HATS[i - 1].from >= HATS[i - 1].from - (HATS[i - 2]?.from ?? 0), HATS[i].id);
  assert.deepEqual([hatsFor(0).unlocked.length, hatsFor(0).toNext], [0, 1]);
  assert.equal(hatsFor(4).unlocked.length, 2);
  assert.equal(hatsFor(4).next?.id, 'cone');
  assert.equal(hatsFor(999).next, null);
  assert.equal(HATS[HATS.length - 1].id, 'hair', 'worth the wait');
});

test('stickers are drawable, unique, and say how to get them', () => {
  assert.equal(new Set(STICKERS.map((s) => s.id)).size, STICKERS.length);
  assert.equal(new Set(STICKERS.map((s) => s.name)).size, STICKERS.length);
  assert.equal(new Set(STICKERS.map((s) => s.slug)).size, STICKERS.length, 'every sticker has its own monster');
  for (const s of STICKERS) {
    assert.ok(CAST[s.slug], `${s.id}: nobody drew ${s.slug}`);
    assert.ok(s.name.length <= 20 && s.how.length <= 72, s.id);
    assert.match(s.how, /^[A-Z].*\.$/, s.id);
  }
  for (const f of FOOD) assert.ok(byId.has(`w-${f}`), f);
});
