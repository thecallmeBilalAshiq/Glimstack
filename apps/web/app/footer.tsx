// The footer on every page, with the developer credit the owner asked for on every page.
import Link from 'next/link';
import { ISSUES_URL, RELEASE_URL, REPO_URL, TEAM } from '../lib/site.ts';
import { Logo } from './ui.tsx';

export function SiteFooter() {
  const [bilal, tayyaba] = TEAM;
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div className="footer-brand">
          <Link href="/" className="brand">
            <Logo size={24} />
            <span>Glimstack</span>
          </Link>
          <p className="muted">
            See what any website is built with. Free, no accounts, open source.
          </p>
        </div>
        <nav aria-label="Product" className="footer-col">
          <h2>Product</h2>
          <Link href="/">Scan a website</Link>
          <Link href="/extension">Chrome extension</Link>
          <Link href="/bot">GlimstackBot</Link>
        </nav>
        <nav aria-label="Project" className="footer-col">
          <h2>Project</h2>
          <a href={REPO_URL}>Source on GitHub</a>
          <a href={RELEASE_URL}>Releases</a>
          <a href={ISSUES_URL}>Report an issue</a>
        </nav>
        <nav aria-label="Legal" className="footer-col">
          <h2>Legal</h2>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </div>
      <div className="wrap">
        <div className="footer-base">
          <p className="credit">
            Built by <a href={bilal.github}>{bilal.name}</a> &amp;{' '}
            <a href={tayyaba.github}>{tayyaba.name}</a>
          </p>
          <p>Open source · GPL-3.0 · Fingerprints from enthec/webappanalyzer</p>
        </div>
      </div>
    </footer>
  );
}
