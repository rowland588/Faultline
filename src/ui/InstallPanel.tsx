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
        {' '}Or open the Edge menu <b>…</b> → <b>Apps</b> (or <b>More tools → Apps</b>) → <b>Install this site as an app</b>.
        {' '}<AlreadyInstalledNote appsPage="edge://apps" /></>;
    case 'chrome':
      return <>In Chrome, click the <b>Install</b> button at the <b>right end of the address bar</b>, next to the star.
        {' '}Or open the Chrome menu <b>⋮</b> → <b>Save and share</b> → <b>Install {PRODUCT.name}…</b>
        {' '}<AlreadyInstalledNote appsPage="chrome://apps" /></>;
    case 'safari-mac':
      return <>In Safari on macOS Sonoma or later, choose <b>File → Add to Dock</b>. On older Macs, open this page in Chrome or Edge to install.</>;
    case 'firefox':
      return <>Firefox on desktop can’t install web apps. Open this page in Chrome or Edge, then click <b>Install</b> at the right end of the address bar.</>;
    default:
      return <>Open this page in a regular Chrome or Edge window and click <b>Install</b> at the right end of the address bar.</>;
  }
}

/** No Install option usually means the browser already has the app — often an older install made when it was called Faultline. */
function AlreadyInstalledNote({ appsPage }: { appsPage: string }) {
  return <>If there is no Install option, {PRODUCT.name} is probably already installed on this computer, perhaps from when it was called Faultline.
    {' '}Type <b>{appsPage}</b> in the address bar to see your installed apps: open it from there, or remove the old one (right-click → <b>Remove from Chrome</b> / <b>Uninstall</b>), reload this page and install again.</>;
}

function AlreadyInstalled() {
  const browser = installBrowser(navigator.userAgent, navigator.maxTouchPoints);
  const appsPage = browser === 'edge' ? 'edge://apps' : 'chrome://apps';
  return <>{PRODUCT.name} is already installed on this computer as an app, perhaps from when it was called Faultline. Open it from your desktop, Start menu or Dock.
    {' '}To remove the old install, type <b>{appsPage}</b> in the address bar, right-click {PRODUCT.name} and choose <b>Remove from Chrome</b> / <b>Uninstall</b>.</>;
}

export function InstallPanel({ landing = false }: { landing?: boolean }) {
  const state = useSyncExternalStore(subscribeToInstall, installState);
  const [showHelp, setShowHelp] = useState(false);
  const helpId = useId();
  if (state === 'installed') return null;

  const elsewhere = state === 'installed-elsewhere';

  function install() {
    if (state === 'browser' || elsewhere) { setShowHelp(shown => !shown); return; }
    setShowHelp(false);
    void requestInstall().then(result => { if (result === 'instructions') setShowHelp(true); });
  }

  return <>
    <button type="button" className={landing ? 'door-install install-app' : 'sheet-row'} onClick={install}
      disabled={state === 'prompting'} aria-expanded={state === 'browser' || elsewhere ? showHelp : undefined} aria-controls={showHelp ? helpId : undefined}>
      <span><Icon name="download" size="1em" /> {elsewhere ? PRODUCT.name + ' is already installed' : 'Install ' + PRODUCT.name}</span>
    </button>
    {showHelp && <p id={helpId} className="install-instructions" role="status">{elsewhere ? <AlreadyInstalled /> : <InstallInstructions />}</p>}
  </>;
}
