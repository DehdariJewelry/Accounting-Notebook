import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  visible: boolean;
}

const ICON_SRC = `${import.meta.env.BASE_URL}pwa-512x512.png`;

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible }) => {
  const [shouldRender, setShouldRender] = useState(visible);

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      return;
    }
    const timer = window.setTimeout(() => setShouldRender(false), 460);
    return () => window.clearTimeout(timer);
  }, [visible]);

  if (!shouldRender) {
    return null;
  }

  return (
    <div
      dir="rtl"
      role="status"
      aria-live="polite"
      aria-label="در حال بارگذاری دفتر حساب طلافروشی"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#2e3746_0%,#232a34_55%,#191f28_100%)] px-6 text-center transition-all duration-500 ease-out select-none ${
        visible
          ? 'opacity-100 scale-100 pointer-events-auto'
          : 'opacity-0 scale-[1.02] pointer-events-none'
      }`}
    >
      {/* Subtle warm gold ambient aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-80 w-80 -translate-x-1/2 -translate-y-[58%] rounded-full bg-amber-400/10 blur-3xl"
      />

      {/* High-resolution emblem */}
      <div className="relative flex flex-col items-center">
        <div className="relative rounded-[28px] p-[2px] bg-gradient-to-br from-[#fbe187]/75 via-[#e2b44b]/35 to-[#b9821f]/15 shadow-[0_18px_50px_rgba(0,0,0,0.55)]">
          <div className="overflow-hidden rounded-[26px] bg-[#232a34]">
            <img
              src={ICON_SRC}
              alt="دفتر حساب طلافروشی"
              width={512}
              height={512}
              decoding="sync"
              className="h-24 w-24 object-cover sm:h-28 sm:w-28"
            />
          </div>
        </div>

        {/* Brand title & subtitle */}
        <h1 className="mt-6 text-xl font-bold tracking-tight text-[#f3f5f9] sm:text-2xl">
          دفتر حساب طلافروشی
        </h1>
        <p className="mt-2 text-xs font-medium text-slate-300/80 sm:text-sm">
          حسابداری دقیق طلا، سکه، چک و صورتحساب
        </p>

        {/* Smooth gold shimmer indicator */}
        <div
          aria-hidden="true"
          className="mt-7 h-1 w-36 overflow-hidden rounded-full bg-white/10"
        >
          <div className="gl-splash-bar h-full w-1/2 rounded-full bg-gradient-to-r from-[#b9821f] via-[#fbe187] to-[#e2b44b]" />
        </div>
      </div>
    </div>
  );
};
