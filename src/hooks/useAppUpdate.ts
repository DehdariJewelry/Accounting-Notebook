import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

export type UpdateCheckOutcome =
  | 'update-available'
  | 'up-to-date'
  | 'offline'
  | 'error';

interface VersionManifest {
  version?: string;
  buildId?: string;
  buildTime?: string;
}

export interface UpdateCheckResult {
  status: UpdateCheckOutcome;
  remoteVersion: string | null;
}

export type CheckForUpdatesOptions =
  | boolean
  | {
      manual?: boolean;
      force?: boolean;
    };

const AUTO_CHECK_COOLDOWN_MS = 10_000;
const PERIODIC_CHECK_MS = 15 * 60 * 1000;

function parseSemver(version: string | null | undefined): [number, number, number] | null {
  if (!version) return null;
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0];
  if (!cleaned) return null;
  const parts = cleaned.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n) || n < 0)) {
    return null;
  }
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function isNewerVersion(
  remote: string | null | undefined,
  current: string | null | undefined
): boolean {
  const remoteParts = parseSemver(remote);
  const currentParts = parseSemver(current);
  if (!remoteParts || !currentParts) {
    return Boolean(remote && current && remote.trim() !== current.trim());
  }
  for (let i = 0; i < 3; i += 1) {
    if (remoteParts[i] > currentParts[i]) return true;
    if (remoteParts[i] < currentParts[i]) return false;
  }
  return false;
}

export function useAppUpdate() {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const lastCheckAtRef = useRef(0);
  const inFlightCheckRef = useRef<Promise<UpdateCheckResult> | null>(null);
  const needRefreshRef = useRef(false);
  const remoteVersionRef = useRef<string | null>(null);

  needRefreshRef.current = needRefresh;
  remoteVersionRef.current = remoteVersion;

  const checkForUpdates = useCallback(
    async (options: CheckForUpdatesOptions = false): Promise<UpdateCheckResult> => {
      const manual = typeof options === 'boolean' ? options : Boolean(options.manual);
      const force = typeof options === 'boolean' ? options : Boolean(options.force);

      if (typeof window === 'undefined') {
        return { status: 'up-to-date', remoteVersion: remoteVersionRef.current };
      }
      if (!navigator.onLine) {
        return { status: 'offline', remoteVersion: remoteVersionRef.current };
      }

      const now = Date.now();
      if (
        !manual &&
        !force &&
        remoteVersionRef.current !== null &&
        now - lastCheckAtRef.current < AUTO_CHECK_COOLDOWN_MS
      ) {
        return {
          status: needRefreshRef.current ? 'update-available' : 'up-to-date',
          remoteVersion: remoteVersionRef.current,
        };
      }

      if (inFlightCheckRef.current) {
        return inFlightCheckRef.current;
      }

      const run = (async (): Promise<UpdateCheckResult> => {
        lastCheckAtRef.current = now;
        if (manual) setChecking(true);

        let latestRemoteVersion = remoteVersionRef.current;

        try {
          if (registrationRef.current) {
            void registrationRef.current.update().catch(() => {
              // Ignore transient SW update errors; version.json decides update availability
            });
          }

          const versionUrl = `${import.meta.env.BASE_URL}version.json?t=${Date.now()}`;
          const response = await fetch(versionUrl, {
            cache: 'no-store',
            headers: {
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              Pragma: 'no-cache',
            },
          });

          if (!response.ok) {
            return {
              status: manual ? 'error' : needRefreshRef.current ? 'update-available' : 'up-to-date',
              remoteVersion: latestRemoteVersion,
            };
          }

          const data = (await response.json()) as VersionManifest;
          if (!data.version) {
            return {
              status: manual ? 'error' : needRefreshRef.current ? 'update-available' : 'up-to-date',
              remoteVersion: latestRemoteVersion,
            };
          }

          latestRemoteVersion = data.version;
          remoteVersionRef.current = data.version;
          setRemoteVersion(data.version);

          const hasUpdate = isNewerVersion(data.version, __APP_VERSION__);
          needRefreshRef.current = hasUpdate;
          setNeedRefresh(hasUpdate);
          if (hasUpdate) {
            setDismissed(false);
            return {
              status: 'update-available',
              remoteVersion: data.version,
            };
          }

          return {
            status: 'up-to-date',
            remoteVersion: data.version,
          };
        } catch {
          return {
            status: manual ? 'error' : needRefreshRef.current ? 'update-available' : 'up-to-date',
            remoteVersion: latestRemoteVersion,
          };
        } finally {
          if (manual) setChecking(false);
          inFlightCheckRef.current = null;
        }
      })();

      inFlightCheckRef.current = run;
      return run;
    },
    []
  );

  const applyUpdate = useCallback(async () => {
    if (updating) return;
    setUpdating(true);

    let reloaded = false;
    const triggerReload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.includes('gold-ledger'))
            .map((k) => caches.delete(k))
        );
      }

      const reg = registrationRef.current;
      if (reg && !reg.waiting) {
        try {
          await reg.update();
        } catch {
          // Proceed with fallback cache clearing
        }
      }

      if (reg && !reg.waiting && reg.installing) {
        await new Promise<void>((resolve) => {
          const sw = reg.installing;
          if (!sw) {
            resolve();
            return;
          }
          const timer = window.setTimeout(resolve, 4000);
          const onStateChange = () => {
            if (sw.state === 'installed' || sw.state === 'redundant') {
              window.clearTimeout(timer);
              sw.removeEventListener('statechange', onStateChange);
              resolve();
            }
          };
          sw.addEventListener('statechange', onStateChange);
        });
      }

      if (reg?.waiting && updateSWRef.current) {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.addEventListener('controllerchange', triggerReload, {
            once: true,
          });
        }
        await updateSWRef.current(true);
        window.setTimeout(triggerReload, 1500);
        return;
      }

      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => k.includes('workbox-precache'))
            .map((k) => caches.delete(k))
        );
      }
      triggerReload();
    } catch {
      triggerReload();
    }
  }, [updating]);

  const dismissBanner = useCallback(() => {
    setDismissed(true);
  }, []);

  useEffect(() => {
    if (import.meta.env.DEV && !__DEV_PWA_ENABLED__ && 'serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistrations()
        .then(async (registrations) => {
          await Promise.all(
            registrations
              .filter((reg) => {
                const url =
                  reg.active?.scriptURL ||
                  reg.waiting?.scriptURL ||
                  reg.installing?.scriptURL ||
                  '';
                return url.includes('dev-sw.js');
              })
              .map((reg) => reg.unregister())
          );
          if ('caches' in window) {
            const keys = await caches.keys();
            await Promise.all(
              keys
                .filter((k) => k.includes('workbox-precache') || k.includes('gold-ledger'))
                .map((k) => caches.delete(k))
            );
          }
        })
        .catch(() => {
          // Ignore dev SW cleanup errors
        });
    }

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        void checkForUpdates({ force: true });
      },
      onRegisteredSW(_swUrl, registration) {
        if (registration) {
          registrationRef.current = registration;
          if (registration.waiting) {
            void checkForUpdates({ force: true });
          }
          registration.addEventListener('updatefound', () => {
            const installing = registration.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                void checkForUpdates({ force: true });
              }
            });
          });
        }
      },
    });

    updateSWRef.current = updateSW;

    const initialTimer = window.setTimeout(() => {
      void checkForUpdates(false);
    }, 500);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    };

    const onOnlineOrFocus = () => {
      void checkForUpdates(false);
    };

    const onPageShow = () => {
      void checkForUpdates(false);
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void checkForUpdates(false);
      }
    }, PERIODIC_CHECK_MS);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('online', onOnlineOrFocus);
    window.addEventListener('focus', onOnlineOrFocus);
    window.addEventListener('pageshow', onPageShow);

    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('online', onOnlineOrFocus);
      window.removeEventListener('focus', onOnlineOrFocus);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [checkForUpdates]);

  return {
    currentVersion: __APP_VERSION__,
    buildTime: __APP_BUILD_TIME__,
    remoteVersion,
    needRefresh,
    checking,
    updating,
    showBanner: needRefresh && !dismissed,
    checkForUpdates,
    applyUpdate,
    dismissBanner,
  };
}
