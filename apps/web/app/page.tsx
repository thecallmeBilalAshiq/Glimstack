import { defaultDb } from '@glimstack/engine/fingerprints';
import { normalizeTarget } from '@glimstack/url-safety';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { RELEASE_URL, REPO_URL, TEAM } from '../lib/site.ts';
import { iconPath } from '../lib/tech.ts';
import { SECTIONS } from './site/[domain]/report.tsx';
import { GitHubMark, Icon, type IconName, LinkedInMark } from './ui.tsx';

const EXAMPLES = ['github.com', 'stripe.com', 'vercel.com', 'wikipedia.org'];

/** The logo strip: real fingerprints, each linking to its technology page. */
export const MARQUEE = [
  'next-js',
  'react',
  'vue-js',
  'wordpress',
  'shopify',
  'cloudflare',
  'vercel',
  'stripe',
  'google-analytics',
  'tailwind-css',
  'nginx',
  'amazon-web-services',
  'svelte',
  'angular',
  'webflow',
  'supabase',
  'netlify',
  'hubspot',
  'sentry',
  'wix',
];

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

const STEPS: [IconName, string, string][] = [
  [
    'search',
    'Enter a URL',
    'Type any public website. A quick bot check keeps the free scanner fair for everyone.',
  ],
  [
    'bot',
    'We visit it like a browser',
    'GlimstackBot loads the page once, reads DNS, the certificate and headers, and sends nothing a normal visitor would not.',
  ],
  [
    'file',
    'Read, compare, share',
    'Get the A–S report in about half a minute. It is cached for a day and has a link you can share.',
  ],
];

/** A terminal "scanning" a site, line by line. Decorative: the words repeat what the page says. */
function Terminal() {
  return (
    <div className="term-stage" aria-hidden="true">
      <div className="term">
        <div className="term-bar">
          <span className="term-dot" />
          <span className="term-dot" />
          <span className="term-dot" />
          <span className="term-title">glimstack — scan</span>
        </div>
        <div className="term-body">
          <p>
            <span className="t-prompt">$</span> glimstack scan{' '}
            <span className="t-hi">your-site.com</span>
          </p>
          <p>
            <span className="t-dim">→ resolving DNS ...............</span>{' '}
            <span className="t-ok">ok</span>
          </p>
          <p>
            <span className="t-dim">→ TLS 1.3 · HTTP/2 · HSTS ......</span>{' '}
            <span className="t-ok">ok</span>
          </p>
          <p>
            <span className="t-dim">→ detecting stack ..............</span>{' '}
            <span className="t-hi">14 found</span>
          </p>
          <p className="t-tags">
            <span>Next.js</span>
            <span>React</span>
            <span>Vercel</span>
            <span>Cloudflare</span>
            <span>Stripe</span>
          </p>
          <p>
            <span className="t-dim">→ security headers .............</span>{' '}
            <span className="t-warn">7/8</span>
          </p>
          <p>
            <span className="t-dim">→ performance · SEO · privacy ..</span>{' '}
            <span className="t-ok">ok</span>
          </p>
          <p className="t-done">
            <span className="t-ok">✔ report ready in 28s</span>
            <span className="t-grade">
              Grade <b>A</b> · 94/100
            </span>
            <span className="caret" />
          </p>
        </div>
        <div className="term-meters">
          {[
            ['Security', 'm-90'],
            ['Performance', 'm-80'],
            ['SEO', 'm-95'],
          ].map(([label, width]) => (
            <span key={label}>
              {label}
              <span className={`meter-bar ${width}`} />
            </span>
          ))}
        </div>
      </div>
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

  const fingerprints = defaultDb();
  const techCount = Math.floor(fingerprints.technologies.length / 100) * 100;
  const logos = MARQUEE.flatMap((slug) => {
    const t = fingerprints.bySlug.get(slug);
    const src = t && iconPath(t.icon);
    return t && src ? [{ slug, name: t.name, src }] : [];
  });
  const METRICS: [string, string][] = [
    [`${techCount.toLocaleString('en-US')}+`, 'technologies detected'],
    [String(SECTIONS.length), 'report sections'],
    ['A–F', 'one clear grade'],
    ['$0', 'free, no account'],
  ];

  return (
    <>
      <section className="hero">
        <div className="wrap hero-center">
          <a className="pill rise" href={REPO_URL}>
            <span className="pill-dot" /> Free · Open source · No account
            <Icon name="arrow" size={14} />
          </a>
          <h1 className="rise">
            See what any website
            <br />
            is <span className="grad">built with.</span>
          </h1>
          <p className="lead rise">
            Enter a URL to get a free A–Z report: technologies, hosting, DNS, SSL, security headers,
            SEO and more, graded A to F in about thirty seconds.
          </p>

          <form className="scan-form rise" action="/" method="get" id="scan">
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

          <div className="examples rise">
            <h2 className="examples-label">Try</h2>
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

          <dl className="metrics rise">
            {METRICS.map(([value, label]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="wrap">
          <Terminal />
        </div>
      </section>

      <section className="logos" aria-labelledby="logos-title">
        <h2 id="logos-title" className="logos-title">
          Recognises {techCount.toLocaleString('en-US')}+ technologies, including
        </h2>
        <div className="marquee">
          {/* The list twice, so the loop has no gap; the copy is hidden from assistive tech. */}
          {[0, 1].map((copy) => (
            <ul key={copy} className="marquee-track" aria-hidden={copy === 1 || undefined}>
              {logos.map((t) => (
                <li key={t.slug}>
                  <Link href={`/technology/${t.slug}`} tabIndex={copy === 1 ? -1 : undefined}>
                    <span className="logo-tile">
                      {/* biome-ignore lint/performance/noImgElement: next/image adds an inline style the CSP blocks */}
                      <img src={t.src} alt="" width={22} height={22} loading="lazy" />
                    </span>
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      </section>

      <section className="band" aria-labelledby="features-title">
        <div className="wrap">
          <header className="section-head reveal">
            <p className="eyebrow">What you get</p>
            <h2 id="features-title">
              Everything a site is made of, <span className="grad">in one report</span>
            </h2>
            <p className="lead">
              Glimstack reads the same public signals your browser sees and turns them into a clear,
              graded case file.
            </p>
          </header>
          <ul className="feature-grid">
            {FEATURES.map(([icon, title, text]) => (
              <li key={title} className="card glow feature reveal">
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
          <header className="section-head reveal">
            <p className="eyebrow">How it works</p>
            <h2 id="how-title">
              Three steps, <span className="grad">about thirty seconds</span>
            </h2>
          </header>
          <ol className="steps">
            {STEPS.map(([icon, title, text]) => (
              <li key={title} className="card glow step reveal">
                <span className="step-icon">
                  <Icon name={icon} size={22} />
                </span>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="band" aria-labelledby="sections-title">
        <div className="wrap">
          <header className="section-head reveal">
            <p className="eyebrow">The report</p>
            <h2 id="sections-title">
              {SECTIONS.length} sections, <span className="grad">A to S</span>
            </h2>
            <p className="lead">
              Every report follows the same case-file order, so sites compare at a glance.
            </p>
          </header>
          <ul className="letter-grid">
            {SECTIONS.map(([id, title]) => (
              <li key={id} className="glow reveal">
                <span className="sec-id">{id}</span>
                {title}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band" aria-labelledby="ext-title">
        <div className="wrap">
          <div className="card ext-cta reveal">
            <div>
              <p className="eyebrow">Chrome extension</p>
              <h2 id="ext-title">
                Check sites <span className="grad">as you browse</span>
              </h2>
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
          <header className="section-head reveal">
            <p className="eyebrow">The team</p>
            <h2 id="team-title">
              Developed <span className="grad">by</span>
            </h2>
            <p className="lead">Glimstack is designed, built and maintained by two developers.</p>
          </header>
          <ul className="team-grid">
            {TEAM.map((p) => (
              <li key={p.handle} className="card glow team-card reveal">
                <span className="avatar">
                  {/* biome-ignore lint/performance/noImgElement: next/image adds an inline style the CSP blocks */}
                  <img src={p.photo} alt={`Portrait of ${p.name}`} width={460} height={460} />
                </span>
                <h3>{p.name}</h3>
                <p className="team-role">
                  <Icon name="terminal" size={15} /> Developer
                </p>
                <ul className="socials">
                  <li>
                    <a href={p.github} aria-label={`${p.name} on GitHub`}>
                      <GitHubMark size={18} />
                      <span>GitHub</span>
                    </a>
                  </li>
                  <li>
                    <a href={p.linkedin} aria-label={`${p.name} on LinkedIn`}>
                      <LinkedInMark size={17} />
                      <span>LinkedIn</span>
                    </a>
                  </li>
                  <li>
                    <a href={p.portfolio} aria-label={`${p.name}'s portfolio`}>
                      <Icon name="globe" size={18} />
                      <span>Portfolio</span>
                    </a>
                  </li>
                </ul>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band" aria-labelledby="cta-title">
        <div className="wrap">
          <div className="final-cta reveal">
            <h2 id="cta-title">
              Your first report is <span className="grad">one URL away</span>
            </h2>
            <p className="lead">Free, no sign-up, and the code is open for anyone to read.</p>
            <p className="actions">
              <a className="btn btn-primary btn-lg" href="#url">
                Scan a website
                <Icon name="arrow" size={18} />
              </a>
              <a className="btn btn-ghost btn-lg" href={REPO_URL}>
                <GitHubMark size={18} />
                Star on GitHub
              </a>
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
