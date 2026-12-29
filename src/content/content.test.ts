import test from 'node:test';
import assert from 'node:assert/strict';
import { rulesFor, versionIdentity } from '../db/contentSync';
import type { PartialKey, WorkoutStructure } from '../domain/types';
import { limitSwaps, limitedShare, withSwaps } from '../domain/body';
import { isNeckFriendly } from '../domain/neck';
import { CHANGEOVER_SEC, hasPace, secondsPerRep } from '../domain/pace';
import { estimateStructureMinutes, estimateStructureSeconds } from '../engine/workoutEngine';
import { CAST } from '../monsters/cast';
import legacyStructures from './__fixtures__/legacy-structures.json';
import shippedStructures from './__fixtures__/shipped-structures.json';
import { DAILIES } from './dailies';
import { BANTER, COACH_CARD, MONSTER_CARDS, banter, monsterCard } from './monsters';
import { insideOf, movesOf } from './moves';
import { EXERCISE_SEEDS, PARTIAL_FRACTIONS, PROGRAM_SEEDS, WORKOUT_SEEDS, isTimeBoxed, scaleStructure } from './seed';
import { EQUIPMENT, EXERCISE_CATEGORIES, MUSCLES, type EquipmentId } from './types';

const FOCUSES = [
  'full_body',
  'core',
  'cardio',
  'lower',
  'upper',
  'conditioning',
  'mixed',
  'strength_endurance',
  'explosive',
  'low_impact',
  'mobility',
];
const DIFFICULTIES = ['beginner', 'intermediate', 'advanced', 'elite'];
const TIERS = ['foundation', 'standard', 'advanced', 'elite'];
const KINDS = ['benchmark', 'warmup', 'cooldown', 'flow'];
const PARTIAL_KEYS: PartialKey[] = ['full', 'three_quarter', 'half', 'quarter'];
const FREE_EQUIPMENT = new Set<EquipmentId>(['bodyweight', 'mat']);

const exercises = new Map(EXERCISE_SEEDS.map((e) => [e.id, e]));
const workouts = new Map(WORKOUT_SEEDS.map((w) => [w.id, w]));
const kindOf = (w: (typeof WORKOUT_SEEDS)[number]) => w.kind ?? 'benchmark';

function duplicates(values: string[]): string[] {
  const seen = new Set<string>();
  return values.filter((v) => (seen.has(v) ? true : (seen.add(v), false)));
}

function allSteps(structure: WorkoutStructure) {
  return structure.rounds.flatMap((r) => r.steps);
}

/** Equipment the workout's exercises need, minus what every athlete has. */
function neededEquipment(structure: WorkoutStructure): Set<EquipmentId> {
  const out = new Set<EquipmentId>();
  for (const step of allSteps(structure)) {
    for (const eq of exercises.get(step.exerciseId)?.equipment ?? []) out.add(eq);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Exercises
// ---------------------------------------------------------------------------

test('exercise ids and names are unique', () => {
  assert.deepEqual(duplicates(EXERCISE_SEEDS.map((e) => e.id)), []);
  assert.deepEqual(duplicates(EXERCISE_SEEDS.map((e) => e.name.toLowerCase())), []);
});

test('exercise metadata is canonical and complete', () => {
  for (const e of EXERCISE_SEEDS) {
    const where = `exercise ${e.id}`;
    assert.match(e.id, /^[a-z0-9]+(-[a-z0-9]+)*$/, where);
    assert.equal(e.visualAsset, `exercises/${e.id}`, where);
    for (const field of ['name', 'description', 'instructions', 'startPosition', 'movementSequence'] as const) {
      assert.ok(e[field].trim().length > 0, `${where}: empty ${field}`);
    }
    assert.ok(e.cues.length >= 2 && e.cues.length <= 4, `${where}: needs 2-4 cues`);
    assert.ok(e.mistakes.length >= 1 && e.mistakes.length <= 3, `${where}: needs 1-3 mistakes`);
    assert.ok(e.primaryMuscles.length > 0, `${where}: no primary muscle`);
    for (const m of [...e.primaryMuscles, ...e.secondaryMuscles]) {
      assert.ok((MUSCLES as readonly string[]).includes(m), `${where}: unknown muscle "${m}"`);
    }
    assert.deepEqual(duplicates([...e.primaryMuscles, ...e.secondaryMuscles]), [], `${where}: muscle listed twice`);
    assert.ok((EXERCISE_CATEGORIES as readonly string[]).includes(e.category), `${where}: unknown category "${e.category}"`);
    assert.ok(e.equipment.length > 0, `${where}: no equipment`);
    for (const eq of e.equipment) {
      assert.ok((EQUIPMENT as readonly string[]).includes(eq), `${where}: unknown equipment "${eq}"`);
    }
    assert.ok(['low', 'medium', 'high'].includes(e.impactLevel), where);
  }
});

test('easier/harder links exist and form acyclic progressions', () => {
  // Edge easier -> harder, from both directions of linking.
  const harderOf = new Map<string, Set<string>>();
  const addEdge = (easy: string, hard: string) => {
    if (!harderOf.has(easy)) harderOf.set(easy, new Set());
    harderOf.get(easy)!.add(hard);
  };
  for (const e of EXERCISE_SEEDS) {
    for (const link of [e.easierVariantId, e.harderVariantId]) {
      if (link === undefined) continue;
      assert.ok(exercises.has(link), `${e.id}: links to unknown exercise "${link}"`);
      assert.notEqual(link, e.id, `${e.id}: links to itself`);
    }
    assert.ok(!e.easierVariantId || e.easierVariantId !== e.harderVariantId, `${e.id}: same easier and harder variant`);
    if (e.easierVariantId) addEdge(e.easierVariantId, e.id);
    if (e.harderVariantId) addEdge(e.id, e.harderVariantId);
  }

  const state = new Map<string, 'visiting' | 'done'>();
  const visit = (id: string, path: string[]) => {
    if (state.get(id) === 'done') return;
    assert.notEqual(state.get(id), 'visiting', `progression cycle: ${[...path, id].join(' -> ')}`);
    state.set(id, 'visiting');
    for (const next of harderOf.get(id) ?? []) visit(next, [...path, id]);
    state.set(id, 'done');
  };
  for (const e of EXERCISE_SEEDS) visit(e.id, []);
});

// ---------------------------------------------------------------------------
// Workouts
// ---------------------------------------------------------------------------

test('workout ids, slugs and names are unique and consistent', () => {
  assert.deepEqual(duplicates(WORKOUT_SEEDS.map((w) => w.id)), []);
  assert.deepEqual(duplicates(WORKOUT_SEEDS.map((w) => w.slug)), []);
  assert.deepEqual(duplicates(WORKOUT_SEEDS.map((w) => w.name)), []);
  for (const w of WORKOUT_SEEDS) {
    assert.equal(w.id, `w-${w.slug}`, w.id);
    assert.match(w.slug, /^[a-z]+(-[a-z]+)*$/, w.id);
    assert.equal(w.name, w.name.toUpperCase(), `${w.id}: name should be uppercase`);
  }
});

test('workout metadata is canonical', () => {
  for (const w of WORKOUT_SEEDS) {
    const where = `workout ${w.id}`;
    assert.ok(FOCUSES.includes(w.focus), `${where}: unknown focus "${w.focus}"`);
    assert.ok(DIFFICULTIES.includes(w.difficulty), where);
    assert.ok(TIERS.includes(w.progressionTier), `${where}: unknown tier "${w.progressionTier}"`);
    assert.ok(KINDS.includes(kindOf(w)), where);
    assert.match(w.identityColor, /^#[0-9A-Fa-f]{6}$/, where);
    assert.equal([...w.symbol].length, 1, `${where}: symbol should be a single glyph`);
    assert.ok(w.description && w.description.trim().length > 0, `${where}: missing description`);
    assert.equal(w.format, w.structure.format, `${where}: format differs from structure.format`);
    assert.ok(w.equipment.length > 0, `${where}: no equipment`);
    for (const eq of w.equipment) assert.ok((EQUIPMENT as readonly string[]).includes(eq), `${where}: unknown equipment "${eq}"`);
    assert.deepEqual(duplicates(w.equipment), [], where);
    if (kindOf(w) !== 'benchmark') assert.equal(w.focus, 'mobility', `${where}: warm-ups and cool-downs focus on mobility`);
  }
});

test('every referenced exercise exists', () => {
  for (const w of WORKOUT_SEEDS) {
    for (const step of allSteps(w.structure)) {
      assert.ok(exercises.has(step.exerciseId), `${w.id}: unknown exercise "${step.exerciseId}"`);
    }
  }
});

test('workout equipment covers what its exercises need', () => {
  for (const w of WORKOUT_SEEDS) {
    const needed = neededEquipment(w.structure);
    for (const eq of needed) {
      if (FREE_EQUIPMENT.has(eq)) continue;
      assert.ok(w.equipment.includes(eq), `${w.id}: needs "${eq}" but lists [${w.equipment.join(', ')}]`);
    }
    for (const eq of w.equipment) {
      if (eq === 'bodyweight') continue;
      assert.ok(needed.has(eq), `${w.id}: lists "${eq}" but no exercise uses it`);
    }
    if (w.equipment.includes('bodyweight')) assert.equal(w.equipment.length, 1, `${w.id}: "bodyweight" means no equipment`);
  }
});

test('structures satisfy their format requirements', () => {
  for (const w of WORKOUT_SEEDS) {
    const s = w.structure;
    const where = `workout ${w.id}`;
    assert.ok(s.rounds.length > 0, `${where}: no rounds`);
    s.rounds.forEach((round, i) => {
      assert.ok(round.steps.length > 0, `${where}: round ${i + 1} is empty`);
      if (s.format !== 'intervals' && s.format !== 'emom' && s.format !== 'tabata') assert.equal(round.roundNumber, i + 1, `${where}: round numbers out of order`);
    });

    for (const step of allSteps(s)) {
      const hasReps = (step.reps ?? 0) > 0;
      const hasDuration = (step.durationSec ?? 0) > 0;
      if (s.format === 'intervals' || s.format === 'tabata') {
        assert.ok(hasDuration || (s.intervalWorkSec ?? 0) > 0, `${where}: interval step "${step.exerciseId}" has no duration`);
        if (step.durationSec !== undefined && s.intervalWorkSec !== undefined) {
          assert.equal(step.durationSec, s.intervalWorkSec, `${where}: step duration differs from intervalWorkSec`);
        }
      } else {
        assert.ok(hasReps || hasDuration, `${where}: step "${step.exerciseId}" needs reps or durationSec`);
      }
      if (s.format === 'emom') assert.ok(hasReps, `${where}: EMOM steps need reps`);
      if (s.format === 'death_by') assert.ok(hasReps && !hasDuration, `${where}: Death by steps need base reps`);
    }

    switch (s.format) {
      case 'amrap':
        assert.ok((s.timeCapSec ?? 0) > 0, `${where}: AMRAP needs timeCapSec`);
        break;
      case 'intervals':
        assert.ok((s.intervalRounds ?? 0) > 0, `${where}: intervals need intervalRounds`);
        assert.ok((s.intervalWorkSec ?? 0) > 0, `${where}: intervals need intervalWorkSec`);
        assert.ok(s.intervalRounds! >= allSteps(s).length, `${where}: some interval steps never run`);
        break;
      case 'emom': {
        assert.ok((s.intervalRounds ?? 0) > 0, `${where}: EMOM needs intervalRounds`);
        const windowSec = s.intervalWorkSec ?? 60;
        for (const round of s.rounds) {
          const workSec = round.steps.reduce((sum, st) => sum + (st.reps ?? 0) * 3 + (st.durationSec ?? 0), 0);
          assert.ok(workSec < windowSec, `${where}: EMOM minute ${round.roundNumber} leaves no rest (${workSec}s of work)`);
        }
        break;
      }
      case 'tabata':
        assert.ok((s.intervalWorkSec ?? 20) >= 10 && (s.intervalWorkSec ?? 20) <= 60, `${where}: Tabata work interval out of range`);
        assert.ok((s.intervalRounds ?? 8) >= 4, `${where}: a Tabata block needs at least 4 intervals`);
        break;
      case 'death_by': {
        const windowSec = s.intervalWorkSec ?? 60;
        const base = allSteps(s).reduce((sum, st) => sum + (st.reps ?? 0) * 3, 0);
        assert.ok(base * 3 < windowSec, `${where}: Death by is over by minute 3 (${base}s of work per rep step)`);
        assert.ok((s.intervalRounds ?? 20) >= 8, `${where}: Death by needs room to run`);
        break;
      }
      default:
        if (s.restBetweenRoundsSec !== undefined) assert.ok(s.restBetweenRoundsSec > 0, where);
    }
  }
});

test('minutes come from a real pace, and the short sessions are short', () => {
  for (const w of WORKOUT_SEEDS) {
    const where = `workout ${w.id}`;
    for (const step of allSteps(w.structure)) if (step.reps) assert.ok(hasPace(step.exerciseId), `${where}: no pace for ${step.exerciseId}`);
    assert.ok(w.estimatedMinutesMin > 0 && w.estimatedMinutesMin <= w.estimatedMinutesMax, `${where}: bad range`);
    assert.ok(w.estimatedMinutesMax <= 30, `${where}: ${w.estimatedMinutesMax} minutes is not a morning workout`);
    if (kindOf(w) === 'warmup') assert.ok(w.estimatedMinutesMin >= 4 && w.estimatedMinutesMax <= 8, `${where}: warm-ups run 4-8 min`);
    if (kindOf(w) === 'cooldown') assert.ok(w.estimatedMinutesMin >= 5 && w.estimatedMinutesMax <= 10, `${where}: cool-downs run 5-10 min`);
    if (kindOf(w) === 'flow') assert.ok(w.estimatedMinutesMin >= 8 && w.estimatedMinutesMax <= 15, `${where}: flows run 8-15 min`);
  }
});

test('every size of a workout is really that much of it', () => {
  const seconds = (s: WorkoutStructure) => estimateStructureSeconds(s, secondsPerRep, CHANGEOVER_SEC);
  for (const w of WORKOUT_SEEDS) {
    // A Death by lasts until you miss; its sizes only cap it.
    if (w.format === 'death_by') continue;
    const full = seconds(w.structure);
    const [three, half, quarter] = [0.75, 0.5, 0.25].map((f) => seconds(scaleStructure(w.structure, f)) / full);
    assert.ok(three <= 0.9 && three >= 0.6, `${w.slug}: 3/4 is ${three.toFixed(2)}`);
    assert.ok(half <= 0.62 && half >= 0.38, `${w.slug}: 1/2 is ${half.toFixed(2)}`);
    assert.ok(quarter <= 0.4 && quarter > 0.1, `${w.slug}: 1/4 is ${quarter.toFixed(2)}`);
    assert.ok(three > half && half > quarter, `${w.slug}: sizes do not shrink`);
  }
  // A countdown still reaches zero, and still dances.
  const midnight = scaleStructure(workouts.get('w-midnight')!.structure, 0.5);
  assert.equal(midnight.rounds[0].steps[0].reps, 7);
  assert.equal(midnight.rounds.at(-1)!.steps.at(-1)!.exerciseId, 'victory-dance');
  assert.deepEqual(midnight.rounds.map((r) => r.roundNumber), [1, 2, 3, 4, 5, 6, 7]);
});

test('legacy benchmark structures never change', () => {
  const legacy = legacyStructures as Record<string, string>;
  assert.equal(Object.keys(legacy).length, 31);
  for (const [id, json] of Object.entries(legacy)) {
    const w = workouts.get(id);
    assert.ok(w, `legacy workout ${id} is missing`);
    assert.equal(JSON.stringify(w?.structure), json, `${id}: structure changed; personal bests depend on it`);
  }
});

test('nothing that shipped by 1.6.0 is a different workout now', () => {
  const shipped = Object.entries(shippedStructures as Record<string, string>);
  assert.equal(shipped.length, 157);
  for (const [id, identity] of shipped) {
    const w = workouts.get(id);
    assert.ok(w, `${id} is missing`);
    assert.equal(versionIdentity(w.structure, rulesFor(w.structure.format).scoring), identity, `${id}: a new version would hide everybody's personal bests`);
  }
});

// ---------------------------------------------------------------------------
// Programs
// ---------------------------------------------------------------------------

test('program ids are unique and consistent', () => {
  assert.deepEqual(duplicates(PROGRAM_SEEDS.map((p) => p.id)), []);
  assert.deepEqual(duplicates(PROGRAM_SEEDS.map((p) => p.slug)), []);
  for (const p of PROGRAM_SEEDS) {
    assert.equal(p.id, `p-${p.slug}`, p.id);
    assert.ok(DIFFICULTIES.includes(p.level), p.id);
    assert.match(p.identityColor, /^#[0-9A-Fa-f]{6}$/, p.id);
    assert.ok(p.tagline.trim() && p.description.trim(), `${p.id}: missing copy`);
  }
});

test('program sessions reference benchmarks and fill every week', () => {
  for (const p of PROGRAM_SEEDS) {
    const where = `program ${p.id}`;
    assert.ok(p.weeks > 0 && p.daysPerWeek > 0, where);
    for (const s of p.sessions) {
      const w = workouts.get(s.workoutId);
      assert.ok(w, `${where}: unknown workout "${s.workoutId}"`);
      assert.equal(w && kindOf(w), 'benchmark', `${where}: ${s.workoutId} is not a benchmark`);
      assert.ok(Number.isInteger(s.week) && s.week >= 1 && s.week <= p.weeks, `${where}: week ${s.week} out of range`);
      assert.ok(Number.isInteger(s.day) && s.day >= 1 && s.day <= p.daysPerWeek, `${where}: day ${s.day} out of range`);
      if (s.partialKey !== undefined) assert.ok(PARTIAL_KEYS.includes(s.partialKey), where);
      assert.ok(s.note && s.note.trim().length > 0, `${where}: week ${s.week} day ${s.day} has no note`);
    }
    for (let week = 1; week <= p.weeks; week++) {
      const days = p.sessions.filter((s) => s.week === week).map((s) => s.day).sort((a, b) => a - b);
      assert.deepEqual(days, Array.from({ length: p.daysPerWeek }, (_, i) => i + 1), `${where}: week ${week} days`);
    }
  }
});

test('partial sessions actually reduce volume', () => {
  for (const p of PROGRAM_SEEDS) {
    for (const s of p.sessions) {
      if (!s.partialKey || s.partialKey === 'full') continue;
      const w = workouts.get(s.workoutId)!;
      const fraction = PARTIAL_FRACTIONS.find((f) => f.key === s.partialKey)!.fraction;
      const scaled = scaleStructure(w.structure, fraction);
      assert.ok(
        estimateStructureMinutes(scaled) < estimateStructureMinutes(w.structure),
        `${p.id}: ${s.partialKey} ${s.workoutId} is not shorter than the full workout`,
      );
      // Time-boxed partials shorten the clock but keep every movement.
      if (isTimeBoxed(w.format)) {
        assert.equal(scaled.rounds.length, w.structure.rounds.length, `${p.id}: partial ${w.format} ${s.workoutId} dropped movements`);
      }
    }
  }
});

test('every program rematches a week-1 benchmark in its final week', () => {
  for (const p of PROGRAM_SEEDS) {
    const key = (s: (typeof p.sessions)[number]) => `${s.workoutId}:${s.partialKey ?? 'full'}`;
    const first = new Set(p.sessions.filter((s) => s.week === 1).map(key));
    const last = p.sessions.filter((s) => s.week === p.weeks).map(key);
    assert.ok(last.some((k) => first.has(k)), `${p.id}: nothing from week 1 is re-tested in week ${p.weeks}`);
    // The program page promises this one by name.
    const finale = p.sessions[p.sessions.length - 1];
    assert.ok(finale.week === p.weeks && p.sessions.some((s) => s.week === 1 && s.workoutId === finale.workoutId), `${p.id}: ${finale.workoutId} is a stranger in the last session`);
  }
});

test('program equipment is exactly what its workouts need', () => {
  for (const p of PROGRAM_SEEDS) {
    const needed = new Set<string>();
    for (const s of p.sessions) {
      for (const eq of workouts.get(s.workoutId)!.equipment) if (!FREE_EQUIPMENT.has(eq)) needed.add(eq);
    }
    assert.deepEqual([...p.equipment].sort(), [...needed].sort(), p.id);
  }
});

test('every size of a time-boxed workout keeps all of its movements', () => {
  for (const w of WORKOUT_SEEDS) {
    if (!isTimeBoxed(w.format)) continue;
    const ids = new Set(w.structure.rounds.flatMap((r) => r.steps.map((st) => st.exerciseId)));
    for (const f of PARTIAL_FRACTIONS) {
      const scaled = scaleStructure(w.structure, f.fraction);
      const kept = new Set(scaled.rounds.flatMap((r) => r.steps.map((st) => st.exerciseId)));
      assert.deepEqual([...kept].sort(), [...ids].sort(), `${w.slug} ${f.key}`);
    }
  }
});

test('workout notes are short single lines', () => {
  for (const w of WORKOUT_SEEDS) {
    for (const n of w.notes ?? []) {
      assert.ok(n.trim().length > 0 && n.length <= 240 && !n.includes('\n'), `${w.id}: note "${n.slice(0, 30)}…"`);
    }
  }
});

test('the neck collection has warm-ups, workouts and cool-downs, and no high impact or neck loading', () => {
  const neck = WORKOUT_SEEDS.filter((w) => w.collection === 'neck');
  assert.deepEqual([...new Set(neck.map(kindOf))].sort(), ['benchmark', 'cooldown', 'warmup']);
  for (const w of neck) {
    assert.ok(isNeckFriendly(w.structure), `${w.id} loads the neck`);
    for (const step of allSteps(w.structure)) assert.notEqual(exercises.get(step.exerciseId)?.impactLevel, 'high', `${w.id}: ${step.exerciseId} is high impact`);
  }
});

test('the combat collection climbs from a first class to an elite strength session', () => {
  const combat = WORKOUT_SEEDS.filter((w) => w.collection === 'combat');
  assert.deepEqual([...new Set(combat.map(kindOf))].sort(), ['benchmark', 'cooldown', 'warmup']);
  const main = combat.filter((w) => kindOf(w) === 'benchmark');
  // The Combat tab lists them in this order, so the levels must never step back.
  const levels = main.map((w) => DIFFICULTIES.indexOf(w.difficulty));
  assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
  assert.equal(new Set(levels).size, DIFFICULTIES.length, 'every level has something to fight');

  // Strength work first: every main workout loads the legs or the arms, and most rest between sets.
  const strength = new Set(['push', 'pull', 'squat', 'lunge', 'hinge']);
  const loaded = (id: string) => strength.has(exercises.get(id)?.category ?? '') || ['horse-stance', 'horse-stance-punch', 'squat-uppercut'].includes(id);
  for (const w of main) assert.ok(allSteps(w.structure).some((s) => loaded(s.exerciseId)), `${w.id} has no strength movement`);

  // Every fight move is used somewhere, and every workout has at least one.
  const fight = EXERCISE_SEEDS.filter((e) => e.category === 'combat').map((e) => e.id);
  const used = new Set(combat.flatMap((w) => allSteps(w.structure).map((s) => s.exerciseId)));
  assert.deepEqual(fight.filter((id) => !used.has(id)), []);
  for (const w of main) assert.ok(allSteps(w.structure).some((s) => fight.includes(s.exerciseId)), `${w.id} has no fight move`);
});

test('the standing collection never lies down, never jumps, and has somebody for every kind of day', () => {
  const standing = WORKOUT_SEEDS.filter((w) => w.collection === 'standing');
  assert.deepEqual([...new Set(standing.map(kindOf))].sort(), ['benchmark', 'cooldown', 'flow', 'warmup']);
  for (const w of standing) {
    assert.deepEqual(w.equipment, ['bodyweight'], `${w.id}: a chair and a wall is all it takes`);
    assert.equal(w.difficulty, 'beginner', w.id);
    // As written for knees, hips, back, ankles, wrists, and for anybody who stays off the floor or steady on their feet.
    const limits = { areas: ['wrists', 'back', 'hips', 'knees', 'ankles'] as const, needs: ['quiet', 'floor', 'senior', 'pressure', 'dizzy'] as const };
    assert.equal(limitedShare(w.structure, { areas: [...limits.areas], needs: [...limits.needs] }), 0, w.id);
    assert.ok(limitedShare(w.structure, { areas: [], needs: ['pregnant'] }) <= 0.34, `${w.id} while pregnant`);
    if (kindOf(w) !== 'benchmark') assert.ok(isNeckFriendly(w.structure), w.id);
  }
  // CUCKOO is a clock: everything comes in dozens.
  for (const step of allSteps(workouts.get('w-cuckoo')!.structure)) assert.equal((step.reps ?? step.durationSec)! % 12, 0, step.exerciseId);
});

test('HUNDRED asks for exactly one hundred of everything', () => {
  const totals = new Map<string, number>();
  for (const step of allSteps(workouts.get('w-hundred')!.structure)) totals.set(step.exerciseId, (totals.get(step.exerciseId) ?? 0) + (step.reps ?? 0));
  assert.deepEqual([...totals.values()], [100, 100, 100, 100]);
});

// ---------------------------------------------------------------------------
// Monsters and the daily workouts
// ---------------------------------------------------------------------------

test('every workout has a monster with a drawing, a name, a taunt and a way to beat it', () => {
  const slugs = WORKOUT_SEEDS.map((w) => w.slug).sort();
  assert.deepEqual(Object.keys(MONSTER_CARDS).sort(), slugs);
  assert.deepEqual(Object.keys(CAST).sort(), slugs);
  const cards = Object.entries(MONSTER_CARDS);
  assert.deepEqual(duplicates(cards.map(([, c]) => c.species)), []);
  assert.deepEqual(duplicates(cards.map(([, c]) => c.taunt)), []);
  assert.deepEqual(duplicates(cards.map(([, c]) => c.tip)), []);
  for (const [slug, c] of cards) {
    assert.ok(c.species.length > 0 && c.species.length <= 34, `${slug}: species`);
    assert.ok(c.taunt.length > 0 && c.taunt.length <= 64, `${slug}: taunt`);
    assert.ok(c.tip.length >= 20 && c.tip.length <= 130, `${slug}: tip`);
  }
});

test('the line under a monster names the moves in it, traded ones included', () => {
  const { id, structure } = WORKOUT_SEEDS.find((w) => w.slug === 'tempest')!;
  const line = movesOf(structure);
  assert.equal(insideOf(id)?.moves, line);
  assert.equal(new Set(line.split(', ')).size, line.split(', ').length, 'each of them once');
  const swaps = limitSwaps(structure, { areas: ['knees', 'wrists'], needs: ['quiet'] }, []);
  assert.ok(Object.keys(swaps).length > 0);
  const traded = movesOf(withSwaps(structure, swaps)).split(', ');
  for (const [from, to] of Object.entries(swaps)) {
    assert.ok(!traded.includes(exercises.get(from)!.name), `${from} was traded`);
    assert.ok(traded.includes(exercises.get(to)!.name), `${to} came instead`);
  }
});

test('a workout from the coach never says the athlete made it', () => {
  for (const id of ['coach-1', 'coach-2', 'coach-0b7c']) assert.deepEqual(monsterCard(id), COACH_CARD);
  assert.notDeepEqual(monsterCard('c-abc'), COACH_CARD);
  assert.doesNotMatch(Object.values(COACH_CARD).join(' '), /you (made|wrote|built)|your own/i);
});

test('custom workouts get a card of their own that never changes', () => {
  const card = monsterCard('w-custom-abc');
  assert.ok(card.species && card.taunt && card.tip);
  assert.deepEqual(monsterCard('w-custom-abc'), card);
  assert.equal(monsterCard('w-keel').species, MONSTER_CARDS.keel.species);
});

test('battle lines are short, unique and repeatable', () => {
  const lines = Object.values(BANTER).flat() as string[];
  assert.deepEqual(duplicates(lines), []);
  for (const line of lines) assert.ok(line.length <= 52, line);
  assert.equal(banter('rest', 'session-1:2'), banter('rest', 'session-1:2'));
  assert.equal(banter('ko', 0), BANTER.ko[0]);
  assert.equal(banter('ko', BANTER.ko.length + 1), BANTER.ko[1]);
});

test('daily workouts are kind to the neck, quiet, and need a mat and a band at most', () => {
  assert.ok(DAILIES.length >= 30);
  for (const w of DAILIES) {
    assert.ok(isNeckFriendly(w.structure), `${w.slug} loads the neck`);
    for (const eq of w.equipment) assert.ok(['bodyweight', 'mat', 'band'].includes(eq), `${w.slug} needs ${eq}`);
    for (const step of allSteps(w.structure)) assert.notEqual(exercises.get(step.exerciseId)?.impactLevel, 'high', `${w.slug}: ${step.exerciseId}`);
    assert.ok((w.notes?.length ?? 0) > 0 && w.description, `${w.slug}: copy`);
  }
});
