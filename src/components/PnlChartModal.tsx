import React, { useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, CalendarDays, CalendarRange, TrendingUp, X } from 'lucide-react';

export interface PnlBucket {
  key: string;
  label: string;
  pnlIrr: number;
  cumPnlIrr: number;
  trades: number;
  buyIrr: number;
  sellIrr: number;
}

export interface ChartSyncPayload {
  shopId: string;
  shopName: string;
  cur: 'irt' | 'irr';
  theme: 'dark' | 'light';
  themeVariant?: string;
  corner?: 'circle' | 'round' | 'rect';
  txCount: number;
  totalRealizedIrr: number;
  daily: PnlBucket[];
  monthly: PnlBucket[];
}

interface ChartPoint {
  key: string;
  label: string;
  pnl: number;
  cumPnl: number;
  trades: number;
  buy: number;
  sell: number;
}

interface PnlChartModalProps {
  open: boolean;
  onClose: () => void;
  data: ChartSyncPayload | null;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

function formatMoney(value: number, unitLabel: string, signed = false): string {
  const abs = Math.round(Math.abs(value));
  const formatted = toPersianDigits(abs.toLocaleString('en-US'));
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
  return `${sign}${formatted} ${unitLabel}`;
}

function formatCompactAxis(value: number): string {
  if (value === 0) return '۰';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    const num = (abs / 1_000_000_000).toFixed(abs >= 10_000_000_000 ? 0 : 1).replace(/\.0$/, '');
    return `${sign}${toPersianDigits(num)} م‌د`;
  }
  if (abs >= 1_000_000) {
    const num = (abs / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace(/\.0$/, '');
    return `${sign}${toPersianDigits(num)} م`;
  }
  if (abs >= 1_000) {
    const num = Math.round(abs / 1_000);
    return `${sign}${toPersianDigits(num)} ه`;
  }
  return `${sign}${toPersianDigits(Math.round(abs))}`;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  unitLabel: string;
  isDark: boolean;
}

function PnlTooltip({ active, payload, unitLabel, isDark }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const isProfit = pt.pnl >= 0;
  const isCumProfit = pt.cumPnl >= 0;

  return (
    <div
      dir="rtl"
      className={`min-w-[210px] rounded-lg border px-3.5 py-2.5 text-xs shadow-lg ${
        isDark
          ? 'border-[#334155] bg-[#0f172a] text-[#e6edf7]'
          : 'border-[#cbd5e1] bg-white text-[#152033]'
      }`}
    >
      <div
        className={`mb-2 border-b pb-1.5 font-bold ${
          isDark ? 'border-[#253247] text-[#f8fafc]' : 'border-[#e2e8f0] text-[#0f172a]'
        }`}
      >
        {pt.label}
      </div>
      <div className="space-y-1.5 tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>
            {isProfit ? 'سود دوره:' : 'زیان دوره:'}
          </span>
          <span
            className={`font-bold ${
              isProfit
                ? isDark
                  ? 'text-[#4ade80]'
                  : 'text-[#15803d]'
                : isDark
                  ? 'text-[#f87171]'
                  : 'text-[#b91c1c]'
            }`}
          >
            {formatMoney(pt.pnl, unitLabel, true)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>روند تجمعی:</span>
          <span
            className={`font-semibold ${
              isCumProfit
                ? isDark
                  ? 'text-[#fbbf24]'
                  : 'text-[#b45309]'
                : isDark
                  ? 'text-[#f87171]'
                  : 'text-[#b91c1c]'
            }`}
          >
            {formatMoney(pt.cumPnl, unitLabel, true)}
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>تعداد معامله:</span>
          <span className="font-semibold">{toPersianDigits(pt.trades)} مورد</span>
        </div>

        {pt.buy > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>جمع خرید:</span>
            <span>{formatMoney(pt.buy, unitLabel)}</span>
          </div>
        )}

        {pt.sell > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>جمع فروش:</span>
            <span>{formatMoney(pt.sell, unitLabel)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function PnlChartModal({ open, onClose, data }: PnlChartModalProps) {
  const [granularity, setGranularity] = useState<'day' | 'month'>('day');
  const [showCumulative, setShowCumulative] = useState<boolean>(true);

  const isDark = data?.theme === 'dark';
  const isRetro = data?.themeVariant === 'retro';
  const isGlass = data?.themeVariant === 'glass';
  const corner = data?.corner || 'round';
  const rModal = corner === 'rect' ? 'rounded-none' : corner === 'circle' ? 'rounded-t-[28px] sm:rounded-[28px]' : 'rounded-t-2xl sm:rounded-xl';
  const rCard = corner === 'rect' ? 'rounded-none' : corner === 'circle' ? 'rounded-[24px]' : 'rounded-xl';
  const rCtrl = corner === 'rect' ? 'rounded-none' : corner === 'circle' ? 'rounded-full' : 'rounded-lg';
  const div = data?.cur === 'irt' ? 10 : 1;
  const unitLabel = data?.cur === 'irt' ? 'تومان' : 'ریال';

  const series: ChartPoint[] = useMemo(() => {
    if (!data) return [];
    const raw = granularity === 'month' ? data.monthly : data.daily;
    return raw.map((b) => ({
      key: b.key,
      label: b.label,
      pnl: Math.round(b.pnlIrr / div),
      cumPnl: Math.round(b.cumPnlIrr / div),
      trades: b.trades,
      buy: Math.round(b.buyIrr / div),
      sell: Math.round(b.sellIrr / div),
    }));
  }, [data, granularity, div]);

  const stats = useMemo(() => {
    const totalPnl = Math.round((data?.totalRealizedIrr ?? 0) / div);
    const totalTrades = series.reduce((acc, item) => acc + item.trades, 0);
    let best: ChartPoint | null = null;
    let worst: ChartPoint | null = null;
    for (const pt of series) {
      if (!best || pt.pnl > best.pnl) best = pt;
      if (!worst || pt.pnl < worst.pnl) worst = pt;
    }
    return { totalPnl, totalTrades, best, worst };
  }, [data?.totalRealizedIrr, div, series]);

  if (!open || !data) return null;

  const profitColor = isDark ? '#22c55e' : isRetro ? '#166534' : '#16a34a';
  const lossColor = isDark ? '#ef4444' : isRetro ? '#a62121' : '#dc2626';
  const cumColor = isDark ? '#f59e0b' : isRetro ? '#8f3d14' : '#d97706';
  const gridStroke = isGlass ? 'rgba(255,255,255,0.12)' : isDark ? '#253247' : isRetro ? '#d3be94' : '#e2e8f0';
  const axisTickColor = isGlass ? '#b6c8e4' : isDark ? '#94a3b8' : isRetro ? '#655138' : '#64748b';
  const zeroLineColor = isDark ? '#475569' : isRetro ? '#9b7e54' : '#94a3b8';

  const shellCls = isGlass
    ? 'border-white/25 bg-[#101c34]/80 text-[#f3f8ff] backdrop-blur-2xl shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_20px_50px_rgba(2,8,22,0.55)]'
    : isDark
      ? 'border-[#253247] bg-[#172030] text-[#e6edf7]'
      : isRetro
        ? 'border-2 border-[#b39568] bg-[#faf2df] text-[#261b10] shadow-[0_4px_0_#7d6542]'
        : 'border-[#dde3ec] bg-[#f8fafc] text-[#152033]';

  const hdrCls = isGlass
    ? 'border-white/15 bg-white/5'
    : isDark
      ? 'border-[#253247] bg-[#131b29]'
      : isRetro
        ? 'border-b-2 border-[#8a6434] bg-[#2a1e13] text-[#f8ecd2]'
        : 'border-[#e2e8f0] bg-white';

  const boxCls = isGlass
    ? 'border-white/20 bg-white/[0.06] backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]'
    : isDark
      ? 'border-[#253247] bg-[#131b29]'
      : isRetro
        ? 'border-2 border-[#b39568] bg-[#fffaf0] shadow-[0_2px_0_#9d835b]'
        : 'border-[#dde3ec] bg-white';

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pnl-chart-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-[4px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden border shadow-2xl ${rModal} ${shellCls}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5 ${hdrCls}`}
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                isDark
                  ? 'border-[#253247] bg-[#1d283a] text-[#60a5fa]'
                  : 'border-[#dbeafe] bg-[#eff6ff] text-[#1d4ed8]'
              }`}
            >
              <BarChart3 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="pnl-chart-title" className="text-base sm:text-lg font-extrabold leading-tight truncate">
                نمودار مالی سود و زیان
              </h2>
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 font-semibold ${
                    isDark
                      ? 'border-[#253247] bg-[#0f1520] text-[#93c5fd]'
                      : 'border-[#bfdbfe] bg-[#eff6ff] text-[#1e40af]'
                  }`}
                >
                  مغازه: {data.shopName}
                </span>
                <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>
                  واحد نمایش: {unitLabel}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="بستن نمودار"
            className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center ${rCtrl} border transition-colors cursor-pointer ${
              isDark
                ? 'border-[#253247] bg-[#1c2738] text-[#cbd5e1] hover:bg-[#253247]'
                : 'border-[#dde3ec] bg-white text-[#475569] hover:bg-[#f1f5f9]'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
          {/* Controls Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              className={`inline-flex ${rCtrl} border p-1 ${
                isDark ? 'border-[#253247] bg-[#0f1520]' : 'border-[#dde3ec] bg-white'
              }`}
            >
              <button
                type="button"
                onClick={() => setGranularity('day')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 ${rCtrl} px-3.5 text-sm font-bold transition-colors cursor-pointer ${
                  granularity === 'day'
                    ? isDark
                      ? 'bg-[#2563eb] text-white'
                      : 'bg-[#1d4ed8] text-white'
                    : isDark
                      ? 'text-[#94a3b8] hover:text-[#e6edf7]'
                      : 'text-[#475569] hover:text-[#152033]'
                }`}
              >
                <CalendarDays className="h-4 w-4" />
                <span>روزانه</span>
              </button>
              <button
                type="button"
                onClick={() => setGranularity('month')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 ${rCtrl} px-3.5 text-sm font-bold transition-colors cursor-pointer ${
                  granularity === 'month'
                    ? isDark
                      ? 'bg-[#2563eb] text-white'
                      : 'bg-[#1d4ed8] text-white'
                    : isDark
                      ? 'text-[#94a3b8] hover:text-[#e6edf7]'
                      : 'text-[#475569] hover:text-[#152033]'
                }`}
              >
                <CalendarRange className="h-4 w-4" />
                <span>ماهانه</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowCumulative((v) => !v)}
              className={`inline-flex min-h-[42px] items-center gap-2 ${rCtrl} border px-3.5 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                showCumulative
                  ? isDark
                    ? 'border-[#b45309] bg-[#451a03]/40 text-[#fbbf24]'
                    : 'border-[#f59e0b] bg-[#fffbeb] text-[#92400e]'
                  : isDark
                    ? 'border-[#253247] bg-[#1c2738] text-[#94a3b8]'
                    : 'border-[#dde3ec] bg-white text-[#64748b]'
              }`}
            >
              <TrendingUp className="h-4 w-4" />
              <span>منحنی روند تجمعی</span>
            </button>
          </div>

          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
            <div
              className={`${rCard} border p-3 ${boxCls}`}
            >
              <div className={`text-xs font-semibold ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                سود / زیان محقق کل
              </div>
              <div
                className={`mt-1 text-sm sm:text-base font-extrabold tabular-nums ${
                  stats.totalPnl >= 0
                    ? isDark
                      ? 'text-[#4ade80]'
                      : 'text-[#15803d]'
                    : isDark
                      ? 'text-[#f87171]'
                      : 'text-[#b91c1c]'
                }`}
              >
                {formatMoney(stats.totalPnl, unitLabel, true)}
              </div>
            </div>

            <div
              className={`${rCard} border p-3 ${boxCls}`}
            >
              <div className={`text-xs font-semibold ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                معاملات موثر در سود
              </div>
              <div className="mt-1 text-sm sm:text-base font-extrabold tabular-nums">
                {toPersianDigits(stats.totalTrades)} معامله
                <span className={`mr-1.5 text-xs font-medium ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                  ({toPersianDigits(series.length)} {granularity === 'month' ? 'ماه' : 'روز'})
                </span>
              </div>
            </div>

            <div
              className={`${rCard} border p-3 ${boxCls}`}
            >
              <div className={`text-xs font-semibold ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                بهترین {granularity === 'month' ? 'ماه' : 'روز'}
              </div>
              {stats.best ? (
                <>
                  <div
                    className={`mt-1 text-sm sm:text-base font-extrabold tabular-nums ${
                      stats.best.pnl >= 0
                        ? isDark
                          ? 'text-[#4ade80]'
                          : 'text-[#15803d]'
                        : isDark
                          ? 'text-[#f87171]'
                          : 'text-[#b91c1c]'
                    }`}
                  >
                    {formatMoney(stats.best.pnl, unitLabel, true)}
                  </div>
                  <div className={`mt-0.5 text-[11px] truncate ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                    {stats.best.label}
                  </div>
                </>
              ) : (
                <div className="mt-1 text-sm font-bold">—</div>
              )}
            </div>

            <div
              className={`${rCard} border p-3 ${boxCls}`}
            >
              <div className={`text-xs font-semibold ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                ضعیف‌ترین {granularity === 'month' ? 'ماه' : 'روز'}
              </div>
              {stats.worst ? (
                <>
                  <div
                    className={`mt-1 text-sm sm:text-base font-extrabold tabular-nums ${
                      stats.worst.pnl >= 0
                        ? isDark
                          ? 'text-[#4ade80]'
                          : 'text-[#15803d]'
                        : isDark
                          ? 'text-[#f87171]'
                          : 'text-[#b91c1c]'
                    }`}
                  >
                    {formatMoney(stats.worst.pnl, unitLabel, true)}
                  </div>
                  <div className={`mt-0.5 text-[11px] truncate ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                    {stats.worst.label}
                  </div>
                </>
              ) : (
                <div className="mt-1 text-sm font-bold">—</div>
              )}
            </div>
          </div>

          {/* Chart Panel or Empty State */}
          <div
            className={`${rCard} border p-3 sm:p-4 ${boxCls}`}
          >
            {series.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <BarChart3 className={`h-10 w-10 mb-3 ${isDark ? 'text-[#475569]' : 'text-[#94a3b8]'}`} />
                <div className="text-sm sm:text-base font-bold">
                  هنوز معامله خرید، فروش یا تسویه به نرخی برای «{data.shopName}» ثبت نشده است
                </div>
                <p className={`mt-1.5 max-w-md text-xs leading-6 ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                  پس از ثبت معاملات خرید و فروش کالاهای طلا، سکه یا حواله، سود و زیان محقق به‌صورت خودکار در بازه روزانه و ماهانه رسم می‌شود.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className={`mt-4 inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-bold text-white cursor-pointer ${
                    isDark ? 'bg-[#2563eb] hover:bg-[#1d4ed8]' : 'bg-[#1d4ed8] hover:bg-[#1e40af]'
                  }`}
                >
                  بازگشت و ثبت معامله
                </button>
              </div>
            ) : (
              <>
                <div dir="ltr" className="h-[290px] sm:h-[350px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={series} margin={{ top: 12, right: 14, left: 6, bottom: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        tickLine={false}
                        axisLine={{ stroke: gridStroke }}
                        interval="preserveStartEnd"
                        minTickGap={22}
                      />
                      <YAxis
                        tickFormatter={formatCompactAxis}
                        tick={{ fill: axisTickColor, fontSize: 11 }}
                        tickLine={false}
                        axisLine={false}
                        width={58}
                      />
                      <ReferenceLine y={0} stroke={zeroLineColor} strokeWidth={1.2} />
                      <Tooltip
                        cursor={{ fill: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.05)' }}
                        content={<PnlTooltip unitLabel={unitLabel} isDark={isDark} />}
                      />
                      <Bar dataKey="pnl" name="سود/زیان دوره" maxBarSize={38} radius={[4, 4, 0, 0]}>
                        {series.map((entry) => (
                          <Cell
                            key={entry.key}
                            fill={entry.pnl >= 0 ? profitColor : lossColor}
                          />
                        ))}
                      </Bar>
                      {showCumulative && (
                        <Line
                          type="monotone"
                          dataKey="cumPnl"
                          name="سود/زیان تجمعی"
                          stroke={cumColor}
                          strokeWidth={2.5}
                          dot={{ r: 3, fill: cumColor, strokeWidth: 0 }}
                          activeDot={{ r: 5 }}
                        />
                      )}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                {/* Legend */}
                <div
                  className={`mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs ${
                    isDark ? 'border-[#253247] text-[#94a3b8]' : 'border-[#e2e8f0] text-[#64748b]'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: profitColor }} />
                      <span>سود دوره</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: lossColor }} />
                      <span>زیان دوره</span>
                    </span>
                    {showCumulative && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-0.5 w-4 rounded-sm" style={{ backgroundColor: cumColor }} />
                        <span>روند سود/زیان تجمعی</span>
                      </span>
                    )}
                  </div>
                  <span>محاسبه بر اساس میانگین موزون خرید و فروش هر کالا</span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
