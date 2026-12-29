import { localDateKey } from '../content/daily';
import type { CoachLinkProblem } from '../domain/coach';
import type { CoachFailure } from '../services/coachService';

export { COACH_CARD } from '../content/monsters';

/** Why a pairing link was refused. */
export const LINK_PROBLEM: Record<CoachLinkProblem, string> = {
  'not-a-link': 'This is not a coach link. Copy the whole link your coach shows and try again.',
  'wrong-version': 'This link needs a newer version of REMATCH. Update the app and try again.',
  insecure: 'This link leads to an address that is not https, so your data would not be safe on the way.',
  'bad-address': 'This link leads to an address that is not a plain https one. Ask your coach for a new link.',
  'missing-code': 'This link has no valid code in it. Ask your coach for a new one.',
};

export const FORGOTTEN = 'The coach no longer knows this phone. Connect again.';

/** What went wrong with a sync, and whether anybody has to do something about it. */
export function syncProblem(reason: CoachFailure | 'not-connected'): string {
  switch (reason) {
    case 'unauthorized':
    case 'not-connected':
      return FORGOTTEN;
    case 'rate-limited':
      return 'The coach is busy. It will try again later.';
    case 'invalid':
      return 'The coach did not accept the data. Check that REMATCH is up to date.';
    default:
      return 'Could not reach the coach. It will try again.';
  }
}

/** "For today", "For Thursday, January 7". The day is a local `YYYY-MM-DD`. */
export function meantFor(day: string): string {
  if (day === localDateKey()) return 'For today';
  const [y, m, d] = day.split('-').map(Number);
  return `For ${new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}`;
}
