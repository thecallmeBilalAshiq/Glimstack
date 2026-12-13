// Settings: the opt-in auto-detect toggle (PLAN §7, GS-24). Chrome's permission prompt is the
// consent; the background worker clears badges and saved headers when the permissions go.
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { AUTO, isAutoOn } from '../../lib/auto.ts';

export function AutoDetect() {
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => {
    isAutoOn().then(setOn, () => setOn(false));
  }, []);

  // permissions.request needs the click's user gesture, so it is the first call in the handler.
  const toggle = async () =>
    setOn(on ? !(await browser.permissions.remove(AUTO)) : await browser.permissions.request(AUTO));

  return (
    <label className="setting">
      <input
        type="checkbox"
        checked={on ?? false}
        disabled={on === null}
        onChange={() => toggle().catch(console.error)}
      />
      Detect automatically on every site
      <span className="note">
        Shows a tech count on the icon. Chrome asks for access to all sites.
      </span>
    </label>
  );
}
