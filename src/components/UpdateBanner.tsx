import React, { useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, X } from 'lucide-react';
import type { ReleaseNoteEntry } from '../types/releaseNotes';

interface UpdateBannerProps {
  visible: boolean;
  updating: boolean;
  remoteVersion: string | null;
  remoteReleaseNotes: ReleaseNoteEntry | null;
  onUpdate: () => void;
  onDismiss: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  visible,
  updating,
  remoteVersion,
  remoteReleaseNotes,
  onUpdate,
  onDismiss,
}) => {
  const [expanded, setExpanded] = useState(false);

  if (!visible) return null;

  const hasNotes = Boolean(
    remoteReleaseNotes &&
      (remoteReleaseNotes.added.length > 0 ||
        remoteReleaseNotes.changed.length > 0 ||
        remoteReleaseNotes.summary)
  );

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      className="fixed top-[max(0.625rem,env(safe-area-inset-top))] left-1/2 z-50 w-[min(94vw,440px)] -translate-x-1/2 rounded-2xl border border-amber-500/45 bg-[#262b33]/95 text-white shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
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
          {hasNotes && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex items-center gap-0.5 rounded-xl border border-white/15 bg-white/5 px-2 py-1.5 text-[11px] font-semibold text-slate-200 transition hover:bg-white/10"
              aria-expanded={expanded}
            >
              <span>تغییرات</span>
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          )}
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

      {expanded && remoteReleaseNotes && (
        <div className="max-h-56 space-y-2 overflow-y-auto border-t border-white/10 px-3.5 py-2.5 text-[11px] leading-5 text-slate-200">
          {remoteReleaseNotes.summary && (
            <p className="font-semibold text-amber-200">{remoteReleaseNotes.summary}</p>
          )}
          {remoteReleaseNotes.added.length > 0 && (
            <div>
              <div className="font-bold text-emerald-300">چه امکاناتی اضافه شده؟</div>
              <ul className="mt-0.5 space-y-0.5 pr-3 text-slate-200">
                {remoteReleaseNotes.added.map((item, idx) => (
                  <li key={idx} className="list-disc">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {remoteReleaseNotes.changed.length > 0 && (
            <div>
              <div className="font-bold text-amber-300">چه چیزی تغییر کرده؟</div>
              <ul className="mt-0.5 space-y-0.5 pr-3 text-slate-300">
                {remoteReleaseNotes.changed.map((item, idx) => (
                  <li key={idx} className="list-disc">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
