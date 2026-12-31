#!/usr/bin/env node
// Captures the README screenshots from the exported web build.
//
//   npm run build:web && npm run serve:web   # in one terminal
//   node scripts/screenshots.mjs [outDir=docs/screenshots] [--url http://localhost:8080] [--hero-only]
//                                [--appearance dark|midnight|light] [--accent volt|mint|aqua|orchid|flamingo|mono] [--phone-only]
//
// It answers the questionnaire in a fresh browser profile, fights TEMPEST and a week of daily
// monsters, keeps their dares, then takes on the mission of the day and races TEMPEST again, all
// with a fake clock, so the history, medals, hats, PBs and splits are real. It photographs every main screen on a phone
// and a desktop viewport, then composes the README hero from them. The dates are fixed, so the
// monsters of the day and their dares are too. Takes about four minutes.
// Set CHROMIUM_PATH to use an existing Chromium instead of Playwright's own.
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const VALUE_FLAGS = new Set(['--url', '--appearance', '--accent']);
const base = flag('--url') ?? 'http://localhost:8080';
const appearance = flag('--appearance');
const accent = flag('--accent');
const out = resolve(args.find((a, i) => !a.startsWith('--') && !VALUE_FLAGS.has(args[i - 1])) ?? 'docs/screenshots');
const THEME_LABELS = { system: 'Automatic', dark: 'Graphite', midnight: 'Midnight', light: 'Daylight' };
const ACCENT_LABELS = { volt: 'Volt', mint: 'Mint', aqua: 'Aqua', orchid: 'Orchid', flamingo: 'Flamingo', mono: 'Mono' };
mkdirSync(out, { recursive: true });

const DAY = 24 * 60 * 60 * 1000;
/** A Saturday; the pictures are taken on the Thursday after it, which brings a mission. */
const START = new Date('2027-01-02T07:10:00');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });

async function settle(page, ms = 600) {
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await wait(ms);
}

async function shot(page, name) {
  await settle(page);
  await page.screenshot({ path: join(out, `${name}.png`) });
  console.log('  ✓', name);
}

/** The result of a fight, once the last blow has landed. */
async function shotOfResult(page, name) {
  await page.clock.runFor(4000);
  await shot(page, name);
}

async function go(page, path) {
  await page.evaluate((p) => {
    window.history.pushState({}, '', p);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await settle(page);
}

const button = (page, name) => page.getByRole('button', { name }).first();

async function tap(page, name) {
  try {
    await button(page, name).click({ timeout: 15000 });
  } catch (error) {
    await page.screenshot({ path: join(out, '_failed.png') });
    throw error;
  }
  await settle(page, 350);
}

/** Opens a workout and sits the countdown out. */
async function begin(page, id, countdown) {
  await go(page, `/workout/${id}`);
  // Today is still there underneath, with a "Fight now" of its own.
  await tap(page, /^(fight (?!now|instead)|start |rematch:)/i);
  if (countdown) {
    await page.clock.runFor(1200);
    await shot(page, countdown);
  }
  await page.clock.runFor(4200);
  await settle(page, 300);
}

/** Finishes set after set with the keyboard. `pace(i)` is seconds per set; `pose` is a set to photograph, halfway or `at` some second, with some reps counted. */
async function fight(page, pace, pose) {
  for (let i = 0; i < 160 && !page.url().includes('/workout/result'); i++) {
    const ms = Math.round(pace(i) * 1000);
    if (pose?.set === i) {
      const at = pose.at ? pose.at * 1000 : ms / 2;
      await page.clock.fastForward(at);
      for (let rep = 0; rep < (pose.reps ?? 0); rep++) {
        await page.keyboard.press('ArrowUp');
        await wait(60);
      }
      await wait(1200);
      await shot(page, pose.name);
      await page.clock.fastForward(ms - at);
    } else await page.clock.fastForward(ms);
    await page.keyboard.press('Space');
    // The next press waits until this one is written.
    await wait(130);
  }
  await page.clock.runFor(4500);
  await settle(page, 700);
}

/** The monster of that day, knocked out, with its dare kept and any new hat put on. `asks` photographs the first rest that wants to know how many. */
async function win(page, id, seconds, asks) {
  // The day is settled, dare included, once Today has been opened.
  await go(page, '/today');
  await begin(page, id);
  if (asks) {
    const question = page.getByText(/^how many/i).first();
    for (let i = 0; i < 90 && !(await question.isVisible().catch(() => false)); i++) await page.clock.runFor(1000);
    await wait(700);
    await shot(page, asks);
  }
  await fight(page, () => seconds);
  for (const name of ['I did it', 'Wear it']) {
    const b = page.getByRole('button', { name, exact: true }).first();
    if (await b.isVisible().catch(() => false)) {
      await b.click();
      await page.clock.runFor(1500);
      await settle(page, 300);
    }
  }
}

/** The questionnaire, photographed on the way. Training every day keeps the week everybody has. */
async function answer(page, kind) {
  await shot(page, `${kind}-onboarding`);
  await tap(page, /plan my fights/i);
  await page.getByRole('radio', { name: /get stronger/i }).click();
  await shot(page, `${kind}-goal`);
  await tap(page, /^next$/i);
  await page.getByRole('radio', { name: /now and then/i }).click();
  await tap(page, /^next$/i);
  for (const day of ['Tuesday', 'Thursday', 'Saturday', 'Sunday']) await page.getByRole('checkbox', { name: day }).click();
  await shot(page, `${kind}-week`);
  await tap(page, /^next$/i);
  await tap(page, /^next$/i);
  // Two bandages for the picture. The knee gets better at once: the fights that follow are as written.
  for (const part of ['Neck', 'Knees']) await page.getByRole('checkbox', { name: part, exact: true }).first().click();
  await shot(page, `${kind}-body`);
  await page.getByRole('checkbox', { name: 'Knees', exact: true }).first().click();
  await tap(page, /^next$/i);
  await tap(page, /none of these/i);
  await shot(page, `${kind}-plan`);
  await tap(page, /meet today/i);
  // The plan is written down first, and only then does Today open.
  await button(page, /fight now/i).waitFor({ timeout: 30000 });
}

async function capture(kind, viewport, scale) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale, colorScheme: appearance === 'light' ? 'light' : 'dark', reducedMotion: 'no-preference' });
  const page = await context.newPage();
  await page.clock.install({ time: START });
  await page.goto(base);
  await button(page, /plan my fights/i).waitFor({ timeout: 20000 });
  await answer(page, kind);

  // Pick the look the same way a person would: Profile › Appearance.
  if (appearance || accent) {
    await go(page, '/profile');
    if (appearance) await page.getByRole('radio', { name: `${THEME_LABELS[appearance]} theme` }).first().click();
    if (accent) await page.getByRole('radio', { name: `${ACCENT_LABELS[accent]} accent` }).first().click();
    await settle(page);
  }

  // The first attempt at TEMPEST: steady and a little slow. Then the monster of every day.
  await begin(page, 'w-tempest');
  await fight(page, (i) => [41, 38, 35][i % 3] + Math.floor(i / 3) * 2);
  for (const [id, seconds] of [['w-jackpot', 30], ['w-lava-lamp', 45], ['w-gargoyle', 32], ['w-turbo', 20], ['w-zephyr', 30]]) {
    await win(page, id, seconds, id === 'w-turbo' ? `${kind}-count` : undefined);
    await page.clock.fastForward(DAY);
  }

  // Thursday: a mission.
  await go(page, '/today');
  await button(page, /fight now/i).waitFor({ timeout: 30000 });
  await shot(page, `${kind}-today`);
  await go(page, '/workout/w-raccoon');
  await shot(page, `${kind}-workout`);
  await begin(page, 'w-raccoon', `${kind}-countdown`);
  await fight(page, () => 38, { set: 2, at: 8, name: `${kind}-mission` });
  await shotOfResult(page, `${kind}-result`);

  // And a rematch: faster early, fading late.
  await begin(page, 'w-tempest');
  await fight(page, (i) => [30, 28, 27][i % 3] + Math.floor(i / 3) * 2.6, { set: 7, reps: 9, name: `${kind}-active` });
  await shotOfResult(page, `${kind}-rematch`);

  // One side at a time: the clock waits in the middle of the calf stretch.
  await begin(page, 'w-slippers');
  const ready = button(page, /i.m ready/i);
  for (let i = 0; i < 150 && !(await ready.isVisible().catch(() => false)); i++) await page.clock.runFor(1000);
  await wait(900);
  await shot(page, `${kind}-sides`);
  await fight(page, () => 30);

  for (const [path, name] of [['/library', 'library'], ['/library?tab=standing', 'standing'], ['/exercises', 'exercises'], ['/exercise/burpee', 'exercise'], ['/progress', 'progress'], ['/progress?tab=history', 'history'], ['/recap?of=2027-01', 'recap'], ['/progress?tab=monsters', 'monsters'], ['/progress?tab=rewards', 'rewards'], ['/program/p-first-rematch', 'program'], ['/profile', 'profile']]) {
    await go(page, path);
    await page.waitForFunction(() => [...document.querySelectorAll('[role=heading],h1,h2')].some((h) => h.checkVisibility() && h.getBoundingClientRect().width > 0));
    await shot(page, `${kind}-${name}`);
  }

  // Last, because it stays unfinished: a boss between two of its phases.
  await begin(page, 'w-manager');
  const phase = page.getByText(/next, phase/i).first();
  for (let i = 0; i < 40 && !(await phase.isVisible().catch(() => false)); i++) {
    await page.clock.fastForward(20_000);
    await page.keyboard.press('Space');
    await wait(150);
  }
  await wait(700);
  await shot(page, `${kind}-boss`);
  await context.close();
}

/** Three phones on the brand canvas, for the top of the README. */
async function hero() {
  const img = (name) => `data:image/png;base64,${readFileSync(join(out, `phone-${name}.png`)).toString('base64')}`;
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><html><head><style>
    @import url('https://fonts.googleapis.com/css2?family=Inter+Tight:wght@600;700&family=Inter:wght@400;500&display=block');
    body { margin: 0; width: 1600px; height: 900px; background: #09090B; font-family: Inter, sans-serif; color: #F4F4F1; overflow: hidden; display: flex; align-items: center; }
    .copy { width: 540px; box-sizing: border-box; padding-left: 96px; flex-shrink: 0; }
    .mark { position: relative; width: 22px; height: 22px; display: inline-block; vertical-align: -3px; margin-right: 12px; }
    .mark i { position: absolute; width: 14px; height: 14px; border-radius: 50%; }
    .mark i:first-child { right: 0; bottom: 0; border: 1.5px solid #6A6A72; box-sizing: border-box; }
    .mark i:last-child { left: 0; top: 0; background: #D6F45B; }
    .brand { font: 700 20px 'Inter Tight'; letter-spacing: 1.5px; }
    h1 { font: 700 70px/1 'Inter Tight'; letter-spacing: -2.8px; margin: 56px 0 24px; }
    p { font-size: 21px; line-height: 1.5; color: #A1A1A8; margin: 0; max-width: 420px; }
    .phones { position: relative; flex: 1; height: 900px; }
    .phone { position: absolute; width: 300px; border-radius: 44px; padding: 9px; background: #1A1A1D; box-shadow: 0 0 0 1px #2E2E33; }
    .phone img { display: block; width: 100%; border-radius: 36px; }
    .a { left: 20px; top: 150px; } .b { left: 340px; top: 70px; } .c { left: 660px; top: 190px; }
  </style></head><body>
    <div class="copy"><span class="mark"><i></i><i></i></span><span class="brand">REMATCH</span>
      <h1>Every workout is a monster.</h1>
      <p>A new one waits every day. Knock it out, then come back for a rematch against your own best time.</p></div>
    <div class="phones">
      <div class="phone a"><img src="${img('today')}"/></div>
      <div class="phone b"><img src="${img('mission')}"/></div>
      <div class="phone c"><img src="${img('result')}"/></div>
    </div>
  </body></html>`);
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(out, 'hero.png') });
  console.log('  ✓ hero');
  await page.close();
}

try {
  if (!args.includes('--hero-only')) {
    await Promise.all([capture('phone', { width: 393, height: 852 }, 2), ...(args.includes('--phone-only') ? [] : [capture('desktop', { width: 1280, height: 800 }, 2)])]);
  }
  if (!args.includes('--phone-only')) await hero();
} finally {
  await browser.close();
}
