import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PRODUCT } from '../product';
import { PRECACHE_GLOBS, choosePrecache, offlineWalkAssets, shellPrecacheUrl, shellUrlsFromHtml } from '../shellPrecache';

describe('precache shell', () => {
  it('keeps the document, the entry, the libraries and the icons', () => {
    expect(shellPrecacheUrl('index.html')).toBe(true);
    expect(shellPrecacheUrl('assets/index-abc123.js')).toBe(true);
    expect(shellPrecacheUrl('assets/index-abc123.css')).toBe(true);
    expect(shellPrecacheUrl('assets/react-aaa.js')).toBe(true);
    expect(shellPrecacheUrl('assets/supabase-bbb.js')).toBe(true);
    expect(shellPrecacheUrl('icon-192.png')).toBe(true);
    expect(shellPrecacheUrl('apple-touch-icon.png')).toBe(true);
    expect(shellPrecacheUrl('mark.svg')).toBe(true);
    expect(shellPrecacheUrl('manifest.webmanifest')).toBe(true);
  });

  it('leaves version.json, lazy chunks, fonts, pictures and the guide out', () => {
    expect(shellPrecacheUrl('version.json')).toBe(false);
    expect(shellPrecacheUrl('/version.json')).toBe(false);
    expect(shellPrecacheUrl('assets/LineCapacity-deadbeef.js')).toBe(false);
    expect(shellPrecacheUrl('assets/geist-latin-wght-normal-abc.woff2')).toBe(false);
    expect(shellPrecacheUrl('assets/Faultline-Regular.ttf')).toBe(false);
    expect(shellPrecacheUrl('tools/losses.png')).toBe(false);
    expect(shellPrecacheUrl('og.png')).toBe(false);
    expect(shellPrecacheUrl('guide/methods.png')).toBe(false);
    expect(shellPrecacheUrl('demo/walk.mp4')).toBe(false);
    expect(shellPrecacheUrl('sw.js')).toBe(false);
    for (const glob of PRECACHE_GLOBS) {
      expect(glob).not.toMatch(/version\.json|woff2|ttf|guide|demo/);
    }
  });

  it('keeps both shared code and CSS for the walk while leaving other lazy tools on demand', () => {
    const chunk = (name:string, imports:string[] = [], css:string[] = []) => ({
      name, fileName: 'assets/'+name+'.js', isEntry:name==='start', imports, css,
    });
    const graph = [chunk('start'),chunk('AiModeScreen',['assets/shared.js'],['assets/walk.css']),chunk('shared',['assets/start.js']),chunk('pdf')];
    const keep = offlineWalkAssets(graph);
    const entries = [...graph.map(c=>({url:c.fileName})),{url:'assets/walk.css'}];
    expect(choosePrecache(entries,'',keep).map(e=>e.url).sort()).toEqual(['assets/AiModeScreen.js','assets/shared.js','assets/start.js','assets/walk.css']);
  });

  it('keeps only what the document links, once each', () => {
    const html = `<script type="module" src="/assets/index-ENTRY.js"></script>
      <link rel="stylesheet" href="/assets/index-ENTRY.css">
      <link rel="modulepreload" href="/assets/react-R.js">
      <link rel="modulepreload" href="/assets/supabase-S.js">
      <a href="/how-it-works.html">How</a>`;
    expect(shellUrlsFromHtml(html).has('assets/index-ENTRY.js')).toBe(true);
    expect(shellUrlsFromHtml(html).has('assets/index-OTHER.js')).toBe(false);
    expect(shellUrlsFromHtml(html).has('how-it-works.html')).toBe(false);
    const chosen = choosePrecache([
      { url: 'assets/index-ENTRY.js', revision: '1' },
      { url: 'assets/index-OTHER.js', revision: '2' },
      { url: 'icon-192.png', revision: '3' },
      { url: '/icon-192.png', revision: '3' },
      { url: 'version.json', revision: '4' },
      { url: 'assets/geist.woff2', revision: '5' },
    ], html);
    expect(chosen.map(entry => entry.url)).toEqual(['assets/index-ENTRY.js', 'icon-192.png']);
  });
});

describe('signed-out name', () => {
  const alt = `${PRODUCT.name} — ${PRODUCT.line}, an ${PRODUCT.parent} product`;

  it('names Luna on the pages a signed-out person can open', () => {
    const visible = (file: string) => readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const ms = visible('public/ms-auth.html');
    expect(ms).toContain(`Signing in — ${PRODUCT.name}`);
    expect(ms).toContain(`go back to ${PRODUCT.name}`);
    expect(ms).not.toContain('Faultline');
    for (const file of ['index.html', 'public/how-it-works.html']) {
      const html = visible(file);
      expect(html).toContain(`content="${alt}"`);
      expect(html).not.toContain('Install Faultline');
      expect(html).not.toMatch(/<h1[^>]*>\s*Faultline/);
      expect(html).not.toMatch(/<title>[^<]*Faultline/);
    }
    const install = readFileSync('src/ui/InstallPanel.tsx', 'utf8');
    expect(install).toContain('PRODUCT.name');
    expect(install).not.toContain('Install Faultline');
  });
});
