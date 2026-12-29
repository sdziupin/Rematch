import test from 'node:test';
import assert from 'node:assert/strict';
import { AREAS, GOALS, NEEDS, spreadDays } from '../domain/athlete';
import { limitSwaps, limitedShare } from '../domain/body';
import { localDateKey, planDay, specialDay, themeOn, weekThemes, type DailyPrefs } from './daily';
import { WORKOUT_SEEDS } from './seed';

const PREFS: DailyPrefs = { level: 'intermediate', minutes: 15, equipment: ['bodyweight', 'mat'], neck: true };
const seeds = new Map(WORKOUT_SEEDS.map((w) => [w.id, w]));
const year = Array.from({ length: 365 }, (_, i) => new Date(2027, 0, 4 + i, 12));
/** Every way to pick training days. */
const CHOICES = Array.from({ length: 127 }, (_, i) => [0, 1, 2, 3, 4, 5, 6].filter((d) => (i + 1) & (1 << d)));

test('every choice of days gets that many themes, and nobody trains the same thing two days running', () => {
  for (const goal of GOALS) {
    for (const days of CHOICES) {
      const week = weekThemes({ days, goal });
      assert.equal(week.length, 7);
      week.forEach((theme, d) => assert.equal(theme !== null, days.includes(d), `${goal} on ${days}: day ${d}`));
      week.forEach((theme, d) => assert.ok(!theme || theme !== week[(d + 1) % 7], `${goal} on ${days}: ${week}`));
    }
  }
});

test('training every day is the same week everybody has', () => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  for (const goal of ['strength_endurance', 'fat_loss', 'general_fitness'] as const) {
    for (const date of year.slice(0, 28)) assert.deepEqual(planDay(date, { ...PREFS, week: { days: all, goal } }), planDay(date, PREFS), localDateKey(date));
  }
});

test('the goal decides what comes first', () => {
  const themes = (goal: (typeof GOALS)[number], days: number[]) => weekThemes({ days, goal }).filter(Boolean);
  assert.deepEqual(themes('strength_endurance', [1, 5]), ['strong', 'flex']);
  assert.deepEqual(new Set(themes('mobility', [2, 6])), new Set(['slow', 'tall']));
  assert.ok(themes('conditioning', [1, 3, 5]).includes('turbo'));
  assert.ok(!themes('conditioning', [1, 3, 5]).includes('slow'));
});

test('a moved theme says which day it is, and a day off expects nothing', () => {
  const prefs: DailyPrefs = { ...PREFS, week: { days: [1, 3, 6], goal: 'strength_endurance' } };
  for (const date of year) {
    const plan = planDay(date, prefs);
    const holiday = specialDay(date);
    const off = ![1, 3, 6].includes(date.getDay());
    assert.equal(!!plan.off, off);
    assert.ok(plan.options.length >= 3 && plan.options.every((id) => seeds.has(id)));
    if (holiday) {
      assert.equal(plan.theme.key, 'holiday');
      continue;
    }
    if (off) {
      assert.equal(plan.theme.key, 'off');
      assert.ok(!plan.warmupId && plan.extra!.length >= 3);
      assert.ok(plan.options.every((id) => seeds.get(id)!.kind === 'flow'), 'a day off offers a stretch');
      assert.ok(plan.extra!.every((id) => !plan.options.includes(id)));
    } else {
      assert.match(plan.theme.title, new RegExp(`${date.toLocaleDateString('en-US', { weekday: 'long' })}$`));
      assert.ok(!plan.extra);
    }
  }
});

test('a theme that comes twice a week sends two different monsters', () => {
  const prefs: DailyPrefs = { ...PREFS, week: { days: [1, 2, 3, 5, 6], goal: 'mobility' } };
  const twice = weekThemes(prefs.week!).filter((t) => t === 'slow').length;
  assert.equal(twice, 2);
  for (let w = 0; w < 50; w++) {
    const week = year.slice(w * 7, w * 7 + 7).map((d) => planDay(d, prefs)).filter((p) => !p.off && p.theme.key !== 'holiday');
    assert.equal(new Set(week.map((p) => p.workoutId)).size, week.length, `week ${w}`);
  }
});

test('with any limit, and the usual pairs, a whole year is possible and mostly fits as written', () => {
  const PAIRS = [['knees', 'quiet'], ['back', 'floor'], ['wrists', 'shoulders'], ['pregnant', 'back'], ['senior', 'knees'], ['neck', 'back'], ['pressure', 'dizzy'], ['floor', 'quiet']];
  const keys = [...AREAS.map((a) => [a]), ...NEEDS.map((n) => [n]), ...PAIRS];
  for (const k of keys) {
    const limits = { areas: AREAS.filter((a) => k.includes(a)), needs: NEEDS.filter((n) => k.includes(n)) };
    const prefs: DailyPrefs = { ...PREFS, limits, week: { days: spreadDays(4), goal: 'general_fitness' } };
    let swapped = 0;
    for (const date of year.slice(0, 182)) {
      const plan = planDay(date, prefs);
      for (const id of [plan.workoutId, plan.warmupId, plan.cooldownId]) {
        if (!id) continue;
        const { structure } = seeds.get(id)!;
        assert.ok(limitedShare(structure, limits) === 0 || Object.keys(limitSwaps(structure, limits, [])).length > 0, `${id} for ${k}`);
      }
      swapped += limitedShare(seeds.get(plan.workoutId)!.structure, limits);
    }
    assert.ok(swapped / 182 < 0.62, `${k}: ${(swapped / 182).toFixed(2)} of an average day would be swapped`);
  }
});

test('coming back after a break runs one size smaller', () => {
  const date = new Date(2027, 0, 4, 12);
  assert.equal(planDay(date, { ...PREFS, minutes: 60 }).partialKey, 'full');
  assert.equal(planDay(date, { ...PREFS, minutes: 60, easy: true }).partialKey, 'three_quarter');
});

test('a monster stands for its own theme on whatever weekday it was beaten', () => {
  assert.equal(themeOn(new Date(2027, 0, 6, 12), 'w-snooze'), 'strong');
  assert.equal(themeOn(new Date(2027, 0, 4, 12), 'w-snooze'), 'strong');
  assert.equal(themeOn(new Date(2027, 0, 4, 12), 'w-not-a-monster'), null);
});
