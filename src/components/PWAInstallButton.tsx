import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  if (isInstallable) {
    return (
      <div
        dir="rtl"
        className="fixed bottom-20 left-3 z-40 flex items-center gap-1 rounded-xl border border-amber-500/40 bg-[#262b33] p-1 text-white shadow-lg sm:bottom-4 sm:left-4"
      >
        <button
          type="button"
          onClick={install}
          className="flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#1b212a] transition hover:bg-amber-400"
        >
          <Download className="h-3.5 w-3.5" />
          نصب اپلیکیشن
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="بستن اعلان نصب"
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  if (isIOS) {
    return (
      <>
        <div
          dir="rtl"
          className="fixed bottom-20 left-3 z-40 flex items-center gap-1 rounded-xl border border-amber-500/40 bg-[#262b33] p-1 text-white shadow-lg sm:bottom-4 sm:left-4"
        >
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="flex items-center gap-2 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#1b212a] transition hover:bg-amber-400"
          >
            <Share className="h-3.5 w-3.5" />
            نصب در آیفون
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="بستن اعلان نصب"
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {showIOSGuide && (
          <div
            dir="rtl"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  نصب دفتر حساب در آیفون و آیپد
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="بستن"
                  className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm leading-6 text-slate-700">
                <li>
                  ۱. در مرورگر <strong>Safari</strong> دکمه{' '}
                  <strong>Share</strong> (مربع با فلش رو به بالا) را بزنید.
                </li>
                <li>
                  ۲. به پایین اسکرول کنید و گزینه{' '}
                  <strong>Add to Home Screen</strong> را انتخاب نمایید.
                </li>
                <li>
                  ۳. در بالا سمت راست روی <strong>Add</strong> بزنید تا برنامه
                  با آیکون اختصاصی روی صفحه اصلی اضافه شود.
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-xl bg-[#262b33] py-2.5 text-sm font-bold text-white transition hover:bg-slate-800"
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
