import { isTimedIntervals, isWindowed } from '../engine/workoutEngine';
import { hasPace } from './pace';
import { compareCheckpoints, isRoundKey, type OpponentCheckpoint } from './rematch';
import type { ActiveWorkoutState, ScoreType, WorkoutStructure } from './types';

/** How a session went, read back from what was recorded while it ran. Dares and stickers are judged on this. */
export interface SessionFacts {
  /** Work time of every finished round in ms, rests left out. */
  rounds: number[];
  /** Every round asks for the same work, so its times can be compared. */
  even: boolean;
  pauses: number;
  rests: number;
  restsSkipped: number;
  /** Work intervals with something to count, and how many of them were counted. */
  countable: number;
  counted: number;
  /** Minute windows (EMOM, Death by) finished in time. */
  windows: number;
  /** Every window of the workout was finished in time. */
  clean: boolean;
}

export interface StoredEvent {
  type: string;
  elapsedActiveMs: number;
  payload: Record<string, unknown>;
}

const sameSteps = (structure: WorkoutStructure) => {
  const first = JSON.stringify(structure.rounds[0]?.steps ?? []);
  return structure.rounds.every((r) => JSON.stringify(r.steps) === first);
};

/** Rounds of one workout can be held against each other: the same list again and again, on no clock of its own. */
export function hasEvenRounds(structure: WorkoutStructure): boolean {
  if (structure.format === 'amrap') return structure.rounds.length === 1;
  return structure.format === 'fixed_rounds' && structure.rounds.length > 1 && sameSteps(structure);
}

export function readFacts(state: ActiveWorkoutState, events: StoredEvent[], checkpoints: OpponentCheckpoint[]): SessionFacts {
  const { structure } = state;
  const starts = new Map<number, number>();
  for (const e of events) {
    const { roundNumber, exerciseIndex } = e.payload;
    if (e.type === 'ExerciseStarted' && exerciseIndex === 0 && typeof roundNumber === 'number' && !starts.has(roundNumber)) starts.set(roundNumber, e.elapsedActiveMs);
  }
  const rounds = checkpoints
    .filter((c) => isRoundKey(c.checkpointKey))
    .map((c) => ({ n: Number(c.checkpointKey.slice(6)), at: c.elapsedActiveMs }))
    .sort((a, b) => a.n - b.n)
    .map(({ n, at }, i, all) => at - (starts.get(n) ?? all[i - 1]?.at ?? 0));
  const count = (type: string) => events.filter((e) => e.type === type).length;

  const timed = isTimedIntervals(structure.format) ? state.rounds.flatMap((r) => r.exercises).filter((e) => hasPace(e.scaledExerciseId)) : [];
  const windowed = isWindowed(structure.format);
  const inTime = windowed ? state.rounds.filter((r) => r.completed && r.exercises.every((e) => e.durationSec || e.completedReps >= e.targetReps)).length : 0;
  return {
    rounds,
    even: hasEvenRounds(structure),
    pauses: count('WorkoutPaused'),
    rests: windowed ? 0 : count('RestStarted'),
    restsSkipped: count('RestSkipped'),
    countable: timed.length,
    counted: timed.filter((e) => e.counted || e.completedReps > 0).length,
    windows: inTime,
    clean: windowed && inTime === state.rounds.length,
  };
}

/** How the race against a past attempt went, round by round. */
export interface RaceStory {
  won: boolean;
  /** Seconds (or reps) between the two of you at the line, never negative. */
  gap: number;
  /** Ahead at every round, start to finish. */
  wire: boolean;
  /** Behind at halfway, in front at the end. */
  comeback: boolean;
}

export function readRace(
  mine: { checkpoints: OpponentCheckpoint[]; ms: number; reps: number | null },
  past: { checkpoints: OpponentCheckpoint[]; ms: number; reps: number | null },
  scoreType: ScoreType,
): RaceStory {
  const c = compareCheckpoints(mine.checkpoints, past.checkpoints, mine.ms, past.ms, { scoreType, yourReps: mine.reps, opponentReps: past.reps });
  // On a clock of its own the reps tell who is ahead, otherwise the time does.
  const lead = c.checkpoints.map((p) => (scoreType === 'reps' && p.youReps != null && p.opponentReps != null ? p.youReps - p.opponentReps : p.opponentMs - p.youMs));
  const middle = lead[Math.floor((lead.length - 1) / 2)];
  return {
    won: c.won,
    gap: scoreType === 'reps' ? Math.abs((mine.reps ?? 0) - (past.reps ?? 0)) : Math.abs(c.deltaMs) / 1000,
    wire: c.won && lead.length >= 3 && lead.every((l) => l > 0),
    comeback: c.won && lead.length >= 3 && middle < 0,
  };
}
