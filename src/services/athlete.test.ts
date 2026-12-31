import test from 'node:test';
import assert from 'node:assert/strict';
import { configureDatabase } from '../db/client';
import { syncContent } from '../db/contentSync';
import { openNodeDriver } from '../db/nodeDriver';
import { getMetaValue, getProfile, loadWorkoutPlan, updateProfile } from '../db/repository';
import { parseAthlete } from '../domain/athlete';
import { isTooMuch } from '../domain/body';
import { DEFAULT_SETTINGS, useSettings } from '../store/settingsStore';
import { HATS } from '../content/hats';
import { loadDeviceSettings, saveDeviceSettings } from './deviceSettings';
import { createBackup, parseBackup, restoreBackup, serializeBackup } from './backupService';
import { fightToday, limitsFor, openQuestionnaire, previewWeek, saveAnswers, startOver, type Answers } from './athleteService';
import { getDaily, getWeek, isExtra, setDailySize, setExtra, swapDaily } from './dailyService';
import { getDb } from '../db/client';
import * as schema from '../db/schema';

const now = new Date();
const today = now.getDay();
const other = (n: number) => (today + n) % 7;
/** An ordinary one, whatever today is. */
const FRIDAY = new Date(2027, 0, 8, 9);

async function freshDb() {
  await configureDatabase(openNodeDriver(':memory:'));
  await syncContent();
  useSettings.setState({ ...DEFAULT_SETTINGS });
  useSettings.getState().applyProfile(await getProfile());
}

const answers = (over: Partial<Answers> = {}): Answers => ({ goal: 'strength_endurance', level: 'beginner', minutes: 15, equipment: ['bodyweight', 'mat'], days: [today, other(2), other(4)].sort(), areas: [], needs: [], ...over });

test('a newcomer starts with nothing assumed, and gets the week that was promised', async () => {
  await freshDb();
  const q = await openQuestionnaire(now);
  assert.deepEqual([q.known, q.returning], [false, false]);
  assert.deepEqual([q.answers.areas, q.answers.needs], [[], []]);

  const a = answers({ areas: ['knees'], needs: ['quiet'], why: ' Stairs ', note: '' });
  const week = previewWeek(a, q, now);
  assert.equal(week.filter((d) => !d.off).length, 3);
  await saveAnswers(a);

  const profile = (await getProfile())!;
  assert.deepEqual([profile.goal, profile.level, profile.typicalMinutes, profile.frequencyDays, profile.onboardingComplete], ['strength_endurance', 'beginner', 15, 3, true]);
  const athlete = parseAthlete(profile.restrictions)!;
  assert.deepEqual([athlete.areas, athlete.needs, athlete.why, athlete.note], [['knees'], ['quiet'], 'Stairs', undefined]);
  // What the last page showed is what Today opens with.
  const { plan } = await getDaily(now);
  assert.deepEqual([plan.workoutId, plan.partialKey], [week[0].workoutId, week[0].partialKey]);
  assert.equal(useSettings.getState().neckFriendly, false, 'the neck was not on the list');
});

test('the answers come back the way they were given, and single ones can change', async () => {
  await freshDb();
  const a = answers({ areas: ['neck', 'back'], needs: ['comeback'], why: 'Stairs', note: 'Water first' });
  await saveAnswers(a, 1_000);
  assert.equal(useSettings.getState().neckFriendly, true);
  const q = await openQuestionnaire(now);
  assert.ok(q.known && q.returning);
  assert.deepEqual(q.answers, a);

  const started = async () => parseAthlete((await getProfile())!.restrictions)!.at;
  await saveAnswers({ ...a, minutes: 20 }, 2_000);
  assert.equal(await started(), 1_000, 'editing something else does not restart the gentle weeks');
  await saveAnswers({ ...a, needs: [] }, 3_000);
  await saveAnswers(a, 4_000);
  assert.equal(await started(), 4_000, 'coming back again does');

  await updateProfile({ level: 'elite' });
  const elite = (await openQuestionnaire(now)).answers;
  assert.equal(elite.level, 'advanced');
  await saveAnswers(elite);
  assert.equal((await getProfile())!.level, 'elite', 'nobody is demoted by a questionnaire');
});

test('the week on the last page is the week Today keeps to', async () => {
  const everyDay = answers({ level: 'advanced', minutes: 20, days: [0, 1, 2, 3, 4, 5, 6] });
  const ahead = (n: number) => new Date(2027, 0, 8 + n, 12);
  const compare = async (who: string) => {
    const q = await openQuestionnaire(ahead(0));
    const promised = previewWeek(q.answers, q, ahead(0));
    await saveAnswers(q.answers, ahead(0).getTime());
    for (const [i, day] of promised.entries()) {
      const { plan } = await getDaily(ahead(i));
      assert.deepEqual([plan.workoutId, plan.partialKey, plan.warmupId, plan.cooldownId], [day.workoutId, day.partialKey, day.warmupId, day.cooldownId], `${who}, day ${i}`);
    }
  };
  await freshDb();
  await saveAnswers(everyDay);
  await updateProfile({ level: 'elite' });
  await compare('elite');
  // Back for twenty days, for eleven, and since this morning.
  for (const days of [20, 11, 0]) {
    await freshDb();
    await saveAnswers({ ...everyDay, needs: ['comeback'] }, ahead(-days).getTime());
    await compare(`back for ${days} days`);
  }
});

test('changing sides slows down for those who need it, once', async () => {
  await freshDb();
  await saveAnswers(answers({ needs: ['senior'] }));
  assert.equal(useSettings.getState().switchPace, 'long');
  // Set back by hand: another edit leaves it alone.
  useSettings.getState().update({ switchPace: 'short' });
  await saveAnswers(answers({ needs: ['senior'], minutes: 20 }));
  assert.equal(useSettings.getState().switchPace, 'short');
});

test('a day off can turn into a first fight', async () => {
  await freshDb();
  await saveAnswers(answers({ days: [1, 3] }));
  const off = await getDaily(FRIDAY);
  assert.ok(off.plan.off && !isExtra(off.plan));
  await fightToday(FRIDAY);
  assert.ok(isExtra((await getDaily(FRIDAY)).plan));
  // A holiday brings its own, whether it is a training day or not.
  const eve = new Date(2026, 11, 31, 9);
  await fightToday(eve);
  assert.equal((await getDaily(eve)).plan.workoutId, 'w-midnight');

  await freshDb();
  await saveAnswers(answers({ days: [1, 3, 5] }));
  const { plan } = await getDaily(FRIDAY);
  await fightToday(FRIDAY);
  assert.equal((await getDaily(FRIDAY)).plan.workoutId, plan.workoutId, 'on a training day there is nothing to change');
});

test('a plan that turns today into a day off sends today’s monster home', async () => {
  await freshDb();
  // Nobody answered anything yet, so today has a monster, and it was seen.
  const seen = (await getDaily(FRIDAY)).plan;
  assert.equal(seen.off, undefined);
  await saveAnswers(answers({ days: [1, 3] }));
  const after = (await getDaily(FRIDAY)).plan;
  assert.ok(after.off && !isExtra(after), `${after.workoutId} was not asked for`);
  // Asking for one is something else, and so is changing its size or its face.
  await setExtra(await getDaily(FRIDAY), true);
  assert.ok(isExtra((await getDaily(FRIDAY)).plan));
  await swapDaily(await getDaily(FRIDAY));
  await setDailySize(await getDaily(FRIDAY), 'half');
  const chosen = (await getDaily(FRIDAY)).plan;
  assert.ok(isExtra(chosen) && chosen.partialKey === 'half');
});

test('limits swap moves everywhere, and the result goes to its own category', async () => {
  await freshDb();
  const { structure } = (await loadWorkoutPlan('w-tempest', 'full'))!;
  assert.deepEqual(await limitsFor(structure), { swaps: {}, scalingCategory: 'rx' });
  await saveAnswers(answers({ areas: ['knees', 'wrists'], needs: ['quiet'] }));
  const { swaps, scalingCategory } = await limitsFor(structure);
  const athlete = parseAthlete((await getProfile())!.restrictions);
  const moves = structure.rounds.flatMap((r) => r.steps.map((s) => swaps[s.exerciseId] ?? s.exerciseId));
  assert.ok(moves.length > 0 && !moves.some((id) => isTooMuch(id, athlete)));
  assert.equal(scalingCategory, 'modified');
});

test('a backup carries the answers, and starting over forgets them', async () => {
  await freshDb();
  const a = answers({ areas: ['knees'], needs: ['floor', 'comeback'], why: 'Stairs', note: 'Water first' });
  await saveAnswers(a, 1_000);
  assert.equal(useSettings.getState().switchPace, 'long');
  const text = serializeBackup(await createBackup());
  await startOver();
  const blank = await openQuestionnaire(now);
  assert.deepEqual([blank.known, blank.returning, blank.answers.areas, blank.answers.needs, blank.answers.note], [false, false, [], [], undefined]);
  const { neckFriendly, switchPace, athlete } = useSettings.getState();
  assert.deepEqual([neckFriendly, switchPace, athlete], [DEFAULT_SETTINGS.neckFriendly, DEFAULT_SETTINGS.switchPace, null], 'nothing that followed from an answer stays either');
  assert.ok(!JSON.stringify(await createBackup()).includes('Water first'));
  await restoreBackup(parseBackup(text));
  const q = await openQuestionnaire(now);
  assert.ok(q.returning);
  assert.deepEqual(q.answers, a);
  assert.equal(parseAthlete((await getProfile())!.restrictions)!.at, 1_000, 'and the gentle weeks go on from where they were');
});

test('the days before somebody joined were not missed', async () => {
  await freshDb();
  await saveAnswers(answers({ days: [0, 1, 2, 3, 4, 5, 6] }));
  // A Thursday, so there are days on both sides of it.
  const thursday = new Date(2027, 0, 7, 9);
  const states = async () => (await getWeek(await getDaily(thursday), thursday)).map((d) => d.state).join(' ');
  await getDb().update(schema.userProfile).set({ createdAt: thursday.getTime() });
  assert.equal(await states(), 'before before before today ahead ahead ahead');
  await getDb().update(schema.userProfile).set({ createdAt: new Date(2027, 0, 5, 20).getTime() });
  assert.equal(await states(), 'before missed missed today ahead ahead ahead');
  await saveAnswers(answers({ days: [2, 4, 6] }));
  assert.equal(await states(), 'off missed off today off ahead off');
});

/** The neck and the pace of changing sides, as the next start of the app reads them. */
const restoredSettings = async () => {
  const { neckFriendly, switchPace } = await loadDeviceSettings();
  return [neckFriendly, switchPace];
};

test('a restore on a new phone brings back what the answers decided', async () => {
  await freshDb();
  await saveAnswers(answers({ needs: ['senior'] }));
  const backup = await createBackup();
  // Backups from before 1.8.0 say nothing about settings.
  const { settings: _settings, ...old } = backup;
  for (const [file, what] of [[backup, 'new'], [old, 'old']] as const) {
    await freshDb();
    await restoreBackup(parseBackup(JSON.stringify(file)));
    assert.deepEqual(await restoredSettings(), [false, 'long'], `${what} backup`);
  }

  // The pace somebody chose themselves beats the one that follows from an answer.
  await saveDeviceSettings({ switchPace: 'short' });
  const chosen = serializeBackup(await createBackup());
  await freshDb();
  await restoreBackup(parseBackup(chosen));
  assert.deepEqual(await restoredSettings(), [false, 'short']);
});

test('a restore keeps the neck and the pace of somebody who never took the questionnaire', async () => {
  await freshDb();
  await saveDeviceSettings({ neckFriendly: false, switchPace: 'long' });
  const backup = await createBackup();
  await freshDb();
  await restoreBackup(parseBackup(serializeBackup(backup)));
  assert.deepEqual(await restoredSettings(), [false, 'long']);

  // Nothing known, or nothing that makes sense: the phone keeps its own.
  for (const settings of [undefined, { neckFriendly: 'no', switchPace: 'never' }]) {
    await restoreBackup(parseBackup(JSON.stringify({ ...backup, settings })));
    assert.deepEqual(await restoredSettings(), [false, 'long']);
  }
});

test('starting over takes the hat off', async () => {
  await freshDb();
  await saveDeviceSettings({ hat: HATS[0].id });
  await startOver();
  assert.equal(useSettings.getState().hat, null);
  assert.equal((await loadDeviceSettings()).hat, null);
  assert.equal(await getMetaValue('device.hat'), '');
});
