#!/usr/bin/env node
// Synthesises REMATCH's workout cue sounds into assets/sounds/*.wav.
// Pure sine tones with a short attack and exponential decay: small, original, license-free.
//   node scripts/generate-sounds.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RATE = 22050;
const out = join(process.cwd(), 'assets', 'sounds');
mkdirSync(out, { recursive: true });

/** notes: [frequencyHz, startSec, durationSec, gain] */
function render(notes, totalSec) {
  const samples = new Float32Array(Math.ceil(totalSec * RATE));
  for (const [freq, start, dur, gain = 0.6] of notes) {
    const s0 = Math.floor(start * RATE);
    const n = Math.floor(dur * RATE);
    for (let i = 0; i < n && s0 + i < samples.length; i++) {
      const t = i / RATE;
      const attack = Math.min(1, t / 0.005);
      const decay = Math.exp((-4 * t) / dur);
      // A touch of the octave keeps beeps audible on small phone speakers.
      const tone = Math.sin(2 * Math.PI * freq * t) + 0.25 * Math.sin(4 * Math.PI * freq * t);
      samples[s0 + i] += tone * attack * decay * gain * 0.8;
    }
  }
  return samples;
}

/** A tone sliding between two pitches: [fromHz, toHz, startSec, durationSec, gain]. */
function sweep(samples, [from, to, start, dur, gain]) {
  const s0 = Math.floor(start * RATE);
  const n = Math.floor(dur * RATE);
  let phase = 0;
  for (let i = 0; i < n && s0 + i < samples.length; i++) {
    const k = i / n;
    phase += (2 * Math.PI * from * (to / from) ** k) / RATE;
    samples[s0 + i] += Math.sin(phase) * Math.min(1, i / RATE / 0.003) * (1 - k) ** 1.6 * gain;
  }
  return samples;
}

/** A soft burst of noise, the slap in a punch: [startSec, durationSec, gain, softness 0-1]. */
function slap(samples, [start, dur, gain, soft]) {
  const s0 = Math.floor(start * RATE);
  const n = Math.floor(dur * RATE);
  let seed = 1234567;
  let last = 0;
  for (let i = 0; i < n && s0 + i < samples.length; i++) {
    // Seeded, so the files come out the same on every machine.
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    last = last * soft + ((seed / 0x3fffffff) - 1) * (1 - soft);
    samples[s0 + i] += last * (1 - i / n) ** 2.2 * gain;
  }
  return samples;
}

/** Rounds the peaks off, which also gives a low thump the overtones a phone speaker can play. */
function punchy(samples, peak) {
  let max = 0;
  for (let i = 0; i < samples.length; i++) {
    samples[i] = Math.tanh(samples[i] * 2.2);
    max = Math.max(max, Math.abs(samples[i]));
  }
  return samples.map((v) => (v / max) * peak);
}

const mixed = (a, b) => a.map((v, i) => Math.max(-0.95, Math.min(0.95, v * 0.8 + (b[i] ?? 0) * 0.8)));

const silence = (sec) => new Float32Array(Math.ceil(sec * RATE));

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-1, Math.min(1, v)) * 32767, i * 2));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

const sounds = {
  tick: render([[880, 0, 0.09]], 0.12),
  go: render([[1320, 0, 0.28, 0.7]], 0.32),
  done: render([[660, 0, 0.1], [990, 0.09, 0.16]], 0.28),
  rest: render([[523, 0, 0.32, 0.5]], 0.36),
  /** There and back again: time to change sides. */
  switch: render([[988, 0, 0.13, 0.55], [659, 0.13, 0.13, 0.55], [988, 0.3, 0.13, 0.55], [659, 0.43, 0.3, 0.6]], 0.76),
  finish: render([[660, 0, 0.14], [880, 0.12, 0.14], [1320, 0.24, 0.4, 0.7]], 0.7),
  /** One finished movement lands on the monster. */
  hit: punchy(slap(sweep(silence(0.2), [420, 120, 0, 0.16, 0.5]), [0, 0.05, 0.6, 0.45]), 0.62),
  /** The same blow, but it rings. */
  crit: mixed(punchy(slap(sweep(silence(0.55), [620, 90, 0, 0.2, 0.7]), [0, 0.07, 0.8, 0.35]), 0.66), render([[1568, 0.03, 0.4, 0.34], [2093, 0.09, 0.42, 0.3]], 0.55)),
  /** The last punch, a wobbly fall and a thud. */
  ko: punchy(
    slap(
      sweep(slap(sweep(sweep(silence(1.15), [540, 90, 0, 0.32, 0.62]), [1180, 210, 0.3, 0.52, 0.2]), [0, 0.1, 0.8, 0.45]), [190, 70, 0.84, 0.24, 0.6]),
      [0.84, 0.08, 0.6, 0.7],
    ),
    0.72,
  ),
  /** A coin of some value, set down on the podium. */
  medal: render([[988, 0, 0.16, 0.5], [1319, 0.09, 0.6, 0.55], [1976, 0.12, 0.5, 0.22]], 0.75),
  /** A sticker, pressed on with a thumb. */
  pop: punchy(slap(sweep(silence(0.14), [300, 760, 0, 0.09, 0.6]), [0.055, 0.03, 0.4, 0.3]), 0.5),
  pb: render([[523, 0, 0.12], [659, 0.1, 0.12], [784, 0.2, 0.12], [1047, 0.3, 0.5, 0.7]], 0.85),
};

for (const [name, samples] of Object.entries(sounds)) {
  writeFileSync(join(out, `${name}.wav`), wav(samples));
  console.log(`assets/sounds/${name}.wav`);
}
