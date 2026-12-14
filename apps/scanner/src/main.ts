// Scanner entry point. Env: DATABASE_URL (required), SCAN_CONCURRENCY (default 3, PLAN §9).
import postgres from 'postgres';
import { type AsnDb, loadAsnFile, refreshAsnFile } from './collectors/asn.ts';
import { defaultCollectors } from './collectors/index.ts';
import { closeBrowser } from './page/collector.ts';
import { removeScreenshots, storageFromEnv } from './page/screenshot.ts';
import { reap } from './queue.ts';
import { KEEP_SCANS, pruneScans } from './retention.ts';
import { startWorker } from './worker.ts';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}
const concurrency = Number(process.env.SCAN_CONCURRENCY ?? 3);
if (!Number.isInteger(concurrency) || concurrency < 1) {
  console.error('SCAN_CONCURRENCY must be a positive integer');
  process.exit(1);
}

// IP ownership data: loaded in the background at start, refreshed weekly (section B is unavailable until then).
// Checked hourly: a failed download retries within the hour, and a 7-day timer would always find the
// copy a few seconds short of 7 days old and skip it.
const asnPath = process.env.ASN_DATA_PATH ?? '/tmp/glimstack/ip2asn-combined.tsv.gz';
let asnDb: AsnDb | null = null;
const loadAsn = () =>
  refreshAsnFile(asnPath)
    .then(async (fresh) => {
      if (fresh || !asnDb) asnDb = await loadAsnFile(asnPath);
    })
    .catch((error) => console.error('ASN data load failed', error));
void loadAsn();
const asnTimer = setInterval(loadAsn, 3_600_000);
const collectors = defaultCollectors(() => asnDb);

const sql = postgres(url, { max: concurrency + 1, onnotice: () => {} });
const worker = startWorker(sql, { concurrency, collectors });
const reaper = setInterval(() => {
  reap(sql).catch((error) => console.error('reaper failed', error));
}, 60_000);
const storage = storageFromEnv();
const retention = setInterval(() => {
  pruneScans(sql, KEEP_SCANS, storage ? removeScreenshots(storage) : undefined)
    .then((n) => n > 0 && console.log(`retention: deleted ${n} old scans`))
    .catch((error) => console.error('retention failed', error));
}, 3_600_000);
console.log(`scanner up: concurrency ${concurrency}`);

// Docker sends SIGTERM on stop: finish running scans, then exit (the reaper requeues any we lose).
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.once(signal, async () => {
    console.log(`${signal}: finishing running scans`);
    clearInterval(reaper);
    clearInterval(retention);
    clearInterval(asnTimer);
    await worker.stop();
    await closeBrowser();
    await sql.end();
    process.exit(0);
  });
}
