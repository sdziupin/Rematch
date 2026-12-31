import test from 'node:test';
import assert from 'node:assert/strict';
import { desc, eq } from 'drizzle-orm';
import { dailySize, planDay } from '../content/daily';
import { configureDatabase, getDb } from '../db/client';
import { syncContent } from '../db/contentSync';
import { openNodeDriver } from '../db/nodeDriver';
import { getMetaValue, getProfile, loadWorkoutPlan, setMetaValue, updateProfile } from '../db/repository';
import * as schema from '../db/schema';
import type { PartialKey } from '../domain/types';
import { completeStep, startWorkout, tick } from '../engine/workoutEngine';
import { useSettings } from '../store/settingsStore';
import { addBand, dailyPrefs, getDaily, getNextUp, getWeek, isExtra, prefsAhead, setDailySize, setExtra, swapDaily } from './dailyService';

const getTomorrow = async (at: Date) => (await getNextUp(at)).plan;
import { createBackup, restoreBackup } from './backupService';
import { createSession, deleteSession, finishSession, getBeaten, getLastSize, saveFeedback } from './sessionService';
import { getBenchmarkProgress, getRecentPbs, getTrainingStats } from './statsService';
import { saveAnswers } from './athleteService';
import { WORKOUT_SEEDS } from '../content/seed';
import Module from 'node:module';

// Reminders, the widget and Health sit on native modules. These stand in for them.
const phone = {
  reminders: new Map<string, string>(),
  heart: { avgBpm: 92, maxBpm: 95, minBpm: 88 },
  duringHeartRead: () => {},
  /** What is in the health store: record id to session. */
  workouts: new Map<string, string>(),
  duringSave: async () => {},
  locked: false,
  /** The health store itself is being updated. */
  away: false,
};
const native: Record<string, unknown> = {
  'react-native': {
    Platform: { OS: 'ios', select: (o: Record<string, unknown>) => o.ios ?? o.default },
    Appearance: { getColorScheme: () => 'dark', addChangeListener: () => undefined },
    StyleSheet: { create: (s: unknown) => s },
    Linking: {},
    useColorScheme: () => 'dark',
  },
  expo: {
    requireOptionalNativeModule: () => ({
      isAvailable: () => !phone.away,
      getAvailability: () => (phone.away ? 'needsUpdate' : 'available'),
      getAuthorizationStatus: async () => 'authorized',
      getHeartRate: async () => (phone.duringHeartRead(), phone.heart),
      getBodyMassKg: async () => 75,
      saveWorkout: async (draft: { externalId: string }) => {
        await phone.duringSave();
        const id = `hk-${phone.workouts.size + 1}`;
        phone.workouts.set(id, draft.externalId);
        return id;
      },
      deleteWorkout: async (id: string) => {
        if (phone.locked) throw new Error('Protected health data is inaccessible');
        return phone.workouts.delete(id);
      },
    }),
  },
  'expo-notifications': {
    getPermissionsAsync: async () => ({ granted: true }),
    cancelScheduledNotificationAsync: async (id: string) => void phone.reminders.delete(id),
    scheduleNotificationAsync: async (n: { identifier: string; content: { body: string } }) => void phone.reminders.set(n.identifier, n.content.body),
    SchedulableTriggerInputTypes: { DATE: 'date' },
  },
};
const loader = Module as unknown as { _load: (id: string, ...rest: unknown[]) => unknown };
const realLoad = loader._load;
loader._load = (id, ...rest) => native[id] ?? realLoad.call(Module, id, ...rest);

async function freshDb() {
  await configureDatabase(openNodeDriver(':memory:'));
  await syncContent();
  useSettings.getState().update({ neckFriendly: true, weekStartsOn: 1 });
}

/** Finishes a workout and moves its result to `at`. */
async function train(workoutId: string, at: Date, partialKey: PartialKey = 'full', intensity?: string) {
  const plan = (await loadWorkoutPlan(workoutId, partialKey))!;
  const { sessionId, state } = await createSession({
    workoutId, workoutVersionId: plan.version.id, workoutVariantId: plan.variant.id, scalingCategory: 'rx', structure: plan.structure, partialKey,
  });
  let s = startWorkout(state, 0).state;
  let t = 0;
  while (s.phase !== 'completed') {
    t += 30_000;
    s = s.phase === 'rest' ? tick(s, t).state : completeStep(tick(s, t).state, t).state;
  }
  const outcome = await finishSession(sessionId, s, t);
  await getDb().update(schema.workoutResults).set({ createdAt: at.getTime() }).where(eq(schema.workoutResults.sessionId, sessionId));
  if (intensity) {
    await saveFeedback(sessionId, intensity);
    await getDb().update(schema.postWorkoutFeedback).set({ createdAt: at.getTime() }).where(eq(schema.postWorkoutFeedback.sessionId, sessionId));
  }
  return outcome;
}

const now = new Date();
const daysAgo = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n, 9);

test('saying the neck is fine never sends home who was already picked, on any weekday', async () => {
  await freshDb();
  // The neck-friendly cast and the wider one share nobody on some weekdays, so asking about "today" only fails on those.
  for (let i = 0; i < 7; i++) {
    const at = new Date(2026, 11, 28 + i, 9);
    const first = await getDaily(at);
    useSettings.getState().update({ neckFriendly: false });
    assert.equal((await getDaily(at)).plan.workoutId, first.plan.workoutId, at.toDateString());

    // The other way round is about safety: a pick that loads the neck goes home at once.
    const later = new Date(2027, 0, 4 + i, 9);
    const wide = await getDaily(later);
    useSettings.getState().update({ neckFriendly: true });
    const careful = await getDaily(later);
    const friendly = planDay(later, careful.prefs);
    assert.equal(careful.plan.workoutId, friendly.options.includes(wide.plan.workoutId) ? wide.plan.workoutId : friendly.workoutId, later.toDateString());
  }
});

test('a pick made after the neck was declared fine follows the plan like any other', async () => {
  await freshDb();
  useSettings.getState().update({ neckFriendly: false });
  for (let i = 0; i < 14; i++) {
    const at = new Date(2026, 11, 28 + i, 9);
    await updateProfile({ level: 'intermediate' });
    const first = await getDaily(at);
    await updateProfile({ level: 'beginner' });
    const after = await getDaily(at);
    const fresh = planDay(at, after.prefs);
    assert.equal(after.plan.workoutId, fresh.options.includes(first.plan.workoutId) ? first.plan.workoutId : fresh.workoutId, at.toDateString());
  }
  useSettings.getState().update({ neckFriendly: true });
});

test('a fight asked for on a day off stays a fight when the neck is declared fine', async () => {
  await freshDb();
  const saturday = new Date(2026, 11, 5, 9);
  await updateProfile({ level: 'beginner', restrictions: JSON.stringify({ v: 1, days: [1, 3, 5], areas: [], needs: [], at: saturday.getTime() - 60 * 86_400_000 }) });
  const rest = await getDaily(saturday);
  assert.ok(rest.plan.off && rest.plan.extra?.length, 'a day off that offers a fight');
  // Some of them are only offered while the setting is on, so every one of them gets asked for in turn.
  for (const id of rest.plan.extra!) {
    useSettings.getState().update({ neckFriendly: true });
    let fight = await getDaily(saturday);
    if (!isExtra(fight.plan)) {
      await setExtra(fight, true);
      fight = await getDaily(saturday);
    }
    for (let n = 0; fight.plan.workoutId !== id && n < rest.plan.extra!.length; n++) {
      await swapDaily(fight);
      fight = await getDaily(saturday);
    }
    assert.equal(fight.plan.workoutId, id);
    useSettings.getState().update({ neckFriendly: false });
    const still = await getDaily(saturday);
    assert.equal(still.plan.workoutId, id);
    assert.ok(isExtra(still.plan), id);
    // Another size is still the same monster, picked under the same setting.
    await setDailySize(still, 'half');
    const half = await getDaily(saturday);
    assert.equal(half.plan.workoutId, id);
    assert.equal(half.plan.partialKey, 'half');
  }
  useSettings.getState().update({ neckFriendly: true });
});

test('the day stays put once it is picked, until the athlete changes it', async () => {
  await freshDb();
  const first = await getDaily(now);
  assert.equal(first.plan.workoutId, planDay(now, first.prefs).workoutId);
  // A new setting reshuffles tomorrow, not today.
  useSettings.getState().update({ neckFriendly: false });
  assert.equal((await getDaily(now)).plan.workoutId, first.plan.workoutId);
  useSettings.getState().update({ neckFriendly: true });

  await swapDaily(first);
  const second = await getDaily(now);
  assert.equal(second.plan.workoutId, first.plan.options[1]);
  await setDailySize(second, 'half');
  assert.equal((await getDaily(now)).plan.partialKey, 'half');

  // Swapping walks through everyone and comes back.
  let d = second;
  for (let i = 1; i < first.plan.options.length; i++) {
    await swapDaily(d);
    d = await getDaily(now);
  }
  assert.equal(d.plan.workoutId, first.plan.workoutId);
});

test('the size follows the profile until the athlete picks one', async () => {
  await freshDb();
  // The widget asks for the day before onboarding is over, so this one is saved for a stranger.
  const before = await getDaily(now);
  await updateProfile({ level: 'beginner', typicalMinutes: 5 });
  const after = await getDaily(now);
  assert.equal(after.plan.partialKey, dailySize(after.plan.workoutId, after.prefs));
  await updateProfile({ level: 'elite', typicalMinutes: 60 });
  assert.equal((await getDaily(now)).plan.partialKey, 'full');
  assert.equal((await getDaily(now)).plan.workoutId, after.plan.workoutId);

  await setDailySize(await getDaily(now), 'half');
  await updateProfile({ level: before.prefs.level, typicalMinutes: before.prefs.minutes });
  assert.equal((await getDaily(now)).plan.partialKey, 'half', 'their own choice stays');
});

test('a sore spot softens what is left, not what is done', async () => {
  await freshDb();
  const { plan } = await getDaily(now);
  await train(plan.workoutId, now, 'quarter');
  const [{ sessionId }] = await getDb().select().from(schema.workoutResults);
  await saveFeedback(sessionId, 'good', undefined, true);

  const after = await getDaily(now);
  assert.deepEqual([after.plan.workoutId, after.plan.theme, after.plan.cooldownId], [plan.workoutId, plan.theme, plan.cooldownId]);
  const week = await getWeek(after, now);
  const ahead = week.filter((d) => d.state === 'ahead').slice(0, 3);
  for (const d of ahead) assert.ok(d.plan.workoutId !== planDay(d.date, { ...after.prefs, painAt: null }).workoutId || d.date.getDay() === 0, `${d.key} is a soft one`);
});

test('how today felt counts from tomorrow on, and every screen names the same monster', async () => {
  await freshDb();
  await updateProfile({ equipmentJson: JSON.stringify(['bodyweight', 'mat', 'band']) });
  await train('w-snooze', daysAgo(1), 'full', 'too_easy');
  const before = await getTomorrow(now);
  await train('w-turbo', now, 'full', 'too_easy');
  assert.equal((await dailyPrefs(now)).push, 0);
  assert.equal((await prefsAhead(now)).push, 1);
  const tomorrow = await getTomorrow(now);
  assert.equal(tomorrow.date, before.date);
  const ahead = (await getWeek(await getDaily(now), now)).find((d) => d.key === tomorrow.date);
  if (ahead) assert.equal(ahead.plan.workoutId, tomorrow.workoutId);

  // Pain tonight softens tomorrow at once.
  const [{ sessionId }] = await getDb().select().from(schema.workoutResults).orderBy(desc(schema.workoutResults.createdAt));
  await saveFeedback(sessionId, 'too_easy', undefined, true);
  const soft = (await loadWorkoutPlan((await getTomorrow(now)).workoutId))!.workout;
  assert.equal(soft.kind, 'flow');
});

test('finished parts tick themselves off, in any size', async () => {
  await freshDb();
  const { plan } = await getDaily(now);
  await train(plan.workoutId, now, 'quarter');
  const after = await getDaily(now);
  assert.equal(after.plan.workoutId, plan.workoutId);
  assert.equal(after.stages.find((s) => s.key === 'workout')?.done, true);
  assert.equal(after.next?.key ?? null, plan.cooldownId ? 'cooldown' : null);
  const week = await getWeek(after, now);
  assert.equal(week.length, 7);
  const today = week.find((d) => d.key === plan.date)!;
  assert.deepEqual([today.state, today.doneId], ['done', plan.workoutId]);
  assert.equal((await getBeaten()).get(plan.workoutId)?.wins, 1);
});

test('the plan learns from equipment, feedback and pain', async () => {
  await freshDb();
  assert.equal((await dailyPrefs(now)).equipment.includes('band'), false);
  assert.equal((await dailyPrefs(now)).push, 0);
  // Training with a band is as good as ticking it in Profile.
  await train('w-beacon', daysAgo(3), 'full', 'too_easy');
  assert.equal((await dailyPrefs(now)).equipment.includes('band'), true);
  await train('w-snooze', daysAgo(2), 'full', 'too_easy');
  assert.equal((await dailyPrefs(now)).push, 1);
  await train('w-couch', daysAgo(1), 'full', 'too_hard');
  assert.equal((await dailyPrefs(now)).push, -1);
  // How today felt is for tomorrow.
  await train('w-turbo', now, 'full', 'good');
  assert.equal((await dailyPrefs(now)).push, -1);

  await freshDb();
  await addBand();
  assert.ok((await getProfile())?.equipmentJson.includes('band'));
  assert.equal((await dailyPrefs(now)).equipment.includes('band'), true);
});

test('a warm-up and a cool-down are part of the day, not two more workouts', async () => {
  await freshDb();
  await train('w-toaster', now);
  await train('w-turbo', now);
  await train('w-still', now);
  const stats = await getTrainingStats({ weeklyGoal: 3, weekStartsOn: 1 });
  assert.equal(stats.thisWeek, 1);
  assert.equal(stats.totalSessions, 3);
  assert.equal(stats.dayStreak, 1);
});

test('a workout opens on the size it was last finished in', async () => {
  await freshDb();
  assert.equal(await getLastSize('w-turbo'), null);
  await train('w-turbo', daysAgo(3), 'half');
  assert.equal(await getLastSize('w-turbo'), 'half');
  await train('w-turbo', daysAgo(1), 'three_quarter');
  assert.equal(await getLastSize('w-turbo'), 'three_quarter');
  assert.equal(await getLastSize('w-keel'), null);
});

test('a Death by lost in its first minute is a false start, not a win', async () => {
  await freshDb();
  const lose = async (minutes: number) => {
    const plan = (await loadWorkoutPlan('w-abyss'))!;
    const { sessionId, state } = await createSession({
      workoutId: 'w-abyss', workoutVersionId: plan.version.id, workoutVariantId: plan.variant.id, scalingCategory: 'rx', structure: plan.structure, partialKey: 'full',
    });
    let s = startWorkout(state, 0).state;
    for (let m = 0; m < minutes; m++) {
      const end = (m + 1) * 60_000;
      while (s.currentRoundIndex === m && s.phase === 'active') s = completeStep(s, end - 30_000).state;
      s = tick(s, end).state;
    }
    s = tick(s, (minutes + 1) * 60_000).state;
    assert.equal(s.phase, 'completed');
    await finishSession(sessionId, s, (minutes + 1) * 60_000);
    return (await getDb().select().from(schema.workoutResults).where(eq(schema.workoutResults.sessionId, sessionId)))[0];
  };
  const nothing = await lose(0);
  assert.deepEqual([nothing.isAbandoned, nothing.isComplete], [true, false]);
  assert.equal((await getBeaten()).size, 0);
  const something = await lose(2);
  assert.deepEqual([something.isAbandoned, something.isComplete, something.roundsCompleted], [false, true, 2]);
  assert.equal((await getBeaten()).get('w-abyss')?.wins, 1);
});

test('a warm-up, a cool-down and a flow are never the last race or a personal best', async () => {
  const { loadGlanceInput } = await import('./glanceService');
  await freshDb();
  const flow = WORKOUT_SEEDS.find((w) => w.kind === 'flow')!;
  assert.equal((await train('w-snooze', daysAgo(1))).isNewPb, true);
  for (const id of ['w-toaster', 'w-still', flow.id]) assert.equal((await train(id, now)).isNewPb, false, `${id}: nobody races it`);
  const snooze = (await loadWorkoutPlan('w-snooze'))!.workout.name;
  const { last } = await loadGlanceInput();
  assert.deepEqual([last?.name, last?.isPb], [snooze, true]);
  assert.deepEqual((await getRecentPbs(1)).map((p) => p.workout?.id), ['w-snooze'], 'the limit counts races only');
  assert.equal((await getTrainingStats({ weeklyGoal: 3, weekStartsOn: 1 })).pbCount, 1);
  assert.deepEqual((await getBenchmarkProgress()).map((b) => b.workout.id), ['w-snooze']);
});

test('the reminder names whoever is waiting now, after a swap and on a day off', async (t) => {
  const { refreshGlances } = await import('./glanceService');
  await freshDb();
  const morning = new Date(2027, 0, 8, 9);
  t.mock.timers.enable({ apis: ['Date'], now: morning.getTime() });
  useSettings.getState().update({ reminders: true, reminderHour: 19, weeklyGoal: 3 });
  const nameOf = (id: string) => WORKOUT_SEEDS.find((w) => w.id === id)!.name;
  const tonight = () => phone.reminders.get('reminder-0') ?? '';

  await refreshGlances();
  await swapDaily(await getDaily());
  await refreshGlances();
  const swapped = (await getDaily()).plan.workoutId;
  assert.ok(tonight().startsWith(`${nameOf(swapped)} says`), tonight());

  // Friday off: silence, until a fight is asked for.
  await saveAnswers({ goal: 'general_fitness', level: 'intermediate', minutes: 15, equipment: [], days: [1, 3], areas: [], needs: [] });
  const off = await getDaily();
  assert.ok(off.plan.off);
  await setExtra(off, true);
  await refreshGlances();
  const asked = await getDaily();
  assert.ok(isExtra(asked.plan));
  assert.ok(tonight().startsWith(`${nameOf(asked.plan.workoutId)} says`), tonight());
  await setExtra(asked, false);
  await refreshGlances();
  const [next] = phone.reminders.values();
  assert.ok(next.startsWith(`${nameOf((await getNextUp()).plan.workoutId)} says`), 'called off: the next one is on a training day');
  useSettings.getState().update({ reminders: false });
});

test('feedback on an old result says how that day felt, not this one', async () => {
  await freshDb();
  await train('w-couch', daysAgo(60));
  await train('w-beacon', daysAgo(3), 'full', 'too_easy');
  await train('w-snooze', daysAgo(2), 'full', 'too_easy');
  const [old] = await getDb().select().from(schema.workoutResults).where(eq(schema.workoutResults.workoutId, 'w-couch'));
  await saveFeedback(old.sessionId, 'too_hard', undefined, true);
  // Written yesterday evening, about a fight two months ago.
  await getDb().update(schema.postWorkoutFeedback).set({ createdAt: daysAgo(1).getTime() }).where(eq(schema.postWorkoutFeedback.sessionId, old.sessionId));
  const prefs = await dailyPrefs(now);
  assert.equal(prefs.painAt, daysAgo(60).getTime());
  assert.equal(prefs.push, 1);

  // Leaving the note field of the last result empty saves a row that rates nothing.
  await train('w-turbo', daysAgo(1));
  const [last] = await getDb().select().from(schema.workoutResults).where(eq(schema.workoutResults.workoutId, 'w-turbo'));
  await saveFeedback(last.sessionId, undefined, undefined, false, '');
  assert.equal((await dailyPrefs(now)).push, 1);
});

test('a heart rate is kept once the watch has sent all of it, and goes when Health is disconnected', async () => {
  const { disconnectHealth, getSessionHeartRate } = await import('./healthService');
  await freshDb();
  useSettings.getState().update({ healthSync: true });
  await train('w-snooze', now);
  const [{ sessionId }] = await getDb().select().from(schema.workoutResults);
  const finished = (ago: number) => getDb().update(schema.workoutResults).set({ createdAt: Date.now() - ago });
  const key = `health.hr.${sessionId}`;

  await finished(0);
  assert.equal((await getSessionHeartRate(sessionId))?.maxBpm, 95);
  phone.heart = { avgBpm: 148, maxBpm: 181, minBpm: 88 };
  assert.equal((await getSessionHeartRate(sessionId))?.maxBpm, 181, 'the rest arrived a little later');
  assert.equal(await getMetaValue(key), null);
  await finished(2 * 60 * 60_000);
  await getSessionHeartRate(sessionId);
  assert.equal(JSON.parse((await getMetaValue(key))!).maxBpm, 181);

  await setMetaValue(`health.saved.${sessionId}`, JSON.stringify({ id: 'hk-1', kcal: 210 }));
  await disconnectHealth();
  assert.equal(await getMetaValue(key), null);
  assert.deepEqual(JSON.parse((await getMetaValue(`health.saved.${sessionId}`))!), { id: 'hk-1', kcal: null });

  // Disconnected in the middle of a reading.
  useSettings.getState().update({ healthSync: true });
  phone.duringHeartRead = () => useSettings.getState().update({ healthSync: false });
  await getSessionHeartRate(sessionId);
  assert.equal(await getMetaValue(key), null);
});

test('a result deleted here leaves Health too, however long the phone refuses', async () => {
  const { exportSessionToHealth, removeSessionFromHealth, syncRecentSessionsToHealth } = await import('./healthService');
  await freshDb();
  useSettings.getState().update({ healthSync: true });
  phone.workouts.clear();
  const session = async () => {
    await train('w-turbo', new Date());
    return (await getDb().select().from(schema.workoutResults).orderBy(desc(schema.workoutResults.createdAt)))[0].sessionId;
  };

  const locked = await session();
  assert.equal(await exportSessionToHealth(locked), 'saved');
  phone.locked = true;
  await deleteSession(locked);
  assert.equal(await removeSessionFromHealth(locked), false);
  await syncRecentSessionsToHealth();
  assert.deepEqual([...phone.workouts.values()], [locked], 'still locked');
  phone.locked = false;
  await syncRecentSessionsToHealth();
  assert.equal(phone.workouts.size, 0);
  assert.equal(await getMetaValue(`health.delete.${locked}`), null);

  // Deleted while there is no health store to ask.
  const away = await session();
  assert.equal(await exportSessionToHealth(away), 'saved');
  phone.away = true;
  await deleteSession(away);
  assert.equal(await removeSessionFromHealth(away), false);
  phone.away = false;
  assert.equal(phone.workouts.size, 1);
  await syncRecentSessionsToHealth();
  assert.equal(phone.workouts.size, 0);

  // Deleted while it is being written.
  const early = await session();
  phone.duringSave = async () => {
    phone.duringSave = async () => {};
    await deleteSession(early);
    await removeSessionFromHealth(early);
  };
  assert.equal(await exportSessionToHealth(early), 'skipped');
  assert.equal(phone.workouts.size, 0);
  assert.equal(await getMetaValue(`health.saved.${early}`), null);
});

test('a result that a backup brought back keeps its workout in Health', async () => {
  const { exportSessionToHealth, removeSessionFromHealth, syncRecentSessionsToHealth } = await import('./healthService');
  await freshDb();
  useSettings.getState().update({ healthSync: true });
  phone.workouts.clear();
  await train('w-turbo', new Date());
  const [{ sessionId }] = await getDb().select().from(schema.workoutResults);
  await exportSessionToHealth(sessionId);
  const backup = await createBackup();
  phone.locked = true;
  await deleteSession(sessionId);
  await removeSessionFromHealth(sessionId);
  await restoreBackup(backup);
  phone.locked = false;
  await syncRecentSessionsToHealth();
  assert.deepEqual([...phone.workouts.values()], [sessionId], 'neither deleted nor written twice');
});

test('two catch-ups at once write a session to Health only once', async () => {
  const { syncRecentSessionsToHealth } = await import('./healthService');
  await freshDb();
  useSettings.getState().update({ healthSync: true });
  phone.workouts.clear();
  await train('w-turbo', new Date());
  await Promise.all([syncRecentSessionsToHealth(), syncRecentSessionsToHealth(), syncRecentSessionsToHealth()]);
  assert.equal(phone.workouts.size, 1);
});
