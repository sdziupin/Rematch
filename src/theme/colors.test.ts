import test from 'node:test';
import assert from 'node:assert/strict';
import { ACCENTS, APPEARANCES, buildPalette, type Palette } from './colors';

/** WCAG 2.1: relative luminance and contrast. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const INKS = ['text', 'textSecondary', 'textMuted', 'accent', 'ahead', 'behind', 'pb', 'rest', 'danger'] as const satisfies readonly (keyof Palette)[];
const GROUNDS = ['background', 'surface', 'surfaceRaised'] as const satisfies readonly (keyof Palette)[];

test('every text colour can be read on every ground, in every look', () => {
  const faint: string[] = [];
  for (const appearance of APPEARANCES)
    for (const accent of ACCENTS) {
      const p = buildPalette(appearance, accent);
      for (const ink of INKS) for (const ground of GROUNDS) if (contrast(p[ink], p[ground]) < 4.5) faint.push(`${appearance} ${accent}: ${ink} on ${ground} ${contrast(p[ink], p[ground]).toFixed(2)}`);
      if (contrast(p.onAccent, p.accent) < 4.5) faint.push(`${appearance} ${accent}: the label of a button ${contrast(p.onAccent, p.accent).toFixed(2)}`);
    }
  assert.deepEqual([...new Set(faint)], []);
});
