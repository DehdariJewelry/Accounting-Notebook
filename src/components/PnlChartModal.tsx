import React, { useEffect, useMemo, useState } from 'react';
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
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  Download,
  Layers,
  Printer,
  Scale,
  TrendingUp,
  X,
} from 'lucide-react';

export interface PnlBucket {
  key: string;
  label: string;
  pnlIrr: number;
  cumPnlIrr: number;
  pnlGoldEq750?: number | null;
  cumGoldEq750?: number | null;
  trades: number;
  buyIrr: number;
  sellIrr: number;
  cvIrr?: number;
  closedCostIrr?: number;
  closedRevIrr?: number;
  marginPct?: number | null;
}

export interface ComprehensiveItemPnl {
  u: string;
  name: string;
  unitLabel: string;
  dec: number;
  netQ: number;
  netQFmt: string;
  avgPriceIrr: number;
  realizedIrr: number;
  unrealizedIrr: number | null;
  totalIrr: number;
  realizedGoldEq750?: number | null;
  realizedGoldAtTradeEq750?: number | null;
  unrealizedGoldEq750?: number | null;
  totalGoldEq750?: number | null;
  marginPct: number | null;
  buyIrr: number;
  sellIrr: number;
  cvIrr: number;
  closedCostIrr: number;
  closedRevIrr: number;
  trades: number;
  duoWeightDiff?: number;
}

export interface ComprehensivePersonPnl {
  id: number;
  name: string;
  role: string;
  roleLabel: string;
  arch: boolean;
  trades: number;
  buyIrr: number;
  sellIrr: number;
  cvIrr: number;
  volumeIrr: number;
  realizedIrr: number;
  closedCostIrr: number;
  marginPct: number | null;
}

export interface ComprehensiveTotals {
  realizedIrr: number;
  unrealizedIrr: number;
  netTotalIrr: number;
  closedCostIrr: number;
  closedRevIrr: number;
  marginPct: number | null;
  buyIrr: number;
  sellIrr: number;
  cvIrr: number;
  tradeCount: number;
  hasAnyOpenPosition: boolean;
  hasAllOpenPriced: boolean;
  unpricedOpenItems: Array<{ u: string; name: string }>;
  hasWeightActivity: boolean;
  netWeight?: { a: number; m: number; c: number; p: number; e: number; g: number };
  duoVarCount: number;
  duoMoneyProfitIrr: number;
  duoWeightByUnit?: Record<string, number>;
  duoWeightEq750?: number;
  duoWeightApproxIrr?: number;
  refGoldMazanehIrr?: number;
  refGoldPerGramIrr?: number;
  realizedGoldEq750?: number | null;
  realizedGoldAtTradeEq750?: number | null;
  unrealizedGoldEq750?: number | null;
  netTotalGoldEq750?: number | null;
  ratesUpdatedAt?: number;
}

export interface PnlCardexStep {
  id: number;
  doc: string;
  t: number;
  dateIso: string;
  pid: number;
  personName: string;
  kind: string;
  kindLabel: string;
  isBuy: boolean;
  isDuoVar?: boolean;
  u: string;
  unitName: string;
  qtyFmt: string;
  rateIrr: number;
  mazanehIrr?: number;
  totIrr: number;
  avgBeforeIrr?: number;
  avgAfterIrr: number;
  netQAfter: number;
  netQAfterFmt: string;
  reasonLabel?: string;
  deltaPnlIrr: number;
  deltaGoldEq750?: number | null;
  cumPnlIrr: number;
  cumGoldEq750?: number | null;
}

export interface ComprehensivePnlData {
  totals: ComprehensiveTotals;
  byItem: ComprehensiveItemPnl[];
  byPerson: ComprehensivePersonPnl[];
}

export interface ChartSyncPayload {
  shopId: string;
  shopName: string;
  cur: 'irt' | 'irr';
  theme: 'dark' | 'light';
  themeVariant?: string;
  corner?: 'circle' | 'round' | 'rect';
  todayJalali?: string;
  hasMarketRates?: boolean;
  ratesUpdatedAt?: number;
  ratesStale?: boolean;
  txCount: number;
  totalRealizedIrr: number;
  daily: PnlBucket[];
  monthly: PnlBucket[];
  unitSeries?: Record<string, { daily: PnlBucket[]; monthly: PnlBucket[] }>;
  cardex?: PnlCardexStep[];
  comprehensive?: ComprehensivePnlData;
}

interface ChartPoint {
  key: string;
  label: string;
  pnl: number;
  pnlIrr: number;
  cumPnl: number;
  pnlGoldEq750: number | null;
  cumGoldEq750: number | null;
  trades: number;
  buy: number;
  buyIrr: number;
  sell: number;
  sellIrr: number;
  cv: number;
  closedCost: number;
  closedCostIrr: number;
  marginPct: number | null;
}

type DateRangePreset = 'all' | '7d' | '30d' | '90d' | 'year';
type ChartViewMode = 'pnl' | 'volume' | 'breakdown' | 'cardex';
type MetricMode = 'gold' | 'money';

interface PnlChartModalProps {
  open: boolean;
  onClose: () => void;
  data: ChartSyncPayload | null;
  onSyncRatesFromTrades?: () => void;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

function formatMoney(value: number, unitLabel: string, signed = false): string {
  const abs = Math.round(Math.abs(value));
  const formatted = toPersianDigits(abs.toLocaleString('en-US'));
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
  return `\u2066${sign}${formatted}\u2069 ${unitLabel}`;
}

function formatPct(pct: number | null | undefined): string {
  if (pct == null || !Number.isFinite(pct)) return '—';
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
  const abs = Math.abs(pct).toLocaleString('en-US', { maximumFractionDigits: 1 });
  return `\u2066${sign}${toPersianDigits(abs)}٪\u2069`;
}

function formatGoldGrams(value: number | null | undefined, signed = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  if (Math.abs(value) < 0.0005) return '۰ گرم ۷۵۰';
  const sign = value < 0 ? '−' : signed && value > 0 ? '+' : '';
  const abs = Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 3 });
  return `\u2066${sign}${toPersianDigits(abs)}\u2069 گرم ۷۵۰`;
}

function formatCompactGoldAxis(value: number): string {
  if (!Number.isFinite(value) || Math.abs(value) < 0.0005) return '۰';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  const str = abs >= 100 ? Math.round(abs).toString() : abs.toFixed(abs >= 10 ? 1 : 2).replace(/\.?0+$/, '');
  return `${sign}${toPersianDigits(str)} گ`;
}

function formatCompactAxis(value: number): string {
  if (value === 0) return '۰';
  const sign = value < 0 ? '−' : '';
  const abs = Math.abs(value);
  if (abs >= 999_500_000) {
    const num = (abs / 1_000_000_000).toFixed(abs >= 9_950_000_000 ? 0 : 1).replace(/\.0$/, '');
    return `${sign}${toPersianDigits(num)} م‌د`;
  }
  if (abs >= 999_500) {
    const num = (abs / 1_000_000).toFixed(abs >= 9_950_000 ? 0 : 1).replace(/\.0$/, '');
    return `${sign}${toPersianDigits(num)} م`;
  }
  if (abs >= 1_000) {
    const num = Math.round(abs / 1_000);
    return `${sign}${toPersianDigits(num)} ه`;
  }
  return `${sign}${toPersianDigits(Math.round(abs))}`;
}

function jalaliToEpochDays(jyInput: number, jm: number, jdVal: number): number {
  let jy = jyInput;
  let gy = jy > 979 ? 1600 : 621;
  if (jy > 979) jy -= 979;
  let days =
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    78 +
    jdVal +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const sal = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  for (gm = 0; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm];
  return Math.floor(Date.UTC(gy, gm - 1, gd) / 86400000);
}

function jalaliKeyToEpochDays(key: string, endOfMonth = false): number | null {
  const parts = String(key || '').split('/').map(Number);
  if (parts.length < 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) return null;
  const jy = parts[0];
  const jm = parts[1];
  if (parts.length >= 3 && Number.isFinite(parts[2])) {
    return jalaliToEpochDays(jy, jm, parts[2]);
  }
  if (endOfMonth) {
    if (jm === 12) return jalaliToEpochDays(jy + 1, 1, 1) - 1;
    return jalaliToEpochDays(jy, jm, jm <= 6 ? 31 : 30);
  }
  return jalaliToEpochDays(jy, jm, 1);
}

function csvCell(v: string | number | null | undefined): string {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  let s = String(v == null ? '' : v);
  if (typeof v === 'string' && /^\s*[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function sanitizeFileSlug(name: string): string {
  return String(name || 'report')
    .replace(/[\\/:*?"<>|\u200f\u200e]/g, '-')
    .replace(/\s+/g, '-')
    .slice(0, 80);
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
  unitLabel: string;
  isDark: boolean;
  mode: 'pnl' | 'volume';
  metricMode: MetricMode;
}

function ChartTooltip({ active, payload, unitLabel, isDark, mode, metricMode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  if (!pt) return null;

  const isProfit = pt.pnl >= 0;
  const isCumProfit = pt.cumPnl >= 0;
  const netVol = pt.sell - pt.buy;
  const hasGold = pt.pnlGoldEq750 != null && Number.isFinite(pt.pnlGoldEq750);

  return (
    <div
      dir="rtl"
      className={`min-w-[224px] rounded-lg border px-3.5 py-2.5 text-xs shadow-lg ${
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
        {mode === 'pnl' ? (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>
                {isProfit ? 'سود دوره:' : 'زیان دوره:'}
              </span>
              <span
                className={`font-bold text-left ${
                  isProfit
                    ? isDark
                      ? 'text-[#4ade80]'
                      : 'text-[#15803d]'
                    : isDark
                      ? 'text-[#f87171]'
                      : 'text-[#b91c1c]'
                }`}
              >
                {metricMode === 'gold' && hasGold ? (
                  <>
                    <div>{formatGoldGrams(pt.pnlGoldEq750, true)}</div>
                    <div className={`text-[10px] font-medium ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                      {formatMoney(pt.pnl, unitLabel, true)}
                    </div>
                  </>
                ) : (
                  <>
                    <div>{formatMoney(pt.pnl, unitLabel, true)}</div>
                    {hasGold && (
                      <div className={`text-[10px] font-medium ${isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}`}>
                        {formatGoldGrams(pt.pnlGoldEq750, true)}
                      </div>
                    )}
                  </>
                )}
              </span>
            </div>

            {pt.marginPct != null && (
              <div className="flex items-center justify-between gap-4">
                <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>حاشیه سود دوره:</span>
                <span className="font-semibold">{formatPct(pt.marginPct)}</span>
              </div>
            )}

            <div className="flex items-center justify-between gap-4">
              <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>روند تجمعی:</span>
              <span
                className={`font-semibold text-left ${
                  isCumProfit
                    ? isDark
                      ? 'text-[#fbbf24]'
                      : 'text-[#b45309]'
                    : isDark
                      ? 'text-[#f87171]'
                      : 'text-[#b91c1c]'
                }`}
              >
                {metricMode === 'gold' && pt.cumGoldEq750 != null
                  ? formatGoldGrams(pt.cumGoldEq750, true)
                  : formatMoney(pt.cumPnl, unitLabel, true)}
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>جمع فروش:</span>
              <span className={`font-bold ${isDark ? 'text-[#4ade80]' : 'text-[#15803d]'}`}>
                {formatMoney(pt.sell, unitLabel)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>جمع خرید:</span>
              <span className={`font-bold ${isDark ? 'text-[#60a5fa]' : 'text-[#1d4ed8]'}`}>
                {formatMoney(pt.buy, unitLabel)}
              </span>
            </div>
            {pt.cv > 0 && (
              <div className="flex items-center justify-between gap-4">
                <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>تبدیل / تسویه:</span>
                <span>{formatMoney(pt.cv, unitLabel)}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>تراز فروش − خرید:</span>
              <span className="font-semibold">{formatMoney(netVol, unitLabel, true)}</span>
            </div>
          </>
        )}

        <div className="flex items-center justify-between gap-4">
          <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>تعداد معامله:</span>
          <span className="font-semibold">{toPersianDigits(pt.trades)} مورد</span>
        </div>

        {mode === 'pnl' && pt.buy > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>جمع خرید:</span>
            <span>{formatMoney(pt.buy, unitLabel)}</span>
          </div>
        )}

        {mode === 'pnl' && pt.sell > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>جمع فروش:</span>
            <span>{formatMoney(pt.sell, unitLabel)}</span>
          </div>
        )}

        {mode === 'pnl' && pt.cv > 0 && (
          <div className="flex items-center justify-between gap-4">
            <span className={isDark ? 'text-[#94a3b8]' : 'text-[#64748b]'}>تبدیل / تسویه:</span>
            <span>{formatMoney(pt.cv, unitLabel)}</span>
          </div>
        )}
      </div>
    </div>
  );
}

const DATE_RANGE_OPTIONS: Array<{ key: DateRangePreset; label: string }> = [
  { key: 'all', label: 'همه' },
  { key: '7d', label: '۷ روز' },
  { key: '30d', label: '۳۰ روز' },
  { key: '90d', label: '۳ ماه' },
  { key: 'year', label: 'امسال' },
];

export default function PnlChartModal({
  open,
  onClose,
  data,
  onSyncRatesFromTrades,
}: PnlChartModalProps) {
  const [granularity, setGranularity] = useState<'day' | 'month'>('day');
  const [showCumulative, setShowCumulative] = useState<boolean>(true);
  const [dateRange, setDateRange] = useState<DateRangePreset>('all');
  const [selectedUnit, setSelectedUnit] = useState<string>('all');
  const [viewMode, setViewMode] = useState<ChartViewMode>('pnl');
  const [metricMode, setMetricMode] = useState<MetricMode>('gold');

  useEffect(() => {
    if (!open) return;
    document.body.setAttribute('data-pnl-modal', '1');
    return () => {
      document.body.removeAttribute('data-pnl-modal');
    };
  }, [open]);

  const isDark = data?.theme === 'dark';
  const isRetro = data?.themeVariant === 'retro';
  const isGlass = data?.themeVariant === 'glass';
  const isDarkSurface = isDark || isGlass;
  const corner = data?.corner || 'round';
  const rModal =
    corner === 'rect'
      ? 'rounded-none'
      : corner === 'circle'
        ? 'rounded-t-[28px] sm:rounded-[28px]'
        : 'rounded-t-2xl sm:rounded-xl';
  const rCard =
    corner === 'rect' ? 'rounded-none' : corner === 'circle' ? 'rounded-[24px]' : 'rounded-xl';
  const rCtrl =
    corner === 'rect' ? 'rounded-none' : corner === 'circle' ? 'rounded-full' : 'rounded-lg';
  const div = data?.cur === 'irt' ? 10 : 1;
  const unitLabel = data?.cur === 'irt' ? 'تومان' : 'ریال';

  const comprehensive = data?.comprehensive;
  const byItem = useMemo(() => comprehensive?.byItem ?? [], [comprehensive]);
  const byPerson = useMemo(() => comprehensive?.byPerson ?? [], [comprehensive]);

  const effectiveUnit = useMemo(() => {
    if (selectedUnit === 'all') return 'all';
    return byItem.some((x) => x.u === selectedUnit) ? selectedUnit : 'all';
  }, [selectedUnit, byItem]);

  const activeItemMeta = useMemo(
    () => (effectiveUnit === 'all' ? null : byItem.find((x) => x.u === effectiveUnit) ?? null),
    [byItem, effectiveUnit]
  );

  const series: ChartPoint[] = useMemo(() => {
    if (!data) return [];
    const unitBuckets = data.unitSeries?.[effectiveUnit];
    const baseRaw = unitBuckets
      ? granularity === 'month'
        ? unitBuckets.monthly
        : unitBuckets.daily
      : granularity === 'month'
        ? data.monthly
        : data.daily;
    const raw = baseRaw ?? [];

    let filtered = raw;
    if (dateRange !== 'all' && raw.length > 0) {
      const todayKey = data.todayJalali || '';
      let todayYear = todayKey.slice(0, 4);
      if (!/^\d{4}$/.test(todayYear)) {
        try {
          const yMatch = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric' })
            .format(new Date())
            .match(/\d{4}/);
          if (yMatch) todayYear = yMatch[0];
        } catch {
          todayYear = '';
        }
      }
      const todayDays =
        (todayKey ? jalaliKeyToEpochDays(todayKey, false) : null) ??
        Math.floor(Date.now() / 86400000);

      if (dateRange === 'year' && todayYear) {
        filtered = raw.filter((b) => b.key.startsWith(`${todayYear}/`));
      } else {
        const spanDays = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
        const cutoffDays = todayDays - (spanDays - 1);
        filtered = raw.filter((b) => {
          const bDays = jalaliKeyToEpochDays(b.key, granularity === 'month');
          if (bDays == null) return true;
          if (granularity === 'day') return bDays >= cutoffDays && bDays <= todayDays;
          const bStartDays = jalaliKeyToEpochDays(b.key, false);
          return bDays >= cutoffDays && (bStartDays == null || bStartDays <= todayDays);
        });
      }
    }

    let runningCumIrr = 0;
    let runningCumGold = 0;
    return filtered.map((b) => {
      runningCumIrr += b.pnlIrr;
      const pnl = Math.round(b.pnlIrr / div);
      const closedCostIrr = b.closedCostIrr ?? 0;
      const closedCost = Math.round(closedCostIrr / div);
      const cumPnl =
        dateRange === 'all' && Number.isFinite(b.cumPnlIrr)
          ? Math.round(b.cumPnlIrr / div)
          : Math.round(runningCumIrr / div);
      const pnlGoldEq750 =
        b.pnlGoldEq750 != null && Number.isFinite(b.pnlGoldEq750) ? b.pnlGoldEq750 : null;
      if (pnlGoldEq750 != null) {
        runningCumGold = Math.round((runningCumGold + pnlGoldEq750) * 1000) / 1000;
      }
      const cumGoldEq750 =
        pnlGoldEq750 == null
          ? null
          : dateRange === 'all' && b.cumGoldEq750 != null && Number.isFinite(b.cumGoldEq750)
            ? b.cumGoldEq750
            : runningCumGold;
      return {
        key: b.key,
        label: b.label,
        pnl,
        pnlIrr: b.pnlIrr,
        cumPnl,
        pnlGoldEq750,
        cumGoldEq750,
        trades: b.trades,
        buy: Math.round(b.buyIrr / div),
        buyIrr: b.buyIrr,
        sell: Math.round(b.sellIrr / div),
        sellIrr: b.sellIrr,
        cv: Math.round((b.cvIrr ?? 0) / div),
        closedCost,
        closedCostIrr,
        marginPct: b.marginPct ?? null,
      };
    });
  }, [data, effectiveUnit, granularity, dateRange, div]);

  const hasGoldMetric = useMemo(() => {
    const refM = comprehensive?.totals?.refGoldMazanehIrr ?? 0;
    return refM > 0 || series.some((pt) => pt.pnlGoldEq750 != null);
  }, [comprehensive, series]);
  const effectiveMetric: MetricMode = hasGoldMetric ? metricMode : 'money';

  const stats = useMemo(() => {
    const windowRealizedIrr = series.reduce((acc, pt) => acc + pt.pnlIrr, 0);
    const windowClosedCostIrr = series.reduce((acc, pt) => acc + pt.closedCostIrr, 0);
    const windowBuyIrr = series.reduce((acc, pt) => acc + pt.buyIrr, 0);
    const windowSellIrr = series.reduce((acc, pt) => acc + pt.sellIrr, 0);
    const windowRealized = Math.round(windowRealizedIrr / div);
    const windowClosedCost = Math.round(windowClosedCostIrr / div);
    const windowBuy = Math.round(windowBuyIrr / div);
    const windowSell = Math.round(windowSellIrr / div);
    const totalTrades = series.reduce((acc, pt) => acc + pt.trades, 0);

    const totalPnlIrr =
      dateRange === 'all' && effectiveUnit === 'all' && data
        ? (data.totalRealizedIrr ?? 0)
        : dateRange === 'all' && activeItemMeta
          ? activeItemMeta.realizedIrr
          : windowRealizedIrr;
    const totalPnl = Math.round(totalPnlIrr / div);

    const windowGoldSum = series.reduce((acc, pt) => acc + (pt.pnlGoldEq750 ?? 0), 0);
    const totalGoldEq750 = !hasGoldMetric
      ? null
      : dateRange === 'all' && effectiveUnit === 'all'
        ? (comprehensive?.totals?.realizedGoldEq750 ?? null)
        : dateRange === 'all' && activeItemMeta
          ? (activeItemMeta.realizedGoldEq750 ?? null)
          : Math.round(windowGoldSum * 1000) / 1000;

    const fullMarginPct =
      dateRange === 'all'
        ? activeItemMeta
          ? activeItemMeta.marginPct
          : comprehensive?.totals?.marginPct ?? null
        : windowClosedCostIrr > 0
          ? Math.round((windowRealizedIrr / windowClosedCostIrr) * 1000) / 10
          : null;

    let best: ChartPoint | null = null;
    let worst: ChartPoint | null = null;
    for (const pt of series) {
      if (!best || pt.pnl > best.pnl) best = pt;
      if (!worst || pt.pnl < worst.pnl) worst = pt;
    }

    let unrealizedIrr: number | null = 0;
    let unrealizedGoldEq750: number | null = null;
    let hasOpen = false;
    let hasAllPriced = true;
    if (activeItemMeta) {
      hasOpen = activeItemMeta.netQ !== 0;
      unrealizedIrr = activeItemMeta.unrealizedIrr;
      unrealizedGoldEq750 = activeItemMeta.unrealizedGoldEq750 ?? null;
      hasAllPriced = activeItemMeta.unrealizedIrr != null;
    } else if (comprehensive?.totals) {
      hasOpen = comprehensive.totals.hasAnyOpenPosition;
      hasAllPriced = comprehensive.totals.hasAllOpenPriced;
      unrealizedIrr = comprehensive.totals.unrealizedIrr;
      unrealizedGoldEq750 = comprehensive.totals.unrealizedGoldEq750 ?? null;
    }

    const unrealized = unrealizedIrr == null ? null : Math.round(unrealizedIrr / div);
    // Avoid ±1 Toman rounding drift by summing exact Rials before dividing by div
    const combinedTotalPnl = Math.round((totalPnlIrr + (unrealizedIrr ?? 0)) / div);
    const combinedGoldEq750 = !hasGoldMetric
      ? null
      : dateRange === 'all' && effectiveUnit === 'all'
        ? (comprehensive?.totals?.netTotalGoldEq750 ?? null)
        : dateRange === 'all' && activeItemMeta
          ? (activeItemMeta.totalGoldEq750 ?? null)
          : totalGoldEq750 != null
            ? Math.round((totalGoldEq750 + (unrealizedGoldEq750 ?? 0)) * 1000) / 1000
            : null;

    return {
      totalPnl,
      totalGoldEq750,
      marginPct: fullMarginPct,
      unrealized,
      unrealizedGoldEq750,
      combinedTotalPnl,
      combinedGoldEq750,
      hasOpen,
      hasAllPriced,
      windowBuy,
      windowSell,
      totalTrades,
      best,
      worst,
    };
  }, [series, dateRange, effectiveUnit, data, div, activeItemMeta, comprehensive, hasGoldMetric]);

  if (!open || !data) return null;

  const profitColor = isDark ? '#22c55e' : isRetro ? '#166534' : '#16a34a';
  const lossColor = isDark ? '#ef4444' : isRetro ? '#a62121' : '#dc2626';
  const buyColor = isDark ? '#38bdf8' : isRetro ? '#1d4ed8' : '#2563eb';
  const cumColor = isDark ? '#f59e0b' : isRetro ? '#8f3d14' : '#7c3aed';
  const gridStroke = isGlass
    ? 'rgba(255,255,255,0.12)'
    : isDark
      ? '#253247'
      : isRetro
        ? '#d3be94'
        : '#e2e8f0';
  const axisTickColor = isGlass
    ? '#b6c8e4'
    : isDark
      ? '#94a3b8'
      : isRetro
        ? '#655138'
        : '#64748b';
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

  const segWrapCls = isDarkSurface
    ? 'border-[#253247] bg-[#0f1520]'
    : isRetro
      ? 'border-[#b39568] bg-[#efe3c8]'
      : 'border-[#dde3ec] bg-white';

  const activeSegCls = isDarkSurface ? 'bg-[#dfe5ee] text-[#0f172a]' : 'bg-[#fb8c00] text-[#141920]';
  const idleSegCls = isDarkSurface
    ? 'text-[#94a3b8] hover:text-[#e6edf7]'
    : isRetro
      ? 'text-[#4e3925] hover:text-[#261b10]'
      : 'text-[#475569] hover:text-[#152033]';

  const mutedTextCls = isDarkSurface ? 'text-[#94a3b8]' : isRetro ? 'text-[#655138]' : 'text-[#64748b]';

  const handleExportCsv = () => {
    const rows: Array<Array<string | number | null | undefined>> = [
      ['گزارش نمودار سود و زیان', data.shopName, `واحد: ${unitLabel}`, `بازه: ${DATE_RANGE_OPTIONS.find((x) => x.key === dateRange)?.label || 'همه'}`],
      ['کالا / فیلتر', activeItemMeta ? activeItemMeta.name : 'همه کالاها', 'تفکیک', granularity === 'month' ? 'ماهانه' : 'روزانه'],
      [],
      ['دوره', 'کلید تاریخ', 'تعداد معامله', `جمع خرید (${unitLabel})`, `جمع فروش (${unitLabel})`, `تبدیل / تسویه (${unitLabel})`, `سود/زیان دوره (${unitLabel})`, `سود تجمعی (${unitLabel})`, 'سود/زیان وزنی (گرم ۷۵۰)', 'سود تجمعی وزنی (گرم ۷۵۰)', 'حاشیه سود (٪)'],
    ];
    for (const pt of series) {
      rows.push([
        pt.label,
        pt.key,
        pt.trades,
        pt.buy,
        pt.sell,
        pt.cv,
        pt.pnl,
        pt.cumPnl,
        pt.pnlGoldEq750 == null ? '' : pt.pnlGoldEq750,
        pt.cumGoldEq750 == null ? '' : pt.cumGoldEq750,
        pt.marginPct == null ? '' : pt.marginPct,
      ]);
    }
    if (byItem.length > 0) {
      rows.push([]);
      rows.push(['تفکیک کالاها', 'خالص خرید-فروش', `سود محقق (${unitLabel})`, `سود شناور (${unitLabel})`, `جمع کل (${unitLabel})`, 'حاشیه سود (٪)']);
      for (const it of byItem) {
        rows.push([
          it.name,
          it.netQFmt,
          Math.round(it.realizedIrr / div),
          it.unrealizedIrr == null ? 'بدون نرخ' : Math.round(it.unrealizedIrr / div),
          Math.round(it.totalIrr / div),
          it.marginPct == null ? '' : it.marginPct,
        ]);
      }
    }
    const csv = '\ufeff' + rows.map((r) => r.map((c) => csvCell(c)).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dt = (data.todayJalali || 'report').replace(/\//g, '-');
    a.href = url;
    a.download = `pnl-${sanitizeFileSlug(data.shopName)}-${dt}.csv`;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      try {
        a.remove();
        URL.revokeObjectURL(url);
      } catch {
        // ignore cleanup failure
      }
    }, 5000);
  };

  const totals = comprehensive?.totals;
  const visiblePeople = byPerson.slice(0, 12);
  const maxPersonMag = visiblePeople.reduce(
    (mx, p) => Math.max(mx, Math.abs(Math.round(p.realizedIrr / div))),
    1
  );
  const weightNetEq = totals?.netWeight?.e ?? 0;
  const hasNonZeroDuoByUnit = Object.values(totals?.duoWeightByUnit ?? {}).some(
    (val) => typeof val === 'number' && Math.abs(val) > 1e-9
  );

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pnl-chart-title"
      className="pnl-print-backdrop fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-[4px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`pnl-print-dialog flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden border shadow-2xl ${rModal} ${shellCls}`}
      >
        {/* Header */}
        <div
          className={`flex items-center justify-between gap-3 border-b px-4 py-3 sm:px-5 ${hdrCls}`}
        >
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                isRetro
                  ? 'border-[#8a6434] bg-[#3b2b1c] text-[#f5d58e]'
                  : isDarkSurface
                    ? 'border-[#253247] bg-[#1d283a] text-[#60a5fa]'
                    : 'border-[#fed7aa] bg-[#fff7ed] text-[#b85800]'
              }`}
            >
              <BarChart3 className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="pnl-chart-title" className="text-base sm:text-lg font-extrabold leading-tight truncate">
                تحلیل و گزارش گرافیکی سود و زیان
              </h2>
              <div
                className={`mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${
                  isRetro ? 'text-[#e5d1ac]' : mutedTextCls
                }`}
              >
                <span className="font-semibold">مغازه: {data.shopName}</span>
                <span aria-hidden="true">·</span>
                <span>واحد: {unitLabel}</span>
                {activeItemMeta && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>کالا: {activeItemMeta.name}</span>
                  </>
                )}
                {dateRange !== 'all' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>بازه: {DATE_RANGE_OPTIONS.find((x) => x.key === dateRange)?.label}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="no-print flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={series.length === 0 && byItem.length === 0}
              aria-label="خروجی اکسل CSV"
              className={`inline-flex min-h-[40px] items-center gap-1.5 ${rCtrl} border px-3 text-xs font-bold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isRetro
                  ? 'border-[#8a6434] bg-[#3b2b1c] text-[#f8ecd2] hover:bg-[#4e3925]'
                  : isDarkSurface
                    ? 'border-[#253247] bg-[#1c2738] text-[#cbd5e1] hover:bg-[#253247]'
                    : 'border-[#dde3ec] bg-white text-[#334155] hover:bg-[#f1f5f9]'
              }`}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">خروجی CSV</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="چاپ گزارش"
              className={`inline-flex min-h-[40px] items-center gap-1.5 ${rCtrl} border px-3 text-xs font-bold transition-colors cursor-pointer ${
                isRetro
                  ? 'border-[#8a6434] bg-[#3b2b1c] text-[#f8ecd2] hover:bg-[#4e3925]'
                  : isDarkSurface
                    ? 'border-[#253247] bg-[#1c2738] text-[#cbd5e1] hover:bg-[#253247]'
                    : 'border-[#dde3ec] bg-white text-[#334155] hover:bg-[#f1f5f9]'
              }`}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">چاپ</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن نمودار"
              className={`inline-flex min-h-[42px] min-w-[42px] items-center justify-center ${rCtrl} border transition-colors cursor-pointer active:scale-[0.96] ${
                isRetro
                  ? 'border-[#8a6434] bg-[#3b2b1c] text-[#f8ecd2] hover:bg-[#4e3925]'
                  : isDarkSurface
                    ? 'border-[#253247] bg-[#1c2738] text-[#cbd5e1] hover:bg-[#253247]'
                    : 'border-[#dde3ec] bg-white text-[#475569] hover:bg-[#f1f5f9]'
              }`}
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="pnl-print-scroll flex-1 overflow-y-auto px-3.5 py-3 sm:px-5 sm:py-4 space-y-3 sm:space-y-4">
          {/* Primary Toolbar: View Mode + Date Range + Commodity + Granularity */}
          <div className="no-print flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* View Mode Switcher */}
              <div className={`inline-flex flex-wrap ${rCtrl} border p-1 ${segWrapCls}`}>
                <button
                  type="button"
                  aria-pressed={viewMode === 'pnl'}
                  onClick={() => setViewMode('pnl')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 ${rCtrl} px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    viewMode === 'pnl' ? activeSegCls : idleSegCls
                  }`}
                >
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                  <span>روند سود و زیان</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'volume'}
                  onClick={() => setViewMode('volume')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 ${rCtrl} px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    viewMode === 'volume' ? activeSegCls : idleSegCls
                  }`}
                >
                  <Scale className="h-4 w-4" aria-hidden="true" />
                  <span>حجم خرید و فروش</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'breakdown'}
                  onClick={() => setViewMode('breakdown')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 ${rCtrl} px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    viewMode === 'breakdown' ? activeSegCls : idleSegCls
                  }`}
                >
                  <Layers className="h-4 w-4" aria-hidden="true" />
                  <span>تفکیک کالا و اشخاص</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === 'cardex'}
                  onClick={() => setViewMode('cardex')}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 ${rCtrl} px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                    viewMode === 'cardex' ? activeSegCls : idleSegCls
                  }`}
                >
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  <span>کاردکس سود</span>
                </button>
              </div>

              {viewMode !== 'breakdown' && viewMode !== 'cardex' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className={`inline-flex ${rCtrl} border p-1 ${segWrapCls}`}>
                    <button
                      type="button"
                      aria-pressed={granularity === 'day'}
                      onClick={() => setGranularity('day')}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 ${rCtrl} px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        granularity === 'day' ? activeSegCls : idleSegCls
                      }`}
                    >
                      <CalendarDays className="h-4 w-4" aria-hidden="true" />
                      <span>روزانه</span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={granularity === 'month'}
                      onClick={() => setGranularity('month')}
                      className={`inline-flex min-h-[38px] items-center gap-1.5 ${rCtrl} px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        granularity === 'month' ? activeSegCls : idleSegCls
                      }`}
                    >
                      <CalendarRange className="h-4 w-4" aria-hidden="true" />
                      <span>ماهانه</span>
                    </button>
                  </div>

                  {viewMode === 'pnl' && hasGoldMetric && (
                    <div className={`inline-flex ${rCtrl} border p-1 ${segWrapCls}`}>
                      <button
                        type="button"
                        aria-pressed={effectiveMetric === 'gold'}
                        onClick={() => setMetricMode('gold')}
                        className={`min-h-[36px] ${rCtrl} px-2.5 text-xs font-bold transition-colors cursor-pointer ${
                          effectiveMetric === 'gold' ? activeSegCls : idleSegCls
                        }`}
                      >
                        وزن طلا (۷۵۰)
                      </button>
                      <button
                        type="button"
                        aria-pressed={effectiveMetric === 'money'}
                        onClick={() => setMetricMode('money')}
                        className={`min-h-[36px] ${rCtrl} px-2.5 text-xs font-bold transition-colors cursor-pointer ${
                          effectiveMetric === 'money' ? activeSegCls : idleSegCls
                        }`}
                      >
                        مبلغ ({unitLabel})
                      </button>
                    </div>
                  )}

                  {viewMode === 'pnl' && (
                    <button
                      type="button"
                      aria-pressed={showCumulative}
                      onClick={() => setShowCumulative((v) => !v)}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 ${rCtrl} border px-3 text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                        showCumulative
                          ? isDarkSurface
                            ? 'border-[#b45309] bg-[#451a03]/45 text-[#fbbf24] hover:bg-[#451a03]/65'
                            : 'border-[#f59e0b] bg-[#fffbeb] text-[#92400e] hover:bg-[#fef3c7]'
                          : isDarkSurface
                            ? 'border-[#253247] bg-[#1c2738] text-[#cbd5e1] hover:bg-[#253247]'
                            : 'border-[#dde3ec] bg-white text-[#475569] hover:bg-[#f1f5f9]'
                      }`}
                    >
                      <TrendingUp className="h-4 w-4" aria-hidden="true" />
                      <span>روند تجمعی</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {viewMode !== 'breakdown' && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Date Range Filter */}
                <div className={`inline-flex flex-wrap ${rCtrl} border p-1 ${segWrapCls}`}>
                  {DATE_RANGE_OPTIONS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      aria-pressed={dateRange === opt.key}
                      onClick={() => setDateRange(opt.key)}
                      className={`min-h-[34px] ${rCtrl} px-2.5 text-xs font-bold transition-colors cursor-pointer ${
                        dateRange === opt.key ? activeSegCls : idleSegCls
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Commodity / Unit Filter */}
                {byItem.length > 0 && (
                  <div className="flex items-center gap-2">
                    <label htmlFor="pnl-unit-filter" className={`text-xs font-semibold ${mutedTextCls}`}>
                      کالا:
                    </label>
                    <select
                      id="pnl-unit-filter"
                      value={effectiveUnit}
                      onChange={(e) => setSelectedUnit(e.target.value)}
                      className={`min-h-[38px] ${rCtrl} border px-2.5 text-xs sm:text-sm font-bold cursor-pointer ${
                        isDarkSurface
                          ? 'border-[#253247] bg-[#0f1520] text-[#e6edf7]'
                          : isRetro
                            ? 'border-[#b39568] bg-[#fffaf0] text-[#261b10]'
                            : 'border-[#dde3ec] bg-white text-[#152033]'
                      }`}
                    >
                      <option value="all">همه کالاها ({toPersianDigits(byItem.length)})</option>
                      {byItem.map((it) => (
                        <option key={it.u} value={it.u}>
                          {it.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* KPI Summary Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            <div className={`min-w-0 ${rCard} border p-3 ${boxCls}`}>
              <div className={`text-xs font-semibold ${mutedTextCls}`}>
                {dateRange === 'all' ? 'سود / زیان محقق' : 'سود محقق بازه'}
              </div>
              <div
                className={`mt-1 break-words text-xs sm:text-base font-extrabold tabular-nums ${
                  stats.totalPnl >= 0
                    ? isDarkSurface
                      ? 'text-[#4ade80]'
                      : 'text-[#15803d]'
                    : isDarkSurface
                      ? 'text-[#f87171]'
                      : 'text-[#b91c1c]'
                }`}
              >
                {effectiveMetric === 'gold' && stats.totalGoldEq750 != null
                  ? formatGoldGrams(stats.totalGoldEq750, true)
                  : formatMoney(stats.totalPnl, unitLabel, true)}
              </div>
              <div className={`mt-0.5 text-[11px] ${mutedTextCls}`}>
                {effectiveMetric === 'gold' && stats.totalGoldEq750 != null
                  ? `${formatMoney(stats.totalPnl, unitLabel, true)}${stats.marginPct != null ? ` · حاشیه ${formatPct(stats.marginPct)}` : ''}`
                  : stats.marginPct != null
                    ? `حاشیه سود: ${formatPct(stats.marginPct)}`
                    : `${toPersianDigits(stats.totalTrades)} معامله`}
              </div>
            </div>

            <div className={`min-w-0 ${rCard} border p-3 ${boxCls}`}>
              <div className={`text-xs font-semibold ${mutedTextCls}`}>
                سود / زیان شناور (نرخ روز)
              </div>
              <div
                className={`mt-1 break-words text-xs sm:text-base font-extrabold tabular-nums ${
                  !stats.hasOpen || (stats.unrealized == null)
                    ? ''
                    : stats.unrealized >= 0
                      ? isDarkSurface
                        ? 'text-[#4ade80]'
                        : 'text-[#15803d]'
                      : isDarkSurface
                        ? 'text-[#f87171]'
                        : 'text-[#b91c1c]'
                }`}
              >
                {!stats.hasOpen
                  ? effectiveMetric === 'gold'
                    ? '۰ گرم ۷۵۰'
                    : formatMoney(0, unitLabel)
                  : stats.unrealized == null || (!stats.hasAllPriced && stats.unrealized === 0)
                    ? 'نرخ روز ثبت نشده'
                    : effectiveMetric === 'gold' && stats.unrealizedGoldEq750 != null
                      ? formatGoldGrams(stats.unrealizedGoldEq750, true)
                      : formatMoney(stats.unrealized, unitLabel, true)}
              </div>
              <div className={`mt-0.5 text-[11px] ${mutedTextCls}`}>
                {!stats.hasOpen
                  ? 'بدون پوزیشن باز'
                  : !stats.hasAllPriced
                    ? 'برخی اقلام بدون نرخ روز'
                    : effectiveMetric === 'gold' && stats.unrealized != null
                      ? formatMoney(stats.unrealized, unitLabel, true)
                      : 'ارزش‌گذاری لحظه‌ای مانده باز'}
              </div>
            </div>

            <div className={`min-w-0 ${rCard} border p-3 ${boxCls}`}>
              <div className={`text-xs font-semibold ${mutedTextCls}`}>
                {dateRange === 'all' ? 'سود خالص کل (محقق + شناور)' : 'جمع خرید و فروش بازه'}
              </div>
              {dateRange === 'all' ? (
                <>
                  <div
                    className={`mt-1 break-words text-xs sm:text-base font-extrabold tabular-nums ${
                      stats.combinedTotalPnl >= 0
                        ? isDarkSurface
                          ? 'text-[#4ade80]'
                          : 'text-[#15803d]'
                        : isDarkSurface
                          ? 'text-[#f87171]'
                          : 'text-[#b91c1c]'
                    }`}
                  >
                    {effectiveMetric === 'gold' && stats.combinedGoldEq750 != null
                      ? formatGoldGrams(stats.combinedGoldEq750, true)
                      : formatMoney(stats.combinedTotalPnl, unitLabel, true)}
                  </div>
                  <div className={`mt-0.5 text-[11px] ${mutedTextCls}`}>
                    {effectiveMetric === 'gold' && stats.combinedGoldEq750 != null
                      ? formatMoney(stats.combinedTotalPnl, unitLabel, true)
                      : activeItemMeta
                        ? `خالص: ${activeItemMeta.netQFmt}`
                        : totals?.netTotalGoldEq750 != null && Number.isFinite(totals.netTotalGoldEq750)
                          ? `معادل ${formatGoldGrams(totals.netTotalGoldEq750, true)} (به مظنه مرجع)`
                          : totals?.hasWeightActivity
                            ? Math.abs(weightNetEq) < 1e-9
                              ? 'خالص کالایی: ۰ گرم ۷۵۰ (تسویه)'
                              : `خالص کالایی: \u2066${weightNetEq > 0 ? '+' : '−'}${toPersianDigits(
                                  Math.abs(weightNetEq).toLocaleString('en-US', { maximumFractionDigits: 3 })
                                )}\u2069 گرم ۷۵۰`
                            : `${toPersianDigits(stats.totalTrades)} معامله قیمت‌گذاری‌شده`}
                  </div>
                </>
              ) : (
                <>
                  <div className="mt-1 break-words text-xs sm:text-base font-extrabold tabular-nums">
                    {formatMoney(stats.windowSell + stats.windowBuy, unitLabel)}
                  </div>
                  <div className={`mt-0.5 text-[11px] ${mutedTextCls}`}>
                    {toPersianDigits(stats.totalTrades)} معامله در {toPersianDigits(series.length)}{' '}
                    {granularity === 'month' ? 'ماه' : 'روز'}
                  </div>
                </>
              )}
            </div>

            <div className={`min-w-0 ${rCard} border p-3 ${boxCls}`}>
              <div className={`text-xs font-semibold ${mutedTextCls}`}>
                بهترین و{' '}
                {stats.worst && stats.worst.pnl >= 0 && series.length > 1
                  ? 'کم‌سودترین'
                  : 'ضعیف‌ترین'}{' '}
                {granularity === 'month' ? 'ماه' : 'روز'}
              </div>
              {stats.best ? (
                <>
                  <div
                    className={`mt-1 break-words text-xs sm:text-base font-extrabold tabular-nums ${
                      stats.best.pnl >= 0
                        ? isDarkSurface
                          ? 'text-[#4ade80]'
                          : 'text-[#15803d]'
                        : isDarkSurface
                          ? 'text-[#f87171]'
                          : 'text-[#b91c1c]'
                    }`}
                  >
                    {formatMoney(stats.best.pnl, unitLabel, true)}
                  </div>
                  <div className={`mt-0.5 text-[11px] truncate ${mutedTextCls}`}>
                    {stats.best.label}
                    {stats.worst && series.length > 1
                      ? ` · پایین‌ترین: ${formatMoney(stats.worst.pnl, unitLabel, true)}`
                      : ' · تنها یک بازه ثبت شده'}
                  </div>
                </>
              ) : (
                <div className="mt-1 text-sm font-bold">—</div>
              )}
            </div>
          </div>

          {/* Rates Freshness / Quick Sync Strip */}
          {onSyncRatesFromTrades &&
            ((totals && totals.hasAnyOpenPosition && !totals.hasAllOpenPriced) || data?.ratesStale) && (
              <div
                className={`no-print ${rCard} border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                  isDarkSurface
                    ? 'border-[#b45309]/60 bg-[#451a03]/30 text-[#fde68a]'
                    : 'border-[#f59e0b]/60 bg-[#fffbeb] text-[#92400e]'
                }`}
              >
                <span>
                  {totals && totals.hasAnyOpenPosition && !totals.hasAllOpenPriced
                    ? 'برای محاسبه سود شناور همه پوزیشن‌های باز، نرخ روز تکمیل نشده است.'
                    : 'نرخ روز بیش از ۲۴ ساعت است که به‌روزرسانی نشده و ممکن است قدیمی باشد.'}
                </span>
                <button
                  type="button"
                  onClick={onSyncRatesFromTrades}
                  className={`min-h-[32px] ${rCtrl} border px-3 py-1 text-xs font-bold cursor-pointer ${
                    isDarkSurface
                      ? 'border-[#f59e0b] bg-[#b45309] text-white hover:bg-[#d97706]'
                      : 'border-[#d97706] bg-[#d97706] text-white hover:bg-[#b45309]'
                  }`}
                >
                  بروزرسانی نرخ روز از آخرین معاملات
                </button>
              </div>
            )}

          {/* Variable Two-Sided Trade Weight Profit Strip (if any) */}
          {totals && totals.duoVarCount > 0 && viewMode !== 'breakdown' && effectiveUnit === 'all' && dateRange === 'all' && (
            <div
              className={`${rCard} border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${boxCls}`}
            >
              <span>
                <strong>معاملات دوطرفه متغیر ({toPersianDigits(totals.duoVarCount)} مورد):</strong>{' '}
                {totals.duoWeightEq750 !== undefined && Math.abs(totals.duoWeightEq750) > 1e-9
                  ? `تفاوت کالایی معادل ۷۵۰: \u2066${totals.duoWeightEq750 > 0 ? '+' : '−'}${toPersianDigits(
                      Math.abs(totals.duoWeightEq750).toLocaleString('en-US', { maximumFractionDigits: 3 })
                    )}\u2069 گرم`
                  : hasNonZeroDuoByUnit
                    ? 'دارای تفاوت کالایی غیرطلایی (جزئیات در گزارش تراز)'
                    : 'تراز کالایی متعادل'}
              </span>
              {totals.duoMoneyProfitIrr !== 0 && (
                <span className="font-bold tabular-nums">
                  تفاوت پولی: {formatMoney(Math.round(totals.duoMoneyProfitIrr / div), unitLabel, true)}
                </span>
              )}
            </div>
          )}

          {/* Main View Content */}
          {viewMode === 'cardex' ? (
            <div className={`${rCard} border p-3 sm:p-4 ${boxCls}`}>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-extrabold">
                  کاردکس ریز محاسبه سود (میانگین موزون)
                  {activeItemMeta ? ` · ${activeItemMeta.name}` : ''}
                </h3>
                <span className={`text-xs ${mutedTextCls}`}>
                  جدیدترین معاملات قیمت‌گذاری‌شده و اثر دقیق هر ردیف روی سود محقق
                </span>
              </div>
              {(() => {
                const rawCardex = data?.cardex ?? [];
                const todayKey = data?.todayJalali || '';
                const todayYear = /^\d{4}/.test(todayKey) ? todayKey.slice(0, 4) : '';
                const todayDays =
                  (todayKey ? jalaliKeyToEpochDays(todayKey, false) : null) ??
                  Math.floor(Date.now() / 86400000);
                const filteredCardex = rawCardex.filter((st) => {
                  if (effectiveUnit !== 'all' && st.u !== effectiveUnit) return false;
                  if (dateRange === 'all') return true;
                  if (dateRange === 'year' && todayYear) {
                    return String(st.dateIso || '').startsWith(`${todayYear}/`);
                  }
                  const spanDays = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 90;
                  const cutoffDays = todayDays - (spanDays - 1);
                  const dDays = jalaliKeyToEpochDays(st.dateIso, false);
                  return dDays == null ? true : dDays >= cutoffDays && dDays <= todayDays;
                });
                if (filteredCardex.length === 0) {
                  return (
                    <p className={`py-8 text-center text-xs ${mutedTextCls}`}>
                      معامله قیمت‌گذاری‌شده‌ای برای نمایش در کاردکس وجود ندارد.
                    </p>
                  );
                }
                return (
                  <>
                    <div className="md:hidden space-y-2">
                      {filteredCardex.map((st) => {
                        const dPnl = Math.round(st.deltaPnlIrr / div);
                        const dGold = st.deltaGoldEq750;
                        const hasGoldDelta = dGold != null && Number.isFinite(dGold) && Math.abs(dGold) >= 0.0005;
                        const goldFmt = hasGoldDelta
                          ? `\u2066${dGold > 0 ? '+' : '−'}${toPersianDigits(Math.abs(dGold).toLocaleString('en-US', { maximumFractionDigits: 3 }))}\u2069 گرم ۷۵۰`
                          : null;
                        return (
                          <div
                            key={st.id}
                            className={`rounded-lg border p-2.5 text-xs tabular-nums ${
                              isDarkSurface
                                ? 'border-[#253247] bg-[#0f172a]/50'
                                : isRetro
                                  ? 'border-[#d3be94] bg-[#faf2df]'
                                  : 'border-[#e2e8f0] bg-[#f8fafc]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="font-bold">{st.personName}</div>
                                <div className={`text-[11px] ${mutedTextCls}`}>
                                  {toPersianDigits(st.dateIso)} · سند {st.doc}
                                </div>
                              </div>
                              <div className="text-left">
                                <span className={st.isBuy ? 'font-bold text-[#10b981]' : 'font-bold text-[#f59e0b]'}>
                                  {st.kindLabel}
                                </span>
                                <div className={`text-[11px] ${mutedTextCls}`}>{st.unitName}</div>
                              </div>
                            </div>
                            <div className={`mt-2 grid grid-cols-2 gap-2 border-t pt-2 ${isDarkSurface ? 'border-[#1e293b]' : 'border-[#e2e8f0]'}`}>
                              <div>
                                <div className={`text-[10px] ${mutedTextCls}`}>مقدار / نرخ</div>
                                <div className="font-semibold">{st.qtyFmt}</div>
                                <div className={`text-[11px] ${mutedTextCls}`}>
                                  {st.mazanehIrr && st.mazanehIrr > 0
                                    ? `مظنه ${formatMoney(Math.round(st.mazanehIrr / div), unitLabel)}`
                                    : `فی ${formatMoney(Math.round(st.rateIrr / div), unitLabel)}`}
                                </div>
                              </div>
                              <div>
                                <div className={`text-[10px] ${mutedTextCls}`}>میانگین بعد</div>
                                <div>{formatMoney(Math.round(st.avgAfterIrr / div), unitLabel)}</div>
                                <div className={`text-[11px] ${mutedTextCls}`}>مانده: {st.netQAfterFmt}</div>
                              </div>
                            </div>
                            <div className={`mt-2 flex items-center justify-between gap-2 border-t pt-2 ${isDarkSurface ? 'border-[#1e293b]' : 'border-[#e2e8f0]'}`}>
                              <span className={`text-[11px] ${mutedTextCls}`}>{st.reasonLabel || 'اثر سود / زیان'}</span>
                              {dPnl !== 0 ? (
                                <div
                                  className={`text-left font-extrabold ${
                                    dPnl > 0
                                      ? isDarkSurface ? 'text-[#4ade80]' : 'text-[#15803d]'
                                      : isDarkSurface ? 'text-[#f87171]' : 'text-[#b91c1c]'
                                  }`}
                                >
                                  {goldFmt && <div>{goldFmt}</div>}
                                  <div className={goldFmt ? `text-[11px] font-semibold ${mutedTextCls}` : ''}>
                                    {formatMoney(dPnl, unitLabel, true)}
                                  </div>
                                </div>
                              ) : (
                                <span className={`text-[11px] ${mutedTextCls}`}>—</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden md:block">
                      <table className="w-full text-xs sm:text-sm border-collapse tabular-nums">
                      <thead>
                        <tr
                          className={`border-b text-right ${
                            isDarkSurface ? 'border-[#253247] text-[#94a3b8]' : 'border-[#e2e8f0] text-[#64748b]'
                          }`}
                        >
                          <th className="py-2 px-2 font-bold">تاریخ / سند</th>
                          <th className="py-2 px-2 font-bold">طرف حساب</th>
                          <th className="py-2 px-2 font-bold">عملیات / کالا</th>
                          <th className="py-2 px-2 font-bold">مقدار / نرخ</th>
                          <th className="py-2 px-2 font-bold">میانگین بعد</th>
                          <th className="py-2 px-2 font-bold">سود وزنی (۷۵۰) / مبلغ</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredCardex.map((st) => {
                          const dPnl = Math.round(st.deltaPnlIrr / div);
                          const dGold = st.deltaGoldEq750;
                          const hasGoldDelta = dGold != null && Number.isFinite(dGold) && Math.abs(dGold) >= 0.0005;
                          const goldFmt = hasGoldDelta
                            ? `\u2066${dGold > 0 ? '+' : '−'}${toPersianDigits(Math.abs(dGold).toLocaleString('en-US', { maximumFractionDigits: 3 }))}\u2069 گرم ۷۵۰`
                            : null;
                          return (
                            <tr
                              key={st.id}
                              className={`border-b last:border-b-0 ${
                                isDarkSurface ? 'border-[#1e293b]' : 'border-[#f1f5f9]'
                              }`}
                            >
                              <td className="py-2 px-2">
                                <div className="font-bold">{toPersianDigits(st.dateIso)}</div>
                                <div className={`text-[11px] ${mutedTextCls}`}>سند {st.doc}</div>
                              </td>
                              <td className="py-2 px-2 font-semibold">{st.personName}</td>
                              <td className="py-2 px-2">
                                <span className={st.isBuy ? 'font-bold text-[#10b981]' : 'font-bold text-[#f59e0b]'}>
                                  {st.kindLabel}
                                </span>
                                <div className={`text-[11px] ${mutedTextCls}`}>{st.unitName}</div>
                              </td>
                              <td className="py-2 px-2">
                                <div className="font-semibold">{st.qtyFmt}</div>
                                <div className={`text-[11px] ${mutedTextCls}`}>
                                  {st.mazanehIrr && st.mazanehIrr > 0
                                    ? `مظنه ${formatMoney(Math.round(st.mazanehIrr / div), unitLabel)}`
                                    : `فی ${formatMoney(Math.round(st.rateIrr / div), unitLabel)}`}
                                </div>
                              </td>
                              <td className="py-2 px-2">
                                <div>{formatMoney(Math.round(st.avgAfterIrr / div), unitLabel)}</div>
                                <div className={`text-[11px] ${mutedTextCls}`}>مانده: {st.netQAfterFmt}</div>
                              </td>
                              <td
                                className={`py-2 px-2 font-extrabold ${
                                  dPnl > 0
                                    ? isDarkSurface
                                      ? 'text-[#4ade80]'
                                      : 'text-[#15803d]'
                                    : dPnl < 0
                                      ? isDarkSurface
                                        ? 'text-[#f87171]'
                                        : 'text-[#b91c1c]'
                                      : mutedTextCls
                                }`}
                              >
                                {dPnl !== 0 ? (
                                  <div>
                                    {goldFmt && <div>{goldFmt}</div>}
                                    <div className={goldFmt ? `text-[11px] font-semibold ${mutedTextCls}` : ''}>
                                      {formatMoney(dPnl, unitLabel, true)}
                                    </div>
                                    {st.reasonLabel && (
                                      <div className={`text-[10px] font-normal ${mutedTextCls}`}>{st.reasonLabel}</div>
                                    )}
                                  </div>
                                ) : (
                                  <span className={`text-[11px] font-normal ${mutedTextCls}`}>
                                    {st.reasonLabel || '—'}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : viewMode === 'breakdown' ? (
            <div className="space-y-3">
              {/* Breakdown by Item */}
              <div className={`${rCard} border p-3 sm:p-4 ${boxCls}`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-extrabold">تفکیک سودآوری بر اساس کالا و واحد</h3>
                  <span className={`text-xs ${mutedTextCls}`}>
                    برای مشاهده نمودار هر کالا روی ردیف آن بزنید
                  </span>
                </div>
                {byItem.length === 0 ? (
                  <p className={`py-6 text-center text-xs ${mutedTextCls}`}>
                    هنوز معامله قیمت‌گذاری‌شده‌ای ثبت نشده است.
                  </p>
                ) : (
                  <>
                    <div className="md:hidden space-y-2">
                      {byItem.map((it) => {
                        const realVal = Math.round(it.realizedIrr / div);
                        const unrlVal = it.unrealizedIrr == null ? null : Math.round(it.unrealizedIrr / div);
                        const totVal = Math.round(it.totalIrr / div);
                        const volVal = Math.round((it.buyIrr + it.sellIrr + it.cvIrr) / div);
                        return (
                          <div
                            key={it.u}
                            onClick={() => {
                              setSelectedUnit(it.u);
                              setViewMode('pnl');
                            }}
                            className={`cursor-pointer rounded-lg border p-2.5 text-xs tabular-nums transition-colors ${
                              isDarkSurface
                                ? 'border-[#253247] bg-[#0f172a]/50 hover:bg-white/[0.04]'
                                : isRetro
                                  ? 'border-[#d3be94] bg-[#faf2df] hover:bg-[#efe3c8]/60'
                                  : 'border-[#e2e8f0] bg-[#f8fafc] hover:bg-[#f1f5f9]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold">{it.name}</span>
                              <span className={`font-extrabold ${totVal >= 0 ? (isDarkSurface ? 'text-[#4ade80]' : 'text-[#15803d]') : (isDarkSurface ? 'text-[#f87171]' : 'text-[#b91c1c]')}`}>
                                {formatMoney(totVal, unitLabel, true)}
                              </span>
                            </div>
                            <div className={`mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t pt-2 ${isDarkSurface ? 'border-[#1e293b]' : 'border-[#e2e8f0]'}`}>
                              <div>
                                <div className={`text-[10px] ${mutedTextCls}`}>مانده خالص</div>
                                <div className="font-semibold">{it.netQFmt}</div>
                              </div>
                              <div>
                                <div className={`text-[10px] ${mutedTextCls}`}>حجم معامله</div>
                                <div className="font-semibold">{formatMoney(volVal, unitLabel)}</div>
                              </div>
                              <div>
                                <div className={`text-[10px] ${mutedTextCls}`}>سود محقق</div>
                                <div className={`font-bold ${realVal >= 0 ? (isDarkSurface ? 'text-[#4ade80]' : 'text-[#15803d]') : (isDarkSurface ? 'text-[#f87171]' : 'text-[#b91c1c]')}`}>
                                  {it.realizedGoldEq750 != null && <div>{formatGoldGrams(it.realizedGoldEq750, true)}</div>}
                                  <div className={it.realizedGoldEq750 != null ? `text-[11px] font-medium ${mutedTextCls}` : ''}>
                                    {formatMoney(realVal, unitLabel, true)}
                                  </div>
                                </div>
                              </div>
                              <div>
                                <div className={`text-[10px] ${mutedTextCls}`}>سود شناور</div>
                                <div>
                                  {it.netQ === 0 ? (
                                    <span className={mutedTextCls}>۰ (بسته)</span>
                                  ) : unrlVal == null ? (
                                    <span className={mutedTextCls}>بدون نرخ</span>
                                  ) : (
                                    <span className={`font-semibold ${unrlVal >= 0 ? (isDarkSurface ? 'text-[#4ade80]' : 'text-[#15803d]') : (isDarkSurface ? 'text-[#f87171]' : 'text-[#b91c1c]')}`}>
                                      {formatMoney(unrlVal, unitLabel, true)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="hidden md:block">
                      <table className="w-full text-xs sm:text-sm border-collapse tabular-nums">
                      <thead>
                        <tr
                          className={`border-b text-right ${
                            isDarkSurface ? 'border-[#253247] text-[#94a3b8]' : 'border-[#e2e8f0] text-[#64748b]'
                          }`}
                        >
                          <th className="py-2 px-2 font-bold">کالا</th>
                          <th className="py-2 px-2 font-bold">مانده خالص</th>
                          <th className="py-2 px-2 font-bold">حجم خرید و فروش</th>
                          <th className="py-2 px-2 font-bold">سود محقق (حاشیه)</th>
                          <th className="py-2 px-2 font-bold">سود شناور</th>
                          <th className="py-2 px-2 font-bold">جمع کل</th>
                        </tr>
                      </thead>
                      <tbody>
                        {byItem.map((it) => {
                          const realVal = Math.round(it.realizedIrr / div);
                          const unrlVal = it.unrealizedIrr == null ? null : Math.round(it.unrealizedIrr / div);
                          const totVal = Math.round(it.totalIrr / div);
                          const volVal = Math.round((it.buyIrr + it.sellIrr + it.cvIrr) / div);
                          return (
                            <tr
                              key={it.u}
                              onClick={() => {
                                setSelectedUnit(it.u);
                                setViewMode('pnl');
                              }}
                              className={`border-b last:border-b-0 cursor-pointer transition-colors ${
                                isDarkSurface
                                  ? 'border-[#253247] hover:bg-white/[0.04]'
                                  : isRetro
                                    ? 'border-[#d3be94] hover:bg-[#efe3c8]/60'
                                    : 'border-[#e2e8f0] hover:bg-[#f8fafc]'
                              }`}
                            >
                              <td className="py-2.5 px-2 font-bold">{it.name}</td>
                              <td className="py-2.5 px-2">{it.netQFmt}</td>
                              <td className="py-2.5 px-2">{formatMoney(volVal, unitLabel)}</td>
                              <td
                                className={`py-2.5 px-2 font-bold ${
                                  realVal >= 0
                                    ? isDarkSurface
                                      ? 'text-[#4ade80]'
                                      : 'text-[#15803d]'
                                    : isDarkSurface
                                      ? 'text-[#f87171]'
                                      : 'text-[#b91c1c]'
                                }`}
                              >
                                {it.realizedGoldEq750 != null && (
                                  <div>{formatGoldGrams(it.realizedGoldEq750, true)}</div>
                                )}
                                <div className={it.realizedGoldEq750 != null ? `text-[11px] font-medium ${mutedTextCls}` : ''}>
                                  {formatMoney(realVal, unitLabel, true)}
                                  {it.marginPct != null && (
                                    <span className={`ms-1 text-[11px] font-medium ${mutedTextCls}`}>
                                      ({formatPct(it.marginPct)})
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5 px-2">
                                {it.netQ === 0 ? (
                                  <span className={mutedTextCls}>۰ (بسته)</span>
                                ) : unrlVal == null ? (
                                  <span className={mutedTextCls}>بدون نرخ</span>
                                ) : (
                                  <span
                                    className={`font-semibold ${
                                      unrlVal >= 0
                                        ? isDarkSurface
                                          ? 'text-[#4ade80]'
                                          : 'text-[#15803d]'
                                        : isDarkSurface
                                          ? 'text-[#f87171]'
                                          : 'text-[#b91c1c]'
                                    }`}
                                  >
                                    {formatMoney(unrlVal, unitLabel, true)}
                                  </span>
                                )}
                              </td>
                              <td
                                className={`py-2.5 px-2 font-extrabold ${
                                  totVal >= 0
                                    ? isDarkSurface
                                      ? 'text-[#4ade80]'
                                      : 'text-[#15803d]'
                                    : isDarkSurface
                                      ? 'text-[#f87171]'
                                      : 'text-[#b91c1c]'
                                }`}
                              >
                                {formatMoney(totVal, unitLabel, true)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    </div>
                  </>
                )}
              </div>

              {/* Breakdown by Person */}
              <div className={`${rCard} border p-3 sm:p-4 ${boxCls}`}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm sm:text-base font-extrabold">پُرسودترین و پُرحجم‌ترین طرف‌های حساب</h3>
                  <span className={`text-xs ${mutedTextCls}`}>
                    {toPersianDigits(byPerson.length)} طرف معامله
                  </span>
                </div>
                {byPerson.length === 0 ? (
                  <p className={`py-6 text-center text-xs ${mutedTextCls}`}>
                    هنوز معامله‌ای با طرف‌های حساب ثبت نشده است.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {visiblePeople.map((p) => {
                      const pnlVal = Math.round(p.realizedIrr / div);
                      const buyVal = Math.round(p.buyIrr / div);
                      const sellVal = Math.round(p.sellIrr / div);
                      const cvVal = Math.round((p.cvIrr ?? 0) / div);
                      const pctWidth = Math.min(100, Math.max(4, Math.round((Math.abs(pnlVal) / maxPersonMag) * 100)));
                      return (
                        <div
                          key={p.id}
                          className={`rounded-lg border p-2.5 ${
                            isDarkSurface
                              ? 'border-[#253247] bg-[#0f172a]/50'
                              : isRetro
                                ? 'border-[#d3be94] bg-[#faf2df]'
                                : 'border-[#e2e8f0] bg-[#f8fafc]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                            <div className="flex items-center gap-2 font-bold">
                              <span>{p.name}</span>
                              <span className={`text-[11px] font-normal ${mutedTextCls}`}>
                                ({p.roleLabel} · {toPersianDigits(p.trades)} معامله)
                              </span>
                            </div>
                            <div
                              className={`font-extrabold tabular-nums ${
                                pnlVal >= 0
                                  ? isDarkSurface
                                    ? 'text-[#4ade80]'
                                    : 'text-[#15803d]'
                                  : isDarkSurface
                                    ? 'text-[#f87171]'
                                    : 'text-[#b91c1c]'
                              }`}
                            >
                              {formatMoney(pnlVal, unitLabel, true)}
                              {p.marginPct != null && (
                                <span className={`ms-1.5 text-[11px] font-medium ${mutedTextCls}`}>
                                  ({formatPct(p.marginPct)})
                                </span>
                              )}
                            </div>
                          </div>
                          <div className={`mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] tabular-nums ${mutedTextCls}`}>
                            {buyVal > 0 && <span>خرید: {formatMoney(buyVal, unitLabel)}</span>}
                            {sellVal > 0 && <span>فروش: {formatMoney(sellVal, unitLabel)}</span>}
                            {cvVal > 0 && <span>تبدیل: {formatMoney(cvVal, unitLabel)}</span>}
                          </div>
                          <div
                            className={`mt-2 h-1.5 w-full overflow-hidden rounded-full ${
                              isDarkSurface ? 'bg-[#1e293b]' : 'bg-[#e2e8f0]'
                            }`}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pctWidth}%`,
                                backgroundColor: pnlVal >= 0 ? profitColor : lossColor,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Chart Panel (PnL Trend OR Buy vs Sell Volume) */
            <div className={`${rCard} border p-3 sm:p-4 ${boxCls}`}>
              {series.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <BarChart3
                    className={`h-10 w-10 mb-3 ${isDarkSurface ? 'text-[#475569]' : 'text-[#94a3b8]'}`}
                    aria-hidden="true"
                  />
                  <div className="text-sm sm:text-base font-bold">
                    {dateRange === 'all' && effectiveUnit === 'all'
                      ? `هنوز معامله خرید، فروش یا تسویه به نرخی برای «${data.shopName}» ثبت نشده است`
                      : 'در بازه یا کالای انتخاب‌شده معامله‌ای یافت نشد'}
                  </div>
                  <p className={`mt-1.5 max-w-md text-xs leading-6 ${mutedTextCls}`}>
                    {dateRange === 'all' && effectiveUnit === 'all'
                      ? 'پس از ثبت معاملات خرید و فروش کالاهای طلا، سکه یا حواله، سود و زیان محقق به‌صورت خودکار در بازه روزانه و ماهانه رسم می‌شود.'
                      : 'می‌توانید بازه زمانی را روی «همه» بگذارید یا کالای دیگری را انتخاب کنید.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      if (dateRange !== 'all' || effectiveUnit !== 'all') {
                        setDateRange('all');
                        setSelectedUnit('all');
                      } else {
                        onClose();
                      }
                    }}
                    className={`no-print mt-4 inline-flex min-h-[44px] items-center rounded-lg px-4 text-sm font-bold cursor-pointer active:scale-[0.98] ${
                      isDarkSurface ? 'bg-[#dfe5ee] hover:bg-white text-[#0f172a]' : 'bg-[#fb8c00] hover:bg-[#ea7f00] text-[#141920]'
                    }`}
                  >
                    {dateRange !== 'all' || effectiveUnit !== 'all'
                      ? 'نمایش همه بازه‌ها و کالاها'
                      : 'بازگشت و ثبت معامله'}
                  </button>
                </div>
              ) : (
                <>
                  <div dir="ltr" className="h-[220px] sm:h-[310px] lg:h-[350px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      {viewMode === 'pnl' ? (
                        <ComposedChart data={series} margin={{ top: 12, right: 20, left: 8, bottom: 12 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: axisTickColor, fontSize: 11 }}
                            tickLine={false}
                            tickMargin={6}
                            padding={{ left: 16, right: 16 }}
                            axisLine={{ stroke: gridStroke }}
                            interval="preserveStartEnd"
                            minTickGap={22}
                          />
                          <YAxis
                            tickFormatter={effectiveMetric === 'gold' ? formatCompactGoldAxis : formatCompactAxis}
                            tick={{ fill: axisTickColor, fontSize: 11 }}
                            tickLine={false}
                            tickMargin={6}
                            axisLine={false}
                            width={74}
                          />
                          <ReferenceLine y={0} stroke={zeroLineColor} strokeWidth={1.2} />
                          <Tooltip
                            cursor={{
                              fill: isDarkSurface ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.05)',
                            }}
                            content={
                              <ChartTooltip
                                unitLabel={unitLabel}
                                isDark={isDarkSurface}
                                mode="pnl"
                                metricMode={effectiveMetric}
                              />
                            }
                          />
                          <Bar
                            dataKey={effectiveMetric === 'gold' ? 'pnlGoldEq750' : 'pnl'}
                            name={effectiveMetric === 'gold' ? 'سود/زیان دوره (گرم ۷۵۰)' : 'سود/زیان دوره'}
                            maxBarSize={38}
                            radius={[4, 4, 4, 4]}
                          >
                            {series.map((entry) => (
                              <Cell
                                key={entry.key}
                                fill={(effectiveMetric === 'gold' && entry.pnlGoldEq750 != null ? entry.pnlGoldEq750 : entry.pnl) >= 0 ? profitColor : lossColor}
                              />
                            ))}
                          </Bar>
                          {showCumulative && (
                            <Line
                              type="monotone"
                              dataKey={effectiveMetric === 'gold' ? 'cumGoldEq750' : 'cumPnl'}
                              name={effectiveMetric === 'gold' ? 'روند تجمعی (گرم ۷۵۰)' : 'سود/زیان تجمعی'}
                              stroke={cumColor}
                              strokeWidth={2.5}
                              dot={{ r: 3, fill: cumColor, strokeWidth: 0 }}
                              activeDot={{ r: 5 }}
                            />
                          )}
                        </ComposedChart>
                      ) : (
                        <ComposedChart data={series} margin={{ top: 12, right: 20, left: 8, bottom: 12 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                          <XAxis
                            dataKey="label"
                            tick={{ fill: axisTickColor, fontSize: 11 }}
                            tickLine={false}
                            tickMargin={6}
                            padding={{ left: 16, right: 16 }}
                            axisLine={{ stroke: gridStroke }}
                            interval="preserveStartEnd"
                            minTickGap={22}
                          />
                          <YAxis
                            tickFormatter={formatCompactAxis}
                            tick={{ fill: axisTickColor, fontSize: 11 }}
                            tickLine={false}
                            tickMargin={6}
                            axisLine={false}
                            width={74}
                          />
                          <Tooltip
                            cursor={{
                              fill: isDarkSurface ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.05)',
                            }}
                            content={
                              <ChartTooltip
                                unitLabel={unitLabel}
                                isDark={isDarkSurface}
                                mode="volume"
                                metricMode={effectiveMetric}
                              />
                            }
                          />
                          <Bar dataKey="sell" name="فروش" fill={profitColor} maxBarSize={26} radius={[4, 4, 0, 0]} />
                          <Bar dataKey="buy" name="خرید" fill={buyColor} maxBarSize={26} radius={[4, 4, 0, 0]} />
                        </ComposedChart>
                      )}
                    </ResponsiveContainer>
                  </div>

                  {/* Legend */}
                  <div
                    className={`mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs ${
                      isDarkSurface
                        ? 'border-[#253247] text-[#94a3b8]'
                        : isRetro
                          ? 'border-[#d3be94] text-[#655138]'
                          : 'border-[#e2e8f0] text-[#64748b]'
                    }`}
                  >
                    {viewMode === 'pnl' ? (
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
                    ) : (
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: profitColor }} />
                          <span>حجم فروش</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: buyColor }} />
                          <span>حجم خرید</span>
                        </span>
                      </div>
                    )}
                    <span>محاسبه بر اساس میانگین موزون خرید و فروش هر کالا</span>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
