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
  const rawVer = (pkg.version || '1.22.4').replace(/^v/i, '');
  const appVersion = `v${rawVer}`;
  const buildTime = new Date().toISOString();
  const buildId = appVersion;

  return {
    base,
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_BUILD_TIME__: JSON.stringify(buildTime),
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
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      {
        name: 'app-version-manifest',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const reqPath = (req.url || '').split('?')[0];
            if (reqPath === `${base}version.json` || reqPath === '/version.json') {
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
              res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
              res.end(JSON.stringify({version: appVersion, buildId, buildTime}));
              return;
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
              JSON.stringify({version: appVersion, buildId, buildTime}, null, 2)
            );
          }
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
