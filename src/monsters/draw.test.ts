import test from 'node:test';
import assert from 'node:assert/strict';
import { WORKOUT_SEEDS } from '../content/seed';
import { CAST, monsterOf } from './cast';
import { crownOf, drawMonster, joinShapes, monsterTones, monsterToSvg, outlineShapes, type Mood } from './draw';

const MOODS: Mood[] = ['idle', 'laugh', 'hurt', 'worried', 'ko', 'sleep'];
const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?(e-?\d+)?/g) ?? []).map(Number);

test('every monster can be drawn in every mood, and fits its box', () => {
  for (const { id, slug, identityColor } of WORKOUT_SEEDS) {
    const { drawing } = monsterOf(id, identityColor);
    for (const mood of MOODS) {
      const shapes = drawMonster(drawing, { mood });
      assert.ok(shapes.length > 6, `${slug} ${mood} has a body and a face`);
      for (const s of shapes) {
        if (s.fill === 'shadow') continue; // a plain ellipse on the floor, in relative numbers
        assert.ok(s.d && !/NaN|undefined|Infinity/.test(s.d), `${slug} ${mood} has a broken path`);
        // The frame is a little larger than the box; anything further would be cut off. Stars may circle outside.
        if (s.fill === 'hot' || s.fill === 'ink') continue;
        for (const n of numbers(s.d)) assert.ok(n > -7 && n < 106, `${slug} ${mood} reaches ${n}`);
      }
    }
  }
});

test('a monster has one mouth per head, whatever happens to it', () => {
  // The hydra and the dog have three heads; a lift is an open door with a mouth of its own, and slippers come in pairs.
  const heads: Record<string, number> = { hydra: 3, cerberus: 3, elevator: 2, slippers: 2 };
  for (const { id, slug, identityColor } of WORKOUT_SEEDS) {
    for (const mood of MOODS) {
      const mouths = drawMonster(monsterOf(id, identityColor).drawing, { mood }).filter((s) => s.fill === 'mouth').length;
      assert.ok(mouths <= (heads[slug] ?? 1) || slug === 'rust', `${slug} ${mood} has ${mouths} mouths`);
    }
  }
});

test('a small monster is simpler than a big one', () => {
  for (const { id, identityColor } of WORKOUT_SEEDS) {
    const { drawing } = monsterOf(id, identityColor);
    assert.ok(drawMonster(drawing, { small: true }).length <= drawMonster(drawing, {}).length, id);
  }
});

test('drawing is pure, so a pose can be shared by every screen', () => {
  assert.deepEqual(drawMonster(CAST.tempest, { mood: 'laugh' }), drawMonster(CAST.tempest, { mood: 'laugh' }));
});

test('the crown leaves room for a speech bubble, and for the stars of a knockout', () => {
  for (const { id, slug, identityColor } of WORKOUT_SEEDS) {
    const { drawing } = monsterOf(id, identityColor);
    const idle = crownOf(drawing);
    assert.ok(idle > -8 && idle < 60, `${slug} stands ${idle}`);
    assert.ok(crownOf(drawing, 'ko') > idle - 14, `${slug} is not taller when it is out`);
  }
});

test('a monster nobody knows still gets a face, and always the same one', () => {
  const one = monsterOf('w-custom-1', '#8BD450');
  assert.equal(one.drawing, monsterOf('w-custom-1', '#8BD450').drawing);
  const tones = monsterTones(one.colors, { surface: '#17171B', light: false });
  assert.match(monsterToSvg(drawMonster(one.drawing), tones, 96), /^<svg[\s\S]+<\/svg>$/);
});

test('joining shapes keeps every path and its order of paint, with far fewer nodes', () => {
  let before = 0;
  let after = 0;
  for (const { id, identityColor } of WORKOUT_SEEDS) {
    const shapes = drawMonster(monsterOf(id, identityColor).drawing, { small: true });
    const joined = joinShapes(shapes);
    before += shapes.length;
    after += joined.length;
    assert.equal(joined.reduce((n, s) => n + s.d.length, 0), shapes.reduce((n, s) => n + s.d.length, 0), id);
  }
  assert.ok(after < before * 0.75, `${before} → ${after}`);
  // Two dots of one colour become one path, unless something painted between them is in the way.
  const dot = (x: number, fill: 'body' | 'ink') => ({ d: `M${x} 10C${x} 12 ${x + 4} 12 ${x + 4} 10Z`, fill });
  assert.equal(joinShapes([dot(10, 'body'), dot(60, 'ink'), dot(30, 'body')]).length, 2);
  assert.equal(joinShapes([dot(10, 'body'), dot(30, 'ink'), dot(31, 'body')]).length, 3);
});

test('an unbeaten monster is an outline in a handful of paths', () => {
  for (const { id, slug, identityColor } of WORKOUT_SEEDS) {
    const outline = outlineShapes(drawMonster(monsterOf(id, identityColor).drawing, { small: true }));
    assert.ok(outline.length > 0 && outline.length <= 14, `${slug} takes ${outline.length}`);
    assert.ok(outline.every((s) => !s.opacity), slug);
  }
});
