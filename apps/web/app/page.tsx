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
    'The robot visits it',
    'GlimstackBot loads the page once, reads DNS, the certificate and headers, and sends nothing a normal visitor would not.',
  ],
  [
    'file',
    'Read, compare, share',
    'Get the A–S report in about half a minute. It is cached for a day and has a link you can share.',
  ],
];

/** Parts of the wireframe the scanner locks onto, in order: [class, label, confidence]. */
const TARGETS: [string, string, string][] = [
  ['wf-nav', 'CLOUDFLARE · CDN', '100%'],
  ['wf-title', 'NEXT.JS 15', '99%'],
  ['wf-media', 'VERCEL · HOSTING', '97%'],
  ['wf-cards', 'STRIPE.JS', '94%'],
  ['wf-foot', 'GOOGLE ANALYTICS', '92%'],
];

/** The robot's view: a laser sweeps a page, brackets lock onto each part and name it, the radar spins
 * and the counter climbs to a grade. Pure CSS; decorative, since the page says the same in words. */
function Scanner() {
  return (
    <div className="scope" aria-hidden="true">
      <div className="scope-head">
        <span className="rec">REC</span>
        <span>TARGET: your-site.com</span>
        <span className="scope-mode">MODE: PASSIVE</span>
      </div>
      <div className="scope-view">
        <span className="wf wf-logo" />
        <span className="wf wf-link wf-link-1" />
        <span className="wf wf-link wf-link-2" />
        <span className="wf wf-text wf-text-1" />
        <span className="wf wf-text wf-text-2" />
        <span className="wf wf-btn" />
        {TARGETS.map(([part, label, sure], i) => (
          <span key={part} className={`wf lock ${part} t${i + 1}`}>
            <b>
              {label} <em>{sure}</em>
            </b>
          </span>
        ))}
        <span className="laser" />
      </div>
      <div className="scope-foot">
        <span className="radar">
          <span className="blip blip-1" />
          <span className="blip blip-2" />
          <span className="blip blip-3" />
        </span>
        <span className="readout">
          <span className="readout-label">TECH FOUND</span>
          <span className="count" />
        </span>
        <span className="readout">
          <span className="readout-label">SECURITY</span>
          <span className="bars">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        </span>
        <span className="readout readout-grade">
          <span className="readout-label">GRADE</span>
          <span className="grade-dot">A</span>
        </span>
      </div>
    </div>
  );
}

/** A section heading with a numbered machine label. */
function Head(props: { n: string; label: string; id: string; title: string; lead?: string }) {
  return (
    <header className="section-head reveal">
      <p className="eyebrow">
        <span className="eyebrow-n">[{props.n}]</span> {props.label}
      </p>
      <h2 id={props.id}>{props.title}</h2>
      {props.lead && <p className="lead">{props.lead}</p>}
    </header>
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
  const techCount = (Math.floor(fingerprints.technologies.length / 100) * 100).toLocaleString(
    'en-US',
  );
  const logos = MARQUEE.flatMap((slug) => {
    const t = fingerprints.bySlug.get(slug);
    const src = t && iconPath(t.icon);
    return t && src ? [{ slug, name: t.name, src }] : [];
  });
  const METRICS: [string, string][] = [
    [`${techCount}+`, 'signatures'],
    [String(SECTIONS.length), 'report sections'],
    ['~30s', 'per scan'],
    ['$0', 'no account'],
  ];

  return (
    <>
      <section className="hero">
        <div className="wrap hero-grid">
          <div className="hero-copy">
            <p className="status rise">
              <span className="status-dot" />
              SCANNER ONLINE · {techCount}+ SIGNATURES LOADED
            </p>
            <h1 className="rise">
              See what any website is <span className="hl">built with.</span>
            </h1>
            <p className="lead rise">
              Point Glimstack at a URL. Its robot reads the page like a browser and hands back an
              A–Z report: technologies, hosting, DNS, SSL, security headers and SEO, graded A to F.
            </p>

            <form className="scan-form rise" action="/" method="get" id="scan">
              <label htmlFor="url" className="visually-hidden">
                Website URL
              </label>
              <span className="scan-input">
                <span className="prompt" aria-hidden="true">
                  &gt;
                </span>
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
          </div>
          <Scanner />
        </div>
        <div className="wrap">
          <dl className="metrics rise">
            {METRICS.map(([value, label]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="logos" aria-labelledby="logos-title">
        <h2 id="logos-title" className="logos-title">
          Recognises {techCount}+ technologies, including
        </h2>
        <div className="marquee">
          {/* The list twice, so the loop has no gap; the copy is hidden from assistive tech. */}
          {[0, 1].map((copy) => (
            <ul key={copy} className="marquee-track" aria-hidden={copy === 1 || undefined}>
              {logos.map((t) => (
                <li key={t.slug}>
                  <Link href={`/technology/${t.slug}`} tabIndex={copy === 1 ? -1 : undefined}>
                    {/* biome-ignore lint/performance/noImgElement: next/image adds an inline style the CSP blocks */}
                    <img src={t.src} alt="" width={22} height={22} loading="lazy" />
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
          <Head
            n="01"
            label="What you get"
            id="features-title"
            title="Everything a site is made of, in one report"
            lead="Glimstack reads the same public signals your browser sees and turns them into a clear, graded case file."
          />
          <ul className="feature-grid">
            {FEATURES.map(([icon, title, text], i) => (
              <li key={title} className="card hud feature reveal">
                <span className="card-n">{String(i + 1).padStart(2, '0')}</span>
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
          <Head
            n="02"
            label="How it works"
            id="how-title"
            title="Three steps, about thirty seconds"
          />
          <ol className="steps">
            {STEPS.map(([icon, title, text], i) => (
              <li key={title} className="card hud step reveal">
                <span className="card-n">{String(i + 1).padStart(2, '0')}</span>
                <span className="feature-icon">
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
          <Head
            n="03"
            label="The report"
            id="sections-title"
            title={`${SECTIONS.length} sections, A to S`}
            lead="Every report follows the same case-file order, so sites compare at a glance."
          />
          <ul className="letter-grid">
            {SECTIONS.map(([id, title]) => (
              <li key={id} className="reveal">
                <span className="sec-id">{id}</span>
                {title}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="band" aria-labelledby="ext-title">
        <div className="wrap">
          <div className="card hud ext-cta reveal">
            <div>
              <p className="eyebrow">
                <span className="eyebrow-n">[04]</span> Chrome extension
              </p>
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
          <Head
            n="05"
            label="The team"
            id="team-title"
            title="Developed by"
            lead="Glimstack is designed, built and maintained by two developers."
          />
          <ul className="team-grid">
            {TEAM.map((p, i) => (
              <li key={p.handle} className="card hud team-card reveal">
                <span className="avatar">
                  {/* biome-ignore lint/performance/noImgElement: next/image adds an inline style the CSP blocks */}
                  <img src={p.photo} alt={`Portrait of ${p.name}`} width={460} height={460} />
                </span>
                <p className="dev-id">
                  DEV-0{i + 1} <span className="status-dot" />
                </p>
                <h3>{p.name}</h3>
                <p className="team-role">Developer</p>
                <ul className="socials">
                  <li>
                    <a href={p.github} aria-label={`${p.name} on GitHub`}>
                      <GitHubMark size={17} />
                      <span>GitHub</span>
                    </a>
                  </li>
                  <li>
                    <a href={p.linkedin} aria-label={`${p.name} on LinkedIn`}>
                      <LinkedInMark size={16} />
                      <span>LinkedIn</span>
                    </a>
                  </li>
                  <li>
                    <a href={p.portfolio} aria-label={`${p.name}'s portfolio`}>
                      <Icon name="globe" size={17} />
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
            <span className="cta-radar" aria-hidden="true" />
            <h2 id="cta-title">Your first report is one URL away</h2>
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
