// ================= شرح تراکنش، سند یکپارچه، ویرایش، ابطال و حذف کامل =================
const isBundleTx = t => !!(t && t.g != null && t.d && t.d.bundle && !t.d.adj && !t.d.rev);
const isMultiMoneyLeg = t => !!(t && t.g != null && !isBundleTx(t) && (t.k === 'recv' || t.k === 'pay') && t.u === 'irr' && !(t.d && (t.d.adj || t.d.rev || t.d.autoRcv)));
const isMultiTrLeg = t => !!(t && t.g != null && !isBundleTx(t) && t.k === 'tr' && !(t.d && (t.d.adj || t.d.rev || t.d.autoRcv)));
const isMultiBatchLeg = t => isMultiMoneyLeg(t) || isMultiTrLeg(t);

function extractBundleSubItems(legs) {
  const byKey = new Map();
  const order = [];
  (legs || []).forEach(r => {
    if (!r) return;
    const rd = r.d || {};
    const key = rd.sg != null ? ('sg:' + rd.sg) : ('id:' + r.id);
    if (!byKey.has(key)) {
      byKey.set(key, []);
      order.push(key);
    }
    byKey.get(key).push(r);
  });
  const items = order.map(key => {
    const arr = byKey.get(key);
    const primary = arr.find(x => (x.u === 'irr' && x.d && x.d.it) || !(x.d && x.d.lg)) || arr[0];
    const leg2 = arr.find(x => x !== primary && ((x.d && x.d.lg) || (x.u !== 'irr' && primary.u === 'irr'))) || null;
    const pd = primary.d || {};
    const bi = pd.bi || (leg2 && leg2.d && leg2.d.bi) || 999999;
    return {
      sg: pd.sg != null ? pd.sg : primary.id,
      bi,
      k: primary.k,
      main: primary,
      leg2,
      legs: arr,
      ln: pd.ln || (leg2 && leg2.d && leg2.d.ln) || ''
    };
  });
  items.sort((a, b) => a.bi - b.bi || a.main.id - b.main.id);
  return items;
}

function summarizeBundleByUnit(legs) {
  const order = [];
  const byUnit = {};
  (legs || []).forEach(r => {
    if (!r || !r.u) return;
    if (!byUnit[r.u]) {
      byUnit[r.u] = { u: r.u, sumSigned: 0, effSigned: 0, touchCount: 0 };
      order.push(r.u);
    }
    const slot = byUnit[r.u];
    slot.touchCount += 1;
    slot.sumSigned += r.v;
    if (typeof isEffectiveTx !== 'function' || isEffectiveTx(r)) {
      slot.effSigned += r.v;
    }
  });
  return order.map(u => byUnit[u]);
}

function formatBundleSubItemLine(sub, idx) {
  const t = sub.main, leg2 = sub.leg2, d = t.d || {};
  const kindLbl = TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت');
  const numPrefix = `${toPersianDigits(idx + 1)}) `;
  const extraBits = [];

  let core = '';
  if ((t.k === 'buy' || t.k === 'sell') && leg2) {
    const unitKey = d.it || leg2.u;
    const qtyVal = d.q != null ? d.q : Math.abs(leg2.v);
    const qtyTxt = unitKey === 'g'
      ? (qtyVal / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم طلا'
      : d.c
        ? (toPersianDigits(d.c) + ' عدد ' + getUnitMeta(unitKey)[1])
        : formatUnitAmount(qtyVal, unitKey);
    const totIrrTxt = formatUnitAmount(Math.abs(t.v), 'irr');
    core = `${kindLbl} ${qtyTxt} — ${totIrrTxt}`;
    if (d.m) extraBits.push('مظنه ' + formatUnitAmount(d.m, 'irr'));
    else if (d.r) extraBits.push((unitKey === 'g' ? 'فی ' : 'نرخ ') + formatUnitAmount(d.r, 'irr'));
  } else {
    core = `${kindLbl} ${formatUnitAmount(Math.abs(t.v), t.u)}`;
    if (t.u === 'irr' && d.pm) {
      const pmLbl = normalizePaymentMethod(d.pm);
      let ck = pmLbl;
      if (pmLbl === 'چک') {
        ck += (d.ck ? ' شماره ' + toPersianDigits(d.ck) : '') +
          (d.cd ? ' · سررسید ' + formatJalaliText(d.cd) : '') +
          (d.bn ? ' · برگشتی' : d.cl ? ' · وصول‌شده' : d.pend ? ' · در انتظار وصول' : '');
      }
      extraBits.push(ck);
    }
    if (d.b) extraBits.push('بابت ' + d.b);
    if (d.rf) extraBits.push('از ' + d.rf);
    if (d.pt) extraBits.push('به ' + d.pt);
  }
  const gObj = d.g || (leg2 && leg2.d && leg2.d.g);
  if (gObj) {
    extraBits.push(`ترازو ${formatNum(gObj.w)} گرم · عیار ${formatNum(gObj.k)}${gObj.st ? ' · انگ ' + gObj.st : ''}${gObj.lab ? ' · ' + gObj.lab : ''}${gObj.pendAssay ? ' (به شرط ری)' : ''}`);
  }
  const agObj = d.ag && d.ag.w > 0 ? d.ag : (leg2 && leg2.d && leg2.d.ag && leg2.d.ag.w > 0 ? leg2.d.ag : null);
  if (agObj) {
    extraBits.push(`نقره عیار ${formatNum(agObj.k)} · معادل ۹۹۹: ${formatNum(agObj.eq)} گرم`);
  }
  if (d.ln) extraBits.push('توضیح: ' + d.ln);
  return numPrefix + core + (extraBits.length ? ' · ' + extraBits.join(' · ') : '');
}

function buildBundleDetailLines(t, legs) {
  const subs = extractBundleSubItems(legs);
  const unitSums = summarizeBundleByUnit(legs);
  const lines = [`سند چندردیفی (${toPersianDigits(subs.length)} معامله)`];
  subs.forEach((sub, idx) => lines.push(formatBundleSubItemLine(sub, idx)));
  if (unitSums.length) {
    const netParts = unitSums.map(us => {
      const sig = us.u === 'irr' ? isSignificantMoney(us.sumSigned) : Math.abs(us.sumSigned) > 0;
      if (!sig) return `${getUnitMeta(us.u)[1]}: تسویه (۰)`;
      return `${formatUnitAmount(Math.abs(us.sumSigned), us.u)} (${us.sumSigned > 0 ? 'طلب ما' : 'بدهی ما'})`;
    });
    lines.push('اثر خالص سند: ' + netParts.join(' · '));
  }
  if (legs.some(r => r.d && r.d.edOf)) lines.push('ویرایش‌شده');
  const docNote = (legs.find(r => r.n) || t).n;
  if (docNote) lines.push('توضیح سند: ' + docNote);
  const vr = (legs.find(r => r.vr) || t).vr;
  if (vr) lines.push('دلیل ابطال: ' + vr);
  return lines;
}

function summarizeMultiBatchByUnit(legs) {
  const order = [];
  const byUnit = {};
  (legs || []).forEach(r => {
    if (!byUnit[r.u]) {
      byUnit[r.u] = { u: r.u, sumSigned: 0, sumAbs: 0, effSigned: 0, effAbs: 0, count: 0 };
      order.push(r.u);
    }
    const slot = byUnit[r.u];
    slot.count += 1;
    slot.sumSigned += r.v;
    slot.sumAbs += Math.abs(r.v);
    if (typeof isEffectiveTx !== 'function' || isEffectiveTx(r)) {
      slot.effSigned += r.v;
      slot.effAbs += Math.abs(r.v);
    }
  });
  return order.map(u => byUnit[u]);
}

function summarizeMultiBatchByRecipient(legs) {
  const order = [];
  const byKey = {};
  (legs || []).forEach(r => {
    const rawName = String((r && r.d && r.d.b) || '').trim().replace(/\s+/g, ' ');
    const key = rawName || '__unnamed__';
    if (!byKey[key]) {
      byKey[key] = {
        key,
        label: rawName || 'بدون نام (عمومی)',
        named: !!rawName,
        count: 0,
        unitOrder: [],
        byUnit: {}
      };
      order.push(key);
    }
    const grp = byKey[key];
    grp.count += 1;
    const uk = r.u || 'irr';
    if (!grp.byUnit[uk]) {
      grp.byUnit[uk] = { u: uk, sumAbs: 0, sumSigned: 0, effAbs: 0, count: 0, values: [] };
      grp.unitOrder.push(uk);
    }
    const us = grp.byUnit[uk];
    const absVal = Math.abs(r.v);
    us.count += 1;
    us.sumAbs += absVal;
    us.sumSigned += r.v;
    us.values.push(absVal);
    if (typeof isEffectiveTx !== 'function' || isEffectiveTx(r)) {
      us.effAbs += absVal;
    }
  });
  return order.map(k => byKey[k]);
}

function formatMultiBatchRecipientLines(legs, itemNoun) {
  const groups = summarizeMultiBatchByRecipient(legs);
  if (!groups.length || !groups.some(g => g.named)) return [];
  const noun = itemNoun || 'مورد';
  const out = [];
  groups.forEach(g => {
    const unitParts = g.unitOrder.map(uk => formatUnitAmount(g.byUnit[uk].sumAbs, uk)).join(' + ');
    out.push(`${g.label}: ${toPersianDigits(g.count)} ${noun} - ارزش کل: ${unitParts}`);
  });
  return out;
}

function formatMeltedPiecesDetailLines(gpArr) {
  if (!Array.isArray(gpArr) || !gpArr.length) return [];
  const sumW = Math.round(gpArr.reduce((s, p) => s + (+p.w || 0), 0) * 1000) / 1000;
  const sumEq = Math.round(gpArr.reduce((s, p) => s + (+p.eq || 0), 0) * 1000) / 1000;
  const sumEqTxt = sumEq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() });
  const out = [
    `تعداد ${toPersianDigits(gpArr.length)} قطعه آبشده · جمع ترازو: ${formatNum(sumW)} گرم · جمع معادل ۷۵۰: ${sumEqTxt} گرم`
  ];
  gpArr.forEach((p, idx) => {
    const eqTxt = Number(p.eq || 0).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() });
    out.push(`${toPersianDigits(idx + 1)}) انگ ${p.st || '—'} · آزمایشگاه ${p.lab || '—'} · ترازو ${formatNum(p.w)} گرم · عیار ${formatNum(p.k)} ← معادل ۷۵۰: ${eqTxt} گرم`);
  });
  return out;
}

const buildUnifiedDocDetailLines = (t, leg2, legs, opts) => {
  if (!t) return [];
  const customerSafe = !!(opts && opts.customerSafe);
  if (legs && legs.length > 1 && legs.some(r => isBundleTx(r))) {
    return buildBundleDetailLines(t, legs, opts);
  }
  if (legs && legs.length > 1 && !leg2) {
    const lines = [];
    if (t.x) lines.push(t.x);
    if (t.k === 'tr') {
      const firstTo = legs.find(r => r.d && r.d.to);
      const firstFrom = legs.find(r => r.d && r.d.from);
      const dirTxt = firstTo
        ? ('حواله به ' + getPersonName(firstTo.d.to))
        : (firstFrom ? ('حواله از ' + getPersonName(firstFrom.d.from)) : 'حواله');
      const unitSums = summarizeMultiBatchByUnit(legs);
      const unitSumTxt = unitSums.map(us => formatUnitAmount(us.sumAbs, us.u)).join(' + ');
      lines.push(`${dirTxt} (${toPersianDigits(legs.length)} حواله) - ارزش کل: ${unitSumTxt}`);
      formatMultiBatchRecipientLines(legs, 'حواله').forEach(l => lines.push(l));
      legs.forEach((r, idx) => {
        const rd = r.d || {};
        let rowTxt = formatUnitAmount(Math.abs(r.v), r.u);
        if (r.u === 'irr' && rd.pm) {
          rowTxt += ' · ' + normalizePaymentMethod(rd.pm);
        } else if (rd.wt) {
          rowTxt += ' · وزن ' + Number(rd.wt).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم';
        }
        const bPrefix = rd.b ? (rd.b + ' - ') : '';
        lines.push(`${toPersianDigits(idx + 1)}. ${bPrefix}${rowTxt}`);
      });
    } else {
      const totalV = legs.reduce((s, r) => s + Math.abs(r.v), 0);
      const effV = legs.reduce((s, r) => s + (isEffectiveTx(r) ? Math.abs(r.v) : 0), 0);
      const kindLbl = TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت');
      const uniquePms = Array.from(new Set(legs.map(r => normalizePaymentMethod((r.d && r.d.pm) || 'نقد'))));
      const samePm = uniquePms.length === 1 ? uniquePms[0] : '';
      const itemNoun = samePm ? (samePm.includes('حواله') ? 'حواله' : (samePm === 'چک' ? 'چک' : 'مورد')) : 'مورد';
      let hdr = samePm
        ? `${kindLbl} ${toPersianDigits(legs.length)} ${samePm} - ارزش کل ${formatUnitAmount(totalV, 'irr')}`
        : `${kindLbl} ${toPersianDigits(legs.length)} مورد - ارزش کل ${formatUnitAmount(totalV, 'irr')}`;
      if (effV !== totalV) {
        hdr += ` · مؤثر در حساب: ${formatUnitAmount(effV, 'irr')}`;
      }
      lines.push(hdr);
      formatMultiBatchRecipientLines(legs, itemNoun).forEach(l => lines.push(l));
      legs.forEach((r, idx) => {
        const rd = r.d || {};
        const pmLbl = normalizePaymentMethod(rd.pm || 'نقد');
        let ckTxt = '';
        if (pmLbl === 'چک') {
          ckTxt = (rd.ck ? ' شماره ' + toPersianDigits(rd.ck) : '') +
            (rd.cd ? ' · سررسید ' + formatJalaliText(rd.cd) : '') +
            (rd.bn ? ' · برگشت‌خورده' : rd.cl ? ' · وصول‌شده' : rd.pend ? ' · در انتظار وصول' : '');
        }
        const amtStr = formatUnitAmount(Math.abs(r.v), 'irr');
        const pmExtra = samePm ? '' : (' · ' + pmLbl);
        if (rd.b) {
          lines.push(`${toPersianDigits(idx + 1)}. ${rd.b} - ${amtStr}${pmExtra}${ckTxt}`);
        } else {
          lines.push(`${toPersianDigits(idx + 1)}. ${amtStr} · ${pmLbl}${ckTxt}`);
        }
      });
    }
    if (legs.some(r => r.d && r.d.edOf)) lines.push('ویرایش‌شده');
    if (t.n) lines.push('توضیح: ' + t.n);
    if (t.vr) lines.push('دلیل ابطال: ' + t.vr);
    return lines;
  }
  if (!leg2) {
    const td = t.d || {};
    if (Array.isArray(td.gp) && td.gp.length) {
      const lines = [];
      if (t.x) lines.push(t.x);
      formatMeltedPiecesDetailLines(td.gp).forEach(l => lines.push(l));
      if (td.adj) lines.push('اصلاح پس از آزمایش');
      if (td.edOf) lines.push('ویرایش‌شده');
      if (td.to) lines.push('حواله به ' + getPersonName(td.to));
      if (td.from) lines.push('حواله از ' + getPersonName(td.from));
      if (td.autoRcv) lines.push(customerSafe ? 'تحویل فیزیکی کالا' : (td.duo ? 'تحویل فیزیکی کالا در معامله دوطرفه' : 'تحویل فیزیکی کالا (تأیید دریافت در خرید)'));
      if (td.b) lines.push('بابت ' + td.b);
      if (t.n) lines.push('توضیح: ' + t.n);
      if (t.vr) lines.push('دلیل ابطال: ' + t.vr);
      return lines;
    }
    const s = formatTxDescription(t, null, null, opts);
    return s ? [s] : [];
  }
  const d = t.d || {}, lines = [];
  if (t.x) lines.push(t.x);

  if (t.k === 'buy' || t.k === 'sell') {
    const qtyVal = d.q != null ? d.q : Math.abs(leg2.v);
    const unitKey = d.it || leg2.u;
    const itemDesc = unitKey === 'g'
      ? (qtyVal / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم طلای آبشده'
      : d.c
        ? (d.c.toLocaleString('fa-IR') + ' عدد ' + getUnitMeta(unitKey)[1] + (d.wt ? ' · وزن کل ' + d.wt.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم' : ''))
        : formatUnitAmount(qtyVal, unitKey);
    const totalIrrTxt = formatUnitAmount(Math.abs(t.v), 'irr');
    lines.push(`${t.k === 'buy' ? 'خرید' : 'فروش'} ${itemDesc} به مبلغ کل ${totalIrrTxt}`);

    const rateBits = [];
    if (d.m) rateBits.push('مظنه ' + formatUnitAmount(d.m, 'irr') + (d.am ? ' (ورود بر اساس مبلغ)' : ''));
    if (d.r) rateBits.push((unitKey === 'g' ? 'ارزش هر گرم ' : 'نرخ هر واحد ') + formatUnitAmount(d.r, 'irr'));
    if (rateBits.length) lines.push(rateBits.join(' · '));

    lines.push(t.k === 'buy'
      ? `اثر حساب: طلب کالا ${formatUnitAmount(Math.abs(leg2.v), leg2.u)} · بدهی وجه ${totalIrrTxt}`
      : `اثر حساب: بدهی کالا ${formatUnitAmount(Math.abs(leg2.v), leg2.u)} · طلب وجه ${totalIrrTxt}`);

    const gObj = d.g || (leg2 && leg2.d && leg2.d.g);
    if (gObj) {
      lines.push(`ترازو ${formatNum(gObj.w)} گرم · انگ ${gObj.st || '—'} · عیار ${formatNum(gObj.k)} · معادل ۷۵۰: ${Number(gObj.eq).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم` + (gObj.lab ? ` · آزمایشگاه ${gObj.lab}` : '') + (gObj.pendAssay ? ' · به شرط ری (بدون تأیید آزمایشگاه)' : ''));
    }
    const gpArr = (Array.isArray(d.gp) && d.gp.length) ? d.gp : (leg2 && leg2.d && Array.isArray(leg2.d.gp) && leg2.d.gp.length ? leg2.d.gp : null);
    if (gpArr) {
      formatMeltedPiecesDetailLines(gpArr).forEach(l => lines.push(l));
    }
    const agObj = (d.ag && d.ag.w > 0) ? d.ag : (leg2 && leg2.d && leg2.d.ag && leg2.d.ag.w > 0 ? leg2.d.ag : null);
    if (agObj) {
      lines.push(`نقره ترازو ${formatNum(agObj.w)} گرم · عیار ${formatNum(agObj.k)} · معادل ۹۹۹: ${formatNum(agObj.eq)} گرم`);
    }
    if (d.sb && Array.isArray(d.sb.items) && d.sb.items.length) {
      const sbTxt = d.sb.items.map(it => `${toPersianDigits(it.c)}×${it.w === 1000 ? '۱ کیلو' : formatNum(it.w) + ' گرم'}${it.br ? ' ' + it.br : ''}`).join(' + ');
      lines.push(`تفکیک شمش نقره: ${sbTxt} (جمع ${formatNum(d.sb.totW || (qtyVal / 1000))} گرم)`);
    }
    if (!customerSafe && d.duo && d.linkP) {
      lines.push((t.k === 'buy' ? 'معامله دوطرفه (فروش هم‌زمان به ' : 'معامله دوطرفه (تأمین هم‌زمان از ') + getPersonName(d.linkP) + ')' + (d.pf > 0 ? ' · سود ' + formatUnitAmount(d.pf, 'irr') : ''));
    }
    if (d.rcvG && typeof LEDGER_STATE !== 'undefined' && LEDGER_STATE && Array.isArray(LEDGER_STATE.tx)) {
      const rcvRow = LEDGER_STATE.tx.find(r => r.g === d.rcvG && r.k === 'recv');
      if (rcvRow) {
        const rcvDoc = typeof formatTxDocNumber === 'function' ? formatTxDocNumber(rcvRow) : (rcvRow.doc || rcvRow.g || rcvRow.id);
        lines.push(`تحویل فیزیکی کالا ثبت شده (سند ${rcvDoc}${rcvRow.void ? ' — باطل‌شده' : ''})`);
      }
    }
  } else if (t.k === 'cv') {
    if ((d.fromU === 'irr' && (d.tu === 'g' || d.tu === 'ag')) || ((d.fromU === 'g' || d.fromU === 'ag') && d.tu === 'irr')) {
      const isAgCv = d.tu === 'ag' || d.fromU === 'ag';
      const metalLbl = isAgCv ? 'گرم نقره ۹۹۹' : 'گرم طلای ۷۵۰';
      const gVal = d.q != null ? d.q : Math.abs(leg2.v);
      const gTxt = (gVal / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' ' + metalLbl;
      const mVal = d.fromU === 'irr' ? (d.fq != null ? d.fq : Math.abs(t.v)) : (d.tq != null ? d.tq : Math.abs(t.v));
      const mTxt = formatUnitAmount(mVal, 'irr');
      lines.push(d.fromU === 'irr' ? `تبدیل مانده پولی (${mTxt}) به ${gTxt}` : `تبدیل ${gTxt} به مبلغ پولی (${mTxt})`);
      const rateBits = [];
      if (d.m) rateBits.push('مظنه ' + formatUnitAmount(d.m, 'irr'));
      if (d.r) rateBits.push('ارزش هر گرم ' + formatUnitAmount(d.r, 'irr'));
      if (rateBits.length) lines.push(rateBits.join(' · '));
      if (d.refDoc) lines.push('بابت معامله سند ' + d.refDoc);
    } else if (d.tu) {
      lines.push('تبدیل ' + (d.fq ? formatUnitAmount(d.fq, d.fromU) : getUnitMeta(d.fromU || leg2.u)[1]) + ' به ' + formatUnitAmount(d.tq, d.tu) + (d.cvMode === 'val' ? ' (بر اساس ارزش لحظه‌ای)' : '') + (d.ck ? ' · عیار ' + formatNum(d.ck) : '') + (d.eq ? ' · معادل ۷۵۰: ' + d.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم' : ''));
      if (d.eqIrr) lines.push('ارزش معادل ' + formatUnitAmount(d.eqIrr, 'irr'));
      if (d.tr && d.tu) lines.push('نرخ ' + getUnitMeta(d.tu)[1] + ' ' + formatUnitAmount(d.tr, 'irr'));
    }
  }

  if (d.edOf) lines.push('ویرایش‌شده');
  if (t.n) lines.push('توضیح: ' + t.n);
  if (t.vr) lines.push('دلیل ابطال: ' + t.vr);
  return lines;
};

const formatTxDescription = (t, leg2, legs, opts) => {
  const customerSafe = !!(opts && opts.customerSafe);
  if (legs && legs.length > 1 && legs.some(r => isBundleTx(r))) return buildBundleDetailLines(t, legs, opts).join(' | ');
  if (leg2 || (legs && legs.length > 1)) return buildUnifiedDocDetailLines(t, leg2, legs, opts).join(' · ');
  const d = t.d || {}, parts = [];
  if (t.x) parts.push(t.x);
  if (d.lg && d.fromU) parts.push((TX_LABELS[t.k] || '') + ' · تبدیل از ' + (d.fq ? formatUnitAmount(d.fq, d.fromU) : getUnitMeta(d.fromU)[1]) + (d.eqIrr ? ' · معادل ' + formatUnitAmount(d.eqIrr, 'irr') : ''));
  else if (d.lg) parts.push((TX_LABELS[t.k] || '') + ' · تعهد کالا');
  if (d.cg && Array.isArray(d.cg.items)) {
    const ls = d.cg.items.map(it => it.c.toLocaleString('fa-IR') + ' ' + it.n).join(' + ');
    parts.push(`طلایی کردن سکه${d.cg.grp === 'cn' ? ' غیربانکی' : ' بانکی'}: ${ls} · وزن کل ${d.cg.w.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() })} گرم · عیار ${formatNum(d.cg.k)} · معادل ۷۵۰: ${d.cg.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم`);
  }
  if (d.sb && Array.isArray(d.sb.items) && d.sb.items.length) {
    const sbTxt = d.sb.items.map(it => `${toPersianDigits(it.c)}×${it.w === 1000 ? '۱ کیلو' : formatNum(it.w) + ' گرم'}${it.br ? ' ' + it.br : ''}`).join(' + ');
    parts.push(`شمش نقره: ${sbTxt}`);
  }
  if (d.ag && d.ag.w > 0) {
    parts.push(`نقره ترازو ${formatNum(d.ag.w)} گرم · عیار ${formatNum(d.ag.k)} · معادل ۹۹۹: ${formatNum(d.ag.eq)} گرم`);
  }
  if (t.k === 'cv' && !d.lg && ((d.fromU === 'irr' && (d.tu === 'g' || d.tu === 'ag')) || ((d.fromU === 'g' || d.fromU === 'ag') && d.tu === 'irr'))) {
    const isAgCv = d.tu === 'ag' || d.fromU === 'ag';
    const gTxt = ((d.q || 0) / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + (isAgCv ? ' گرم نقره ۹۹۹' : ' گرم طلای ۷۵۰');
    const mTxt = formatUnitAmount(d.fromU === 'irr' ? (d.fq != null ? d.fq : Math.abs(t.v)) : (d.tq != null ? d.tq : Math.abs(t.v)), 'irr');
    parts.push(d.fromU === 'irr' ? `تبدیل مانده پولی (${mTxt}) به ${gTxt}` : `تبدیل ${gTxt} به مبلغ پولی (${mTxt})`);
    if (d.refDoc) parts.push('بابت معامله سند ' + d.refDoc);
  } else if (d.it) {
    const itemDesc = d.it === 'g'
      ? (d.q / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم طلا'
      : d.c
        ? (d.c.toLocaleString('fa-IR') + ' عدد ' + getUnitMeta(d.it)[1] + (d.wt != null ? ' · وزن ' + d.wt.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم' : ''))
        : formatUnitAmount(d.q, d.it);
    parts.push(d.fromU === 'irr' ? ('تبدیل مانده پولی به ' + itemDesc) : ((TX_LABELS[t.k] || '') + ' ' + itemDesc));
  } else if (t.k === 'cv' && d.tu && !d.lg) {
    parts.push('تبدیل به ' + formatUnitAmount(d.tq, d.tu) + (d.cvMode === 'val' ? ' (بر اساس ارزش لحظه‌ای)' : '') + (d.ck ? ' · عیار ' + formatNum(d.ck) : '') + (d.eq ? ' · معادل ۷۵۰: ' + d.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم' : ''));
    if (d.eqIrr) parts.push('ارزش معادل ' + formatUnitAmount(d.eqIrr, 'irr'));
  }
  if (d.m) parts.push('مظنه ' + formatUnitAmount(d.m, 'irr') + (d.am ? ' (ورود بر اساس مبلغ)' : ''));
  if (d.r) parts.push((d.it === 'g' ? 'ارزش هر گرم ' : 'نرخ ') + formatUnitAmount(d.r, 'irr'));
  if (d.tr && d.tu) parts.push('نرخ ' + getUnitMeta(d.tu)[1] + ' ' + formatUnitAmount(d.tr, 'irr'));
  if (d.g) parts.push(`ترازو ${formatNum(d.g.w)} گرم · انگ ${d.g.st || '—'} · عیار ${formatNum(d.g.k)} · معادل ۷۵۰: ${Number(d.g.eq).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم` + (d.g.lab ? ` · آزمایشگاه ${d.g.lab}` : '') + (d.g.pendAssay ? ' · به شرط ری (موقت)' : ''));
  if (Array.isArray(d.gp) && d.gp.length) {
    parts.push(formatMeltedPiecesDetailLines(d.gp).join('\n'));
  }
  if (d.adj) parts.push('اصلاح پس از آزمایش');
  if (d.rev) parts.push('برگشت چک');
  if (d.edOf) parts.push('ویرایش‌شده');
  if (d.to) parts.push('حواله به ' + getPersonName(d.to));
  if (d.from) parts.push('حواله از ' + getPersonName(d.from));
  if (!customerSafe && d.duo && d.linkP && !d.lg && !d.autoRcv) {
    parts.push((t.k === 'buy' ? 'معامله دوطرفه (فروش به ' : 'معامله دوطرفه (تأمین از ') + getPersonName(d.linkP) + ')' + (d.pf > 0 ? ' · سود ' + formatUnitAmount(d.pf, 'irr') : ''));
  }
  if (d.autoRcv) parts.push(customerSafe ? 'تحویل فیزیکی کالا' : (d.duo ? 'تحویل فیزیکی کالا (دوطرفه)' : 'تحویل فیزیکی کالا'));
  if (d.rf) parts.push('از: ' + d.rf);
  if (d.pt) parts.push('به: ' + d.pt);
  if (d.wt && !d.it && !d.tu) parts.push('وزن ' + d.wt.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم');
  if (d.pm) {
    const pmLbl = normalizePaymentMethod(d.pm);
    parts.push(pmLbl + (d.ck ? ' شماره ' + d.ck : '') + (d.cd ? ' · سررسید ' + formatJalaliText(d.cd) : '') +
      (d.bn ? ' · برگشت‌خورده' : d.cl ? ' · وصول‌شده' : d.pend ? ' · در انتظار وصول' : ''));
  }
  if (d.b) parts.push('بابت ' + d.b);
  if (d.ln) parts.push('توضیح ردیف: ' + d.ln);
  if (t.n) parts.push('توضیح: ' + t.n);
  if (t.vr) parts.push('دلیل ابطال: ' + t.vr);
  return parts.join(' · ');
};

function buildSingleDocReceiptText(txId, customerSafe) {
  const t0 = LEDGER_STATE.tx.find(x => x.id === txId);
  if (!t0) return '';
  const p = LEDGER_STATE.people.find(x => x.id === t0.p);
  const pName = p ? p.name : getPersonName(t0.p);
  const pActive = LEDGER_STATE.tx.filter(x => x.p === t0.p && !!x.void === !!t0.void);
  const docs = groupUnifiedDocuments(pActive);
  const doc = docs.find(d => d.main.id === t0.id || (d.leg2 && d.leg2.id === t0.id) || (d.legs && d.legs.some(l => l.id === t0.id))) || { main: t0, leg2: null, legs: [t0] };
  const t = doc.main, leg2 = doc.leg2 || null, legs = (doc.legs && doc.legs.length > 1) ? doc.legs : null;
  const shop = getActiveShop();
  const brand = typeof getShopBrand === 'function' ? getShopBrand() : {};
  const headerName = (brand && brand.title) ? brand.title : shop.name;
  const kindLbl = doc.isBundle ? TX_LABELS.bundle : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'));
  const docDisp = typeof formatBrandedInvoiceNumber === 'function' ? formatBrandedInvoiceNumber(formatTxDocNumber(t)) : formatTxDocNumber(t);
  const lines = [
    `رسید سند ${docDisp} — ${headerName}`,
    `طرف حساب: ${pName}`,
    `تاریخ: ${toPersianDigits(formatJalaliIso(t.t))} ساعت ${toPersianDigits(formatTimeHm(t.t))}`,
    `نوع عملیات: ${kindLbl}${t.void ? ' (باطل‌شده)' : ''}`,
    '--------------------'
  ];
  const detLines = buildUnifiedDocDetailLines(t, leg2, legs, { customerSafe: !!customerSafe });
  if (detLines.length) {
    detLines.forEach(l => lines.push(l));
  } else {
    lines.push(`مقدار: ${formatUnitAmount(Math.abs(t.v), t.u)}`);
  }
  if (!t.void && typeof buildTxAfterBalanceMap === 'function') {
    const afMap = buildTxAfterBalanceMap(t.p);
    const afterKey = (doc.lastLeg && doc.lastLeg.id) || (legs && legs.length ? legs[legs.length - 1].id : t.id);
    const afEntry = afMap[afterKey];
    const afterBal = (afEntry && afEntry.after) ? afEntry.after : null;
    if (afterBal) {
      const balParts = LEDGER_STATE.units
        .map(u => u[0])
        .filter(k => afterBal[k] && (k !== 'irr' || isSignificantMoney(afterBal[k])))
        .map(k => `${formatUnitAmount(afterBal[k], k)} (${formatBalanceDirection(afterBal[k])})`);
      lines.push('--------------------');
      lines.push('مانده حساب پس از این سند: ' + (balParts.length ? balParts.join(' · ') : 'تسویه‌شده'));
    }
  }
  if (brand && brand.phone) lines.push('تلفن: ' + toPersianDigits(brand.phone));
  if (brand && brand.footerNote) lines.push(brand.footerNote);
  return lines.join('\n');
}

function openViewTransactionModal(txId) {
  const t0 = LEDGER_STATE.tx.find(x => x.id === txId);
  if (!t0) return;
  const p = LEDGER_STATE.people.find(x => x.id === t0.p);
  const pName = p ? p.name : getPersonName(t0.p);
  const pActive = LEDGER_STATE.tx.filter(x => x.p === t0.p && !!x.void === !!t0.void);
  const docs = groupUnifiedDocuments(pActive);
  const doc = docs.find(d => d.main.id === t0.id || (d.leg2 && d.leg2.id === t0.id) || (d.legs && d.legs.some(l => l.id === t0.id))) || { main: t0, leg2: null, legs: [t0] };
  const t = doc.main, leg2 = doc.leg2 || null, legs = (doc.legs && doc.legs.length > 1) ? doc.legs : null;
  const detLines = buildUnifiedDocDetailLines(t, leg2, legs, { customerSafe: false });
  const kindLbl = doc.isBundle ? TX_LABELS.bundle : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'));
  const badgeCls = doc.isBundle ? 'k-bundle' : ('k-' + (t.k || 'x'));
  let afterHtml = '';
  if (!t.void && typeof buildTxAfterBalanceMap === 'function') {
    const afMap = buildTxAfterBalanceMap(t.p);
    const afterKey = (doc.lastLeg && doc.lastLeg.id) || (legs && legs.length ? legs[legs.length - 1].id : t.id);
    const afEntry = afMap[afterKey];
    const afterBal = (afEntry && afEntry.after) ? afEntry.after : null;
    if (afterBal) {
      const balParts = LEDGER_STATE.units
        .map(u => u[0])
        .filter(k => afterBal[k] && (k !== 'irr' || isSignificantMoney(afterBal[k])))
        .map(k => `<span class="num ${afterBal[k] > 0 ? 'd' : 'c'}">${formatUnitAmount(afterBal[k], k)} <small>(${formatBalanceDirection(afterBal[k])})</small></span>`);
      afterHtml = `<div class="b" style="padding:6px 0 0;border-top:1px dashed var(--bd)"><small>مانده پس از این سند</small><b>${balParts.length ? balParts.join(' · ') : 'تسویه‌شده'}</b></div>`;
    }
  }
  const receiptText = buildSingleDocReceiptText(t.id, true);
  const modal = document.createElement('div');
  modal.className = 'mo';
  const closeModal = () => {
    modal.remove();
    syncHostNavDepth();
  };
  modal._onBack = closeModal;
  modal.innerHTML = `<div class="md doc-view-card">
    <div class="doc-view-head">
      <div>
        <b style="font-size:16px">سند ${escapeHtml(typeof formatBrandedInvoiceNumber === 'function' ? formatBrandedInvoiceNumber(formatTxDocNumber(t)) : formatTxDocNumber(t))}</b>
        <span class="kd ${badgeCls}" style="margin-inline-start:6px">${escapeHtml(kindLbl)}</span>
        ${t.void ? '<span class="kd k-void">باطل‌شده</span>' : ''}
      </div>
      <small class="num">${formatJalaliDateTime(t.t)}</small>
    </div>
    <div class="b" style="padding:2px 0"><small>طرف حساب</small><b>${escapeHtml(pName)}</b></div>
    <div class="doc-view-lines">
      ${detLines.length ? detLines.map(ln => {
        const cls = ln.startsWith('دلیل ابطال:') ? 'det-vr' : ln.startsWith('توضیح') ? 'det-note' : ln.startsWith('اثر خالص سند:') ? 'det-bundle-net' : ln.includes('معامله دوطرفه') ? 'det-duo-priv' : (/^[۰-۹0-9]+\)/.test(ln) ? 'det-bundle-item' : '');
        return `<div${cls ? ` class="${cls}"` : ''}>${escapeHtml(ln)}</div>`;
      }).join('') : `<div>${escapeHtml(formatUnitAmount(Math.abs(t.v), t.u))}</div>`}
    </div>
    ${afterHtml}
    <div class="share-bar ex-ico-row">
      <button type="button" class="ex-ico-btn pri" id="dv_sh" title="اشتراک‌گذاری" aria-label="اشتراک‌گذاری">${typeof EXPORT_ICONS !== 'undefined' ? EXPORT_ICONS.share : 'اشتراک'}</button>
      <button type="button" class="ex-ico-btn" id="dv_cp" title="کپی متن رسید مشتری" aria-label="کپی متن رسید مشتری">${typeof EXPORT_ICONS !== 'undefined' ? EXPORT_ICONS.copy : 'کپی'}</button>
    </div>
    <div class="row" style="margin-top:4px">
      <button type="button" class="wide" id="dv_close">بستن</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
  syncHostNavDepth();
  modal.querySelector('#dv_sh').onclick = () => shareTextNative('رسید سند ' + formatTxDocNumber(t), receiptText);
  modal.querySelector('#dv_cp').onclick = () => {
    const fb = () => { showTextModal(receiptText); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(receiptText).then(() => toast('✔ متن رسید مشتری کپی شد (بدون اطلاعات محرمانه)', 'ok')).catch(fb);
    } else fb();
  };
  modal.querySelector('#dv_close').onclick = closeModal;
}

function groupUnifiedDocuments(txList) {
  const byKey = new Map();
  const multiByKey = new Map();
  const bundleByKey = new Map();
  txList.forEach(t => {
    if (isBundleTx(t)) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      let arr = bundleByKey.get(key);
      if (!arr) { arr = []; bundleByKey.set(key, arr); }
      arr.push(t);
    } else if (t.g != null && !(t.d && t.d.adj) && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv')) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      let arr = byKey.get(key);
      if (!arr) { arr = []; byKey.set(key, arr); }
      arr.push(t);
    } else if (isMultiBatchLeg(t)) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      let arr = multiByKey.get(key);
      if (!arr) { arr = []; multiByKey.set(key, arr); }
      arr.push(t);
    }
  });

  const groupMap = new Map();
  bundleByKey.forEach((arr, key) => {
    const legs = arr.slice().sort((a, b) => a.t - b.t || a.id - b.id);
    groupMap.set(key, {
      main: legs[0],
      leg2: null,
      legs,
      isBundle: true,
      subItems: extractBundleSubItems(legs),
      firstLeg: legs[0],
      lastLeg: legs[legs.length - 1]
    });
  });

  byKey.forEach((arr, key) => {
    if (bundleByKey.has(key) || arr.length !== 2) return;
    const primary = arr.find(r => (r.u === 'irr' && r.d && r.d.it) || (r.k === 'cv' && !(r.d && r.d.lg) && r.d && r.d.tu));
    const secondary = arr.find(r => r !== primary && ((r.d && r.d.lg) || r.u !== 'irr'));
    if (!primary || !secondary) return;
    const legs = arr.slice().sort((a, b) => a.t - b.t || a.id - b.id);
    groupMap.set(key, {
      main: primary,
      leg2: secondary,
      legs,
      firstLeg: legs[0],
      lastLeg: legs[legs.length - 1]
    });
  });

  multiByKey.forEach((arr, key) => {
    if (bundleByKey.has(key) || arr.length <= 1) return;
    if (!arr.every(r => r.k === arr[0].k)) return;
    const legs = arr.slice().sort((a, b) => a.t - b.t || a.id - b.id);
    groupMap.set(key, {
      main: legs[0],
      leg2: null,
      legs,
      isMultiIrr: legs[0].k !== 'tr',
      isMultiBatch: true,
      firstLeg: legs[0],
      lastLeg: legs[legs.length - 1]
    });
  });

  const emitted = new Set();
  const docs = [];
  txList.forEach(t => {
    if (isBundleTx(t) || (t.g != null && !(t.d && t.d.adj) && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv' || isMultiBatchLeg(t)))) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      const doc = groupMap.get(key);
      if (doc) {
        if (!emitted.has(key)) {
          emitted.add(key);
          docs.push(doc);
        }
        return;
      }
    }
    docs.push({ main: t, leg2: null, legs: [t], firstLeg: t, lastLeg: t });
  });
  return docs;
}

const getTxEditGroupId = x => (x.d && x.d.adj) ? null : x.g; // ردیف اصلاحی جداگانه ابطال/ویرایش می‌شود

function getTxRowLockError(rows, overrideTs) {
  if (typeof getPersonLockError !== 'function' || !Array.isArray(rows)) return '';
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const ts = overrideTs != null ? overrideTs : r.t;
    const rd = r.d || {};
    const pids = [r.p, rd.to, rd.from, rd.linkP].filter(Boolean);
    for (let j = 0; j < pids.length; j++) {
      const err = getPersonLockError(pids[j], ts);
      if (err) return err;
    }
  }
  return '';
}

function finalizeAssayTransaction(id) {
  editTransaction(id, { finalizeAssay: true });
  if (ACTIVE_VIEW === 'form' && FORM_STATE) {
    FORM_STATE.pendAssay = false;
    const fsEl = byId('fs');
    if (fsEl && typeof fsEl.focus === 'function') {
      try { fsEl.focus(); } catch (e) {}
    }
  }
}

function editTransaction(id, opts) {
  opts = opts || {};
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  if (!x || x.void) return;
  if (x.k === 'open') return openOpeningBalanceView(x.p, 'person');
  if (x.k === 'bounce' || (x.d && x.d.adj)) return showAlert('این ردیف مستقیم قابل ویرایش نیست.');
  if (x.d && x.d.bn) return showAlert('چک برگشتی قابل ویرایش نیست.');
  if (typeof getPersonLockError === 'function') {
    const lockErr = getPersonLockError(x.p, x.t);
    if (lockErr) return showAlert(lockErr);
  }

  const groupSet = new Set();
  if (x.g != null) groupSet.add(x.g);
  const addGrp = gId => {
    if (gId != null && LEDGER_STATE.tx.some(t => t.g === gId && !t.void)) groupSet.add(gId);
  };
  const seedRows = LEDGER_STATE.tx.filter(t => t.id === x.id || (x.g != null && t.g === x.g && !t.void));
  seedRows.forEach(r => {
    const rd = r.d || {};
    addGrp(rd.linkG);
    addGrp(rd.rcvG);
    addGrp(rd.linkBuyG);
    addGrp(rd.linkSellG);
  });
  // Expand once more from connected groups (e.g. sell -> buy -> rcvG)
  LEDGER_STATE.tx.forEach(r => {
    if (!r.void && r.g != null && groupSet.has(r.g)) {
      const rd = r.d || {};
      addGrp(rd.linkG);
      addGrp(rd.rcvG);
      addGrp(rd.linkBuyG);
      addGrp(rd.linkSellG);
    }
  });

  const all = LEDGER_STATE.tx.filter(t => !t.void && (t.id === x.id || (t.g != null && groupSet.has(t.g))));
  const allLockErr = getTxRowLockError(all);
  if (allLockErr) return showAlert(allLockErr);
  if (all.some(t => t.d && t.d.bn)) return showAlert('چک برگشتی قابل ویرایش نیست.');
  const legs = all.filter(t => !(t.d && t.d.adj));
  const mapSubToExtraLine = (sub, ownerKey) => {
    const mLeg = sub.main, l2 = sub.leg2, md = mLeg.d || {};
    const isBs = sub.k === 'buy' || sub.k === 'sell';
    const uItem = isBs && l2 ? (md.it || l2.u) : mLeg.u;
    const decItem = getUnitMeta(uItem)[3];
    const rawQ = isBs && l2 ? (md.q != null ? md.q : Math.abs(l2.v)) : Math.abs(mLeg.v);
    return {
      k: sub.k,
      u: uItem,
      owner: ownerKey === 'p2' ? 'p2' : 'p1',
      qStr: uItem === 'irr' ? '' : String(rawQ / (10 ** decItem)),
      amtR: uItem === 'irr' ? Math.round(Math.abs(mLeg.v)) : 0,
      mzR: (isBs && uItem === 'g') ? Math.round(md.m || 0) : 0,
      rtR: (isBs && uItem !== 'g') ? Math.round(md.r || 0) : 0,
      totR: isBs ? Math.round(Math.abs(mLeg.v)) : 0,
      totCustom: false,
      pm: normalizePaymentMethod(md.pm || 'نقد'),
      cm: md.pend ? 'clear' : 'now',
      ck: md.ck || '',
      cd: md.cd ? formatJalaliIso(md.cd) : '',
      origCk: md.ck || '',
      origCdTs: md.cd || 0,
      origCl: md.cl || 0,
      origPend: !!md.pend,
      b: md.b || '',
      party: md.rf || md.pt || '',
      ln: sub.ln || '',
      gW: md.g ? String(md.g.w) : '',
      gSt: md.g ? String(md.g.st || '') : '',
      gK: md.g ? String(md.g.k) : '',
      gLab: md.g ? String(md.g.lab || '') : '',
      gOpen: !!md.g
    };
  };

  const buyMain = legs.find(t => t.k === 'buy' && t.u === 'irr' && t.d && t.d.it && (!t.d.bundle || t.d.duo));
  const sellMain = legs.find(t => t.k === 'sell' && t.u === 'irr' && t.d && t.d.it && (!t.d.bundle || t.d.duo));
  const rcvLeg = legs.find(t => t.k === 'recv' && t.d && t.d.autoRcv);
  const isFullDuo = !!(buyMain && sellMain);
  const isBundleEdit = !isFullDuo && legs.some(t => isBundleTx(t));

  let bundleExtraLines = [];
  let bundlePrimaryMain = null;
  let bundlePrimaryU = 'g';
  let bundlePrimaryLegs = legs;
  if (isFullDuo) {
    const p1Pid = x.g === sellMain.g ? sellMain.p : buyMain.p;
    const p2Pid = x.g === sellMain.g ? buyMain.p : sellMain.p;
    const p1Extras = legs.filter(t => t.p === p1Pid && isBundleTx(t) && !t.d.duo && !(t.d && t.d.autoRcv));
    const p2Extras = legs.filter(t => t.p === p2Pid && isBundleTx(t) && !t.d.duo && !(t.d && t.d.autoRcv));
    if (p1Extras.length) bundleExtraLines.push(...extractBundleSubItems(p1Extras).map(s => mapSubToExtraLine(s, 'p1')));
    if (p2Extras.length) bundleExtraLines.push(...extractBundleSubItems(p2Extras).map(s => mapSubToExtraLine(s, 'p2')));
  } else if (isBundleEdit) {
    const subs = extractBundleSubItems(legs);
    if (subs.length) {
      const firstSub = subs[0];
      bundlePrimaryMain = firstSub.main;
      bundlePrimaryLegs = firstSub.leg2 ? [firstSub.main, firstSub.leg2] : [firstSub.main];
      const fmd = bundlePrimaryMain.d || {};
      const fIsBs = firstSub.k === 'buy' || firstSub.k === 'sell';
      bundlePrimaryU = fIsBs && firstSub.leg2 ? (fmd.it || firstSub.leg2.u) : bundlePrimaryMain.u;
      bundleExtraLines = subs.slice(1).map(s => mapSubToExtraLine(s, 'p1'));
    }
  }

  const multiIrrLegs = !isFullDuo && isMultiMoneyLeg(x)
    ? legs.filter(t => isMultiMoneyLeg(t) && t.k === x.k).sort((a, b) => a.t - b.t || a.id - b.id)
    : [];
  const isMultiEdit = multiIrrLegs.length > 1;
  const multiTrSideLegs = !isFullDuo && isMultiTrLeg(x)
    ? legs.filter(t => isMultiTrLeg(t) && t.p === x.p).sort((a, b) => a.t - b.t || a.id - b.id)
    : [];
  const isMultiTrEdit = multiTrSideLegs.length > 1;

  let main = x, otherMain = null;
  if (isFullDuo) {
    if (x.g === sellMain.g) { main = sellMain; otherMain = buyMain; }
    else { main = buyMain; otherMain = sellMain; }
  } else if (isBundleEdit && bundlePrimaryMain) {
    main = bundlePrimaryMain;
  } else if (isMultiEdit) {
    main = multiIrrLegs[0];
  } else if (isMultiTrEdit) {
    main = multiTrSideLegs[0];
  } else if (x.d && x.d.autoRcv && buyMain) {
    main = buyMain;
  } else {
    const m0 = x.k || (x.v > 0 ? 'pay' : 'recv');
    if (['buy', 'sell', 'cv'].includes(m0)) {
      main = legs.find(t => (t.u === 'irr' && t.d && t.d.it) || (t.k === 'cv' && !(t.d && t.d.lg))) || x;
    }
  }

  const m = main.k || (main.v > 0 ? 'pay' : 'recv');
  const pmd = ['buy', 'sell', 'cv'].includes(m);
  const other = !isFullDuo && m === 'tr' ? legs.find(t => t.g === main.g && t.p !== main.p) : null;
  const md = main.d || {};
  const isPayTrEdit = m === 'tr' && (md.from != null || main.v > 0);
  const trPid2 = m === 'tr' ? (other ? other.p : (isPayTrEdit ? (md.from || 0) : (md.to || 0))) : 0;

  let u0 = isBundleEdit && bundlePrimaryMain ? bundlePrimaryU : (pmd && md.it ? md.it : main.u);
  let tu0 = 'irr';
  if (m === 'cv') {
    if (md.fromU === 'irr') { u0 = 'irr'; tu0 = md.tu || md.it || 'g'; }
    else if (md.fromU === 'g' || md.fromU === 'ag') { u0 = md.fromU; tu0 = md.tu || 'irr'; }
    else if (md.tu) { u0 = main.u === 'irr' ? (md.it || 'g') : main.u; tu0 = md.tu; }
    else { u0 = md.it || main.u; tu0 = 'irr'; }
    const isSupportedCv = (u0 === 'irr' && (tu0 === 'g' || tu0 === 'ag')) || ((u0 === 'g' || u0 === 'ag') && tu0 === 'irr');
    if (!isSupportedCv) {
      return showAlert('تبدیل‌های قدیمیِ غیر از «پول ⇄ طلای ۷۵۰ / نقره ۹۹۹» قابل ویرایش مستقیم نیستند؛ در صورت نیاز آن‌ها را ابطال کرده و تبدیل جدید ثبت کنید.');
    }
  } else if (md.cg && md.cg.items && md.cg.items.length) {
    u0 = md.cg.items[0].u;
  }

  let pfMode0 = 'pct', pfVal0 = '', pfAmtR0 = 0, duoTotR0 = 0;
  let duoMode0 = 'same', duoVarQ0 = '', duoVarTotR0 = 0, duoVarMzR0 = 0, duoVarRtR0 = 0, duoVarTotCustom0 = false;
  if (isFullDuo && otherMain) {
    const omd = otherMain.d || {};
    const buyQ0 = buyMain.d && buyMain.d.q != null ? buyMain.d.q : 0;
    const sellQ0 = sellMain.d && sellMain.d.q != null ? sellMain.d.q : 0;
    const isVarEdit = !!(md.duoVar || omd.duoVar || md.pft === 'var' || (buyQ0 && sellQ0 && buyQ0 !== sellQ0));
    if (isVarEdit) {
      duoMode0 = 'var';
      const dec0 = getUnitMeta(u0)[3];
      const oq = omd.q != null ? omd.q : 0;
      duoVarQ0 = oq ? String(oq / (10 ** dec0)) : '';
      duoVarTotR0 = Math.round(Math.abs(otherMain.v));
      duoVarMzR0 = Math.round(omd.m || 0);
      duoVarRtR0 = Math.round(omd.r || 0);
      duoVarTotCustom0 = Math.abs(otherMain.v) !== Math.abs(main.v);
    } else {
      const savedMode = ['pct', 'amt', 'tot'].includes(md.pft) ? md.pft : '';
      const buyTot = Math.abs(buyMain.v);
      const sellTot = Math.abs(sellMain.v);
      const prof = md.pf != null ? Math.round(md.pf) : Math.max(0, sellTot - buyTot);
      if (savedMode === 'pct' && md.pfv != null) {
        pfMode0 = 'pct';
        pfVal0 = String(md.pfv);
      } else if (savedMode === 'tot') {
        pfMode0 = 'tot';
        duoTotR0 = Math.round(Math.abs(otherMain.v));
      } else if (savedMode === 'amt') {
        pfMode0 = 'amt';
        pfAmtR0 = Math.round(md.pfv != null ? md.pfv : prof);
      } else {
        pfMode0 = 'amt';
        pfAmtR0 = prof;
      }
    }
  }

  const editMultiItems = isMultiEdit
    ? multiIrrLegs.map(r => {
        const rd = r.d || {};
        return {
          amtR: Math.round(Math.abs(r.v)),
          pm: normalizePaymentMethod(rd.pm || 'حواله بانکی'),
          cm: rd.pend ? 'clear' : 'now',
          b: rd.b || '',
          ck: rd.ck || '',
          cd: rd.cd ? formatJalaliIso(rd.cd) : '',
          origCk: rd.ck || '',
          origCdTs: rd.cd || 0,
          origCl: rd.cl || 0,
          origPend: !!rd.pend,
          bn: rd.bn || 0
        };
      })
    : [{ amtR: 0, pm: 'حواله بانکی', cm: 'now', b: '', ck: '', cd: '', origCk: '', origCdTs: 0, origCl: 0, origPend: false, bn: 0 }];

  const editMultiTrItems = isMultiTrEdit
    ? multiTrSideLegs.map(r => {
        const rd = r.d || {};
        const rDec = getUnitMeta(r.u)[3];
        return {
          u: r.u,
          amtR: r.u === 'irr' ? Math.round(Math.abs(r.v)) : 0,
          qStr: r.u === 'irr' ? '' : String(Math.abs(r.v) / (10 ** rDec)),
          pm: normalizePaymentMethod(rd.pm || 'حواله بانکی'),
          b: rd.b || ''
        };
      })
    : [{ u: 'irr', amtR: 0, qStr: '', pm: 'حواله بانکی', b: '' }];

  NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
  ACTIVE_VIEW = 'form';
  FORM_STATE = {
    mode: m,
    baseMode: m === 'tr' ? (isPayTrEdit ? 'pay' : 'recv') : m,
    pid: main.p,
    pid2: isFullDuo ? otherMain.p : (m === 'tr' ? trPid2 : (other ? other.p : 0)),
    step: 2,
    originStep1: false,
    u: u0,
    tu: tu0,
    cvRef: m === 'cv' && md.refDoc ? { id: 0, g: md.refG || 0, doc: md.refDoc } : null,
    dir: main.v < 0 ? 'c' : 'd',
    pm: normalizePaymentMethod(md.pm || 'نقد'),
    cm: md.pend ? 'clear' : 'now',
    gm: md.am ? 'a' : 'w',
    goldCoin: !!(md.cg),
    multiGold: !!(Array.isArray(md.gp) && md.gp.length > 0),
    meltedPieces: (Array.isArray(md.gp) && md.gp.length > 0)
      ? md.gp.map(p => ({ w: String(p.w), st: String(p.st || ''), k: String(p.k), lab: String(p.lab || '') }))
      : [{ w: '', st: '', k: '', lab: '' }],
    editCoinPurity: (md.cg && md.cg.k > 0) ? md.cg.k : 0,
    silverBars: (md.sb && Array.isArray(md.sb.items) && md.sb.items.length)
      ? md.sb.items.map(it => ({ c: String(it.c), w: String(it.w), br: it.br || '' }))
      : [{ c: '', w: '250', br: '' }],
    pendAssay: opts.finalizeAssay ? false : !!(md.g && md.g.pendAssay),
    multiIrr: isMultiEdit,
    multiItems: editMultiItems,
    multiDefPm: isMultiEdit ? editMultiItems[0].pm : 'حواله بانکی',
    multiDefB: '',
    multiTr: isMultiTrEdit,
    multiTrItems: editMultiTrItems,
    multiTrDefU: isMultiTrEdit ? editMultiTrItems[0].u : 'irr',
    multiTrDefPm: isMultiTrEdit ? editMultiTrItems[0].pm : 'حواله بانکی',
    multiTrDefB: '',
    party: md.rf || md.pt || '',
    duo: isFullDuo,
    duoMode: duoMode0,
    duoVarSrc: u0 === 'g' ? 'mz' : 'rt',
    duoVarQ: duoVarQ0,
    duoVarTotR: duoVarTotR0,
    duoVarMzR: duoVarMzR0,
    duoVarRtR: duoVarRtR0,
    duoVarTotCustom: duoVarTotCustom0,
    duoRcv: !!rcvLeg,
    pfMode: pfMode0,
    pfVal: pfVal0,
    pfAmtR: pfAmtR0,
    duoTotR: duoTotR0,
    extraLines: bundleExtraLines,
    dateVerified: true,
    dateIso: formatJalaliIso(main.t),
    ret: 'person',
    edit: { ids: all.map(t => t.id), main: main.id, returnPid: x.p }
  };
  ACTIVE_PERSON_ID = main.p;
  renderApp();
  populateEditForm(main, isBundleEdit ? bundlePrimaryLegs : all);
  if (typeof renderExtraLinesSection === 'function') renderExtraLinesSection();
  window.scrollTo(0, 0);
}

function populateEditForm(x, all) {
  const u = FORM_STATE.u, pmd = isPricedTransactionMode(), d = x.d || {}, dec = getUnitMeta(u)[3];
  const setVal = (i, v) => { const e = byId(i); if (e) e.value = v; };
  const setMoney = (i, r) => { const e = byId(i); if (e) setMoneyInputRial(e, r); };

  if (FORM_STATE.multiTr) {
    if (typeof renderMultiTrList === 'function') renderMultiTrList();
    else if (typeof restoreMultiTrDom === 'function') restoreMultiTrDom();
    if (typeof updateMultiTrSummary === 'function') updateMultiTrSummary();
    setVal('fd', formatJalaliIso(x.t));
    updateDateInputPreview('fd');
    setVal('nt', x.n || '');
    return;
  }

  if (FORM_STATE.mode === 'cv') {
    const isAgCv = FORM_STATE.tu === 'ag' || u === 'ag';
    if (u === 'irr') {
      setMoney('fq', d.fq != null ? d.fq : Math.abs(x.v));
      if (isAgCv) setMoney('rt', d.r || 0);
      else setMoney('mz', d.m || 0);
      recalculateFormTotals('fq');
    } else {
      const metalLeg = all.find(t => t.id !== x.id && t.u === u);
      const mg = d.q != null ? d.q : Math.abs((metalLeg && metalLeg.v) || 0);
      if (isAgCv) setMoney('rt', d.r || 0);
      else setMoney('mz', d.m || 0);
      setVal('fw', String(mg / 1000));
      formatNumericInput(byId('fw'));
      recalculateFormTotals('fw');
    }
    setVal('fd', formatJalaliIso(x.t));
    updateDateInputPreview('fd');
    setVal('nt', x.n || '');
    return;
  }

  if (FORM_STATE.goldCoin && d.cg) {
    (d.cg.items || []).forEach(it => {
      setVal('gcq_' + it.u, String(it.c));
      setVal('gcw_' + it.u, String(it.w));
    });
    updateGoldCoinSummary();
    setVal('fp_party', d.rf || d.pt || '');
    setVal('fd', formatJalaliIso(x.t));
    updateDateInputPreview('fd');
    setVal('nt', x.n || '');
    return;
  }

  const qv = pmd ? (d.q != null ? d.q : Math.abs(x.v)) : Math.abs(x.v);
  if (u === 'g' && (pmd || isGoldWeightOnlyMode())) {
    if (pmd) {
      setMoney('mz', d.m || 0);
      if (isGoldAmountMode()) setMoney('tot', Math.abs(x.v));
      else { setVal('fw', String(qv / 1000)); formatNumericInput(byId('fw')); }
      recalculateFormTotals();
      if (byId('tot') && !+byId('tot').dataset.r) setMoney('tot', Math.abs(x.v));
    } else {
      setVal('fw', String(qv / 1000));
      formatNumericInput(byId('fw'));
    }
  } else if (u === 'g') {
    if (FORM_STATE.multiGold && Array.isArray(d.gp) && d.gp.length) {
      if (typeof renderMeltedPiecesList === 'function') renderMeltedPiecesList();
    } else {
      const adj = all.filter(t => !t.void && t.d && t.d.adj === x.id);
      const gg = adj.length ? adj[adj.length - 1].d.g : d.g;
      if (gg) {
        setVal('fw', String(gg.w));
        formatNumericInput(byId('fw'));
        setVal('fs', gg.st || '');
        setVal('fk', String(gg.k));
        setVal('fl2', gg.lab || '');
        updateMeltedEquiv750();
      } else if (x.v) {
        setVal('fw', String(Math.abs(x.v) / 1000));
        formatNumericInput(byId('fw'));
      }
    }
  } else if (u === 'irr') {
    if (FORM_STATE.multiIrr) {
      if (typeof renderMultiMoneyList === 'function') renderMultiMoneyList();
      else if (typeof restoreMultiMoneyDom === 'function') restoreMultiMoneyDom();
      if (typeof updateMultiMoneySummary === 'function') updateMultiMoneySummary();
    } else {
      setMoney('fq', Math.abs(x.v));
      setVal('fb', d.b || '');
      if (normalizePaymentMethod(d.pm) === 'چک') {
        setVal('fck', d.ck || '');
        if (d.cd) { setVal('fcd', formatJalaliIso(d.cd)); updateDateInputPreview('fcd'); }
      }
    }
  } else {
    if (u === 'agb' && typeof renderSilverBarsList === 'function') renderSilverBarsList();
    if (u === 'ag' && d.ag && d.ag.w > 0) {
      setVal('fq', String(d.ag.w));
      formatNumericInput(byId('fq'));
      if (byId('ag_k')) setVal('ag_k', String(d.ag.k || 999));
      if (typeof updateSilverPurityEquiv999 === 'function') updateSilverPurityEquiv999();
    } else {
      setVal('fq', String(qv / 10 ** (isCoinUnit() ? 0 : dec)));
      formatNumericInput(byId('fq'));
    }
    if (pmd) {
      setMoney('rt', d.r || 0);
      recalculateFormTotals();
      if (byId('tot') && !+byId('tot').dataset.r) setMoney('tot', Math.abs(x.v));
    } else recalculateFormTotals();
  }
  setVal('fp_party', d.rf || d.pt || '');
  setVal('fd', formatJalaliIso(x.t));
  updateDateInputPreview('fd');
  setVal('nt', x.n || '');
  if (FORM_STATE.duo && typeof refreshTwoSidedCalculations === 'function') refreshTwoSidedCalculations();
  if (typeof renderBuyDeliveryCard === 'function') renderBuyDeliveryCard();
  if (typeof updateTransferFlowBanner === 'function') updateTransferFlowBanner();
  if (typeof renderExtraLinesSection === 'function') renderExtraLinesSection();
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

let TX_ACTION_LOCK = 0;

async function toggleVoidTransaction(id) {
  if (TX_ACTION_LOCK) return;
  TX_ACTION_LOCK = 1;
  try {
    await toggleVoidTransactionImpl(id);
  } finally {
    TX_ACTION_LOCK = 0;
  }
}

async function toggleVoidTransactionImpl(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  if (!x) return;
  const own = !!(x.d && x.d.adj);
  const newVoid = x.void ? 0 : 1;

  // اگر ردیف برگشت چک در حال بازگردانی است، ابتدا چک اصلی باید معتبر، باز و بدون برگشت فعال باشد
  if (!newVoid && x.k === 'bounce' && x.d && x.d.rev) {
    const orig = LEDGER_STATE.tx.find(t => t.id === x.d.rev);
    if (!orig || orig.void || (orig.d && orig.d.cl) || (orig.d && orig.d.bn)) {
      return showAlert('امکان بازگردانی این ردیف نیست؛ چک اصلی باطل، وصول یا پیش‌تر برگشت خورده است.');
    }
  }

  // جلوگیری از بازگردانی نسخه قدیمی یک تراکنش ویرایش‌شده در صورت فعال بودن نسخه جایگزین
  const siblingRows = LEDGER_STATE.tx.filter(t => t.id === id || (!own && x.g != null && t.g === x.g && !(t.d && t.d.adj)));
  const lockCheckRows = siblingRows.slice();
  if (x.k === 'bounce' && x.d && x.d.rev) {
    const origChk = LEDGER_STATE.tx.find(t => t.id === x.d.rev);
    if (origChk) lockCheckRows.push(origChk);
  }
  const initLockErr = getTxRowLockError(lockCheckRows);
  if (initLockErr) return showAlert(initLockErr);
  const targetIdSet = new Set(siblingRows.map(t => t.id));
  if (!newVoid) {
    const activeReplacement = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.edOf && targetIdSet.has(t.d.edOf));
    if (activeReplacement) {
      return showAlert('این تراکنش قبلاً ویرایش شده و نسخه جدید آن در کارنامه فعال است. برای بازگردانی نسخه قدیمی، ابتدا نسخه جدید را ابطال کنید.');
    }
  }

  // اگر ردیف مانده اول دوره است: بررسی تعارض محاسباتی و تأیید دومرحله‌ای
  const openRows = siblingRows.filter(t => t.k === 'open' && (newVoid ? !t.void : !!t.void));
  if (openRows.length) {
    const pid0 = x.p;
    const curOpen = getActiveOpeningBalances(pid0);
    const nextOpen = Object.assign({}, curOpen);
    openRows.forEach(t => {
      if (newVoid) nextOpen[t.u] = (nextOpen[t.u] || 0) - t.v;
      else nextOpen[t.u] = (nextOpen[t.u] || 0) + t.v;
      if (!nextOpen[t.u]) delete nextOpen[t.u];
    });
    if (!newVoid) {
      const hasDup = openRows.some(r => LEDGER_STATE.tx.some(t => t.p === pid0 && !t.void && t.k === 'open' && t.id !== r.id && t.u === r.u));
      if (hasDup) return showAlert('برای هر نماد در مانده اول دوره فقط یک ردیف مجاز است؛ هم‌اکنون ردیف فعال دیگری برای این نماد ثبت شده است.');
    }
    const minT = Math.min(...openRows.map(t => t.t));
    const safety = validateOpeningBalanceSafety(pid0, nextOpen, minT);
    if (!safety.ok) return showAlert(safety.msg);
  }

  let reason = '';
  if (newVoid) {
    const v = await showPrompt(openRows.length ? 'مرحله ۱ از ۲ — دلیل ابطال مانده اول دوره:' : 'دلیل ابطال:', '');
    if (v === null) return;
    reason = v.trim();
    if (!reason) return showAlert('ثبت دلیل برای ابطال الزامی است.');
  }
  if (openRows.length) {
    const c2 = await showPrompt('مرحله ۲ از ۲ — تغییر مانده اول دوره بر حساب تأثیر می‌گذارد. برای تأیید نهایی، کلمه «تایید» را بنویسید:', '');
    if (!isConfirmKeyword(c2)) return showAlert('کلمه «تایید» وارد نشد؛ تغییر مانده اول دوره لغو شد.');
  }

  const linkRow = !own ? siblingRows.find(r => r.d && r.d.linkG) : null;
  const linkGVal = linkRow ? linkRow.d.linkG : 0;
  const linkPVal = linkRow ? linkRow.d.linkP : 0;
  const linkedGroup = (linkGVal && LEDGER_STATE.tx.some(t => t.g === linkGVal && (newVoid ? !t.void : !!t.void))) ? linkGVal : 0;
  const alsoLinked = linkedGroup
    ? await showConfirm(newVoid
        ? `این ردیف بخشی از یک معامله دوطرفه با «${getPersonName(linkPVal)}» است. معامله طرف مقابل هم هم‌زمان باطل شود؟`
        : `این ردیف بخشی از یک معامله دوطرفه با «${getPersonName(linkPVal)}» است. معامله طرف مقابل هم هم‌زمان بازگردانی شود؟`)
    : false;
  const rcvGSet = new Set();
  if (!own) {
    siblingRows.forEach(r => { if (r.d && r.d.rcvG) rcvGSet.add(r.d.rcvG); });
  }
  if (alsoLinked && linkedGroup) {
    LEDGER_STATE.tx.forEach(t => {
      if (t.g === linkedGroup && t.d && t.d.rcvG) rcvGSet.add(t.d.rcvG);
    });
  }

  const freshX = LEDGER_STATE.tx.find(t => t.id === id);
  if (!freshX || (freshX.void ? 0 : 1) !== newVoid) return;

  const affectedRows = LEDGER_STATE.tx.filter(t => {
    const isTarget = t.id === id;
    const isSibling = !own && freshX.g != null && t.g === freshX.g;
    const isLinkedDuo = alsoLinked && t.g === linkedGroup && (newVoid ? !t.void : !!t.void);
    const isLinkedAutoRcv = rcvGSet.size && rcvGSet.has(t.g);
    return isTarget || isSibling || isLinkedDuo || isLinkedAutoRcv;
  });
  if (freshX.k === 'bounce' && freshX.d && freshX.d.rev) {
    const origChk2 = LEDGER_STATE.tx.find(t => t.id === freshX.d.rev);
    if (origChk2) affectedRows.push(origChk2);
  }
  const commitLockErr = getTxRowLockError(affectedRows);
  if (commitLockErr) return showAlert(commitLockErr);

  const now = Date.now();
  LEDGER_STATE.tx.forEach(t => {
    const isTarget = t.id === id;
    const isSibling = !own && freshX.g != null && t.g === freshX.g;
    const isLinkedDuo = alsoLinked && t.g === linkedGroup && (newVoid ? !t.void : !!t.void);
    const isLinkedAutoRcv = rcvGSet.size && rcvGSet.has(t.g);
    const isAdjChild = isSibling && !!(t.d && t.d.adj);

    if (isTarget || isSibling || isLinkedDuo || isLinkedAutoRcv) {
      if (isAdjChild || isLinkedAutoRcv) {
        if (newVoid && !t.void) {
          t.void = 1;
          t.vp = 1;
          t.vr = reason;
          t.mt = now;
        } else if (!newVoid && t.void && t.vp) {
          t.void = 0;
          delete t.vp;
          delete t.vr;
          t.mt = now;
        }
      } else {
        t.void = newVoid;
        t.mt = now;
        if (newVoid) t.vr = reason;
        else { delete t.vr; delete t.vp; }
      }
    }
  });

  // همگام‌سازی وضعیت مانده اول دوره شخص پس از ابطال/بازگردانی ردیف اول دوره
  if (openRows.length) {
    const pObj = LEDGER_STATE.people.find(p => p.id === freshX.p);
    if (pObj) {
      const remOpen = LEDGER_STATE.tx.some(t => t.p === freshX.p && !t.void && t.k === 'open');
      pObj.ob = { st: remOpen ? 'set' : 'zero', at: now };
      pObj.mt = now;
    }
  }

  // همگام‌سازی چک اصلی و ردیف برگشت چک در کل سند
  const syncedRows = LEDGER_STATE.tx.filter(t => t.id === id || (!own && freshX.g != null && t.g === freshX.g));
  syncedRows.forEach(row => {
    if (row.d && row.d.bn) {
      let foundBounce = false;
      LEDGER_STATE.tx.forEach(t => {
        if (t.k === 'bounce' && t.d && (t.d.rev === row.id || t.id === row.d.bnId)) {
          foundBounce = true;
          t.void = newVoid;
          t.mt = now;
          if (newVoid) t.vr = reason + ' (همگام با ابطال چک)';
          else delete t.vr;
        }
      });
      if (!newVoid && !foundBounce && !row.d.pend) {
        delete row.d.bn;
        delete row.d.bnId;
      }
    }
  });
  if (freshX.k === 'bounce' && freshX.d && freshX.d.rev) {
    const orig = LEDGER_STATE.tx.find(t => t.id === freshX.d.rev);
    if (orig && orig.d) {
      if (newVoid) {
        delete orig.d.bn;
        delete orig.d.bnId;
      } else {
        orig.d.bn = now;
        orig.d.bnId = freshX.id;
      }
      orig.mt = now;
    }
  }

  appendAuditLog((newVoid ? 'ابطال ' : 'بازگردانی ') + (TX_LABELS[freshX.k] || 'تراکنش') + ' ' + getPersonName(freshX.p) + (reason ? ' — ' + reason : ''));
  saveLedger();
  if (typeof toast === 'function') {
    toast(newVoid ? 'معامله باطل شد و به «اسناد باطل‌شده» در ابزار حساب منتقل شد.' : 'معامله بازگردانی شد و به «کارنامه» برگشت.');
  }
  renderApp();
}

async function permanentlyDeleteTransaction(id) {
  if (TX_ACTION_LOCK) return;
  TX_ACTION_LOCK = 1;
  try {
    await permanentlyDeleteTransactionImpl(id);
  } finally {
    TX_ACTION_LOCK = 0;
  }
}

async function permanentlyDeleteTransactionImpl(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  if (!x) return;
  if (!x.void) return showAlert('فقط تراکنش‌های باطل‌شده را می‌توان به‌صورت کامل حذف کرد.');
  const own = !!(x.d && x.d.adj);

  const sameGroupRows = LEDGER_STATE.tx.filter(t => t.void && (t.id === id || (!own && x.g != null && t.g === x.g && !(t.d && t.d.adj))));
  const initDelLockRows = sameGroupRows.slice();
  if (x.k === 'bounce' && x.d && x.d.rev) {
    const origChk = LEDGER_STATE.tx.find(t => t.id === x.d.rev);
    if (origChk) initDelLockRows.push(origChk);
  }
  const initDelLockErr = getTxRowLockError(initDelLockRows);
  if (initDelLockErr) return showAlert(initDelLockErr);
  const sameGroupIds = new Set(sameGroupRows.map(t => t.id));

  // بررسی وابستگی‌های فعال پیش از حذف همیشگی
  const activeAdj = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.adj && sameGroupIds.has(t.d.adj));
  if (activeAdj) return showAlert('این سند دارای ردیف فعال «اصلاح آزمایش» است؛ ابتدا آن ردیف را ابطال کنید.');

  const activeBounce = LEDGER_STATE.tx.find(t => !t.void && t.k === 'bounce' && t.d && sameGroupIds.has(t.d.rev));
  if (activeBounce) return showAlert('این سند دارای ردیف فعال «برگشت چک» است و تا زمان ابطال آن قابل حذف کامل نیست.');

  const initRcvGs = new Set();
  sameGroupRows.forEach(r => { if (r.d && r.d.rcvG) initRcvGs.add(r.d.rcvG); });
  if (initRcvGs.size && LEDGER_STATE.tx.some(t => !t.void && initRcvGs.has(t.g))) {
    return showAlert('این سند دارای رسید تحویل فعال است؛ ابتدا رسید تحویل مرتبط را ابطال کنید.');
  }

  const docNum = typeof formatTxDocNumber === 'function' ? formatTxDocNumber(x) : (x.doc || String(x.g || x.id));
  if (!await showConfirm(`حذف کامل و همیشگی سند ${docNum} (${TX_LABELS[x.k] || 'تراکنش'})؟\nاین عملیات برگشت‌ناپذیر است و سابقه آن از بخش «اسناد باطل‌شده» هم پاک می‌شود.`)) {
    return;
  }
  const confirmKw = await showPrompt(`تأیید نهایی حذف کامل سند ${docNum} — برای ادامه، کلمه «تایید» را بنویسید:`, '');
  if (confirmKw === null) return;
  if (!isConfirmKeyword(confirmKw)) return showAlert('کلمه «تایید» وارد نشد؛ حذف کامل انجام نشد.');

  const freshX = LEDGER_STATE.tx.find(t => t.id === id);
  if (!freshX || !freshX.void) return;

  const freshGroupRows = LEDGER_STATE.tx.filter(t => t.void && (t.id === id || (!own && freshX.g != null && t.g === freshX.g && !(t.d && t.d.adj))));
  const deleteIds = new Set(freshGroupRows.map(t => t.id));
  const rcvGs = new Set();
  const bnIds = new Set();
  freshGroupRows.forEach(r => {
    if (r.d && r.d.rcvG) rcvGs.add(r.d.rcvG);
    if (r.d && r.d.bnId) bnIds.add(r.d.bnId);
  });

  const linkRow = !own ? freshGroupRows.find(r => r.d && r.d.linkG) : null;
  if (linkRow) {
    const linkedVoidRows = LEDGER_STATE.tx.filter(t => t.void && t.g === linkRow.d.linkG);
    if (linkedVoidRows.length) {
      const alsoLinked = await showConfirm(`معامله طرف مقابل («${getPersonName(linkRow.d.linkP)}») هم در «اسناد باطل‌شده» است. آن را هم هم‌زمان به‌صورت کامل حذف کنم؟`);
      if (alsoLinked) {
        linkedVoidRows.forEach(r => {
          deleteIds.add(r.id);
          if (r.d && r.d.rcvG) rcvGs.add(r.d.rcvG);
          if (r.d && r.d.bnId) bnIds.add(r.d.bnId);
        });
      }
    }
  }

  LEDGER_STATE.tx.forEach(t => {
    if (!t.void) return;
    if (rcvGs.has(t.g) || bnIds.has(t.id) || (t.d && t.d.adj && deleteIds.has(t.d.adj)) || (t.k === 'bounce' && t.d && deleteIds.has(t.d.rev))) {
      deleteIds.add(t.id);
    }
  });

  const delLockRows = LEDGER_STATE.tx.filter(t => t.void && deleteIds.has(t.id));
  LEDGER_STATE.tx.forEach(t => {
    if (deleteIds.has(t.id) && t.k === 'bounce' && t.d && t.d.rev && !deleteIds.has(t.d.rev)) {
      const orig = LEDGER_STATE.tx.find(o => o.id === t.d.rev);
      if (orig) delLockRows.push(orig);
    }
  });
  const delLockErr = getTxRowLockError(delLockRows);
  if (delLockErr) return showAlert(delLockErr);

  // اگر ردیف برگشت چک به تنهایی حذف شود، نشانگر برگشت روی چک اصلی را پاک کن تا هنگام بازگردانی چک تعارض ایجاد نشود
  LEDGER_STATE.tx.forEach(t => {
    if (deleteIds.has(t.id) && t.k === 'bounce' && t.d && t.d.rev && !deleteIds.has(t.d.rev)) {
      const orig = LEDGER_STATE.tx.find(o => o.id === t.d.rev);
      if (orig && orig.d) {
        delete orig.d.bn;
        delete orig.d.bnId;
        orig.mt = Date.now();
      }
    }
  });

  LEDGER_STATE.tx = LEDGER_STATE.tx.filter(t => !(t.void && deleteIds.has(t.id)));
  appendAuditLog(`حذف کامل سند باطل‌شده ${docNum} (${TX_LABELS[freshX.k] || 'تراکنش'}) ${getPersonName(freshX.p)}`);
  saveLedger();
  if (typeof toast === 'function') toast('معامله از بخش «اسناد باطل‌شده» به‌صورت کامل حذف شد.');
  renderApp();
}

async function editTransactionDateAndNote(id) {
  if (TX_ACTION_LOCK) return;
  TX_ACTION_LOCK = 1;
  try {
    const x = LEDGER_STATE.tx.find(t => t.id === id);
    if (!x || x.void) return showAlert('معامله باطل‌شده قابل ویرایش نیست؛ ابتدا از بخش «اسناد باطل‌شده» آن را بازگردانی کنید.');
    const G = getTxEditGroupId(x);
    const targetRows0 = LEDGER_STATE.tx.filter(t => t.id === id || (G && t.g === G && !(t.d && t.d.adj)));
    const lockOld0 = getTxRowLockError(targetRows0);
    if (lockOld0) return showAlert(lockOld0);

    const pickedDate = await openCalendarPicker(formatJalaliIso(x.t));
    if (pickedDate === null) return;
    const tsTest = parseJalaliDate(pickedDate, x.t);
    if (!tsTest) return showAlert('تاریخ نامعتبر است.');
    const lockNew0 = getTxRowLockError(targetRows0, tsTest);
    if (lockNew0) return showAlert(lockNew0);

    if (x.k === 'open' && !x.void) {
      const otherTxs = LEDGER_STATE.tx.filter(t => t.p === x.p && !t.void && t.k !== 'open');
      if (otherTxs.length) {
        const minT = Math.min(...otherTxs.map(t => t.t));
        if (startOfDayTs(tsTest) > startOfDayTs(minT)) return showAlert(`تاریخ مانده اول دوره (${formatJalaliIso(tsTest)}) نمی‌تواند از اولین معامله ثبت‌شده (${formatJalaliIso(minT)}) جلوتر باشد.`);
      }
    }
    const newNote = await showPrompt('توضیح جدید:', x.n || '');
    if (newNote === null) return;
    const reason = await showPrompt('دلیل ویرایش:', '');
    if (reason === null || !reason.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
    if (x.k === 'open' && startOfDayTs(tsTest) !== startOfDayTs(x.t)) {
      const c2 = await showPrompt('مرحله ۲ از ۲ — برای تأیید تغییر تاریخ مانده اول دوره، کلمه «تایید» را بنویسید:', '');
      if (!isConfirmKeyword(c2)) return showAlert('تغییر تاریخ لغو شد.');
    }
    const freshX = LEDGER_STATE.tx.find(t => t.id === id);
    if (!freshX || freshX.void) return;
    const freshRows = LEDGER_STATE.tx.filter(t => t.id === id || (G && t.g === G && !(t.d && t.d.adj)));
    const lockOld1 = getTxRowLockError(freshRows);
    if (lockOld1) return showAlert(lockOld1);
    const lockNew1 = getTxRowLockError(freshRows, tsTest);
    if (lockNew1) return showAlert(lockNew1);

    const ts = tsTest;
    const old = formatJalaliIso(freshX.t) + ' / ' + (freshX.n || '');
    const now = Date.now();
    freshRows.forEach(t => {
      t.t = ts;
      t.n = newNote.trim();
      t.mt = now;
    });
    appendAuditLog(`ویرایش ${getPersonName(freshX.p)}: ${old} به ${formatJalaliIso(ts)} / ${newNote.trim()} — ${reason.trim()}`);
    saveLedger();
    renderApp();
  } finally {
    TX_ACTION_LOCK = 0;
  }
}

async function adjustGoldLabPurity(id) {
  if (TX_ACTION_LOCK) return;
  TX_ACTION_LOCK = 1;
  try {
    const x = LEDGER_STATE.tx.find(t => t.id === id);
    if (!x || x.void || !x.d || !x.d.g) return;
    if (typeof getPersonLockError === 'function') {
      const lockErrOrig = getPersonLockError(x.p, x.t);
      if (lockErrOrig) return showAlert(lockErrOrig);
      const lockErrNow = getPersonLockError(x.p, Date.now());
      if (lockErrNow) return showAlert(lockErrNow);
    }
    const adj0 = LEDGER_STATE.tx.filter(t => !t.void && t.d && t.d.adj === id).sort((a, b) => a.t - b.t || a.id - b.id);
    const last0 = adj0.length ? adj0[adj0.length - 1].d.g : x.d.g;
    const k = await showPrompt(`عیار فعلی: ${formatNum(last0.k)} — عیار جدید پس از آزمایش را وارد کنید:`, '');
    if (k === null) return;
    const nk = parseNumber(k);
    if (!nk || nk < 100 || nk > 1000) return showAlert('عیار را به‌صورت هزارم وارد کنید (مثلاً ۷۵۰ یا ۷۴۰)، عددی بین ۱۰۰ تا ۱۰۰۰.');
    const lab = await showPrompt('آزمایشگاه:', last0.lab || '');
    if (lab === null) return;
    const cleanLab = String(lab).replace(/[<>&"`']/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!cleanLab) return showAlert('نام آزمایشگاه الزامی است.');
    const stRaw = await showPrompt('شماره انگ (فقط عدد):', last0.st || '');
    if (stRaw === null) return;
    const cleanSt = toLatinDigits(String(stRaw)).replace(/\s+/g, '').slice(0, 32);
    if (!cleanSt || !/^\d+$/.test(cleanSt)) return showAlert('شماره انگ را فقط با عدد وارد کنید.');

    const freshX = LEDGER_STATE.tx.find(t => t.id === id);
    if (!freshX || freshX.void || !freshX.d || !freshX.d.g) return;
    const adjNow = Date.now();
    if (typeof getPersonLockError === 'function') {
      const lockErrOrig2 = getPersonLockError(freshX.p, freshX.t);
      if (lockErrOrig2) return showAlert(lockErrOrig2);
      const lockErrNow2 = getPersonLockError(freshX.p, adjNow);
      if (lockErrNow2) return showAlert(lockErrNow2);
    }

    const adj = LEDGER_STATE.tx.filter(t => !t.void && t.d && t.d.adj === id).sort((a, b) => a.t - b.t || a.id - b.id);
    const last = adj.length ? adj[adj.length - 1].d.g : freshX.d.g;
    const cleanK = Math.round(nk * 100) / 100;
    const ne = Math.round(freshX.d.g.w * cleanK / 750 * 1000) / 1000;
    const cur = freshX.v + adj.reduce((s, t) => s + t.v, 0);
    const delta = Math.sign(freshX.v) * Math.round(ne * 1000) - cur;

    if (!delta) {
      freshX.d.g.k = cleanK;
      freshX.d.g.st = cleanSt;
      freshX.d.g.lab = cleanLab;
      freshX.d.g.eq = ne;
      delete freshX.d.g.pendAssay;
      freshX.mt = adjNow;
      if (adj.length) {
        const latestAdj = adj[adj.length - 1];
        if (latestAdj.d && latestAdj.d.g) {
          latestAdj.d.g.k = cleanK;
          latestAdj.d.g.st = cleanSt;
          latestAdj.d.g.lab = cleanLab;
          latestAdj.d.g.eq = ne;
          delete latestAdj.d.g.pendAssay;
          latestAdj.mt = adjNow;
        }
      }
      appendAuditLog(`تکمیل / اصلاح مشخصات آزمایش ${getPersonName(freshX.p)}: انگ ${cleanSt} (${cleanLab})، عیار ${cleanK}، معادل ۷۵۰: ${ne}`);
      saveLedger();
      if (typeof toast === 'function') toast('مشخصات آزمایش و انگ با موفقیت به‌روزرسانی شد.');
      renderApp();
      return;
    }

    freshX.g = freshX.g || freshX.id;
    delete freshX.d.g.pendAssay;
    if (!freshX.d.g.st) freshX.d.g.st = cleanSt;
    if (!freshX.d.g.lab) freshX.d.g.lab = cleanLab;
    freshX.mt = adjNow;
    LEDGER_STATE.tx.push({
      id: LEDGER_STATE.n++, uid: generateUid(), mt: adjNow, g: freshX.g, doc: allocateDocNumber(adjNow), t: adjNow, p: freshX.p, k: freshX.k,
      n: 'اصلاح پس از آزمایش', void: 0, u: 'g', v: delta,
      d: { adj: freshX.id, g: { w: freshX.d.g.w, k: cleanK, st: cleanSt, lab: cleanLab, eq: ne } }
    });
    appendAuditLog(`اصلاح آزمایش ${getPersonName(freshX.p)}: عیار ${last.k} به ${cleanK}، انگ ${cleanSt} (${cleanLab})، وزن معادل ۷۵۰ به ${ne}`);
    saveLedger();
    if (typeof toast === 'function') toast('اصلاح عیار پس از آزمایش ثبت شد.');
    renderApp();
  } finally {
    TX_ACTION_LOCK = 0;
  }
}
