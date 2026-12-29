import type { Difficulty, PartialKey, ScalingCategory, ScoreType, WorkoutFormat, WorkoutStructure } from './types';

/**
 * Wire contract v1 between REMATCH and a coach server (Polyth's personal-coach package).
 *
 * Base: `<origin>/hooks/coach/rematch/v1`, where `<origin>` comes from the pairing link and is
 * never compiled into the app. JSON over HTTPS only. Times are epoch ms; a `day` is a local
 * `YYYY-MM-DD`. Both sides ignore fields they don't know, so an addition is a new optional field
 * and a breaking change becomes `/v2`.
 *
 *   POST   /pair    { code, device }                    → { token, deviceId }        (no auth)
 *   POST   /sync    Authorization: Bearer <token>       → CoachSyncResponse
 *   DELETE /device  Authorization: Bearer <token>       → 204
 *
 * Errors: 401 unauthorized (forget the token, never retry), 400 invalid-input (don't resend
 * unchanged), 404 not-found (pairing code wrong, used or expired), 413 (send fewer sessions),
 * 429 with Retry-After, 5xx and network failures (try again on the next foreground).
 */
export const COACH_API_PATH = '/hooks/coach/rematch/v1';

/** `rematch://coach?v=1&u=<url-encoded origin>&c=<code>`: shown by the coach as a QR code, a link and plain text. */
export const COACH_LINK_VERSION = 1;

export const COACH_LIMITS = {
  /** Newest first. */
  sessions: 400,
  bests: 300,
  healthDays: 28,
  healthWorkouts: 60,
  /** Every coach workout the phone knows, newest first. */
  acks: 60,
  /** The server refuses a larger body with 413. */
  bodyBytes: 512 * 1024,
  noteChars: 300,
} as const;

export type CoachPlatform = 'ios' | 'android' | 'web';

export interface CoachPairRequest {
  code: string;
  /** `name` is a generic label such as "iPhone", never the personal device name. */
  device: { name: string; platform: CoachPlatform; appVersion: string };
}

/** The token is shown once; the server keeps only its hash. */
export interface CoachPairResponse {
  token: string;
  deviceId: string;
}

export interface CoachCatalogExercise {
  id: string;
  name: string;
  category: string;
  equipment: string[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  impact: 'low' | 'medium' | 'high';
  /** True when the built-in workouts do it for time (holds, carries); false when they count reps. */
  timed: boolean;
  easierId: string | null;
  harderId: string | null;
}

/** What a coach may build with. Sent when the server doesn't hold this `catalogVersion` yet. */
export interface CoachCatalog {
  formats: WorkoutFormat[];
  exercises: CoachCatalogExercise[];
}

export interface CoachProfile {
  goal: string | null;
  level: string | null;
  typicalMinutes: number | null;
  frequencyDays: number | null;
  /** Workouts a week the athlete aims for. */
  weeklyGoal: number | null;
  equipment: string[];
  /** The athlete's limits in plain words, one per line of the questionnaire ("Neck: go easy"). At most 20. */
  limits: string[];
}

/** `time`: ms, lower is better. `reps`: a count, higher is better. */
export interface CoachScore {
  type: ScoreType;
  value: number;
}

export interface CoachSession {
  id: string;
  workoutId: string;
  workoutName: string;
  /** 'benchmark' | 'warmup' | 'cooldown' | 'flow' */
  kind: string;
  /** Where the workout came from: shipped with the app, built by the athlete, or sent by the coach. */
  origin: 'library' | 'custom' | 'coach';
  format: WorkoutFormat;
  size: PartialKey;
  scaling: ScalingCategory;
  startedAt: number;
  day: string;
  /** Time spent working, pauses excluded. */
  durationMs: number;
  outcome: 'complete' | 'time_cap' | 'abandoned';
  score: CoachScore;
  totalReps: number | null;
  rounds: number | null;
  /** REMATCH's energy estimate; present only when the athlete's weight is known. */
  kcal?: number | null;
  /** What the athlete answered after the workout. `note` is their own words, cut to COACH_LIMITS.noteChars. */
  feedback?: { intensity: string | null; technique: string | null; pain: boolean; note?: string | null } | null;
}

export interface CoachBest {
  workoutId: string;
  workoutName: string;
  size: PartialKey;
  scaling: ScalingCategory;
  score: CoachScore;
  achievedAt: number;
}

export interface CoachSummary {
  sessions7d: number;
  sessions28d: number;
  activeMin7d: number;
  activeMin28d: number;
  dayStreak: number;
  weekStreak: number;
  /** Recent load per muscle group, as the Progress body map shows it: muscle id → 0..1. At most 40 keys. */
  muscleLoad: Record<string, number>;
}

export interface CoachHealthDay {
  day: string;
  steps: number | null;
  activeKcal: number | null;
  exerciseMin: number | null;
}

export interface CoachHealthVitals {
  weightKg: number | null;
  weightAt: number | null;
  restingHr: number | null;
  restingHrAt: number | null;
  sleepMin: number | null;
  sleepEndedAt: number | null;
}

/** A workout another app or device recorded. No source name: a watch is often named after its owner. */
export interface CoachHealthWorkout {
  start: number;
  day: string;
  durationMin: number;
  /** 'strength' | 'hiit' | 'cardio' | 'run' | 'walk' | 'ride' | 'swim' | 'combat' | 'mobility' | 'sport' | 'other' */
  kind: string;
  kcal: number | null;
  distanceM: number | null;
}

/** Daily totals and latest readings only, never raw samples. Sent only after its own opt-in, which is off by default. */
export interface CoachHealth {
  /** Oldest first. */
  days: CoachHealthDay[];
  vitals: CoachHealthVitals | null;
  /** Newest first. */
  workouts: CoachHealthWorkout[];
}

/** A full replacement of what the server holds, never a delta, so resending is harmless. */
export interface CoachStats {
  profile: CoachProfile;
  summary: CoachSummary;
  sessions: CoachSession[];
  bests: CoachBest[];
  health?: CoachHealth;
}

export type CoachWorkoutState = 'installed' | 'rejected' | 'archived';

/** What the phone did with a coach workout. `error` says why one was rejected, in a short sentence. */
export interface CoachWorkoutAck {
  id: string;
  revision: number;
  state: CoachWorkoutState;
  error?: string;
}

export interface CoachSyncRequest {
  /** Grows with every new snapshot (the app sends the epoch ms it was built). The server ignores stats older than the newest it holds. */
  seq: number;
  app: { version: string; catalogVersion: string };
  timeZone: string;
  locale: string;
  /** Present when the server hasn't confirmed this `catalogVersion`, or its last reply had `needCatalog`. */
  catalog?: CoachCatalog;
  /** Absent: the call only downloads. */
  stats?: CoachStats;
  coachWorkouts: CoachWorkoutAck[];
}

/**
 * A workout the coach made. The app derives slug, minutes, equipment, symbol, colour and sizes
 * itself, checks the structure and that every exercise exists, and upserts by `id`.
 */
export interface CoachWorkout {
  /** `coach-<uuid>`, stable across revisions. */
  id: string;
  /** Starts at 1 and grows by one with every change. */
  revision: number;
  publishedAt: number;
  /** 1 to 40 characters. */
  name: string;
  /** Up to 300 characters. */
  description: string;
  /** Up to 6 coaching notes of up to 160 characters each. */
  notes: string[];
  difficulty: Difficulty;
  /** The day the coach means it for, or null for "whenever". */
  suggestedDay: string | null;
  structure: WorkoutStructure;
}

export interface CoachSyncResponse {
  /** False when the stats were older than what the server holds; the rest of the reply is still valid. */
  accepted: boolean;
  /** The newest `seq` the server holds for this device. */
  seq: number;
  needCatalog: boolean;
  /** Every live workout whose `(id, revision)` the phone hasn't reported yet. At most 20. */
  workouts: CoachWorkout[];
  /** Ids to archive locally; history and bests stay. Sent until the phone reports them archived. */
  withdrawn: string[];
}

export interface CoachErrorBody {
  error: string;
  message?: string;
}
