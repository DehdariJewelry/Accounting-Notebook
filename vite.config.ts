import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  const rawBase = process.env.VITE_BASE || '/';
  const base = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const pkgPath = path.resolve(import.meta.dirname, 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {version?: string};
  const rawVer = (pkg.version || '0.258509.01').replace(/^v/i, '');
  const appVersion = `v${rawVer}`;
  const buildTime = new Date().toISOString();
  const buildId = appVersion;
  const hmrEnabled = process.env.DISABLE_HMR !== 'true';
  const notesPath = path.resolve(import.meta.dirname, 'src/data/releaseNotes.json');
  let releaseNotesList: Array<{
    version: string;
    date?: string;
    summary?: string;
    changed?: string[];
    added?: string[];
  }> = [];
  try {
    if (fs.existsSync(notesPath)) {
      const parsed = JSON.parse(fs.readFileSync(notesPath, 'utf-8'));
      if (Array.isArray(parsed)) releaseNotesList = parsed;
    }
  } catch {
    releaseNotesList = [];
  }
  const normVer = (v: string) => `v${String(v || '').trim().replace(/^v/i, '')}`;
  const currentReleaseNotes =
    releaseNotesList.find((item) => normVer(item.version) === normVer(appVersion)) || null;
  const versionManifestPayload = {
    version: appVersion,
    buildId,
    buildTime,
    releaseNotes: currentReleaseNotes,
  };

  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_BUILD_TIME__: JSON.stringify(buildTime),
      __DEV_PWA_ENABLED__: JSON.stringify(hmrEnabled),
      __APP_RELEASE_NOTES__: JSON.stringify(releaseNotesList),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: [],
        manifest: {
          id: base,
          name: 'دفتر حساب طلافروشی',
          short_name: 'دفتر حساب',
          description:
            'دفتر حساب معاملات طلافروشی، مدیریت اشخاص، چک‌ها، صورتحساب و گزارش‌های مالی با تقویم شمسی',
          theme_color: '#262b33',
          background_color: '#232a34',
          display: 'standalone',
          dir: 'rtl',
          lang: 'fa',
          start_url: base,
          scope: base,
          icons: [
            {
              src: `${base}pwa-192x192.png`,
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: `${base}pwa-maskable-512x512.png`,
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallbackDenylist: [/assets\/aistudio\/.*\.html$/],
          ignoreURLParametersMatching: [/^v$/, /^__WB_REVISION__$/],
          cleanupOutdatedCaches: true,
          manifestTransforms: [
            (manifestEntries) => {
              const manifest = manifestEntries.map((entry) => {
                if (entry.url.includes('assets/aistudio/') && entry.url.endsWith('.html')) {
                  const cleanRel = entry.url.replace(/^\//, '');
                  const distFile = path.resolve(import.meta.dirname, 'dist', cleanRel);
                  const pubFile = path.resolve(import.meta.dirname, 'public', cleanRel);
                  const targetFile = fs.existsSync(distFile) ? distFile : pubFile;
                  if (fs.existsSync(targetFile)) {
                    const hash = crypto
                      .createHash('md5')
                      .update(fs.readFileSync(targetFile))
                      .digest('hex')
                      .slice(0, 16);
                    return {
                      ...entry,
                      revision: `${rawVer}-${hash}`,
                    };
                  }
                }
                return entry;
              });
              return {manifest, warnings: []};
            },
          ],
          runtimeCaching: [
            {
              urlPattern: ({url}) => url.pathname.endsWith('/version.json'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({url, request}) =>
                url.pathname.includes('/api/') ||
                /\.(?:json|csv|webmanifest)$/i.test(url.pathname) ||
                request.destination === 'document',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'gold-ledger-critical-data',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/assets\/aistudio\/.*\.html$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'gold-ledger-html-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: ({url, request}) =>
                !url.pathname.startsWith('/@') &&
                !url.pathname.startsWith('/src/') &&
                !url.pathname.endsWith('/version.json') &&
                !/\/assets\/aistudio\/.*\.html$/i.test(url.pathname) &&
                !url.pathname.includes('/api/') &&
                !/\.(?:json|csv|webmanifest)$/i.test(url.pathname) &&
                (request.destination === 'image' ||
                  request.destination === 'font' ||
                  request.destination === 'style' ||
                  request.destination === 'script' ||
                  /\.(?:png|svg|ico|webp|jpg|jpeg|woff2?|css|js)$/i.test(url.pathname)),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'gold-ledger-static-assets',
                expiration: {
                  maxEntries: 80,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'gold-ledger-external-fonts',
                expiration: {
                  maxEntries: 20,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: hmrEnabled,
          type: 'module',
        },
      }),
      {
        name: 'app-version-manifest',
        transformIndexHtml(html) {
          return html.replace(/%APP_VERSION%/g, encodeURIComponent(appVersion));
        },
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const reqPath = (req.url || '').split('?')[0];
            if (reqPath === `${base}version.json` || reqPath === '/version.json') {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
              res.end(JSON.stringify(versionManifestPayload));
              return;
            }
            if (!hmrEnabled) {
              if (reqPath === `${base}dev-sw.js` || reqPath === '/dev-sw.js') {
                res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
                res.end(
                  [
                    "self.addEventListener('install', () => { self.skipWaiting(); });",
                    "self.addEventListener('activate', (event) => {",
                    '  event.waitUntil((async () => {',
                    '    try {',
                    '      const keys = await caches.keys();',
                    '      await Promise.all(keys.map((k) => caches.delete(k)));',
                    '    } catch {}',
                    '    try {',
                    '      await self.registration.unregister();',
                    '    } catch {}',
                    '    try {',
                    "      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });",
                    '      clients.forEach((client) => client.navigate(client.url));',
                    '    } catch {}',
                    '  })());',
                    '});',
                  ].join('\n')
                );
                return;
              }
              if (
                reqPath === `${base}@vite-plugin-pwa/pwa-entry-point-loaded` ||
                reqPath === '/@vite-plugin-pwa/pwa-entry-point-loaded'
              ) {
                res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
                res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
                res.end('export default function registerDevSW() {}\n');
                return;
              }
            }
            next();
          });
        },
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          if (fs.existsSync(distDir)) {
            fs.writeFileSync(
              path.join(distDir, 'version.json'),
              JSON.stringify(versionManifestPayload, null, 2)
            );
          }
        },
      },
      {
        name: 'vite-client-hmr-guard',
        apply: 'serve',
        transform(code, id) {
          if (hmrEnabled) return null;
          if (!id.includes('vite/dist/client/client.mjs') && id !== '/@vite/client') return null;
          if (!code.includes('ws.send(JSON.stringify(data))')) return null;
          return {
            code: code.replace(
              /ws\.send\(JSON\.stringify\(data\)\);?/g,
              'if (ws && ws.readyState === ws.OPEN) ws.send(JSON.stringify(data));'
            ),
            map: null,
          };
        },
      },
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const rootDir = import.meta.dirname;
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
