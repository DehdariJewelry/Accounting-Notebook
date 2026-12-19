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
    const timer = window.setTimeout(() => setShouldRender(false), 540);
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
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_36%,#ffffff_0%,#fffaf4_55%,#ffedd5_100%)] px-6 text-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] select-none ${
        visible
          ? 'opacity-100 scale-100 blur-0 pointer-events-auto'
          : 'opacity-0 scale-[1.035] blur-[2px] pointer-events-none'
      }`}
    >
      {/* Layered luxury ambient silk light orbs */}
      <div
        aria-hidden="true"
        className="gl-aura-bloom pointer-events-none absolute top-1/2 left-1/2 h-[28rem] w-[28rem] rounded-full bg-orange-400/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="gl-orb-1 pointer-events-none absolute top-[22%] left-[26%] h-64 w-64 rounded-full bg-amber-300/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="gl-orb-2 pointer-events-none absolute right-[24%] bottom-[22%] h-72 w-72 rounded-full bg-orange-300/18 blur-3xl"
      />

      {/* Fine precision orbital halo rings behind emblem */}
      <div
        aria-hidden="true"
        className="gl-orbit-ring-1 pointer-events-none absolute top-1/2 left-1/2 h-[20.5rem] w-[20.5rem] -translate-x-1/2 -translate-y-[58%] rounded-full border border-orange-400/15 sm:h-[23.5rem] sm:w-[23.5rem]"
      />
      <div
        aria-hidden="true"
        className="gl-orbit-ring-2 pointer-events-none absolute top-1/2 left-1/2 h-[24.5rem] w-[24.5rem] -translate-x-1/2 -translate-y-[58%] rounded-full border border-dashed border-amber-500/15 sm:h-[28rem] sm:w-[28rem]"
      />

      {/* Subtle floating golden dust motes */}
      <span aria-hidden="true" className="gl-mote gl-mote-1" />
      <span aria-hidden="true" className="gl-mote gl-mote-2" />
      <span aria-hidden="true" className="gl-mote gl-mote-3" />
      <span aria-hidden="true" className="gl-mote gl-mote-4" />

      {/* 3D Perspective Stage */}
      <div className="gl-logo-stage relative flex flex-col items-center">
        <div className="gl-logo-3d-wrap relative">
          {/* Soft 3D ground shadow reacting to levitation */}
          <div
            aria-hidden="true"
            className="gl-logo-floor-shadow pointer-events-none absolute -bottom-7 left-1/2 h-8 w-44 -translate-x-1/2 rounded-full bg-orange-900/16 blur-xl sm:w-52"
          />

          {/* Pure Borderless White 3D Emblem Card (zero orange outer border) */}
          <div className="gl-logo-card-3d relative overflow-hidden rounded-[44px] bg-white p-4 shadow-[0_32px_84px_rgba(234,88,12,0.18),0_12px_32px_rgba(15,23,42,0.07)] sm:p-5">
            <svg
              viewBox="0 0 120 120"
              className="gl-svg-3d-depth h-52 w-52 overflow-visible sm:h-60 sm:w-60"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="glOrangeLight" x1="14" y1="8" x2="106" y2="112" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffb84d" />
                  <stop offset="45%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#d94e07" />
                </linearGradient>
                <linearGradient id="glOrangeRich" x1="18" y1="18" x2="102" y2="108" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fb923c" />
                  <stop offset="52%" stopColor="#ea580c" />
                  <stop offset="100%" stopColor="#b43403" />
                </linearGradient>
                <linearGradient id="glOrangeBeam" x1="20" y1="18" x2="96" y2="34" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffd89b" />
                  <stop offset="50%" stopColor="#ff8c24" />
                  <stop offset="100%" stopColor="#ea580c" />
                </linearGradient>
                <linearGradient id="glGemTop" x1="62" y1="60" x2="108" y2="78" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffe0a3" />
                  <stop offset="100%" stopColor="#fb923c" />
                </linearGradient>
                <linearGradient id="glGemBot" x1="66" y1="74" x2="104" y2="112" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f97316" />
                  <stop offset="100%" stopColor="#9a3412" />
                </linearGradient>
                <filter id="glOrangeShadow" x="-12%" y="-12%" width="128%" height="132%">
                  <feDropShadow dx="0" dy="3.2" stdDeviation="2.6" floodColor="#c2410c" floodOpacity="0.22" />
                </filter>
              </defs>

              <g filter="url(#glOrangeShadow)">
                {/* Left balance pan */}
                <g className="gl-anim-pan-l">
                  <path
                    d="M22.5 28L12.5 55M22.5 28L32.5 55"
                    stroke="url(#glOrangeLight)"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M10 55H35C35 63.2 29.6 68 22.5 68C15.4 68 10 63.2 10 55Z"
                    fill="url(#glOrangeRich)"
                  />
                  <path d="M13 57.5H32" stroke="#ffd89b" strokeOpacity="0.65" strokeWidth="1.6" strokeLinecap="round" />
                </g>

                {/* Right balance pan */}
                <g className="gl-anim-pan-r">
                  <path
                    d="M97.5 28L87.5 55M97.5 28L107.5 55"
                    stroke="url(#glOrangeLight)"
                    strokeWidth="3.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M85 55H110C110 63.2 104.6 68 97.5 68C90.4 68 85 63.2 85 55Z"
                    fill="url(#glOrangeRich)"
                  />
                  <path d="M88 57.5H107" stroke="#ffd89b" strokeOpacity="0.65" strokeWidth="1.6" strokeLinecap="round" />
                </g>

                {/* Balance top beam & center pivot */}
                <g className="gl-anim-beam">
                  <path
                    d="M60 12V19M60 31V41"
                    stroke="url(#glOrangeLight)"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                  />
                  <path
                    d="M18.5 25.5H101.5"
                    stroke="url(#glOrangeBeam)"
                    strokeWidth="5.4"
                    strokeLinecap="round"
                  />
                  <circle cx="60" cy="25.5" r="7.2" fill="url(#glOrangeLight)" />
                  <circle cx="60" cy="25.5" r="3" fill="#ffffff" />
                </g>

                {/* Center-left 3D Ledger Book */}
                <g className="gl-anim-book">
                  <path
                    d="M38.5 41.5C33.2 41.5 29 45.7 29 51V94C29 99.3 33.2 103.5 38.5 103.5H77.5V98.5H40C36.8 98.5 34.5 96.3 34.5 93.5C34.5 90.7 36.8 88.5 40 88.5H77.5V41.5H38.5Z"
                    fill="url(#glOrangeRich)"
                  />
                  <path
                    d="M40 41.5V88.5H34.5V51C34.5 45.7 36.8 41.5 40 41.5Z"
                    fill="#7c2d12"
                    opacity="0.22"
                  />
                  <rect x="42" y="45" width="31.5" height="39" rx="3.2" fill="url(#glOrangeLight)" />
                  <rect x="46.5" y="50.5" width="16.5" height="3.8" rx="1.9" fill="#ffffff" />
                  <path d="M37.5 93.5H75.5" stroke="#ffffff" strokeWidth="2.8" strokeLinecap="round" />
                </g>

                {/* Ascending precision chart bars */}
                <rect className="gl-anim-bar-1" x="46.5" y="68" width="5.8" height="15.5" rx="1.8" fill="#ffffff" />
                <rect className="gl-anim-bar-2" x="55.3" y="61" width="5.8" height="22.5" rx="1.8" fill="#ffffff" />
                <rect className="gl-anim-bar-3" x="64.1" y="53.5" width="5.8" height="30" rx="1.8" fill="#ffffff" />

                {/* Faceted Orange 3D Diamond */}
                <g className="gl-anim-diamond">
                  <polygon points="70,65 100,65 112,79 85,110 58,79" fill="#ffffff" />
                  <polygon points="72.5,68.5 97.5,68.5 107.5,79 62.5,79" fill="url(#glGemTop)" />
                  <polygon points="72.5,68.5 85,79 62.5,79" fill="#ffebc2" opacity="0.95" />
                  <polygon points="85,68.5 97.5,68.5 85,79" fill="#fb923c" />
                  <polygon points="62.5,79 107.5,79 85,106.5" fill="url(#glGemBot)" />
                  <polygon points="74,79 96,79 85,106.5" fill="#fb923c" opacity="0.78" />
                  <polygon points="85,79 107.5,79 85,106.5" fill="#9a3412" opacity="0.56" />
                  <circle cx="74.5" cy="73.5" r="1.8" fill="#ffffff" opacity="0.92" />
                  {/* 4-point luxury crystal star sparkle on diamond facet */}
                  <g className="gl-gem-sparkle">
                    <path
                      d="M74.5 66.5L75.7 72.3L81.5 73.5L75.7 74.7L74.5 80.5L73.3 74.7L67.5 73.5L73.3 72.3Z"
                      fill="#ffffff"
                    />
                  </g>
                </g>
              </g>
            </svg>

            {/* Diagonal crystal glass sheen sweep */}
            <div
              aria-hidden="true"
              className="gl-logo-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/90 to-transparent"
            />
          </div>
        </div>

        {/* Brand title, v2 badge, subtitle & luxury progress hairline */}
        <div className="gl-splash-title mt-8 flex items-center justify-center gap-2.5">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[29px] text-balance">
            دفتر حساب طلافروشی
          </h1>
          <span className="gl-badge-shimmer inline-flex items-center rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-orange-600 px-3 py-0.5 text-xs font-extrabold text-white shadow-md shadow-orange-500/30">
            نسخه ۲
          </span>
        </div>
        <p className="gl-splash-sub mt-2.5 text-xs font-medium text-slate-600 sm:text-sm">
          حسابداری دقیق طلا، سکه، نقره، چک و صورتحساب
        </p>

        {/* Sleek luxury hairline progress indicator */}
        <div
          aria-hidden="true"
          className="gl-splash-bar-wrap mt-6 h-[3px] w-40 overflow-hidden rounded-full bg-orange-950/10 sm:w-48"
        >
          <div className="gl-splash-bar-fill h-full rounded-full bg-gradient-to-l from-amber-400 via-orange-500 to-orange-600" />
        </div>
      </div>
    </div>
  );
};
