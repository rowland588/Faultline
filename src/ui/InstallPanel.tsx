import { useId, useState, useSyncExternalStore } from 'react';
import { installState, requestInstall, subscribeToInstall } from '../lib/appInstall';
import { installBrowser } from '../lib/installGuide';
import { PRODUCT } from '../lib/product';
import { Icon } from './Icon';

function InstallInstructions() {
  const browser = installBrowser(navigator.userAgent, navigator.maxTouchPoints);
  switch (browser) {
    case 'ios':
      return <>In Safari, tap <b>Share</b>, then <b>Add to Home Screen</b> and <b>Add</b>.</>;
    case 'android':
      return <>Open this page in a regular Chrome tab. Tap <b>⋮</b>, then <b>Install app</b> or <b>Add to Home screen → Install</b>.</>;
    case 'edge':
      return <>In Edge, look at the <b>right end of the address bar</b> for the <b>App available</b> icon and click it, then <b>Install</b>.
        {' '}Or open the Edge menu <b>…</b> → <b>Apps</b> (or <b>More tools → Apps</b>) → <b>Install this site as an app</b>.</>;
    case 'chrome':
      return <>In Chrome, click the <b>Install</b> button at the <b>right end of the address bar</b>, next to the star.
        {' '}Or open the Chrome menu <b>⋮</b> → <b>Save and share</b> → <b>Install {PRODUCT.name}…</b></>;
    case 'safari-mac':
      return <>In Safari on macOS Sonoma or later, choose <b>File → Add to Dock</b>. On older Macs, open this page in Chrome or Edge to install.</>;
    case 'firefox':
      return <>Firefox on desktop can’t install web apps. Open this page in Chrome or Edge, then click <b>Install</b> at the right end of the address bar.</>;
    default:
      return <>Open this page in a regular Chrome or Edge window and click <b>Install</b> at the right end of the address bar.</>;
  }
}

export function InstallPanel({ landing = false }: { landing?: boolean }) {
  const state = useSyncExternalStore(subscribeToInstall, installState);
  const [showHelp, setShowHelp] = useState(false);
  const helpId = useId();
  if (state === 'installed') return null;

  function install() {
    if (state === 'browser') { setShowHelp(shown => !shown); return; }
    setShowHelp(false);
    void requestInstall().then(result => { if (result === 'instructions') setShowHelp(true); });
  }

  return <>
    <button type="button" className={landing ? 'door-install install-app' : 'sheet-row'} onClick={install}
      disabled={state === 'prompting'} aria-expanded={state === 'browser' ? showHelp : undefined} aria-controls={showHelp ? helpId : undefined}>
      <span><Icon name="download" size="1em" /> Install {PRODUCT.name}</span>
    </button>
    {showHelp && <p id={helpId} className="install-instructions" role="status"><InstallInstructions /></p>}
  </>;
}
