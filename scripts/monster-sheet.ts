/**
 * Renders the monsters as a contact sheet (HTML) for visual review.
 *
 *   npx tsx scripts/monster-sheet.ts [out.html] [--only id1,id2] [--size 150] [--moods]
 *                                    [--appearance dark|midnight|light] [--small] [--damage 0|1|2]
 *
 * Ids are workout slugs; an unknown one shows the monster a custom workout with that id would get.
 * With --moods every monster gets a row: idle, laugh, hurt, worried, knocked out, asleep, small.
 */
import { writeFileSync } from 'node:fs';
import { WORKOUT_SEEDS } from '../src/content/workouts';
import { CAST, monsterOf } from '../src/monsters/cast';
import { drawMonster, monsterToSvg, monsterTones, type Mood } from '../src/monsters/draw';
import { buildPalette, type Appearance } from '../src/theme/colors';

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const out = args.find((a) => a.endsWith('.html')) ?? 'monster-sheet.html';
const only = flag('--only')?.split(',');
const moods = args.includes('--moods');
const tiny = args.includes('--small');
const damage = Number(flag('--damage') ?? 0) as 0 | 1 | 2;
const size = Number(flag('--size') ?? (tiny ? 48 : 150));
const palette = buildPalette((flag('--appearance') ?? 'dark') as Appearance, 'volt');
const MOODS: Mood[] = ['idle', 'laugh', 'hurt', 'worried', 'ko', 'sleep'];

const identity = new Map(WORKOUT_SEEDS.map((w) => [w.id.slice(2), w.identityColor]));
const ids = only ?? Object.keys(CAST);
const cell = (id: string, mood: Mood, small: boolean, px: number) => {
  const { drawing, colors } = monsterOf(id, identity.get(id) ?? '#5B8DEF');
  return monsterToSvg(drawMonster(drawing, { mood, small, damage }), monsterTones(colors, { surface: palette.surfaceRaised, light: palette.scheme === 'light' }), px, palette.surfaceRaised);
};

const html = ids
  .map((id) => {
    if (!moods) return `<figure>${cell(id, 'idle', tiny, size)}<figcaption>${id}</figcaption></figure>`;
    return `<div class="row"><b>${id}</b>${MOODS.map((m) => cell(id, m, false, size)).join('')}${cell(id, 'idle', true, 48)}</div>`;
  })
  .join('\n');

writeFileSync(
  out,
  `<!doctype html><meta charset="utf-8"><title>Monster sheet</title><style>
  body{background:${palette.background};color:${palette.text};font:11px system-ui;margin:8px;display:flex;flex-wrap:wrap;gap:8px}
  .row{display:flex;gap:4px;align-items:center;width:100%}.row b{width:70px}
  figure{margin:0;text-align:center;color:${palette.textMuted}}
  svg{border-radius:10px;display:block}
  </style>${html}`,
);
console.log(`Wrote ${ids.length} monsters to ${out}`);
