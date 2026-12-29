import type { HealthDay, HealthVitals, HealthWorkoutSample } from '../../modules/rematch-health';
import { AREA_LABELS, NEED_INFO, type Athlete } from './athlete';
import {
  COACH_LIMITS,
  COACH_LINK_VERSION,
  type CoachBest,
  type CoachCatalog,
  type CoachHealth,
  type CoachProfile,
  type CoachSession,
  type CoachSummary,
  type CoachWorkout,
} from './coachWire';
import { MIN_ABANDONED_MS, estimateActiveKcal, healthActivityFor } from './health';
import type { ActiveWorkoutState, Difficulty, PartialKey, ScalingCategory, ScoreType, WorkoutExerciseStep, WorkoutFormat, WorkoutStructure } from './types';
import { DEATH_BY_DEFAULTS, TABATA_DEFAULTS, minutesRange } from '../engine/workoutEngine';

/**
 * The pure half of coach sync: reading a pairing link, turning what the phone knows into the wire
 * format of `coachWire.ts`, and deciding whether a workout that arrived may be saved. The calls
 * and the storage live in services/coachService.
 */

const DAY_MS = 86_400_000;

// ---------------------------------------------------------------- pairing link

export type CoachLinkProblem = 'not-a-link' | 'wrong-version' | 'insecure' | 'bad-address' | 'missing-code';
export type CoachLink = { ok: true; origin: string; host: string; code: string } | { ok: false; reason: CoachLinkProblem };

const CODE_MAX = 200;

/**
 * A bare `https://host[:port]`, normalised. Written out instead of using `URL`, and stricter: no
 * user names, paths or unicode look-alikes, so the host the athlete is asked about is the host
 * that gets the statistics.
 */
export function parseCoachOrigin(text: string): { ok: true; origin: string; host: string } | { ok: false; reason: 'insecure' | 'bad-address' } {
  const value = text.trim().toLowerCase();
  if (/^http:\/\//.test(value)) return { ok: false, reason: 'insecure' };
  const match = /^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::(\d{1,5}))?\/?$/.exec(value);
  if (!match || match[1].includes('..') || Number(match[2] ?? 443) > 65_535 || Number(match[2] ?? 443) < 1) return { ok: false, reason: 'bad-address' };
  const port = match[2] ? Number(match[2]) : 443;
  const host = port === 443 ? match[1] : `${match[1]}:${port}`;
  return { ok: true, origin: `https://${host}`, host };
}

/** Reads `rematch://coach?v=1&u=…&c=…`, opened or pasted. Pasted text may be wrapped or padded with spaces. */
export function parseCoachLink(text: string): CoachLink {
  const match = /^rematch:\/\/coach\/?\?([^#]*)/i.exec(text.replace(/\s+/g, ''));
  if (!match) return { ok: false, reason: 'not-a-link' };
  const params = new Map<string, string>();
  for (const pair of match[1].split('&')) {
    const at = pair.indexOf('=');
    if (at < 1) continue;
    try {
      params.set(pair.slice(0, at), decodeURIComponent(pair.slice(at + 1)).trim());
    } catch {
      return { ok: false, reason: 'not-a-link' };
    }
  }
  if (params.get('v') !== String(COACH_LINK_VERSION)) return { ok: false, reason: 'wrong-version' };
  const address = parseCoachOrigin(params.get('u') ?? '');
  if (!address.ok) return address;
  const code = params.get('c') ?? '';
  if (!code || code.length > CODE_MAX) return { ok: false, reason: 'missing-code' };
  return { ok: true, origin: address.origin, host: address.host, code };
}

// ---------------------------------------------------------------- workouts from the coach

const COACH_ID = /^coach-[A-Za-z0-9_-]{1,80}$/;
/** The prefix is what makes a workout "from the coach": in the database it is a custom one. */
export const isCoachWorkoutId = (id: string): boolean => id.startsWith('coach-');

const FORMATS: Record<WorkoutFormat, true> = { fixed_rounds: true, chipper: true, ladder: true, intervals: true, amrap: true, emom: true, tabata: true, death_by: true };
export const WORKOUT_FORMATS = Object.keys(FORMATS) as WorkoutFormat[];
const DIFFICULTIES: readonly Difficulty[] = ['beginner', 'intermediate', 'advanced', 'elite'];

type Dict = Record<string, unknown>;
const isDict = (v: unknown): v is Dict => typeof v === 'object' && v !== null && !Array.isArray(v);

class Refused extends Error {}

/** An optional whole number within bounds. Null counts as absent. */
function bounded(from: Dict, key: string, min: number, max: number, what: string): number | undefined {
  const value = from[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Refused(`${what} must be a whole number from ${min} to ${max}.`);
  return value;
}

const present = <K extends string>(key: K, value: number | undefined) => (value === undefined ? {} : ({ [key]: value } as Record<K, number>));

/** Rebuilt from the fields REMATCH knows, always in the same order: a version is identified by its JSON. */
function cleanStructure(raw: unknown, exerciseIds: ReadonlySet<string>): WorkoutStructure {
  if (!isDict(raw)) throw new Refused('The workout has no structure.');
  if (typeof raw.format !== 'string' || !Object.hasOwn(FORMATS, raw.format)) throw new Refused('Unknown workout format.');
  if (!Array.isArray(raw.rounds) || raw.rounds.length < 1 || raw.rounds.length > 60) throw new Refused('A workout needs 1 to 60 rounds.');
  const rounds = raw.rounds.map((round: unknown, i) => {
    const steps = isDict(round) ? round.steps : null;
    if (!Array.isArray(steps) || steps.length < 1 || steps.length > 20) throw new Refused('Every round needs 1 to 20 steps.');
    return {
      roundNumber: i + 1,
      steps: steps.map((step: unknown): WorkoutExerciseStep => {
        if (!isDict(step) || typeof step.exerciseId !== 'string') throw new Refused('A step has no exercise.');
        if (!exerciseIds.has(step.exerciseId)) throw new Refused(`Unknown exercise: ${step.exerciseId.slice(0, 60)}`);
        const label = typeof step.label === 'string' ? step.label.trim().slice(0, 60) : '';
        return {
          exerciseId: step.exerciseId,
          ...present('reps', bounded(step, 'reps', 1, 1000, 'Reps')),
          ...present('durationSec', bounded(step, 'durationSec', 1, 3600, 'Step seconds')),
          ...(label ? { label } : {}),
        };
      }),
    };
  });
  return {
    format: raw.format as WorkoutFormat,
    ...present('timeCapSec', bounded(raw, 'timeCapSec', 60, 5400, 'Time cap seconds')),
    ...present('restBetweenRoundsSec', bounded(raw, 'restBetweenRoundsSec', 0, 900, 'Rest seconds')),
    ...present('intervalWorkSec', bounded(raw, 'intervalWorkSec', 1, 3600, 'Work seconds')),
    ...present('intervalRestSec', bounded(raw, 'intervalRestSec', 0, 900, 'Rest seconds')),
    ...present('intervalRounds', bounded(raw, 'intervalRounds', 1, 60, 'Interval rounds')),
    ...(raw.phases === true ? { phases: true as const } : {}),
    rounds,
  };
}

/**
 * How large a workout may get once the engine has unrolled its intervals and windows, which the
 * bounds on the single fields don't limit. The largest built-in one has 41 steps and takes 30 minutes.
 */
export const COACH_WORKOUT_MAX = { steps: 400, minutes: 120 } as const;

/** Steps the engine will create, counted without creating them. An AMRAP counts one pass. */
export function expandedSteps(structure: WorkoutStructure): number {
  const perRound = structure.rounds.map((r) => r.steps.length);
  const steps = perRound.reduce((sum, n) => sum + n, 0);
  switch (structure.format) {
    case 'tabata':
      return steps * (structure.intervalRounds ?? TABATA_DEFAULTS.intervals);
    case 'death_by':
      return steps * (structure.intervalRounds ?? DEATH_BY_DEFAULTS.maxWindows);
    case 'intervals':
      return structure.intervalRounds ?? steps;
    case 'emom':
      return Array.from({ length: structure.intervalRounds ?? perRound.length }, (_, i) => perRound[i % perRound.length]).reduce((sum, n) => sum + n, 0);
    default:
      return steps;
  }
}

/** The longest it should take, in minutes. A Death by counts every window, a time cap ends whatever obeys one. */
export function longestMinutes(structure: WorkoutStructure): number {
  if (structure.format === 'death_by') return ((structure.intervalRounds ?? DEATH_BY_DEFAULTS.maxWindows) * (structure.intervalWorkSec ?? DEATH_BY_DEFAULTS.windowSec)) / 60;
  const { max } = minutesRange(structure);
  const capped = structure.format === 'fixed_rounds' || structure.format === 'chipper' || structure.format === 'ladder';
  return capped && structure.timeCapSec ? Math.min(max, structure.timeCapSec / 60) : max;
}

export type CoachWorkoutCheck = { ok: true; workout: CoachWorkout } | { ok: false; id: string; revision: number; reason: string };

/**
 * Whether a workout from the coach may be saved, and what exactly to save. Null when it doesn't
 * even have an id to answer about. `problems` is the builder's own `validateStructure`.
 */
export function checkCoachWorkout(raw: unknown, context: { exerciseIds: ReadonlySet<string>; problems: (structure: WorkoutStructure, name: string) => string[]; now: number }): CoachWorkoutCheck | null {
  if (!isDict(raw) || typeof raw.id !== 'string' || !raw.id || raw.id.length > 200) return null;
  const { id } = raw;
  const goodRevision = typeof raw.revision === 'number' && Number.isSafeInteger(raw.revision) && raw.revision > 0;
  const revision = goodRevision ? (raw.revision as number) : 0;
  try {
    if (!COACH_ID.test(id)) throw new Refused('The id is not a coach workout id.');
    if (!goodRevision) throw new Refused('The revision must be a positive whole number.');
    const name = typeof raw.name === 'string' ? raw.name.trim() : '';
    if (!name || name.length > 40) throw new Refused('The name must have 1 to 40 characters.');
    if (!DIFFICULTIES.includes(raw.difficulty as Difficulty)) throw new Refused('Unknown difficulty.');
    const structure = cleanStructure(raw.structure, context.exerciseIds);
    const problem = context.problems(structure, name)[0];
    if (problem) throw new Refused(problem);
    // The steps first: working out the time unrolls the workout.
    if (expandedSteps(structure) > COACH_WORKOUT_MAX.steps) throw new Refused(`The workout has more than ${COACH_WORKOUT_MAX.steps} steps in all.`);
    if (longestMinutes(structure) > COACH_WORKOUT_MAX.minutes) throw new Refused(`The workout takes more than ${COACH_WORKOUT_MAX.minutes} minutes.`);
    const notes = Array.isArray(raw.notes) ? raw.notes.filter((n): n is string => typeof n === 'string' && !!n.trim()) : [];
    return {
      ok: true,
      workout: {
        id,
        revision,
        publishedAt: typeof raw.publishedAt === 'number' && Number.isFinite(raw.publishedAt) ? raw.publishedAt : context.now,
        name,
        description: typeof raw.description === 'string' ? raw.description.trim().slice(0, 300) : '',
        notes: notes.slice(0, 6).map((n) => n.trim().slice(0, 160)),
        difficulty: raw.difficulty as Difficulty,
        suggestedDay: typeof raw.suggestedDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.suggestedDay) ? raw.suggestedDay : null,
        structure,
      },
    };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, id, revision, reason: error.message };
    throw error;
  }
}

// ---------------------------------------------------------------- statistics

/** Local calendar day, `YYYY-MM-DD`. */
export function coachDay(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const originOf = (workoutId: string, source: string | null): CoachSession['origin'] => (isCoachWorkoutId(workoutId) ? 'coach' : source === 'custom' ? 'custom' : 'library');
const scoreOf = (r: { scoreType: string; scoreReps: number | null; completionMs: number }) =>
  r.scoreType === 'reps' ? { type: 'reps' as ScoreType, value: r.scoreReps ?? 0 } : { type: 'time' as ScoreType, value: r.completionMs };
/** Variant ids end in their size, which still names it when the row itself is gone. */
const sizeOf = (partialKey: string | null, variantId: string): PartialKey =>
  (partialKey ?? (['three_quarter', 'half', 'quarter'] as const).find((k) => variantId.endsWith(`-${k}`)) ?? 'full') as PartialKey;

export interface SessionSource {
  sessionId: string;
  workoutId: string;
  variantId: string;
  scaling: string;
  startedAt: number | null;
  createdAt: number;
  completionMs: number;
  isAbandoned: boolean;
  timeCapped: boolean;
  scoreType: string;
  scoreReps: number | null;
  totalReps: number | null;
  rounds: number | null;
  stateJson: string;
  partialKey: string | null;
  workout: { name: string; kind: string; focus: string; format: string; source: string } | null;
  feedback: { intensity: string | null; technique: string | null; painReported: boolean; note: string | null } | null;
}

function stateOf(json: string): Partial<ActiveWorkoutState> {
  try {
    return (JSON.parse(json) as Partial<ActiveWorkoutState> | null) ?? {};
  } catch {
    return {};
  }
}

/** The same estimate the health export writes. */
function kcalOf(s: SessionSource, state: Partial<ActiveWorkoutState>, bodyMassKg: number): number | null {
  if (s.isAbandoned && s.completionMs < MIN_ABANDONED_MS) return null;
  const exerciseIds = [...new Set((state.rounds ?? []).flatMap((r) => r.exercises.map((e) => e.scaledExerciseId ?? e.exerciseId)))];
  return estimateActiveKcal(healthActivityFor(s.workout && { ...s.workout, exerciseIds }), s.completionMs, bodyMassKg);
}

/** `bodyMassKg` is null unless the athlete shares health data: the estimate would give the weight away. */
export function coachSession(s: SessionSource, bodyMassKg: number | null): CoachSession {
  const startedAt = s.startedAt ?? s.createdAt - s.completionMs;
  const state = bodyMassKg !== null || !s.workout ? stateOf(s.stateJson) : {};
  const kcal = bodyMassKg !== null ? kcalOf(s, state, bodyMassKg) : null;
  const note = s.feedback?.note?.trim().slice(0, COACH_LIMITS.noteChars);
  return {
    id: s.sessionId,
    workoutId: s.workoutId,
    workoutName: s.workout?.name ?? 'Workout',
    kind: s.workout?.kind ?? 'benchmark',
    origin: originOf(s.workoutId, s.workout?.source ?? null),
    format: (s.workout?.format ?? state.structure?.format ?? 'fixed_rounds') as WorkoutFormat,
    size: sizeOf(s.partialKey, s.variantId),
    scaling: s.scaling as ScalingCategory,
    startedAt,
    day: coachDay(startedAt),
    durationMs: s.completionMs,
    outcome: s.isAbandoned ? 'abandoned' : s.timeCapped ? 'time_cap' : 'complete',
    score: scoreOf(s),
    totalReps: s.totalReps,
    rounds: s.rounds,
    ...(kcal !== null ? { kcal } : {}),
    feedback: s.feedback ? { intensity: s.feedback.intensity, technique: s.feedback.technique, pain: s.feedback.painReported, ...(note ? { note } : {}) } : null,
  };
}

export interface BestSource {
  workoutId: string;
  variantId: string;
  workoutName: string | null;
  partialKey: string | null;
  isCurrent: boolean | null;
  scaling: string;
  scoreType: string;
  scoreReps: number | null;
  completionMs: number;
  achievedAt: number;
}

/** One best per workout, size and scaling, newest first. The version the app offers now wins over an older one. */
export function coachBests(rows: BestSource[]): CoachBest[] {
  const byKey = new Map<string, { row: BestSource; size: PartialKey }>();
  for (const row of rows) {
    const size = sizeOf(row.partialKey, row.variantId);
    const key = `${row.workoutId}|${size}|${row.scaling}`;
    const other = byKey.get(key)?.row;
    if (!other || Number(row.isCurrent ?? false) - Number(other.isCurrent ?? false) > 0 || (!!row.isCurrent === !!other.isCurrent && row.achievedAt > other.achievedAt)) byKey.set(key, { row, size });
  }
  return [...byKey.values()]
    .sort((a, b) => b.row.achievedAt - a.row.achievedAt)
    .slice(0, COACH_LIMITS.bests)
    .map(({ row, size }) => ({ workoutId: row.workoutId, workoutName: row.workoutName ?? 'Workout', size, scaling: row.scaling as ScalingCategory, score: scoreOf(row), achievedAt: row.achievedAt }));
}

/** The athlete's limits in the questionnaire's own words, one per line. */
export function coachLimits(limits: Pick<Athlete, 'areas' | 'needs'> | null): string[] {
  if (!limits) return [];
  return [...limits.areas.map((a) => `${AREA_LABELS[a]}: go easy`), ...limits.needs.map((n) => `${NEED_INFO[n].label}: ${NEED_INFO[n].line}`)].slice(0, 20);
}

/** Goal, level and minutes are only assumed until the questionnaire is answered, so they are left out until then. */
export function coachProfile(input: {
  profile: { goal: string; level: string; typicalMinutes: number; frequencyDays: number; onboardingComplete: boolean } | null;
  weeklyGoal: number;
  equipment: string[];
  limits: Pick<Athlete, 'areas' | 'needs'> | null;
}): CoachProfile {
  const answered = input.profile?.onboardingComplete ? input.profile : null;
  return {
    goal: answered?.goal ?? null,
    level: answered?.level ?? null,
    typicalMinutes: answered?.typicalMinutes ?? null,
    frequencyDays: answered?.frequencyDays ?? null,
    weeklyGoal: input.weeklyGoal,
    equipment: input.equipment,
    limits: coachLimits(input.limits),
  };
}

export interface ActivitySource {
  at: number;
  activeMs: number;
  isAbandoned: boolean;
  /** Warm-ups and cool-downs add minutes, not workouts. */
  helper: boolean;
}

export function coachSummary(results: ActivitySource[], stats: { dayStreak: number; weekStreak: number; muscleLoad: Record<string, number> }, now: number): CoachSummary {
  const counted = results.filter((r) => !r.isAbandoned || r.activeMs > MIN_ABANDONED_MS);
  const within = (days: number) => counted.filter((r) => r.at > now - days * DAY_MS);
  const sessions = (days: number) => within(days).filter((r) => !r.helper).length;
  const minutes = (days: number) => Math.round(within(days).reduce((sum, r) => sum + r.activeMs, 0) / 60_000);
  const load = Object.entries(stats.muscleLoad).sort((a, b) => b[1] - a[1]).slice(0, 40);
  return {
    sessions7d: sessions(7),
    sessions28d: sessions(28),
    activeMin7d: minutes(7),
    activeMin28d: minutes(28),
    dayStreak: stats.dayStreak,
    weekStreak: stats.weekStreak,
    muscleLoad: Object.fromEntries(load.map(([muscle, value]) => [muscle, Math.round(value * 1000) / 1000])),
  };
}

const whole = (n: number | null | undefined): number | null => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n) : null);

/** Named field by field: a source ("Anna's Apple Watch") must never slip through. */
export function coachHealth(snapshot: { days: readonly HealthDay[]; vitals: HealthVitals | null; workouts: readonly HealthWorkoutSample[] }, now: number): CoachHealth {
  const since = now - COACH_LIMITS.healthDays * DAY_MS;
  const v = snapshot.vitals;
  return {
    days: snapshot.days
      .filter((d) => d.start > since && d.start <= now)
      .sort((a, b) => a.start - b.start)
      .slice(-COACH_LIMITS.healthDays)
      .map((d) => ({ day: coachDay(d.start), steps: whole(d.steps), activeKcal: whole(d.activeKcal), exerciseMin: whole(d.exerciseMin) })),
    vitals: v && {
      weightKg: v.bodyMassKg === null ? null : Math.round(v.bodyMassKg * 10) / 10,
      weightAt: v.bodyMassAt,
      restingHr: whole(v.restingBpm),
      restingHrAt: v.restingBpmAt,
      sleepMin: whole(v.sleepMin),
      sleepEndedAt: v.sleepEndedAt,
    },
    workouts: snapshot.workouts
      .filter((w) => w.own === false && w.start > since)
      .sort((a, b) => b.start - a.start)
      .slice(0, COACH_LIMITS.healthWorkouts)
      .map((w) => ({ start: w.start, day: coachDay(w.start), durationMin: Math.round(w.activeMs / 60_000), kind: w.kind, kcal: whole(w.energyKcal), distanceM: whole(w.distanceM) })),
  };
}

// ---------------------------------------------------------------- catalogue

export interface ExerciseSource {
  id: string;
  name: string;
  category: string;
  equipment: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  impact: string;
  easierId: string | null;
  harderId: string | null;
}

/** Sorted by id, so the same exercises always give the same version hash. */
export function coachCatalog(exercises: ExerciseSource[], builtIn: readonly WorkoutStructure[]): CoachCatalog {
  const forTime = new Set<string>();
  const forReps = new Set<string>();
  for (const step of builtIn.flatMap((s) => s.rounds.flatMap((r) => r.steps))) {
    if (step.reps) forReps.add(step.exerciseId);
    else if (step.durationSec) forTime.add(step.exerciseId);
  }
  return {
    formats: WORKOUT_FORMATS,
    exercises: [...exercises]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((e) => ({
        id: e.id,
        name: e.name,
        category: e.category,
        equipment: e.equipment,
        primaryMuscles: e.primaryMuscles,
        secondaryMuscles: e.secondaryMuscles,
        impact: e.impact as CoachCatalog['exercises'][number]['impact'],
        timed: forTime.has(e.id) && !forReps.has(e.id),
        easierId: e.easierId,
        harderId: e.harderId,
      })),
  };
}
