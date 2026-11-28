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
    const timer = window.setTimeout(() => setShouldRender(false), 320);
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
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_42%,#2e3746_0%,#232a34_55%,#191f28_100%)] px-6 text-center transition-all duration-300 ease-out select-none ${
        visible
          ? 'opacity-100 scale-100 pointer-events-auto'
          : 'opacity-0 scale-[1.02] pointer-events-none'
      }`}
    >
      {/* Unified golden aura expanding as logo pieces assemble */}
      <div
        aria-hidden="true"
        className="gl-aura-bloom pointer-events-none absolute top-1/2 left-1/2 h-96 w-96 rounded-full bg-amber-400/15 blur-3xl"
      />

      {/* Single unified multi-part assembling emblem */}
      <div className="relative flex flex-col items-center">
        <div className="gl-logo-lock relative overflow-hidden rounded-[38px] p-[2px] bg-gradient-to-br from-[#fde99e]/80 via-[#e2b44b]/40 to-[#b9821f]/15 shadow-[0_24px_64px_rgba(0,0,0,0.6)]">
          <div className="relative overflow-hidden rounded-[36px] bg-[#212832] p-4 sm:p-5">
            <svg
              viewBox="0 0 120 120"
              className="h-40 w-40 overflow-visible sm:h-48 sm:w-48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="glGoldLight" x1="18" y1="12" x2="102" y2="108" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fde99e" />
                  <stop offset="52%" stopColor="#eab94c" />
                  <stop offset="100%" stopColor="#c58b23" />
                </linearGradient>
                <linearGradient id="glGoldRich" x1="20" y1="20" x2="96" y2="102" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#f8d873" />
                  <stop offset="60%" stopColor="#dfaa3e" />
                  <stop offset="100%" stopColor="#b07718" />
                </linearGradient>
                <linearGradient id="glGemTop" x1="66" y1="62" x2="100" y2="78" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fff0b2" />
                  <stop offset="100%" stopColor="#f0bd4d" />
                </linearGradient>
                <linearGradient id="glGemBot" x1="68" y1="74" x2="96" y2="104" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#e5ad3b" />
                  <stop offset="100%" stopColor="#9e6612" />
                </linearGradient>
              </defs>

              {/* Outer inner-glow ring */}
              <g className="gl-anim-frame">
                <rect
                  x="4"
                  y="4"
                  width="112"
                  height="112"
                  rx="24"
                  fill="#232a34"
                  stroke="url(#glGoldLight)"
                  strokeOpacity="0.28"
                  strokeWidth="1.5"
                />
              </g>

              {/* Left balance pan */}
              <g className="gl-anim-pan-l">
                <path
                  d="M27.5 32.5L19.5 55.5M27.5 32.5L35.5 55.5"
                  stroke="url(#glGoldLight)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M17.5 55.5H37.5C37.5 62.2 33 66.2 27.5 66.2C22 66.2 17.5 62.2 17.5 55.5Z"
                  fill="url(#glGoldRich)"
                />
              </g>

              {/* Right balance pan */}
              <g className="gl-anim-pan-r">
                <path
                  d="M92.5 32.5L84.5 55.5M92.5 32.5L100.5 55.5"
                  stroke="url(#glGoldLight)"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M82.5 55.5H102.5C102.5 62.2 98 66.2 92.5 66.2C87 66.2 82.5 62.2 82.5 55.5Z"
                  fill="url(#glGoldRich)"
                />
              </g>

              {/* Balance top beam & center pivot */}
              <g className="gl-anim-beam">
                <path
                  d="M60 19V24M60 33V41"
                  stroke="url(#glGoldLight)"
                  strokeWidth="4.2"
                  strokeLinecap="round"
                />
                <path
                  d="M24.5 30.5H95.5"
                  stroke="url(#glGoldLight)"
                  strokeWidth="4.6"
                  strokeLinecap="round"
                />
                <circle cx="60" cy="30.5" r="6" fill="url(#glGoldLight)" />
                <circle cx="60" cy="30.5" r="2.5" fill="#232a34" />
              </g>

              {/* Center-left Ledger Book body & folded spine */}
              <g className="gl-anim-book">
                <path
                  d="M41.5 44C36.8 44 33 47.8 33 52.5V88.5C33 93.2 36.8 97 41.5 97H74.5V93H42.5C39.8 93 37.8 91 37.8 88.5C37.8 86 39.8 84 42.5 84H74.5V44H41.5Z"
                  fill="url(#glGoldRich)"
                />
                <path
                  d="M42.5 44V84H37.8V52.5C37.8 47.8 39.8 44 42.5 44Z"
                  fill="#232a34"
                  opacity="0.32"
                />
                <rect x="44" y="47" width="27" height="33" rx="2.5" fill="url(#glGoldLight)" />
                <rect x="47.5" y="51.5" width="14" height="3.2" rx="1.6" fill="#232a34" />
                <path d="M40.5 88.5H73" stroke="#232a34" strokeWidth="2.4" strokeLinecap="round" />
              </g>

              {/* Ascending ledger chart bars */}
              <rect
                className="gl-anim-bar-1"
                x="47.5"
                y="67"
                width="4.8"
                height="13"
                rx="1.2"
                fill="#232a34"
              />
              <rect
                className="gl-anim-bar-2"
                x="55"
                y="61"
                width="4.8"
                height="19"
                rx="1.2"
                fill="#232a34"
              />
              <rect
                className="gl-anim-bar-3"
                x="62.5"
                y="54.5"
                width="4.8"
                height="25.5"
                rx="1.2"
                fill="#232a34"
              />

              {/* Faceted Gold Diamond overlapping bottom-right */}
              <g className="gl-anim-diamond">
                <polygon
                  points="69,66 95,66 105,78 82,104 59,78"
                  fill="#232a34"
                />
                <polygon points="71,69 93,69 101,78 63,78" fill="url(#glGemTop)" />
                <polygon points="71,69 82,78 63,78" fill="#ffe794" opacity="0.85" />
                <polygon points="82,69 93,69 82,78" fill="#f7c85c" />
                <polygon points="63,78 101,78 82,101" fill="url(#glGemBot)" />
                <polygon points="73,78 91,78 82,101" fill="#f0ba47" opacity="0.72" />
                <polygon points="82,78 101,78 82,101" fill="#b47514" opacity="0.55" />
              </g>
            </svg>

            {/* Diagonal gold sheen sweep right as parts lock */}
            <div
              aria-hidden="true"
              className="gl-logo-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-[#fff6cc]/40 to-transparent"
            />
          </div>
        </div>

        {/* Brand title & subtitle */}
        <h1 className="gl-splash-title mt-7 text-2xl font-bold tracking-tight text-[#f4f6fa] sm:text-[28px] text-balance">
          دفتر حساب طلافروشی
        </h1>
        <p className="gl-splash-sub mt-2.5 text-xs font-medium text-slate-300/80 sm:text-sm">
          حسابداری دقیق طلا، سکه، چک و صورتحساب
        </p>
      </div>
    </div>
  );
};
