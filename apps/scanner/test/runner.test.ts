import type { SectionId } from '@glimstack/engine';
import { describe, expect, test } from 'vitest';
import { type Collector, runCollectors } from '../src/runner.ts';

const ok = (id: SectionId, data: unknown, ms = 0): Collector => ({
  sections: [id],
  timeoutMs: 1_000,
  run: () =>
    new Promise((r) => setTimeout(() => r({ sections: { [id]: { status: 'ok', data } } }), ms)),
});

describe('runCollectors', () => {
  test('a throwing or hanging collector becomes unavailable; the others still report', async () => {
    let aborted = false;
    const { sections } = await runCollectors('https://example.com/', [
      ok('D', { a: 1 }),
      {
        sections: ['G'],
        timeoutMs: 1_000,
        run: async () => Promise.reject(new Error('tls broke')),
      },
      {
        sections: ['B', 'C'],
        timeoutMs: 50,
        run: (_url, signal) =>
          new Promise(() => {
            signal.addEventListener('abort', () => {
              aborted = true;
            });
          }),
      },
    ]);
    expect(sections).toEqual({
      D: { status: 'ok', data: { a: 1 } },
      G: { status: 'unavailable', reason: 'tls broke' },
      B: { status: 'unavailable', reason: 'timed out after 50 ms' },
      C: { status: 'unavailable', reason: 'timed out after 50 ms' },
    });
    expect(aborted).toBe(true);
  });

  test('the scan budget caps every collector', async () => {
    const start = performance.now();
    const { sections } = await runCollectors('https://example.com/', [ok('A', 1, 5_000)], 40);
    expect(sections.A).toEqual({ status: 'unavailable', reason: 'timed out after 40 ms' });
    expect(performance.now() - start).toBeLessThan(1_000);
  });

  test('blocked sections pass through untouched, and signals from all collectors merge', async () => {
    const page: Collector = {
      sections: ['A'],
      timeoutMs: 100,
      run: async () => ({ sections: { A: { status: 'blocked', reason: 'bot challenge' } } }),
    };
    const dns: Collector = {
      sections: ['D'],
      timeoutMs: 100,
      run: async () => ({ sections: {}, signals: { dns: { mx: ['mx.example.com'] } } }),
    };
    expect(await runCollectors('https://example.com/', [page, dns])).toEqual({
      sections: { A: { status: 'blocked', reason: 'bot challenge' } },
      signals: { dns: { mx: ['mx.example.com'] } },
      facts: {},
    });
  });
});
