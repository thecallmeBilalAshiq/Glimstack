import { scoreVibe } from '@glimstack/engine';
import { describe, expect, test } from 'vitest';
import { detectInWorker } from '../src/detect.ts';
import { isBotChallenge } from '../src/page/collector.ts';
import { robotsBlocks } from '../src/page/robots.ts';
import { pageSections } from '../src/worker.ts';

describe('robotsBlocks', () => {
  test('our own group with Disallow: / blocks', () => {
    expect(robotsBlocks('User-agent: GlimstackBot\nDisallow: /')).toBe(true);
    expect(robotsBlocks('user-agent: glimstackbot # us\ndisallow: /  ')).toBe(true);
  });
  test('rules for * or other bots, and empty Disallow, do not block', () => {
    expect(robotsBlocks('User-agent: *\nDisallow: /')).toBe(false);
    expect(robotsBlocks('User-agent: GPTBot\nDisallow: /')).toBe(false);
    expect(robotsBlocks('User-agent: GlimstackBot\nDisallow:')).toBe(false);
    expect(robotsBlocks('')).toBe(false);
  });
  test('a group shared with other agents counts; a new group after rules does not inherit', () => {
    expect(robotsBlocks('User-agent: Foo\nUser-agent: GlimstackBot\nDisallow: /')).toBe(true);
    expect(robotsBlocks('User-agent: GlimstackBot\nAllow: /\nUser-agent: Foo\nDisallow: /')).toBe(
      false,
    );
  });
  test('longest rule wins, Allow wins a tie; paths are prefixes', () => {
    const r = 'User-agent: GlimstackBot\nDisallow: /\nAllow: /shop';
    expect(robotsBlocks(r, '/shop/item')).toBe(false);
    expect(robotsBlocks(r, '/blog')).toBe(true);
    expect(robotsBlocks('User-agent: GlimstackBot\nDisallow: /private', '/')).toBe(false);
    expect(robotsBlocks('User-agent: GlimstackBot\nDisallow: /\nAllow: /', '/')).toBe(false);
  });
});

describe('isBotChallenge', () => {
  test('Cloudflare challenge header, or a challenge title on 403/429/503', () => {
    expect(isBotChallenge(200, { 'cf-mitigated': 'challenge' }, '')).toBe(true);
    expect(isBotChallenge(403, {}, 'Just a moment...')).toBe(true);
    expect(isBotChallenge(503, {}, 'Attention Required! | Cloudflare')).toBe(true);
  });
  test('a normal page, or an error page with a normal title, is not', () => {
    expect(isBotChallenge(200, {}, 'Just a moment with our CEO')).toBe(false);
    expect(isBotChallenge(404, {}, 'Not found')).toBe(false);
    expect(isBotChallenge(403, {}, 'Forbidden')).toBe(false);
  });
});

describe('detectInWorker', () => {
  test('runs the real engine in a thread', async () => {
    const out = await detectInWorker({
      url: 'https://example.com/',
      meta: { generator: ['WordPress 6.6.1'] },
    });
    expect(out.find((d) => d.slug === 'wordpress')?.version).toBe('6.6.1');
  });

  test('a detection that overruns is cut off and its thread is terminated', async () => {
    let exited = false;
    await expect(
      detectInWorker(
        { url: 'https://example.com/' },
        {
          timeoutMs: 200,
          script: new URL('./fixtures/hang-worker.ts', import.meta.url),
          onExit: () => {
            exited = true;
          },
        },
      ),
    ).rejects.toThrow('detection timed out after 200 ms');
    await new Promise((r) => setTimeout(r, 100));
    expect(exited).toBe(true);
  });
});

describe('pageSections', () => {
  test('a blocked page passes its status to C, H–K and Q; no page means no sections', () => {
    const blocked = { status: 'blocked', reason: 'bot challenge' } as const;
    const out = pageSections(blocked, {}, {});
    expect(Object.keys(out).sort()).toEqual(['C', 'H', 'I', 'J', 'K', 'Q']);
    expect(out.H).toEqual(blocked);
    expect(pageSections(undefined, {}, {})).toEqual({});
  });

  test('an ok page builds every section; missing timings make only J unavailable', () => {
    const out = pageSections(
      { status: 'ok', data: [] },
      {
        url: 'https://x.test/',
        headers: { 'x-content-type-options': 'nosniff' },
        html: '<title>T</title>',
        dns: { cname: ['a.cloudfront.net'] },
      },
      {},
    );
    expect(out.H?.status === 'ok' && out.H.data).toMatchObject({ score: 15, grade: 'F' });
    expect(out.I?.status === 'ok' && out.I.data).toMatchObject({ title: 'T' });
    expect(out.C?.status === 'ok' && out.C.data).toMatchObject({ cdn: ['Amazon CloudFront'] });
    expect(out.J).toEqual({ status: 'unavailable', reason: 'no page timings' });
    expect(out.K?.status).toBe('ok');
    // The vibe score (GS-28) is the engine's own output for the same signals and detections.
    expect(out.Q).toEqual({
      status: 'ok',
      data: { score: 0, label: 'No clear signs of AI-built code', clues: [] },
    });
  });

  test('Q carries the vibe score with its builder and clues', () => {
    const signals = { url: 'https://demo.lovable.app/', html: '<title>Vite + React + TS</title>' };
    const out = pageSections({ status: 'ok', data: [] }, signals, {});
    expect(out.Q).toEqual({ status: 'ok', data: scoreVibe(signals, []) });
    expect(out.Q?.status === 'ok' && out.Q.data).toMatchObject({ builder: 'Lovable' });
  });
});
