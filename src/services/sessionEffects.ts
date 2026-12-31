import { syncWorkoutActivity } from '../widgets';
import { syncWithCoachSoon } from './coachService';
import { refreshGlances } from './glanceService';
import { exportSessionToHealth } from './healthService';
import { cancelRestAlerts } from './notificationService';

/** Everything outside the app that follows a session ending: Health, widget, reminders, Live Activity, the coach. */
export function afterSessionEnded(sessionId: string) {
  void cancelRestAlerts();
  void syncWorkoutActivity(null);
  void exportSessionToHealth(sessionId).catch((error) => console.warn('[rematch] Health export failed', error));
  void refreshGlances();
  void syncWithCoachSoon();
}

/** Its reps were put right afterwards: whoever was told the old number hears the new one. */
export function afterRecount() {
  void refreshGlances();
  void syncWithCoachSoon();
}
