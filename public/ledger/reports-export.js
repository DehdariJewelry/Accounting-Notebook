// ================= گزارش‌گیری زمانی، خروجی و پشتیبان =================
const endOfDayTs = ts => { const x = new Date(ts); x.setHours(23, 59, 59, 999); return x.getTime(); };
const formatTimeHm = ts => { const x = new Date(ts); return String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); };
const formatJalaliTimestamp = ts => formatJalaliIso(ts) + ' ' + formatTimeHm(ts);

function getWeekRange(ts) {
  const x = new Date(ts);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 1) % 7));
  const a = x.getTime(), y = new Date(a);
  y.setDate(y.getDate() + 6);
  y.setHours(23, 59, 59, 999);
  return [a, y.getTime()];
}

function getMonthRange(ts) {
  const j = getJalaliParts(ts), g = jalaliToGregorian(j[0], j[1], 1), h = jalaliToGregorian(j[0], j[1], getJalaliMonthDays(j[0], j[1]));
  return [new Date(g[0], g[1] - 1, g[2], 0, 0, 0, 0).getTime(), new Date(h[0], h[1] - 1, h[2], 23, 59, 59, 999).getTime()];
}

function parseJalaliDateTime(str, time, end, strictTime) {
  const a = toLatinDigits(str).trim().split(/[\/\-.]/).map(Number);
  if (a.length !== 3 || a.some(isNaN) || !isValidJalaliDate(a[0], a[1], a[2])) return 0;
  const tTrim = toLatinDigits(time || '').trim();
  const q = /^(\d{1,2}):(\d{2})$/.exec(tTrim);
  const ok = !!(q && +q[1] < 24 && +q[2] < 60);
  if (strictTime && tTrim && !ok) return 0;
  const h = ok ? +q[1] : (end ? 23 : 0), m = ok ? +q[2] : (end ? 59 : 0);
  const g = jalaliToGregorian(a[0], a[1], a[2]), x = new Date(g[0], g[1] - 1, g[2], h, m, end ? 59 : 0, end ? 999 : 0);
  return isNaN(x) ? 0 : x.getTime();
}

const REPORT_PERIODS = { rep: { k: 'day', a: null }, pst: { k: 'all', a: null } };

function getPeriodRange(o) {
  const A = o.a == null ? Date.now() : o.a;
  if (o.k === 'day') return [startOfDayTs(A), endOfDayTs(A)];
  if (o.k === 'week') return getWeekRange(A);
  if (o.k === 'month') return getMonthRange(A);
  if (o.k === 'custom') return [o.ca, o.cb];
  return [0, Infinity];
}

function formatPeriodLabel(a, b) {
  if (!isFinite(b) || a === 0) return 'از ابتدا تا امروز';
  return startOfDayTs(a) === startOfDayTs(b)
    ? `${formatJalaliFull(a)}، از ساعت ${toPersianDigits(formatTimeHm(a))} تا ${toPersianDigits(formatTimeHm(b))}`
    : `از ${formatJalaliFull(a)} ساعت ${toPersianDigits(formatTimeHm(a))} تا ${formatJalaliFull(b)} ساعت ${toPersianDigits(formatTimeHm(b))}`;
}

function setPeriodPreset(w, k) {
  const o = REPORT_PERIODS[w];
  if (k === 'custom' && o.k !== 'custom') {
    const r = getPeriodRange(o);
    o.ca = r[0] > 0 ? r[0] : startOfDayTs(Date.now());
    o.cb = isFinite(r[1]) ? r[1] : endOfDayTs(Date.now());
  }
  o.k = k;
  if (k !== 'custom') o.a = null;
  renderApp();
}

function stepReportPeriod(w, d) {
  const o = REPORT_PERIODS[w], r = getPeriodRange(o);
  if (o.k === 'day' || o.k === 'week') {
    const x = new Date(r[0]);
    x.setDate(x.getDate() + d * (o.k === 'day' ? 1 : 7));
    o.a = x.getTime();
  } else if (o.k === 'month') {
    o.a = d < 0 ? r[0] - 1 : r[1] + 1;
  } else if (o.k === 'custom') {
    const n = Math.round((startOfDayTs(o.cb) - startOfDayTs(o.ca)) / 864e5) + 1;
    const shift = t => { const x = new Date(t); x.setDate(x.getDate() + d * n); return x.getTime(); };
    o.ca = shift(o.ca);
    o.cb = shift(o.cb);
  }
  renderApp();
}

function applyCustomPeriod(w) {
  const o = REPORT_PERIODS[w];
  const a = parseJalaliDateTime(byId('pa_' + w).value, byId('pt_' + w).value, 0, true);
  const b = parseJalaliDateTime(byId('pb_' + w).value, byId('pe_' + w).value, 1, true);
  if (!a || !b) return showAlert('تاریخ یا ساعت نامعتبر است. تاریخ را با دکمه «تقویم» انتخاب کنید و ساعت را مثل 14:30 بنویسید.');
  if (a > b) return showAlert('شروع بازه باید قبل از پایان آن باشد.');
  o.ca = a;
  o.cb = b;
  o.k = 'custom';
  renderApp();
}

// دفتر کل زمانی: مانده هر شخص بعد از هر ردیف (به ترتیب تاریخ و ساعت)
function cloneNonZeroMap(o) {
  const r = {};
  for (const k in o) if (o[k]) r[k] = o[k];
  return r;
}

function buildChronologicalLedger(a, b, pid) {
  const cur = {}, open = {}, rows = [], voided = [];
  const sorted = LEDGER_STATE.tx.filter(t => !pid || t.p === pid).sort((x, y) => x.t - y.t || x.id - y.id);
  for (const t of sorted) {
    if (t.t > b) break;
    const o = cur[t.p] || (cur[t.p] = {});
    if (t.t < a) {
      if (isEffectiveTx(t)) o[t.u] = (o[t.u] || 0) + t.v;
      continue;
    }
    if (!(t.p in open)) open[t.p] = cloneNonZeroMap(o);
    if (t.void) { voided.push(t); continue; }
    const ef = isEffectiveTx(t);
    if (ef) o[t.u] = (o[t.u] || 0) + t.v;
    rows.push({ t, ef, after: cloneNonZeroMap(o) });
  }
  return { rows, open, cur, voided };
}

function groupChronologicalLedgerDocs(rows) {
  const byKey = new Map();
  const multiByKey = new Map();
  const bundleByKey = new Map();
  rows.forEach(r => {
    const t = r.t;
    if (typeof isBundleTx === 'function' && isBundleTx(t)) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      let arr = bundleByKey.get(key);
      if (!arr) { arr = []; bundleByKey.set(key, arr); }
      arr.push(r);
    } else if (t.g != null && !(t.d && t.d.adj) && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv')) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      let arr = byKey.get(key);
      if (!arr) { arr = []; byKey.set(key, arr); }
      arr.push(r);
    } else if (typeof isMultiBatchLeg === 'function' ? isMultiBatchLeg(t) : (typeof isMultiMoneyLeg === 'function' && isMultiMoneyLeg(t))) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      let arr = multiByKey.get(key);
      if (!arr) { arr = []; multiByKey.set(key, arr); }
      arr.push(r);
    }
  });

  const docMap = new Map();
  bundleByKey.forEach((arr, key) => {
    const sorted = arr.slice().sort((a, b) => a.t.t - b.t.t || a.t.id - b.t.id);
    const lastRow = sorted[sorted.length - 1];
    docMap.set(key, {
      t: sorted[0].t,
      leg2: null,
      legs: sorted.map(r => r.t),
      isBundle: true,
      ef: sorted.every(r => r.ef),
      partialEf: sorted.some(r => r.ef) && !sorted.every(r => r.ef),
      after: lastRow.after
    });
  });

  byKey.forEach((arr, key) => {
    if (bundleByKey.has(key) || arr.length !== 2) return;
    const primaryRow = arr.find(r => (r.t.u === 'irr' && r.t.d && r.t.d.it) || (r.t.k === 'cv' && !(r.t.d && r.t.d.lg) && r.t.d && r.t.d.tu));
    const secondaryRow = arr.find(r => r !== primaryRow && ((r.t.d && r.t.d.lg) || r.t.u !== 'irr'));
    if (!primaryRow || !secondaryRow) return;
    const lastRow = arr[arr.length - 1];
    docMap.set(key, {
      t: primaryRow.t,
      leg2: secondaryRow.t,
      ef: arr.every(r => r.ef),
      after: lastRow.after
    });
  });

  multiByKey.forEach((arr, key) => {
    if (bundleByKey.has(key) || arr.length <= 1) return;
    if (!arr.every(r => r.t.k === arr[0].t.k)) return;
    const sorted = arr.slice().sort((a, b) => a.t.t - b.t.t || a.t.id - b.t.id);
    const lastRow = sorted[sorted.length - 1];
    docMap.set(key, {
      t: sorted[0].t,
      leg2: null,
      legs: sorted.map(r => r.t),
      ef: sorted.every(r => r.ef),
      partialEf: sorted.some(r => r.ef) && !sorted.every(r => r.ef),
      after: lastRow.after
    });
  });

  const emitted = new Set();
  const docs = [];
  rows.forEach(r => {
    const t = r.t;
    const isBdl = typeof isBundleTx === 'function' && isBundleTx(t);
    const isBatchDoc = typeof isMultiBatchLeg === 'function' ? isMultiBatchLeg(t) : (typeof isMultiMoneyLeg === 'function' && isMultiMoneyLeg(t));
    if (isBdl || (t.g != null && !(t.d && t.d.adj) && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv' || isBatchDoc))) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      const doc = docMap.get(key);
      if (doc) {
        if (!emitted.has(key)) {
          emitted.add(key);
          docs.push(doc);
        }
        return;
      }
    }
    docs.push(r);
  });
  return docs;
}

function formatBalanceLines(sn) {
  return LEDGER_STATE.units.map(u => u[0]).filter(k => sn[k]).map(k => `${formatUnitAmount(sn[k], k)} — ${formatBalanceDirection(sn[k])}`);
}

const makeBalanceCell = sn => {
  const L = formatBalanceLines(sn);
  return L.length ? { x: L.join('\n') } : { x: 'تسویه‌شده (۰)', c: 'm' };
};

function formatWeightSummaryLine(sn) {
  if (!Object.keys(sn).some(k => sn[k] && ['g', 'cb', 'cn', 'cp'].includes(getUnitGroup(k)))) return '';
  const w = computeGoldWeightSummary(sn);
  return `جمع وزنی خالص: ${formatNum(Math.abs(w.g))} گرم${Math.abs(w.g) > 1e-9 ? ' (' + formatBalanceDirection(w.g) + ')' : ''} · معادل ۷۵۰: ${formatNum(Math.abs(w.e))} گرم`;
}

function formatSilverWeightSummaryLine(sn) {
  if (!Object.keys(sn).some(k => sn[k] && getUnitGroup(k) === 'sv')) return '';
  const w = computeSilverWeightSummary(sn);
  return `جمع وزنی خالص نقره: ${formatNum(Math.abs(w.g))} گرم${Math.abs(w.g) > 1e-9 ? ' (' + formatBalanceDirection(w.g) + ')' : ''} · معادل ۹۹۹: ${formatNum(Math.abs(w.e))} گرم`;
}

function formatNetValuationLine(sn) {
  if (!hasAnyMarketRates() || !Object.keys(sn).some(k => sn[k])) return '';
  const x = computeNetValuation(sn);
  return `ارزش خالص با نرخ روز: ${formatUnitAmount(roundMoneyByCurrency(x.v), 'irr')}${Math.abs(x.v) >= 1 ? (x.v > 0 ? ' (به نفع ما)' : ' (به نفع او)') : ' (سر به سر)'}${x.m.length ? ' — بدون نرخ: ' + x.m.join('، ') : ''}`;
}

const getRowTone = t => t.v > 0 ? 'd' : 'c';

function buildStatementTableRowCells(r, withPerson, n) {
  const t = r.t, leg2 = r.leg2 || null, legs = r.legs && r.legs.length > 1 ? r.legs : null;
  const isBdl = !!(r.isBundle && legs);
  const isMultiIrr = !isBdl && !!(legs && !leg2);
  const hasAnyBn = (isBdl || isMultiIrr) ? legs.some(x => x.d && x.d.bn) : !!(t.d && t.d.bn);
  const pendNote = (isBdl || isMultiIrr)
    ? (r.partialEf ? 'بخشی از این سند (چک در انتظار وصول یا برگشت‌خورده) هنوز در مانده لحاظ نشده است' : (hasAnyBn ? 'برگشت‌خورده؛ بدون اثر در مانده' : 'در انتظار وصول؛ بدون اثر در مانده'))
    : (t.d && t.d.bn ? 'برگشت‌خورده؛ بدون اثر در مانده' : 'در انتظار وصول؛ بدون اثر در مانده');
  const descOpts = { customerSafe: !withPerson };
  const hasMultiPieces = !!(t.d && Array.isArray(t.d.gp) && t.d.gp.length);
  const detText = (leg2 || isBdl || isMultiIrr || hasMultiPieces)
    ? buildUnifiedDocDetailLines(t, leg2, legs, descOpts).join('\n')
    : formatTxDescription(t, null, null, descOpts);
  const det = detText + (r.ef ? '' : (detText ? '\n' : '') + pendNote);
  const docTag = 'سند ' + formatTxDocNumber(t);
  const timeCell = toPersianDigits(formatJalaliIso(t.t)) + '\n' + toPersianDigits(formatTimeHm(t.t)) + '\n' + docTag;
  const kindLabel = isBdl ? TX_LABELS.bundle : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'));
  const bundleUnitSums = isBdl && typeof summarizeBundleByUnit === 'function' ? summarizeBundleByUnit(legs) : [];
  const multiUnitSums = isMultiIrr ? summarizeMultiBatchByUnit(legs) : [];
  const amountCell = isBdl
    ? {
        lines: bundleUnitSums.map(us => {
          const sig = us.u === 'irr' ? isSignificantMoney(us.sumSigned) : Math.abs(us.sumSigned) > 0;
          return {
            x: sig ? formatUnitAmount(us.sumSigned, us.u) : `${getUnitMeta(us.u)[1]}: ۰ (تسویه)`,
            c: !r.ef ? 'w' : (!sig ? 'm' : (us.sumSigned > 0 ? 'd' : 'c')),
            b: 1
          };
        })
      }
    : leg2
      ? {
          lines: [
            { x: formatUnitAmount(leg2.v, leg2.u), c: r.ef ? getRowTone(leg2) : 'w', b: 1 },
            { x: formatUnitAmount(t.v, t.u), c: r.ef ? getRowTone(t) : 'w', b: 1 }
          ]
        }
      : isMultiIrr
        ? {
            lines: multiUnitSums.map(us => ({
              x: formatUnitAmount(us.sumSigned, us.u),
              c: r.ef ? (us.sumSigned > 0 ? 'd' : 'c') : 'w',
              b: 1
            })).concat([{ x: 'مجموع ' + toPersianDigits(legs.length) + ' مورد', c: 'm' }])
          }
        : { x: formatUnitAmount(t.v, t.u), c: r.ef ? getRowTone(t) : 'w', b: 1 };
  return [
    withPerson ? { x: timeCell } : { x: toPersianDigits(n) + '\n' + docTag },
    withPerson ? { x: getPersonName(t.p), b: 1 } : { x: toPersianDigits(formatJalaliIso(t.t)) + '\n' + toPersianDigits(formatTimeHm(t.t)) },
    { x: kindLabel, b: 1 },
    amountCell,
    { x: det || '—', c: 'm' },
    makeBalanceCell(r.after)
  ];
}

function countOperationsByKind(rows) {
  const seen = {};
  rows.forEach(r => {
    if (r.ef) {
      const t = r.t;
      const gKey = (t.d && t.d.bundle && t.d.sg != null) ? (t.g + ':' + t.d.sg) : (t.g != null ? t.g : t.id);
      seen[(t.k || '?') + '|' + gKey] = t.k || '?';
    }
  });
  const counts = {};
  Object.keys(seen).forEach(k => {
    const v = seen[k];
    counts[v] = (counts[v] || 0) + 1;
  });
  return counts;
}

function buildExportSpanDates(a, b, rows) {
  const now = Date.now();
  const hasStart = a > 0;
  const hasEnd = isFinite(b);
  const firstTs = hasStart ? a : (rows && rows.length ? rows[0].t.t : now);
  const endTs = hasEnd ? b : now;
  const startShort = hasStart
    ? toPersianDigits(formatJalaliIso(a)) + ' (' + toPersianDigits(formatTimeHm(a)) + ')'
    : (rows && rows.length ? toPersianDigits(formatJalaliIso(firstTs)) + ' (ابتدا)' : 'از ابتدا');
  const endShort = toPersianDigits(formatJalaliIso(endTs)) + ' (' + toPersianDigits(formatTimeHm(endTs)) + ')';
  return {
    startTs: firstTs,
    endTs,
    startShort,
    endShort,
    rangeText: `از ${startShort} تا ${endShort}`,
    startCsv: hasStart ? formatJalaliIso(a) : (rows && rows.length ? formatJalaliIso(firstTs) : formatJalaliIso(now)),
    endCsv: formatJalaliIso(endTs)
  };
}

function buildPeriodReport(a, b, title) {
  const L = buildChronologicalLedger(a, b, 0), R = L.rows, R_DISP = R.slice().reverse(), R_DOC_DISP = groupChronologicalLedgerDocs(R).reverse(), eff = R.filter(r => r.ef), ops = countOperationsByKind(R), act = {};
  R.forEach(r => { act[r.t.p] = 1; });
  const span = buildExportSpanDates(a, b, R);
  const M = { title, sub: ['مغازه: ' + getActiveShop().name, 'بازه: ' + formatPeriodLabel(a, b), 'تاریخ تهیه: ' + formatJalaliFull(Date.now()) + ' ساعت ' + toPersianDigits(formatTimeHm(Date.now()))], blocks: [] };
  const B = M.blocks;

  B.push(
    { t: 'h', x: 'خلاصه' },
    {
      t: 'kv',
      rows: [
        ['بازه زمانی گزارش', span.rangeText],
        ['عملیات انجام‌شده', Object.keys(ops).map(k => (TX_LABELS[k] || k) + ': ' + toPersianDigits(ops[k])).join(' · ') || '—'],
        ['تعداد ردیف‌های حسابداری', toPersianDigits(eff.length)],
        ['اشخاص فعال در بازه', toPersianDigits(Object.keys(act).length)],
        ['ردیف‌های باطل‌شده (نمایش داده نشد)', toPersianDigits(L.voided.length)]
      ]
    }
  );

  const fl = {};
  eff.forEach(r => {
    const t = r.t;
    if (t.k === 'recv' || t.k === 'pay') {
      const o = fl[t.u] || (fl[t.u] = { i: 0, o: 0 });
      if (t.v < 0) o.i -= t.v;
      else o.o += t.v;
    }
  });
  const fk = LEDGER_STATE.units.map(u => u[0]).filter(k => fl[k]);
  if (fk.length) {
    B.push(
      { t: 'h', x: 'گردش دریافت و پرداخت (دریافتی‌ها و پرداختی‌های واقعی)' },
      {
        t: 'tbl',
        cols: [{ h: 'واحد', w: 1.4 }, { h: 'دریافت‌شده', w: 2 }, { h: 'پرداخت‌شده', w: 2 }, { h: 'خالص (دریافتی − پرداختی)', w: 2.2 }],
        rows: fk.map(k => {
          const o = fl[k], n = o.i - o.o;
          return [
            { x: getUnitMeta(k)[1], b: 1 },
            { x: o.i ? formatUnitAmount(o.i, k) : '—', c: 'd' },
            { x: o.o ? formatUnitAmount(o.o, k) : '—', c: 'c' },
            { x: n ? formatUnitAmount(n, k) + (n > 0 ? ' (بیشتر دریافت شد)' : ' (بیشتر پرداخت شد)') : '۰', c: n > 0 ? 'd' : n < 0 ? 'c' : 'm' }
          ];
        })
      }
    );
  }

  const dl = {};
  eff.forEach(r => {
    const t = r.t;
    if (t.u === 'irr' && t.d && t.d.it && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv')) {
      const key = t.k + '|' + t.d.it;
      const o = dl[key] || (dl[key] = { k: t.k, it: t.d.it, n: 0, q: 0, m: 0 });
      o.n++;
      o.q += t.d.q || 0;
      o.m += Math.abs(t.v);
    }
  });
  const dk = Object.keys(dl);
  if (dk.length) {
    B.push(
      { t: 'h', x: 'معاملات (خرید، فروش و تسویه به نرخ)' },
      {
        t: 'tbl',
        cols: [{ h: 'نوع', w: 1.3 }, { h: 'کالا', w: 1.5 }, { h: 'تعداد معامله', w: 1.3 }, { h: 'مقدار', w: 2 }, { h: 'مبلغ کل', w: 2.2 }, { h: 'میانگین قیمت', w: 2.2 }],
        rows: dk.map(key => {
          const o = dl[key], dec = getUnitMeta(o.it)[3];
          return [
            { x: TX_LABELS[o.k], b: 1 },
            { x: o.it === 'g' ? 'طلا (آبشده)' : getUnitMeta(o.it)[1] },
            { x: toPersianDigits(o.n) },
            { x: formatUnitAmount(o.q, o.it) },
            { x: formatUnitAmount(o.m, 'irr'), b: 1 },
            { x: o.q ? formatUnitAmount(Math.round(o.m / (o.q / 10 ** dec)), 'irr') + ' / ' + (dec === 3 ? 'گرم' : 'واحد') : '—', c: 'm' }
          ];
        })
      }
    );
  }

  const nc = {};
  eff.forEach(r => { nc[r.t.u] = (nc[r.t.u] || 0) + r.t.v; });
  const nk = LEDGER_STATE.units.map(u => u[0]).filter(k => nc[k]);
  if (nk.length) {
    B.push(
      { t: 'h', x: 'تغییر خالص حساب اشخاص در این بازه' },
      {
        t: 'tbl',
        cols: [{ h: 'واحد', w: 1.4 }, { h: 'تغییر', w: 2.2 }, { h: 'معنی', w: 4 }],
        rows: nk.map(k => [
          { x: getUnitMeta(k)[1], b: 1 },
          { x: formatUnitAmount(nc[k], k), c: nc[k] > 0 ? 'd' : 'c', b: 1 },
          { x: nc[k] > 0 ? 'اشخاص در مجموع بدهکارتر شدند (طلب ما بیشتر شد)' : 'اشخاص در مجموع بستانکارتر شدند (بدهی ما بیشتر شد)', c: 'm' }
        ])
      }
    );
  }

  B.push({ t: 'h', x: 'ریز اسناد و مانده حساب هر شخص پس از هر سند (جدیدترین در ابتدا)' });
  if (R_DOC_DISP.length) {
    B.push({
      t: 'tbl',
      cols: [{ h: 'زمان / شماره سند', w: 1.25 }, { h: 'شخص', w: 1.3 }, { h: 'نوع', w: 0.95 }, { h: 'مقدار', w: 1.65 }, { h: 'جزئیات', w: 2.1 }, { h: 'مانده حساب شخص پس از این سند', w: 2.7 }],
      rows: R_DOC_DISP.map(r => buildStatementTableRowCells(r, true))
    });
  } else {
    B.push({ t: 'p', x: 'در این بازه تراکنشی ثبت نشده است.', c: 'm' });
  }

  const ap = Object.keys(act).map(Number);
  if (ap.length) {
    B.push(
      { t: 'h', x: `مانده اشخاص فعال (${span.rangeText})` },
      {
        t: 'tbl',
        cols: [{ h: 'طرف حساب', w: 1.5 }, { h: `مانده ابتدا (${span.startShort})`, w: 3 }, { h: `مانده پایان (${span.endShort})`, w: 3 }],
        rows: ap.sort((x, y) => getPersonName(x) < getPersonName(y) ? -1 : 1).map(pid => [
          { x: getPersonName(pid), b: 1 },
          makeBalanceCell(L.open[pid] || {}),
          makeBalanceCell(cloneNonZeroMap(L.cur[pid] || {}))
        ])
      }
    );
  }

  const tot = {};
  Object.keys(L.cur).forEach(pid => {
    const o = L.cur[pid];
    for (const k in o) {
      if (!o[k]) continue;
      const z = tot[k] || (tot[k] = [0, 0]);
      z[o[k] > 0 ? 0 : 1] += o[k];
    }
  });
  const tk = LEDGER_STATE.units.map(u => u[0]).filter(k => tot[k]);
  if (tk.length) {
    B.push(
      { t: 'h', x: `جمع مانده همه اشخاص در پایان بازه (${span.rangeText})` },
      {
        t: 'kv',
        rows: [
          ['طرف حساب / دامنه', { x: `همه اشخاص (${getActiveShop().name})`, b: 1 }],
          ['بازه تاریخ', span.rangeText]
        ]
      },
      {
        t: 'tbl',
        cols: [{ h: 'واحد', w: 1.4 }, { h: 'طلب ما (او به ما بدهکار است)', w: 2.6 }, { h: 'بدهی ما (ما به او بدهکاریم)', w: 2.6 }, { h: 'خالص', w: 2 }],
        rows: tk.map(k => {
          const z = tot[k], n = z[0] + z[1];
          return [
            { x: getUnitMeta(k)[1], b: 1 },
            { x: z[0] ? formatUnitAmount(z[0], k) : '—', c: 'd' },
            { x: z[1] ? formatUnitAmount(z[1], k) : '—', c: 'c' },
            { x: n ? formatUnitAmount(n, k) + (n > 0 ? ' (طلب)' : ' (بدهی)') : '۰', c: n > 0 ? 'd' : n < 0 ? 'c' : 'm' }
          ];
        })
      }
    );
  }
  M.csv = () => {
    const shop = getActiveShop().name;
    const periodTxt = span.startCsv + ' تا ' + span.endCsv;
    const cr = [
      ['ردیف', 'مغازه', 'بازه گزارش', 'تاریخ شمسی', 'ساعت', 'شماره سند', 'طرف حساب', 'نوع عملیات', 'کالا / واحد', 'واحد اندازه‌گیری', 'بدهکار (طلب ما)', 'بستانکار (بدهی ما)', 'مانده واحد پس از ردیف', 'تشخیص مانده', 'شرح']
    ];
    let idx = 0;
    R_DISP.forEach(r => {
      idx++;
      const t = r.t, signedVal = csvFormatValue(t.v, t.u), absVal = Math.abs(signedVal);
      const afUnit = r.after[t.u] || 0;
      const afCsv = afUnit ? csvFormatValue(afUnit, t.u) : 0;
      const bTag = (t.d && t.d.bundle && t.d.bi) ? `[سند چندردیفی · ردیف ${t.d.bi}${t.d.bnTotal ? ' از ' + t.d.bnTotal : ''}] ` : '';
      const det = bTag + csvCleanValue(formatTxDescription(t)) + (r.ef ? '' : ' [' + csvEffectiveLabel(t) + ']');
      cr.push([
        idx, shop, periodTxt, formatJalaliIso(t.t), formatTimeHm(t.t), t.doc || String(t.g || t.id), getPersonName(t.p),
        TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'), getUnitMeta(t.u)[1], csvUnitLabel(t.u),
        r.ef && t.v > 0 ? absVal : 0, r.ef && t.v < 0 ? absVal : 0, afCsv,
        afUnit ? formatBalanceDirection(afUnit) : 'تسویه‌شده', det
      ]);
    });
    tk.forEach(k => {
      idx++;
      const z = tot[k], n = z[0] + z[1];
      cr.push([
        idx, shop, periodTxt, span.endCsv, '-', '-', 'همه اشخاص (' + shop + ')', 'تراز پایان بازه',
        getUnitMeta(k)[1], csvUnitLabel(k), z[0] ? csvFormatValue(z[0], k) : 0, z[1] ? Math.abs(csvFormatValue(z[1], k)) : 0,
        n ? csvFormatValue(n, k) : 0, n ? formatBalanceDirection(n) : 'تسویه‌شده',
        'جمع مانده همه اشخاص (' + periodTxt + ')'
      ]);
    });
    if (!idx) {
      cr.push([1, shop, periodTxt, '-', '-', '-', '-', 'تراکنشی ثبت نشده', '-', '-', 0, 0, 0, 'تسویه‌شده', '']);
    }
    return cr;
  };
  return M;
}

function buildPersonStatementReport(pid, a, b) {
  const L = buildChronologicalLedger(a, b, pid), p = LEDGER_STATE.people.find(x => x.id === pid) || { name: '؟' }, R = L.rows, R_DISP = R.slice().reverse(), R_DOC_DISP = groupChronologicalLedgerDocs(R).reverse();
  const open = cloneNonZeroMap(L.open[pid] !== undefined ? L.open[pid] : (L.cur[pid] || {}));
  const close = cloneNonZeroMap(L.cur[pid] || {});
  const span = buildExportSpanDates(a, b, R);
  const pTitle = p.name + (p.arch ? ' (بایگانی)' : '');
  const M = { title: 'صورت‌حساب — ' + p.name, sub: ['طرف حساب: ' + pTitle, 'مغازه: ' + getActiveShop().name, 'بازه: ' + formatPeriodLabel(a, b), 'تاریخ تهیه: ' + formatJalaliFull(Date.now()) + ' ساعت ' + toPersianDigits(formatTimeHm(Date.now()))], blocks: [] };
  const B = M.blocks;

  B.push({ t: 'h', x: 'مانده ابتدای بازه' });
  const ol = formatBalanceLines(open);
  const openRows = [
    ['طرف حساب', { x: pTitle, b: 1 }],
    ['بازه تاریخ', span.rangeText]
  ].concat(ol.length
    ? ol.map(x => { const q = x.split(' — '); return [q[1] || 'مانده ابتدا', { x: q[0], c: /او به ما/.test(x) ? 'd' : 'c' }]; })
    : [['وضعیت مانده ابتدا', { x: 'تسویه‌شده (۰)', c: 'm' }]]);
  B.push({ t: 'kv', rows: openRows });

  B.push({ t: 'h', x: 'ریز اسناد و مانده حساب پس از هر سند (جدیدترین در ابتدا)' });
  if (R_DOC_DISP.length) {
    B.push({
      t: 'tbl',
      cols: [{ h: 'ردیف / سند', w: 1 }, { h: 'زمان', w: 1.1 }, { h: 'نوع', w: 0.95 }, { h: 'مقدار', w: 1.65 }, { h: 'جزئیات', w: 2.15 }, { h: 'مانده حساب پس از این سند', w: 2.65 }],
      rows: R_DOC_DISP.map((r, i) => buildStatementTableRowCells(r, false, i + 1))
    });
  } else {
    B.push({ t: 'p', x: 'در این بازه تراکنشی ثبت نشده است.', c: 'm' });
  }

  const sm = {};
  R.forEach(r => {
    if (r.ef) {
      const z = sm[r.t.u] || (sm[r.t.u] = [0, 0]);
      z[r.t.v > 0 ? 0 : 1] += r.t.v;
    }
  });
  const sk = LEDGER_STATE.units.map(u => u[0]).filter(k => sm[k]);
  if (sk.length) {
    B.push(
      { t: 'h', x: `جمع گردش بازه (${span.startShort} تا ${span.endShort})` },
      {
        t: 'tbl',
        cols: [{ h: 'واحد', w: 1.4 }, { h: 'افزایش بدهکاری او', w: 2.4 }, { h: 'افزایش بستانکاری او', w: 2.4 }, { h: 'خالص تغییر', w: 2.2 }],
        rows: sk.map(k => {
          const z = sm[k], n = z[0] + z[1];
          return [
            { x: getUnitMeta(k)[1], b: 1 },
            { x: z[0] ? formatUnitAmount(z[0], k) : '—', c: 'd' },
            { x: z[1] ? formatUnitAmount(z[1], k) : '—', c: 'c' },
            { x: n ? formatUnitAmount(n, k) : '۰', c: n > 0 ? 'd' : n < 0 ? 'c' : 'm' }
          ];
        })
      }
    );
  }

  B.push({ t: 'h', x: 'مانده پایان بازه' });
  const cl = formatBalanceLines(close);
  const closeWt = formatWeightSummaryLine(close);
  const closeSvWt = formatSilverWeightSummaryLine(close);
  const closeNv = formatNetValuationLine(close);
  const closeRows = [
    ['طرف حساب', { x: pTitle, b: 1 }],
    ['بازه تاریخ', span.rangeText]
  ].concat(cl.length
    ? cl.map(x => { const q = x.split(' — '); return [q[1] || 'مانده پایان', { x: q[0], c: /او به ما/.test(x) ? 'd' : 'c' }]; })
      .concat(closeWt ? [['وزن', { x: closeWt, c: 'm' }]] : [])
      .concat(closeSvWt ? [['وزن نقره', { x: closeSvWt, c: 'm' }]] : [])
      .concat(closeNv ? [['ارزش‌گذاری', { x: closeNv, c: 'm' }]] : [])
    : [['وضعیت مانده پایان', { x: 'تسویه‌شده (۰)', c: 'm' }]]);
  B.push({ t: 'kv', rows: closeRows });

  if (L.voided.length) B.push({ t: 'p', x: toPersianDigits(L.voided.length) + ' ردیف باطل‌شده در این بازه در بخش «اسناد باطل‌شده» نگهداری می‌شود و در این صورتحساب محاسبه نشد.', c: 'm' });
  if (!isFinite(b) || b >= Date.now()) {
    const ob = computeOpenObligations(pid);
    if (ob.open.length) {
      B.push(
        { t: 'h', x: 'تعهدهای باز' },
        {
          t: 'tbl',
          cols: [{ h: 'تاریخ', w: 1.3 }, { h: 'نوع', w: 1.1 }, { h: 'باقی‌مانده', w: 2.3 }, { h: 'از مقدار اصلی', w: 2.3 }, { h: 'وضعیت', w: 2 }],
          rows: ob.open.map(o => [
            { x: toPersianDigits(formatJalaliIso(o.t.t)) },
            { x: TX_LABELS[o.t.k] || (o.t.v > 0 ? 'پرداخت' : 'دریافت'), b: 1 },
            { x: formatUnitAmount(o.r, o.t.u), c: o.t.v > 0 ? 'd' : 'c', b: 1 },
            { x: formatUnitAmount(o.t.v, o.t.u), c: 'm' },
            { x: o.t.v > 0 ? 'طلب ما' : 'بدهی ما', c: o.t.v > 0 ? 'd' : 'c' }
          ])
        }
      );
    }
  }
  M.csv = () => {
    const shop = getActiveShop().name;
    const periodTxt = span.startCsv + ' تا ' + span.endCsv;
    const cr = [
      ['ردیف', 'مغازه', 'طرف حساب', 'بازه گزارش', 'تاریخ شمسی', 'ساعت', 'شماره سند', 'نوع عملیات', 'کالا / واحد', 'واحد اندازه‌گیری', 'بدهکار (طلب ما)', 'بستانکار (بدهی ما)', 'مانده واحد پس از ردیف', 'تشخیص مانده', 'شرح']
    ];
    let idx = 0;
    const openKeys = LEDGER_STATE.units.map(u => u[0]).filter(k => open[k]);
    openKeys.forEach(k => {
      idx++;
      const v = csvFormatValue(open[k], k);
      cr.push([
        idx, shop, p.name, periodTxt, span.startCsv, '-', '-',
        'مانده ابتدای بازه', getUnitMeta(k)[1], csvUnitLabel(k),
        v > 0 ? v : 0, v < 0 ? Math.abs(v) : 0, v,
        formatBalanceDirection(open[k]), `مانده ابتدای بازه (${periodTxt}) — ${p.name}`
      ]);
    });

    R_DISP.forEach(r => {
      idx++;
      const t = r.t, signedVal = csvFormatValue(t.v, t.u), absVal = Math.abs(signedVal);
      const afUnit = r.after[t.u] || 0;
      const afCsv = afUnit ? csvFormatValue(afUnit, t.u) : 0;
      const bTag = (t.d && t.d.bundle && t.d.bi) ? `[سند چندردیفی · ردیف ${t.d.bi}${t.d.bnTotal ? ' از ' + t.d.bnTotal : ''}] ` : '';
      const det = bTag + csvCleanValue(formatTxDescription(t, null, null, { customerSafe: true })) + (r.ef ? '' : ' [' + csvEffectiveLabel(t) + ']');
      cr.push([
        idx, shop, p.name, periodTxt, formatJalaliIso(t.t), formatTimeHm(t.t), t.doc || String(t.g || t.id),
        TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'),
        getUnitMeta(t.u)[1], csvUnitLabel(t.u),
        r.ef && t.v > 0 ? absVal : 0,
        r.ef && t.v < 0 ? absVal : 0,
        afCsv,
        afUnit ? formatBalanceDirection(afUnit) : 'تسویه‌شده',
        det
      ]);
    });

    const trialKeys = LEDGER_STATE.units.map(u => u[0]).filter(k => open[k] || sm[k] || close[k]);
    trialKeys.forEach(k => {
      idx++;
      const z = sm[k] || [0, 0], cV = close[k] || 0;
      cr.push([
        idx, shop, p.name, periodTxt, span.endCsv, '-', '-',
        'جمع گردش و مانده پایان', getUnitMeta(k)[1], csvUnitLabel(k),
        z[0] ? csvFormatValue(z[0], k) : 0,
        z[1] ? Math.abs(csvFormatValue(z[1], k)) : 0,
        cV ? csvFormatValue(cV, k) : 0,
        cV ? formatBalanceDirection(cV) : 'تسویه‌شده',
        `تراز نهایی واحد (${periodTxt}) — ${p.name}`
      ]);
    });

    if (!idx) {
      cr.push([1, shop, p.name, periodTxt, span.endCsv, '-', '-', 'مانده حساب', 'همه واحدها', '-', 0, 0, 0, 'تسویه‌شده', `حساب تسویه و بدون تراکنش (${periodTxt}) — ${p.name}`]);
    }
    return cr;
  };
  return M;
}

function buildPersonInstantBalanceReport(pid, opts) {
  const options = (opts && typeof opts === 'object') ? opts : {};
  const onlyNonZero = options.onlyNonZero !== undefined
    ? !!options.onlyNonZero
    : (typeof INSTANT_BAL_ONLY_NONZERO !== 'undefined' && !!INSTANT_BAL_ONLY_NONZERO);
  const rawRecent = options.recentCount !== undefined
    ? +options.recentCount
    : (typeof INSTANT_BAL_RECENT_COUNT !== 'undefined' ? +INSTANT_BAL_RECENT_COUNT : 0);
  const recentCount = [5, 10, 20].includes(rawRecent) ? rawRecent : 0;

  const now = Date.now();
  const p = LEDGER_STATE.people.find(x => x.id === pid) || { name: '؟' };
  const b = getPersonBalance(pid);
  const pTitle = p.name + (p.arch ? ' (بایگانی)' : '');
  const dateFull = formatJalaliFull(now);
  const dateIso = formatJalaliIso(now);
  const timeHm = formatTimeHm(now);
  const dateLine = `${dateFull} (${toPersianDigits(dateIso)}) · ساعت ${toPersianDigits(timeHm)}`;

  const M = {
    title: 'مانده حساب لحظه‌ای — ' + p.name,
    sub: [
      'نام شخص: ' + pTitle,
      'مغازه: ' + getActiveShop().name,
      'تاریخ و زمان لحظه‌ای: ' + dateLine
    ],
    blocks: []
  };
  const B = M.blocks;

  const kvRows = [
    ['نام شخص', { x: pTitle, b: 1 }],
    ['تاریخ و زمان', { x: dateLine, b: 1 }],
    ['مغازه', getActiveShop().name]
  ];
  const rLbl = getPersonRoleLabel(p.role);
  if (rLbl) kvRows.splice(1, 0, ['نقش', rLbl]);
  if (p.ph) kvRows.push(['شماره تماس', toPersianDigits(p.ph)]);
  if (p.nc) kvRows.push(['کدملی', toPersianDigits(p.nc)]);
  B.push({
    t: 'kv',
    rows: kvRows
  });

  const unitDisplayName = u => {
    if (u[0] === 'g') return 'طلا (آبشده ۷۵۰)';
    if (u[0] === 'irr') return 'پول (' + getCurrencyName() + ')';
    return u[1];
  };

  const zeroUnitLabel = u => '۰ ' + (u[0] === 'irr' ? getCurrencyName() : (u[2] || u[1] || ''));
  const unitsToShow = onlyNonZero
    ? LEDGER_STATE.units.filter(u => !!(b[u[0]] || 0))
    : LEDGER_STATE.units;

  const tableRows = unitsToShow.length
    ? unitsToShow.map((u, idx) => {
        const code = u[0], val = b[code] || 0;
        const tone = val > 0 ? 'd' : val < 0 ? 'c' : 'm';
        const amtTxt = val ? formatUnitAmount(val, code) : zeroUnitLabel(u);
        const statusTxt = val > 0
          ? 'طلب ما (او به ما بدهکار است)'
          : val < 0
            ? 'بدهی ما (ما به او بدهکاریم)'
            : 'تسویه (۰)';
        return [
          { x: toPersianDigits(idx + 1) },
          { x: unitDisplayName(u), b: 1 },
          { x: amtTxt, c: tone, b: val !== 0 ? 1 : 0 },
          { x: statusTxt, c: tone }
        ];
      })
    : [[
        { x: '—', c: 'm' },
        { x: 'همه حساب‌ها تسویه هستند', c: 'd', b: 1 },
        { x: '۰', c: 'd' },
        { x: 'بدون بدهی و طلب', c: 'd' }
      ]];

  B.push(
    { t: 'h', x: onlyNonZero ? 'جدول مانده حساب لحظه‌ای اقلام دارای مانده (بدهکار / بستانکار)' : 'جدول مانده حساب لحظه‌ای تمام کالاها و ارزها' },
    {
      t: 'tbl',
      cols: [
        { h: 'ردیف', w: 0.65 },
        { h: 'کالا / ارز', w: 2.3 },
        { h: 'مانده لحظه‌ای', w: 2.5 },
        { h: 'وضعیت حساب', w: 2.35 }
      ],
      rows: tableRows
    }
  );

  // بخش اختیاری: نمایش ۵، ۱۰ یا ۲۰ معامله آخر با جزئیات کامل
  let recentDocs = [];
  if (recentCount > 0) {
    const activeRows = LEDGER_STATE.tx
      .filter(t => t.p === pid && !t.void)
      .sort((a, b2) => b2.t - a.t || b2.id - a.id);
    const allDocs = typeof groupUnifiedDocuments === 'function'
      ? groupUnifiedDocuments(activeRows)
      : activeRows.map(t => ({ primary: t, legs: [t], isUnified: false, isMultiBatch: false }));
    recentDocs = allDocs.slice(0, recentCount);

    const afMap = typeof buildTxAfterBalanceMap === 'function' ? buildTxAfterBalanceMap(pid) : {};
    const recentRows = recentDocs.length
      ? recentDocs.map((doc, idx) => {
          const t = doc.main || (doc.legs && doc.legs[0]) || doc;
          const docCode = typeof formatTxDocNumber === 'function' ? formatTxDocNumber(t) : String(t.doc || t.id);
          const dateCol = `${toPersianDigits(formatJalaliIso(t.t))} ${toPersianDigits(formatTimeHm(t.t))} · سند ${docCode}`;
          const kindLbl = doc.isBundle ? TX_LABELS.bundle : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'));
          let detailTxt = '';
          let amtTxt = '';
          let tone = 'm';
          if (doc.isBundle && Array.isArray(doc.legs) && doc.legs.length > 0 && typeof buildUnifiedDocDetailLines === 'function') {
            detailTxt = buildUnifiedDocDetailLines(t, null, doc.legs, { customerSafe: true }).join('\n');
            const bSums = typeof summarizeBundleByUnit === 'function' ? summarizeBundleByUnit(doc.legs) : [];
            amtTxt = bSums.map(us => {
              const sig = us.u === 'irr' ? isSignificantMoney(us.sumSigned) : Math.abs(us.sumSigned) > 0;
              return sig ? formatUnitAmount(us.sumSigned, us.u) : `${getUnitMeta(us.u)[1]}: ۰`;
            }).join(' · ');
            const firstB = bSums[0];
            tone = firstB ? (firstB.sumSigned > 0 ? 'd' : firstB.sumSigned < 0 ? 'c' : 'm') : 'm';
          } else if (doc.leg2) {
            const itemTxt = formatUnitAmount(Math.abs(doc.leg2.v), doc.leg2.u);
            const moneyTxt = formatUnitAmount(Math.abs(t.v), t.u);
            const desc = typeof buildUnifiedDocDetailLines === 'function'
              ? buildUnifiedDocDetailLines(t, doc.leg2, null, { customerSafe: true }).join('\n')
              : (typeof formatTxDescription === 'function' ? formatTxDescription(t, doc.leg2, null, { customerSafe: true }) : (t.n || ''));
            detailTxt = desc || `${getUnitMeta(doc.leg2.u)[1]} (${itemTxt})`;
            amtTxt = `${itemTxt} ⇄ ${moneyTxt}`;
            tone = t.v > 0 ? 'd' : t.v < 0 ? 'c' : 'm';
          } else if (doc.isMultiBatch && Array.isArray(doc.legs) && doc.legs.length > 1) {
            const byU = {};
            doc.legs.forEach(lg => { byU[lg.u] = (byU[lg.u] || 0) + lg.v; });
            const sumParts = Object.keys(byU).map(uk => formatUnitAmount(byU[uk], uk));
            detailTxt = typeof buildUnifiedDocDetailLines === 'function'
              ? buildUnifiedDocDetailLines(t, null, doc.legs, { customerSafe: true }).join('\n')
              : `${toPersianDigits(doc.legs.length)} مورد`;
            amtTxt = sumParts.join(' + ');
            const firstV = byU[Object.keys(byU)[0]] || 0;
            tone = firstV > 0 ? 'd' : firstV < 0 ? 'c' : 'm';
          } else {
            const hasGp = !!(t.d && Array.isArray(t.d.gp) && t.d.gp.length);
            const desc = hasGp && typeof buildUnifiedDocDetailLines === 'function'
              ? buildUnifiedDocDetailLines(t, null, null, { customerSafe: true }).join('\n')
              : (typeof formatTxDescription === 'function' ? formatTxDescription(t, null, null, { customerSafe: true }) : (t.n || ''));
            detailTxt = hasGp ? desc : `${getUnitMeta(t.u)[1]}${desc ? ' · ' + desc : ''}`;
            const eff = isEffectiveTx(t);
            amtTxt = formatUnitAmount(t.v, t.u) + (!eff ? ' (بدون اثر)' : '');
            tone = !eff ? 'w' : (t.v > 0 ? 'd' : t.v < 0 ? 'c' : 'm');
          }
          const afterKey = (doc.lastLeg && doc.lastLeg.id) || (doc.legs && doc.legs.length ? doc.legs[doc.legs.length - 1].id : t.id);
          const afEntry = afMap[afterKey];
          const afterCell = makeBalanceCell((afEntry && afEntry.after) ? afEntry.after : {});
          return [
            { x: toPersianDigits(idx + 1) },
            { x: dateCol },
            { x: kindLbl, b: 1 },
            { x: detailTxt || '—' },
            { x: amtTxt, c: tone, b: 1 },
            afterCell
          ];
        })
      : [[
          { x: '—', c: 'm' },
          { x: '—', c: 'm' },
          { x: '—', c: 'm' },
          { x: 'معامله‌ای برای این شخص ثبت نشده است.', c: 'm' },
          { x: '—', c: 'm' },
          { x: '—', c: 'm' }
        ]];

    B.push(
      { t: 'h', x: `جزئیات ${toPersianDigits(recentDocs.length || recentCount)} معامله آخر` },
      {
        t: 'tbl',
        cols: [
          { h: 'ردیف', w: 0.45 },
          { h: 'تاریخ / سند', w: 1.55 },
          { h: 'عملیات', w: 0.9 },
          { h: 'شرح و جزئیات', w: 2.35 },
          { h: 'مقدار / اثر', w: 1.55 },
          { h: 'مانده', w: 1.95 }
        ],
        rows: recentRows
      }
    );
  }

  M.csv = () => {
    const shop = getActiveShop().name;
    const cr = [
      ['ردیف', 'مغازه', 'نام شخص', 'تاریخ شمسی', 'ساعت', 'کالا / واحد', 'واحد اندازه‌گیری', 'مقدار خالص', 'بدهکار (طلب ما)', 'بستانکار (بدهی ما)', 'وضعیت حساب']
    ];
    unitsToShow.forEach((u, idx) => {
      const code = u[0], val = b[code] || 0;
      const csvVal = val ? csvFormatValue(val, code) : 0;
      cr.push([
        idx + 1,
        shop,
        p.name,
        dateIso,
        timeHm,
        unitDisplayName(u),
        csvUnitLabel(code),
        csvVal,
        csvVal > 0 ? csvVal : 0,
        csvVal < 0 ? Math.abs(csvVal) : 0,
        val ? formatBalanceDirection(val) : 'تسویه (۰)'
      ]);
    });
    if (recentCount > 0 && recentDocs.length) {
      const afMapCsv = typeof buildTxAfterBalanceMap === 'function' ? buildTxAfterBalanceMap(pid) : {};
      cr.push([]);
      cr.push(['ردیف', 'شماره سند', 'تاریخ شمسی', 'ساعت', 'نوع عملیات', 'شرح و جزئیات', 'مقدار / اثر', 'مانده']);
      recentDocs.forEach((doc, idx) => {
        const t = doc.main || (doc.legs && doc.legs[0]) || doc;
        const docCode = typeof formatTxDocNumber === 'function' ? formatTxDocNumber(t) : String(t.doc || t.id);
        const kindLbl = doc.isBundle ? TX_LABELS.bundle : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'));
        const desc = ((doc.isBundle || (doc.isMultiBatch && Array.isArray(doc.legs) && doc.legs.length > 1)) && typeof buildUnifiedDocDetailLines === 'function')
          ? buildUnifiedDocDetailLines(t, null, doc.legs, { customerSafe: true }).join(' | ')
          : (typeof formatTxDescription === 'function' ? formatTxDescription(t, null, null, { customerSafe: true }) : (t.n || ''));
        const amt = doc.isBundle && typeof summarizeBundleByUnit === 'function'
          ? summarizeBundleByUnit(doc.legs).map(us => {
              const sig = us.u === 'irr' ? isSignificantMoney(us.sumSigned) : Math.abs(us.sumSigned) > 0;
              return sig ? formatUnitAmount(us.sumSigned, us.u) : `${getUnitMeta(us.u)[1]}: ۰`;
            }).join(' + ')
          : doc.leg2
            ? `${formatUnitAmount(Math.abs(doc.leg2.v), doc.leg2.u)} / ${formatUnitAmount(Math.abs(t.v), t.u)}`
            : (doc.isMultiBatch && Array.isArray(doc.legs) && doc.legs.length > 1
                ? summarizeMultiBatchByUnit(doc.legs).map(us => formatUnitAmount(us.sumSigned, us.u)).join(' + ')
                : formatUnitAmount(t.v, t.u));
        const afterKey = (doc.lastLeg && doc.lastLeg.id) || (doc.legs && doc.legs.length ? doc.legs[doc.legs.length - 1].id : t.id);
        const afEntryCsv = afMapCsv[afterKey];
        const afterBalTxt = getCellText(makeBalanceCell((afEntryCsv && afEntryCsv.after) ? afEntryCsv.after : {})).replace(/\n/g, ' · ');
        cr.push([
          idx + 1,
          docCode,
          formatJalaliIso(t.t),
          formatTimeHm(t.t),
          kindLbl,
          csvCleanValue(getUnitMeta(t.u)[1] + (desc ? ' - ' + desc : '')),
          csvCleanValue(amt),
          csvCleanValue(afterBalTxt)
        ]);
      });
    }
    return cr;
  };
  return M;
}

function buildAllBalancesReport() {
  const now = Date.now();
  const reportDateShort = toPersianDigits(formatJalaliIso(now)) + ' (' + toPersianDigits(formatTimeHm(now)) + ')';
  const collectSide = sign => {
    const rows = [], totals = {};
    LEDGER_STATE.people.forEach(p => {
      const b = getPersonBalance(p.id), l = LEDGER_STATE.units.map(u => u[0]).filter(k => b[k] && (sign > 0 ? b[k] > 0 : b[k] < 0));
      if (l.length) {
        l.forEach(k => { totals[k] = (totals[k] || 0) + b[k]; });
        rows.push([{ x: p.name + (p.arch ? ' (بایگانی)' : ''), b: 1 }, { x: l.map(k => formatUnitAmount(b[k], k)).join('\n'), c: sign > 0 ? 'd' : 'c', b: 1 }]);
      }
    });
    return { rows, totals };
  };
  const M = { title: 'صورتحساب کل بدهکاران و بستانکاران', sub: ['مغازه: ' + getActiveShop().name, 'وضعیت تا لحظه تهیه: ' + formatJalaliFull(now) + ' ساعت ' + toPersianDigits(formatTimeHm(now))], blocks: [] };
  const B = M.blocks;
  [[1, 'بدهکاران (به ما بدهکارند)', 'همه بدهکاران'], [-1, 'بستانکاران (ما به آن‌ها بدهکاریم)', 'همه بستانکاران']].forEach(([sign, t, grpLbl]) => {
    const o = collectSide(sign);
    B.push({ t: 'h', x: t });
    if (o.rows.length) {
      B.push({ t: 'tbl', cols: [{ h: 'طرف حساب', w: 2 }, { h: 'مانده', w: 4 }], rows: o.rows });
      const tl = Object.keys(o.totals).map(k => formatUnitAmount(o.totals[k], k));
      const sideWt = formatWeightSummaryLine(o.totals);
      const sideSvWt = formatSilverWeightSummaryLine(o.totals);
      const sideNv = formatNetValuationLine(o.totals);
      B.push({
        t: 'kv',
        rows: [
          ['طرف حساب / گروه', { x: `${grpLbl} (${getActiveShop().name})`, b: 1 }],
          ['تاریخ مانده', 'تا ' + reportDateShort],
          ['جمع', { x: tl.join('\n'), c: sign > 0 ? 'd' : 'c' }]
        ]
          .concat(sideWt ? [['وزن', { x: sideWt, c: 'm' }]] : [])
          .concat(sideSvWt ? [['وزن نقره', { x: sideSvWt, c: 'm' }]] : [])
          .concat(sideNv ? [['ارزش‌گذاری', { x: sideNv, c: 'm' }]] : [])
      });
    } else {
      B.push({ t: 'p', x: 'موردی نیست.', c: 'm' });
    }
  });
  M.csv = () => {
    const shop = getActiveShop().name, todayStr = formatJalaliIso(Date.now());
    const cr = [
      ['ردیف', 'مغازه', 'تاریخ گزارش', 'طرف حساب', 'وضعیت بایگانی', 'کالا / واحد', 'واحد اندازه‌گیری', 'بدهکار (طلب ما)', 'بستانکار (بدهی ما)', 'مانده خالص', 'تشخیص']
    ];
    let idx = 0;
    const sumMap = {};
    LEDGER_STATE.people.slice().sort((x, y) => x.name < y.name ? -1 : 1).forEach(p => {
      const b = getPersonBalance(p.id);
      LEDGER_STATE.units.map(u => u[0]).filter(k => b[k]).forEach(k => {
        idx++;
        const v = csvFormatValue(b[k], k);
        const z = sumMap[k] || (sumMap[k] = [0, 0]);
        if (b[k] > 0) z[0] += b[k];
        else z[1] += b[k];
        cr.push([
          idx, shop, todayStr, p.name, p.arch ? 'بایگانی' : 'فعال',
          getUnitMeta(k)[1], csvUnitLabel(k),
          v > 0 ? v : 0, v < 0 ? Math.abs(v) : 0, v,
          formatBalanceDirection(b[k])
        ]);
      });
    });
    LEDGER_STATE.units.map(u => u[0]).filter(k => sumMap[k]).forEach(k => {
      idx++;
      const z = sumMap[k], n = z[0] + z[1];
      cr.push([
        idx, shop, todayStr, 'جمع کل', '-',
        getUnitMeta(k)[1], csvUnitLabel(k),
        csvFormatValue(z[0], k), Math.abs(csvFormatValue(z[1], k)), csvFormatValue(n, k),
        n ? formatBalanceDirection(n) : 'تسویه‌شده'
      ]);
    });
    if (!idx) {
      cr.push([1, shop, todayStr, '-', '-', 'همه واحدها', '-', 0, 0, 0, 'تسویه‌شده']);
    }
    return cr;
  };
  return M;
}

// خروجی‌ها: HTML، TXT، CSV، PNG، PDF
const getCellText = c => (c && Array.isArray(c.lines)) ? c.lines.map(l => l.x).join('\n') : (typeof c === 'object' && c ? c.x : c);
const getCellTone = c => typeof c === 'object' && c && c.c ? c.c : '';
const getCellHtml = c => (c && Array.isArray(c.lines))
  ? c.lines.map(l => `<span class="${l.c || ''}" style="${l.b ? 'font-weight:700;' : ''}display:block">${escapeHtml(l.x)}</span>`).join('')
  : escapeHtml(getCellText(c)).replace(/\n/g, '<br>');

function renderReportHtml(m, lim) {
  lim = lim || 300;
  return `<div class="card" style="border-color:var(--ac)"><b style="font-size:17px">${escapeHtml(m.title)}</b>${(m.sub || []).map(x => `<div><small>${escapeHtml(x)}</small></div>`).join('')}</div>` + m.blocks.map(b => {
    if (b.t === 'h') return `<h3 class="dh">${escapeHtml(b.x)}</h3>`;
    if (b.t === 'p') return `<p class="${getCellTone(b) || ''}">${escapeHtml(b.x).replace(/\n/g, '<br>')}</p>`;
    if (b.t === 'kv') return `<div class="card">${b.rows.map(r => `<div class="b"><span>${escapeHtml(r[0])}</span><b class="num ${getCellTone(r[1])}">${getCellHtml(r[1])}</b></div>`).join('')}</div>`;
    const rows = b.rows.slice(0, lim);
    return `<div class="card"><div class="tbl-wrap"><table class="rt"><thead><tr>${b.cols.map(c => `<th>${escapeHtml(c.h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td data-label="${escapeHtml(b.cols[i].h)}" class="num ${getCellTone(c)}">${getCellHtml(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${b.rows.length > lim ? `<p class="hint">فقط ${toPersianDigits(lim)} ردیف اول از ${toPersianDigits(b.rows.length)} ردیف نمایش داده شد؛ خروجی‌ها کامل‌اند.</p>` : ''}</div>`;
  }).join('');
}

function renderReportTxt(m) {
  const clean = s => String(s == null ? '' : s)
    .replace(/[\u200E\u200F]/g, '')
    .replace(/\u00B7/g, ' - ')
    .replace(/\u2014/g, ' - ')
    .replace(/[■●✔✘]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  const lines = ['گزارش: ' + clean(m.title), '='.repeat(36)];
  (m.sub || []).forEach(x => lines.push(clean(x)));
  m.blocks.forEach(b => {
    lines.push('');
    if (b.t === 'h') {
      lines.push('بخش: ' + clean(b.x));
      lines.push('-'.repeat(36));
    } else if (b.t === 'p') {
      lines.push(clean(b.x));
    } else if (b.t === 'kv') {
      b.rows.forEach(r => {
        const val = String(getCellText(r[1]) == null ? '' : getCellText(r[1]))
          .split('\n')
          .map(clean)
          .filter(Boolean)
          .join(' ، ');
        lines.push(clean(r[0]) + ': ' + val);
      });
    } else {
      const isIdxFirst = b.cols[0] && b.cols[0].h === 'ردیف';
      b.rows.forEach((r, i) => {
        const headVal = clean(String(getCellText(r[0])).replace(/\n/g, ' '));
        const secVal = isIdxFirst && r.length > 1 ? clean(String(getCellText(r[1])).replace(/\n/g, ' ')) : '';
        lines.push('ردیف ' + toPersianDigits(i + 1) + ': ' + headVal + (secVal ? ' - ' + secVal : ''));
        r.forEach((c, j) => {
          if (j === 0 || (isIdxFirst && j === 1)) return;
          const parts = String(getCellText(c) == null ? '' : getCellText(c)).split('\n').map(clean).filter(Boolean);
          const hLbl = clean(b.cols[j].h);
          if (!parts.length) {
            lines.push('  ' + hLbl + ': -');
          } else {
            lines.push('  ' + hLbl + ': ' + parts[0]);
            parts.slice(1).forEach(x => lines.push('    ' + x));
          }
        });
        lines.push('  ' + '-'.repeat(28));
      });
    }
  });
  return lines.join('\r\n');
}

function extractReportRows(m) {
  if (typeof m.csv === 'function') return m.csv();
  const rows = [[m.title]].concat((m.sub || []).map(x => [x]));
  rows.push([]);
  m.blocks.forEach(b => {
    if (b.t === 'h') rows.push([], [b.x]);
    else if (b.t === 'p') rows.push([b.x]);
    else if (b.t === 'kv') b.rows.forEach(r => rows.push([r[0], String(getCellText(r[1])).replace(/\n/g, ' | ')]));
    else {
      rows.push(b.cols.map(c => c.h));
      b.rows.forEach(r => rows.push(r.map(c => String(getCellText(c)).replace(/\n/g, ' | '))));
    }
  });
  return rows;
}

const rowsToCsv = rows => '\ufeff' + rows.map(r => r.map(c => {
  if (typeof c === 'number' && Number.isFinite(c)) return String(c);
  let x = String(c == null ? '' : c);
  if (typeof c === 'string' && /^\s*[=+\-@\t\r]/.test(x)) x = "'" + x;
  return '"' + x.replace(/"/g, '""') + '"';
}).join(',')).join('\r\n');

function saveBlob(blob, fn) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fn;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { try { a.remove(); URL.revokeObjectURL(url); } catch (e) {} }, 10000);
}

const sanitizeFileName = b => String(b).replace(/[\\/:*?"<>|\u200f\u200e]/g, '-').replace(/\s+/g, '-').slice(0, 120);

function showBlockingProgressModal(msg) {
  const m = document.createElement('div');
  m.className = 'mo';
  m._noBack = true;
  m.innerHTML = `<div class="md"><p>${escapeHtml(msg)}</p></div>`;
  document.body.appendChild(m);
  return () => m.remove();
}

async function renderDocumentToCanvases(m, PH, SC, crop) {
  try {
    if (document.fonts && document.fonts.load) {
      await document.fonts.load('400 20px VazirEmb');
      await document.fonts.load('700 20px VazirEmb');
    }
  } catch (e) {}
  const W = 1000, P = 40, TW = W - 2 * P, pages = [], ends = [];
  const COL = { d: '#15803d', c: '#c62828', w: '#b45309', m: '#475569', k: '#0f172a' };
  let cv, cx, y;
  const F = (sz, b) => `${b ? 700 : 400} ${sz}px VazirEmb,Vazirmatn,Tahoma,sans-serif`;
  const newPage = () => {
    if (pages.length) ends[pages.length - 1] = y;
    cv = document.createElement('canvas');
    cv.width = Math.round(W * SC);
    cv.height = Math.round(PH * SC);
    cx = cv.getContext('2d');
    cx.setTransform(SC, 0, 0, SC, 0, 0);
    cx.fillStyle = '#fff';
    cx.fillRect(0, 0, W, PH);
    cx.direction = 'rtl';
    cx.textBaseline = 'top';
    cx.textAlign = 'right';
    pages.push(cv);
    y = P;
  };
  const wrapLines = (t, maxW, font) => {
    cx.font = font;
    const out = [];
    String(t == null ? '' : t).split('\n').forEach(par => {
      let ln = '';
      par.split(' ').forEach(w => {
        let word = w;
        while (cx.measureText(word).width > maxW && word.length > 1) {
          let k = word.length;
          while (k > 1 && cx.measureText(word.slice(0, k)).width > maxW) k--;
          if (ln) { out.push(ln); ln = ''; }
          out.push(word.slice(0, k));
          word = word.slice(k);
        }
        const t2 = ln ? ln + ' ' + word : word;
        if (cx.measureText(t2).width > maxW && ln) { out.push(ln); ln = word; }
        else ln = t2;
      });
      out.push(ln);
    });
    return out;
  };
  const T = (t, xr, yy, sz, b, col) => { cx.font = F(sz, b); cx.fillStyle = col || COL.k; cx.textAlign = 'right'; cx.fillText(t, xr, yy); };
  const room = h => { if (y + h > PH - P - 30) newPage(); };

  newPage();
  const brand = typeof getShopBrand === 'function' ? getShopBrand() : {};
  const tpl = brand && (brand.template === 'modern' || brand.template === 'compact') ? brand.template : 'classic';
  const TPL = tpl === 'modern'
    ? { head: '#b85800', accent: '#fb8c00', tblHead: '#fff3e0', tblHeadInk: '#7c2d12', band: true, padTop: 14, rowPad: 10, fSz: 15, titleSz: 27 }
    : (tpl === 'compact'
      ? { head: '#1e293b', accent: '#b85800', tblHead: '#e2e8f0', tblHeadInk: '#0f172a', band: false, padTop: 6, rowPad: 6, fSz: 13.5, titleSz: 23 }
      : { head: '#1e3a5f', accent: '#b45309', tblHead: '#dbe4f0', tblHeadInk: '#1e293b', band: false, padTop: 8, rowPad: 10, fSz: 15, titleSz: 28 });

  if (TPL.band) {
    cx.fillStyle = '#fff7ed';
    cx.fillRect(P, y - 6, TW, 102);
    cx.fillStyle = TPL.accent;
    cx.fillRect(P, y - 6, TW, 6);
  }
  let logoDrawn = false;
  if (brand && brand.logoDataUrl && typeof Image !== 'undefined') {
    try {
      const img = await new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = brand.logoDataUrl;
      });
      const box = tpl === 'compact' ? 50 : 66;
      const ratio = Math.min(box / (img.width || box), box / (img.height || box));
      const dw = Math.round((img.width || box) * ratio);
      const dh = Math.round((img.height || box) * ratio);
      cx.drawImage(img, P + (TPL.band ? 8 : 0), y + (TPL.band ? 8 : 0), dw, dh);
      logoDrawn = true;
    } catch (e) {}
  }
  const titleRight = W - P - (TPL.band ? 10 : 0);
  const titleMaxW = logoDrawn ? (TW - (TPL.band ? 100 : 82)) : (TW - (TPL.band ? 20 : 0));
  if (TPL.band) y += 8;
  T(m.title, titleRight, y, TPL.titleSz, 1, TPL.head);
  y += tpl === 'compact' ? 32 : 40;
  const brandMetaBits = [];
  if (brand && brand.title && brand.title !== getActiveShop().name) brandMetaBits.push(brand.title);
  if (brand && brand.phone) brandMetaBits.push('تلفن: ' + toPersianDigits(brand.phone));
  if (brand && brand.address) brandMetaBits.push(brand.address);
  if (brandMetaBits.length) {
    wrapLines(brandMetaBits.join(' · '), titleMaxW, F(14.5, 1)).forEach(l => { T(l, titleRight, y, 14.5, 1, TPL.accent); y += 21; });
  }
  (m.sub || []).forEach(s => wrapLines(s, titleMaxW, F(tpl === 'compact' ? 14 : 16)).forEach(l => { T(l, titleRight, y, tpl === 'compact' ? 14 : 16, 0, COL.m); y += tpl === 'compact' ? 19 : 23; }));
  if (logoDrawn && y < P + (tpl === 'compact' ? 56 : 72)) y = P + (tpl === 'compact' ? 56 : 72);
  if (TPL.band && y < P + 96) y = P + 96;
  y += TPL.padTop;
  cx.fillStyle = TPL.head;
  cx.fillRect(P, y, TW, TPL.band ? 3 : 2.5);
  y += tpl === 'compact' ? 10 : 14;

  for (const b of m.blocks) {
    if (b.t === 'h') {
      room(64);
      y += 8;
      cx.fillStyle = TPL.accent;
      cx.fillRect(W - P - 4, y + 3, 4, 21);
      T(b.x, W - P - 12, y, tpl === 'compact' ? 17.5 : 20, 1, TPL.head);
      y += tpl === 'compact' ? 26 : 32;
    } else if (b.t === 'p') {
      wrapLines(b.x, TW, F(16.5)).forEach(l => { room(28); T(l, W - P, y, 16.5, 0, COL[getCellTone(b)] || COL.k); y += 24; });
      y += 6;
    } else if (b.t === 'kv') {
      const lw = 230, vw = TW - lw - 24;
      const kvRows = b.rows.map(r => {
        const ll = wrapLines(r[0], lw - 16, F(15.5, 0));
        const lv2 = wrapLines(getCellText(r[1]), vw, F(16, 1));
        const h = Math.max(1, lv2.length, ll.length) * 22 + 10;
        return { r, ll, lv2, h };
      });
      const drawKvFrameTop = () => {
        cx.fillStyle = '#cbd5e1';
        cx.fillRect(P, y, TW, 1);
      };
      drawKvFrameTop();
      kvRows.forEach((it, ri) => {
        if (y + it.h > PH - P - 30) {
          newPage();
          drawKvFrameTop();
        }
        cx.fillStyle = ri % 2 ? '#f3f6fb' : '#ffffff';
        cx.fillRect(P, y + 1, TW, it.h - 1);
        it.ll.forEach((l, i) => T(l, W - P - 9, y + 5 + i * 22, 15.5, 0, COL.m));
        it.lv2.forEach((l, i) => T(l, W - P - lw - 12, y + 5 + i * 22, 16, 1, COL[getCellTone(it.r[1])] || COL.k));
        cx.fillStyle = '#e2e8f0';
        cx.fillRect(W - P - lw, y, 1, it.h);
        cx.fillStyle = '#cbd5e1';
        cx.fillRect(P, y, 1, it.h);
        cx.fillRect(W - P - 1, y, 1, it.h);
        cx.fillRect(P, y + it.h - 1, TW, 1);
        y += it.h;
      });
      y += 10;
    } else {
      const tw = b.cols.reduce((a, c) => a + (c.w || 1), 0), cw = b.cols.map(c => (c.w || 1) / tw * TW);
      const hlList = b.cols.map((c, i) => wrapLines(c.h, cw[i] - 14, F(15.5, 1)));
      const hdrH = Math.max(34, Math.max(...hlList.map(hl => hl.length)) * 21 + 12);
      const drawVerts = (rowTop, rowH, colStr) => {
        cx.fillStyle = colStr;
        cx.fillRect(P, rowTop, 1, rowH);
        let vx = W - P;
        for (let i = 0; i < cw.length; i++) {
          cx.fillRect(Math.round(vx), rowTop, 1, rowH);
          vx -= cw[i];
        }
        cx.fillRect(P, rowTop, 1, rowH);
      };
      const hdr = () => {
        room(hdrH + 38);
        cx.fillStyle = TPL.tblHead;
        cx.fillRect(P, y, TW, hdrH);
        cx.fillStyle = '#94a3b8';
        cx.fillRect(P, y, TW, 1);
        let xr = W - P;
        b.cols.forEach((c, i) => {
          hlList[i].forEach((ln, li) => T(ln, xr - 7, y + 6 + li * 21, tpl === 'compact' ? 14 : 15.5, 1, TPL.tblHeadInk));
          xr -= cw[i];
        });
        drawVerts(y, hdrH, '#b8c7dc');
        cx.fillStyle = '#8fa3bf';
        cx.fillRect(P, y + hdrH - 1.5, TW, 1.5);
        y += hdrH;
      };
      hdr();
      b.rows.forEach((r, ri) => {
        const cl = r.map((c, i) => {
          if (c && Array.isArray(c.lines)) {
            const out = [];
            c.lines.forEach(ln => {
              wrapLines(ln.x, cw[i] - 14, F(15, ln.b)).forEach(text => out.push({ text, c: ln.c, b: ln.b }));
            });
            return out;
          }
          return wrapLines(getCellText(c), cw[i] - 14, F(15, typeof c === 'object' && c && c.b));
        });
        const h = Math.max(1, ...cl.map(l => l.length)) * 21 + 10;
        if (y + h > PH - P - 30) { newPage(); hdr(); }
        cx.fillStyle = ri % 2 ? '#f7f9fc' : '#ffffff';
        cx.fillRect(P, y, TW, h);
        let xr = W - P;
        r.forEach((c, i) => {
          const defCol = COL[getCellTone(c)] || COL.k, defBold = typeof c === 'object' && c && c.b;
          cl[i].forEach((l, li) => {
            if (typeof l === 'object' && l) {
              T(l.text, xr - 7, y + 5 + li * 21, 15, l.b != null ? l.b : defBold, COL[l.c] || defCol);
            } else {
              T(l, xr - 7, y + 5 + li * 21, 15, defBold, defCol);
            }
          });
          xr -= cw[i];
        });
        drawVerts(y, h, '#e2e8f0');
        cx.fillStyle = '#cbd5e1';
        cx.fillRect(P, y, 1, h);
        cx.fillRect(W - P - 1, y, 1, h);
        cx.fillRect(P, y + h - 1, TW, 1);
        y += h;
      });
      y += 12;
    }
  }

  if (tpl === 'modern') {
    room(66);
    y += 14;
    const sigW = (TW - 40) / 2;
    cx.fillStyle = '#cbd5e1';
    cx.fillRect(P, y + 36, sigW, 1);
    cx.fillRect(W - P - sigW, y + 36, sigW, 1);
    T('مهر و امضای فروشگاه', W - P - 4, y + 4, 13.5, 1, TPL.head);
    T('امضای تحویل‌گیرنده / مشتری', P + sigW - 4, y + 4, 13.5, 1, COL.m);
    y += 56;
  }

  ends[pages.length - 1] = y;
  const footBrand = typeof getShopBrand === 'function' ? getShopBrand() : {};
  const customFooter = (footBrand && footBrand.footerNote) ? footBrand.footerNote : '';
  return pages.map((c, i) => {
    let o = c, hh = PH;
    const extraFoot = customFooter ? 24 : 0;
    if (crop && i === pages.length - 1) {
      hh = Math.min(PH, Math.ceil(ends[i] + P + 24 + extraFoot));
      o = document.createElement('canvas');
      o.width = c.width;
      o.height = Math.round(hh * SC);
      o.getContext('2d').drawImage(c, 0, 0);
    }
    const k = o.getContext('2d');
    k.setTransform(SC, 0, 0, SC, 0, 0);
    k.direction = 'rtl';
    k.textAlign = 'center';
    k.textBaseline = 'top';
    if (customFooter) {
      k.fillStyle = '#1e3a5f';
      k.font = F(14.5, 1);
      k.fillText(customFooter, W / 2, hh - 52);
    }
    k.fillStyle = COL.m;
    k.font = F(15);
    const shopTitle = (footBrand && footBrand.title) ? footBrand.title : getActiveShop().name;
    k.fillText('دفتر حساب (' + shopTitle + ') · صفحه ' + toPersianDigits(i + 1) + ' از ' + toPersianDigits(pages.length), W / 2, hh - 30);
    return o;
  });
}

function buildPdfFromJpegs(imgs) {
  const enc = new TextEncoder(), chunks = [], offs = [];
  let pos = 0;
  const push = x => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); pos += b.length; };
  const obj = (id, body) => { offs[id] = pos; push(id + ' 0 obj\n' + body + '\nendobj\n'); };
  const n = imgs.length;
  push('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [' + imgs.map((_, i) => (3 + i * 3) + ' 0 R').join(' ') + '] /Count ' + n + ' >>');
  imgs.forEach((im, i) => {
    const pid = 3 + i * 3, cid = pid + 1, iid = pid + 2;
    const c = `q 595.28 0 0 841.89 0 0 cm /Im${i} Do Q`;
    obj(pid, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im${i} ${iid} 0 R >> >> /Contents ${cid} 0 R >>`);
    obj(cid, `<< /Length ${c.length} >>\nstream\n${c}\nendstream`);
    offs[iid] = pos;
    push(`${iid} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${im.w} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.bytes.length} >>\nstream\n`);
    push(im.bytes);
    push('\nendstream\nendobj\n');
  });
  const xr = pos, total = 3 + n * 3;
  let x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
  for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  push(x + `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
  return new Blob(chunks, { type: 'application/pdf' });
}

const sleepMs = ms => new Promise(r => setTimeout(r, ms));

async function exportReportDocument(m, fmt, base) {
  const name = sanitizeFileName(base), n = m.blocks.reduce((a, b) => a + (b.rows ? b.rows.length : 1), 0);
  if (fmt === 'txt') return saveBlob(new Blob(['\ufeff' + renderReportTxt(m)], { type: 'text/plain;charset=utf-8' }), name + '.txt');
  if (fmt === 'csv') return saveBlob(new Blob([rowsToCsv(extractReportRows(m))], { type: 'text/csv;charset=utf-8' }), name + '.csv');
  if (n > 1500 && !await showConfirm(`این گزارش حدود ${formatNum(n)} ردیف دارد و ساخت ${fmt === 'pdf' ? 'PDF' : 'تصویر'} ممکن است طولانی شود یا حافظه دستگاه را پر کند. برای حجم بالا CSV مناسب‌تر است. ادامه می‌دهید؟`)) return;
  const done = showBlockingProgressModal('در حال ساخت فایل…');
  try {
    await sleepMs(60);
    if (fmt === 'png') {
      const pg = await renderDocumentToCanvases(m, 3600, 1.5, true);
      for (let i = 0; i < pg.length; i++) {
        const b = await new Promise(r => pg[i].toBlob(r, 'image/png'));
        if (!b) throw new Error('حافظه دستگاه برای ساخت تصویر کافی نیست.');
        saveBlob(b, name + (pg.length > 1 ? '_بخش-' + (i + 1) : '') + '.png');
        if (pg.length > 1) await sleepMs(400);
      }
    } else if (fmt === 'pdf') {
      const pg = await renderDocumentToCanvases(m, 1414, 2, false);
      const imgs = pg.map(c => {
        const u = c.toDataURL('image/jpeg', 0.92), bin = atob(u.split(',')[1]), by = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) by[i] = bin.charCodeAt(i);
        return { bytes: by, w: c.width, h: c.height };
      });
      saveBlob(buildPdfFromJpegs(imgs), name + '.pdf');
    }
  } catch (e) {
    done();
    return showAlert('ساخت فایل ناموفق بود: ' + (e && e.message || e));
  }
  done();
}

let ACTIVE_REPORT_DOC = null;

function confirmExportDownload(info) {
  const html = `<div style="line-height:1.85">
    <div class="lbl" style="font-size:15.5px;color:var(--fg);margin-bottom:8px">تأیید دانلود فایل خروجی</div>
    <div class="b"><span>نوع فایل:</span><b>${escapeHtml(info.title)} — ${escapeHtml(info.fmtLabel)}</b></div>
    <div class="b"><span>مربوط به:</span><b>${escapeHtml(info.person)}</b></div>
    <div class="b"><span>بازه زمانی:</span><b class="num">${escapeHtml(info.range)}</b></div>
    <small style="display:block;margin-top:8px;word-break:break-word">نام فایل: <span class="num">${escapeHtml(info.fileName)}</span></small>
  </div>`;
  return showConfirmHtml(html, 'دانلود ' + escapeHtml(info.fmtUpper));
}

async function exportActiveReport(fmt) {
  if (!ACTIVE_REPORT_DOC) return;
  const fmtUpper = String(fmt || '').toUpperCase();
  const fmtLabel = {
    png: 'تصویر (PNG)',
    pdf: 'سند PDF',
    csv: 'جدول اکسل (CSV)',
    txt: 'فایل متنی (TXT)'
  }[fmt] || fmtUpper;
  const docObj = ACTIVE_REPORT_DOC.m();
  const baseName = ACTIVE_REPORT_DOC.name();
  const fileName = sanitizeFileName(baseName) + '.' + fmt;
  const meta = typeof ACTIVE_REPORT_DOC.meta === 'function' ? ACTIVE_REPORT_DOC.meta() : null;
  const ok = await confirmExportDownload({
    title: (meta && meta.title) || docObj.title || 'گزارش',
    fmtLabel,
    fmtUpper,
    person: (meta && meta.person) || `همه اشخاص (${getActiveShop().name})`,
    range: (meta && meta.range) || `تا ${formatJalaliText(Date.now())}`,
    fileName
  });
  if (!ok) return;
  return exportReportDocument(docObj, fmt, baseName);
}

function getShopBrand() {
  const b = (LEDGER_STATE && LEDGER_STATE.meta && LEDGER_STATE.meta.brand) ? LEDGER_STATE.meta.brand : {};
  const tpl = (b.template === 'modern' || b.template === 'compact') ? b.template : 'classic';
  return {
    title: String(b.title || '').trim(),
    phone: String(b.phone || '').trim(),
    address: String(b.address || '').trim(),
    footerNote: String(b.footerNote || '').trim(),
    logoDataUrl: String(b.logoDataUrl || ''),
    template: tpl,
    docPrefix: String(b.docPrefix || '').replace(/[<>&"`\s]/g, '').trim().slice(0, 16)
  };
}

function formatBrandedInvoiceNumber(rawDocNo) {
  const clean = String(rawDocNo || '').trim();
  const br = typeof getShopBrand === 'function' ? getShopBrand() : {};
  if (br && br.docPrefix && clean) return toPersianDigits(br.docPrefix + clean);
  return toPersianDigits(clean);
}

function setShopBrandTemplate(tpl) {
  if (!['classic', 'modern', 'compact'].includes(tpl)) return;
  LEDGER_STATE.meta = LEDGER_STATE.meta || {};
  const prev = getShopBrand();
  LEDGER_STATE.meta.brand = Object.assign({}, prev, { template: tpl });
  saveLedger();
  renderApp();
}

function saveShopBrandFromSettings() {
  LEDGER_STATE.meta = LEDGER_STATE.meta || {};
  const prev = getShopBrand();
  const clean = (id, max) => String(byId(id) ? byId(id).value : '').replace(/[<>&"`]/g, '').trim().slice(0, max);
  const tplEl = byId('sb_tpl');
  const nextTpl = tplEl && ['classic', 'modern', 'compact'].includes(tplEl.value) ? tplEl.value : (prev.template || 'classic');
  LEDGER_STATE.meta.brand = {
    title: clean('sb_title', 70),
    phone: clean('sb_phone', 40),
    address: clean('sb_addr', 140),
    footerNote: clean('sb_foot', 160),
    logoDataUrl: prev.logoDataUrl || '',
    template: nextTpl,
    docPrefix: byId('sb_prefix') ? clean('sb_prefix', 16).replace(/\s+/g, '') : (prev.docPrefix || '')
  };
  saveLedger();
  if (typeof toast === 'function') toast('✔ تنظیمات سربرگ، قالب و شماره فاکتور ذخیره شد', 'ok');
}

function onShopBrandLogoUpload(ev) {
  const inputEl = ev && ev.target;
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  if (!file.type || !/^image\//i.test(file.type)) {
    if (inputEl) inputEl.value = '';
    return showAlert('لطفاً فقط فایل تصویر معتبر (PNG، JPG یا WebP) انتخاب کنید.');
  }
  if (file.size > 5 * 1024 * 1024) {
    if (inputEl) inputEl.value = '';
    return showAlert('حجم فایل تصویر نباید بیشتر از ۵ مگابایت باشد.');
  }
  const reader = new FileReader();
  reader.onerror = () => {
    if (inputEl) inputEl.value = '';
    showAlert('خواندن فایل تصویر ناموفق بود. لطفاً تصویر دیگری انتخاب کنید.');
  };
  reader.onload = () => {
    const img = new Image();
    img.onerror = () => {
      if (inputEl) inputEl.value = '';
      showAlert('فایل انتخاب‌شده به‌عنوان تصویر معتبر شناخته نشد.');
    };
    img.onload = () => {
      const maxDim = 220;
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * ratio));
      c.height = Math.max(1, Math.round(img.height * ratio));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const dataUrl = c.toDataURL('image/png');
      LEDGER_STATE.meta = LEDGER_STATE.meta || {};
      const prev = getShopBrand();
      LEDGER_STATE.meta.brand = Object.assign({}, prev, { logoDataUrl: dataUrl });
      saveLedger();
      renderApp();
      if (typeof toast === 'function') toast('✔ لوگو / مهر مغازه ذخیره شد', 'ok');
    };
    img.src = String(reader.result || '');
  };
  reader.readAsDataURL(file);
}

function clearShopBrandLogo() {
  LEDGER_STATE.meta = LEDGER_STATE.meta || {};
  const prev = getShopBrand();
  LEDGER_STATE.meta.brand = Object.assign({}, prev, { logoDataUrl: '' });
  saveLedger();
  renderApp();
  if (typeof toast === 'function') toast('لوگو / مهر حذف شد');
}

async function shareTextNative(title, text) {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: title || 'دفتر حساب طلافروشی', text });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  showTextModal(text);
}

async function shareActiveReport(channel) {
  if (!ACTIVE_REPORT_DOC) return;
  const m = ACTIVE_REPORT_DOC.m();
  const txt = renderReportTxt(m);
  if (channel === 'native') {
    if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare) {
      try {
        const pg = await renderDocumentToCanvases(m, 3600, 1.5, true);
        if (pg.length === 1) {
          const blob = await new Promise(r => pg[0].toBlob(r, 'image/png'));
          if (blob) {
            const file = new File([blob], sanitizeFileName(ACTIVE_REPORT_DOC.name()) + '.png', { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({ title: m.title, text: m.title, files: [file] });
              return;
            }
          }
        }
      } catch (e) {
        if (e && e.name === 'AbortError') return;
      }
    }
    return shareTextNative(m.title, txt);
  }
}

const EXPORT_ICONS = {
  png: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 15l-5-4.5L5 20"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 14h2.5a1.5 1.5 0 0 1 0 3H8v-3zm5.5 0h2a1.5 1.5 0 0 1 0 3h-2"/></svg>',
  csv: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/></svg>',
  txt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/></svg>',
  print: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M6 15h12v6H6z"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.6M8.3 13.2l7.4 4.6"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
};

function renderExportToolbarHtml() {
  return `<div class="card exbar"><div class="lbl">خروجی، اشتراک‌گذاری و چاپ</div><div class="ex-ico-row">` +
    `<button type="button" class="ex-ico-btn pri" onclick="exportActiveReport('png')" title="ذخیره تصویر (PNG)" aria-label="ذخیره تصویر PNG">${EXPORT_ICONS.png}<span>PNG</span></button>` +
    `<button type="button" class="ex-ico-btn pri" onclick="exportActiveReport('pdf')" title="ذخیره فایل PDF" aria-label="ذخیره فایل PDF">${EXPORT_ICONS.pdf}<span>PDF</span></button>` +
    `<button type="button" class="ex-ico-btn pri" onclick="exportActiveReport('csv')" title="ذخیره اکسل (CSV)" aria-label="ذخیره اکسل CSV">${EXPORT_ICONS.csv}<span>CSV</span></button>` +
    `<button type="button" class="ex-ico-btn pri" onclick="exportActiveReport('txt')" title="ذخیره متن (TXT)" aria-label="ذخیره متن TXT">${EXPORT_ICONS.txt}<span>TXT</span></button>` +
    `<button type="button" class="ex-ico-btn" onclick="printCurrentPage()" title="چاپ گزارش" aria-label="چاپ گزارش">${EXPORT_ICONS.print}</button>` +
    `<button type="button" class="ex-ico-btn" onclick="shareActiveReport('native')" title="اشتراک‌گذاری" aria-label="اشتراک‌گذاری">${EXPORT_ICONS.share}</button>` +
  `</div></div>`;
}

// SHA-256 و پشتیبان راستی‌آزمایی‌شده
function sha256Hex(str) {
  const b = new TextEncoder().encode(str), n = b.length, K = [], H = [];
  let p = 2, c = 0;
  const isP = x => { for (let i = 2; i * i <= x; i++) if (x % i === 0) return false; return true; };
  while (K.length < 64) {
    if (isP(p)) {
      if (c < 8) H.push(Math.floor((Math.sqrt(p) % 1) * 4294967296));
      K.push(Math.floor((Math.cbrt(p) % 1) * 4294967296));
      c++;
    }
    p++;
  }
  const l = ((n + 9 + 63) >> 6) << 6, m = new Uint8Array(l);
  m.set(b);
  m[n] = 0x80;
  const dv2 = new DataView(m.buffer);
  dv2.setUint32(l - 8, Math.floor(n * 8 / 4294967296));
  dv2.setUint32(l - 4, (n * 8) >>> 0);
  const w = new Uint32Array(64), R = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < l; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv2.getUint32(o + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], z = w[i - 2];
      w[i] = (w[i - 16] + (R(a, 7) ^ R(a, 18) ^ (a >>> 3)) + w[i - 7] + (R(z, 17) ^ R(z, 19) ^ (z >>> 10))) >>> 0;
    }
    let [a, b2, c2, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (R(e, 6) ^ R(e, 11) ^ R(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
      const t2 = ((R(a, 2) ^ R(a, 13) ^ R(a, 22)) + ((a & b2) ^ (a & c2) ^ (b2 & c2))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c2; c2 = b2; b2 = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b2) >>> 0; H[2] = (H[2] + c2) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map(x => x.toString(16).padStart(8, '0')).join('');
}

const canonicalJson = x => x === null || typeof x !== 'object'
  ? JSON.stringify(x)
  : Array.isArray(x)
    ? '[' + x.map(canonicalJson).join(',') + ']'
    : '{' + Object.keys(x).filter(k => x[k] !== undefined).sort().map(k => JSON.stringify(k) + ':' + canonicalJson(x[k])).join(',') + '}';

function buildBackupFileName(ts) {
  const x = new Date(ts);
  return 'دفتر-حساب_' + sanitizeFileName(getActiveShop().name) + '_پشتیبان_' + formatJalaliIso(ts).replace(/\//g, '-') + '_' + [x.getHours(), x.getMinutes(), x.getSeconds()].map(v => String(v).padStart(2, '0')).join('-') + '.json';
}

function getMinMaxTimestamps(txList) {
  let minT = Infinity, maxT = -Infinity;
  for (let i = 0; i < txList.length; i++) {
    const t = txList[i] && txList[i].t;
    if (Number.isFinite(t)) {
      if (t < minT) minT = t;
      if (t > maxT) maxT = t;
    }
  }
  return { first: minT === Infinity ? 0 : minT, last: maxT === -Infinity ? 0 : maxT };
}

function createShopBackup() {
  const data = deepClone(LEDGER_STATE), range = getMinMaxTimestamps(data.tx), now = Date.now(), cs = canonicalJson(data);
  const body = {
    format: 'gold-ledger-backup', version: 2, app: 'دفتر حساب طلافروشی', shopId: ACTIVE_SHOP_ID, shopName: getActiveShop().name, created: now, createdJalali: formatJalaliTimestamp(now),
    counts: { people: data.people.length, tx: data.tx.length, units: data.units.length, log: data.log.length },
    firstTx: range.first, lastTx: range.last,
    checksum: sha256Hex(cs), data
  };
  const text = JSON.stringify(body), back = JSON.parse(text);
  const ok = back.checksum === sha256Hex(canonicalJson(back.data)) && back.counts.tx === LEDGER_STATE.tx.length && back.counts.people === LEDGER_STATE.people.length && back.data.tx.length === LEDGER_STATE.tx.length && back.data.people.length === LEDGER_STATE.people.length;
  return { text, body, ok, name: buildBackupFileName(now) };
}

function parseBackupFile(text) {
  let d;
  const cleanText = String(text == null ? '' : text).replace(/^\uFEFF/, '');
  try { d = JSON.parse(cleanText); } catch (e) { return { err: 'فایل خوانده نشد؛ محتوای آن JSON معتبر نیست یا ناقص است.' }; }
  if (d && d.format === 'gold-ledger-migration' && Array.isArray(d.shops) && d.shops.length && d.shopsData) {
    if (!d.checksum || sha256Hex(canonicalJson({ shops: d.shops, shopsData: d.shopsData })) !== d.checksum) {
      return { err: 'کد کنترل بسته مهاجرت مطابقت ندارد؛ فایل آسیب دیده یا ناقص است.' };
    }
    const activeData = d.shopsData[d.activeId] || d.shopsData[d.shops[0] && d.shops[0].id] || createEmptyLedger();
    const n = normalizeLedgerSnapshot(deepClone(activeData));
    let totalPeople = 0, totalTx = 0;
    Object.keys(d.shopsData).forEach(k => {
      const sd = d.shopsData[k];
      if (sd && Array.isArray(sd.people)) totalPeople += sd.people.length;
      if (sd && Array.isArray(sd.tx)) totalTx += sd.tx.length;
    });
    return {
      isMigration: true,
      migration: d,
      data: activeData,
      n,
      meta: d,
      legacy: false,
      dropped: 0,
      sum: d.checksum,
      info: { people: totalPeople, tx: totalTx, shopCount: d.shops.length, first: 0, last: 0, created: d.created || 0 }
    };
  }
  let data, meta = null, legacy = false, sum = '';
  if (d && d.format === 'gold-ledger-backup' && d.data) {
    meta = d;
    data = d.data;
    if (!d.checksum || sha256Hex(canonicalJson(data)) !== d.checksum) return { err: 'کد کنترل فایل مطابقت ندارد؛ فایل آسیب دیده، ناقص یا دستکاری شده است و استفاده نمی‌شود.' };
    if (d.counts && (d.counts.tx !== (data.tx || []).length || d.counts.people !== (data.people || []).length)) return { err: 'تعداد اشخاص یا تراکنش‌های فایل با اطلاعات سرایند آن نمی‌خواند؛ فایل ناقص است.' };
    sum = d.checksum;
  } else if (d && Array.isArray(d.people) && Array.isArray(d.tx)) {
    data = d;
    legacy = true;
  } else {
    return { err: 'این فایل، پشتیبان «دفتر حساب» نیست.' };
  }
  if (!Array.isArray(data.people) || !Array.isArray(data.tx)) return { err: 'ساختار فایل ناقص است (اشخاص یا تراکنش‌ها پیدا نشد).' };
  const n = normalizeLedgerSnapshot(deepClone(data)), dropped = (data.tx.length - n.tx.length) + (data.people.length - n.people.length), range = getMinMaxTimestamps(n.tx);
  return {
    data, n, meta, legacy, dropped, sum,
    info: { people: n.people.length, tx: n.tx.length, first: range.first, last: range.last, created: meta ? meta.created : 0 }
  };
}

const formatMetaJalali = m => m.createdJalali || formatJalaliTimestamp(m.created);

function formatBackupSummary(r) {
  const i = r.info;
  if (r.isMigration) {
    return `بسته مهاجرت کامل (${formatNum(i.shopCount)} مغازه)\n${r.meta ? 'ساخته‌شده: ' + toPersianDigits(formatMetaJalali(r.meta)) + '\n' : ''}مجموع ${formatNum(i.people)} شخص و ${formatNum(i.tx)} تراکنش در همه مغازه‌ها\nکد کنترل (SHA-256): ${r.sum.slice(0, 16)}… ✔ مطابقت دارد.`;
  }
  const newerVerNote = (r.data && Number.isFinite(+r.data.ver) && +r.data.ver > SCHEMA_VERSION)
    ? '\nتوجه: این پشتیبان در نسخه جدیدتری ساخته شده و در حالت سازگار بازیابی می‌شود.'
    : '';
  return `${r.meta && r.meta.shopName ? 'مغازه پشتیبان: ' + r.meta.shopName + '\n' : ''}${r.meta ? 'ساخته‌شده: ' + toPersianDigits(formatMetaJalali(r.meta)) + '\n' : ''}${formatNum(i.people)} شخص، ${formatNum(i.tx)} تراکنش${i.last ? '\nتراکنش‌ها از ' + toPersianDigits(formatJalaliIso(i.first)) + ' تا ' + toPersianDigits(formatJalaliIso(i.last)) : ''}${r.legacy ? '\nفایل قدیمی است و کد کنترل ندارد؛ فقط ساختار آن بررسی شد.' : '\nکد کنترل (SHA-256): ' + r.sum.slice(0, 16) + '… ✔ مطابقت دارد.'}${r.dropped ? '\nتوجه: ' + formatNum(r.dropped) + ' ردیف نامعتبر هنگام استفاده کنار گذاشته می‌شود.' : ''}${newerVerNote}`;
}

function parseCsvRows(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [], cur = '', inQ = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQ) {
      if (ch === '"') {
        if (clean[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQ = true;
    } else if (ch === ',') {
      row.push(cur);
      cur = '';
    } else if (ch === '\r') {
      if (clean[i + 1] === '\n') i++;
      row.push(cur);
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
      cur = '';
    } else if (ch === '\n') {
      row.push(cur);
      if (row.some(c => c.trim() !== '')) rows.push(row);
      row = [];
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur !== '' || row.length) {
    row.push(cur);
    if (row.some(c => c.trim() !== '')) rows.push(row);
  }
  return rows;
}

function resolveCsvUnit(rawUnit, rawMeasure) {
  const uNorm = normalizeSearchText(rawUnit);
  const mNorm = normalizeSearchText(rawMeasure);
  if (!uNorm && !mNorm) return 'irr';
  if (
    uNorm === 'irr' || uNorm === 'تومان' || uNorm === 'ریال' ||
    uNorm === 'نقد' || uNorm === 'وجه نقد' || uNorm === 'پول' ||
    uNorm === 'پول نقد' || uNorm === 'پول نقد (ریال/تومان)' ||
    uNorm.startsWith('پول (') || uNorm.startsWith('پول نقد (')
  ) return 'irr';
  const hit = uNorm && LEDGER_STATE.units.find(u =>
    normalizeSearchText(u[0]) === uNorm ||
    normalizeSearchText(u[1]) === uNorm ||
    (u[2] && normalizeSearchText(u[2]) === uNorm)
  );
  if (hit) return hit[0];
  if (uNorm.includes('نقره')) {
    if (uNorm.includes('شمش')) return 'agb';
    if (uNorm.includes('متفرقه') || uNorm.includes('925')) return 'agm';
    return 'ag';
  }
  if (uNorm === 'طلا' || uNorm === 'طلای 750' || uNorm.includes('آبشده') || (uNorm.includes('طلا') && !uNorm.includes('متفرقه'))) return 'g';
  if (uNorm.includes('پارسیان') || (mNorm === 'گرم' && uNorm.includes('پارسیان'))) return 'cp';
  if (uNorm.includes('متفرقه') || (mNorm === 'گرم' && uNorm.includes('متفرقه'))) return 'gm';
  if (mNorm.includes('تومان') || mNorm.includes('ریال')) return 'irr';
  return null;
}

function resolveCsvTxKind(rawKind, val) {
  const kNorm = normalizeSearchText(rawKind);
  const hit = Object.keys(TX_LABELS).find(k => normalizeSearchText(TX_LABELS[k]) === kNorm || k === kNorm);
  if (hit) return hit;
  if (kNorm.includes('اول دوره')) return 'open';
  if (kNorm.includes('خرید')) return 'buy';
  if (kNorm.includes('فروش')) return 'sell';
  if (kNorm.includes('حواله')) return 'tr';
  if (kNorm.includes('تبدیل') || kNorm.includes('تسویه')) return 'cv';
  if (kNorm.includes('دریافت')) return 'recv';
  if (kNorm.includes('پرداخت')) return 'pay';
  return val > 0 ? 'pay' : 'recv';
}

function buildCsvImportPlan(text) {
  const rows = parseCsvRows(text);
  if (rows.length < 2) return { err: 'فایل CSV خالی است یا سطر داده ندارد.' };

  let hdrRowIdx = -1;
  let hdr = [];
  const findCols = hArr => {
    const col = (...alts) => {
      for (const a of alts) {
        const na = normalizeSearchText(a);
        const exact = hArr.findIndex(h => h === na);
        if (exact >= 0) return exact;
      }
      for (const a of alts) {
        const na = normalizeSearchText(a);
        const partial = hArr.findIndex(h => h.includes(na));
        if (partial >= 0) return partial;
      }
      return -1;
    };
    const cPerson = col('طرف حساب', 'نام شخص', 'شخص', 'نام', 'person', 'customer', 'name');
    const cDebt = col('بدهکار (طلب ما)', 'بدهکار', 'طلب', 'debit');
    const cCred = col('بستانکار (بدهی ما)', 'بستانکار', 'بدهی', 'credit');
    const cNet = col('مانده لحظه‌ای', 'مانده لحظه ای', 'اثر خالص', 'خالص', 'مقدار', 'مبلغ', 'amount', 'net', 'value');
    return { col, cPerson, cDebt, cCred, cNet };
  };

  let found = null;
  for (let rIdx = 0; rIdx < Math.min(rows.length, 20); rIdx++) {
    const hCand = rows[rIdx].map(normalizeSearchText);
    const f = findCols(hCand);
    if (f.cPerson >= 0 && (f.cNet >= 0 || f.cDebt >= 0 || f.cCred >= 0)) {
      hdrRowIdx = rIdx;
      hdr = hCand;
      found = f;
      break;
    }
  }
  if (hdrRowIdx < 0 || !found) {
    return { err: 'ستون‌های الزامی CSV (مانند «طرف حساب» و «بدهکار/بستانکار/اثر خالص») پیدا نشد.' };
  }

  const col = found.col;
  const cPerson = found.cPerson;
  const cDate = col('تاریخ شمسی', 'تاریخ', 'date');
  const cTime = col('ساعت', 'time');
  const cKind = col('نوع عملیات', 'نوع', 'type', 'kind');
  const cUnit = col('کالا / واحد', 'کالا / ارز', 'کالا', 'واحد', 'unit', 'item');
  const cMeas = col('واحد اندازه‌گیری', 'واحد اندازه گيري', 'measure');
  const cDebt = found.cDebt;
  const cCred = found.cCred;
  const cNet = found.cNet;
  const cNote = col('شرح', 'توضیح', 'یادداشت', 'note', 'description');
  const cStat = col('وضعیت حساب', 'وضعیت', 'status');

  const stripQuote = v => String(v == null ? '' : v).replace(/^'+/, '').trim();
  const skipPerson = new Set(['-', 'جمع کل', 'جمع کل اشخاص']);
  const skipKind = new Set(['تراز پایان بازه', 'جمع گردش و مانده پایان', 'تراکنشی ثبت نشده', 'مانده حساب']);
  const skipNote = new Set(['تراز نهایی واحد', 'جمع مانده همه اشخاص در پایان بازه', 'حساب تسویه و بدون تراکنش در این بازه']);

  const pMap = {};
  LEDGER_STATE.people.forEach(p => { pMap[normalizeSearchText(p.name)] = p; });
  const newPeople = [];
  const txs = [];
  let skipped = 0;

  for (let i = hdrRowIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const pname = stripQuote(r[cPerson]).slice(0, 60);
    const pNorm = normalizeSearchText(pname);
    const kRaw = cKind >= 0 ? stripQuote(r[cKind]) : '';
    const kNorm = normalizeSearchText(kRaw);
    const note = cNote >= 0 ? csvCleanValue(stripQuote(r[cNote])).slice(0, 200) : '';
    const noteNorm = normalizeSearchText(note);

    if (!pname || skipPerson.has(pNorm) || (kNorm && skipKind.has(kNorm)) || (noteNorm && skipNote.has(noteNorm))) {
      skipped++;
      continue;
    }

    const rawUnitVal = cUnit >= 0 ? stripQuote(r[cUnit]) : '';
    const rawMeasVal = cMeas >= 0 ? stripQuote(r[cMeas]) : '';
    const uKey = resolveCsvUnit(rawUnitVal, rawMeasVal);
    if (!uKey) { skipped++; continue; }
    const mStr = normalizeSearchText(rawMeasVal);
    const uStr = normalizeSearchText(rawUnitVal);

    let rawNum = 0;
    const netStr = cNet >= 0 ? stripQuote(r[cNet]) : '';
    if (cNet >= 0 && netStr !== '') {
      rawNum = parseNumber(netStr);
    }
    if (!rawNum) {
      const dv2 = cDebt >= 0 ? Math.abs(parseNumber(stripQuote(r[cDebt]))) : 0;
      const cv2 = cCred >= 0 ? Math.abs(parseNumber(stripQuote(r[cCred]))) : 0;
      rawNum = dv2 - cv2;
    }
    if (!rawNum || !isFinite(rawNum)) { skipped++; continue; }

    let intVal;
    if (uKey === 'irr') {
      const isToman = mStr.includes('تومان') || (!mStr.includes('ریال') && (uStr.includes('تومان') || LEDGER_STATE.cur === 'irt'));
      intVal = Math.round(rawNum * (isToman ? 10 : 1));
    } else {
      const dec = getUnitMeta(uKey)[3];
      intVal = Math.round(rawNum * 10 ** dec);
    }
    if (!Number.isSafeInteger(intVal) || !intVal) { skipped++; continue; }

    const ts = cDate >= 0 ? parseJalaliDateTime(stripQuote(r[cDate]), cTime >= 0 ? stripQuote(r[cTime]) : '', false) : 0;
    const tVal = ts > 0 ? ts : Date.now() + i;
    const isBalanceSnapshot = cKind < 0;
    const kind = (isBalanceSnapshot || kNorm.includes('ابتدای بازه') || kNorm.includes('اول دوره')) ? 'open' : resolveCsvTxKind(kRaw, intVal);
    const stat = cStat >= 0 ? normalizeSearchText(r[cStat]) : '';
    const isVoid = stat.includes('باطل') ? 1 : 0;

    if (!pMap[pNorm]) {
      const np = { name: pname, norm: pNorm };
      pMap[pNorm] = np;
      newPeople.push(np);
    }
    txs.push({
      pNorm,
      t: tVal,
      k: kind,
      u: uKey,
      v: intVal,
      void: isVoid,
      n: note
    });
  }

  if (!txs.length) return { err: 'هیچ ردیف تراکنش معتبری در فایل CSV پیدا نشد.' };
  return { txs, newPeople, skipped };
}

function getLegacySafetyKeys() {
  const list = isDefaultShop()
    ? ['zd', 'zd_premig', 'zd_corrupt', 'goldledger.pre-idb']
    : [getShopPreMigrationKey(), getShopCorruptKey(), getShopPreIdbKey()];
  return list.filter(k => {
    try { return localStorage.getItem(k); } catch (e) { return 0; }
  });
}

async function clearLegacySafetyKeys() {
  if (!await showConfirm('نسخه‌های ایمنی قدیمی (مهاجرت، فایل خراب، فایل نسخه قبلی) پاک شوند؟ اطلاعات اصلی دست‌نخورده می‌ماند. اگر هنوز از اطلاعات اصلی پشتیبان نگرفته‌اید، اول پشتیبان بگیرید.')) return;
  getLegacySafetyKeys().forEach(k => { try { localStorage.removeItem(k); } catch (e) {} });
  renderApp();
}

async function addCustomCurrency() {
  const n = ((await showPrompt('نام ارز جدید:', '')) || '').replace(/[<>&"'`]/g, '').trim();
  if (!n) return;
  if (LEDGER_STATE.units.some(u => normalizeSearchText(u[1]) === normalizeSearchText(n))) {
    return showAlert(`واحد «${n}» از قبل وجود دارد.`);
  }
  LEDGER_STATE.units.push(['x' + LEDGER_STATE.n++, n, '', 2]);
  saveLedger();
  renderApp();
}

const readFileAsText = f => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(r.result);
  r.onerror = () => rej(r.error);
  r.readAsText(f);
});

async function readShopSnapshot(shopId) {
  if (shopId === ACTIVE_SHOP_ID && LEDGER_STATE) return deepClone(LEDGER_STATE);
  const sh = readShadowSnapshot(shopId);
  if (window.indexedDB) {
    try {
      const db = await openShopDatabase(shopId);
      const val = await idbReadValue(db, 'S');
      try { db.close(); } catch (e) {}
      if (val && typeof val === 'object') {
        if (sh && sh.data && (sh.unflushed || sh.rev > (+val.rev || 0))) {
          return mergeLedgerStates(val, sh.data).S;
        }
        return normalizeLedgerSnapshot(deepClone(val));
      }
    } catch (e) {}
  }
  try {
    const raw = localStorage.getItem(getShopStorageKey(shopId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        if (sh && sh.data) return mergeLedgerStates(parsed, sh.data).S;
        return normalizeLedgerSnapshot(deepClone(parsed));
      }
    }
  } catch (e) {}
  if (sh && sh.data) return normalizeLedgerSnapshot(deepClone(sh.data));
  return createEmptyLedger();
}

async function writeShopSnapshot(shopId, dataObj) {
  const clean = normalizeLedgerSnapshot(deepClone(dataObj));
  if (shopId === ACTIVE_SHOP_ID) {
    LEDGER_STATE = clean;
    saveLedger();
    await flushLedgerSaves();
    return;
  }
  let savedIdb = false;
  if (window.indexedDB) {
    try {
      const db = await openShopDatabase(shopId);
      await new Promise((res, rej) => {
        const tx = db.transaction('k', 'readwrite');
        tx.objectStore('k').put(clean, 'S');
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      try { db.close(); } catch (e) {}
      savedIdb = true;
    } catch (e) {}
  }
  writeShadowSnapshot(shopId, clean, !savedIdb);
  if (!savedIdb) {
    try { localStorage.setItem(getShopStorageKey(shopId), JSON.stringify(clean)); } catch (e) {}
  }
}

async function downloadAllShopsBackup() {
  const now = Date.now();
  const shops = deepClone(SHOPS_REGISTRY.shops);
  const shopsData = {};
  let totalPeople = 0, totalTx = 0;
  for (const sh of shops) {
    const d = await readShopSnapshot(sh.id);
    shopsData[sh.id] = d;
    totalPeople += (d.people || []).length;
    totalTx += (d.tx || []).length;
  }
  const checksum = sha256Hex(canonicalJson({ shops, shopsData }));
  const body = {
    format: 'gold-ledger-migration',
    version: 1,
    app: 'دفتر حساب طلافروشی',
    activeId: ACTIVE_SHOP_ID,
    created: now,
    createdJalali: formatJalaliTimestamp(now),
    shops,
    shopsData,
    checksum
  };
  const name = 'دفتر-حساب_مهاجرت-کل_' + formatJalaliIso(now).replace(/\//g, '-') + '.json';
  const ok = await confirmExportDownload({
    title: 'بسته مهاجرت کل مغازه‌ها',
    fmtLabel: 'فایل پشتیبان (JSON)',
    fmtUpper: 'JSON',
    person: `همه مغازه‌ها (${formatNum(shops.length)} مغازه، ${formatNum(totalPeople)} شخص)`,
    range: `وضعیت فعلی تا ${formatJalaliText(now)}`,
    fileName: name
  });
  if (!ok) return;
  saveBlob(new Blob([JSON.stringify(body)], { type: 'application/json;charset=utf-8' }), name);
  await showAlert(`✔ بسته مهاجرت همه مغازه‌ها ساخته شد.\nتعداد مغازه‌ها: ${formatNum(shops.length)}\nمجموع ${formatNum(totalPeople)} شخص و ${formatNum(totalTx)} تراکنش\nکد کنترل (SHA-256): ${checksum.slice(0, 16)}…`);
}

async function downloadShopBackup() {
  const r = createShopBackup();
  if (!r.ok) return showAlert('ساخت فایل پشتیبان با خطا روبه‌رو شد: بازخوانی فایل با اطلاعات فعلی نمی‌خواند. چیزی دانلود نشد؛ صفحه را تازه کنید و دوباره تلاش کنید.');
  const txSorted = (LEDGER_STATE.tx || []).slice().sort((a, b) => a.t - b.t);
  const rangeTxt = txSorted.length
    ? `از ${formatJalaliText(txSorted[0].t)} تا ${formatJalaliText(txSorted[txSorted.length - 1].t)} (${formatNum(txSorted.length)} تراکنش)`
    : `وضعیت فعلی تا ${formatJalaliText(r.body.created)}`;
  const ok = await confirmExportDownload({
    title: 'پشتیبان کامل مغازه',
    fmtLabel: 'فایل پشتیبان (JSON)',
    fmtUpper: 'JSON',
    person: `همه اشخاص (${getActiveShop().name})`,
    range: rangeTxt,
    fileName: r.name
  });
  if (!ok) return;
  saveBlob(new Blob([r.text], { type: 'application/json;charset=utf-8' }), r.name);
  const maxTxId = (LEDGER_STATE.tx || []).reduce((mx, t) => Math.max(mx, +t.id || 0), 0);
  try { localStorage.setItem(getShopBackupKey(), JSON.stringify({ t: r.body.created, j: r.body.createdJalali, name: r.name, counts: r.body.counts, maxTxId })); } catch (e) {}
  renderApp();
  await showAlert(`✔ فایل پشتیبان مغازه «${getActiveShop().name}» ساخته و راستی‌آزمایی شد.\nنام فایل: ${r.name}\nحجم: حدود ${formatNum(Math.max(1, Math.round(r.text.length / 1024)))} کیلوبایت\n${formatNum(r.body.counts.people)} شخص، ${formatNum(r.body.counts.tx)} تراکنش\nکد کنترل (SHA-256): ${r.body.checksum.slice(0, 16)}…\n\nفایل را روی فلش یا فضای ابری نگه دارید.`);
}

function getBackupReminderSettings() {
  const cfg = (LEDGER_STATE && LEDGER_STATE.meta && LEDGER_STATE.meta.bakRemind) ? LEDGER_STATE.meta.bakRemind : {};
  const everyTx = [5, 10, 25, 50].includes(+cfg.everyTx) ? +cfg.everyTx : 10;
  const everyHours = [12, 24, 72, 168].includes(+cfg.everyHours) ? +cfg.everyHours : 24;
  return { everyTx, everyHours };
}

function saveBackupReminderSettings(patch) {
  LEDGER_STATE.meta = LEDGER_STATE.meta || {};
  const cur = getBackupReminderSettings();
  const nextTx = patch && [5, 10, 25, 50].includes(+patch.everyTx) ? +patch.everyTx : cur.everyTx;
  const nextHr = patch && [12, 24, 72, 168].includes(+patch.everyHours) ? +patch.everyHours : cur.everyHours;
  LEDGER_STATE.meta.bakRemind = { everyTx: nextTx, everyHours: nextHr };
  saveLedger();
  renderApp();
  if (typeof toast === 'function') toast('✔ دوره یادآوری پشتیبان محلی ذخیره شد', 'ok');
}

function getBackupGuardStatus() {
  const { everyTx, everyHours } = getBackupReminderSettings();
  const activeTx = (LEDGER_STATE && Array.isArray(LEDGER_STATE.tx)) ? LEDGER_STATE.tx.filter(t => !t.void) : [];
  if (!activeTx.length) return { needed: false, level: 'ok', unbackedCount: 0, lastBakJalali: '', hoursSince: 0, daysSince: 0, everyTx, everyHours };
  let lb = null;
  try { lb = JSON.parse(localStorage.getItem(getShopBackupKey()) || 'null'); } catch (e) {}
  const lastTs = lb && lb.t ? +lb.t : 0;
  const lastMaxId = lb && lb.maxTxId ? +lb.maxTxId : 0;
  const unbackedCount = lastMaxId
    ? activeTx.filter(t => t.id > lastMaxId).length
    : (lastTs ? activeTx.filter(t => (t.mt || t.t) > lastTs).length : activeTx.length);
  const hoursSince = lastTs ? Math.max(0, (Date.now() - lastTs) / 36e5) : Infinity;
  const daysSince = Number.isFinite(hoursSince) ? Math.floor(hoursSince / 24) : Infinity;
  const needed = unbackedCount >= everyTx || (Number.isFinite(hoursSince) && hoursSince >= everyHours && unbackedCount > 0) || (!lb && activeTx.length >= 5);
  const urgent = (!lb && activeTx.length >= 5) || unbackedCount >= everyTx * 2 || (Number.isFinite(hoursSince) && hoursSince >= Math.max(72, everyHours * 2) && unbackedCount > 0);
  const level = urgent ? 'urgent' : (needed ? 'warn' : 'ok');
  return { needed, level, unbackedCount, lastBakJalali: lb && lb.j ? lb.j : '', hoursSince, daysSince, everyTx, everyHours };
}

async function verifyBackupFile(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let txt;
  try { txt = await readFileAsText(f); } catch (err) { return showAlert('✘ خطا در خواندن فایل.'); }
  const r = parseBackupFile(txt);
  if (r.err) return showAlert('✘ ' + r.err);
  showAlert('✔ فایل سالم است.\nنام فایل: ' + f.name + '\n' + formatBackupSummary(r));
}

async function importMergeBackup(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let txt;
  try { txt = await readFileAsText(f); } catch (err) { return showAlert('✘ خطا در خواندن فایل.'); }
  const r = parseBackupFile(txt);
  if (r.err) return showAlert('✘ ' + r.err);
  if (r.isMigration) {
    if (!await showConfirm(`ادغام بسته مهاجرت «${f.name}»\n${formatBackupSummary(r)}\n\nتراکنش‌ها و اشخاص جدید هر مغازه با اطلاعات فعلی همان مغازه (یا مغازه جدید) ادغام می‌شود. ادامه می‌دهید؟`)) return;
    let addedShops = 0, addedTx = 0, addedPpl = 0;
    for (const sh of r.migration.shops) {
      const inc = r.migration.shopsData[sh.id];
      if (!inc) continue;
      if (!SHOPS_REGISTRY.shops.some(x => x.id === sh.id)) {
        SHOPS_REGISTRY.shops.push(normalizeShop(sh));
        await writeShopSnapshot(sh.id, inc);
        addedShops++;
        addedPpl += (inc.people || []).length;
        addedTx += (inc.tx || []).length;
      } else {
        const curD = await readShopSnapshot(sh.id);
        const merged = mergeLedgerStates(curD, inc);
        await writeShopSnapshot(sh.id, merged.S);
        addedPpl += merged.st.np;
        addedTx += merged.st.nt + merged.st.ut;
      }
    }
    saveShopsRegistry();
    renderApp();
    return showAlert(`✔ ادغام بسته مهاجرت انجام شد (${formatNum(addedShops)} مغازه جدید، ${formatNum(addedPpl)} شخص، ${formatNum(addedTx)} تراکنش).`);
  }
  const preview = mergeLedgerStates(LEDGER_STATE, r.data), st = preview.st;
  if (!await showConfirm(`ادغام با فایل پشتیبان «${f.name}» برای مغازه فعلی (${getActiveShop().name})\n${formatBackupSummary(r)}\n\nنتیجه ادغام: ${formatNum(st.np)} شخص جدید، ${formatNum(st.nt)} تراکنش جدید، ${formatNum(st.ut)} تراکنش به‌روزشده${st.pm ? `، ${formatNum(st.pm)} شخص هم‌نام یکی شد` : ''}${st.dp ? `، ${formatNum(st.dp)} شخص حذف‌شده در فایل` : ''}.\nاطلاعات فعلی حفظ می‌شود. ادامه می‌دهید؟`)) return;
  const latest = mergeLedgerStates(LEDGER_STATE, r.data), st2 = latest.st;
  const rev = Math.max(+LEDGER_STATE.rev || 0, +latest.S.rev || 0);
  LEDGER_STATE = latest.S;
  LEDGER_STATE.rev = rev;
  appendAuditLog(`ادغام فایل پشتیبان: ${st2.nt} تراکنش جدید، ${st2.ut} به‌روزشده، ${st2.np} شخص جدید`);
  saveLedger();
  renderApp();
}

async function importRestoreBackup(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let txt;
  try { txt = await readFileAsText(f); } catch (err) { return showAlert('✘ خطا در خواندن فایل.'); }
  const r = parseBackupFile(txt);
  if (r.err) return showAlert('✘ ' + r.err);
  if (r.isMigration) {
    if (!await showConfirm(`بازیابی کامل بسته مهاجرت «${f.name}»\n${formatBackupSummary(r)}\n\nهمه مغازه‌های فعلی با مغازه‌های موجود در فایل جایگزین می‌شوند. ادامه می‌دهید؟`)) return;
    SHOPS_REGISTRY = {
      activeId: r.migration.activeId && r.migration.shops.some(x => x.id === r.migration.activeId)
        ? r.migration.activeId
        : r.migration.shops[0].id,
      shops: r.migration.shops.map(normalizeShop)
    };
    saveShopsRegistry();
    for (const sh of SHOPS_REGISTRY.shops) {
      await writeShopSnapshot(sh.id, r.migration.shopsData[sh.id] || createEmptyLedger());
    }
    ACTIVE_SHOP_ID = SHOPS_REGISTRY.activeId;
    LEDGER_STATE = null; RAW_STORAGE_DATA = null; KNOWN_SAVED_REV = 0; NAV_STACK = [];
    if (ACTIVE_IDB) { try { ACTIVE_IDB.close(); } catch (x) {} ACTIVE_IDB = null; }
    await bootActiveShop();
    return showAlert(`✔ بازیابی کامل ${formatNum(SHOPS_REGISTRY.shops.length)} مغازه انجام شد.`);
  }
  if (!await showConfirm(`بازیابی از فایل پشتیبان «${f.name}» برای مغازه فعلی (${getActiveShop().name})\n${formatBackupSummary(r)}\n\nاطلاعات فعلی این مغازه (${formatNum(LEDGER_STATE.people.length)} شخص، ${formatNum(LEDGER_STATE.tx.length)} تراکنش) با این فایل جایگزین می‌شود و مغازه‌های دیگر تغییری نمی‌کنند. ادامه می‌دهید؟`)) return;
  if (r.data.ver !== SCHEMA_VERSION) {
    try { localStorage.setItem(getShopPreMigrationKey(), JSON.stringify(r.data)); } catch (x) {}
  }
  const d = r.data;
  d.rev = Math.max(+d.rev || 0, KNOWN_SAVED_REV, +LEDGER_STATE.rev || 0);
  LEDGER_STATE = d;
  migrateAndSanitize();
  appendAuditLog('بازیابی از فایل پشتیبان: ' + f.name);
  saveLedger();
  renderApp();
  showAlert('✔ بازیابی برای مغازه «' + getActiveShop().name + '» انجام شد.');
}

async function importCsvBackupFile(e) {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  let txt;
  try { txt = await readFileAsText(f); } catch (err) { return showAlert('✘ خطا در خواندن فایل.'); }
  const plan = buildCsvImportPlan(txt);
  if (plan.err) return showAlert('✘ ' + plan.err);
  if (!await showConfirm(`درون‌ریزی فایل CSV «${f.name}» به مغازه «${getActiveShop().name}»\n\n• ${formatNum(plan.txs.length)} تراکنش آماده ثبت\n• ${formatNum(plan.newPeople.length)} شخص جدید ایجاد می‌شود${plan.skipped ? `\n• ${formatNum(plan.skipped)} سطر خالی یا نامعتبر نادیده گرفته می‌شود` : ''}\n\nاطلاعات فعلی حفظ شده و ردیف‌های CSV به آن‌ها افزوده می‌شوند. ادامه می‌دهید؟`)) return;

  const pByNorm = {};
  LEDGER_STATE.people.forEach(p => { pByNorm[normalizeSearchText(p.name)] = p; });
  const now = Date.now();
  let addedPeopleCount = 0;
  plan.newPeople.forEach(np => {
    if (!pByNorm[np.norm]) {
      const pObj = { id: LEDGER_STATE.n++, uid: generateUid(), name: np.name, arch: 0, mt: now, ob: { st: 'zero', at: now } };
      LEDGER_STATE.people.push(pObj);
      pByNorm[np.norm] = pObj;
      addedPeopleCount += 1;
    }
  });
  const activeOpenKeys = new Set();
  LEDGER_STATE.tx.forEach(tx => {
    if (!tx.void && tx.k === 'open') activeOpenKeys.add(tx.p + '|' + tx.u);
  });
  const importedOpenPids = new Set();
  let addedTxCount = 0;
  let skippedGuardCount = 0;
  plan.txs.forEach(t => {
    const pObj = pByNorm[t.pNorm];
    if (!pObj) return;
    if (typeof getPersonLockError === 'function' && getPersonLockError(pObj.id, t.t)) {
      skippedGuardCount += 1;
      return;
    }
    if (t.k === 'open' && !t.void) {
      const openKey = pObj.id + '|' + t.u;
      if (activeOpenKeys.has(openKey)) {
        skippedGuardCount += 1;
        return;
      }
      if (typeof hasNonOpeningTxForUnit === 'function' && hasNonOpeningTxForUnit(pObj.id, t.u)) {
        skippedGuardCount += 1;
        return;
      }
      activeOpenKeys.add(openKey);
      importedOpenPids.add(pObj.id);
    }
    LEDGER_STATE.tx.push({
      id: LEDGER_STATE.n++,
      uid: generateUid(),
      p: pObj.id,
      t: t.t,
      k: t.k,
      u: t.u,
      v: t.v,
      n: t.n || '',
      void: t.void ? 1 : 0,
      mt: now,
      d: t.d || {}
    });
    addedTxCount += 1;
  });
  importedOpenPids.forEach(pid => {
    const pObj = LEDGER_STATE.people.find(x => x.id === pid);
    if (pObj) {
      pObj.ob = { st: 'set', at: now };
      pObj.mt = now;
    }
  });
  sanitizeLedgerState(LEDGER_STATE);
  appendAuditLog(`درون‌ریزی CSV (${f.name}): ${addedTxCount} تراکنش، ${addedPeopleCount} شخص جدید` + (skippedGuardCount ? ` (${skippedGuardCount} ردیف تکراری/قفل‌شده نادیده گرفته شد)` : ''));
  saveLedger();
  renderApp();
  await showAlert(`✔ درون‌ریزی CSV با موفقیت انجام شد.\n${formatNum(addedTxCount)} تراکنش و ${formatNum(addedPeopleCount)} شخص جدید به «${getActiveShop().name}» اضافه شد.` + (skippedGuardCount ? `\n${formatNum(skippedGuardCount)} ردیف تکراری یا دارای محدودیت مانده/قفل نادیده گرفته شد.` : ''));
}
