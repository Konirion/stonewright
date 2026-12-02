// Stonewright stats server (2026-12-02): anonymous play data for balancing. The game sends a random id made on the
// device (not tied to any account), its version, and milestones from the run log (an age reached, a project built, a
// skill level, a purchase, an achievement) with the hours played at the time (or `bf`: reached before stats existed,
// time unknown), plus a snapshot of plain numbers kept once per player per day. Nothing else from the save. IP
// addresses are not stored. Dates are kept to the day. Read it with `npm run report` (report.sql).

export interface Env { DB: D1Database }

const ORIGINS = [/^https:\/\/konirion\.github\.io$/];
const MAX_EVENTS = 50;

function cors(origin: string | null): Record<string, string> {
  if (!origin || !ORIGINS.some((r) => r.test(origin))) return {};
  return { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' };
}

const num = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v * 10) / 10)) : 0);
const int = (v: unknown, max: number): number => Math.floor(num(v, max));

interface Ping { pid: string; ver: string; run: number; hours: number; lv: number; snap: string | null; stuck: string | null; events: { k: string; run: number; t: number; off: number; lv: number; bf: number }[] }

/** The daily snapshot: plain numbers, one level of nesting, short keys. Anything else is dropped. */
function snapshot(v: unknown): string | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const key = (k: string) => /^[a-zA-Z0-9]{1,30}$/.test(k);
  const out: Record<string, number | Record<string, number>> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>).slice(0, 40)) {
    if (!key(k)) continue;
    if (typeof x === 'number') out[k] = num(x, 1e9);
    else if (x && typeof x === 'object' && !Array.isArray(x)) {
      out[k] = Object.fromEntries(Object.entries(x as Record<string, unknown>).slice(0, 40).filter(([kk, xx]) => key(kk) && typeof xx === 'number').map(([kk, xx]) => [kk, num(xx, 1e9)]));
    }
  }
  const s = JSON.stringify(out);
  return s.length <= 4000 ? s : null;
}

/** What's in the way of the current quest (core/stats.ts blockers): up to 10 short lines of game text. */
function stuckList(v: unknown): string | null {
  if (!Array.isArray(v)) return null;
  const lines = v.slice(0, 10).filter((x): x is string => typeof x === 'string').map((x) => x.replace(/[^\x20-\x7E\u00C0-\u017F]/g, '').slice(0, 160));
  return lines.length ? JSON.stringify(lines) : null;
}

/** Check what the game sent. Bad input is dropped, not trusted. */
function parse(body: unknown): Ping | null {
  const b = body as Record<string, unknown>;
  if (typeof b?.pid !== 'string' || !/^[0-9a-f-]{36}$/.test(b.pid)) return null;
  if (typeof b.ver !== 'string' || !/^\d+\.\d+\.\d+$/.test(b.ver)) return null;
  const events = (Array.isArray(b.events) ? b.events : []).slice(0, MAX_EVENTS)
    .filter((e) => typeof e?.k === 'string' && /^[a-z0-9:-]{1,80}$/.test(e.k))
    .map((e) => ({ k: e.k as string, run: int(e.run, 1000), t: num(e.t, 1e6), off: num(e.off, 1e6), lv: int(e.lv, 2000), bf: e.bf === 1 ? 1 : 0 }));
  return { pid: b.pid, ver: b.ver, run: int(b.run, 1000), hours: num(b.hours, 1e6), lv: int(b.lv, 2000), snap: snapshot(b.snap), stuck: stuckList(b.stuck), events };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const headers = cors(req.headers.get('Origin'));
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const url = new URL(req.url);
    if (req.method !== 'POST' || url.pathname !== '/ping') return new Response('Stonewright stats server', { status: 404, headers });
    if (!headers['Access-Control-Allow-Origin']) return new Response('Forbidden', { status: 403 });
    let p: Ping | null = null;
    try { p = parse(await req.json()); } catch { p = null; }
    if (!p) return new Response('Bad request', { status: 400, headers });
    const now = new Date().toISOString();
    const day = now.slice(0, 10), hour = now.slice(0, 13); // UTC: "2026-12-02", "2026-12-02T21"
    const stmts = [
      env.DB.prepare(`INSERT INTO players (pid, first_day, last_day, ver, run, hours, lv, pings) VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, 1)
        ON CONFLICT(pid) DO UPDATE SET last_day = ?2, ver = ?3, run = ?4, hours = ?5, lv = ?6, pings = pings + 1`)
        .bind(p.pid, day, p.ver, p.run, p.hours, p.lv),
      ...p.events.map((e) => env.DB.prepare('INSERT OR IGNORE INTO events (pid, run, k, hours, off, lv, ver, day, bf) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)')
        .bind(p!.pid, e.run, e.k, e.t, e.off, e.lv, p!.ver, day, e.bf)),
      // The latest snapshot each day, and each hour (the hourly history, 2026-12-02).
      ...(p.snap ? [
        env.DB.prepare(`INSERT INTO snapshots (pid, day, run, hours, ver, data, stuck) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
          ON CONFLICT(pid, day) DO UPDATE SET run = ?3, hours = ?4, ver = ?5, data = ?6, stuck = ?7`).bind(p.pid, day, p.run, p.hours, p.ver, p.snap, p.stuck),
        env.DB.prepare(`INSERT INTO snapshot_hours (pid, hour, run, hours, ver, data, stuck) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
          ON CONFLICT(pid, hour) DO UPDATE SET run = ?3, hours = ?4, ver = ?5, data = ?6, stuck = ?7`).bind(p.pid, hour, p.run, p.hours, p.ver, p.snap, p.stuck),
      ] : []),
    ];
    await env.DB.batch(stmts);
    return new Response(JSON.stringify({ ok: true, events: p.events.length }), { headers: { ...headers, 'Content-Type': 'application/json' } });
  },
} satisfies ExportedHandler<Env>;
