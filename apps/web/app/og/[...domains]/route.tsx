// GET /og/<domain> and /og/<a>/<b>: the share card (PLAN §23, GS-34), a 1200×630 PNG of the grade card
// that link previews show. Rendered by next/og (Satori): text only, no HTML is parsed, and hostnames are
// normalized first. Excluded from the page CSP in proxy.ts: an image needs none.
import type { Grade } from '@glimstack/engine';
import { normalizeTarget } from '@glimstack/url-safety';
import { ImageResponse } from 'next/og';
import { gradeOf } from '../../../lib/case.ts';
import { db } from '../../../lib/db.ts';
import { loadSite } from '../../../lib/scans.ts';

const COLORS: Record<string, string> = {
  A: '#137333',
  B: '#3c7d1e',
  C: '#9a6700',
  D: '#b06000',
  E: '#c5221f',
  F: '#a50e0e',
};
const INK = '#1a1a1a';
const MUTED = '#5c5c5c';
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function Side({ host, grade, wide }: { host: string; grade: Grade | null; wide: boolean }) {
  const letter = grade?.letter ?? '?';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 120,
            height: 120,
            borderRadius: 24,
            fontSize: 88,
            fontWeight: 700,
            color: '#fff',
            background: COLORS[letter] ?? MUTED,
          }}
        >
          {letter}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: wide ? 52 : 38, fontWeight: 700 }}>
            {clip(host, wide ? 30 : 20)}
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: MUTED }}>
            {!grade
              ? 'Not scanned yet'
              : grade.score === null
                ? 'Not graded'
                : `${grade.score}/100`}
          </div>
        </div>
      </div>
      {grade?.subScores.map((s) => (
        <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 24 }}>
          <div style={{ display: 'flex', width: 170 }}>{s.label}</div>
          <div
            style={{
              display: 'flex',
              width: wide ? 520 : 240,
              height: 18,
              background: '#e6e6e6',
              borderRadius: 9,
            }}
          >
            <div
              style={{
                width: `${s.score ?? 0}%`,
                height: 18,
                borderRadius: 9,
                background:
                  (s.score ?? 0) >= 75 ? COLORS.A : (s.score ?? 0) >= 45 ? COLORS.C : COLORS.F,
              }}
            />
          </div>
          <div style={{ display: 'flex', color: MUTED }}>{s.score === null ? 'n/a' : s.score}</div>
        </div>
      ))}
    </div>
  );
}

export async function GET(_req: Request, { params }: { params: Promise<{ domains: string[] }> }) {
  const targets = (await params).domains.map(normalizeTarget);
  if (targets.length > 2 || !targets.every((t) => t.ok))
    return new Response('Not found', { status: 404 });
  const sides = await Promise.all(
    targets.map(async ({ hostname }) => {
      const { report } = await loadSite(db(), hostname);
      return { host: hostname, grade: report && gradeOf(report) };
    }),
  );
  const wide = sides.length === 1;
  return new ImageResponse(
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        padding: 44,
        background: '#fbf8f1',
        color: INK,
        fontFamily: 'sans-serif',
        border: '14px solid #d9cfb8',
      }}
    >
      <div
        style={{ display: 'flex', fontSize: 28, color: MUTED, letterSpacing: 4, marginBottom: 20 }}
      >
        {wide ? 'CASE FILE · OVERALL GRADE' : 'CASE FILE · SIDE BY SIDE'}
      </div>
      <div style={{ display: 'flex', flex: 1, gap: 48 }}>
        {sides.map((s) => (
          <Side key={s.host} {...s} wide={wide} />
        ))}
      </div>
      <div style={{ display: 'flex', fontSize: 28, fontWeight: 700 }}>
        Glimstack
        <span style={{ fontWeight: 400, color: MUTED }}>
          &nbsp;· free tech stack and health report
        </span>
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff' },
    },
  );
}
