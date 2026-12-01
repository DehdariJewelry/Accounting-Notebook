// ================= شرح تراکنش، ویرایش و ابطال =================
const formatTxDescription = t => {
  const d = t.d || {}, parts = [];
  if (t.x) parts.push(t.x);
  if (d.lg && d.fromU) parts.push((TX_LABELS[t.k] || '') + ' · تبدیل از ' + (d.fq ? formatUnitAmount(d.fq, d.fromU) : getUnitMeta(d.fromU)[1]) + (d.eqIrr ? ' · معادل ' + formatUnitAmount(d.eqIrr, 'irr') : ''));
  else if (d.lg) parts.push((TX_LABELS[t.k] || '') + ' · تعهد کالا');
  if (d.cg && Array.isArray(d.cg.items)) {
    const ls = d.cg.items.map(it => it.c.toLocaleString('fa-IR') + ' ' + it.n).join(' + ');
    parts.push(`طلایی کردن سکه${d.cg.grp === 'cn' ? ' غیربانکی' : ' بانکی'}: ${ls} · وزن کل ${d.cg.w.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() })} گرم · عیار ${formatNum(d.cg.k)} · معادل ۷۵۰: ${d.cg.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم`);
  }
  if (d.it) {
    const itemDesc = d.it === 'g'
      ? (d.q / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() }) + ' گرم طلا'
      : d.c
        ? (d.c.toLocaleString('fa-IR') + ' عدد ' + getUnitMeta(d.it)[1] + ' · وزن ' + d.wt.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم')
        : formatUnitAmount(d.q, d.it);
    parts.push(d.fromU === 'irr' ? ('تبدیل مانده پولی به ' + itemDesc) : ((TX_LABELS[t.k] || '') + ' ' + itemDesc));
  } else if (t.k === 'cv' && d.tu && !(d.lg)) {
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
    parts.push((t.k === 'buy' ? 'معامله دوطرفه (فروش هم‌زمان به ' : 'معامله دوطرفه (تأمین هم‌زمان از ') + getPersonName(d.linkP) + ')' + (d.pf > 0 ? ' · سود ' + formatUnitAmount(d.pf, 'irr') : ''));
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
      main = legs.find(t => (t.u === 'irr' && t.d && t.d.it) || (t.k === 'cv' && !(t.d && t.d.lg) && t.d && t.d.tu)) || x;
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
    if (md.fromU === 'irr') { u0 = 'irr'; tu0 = md.tu || md.it; }
    else if (md.tu) { u0 = main.u === 'irr' ? (md.it || 'g') : main.u; tu0 = md.tu; }
    else { u0 = md.it || main.u; tu0 = 'irr'; }
  } else if (md.cg && md.cg.items && md.cg.items.length) {
    u0 = md.cg.items[0].u;
  }

  let pfMode0 = 'pct', pfVal0 = '', pfAmtR0 = 0, duoTotR0 = 0;
  if (isFullDuo && otherMain) {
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
    cvMode: md.cvMode || ((md.ck || md.cw) && !md.eqIrr && !md.r && !md.tr && !md.m ? 'wt' : 'val'),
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
    const tu = FORM_STATE.tu || 'irr';
    if (u === 'irr') {
      setMoney('fq', Math.abs(x.v));
      if (tu === 'g') {
        setMoney('mz', d.m || 0);
        recalculateFormTotals('fq');
      } else {
        setVal('fq2', String((d.q || 0) / 10 ** (isCoinUnit(tu) ? 0 : getUnitMeta(tu)[3])));
        formatNumericInput(byId('fq2'));
        setMoney('rt', d.r || 0);
        updateConvertPreview('fq2');
        if (byId('tot') && !+byId('tot').dataset.r) setMoney('tot', Math.abs(x.v));
      }
    } else if (tu === 'irr') {
      const qv = d.q != null ? d.q : Math.abs(x.v);
      if (u === 'g') {
        setMoney('mz', d.m || 0);
        setVal('fw', String(qv / 1000));
        formatNumericInput(byId('fw'));
        recalculateFormTotals();
        if (byId('tot') && !+byId('tot').dataset.r) setMoney('tot', Math.abs(x.v));
      } else {
        setVal('fq', String(qv / 10 ** (isCoinUnit(u) ? 0 : dec)));
        formatNumericInput(byId('fq'));
        setMoney('rt', d.r || 0);
        recalculateFormTotals();
        if (byId('tot') && !+byId('tot').dataset.r) setMoney('tot', Math.abs(x.v));
      }
      updateConvertPreview();
    } else if (FORM_STATE.cvMode === 'wt') {
      if (u !== 'g' && tu === 'g') {
        setVal('fq', String(Math.abs(x.v) / 10 ** (isCoinUnit(u) ? 0 : dec)));
        formatNumericInput(byId('fq'));
        if (d.cw) setVal('cv_cw', String(d.cw));
        if (d.ck) setVal('cv_ck', String(d.ck));
        updateConvertPreview('fq');
      } else if (u === 'g' && isCoinUnit(tu)) {
        setVal('fq2', String(d.tq || 0));
        formatNumericInput(byId('fq2'));
        if (d.cw) setVal('cv_cw', String(d.cw));
        if (d.ck) setVal('cv_ck', String(d.ck));
        updateConvertPreview();
      } else if (u === 'g') {
        setVal('fw', String(Math.abs(x.v) / 1000));
        formatNumericInput(byId('fw'));
        if (d.ck) setVal('cv_ck', String(d.ck));
        updateConvertPreview('fw');
      }
    } else {
      if (u === 'g') setMoney('mz', d.m || 0);
      else setMoney('rt', d.r || 0);
      if (tu === 'g') setMoney('mz', d.m || 0);
      else setMoney('rt2', d.tr || 0);
      if (!isCoinUnit(u) && isCoinUnit(tu)) {
        setVal('fq2', String(d.tq || 0));
        formatNumericInput(byId('fq2'));
        updateConvertPreview('fq2');
      } else if (u === 'g') {
        setVal('fw', String(Math.abs(x.v) / 1000));
        formatNumericInput(byId('fw'));
        updateConvertPreview('fw');
      } else {
        setVal('fq', String(Math.abs(x.v) / 10 ** (isCoinUnit(u) ? 0 : dec)));
        formatNumericInput(byId('fq'));
        updateConvertPreview('fq');
      }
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
  if (FORM_STATE.duo && typeof refreshTwoSidedCalculations === 'function') refreshTwoSidedCalculations();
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

  const linkedGroup = (newVoid && !own && x.d && x.d.linkG && LEDGER_STATE.tx.some(t => t.g === x.d.linkG && !t.void)) ? x.d.linkG : 0;
  const alsoLinked = linkedGroup
    ? await showConfirm(`این ردیف بخشی از یک معامله دوطرفه با «${getPersonName(x.d.linkP)}» است. معامله طرف مقابل هم هم‌زمان باطل شود؟`)
    : false;
  const linkedRcvG = (!own && x.d && x.d.rcvG) ? x.d.rcvG : 0;

  const now = Date.now();
  LEDGER_STATE.tx.forEach(t => {
    const isTarget = t.id === id;
    const isSibling = !own && x.g && t.g === x.g;
    const isLinkedDuo = alsoLinked && t.g === linkedGroup && !t.void;
    const isLinkedAutoRcv = linkedRcvG && t.g === linkedRcvG && (newVoid ? !t.void : t.void);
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
  renderApp();
}

async function editTransactionDateAndNote(id) {
  const x = LEDGER_STATE.tx.find(t => t.id === id), G = getTxEditGroupId(x), pickedDate = await openCalendarPicker(formatJalaliIso(x.t));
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
  renderApp();
}
