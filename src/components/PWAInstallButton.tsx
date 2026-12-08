import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowIOSGuide(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showIOSGuide]);

  if (isInstalled || dismissed) {
    return null;
  }

  if (isInstallable) {
    return (
      <div
        dir="rtl"
        className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-3 z-40 flex items-center gap-1 rounded-xl border border-amber-500/40 bg-[#262b33] p-1 text-white shadow-lg min-[701px]:bottom-[calc(1rem+env(safe-area-inset-bottom))] min-[701px]:left-4"
      >
        <button
          type="button"
          onClick={install}
          className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#1b212a] transition hover:bg-amber-400 active:scale-[0.98]"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          نصب اپلیکیشن
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="بستن اعلان نصب"
          className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white active:scale-[0.95]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  if (isIOS) {
    return (
      <>
        <div
          dir="rtl"
          className="fixed bottom-[calc(4rem+env(safe-area-inset-bottom))] left-3 z-40 flex items-center gap-1 rounded-xl border border-amber-500/40 bg-[#262b33] p-1 text-white shadow-lg min-[701px]:bottom-[calc(1rem+env(safe-area-inset-bottom))] min-[701px]:left-4"
        >
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#1b212a] transition hover:bg-amber-400 active:scale-[0.98]"
          >
            <Share className="h-3.5 w-3.5" aria-hidden="true" />
            نصب در آیفون
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="بستن اعلان نصب"
            className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white active:scale-[0.95]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {showIOSGuide && (
          <div
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-guide-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-amber-500/35 bg-[#20252d] p-5 text-slate-100 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 id="ios-install-guide-title" className="text-base font-bold text-white">
                  نصب دفتر حساب در آیفون و آیپد
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="بستن"
                  className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm leading-6 text-slate-200">
                <li>
                  ۱. در مرورگر <strong className="text-amber-300">Safari</strong> دکمه{' '}
                  <strong className="text-amber-300">Share</strong> (مربع با فلش رو به بالا) را بزنید.
                </li>
                <li>
                  ۲. به پایین اسکرول کنید و گزینه{' '}
                  <strong className="text-amber-300">Add to Home Screen</strong> را انتخاب نمایید.
                </li>
                <li>
                  ۳. در بالا سمت راست روی <strong className="text-amber-300">Add</strong> بزنید تا برنامه
                  با آیکون اختصاصی روی صفحه اصلی اضافه شود.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full cursor-pointer rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-[#1b212a] transition hover:bg-amber-400 active:scale-[0.98]"
              >
                متوجه شدم
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
