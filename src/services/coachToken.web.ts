import type { CoachTokenStore } from './coachService';

const KEY = 'rematch.coach.token';

/** Web: browsers have no keychain, so the token stays in this site's own storage. */
export const coachTokens: CoachTokenStore = {
  get: async () => localStorage.getItem(KEY),
  set: async (token) => localStorage.setItem(KEY, token),
  delete: async () => localStorage.removeItem(KEY),
};
