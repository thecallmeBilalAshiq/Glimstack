'use client';
// "Get a token" behind Turnstile (GS-31). The token comes back in an httpOnly cookie, so a refresh shows the record.
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { loadTurnstile, SITE_KEY } from '../controls.tsx';

export function GetToken({ domain, label }: { domain: string; label: string }) {
  const router = useRouter();
  const [token, setToken] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef('');

  useEffect(() => {
    let gone = false;
    loadTurnstile().then(
      (ts) => {
        if (gone || !box.current) return;
        widget.current = ts.render(box.current, {
          sitekey: SITE_KEY,
          callback: setToken,
          'expired-callback': () => setToken(''),
        });
      },
      () => setMessage('The bot check could not load. Check your connection and reload.'),
    );
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = '';
    };
  }, []);

  const get = async () => {
    setBusy(true);
    const res = await fetch('/api/verify', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ domain, token }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { error?: { message?: string } } | null;
    setBusy(false);
    setToken(''); // Turnstile tokens are single use
    if (widget.current) window.turnstile?.reset(widget.current);
    if (res?.ok) router.refresh();
    else setMessage(data?.error?.message ?? 'Could not get a token. Please try again.');
  };

  return (
    <div className="controls">
      <div ref={box} className="turnstile" />
      <button type="button" className="btn btn-primary" onClick={get} disabled={!token || busy}>
        {label}
      </button>
      <p role="status" className={message ? 'alert' : 'status-empty'}>
        {message}
      </p>
    </div>
  );
}
