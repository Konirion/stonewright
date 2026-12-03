// Away notifications on the phone: subscribe to Web Push, and when the game goes into the background send the
// push server (push/ in this repo, a Cloudflare Worker) the times things are expected to stop.
// Coming back cancels them. Only the push address and those messages leave the device.
import type { AwayNote } from '../core/forecast';

const SERVER = 'https://stonewright-push.stonewright-push.workers.dev/schedule';
/** The server's public VAPID key (the private half is a Worker secret). */
const PUBLIC_KEY = 'BEtwyRxGzSOwVWrig9U5rtHl5peLpdnF-xwdPWOTGEaDRtdOILcVlnvhwbxb9YfJOHKc8hOv96USRRlky9PLwbY';
const FLAG = 'stonewright.notify';

let sub: PushSubscriptionJSON | null = null;

export const pushSupported = (): boolean =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const flag = (): boolean => { try { return localStorage.getItem(FLAG) === '1'; } catch { return false; } };
const setFlag = (on: boolean): void => { try { if (on) localStorage.setItem(FLAG, '1'); else localStorage.removeItem(FLAG); } catch { /* private mode */ } };

export const notifyOn = (): boolean => pushSupported() && flag() && Notification.permission === 'granted';

const keyBytes = (): Uint8Array => {
  const b = atob(PUBLIC_KEY.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (PUBLIC_KEY.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

/** Load the existing subscription at startup, so going into the background can send without waiting. */
export async function loadPush(): Promise<void> {
  if (!notifyOn()) return;
  const reg = await navigator.serviceWorker.ready;
  const s = await reg.pushManager.getSubscription();
  sub = s ? s.toJSON() : null;
}

/** Ask for permission and subscribe. Returns an error to show, or null. */
export async function enableNotify(): Promise<string | null> {
  if (!pushSupported()) return 'This browser cannot show notifications from a web app.';
  if (!navigator.serviceWorker.controller && !(await navigator.serviceWorker.getRegistration())) return 'Notifications need the installed app (the live site), not the dev server.';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'Notifications are blocked for Stonewright. Allow them in your phone\'s settings for this app, then try again.';
  try {
    const reg = await navigator.serviceWorker.ready;
    const s = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes() }));
    sub = s.toJSON();
  } catch {
    return 'Could not sign up for notifications. Try again in a moment.';
  }
  setFlag(true);
  return null;
}

export async function disableNotify(): Promise<void> {
  setFlag(false);
  const reg = await navigator.serviceWorker.getRegistration();
  const s = await reg?.pushManager.getSubscription();
  if (s) { send(s.toJSON(), []); await s.unsubscribe().catch(() => false); }
  sub = null;
}

function send(s: PushSubscriptionJSON, notes: AwayNote[]): void {
  // keepalive lets the request finish after the page is hidden or closed.
  fetch(SERVER, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sub: s, notes }) })
    .catch(() => { /* offline: nothing scheduled, nothing lost */ });
}

/** The last schedule sent this session (times to the minute), so the same one isn't sent twice. */
let lastSent: string | null = null;

/**
 * Going into the background: schedule these (2026-12-03: only if they changed since the last send). Coming back
 * doesn't cancel any more: the next time you leave replaces the schedule, and the service worker drops an alert that
 * arrives while the game is on screen. That halves the calls to the push server.
 */
export function scheduleAway(notes: AwayNote[]): void {
  if (!sub || !notifyOn()) return;
  const sig = JSON.stringify(notes.map((n) => [Math.round(n.at / 60_000), n.tag, n.body]));
  if (sig === lastSent) return;
  lastSent = sig;
  send(sub, notes);
}
