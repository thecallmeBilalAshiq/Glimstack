import type { Metadata } from 'next';
import { Doto, Geist, Geist_Mono } from 'next/font/google';
import Link from 'next/link';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { REPO_URL, SITE_URL } from '../lib/site.ts';
import { SiteFooter } from './footer.tsx';
import { GitHubMark, Logo } from './ui.tsx';
import './globals.css';

// next/font self-hosts the files under /_next/static, so the CSP's font-src 'self' still holds.
const sans = Geist({ subsets: ['latin'], variable: '--font-sans', display: 'swap' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap' });
// Dot-matrix display type for readouts, numbers and grades: the "robot screen" voice.
const dot = Doto({
  subsets: ['latin'],
  variable: '--font-dot',
  weight: ['700', '900'],
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Glimstack: see what any website is built with', template: '%s · Glimstack' },
  description:
    'Free tech stack lookup. Enter a URL and get a full report, or install the Chrome extension.',
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  await connection(); // the CSP nonce in proxy.ts only reaches pages rendered per request
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${dot.variable}`}>
      <body>
        {/* The dot grid and a slow scan line behind every page. Decorative. */}
        <div className="bg-fx" aria-hidden="true">
          <span />
        </div>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="site-header">
          <div className="wrap header-inner">
            <Link href="/" className="brand">
              <Logo />
              <span>Glimstack</span>
            </Link>
            <nav aria-label="Main" className="main-nav">
              <Link href="/extension">Extension</Link>
              <Link href="/bot">Our bot</Link>
              <a href={REPO_URL} className="icon-link" aria-label="Glimstack on GitHub">
                <GitHubMark />
              </a>
              <Link href="/#scan" className="btn btn-sm btn-primary nav-cta">
                Scan a site
              </Link>
            </nav>
          </div>
        </header>
        <main id="main">{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
