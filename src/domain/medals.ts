import { type EngineEvent, advanceRep, buildRounds, completeStep, createActiveState, getCurrentExercise, isTimedIntervals, scoringFor, startWorkout, tick } from '../engine/workoutEngine';
import { CHANGEOVER_SEC, hasPace, isControlled, secondsPerRep } from './pace';
import type { OpponentCheckpoint } from './rematch';
import { isPbEligible } from './rematch';
import type { ScoreLike, ScoreType, SessionRoundState, WorkoutStructure } from './types';

/**
 * Bronze, silver and gold for every fight, worked out from the workout itself: the same rep paces
 * that tell how long it takes, sped up a little for each medal. Nothing is stored, so every size,
 * every homemade workout and every old result has medals too.
 */
export type Medal = 'bronze' | 'silver' | 'gold';
export const MEDALS: readonly Medal[] = ['bronze', 'silver', 'gold'];
export const MEDAL_RANK: Record<Medal, number> = { bronze: 1, silver: 2, gold: 3 };

export interface MedalTargets {
  /** 'time': seconds to finish within. 'reps': reps to reach. */
  type: ScoreType;
  bronze: number;
  silver: number;
  gold: number;
}

/** Share of the steady pace a rep may take, in a short fight and in a long one. */
const PACE: Record<Medal, readonly [short: number, long: number]> = {
  gold: [0.7, 0.8],
  silver: [0.86, 0.94],
  bronze: [1.1, 1.2],
};
/** Slow movements stay slow: a medal asks for no pauses, never for rushed reps. */
const CONTROLLED_PACE: Record<Medal, number> = { gold: 0.95, silver: 1.02, bronze: 1.16 };
/** Minutes of work a "short" fight and a "long" one have. */
const SHORT_SEC = 4 * 60;
const LONG_SEC = 25 * 60;
/** Every window of an EMOM has the same work, so there the medals count the reps that made it. */
const EMOM_SHARE: Record<Medal, number> = { gold: 1, silver: 0.95, bronze: 0.85 };
/** Nobody fills a whole minute of a Death by: the last reps need air too. */
const WINDOW_FILL = 0.9;

/** Only fights have medals. Warm-ups, cool-downs and flows are not in a hurry. */
export const hasMedals = (kind: string | null | undefined): boolean => (kind ?? 'benchmark') === 'benchmark';

type Rate = (exerciseId: string) => number;

/** Seconds of work at a steady pace, before anybody hurries. */
function freeSeconds(rounds: SessionRoundState[]): number {
  return rounds.reduce((sum, r) => sum + r.exercises.reduce((s, e) => s + (e.durationSec ? 0 : e.targetReps * secondsPerRep(e.scaledExerciseId)) + CHANGEOVER_SEC, 0), 0);
}

function shareFor(medal: Medal, workSec: number): number {
  const [short, long] = PACE[medal];
  return short + (long - short) * Math.max(0, Math.min(1, (workSec - SHORT_SEC) / (LONG_SEC - SHORT_SEC)));
}

/** How long this fight keeps you working, which is what decides how much a medal can ask. */
function workSeconds(structure: WorkoutStructure, rounds: SessionRoundState[]): number {
  if (structure.format === 'amrap') return structure.timeCapSec ?? 600;
  if (isTimedIntervals(structure.format)) return rounds.reduce((sum, r) => sum + (r.exercises[0]?.durationSec ?? 0), 0);
  if (structure.format === 'death_by') return 10 * 60;
  return freeSeconds(rounds);
}

interface Tempo {
  rep: Rate;
  changeover: number;
}

function tempoFor(medal: Medal, structure: WorkoutStructure, rounds: SessionRoundState[]): Tempo {
  const share = shareFor(medal, workSeconds(structure, rounds));
  return {
    rep: (id) => secondsPerRep(id) * (isControlled(id) ? CONTROLLED_PACE[medal] : share),
    changeover: CHANGEOVER_SEC * share,
  };
}

const roundTo = (sec: number) => (sec < 120 ? Math.round(sec) : Math.round(sec / 5) * 5);

function timeAt(rounds: SessionRoundState[], tempo: Tempo): number {
  let sec = 0;
  for (const r of rounds) {
    for (const e of r.exercises) sec += (e.durationSec ?? e.targetReps * tempo.rep(e.scaledExerciseId)) + tempo.changeover;
    sec += r.restAfterSec ?? 0;
  }
  return sec;
}

/** AMRAP: reps in the sets finished before the clock runs out. */
function amrapAt(rounds: SessionRoundState[], capSec: number, tempo: Tempo): { sets: number; reps: number } {
  const steps = rounds.flatMap((r) => r.exercises);
  let left = capSec;
  let sets = 0;
  let reps = 0;
  for (let i = 0; steps.length > 0 && i < 5000; i++) {
    const e = steps[i % steps.length];
    const per = tempo.rep(e.scaledExerciseId);
    const cost = (e.durationSec ?? e.targetReps * per) + tempo.changeover;
    if (cost > left) return { sets, reps: sets + (e.durationSec ? 0 : Math.max(0, Math.floor((left - tempo.changeover) / per))) };
    left -= cost;
    sets += e.durationSec ? 0 : e.targetReps;
    reps = sets;
  }
  return { sets, reps };
}

const countable = (e: SessionRoundState['exercises'][number]) => hasPace(e.scaledExerciseId);

/** Intervals: reps that fit in the work, for the movements that have any. */
const intervalReps = (r: SessionRoundState, tempo: Tempo) =>
  r.exercises.reduce((sum, e) => sum + (countable(e) ? Math.max(1, Math.floor((e.durationSec ?? 0) / tempo.rep(e.scaledExerciseId))) : 0), 0);

/** Death by: whole minutes whose work fits. */
function windowsAt(rounds: SessionRoundState[], tempo: Tempo): number {
  let n = 0;
  for (const r of rounds) {
    const work = r.exercises.reduce((sum, e) => sum + e.targetReps * tempo.rep(e.scaledExerciseId) + tempo.changeover, 0);
    if (work > (r.windowSec ?? 60) * WINDOW_FILL) break;
    n += 1;
  }
  return n;
}

const roundReps = (r: SessionRoundState) => r.exercises.reduce((sum, e) => sum + (e.durationSec ? 0 : e.targetReps), 0);

/** Pushes three marks apart when rounding made two of them the same. Null when there is no room. */
function apart(type: ScoreType, gold: number, silver: number, bronze: number): MedalTargets | null {
  if (type === 'time') {
    const s = Math.max(silver, gold + 1);
    return { type, gold, silver: s, bronze: Math.max(bronze, s + 1) };
  }
  if (gold < 3) return null;
  const s = Math.min(silver, gold - 1);
  return { type, gold, silver: s, bronze: Math.max(1, Math.min(bronze, s - 1)) };
}

/** What each medal asks for, or null when the workout has nothing to measure (only holds, say). */
export function medalTargets(structure: WorkoutStructure, swaps: Record<string, string> = {}): MedalTargets | null {
  const rounds = buildRounds(structure, swaps);
  if (rounds.length === 0) return null;
  const tempo = (medal: Medal) => tempoFor(medal, structure, rounds);
  const type = scoringFor(structure.format);

  if (type === 'time') {
    // With nothing but holds there is only one possible time.
    if (!rounds.some((r) => r.exercises.some((e) => !e.durationSec && e.targetReps > 0))) return null;
    const cap = structure.timeCapSec ?? Infinity;
    const at = (medal: Medal) => Math.min(cap, roundTo(timeAt(rounds, tempo(medal))));
    return apart(type, at('gold'), at('silver'), at('bronze'));
  }

  if (structure.format === 'amrap') {
    const cap = structure.timeCapSec ?? 600;
    const [gold, silver, bronze] = (['gold', 'silver', 'bronze'] as const).map((m) => amrapAt(rounds, cap, tempo(m)));
    // Whole sets read best; when the sets are too big to tell the medals apart, single reps do.
    const whole = gold.sets > silver.sets && silver.sets > bronze.sets && bronze.sets > 0;
    return whole ? apart(type, gold.sets, silver.sets, bronze.sets) : apart(type, gold.reps, silver.reps, bronze.reps);
  }

  if (structure.format === 'emom') {
    const total = rounds.reduce((sum, r) => sum + roundReps(r), 0);
    return apart(type, total, Math.ceil(total * EMOM_SHARE.silver), Math.ceil(total * EMOM_SHARE.bronze));
  }

  if (structure.format === 'death_by') {
    // Whole minutes, and never the same minute twice: a small size runs out of them.
    const gold = Math.max(1, windowsAt(rounds, tempo('gold')));
    const silver = Math.max(1, Math.min(gold - 1, windowsAt(rounds, tempo('silver'))));
    const bronze = Math.max(1, Math.min(silver - 1, windowsAt(rounds, tempo('bronze'))));
    const at = (windows: number) => rounds.slice(0, windows).reduce((sum, r) => sum + roundReps(r), 0);
    return apart(type, at(gold), at(silver), at(bronze));
  }

  const at = (medal: Medal) => rounds.reduce((sum, r) => sum + intervalReps(r, tempo(medal)), 0);
  return apart(type, at('gold'), at('silver'), at('bronze'));
}

/** The best medal a score is worth. */
export function medalFor(score: ScoreLike, targets: MedalTargets | null): Medal | null {
  if (!targets || !isPbEligible(score) || score.scoreType !== targets.type) return null;
  const has = (medal: Medal) => (targets.type === 'time' ? Math.floor(score.completionMs / 1000) <= targets[medal] : (score.scoreReps ?? 0) >= targets[medal]);
  return has('gold') ? 'gold' : has('silver') ? 'silver' : has('bronze') ? 'bronze' : null;
}

export const betterMedal = (a: Medal | null, b: Medal | null): Medal | null => (!a ? b : !b ? a : MEDAL_RANK[a] >= MEDAL_RANK[b] ? a : b);

/** The medal to go for next, or null once gold is in. */
export function nextMedal(best: Medal | null): Medal | null {
  return best === 'gold' ? null : best === 'silver' ? 'gold' : best === 'bronze' ? 'silver' : 'bronze';
}

/** How far a score is from a medal: seconds to shave off or reps to add. */
export function missingFor(score: ScoreLike, targets: MedalTargets, medal: Medal): number {
  return targets.type === 'time' ? Math.max(0, Math.floor(score.completionMs / 1000) - targets[medal]) : Math.max(0, targets[medal] - (score.scoreReps ?? 0));
}

/**
 * The checkpoints of somebody who wins this medal with nothing to spare: a rival for the days
 * when there is no past you to race. It walks through the real engine, so its telemetry has the
 * same keys as a recorded session.
 */
export function medalPacer(structure: WorkoutStructure, medal: Medal, swaps: Record<string, string> = {}): OpponentCheckpoint[] {
  const targets = medalTargets(structure, swaps);
  if (!targets) return [];
  const tempo = tempoFor(medal, structure, buildRounds(structure, swaps));
  const out: OpponentCheckpoint[] = [];
  let { state } = startWorkout(createActiveState('', '', '', 'full', 'rx', structure, { swaps }));
  let at = 0;
  const emom = structure.format === 'emom';
  // Counting intervals and windows, a silver pacer loses its reps evenly, not all at the end.
  let banked = 0;
  let owed = 0;

  for (let guard = 0; guard < 5000 && state.phase !== 'completed'; guard++) {
    const ex = getCurrentExercise(state);
    let events: EngineEvent[];
    if (state.phase === 'rest') {
      at = state.restEndsAtMs ?? at;
      ({ state, events } = tick(state, at));
    } else if (ex?.durationSec) {
      if (countable(ex) && targets.type === 'reps') state = advanceRep(state, Math.max(1, Math.floor(ex.durationSec / tempo.rep(ex.scaledExerciseId))));
      at = (state.stepStartedAtMs ?? 0) + ex.durationSec * 1000;
      ({ state, events } = tick(state, at));
    } else {
      const reps = ex?.targetReps ?? 0;
      at += (reps * tempo.rep(ex?.scaledExerciseId ?? '') + tempo.changeover) * 1000;
      ({ state, events } = completeStep(state, at));
      if (state.phase !== 'completed' && events.length === 0) break;
    }
    for (const e of events) {
      if (e.type !== 'Checkpoint' || e.kind === 'cap') continue;
      let reps = e.reps;
      if (emom) {
        owed = e.reps * EMOM_SHARE[medal];
        banked = Math.max(banked, Math.ceil(owed));
        reps = banked;
      }
      out.push({ checkpointKey: e.key, label: e.label, elapsedActiveMs: Math.round(e.atMs), reps });
    }
    // One more minute would be worth more than this medal.
    if (structure.format === 'death_by' && (state.totalReps ?? 0) >= targets[medal]) break;
  }

  if (targets.type !== 'time' || out.length === 0) return out;
  // The target is a rounded number; the pacer arrives exactly on it.
  const k = (targets[medal] * 1000) / out[out.length - 1].elapsedActiveMs;
  return out.map((c) => ({ ...c, elapsedActiveMs: Math.round(c.elapsedActiveMs * k) }));
}
