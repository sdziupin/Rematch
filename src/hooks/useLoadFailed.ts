import { useCallback, useState } from 'react';

/**
 * Takes what went wrong while a screen was reading what it shows. With `nothing` on it yet, the
 * screen's error boundary steps in and offers to try again. An old page beats none, so a screen
 * that has something keeps it.
 */
export function useLoadFailed(nothing: boolean): (error: unknown) => void {
  const [broken, setBroken] = useState<Error | null>(null);
  const failed = useCallback((error: unknown) => {
    console.error('[rematch] a screen failed to load', error);
    setBroken(error instanceof Error ? error : new Error(String(error)));
  }, []);
  if (broken && nothing) throw broken;
  return failed;
}
