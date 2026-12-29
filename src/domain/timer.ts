export interface TimerSnapshot {
  startedAt: number | null;
  pausedAccumulatedMs: number;
  lastPausedAt: number | null;
  isPaused: boolean;
  /** A stop with an end: the clock runs on by itself from this moment, whether or not anybody is looking. */
  resumesAt?: number | null;
}

export function createTimerSnapshot(): TimerSnapshot {
  return {
    startedAt: null,
    pausedAccumulatedMs: 0,
    lastPausedAt: null,
    isPaused: false,
  };
}

export function startTimer(snapshot: TimerSnapshot, now = Date.now()): TimerSnapshot {
  if (snapshot.startedAt !== null) return snapshot;
  return { ...snapshot, startedAt: now, isPaused: false, lastPausedAt: null };
}

/** Stops the clock until somebody starts it again. A hold that is still on becomes a pause. */
export function pauseTimer(snapshot: TimerSnapshot, now = Date.now()): TimerSnapshot {
  const s = snapshot.resumesAt != null && now >= snapshot.resumesAt ? resumeTimer(snapshot, now) : snapshot;
  if (s.startedAt === null) return s;
  if (s.isPaused) return s.resumesAt == null ? s : { ...s, resumesAt: null };
  return { ...s, isPaused: true, lastPausedAt: now };
}

/** Starts the clock again: now, or since the moment a hold ran out if that was earlier. */
export function resumeTimer(snapshot: TimerSnapshot, now = Date.now()): TimerSnapshot {
  if (!snapshot.isPaused || snapshot.lastPausedAt === null) return snapshot;
  return {
    ...snapshot,
    isPaused: false,
    lastPausedAt: null,
    resumesAt: null,
    pausedAccumulatedMs: snapshot.pausedAccumulatedMs + stoppedMs(snapshot, now),
  };
}

/** Stops the clock at `at` for `ms`. On a stopped clock it only says when that stop ends. */
export function holdTimer(snapshot: TimerSnapshot, at: number, ms: number): TimerSnapshot {
  if (snapshot.startedAt === null) return snapshot;
  return { ...snapshot, isPaused: true, lastPausedAt: snapshot.isPaused ? snapshot.lastPausedAt : at, resumesAt: at + ms };
}

const stoppedMs = (s: TimerSnapshot, now: number) => (s.isPaused && s.lastPausedAt !== null ? Math.max(0, Math.min(now, s.resumesAt ?? now) - s.lastPausedAt) : 0);

export function getElapsedActiveMs(snapshot: TimerSnapshot, now = Date.now()): number {
  if (snapshot.startedAt === null) return 0;
  return Math.max(0, now - snapshot.startedAt - snapshot.pausedAccumulatedMs - stoppedMs(snapshot, now));
}

export function restoreTimerFromElapsed(elapsedActiveMs: number, isPaused: boolean, now = Date.now()): TimerSnapshot {
  return {
    startedAt: now - elapsedActiveMs,
    pausedAccumulatedMs: 0,
    lastPausedAt: isPaused ? now : null,
    isPaused,
  };
}
