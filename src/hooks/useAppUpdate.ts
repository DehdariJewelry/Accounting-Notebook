import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import type { ReleaseNoteEntry } from '../types/releaseNotes';
import {
  JUST_UPDATED_KEY,
  SEEN_VERSION_KEY,
  VERSION_FETCH_TIMEOUT_MS,
  fetchVersionManifest,
  isNewerVersion,
  normalizeReleaseNote,
  normalizeVersionTag,
  performSafeUpdateActivation,
  type UpdateApplyResult,
  type UpdateCheckResult,
  type UpdateCheckStatus,
} from '../utils/appUpdateCore';

export type {
  UpdateApplyResult,
  UpdateCheckOutcome,
  UpdateCheckResult,
  UpdateCheckStatus,
} from '../utils/appUpdateCore';

export type CheckForUpdatesOptions =
  | boolean
  | {
      manual?: boolean;
      force?: boolean;
      suppressPrompt?: boolean;
    };

const AUTO_CHECK_COOLDOWN_MS = 10_000;
const PERIODIC_CHECK_MS = 15 * 60 * 1000;

export function useAppUpdate() {
  const allReleaseNotes = useMemo<ReleaseNoteEntry[]>(() => {
    const rawList =
      typeof __APP_RELEASE_NOTES__ !== 'undefined' && Array.isArray(__APP_RELEASE_NOTES__)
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
  const [checkStatus, setCheckStatus] = useState<UpdateCheckStatus>('idle');
  const [updating, setUpdating] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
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
  const updatingRef = useRef(false);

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
        setPreviousVersion(
          prev && normalizeVersionTag(prev) !== currentVer ? normalizeVersionTag(prev) : null
        );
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
      if (navigator.onLine === false) {
        setCheckStatus('offline');
        if (manual) setUpdateError(null);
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
        if (manual) {
          setChecking(true);
          setUpdateError(null);
        }
        setCheckStatus('checking');

        let latestRemoteVersion = remoteVersionRef.current;
        let latestRemoteNotes = remoteReleaseNotesRef.current;

        try {
          if (registrationRef.current) {
            void registrationRef.current.update().catch(() => {
              // Ignore transient SW update errors; version.json decides update availability
            });
          }

          const manifestRes = await fetchVersionManifest(
            window.fetch.bind(window),
            import.meta.env.BASE_URL,
            VERSION_FETCH_TIMEOUT_MS
          );

          if (!manifestRes.ok) {
            const nextStatus =
              navigator.onLine === false
                ? 'offline'
                : manual || latestRemoteVersion === null
                  ? 'error'
                  : needRefreshRef.current
                    ? 'update-available'
                    : 'up-to-date';
            setCheckStatus(nextStatus);
            return {
              status: manual ? (navigator.onLine === false ? 'offline' : 'error') : nextStatus,
              remoteVersion: latestRemoteVersion,
              remoteReleaseNotes: latestRemoteNotes,
            };
          }

          const data = manifestRes.data;
          lastCheckAtRef.current = Date.now();

          latestRemoteVersion = data.version ?? null;
          remoteVersionRef.current = latestRemoteVersion;
          setRemoteVersion(latestRemoteVersion);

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
            if (suppressPrompt && data.version) {
              setDismissedVersion(normalizeVersionTag(data.version));
            } else if (manual) {
              setDismissedVersion(null);
            }
            setCheckStatus('update-available');
            return {
              status: 'update-available',
              remoteVersion: latestRemoteVersion,
              remoteReleaseNotes: latestRemoteNotes,
            };
          }

          setCheckStatus('up-to-date');
          return {
            status: 'up-to-date',
            remoteVersion: latestRemoteVersion,
            remoteReleaseNotes: latestRemoteNotes,
          };
        } catch {
          const fallbackStatus =
            navigator.onLine === false
              ? 'offline'
              : manual || latestRemoteVersion === null
                ? 'error'
                : needRefreshRef.current
                  ? 'update-available'
                  : 'up-to-date';
          setCheckStatus(fallbackStatus);
          return {
            status: manual ? (navigator.onLine === false ? 'offline' : 'error') : fallbackStatus,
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

  const applyUpdate = useCallback(async (): Promise<UpdateApplyResult> => {
    if (updatingRef.current) {
      return { ok: false, error: 'فرآیند به‌روزرسانی در حال اجرا است.' };
    }
    if (typeof window === 'undefined') {
      return { ok: false, error: 'محیط مرورگر در دسترس نیست.' };
    }

    updatingRef.current = true;
    setUpdating(true);
    setUpdateError(null);

    let reloaded = false;
    const reloadPage = () => {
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
      const result = await performSafeUpdateActivation({
        fetchFn: window.fetch.bind(window),
        baseUrl: import.meta.env.BASE_URL,
        currentVersion: __APP_VERSION__,
        remoteVersion: remoteVersionRef.current,
        isOnline: () => navigator.onLine !== false,
        cachesApi: 'caches' in window ? window.caches : null,
        swApi: 'serviceWorker' in navigator ? navigator.serviceWorker : null,
        extraRegistrations: registrationRef.current ? [registrationRef.current] : [],
        storage: window.localStorage,
        reloadPage,
      });

      if (!result.ok) {
        updatingRef.current = false;
        setUpdating(false);
        setUpdateError(result.error ?? 'به‌روزرسانی انجام نشد.');
      }
      return result;
    } catch {
      const msg = 'به‌روزرسانی ناموفق بود؛ اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.';
      updatingRef.current = false;
      setUpdating(false);
      setUpdateError(msg);
      return { ok: false, error: msg };
    }
  }, []);

  const dismissBanner = useCallback(() => {
    setUpdateError(null);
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

    // Notice: registerType is 'prompt'. Neither onNeedRefresh nor any background check
    // ever calls updateSW(true) or reloads automatically without explicit user confirmation.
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
    checkStatus,
    updating,
    updateError,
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
