import { groupByCategory } from '@glimstack/engine';
import { defaultDb } from '@glimstack/engine/fingerprints';
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { isRestricted, type ScanResult, scanTab } from '../../lib/scan.ts';
import { AutoDetect } from './AutoDetect.tsx';
import { Report } from './Report.tsx';

type State =
  | { kind: 'loading' }
  | { kind: 'restricted' }
  | { kind: 'error' }
  | { kind: 'done'; result: ScanResult; favIconUrl?: string };

async function activeTab() {
  // ?tabId= lets a test open this page in a tab and point it at another tab.
  const id = Number(new URLSearchParams(location.search).get('tabId'));
  if (id) return browser.tabs.get(id);
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  return tab;
}

export function App() {
  return (
    <>
      <Result />
      <AutoDetect />
    </>
  );
}

function Result() {
  const [state, setState] = useState<State>({ kind: 'loading' });
  useEffect(() => {
    (async () => {
      const tab = await activeTab();
      if (!tab?.id || !tab.url || isRestricted(tab.url)) return setState({ kind: 'restricted' });
      const result = await scanTab(tab.id, tab.url);
      setState({ kind: 'done', result, favIconUrl: tab.favIconUrl });
    })().catch((e) => {
      console.error(e);
      setState({ kind: 'error' });
    });
  }, []);

  if (state.kind === 'loading')
    return (
      <p className="note" role="status">
        Detecting…
      </p>
    );
  if (state.kind === 'restricted')
    return (
      <p className="note" role="status">
        Chrome doesn't let extensions read this page (browser pages and the Web Store). Open a
        website and click Glimstack again.
      </p>
    );
  if (state.kind === 'error')
    return (
      <p className="note" role="alert">
        Glimstack couldn't read this page. Reload it and try again.
      </p>
    );
  const { result } = state;
  return (
    <Report
      url={result.url}
      favIconUrl={state.favIconUrl}
      detections={result.detections}
      groups={groupByCategory(result.detections, defaultDb())}
      headersOk={result.headersOk}
      vibe={result.vibe}
    />
  );
}
