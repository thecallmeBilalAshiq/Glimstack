'use client';
// Scan / Rescan (behind Turnstile), queue polling and browser-side export. No server code may be imported here.
import type { Report } from '@glimstack/engine';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toCsv } from '../../../lib/export.ts';
import { Icon } from '../../ui.tsx';

type Turnstile = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

export const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '';
let loading: Promise<Turnstile> | undefined;
/** Loads Cloudflare's widget script once. Trusted by the CSP's 'strict-dynamic', since our nonce'd code adds it. */
export const loadTurnstile = () =>
  (loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error('no turnstile'));
    s.onerror = reject;
    document.head.append(s);
  }));

export function ScanControls(props: {
  domain: string;
  label: string;
  pendingId: string | null;
  autoStart: boolean;
  /** Rescan in the report header: the bot check shows only if Cloudflare needs an interaction. */
  quiet?: boolean;
}) {
  const router = useRouter();
  const [scanId, setScanId] = useState(props.pendingId);
  const [message, setMessage] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef('');
  const autoStarted = useRef(false);

  // The widget only while there's no scan to wait for.
  useEffect(() => {
    if (scanId) return;
    let gone = false;
    loadTurnstile().then(
      (ts) => {
        if (gone || !box.current) return;
        widget.current = ts.render(box.current, {
          sitekey: SITE_KEY,
          callback: setToken,
          'expired-callback': () => setToken(''),
          ...(props.quiet && { appearance: 'interaction-only' }),
        });
      },
      () => setMessage('The bot check could not load. Check your connection and reload.'),
    );
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = '';
      setToken('');
    };
  }, [scanId, props.quiet]);

  // Poll every 1.5 s (PLAN §11) until the scan finishes, then re-render the page with the new report.
  useEffect(() => {
    if (!scanId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    let errors = 0; // consecutive failed polls: a down API must not be polled forever
    const tick = async () => {
      const res = await fetch(`/api/scans/${scanId}`, { cache: 'no-store' }).catch(() => null);
      const data = (await res?.json().catch(() => null)) as {
        status?: string;
        queuePosition?: number;
      } | null;
      if (gone) return;
      if (data?.status === 'done') {
        setMessage('');
        setScanId(null);
        router.refresh();
      } else if (data?.status === 'failed' || res?.status === 404) {
        setMessage('The scan failed. Please try again later.');
        setScanId(null);
      } else if (!res?.ok && ++errors >= 20) {
        setMessage("We can't reach the scanner right now. Refresh the page to check again.");
        setScanId(null);
      } else {
        if (res?.ok) errors = 0;
        setMessage(
          data?.status === 'queued' ? `You're #${data.queuePosition} in line.` : 'Scanning…',
        );
        timer = setTimeout(tick, 1_500);
      }
    };
    tick();
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [scanId, router]);

  const scan = async () => {
    setBusy(true);
    const res = await fetch('/api/scans', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: props.domain, token }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as {
      scanId?: string;
      report?: unknown;
      error?: { message?: string };
    } | null;
    setBusy(false);
    setToken(''); // tokens are single use
    if (widget.current) window.turnstile?.reset(widget.current);
    if (data?.scanId) setScanId(data.scanId);
    else if (data?.report) router.refresh();
    else setMessage(data?.error?.message ?? 'Could not start the scan. Please try again.');
  };

  // Arriving from the home page: start as soon as the bot check passes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: scan reads the latest token; run once per token
  useEffect(() => {
    if (props.autoStart && token && !autoStarted.current) {
      autoStarted.current = true;
      scan();
    }
  }, [props.autoStart, token]);

  return (
    <div className={`controls${props.quiet ? ' controls-quiet' : ''}`}>
      {!scanId && (
        <>
          <div ref={box} className="turnstile" />
          <button
            type="button"
            className={`btn btn-primary${props.quiet ? '' : ' btn-lg'}`}
            onClick={scan}
            disabled={!token || busy}
          >
            <Icon name={props.quiet ? 'refresh' : 'search'} size={18} />
            {busy ? 'Starting…' : props.label}
          </button>
        </>
      )}
      {scanId && <span className="progress" aria-hidden="true" />}
      {/* While a scan runs the line reports progress; otherwise any message is an error. */}
      <p role="status" className={scanId ? 'progress-text' : message ? 'alert' : 'status-empty'}>
        {scanId ? message || 'Starting the scan…' : message}
      </p>
    </div>
  );
}

export function ExportButtons({ report, domain }: { report: Report; domain: string }) {
  const save = (text: string, type: string, ext: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = `glimstack-${domain}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <p className="actions">
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => save(JSON.stringify(report, null, 2), 'application/json', 'json')}
      >
        <Icon name="download" size={18} />
        Export JSON
      </button>
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => save(toCsv(report), 'text/csv', 'csv')}
      >
        <Icon name="download" size={18} />
        Export CSV
      </button>
    </p>
  );
}
