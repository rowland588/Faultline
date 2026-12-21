import { onActiveClient } from '../../lib/activeClient';
import { pageKey } from '../../state/navHistory';

export type TreeOrigin = {
  owner: string;
  client: string;
  id: string;
  fromWork?: boolean;
  node: string;
  key: string;
};

// One trip in this tab. No customer, tree or evidence identifiers in the URL
// or browser history. A fresh visit to Luna must never open a private tree.
let trip: { origin: TreeOrigin; token: string; returned?: boolean; clear: () => void } | undefined;

export function rememberTreeSource(origin: TreeOrigin, href: string) {
  trip?.clear();
  const token = crypto.randomUUID();
  try {
    history.replaceState({ ...history.state, treeVisit: token }, '');
  } catch { return; }
  const clear = () => {
    window.removeEventListener('hashchange', changed);
    window.removeEventListener('pagehide', clear);
    unsubscribe();
    trip = undefined;
  };
  let departed = false;
  const changed = () => {
    if (history.state?.treeVisit === token) {
      if (departed && trip?.token === token) trip.returned = true;
      return;
    }
    departed = true;
    if (pageKey(location.hash) !== pageKey(href)) clear();
  };
  const unsubscribe = onActiveClient(clear);
  window.addEventListener('hashchange', changed);
  window.addEventListener('pagehide', clear);
  trip = { origin, token, clear };
}

export function takeTreeReturn(owner: string, client: string): TreeOrigin | undefined {
  if (!trip?.returned || history.state?.treeVisit !== trip.token) return;
  const { origin } = trip;
  trip.clear();
  if (origin.owner === owner && origin.client === client) return origin;
}
