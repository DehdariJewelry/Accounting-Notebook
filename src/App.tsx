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
  depth?: number;
  dirty?: boolean;
  payload?: ChartSyncPayload;
}

const LEDGER_SRC = `${import.meta.env.BASE_URL}ledger/app.html?v=${encodeURIComponent(__APP_VERSION__)}`;

function LedgerFrameFallback() {
  return (
    <div
      aria-hidden="true"
      className="block h-[100dvh] min-h-[100dvh] w-full bg-[#232a34]"
    />
  );
}

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  const [chartData, setChartData] = useState<ChartSyncPayload | null>(null);
  const [iframeReady, setIframeReady] = useState(false);
  const [minDelayDone, setMinDelayDone] = useState(false);
  const [ledgerDepth, setLedgerDepth] = useState(0);
  const [ledgerDirty, setLedgerDirty] = useState(false);

  const browserDepthRef = useRef(0);
  const ignorePopCountRef = useRef(0);
  const syncTimerRef = useRef<number | null>(null);
  const ledgerDepthRef = useRef(0);
  const desiredHostDepthRef = useRef(0);
  const chartOpenRef = useRef(false);
  const whatsNewOpenRef = useRef(false);
  const showSplashRef = useRef(true);
  const ledgerDirtyRef = useRef(false);
  const updatingRef = useRef(false);

  const {
    currentVersion,
    buildTime,
    remoteVersion,
    remoteReleaseNotes,
    currentReleaseNotes,
    allReleaseNotes,
    needRefresh,
    checking,
    checkStatus,
    updating,
    updateError,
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

  const handleApplyUpdate = useCallback(async () => {
    updatingRef.current = true;
    const res = await applyUpdate();
    if (!res.ok) {
      updatingRef.current = false;
    }
    return res;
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
      checking,
      checkStatus,
      updateError,
      remoteVersion,
      remoteReleaseNotes,
      currentReleaseNotes,
    });
  }, [
    buildTime,
    checkStatus,
    checking,
    currentReleaseNotes,
    currentVersion,
    needRefresh,
    postToLedger,
    remoteReleaseNotes,
    remoteVersion,
    updateError,
    updating,
  ]);

  const requestSync = useCallback(() => {
    postToLedger({ type: 'gl:request-sync' });
  }, [postToLedger]);

  const handleIframeLoad = useCallback(() => {
    requestSync();
    sendHostInfo();
    setIframeReady(true);
  }, [requestSync, sendHostInfo]);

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
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_upd')) {
        url.searchParams.delete('_upd');
      }
      window.history.replaceState({ glRoot: true, glDepth: 0 }, '', url.toString());
    } catch {
      // Ignore history initialization errors
    }
  }, []);

  const showSplash = !(iframeReady && minDelayDone);
  const desiredHostDepth =
    ledgerDepth + (chartOpen ? 1 : 0) + (whatsNewOpen && !showSplash ? 1 : 0);

  ledgerDepthRef.current = ledgerDepth;
  desiredHostDepthRef.current = desiredHostDepth;
  chartOpenRef.current = chartOpen;
  whatsNewOpenRef.current = whatsNewOpen;
  showSplashRef.current = showSplash;
  updatingRef.current = updating;

  const reconcileHistoryDepth = useCallback(() => {
    const desired = desiredHostDepthRef.current;
    const diff = desired - browserDepthRef.current;
    if (diff === 0) return;
    try {
      if (diff > 0) {
        for (let i = 0; i < diff; i += 1) {
          browserDepthRef.current += 1;
          window.history.pushState(
            { glApp: true, glDepth: browserDepthRef.current },
            ''
          );
        }
      } else {
        ignorePopCountRef.current += 1;
        browserDepthRef.current = desired;
        window.history.go(diff);
      }
    } catch {
      // Ignore history manipulation errors
    }
  }, []);

  useEffect(() => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      reconcileHistoryDepth();
    }, 0);
    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [desiredHostDepth, reconcileHistoryDepth]);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      if (ignorePopCountRef.current > 0) {
        ignorePopCountRef.current -= 1;
        if (event.state && typeof event.state.glDepth === 'number') {
          browserDepthRef.current = Math.max(0, event.state.glDepth);
        }
        syncTimerRef.current = window.setTimeout(() => {
          syncTimerRef.current = null;
          reconcileHistoryDepth();
        }, 0);
        return;
      }

      const nextDepth =
        event.state && typeof event.state.glDepth === 'number'
          ? Math.max(0, event.state.glDepth)
          : Math.max(0, browserDepthRef.current - 1);
      browserDepthRef.current = nextDepth;

      if (whatsNewOpenRef.current && !showSplashRef.current) {
        closeWhatsNew();
      } else if (chartOpenRef.current) {
        setChartOpen(false);
      } else if (ledgerDepthRef.current > 0) {
        postToLedger({ type: 'gl:nav-back' });
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [closeWhatsNew, postToLedger, reconcileHistoryDepth]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<LedgerMessage>) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'gl:nav-sync') {
        const nextDepth =
          typeof msg.depth === 'number' && Number.isFinite(msg.depth)
            ? Math.max(0, Math.floor(msg.depth))
            : 0;
        setLedgerDepth(nextDepth);
      } else if (msg.type === 'gl:dirty-sync') {
        const nextDirty = !!msg.dirty;
        ledgerDirtyRef.current = nextDirty;
        setLedgerDirty(nextDirty);
      } else if (msg.type === 'gl:sync' && msg.payload) {
        setChartData(msg.payload);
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
        if (!remoteVersion || checkStatus === 'error' || checkStatus === 'offline') {
          void checkForUpdates(false).then((result) => {
            postToLedger({
              type: 'gl:host-info',
              version: currentVersion,
              buildTime,
              updateAvailable: result.status === 'update-available',
              updateApplying: updatingRef.current,
              checking: false,
              checkStatus: result.status,
              remoteVersion: result.remoteVersion,
              remoteReleaseNotes: result.remoteReleaseNotes,
              currentReleaseNotes,
            });
          });
        }
      } else if (msg.type === 'gl:apply-update') {
        void handleApplyUpdate().then((result) => {
          if (!result.ok) {
            postToLedger({
              type: 'gl:host-info',
              version: currentVersion,
              buildTime,
              updateAvailable: needRefresh,
              updateApplying: false,
              checking: false,
              checkStatus,
              updateError: result.error,
              remoteVersion,
              remoteReleaseNotes,
              currentReleaseNotes,
            });
            postToLedger({
              type: 'gl:apply-update-result',
              ok: false,
              error: result.error,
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
    checkStatus,
    currentReleaseNotes,
    currentVersion,
    handleApplyUpdate,
    needRefresh,
    openWhatsNew,
    postToLedger,
    remoteReleaseNotes,
    remoteVersion,
    sendHostInfo,
  ]);

  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (ledgerDirtyRef.current && !updatingRef.current) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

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
      <div className="no-print">
        <UpdateBanner
          visible={showBanner && !showSplash && !whatsNewOpen}
          updating={updating}
          hasUnsavedChanges={ledgerDirty}
          updateError={updateError}
          currentVersion={currentVersion}
          remoteVersion={remoteVersion}
          remoteReleaseNotes={remoteReleaseNotes}
          onUpdate={() => void handleApplyUpdate()}
          onDismiss={dismissBanner}
        />
      </div>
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
            onSyncRatesFromTrades={() => postToLedger({ type: 'gl:sync-rates-from-trades' })}
          />
        </Suspense>
      )}
      <div className="no-print">
        <PWAInstallButton />
        <OfflineIndicator />
      </div>
    </>
  );
}
