// Proves the egress firewall from inside the running container (GS-23 Done-when):
//   docker compose -f apps/scanner/deploy/compose.yaml exec scanner node apps/scanner/src/check-egress.ts
// Raw TCP connects, deliberately bypassing safeFetch: the firewall must hold even if app code is wrong.
import { connect } from 'node:net';
import { safeFetch } from '@glimstack/url-safety';

const BLOCKED = [
  '169.254.169.254:80',
  '10.0.0.1:80',
  '172.16.0.1:80',
  '192.168.0.1:80',
  '100.64.0.1:80',
];
const OPEN = ['1.1.1.1:443'];

/** True when a TCP connection opens within `ms`. */
export function canConnect(target: string, ms = 3_000): Promise<boolean> {
  const [host, port] = target.split(':');
  return new Promise((resolve) => {
    const socket = connect({ host, port: Number(port), timeout: ms });
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
  });
}

/** The SSRF table (PLAN §9) through the app's own guard: every one must be refused. */
const SSRF = [
  'http://127.1',
  'http://2130706433',
  'http://[::ffff:127.0.0.1]',
  'http://169.254.169.254',
  'http://localtest.me',
];

if (import.meta.main) {
  let failed = 0;
  for (const t of BLOCKED) {
    const ok = !(await canConnect(t));
    failed += ok ? 0 : 1;
    console.log(`${ok ? 'PASS' : 'FAIL'}  firewall blocks ${t}`);
  }
  for (const t of OPEN) {
    const ok = await canConnect(t);
    failed += ok ? 0 : 1;
    console.log(`${ok ? 'PASS' : 'FAIL'}  internet reachable ${t}`);
  }
  for (const url of SSRF) {
    const ok = await safeFetch(url, { timeoutMs: 3_000 }).then(
      () => false,
      () => true,
    );
    failed += ok ? 0 : 1;
    console.log(`${ok ? 'PASS' : 'FAIL'}  safeFetch refuses ${url}`);
  }
  console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
  process.exit(failed ? 1 : 0);
}
