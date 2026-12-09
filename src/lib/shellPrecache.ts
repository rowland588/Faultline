/** What the service worker downloads before it may take over.
 *  The shell is the document, the entry, the two library chunks and the icons.
 *  Lazy chunks, fonts, pictures and the guide are fetched when they are used,
 *  so a phone on a slow link can finish installing the new worker. */

const SHELL_EXACT = new Set([
  'index.html',
  'manifest.webmanifest',
  'mark.svg',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'apple-touch-icon.png',
]);

/* Icons named on the manifest are added by the PWA plugin after this list.
 * Listing them here as well put each one in the precache twice. */
export const PRECACHE_GLOBS = [
  'index.html',
  'apple-touch-icon.png',
  'assets/index-*.js',
  'assets/index-*.css',
  'assets/react-*.js',
  'assets/supabase-*.js',
];

export function shellPrecacheUrl(url: string): boolean {
  const path = url.replace(/^\.\//, '').replace(/^\//, '').split('?')[0];
  if (path === 'version.json' || path.endsWith('/version.json')) return false;
  if (SHELL_EXACT.has(path)) return true;
  if (/^assets\/index-[^/]+\.js$/.test(path)) return true;
  if (/^assets\/index-[^/]+\.css$/.test(path)) return true;
  if (/^assets\/react-[^/]+\.js$/.test(path)) return true;
  if (/^assets\/supabase-[^/]+\.js$/.test(path)) return true;
  return false;
}

/** The files index.html actually loads, plus the home-screen icons.
 *  A chunk that happens to be named index-* but is not linked is left out. */
export function shellUrlsFromHtml(html: string): Set<string> {
  const keep = new Set(SHELL_EXACT);
  for (const match of html.matchAll(/(?:src|href)="(?:\.?\/)?([^"]+)"/g)) {
    const url = match[1].split(/[?#]/)[0];
    if (/\.(?:js|css)$/.test(url)) keep.add(url);
  }
  return keep;
}

export function choosePrecache<T extends { url: string }>(entries: T[], html: string | null): T[] {
  const linked = html ? shellUrlsFromHtml(html) : null;
  const seen = new Set<string>();
  const manifest: T[] = [];
  for (const entry of entries) {
    const url = entry.url.replace(/^\.\//, '').replace(/^\//, '').split('?')[0];
    if (seen.has(url)) continue;
    const keep = linked ? linked.has(url) : shellPrecacheUrl(url);
    if (!keep) continue;
    seen.add(url);
    manifest.push({ ...entry, url });
  }
  return manifest;
}
