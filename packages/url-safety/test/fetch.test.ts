// A local node:http server stands in for the internet. Test hostnames resolve (via the injected
// resolver) to 127.0.0.1, and the test-only hooks allow 127.0.0.1 and nothing else.
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type SafeFetchOptions, safeFetch } from '../src/index.ts';

let server: Server;
let options: SafeFetchOptions;

const hosts: Record<string, string[]> = {
  'site.test': ['127.0.0.1'],
  'other.test': ['127.0.0.1'],
  'private.test': ['10.0.0.1'],
};

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = req.url ?? '/';
    const redirect = (location: string) => res.writeHead(302, { location }).end();
    if (path === '/ok') res.end(`hello ${req.headers.host} ${req.headers['user-agent']}`);
    else if (path === '/echo') {
      let body = '';
      req.on('data', (c) => {
        body += c;
      });
      req.on('end', () => res.end(`${req.method} ${req.headers['content-type']} ${body}`));
    } else if (path === '/to-ip') redirect('http://10.0.0.1/');
    else if (path === '/to-private-host') redirect('http://private.test/');
    else if (path === '/to-other') redirect('http://other.test/ok');
    else if (path.startsWith('/chain/')) {
      const n = Number(path.slice('/chain/'.length));
      if (n < 5) redirect(`/chain/${n + 1}`);
      else res.end('end of chain');
    } else if (path === '/loop') redirect('/loop');
    else if (path === '/big') {
      // No content-length: chunked, so the cap must trip while streaming.
      res.write('x'.repeat(1024));
      res.write('x'.repeat(1024));
      res.end('x'.repeat(1024));
    } else if (path === '/big-declared') {
      res.writeHead(200, { 'content-length': '3072' }).end('x'.repeat(3072));
    } else if (path === '/slow') {
      // never answers
    } else res.writeHead(404).end();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  options = {
    resolve: async (host) => hosts[host] ?? [],
    testOnly: {
      allowAddress: (ip) => ip === '127.0.0.1',
      connectPort: (server.address() as AddressInfo).port,
    },
  };
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe('safeFetch', () => {
  it('fetches a page through the pinned address with the bot User-Agent', async () => {
    // site.test does not exist in real DNS, so this only works if the connection uses the pin.
    const res = await safeFetch('http://site.test/ok', options);
    expect(res.status).toBe(200);
    expect(new TextDecoder().decode(res.body)).toBe('hello site.test GlimstackBot/1.0');
    expect(res.redirects).toEqual([]);
  });

  it('POST sends a JSON body and never follows a redirect', async () => {
    const res = await safeFetch('http://site.test/echo', {
      ...options,
      method: 'POST',
      body: '{"a":1}',
    });
    expect(new TextDecoder().decode(res.body)).toBe('POST application/json {"a":1}');
    await expect(
      safeFetch('http://site.test/to-other', { ...options, method: 'POST', body: '{}' }),
    ).rejects.toMatchObject({ code: 'too_many_redirects' });
  });

  it('re-resolves and re-pins on a redirect to another host', async () => {
    const res = await safeFetch('http://site.test/to-other', options);
    expect(res.url).toBe('http://other.test/ok');
    expect(res.redirects).toEqual(['http://other.test/ok']);
    expect(new TextDecoder().decode(res.body)).toContain('hello other.test');
  });

  it('refuses a redirect to http://10.0.0.1/ on the second hop', async () => {
    await expect(safeFetch('http://site.test/to-ip', options)).rejects.toMatchObject({
      code: 'ip_literal',
    });
  });

  it('refuses a redirect to a host that resolves to 10.0.0.1', async () => {
    await expect(safeFetch('http://site.test/to-private-host', options)).rejects.toMatchObject({
      code: 'private_address',
    });
  });

  it('follows exactly 5 redirects', async () => {
    const res = await safeFetch('http://site.test/chain/0', options);
    expect(res.redirects).toHaveLength(5);
    expect(res.url).toBe('http://site.test/chain/5');
  });

  it('refuses a chain longer than 5 hops', async () => {
    await expect(safeFetch('http://site.test/loop', options)).rejects.toMatchObject({
      code: 'too_many_redirects',
    });
  });

  it('aborts a streamed body over the cap', async () => {
    await expect(
      safeFetch('http://site.test/big', { ...options, maxBytes: 2000 }),
    ).rejects.toMatchObject({ code: 'too_large' });
  });

  it('refuses a declared content-length over the cap', async () => {
    await expect(
      safeFetch('http://site.test/big-declared', { ...options, maxBytes: 2000 }),
    ).rejects.toMatchObject({ code: 'too_large' });
  });

  it('gives up after the total time limit', async () => {
    await expect(
      safeFetch('http://site.test/slow', { ...options, timeoutMs: 200 }),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it('blocks loopback by default, even with an injected resolver', async () => {
    await expect(
      safeFetch('http://site.test/ok', { resolve: options.resolve }),
    ).rejects.toMatchObject({ code: 'private_address' });
  });
});
