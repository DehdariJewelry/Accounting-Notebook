import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, Wrench, X } from 'lucide-react';
import type { ReleaseNoteEntry } from '../types/releaseNotes';

interface WhatsNewModalProps {
  open: boolean;
  isPostUpdate: boolean;
  previousVersion: string | null;
  currentNote: ReleaseNoteEntry | null;
  history: ReleaseNoteEntry[];
  onClose: () => void;
}

export const WhatsNewModal: React.FC<WhatsNewModalProps> = ({
  open,
  isPostUpdate,
  previousVersion,
  currentNote,
  history,
  onClose,
}) => {
  const [showOlder, setShowOlder] = useState(false);

  useEffect(() => {
    if (!open) {
      setShowOlder(false);
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !currentNote) return null;

  const olderEntries = history.filter((item) => item.version !== currentNote.version);

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whats-new-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-amber-500/35 bg-[#20252d] text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#262b33] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                dir="ltr"
                className="rounded-lg bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300"
              >
                {currentNote.version}
              </span>
              {previousVersion && (
                <span className="text-[11px] text-slate-400">
                  ارتقا از <span dir="ltr">{previousVersion}</span>
                </span>
              )}
              {currentNote.date && (
                <span className="text-[11px] text-slate-400">· {currentNote.date}</span>
              )}
            </div>
            <h2 id="whats-new-title" className="mt-1.5 text-base font-bold text-white">
              {isPostUpdate
                ? 'برنامه به نسخه جدید به‌روزرسانی شد'
                : 'تغییرات و امکانات نسخه جدید'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-300">
              {currentNote.summary || 'تمامی حساب‌ها و اطلاعات شما بدون تغییر حفظ شده‌اند.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن پنجره تغییرات"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white active:scale-[0.95]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {currentNote.added.length > 0 && (
            <section className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
              <h3 className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Sparkles className="h-4 w-4 shrink-0" />
                چه امکاناتی اضافه شده؟
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-6 text-slate-200">
                {currentNote.added.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {currentNote.changed.length > 0 && (
            <section className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-3.5">
              <h3 className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Wrench className="h-4 w-4 shrink-0" />
                چه چیزی تغییر کرده؟
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-6 text-slate-200">
                {currentNote.changed.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {olderEntries.length > 0 && (
            <div className="border-t border-white/10 pt-3">
              <button
                type="button"
                aria-expanded={showOlder}
                onClick={() => setShowOlder((v) => !v)}
                className="flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/10 hover:text-white"
              >
                <span>تغییرات نسخه‌های قبلی</span>
                {showOlder ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
              {showOlder && (
                <div className="mt-2.5 space-y-2.5">
                  {olderEntries.map((entry) => (
                    <div
                      key={entry.version}
                      className="rounded-xl border border-white/10 bg-white/4 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 font-bold text-slate-200">
                        <span dir="ltr" className="text-amber-300">
                          {entry.version}
                        </span>
                        {entry.date && (
                          <span className="text-[11px] font-normal text-slate-400">
                            {entry.date}
                          </span>
                        )}
                      </div>
                      {entry.summary && (
                        <p className="mt-1 font-medium text-slate-300">{entry.summary}</p>
                      )}
                      {entry.added.length > 0 && (
                        <ul className="mt-1.5 space-y-1 text-[11px] leading-5 text-slate-300">
                          {entry.added.map((line, i) => (
                            <li key={i}>+ {line}</li>
                          ))}
                        </ul>
                      )}
                      {entry.changed.length > 0 && (
                        <ul className="mt-1 space-y-1 text-[11px] leading-5 text-slate-400">
                          {entry.changed.map((line, i) => (
                            <li key={i}>• {line}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-white/10 bg-[#262b33] px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="w-full cursor-pointer rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-[#1b212a] transition hover:bg-amber-400 active:scale-[0.99]"
          >
            متوجه شدم
          </button>
        </div>
      </div>
    </div>
  );
};
