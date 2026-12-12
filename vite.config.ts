import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import identity from './src/brand/identity.json';
import { isAppNavigation, navigationHandler } from './src/lib/navigationShell';
import { PRECACHE_GLOBS, choosePrecache, offlineWalkAssets } from './src/lib/shellPrecache';
import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

/* Set once the build's out dir is known, including a test build's --outDir. */
let builtDir = resolve('dist');
let walkAssets = new Set<string>();

// Luna — local-first PWA. The service worker precaches the app shell so it
// launches with no network (data already lives in IndexedDB); autoUpdate keeps
// installed floor tablets current. The manifest makes it installable.
/* Stamped into the bundle at build time and shown on Home. A deployed PWA can
 * serve a cached shell long after a new build ships, and "is the fix actually
 * live?" is otherwise unanswerable from the outside — this makes it one glance.
 * FAULTLINE_BUILD_STAMP overrides it (deterministic builds / update tests). */
const BUILD_STAMP = process.env.FAULTLINE_BUILD_STAMP
  || new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

const BUILD_ID = process.env.FAULTLINE_BUILD_ID || process.env.VERCEL_GIT_COMMIT_SHA || new Date().toISOString();
const version = JSON.stringify({ id: BUILD_ID, built: BUILD_STAMP });

export default defineConfig({
  define: { __BUILD_STAMP__: JSON.stringify(BUILD_STAMP), __BUILD_ID__: JSON.stringify(BUILD_ID) },
  /* tests run on this checkout only — never on the copies agents leave under .claude/worktrees (ignored by git, absent in CI), which read these files with their own, older rules */
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
  /* the dev server's first look for the libraries to pre-bundle starts at the
     app's one page, never at every .html below the checkout — a checkout that
     holds other copies of the app (.claude/worktrees) had it crawl all of them
     and never finish, so a fresh cache served nothing (19 October) */
  optimizeDeps: { entries: ['index.html'], include: ['pptxgenjs', 'pdfjs-dist', 'mammoth'] },   /* the deck's library and the brief's readers pre-bundled, so the first Slides or upload never reloads the page (docs/STORY.md S4, S6) */
  build: {
    rollupOptions: {
      output: {
        /* React and Supabase in chunks of their own, so a one-line change to
           the app no longer re-downloads a quarter of a megabyte of libraries
           on every deploy — autoUpdate fetches only what changed. */
        manualChunks: {
          react: ['react', 'react-dom'],
          supabase: ['@supabase/supabase-js'],
        },
      },
    },
  },
  plugins: [
    react(),
    {
      name: 'luna-offline-assets',
      enforce: 'post',
      configResolved(config) { builtDir = resolve(config.root, config.build.outDir); },
      generateBundle(_, bundle) {
        walkAssets = offlineWalkAssets(Object.values(bundle).flatMap(item => item.type === 'chunk' ? [{
          fileName: item.fileName, name: item.name, isEntry: item.isEntry, imports: item.imports,
          css: Array.from(item.viteMetadata?.importedCss ?? []),
        }] : []));
      },
    },
    { name: 'faultline-version',
      generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.json', source: version }); },
      configureServer(server) { server.middlewares.use('/version.json', (_req, res) => { res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(version); }); },
    },
    VitePWA({
      registerType: 'autoUpdate',
      /* The page registers the worker itself (src/lib/swRegister), so a new
         build reloads once and checks again on a timer. The injected script
         only called register(), and an open tab kept the old sign-in. */
      injectRegister: null,
      manifest: {
        name: 'LUNA',
        short_name: 'LUNA',
        description: 'Luna is an intelligent system for manufacturing. She uses your data and your team’s observations to investigate losses, plan improvements and create reports and training guides.',
        start_url: '/',
        scope: '/',
        /* The app's identity. Left out, Chrome uses start_url, which is '/' — so '/' keeps every existing install the same app.
           Written down so a later change to start_url cannot quietly make a second, separate install. */
        id: '/',
        /* Lets the page ask Chrome/Edge whether this app is already installed (navigator.getInstalledRelatedApps),
           e.g. an older install made when the app was called Faultline. */
        related_applications: [{ platform: 'webapp', url: '/manifest.webmanifest' }],
        display: 'standalone',
        /* No `orientation`: it locked the installed Android app to portrait,
           and floor tablets are held landscape for the lever tree. */
        background_color: identity.palette.canvas,
        theme_color: identity.palette.canvas,
        icons: [
          // PNG for reliable install on iOS (SVG icons are ignored there) and Android.
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Maskable is its OWN drawing, not the same file relabelled. Android
          // crops a maskable icon to a circle 80% of its width; pointing this at
          // the full-bleed icon was slicing the flat ends off the trace on every
          // Android home screen. icon-maskable-512 holds the mark inside the crop.
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'mark.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // the entry chunk passed 2 MiB (25 Oct). It stays in the precache so the
        // shell opens offline. Lazy chunks, fonts and pictures are fetched when used.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globPatterns: PRECACHE_GLOBS,
        globIgnores: ['**/guide/**', '**/og.png', '**/demo/**', '**/version.json'],
        manifestTransforms: [entries => {
          let html: string | null = null;
          try { html = readFileSync(resolve(builtDir, 'index.html'), 'utf8'); } catch { html = null; }
          return { manifest: choosePrecache(entries, html, walkAssets), warnings: [] };
        }],
        /* `/` must not be answered from the precached index. That cache-first
           match is what kept the old sign-in on screen while the network had Luna. */
        directoryIndex: null,
        navigateFallback: null,
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // push handler, and the one-time reload of a window still on the old worker
        importScripts: ['push-sw.js', 'sw-takeover.js'],
        runtimeCaching: [
          {
            urlPattern: /\/version\.json(?:\?.*)?$/,
            handler: 'NetworkOnly',
            options: { fetchOptions: { cache: 'no-store' } },
          },
          {
            urlPattern: isAppNavigation,
            handler: navigationHandler,
          },
          {
            urlPattern: ({ request, url }: { request: Request; url: URL }) => {
              if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/version.json')) return false;
              if (request.destination === 'script' || request.destination === 'style') return true;
              return /\.(?:js|css)$/.test(url.pathname);
            },
            handler: 'CacheFirst',
            options: {
              cacheName: 'assets',
              expiration: { maxEntries: 80, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ request, url }: { request: Request; url: URL }) =>
              request.destination === 'font' || /\.(?:woff2|ttf|otf)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fonts',
              expiration: { maxEntries: 24, maxAgeSeconds: 180 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ request }: { request: Request }) => request.destination === 'image',
            handler: 'CacheFirst',
            options: {
              cacheName: 'images',
              expiration: { maxEntries: 60, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: ({ request }: { request: Request }) =>
              request.destination === 'video' || request.destination === 'audio',
            handler: 'CacheFirst',
            options: {
              cacheName: 'media',
              expiration: { maxEntries: 8, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
});
