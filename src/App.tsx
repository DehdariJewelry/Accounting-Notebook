/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import PnlChartModal, { type ChartSyncPayload } from './components/PnlChartModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

interface LedgerMessage {
  type?: string;
  payload?: ChartSyncPayload;
}

const LEDGER_SRC = `${import.meta.env.BASE_URL}assets/aistudio/gold-ledger__4__e7fc681b.html`;

export default function App() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [chartOpen, setChartOpen] = useState(false);
  const [chartData, setChartData] = useState<ChartSyncPayload | null>(null);

  const requestSync = useCallback(() => {
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'gl:request-sync' },
        window.location.origin
      );
    } catch {
      // Ignore cross-origin or unmounted iframe access errors
    }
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
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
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
      <iframe
        ref={iframeRef}
        src={LEDGER_SRC}
        title="دفتر حساب طلافروشی"
        onLoad={requestSync}
        className="block h-screen w-full border-0"
      />
      <PnlChartModal
        open={chartOpen}
        onClose={() => setChartOpen(false)}
        data={chartData}
      />
      <PWAInstallButton />
      <OfflineIndicator />
    </>
  );
}
