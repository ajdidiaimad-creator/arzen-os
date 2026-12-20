/** ARZEN OS worker: runs every scheduled job each WORKER_INTERVAL_SECONDS (default 30). Usage: npm run worker [-- --once] */
import { runOnce } from '../src/server/ops/worker';
import { getSql } from '../src/server/core/db';

const once = process.argv.includes('--once');
const interval = Math.max(5, Number(process.env.WORKER_INTERVAL_SECONDS ?? 30)) * 1000;
let stopping = false;
process.on('SIGTERM', () => { stopping = true; });
process.on('SIGINT', () => { stopping = true; });

async function main() {
  do {
    const started = Date.now();
    const r = await runOnce();
    const errors = Object.entries(r).filter(([, v]) => v && typeof v === 'object' && 'error' in (v as any));
    console.log(JSON.stringify({ at: new Date().toISOString(), ms: Date.now() - started, errors: errors.map(([k]) => k), result: r }));
    if (once) break;
    for (let t = 0; t < interval && !stopping; t += 1000) await new Promise((res) => setTimeout(res, 1000));
  } while (!stopping);
  await getSql().end({ timeout: 5 });
}
main().catch((e) => { console.error(e); process.exit(1); });
