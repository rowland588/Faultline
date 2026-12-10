type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let offer: InstallEvent | undefined;
let prompting = false;
let installed = false;
/** Chrome/Edge says this app is installed on this computer, while this window is a browser tab. */
let installedElsewhere = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(listener => listener());

export function subscribeToInstall(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Opened from its own icon (desktop app window, home-screen app), not a browser tab. */
function runningAsInstalledApp(): boolean {
  return ['standalone', 'minimal-ui', 'window-controls-overlay'].some(mode => window.matchMedia?.('(display-mode: ' + mode + ')')?.matches);
}

export function installState() {
  if (installed || runningAsInstalledApp() ||
      (navigator as Navigator & { standalone?: boolean }).standalone) return 'installed';
  if (prompting) return 'prompting';
  if (installedElsewhere) return 'installed-elsewhere';
  return offer ? 'ready' : 'browser';
}

/** Ask Chrome or Edge whether LUNA is already installed (needs related_applications in the manifest).
 *  An install made when the app was called Faultline counts: same origin, same id ('/'). */
export async function checkInstalledElsewhere(): Promise<void> {
  const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<Array<{ platform: string }>> };
  if (typeof nav.getInstalledRelatedApps !== 'function') return;
  try {
    const apps = await nav.getInstalledRelatedApps();
    const found = apps.some(app => app.platform === 'webapp');
    if (found !== installedElsewhere) { installedElsewhere = found; notify(); }
  } catch { /* not supported here — the button behaves as before */ }
}

/** The offer belongs to this document. Keep it when the user signs in or changes pages. */
export function captureInstallOffer() {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    offer = event as InstallEvent;
    installed = false;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    offer = undefined;
    notify();
  });
  void checkInstalledElsewhere();
  window.matchMedia?.('(display-mode: standalone)')?.addEventListener?.('change', notify);
}

export async function requestInstall(): Promise<'handled' | 'instructions'> {
  const state = installState();
  if (state === 'prompting' || state === 'installed') return 'handled';
  const current = offer;
  if (!current) return 'instructions';
  // A native prompt can only be used once and must be called within the click.
  offer = undefined;
  prompting = true;
  notify();
  try {
    await current.prompt();
    if ((await current.userChoice).outcome === 'accepted') installed = true;
    return 'handled';
  } catch {
    return 'instructions';
  } finally {
    prompting = false;
    notify();
  }
}
