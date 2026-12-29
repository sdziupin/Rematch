import * as SecureStore from 'expo-secure-store';
import type { CoachTokenStore } from './coachService';

const KEY = 'rematch.coach.token';
/** Never moved to another device with a backup: a new phone pairs for itself. */
const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

/** The coach token, in the Keychain (iOS) or encrypted with a Keystore key (Android). */
export const coachTokens: CoachTokenStore = {
  get: () => SecureStore.getItemAsync(KEY, OPTIONS),
  set: (token) => SecureStore.setItemAsync(KEY, token, OPTIONS),
  delete: () => SecureStore.deleteItemAsync(KEY, OPTIONS),
};
