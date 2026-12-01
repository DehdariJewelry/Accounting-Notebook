// ================= محاسبه‌گر فرم تراکنش =================
const isGoldWeightOnlyMode = () => ['buy', 'sell', 'cv', 'open', 'tr'].includes(FORM_STATE.mode);
const isPricedTransactionMode = () => ['buy', 'sell', 'cv'].includes(FORM_STATE.mode);
const isCoinUnit = u => ['cb', 'cn'].includes(getUnitGroup(u || FORM_STATE.u));
const isGoldAmountMode = () => FORM_STATE.gm === 'a' && FORM_STATE.u === 'g' && FORM_STATE.mode !== 'cv' && isPricedTransactionMode();
const isGoldBackedCoinMode = () => !isPricedTransactionMode() && FORM_STATE.goldCoin && isCoinUnit(FORM_STATE.u);

const isPhysicalGoldWeightUnit = u => u === 'g' || u === 'gm' || getUnitGroup(u) === 'cp' || isCoinUnit(u);
const supportsWeightConvert = (u, tu) => u !== 'irr' && tu !== 'irr' && ((u === 'g' && isPhysicalGoldWeightUnit(tu) && tu !== 'g') || (tu === 'g' && isPhysicalGoldWeightUnit(u) && u !== 'g'));
const getEffectiveCvMode = (u, tu) => (u === 'irr' || tu === 'irr') ? 'val' : ((supportsWeightConvert(u, tu) && FORM_STATE.cvMode === 'wt') ? 'wt' : 'val');

function getConvertTargetUnits(u) {
  const hasUnit = k => LEDGER_STATE.units.some(x => x[0] === k);
  const allOrder = ['irr', 'g', 'gm', 'cb1', 'cb2', 'cb3', 'c4', 'cn1', 'cn2', 'cn3', 'cp', 'usd', 'eur', 'aed'];
  return allOrder.filter(k => k !== u && hasUnit(k));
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

function fillConvertTargetFromSourceAmount(srcHuman) {
  const u = FORM_STATE.u, tu = FORM_STATE.tu || 'irr';
  const cvMode = getEffectiveCvMode(u, tu);
  const div = getMizanDivisor();
  if (u === 'irr' && tu !== 'g') {
    const rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
    if (!rt) return showAlert('ابتدا نرخ توافقی واحد مقصد را وارد کنید تا مقدار تبدیل محاسبه شود.');
    const decT = getUnitMeta(tu)[3];
    const maxQ2 = isCoinUnit(tu)
      ? Math.floor(srcHuman / rt)
      : Math.round((srcHuman / rt) * 10 ** decT) / 10 ** decT;
    if (byId('fq2')) { byId('fq2').value = maxQ2 ? String(maxQ2) : ''; formatNumericInput(byId('fq2')); }
    updateConvertPreview('fq2');
    return;
  }
  if (cvMode === 'wt' && u === 'g' && isCoinUnit(tu)) {
    const cw = parseNumber(byId('cv_cw') ? byId('cv_cw').value : String(LEDGER_STATE.cw[tu] || 0));
    const ck = parseNumber(byId('cv_ck') ? byId('cv_ck').value : '900');
    const coin750 = cw * ck / 750;
    if (coin750 <= 0) return showAlert('وزن و عیار سکه مقصد را درست وارد کنید.');
    const maxCoins = Math.floor(srcHuman / coin750 + 1e-9);
    if (byId('fq2')) { byId('fq2').value = maxCoins ? String(maxCoins) : ''; formatNumericInput(byId('fq2')); }
    updateConvertPreview('fq2');
    return;
  }
  if (cvMode === 'val' && !isCoinUnit(u) && isCoinUnit(tu)) {
    const mz = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
    const rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
    const rt2 = byId('rt2') ? (+byId('rt2').dataset.r || 0) : 0;
    const srcIrr = u === 'g' ? (mz ? (srcHuman * mz / div) : 0) : (rt ? (srcHuman * rt) : 0);
    if (!srcIrr || !rt2) {
      return showAlert(u === 'g'
        ? 'ابتدا مظنه طلا و نرخ سکه مقصد را وارد کنید تا حداکثر تعداد سکه محاسبه شود.'
        : 'ابتدا نرخ واحد مبدأ و نرخ سکه مقصد را وارد کنید تا حداکثر تعداد سکه محاسبه شود.');
    }
    const maxCoins = Math.floor(srcIrr / rt2 + 1e-9);
    if (byId('fq2')) { byId('fq2').value = maxCoins ? String(maxCoins) : ''; formatNumericInput(byId('fq2')); }
    updateConvertPreview('fq2');
    return;
  }
}

function fillConvertFullBalance() {
  const b = getConvertSourceBalance(FORM_STATE.u);
  if (!b) return;
  const remEl = byId('cv_rem');
  if (remEl) remEl.value = '0';
  const u = FORM_STATE.u, tu = FORM_STATE.tu || 'irr';
  const dec = getUnitMeta(u)[3];
  const absHuman = Math.abs(b) / 10 ** dec;

  if (u === 'g' && tu === 'irr') {
    if (FORM_STATE.gm === 'a') {
      const m = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
      if (m) setMoneyInputRial(byId('tot'), roundMoneyByCurrency(absHuman * m / getMizanDivisor()));
      if (byId('fw')) byId('fw').value = String(absHuman);
    } else if (byId('fw')) {
      byId('fw').value = String(absHuman);
      formatNumericInput(byId('fw'));
    }
    recalculateFormTotals();
    return;
  }
  if (u === 'irr') {
    if (tu === 'g') {
      if (byId('fq')) setMoneyInputRial(byId('fq'), Math.abs(b));
      recalculateFormTotals('fq');
    } else {
      fillConvertTargetFromSourceAmount(Math.abs(b));
    }
    return;
  }
  if (tu !== 'irr' && isCoinUnit(tu) && !isCoinUnit(u)) {
    fillConvertTargetFromSourceAmount(absHuman);
    return;
  }
  const el = byId(u === 'g' ? 'fw' : 'fq');
  if (el) {
    el.value = String(absHuman);
    formatNumericInput(el);
  }
  if (tu === 'irr') recalculateFormTotals();
  else updateConvertPreview(u === 'g' ? 'fw' : 'fq');
}

function applyConvertDesiredRemaining() {
  const b = getConvertSourceBalance(FORM_STATE.u);
  if (!b || !byId('cv_rem')) return;
  const wantRem = Math.max(0, parseNumber(byId('cv_rem').value));
  const u = FORM_STATE.u, tu = FORM_STATE.tu || 'irr';
  const dec = getUnitMeta(u)[3];
  const absB = Math.abs(b);
  if (u === 'irr') {
    const remIrr = Math.round(wantRem * getCurrencyFactor());
    const convIrr = Math.max(0, absB - remIrr);
    if (tu === 'g') {
      if (byId('fq')) setMoneyInputRial(byId('fq'), convIrr);
      recalculateFormTotals('fq');
    } else {
      const rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
      if (!rt) return;
      const decT = getUnitMeta(tu)[3];
      const q2 = isCoinUnit(tu) ? Math.floor(convIrr / rt) : Math.round((convIrr / rt) * 10 ** decT) / 10 ** decT;
      if (byId('fq2')) { byId('fq2').value = q2 ? String(q2) : ''; formatNumericInput(byId('fq2')); }
      updateConvertPreview('fq2');
    }
    return;
  }
  const absHuman = absB / 10 ** dec;
  const convHuman = Math.max(0, Math.round((absHuman - wantRem) * 10 ** dec) / 10 ** dec);
  if (tu !== 'irr' && isCoinUnit(tu) && !isCoinUnit(u)) {
    const cvMode = getEffectiveCvMode(u, tu);
    const div = getMizanDivisor();
    if (cvMode === 'wt' && u === 'g') {
      const cw = parseNumber(byId('cv_cw') ? byId('cv_cw').value : String(LEDGER_STATE.cw[tu] || 0));
      const ck = parseNumber(byId('cv_ck') ? byId('cv_ck').value : '900');
      const coin750 = cw * ck / 750;
      if (coin750 > 0 && byId('fq2')) {
        const q2 = Math.floor(convHuman / coin750 + 1e-9);
        byId('fq2').value = q2 ? String(q2) : '';
        formatNumericInput(byId('fq2'));
        updateConvertPreview('fq2');
      }
      return;
    }
    const mz = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
    const rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
    const rt2 = byId('rt2') ? (+byId('rt2').dataset.r || 0) : 0;
    const convIrr = u === 'g' ? (mz ? convHuman * mz / div : 0) : (rt ? convHuman * rt : 0);
    if (convIrr >= 0 && rt2 > 0 && byId('fq2')) {
      const q2 = Math.floor(convIrr / rt2 + 1e-9);
      byId('fq2').value = q2 ? String(q2) : '';
      formatNumericInput(byId('fq2'));
      updateConvertPreview('fq2');
    }
    return;
  }
  const el = byId(u === 'g' ? 'fw' : 'fq');
  if (el) {
    el.value = convHuman ? String(convHuman) : '';
    formatNumericInput(el);
  }
  if (tu === 'irr') recalculateFormTotals();
  else updateConvertPreview(u === 'g' ? 'fw' : 'fq');
}

function computeConvertPreviewData() {
  const u = FORM_STATE.u, tu = FORM_STATE.tu || 'irr';
  const bSrc = getConvertSourceBalance(u), bDst = getConvertSourceBalance(tu);
  const cvMode = getEffectiveCvMode(u, tu);
  const div = getMizanDivisor();
  let srcQ = 0, dstQ = 0, mz = 0, rt = 0, tr = 0, eqIrr = 0, cw = 0, ck = 0, eq = 0, wt = 0, coinExactErr = 0, exactDst = 0;
  const decS = getUnitMeta(u)[3], decT = getUnitMeta(tu)[3];

  if (u !== 'irr' && tu === 'irr') {
    const q = readFormQuantityData();
    srcQ = q.v || 0;
    wt = q.wt || 0;
    mz = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
    rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
    dstQ = byId('tot') ? Math.round(+byId('tot').dataset.r || 0) : 0;
    eqIrr = dstQ;
    if (u === 'g' && srcQ) rt = Math.round(dstQ / (srcQ / 1000));
    else if (srcQ) rt = Math.round(dstQ / (srcQ / 10 ** decS));
  } else if (u === 'irr' && tu !== 'irr') {
    if (tu === 'g') {
      srcQ = Math.round((byId('fq') && +byId('fq').dataset.r) || 0);
      mz = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
      const w = (srcQ && mz) ? Math.round((srcQ * div / mz) * 1000) / 1000 : parseNumber(byId('fw') ? byId('fw').value : '');
      dstQ = Math.round(w * 1000);
      eqIrr = srcQ;
      if (srcQ && dstQ) rt = Math.round(srcQ / (dstQ / 1000));
    } else {
      const q2 = parseNumber(byId('fq2') ? byId('fq2').value : '');
      const q2v = isCoinUnit(tu) ? Math.round(q2) : q2;
      dstQ = Math.round(q2v * 10 ** decT);
      rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
      srcQ = (q2v && rt) ? roundMoneyByCurrency(q2v * rt) : (byId('tot') ? Math.round(+byId('tot').dataset.r || 0) : 0);
      eqIrr = srcQ;
      if (isCoinUnit(tu) && q2v) wt = Math.round(q2v * (LEDGER_STATE.cw[tu] || 0) * 10000) / 10000;
    }
  } else if (cvMode === 'wt') {
    if (u !== 'g' && tu === 'g') {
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
    } else if (u === 'g') {
      const w = parseNumber(byId('fw') ? byId('fw').value : '');
      srcQ = Math.round(w * 1000);
      ck = parseNumber(byId('cv_ck') ? byId('cv_ck').value : '750');
      const dstW = ck > 0 ? Math.round((w * 750 / ck) * 1000) / 1000 : 0;
      dstQ = Math.round(dstW * 1000);
      eq = Math.round(w * 1000) / 1000;
      wt = dstW;
    }
  } else {
    // تبدیل بر اساس ارزش لحظه‌ای / مظنه طلا
    mz = byId('mz') ? (+byId('mz').dataset.r || 0) : 0;
    rt = byId('rt') ? (+byId('rt').dataset.r || 0) : 0;
    tr = byId('rt2') ? (+byId('rt2').dataset.r || 0) : 0;

    if (!isCoinUnit(u) && isCoinUnit(tu)) {
      // مقصد سکه (عدد صحیح) و مبدأ قابل اعشار (آبشده، متفرقه، پارسیان، ارز)
      const q2 = Math.round(parseNumber(byId('fq2') ? byId('fq2').value : ''));
      dstQ = q2;
      if (q2 > 0) wt = Math.round(q2 * (LEDGER_STATE.cw[tu] || 0) * 10000) / 10000;
      if (q2 > 0 && tr > 0) {
        eqIrr = roundMoneyByCurrency(q2 * tr);
        if (u === 'g') {
          if (mz > 0) {
            const w = Math.round((eqIrr * div / mz) * 1000) / 1000;
            srcQ = Math.round(w * 1000);
          }
        } else if (rt > 0) {
          const srcHuman = Math.round((eqIrr / rt) * 10 ** decS) / 10 ** decS;
          srcQ = Math.round(srcHuman * 10 ** decS);
        }
      }
    } else {
      // مبدأ ورودی است (از وزن/تعداد مبدأ به مقدار مقصد)
      const srcHuman = u === 'g'
        ? parseNumber(byId('fw') ? byId('fw').value : '')
        : (isCoinUnit(u) ? Math.round(parseNumber(byId('fq') ? byId('fq').value : '')) : parseNumber(byId('fq') ? byId('fq').value : ''));
      srcQ = Math.round(srcHuman * 10 ** decS);
      if (isCoinUnit(u) && srcHuman > 0) wt = Math.round(srcHuman * (LEDGER_STATE.cw[u] || 0) * 10000) / 10000;

      if (srcHuman > 0) {
        if (u === 'g') eqIrr = mz > 0 ? roundMoneyByCurrency(srcHuman * mz / div) : 0;
        else eqIrr = rt > 0 ? roundMoneyByCurrency(srcHuman * rt) : 0;
      }

      if (eqIrr > 0) {
        if (tu === 'g') {
          if (mz > 0) {
            const w2 = Math.round((eqIrr * div / mz) * 1000) / 1000;
            dstQ = Math.round(w2 * 1000);
          }
        } else if (tr > 0) {
          if (isCoinUnit(tu)) {
            exactDst = eqIrr / tr;
            if (Math.abs(exactDst - Math.round(exactDst)) <= 1e-4) {
              dstQ = Math.round(exactDst);
            } else {
              coinExactErr = 1;
              dstQ = 0;
            }
          } else {
            const dstHuman = Math.round((eqIrr / tr) * 10 ** decT) / 10 ** decT;
            dstQ = Math.round(dstHuman * 10 ** decT);
          }
        }
      }
    }
  }

  return { u, tu, cvMode, bSrc, bDst, srcQ, dstQ, mz, rt, tr, eqIrr, cw, ck, eq, wt, coinExactErr, exactDst };
}

function updateConvertPreview() {
  const u = FORM_STATE.u, tu = FORM_STATE.tu || 'irr';
  const cvMode = getEffectiveCvMode(u, tu);
  const c = computeConvertPreviewData();

  if (FORM_STATE.mode === 'cv') {
    updatePerGramPriceHint();
    updateCoinWeightHint();
    if (u === 'irr' && tu === 'g') {
      if (byId('fw')) byId('fw').value = c.dstQ ? String(c.dstQ / 1000) : '';
    } else if (u === 'irr' && tu !== 'irr') {
      const totEl = byId('tot');
      if (totEl) setMoneyInputRial(totEl, c.srcQ || 0);
      const hint = byId('cv_hint');
      if (hint) {
        const b = Math.abs(c.bSrc);
        if (b && c.rt) {
          const maxAmt = isCoinUnit(tu) ? Math.floor(b / c.rt) : Math.round((b / c.rt) * 10 ** getUnitMeta(tu)[3]) / 10 ** getUnitMeta(tu)[3];
          hint.textContent = 'حداکثر قابل تبدیل با این نرخ: ' + (isCoinUnit(tu) ? maxAmt.toLocaleString('fa-IR') + ' عدد' : formatUnitAmount(Math.round(maxAmt * 10 ** getUnitMeta(tu)[3]), tu));
        } else hint.textContent = '';
      }
    } else if (cvMode === 'wt') {
      if (u !== 'g' && tu === 'g' && byId('fw')) byId('fw').value = c.eq ? String(c.eq) : '';
      else if (u === 'g' && isCoinUnit(tu) && byId('fw')) byId('fw').value = c.eq ? String(c.eq) : '';
      else if (u === 'g' && !isCoinUnit(tu) && byId('fq2')) byId('fq2').value = c.dstQ ? String(c.dstQ / 10 ** getUnitMeta(tu)[3]) : '';
    } else if (u !== 'irr' && tu !== 'irr') {
      if (byId('tot')) setMoneyInputRial(byId('tot'), c.eqIrr || 0);
      if (!isCoinUnit(u) && isCoinUnit(tu)) {
        const srcEl = byId(u === 'g' ? 'fw' : 'fq');
        if (srcEl) {
          srcEl.value = c.srcQ ? String(c.srcQ / 10 ** getUnitMeta(u)[3]) : '';
          if (c.srcQ) formatNumericInput(srcEl);
        }
        const hint = byId('cv_hint');
        if (hint) {
          const b = Math.abs(c.bSrc);
          const srcBalIrr = u === 'g' ? (c.mz ? (b / 1000) * c.mz / getMizanDivisor() : 0) : (c.rt ? (b / 10 ** getUnitMeta(u)[3]) * c.rt : 0);
          if (b && srcBalIrr && c.tr) {
            const maxCoins = Math.floor(srcBalIrr / c.tr + 1e-9);
            hint.textContent = 'حداکثر سکه قابل تبدیل از مانده فعلی: ' + maxCoins.toLocaleString('fa-IR') + ' عدد';
          } else hint.textContent = '';
        }
      } else {
        if (tu === 'g' && byId('fw')) {
          byId('fw').value = c.dstQ ? String(c.dstQ / 1000) : '';
        } else if (tu !== 'g' && byId('fq2')) {
          byId('fq2').value = c.dstQ ? String(c.dstQ / 10 ** getUnitMeta(tu)[3]) : '';
          if (c.dstQ) formatNumericInput(byId('fq2'));
        }
        const hint = byId('cv_hint');
        if (hint) {
          if (c.coinExactErr && c.exactDst > 0) {
            hint.innerHTML = `<span class="c">تعداد سکه مقصد عدد صحیح نمی‌شود (${formatNum(Math.round(c.exactDst * 100) / 100)} عدد)؛ نرخ یا تعداد را تنظیم کنید یا ابتدا به «آبشده» / «ریال» تبدیل کنید.</span>`;
          } else {
            hint.textContent = '';
          }
        }
      }
    }
  }

  const box = byId('cv_prev');
  if (!box) return;
  if (!FORM_STATE.pid || !c.bSrc) { box.innerHTML = ''; return; }
  const srcSign = c.bSrc > 0 ? -1 : 1;
  const afterSrc = c.bSrc + srcSign * c.srcQ;
  const afterDst = c.bDst - srcSign * c.dstQ;
  const over = c.srcQ > Math.abs(c.bSrc);
  const fmtSigned = (v, unit) => !v ? '۰ (تسویه)' : `${formatUnitAmount(v, unit)} <small>(${formatBalanceDirection(v)})</small>`;
  const valSummaryRow = c.eqIrr
    ? `<div class="b"><span>ارزش معادل مبادله:</span><b class="num" style="color:var(--ac)">${formatUnitAmount(c.eqIrr, 'irr')}</b></div>`
    : '';
  box.innerHTML = `<div class="lbl" style="margin-bottom:4px">پیش‌نمایش مانده پس از تبدیل</div>` +
    valSummaryRow +
    `<div class="b"><span>${escapeHtml(getUnitMeta(u)[1])}:</span><span class="num">${fmtSigned(c.bSrc, u)} ← <b class="${over ? 'c' : ''}">${over ? 'بیشتر از مانده!' : fmtSigned(afterSrc, u)}</b></span></div>` +
    `<div class="b"><span>${escapeHtml(getUnitMeta(tu)[1])}:</span><span class="num">${fmtSigned(c.bDst, tu)} ← <b>${c.dstQ ? fmtSigned(afterDst, tu) : '—'}</b></span></div>`;
}

function recalculateFormTotals(srcField) {
  updateCoinWeightHint();
  if (FORM_STATE.mode === 'cv') {
    updateConvertPreview(srcField);
    return;
  }
  const totEl = byId('tot');
  if (!totEl) return;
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
      refreshTwoSidedCalculations();
      return;
    }
    const w = parseNumber(byId('fw').value);
    if (m && w) setMoneyInputRial(totEl, roundMoneyByCurrency(w * m / getMizanDivisor()));
    else setMoneyInputRial(totEl, 0);
    refreshTwoSidedCalculations();
    return;
  }
  const r = +byId('rt').dataset.r || 0, q = readFormQuantityData().q;
  if (r && q) setMoneyInputRial(totEl, roundMoneyByCurrency(r * q));
  else setMoneyInputRial(totEl, 0);
  refreshTwoSidedCalculations();
}
