import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { showToast } from '../components/Dialogs';
import type { ActiveWorkoutState } from '../domain/types';
import { openSets, recount, type OpenSet } from '../engine/count';
import { correctCounts, countable, type Count } from '../services/countService';
import { afterRecount } from '../services/sessionEffects';

/** Long enough to go through a few sets in a row, short enough to feel like an answer. */
const SAVE_AFTER_MS = 350;

/**
 * The counts of a finished fight. A pick shows at once and is written down a moment after the last
 * one, or when the athlete leaves. `reload` brings back what follows from it: score, best, medal.
 */
export function useCounts(sessionId: string | undefined, currentStateJson: string | null, reload: () => Promise<void>) {
  const stored = useMemo(() => (currentStateJson ? (countable(currentStateJson)?.state ?? null) : null), [currentStateJson]);
  const [own, setOwn] = useState<ActiveWorkoutState | null>(null);
  const state = own ?? stored;
  const sets = useMemo(() => (state ? openSets(state) : []), [state]);
  const queue = useRef<Count[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const picks = useRef(0);

  const save = useCallback(async () => {
    const counts = queue.current;
    queue.current = [];
    if (sessionId && counts.length > 0 && (await correctCounts(sessionId, counts))) afterRecount();
  }, [sessionId]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
      if (queue.current.length === 0) return;
      // Nobody is here to see it any more, but the medals and the other screens have to hear of it.
      void save()
        .then(reload)
        .catch((error) => console.error('[rematch] count failed', error));
    },
    [save, reload],
  );

  const pick = (set: OpenSet, reps: number) => {
    if (!state) return;
    const mine = ++picks.current;
    setOwn(recount(state, set, reps));
    queue.current = [...queue.current.filter((c) => c.round !== set.round || c.step !== set.step), { round: set.round, step: set.step, reps }];
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        await save();
      } catch (error) {
        console.error('[rematch] count failed', error);
        showToast('That number did not stick. Try again.', { tone: 'error' });
      }
      await reload().catch(() => undefined);
      // A pick made in the meantime is newer than what was just read.
      if (picks.current === mine) setOwn(null);
    }, SAVE_AFTER_MS);
  };

  return { state, sets, pick };
}
