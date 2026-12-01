// ================= شرح تراکنش، سند یکپارچه، ویرایش، ابطال و حذف کامل =================
const buildUnifiedDocDetailLines = (t, leg2) => {
  if (!t) return [];
  if (!leg2) {
    const s = formatTxDescription(t);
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

    if (d.g) {
      lines.push(`ترازو ${formatNum(d.g.w)} · انگ ${d.g.st} · عیار ${formatNum(d.g.k)} · معادل ۷۵۰ ${Number(d.g.eq).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })}` + (d.g.lab ? ` · آزمایشگاه ${d.g.lab}` : ''));
    }
    if (d.duo && d.linkP) {
      let duoLine = (t.k === 'buy' ? 'معامله دوطرفه (فروش هم‌زمان به ' : 'معامله دوطرفه (تأمین هم‌زمان از ') + getPersonName(d.linkP) + ')';
      const fmtP = p => Math.abs(p).toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + '٪';
      if (d.pft === 'flex') {
        if (d.qDiff) {
          let qPct = d.qDiffPct;
          if (qPct == null && d.q) {
            const sellQv = t.k === 'sell' ? d.q : (d.q - d.qDiff);
            qPct = sellQv > 0 ? Math.round((d.qDiff / sellQv) * 10000) / 100 : 0;
          }
          const qLbl = unitKey === 'g' ? (d.qDiff > 0 ? 'سود وزن' : 'کسری وزن') : 'تراز کالا';
          duoLine += ` · ${qLbl} ${d.qDiff > 0 ? '+' : '-'}${formatUnitAmount(Math.abs(d.qDiff), unitKey)}` + (qPct ? ` (${d.qDiff > 0 ? '+' : '-'}${fmtP(qPct)})` : '');
        }
        if (d.pf) {
          const buyTot = t.k === 'buy' ? Math.abs(t.v) : Math.max(0, Math.abs(t.v) - d.pf);
          const cashPct = buyTot > 0 ? Math.round((d.pf / buyTot) * 10000) / 100 : 0;
          duoLine += ` · اختلاف وجه ${d.pf > 0 ? '+' : '-'}${formatUnitAmount(Math.abs(d.pf), 'irr')}` + (cashPct ? ` (${d.pf > 0 ? '+' : '-'}${fmtP(cashPct)})` : '');
          if (d.qDiff && d.pfPct) duoLine += ` · بازده نرخی ${d.pfPct > 0 ? '+' : '-'}${fmtP(d.pfPct)}`;
        } else {
          duoLine += ' · هم‌ارزش';
        }
      } else if (d.pf > 0) {
        const buyTot = t.k === 'buy' ? Math.abs(t.v) : Math.max(0, Math.abs(t.v) - d.pf);
        const pct = d.pfPct != null ? d.pfPct : (buyTot > 0 ? Math.round((d.pf / buyTot) * 10000) / 100 : 0);
        duoLine += ' · سود ' + formatUnitAmount(d.pf, 'irr') + (pct ? ` (${fmtP(pct)})` : '');
      }
      lines.push(duoLine);
    }
    if (d.rcvG && typeof LEDGER_STATE !== 'undefined' && LEDGER_STATE && Array.isArray(LEDGER_STATE.tx)) {
      const rcvRow = LEDGER_STATE.tx.find(r => r.g === d.rcvG && r.k === 'recv');
      if (rcvRow) {
        const rcvDoc = typeof formatTxDocNumber === 'function' ? formatTxDocNumber(rcvRow) : (rcvRow.doc || rcvRow.g || rcvRow.id);
        lines.push(`تحویل فیزیکی کالا ثبت شده (سند ${rcvDoc}${rcvRow.void ? ' — باطل‌شده' : ''})`);
      }
    }
  } else if (t.k === 'cv') {
    if ((d.fromU === 'irr' && d.tu === 'g') || (d.fromU === 'g' && d.tu === 'irr')) {
      const gVal = d.q != null ? d.q : Math.abs(leg2.v);
      const gTxt = (gVal / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم طلای ۷۵۰';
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

const formatTxDescription = (t, leg2) => {
  if (leg2) return buildUnifiedDocDetailLines(t, leg2).join(' · ');
  const d = t.d || {}, parts = [];
  if (t.x) parts.push(t.x);
  if (d.lg && d.fromU) parts.push((TX_LABELS[t.k] || '') + ' · تبدیل از ' + (d.fq ? formatUnitAmount(d.fq, d.fromU) : getUnitMeta(d.fromU)[1]) + (d.eqIrr ? ' · معادل ' + formatUnitAmount(d.eqIrr, 'irr') : ''));
  else if (d.lg) parts.push((TX_LABELS[t.k] || '') + ' · تعهد کالا');
  if (d.cg && Array.isArray(d.cg.items)) {
    const ls = d.cg.items.map(it => it.c.toLocaleString('fa-IR') + ' ' + it.n).join(' + ');
    parts.push(`طلایی کردن سکه${d.cg.grp === 'cn' ? ' غیربانکی' : ' بانکی'}: ${ls} · وزن کل ${d.cg.w.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() })} گرم · عیار ${formatNum(d.cg.k)} · معادل ۷۵۰: ${d.cg.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم`);
  }
  if (t.k === 'cv' && !d.lg && ((d.fromU === 'irr' && d.tu === 'g') || (d.fromU === 'g' && d.tu === 'irr'))) {
    const gTxt = ((d.q || 0) / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم طلای ۷۵۰';
    const mTxt = formatUnitAmount(d.fromU === 'irr' ? (d.fq != null ? d.fq : Math.abs(t.v)) : (d.tq != null ? d.tq : Math.abs(t.v)), 'irr');
    parts.push(d.fromU === 'irr' ? `تبدیل مانده پولی (${mTxt}) به ${gTxt}` : `تبدیل ${gTxt} به مبلغ پولی (${mTxt})`);
    if (d.refDoc) parts.push('بابت معامله سند ' + d.refDoc);
  } else if (d.it) {
    const itemDesc = d.it === 'g'
      ? (d.q / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم طلا'
      : d.c
        ? (d.c.toLocaleString('fa-IR') + ' عدد ' + getUnitMeta(d.it)[1] + ' · وزن ' + d.wt.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم')
        : formatUnitAmount(d.q, d.it);
    parts.push(d.fromU === 'irr' ? ('تبدیل مانده پولی به ' + itemDesc) : ((TX_LABELS[t.k] || '') + ' ' + itemDesc));
  } else if (t.k === 'cv' && d.tu && !d.lg) {
    parts.push('تبدیل به ' + formatUnitAmount(d.tq, d.tu) + (d.cvMode === 'val' ? ' (بر اساس ارزش لحظه‌ای)' : '') + (d.ck ? ' · عیار ' + formatNum(d.ck) : '') + (d.eq ? ' · معادل ۷۵۰: ' + d.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم' : ''));
    if (d.eqIrr) parts.push('ارزش معادل ' + formatUnitAmount(d.eqIrr, 'irr'));
  }
  if (d.m) parts.push('مظنه ' + formatUnitAmount(d.m, 'irr') + (d.am ? ' (ورود بر اساس مبلغ)' : ''));
  if (d.r) parts.push((d.it === 'g' ? 'ارزش هر گرم ' : 'نرخ ') + formatUnitAmount(d.r, 'irr'));
  if (d.tr && d.tu) parts.push('نرخ ' + getUnitMeta(d.tu)[1] + ' ' + formatUnitAmount(d.tr, 'irr'));
  if (d.g) parts.push(`ترازو ${formatNum(d.g.w)} · انگ ${d.g.st} · عیار ${formatNum(d.g.k)} · معادل ۷۵۰ ${Number(d.g.eq).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })}` + (d.g.lab ? ` · آزمایشگاه ${d.g.lab}` : ''));
  if (d.adj) parts.push('اصلاح پس از آزمایش');
  if (d.rev) parts.push('برگشت چک: مبلغ ردیف قبلی خنثی شد');
  if (d.edOf) parts.push('ویرایش‌شده');
  if (d.to) parts.push('حواله به ' + getPersonName(d.to));
  if (d.from) parts.push('حواله از ' + getPersonName(d.from));
  if (d.duo && d.linkP && !d.lg && !d.autoRcv) {
    let duoPart = (t.k === 'buy' ? 'معامله دوطرفه (فروش هم‌زمان به ' : 'معامله دوطرفه (تأمین هم‌زمان از ') + getPersonName(d.linkP) + ')';
    const fmtP = p => Math.abs(p).toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + '٪';
    const uKey = d.it || t.u;
    if (d.pft === 'flex') {
      if (d.qDiff) {
        let qPct = d.qDiffPct;
        if (qPct == null && d.q) {
          const sellQv = t.k === 'sell' ? d.q : (d.q - d.qDiff);
          qPct = sellQv > 0 ? Math.round((d.qDiff / sellQv) * 10000) / 100 : 0;
        }
        const qLbl = uKey === 'g' ? (d.qDiff > 0 ? 'سود وزن' : 'کسری وزن') : 'تراز کالا';
        duoPart += ` · ${qLbl} ${d.qDiff > 0 ? '+' : '-'}${formatUnitAmount(Math.abs(d.qDiff), uKey)}` + (qPct ? ` (${d.qDiff > 0 ? '+' : '-'}${fmtP(qPct)})` : '');
      }
      if (d.pf) {
        const buyTot = t.k === 'buy' ? Math.abs(t.v) : Math.max(0, Math.abs(t.v) - d.pf);
        const cashPct = buyTot > 0 ? Math.round((d.pf / buyTot) * 10000) / 100 : 0;
        duoPart += ` · اختلاف وجه ${d.pf > 0 ? '+' : '-'}${formatUnitAmount(Math.abs(d.pf), 'irr')}` + (cashPct ? ` (${d.pf > 0 ? '+' : '-'}${fmtP(cashPct)})` : '');
        if (d.qDiff && d.pfPct) duoPart += ` · بازده نرخی ${d.pfPct > 0 ? '+' : '-'}${fmtP(d.pfPct)}`;
      } else {
        duoPart += ' · هم‌ارزش';
      }
    } else if (d.pf > 0) {
      const buyTot = t.k === 'buy' ? Math.abs(t.v) : Math.max(0, Math.abs(t.v) - d.pf);
      const pct = d.pfPct != null ? d.pfPct : (buyTot > 0 ? Math.round((d.pf / buyTot) * 10000) / 100 : 0);
      duoPart += ' · سود ' + formatUnitAmount(d.pf, 'irr') + (pct ? ` (${fmtP(pct)})` : '');
    }
    parts.push(duoPart);
  }
  if (d.autoRcv) parts.push(d.duo ? 'تحویل فیزیکی کالا در معامله دوطرفه' : 'تحویل فیزیکی کالا (تأیید دریافت در خرید)');
  if (d.rf) parts.push('از: ' + d.rf);
  if (d.pt) parts.push('به: ' + d.pt);
  if (d.wt && !d.it && !d.tu) parts.push('وزن ' + d.wt.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم');
  if (d.pm) {
    const pmLbl = normalizePaymentMethod(d.pm);
    parts.push(pmLbl + (d.ck ? ' شماره ' + d.ck : '') + (d.cd ? ' · سررسید ' + formatJalaliText(d.cd) : '') +
      (d.bn ? ' · برگشت خورد' : d.cl ? ' · وصول شد' : d.pend ? ' · در انتظار وصول (هنوز در حساب نیامده)' : ''));
  }
  if (d.b) parts.push('بابت ' + d.b);
  if (t.n) parts.push(t.n);
  if (t.vr) parts.push('دلیل ابطال: ' + t.vr);
  return parts.join(' · ');
};

function groupUnifiedDocuments(txList) {
  const byKey = new Map();
  txList.forEach(t => {
    if (t.g != null && !(t.d && t.d.adj) && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv')) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      let arr = byKey.get(key);
      if (!arr) { arr = []; byKey.set(key, arr); }
      arr.push(t);
    }
  });

  const pairMap = new Map();
  byKey.forEach((arr, key) => {
    if (arr.length !== 2) return;
    const primary = arr.find(r => (r.u === 'irr' && r.d && r.d.it) || (r.k === 'cv' && !(r.d && r.d.lg) && r.d && r.d.tu));
    const secondary = arr.find(r => r !== primary && ((r.d && r.d.lg) || r.u !== 'irr'));
    if (!primary || !secondary) return;
    const legs = arr.slice().sort((a, b) => a.t - b.t || a.id - b.id);
    pairMap.set(key, {
      main: primary,
      leg2: secondary,
      legs,
      firstLeg: legs[0],
      lastLeg: legs[legs.length - 1]
    });
  });

  const emitted = new Set();
  const docs = [];
  txList.forEach(t => {
    if (t.g != null && !(t.d && t.d.adj) && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv')) {
      const key = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      const pair = pairMap.get(key);
      if (pair) {
        if (!emitted.has(key)) {
          emitted.add(key);
          docs.push(pair);
        }
        return;
      }
    }
    docs.push({ main: t, leg2: null, legs: [t], firstLeg: t, lastLeg: t });
  });
  return docs;
}

const getTxEditGroupId = x => (x.d && x.d.adj) ? null : x.g; // ردیف اصلاحی جداگانه ابطال/ویرایش می‌شود

function editTransaction(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  if (!x || x.void) return;
  if (x.k === 'open') return openOpeningBalanceView(x.p, 'person');
  if (x.k === 'bounce' || (x.d && x.d.adj)) return showAlert('این ردیف مستقیم قابل ویرایش نیست.');
  if (x.d && x.d.bn) return showAlert('چک برگشتی قابل ویرایش نیست.');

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
  const legs = all.filter(t => !(t.d && t.d.adj));
  const buyMain = legs.find(t => t.k === 'buy' && t.u === 'irr' && t.d && t.d.it);
  const sellMain = legs.find(t => t.k === 'sell' && t.u === 'irr' && t.d && t.d.it);
  const rcvLeg = legs.find(t => t.k === 'recv' && t.d && t.d.autoRcv);
  const isFullDuo = !!(buyMain && sellMain);

  let main = x, otherMain = null;
  if (isFullDuo) {
    if (x.g === sellMain.g) { main = sellMain; otherMain = buyMain; }
    else { main = buyMain; otherMain = sellMain; }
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
  const other = !isFullDuo && m === 'tr' ? legs.find(t => t.g === main.g && t.id !== main.id) : null;
  const md = main.d || {};
  const isPayTrEdit = m === 'tr' && (md.from != null || main.v > 0);
  const trPid2 = m === 'tr' ? (other ? other.p : (isPayTrEdit ? (md.from || 0) : (md.to || 0))) : 0;

  let u0 = pmd && md.it ? md.it : main.u;
  let tu0 = 'irr';
  if (m === 'cv') {
    if (md.fromU === 'irr') { u0 = 'irr'; tu0 = md.tu || md.it || 'g'; }
    else if (md.fromU === 'g') { u0 = 'g'; tu0 = md.tu || 'irr'; }
    else if (md.tu) { u0 = main.u === 'irr' ? (md.it || 'g') : main.u; tu0 = md.tu; }
    else { u0 = md.it || main.u; tu0 = 'irr'; }
    const isMoneyGoldCv = (u0 === 'irr' && tu0 === 'g') || (u0 === 'g' && tu0 === 'irr');
    if (!isMoneyGoldCv) {
      return showAlert('تبدیل‌های قدیمیِ غیر از «پول ⇄ طلای ۷۵۰» قابل ویرایش مستقیم نیستند؛ در صورت نیاز آن‌ها را ابطال کرده و تبدیل جدید ثبت کنید.');
    }
  } else if (md.cg && md.cg.items && md.cg.items.length) {
    u0 = md.cg.items[0].u;
  }

  let pfMode0 = 'pct', pfVal0 = '', pfAmtR0 = 0, duoTotR0 = 0;
  let duoCalcType0 = 'profit', duo2Eq0 = true, duo2RateKind0 = u0 === 'g' ? 'mz' : 'rt', duo2CurDim0 = 'tot', duo2PrevDim0 = 'rate';
  let duo2MzR0 = 0, duo2PgR0 = 0, duo2RtR0 = 0, duo2Q0 = '', duo2TotR0 = 0;
  if (isFullDuo && otherMain) {
    const od = otherMain.d || {};
    const buyTot = Math.abs(buyMain.v);
    const sellTot = Math.abs(sellMain.v);
    if (md.pft === 'flex' || od.pft === 'flex') {
      duoCalcType0 = 'flex';
      const otherDec = getUnitMeta(u0)[3];
      const otherItemLeg = legs.find(r => r.g === otherMain.g && r.u === u0 && r.d && r.d.lg);
      const otherQv = od.q != null ? od.q : Math.abs((otherItemLeg && otherItemLeg.v) || 0);
      duo2Q0 = otherQv ? String(otherQv / 10 ** (isCoinUnit(u0) ? 0 : otherDec)) : '';
      duo2TotR0 = Math.round(Math.abs(otherMain.v));
      duo2Eq0 = md.duo2Eq !== undefined ? !!md.duo2Eq : Math.abs(duo2TotR0 - Math.round(Math.abs(main.v))) < 10;
      duo2RateKind0 = md.duo2Rk || od.duo2Rk || (u0 === 'g' ? (od.m ? 'mz' : 'pg') : 'rt');
      duo2CurDim0 = duo2Eq0 ? 'tot' : 'q';
      duo2PrevDim0 = 'rate';
      if (u0 === 'g') {
        duo2MzR0 = Math.round(od.m || 0);
        duo2PgR0 = Math.round(od.r || (duo2MzR0 ? roundMoneyByCurrency(duo2MzR0 / getMizanDivisor()) : 0));
      } else {
        duo2RtR0 = Math.round(od.r || 0);
      }
    } else {
      const savedMode = ['pct', 'amt', 'tot'].includes(md.pft) ? md.pft : '';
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
    party: md.rf || md.pt || '',
    duo: isFullDuo,
    duoRcv: !!rcvLeg,
    pfMode: pfMode0,
    pfVal: pfVal0,
    pfAmtR: pfAmtR0,
    duoTotR: duoTotR0,
    duoCalcType: duoCalcType0,
    duo2Eq: duo2Eq0,
    duo2RateKind: duo2RateKind0,
    duo2CurDim: duo2CurDim0,
    duo2PrevDim: duo2PrevDim0,
    duo2MzR: duo2MzR0,
    duo2PgR: duo2PgR0,
    duo2RtR: duo2RtR0,
    duo2Q: duo2Q0,
    duo2TotR: duo2TotR0,
    ret: 'person',
    edit: { ids: all.map(t => t.id), main: main.id, returnPid: x.p }
  };
  ACTIVE_PERSON_ID = main.p;
  renderApp();
  populateEditForm(main, all);
  window.scrollTo(0, 0);
}

function populateEditForm(x, all) {
  const u = FORM_STATE.u, pmd = isPricedTransactionMode(), d = x.d || {}, dec = getUnitMeta(u)[3];
  const setVal = (i, v) => { const e = byId(i); if (e) e.value = v; };
  const setMoney = (i, r) => { const e = byId(i); if (e) setMoneyInputRial(e, r); };

  if (FORM_STATE.mode === 'cv') {
    if (u === 'irr') {
      setMoney('fq', d.fq != null ? d.fq : Math.abs(x.v));
      setMoney('mz', d.m || 0);
      recalculateFormTotals('fq');
    } else {
      const goldLeg = all.find(t => t.id !== x.id && t.u === 'g');
      const mg = d.q != null ? d.q : Math.abs((goldLeg && goldLeg.v) || 0);
      setMoney('mz', d.m || 0);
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
    if (d.cg.k) setVal('gc_k', String(d.cg.k));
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
      const preferFpg = !!(d.rSrc === 'fpg' && d.r);
      if (isGoldAmountMode()) setMoney('tot', Math.abs(x.v));
      else { setVal('fw', String(qv / 1000)); formatNumericInput(byId('fw')); }
      if (preferFpg) {
        setMoney('mz', d.m || 0);
        setMoney('fpg', d.r);
        FORM_STATE._goldRateSrc = 'fpg';
        recalculateFormTotals('fpg');
      } else {
        setMoney('mz', d.m || 0);
        recalculateFormTotals('mz');
      }
      if (byId('tot') && !+byId('tot').dataset.r) setMoney('tot', Math.abs(x.v));
    } else {
      setVal('fw', String(qv / 1000));
      formatNumericInput(byId('fw'));
    }
  } else if (u === 'g') {
    const adj = all.filter(t => !t.void && t.d && t.d.adj === x.id);
    const gg = adj.length ? adj[adj.length - 1].d.g : d.g;
    if (gg) {
      setVal('fw', String(gg.w));
      formatNumericInput(byId('fw'));
      setVal('fs', gg.st || '');
      setVal('fk', String(gg.k));
      setVal('fl2', gg.lab || '');
      updateMeltedEquiv750();
    }
  } else if (u === 'irr') {
    setMoney('fq', Math.abs(x.v));
    setVal('fb', d.b || '');
    if (d.pm === 'چک') {
      setVal('fck', d.ck || '');
      if (d.cd) { setVal('fcd', formatJalaliIso(d.cd)); updateDateInputPreview('fcd'); }
    }
  } else {
    setVal('fq', String(qv / 10 ** (isCoinUnit() ? 0 : dec)));
    formatNumericInput(byId('fq'));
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
  if (FORM_STATE.duo) {
    if (FORM_STATE.duoCalcType === 'flex' && typeof syncDuoFlexUi === 'function') syncDuoFlexUi(true);
    else if (typeof refreshTwoSidedCalculations === 'function') refreshTwoSidedCalculations();
  }
  if (typeof renderBuyDeliveryCard === 'function') renderBuyDeliveryCard();
}

async function toggleVoidTransaction(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  if (!x) return;
  const own = !!(x.d && x.d.adj);
  const newVoid = x.void ? 0 : 1;

  // اگر ردیف برگشت چک در حال بازگردانی است، ابتدا چک اصلی باید معتبر و باز باشد
  if (!newVoid && x.k === 'bounce' && x.d && x.d.rev) {
    const orig = LEDGER_STATE.tx.find(t => t.id === x.d.rev);
    if (!orig || orig.void || (orig.d && orig.d.cl)) {
      return showAlert('امکان بازگردانی این ردیف نیست؛ چک اصلی باطل یا وصول شده است.');
    }
  }

  // اگر ردیف مانده اول دوره است: بررسی تعارض محاسباتی و تأیید دومرحله‌ای
  const openRows = LEDGER_STATE.tx.filter(t => t.id === id || (!own && x.g && t.g === x.g)).filter(t => t.k === 'open');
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

  const linkedGroup = (!own && x.d && x.d.linkG && LEDGER_STATE.tx.some(t => t.g === x.d.linkG && (newVoid ? !t.void : !!t.void))) ? x.d.linkG : 0;
  const alsoLinked = linkedGroup
    ? await showConfirm(newVoid
        ? `این ردیف بخشی از یک معامله دوطرفه با «${getPersonName(x.d.linkP)}» است. معامله طرف مقابل هم هم‌زمان باطل شود؟`
        : `این ردیف بخشی از یک معامله دوطرفه با «${getPersonName(x.d.linkP)}» است. معامله طرف مقابل هم هم‌زمان بازگردانی شود؟`)
    : false;
  const rcvGSet = new Set();
  if (!own && x.d && x.d.rcvG) rcvGSet.add(x.d.rcvG);
  if (alsoLinked && linkedGroup) {
    LEDGER_STATE.tx.forEach(t => {
      if (t.g === linkedGroup && t.d && t.d.rcvG) rcvGSet.add(t.d.rcvG);
    });
  }

  const now = Date.now();
  LEDGER_STATE.tx.forEach(t => {
    const isTarget = t.id === id;
    const isSibling = !own && x.g && t.g === x.g;
    const isLinkedDuo = alsoLinked && t.g === linkedGroup && (newVoid ? !t.void : !!t.void);
    const isLinkedAutoRcv = rcvGSet.size && rcvGSet.has(t.g) && (newVoid ? !t.void : !!t.void);
    const isAdjChild = isSibling && !!(t.d && t.d.adj);

    if (isTarget || isSibling || isLinkedDuo || isLinkedAutoRcv) {
      if (isAdjChild) {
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
    const pObj = LEDGER_STATE.people.find(p => p.id === x.p);
    if (pObj) {
      const remOpen = LEDGER_STATE.tx.some(t => t.p === x.p && !t.void && t.k === 'open');
      pObj.ob = { st: remOpen ? 'set' : 'zero', at: now };
      pObj.mt = now;
    }
  }

  // همگام‌سازی چک اصلی و ردیف برگشت چک
  if (x.d && x.d.bn) {
    LEDGER_STATE.tx.forEach(t => {
      if (t.k === 'bounce' && t.d && (t.d.rev === x.id || t.id === x.d.bnId)) {
        t.void = newVoid;
        t.mt = now;
        if (newVoid) t.vr = reason + ' (همگام با ابطال چک)';
        else delete t.vr;
      }
    });
  }
  if (x.k === 'bounce' && x.d && x.d.rev) {
    const orig = LEDGER_STATE.tx.find(t => t.id === x.d.rev);
    if (orig && orig.d) {
      if (newVoid) {
        delete orig.d.bn;
        delete orig.d.bnId;
      } else {
        orig.d.bn = now;
        orig.d.bnId = x.id;
      }
      orig.mt = now;
    }
  }

  appendAuditLog((newVoid ? 'ابطال ' : 'بازگردانی ') + (TX_LABELS[x.k] || 'تراکنش') + ' ' + getPersonName(x.p) + (reason ? ' — ' + reason : ''));
  saveLedger();
  if (typeof toast === 'function') {
    toast(newVoid ? 'معامله باطل شد و به بخش «اسناد باطل شده» (در ابزار حساب) منتقل شد.' : 'معامله بازگردانی شد و به «کارنامه» برگشت.');
  }
  renderApp();
}

async function permanentlyDeleteTransaction(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  if (!x) return;
  if (!x.void) return showAlert('فقط تراکنش‌های باطل‌شده را می‌توان به‌صورت کامل حذف کرد.');
  const own = !!(x.d && x.d.adj);

  const sameGroupRows = LEDGER_STATE.tx.filter(t => t.void && (t.id === id || (!own && x.g != null && t.g === x.g && !(t.d && t.d.adj))));
  const sameGroupIds = new Set(sameGroupRows.map(t => t.id));

  // بررسی وابستگی‌های فعال پیش از حذف همیشگی
  const activeAdj = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.adj && sameGroupIds.has(t.d.adj));
  if (activeAdj) return showAlert('این سند دارای ردیف فعال «اصلاح آزمایش» است؛ ابتدا آن ردیف را ابطال کنید.');

  const activeBounce = LEDGER_STATE.tx.find(t => !t.void && t.k === 'bounce' && t.d && sameGroupIds.has(t.d.rev));
  if (activeBounce) return showAlert('این سند دارای ردیف فعال «برگشت چک» است و تا زمان ابطال آن قابل حذف کامل نیست.');

  const docNum = typeof formatTxDocNumber === 'function' ? formatTxDocNumber(x) : (x.doc || String(x.g || x.id));
  if (!await showConfirm(`حذف کامل و همیشگی سند ${docNum} (${TX_LABELS[x.k] || 'تراکنش'})؟\nاین عملیات برگشت‌ناپذیر است و سابقه آن از بخش «اسناد باطل شده» هم پاک می‌شود.`)) {
    return;
  }
  const confirmKw = await showPrompt(`تأیید نهایی حذف کامل سند ${docNum} — برای ادامه، کلمه «تایید» را بنویسید:`, '');
  if (confirmKw === null) return;
  if (!isConfirmKeyword(confirmKw)) return showAlert('کلمه «تایید» وارد نشد؛ حذف کامل انجام نشد.');

  const deleteIds = new Set(sameGroupIds);
  const rcvGs = new Set();
  const bnIds = new Set();
  sameGroupRows.forEach(r => {
    if (r.d && r.d.rcvG) rcvGs.add(r.d.rcvG);
    if (r.d && r.d.bnId) bnIds.add(r.d.bnId);
  });

  if (!own && x.d && x.d.linkG) {
    const linkedVoidRows = LEDGER_STATE.tx.filter(t => t.void && t.g === x.d.linkG);
    if (linkedVoidRows.length) {
      const alsoLinked = await showConfirm(`معامله طرف مقابل («${getPersonName(x.d.linkP)}») هم در «اسناد باطل شده» است. آن را هم هم‌زمان به‌صورت کامل حذف کنم؟`);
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

  LEDGER_STATE.tx = LEDGER_STATE.tx.filter(t => !deleteIds.has(t.id));
  appendAuditLog(`حذف کامل سند باطل‌شده ${docNum} (${TX_LABELS[x.k] || 'تراکنش'}) ${getPersonName(x.p)}`);
  saveLedger();
  if (typeof toast === 'function') toast('معامله از بخش «اسناد باطل شده» به‌صورت کامل حذف شد.');
  renderApp();
}

async function editTransactionDateAndNote(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  if (!x || x.void) return showAlert('معامله باطل‌شده قابل ویرایش نیست؛ ابتدا از بخش «اسناد باطل شده» در ابزار حساب آن را بازگردانی کنید.');
  const G = getTxEditGroupId(x), pickedDate = await openCalendarPicker(formatJalaliIso(x.t));
  if (pickedDate === null) return;
  const tsTest = parseJalaliDate(pickedDate, x.t);
  if (!tsTest) return showAlert('تاریخ نامعتبر است.');
  if (x.k === 'open' && !x.void) {
    const otherTxs = LEDGER_STATE.tx.filter(t => t.p === x.p && !t.void && t.k !== 'open');
    if (otherTxs.length) {
      const minT = Math.min(...otherTxs.map(t => t.t));
      if (tsTest > minT) return showAlert(`تاریخ مانده اول دوره (${formatJalaliIso(tsTest)}) نمی‌تواند از اولین معامله ثبت‌شده (${formatJalaliIso(minT)}) جلوتر باشد.`);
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
  const ts = tsTest;
  const old = formatJalaliIso(x.t) + ' / ' + (x.n || '');
  const now = Date.now();
  LEDGER_STATE.tx.forEach(t => {
    if (t.id === id || (G && t.g === G && !(t.d && t.d.adj))) {
      t.t = ts;
      t.n = newNote.trim();
      t.mt = now;
    }
  });
  appendAuditLog(`ویرایش ${getPersonName(x.p)}: ${old} به ${formatJalaliIso(ts)} / ${newNote.trim()} — ${reason.trim()}`);
  saveLedger();
  if (typeof toast === 'function') toast('تاریخ و توضیح سند با موفقیت ویرایش شد.');
  renderApp();
}

async function adjustGoldLabPurity(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id);
  const adj = LEDGER_STATE.tx.filter(t => !t.void && t.d && t.d.adj === id);
  const last = adj.length ? adj[adj.length - 1].d.g : x.d.g;
  const k = await showPrompt('عیار جدید پس از آزمایش:', String(last.k));
  if (k === null) return;
  const nk = parseNumber(k);
  if (!nk || nk < 100 || nk > 1000) return showAlert('عیار را به‌صورت هزارم وارد کنید (مثلاً ۷۵۰ یا ۷۴۰)، عددی بین ۱۰۰ تا ۱۰۰۰.');
  const lab = await showPrompt('آزمایشگاه:', last.lab || '');
  if (lab === null) return;
  const ne = Math.round(x.d.g.w * nk / 750 * 1000) / 1000;
  const cur = x.v + adj.reduce((s, t) => s + t.v, 0);
  const delta = Math.sign(x.v) * Math.round(ne * 1000) - cur;
  if (!delta) return showAlert('وزن معادل ۷۵۰ تغییری نکرد.');
  x.g = x.g || x.id;
  const adjNow = Date.now();
  LEDGER_STATE.tx.push({
    id: LEDGER_STATE.n++, uid: generateUid(), mt: adjNow, g: x.g, doc: allocateDocNumber(adjNow), t: adjNow, p: x.p, k: x.k,
    n: 'اصلاح پس از آزمایش', void: 0, u: 'g', v: delta,
    d: { adj: x.id, g: { w: x.d.g.w, k: nk, st: x.d.g.st, lab: lab.trim(), eq: ne } }
  });
  appendAuditLog(`اصلاح آزمایش ${getPersonName(x.p)}: عیار ${last.k} به ${nk}، وزن معادل ۷۵۰ به ${ne}`);
  saveLedger();
  if (typeof toast === 'function') toast('اصلاح آزمایش و عیار جدید ثبت شد.');
  renderApp();
}
