import test from 'node:test';
import assert from 'node:assert/strict';
import { bragFor, posterLine, type Brag, type Gain } from './share';

const win: Brag = { name: 'MAMMOTH', score: '17:20', outcome: 'won', style: 'fight', medal: 'gold', crits: 2, dare: 'Roar once.' };

test('a win brags with everything there was, and nothing there was not', () => {
  assert.equal(bragFor(win), 'I knocked out MAMMOTH: 17:20. Gold medal. 2 critical hits. And the dare is done: “Roar once.” Your turn.');
  assert.equal(bragFor({ ...win, medal: null, crits: 1, dare: null }), 'I knocked out MAMMOTH: 17:20. 1 critical hit. Your turn.');
});

test('a loss is honest and a slow day is not a fight', () => {
  assert.match(bragFor({ ...win, outcome: 'left' }), /still standing/);
  assert.match(bragFor({ ...win, outcome: 'capped' }), /still standing/);
  for (const style of ['wake', 'calm'] as const) assert.doesNotMatch(bragFor({ ...win, style }), /knocked|medal|turn/i);
});

test('the picture says the best thing there is to say about the fight', () => {
  const gain: Gain = { outcome: 'won', style: 'fight', first: false, better: '0:48 faster', crits: 2 };
  assert.equal(posterLine(gain), '0:48 faster than past me.');
  assert.equal(posterLine({ ...gain, better: null, first: true }), 'First try.');
  assert.equal(posterLine({ ...gain, better: null, crits: 1 }), '1 critical hit.');
  assert.equal(posterLine({ ...gain, outcome: 'capped' }), 'It is not over.');
  assert.doesNotMatch(posterLine({ ...gain, style: 'calm' }), /past me/);
});
