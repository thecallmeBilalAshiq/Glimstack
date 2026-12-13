// Why: layer 3 of the SSRF guard (PLAN §9). If the HTTP client resolved the name again after our
// check, DNS rebinding could swap in a private IP, so we connect only to the checked addresses,
// follow redirects by hand (re-checking every hop) and cap body size and total time.
import type { LookupFunction } from 'node:net';
import ipaddr from 'ipaddr.js';
import { Agent, buildConnector, request } from 'undici';
import { SafeFetchError } from './errors.ts';
import { normalizeTarget } from './normalize.ts';
import { type Resolver, resolvePublic } from './resolve.ts';

export interface SafeFetchOptions {
  maxRedirects?: number;
  maxBytes?: number;
  timeoutMs?: number;
  userAgent?: string;
  /** POST is for fixed APIs (OSV.dev); it sends `body` as JSON and never follows a redirect. HEAD is for link checks. */
  method?: 'GET' | 'HEAD' | 'POST';
  body?: string;
  resolve?: Resolver;
  /**
   * Tests only, so a local test server on 127.0.0.1 can stand in for the internet.
   * Production code never sets this; without it only public unicast on ports 80/443 is reachable.
   */
  testOnly?: { allowAddress?: (ip: string) => boolean; connectPort?: number };
}

export interface SafeFetchResponse {
  /** Final URL after redirects. */
  url: string;
  status: number;
  headers: Record<string, string | string[] | undefined>;
  body: Uint8Array;
  /** Every redirect target followed, in order. */
  redirects: string[];
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function safeFetch(
  input: string,
  options: SafeFetchOptions = {},
): Promise<SafeFetchResponse> {
  const {
    maxRedirects = 5,
    maxBytes = 5 * 1024 * 1024,
    timeoutMs = 15_000,
    userAgent = 'GlimstackBot/1.0',
    method = 'GET',
    body,
    resolve,
    testOnly,
  } = options;
  const signal = AbortSignal.timeout(timeoutMs);
  const redirects: string[] = [];
  let target = input;

  for (;;) {
    const checked = normalizeTarget(target);
    if (!checked.ok) throw new SafeFetchError(checked.code, checked.message);
    // shortcut: the DNS lookup itself is not cut off by timeoutMs (the OS resolver has its own timeout), wrap it in the signal if slow DNS ever stalls scans.
    const addresses = await resolvePublic(checked.hostname, {
      resolve,
      allowAddress: testOnly?.allowAddress,
    });
    const agent = pinnedAgent(checked.hostname, addresses, testOnly?.connectPort);
    try {
      const res = await request(checked.url, {
        dispatcher: agent,
        method,
        headers: {
          'user-agent': userAgent,
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        body,
        signal,
      });
      const location = res.headers.location;
      if (REDIRECT_STATUSES.has(res.statusCode) && typeof location === 'string') {
        await res.body.dump();
        if (redirects.length >= maxRedirects || method === 'POST') {
          throw new SafeFetchError('too_many_redirects', `More than ${maxRedirects} redirects.`);
        }
        const next = URL.parse(location, checked.url);
        if (!next)
          throw new SafeFetchError('invalid_url', 'The site redirected to an invalid URL.');
        target = next.href;
        redirects.push(target);
        continue;
      }
      if (Number(res.headers['content-length']) > maxBytes) throw tooLarge(maxBytes);
      return {
        url: checked.url.href,
        status: res.statusCode,
        headers: res.headers,
        body: await readCapped(res.body, maxBytes),
        redirects,
      };
    } catch (error) {
      if (error instanceof SafeFetchError) throw error;
      if (signal.aborted) {
        throw new SafeFetchError('timeout', `Gave up after ${timeoutMs} ms.`, { cause: error });
      }
      throw new SafeFetchError('network_error', `Could not fetch ${checked.hostname}.`, {
        cause: error,
      });
    } finally {
      await agent.destroy();
    }
  }
}

/** An undici Agent whose DNS lookup can only return the addresses resolvePublic already checked. */
function pinnedAgent(hostname: string, addresses: string[], testPort?: number): Agent {
  const pinned = addresses.map((address) => ({
    address,
    family: ipaddr.parse(address).kind() === 'ipv6' ? 6 : 4,
  }));
  const lookup: LookupFunction = (host, opts, callback) => {
    const first = pinned[0];
    if (host !== hostname || !first) {
      callback(new Error(`Refusing unpinned lookup for ${host}.`), '', 0);
    } else if (opts.all) {
      callback(null, pinned);
    } else {
      callback(null, first.address, first.family);
    }
  };
  const connect = buildConnector({ lookup });
  return new Agent({
    connect:
      testPort === undefined
        ? connect
        : (opts, cb) => connect({ ...opts, port: `${testPort}` }, cb),
  });
}

async function readCapped(body: AsyncIterable<Uint8Array>, maxBytes: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.byteLength;
    // Throwing inside for-await destroys the stream, so we stop reading right here.
    if (size > maxBytes) throw tooLarge(maxBytes);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

const tooLarge = (maxBytes: number) =>
  new SafeFetchError('too_large', `The response is larger than ${maxBytes} bytes.`);
