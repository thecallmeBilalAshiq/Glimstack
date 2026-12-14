// Child process for collector.test.ts: does Chromium survive our own SIGTERM drain?
import { getBrowser } from '../../src/page/collector.ts';

const browser = await getBrowser();
process.once('SIGTERM', async () => {
  await new Promise((r) => setTimeout(r, 1_000)); // a running scan finishing
  console.log(browser.isConnected() ? 'connected' : 'closed');
  await browser.close();
  process.exit(0);
});
process.kill(process.pid, 'SIGTERM');
