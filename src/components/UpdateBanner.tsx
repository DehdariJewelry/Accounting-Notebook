import React, { useEffect, useState } from 'react';
import { AlertTriangle, Download, RefreshCw, Sparkles, Wrench, X } from 'lucide-react';
import type { ReleaseNoteEntry } from '../types/releaseNotes';

interface UpdateBannerProps {
  visible: boolean;
  updating: boolean;
  hasUnsavedChanges?: boolean;
  updateError?: string | null;
  currentVersion: string;
  remoteVersion: string | null;
  remoteReleaseNotes: ReleaseNoteEntry | null;
  onUpdate: () => void;
  onDismiss: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  visible,
  updating,
  hasUnsavedChanges = false,
  updateError = null,
  currentVersion,
  remoteVersion,
  remoteReleaseNotes,
  onUpdate,
  onDismiss,
}) => {
  const [confirmDirtyDiscard, setConfirmDirtyDiscard] = useState(false);

  useEffect(() => {
    if (!visible || !hasUnsavedChanges) {
      setConfirmDirtyDiscard(false);
    }
  }, [visible, hasUnsavedChanges]);

  if (!visible) return null;

  const addedList = remoteReleaseNotes?.added ?? [];
  const changedList = remoteReleaseNotes?.changed ?? [];
  const summaryText = remoteReleaseNotes?.summary;
  const releaseDate = remoteReleaseNotes?.date;

  const handleConfirmClick = () => {
    if (updating) return;
    if (hasUnsavedChanges && !confirmDirtyDiscard) {
      setConfirmDirtyDiscard(true);
      return;
    }
    onUpdate();
  };

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-prompt-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-amber-500/45 bg-[#20252d] text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#262b33] px-5 py-4">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
              <RefreshCw className={`h-4.5 w-4.5 ${updating ? 'animate-spin' : ''}`} />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {remoteVersion && (
                  <span
                    dir="ltr"
                    className="rounded-lg bg-amber-500/20 px-2 py-0.5 text-xs font-bold text-amber-300"
                  >
                    {remoteVersion}
                  </span>
                )}
                {currentVersion && remoteVersion && (
                  <span className="text-[11px] text-slate-400">
                    از <span dir="ltr">{currentVersion}</span> به{' '}
                    <span dir="ltr">{remoteVersion}</span>
                  </span>
                )}
                {releaseDate && (
                  <span className="text-[11px] text-slate-400">· {releaseDate}</span>
                )}
              </div>
              <h2 id="update-prompt-title" className="mt-1.5 text-base font-bold text-white">
                نسخه جدید برنامه آماده است
              </h2>
              <p className="mt-0.5 text-xs leading-5 text-slate-300">
                {summaryText || 'امکانات و بهبودهای جدید آماده نصب است. لطفاً پیش از به‌روزرسانی تغییرات را بررسی و تأیید کنید.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            disabled={updating}
            aria-label="بستن پیام نسخه جدید"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-3.5 overflow-y-auto px-5 py-4">
          {addedList.length > 0 && (
            <section className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
              <h3 className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                <Sparkles className="h-4 w-4 shrink-0" />
                چه امکاناتی اضافه شده؟
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-6 text-slate-200">
                {addedList.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {changedList.length > 0 && (
            <section className="rounded-xl border border-amber-500/25 bg-amber-500/8 p-3.5">
              <h3 className="flex items-center gap-2 text-xs font-bold text-amber-300">
                <Wrench className="h-4 w-4 shrink-0" />
                چه چیزی تغییر کرده؟
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs leading-6 text-slate-200">
                {changedList.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {addedList.length === 0 && changedList.length === 0 && (
            <div className="rounded-xl border border-white/10 bg-white/4 p-3.5 text-xs leading-6 text-slate-300">
              بهبود پایداری، دقت عملکرد و رفع اشکالات جزئی در این نسخه انجام شده است.
            </div>
          )}

          {hasUnsavedChanges && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/12 p-3 text-xs leading-6 text-rose-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>
                {confirmDirtyDiscard
                  ? 'در صورت ادامه، فرم ثبت‌نشده فعلی بسته و مقادیر تایپ‌شده آن پاک می‌شوند. برای نصب روی دکمه زیر بزنید یا «بعداً» را انتخاب کنید.'
                  : 'فرم یا ویرایش ثبت‌نشده‌ای در صفحه باز است؛ بهتر است ابتدا آن را ثبت کنید یا «بعداً» را بزنید تا مقادیر فرم پاک نشوند.'}
              </span>
            </div>
          )}

          {updateError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/45 bg-red-500/15 p-3 text-xs leading-6 text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{updateError}</span>
            </div>
          )}

          <p className="text-[11px] leading-5 text-slate-400">
            تمامی حساب‌ها و اطلاعات ذخیره شده شما بدون تغییر حفظ می‌شوند و پس از نصب، خلاصه تغییرات نمایش داده می‌شود.
          </p>
        </div>

        <div className="flex items-center gap-2.5 border-t border-white/10 bg-[#262b33] px-5 py-3.5">
          <button
            type="button"
            onClick={handleConfirmClick}
            disabled={updating}
            aria-busy={updating}
            className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-[#1b212a] transition hover:bg-amber-400 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70 disabled:hover:bg-amber-500 disabled:active:scale-100"
          >
            {updating ? (
              <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {updating
                ? 'در حال بررسی و نصب…'
                : confirmDirtyDiscard
                  ? 'تأیید نهایی و به‌روزرسانی'
                  : 'تأیید و به‌روزرسانی'}
            </span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            disabled={updating}
            className="shrink-0 cursor-pointer rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:bg-white/10 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-white/5 disabled:active:scale-100"
          >
            بعداً
          </button>
        </div>
      </div>
    </div>
  );
};
