import { httpsCallable } from 'firebase/functions';
import { app, functions } from './firebase';

const VAPID_KEY = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined;

export type PushState = 'unsupported' | 'blocked' | 'off' | 'on';

/** Push needs a service worker, the Notification API and a Web Push key set at build time. */
export const pushConfigured = () => Boolean(VAPID_KEY) && 'serviceWorker' in navigator && 'Notification' in window && 'PushManager' in window;

export function pushState(): PushState {
  if (!pushConfigured()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && localStorage.getItem('aop-push') === 'on' ? 'on' : 'off';
}

async function getToken(): Promise<string> {
  const { getMessaging, getToken: fcmToken } = await import('firebase/messaging');
  const registration = await navigator.serviceWorker.ready;
  return fcmToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: registration });
}

/** Asks permission (must follow a tap) and registers this device for push messages. */
export async function enablePush(): Promise<PushState> {
  if (!pushConfigured()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off';
  const token = await getToken();
  await httpsCallable(functions, 'registerDevice')({ token });
  localStorage.setItem('aop-push', 'on');
  return 'on';
}

export async function disablePush(): Promise<void> {
  localStorage.removeItem('aop-push');
  try {
    const token = await getToken();
    await httpsCallable(functions, 'unregisterDevice')({ token });
  } catch {
    /* offline or already removed: the server drops dead tokens itself */
  }
}
