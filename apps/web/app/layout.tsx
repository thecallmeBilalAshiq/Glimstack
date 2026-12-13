import type { Metadata } from 'next';
import Link from 'next/link';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { REPO_URL, SITE_URL } from '../lib/site.ts';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Glimstack: see what any website is built with', template: '%s · Glimstack' },
  description:
    'Free tech stack lookup. Enter a URL and get a full report, or install the Chrome extension.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // the CSP nonce in proxy.ts only reaches pages rendered per request
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="wrap bar">
          <Link href="/" className="brand">
            Glimstack
          </Link>
          <nav aria-label="Main">
            <Link href="/extension">Extension</Link>
            <Link href="/bot">Our bot</Link>
          </nav>
        </header>
        <main id="main" className="wrap">
          {children}
        </main>
        <footer className="wrap bar">
          <nav aria-label="Footer">
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/bot">Bot</Link>
            <a href={REPO_URL}>Source on GitHub</a>
          </nav>
        </footer>
      </body>
    </html>
  );
}
