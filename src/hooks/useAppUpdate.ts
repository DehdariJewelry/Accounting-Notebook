import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { ReleaseNoteEntry } from '../types/releaseNotes';

export type UpdateCheckOutcome =
  | 'update-available'
  | 'up-to-date'
  | 'offline'
  | 'error';

interface VersionManifest {
  version?: string;
  buildId?: string;
  buildTime?: string;
  releaseNotes?: Partial<ReleaseNoteEntry> | null;
}

export interface UpdateCheckResult {
  status: UpdateCheckOutcome;
  remoteVersion: string | null;
  remoteReleaseNotes: ReleaseNoteEntry | null;
}

export type CheckForUpdatesOptions =
  | boolean
  | {
      manual?: boolean;
      force?: boolean;
      suppressPrompt?: boolean;
    };

const AUTO_CHECK_COOLDOWN_MS = 10_000;
const PERIODIC_CHECK_MS = 15 * 60 * 1000;
const SEEN_VERSION_KEY = 'goldledger.seenVersion';
const JUST_UPDATED_KEY = 'goldledger.justUpdatedFrom';

function normalizeVersionTag(version: string | null | undefined): string {
  const cleaned = String(version ?? '').trim().replace(/^v/i, '');
  return cleaned ? `v${cleaned}` : '';
}

function sanitizeNoteList(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => String(item ?? '').trim())
    .filter(Boolean);
}

function normalizeReleaseNote(
  raw: Partial<ReleaseNoteEntry> | null | undefined,
  fallbackVersion?: string | null
): ReleaseNoteEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const version = normalizeVersionTag(raw.version || fallbackVersion);
  const changed = sanitizeNoteList(raw.changed);
  const added = sanitizeNoteList(raw.added);
  const summary = typeof raw.summary === 'string' ? raw.summary.trim() : undefined;
  const date = typeof raw.date === 'string' ? raw.date.trim() : undefined;
  if (!version || (!changed.length && !added.length && !summary)) return null;
  return { version, date, summary, changed, added };
}

function parseVersionParts(version: string | null | undefined): number[] | null {
  if (!version) return null;
  const cleaned = version.trim().replace(/^v/i, '').split('-')[0];
  if (!cleaned) return null;
  const parts = cleaned.split('.').map((part) => Number.parseInt(part, 10));
  if (parts.length < 2 || parts.some((n) => Number.isNaN(n) || n < 0)) {
    return null;
  }
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0, ...parts.slice(3)];
}

function isZeroEpochScheme(parts: number[] | null): boolean {
  return Boolean(parts && parts[0] === 0 && (parts[1] ?? 0) >= 100_000);
}

function isNewerVersion(
  remote: string | null | undefined,
  current: string | null | undefined,
  remoteBuildTime?: string | null,
  currentBuildTime?: string | null
): boolean {
  const remoteNorm = normalizeVersionTag(remote);
  const currentNorm = normalizeVersionTag(current);
  if (!remoteNorm) return false;
  if (remoteNorm === currentNorm) return false;

  const remoteParts = parseVersionParts(remoteNorm);
  const currentParts = parseVersionParts(currentNorm);

  if (remoteParts && currentParts) {
    const remoteIsNewEpoch = isZeroEpochScheme(remoteParts);
    const currentIsNewEpoch = isZeroEpochScheme(currentParts);
    if (remoteIsNewEpoch && !currentIsNewEpoch) return true;
    if (!remoteIsNewEpoch && currentIsNewEpoch) return false;

    const len = Math.max(remoteParts.length, currentParts.length);
    for (let i = 0; i < len; i += 1) {
      const r = remoteParts[i] ?? 0;
      const c = currentParts[i] ?? 0;
      if (r > c) return true;
      if (r < c) return false;
    }
    return false;
  }

  if (remoteBuildTime && currentBuildTime) {
    const rMs = Date.parse(remoteBuildTime);
    const cMs = Date.parse(currentBuildTime);
    if (Number.isFinite(rMs) && Number.isFinite(cMs) && rMs !== cMs) {
      return rMs > cMs;
    }
  }
  return Boolean(currentNorm && remoteNorm !== currentNorm);
}

export function useAppUpdate() {
  const allReleaseNotes = useMemo<ReleaseNoteEntry[]>(() => {
    const rawList = typeof __APP_RELEASE_NOTES__ !== 'undefined' && Array.isArray(__APP_RELEASE_NOTES__)
      ? __APP_RELEASE_NOTES__
      : [];
    return rawList
      .map((entry) => normalizeReleaseNote(entry))
      .filter((entry): entry is ReleaseNoteEntry => entry !== null);
  }, []);

  const currentReleaseNotes = useMemo<ReleaseNoteEntry | null>(() => {
    const target = normalizeVersionTag(__APP_VERSION__);
    return (
      allReleaseNotes.find((entry) => normalizeVersionTag(entry.version) === target) ??
      allReleaseNotes[0] ??
      null
    );
  }, [allReleaseNotes]);

  const [needRefresh, setNeedRefresh] = useState(false);
  const [remoteVersion, setRemoteVersion] = useState<string | null>(null);
  const [remoteReleaseNotes, setRemoteReleaseNotes] = useState<ReleaseNoteEntry | null>(null);
  const [checking, setChecking] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [dismissedVersion, setDismissedVersion] = useState<string | null>(null);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  const [whatsNewIsPostUpdate, setWhatsNewIsPostUpdate] = useState(false);
  const [previousVersion, setPreviousVersion] = useState<string | null>(null);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const lastCheckAtRef = useRef(0);
  const inFlightCheckRef = useRef<Promise<UpdateCheckResult> | null>(null);
  const needRefreshRef = useRef(false);
  const remoteVersionRef = useRef<string | null>(null);
  const remoteReleaseNotesRef = useRef<ReleaseNoteEntry | null>(null);

  needRefreshRef.current = needRefresh;
  remoteVersionRef.current = remoteVersion;
  remoteReleaseNotesRef.current = remoteReleaseNotes;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const currentVer = normalizeVersionTag(__APP_VERSION__);
      const justUpdatedFrom = window.localStorage.getItem(JUST_UPDATED_KEY);
      const seenVersion = window.localStorage.getItem(SEEN_VERSION_KEY);
      const hasExistingUsage = Boolean(
        window.localStorage.getItem('goldledger.shops') ||
          window.localStorage.getItem('goldledger.data') ||
          window.localStorage.getItem('goldledger.theme') ||
          window.localStorage.getItem('zd')
      );

      const wasUpdated =
        Boolean(justUpdatedFrom) ||
        (Boolean(seenVersion) && normalizeVersionTag(seenVersion) !== currentVer) ||
        (!seenVersion && hasExistingUsage);

      if (justUpdatedFrom) {
        window.localStorage.removeItem(JUST_UPDATED_KEY);
      }
      window.localStorage.setItem(SEEN_VERSION_KEY, currentVer);

      if (wasUpdated && currentReleaseNotes) {
        const prev = justUpdatedFrom || seenVersion;
        setPreviousVersion(prev && normalizeVersionTag(prev) !== currentVer ? normalizeVersionTag(prev) : null);
        setWhatsNewIsPostUpdate(true);
        setWhatsNewOpen(true);
      }
    } catch {
      // Ignore storage access errors in restricted modes
    }
  }, [currentReleaseNotes]);

  const checkForUpdates = useCallback(
    async (options: CheckForUpdatesOptions = false): Promise<UpdateCheckResult> => {
      const manual = typeof options === 'boolean' ? options : Boolean(options.manual);
      const force = typeof options === 'boolean' ? options : Boolean(options.force);
      const suppressPrompt = typeof options === 'object' && Boolean(options.suppressPrompt);

      if (typeof window === 'undefined') {
        return {
          status: 'up-to-date',
          remoteVersion: remoteVersionRef.current,
          remoteReleaseNotes: remoteReleaseNotesRef.current,
        };
      }
      if (!navigator.onLine) {
        return {
          status: 'offline',
          remoteVersion: remoteVersionRef.current,
          remoteReleaseNotes: remoteReleaseNotesRef.current,
        };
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
          remoteReleaseNotes: remoteReleaseNotesRef.current,
        };
      }

      if (inFlightCheckRef.current) {
        return inFlightCheckRef.current;
      }

      const run = (async (): Promise<UpdateCheckResult> => {
        lastCheckAtRef.current = now;
        if (manual) setChecking(true);

        let latestRemoteVersion = remoteVersionRef.current;
        let latestRemoteNotes = remoteReleaseNotesRef.current;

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
              remoteReleaseNotes: latestRemoteNotes,
            };
          }

          const data = (await response.json()) as VersionManifest;
          if (!data.version) {
            return {
              status: manual ? 'error' : needRefreshRef.current ? 'update-available' : 'up-to-date',
              remoteVersion: latestRemoteVersion,
              remoteReleaseNotes: latestRemoteNotes,
            };
          }

          latestRemoteVersion = data.version;
          remoteVersionRef.current = data.version;
          setRemoteVersion(data.version);

          latestRemoteNotes = normalizeReleaseNote(data.releaseNotes, data.version);
          remoteReleaseNotesRef.current = latestRemoteNotes;
          setRemoteReleaseNotes(latestRemoteNotes);

          const hasUpdate = isNewerVersion(
            data.version,
            __APP_VERSION__,
            data.buildTime,
            __APP_BUILD_TIME__
          );
          needRefreshRef.current = hasUpdate;
          setNeedRefresh(hasUpdate);
          if (hasUpdate) {
            if (suppressPrompt) {
              setDismissedVersion(normalizeVersionTag(data.version));
            } else if (manual) {
              setDismissedVersion(null);
            }
            return {
              status: 'update-available',
              remoteVersion: data.version,
              remoteReleaseNotes: latestRemoteNotes,
            };
          }

          return {
            status: 'up-to-date',
            remoteVersion: data.version,
            remoteReleaseNotes: latestRemoteNotes,
          };
        } catch {
          return {
            status: manual ? 'error' : needRefreshRef.current ? 'update-available' : 'up-to-date',
            remoteVersion: latestRemoteVersion,
            remoteReleaseNotes: latestRemoteNotes,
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

  const applyUpdate = useCallback(async (): Promise<boolean> => {
    if (updating) return false;
    if (typeof window === 'undefined') return false;
    if (navigator.onLine === false) {
      return false;
    }

    setUpdating(true);

    try {
      window.localStorage.setItem(JUST_UPDATED_KEY, normalizeVersionTag(__APP_VERSION__));
    } catch {
      // Ignore storage errors
    }

    let reloaded = false;
    const triggerHardReload = () => {
      if (reloaded) return;
      reloaded = true;
      try {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set('_upd', String(Date.now()));
        window.location.replace(nextUrl.toString());
      } catch {
        window.location.reload();
      }
    };

    try {
      // 1. Delete ALL CacheStorage entries (precache + runtime HTML/static caches)
      if ('caches' in window) {
        try {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        } catch {
          // Proceed even if cache deletion fails partially
        }
      }

      // 2. Ask service workers to update, wait briefly if installing, then unregister stale SWs
      if ('serviceWorker' in navigator) {
        try {
          const regs = [...(await navigator.serviceWorker.getRegistrations())];
          if (registrationRef.current && !regs.includes(registrationRef.current)) {
            regs.push(registrationRef.current);
          }

          await Promise.all(
            regs.map((reg) =>
              reg.update().catch(() => {
                // Ignore transient SW update error
              })
            )
          );

          await Promise.all(
            regs.map((reg) => {
              const installing = reg.installing;
              if (!installing || reg.waiting) return Promise.resolve();
              return new Promise<void>((resolve) => {
                const timer = window.setTimeout(resolve, 1800);
                const onStateChange = () => {
                  if (installing.state === 'installed' || installing.state === 'redundant') {
                    window.clearTimeout(timer);
                    installing.removeEventListener('statechange', onStateChange);
                    resolve();
                  }
                };
                installing.addEventListener('statechange', onStateChange);
              });
            })
          );

          await Promise.all(
            regs.map((reg) => reg.unregister().catch(() => false))
          );
        } catch {
          // Proceed with cache-busted reload
        }
      }

      // 3. Re-delete caches in case an activating worker re-populated anything
      if ('caches' in window) {
        try {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        } catch {
          // Ignore
        }
      }

      // 4. Prime browser HTTP cache for both host entry and ledger iframe HTML
      const fetchReload = async (url: string) => {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = window.setTimeout(() => ctrl?.abort(), 2500);
        try {
          await fetch(url, {
            cache: 'reload',
            signal: ctrl?.signal,
            headers: {
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              Pragma: 'no-cache',
            },
          });
        } catch {
          // Best effort
        } finally {
          window.clearTimeout(timer);
        }
      };

      const targetVer = remoteVersionRef.current || __APP_VERSION__;
      await Promise.all([
        fetchReload(`${import.meta.env.BASE_URL}`),
        fetchReload(
          `${import.meta.env.BASE_URL}assets/aistudio/gold-ledger__4__e7fc681b.html?v=${encodeURIComponent(targetVer)}`
        ),
      ]);

      triggerHardReload();
      return true;
    } catch {
      triggerHardReload();
      return true;
    }
  }, [updating]);

  const dismissBanner = useCallback(() => {
    const tag = normalizeVersionTag(remoteVersionRef.current) || '__dismissed__';
    setDismissedVersion(tag);
  }, []);

  const openWhatsNew = useCallback(() => {
    setWhatsNewIsPostUpdate(false);
    setWhatsNewOpen(true);
  }, []);

  const closeWhatsNew = useCallback(() => {
    setWhatsNewOpen(false);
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

  const normalizedRemoteTag = normalizeVersionTag(remoteVersion);
  const isDismissedForCurrentRemote = Boolean(
    dismissedVersion &&
      (dismissedVersion === '__dismissed__' ||
        (normalizedRemoteTag && dismissedVersion === normalizedRemoteTag))
  );

  return {
    currentVersion: __APP_VERSION__,
    buildTime: __APP_BUILD_TIME__,
    remoteVersion,
    remoteReleaseNotes,
    currentReleaseNotes,
    allReleaseNotes,
    needRefresh,
    checking,
    updating,
    showBanner: needRefresh && !isDismissedForCurrentRemote,
    whatsNewOpen,
    whatsNewIsPostUpdate,
    previousVersion,
    checkForUpdates,
    applyUpdate,
    dismissBanner,
    openWhatsNew,
    closeWhatsNew,
  };
}
