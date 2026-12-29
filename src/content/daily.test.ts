import test from 'node:test';
import assert from 'node:assert/strict';
import { isNeckFriendly } from '../domain/neck';
import { dailySize, helpersFor, localDateKey, nextStage, planDay, sessionStages, weekDates, type DailyPrefs } from './daily';
import { WORKOUT_SEEDS } from './seed';
import type { EquipmentId } from './types';

const workouts = new Map(WORKOUT_SEEDS.map((w) => [w.id, w]));
const day = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);
const plus = (from: Date, days: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + days, 12);
const EVERYTHING: EquipmentId[] = ['bodyweight', 'mat', 'band', 'dumbbells', 'kettlebell', 'pull-up-bar', 'bench', 'jump-rope'];
const ME: DailyPrefs = { level: 'intermediate', minutes: 15, equipment: ['bodyweight', 'mat', 'band'], neck: true };
const ATHLETES: [string, DailyPrefs][] = [
  ['a band and a neck to look after', ME],
  ['a beginner with nothing', { level: 'beginner', minutes: 10, equipment: ['bodyweight'], neck: true }],
  ['an elite athlete with nothing', { level: 'elite', minutes: 30, equipment: ['bodyweight'], neck: false }],
  ['a full garage', { level: 'advanced', minutes: 20, equipment: EVERYTHING, neck: false }],
  ['a sore one', { ...ME, painAt: 0 }],
];
/** The plan of one athlete's day. The sore one got hurt again that very morning. */
const planOf = (date: Date, prefs: DailyPrefs) => planDay(date, prefs.painAt == null ? prefs : { ...prefs, painAt: date.getTime() });

test('there is something to do every single day for two years, whoever you are', () => {
  for (const [who, prefs] of ATHLETES) {
    for (let i = 0; i < 730; i++) {
      const date = plus(day(2026, 12, 20), i);
      const plan = planOf(date, prefs);
      const where = `${who} on ${plan.date}`;
      const w = workouts.get(plan.workoutId);
      assert.ok(w, where);
      assert.ok(['benchmark', 'flow'].includes(w.kind ?? 'benchmark'), `${where}: ${w.slug} is a ${w.kind}`);
      assert.equal(plan.options[0], plan.workoutId, where);
      assert.equal(new Set(plan.options).size, plan.options.length, `${where}: options repeat`);
      assert.ok(plan.theme.title && plan.theme.line, where);
      for (const id of [...plan.options, plan.warmupId, plan.cooldownId]) {
        if (!id) continue;
        const o = workouts.get(id)!;
        for (const eq of o.equipment) assert.ok(eq === 'bodyweight' || eq === 'mat' || prefs.equipment.includes(eq), `${where}: ${o.slug} needs ${eq}`);
        if (prefs.neck) assert.ok(isNeckFriendly(o.structure), `${where}: ${o.slug} loads the neck`);
      }
      if (plan.warmupId) assert.equal(workouts.get(plan.warmupId)?.kind, 'warmup', where);
      if (plan.cooldownId) assert.equal(workouts.get(plan.cooldownId)?.kind, 'cooldown', where);
      if ((w.kind ?? 'benchmark') === 'benchmark') assert.ok(plan.warmupId && plan.cooldownId, `${where}: no warm-up or cool-down`);
    }
  }
});

test('a week never repeats a monster, and each one is back for a rematch within seven weeks', () => {
  const plans = Array.from({ length: 200 }, (_, i) => planDay(plus(day(2027, 1, 4), i), ME));
  const picks = plans.map((p) => p.workoutId);
  picks.forEach((id, i) => assert.ok(!picks.slice(i + 1, i + 7).includes(id), `${id} twice in a week`));
  for (let i = 0; i < 150; i++) {
    // A holiday takes somebody's turn, who then waits for the next round.
    const turns = [0, 7, 14, 21, 28, 35, 42, 49].map((d) => i + d);
    if (turns.some((t) => plans[t].theme.key === 'holiday')) continue;
    const back = plans.findIndex((p, j) => j > i && p.theme.key !== 'holiday' && p.workoutId === picks[i]) - i;
    assert.ok(back >= 28 && back <= 49, `${picks[i]} is back after ${back} days`);
  }
  // Someone with a band meets a good number of them, not the same five forever.
  assert.ok(new Set(picks).size >= 40);
});

test('the day belongs to the local calendar, from midnight to midnight', () => {
  const at = (h: number, m: number) => planDay(new Date(2027, 2, 28, h, m), ME).workoutId;
  assert.equal(at(0, 0), at(23, 59));
  assert.equal(localDateKey(new Date(2027, 0, 5)), '2027-01-05');
  assert.equal(planDay(day(2027, 1, 4), ME).theme.title, 'Strong Monday');
  assert.equal(planDay(day(2027, 1, 9), ME).theme.title, 'Boss Saturday');
  assert.deepEqual(weekDates(day(2027, 1, 3), 1).map(localDateKey), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(localDateKey(weekDates(day(2027, 1, 3), 0)[0]), '2027-01-03');
});

test('holidays bring their own monster, and pain always wins over a party', () => {
  const pick = (d: Date, prefs = ME) => planDay(d, prefs).workoutId;
  assert.equal(pick(day(2026, 12, 31)), 'w-midnight');
  assert.equal(pick(day(2027, 1, 1)), 'w-hatchling');
  assert.equal(pick(day(2027, 2, 14)), 'w-cupid');
  assert.equal(pick(day(2027, 4, 1)), 'w-joker');
  assert.equal(pick(day(2027, 10, 31)), 'w-pumpkin');
  assert.equal(pick(day(2027, 12, 24)), 'w-gingerbread');
  assert.equal(workouts.get(pick(day(2026, 12, 31), { ...ME, painAt: day(2026, 12, 30).getTime() }))?.kind, 'flow');
  assert.ok(planDay(day(2027, 2, 14), ME).warmupId, 'a holiday on a Sunday still warms up');
});

test('something that hurt keeps three days soft, and no more than that', () => {
  const kind = (d: Date) => workouts.get(planDay(d, { ...ME, painAt: day(2027, 1, 11, 21).getTime() }).workoutId)?.kind ?? 'benchmark';
  // Reported on a Monday evening: the day itself and the next three, from the morning on.
  for (const d of [11, 12, 13, 14]) assert.deepEqual([kind(day(2027, 1, d, 0)), kind(day(2027, 1, d, 23))], ['flow', 'flow'], `January ${d}`);
  for (const d of [8, 9, 15, 16]) assert.equal(kind(day(2027, 1, d)), 'benchmark', `January ${d}`);
});

test('the size follows the time you have, your level and how the last ones felt', () => {
  assert.equal(dailySize('w-snooze', ME), 'full');
  assert.equal(dailySize('w-mammoth', ME), 'three_quarter');
  assert.equal(dailySize('w-mammoth', { ...ME, minutes: 20 }), 'full');
  assert.equal(dailySize('w-mammoth', { ...ME, push: 1 }), 'full');
  assert.equal(dailySize('w-snooze', { ...ME, push: -1 }), 'three_quarter');
  assert.equal(dailySize('w-hydra', ME), 'three_quarter', 'above the athlete’s level');
  assert.equal(dailySize('w-snooze', { ...ME, level: 'beginner', minutes: 10 }), 'half');
  assert.equal(dailySize('w-sloth', { ...ME, minutes: 5 }), 'full', 'flows are not cut');
});

test('no band? The day still has a theme', () => {
  const wednesday = planDay(day(2027, 1, 6), { ...ME, equipment: ['bodyweight'] });
  assert.equal(wednesday.theme.key, 'tall');
  assert.ok(wednesday.options.length >= 2);
});

test('the ones on their feet come to beginners and to anybody with something to go easy on', () => {
  const STANDING = new Set(WORKOUT_SEEDS.filter((w) => w.collection === 'standing').map((w) => w.id));
  const year = (prefs: DailyPrefs) => Array.from({ length: 365 }, (_, i) => planDay(plus(day(2027, 1, 4), i), prefs)).filter((p) => p.theme.key !== 'holiday');
  const met = (prefs: DailyPrefs) => new Set(year(prefs).map((p) => p.workoutId).filter((id) => STANDING.has(id)));
  const bare: DailyPrefs = { level: 'intermediate', minutes: 15, equipment: ['bodyweight', 'mat'], neck: false };
  assert.equal(met(bare).size, 0, 'nobody else has to push a wall');
  assert.equal(met({ ...bare, level: 'beginner' }).size, 7, 'one for every theme');
  const knees = { ...bare, limits: { areas: ['knees' as const], needs: ['floor' as const] } };
  assert.equal(met(knees).size, 7);
  // They bring their own warm-up and cool-down when the day's own would have to be taken apart.
  for (const p of year(knees)) {
    if (p.theme.key === 'slow') continue;
    assert.equal(p.warmupId, 'w-radiator', p.date);
    assert.ok(['w-slippers', 'w-swivel'].includes(p.cooldownId!), `${p.date}: ${p.cooldownId}`);
  }
  assert.deepEqual(helpersFor('w-fridge'), { warmupId: 'w-radiator', cooldownId: 'w-slippers' });
  assert.equal(helpersFor('w-couch', knees.limits)?.warmupId, 'w-radiator');
  assert.equal(helpersFor('w-couch')?.cooldownId, 'w-bathtub');
});

test('a session runs warm-up, workout, cool-down', () => {
  const plan = { workoutId: 'w-mast', warmupId: 'w-plumb', cooldownId: 'w-swivel' };
  const next = (...done: string[]) => nextStage(sessionStages(plan, new Set(done)))?.workoutId ?? null;
  assert.equal(next(), 'w-plumb');
  assert.equal(next('w-plumb'), 'w-mast');
  assert.equal(next('w-plumb', 'w-mast'), 'w-swivel');
  assert.equal(next('w-mast'), 'w-swivel', 'a skipped warm-up stays skipped');
  assert.equal(next('w-plumb', 'w-mast', 'w-swivel'), null);
  assert.equal(next('w-swivel'), 'w-plumb', 'stretching first does not end the day');
  assert.equal(next('w-plumb', 'w-swivel'), 'w-mast');
  assert.equal(next('w-tempest'), 'w-plumb', 'other workouts do not move the session');
  assert.equal(nextStage(sessionStages({ workoutId: 'w-sloth' }, new Set(['w-sloth']))), null);
});

test('every workout knows a warm-up and a cool-down that need no extra equipment', () => {
  for (const w of WORKOUT_SEEDS) {
    const helpers = helpersFor(w.id);
    if ((w.kind ?? 'benchmark') !== 'benchmark') {
      assert.equal(helpers, null, w.id);
      continue;
    }
    for (const [id, kind] of [[helpers!.warmupId, 'warmup'], [helpers!.cooldownId, 'cooldown']]) {
      const helper = WORKOUT_SEEDS.find((x) => x.id === id);
      assert.equal(helper?.kind, kind, `${w.id}: ${id}`);
      for (const e of helper!.equipment) assert.ok(e === 'bodyweight' || e === 'mat' || w.equipment.includes(e), `${w.id}: ${id} needs ${e}`);
    }
  }
  assert.deepEqual(helpersFor('custom-123'), { warmupId: 'w-toaster', cooldownId: 'w-bathtub' });
});
