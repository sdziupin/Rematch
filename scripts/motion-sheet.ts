/**
 * Renders exercise motions as a contact sheet (HTML) for visual review.
 *
 *   npx tsx scripts/motion-sheet.ts [out.html] [--only id1,id2] [--frames 6] [--size 150]
 *                                   [--accent volt] [--appearance dark|midnight|light] [--thumbs]
 *                                   [--hat duck]
 *
 * Each row is one exercise sampled at evenly spaced points of its cycle, then its still.
 * With --thumbs the sheet is a grid of the small stills used in lists.
 */
import { writeFileSync } from 'node:fs';
import { costumeTones } from '../src/animation/costume';
import { MOTIONS as EXERCISES } from '../src/animation/motions';
import { HERO_ACTS } from '../src/animation/motions/hero';
import { frameBox, sceneAt, sceneToSvg } from '../src/animation/scene';
import { centreOffset } from '../src/animation/skeleton';
import { EXERCISE_SEEDS } from '../src/content/exercises';
import type { HatId } from '../src/content/hats';
import { buildPalette, type AccentId, type Appearance } from '../src/theme/colors';

/** The hero's scenes can be reviewed too: --only ready,punch,cheer. */
const MOTIONS: typeof EXERCISES = { ...HERO_ACTS, ...EXERCISES };

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const out = args.find((a) => a.endsWith('.html')) ?? 'motion-sheet.html';
const only = flag('--only')?.split(',');
const frames = Number(flag('--frames') ?? 6);
const thumbs = args.includes('--thumbs');
const size = Number(flag('--size') ?? (thumbs ? 48 : 150));
const accent = (flag('--accent') ?? 'volt') as AccentId;
const palette = buildPalette((flag('--appearance') ?? 'dark') as Appearance, accent);
const hat = (flag('--hat') ?? null) as HatId | null;
const tones = costumeTones(accent, palette, hat);

const names = new Map(EXERCISE_SEEDS.map((e) => [e.id, e.name]));
const ids = only ?? Object.keys(EXERCISES);

function still(id: string, t: number, small: boolean): string {
  const motion = MOTIONS[id];
  const offset = centreOffset(motion);
  return sceneToSvg(sceneAt(motion, t, { offset, small, hat }), tones, { size, box: frameBox(motion, hat), background: palette.surfaceRaised });
}

const rows = ids.map((id) => {
  const motion = MOTIONS[id];
  if (!motion) throw new Error(`No motion for "${id}"`);
  const thumb = motion.thumbT ?? 0.5;
  if (thumbs) return `<figure>${still(id, thumb, true)}<figcaption>${id}</figcaption></figure>`;
  const cells = Array.from({ length: frames }, (_, i) => `<figure>${still(id, i / frames, false)}<figcaption>${(i / frames).toFixed(2)}</figcaption></figure>`).join('');
  return `<div class="row"><div class="name">${names.get(id) ?? id}<small>${id}<br>${motion.view} · ${motion.durationMs} ms</small></div>${cells}<figure>${still(id, thumb, false)}<figcaption>still ${thumb.toFixed(2)}</figcaption></figure></div>`;
});

writeFileSync(
  out,
  `<!doctype html><meta charset="utf-8"><title>Motion sheet</title><style>
  body{background:${palette.background};color:${palette.text};font:11px system-ui;margin:8px${thumbs ? ';display:flex;flex-wrap:wrap;gap:8px' : ''}}
  .row{display:flex;gap:4px;align-items:center;margin-bottom:4px}
  .name{width:92px;font-weight:600;overflow-wrap:anywhere}.name small{display:block;color:${palette.textMuted};font-weight:400}
  figure{margin:0;display:flex;flex-direction:column;align-items:center;color:${palette.textMuted}${thumbs ? ';width:96px;text-align:center' : ''}}
  svg{border-radius:10px;display:block}
  </style>${rows.join('\n')}`,
);
console.log(`Wrote ${ids.length} motions to ${out}`);
