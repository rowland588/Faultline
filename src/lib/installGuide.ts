/* WHERE THE BROWSER'S OWN INSTALL OPTION IS (10 December 2026).
 *
 * Rowland, on desktop: "i cant install as a app, the 3 dots decription doesnt
 * work i dont get option". The site is installable — Chrome reports no
 * installability errors and shows its Install button in the address bar. The
 * in-app fallback (shown when the browser's one-shot install offer is not in
 * hand, e.g. after the install dialog was cancelled once) sent him to
 * "⋮ → Cast, save and share → Install page as app". In Chrome 156 the
 * three-dot menu has no install item at its top level, the submenu is now
 * "Save and share", and the item is "Install LUNA…". The install is also a
 * button labelled "Install" at the right end of the address bar, which the
 * old text never mentioned.
 *
 * So each browser's steps lead with the address-bar button and then give the
 * menu path with the names the menu shows today. */

export type InstallBrowser = 'ios' | 'android' | 'edge' | 'firefox' | 'chrome' | 'safari-mac' | 'other';

export function installBrowser(ua: string, maxTouchPoints = 0): InstallBrowser {
  if (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  if (/Edg(e|A|iOS)?\//.test(ua)) return 'edge';
  if (/Firefox\/|FxiOS\//.test(ua)) return 'firefox';
  if (/Chrome\/|Chromium\/|CriOS\//.test(ua)) return 'chrome';
  if (/Macintosh/.test(ua) && /Version\/\d+.*Safari\//.test(ua)) return 'safari-mac';
  return 'other';
}
