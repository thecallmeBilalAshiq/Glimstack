import { normalizeTarget } from '@glimstack/url-safety';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RELEASE_URL, TEAM } from '../lib/site.ts';
import { SECTIONS } from './site/[domain]/report.tsx';
import { GitHubMark, Icon, type IconName } from './ui.tsx';

const EXAMPLES = ['github.com', 'stripe.com', 'vercel.com', 'wikipedia.org'];

const FEATURES: [IconName, string, string][] = [
  [
    'layers',
    'Detect the full stack',
    'Frameworks, CMS, analytics, CDN, hosting and payments, matched against thousands of open fingerprints.',
  ],
  [
    'award',
    'One A–F grade',
    'Security, performance, SEO, privacy and freshness, weighted into a single grade you can explain.',
  ],
  [
    'shield',
    'Passive security check',
    'Headers, TLS, exposed keys and vulnerable libraries, found with only the requests a visitor sends.',
  ],
  [
    'sparkles',
    'Vibe score',
    'How strongly a site shows signs of AI-built code, with every clue listed so you can judge for yourself.',
  ],
  [
    'compare',
    'Compare and share',
    'Put two sites side by side, export JSON or CSV, and share a report with a ready-made preview card.',
  ],
  [
    'lock',
    'Private by design',
    'No accounts, no ads, no tracking cookies. The extension runs entirely on your computer.',
  ],
];

const STEPS: [string, string][] = [
  [
    'Enter a URL',
    'Type any public website. A quick bot check keeps the free scanner fair for everyone.',
  ],
  [
    'We visit it like a browser',
    'GlimstackBot loads the page once, reads DNS, the certificate and headers, and sends nothing a normal visitor would not.',
  ],
  [
    'Read, compare, share',
    'Get the A–S report in about half a minute. It is cached for a day and has a link you can share.',
  ],
];

const CHIPS = ['Next.js 15', 'React 19', 'Cloudflare', 'Stripe', 'Vercel', 'Google Analytics'];

/** The README hero in HTML and CSS: a page is scanned, technologies appear, then a grade. Decorative. */
function ScanVisual() {
  return (
    <div className="mock" aria-hidden="true">
      <div className="mock-bar">
        <span className="mock-dot" />
        <span className="mock-dot" />
        <span className="mock-dot" />
        <span className="mock-url">https://your-site.com</span>
      </div>
      <div className="mock-page">
        <span className="sk sk-title" />
        <span className="sk" />
        <span className="sk sk-short" />
        <span className="sk-cards">
          <span />
          <span />
          <span />
        </span>
        <span className="beam" />
      </div>
      <div className="mock-chips">
        {CHIPS.map((c) => (
          <span key={c} className="mock-chip">
            {c}
          </span>
        ))}
      </div>
      <div className="mock-scores">
        {[
          ['Security', 'w-90'],
          ['Performance', 'w-80'],
          ['SEO', 'w-95'],
        ].map(([label, width]) => (
          <span key={label} className="mock-score">
            <span>{label}</span>
            <span className={`mock-meter ${width}`} />
          </span>
        ))}
      </div>
      <span className="stamp">A</span>
    </div>
  );
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ url?: string | string[] }>;
}) {
  const { url } = await searchParams;
  // The form lands here; a valid URL goes on to its report page, which scans behind Turnstile.
  const target = typeof url === 'string' && url ? normalizeTarget(url.slice(0, 2048)) : null;
  if (target?.ok) redirect(`/site/${target.hostname}?scan=1`);
  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="pill">
              <span className="pill-dot" /> Free · Open source · No account
            </p>
            <h1>See what any website is built with.</h1>
            <p className="lead">
              Enter a URL to get a free A–Z report: technologies, hosting, DNS, SSL, security
              headers, SEO and more, graded A to F.
            </p>

            <form className="scan-form" action="/" method="get" id="scan">
              <label htmlFor="url" className="visually-hidden">
                Website URL
              </label>
              <span className="scan-input">
                <Icon name="globe" />
                <input
                  id="url"
                  name="url"
                  type="text"
                  inputMode="url"
                  placeholder="example.com"
                  autoComplete="off"
                  spellCheck={false}
                  maxLength={2048}
                  required
                />
              </span>
              <button type="submit" className="btn btn-primary btn-lg">
                Scan
                <Icon name="arrow" size={18} />
              </button>
            </form>

            {target && !target.ok && (
              <p role="alert" className="alert">
                <Icon name="alert" />
                {target.message}
              </p>
            )}

            <div className="examples">
              <h2 className="examples-label">Try an example</h2>
              <ul>
                {EXAMPLES.map((site) => (
                  <li key={site}>
                    <Link href={`/site/${site}`} className="chip">
                      {site}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <ScanVisual />
        </div>
      </section>

      <section className="band" aria-labelledby="features-title">
        <div className="wrap">
          <header className="section-head">
            <p className="eyebrow">What you get</p>
            <h2 id="features-title">Everything a site is made of, in one report</h2>
            <p className="lead">
              Glimstack reads the same public signals your browser sees and turns them into a clear,
              graded case file.
            </p>
          </header>
          <ul className="feature-grid">
            {FEATURES.map(([icon, title, text]) => (
              <li key={title} className="card feature">
                <span className="feature-icon">
                  <Icon name={icon} size={22} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band" aria-labelledby="how-title">
        <div className="wrap">
          <header className="section-head">
            <p className="eyebrow">How it works</p>
            <h2 id="how-title">Three steps, about thirty seconds</h2>
          </header>
          <ol className="steps">
            {STEPS.map(([title, text]) => (
              <li key={title} className="card step">
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band" aria-labelledby="sections-title">
        <div className="wrap">
          <header className="section-head">
            <p className="eyebrow">The report</p>
            <h2 id="sections-title">{SECTIONS.length} sections, A to S</h2>
            <p className="lead">
              Every report follows the same case-file order, so sites compare at a glance.
            </p>
          </header>
          <ul className="letter-grid">
            {SECTIONS.map(([id, title]) => (
              <li key={id}>
                <span className="sec-id">{id}</span>
                {title}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band" aria-labelledby="ext-title">
        <div className="wrap">
          <div className="card ext-cta">
            <div>
              <p className="eyebrow">Chrome extension</p>
              <h2 id="ext-title">Check sites as you browse</h2>
              <p className="lead">
                The free Chrome extension shows a site's tech stack in one click, right on your
                computer.
              </p>
              <ul className="ticks">
                <li>
                  <Icon name="check" size={18} />
                  Detection runs locally; nothing is sent to us
                </li>
                <li>
                  <Icon name="check" size={18} />
                  Vibe score and confidence for every technology
                </li>
                <li>
                  <Icon name="check" size={18} />
                  One click to the full report on the website
                </li>
              </ul>
              <p className="actions">
                <Link className="btn btn-primary" href="/extension">
                  Get the extension
                </Link>
                <a className="btn btn-ghost" href={RELEASE_URL}>
                  <Icon name="download" size={18} />
                  Latest release
                </a>
              </p>
            </div>
            <div className="ext-shot">
              {/* biome-ignore lint/performance/noImgElement: next/image adds an inline style the CSP blocks */}
              <img
                src="/popup.png"
                alt="The Glimstack extension popup listing a site's technologies, grouped by category."
                width={360}
                height={719}
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="band" aria-labelledby="team-title">
        <div className="wrap">
          <header className="section-head">
            <p className="eyebrow">The team</p>
            <h2 id="team-title">Built by</h2>
            <p className="lead">Glimstack is designed, built and maintained by two developers.</p>
          </header>
          <ul className="team-grid">
            {TEAM.map((p) => (
              <li key={p.handle} className="card team-card">
                {/* biome-ignore lint/performance/noImgElement: next/image adds an inline style the CSP blocks */}
                <img src={p.photo} alt={`Portrait of ${p.name}`} width={240} height={240} />
                <h3>{p.name}</h3>
                <p className="team-role">Developer</p>
                <a href={p.github} className="btn btn-secondary btn-sm">
                  <GitHubMark size={16} />
                  {p.handle}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band" aria-labelledby="cta-title">
        <div className="wrap">
          <div className="final-cta">
            <h2 id="cta-title">Your first report is one URL away</h2>
            <p className="lead">Free, no sign-up, and the code is open for anyone to read.</p>
            <a className="btn btn-primary btn-lg" href="#url">
              Scan a website
              <Icon name="arrow" size={18} />
            </a>
          </div>
        </div>
      </section>
    </>
  );
}
