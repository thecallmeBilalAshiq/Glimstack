import type { Metadata } from 'next';
import { RELEASE_URL } from '../../lib/site.ts';

export const metadata: Metadata = { title: 'Chrome extension' };

export default function Extension() {
  return (
    <>
      <h1>Glimstack for Chrome</h1>
      <p>
        Click the icon on any website to see its tech stack. Detection runs on your computer. The
        extension sends nothing to us or anyone else: its only request re-reads the current page's
        own headers.
      </p>
      <p>
        <a className="button" href={RELEASE_URL}>
          Download the latest release
        </a>
      </p>

      <h2>Install</h2>
      <ol>
        <li>
          Download <code>glimstack-&lt;version&gt;.zip</code> from the{' '}
          <a href={RELEASE_URL}>latest release</a>.
        </li>
        <li>
          Unzip it into a folder you'll keep. Chrome loads the extension from that folder, and it
          can't install a <code>.zip</code> directly.
        </li>
        <li>
          Open <code>chrome://extensions</code> and turn on <strong>Developer mode</strong> (top
          right).
        </li>
        <li>
          Click <strong>Load unpacked</strong> and select the unzipped folder.
        </li>
        <li>Pin Glimstack from the puzzle-piece menu, then click its icon on any website.</li>
      </ol>
      <p>
        <strong>Update:</strong> download the new zip, replace the files in the same folder, then
        click <strong>Reload</strong> on the Glimstack card in <code>chrome://extensions</code>.
        There are no automatic updates.
      </p>
      <p>
        <strong>Remove:</strong> click <strong>Remove</strong> on the same card.
      </p>
      <p className="muted">
        Edge, Brave and other Chromium browsers have the same Load unpacked option. Chrome may
        remind you about developer-mode extensions; that is expected for any extension installed
        this way.
      </p>
    </>
  );
}
