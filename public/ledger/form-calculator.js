// ================= محاسبه‌گر فرم تراکنش =================
const isGoldWeightOnlyMode = () => ['buy', 'sell', 'cv', 'open', 'tr'].includes(FORM_STATE.mode);
const isPricedTransactionMode = () => ['buy', 'sell', 'cv'].includes(FORM_STATE.mode);
const isCoinUnit = u => ['cb', 'cn'].includes(getUnitGroup(u || FORM_STATE.u));
const isGoldAmountMode = () => FORM_STATE.gm === 'a' && FORM_STATE.u === 'g' && FORM_STATE.mode !== 'cv' && isPricedTransactionMode();
const isGoldBackedCoinMode = () => !isPricedTransactionMode() && FORM_STATE.goldCoin && isCoinUnit(FORM_STATE.u);

function getConvertTargetUnits(u) {
  const hasUnit = k => LEDGER_STATE.units.some(x => x[0] === k);
  if (u === 'irr') return ['g', 'gm', 'cn1', 'cn2', 'cn3', 'cb1', 'cb2', 'cb3', 'c4', 'cp', 'usd', 'eur', 'aed'].filter(hasUnit);
  if (u === 'g') return ['irr', 'cn1', 'cn2', 'cn3', 'cb1', 'cb2', 'cb3', 'c4'].filter(hasUnit);
  if (['cn', 'cb', 'cp'].includes(getUnitGroup(u)) || u === 'gm') return ['irr', 'g'];
  return ['irr'];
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
  const q = parseNumber(byId('fq') ? byId('fq').value : '');
  return { q, v: Math.round(q * 10 ** getUnitMeta(u)[3]) };
}

function getCoinGroupCodes(g) {
  return LEDGER_STATE.units.filter(a => getUnitGroup(a[0]) === g).map(a => a[0]);
}

function readGoldCoinData() {
  const g = getUnitGroup(FORM_STATE.u), codes = getCoinGroupCodes(g);
  const k = parseNumber(byId('gc_k') ? byId('gc_k').value : '900');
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
  if (!gc.w || !gc.k) {
    box.innerHTML = '<small>تعداد سکه (تمام، نیم یا ربع) و عیار را وارد کنید تا وزن معادل ۷۵۰ محاسبه شود.</small>';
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
  box.innerHTML = `<div>وزن ترازوی کل سکه‌ها: <b class="num">${formatNum(gc.w)} گرم</b></div>` +
    `<div style="margin-top:3px">وزن معادل ۷۵۰ (ثبت در حساب طلا): <b class="num" style="color:var(--ac)">${gc.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></div>` +
    `<small>${dirTxt}</small>`;
}

function updateMeltedEquiv750() {
  const w = parseNumber(byId('fw').value);
  const k = parseNumber(byId('fk').value);
  const e = Math.round(w * k / 750 * 1000) / 1000;
  byId('eq').textContent = w && k
    ? 'وزن معادل ۷۵۰: ' + e.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم'
    : '';
}

function updateCoinWeightHint() {
  const e = byId('cw');
  if (!e) return;
  const c = Math.round(parseNumber(byId('fq').value)), w = LEDGER_STATE.cw[FORM_STATE.u] || 0;
  e.textContent = c
    ? 'وزن کل: ' + (Math.round(c * w * 10000) / 10000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم  (' + c.toLocaleString('fa-IR') + ' × ' + w.toLocaleString('fa-IR') + ' گرم)'
    : '';
}

function updatePerGramPriceHint() {
  const e = byId('pg');
  if (!e) return;
  const m = +byId('mz').dataset.r || 0;
  e.textContent = m ? 'ارزش هر گرم طلا: ' + formatUnitAmount(Math.round(m / getMizanDivisor()), 'irr') : '';
}

function getConvertSourceBalance(u) {
  if (!FORM_STATE.pid) return 0;
  return FORM_STATE.edit ? getBalanceExcludingTx(FORM_STATE.pid, u, FORM_STATE.edit.ids) : (getPersonBalance(FORM_STATE.pid)[u] || 0);
}

function fillConvertFullBalance() {
  const b = getConvertSourceBalance(FORM_STATE.u);
  if (!b) return;
  const remEl = byId('cv_rem');
  if (remEl) remEl.value = '0';
  const dec = getUnitMeta(FORM_STATE.u)[3];
  const absHuman = Math.abs(b) / 10 ** dec;
  if (FORM_STATE.u === 'g' && FORM_STATE.tu === 'irr') {
    if (FORM_STATE.gm === 'a') {
      const m = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
      if (m) setMoneyInputRial(byId('tot'), Math.round(absHuman * m / getMizanDivisor()));
      if (byId('fw')) byId('fw').value = String(absHuman);
    } else if (byId('fw')) {
      byId('fw').value = String(absHuman);
      formatNumericInput(byId('fw'));
    }
    recalculateFormTotals();
  } else if (FORM_STATE.u === 'irr') {
    if (FORM_STATE.tu === 'g') {
      if (byId('fq')) setMoneyInputRial(byId('fq'), Math.abs(b));
      recalculateFormTotals('fq');
    } else {
      const rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
      if (!rt) return showAlert('ابتدا نرخ توافقی را وارد کنید تا مقدار تبدیل با کل مانده محاسبه شود.');
      const decT = getUnitMeta(FORM_STATE.tu)[3];
      const maxQ2 = isCoinUnit(FORM_STATE.tu) ? Math.floor(Math.abs(b) / rt) : Math.round((Math.abs(b) / rt) * 10 ** decT) / 10 ** decT;
      if (byId('fq2')) { byId('fq2').value = maxQ2 ? String(maxQ2) : ''; formatNumericInput(byId('fq2')); }
      updateConvertPreview('fq2');
    }
  } else {
    if (byId('fq')) {
      byId('fq').value = String(absHuman);
      formatNumericInput(byId('fq'));
    }
    if (FORM_STATE.tu === 'irr') recalculateFormTotals();
    else updateConvertPreview('fq');
  }
}

function applyConvertDesiredRemaining() {
  const b = getConvertSourceBalance(FORM_STATE.u);
  if (!b || !byId('cv_rem')) return;
  const wantRem = Math.max(0, parseNumber(byId('cv_rem').value));
  const dec = getUnitMeta(FORM_STATE.u)[3];
  const absB = Math.abs(b);
  if (FORM_STATE.u === 'irr') {
    const remIrr = Math.round(wantRem * (LEDGER_STATE.cur === 'irt' ? 10 : 1));
    const convIrr = Math.max(0, absB - remIrr);
    if (FORM_STATE.tu === 'g') {
      if (byId('fq')) setMoneyInputRial(byId('fq'), convIrr);
      recalculateFormTotals('fq');
    } else {
      const rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
      if (!rt) return;
      const decT = getUnitMeta(FORM_STATE.tu)[3];
      const q2 = isCoinUnit(FORM_STATE.tu) ? Math.floor(convIrr / rt) : Math.round((convIrr / rt) * 10 ** decT) / 10 ** decT;
      if (byId('fq2')) { byId('fq2').value = q2 ? String(q2) : ''; formatNumericInput(byId('fq2')); }
      updateConvertPreview('fq2');
    }
    return;
  }
  const absHuman = absB / 10 ** dec;
  const convHuman = Math.max(0, Math.round((absHuman - wantRem) * 10 ** dec) / 10 ** dec);
  const el = byId(FORM_STATE.u === 'g' ? 'fw' : 'fq');
  if (el) {
    el.value = convHuman ? String(convHuman) : '';
    formatNumericInput(el);
  }
  if (FORM_STATE.tu === 'irr') recalculateFormTotals();
  else updateConvertPreview('fq');
}

function computeConvertPreviewData() {
  const u = FORM_STATE.u, tu = FORM_STATE.tu || 'irr';
  const bSrc = getConvertSourceBalance(u), bDst = getConvertSourceBalance(tu);
  let srcQ = 0, dstQ = 0, mz = 0, rt = 0, cw = 0, ck = 0, eq = 0, wt = 0;
  const decS = getUnitMeta(u)[3], decT = getUnitMeta(tu)[3];

  if (u !== 'irr' && tu === 'irr') {
    const q = readFormQuantityData();
    srcQ = q.v || 0;
    wt = q.wt || 0;
    mz = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
    rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
    dstQ = byId('tot') ? Math.round(+byId('tot').dataset.r || 0) : 0;
    if (u === 'g' && srcQ) rt = Math.round(dstQ / (srcQ / 1000));
    else if (srcQ) rt = Math.round(dstQ / (srcQ / 10 ** decS));
  } else if (u === 'irr' && tu !== 'irr') {
    if (tu === 'g') {
      srcQ = Math.round((byId('fq') && +byId('fq').dataset.r) || 0);
      mz = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
      const w = parseNumber(byId('fw') ? byId('fw').value : '');
      dstQ = Math.round(w * 1000);
      if (srcQ && dstQ) rt = Math.round(srcQ / (dstQ / 1000));
    } else {
      const q2 = parseNumber(byId('fq2') ? byId('fq2').value : '');
      const q2v = isCoinUnit(tu) ? Math.round(q2) : q2;
      dstQ = Math.round(q2v * 10 ** decT);
      rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
      srcQ = byId('tot') ? Math.round(+byId('tot').dataset.r || 0) : 0;
      if (isCoinUnit(tu) && q2v) wt = Math.round(q2v * (LEDGER_STATE.cw[tu] || 0) * 10000) / 10000;
    }
  } else if (u !== 'irr' && tu === 'g') {
    const q = parseNumber(byId('fq') ? byId('fq').value : '');
    const qv = isCoinUnit(u) ? Math.round(q) : q;
    srcQ = Math.round(qv * 10 ** decS);
    cw = isCoinUnit(u) ? parseNumber(byId('cv_cw') ? byId('cv_cw').value : String(LEDGER_STATE.cw[u] || 0)) : 1;
    ck = parseNumber(byId('cv_ck') ? byId('cv_ck').value : ((getUnitGroup(u) === 'cp' || u === 'gm') ? '750' : '900'));
    const rawW = qv * cw;
    eq = ck > 0 ? Math.round(rawW * ck / 750 * 1000) / 1000 : 0;
    dstQ = Math.round(eq * 1000);
    wt = Math.round(rawW * 10000) / 10000;
  } else if (u === 'g' && isCoinUnit(tu)) {
    const q2 = Math.round(parseNumber(byId('fq2') ? byId('fq2').value : ''));
    dstQ = q2;
    cw = parseNumber(byId('cv_cw') ? byId('cv_cw').value : String(LEDGER_STATE.cw[tu] || 0));
    ck = parseNumber(byId('cv_ck') ? byId('cv_ck').value : '900');
    const rawW = q2 * cw;
    eq = ck > 0 ? Math.round(rawW * ck / 750 * 1000) / 1000 : 0;
    srcQ = Math.round(eq * 1000);
    wt = Math.round(rawW * 10000) / 10000;
  }

  return { u, tu, bSrc, bDst, srcQ, dstQ, mz, rt, cw, ck, eq, wt };
}

function updateConvertPreview() {
  const u = FORM_STATE.u, tu = FORM_STATE.tu || 'irr';
  if (FORM_STATE.mode === 'cv' && u !== 'irr' && tu === 'g') {
    const c = computeConvertPreviewData();
    if (byId('fw')) byId('fw').value = c.eq ? String(c.eq) : '';
  } else if (FORM_STATE.mode === 'cv' && u === 'g' && isCoinUnit(tu)) {
    const c = computeConvertPreviewData();
    if (byId('fw')) byId('fw').value = c.eq ? String(c.eq) : '';
  } else if (FORM_STATE.mode === 'cv' && u === 'irr' && tu !== 'irr' && tu !== 'g') {
    updatePerGramPriceHint();
    const q2El = byId('fq2'), rtEl = byId('rt'), totEl = byId('tot');
    if (q2El && rtEl && totEl) {
      const q2 = isCoinUnit(tu) ? Math.round(parseNumber(q2El.value)) : parseNumber(q2El.value);
      const r = +rtEl.dataset.r || 0;
      if (q2 && r) setMoneyInputRial(totEl, Math.round(q2 * r));
      else setMoneyInputRial(totEl, 0);
      const hint = byId('cv_hint');
      if (hint) {
        const b = Math.abs(getConvertSourceBalance('irr'));
        if (b && r) {
          const maxAmt = isCoinUnit(tu) ? Math.floor(b / r) : Math.round((b / r) * 10 ** getUnitMeta(tu)[3]) / 10 ** getUnitMeta(tu)[3];
          hint.textContent = 'حداکثر قابل تبدیل با این نرخ: ' + (isCoinUnit(tu) ? maxAmt.toLocaleString('fa-IR') + ' عدد' : formatUnitAmount(Math.round(maxAmt * 10 ** getUnitMeta(tu)[3]), tu));
        } else hint.textContent = '';
      }
    }
  }
  const box = byId('cv_prev');
  if (!box) return;
  const c = computeConvertPreviewData();
  if (!FORM_STATE.pid || !c.bSrc) { box.innerHTML = ''; return; }
  const srcSign = c.bSrc > 0 ? -1 : 1;
  const afterSrc = c.bSrc + srcSign * c.srcQ;
  const afterDst = c.bDst - srcSign * c.dstQ;
  const over = c.srcQ > Math.abs(c.bSrc);
  const fmtSigned = (v, unit) => !v ? '۰ (تسویه)' : `${formatUnitAmount(v, unit)} <small>(${formatBalanceDirection(v)})</small>`;
  box.innerHTML = `<div class="lbl" style="margin-bottom:4px">پیش‌نمایش مانده پس از تبدیل</div>` +
    `<div class="b"><span>${escapeHtml(getUnitMeta(u)[1])}:</span><span class="num">${fmtSigned(c.bSrc, u)} ← <b class="${over ? 'c' : ''}">${over ? 'بیشتر از مانده!' : fmtSigned(afterSrc, u)}</b></span></div>` +
    `<div class="b"><span>${escapeHtml(getUnitMeta(tu)[1])}:</span><span class="num">${fmtSigned(c.bDst, tu)} ← <b>${c.dstQ ? fmtSigned(afterDst, tu) : '—'}</b></span></div>`;
}

function recalculateFormTotals(srcField) {
  updateCoinWeightHint();
  if (FORM_STATE.mode === 'cv' && FORM_STATE.u === 'irr' && FORM_STATE.tu === 'g') {
    updatePerGramPriceHint();
    const fqEl = byId('fq'), mzEl = byId('mz'), fwEl = byId('fw');
    if (fqEl && mzEl && fwEl) {
      const m = +mzEl.dataset.r || 0;
      const irr = +fqEl.dataset.r || 0;
      if (m && irr) {
        const w = Math.round(irr * getMizanDivisor() / m * 1000) / 1000;
        fwEl.value = String(w);
      } else {
        fwEl.value = '';
      }
    }
    updateConvertPreview();
    return;
  }
  if (FORM_STATE.mode === 'cv' && FORM_STATE.u !== 'irr' && FORM_STATE.tu !== 'irr') {
    updateConvertPreview(srcField);
    return;
  }
  if (FORM_STATE.mode === 'cv' && FORM_STATE.u === 'irr') {
    updateConvertPreview(srcField);
    return;
  }
  const totEl = byId('tot');
  if (!totEl) { if (FORM_STATE.mode === 'cv') updateConvertPreview(); return; }
  if (FORM_STATE.u === 'g') {
    updatePerGramPriceHint();
    const m = +byId('mz').dataset.r || 0;
    if (isGoldAmountMode()) {
      const tt = +totEl.dataset.r || 0, fwEl = byId('fw'), eqEl = byId('eq');
      if (m && tt) {
        const w = Math.round(tt * getMizanDivisor() / m * 1000) / 1000;
        fwEl.value = String(w);
        eqEl.textContent = 'وزن معادل: ' + w.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم';
      } else {
        fwEl.value = '';
        eqEl.textContent = '';
      }
      if (FORM_STATE.mode === 'cv') updateConvertPreview();
      refreshTwoSidedCalculations();
      return;
    }
    const w = parseNumber(byId('fw').value);
    if (m && w) setMoneyInputRial(totEl, Math.round(w * m / getMizanDivisor()));
    else setMoneyInputRial(totEl, 0);
    if (FORM_STATE.mode === 'cv') updateConvertPreview();
    refreshTwoSidedCalculations();
    return;
  }
  const r = +byId('rt').dataset.r || 0, q = readFormQuantityData().q;
  if (r && q) setMoneyInputRial(totEl, Math.round(r * q));
  else setMoneyInputRial(totEl, 0);
  if (FORM_STATE.mode === 'cv') updateConvertPreview();
  refreshTwoSidedCalculations();
}
