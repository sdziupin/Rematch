import { Linking } from 'react-native';
import { showToast } from '../components/Dialogs';
import { ensureNotificationPermission } from './notificationService';

/** Asks for notifications, and says where to turn them on when the answer was no before. */
export async function askForNotifications(): Promise<boolean> {
  if (await ensureNotificationPermission()) return true;
  showToast('Notifications are off for REMATCH in Settings.', { tone: 'error', actionLabel: 'Settings', onAction: () => void Linking.openSettings().catch(() => undefined) });
  return false;
}
