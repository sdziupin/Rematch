import { requireOptionalNativeModule } from 'expo';

export type HealthAuthorization = 'unavailable' | 'notDetermined' | 'denied' | 'authorized';
/** Whether the platform's health store can be used. Android: Health Connect may be missing or need an update. */
export type HealthAvailability = 'available' | 'notInstalled' | 'needsUpdate' | 'unsupported';
export type HealthActivity =
  | 'hiit' | 'functionalStrength' | 'traditionalStrength' | 'coreTraining' | 'flexibility'
  | 'mixedCardio' | 'crossTraining' | 'jumpRope' | 'warmup' | 'cooldown';

export interface HealthWorkout {
  /** Epoch ms. */
  start: number;
  end: number;
  activity: HealthActivity;
  energyKcal?: number | null;
  /** [pausedAt, resumedAt] pairs in epoch ms; a pause without a resume lasts until `end`. */
  pauses: number[][];
  /** Stable id of the REMATCH session (used for de-duplication and deletion). */
  externalId: string;
  title: string;
  notes?: string | null;
}

export interface HeartRateSummary { avgBpm: number; maxBpm: number; minBpm: number }

/**
 * One calendar day of all-day activity, in the phone's time zone. A value is null when nothing
 * was recorded that day or REMATCH isn't allowed to read it (the two can't be told apart on iOS).
 */
export interface HealthDay {
  /** Local midnight that starts the day, epoch ms. */
  start: number;
  steps: number | null;
  /** Active energy in kcal, from every app and device, de-duplicated by the platform. */
  activeKcal: number | null;
  /** Minutes of exercise: Apple's Exercise ring on iOS, the summed exercise sessions on Android. */
  exerciseMin: number | null;
}

/** The latest body readings; each value is null when there is none or reading isn't allowed. */
export interface HealthVitals {
  bodyMassKg: number | null;
  /** When that weight was taken, epoch ms. */
  bodyMassAt: number | null;
  restingBpm: number | null;
  /** When that resting heart rate was recorded, epoch ms. */
  restingBpmAt: number | null;
  /** Minutes asleep in the latest night: sleep recorded between 18:00 yesterday (local) and now, overlaps counted once. */
  sleepMin: number | null;
  /** When that sleep ended, epoch ms. */
  sleepEndedAt: number | null;
}

/** A coarse family for any workout in the health store; the platform's dozens of types fold into these. */
export type HealthWorkoutKind =
  | 'strength' | 'hiit' | 'cardio' | 'run' | 'walk' | 'ride' | 'swim' | 'combat' | 'mobility' | 'sport' | 'other';

/** A workout found in the health store, whoever wrote it. */
export interface HealthWorkoutSample {
  /** Platform record id. */
  id: string;
  /** Epoch ms. */
  start: number;
  end: number;
  /** Time spent working in ms: the platform's own duration, pauses removed where it knows them. */
  activeMs: number;
  kind: HealthWorkoutKind;
  /** Active energy in kcal when the source recorded one (total energy where a source only has that). */
  energyKcal: number | null;
  distanceM: number | null;
  /** The app or device that recorded it, as the platform names it; '' when unknown. */
  source: string;
  /** True for a workout REMATCH saved itself. */
  own: boolean;
}

interface RematchHealthModule {
  isAvailable(): boolean;
  getAvailability(): HealthAvailability;
  /** iOS answers synchronously, Android asynchronously; callers always await. */
  getAuthorizationStatus(): HealthAuthorization | Promise<HealthAuthorization>;
  /**
   * Asks for everything REMATCH writes (workouts, active energy) and reads (weight, heart rate, steps,
   * active energy, exercise time, resting heart rate, sleep, workouts). The platform only shows what
   * hasn't been asked before. Resolves to the write status, as `getAuthorizationStatus` does.
   */
  requestAuthorization(): Promise<HealthAuthorization>;
  getBodyMassKg(): Promise<number | null>;
  /** The last `days` calendar days (1 to 90), oldest first, today last. Never rejects for missing access: values are null. */
  getDailyActivity(days: number): Promise<HealthDay[]>;
  /** Never rejects for missing access: values are null. */
  getVitals(): Promise<HealthVitals>;
  /** Workouts from every app and device that started between two epoch-ms instants, newest first, at most 200. Empty without access. */
  getWorkouts(start: number, end: number): Promise<HealthWorkoutSample[]>;
  /** Heart rate recorded by a watch or band between two epoch-ms instants; null when there is none or reading isn't allowed. */
  getHeartRate(start: number, end: number): Promise<HeartRateSummary | null>;
  /** Saves (or, on Android, upserts) a workout; resolves to the platform record id. */
  saveWorkout(workout: HealthWorkout): Promise<string>;
  /** Deletes a workout this app saved (and the energy sample saved with it). Resolves true when something was deleted. */
  deleteWorkout(id: string, externalId: string): Promise<boolean>;
  /** Android: opens Health Connect's permission/data screen; iOS: resolves false (JS opens the Health app itself). */
  openSettings(): Promise<boolean>;
}

/** Native Health bridge: HealthKit on iOS, Health Connect on Android. `null` on the web and in tests. */
export const RematchHealth = requireOptionalNativeModule<RematchHealthModule>('RematchHealth');
