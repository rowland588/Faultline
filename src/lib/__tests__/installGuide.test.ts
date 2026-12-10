import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { installBrowser } from '../installGuide';
import manifestSource from '../../../vite.config.ts?raw';

const UA = {
  chromeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
  chromeMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36',
  edgeWindows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36 Edg/156.0.0.0',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
  safariMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36',
};

describe('which browser the install steps are for', () => {
  it('tells desktop Chrome, Edge, Firefox and Safari apart', () => {
    expect(installBrowser(UA.chromeWindows)).toBe('chrome');
    expect(installBrowser(UA.chromeMac)).toBe('chrome');
    expect(installBrowser(UA.edgeWindows)).toBe('edge');
    expect(installBrowser(UA.firefox)).toBe('firefox');
    expect(installBrowser(UA.safariMac)).toBe('safari-mac');
  });
  it('keeps phones on their own steps, iPadOS desktop-mode included', () => {
    expect(installBrowser(UA.iphone)).toBe('ios');
    expect(installBrowser(UA.safariMac, 5)).toBe('ios');
    expect(installBrowser(UA.android)).toBe('android');
  });
});

describe('desktop install steps (10 December: "the 3 dots description doesnt work")', () => {
  const panel = readFileSync('src/ui/InstallPanel.tsx', 'utf8');
  it('no longer sends Chrome to the old "Cast, save and share → Install page as app" path', () => {
    expect(panel).not.toContain('Cast, save and share');
    expect(panel).not.toContain('Install page as app');
  });
  it('leads with the Install button in the address bar and names the menu as Chrome shows it today', () => {
    expect(panel).toContain('right end of the address bar');
    expect(panel).toContain('Save and share');
    expect(panel).toMatch(/Install \{PRODUCT\.name\}…/);
  });
  it('says Firefox on desktop cannot install web apps', () => {
    expect(panel).toMatch(/Firefox on desktop can’t install web apps/);
  });
});

describe('manifest identity (10 December)', () => {
  it('pins the app id to / — the same identity Chrome derives from start_url, so old installs stay the same app', () => {
    expect(manifestSource).toMatch(/\n\s*id: '\/',/);
    expect(manifestSource).toMatch(/start_url: '\/',/);
  });
  it('lists itself as a related web app so the page can tell when it is already installed', () => {
    expect(manifestSource).toContain("related_applications: [{ platform: 'webapp', url: '/manifest.webmanifest' }]");
  });
  it('tells desktop users where to look for an old install', () => {
    const panel = readFileSync('src/ui/InstallPanel.tsx', 'utf8');
    expect(panel).toContain('chrome://apps');
    expect(panel).toContain('edge://apps');
    expect(panel).toContain('already installed');
  });
});
