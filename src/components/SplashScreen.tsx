import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  visible: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible }) => {
  const [shouldRender, setShouldRender] = useState(visible);

  useEffect(() => {
    if (visible) {
      setShouldRender(true);
      return;
    }
    const timer = window.setTimeout(() => setShouldRender(false), 500);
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
      aria-label="در حال بارگذاری دفتر حساب طلافروشی نسخه ۲"
      className={`ls-backdrop fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden px-6 text-center select-none ${
        visible ? 'ls-visible pointer-events-auto' : 'ls-exit pointer-events-none'
      }`}
    >
      {/* Calm warm silk radial aura (pure transform + opacity, zero animated blur) */}
      <div aria-hidden="true" className="ls-aura pointer-events-none" />

      <div className="ls-stage relative flex flex-col items-center">
        {/* Emblem wrapper with precision SVG hairline ring */}
        <div className="ls-emblem-wrap relative flex items-center justify-center">
          <svg
            viewBox="0 0 220 220"
            className="ls-ring-svg pointer-events-none absolute h-[14.5rem] w-[14.5rem] sm:h-[16.25rem] sm:w-[16.25rem]"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="lsRingGrad" x1="20" y1="20" x2="200" y2="200" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.18" />
                <stop offset="50%" stopColor="#f97316" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#fb923c" stopOpacity="0.15" />
              </linearGradient>
            </defs>
            <circle
              cx="110"
              cy="110"
              r="104"
              stroke="rgba(234,88,12,0.08)"
              strokeWidth="1.2"
            />
            <circle
              className="ls-ring-draw"
              cx="110"
              cy="110"
              r="104"
              stroke="url(#lsRingGrad)"
              strokeWidth="1.8"
              strokeLinecap="round"
              pathLength="100"
            />
          </svg>

          {/* Ground contact shadow */}
          <div aria-hidden="true" className="ls-shadow pointer-events-none" />

          {/* Pure borderless white emblem card */}
          <div className="ls-card relative overflow-hidden rounded-[40px] bg-white p-4 shadow-[0_24px_60px_rgba(234,88,12,0.13),0_6px_18px_rgba(15,23,42,0.05)] sm:p-5">
            <svg
              viewBox="0 0 120 120"
              className="h-40 w-40 sm:h-44 sm:w-44"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="lsOrMain" x1="14" y1="8" x2="106" y2="112" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffb84d" />
                  <stop offset="48%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#d94e07" />
                </linearGradient>
                <linearGradient id="lsOrDeep" x1="18" y1="18" x2="102" y2="108" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="55%" stopColor="#ea580c" />
                  <stop offset="100%" stopColor="#b43403" />
                </linearGradient>
                <linearGradient id="lsGemTop" x1="62" y1="60" x2="108" y2="78" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffe4b0" />
                  <stop offset="100%" stopColor="#fb923c" />
                </linearGradient>
                <linearGradient id="lsGemBot" x1="66" y1="74" x2="104" y2="112" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#9a3412" />
                </linearGradient>
              </defs>

              {/* Balance scale group — calm poised settle */}
              <g className="ls-scale">
                <path
                  d="M22.5 28L12.5 55M22.5 28L32.5 55"
                  stroke="url(#lsOrMain)"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M10 55H35C35 63.2 29.6 68 22.5 68C15.4 68 10 63.2 10 55Z"
                  fill="url(#lsOrDeep)"
                />
                <path
                  d="M97.5 28L87.5 55M97.5 28L107.5 55"
                  stroke="url(#lsOrMain)"
                  strokeWidth="3.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M85 55H110C110 63.2 104.6 68 97.5 68C90.4 68 85 63.2 85 55Z"
                  fill="url(#lsOrDeep)"
                />
                <path
                  d="M60 12V19M60 31V41"
                  stroke="url(#lsOrMain)"
                  strokeWidth="4.8"
                  strokeLinecap="round"
                />
                <path
                  d="M18.5 25.5H101.5"
                  stroke="url(#lsOrMain)"
                  strokeWidth="5.4"
                  strokeLinecap="round"
                />
                <circle cx="60" cy="25.5" r="7.2" fill="url(#lsOrMain)" />
                <circle cx="60" cy="25.5" r="3" fill="#ffffff" />
              </g>

              {/* Ledger book */}
              <g className="ls-book">
                <path
                  d="M38.5 41.5C33.2 41.5 29 45.7 29 51V94C29 99.3 33.2 103.5 38.5 103.5H77.5V98.5H40C36.8 98.5 34.5 96.3 34.5 93.5C34.5 90.7 36.8 88.5 40 88.5H77.5V41.5H38.5Z"
                  fill="url(#lsOrDeep)"
                />
                <rect x="42" y="45" width="31.5" height="39" rx="3.2" fill="url(#lsOrMain)" />
                <rect x="46.5" y="50.5" width="16.5" height="3.8" rx="1.9" fill="#ffffff" />
                <path d="M37.5 93.5H75.5" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
              </g>

              {/* Ascending bars */}
              <rect className="ls-bar ls-bar-1" x="46.5" y="68" width="5.8" height="15.5" rx="1.8" fill="#ffffff" />
              <rect className="ls-bar ls-bar-2" x="55.3" y="61" width="5.8" height="22.5" rx="1.8" fill="#ffffff" />
              <rect className="ls-bar ls-bar-3" x="64.1" y="53.5" width="5.8" height="30" rx="1.8" fill="#ffffff" />

              {/* Faceted diamond */}
              <g className="ls-diamond">
                <polygon points="70,65 100,65 112,79 85,110 58,79" fill="#ffffff" />
                <polygon points="72.5,68.5 97.5,68.5 107.5,79 62.5,79" fill="url(#lsGemTop)" />
                <polygon points="72.5,68.5 85,79 62.5,79" fill="#ffebc2" opacity="0.95" />
                <polygon points="85,68.5 97.5,68.5 85,79" fill="#fb923c" />
                <polygon points="62.5,79 107.5,79 85,106.5" fill="url(#lsGemBot)" />
                <polygon points="74,79 96,79 85,106.5" fill="#fb923c" opacity="0.78" />
                <polygon points="85,79 107.5,79 85,106.5" fill="#9a3412" opacity="0.56" />
                <circle cx="74.5" cy="73.5" r="1.8" fill="#ffffff" opacity="0.95" />
              </g>
            </svg>

            {/* Single silky diagonal specular light sweep */}
            <div aria-hidden="true" className="ls-specular pointer-events-none" />
          </div>
        </div>

        {/* Crisp typography */}
        <div className="ls-title mt-8 flex items-center justify-center gap-2.5">
          <h1 className="text-[22px] font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
            دفتر حساب طلافروشی
          </h1>
          <span className="inline-flex items-center rounded-md bg-gradient-to-l from-orange-500 to-amber-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
            نسخه ۲
          </span>
        </div>

        <p className="ls-subtitle mt-2 text-xs font-medium text-slate-500 sm:text-sm">
          حسابداری دقیق طلا، سکه، نقره، چک و صورتحساب
        </p>

        {/* Razor-thin silky progress hairline */}
        <div aria-hidden="true" className="ls-track mt-7">
          <div className="ls-track-fill" />
        </div>
      </div>
    </div>
  );
};
