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
const MAX_ACT_IDX = 4;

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
  const exitingRef = useRef(false);
  const updatingRef = useRef(false);
  const chartOpenRef = useRef(false);
  const whatsNewOpenRef = useRef(false);
  const showBannerRef = useRef(false);

  const topIdxRef = useRef(1);
  const lastObservedIdxRef = useRef(1);
  const lastGestureAtRef = useRef(0);
  const bounceTimerRef = useRef<number | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);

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

  const initTrapStack = useCallback(() => {
    if (exitingRef.current || typeof window === 'undefined') return;
    try {
      const st = window.history.state as { glIdx?: number } | null;
      if (!st || typeof st.glIdx !== 'number' || st.glIdx < 1) {
        window.history.replaceState({ glIdx: 0 }, '');
        window.history.pushState({ glIdx: 1 }, '');
        topIdxRef.current = 1;
        lastObservedIdxRef.current = 1;
      } else {
        topIdxRef.current = st.glIdx;
        lastObservedIdxRef.current = st.glIdx;
      }
    } catch {
      // Ignore history API restrictions
    }
  }, []);

  const ensureActivatedSlot = useCallback((ev?: Event) => {
    if (exitingRef.current || typeof window === 'undefined') return;
    const winUA = navigator.userActivation;
    const frameUA = iframeRef.current?.contentWindow?.navigator?.userActivation;
    const supportsUA = Boolean(winUA || frameUA);
    const hasActivation = supportsUA
      ? Boolean(winUA?.isActive || frameUA?.isActive)
      : Boolean(!ev || ev.type === 'click' || ev.type === 'touchend' || ev.type === 'keydown');
    if (!hasActivation) return;

    const now = Date.now();
    if (now - lastGestureAtRef.current < 160) return;

    try {
      const st = window.history.state as { glIdx?: number } | null;
      const curIdx = typeof st?.glIdx === 'number' ? st.glIdx : 0;
      if (curIdx < topIdxRef.current) return;
      if (topIdxRef.current >= MAX_ACT_IDX) return;
      lastGestureAtRef.current = now;
      const nextIdx = topIdxRef.current + 1;
      window.history.pushState({ glIdx: nextIdx, glAct: true }, '');
      topIdxRef.current = nextIdx;
      lastObservedIdxRef.current = nextIdx;
    } catch {
      // Ignore history API restrictions
    }
  }, []);

  const tryNativeHostClose = useCallback(() => {
    const navAny = navigator as unknown as { app?: { exitApp?: () => void } };
    const winAny = window as unknown as {
      Android?: { exitApp?: () => void; closeApp?: () => void; finish?: () => void };
      webkit?: { messageHandlers?: { exitApp?: { postMessage?: (arg: unknown) => void } } };
    };
    try {
      navAny.app?.exitApp?.();
    } catch {
      // Ignore
    }
    try {
      winAny.Android?.exitApp?.();
      winAny.Android?.closeApp?.();
      winAny.Android?.finish?.();
    } catch {
      // Ignore
    }
    try {
      winAny.webkit?.messageHandlers?.exitApp?.postMessage?.(null);
    } catch {
      // Ignore
    }
    try {
      window.close();
    } catch {
      // Ignore browser tab close restrictions
    }
    try {
      if (window.top && window.top !== window) {
        window.top.close();
      }
    } catch {
      // Ignore cross-origin top close
    }
  }, []);

  const performExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    if (bounceTimerRef.current !== null) {
      window.clearTimeout(bounceTimerRef.current);
      bounceTimerRef.current = null;
    }
    if (fallbackTimerRef.current !== null) {
      window.clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    tryNativeHostClose();
    try {
      const st = window.history.state as { glIdx?: number } | null;
      const curIdx = typeof st?.glIdx === 'number' ? st.glIdx : 0;
      if (curIdx > 0) {
        window.history.go(-curIdx);
      }
    } catch {
      // Ignore history unwind errors
    }
    window.setTimeout(() => {
      try {
        window.close();
      } catch {
        // Ignore
      }
      topIdxRef.current = 0;
      lastObservedIdxRef.current = 0;
    }, 120);
  }, [tryNativeHostClose]);

  const resumeFromExit = useCallback(() => {
    exitingRef.current = false;
    initTrapStack();
  }, [initTrapStack]);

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
        const onFrameGesture = (ev: Event) => ensureActivatedSlot(ev);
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
  }, [ensureActivatedSlot, requestSync, sendHostInfo]);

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
    const minTimer = window.setTimeout(() => setMinDelayDone(true), 1050);
    const maxTimer = window.setTimeout(() => setIframeReady(true), 2200);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    const hostWin = window as unknown as Record<string, unknown>;
    hostWin.__glPerformExitSync = () => performExit();
    hostWin.__glResumeFromExitSync = () => resumeFromExit();

    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_upd')) {
        url.searchParams.delete('_upd');
        window.history.replaceState({ glIdx: 0 }, '', url.toString());
      }
    } catch {
      // Ignore URL cleanup errors
    }

    initTrapStack();

    const onHostGesture = (ev: Event) => ensureActivatedSlot(ev);
    const gestureEvents: Array<keyof WindowEventMap> = ['click', 'touchend', 'keydown'];
    gestureEvents.forEach((evt) => {
      window.addEventListener(evt, onHostGesture, { passive: true, capture: true });
    });

    const onPopState = (event: PopStateEvent) => {
      if (exitingRef.current) return;

      const st = (event.state ?? window.history.state) as { glIdx?: number } | null;
      const nextIdx = typeof st?.glIdx === 'number' ? st.glIdx : -1;
      const prevIdx = lastObservedIdxRef.current;

      if (nextIdx >= prevIdx && nextIdx > 0) {
        lastObservedIdxRef.current = nextIdx;
        return;
      }

      lastObservedIdxRef.current = nextIdx;

      if (bounceTimerRef.current !== null) {
        window.clearTimeout(bounceTimerRef.current);
      }
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }

      bounceTimerRef.current = window.setTimeout(() => {
        bounceTimerRef.current = null;
        if (exitingRef.current) return;
        try {
          const curSt = window.history.state as { glIdx?: number } | null;
          const cur = typeof curSt?.glIdx === 'number' ? curSt.glIdx : -1;
          const diff = topIdxRef.current - cur;
          if (diff > 0) {
            window.history.go(diff);
          }
        } catch {
          // Ignore forward bounce errors
        }
      }, 0);

      fallbackTimerRef.current = window.setTimeout(() => {
        fallbackTimerRef.current = null;
        if (exitingRef.current) return;
        try {
          const curSt = window.history.state as { glIdx?: number } | null;
          const cur = typeof curSt?.glIdx === 'number' ? curSt.glIdx : -1;
          if (cur < topIdxRef.current) {
            const nextTop = Math.max(1, cur + 1);
            window.history.pushState({ glIdx: nextTop }, '');
            topIdxRef.current = nextTop;
            lastObservedIdxRef.current = nextTop;
          }
        } catch {
          // Ignore history push errors
        }
      }, 160);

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
      if (hostWin.__glPerformExitSync) {
        delete hostWin.__glPerformExitSync;
      }
      if (hostWin.__glResumeFromExitSync) {
        delete hostWin.__glResumeFromExitSync;
      }
      if (bounceTimerRef.current !== null) window.clearTimeout(bounceTimerRef.current);
      if (fallbackTimerRef.current !== null) window.clearTimeout(fallbackTimerRef.current);
      gestureEvents.forEach((evt) => {
        window.removeEventListener(evt, onHostGesture, { capture: true });
      });
      window.removeEventListener('popstate', onPopState);
    };
  }, [ensureActivatedSlot, initTrapStack, performExit, postToLedger, resumeFromExit]);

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
