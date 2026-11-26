import React from 'react';
import { RefreshCw, X } from 'lucide-react';

interface UpdateBannerProps {
  visible: boolean;
  updating: boolean;
  remoteVersion: string | null;
  onUpdate: () => void;
  onDismiss: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  visible,
  updating,
  remoteVersion,
  onUpdate,
  onDismiss,
}) => {
  if (!visible) return null;

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className="fixed top-[max(0.625rem,env(safe-area-inset-top))] left-1/2 z-50 flex w-[min(94vw,430px)] -translate-x-1/2 items-center justify-between gap-2.5 rounded-2xl border border-amber-500/45 bg-[#262b33]/95 px-3.5 py-2.5 text-white shadow-2xl backdrop-blur-md"
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
          <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
        </span>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-white">
            نسخه جدید برنامه آماده است
          </p>
          <p className="truncate text-[11px] text-slate-300">
            {remoteVersion ? (
              <>
                نسخه <span dir="ltr" className="font-semibold text-amber-300">{remoteVersion}</span> · بدون تغییر در اطلاعات
              </>
            ) : (
              'برای دریافت آخرین امکانات به‌روزرسانی کنید'
            )}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={onUpdate}
          disabled={updating}
          className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#1b212a] transition hover:bg-amber-400 active:scale-95 disabled:opacity-70"
        >
          {updating ? 'در حال نصب…' : 'به‌روزرسانی'}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          disabled={updating}
          aria-label="بستن اعلان به‌روزرسانی"
          className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
