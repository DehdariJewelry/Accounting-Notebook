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
      aria-label="در حال بارگذاری دفتر حساب طلافروشی نسخه ۲"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_38%,#ffffff_0%,#fff7ed_58%,#ffedd5_100%)] px-6 text-center transition-all duration-300 ease-out select-none ${
        visible
          ? 'opacity-100 scale-100 pointer-events-auto'
          : 'opacity-0 scale-[1.02] pointer-events-none'
      }`}
    >
      {/* Warm orange ambient aura expanding behind the 3D white emblem */}
      <div
        aria-hidden="true"
        className="gl-aura-bloom pointer-events-none absolute top-1/2 left-1/2 h-96 w-96 rounded-full bg-[#fb8c00]/20 blur-3xl"
      />

      {/* 3D Perspective Stage */}
      <div className="gl-logo-stage relative flex flex-col items-center">
        <div className="gl-logo-3d-wrap relative">
          {/* Soft 3D ground shadow reacting to levitation */}
          <div
            aria-hidden="true"
            className="gl-logo-floor-shadow pointer-events-none absolute -bottom-5 left-1/2 h-7 w-36 -translate-x-1/2 rounded-full bg-[#92400e]/20 blur-xl sm:w-44"
          />

          {/* Borderless Glossy White 3D Card */}
          <div className="gl-logo-card-3d relative overflow-hidden rounded-[36px] bg-gradient-to-br from-white via-[#fffdfa] to-[#fff4e8] p-4 sm:p-5 shadow-[0_24px_60px_rgba(15,23,42,0.11),0_10px_28px_rgba(251,140,0,0.14)]">
            {/* Top-left subtle glass specular highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-12 -left-12 h-32 w-32 rounded-full bg-white/95 blur-xl"
            />

            <svg
              viewBox="0 0 120 120"
              className="gl-svg-3d-depth h-40 w-40 overflow-visible sm:h-48 sm:w-48"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="glGoldBeam" x1="22" y1="14" x2="98" y2="42" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffc266" />
                  <stop offset="48%" stopColor="#fb8c00" />
                  <stop offset="100%" stopColor="#e67300" />
                </linearGradient>
                <linearGradient id="glPanMetal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffa726" />
                  <stop offset="100%" stopColor="#e67300" />
                </linearGradient>
                <linearGradient id="glPanBowl" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#ffa726" />
                  <stop offset="55%" stopColor="#e67300" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
                <linearGradient id="glBookSpine" x1="36" y1="44" x2="72" y2="97" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#e67300" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
                <linearGradient id="glBookCover" x1="45" y1="46" x2="74" y2="83" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffb74d" />
                  <stop offset="50%" stopColor="#fb8c00" />
                  <stop offset="100%" stopColor="#d97706" />
                </linearGradient>
                <linearGradient id="glBookPages" x1="42" y1="86" x2="74" y2="92" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" />
                  <stop offset="100%" stopColor="#ffedd5" />
                </linearGradient>
                <linearGradient id="glGemCrown" x1="72" y1="67" x2="94" y2="78" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffd580" />
                  <stop offset="100%" stopColor="#ffa726" />
                </linearGradient>
                <linearGradient id="glGemPavL" x1="66" y1="77" x2="84" y2="103" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffa726" />
                  <stop offset="100%" stopColor="#e67300" />
                </linearGradient>
                <linearGradient id="glGemPavC" x1="84" y1="77" x2="84" y2="104" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#fb8c00" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <linearGradient id="glGemPavR" x1="90" y1="77" x2="98" y2="103" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#b45309" />
                  <stop offset="100%" stopColor="#78350f" />
                </linearGradient>
                <filter id="glOrangeShadow" x="-12%" y="-12%" width="128%" height="132%">
                  <feDropShadow dx="0" dy="3" stdDeviation="2.2" floodColor="#92400e" floodOpacity="0.2" />
                </filter>
              </defs>

              <g filter="url(#glOrangeShadow)">
                {/* Left balance pan */}
                <g className="gl-anim-pan-l">
                  <path
                    d="M24.5 31.2L15.8 53.6M24.5 31.2L33.2 53.6"
                    stroke="url(#glPanMetal)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="24.5" cy="31.5" r="1.5" fill="#ffc266" />
                  <rect x="12.5" y="53" width="24" height="3.2" rx="1.6" fill="url(#glPanMetal)" />
                  <path
                    d="M13.5 56.2H35.5C35.2 63.2 30.5 67.2 24.5 67.2C18.5 67.2 13.8 63.2 13.5 56.2Z"
                    fill="url(#glPanBowl)"
                  />
                  <path
                    d="M16.5 58.3C17.2 61.6 19.5 63.8 22.3 64.5"
                    stroke="#ffd580"
                    strokeOpacity="0.52"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </g>

                {/* Right balance pan */}
                <g className="gl-anim-pan-r">
                  <path
                    d="M95.5 31.2L86.8 53.6M95.5 31.2L104.2 53.6"
                    stroke="url(#glPanMetal)"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle cx="95.5" cy="31.5" r="1.5" fill="#ffc266" />
                  <rect x="83.5" y="53" width="24" height="3.2" rx="1.6" fill="url(#glPanMetal)" />
                  <path
                    d="M84.5 56.2H106.5C106.2 63.2 101.5 67.2 95.5 67.2C89.5 67.2 84.8 63.2 84.5 56.2Z"
                    fill="url(#glPanBowl)"
                  />
                  <path
                    d="M87.5 58.3C88.2 61.6 90.5 63.8 93.3 64.5"
                    stroke="#ffd580"
                    strokeOpacity="0.52"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                  />
                </g>

                {/* Balance top beam, crown finial & precision needle */}
                <g className="gl-anim-beam">
                  <circle cx="60" cy="17.6" r="4" stroke="url(#glGoldBeam)" strokeWidth="2.4" />
                  <path d="M60 21.5V26" stroke="url(#glGoldBeam)" strokeWidth="3.2" strokeLinecap="round" />
                  <path
                    d="M24.5 27.5Q42 25.5 54.5 27.2H65.5Q78 25.5 95.5 27.5Q98 27.8 98 29.5Q98 31.2 95.5 31.4Q78 30.2 65.5 31.6H54.5Q42 30.2 24.5 31.4Q22 31.2 22 29.5Q22 27.8 24.5 27.5Z"
                    fill="url(#glGoldBeam)"
                  />
                  <path
                    d="M27 28.4Q42 26.8 54 28.1M66 28.1Q78 26.8 93 28.4"
                    stroke="#fff2d6"
                    strokeOpacity="0.72"
                    strokeWidth="1"
                    strokeLinecap="round"
                  />
                  <circle cx="60" cy="29.4" r="5.4" fill="url(#glGoldBeam)" />
                  <circle cx="60" cy="29.4" r="3.6" fill="#ffa726" />
                  <circle cx="60" cy="29.4" r="1.8" fill="#ffffff" />
                  <path d="M58.3 34.4H61.7L60 41.2Z" fill="url(#glGoldBeam)" />
                  <circle cx="24.5" cy="29.5" r="2.1" fill="#ffffff" stroke="#e67300" strokeWidth="1.1" />
                  <circle cx="95.5" cy="29.5" r="2.1" fill="#ffffff" stroke="#e67300" strokeWidth="1.1" />
                </g>

                {/* Center-left Ledger Book body & folded spine */}
                <g className="gl-anim-book">
                  <path
                    d="M45 44C39.8 44 37.5 47.2 37.5 52V89.5C37.5 94 40.5 97 45 97H75.5V93H45.8C42.8 93 41.2 91.4 41.2 89C41.2 86.6 42.8 85 45.8 85H75.5V44H45Z"
                    fill="url(#glBookSpine)"
                  />
                  <path
                    d="M45.5 85.4H74V92.6H45.5C42.8 92.6 41.5 91.1 41.5 89C41.5 86.9 42.8 85.4 45.5 85.4Z"
                    fill="url(#glBookPages)"
                  />
                  <path
                    d="M44.5 89H72.5"
                    stroke="#fdba74"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                    opacity="0.85"
                  />
                  <rect x="45.5" y="46" width="28" height="36.5" rx="3" fill="url(#glBookCover)" />
                  <rect
                    x="46.2"
                    y="46.7"
                    width="26.6"
                    height="35.1"
                    rx="2.4"
                    stroke="#ffd8a8"
                    strokeOpacity="0.38"
                    strokeWidth="1"
                  />
                  <rect x="49.5" y="51" width="14" height="3.2" rx="1.6" fill="#ffffff" />
                </g>

                {/* Ascending ledger chart bars */}
                <rect
                  className="gl-anim-bar-1"
                  x="49.5"
                  y="68.5"
                  width="4.6"
                  height="10.5"
                  rx="1.6"
                  fill="#ffffff"
                />
                <rect
                  className="gl-anim-bar-2"
                  x="56.8"
                  y="62.5"
                  width="4.6"
                  height="16.5"
                  rx="1.6"
                  fill="#ffffff"
                />
                <rect
                  className="gl-anim-bar-3"
                  x="64.1"
                  y="55.5"
                  width="4.6"
                  height="23.5"
                  rx="1.6"
                  fill="#ffffff"
                />

                {/* Brilliant-Cut Faceted 3D Diamond overlapping bottom-right */}
                <g className="gl-anim-diamond">
                  <polygon
                    points="73.5,67 95.5,67 105,77.5 84.5,103.5 64,77.5"
                    fill="#ffffff"
                    stroke="#ffffff"
                    strokeWidth="4.2"
                    strokeLinejoin="round"
                  />
                  <polygon points="73.5,67 79,77.5 64,77.5" fill="#ffe4b5" />
                  <polygon points="73.5,67 95.5,67 90,77.5 79,77.5" fill="url(#glGemCrown)" />
                  <polygon points="77.5,69.5 91.5,69.5 88.5,75.5 80.5,75.5" fill="#fff5e0" opacity="0.48" />
                  <polygon points="95.5,67 105,77.5 90,77.5" fill="#fb8c00" />
                  <polygon points="64,77.5 79,77.5 84.5,103.5" fill="url(#glGemPavL)" />
                  <polygon points="79,77.5 90,77.5 84.5,103.5" fill="url(#glGemPavC)" />
                  <polygon points="90,77.5 105,77.5 84.5,103.5" fill="url(#glGemPavR)" />
                  <path
                    d="M64 77.5H105M79 77.5L84.5 103.5L90 77.5M73.5 67L79 77.5M95.5 67L90 77.5"
                    stroke="#fff7ed"
                    strokeOpacity="0.38"
                    strokeWidth="0.7"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            </svg>

            {/* Diagonal glass sheen sweep right as 3D logo locks in */}
            <div
              aria-hidden="true"
              className="gl-logo-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/85 to-transparent"
            />
          </div>
        </div>

        {/* Brand title, v2.0 badge & subtitle */}
        <div className="gl-splash-title mt-8 flex items-center justify-center gap-2.5">
          <h1 className="text-2xl font-extrabold text-slate-900 sm:text-[28px] text-balance">
            دفتر حساب طلافروشی
          </h1>
          <span className="inline-flex items-center rounded-lg bg-gradient-to-r from-[#fb8c00] to-[#f57c00] px-2.5 py-0.5 text-xs font-bold text-[#141920] shadow-sm shadow-amber-900/15">
            نسخه ۲
          </span>
        </div>
        <p className="gl-splash-sub mt-2.5 text-xs font-medium text-slate-600 sm:text-sm">
          حسابداری دقیق طلا، سکه، نقره، چک و صورتحساب
        </p>
      </div>
    </div>
  );
};
