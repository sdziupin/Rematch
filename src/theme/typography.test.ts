import assert from 'node:assert/strict';
import { test } from 'node:test';
import { growthOf, typography } from './typography';

test('small print may double, headlines grow less, and nothing is held below the size it was drawn at', () => {
  assert.equal(growthOf(typography.caption.fontSize), 2);
  assert.equal(growthOf(typography.body.fontSize), 2);
  assert.ok(growthOf(typography.heading.fontSize) < 2);
  assert.ok(growthOf(typography.display.fontSize) < growthOf(typography.heading.fontSize));
  for (const { fontSize } of Object.values(typography)) assert.ok(growthOf(fontSize) >= 1);
});

test('a heading is never drawn smaller than the text under it, whatever the text size', () => {
  for (const scale of [0.82, 1, 1.12, 1.35, 1.64, 2.35, 3.12]) {
    const drawn = (size: number) => size * Math.min(scale, growthOf(size));
    for (let size = 9; size <= 80; size += 0.5) assert.ok(drawn(size + 0.5) > drawn(size), `${size} at ${scale}`);
  }
});
