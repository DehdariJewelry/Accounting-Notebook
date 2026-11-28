/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import type { ChartSyncPayload } from './components/PnlChartModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SplashScreen } from './components/SplashScreen';
import { UpdateBanner } from './components/UpdateBanner';
import { WhatsNewModal } from './components/WhatsNewModal';
import { useAppUpdate } from './hooks/useAppUpdate';

const LedgerFrame = lazy(() => import('./components/LedgerFrame'));
const PnlChartModal = lazy(() => import('./components/PnlChartModal'));

interface LedgerMessage {
  type?: string;
  payload?: ChartSyncPayload;
}

const LEDGER_SRC = `${import.meta.env.BASE_URL}assets/aistudio/gold-ledger__4__e7fc681b.html?v=${encodeURIComponent(__APP_VERSION__)}`;

function LedgerFrameFallback() {
  return (
    <div
      aria-hidden="true"
      className="block h-screen w-full bg-[#232a34]"
    />
  );
}

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  const [chartData, setChartData] = useState<ChartSyncPayload | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [appExited, setAppExited] = useState(false);
  const exitingRef = useRef(false);
  const updatingRef = useRef(false);
  const chartOpenRef = useRef(false);
  const whatsNewOpenRef = useRef(false);
  const showBannerRef = useRef(false);

  const {
    currentVersion,
    buildTime,
    remoteVersion,
    remoteReleaseNotes,
    currentReleaseNotes,
    allReleaseNotes,
    needRefresh,
    updating,
    showBanner,
    whatsNewOpen,
    whatsNewIsPostUpdate,
    previousVersion,
    checkForUpdates,
    applyUpdate,
    dismissBanner,
    openWhatsNew,
    closeWhatsNew,
  } = useAppUpdate();

  const closeWhatsNewRef = useRef(closeWhatsNew);
  closeWhatsNewRef.current = closeWhatsNew;
  const dismissBannerRef = useRef(dismissBanner);
  dismissBannerRef.current = dismissBanner;
  chartOpenRef.current = chartOpen;
  whatsNewOpenRef.current = whatsNewOpen;
  showBannerRef.current = showBanner;
  if (updating) {
    updatingRef.current = true;
  }

  const ensureTrapState = useCallback(() => {
    if (exitingRef.current || typeof window === 'undefined') return;
    try {
      const st = window.history.state as { glTrap?: boolean; glBase?: boolean } | null;
      if (!st?.glTrap) {
        if (!st?.glBase) {
          window.history.replaceState({ glBase: true }, '');
        }
        window.history.pushState({ glTrap: true }, '');
      }
    } catch {
      // Ignore history API restrictions
    }
  }, []);

  const ensureTrapOnGesture = useCallback(() => {
    if (exitingRef.current || typeof window === 'undefined') return;
    const winUA = navigator.userActivation;
    const frameUA = iframeRef.current?.contentWindow?.navigator?.userActivation;
    if ((winUA || frameUA) && !winUA?.isActive && !frameUA?.isActive) {
      return;
    }
    ensureTrapState();
  }, [ensureTrapState]);

  const performExit = useCallback(() => {
    exitingRef.current = true;
    try {
      window.close();
    } catch {
      // Ignore blocked window.close
    }
    try {
      const st = window.history.state as { glTrap?: boolean } | null;
      window.history.go(st?.glTrap ? -2 : -1);
    } catch {
      // Ignore history navigation errors
    }
    window.setTimeout(() => {
      if (!document.hidden) {
        setAppExited(true);
      }
    }, 300);
  }, []);

  const handleReenter = useCallback(() => {
    exitingRef.current = false;
    setAppExited(false);
    window.setTimeout(() => {
      ensureTrapState();
    }, 50);
  }, [ensureTrapState]);

  const handleApplyUpdate = useCallback(() => {
    updatingRef.current = true;
    return applyUpdate().then((started) => {
      if (!started) {
        updatingRef.current = false;
      }
      return started;
    });
  }, [applyUpdate]);

  const postToLedger = useCallback((message: Record<string, unknown>) => {
    try {
      iframeRef.current?.contentWindow?.postMessage(message, window.location.origin);
    } catch {
      // Ignore cross-origin or unmounted iframe access errors
    }
  }, []);

  const sendHostInfo = useCallback(() => {
    postToLedger({
      type: 'gl:host-info',
      version: currentVersion,
      buildTime,
      updateAvailable: needRefresh,
      updateApplying: updating,
      remoteVersion,
      remoteReleaseNotes,
      currentReleaseNotes,
    });
  }, [
    buildTime,
    currentReleaseNotes,
    currentVersion,
    needRefresh,
    postToLedger,
    remoteReleaseNotes,
    remoteVersion,
    updating,
  ]);

  const requestSync = useCallback(() => {
    postToLedger({ type: 'gl:request-sync' });
  }, [postToLedger]);

  const iframeDocCleanupRef = useRef<(() => void) | null>(null);

  const handleIframeLoad = useCallback(() => {
    requestSync();
    sendHostInfo();
    setIframeReady(true);
    try {
      iframeDocCleanupRef.current?.();
      const doc = iframeRef.current?.contentDocument;
      if (doc) {
        const onFrameGesture = () => ensureTrapOnGesture();
        const events: Array<keyof DocumentEventMap> = ['click', 'touchend', 'keydown'];
        events.forEach((evt) => {
          doc.addEventListener(evt, onFrameGesture, { passive: true, capture: true });
        });
        iframeDocCleanupRef.current = () => {
          try {
            events.forEach((evt) => {
              doc.removeEventListener(evt, onFrameGesture, { capture: true });
            });
          } catch {
            // Ignore detached document
          }
        };
      }
    } catch {
      // Ignore cross-origin access errors
    }
  }, [ensureTrapOnGesture, requestSync, sendHostInfo]);

  useEffect(() => {
    return () => {
      iframeDocCleanupRef.current?.();
      iframeDocCleanupRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (iframeReady) {
      sendHostInfo();
    }
  }, [iframeReady, sendHostInfo]);

  useEffect(() => {
    const minTimer = window.setTimeout(() => setMinDelayDone(true), 1450);
    const maxTimer = window.setTimeout(() => setIframeReady(true), 2800);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_upd')) {
        url.searchParams.delete('_upd');
        window.history.replaceState({ glBase: true }, '', url.toString());
      }
    } catch {
      // Ignore URL cleanup errors
    }

    ensureTrapState();

    const onHostGesture = () => ensureTrapOnGesture();
    const gestureEvents: Array<keyof WindowEventMap> = ['click', 'touchend', 'keydown'];
    gestureEvents.forEach((evt) => {
      window.addEventListener(evt, onHostGesture, { passive: true, capture: true });
    });

    const onPopState = () => {
      if (exitingRef.current) return;
      try {
        if (!window.history.state?.glTrap) {
          window.history.pushState({ glTrap: true }, '');
        }
      } catch {
        // Ignore history push errors
      }
      if (chartOpenRef.current) {
        setChartOpen(false);
        return;
      }
      if (whatsNewOpenRef.current) {
        closeWhatsNewRef.current();
        return;
      }
      if (showBannerRef.current && !updatingRef.current) {
        dismissBannerRef.current();
        return;
      }
      postToLedger({ type: 'gl:handle-back' });
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      gestureEvents.forEach((evt) => {
        window.removeEventListener(evt, onHostGesture, { capture: true });
      });
      window.removeEventListener('popstate', onPopState);
    };
  }, [ensureTrapOnGesture, ensureTrapState, postToLedger]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<LedgerMessage>) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'gl:sync' && msg.payload) {
        setChartData(msg.payload);
      } else if (msg.type === 'gl:confirm-exit') {
        performExit();
      } else if (msg.type === 'gl:open-chart' && msg.payload) {
        setChartData(msg.payload);
        setChartOpen(true);
      } else if (msg.type === 'gl:check-update') {
        void checkForUpdates({ manual: true, force: true, suppressPrompt: true }).then((result) => {
          postToLedger({
            type: 'gl:update-status',
            status: result.status,
            version: currentVersion,
            remoteVersion: result.remoteVersion,
            remoteReleaseNotes: result.remoteReleaseNotes,
          });
        });
      } else if (msg.type === 'gl:request-host-info') {
        sendHostInfo();
        if (!remoteVersion) {
          void checkForUpdates(false).then((result) => {
            postToLedger({
              type: 'gl:host-info',
              version: currentVersion,
              buildTime,
              updateAvailable: result.status === 'update-available',
              updateApplying: updating,
              remoteVersion: result.remoteVersion,
              remoteReleaseNotes: result.remoteReleaseNotes,
              currentReleaseNotes,
            });
          });
        }
      } else if (msg.type === 'gl:apply-update') {
        void handleApplyUpdate().then((started) => {
          if (!started) {
            postToLedger({
              type: 'gl:host-info',
              version: currentVersion,
              buildTime,
              updateAvailable: needRefresh,
              updateApplying: false,
              remoteVersion,
              remoteReleaseNotes,
              currentReleaseNotes,
            });
          }
        });
      } else if (msg.type === 'gl:show-whats-new') {
        openWhatsNew();
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [
    buildTime,
    checkForUpdates,
    currentReleaseNotes,
    currentVersion,
    handleApplyUpdate,
    needRefresh,
    openWhatsNew,
    performExit,
    postToLedger,
    remoteReleaseNotes,
    remoteVersion,
    sendHostInfo,
    updating,
  ]);

  useEffect(() => {
    if (!chartOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setChartOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chartOpen]);

  const showSplash = !(iframeReady && minDelayDone);

  if (appExited) {
    return (
      <div
        dir="rtl"
        className="flex min-h-screen w-full items-center justify-center bg-[#232a34] p-6 text-slate-100"
      >
        <div className="w-full max-w-sm rounded-2xl border border-slate-700/80 bg-[#2b3340] p-6 text-center shadow-xl">
          <h2 className="mb-2 text-lg font-bold text-white">از برنامه خارج شدید</h2>
          <p className="mb-5 text-sm leading-6 text-slate-300">
            اطلاعات دفتر حساب شما با اطمینان ذخیره شده است. می‌توانید این صفحه را ببندید یا دوباره وارد برنامه شوید.
          </p>
          <button
            type="button"
            onClick={handleReenter}
            className="w-full cursor-pointer rounded-xl bg-amber-500 px-4 py-3 text-sm font-bold text-slate-950 transition hover:bg-amber-400"
          >
            ورود مجدد به دفتر حساب
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      <Suspense fallback={<LedgerFrameFallback />}>
        <LedgerFrame
          iframeRef={iframeRef}
          src={LEDGER_SRC}
          title="دفتر حساب طلافروشی"
          onLoad={handleIframeLoad}
        />
      </Suspense>
      <UpdateBanner
        visible={showBanner && !showSplash && !whatsNewOpen}
        updating={updating}
        currentVersion={currentVersion}
        remoteVersion={remoteVersion}
        remoteReleaseNotes={remoteReleaseNotes}
        onUpdate={() => void handleApplyUpdate()}
        onDismiss={dismissBanner}
      />
      <SplashScreen visible={showSplash} />
      <WhatsNewModal
        open={whatsNewOpen && !showSplash}
        isPostUpdate={whatsNewIsPostUpdate}
        previousVersion={previousVersion}
        currentNote={currentReleaseNotes}
        history={allReleaseNotes}
        onClose={closeWhatsNew}
      />
      {chartOpen && (
        <Suspense fallback={null}>
          <PnlChartModal
            open={chartOpen}
            onClose={() => setChartOpen(false)}
            data={chartData}
          />
        </Suspense>
      )}
      <PWAInstallButton />
      <OfflineIndicator />
    </>
  );
}
