// `npm run report`: runs each query in report.sql against the live database and prints the results as tables.
// (`wrangler d1 execute --file` only prints a summary, not the rows.)
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const WRANGLER = fileURLToPath(new URL('./node_modules/wrangler/bin/wrangler.js', import.meta.url));
// Names for known players (players.local.json: { pid: name }). Kept out of git: the repo is public and the stats are
// anonymous, so the names stay on this machine.
let NAMES = {};
try { NAMES = JSON.parse(readFileSync(new URL('./players.local.json', import.meta.url), 'utf8')); } catch { /* none */ }
const named = (r) => (r.pid ? { who: NAMES[r.pid] ?? r.pid.slice(0, 8), ...Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'pid')) } : r);
const sql = readFileSync(new URL('./report.sql', import.meta.url), 'utf8');
const blocks = sql.split(/;\s*\n/).map((b) => b.trim()).filter((b) => b.replace(/--[^\n]*\n?/g, '').trim());

for (const block of blocks) {
  const title = (block.match(/^--\s*(.*)$/m)?.[1] ?? '').replace(/^`npm run report`: /, '');
  const query = block.replace(/--[^\n]*\n?/g, ' ').replace(/\s+/g, ' ').trim();
  // Run wrangler's own script with Node (no shell, so the query reaches it whole on Windows too).
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', 'stonewright-stats', '--remote', '--json', '--command', query], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const rows = JSON.parse(out)[0]?.results ?? [];
  console.log(`\n${title}`);
  if (!rows.length) { console.log('  (none yet)'); continue; }
  // The stuck list reads better as lines under each player than squeezed into a table cell.
  if ('stuck' in rows[0]) {
    for (const r of rows.map(named)) {
      console.log(`  ${r.who} (${r.hours} h):`);
      for (const line of JSON.parse(r.stuck ?? '[]')) console.log(`    - ${line}`);
    }
    continue;
  }
  console.table(rows.map(named));
}
