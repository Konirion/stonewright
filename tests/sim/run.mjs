// The player simulator (2026-12-15): whole games, played the way the logs say people play (profiles.ts), many at once.
//   npm run sim                                         5 games each of Regular and Casual, start to finish
//   npm run sim -- --profiles regular --seeds 12        more games of one kind
//   npm run sim -- --saves <folder>                     keep a save at the start of every age...
//   npm run sim -- --from <folder> --at mithril         ...and start later runs from there, to test one age in seconds
//   npm run sim -- --seeds 1 --trace                    what one player is doing, every 12 hours
//   npm run sim -- --retire cobalt,mithril              retire at those ages (one a run), then play to the end
// Also --spend knowhow,yard (heirlooms bought as each run starts), --held 60 (start with Legacy), --nobuy (no extras).
// Other options: --hours 2500, --stop titanium (an age to end at), --jobs 8 (games at once), --json <file>.
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const root = fileURLToPath(new URL('../..', import.meta.url));
const profiles = arg('profiles', 'regular,casual').split(',');
const seeds = Number(arg('seeds', 5)), hours = Number(arg('hours', 2500));
const saves = arg('saves'), from = arg('from'), at = arg('at'), stopAt = arg('stop');
const most = Number(arg('jobs', Math.max(1, Math.floor(cpus().length * 0.6))));
if (saves) mkdirSync(saves, { recursive: true });

const todo = profiles.flatMap((profile) => [...Array(seeds).keys()].map((i) => ({ profile, seed: i + 1, hours, saves, stopAt, retireAt: arg('retire')?.split(','), spend: arg('spend')?.split(','), held: Number(arg('held', 0)) || undefined, nobuy: process.argv.includes('--nobuy'), trace: process.argv.includes('--trace'), from: from && `${from}/${profile}-${i + 1}-${at}.json` })));
const done = [];
const kids = new Set();
const stop = () => { for (const k of kids) k.kill(); process.exit(1); };
process.on('SIGINT', stop); process.on('SIGTERM', stop);

const one = (o) => new Promise((ok) => {
  const k = spawn(process.execPath, [`${root}/node_modules/vite-node/vite-node.mjs`, 'tests/sim/one.ts', JSON.stringify(o)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  kids.add(k);
  let out = '', err = '';
  k.stdout.on('data', (d) => { out += d; });
  k.stderr.on('data', (d) => { if (o.trace) process.stderr.write(d); else err += d; });
  k.on('close', () => {
    kids.delete(k);
    const line = out.split('\n').find((l) => l.startsWith('RESULT '));
    done.push({ ...o, r: line ? JSON.parse(line.slice(7)) : null, err: line ? '' : err.split('\n').filter((l) => /Error|at .*(src|sim)/.test(l)).slice(0, 5).join('\n') });
    ok();
  });
});
const t0 = Date.now();
await Promise.all([...Array(Math.min(most, todo.length))].map(async () => { while (todo.length) await one(todo.shift()); }));

const mid = (xs) => { const a = [...xs].sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : NaN; };
const span = (xs) => (xs.length ? `${mid(xs).toFixed(0).padStart(6)} ${`(${Math.min(...xs).toFixed(0)}-${Math.max(...xs).toFixed(0)})`.padEnd(13)}` : '     -'.padEnd(20));
for (const p of profiles) {
  const rs = done.filter((d) => d.profile === p && d.r).map((d) => d.r);
  if (!rs.length) continue;
  console.log(`\n${rs[0].profile}: ${rs.length} games. Median hour of game time (fastest-slowest), hours since the line before it, real days.`);
  const names = [...new Set(rs.flatMap((r) => r.marks.map((m) => m.what)))].filter((n) => /^(run \d+ )?(AGE|hireling|outpost)|yard|masterwork|RETIRED/.test(n));
  const rows = names.map((n) => ({ n, hs: rs.flatMap((r) => r.marks.filter((m) => m.what === n).map((m) => m.h)), ds: rs.flatMap((r) => r.marks.filter((m) => m.what === n).map((m) => m.day)) })).sort((a, b) => mid(a.hs) - mid(b.hs));
  let last = 0;
  for (const x of rows) {
    const age = /^(run \d+ )?AGE /.test(x.n);
    console.log(`  ${x.n.replace('AGE ', '== ').padEnd(24)}${span(x.hs)} ${age ? `+${(mid(x.hs) - last).toFixed(0)}`.padStart(6) : '      '}  day ${mid(x.ds).toFixed(0).padStart(3)}  ${x.hs.length < rs.length ? `${x.hs.length} of ${rs.length} games` : ''}`);
    if (age) last = mid(x.hs);
  }
  const avg = (f) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
  console.log(`  Played ${avg((r) => r.presentH).toFixed(0)} h of ${avg((r) => r.hours).toFixed(0)} (${avg((r) => (100 * r.presentH) / r.hours).toFixed(1)}%), no job ${avg((r) => 100 * r.idleShare).toFixed(0)}%, ${avg((r) => r.looks / r.realDays).toFixed(1)} looks a day (${avg((r) => (100 * r.alerts) / r.looks).toFixed(0)}% from alerts), ${avg((r) => r.lostH).toFixed(0)} h past the offline limit.`);
  console.log(`  Levels: ${[48, 96, 144, 192, 288, 480, 960].map((h) => { const t = rs.map((r) => r.curve.filter((c) => Math.abs(c.h - h) < 14).sort((a, b) => Math.abs(a.h - h) - Math.abs(b.h - h))[0]).filter(Boolean); return t.length ? `${h} h: total ${mid(t.map((c) => c.total))}, ${mid(t.map((c) => c.delivered))} orders, ${Math.round(mid(t.map((c) => c.crowns)) / 100) / 10}k crowns` : ''; }).filter(Boolean).join(' · ')}`);
  for (const r of rs) if (r.stuck) console.log(`  STUCK, seed ${r.seed} at ${r.hours} h: ${r.stuck}\n    ${r.dead.slice(0, 5).map(([w, n]) => `${w} ×${n}`).join(' | ')}`);
}
for (const d of done) if (d.err) console.log(`\nCRASHED: ${d.profile} seed ${d.seed}\n${d.err}`);
console.log(`\n${done.length} games, ${done.reduce((a, d) => a + (d.r?.hours ?? 0), 0).toFixed(0)} game hours in ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
if (arg('json')) writeFileSync(arg('json'), JSON.stringify(done.map((d) => d.r)));
