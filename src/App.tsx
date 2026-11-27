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
    const minTimer = window.setTimeout(() => setMinDelayDone(true), 650);
    const maxTimer = window.setTimeout(() => setIframeReady(true), 2500);
    return () => {
      window.clearTimeout(minTimer);
      window.clearTimeout(maxTimer);
    };
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent<LedgerMessage>) => {
      if (event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'gl:sync' && msg.payload) {
        setChartData(msg.payload);
      } else if (msg.type === 'gl:open-chart' && msg.payload) {
        setChartData(msg.payload);
        setChartOpen(true);
      } else if (msg.type === 'gl:check-update') {
        void checkForUpdates(true).then((result) => {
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
              remoteVersion: result.remoteVersion,
              remoteReleaseNotes: result.remoteReleaseNotes,
              currentReleaseNotes,
            });
          });
        }
      } else if (msg.type === 'gl:apply-update') {
        void applyUpdate();
      } else if (msg.type === 'gl:show-whats-new') {
        openWhatsNew();
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [
    applyUpdate,
    buildTime,
    checkForUpdates,
    currentReleaseNotes,
    currentVersion,
    openWhatsNew,
    postToLedger,
    remoteVersion,
    sendHostInfo,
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
        visible={showBanner}
        updating={updating}
        remoteVersion={remoteVersion}
        remoteReleaseNotes={remoteReleaseNotes}
        onUpdate={() => void applyUpdate()}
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
