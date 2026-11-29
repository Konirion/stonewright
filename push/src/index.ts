// Stonewright push server. When the game goes into the background it posts the times it expects things to happen
// (a storehouse pool fills, the offline limit runs out); this sends each one as a notification at its time.
// One Durable Object per phone holds that phone's schedule and wakes itself with an alarm.
// It stores only the push address and the messages: no save, no account, nothing personal.
import { DurableObject } from 'cloudflare:workers';
import { sendPush, type Subscription } from './webpush';

export interface Env {
  SCHEDULE: DurableObjectNamespace<Schedule>;
  VAPID_PRIVATE_JWK: string; // secret: the private key as JSON
  VAPID_PUBLIC_KEY: string;
  VAPID_SUBJECT: string;
}

interface Note { at: number; title: string; body: string; tag: string }

const ORIGINS = [/^https:\/\/konirion\.github\.io$/, /^http:\/\/localhost(:\d+)?$/, /^http:\/\/127\.0\.0\.1(:\d+)?$/];
const MAX_NOTES = 20;
const MAX_AHEAD_MS = 48 * 3600 * 1000;

function cors(origin: string | null): Record<string, string> {
  if (!origin || !ORIGINS.some((r) => r.test(origin))) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
}

const clip = (v: unknown, n: number): string => String(v ?? '').slice(0, n);

/** Check what the game sent. Bad input is dropped, not trusted. */
function parse(body: unknown): { sub: Subscription; notes: Note[] } | null {
  const b = body as { sub?: Subscription; notes?: Note[] };
  const sub = b?.sub;
  if (!sub || typeof sub.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || typeof sub.keys?.p256dh !== 'string' || typeof sub.keys?.auth !== 'string') return null;
  const now = Date.now();
  const notes = (Array.isArray(b.notes) ? b.notes : [])
    .filter((n) => typeof n?.at === 'number' && n.at > now - 60_000 && n.at < now + MAX_AHEAD_MS)
    .slice(0, MAX_NOTES)
    .map((n) => ({ at: n.at, title: clip(n.title, 60), body: clip(n.body, 160), tag: clip(n.tag, 40) }));
  return { sub: { endpoint: sub.endpoint.slice(0, 1000), keys: { p256dh: clip(sub.keys.p256dh, 200), auth: clip(sub.keys.auth, 100) } }, notes };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = cors(req.headers.get('Origin'));
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(req.url);
    if (req.method !== 'POST' || url.pathname !== '/schedule') return new Response('Stonewright push server', { status: 404, headers });
    if (!headers['Access-Control-Allow-Origin']) return new Response('Forbidden', { status: 403 });
    let data: ReturnType<typeof parse> = null;
    try { data = parse(await req.json()); } catch { data = null; }
    if (!data) return new Response('Bad request', { status: 400, headers });
    const stub = env.SCHEDULE.get(env.SCHEDULE.idFromName(data.sub.endpoint));
    await stub.replace(data.sub, data.notes);
    return new Response(JSON.stringify({ ok: true, notes: data.notes.length }), { headers: { ...headers, 'Content-Type': 'application/json' } });
  },
} satisfies ExportedHandler<Env>;

export class Schedule extends DurableObject<Env> {
  /** The game's newest schedule replaces the old one; an empty list cancels everything (you're back in the game). */
  async replace(sub: Subscription, notes: Note[]): Promise<void> {
    notes.sort((a, b) => a.at - b.at);
    await this.ctx.storage.put({ sub, notes });
    if (notes.length) await this.ctx.storage.setAlarm(notes[0].at);
    else await this.ctx.storage.deleteAlarm();
  }

  async alarm(): Promise<void> {
    const sub = await this.ctx.storage.get<Subscription>('sub');
    let notes = (await this.ctx.storage.get<Note[]>('notes')) ?? [];
    if (!sub) return;
    const now = Date.now();
    const due = notes.filter((n) => n.at <= now + 30_000);
    notes = notes.filter((n) => n.at > now + 30_000);
    const vapid = { privateJwk: JSON.parse(this.env.VAPID_PRIVATE_JWK) as JsonWebKey, publicKey: this.env.VAPID_PUBLIC_KEY, subject: this.env.VAPID_SUBJECT };
    for (const n of due) {
      const status = await sendPush(sub, { title: n.title, body: n.body, tag: n.tag }, vapid);
      if (status === 404 || status === 410) { await this.ctx.storage.deleteAll(); return; } // the phone unsubscribed
    }
    await this.ctx.storage.put('notes', notes);
    if (notes.length) await this.ctx.storage.setAlarm(notes[0].at);
  }
}
