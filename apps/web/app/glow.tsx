'use client';
// The cursor spotlight on `.glow` cards: sets --mx/--my on the card under the pointer. CSSOM writes like
// style.setProperty are allowed by the page CSP (only inline style attributes in markup are blocked).
import { useEffect } from 'react';

export function Glow() {
  useEffect(() => {
    const move = (e: PointerEvent) => {
      const card = (e.target as Element | null)?.closest?.<HTMLElement>('.glow');
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - r.left}px`);
      card.style.setProperty('--my', `${e.clientY - r.top}px`);
    };
    document.addEventListener('pointermove', move, { passive: true });
    return () => document.removeEventListener('pointermove', move);
  }, []);
  return null;
}
