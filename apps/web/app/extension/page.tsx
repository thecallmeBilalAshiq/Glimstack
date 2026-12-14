import type { Metadata } from 'next';
import { RELEASE_URL, REPO_URL } from '../../lib/site.ts';
import { GitHubMark, Icon } from '../ui.tsx';

export const metadata: Metadata = { title: 'Chrome extension' };

export default function Extension() {
  return (
    <div className="wrap page">
      <section className="ext-hero">
        <div>
          <p className="eyebrow">Chrome extension</p>
          <h1>Glimstack for Chrome</h1>
          <p className="lead">
            Click the icon on any website to see its tech stack. Detection runs on your computer.
            The extension sends nothing to us or anyone else: its only request re-reads the current
            page's own headers.
          </p>
          <p className="actions">
            <a className="btn btn-primary btn-lg" href={RELEASE_URL}>
              <Icon name="download" size={18} />
              Download the latest release
            </a>
            <a className="btn btn-ghost btn-lg" href={REPO_URL}>
              <GitHubMark size={18} />
              View source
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
          />
        </div>
      </section>

      <header className="section-head">
        <p className="eyebrow">Install</p>
        <h2>Five steps, about a minute</h2>
      </header>
      <ol className="install">
        <li className="card">
          Download <code>glimstack-&lt;version&gt;.zip</code> from the{' '}
          <a href={RELEASE_URL}>latest release</a>.
        </li>
        <li className="card">
          Unzip it into a folder you'll keep. Chrome loads the extension from that folder, and it
          can't install a <code>.zip</code> directly.
        </li>
        <li className="card">
          Open <code>chrome://extensions</code> and turn on <strong>Developer mode</strong> (top
          right).
        </li>
        <li className="card">
          Click <strong>Load unpacked</strong> and select the unzipped folder.
        </li>
        <li className="card">
          Pin Glimstack from the puzzle-piece menu, then click its icon on any website.
        </li>
      </ol>

      <div className="info-grid">
        <section className="card">
          <h2>
            <Icon name="refresh" />
            Update
          </h2>
          <p>
            Download the new zip, replace the files in the same folder, then click{' '}
            <strong>Reload</strong> on the Glimstack card in <code>chrome://extensions</code>. There
            are no automatic updates.
          </p>
        </section>
        <section className="card">
          <h2>
            <Icon name="puzzle" />
            Remove
          </h2>
          <p>
            Click <strong>Remove</strong> on the same card.
          </p>
        </section>
        <section className="card">
          <h2>
            <Icon name="globe" />
            Other browsers
          </h2>
          <p>
            Edge, Brave and other Chromium browsers have the same Load unpacked option. Chrome may
            remind you about developer-mode extensions; that is expected for any extension installed
            this way.
          </p>
        </section>
      </div>
    </div>
  );
}
