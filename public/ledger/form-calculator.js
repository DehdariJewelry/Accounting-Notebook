// ================= محاسبه‌گر فرم تراکنش =================
const isGoldWeightOnlyMode = () => ['buy', 'sell', 'cv', 'open', 'tr'].includes(FORM_STATE.mode);
const isPricedTransactionMode = () => ['buy', 'sell', 'cv'].includes(FORM_STATE.mode);
const isCoinUnit = u => ['cb', 'cn'].includes(getUnitGroup(u || FORM_STATE.u));
const getFixedCoinPurity = u => FIXED_COIN_PURITIES[getUnitGroup(u || FORM_STATE.u)] || 0;
const isGoldAmountMode = () => FORM_STATE.gm === 'a' && FORM_STATE.u === 'g' && FORM_STATE.mode !== 'cv' && isPricedTransactionMode();
const isGoldBackedCoinMode = () => !isPricedTransactionMode() && FORM_STATE.goldCoin && isCoinUnit(FORM_STATE.u);

const getConvertDirection = () => {
  if (FORM_STATE.u === 'g') return 'g2irr';
  if (FORM_STATE.u === 'ag') return 'ag2irr';
  if (FORM_STATE.tu === 'ag') return 'irr2ag';
  return 'irr2g';
};
const isSilverConvertDir = dir => dir === 'irr2ag' || dir === 'ag2irr';

function pickDefaultConvertDirection(pid) {
  if (!pid) return 'irr2g';
  const b = FORM_STATE.edit
    ? {
        irr: getBalanceExcludingTx(pid, 'irr', FORM_STATE.edit.ids),
        g: getBalanceExcludingTx(pid, 'g', FORM_STATE.edit.ids),
        ag: getBalanceExcludingTx(pid, 'ag', FORM_STATE.edit.ids)
      }
    : getPersonBalance(pid);
  if (b.irr && !b.g && !b.ag) return 'irr2g';
  if (b.g && !b.irr && !b.ag) return 'g2irr';
  if (b.ag && !b.irr && !b.g) return 'ag2irr';
  if (b.irr) return 'irr2g';
  if (b.g) return 'g2irr';
  if (b.ag) return 'ag2irr';
  return 'irr2g';
}

function readFormQuantityData() {
  const u = FORM_STATE.u;
  if (isGoldBackedCoinMode()) {
    const gc = readGoldCoinData();
    return { q: gc.eq, eq: gc.eq, v: Math.round(gc.eq * 1000), cg: gc };
  }
  if (u === 'g' && isGoldWeightOnlyMode()) {
    const w = parseNumber(byId('fw') ? byId('fw').value : '');
    return { w, eq: w, v: Math.round(w * 1000), q: w };
  }
  if (isCoinUnit(u)) {
    const c = Math.round(parseNumber(byId('fq') ? byId('fq').value : ''));
    return { q: c, v: c, wt: Math.round(c * (LEDGER_STATE.cw[u] || 0) * 10000) / 10000 };
  }
  if (u === 'g' && typeof isMultiGoldMode === 'function' && isMultiGoldMode() && typeof readMeltedPiecesData === 'function') {
    const mp = readMeltedPiecesData();
    return { w: mp.totW, eq: mp.totEq, v: mp.totV, q: mp.totEq, gp: mp.validItems };
  }
  if (u === 'g') {
    const w = parseNumber(byId('fw').value);
    const kr = parseNumber(byId('fk').value);
    const eq = Math.round(w * kr / 750 * 1000) / 1000;
    return { w, kr, eq, v: Math.round(eq * 1000), q: eq };
  }
  if (u === 'irr') {
    const v = Math.round((byId('fq') && +byId('fq').dataset.r) || 0);
    return { v, q: v };
  }
  if (u === 'agb' && typeof readSilverBarsData === 'function') {
    const sb = readSilverBarsData();
    if (sb && sb.items && sb.items.some(it => it.badInt)) {
      return { q: 0, badInt: true, sb };
    }
    const fqVal = parseNumber(byId('fq') ? byId('fq').value : '');
    if (fqVal > 0 && Math.abs(fqVal - sb.totW) > 1e-6) {
      return { q: fqVal, v: Math.round(fqVal * 1000), sb };
    }
    if (sb.items.length > 0 && sb.totW > 0) {
      return { q: sb.totW, v: sb.totV, sb };
    }
  }
  if (u === 'ag' && !isPricedTransactionMode() && FORM_STATE.mode !== 'tr' && FORM_STATE.mode !== 'open' && byId('ag_k')) {
    const w = parseNumber(byId('fq') ? byId('fq').value : '');
    const kr = parseNumber(byId('ag_k').value) || 999;
    const eq = Math.round(w * kr / 999 * 1000) / 1000;
    return { q: eq, w, kr, eq, v: Math.round(eq * 1000) };
  }
  const q = parseNumber(byId('fq') ? byId('fq').value : '');
  return { q, v: Math.round(q * 10 ** getUnitMeta(u)[3]) };
}

function updateSilverPurityEquiv999() {
  const eqEl = byId('ag_eq');
  if (!eqEl) return;
  const w = parseNumber(byId('fq') ? byId('fq').value : '');
  const k = parseNumber(byId('ag_k') ? byId('ag_k').value : '') || 999;
  if (w > 0 && k > 0 && Math.abs(k - 999) > 1e-6) {
    const eq = Math.round(w * k / 999 * 1000) / 1000;
    eqEl.textContent = `وزن معادل نقره ۹۹۹: ${eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم (ترازو ${formatNum(w)} گرم با عیار ${toPersianDigits(k)})`;
  } else {
    eqEl.textContent = '';
  }
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function getCoinGroupCodes(g) {
  return LEDGER_STATE.units.filter(a => getUnitGroup(a[0]) === g).map(a => a[0]);
}

function readGoldCoinData() {
  const g = getUnitGroup(FORM_STATE.u), codes = getCoinGroupCodes(g);
  const k = (FORM_STATE.edit && FORM_STATE.editCoinPurity > 0)
    ? FORM_STATE.editCoinPurity
    : (getFixedCoinPurity(FORM_STATE.u) || 900);
  const items = [];
  let rawW = 0;
  codes.forEach(c => {
    const q = parseNumber(byId('gcq_' + c) ? byId('gcq_' + c).value : '');
    const w = parseNumber(byId('gcw_' + c) ? byId('gcw_' + c).value : String(LEDGER_STATE.cw[c] || 0));
    const qi = Math.round(q);
    if (q > 0 && Math.abs(q - qi) > 1e-9) items.push({ u: c, n: getUnitMeta(c)[1], c: q, w, badInt: 1 });
    else if (qi > 0) items.push({ u: c, n: getUnitMeta(c)[1], c: qi, w });
    if (q > 0 && w > 0) rawW += q * w;
  });
  rawW = Math.round(rawW * 10000) / 10000;
  const eq = k > 0 ? Math.round(rawW * k / 750 * 1000) / 1000 : 0;
  return { g, items, w: rawW, k, eq };
}

function updateGoldCoinSummary() {
  const box = byId('gc_sum');
  if (!box) return;
  const gc = readGoldCoinData();
  if (!gc.w) {
    box.innerHTML = `<small>تعداد سکه (تمام، نیم یا ربع) را وارد کنید تا وزن معادل ۷۵۰ با عیار ثابت ${toPersianDigits(gc.k)} محاسبه شود.</small>`;
    if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
    return;
  }
  const dirTxt = FORM_STATE.mode === 'recv'
    ? 'از حساب طلای ۷۵۰ شخص کم می‌شود (دریافت به جای طلا)'
    : FORM_STATE.mode === 'pay'
      ? 'به حساب طلای ۷۵۰ شخص اضافه می‌شود (پرداخت به جای طلا)'
      : FORM_STATE.mode === 'tr'
        ? (FORM_STATE.baseMode === 'pay'
          ? 'به حساب طلای شخص اول اضافه و از حساب شخص دوم کسر می‌شود'
          : 'از حساب طلای شخص اول کم و به شخص دوم اضافه می‌شود')
        : (FORM_STATE.dir === 'c' ? 'بدهی طلایی ما به شخص' : 'طلب طلایی ما از شخص');
  box.innerHTML = `<div>وزن ترازوی کل سکه‌ها: <b class="num">${formatNum(gc.w)} گرم</b> · عیار ثابت: <b class="num">${toPersianDigits(gc.k)}</b></div>` +
    `<div style="margin-top:3px">وزن معادل ۷۵۰ (ثبت در حساب طلا): <b class="num" style="color:var(--ac)">${gc.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></div>` +
    `<small>${dirTxt}</small>`;
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function updateMeltedEquiv750() {
  const w = parseNumber(byId('fw').value);
  const k = parseNumber(byId('fk').value);
  const e = Math.round(w * k / 750 * 1000) / 1000;
  byId('eq').textContent = w && k
    ? 'وزن معادل ۷۵۰: ' + e.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم'
    : '';
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function updateCoinWeightHint() {
  const e = byId('cw');
  if (!e) return;
  const fqEl = byId('fq');
  if (!fqEl) return;
  const c = Math.round(parseNumber(fqEl.value)), w = LEDGER_STATE.cw[FORM_STATE.u] || 0;
  e.textContent = c
    ? 'وزن کل: ' + (Math.round(c * w * 10000) / 10000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم  (' + c.toLocaleString('fa-IR') + ' × ' + w.toLocaleString('fa-IR') + ' گرم)'
    : '';
}

function updatePerGramPriceHint() {
  const e = byId('pg'), mzEl = byId('mz');
  if (!e || !mzEl) return;
  const m = +mzEl.dataset.r || 0;
  e.textContent = m ? 'ارزش هر گرم طلا (۷۵۰): ' + formatUnitAmount(Math.round(m / getMizanDivisor()), 'irr') : '';
}

function getConvertSourceBalance(u) {
  if (!FORM_STATE.pid) return 0;
  return FORM_STATE.edit ? getBalanceExcludingTx(FORM_STATE.pid, u, FORM_STATE.edit.ids) : (getPersonBalance(FORM_STATE.pid)[u] || 0);
}

function getConvertOpenObligations(pid, srcU) {
  if (!pid || (srcU !== 'irr' && srcU !== 'g' && srcU !== 'ag')) return [];
  const excludedIds = FORM_STATE.edit ? FORM_STATE.edit.ids : null;
  const bSrc = getConvertSourceBalance(srcU);
  if (!bSrc) return [];
  const ob = computeOpenObligations(pid, excludedIds);
  const out = [];
  ob.open.forEach(o => {
    const t = o.t;
    if (t.u !== srcU || (t.k !== 'buy' && t.k !== 'sell') || Math.sign(t.v) !== Math.sign(bSrc)) return;
    let itemDesc = '';
    if (t.d && t.d.it) {
      itemDesc = formatUnitAmount(t.d.q, t.d.it);
    } else if (t.g != null) {
      const sib = LEDGER_STATE.tx.find(s => s.g === t.g && !s.void && s.id !== t.id && s.d && s.d.it);
      if (sib) itemDesc = formatUnitAmount(sib.d.q, sib.d.it);
    }
    const tradeKind = t.k === 'buy' ? 'خرید' : 'فروش';
    out.push({
      id: t.id,
      g: t.g || t.id,
      doc: formatTxDocNumber(t),
      k: t.k,
      r: o.r,
      ts: t.t,
      summary: itemDesc ? `${tradeKind} ${itemDesc}` : tradeKind
    });
  });
  return out;
}

function refreshConvertRefChipsUi() {
  const activeId = FORM_STATE.cvRef ? FORM_STATE.cvRef.id : 0;
  queryAll('.cv-ref-chip').forEach(btn => {
    const tid = +btn.dataset.txid || 0;
    btn.classList.toggle('on', !!activeId && tid === activeId);
  });
}

function selectConvertObligation(txId, remAmt, gId, docStr) {
  const dir = getConvertDirection();
  const srcU = dir === 'g2irr' ? 'g' : dir === 'ag2irr' ? 'ag' : 'irr';
  const bSrc = Math.abs(getConvertSourceBalance(srcU));
  const useAmt = Math.min(Math.abs(+remAmt || 0), bSrc);
  if (!useAmt) return;
  FORM_STATE.cvRef = { id: txId, g: gId, doc: String(docStr || '') };
  if (byId('cv_rem')) byId('cv_rem').value = '';
  if (srcU === 'irr') {
    if (byId('fq')) setMoneyInputRial(byId('fq'), Math.min(roundMoneyByCurrency(useAmt), Math.round(bSrc)));
    recalculateFormTotals('fq');
  } else {
    const w = Math.round(useAmt) / 1000;
    if (byId('fw')) {
      byId('fw').value = String(w);
      formatNumericInput(byId('fw'));
    }
    recalculateFormTotals('fw');
  }
  refreshConvertRefChipsUi();
}

function fillConvertFullBalance() {
  const dir = getConvertDirection();
  const u = dir === 'g2irr' ? 'g' : dir === 'ag2irr' ? 'ag' : 'irr';
  const b = getConvertSourceBalance(u);
  if (!b) return;
  FORM_STATE.cvRef = null;
  if (byId('cv_rem')) byId('cv_rem').value = '0';
  if (u === 'irr') {
    if (byId('fq')) setMoneyInputRial(byId('fq'), Math.abs(b));
    recalculateFormTotals('fq');
  } else {
    const absG = Math.abs(b) / 1000;
    if (byId('fw')) {
      byId('fw').value = String(absG);
      formatNumericInput(byId('fw'));
    }
    recalculateFormTotals('fw');
  }
  refreshConvertRefChipsUi();
}

function applyConvertDesiredRemaining() {
  const dir = getConvertDirection();
  const u = dir === 'g2irr' ? 'g' : dir === 'ag2irr' ? 'ag' : 'irr';
  const b = getConvertSourceBalance(u);
  if (!b || !byId('cv_rem')) return;
  FORM_STATE.cvRef = null;
  const wantRem = Math.max(0, parseNumber(byId('cv_rem').value));
  const absB = Math.abs(b);
  if (u === 'irr') {
    const remIrr = Math.round(wantRem * getCurrencyFactor());
    const convIrr = Math.max(0, absB - remIrr);
    if (byId('fq')) setMoneyInputRial(byId('fq'), convIrr);
    recalculateFormTotals('fq');
  } else {
    const absHuman = absB / 1000;
    const convHuman = Math.max(0, Math.round((absHuman - wantRem) * 1000) / 1000);
    if (byId('fw')) {
      byId('fw').value = convHuman ? String(convHuman) : '';
      if (convHuman) formatNumericInput(byId('fw'));
    }
    recalculateFormTotals('fw');
  }
  refreshConvertRefChipsUi();
}

function computeConvertPreviewData() {
  const dir = getConvertDirection();
  const isSilver = isSilverConvertDir(dir);
  const metalU = isSilver ? 'ag' : 'g';
  const u = (dir === 'g2irr' || dir === 'ag2irr') ? metalU : 'irr';
  const tu = u === 'irr' ? metalU : 'irr';
  const bSrc = getConvertSourceBalance(u);
  const bDst = getConvertSourceBalance(tu);
  const div = getMizanDivisor();
  const mz = !isSilver && byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
  const rt = isSilver && byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
  const perGramR = isSilver ? rt : (mz > 0 ? Math.round(mz / div) : 0);
  let srcQ = 0, dstQ = 0, eqIrr = 0;

  if (u === 'irr') {
    srcQ = Math.round((byId('fq') && +byId('fq').dataset.r) || 0);
    if (isSilver) {
      if (srcQ > 0 && rt > 0) {
        const w = Math.round((srcQ / rt) * 1000) / 1000;
        dstQ = Math.round(w * 1000);
      }
    } else if (srcQ > 0 && mz > 0) {
      const w = Math.round((srcQ * div / mz) * 1000) / 1000;
      dstQ = Math.round(w * 1000);
    }
    eqIrr = srcQ;
  } else {
    const w = parseNumber(byId('fw') ? byId('fw').value : '');
    srcQ = Math.round(w * 1000);
    if (isSilver) {
      if (srcQ > 0 && rt > 0) {
        dstQ = roundMoneyByCurrency((srcQ / 1000) * rt);
      }
    } else if (srcQ > 0 && mz > 0) {
      dstQ = roundMoneyByCurrency((srcQ / 1000) * mz / div);
    }
    eqIrr = dstQ;
  }

  return { dir, isSilver, metalU, u, tu, bSrc, bDst, srcQ, dstQ, mz, rt, perGramR, eqIrr };
}

function updateConvertPreview() {
  const c = computeConvertPreviewData();

  if (FORM_STATE.mode === 'cv') {
    if (!c.isSilver) updatePerGramPriceHint();
    if (c.u === 'irr') {
      if (byId('fw')) byId('fw').value = c.dstQ ? String(c.dstQ / 1000) : '';
    } else {
      if (byId('tot')) setMoneyInputRial(byId('tot'), c.dstQ || 0);
    }
  }

  const box = byId('cv_prev');
  if (!box) {
    if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
    return;
  }
  if (!FORM_STATE.pid || !c.bSrc) {
    box.innerHTML = '';
    if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
    return;
  }
  const srcSign = c.bSrc > 0 ? -1 : 1;
  const dstSign = -srcSign;
  const afterSrc = c.bSrc + srcSign * c.srcQ;
  const afterDst = c.bDst + dstSign * c.dstQ;
  const over = c.srcQ > Math.abs(c.bSrc);
  const bIrr = c.u === 'irr' ? c.bSrc : c.bDst;
  const bMetal = c.u === c.metalU ? c.bSrc : c.bDst;
  const afterIrr = c.u === 'irr' ? afterSrc : afterDst;
  const afterMetal = c.u === c.metalU ? afterSrc : afterDst;
  const fmtSigned = (v, unit) => !v ? '۰ (تسویه)' : `${formatUnitAmount(v, unit)} <small>(${formatBalanceDirection(v)})</small>`;
  const eqMetalMg = c.u === 'irr' ? c.dstQ : c.srcQ;
  const metalTitle = c.isSilver ? 'نقره ۹۹۹' : 'طلای ۷۵۰';

  box.innerHTML = `<div class="lbl" style="margin-bottom:4px">پیش‌نمایش تبدیل (پول ⇄ ${metalTitle})</div>` +
    (c.perGramR ? `<div class="b"><span>نرخ هر گرم ${metalTitle}:</span><b class="num">${formatUnitAmount(c.perGramR, 'irr')}</b></div>` : '') +
    (c.dstQ && c.eqIrr ? `<div class="b"><span>مقدار مبادله:</span><b class="num" style="color:var(--cv)">${formatUnitAmount(c.eqIrr, 'irr')} ⇄ ${formatUnitAmount(eqMetalMg, c.metalU)}</b></div>` : '') +
    `<div class="b"><span>مانده پول:</span><span class="num">${fmtSigned(bIrr, 'irr')} ← <b class="${c.u === 'irr' && over ? 'c' : ''}">${c.u === 'irr' && over ? 'بیشتر از مانده!' : ((c.u === 'irr' || c.dstQ) ? fmtSigned(afterIrr, 'irr') : '—')}</b></span></div>` +
    `<div class="b"><span>مانده ${metalTitle}:</span><span class="num">${fmtSigned(bMetal, c.metalU)} ← <b class="${c.u === c.metalU && over ? 'c' : ''}">${c.u === c.metalU && over ? 'بیشتر از مانده!' : ((c.u === c.metalU || c.dstQ) ? fmtSigned(afterMetal, c.metalU) : '—')}</b></span></div>`;
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function recalculateFormTotals(srcField) {
  updateCoinWeightHint();
  if (FORM_STATE.mode === 'cv') {
    updateConvertPreview(srcField);
    return;
  }
  const totEl = byId('tot');
  if (!totEl) {
    if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
    return;
  }
  if (FORM_STATE.u === 'g') {
    const mzEl = byId('mz'), grtEl = byId('grt'), dv = getMizanDivisor();
    let m = mzEl ? (+mzEl.dataset.r || 0) : 0;
    let grt = grtEl ? (+grtEl.dataset.r || 0) : 0;
    if (srcField === 'grt') {
      m = grt > 0 ? roundMoneyByCurrency(grt * dv) : 0;
      if (mzEl) setMoneyInputRial(mzEl, m);
    } else if (srcField === 'mz' || (!grt && m > 0) || !srcField) {
      grt = m > 0 ? roundMoneyByCurrency(m / dv) : 0;
      if (grtEl) setMoneyInputRial(grtEl, grt);
    }
    updatePerGramPriceHint();
    if (isGoldAmountMode()) {
      const tt = +totEl.dataset.r || 0, fwEl = byId('fw'), eqEl = byId('eq');
      if (m && tt) {
        const w = srcField === 'grt' && grt > 0
          ? Math.round(tt / grt * 1000) / 1000
          : Math.round(tt * dv / m * 1000) / 1000;
        fwEl.value = String(w);
        eqEl.textContent = 'وزن معادل: ' + w.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم';
      } else {
        fwEl.value = '';
        eqEl.textContent = '';
      }
      refreshTwoSidedCalculations();
      return;
    }
    const w = parseNumber(byId('fw').value);
    if (srcField === 'grt' && grt > 0 && w) setMoneyInputRial(totEl, roundMoneyByCurrency(w * grt));
    else if (m && w) setMoneyInputRial(totEl, roundMoneyByCurrency(w * m / dv));
    else setMoneyInputRial(totEl, 0);
    refreshTwoSidedCalculations();
    return;
  }
  const r = +byId('rt').dataset.r || 0, q = readFormQuantityData().q;
  if (r && q) setMoneyInputRial(totEl, roundMoneyByCurrency(r * q));
  else setMoneyInputRial(totEl, 0);
  refreshTwoSidedCalculations();
}
