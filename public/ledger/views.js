// ================= صفحات و رابط کاربری =================
function formatConciseUnitQty(val, u) {
  const absV = Math.abs(val || 0);
  if (u === 'irr') return formatUnitAmount(absV, 'irr');
  const meta = getUnitMeta(u);
  if (isCoinUnit(u)) {
    const coinLbl = u === 'c4' ? meta[1] : ('سکه ' + meta[1]);
    return absV.toLocaleString('fa-IR') + ' عدد ' + coinLbl;
  }
  const dec = meta[3];
  if (dec === 3) {
    const qStr = (absV / 1000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() });
    return qStr + ' گرم ' + (u === 'g' ? 'طلا' : meta[1]);
  }
  return formatUnitAmount(absV, u);
}

function formatConciseHomeTxText(doc) {
  const t = doc.t, leg2 = doc.leg2, legs = doc.legs || [t], d = t.d || {};
  const pName = getPersonName(t.p);

  if (doc.isBundle && typeof extractBundleSubItems === 'function') {
    const subs = extractBundleSubItems(legs);
    const shortParts = subs.slice(0, 3).map(sub => {
      const st = sub.main, sl2 = sub.leg2, sd = st.d || {};
      const lbl = TX_LABELS[st.k] || '';
      if ((st.k === 'buy' || st.k === 'sell') && sl2) {
        const uk = sd.it || sl2.u;
        const qv = sd.q != null ? sd.q : Math.abs(sl2.v);
        return `${lbl} ${formatConciseUnitQty(qv, uk)}`;
      }
      return `${lbl} ${formatConciseUnitQty(Math.abs(st.v), st.u)}`;
    });
    const more = subs.length > 3 ? ` و ${toPersianDigits(subs.length - 3)} مورد دیگر` : '';
    return `سند چندردیفی (${toPersianDigits(subs.length)} مورد) با ${pName}: ${shortParts.join('، ')}${more}`;
  }

  if (t.k === 'tr' && legs.length > 1) {
    const firstTo = legs.find(r => r.d && r.d.to);
    const firstFrom = legs.find(r => r.d && r.d.from);
    const fromName = firstTo ? getPersonName(firstTo.p) : (firstFrom ? getPersonName(firstFrom.d.from) : pName);
    const toName = firstTo ? getPersonName(firstTo.d.to) : (firstFrom ? getPersonName(firstFrom.p) : '؟');
    const unitSums = typeof summarizeMultiBatchByUnit === 'function' ? summarizeMultiBatchByUnit(legs) : [];
    const sumTxt = unitSums.length
      ? unitSums.map(us => formatConciseUnitQty(us.sumAbs, us.u)).join(' + ')
      : formatConciseUnitQty(Math.abs(t.v), t.u);
    const bNames = Array.from(new Set(legs.map(r => r.d && r.d.b).filter(Boolean)));
    const bPart = bNames.length === 1
      ? (' بابت ' + bNames[0])
      : (bNames.length > 1 ? ` بابت ${bNames[0]} و ${toPersianDigits(bNames.length - 1)} مورد دیگر` : '');
    return `حواله ${sumTxt} (${toPersianDigits(legs.length)} مورد)${bPart} از ${fromName} به ${toName}`;
  }

  if (legs.length > 1 && t.k !== 'tr') {
    const sumAbs = legs.reduce((s, r) => s + Math.abs(r.v), 0);
    const verb = t.k === 'pay' ? 'پرداخت' : 'دریافت';
    const prep = t.k === 'pay' ? 'به' : 'از';
    const bNames = Array.from(new Set(legs.map(r => r.d && r.d.b).filter(Boolean)));
    const bPart = bNames.length === 1
      ? (' بابت ' + bNames[0])
      : (bNames.length > 1 ? ` بابت ${bNames[0]} و ${toPersianDigits(bNames.length - 1)} مورد دیگر` : '');
    return `${verb} ${formatUnitAmount(sumAbs, 'irr')} (${toPersianDigits(legs.length)} مورد)${bPart} ${prep} ${pName}`;
  }

  if (t.k === 'tr') {
    const fromName = d.from ? getPersonName(d.from) : pName;
    const toName = d.to ? getPersonName(d.to) : pName;
    return `حواله ${formatConciseUnitQty(Math.abs(t.v), t.u)} از ${fromName} به ${toName}${d.b ? ' بابت ' + d.b : ''}`;
  }

  if (t.k === 'buy' || t.k === 'sell') {
    const verb = t.k === 'buy' ? 'خرید' : 'فروش';
    const prep = t.k === 'buy' ? 'از' : 'به';
    const uItem = d.it || (leg2 && leg2.u) || t.u;
    const qVal = d.q != null ? d.q : (leg2 ? Math.abs(leg2.v) : 0);
    const totR = Math.abs(t.v);
    if (!qVal || uItem === 'irr') {
      return `${verb} ${formatUnitAmount(totR, 'irr')} ${prep} ${pName}`;
    }
    const qtyTxt = formatConciseUnitQty(qVal, uItem);
    const dec = getUnitMeta(uItem)[3];
    const unitRate = d.r || Math.round(totR / (qVal / (10 ** dec)));
    if (isCoinUnit(uItem)) {
      return `${verb} ${qtyTxt} ${prep} ${pName} به ارزش هر عدد ${formatUnitAmount(unitRate, 'irr')} مجموع ${formatUnitAmount(totR, 'irr')}`;
    }
    const rateLbl = dec === 3 ? 'به نرخ هر گرم' : 'به نرخ هر واحد';
    return `${verb} ${qtyTxt} ${prep} ${pName} ${rateLbl} ${formatUnitAmount(unitRate, 'irr')} به ارزش کل ${formatUnitAmount(totR, 'irr')}`;
  }

  if (t.k === 'cv') {
    if ((d.fromU === 'irr' && d.tu && d.tu !== 'irr') || (d.tu === 'irr' && d.fromU && d.fromU !== 'irr')) {
      const otherU = d.fromU === 'irr' ? d.tu : d.fromU;
      const otherQ = d.q != null
        ? d.q
        : (leg2 && leg2.u === otherU ? Math.abs(leg2.v) : (d.fromU === 'irr' ? (d.tq || 0) : (d.fq || 0)));
      const mVal = d.fromU === 'irr'
        ? (d.fq != null ? d.fq : (t.u === 'irr' ? Math.abs(t.v) : (leg2 && leg2.u === 'irr' ? Math.abs(leg2.v) : 0)))
        : (d.tq != null ? d.tq : (t.u === 'irr' ? Math.abs(t.v) : (leg2 && leg2.u === 'irr' ? Math.abs(leg2.v) : 0)));
      return d.fromU === 'irr'
        ? `تسویه تبدیل ${formatUnitAmount(mVal, 'irr')} به ${formatConciseUnitQty(otherQ, otherU)} با ${pName}`
        : `تسویه تبدیل ${formatConciseUnitQty(otherQ, otherU)} به ${formatUnitAmount(mVal, 'irr')} با ${pName}`;
    }
    if (d.tu) {
      const srcU = d.fromU || (leg2 && leg2.u !== d.tu ? leg2.u : t.u);
      const fromQ = d.fq != null ? d.fq : (d.q != null && srcU !== d.tu ? d.q : (leg2 && leg2.u === srcU ? Math.abs(leg2.v) : (t.u === srcU ? Math.abs(t.v) : 0)));
      const toQ = d.tq != null ? d.tq : (t.u === d.tu ? Math.abs(t.v) : (leg2 && leg2.u === d.tu ? Math.abs(leg2.v) : 0));
      const fromTxt = fromQ ? formatConciseUnitQty(fromQ, srcU) : getUnitMeta(srcU)[1];
      return `تبدیل ${fromTxt} به ${formatConciseUnitQty(toQ, d.tu)} با ${pName}`;
    }
    return `تبدیل / تسویه ${formatConciseUnitQty(Math.abs(t.v), t.u)} با ${pName}`;
  }

  const verb = t.k === 'pay' ? 'پرداخت' : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'));
  const prep = t.k === 'pay' ? 'به' : 'از';
  if (t.u === 'irr') {
    return `${verb} ${formatUnitAmount(Math.abs(t.v), 'irr')}${d.b ? ' بابت ' + d.b : ''} ${prep} ${pName}`;
  }
  if (d.cg && Array.isArray(d.cg.items)) {
    const ls = d.cg.items.map(it => it.c.toLocaleString('fa-IR') + ' ' + it.n).join(' + ');
    return `${verb} ${ls} (طلایی ${formatNum(d.cg.eq)} گرم) ${prep} ${pName}`;
  }
  if (Array.isArray(d.gp) && d.gp.length > 1) {
    return `${verb} ${toPersianDigits(d.gp.length)} قطعه آبشده (${formatConciseUnitQty(Math.abs(t.v), 'g')}) ${prep} ${pName}`;
  }
  return `${verb} ${formatConciseUnitQty(Math.abs(t.v), t.u)} ${prep} ${pName}`;
}

function buildRecentHomeTxList(limit) {
  const maxItems = Math.max(1, +limit || 10);
  const activeTx = (LEDGER_STATE && Array.isArray(LEDGER_STATE.tx) ? LEDGER_STATE.tx : [])
    .filter(t => t && !t.void && !(t.d && t.d.autoRcv) && !(t.d && t.d.adj) && t.k !== 'open' && t.k !== 'bounce');
  if (!activeTx.length) return [];

  const primaryByG = {};
  activeTx.forEach(t => {
    if (t.g != null && ((t.u === 'irr' && t.d && t.d.it) || (t.k === 'cv' && !(t.d && t.d.lg) && t.d && t.d.tu))) {
      primaryByG[t.g] = 1;
    }
  });

  const byDocKey = new Map();
  const docs = [];
  activeTx.slice().sort((a, b) => a.t - b.t || a.id - b.id).forEach(t => {
    if (t.g != null && typeof isBundleTx === 'function' && isBundleTx(t)) {
      const bKey = 'bd|' + (t.p || 0) + '|' + t.g;
      let grp = byDocKey.get(bKey);
      if (!grp) {
        grp = { kind: 'bundle', isBundle: true, t, legs: [], leg2: null };
        byDocKey.set(bKey, grp);
        docs.push(grp);
      }
      grp.legs.push(t);
      return;
    }
    if (t.g != null && primaryByG[t.g] && t.d && t.d.lg) return;
    if (t.k === 'tr' && t.g != null) {
      const trKey = 'tr|' + t.g;
      let grp = byDocKey.get(trKey);
      if (!grp) {
        grp = { kind: 'tr', t, legs: [], leg2: null, hasPayerSide: false };
        byDocKey.set(trKey, grp);
        docs.push(grp);
      }
      if (t.v < 0) {
        if (!grp.hasPayerSide) { grp.legs = []; grp.hasPayerSide = true; grp.t = t; }
        grp.legs.push(t);
      } else if (!grp.hasPayerSide) {
        grp.legs.push(t);
      }
      return;
    }
    if (t.g != null && typeof isMultiMoneyLeg === 'function' && isMultiMoneyLeg(t)) {
      const mKey = 'mi|' + (t.p || 0) + '|' + t.k + '|' + t.g;
      let grp = byDocKey.get(mKey);
      if (!grp) {
        grp = { kind: t.k, t, legs: [], leg2: null };
        byDocKey.set(mKey, grp);
        docs.push(grp);
      }
      grp.legs.push(t);
      return;
    }
    let leg2 = null;
    if (t.g != null && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv')) {
      leg2 = activeTx.find(x => x.id !== t.id && x.p === t.p && x.g === t.g && ((x.d && x.d.lg) || x.u !== 'irr')) || null;
    }
    docs.push({ kind: t.k, t, legs: [t], leg2 });
  });

  const latestOf = doc => (doc.legs && doc.legs.length ? doc.legs[doc.legs.length - 1] : doc.t);
  docs.sort((a, b) => (latestOf(b).t - latestOf(a).t) || (latestOf(b).id - latestOf(a).id));
  return docs.slice(0, maxItems).map(doc => {
    const t = doc.t;
    const latest = latestOf(doc);
    return {
      id: t.id,
      pid: t.p,
      kind: doc.isBundle ? 'bundle' : (t.k || (t.v > 0 ? 'pay' : 'recv')),
      ts: latest.t,
      text: formatConciseHomeTxText(doc)
    };
  });
}

function renderHomeView() {
  const now = Date.now(), checks = getOpenChecks(), t0 = startOfDayTs(now), holTxt = getTimestampHoliday(now);
  const fin = computeFinancialAnalysis('irr');
  const irrSum = fin.totalReceivable + fin.totalPayable;
  const rPct = irrSum > 0 ? Math.round((fin.totalReceivable / irrSum) * 100) : 50;
  const pPct = irrSum > 0 ? Math.max(0, 100 - rPct) : 50;
  const recentTx = buildRecentHomeTxList(10);
  const recentTxCard = `<div class="card home-recent-card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">۱۰ معامله آخر</div>
      <small>مرور سریع برای پیشگیری از ثبت تکراری</small>
    </div>
    ${recentTx.length
      ? `<div class="home-rec-list">${recentTx.map(it => `<button type="button" class="home-rec-item k-${escapeHtml(it.kind)}" onclick="navigateTo('person',${it.pid})"><span class="home-rec-txt num">${escapeHtml(it.text)}</span><small class="home-rec-dt num">${toPersianDigits(formatJalaliIso(it.ts))} · ${toPersianDigits(formatTimeHm(it.ts))}</small></button>`).join('')}</div>`
      : '<small class="hint" style="margin:0">هنوز معامله‌ای ثبت نشده است.</small>'}
  </div>`;
  const finQuickCard = `<div class="card home-fin-card priv-blur">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">نمای سریع مالی (بدهکاران و بستانکاران)</div>
      <button type="button" class="pri sm" onclick="openFinancialAnalysisReport()">گزارش گرافیکی</button>
    </div>
    <div class="kpi2" style="margin-bottom:8px">
      <div class="kpi2-box"><small>طلب ما (${formatNum(fin.debtors.length)} نفر)</small><b class="num d">${formatUnitAmount(fin.totalReceivable, 'irr')}</b></div>
      <div class="kpi2-box"><small>بدهی ما (${formatNum(fin.creditors.length)} نفر)</small><b class="num c">${formatUnitAmount(fin.totalPayable, 'irr')}</b></div>
    </div>
    <div class="fin-split-bar" aria-hidden="true">
      <div class="fin-split-d" style="width:${irrSum > 0 ? rPct : 50}%"></div>
      <div class="fin-split-c" style="width:${irrSum > 0 ? pPct : 50}%"></div>
    </div>
    <div class="b" style="padding:4px 0 0"><small>تراز پولی خالص</small><b class="num ${fin.netBalance > 0 ? 'd' : fin.netBalance < 0 ? 'c' : ''}">${formatUnitAmount(fin.netBalance, 'irr')} <small>${Math.abs(fin.netBalance) >= 1 ? (fin.netBalance > 0 ? 'به نفع ما' : 'به نفع دیگران') : 'سر به سر'}</small></b></div>
  </div>`;

  const checksCard = checks.length ? `<div class="card"><div class="lbl">چک‌های در جریان (${formatNum(checks.length)})</div>${checks.map(t => {
    const hasCd = Number.isFinite(t.d.cd) && t.d.cd > 0;
    const n = hasCd ? Math.round((startOfDayTs(t.d.cd) - t0) / 864e5) : 0;
    const s = !hasCd ? ['بدون سررسید', 'w'] : (n < 0 ? ['سررسید گذشته', 'c'] : n === 0 ? ['امروز', 'w'] : n <= 7 ? ['تا ' + formatNum(n) + ' روز دیگر', 'w'] : ['', '']);
    return `<div class="r"><span>${t.v < 0 ? 'دریافتی' : 'پرداختی'} · ${escapeHtml(getPersonName(t.p))} · <span class="num">${formatUnitAmount(t.v, 'irr')}</span>${hasCd ? ' · ' + formatJalaliText(t.d.cd) : ''}${t.d.b ? ' · بابت ' + escapeHtml(t.d.b) : ''} <b class="${s[1]}">${s[0]}</b>${t.d.pend ? ' <small>(معلق)</small>' : ''}</span><span class="cards" style="margin:0"><button class="ok sm" onclick="markCheckCleared(${t.id})">وصول</button><button class="bad sm" onclick="markCheckBounced(${t.id})">برگشت</button></span></div>`;
  }).join('')}</div>` : '';

  const bakGuard = typeof getBackupGuardStatus === 'function' ? getBackupGuardStatus() : { needed: false, level: 'ok' };
  const bakDaysTxt = (bakGuard.daysSince && Number.isFinite(bakGuard.daysSince) && bakGuard.daysSince >= 1)
    ? ` (${toPersianDigits(bakGuard.daysSince)} روز پیش)`
    : '';
  const bakUrgent = bakGuard.level === 'urgent';
  const bakTitle = bakUrgent ? 'یادآور پشتیبان‌گیری (فوری)' : 'یادآور پشتیبان‌گیری محلی';
  const bakGuardCard = bakGuard.needed
    ? `<div class="card bak-guard-card ${bakUrgent ? 'urgent' : 'warn'}">
        <div class="top" style="margin-bottom:4px">
          <div class="lbl" style="margin:0">${bakTitle}</div>
          <button type="button" class="pri sm" onclick="downloadShopBackup()">پشتیبان فوری</button>
        </div>
        <small>${bakGuard.lastBakJalali
          ? `از آخرین پشتیبان (${toPersianDigits(bakGuard.lastBakJalali)}${bakDaysTxt}) تاکنون <b>${toPersianDigits(bakGuard.unbackedCount)}</b> ردیف جدید ثبت شده است.`
          : `تاکنون فایل پشتیبانی محلی برای این مغازه ذخیره نشده است (${toPersianDigits(bakGuard.unbackedCount)} ردیف ثبت‌شده).`}</small>
      </div>`
    : '';

  const pendAssays = LEDGER_STATE.tx
    .filter(t => !t.void && t.d && t.d.g && t.d.g.pendAssay)
    .sort((a, b) => b.t - a.t || b.id - a.id);
  const pendAssayCard = pendAssays.length
    ? `<div class="card" style="border-color:color-mix(in srgb,var(--w) 50%,var(--bd))">
        <div class="lbl" style="color:var(--w)">آبشده‌های به شرط ری (${formatNum(pendAssays.length)})</div>
        ${pendAssays.map(t => `<div class="r"><span>${t.v < 0 ? 'دریافتی' : 'پرداختی'} · ${escapeHtml(getPersonName(t.p))} · <span class="num">${formatNum(t.d.g.w)} گرم</span> <small>(عیار موقت ${toPersianDigits(t.d.g.k)}${t.d.g.lab ? ' · ' + escapeHtml(t.d.g.lab) : ''})</small></span><button type="button" class="pri sm" onclick="finalizeAssayTransaction(${t.id})">ثبت جواب قطعی ری</button></div>`).join('')}
      </div>`
    : '';

  const urgentChecks = checks.filter(t => {
    const hasCd = Number.isFinite(t.d && t.d.cd) && t.d.cd > 0;
    if (!hasCd) return false;
    const daysLeft = Math.round((startOfDayTs(t.d.cd) - t0) / 864e5);
    return daysLeft <= 3;
  });
  const urgentAlertCard = (urgentChecks.length || pendAssays.length)
    ? `<div class="card home-urgent-card">
        <div class="top" style="margin-bottom:6px">
          <div class="lbl" style="margin:0;color:var(--w)">هشدارهای فوری امروز (${formatNum(urgentChecks.length + pendAssays.length)})</div>
          <small>${urgentChecks.length ? `${formatNum(urgentChecks.length)} چک نزدیک/سررسید` : ''}${urgentChecks.length && pendAssays.length ? ' · ' : ''}${pendAssays.length ? `${formatNum(pendAssays.length)} آبشده به شرط ری` : ''}</small>
        </div>
        <div class="home-urgent-list">
          ${urgentChecks.map(t => {
            const dLeft = Math.round((startOfDayTs(t.d.cd) - t0) / 864e5);
            const tag = dLeft < 0 ? 'سررسید گذشته' : dLeft === 0 ? 'سررسید امروز' : `تا ${formatNum(dLeft)} روز دیگر`;
            const tone = dLeft <= 0 ? 'c' : 'w';
            return `<div class="home-urgent-row">
              <span><b>چک ${t.v < 0 ? 'دریافتی' : 'پرداختی'}</b> · ${escapeHtml(getPersonName(t.p))} · <b class="num">${formatUnitAmount(t.v, 'irr')}</b> · <b class="${tone}">${tag}</b></span>
              <span class="cards" style="margin:0"><button type="button" class="ok sm" onclick="markCheckCleared(${t.id})">وصول</button><button type="button" class="bad sm" onclick="markCheckBounced(${t.id})">برگشت</button></span>
            </div>`;
          }).join('')}
          ${pendAssays.map(t => `<div class="home-urgent-row">
            <span><b>به شرط ری</b> · ${escapeHtml(getPersonName(t.p))} · <b class="num">${formatNum(t.d.g.w)} گرم</b> <small>(عیار موقت ${toPersianDigits(t.d.g.k)})</small></span>
            <button type="button" class="pri sm" onclick="finalizeAssayTransaction(${t.id})">ثبت جواب ری</button>
          </div>`).join('')}
        </div>
      </div>`
    : '';

  return `<div class="mob-pane">
    <div class="home-hero">
      <div class="home-shop-row">
        <div class="home-shop-id">
          <div><small class="home-kicker">مغازه فعال</small><b class="home-shop-name">${escapeHtml(getActiveShop().name)}</b></div>
        </div>
        <button type="button" class="sm" onclick="openShopModal()">تغییر مغازه</button>
      </div>
      <div class="home-dt-row">
        <div><span class="home-date" id="home_date">${formatJalaliFull(now)}</span>${holTxt ? `<small class="home-hol">${escapeHtml(holTxt)}</small>` : ''}</div>
        <div class="row" style="margin:0;flex-wrap:nowrap;gap:8px">
          ${(() => {
            const rf = typeof getRatesFreshnessStatus === 'function' ? getRatesFreshnessStatus() : { state: 'empty', label: 'نرخ لحظه‌ای' };
            return `<button type="button" class="home-rate-btn" onclick="openQuickRatesModal()" title="بروزرسانی سریع نرخ مظنه، طلا، سکه و ارز"><span class="home-rate-dot ${rf.state}" aria-hidden="true"></span><span>${escapeHtml(rf.label)}</span></button>`;
          })()}
          <span class="home-time" id="home_time">${toPersianDigits(formatTimeHm(now))}</span>
        </div>
      </div>
    </div>
    <div class="mob-scroll">
      <div class="home-board">
        <div class="home-main">
          ${urgentAlertCard}
          <div class="hc">${['buy', 'sell', 'recv', 'pay', 'tr', 'cv'].map(m => `<button class="big ${m}" onclick="openTransactionForm('${m}')"><b>${TX_LABELS[m]}</b></button>`).join('')}</div>
          ${recentTxCard}
        </div>
        <div class="home-side">${finQuickCard}${bakGuardCard}${pendAssayCard}${checksCard}</div>
      </div>
    </div>
  </div>`;
}

function renderTransactionFormView() {
  const m = FORM_STATE.mode;
  const themeKey = m === 'tr' ? 'tr' : m;
  const payGroup = ['recv', 'pay', 'tr'].includes(m);
  const subOpsBar = payGroup
    ? `<div class="cards" id="ops_mode" style="margin-top:6px"><button type="button" class="opt${m === 'tr' ? ' on' : ''}" onclick="toggleSubTransactionMode('tr')">${TX_LABELS.tr}</button></div>`
    : '';
  const editModeBar = (FORM_STATE.edit && m !== 'open')
    ? `<div class="card"><div class="lbl">نوع معامله</div><div class="row4">${['buy', 'sell', 'recv', 'pay'].map(k => {
        const isOn = m === 'tr' ? (FORM_STATE.baseMode === k) : (m === k);
        return `<button type="button" class="opt${isOn ? ' on ' + TX_BTN_CLASSES[k] : ''}" onclick="switchTransactionMode('${k}')">${TX_LABELS[k]}</button>`;
      }).join('')}</div><button type="button" class="opt${m === 'cv' ? ' on ' + TX_BTN_CLASSES.cv : ''}" style="margin-top:6px;width:100%" onclick="switchTransactionMode('cv')">${TX_LABELS.cv}</button></div>`
    : '';
  const isStep1 = FORM_STATE.step === 1;
  if (isStep1) {
    return `<div class="mob-pane mode-${themeKey}">
      <div class="top"><button class="sm" onclick="goBackOneStep(false)">بازگشت</button><h2>${FORM_STATE.edit ? 'ویرایش ' : ''}${TX_LABELS[m]}</h2>${FORM_STATE.edit && FORM_STATE.pid ? `<button type="button" class="pri sm" onclick="FORM_STATE.step=2;renderApp()">بازگشت به فرم ویرایش</button>` : ''}</div>
      <div class="card step1-card">
        <div class="step1-prompt">${getPrimaryPersonRoleLabel()}: <small style="font-weight:600;color:var(--mut)">(شخص را انتخاب کنید)</small></div>
        <div id="pp" style="display:flex;flex-direction:column;flex:1;min-height:0"></div>
      </div>
    </div>`;
  }
  const trHint = isPayTransferMode()
    ? 'در حواله از بخش پرداخت، شخص اول دریافت‌کننده است (به حساب او اضافه می‌شود) و شخص دوم پرداخت‌کننده است (از حساب او کسر می‌شود).'
    : MODE_HINTS.tr;
  const allowExtraLines = ['buy', 'sell', 'recv', 'pay'].includes(m);
  const dateGuardCard = `<div class="card date-guard-card" id="dtl">
    <div class="top" style="margin-bottom:6px;flex-wrap:wrap;gap:6px">
      <div class="lbl" style="margin:0">تاریخ ثبت سند</div>
      <span id="fd_rel_badge" class="date-status-badge unverified">امروز (تأیید نشده)</span>
    </div>
    <div class="date-quick-bar">
      <button type="button" class="chip" id="qd_0" onclick="setQuickFormDate(0)">امروز</button>
      <button type="button" class="chip" id="qd_1" onclick="setQuickFormDate(-1)">دیروز</button>
      <button type="button" class="chip" onclick="pickDateForInput('fd')">تقویم</button>
    </div>
    ${renderDateFieldHtml('fd', 'تاریخ (شمسی)', getTodayJalali())}
  </div>`;
  const noteCard = `<div class="card" id="nt_card">
    ${renderTextFieldHtml('nt', 'توضیح سند (اختیاری)', 'placeholder="مثلاً شماره رسید یا توضیح توافق"', '')}
  </div>`;
  const mainBodyCard = m === 'cv'
    ? '<div class="card"><div class="lbl">تبدیل / تسویه (پول ⇄ طلای ۷۵۰ / نقره ۹۹۹)</div><div id="fl"></div></div>'
    : `<div class="card"><div class="lbl">کالا یا واحد</div>${m === 'open' ? `<div class="cards two"><button type="button" class="opt${FORM_STATE.dir === 'c' ? '' : ' on'}" id="dd1" onclick="setOpeningDirection('d')">او به ما بدهکار است</button><button type="button" class="opt${FORM_STATE.dir === 'c' ? ' on' : ''}" id="dd2" onclick="setOpeningDirection('c')">ما به او بدهکاریم</button></div>` : ''}<div class="cards g3" id="tp"></div>${subOpsBar}<div class="cards" id="sb"></div><div id="fl"></div></div>`;
  const extraLinesCard = allowExtraLines ? '<div class="card extra-lines-card" id="extra_lines_card"></div>' : '';
  return `<div class="mob-pane mode-${themeKey}">
    <div class="top"><button class="sm" onclick="goBackOneStep(false)">بازگشت</button><h2>${FORM_STATE.edit ? 'ویرایش ' : ''}${TX_LABELS[m]}</h2>${FORM_STATE.edit ? `<button type="button" class="sm" onclick="openEditStep1()">انتخاب شخص (مرحله ۱)</button>` : ''}</div>
    <div class="mob-scroll">
      <div class="form-grid">
        <div class="form-col-main">
          <div class="form-hero-person" id="top_person_card"><div class="fhp-head" id="top_person_head">${buildTopPersonBannerHtml()}</div><div id="pp" class="fhp-pp"></div></div>
          ${dateGuardCard}
          ${m === 'tr' ? `<div class="tr-flow-bar" id="tr_flow_banner">${typeof buildTransferFlowBannerHtml === 'function' ? buildTransferFlowBannerHtml() : ''}</div>` : ''}
          ${FORM_STATE.edit ? '<div class="callout"><small>ویرایش کامل معامله: تمام ردیف‌ها و تاریخ قابل تغییر هستند. پس از ثبت، دلیل ویرایش پرسیده می‌شود.</small></div>' : ''}
          ${editModeBar}
          ${mainBodyCard}
          ${extraLinesCard}
        </div>
        <div class="form-col-side">
          ${m === 'tr' ? `<div class="card" id="pp2_card"><div class="lbl">${isPayTransferMode() ? 'از شخص (پرداخت‌کننده — کسر از حساب)' : 'به شخص (دریافت‌کننده — افزودن به حساب)'}</div><div id="pp2"></div></div>` : ''}
          ${(m === 'buy' || m === 'sell') ? `<div class="card" id="buy_rcv_card" style="display:none"></div><div class="card duo-card${FORM_STATE.duo ? ' on' : ''}" id="duo_card"></div>` : ''}
          ${noteCard}
          ${m === 'tr' ? `<p class="hint">${trHint}</p>` : (MODE_HINTS[m] ? `<p class="hint">${MODE_HINTS[m]}</p>` : '')}
        </div>
      </div>
    </div>
    <div class="subbar"><div id="form_impact_bar" class="impact-bar"></div><div class="subbar-actions"><button type="button" class="wide ${TX_BTN_CLASSES[m]}" onclick="submitTransaction()">${FORM_STATE.edit ? 'ثبت ویرایش' : 'ثبت ' + TX_LABELS[m]}</button><button type="button" class="wide bad" onclick="cancelTransactionForm()">انصراف</button></div></div>
  </div>`;
}

function buildPersonCardHtml(p, opCount, txStat, opts) {
  opts = opts || {};
  const pend = p.ob && p.ob.st === 'pending';
  const roleLbl = getPersonRoleLabel(p.role);
  const metaParts = [];
  if (p.ph) metaParts.push('تماس: ' + toPersianDigits(p.ph));
  if (p.nc) metaParts.push('کدملی: ' + toPersianDigits(p.nc));
  if (opCount > 0) metaParts.push(toPersianDigits(opCount) + ' معامله');
  const badgeHtml = roleLbl
    ? `<span class="role-tag" data-role="${escapeHtml(p.role)}">${escapeHtml(roleLbl)}</span>`
    : '<span class="role-tag" data-role="none">بدون نقش</span>';
  const lastTxHtml = (opts.showHistory && txStat && txStat.lastSummary)
    ? `<div class="pcard-lasttx"><span class="pcard-lasttx-lbl">آخرین سابقه (${formatJalaliText(txStat.lastTs)}):</span> <span class="num">${escapeHtml(txStat.lastSummary)}</span></div>`
    : '';
  return `<div class="swipe-slot pcard-slot">
    <div class="swipe-bg" aria-hidden="true">
      <div class="swipe-act r">باز کردن حساب</div>
      <div class="swipe-act l">صورتحساب</div>
    </div>
    <div class="card pcard swipe-card" data-pid="${p.id}"${pend ? ' style="border-color:var(--w)"' : ''}>
      <div class="r" style="border:0;padding:0 0 6px;align-items:flex-start">
        <div style="min-width:0;flex:1">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            <b class="pcard-name">${escapeHtml(p.name)}</b>
            ${badgeHtml}
            ${pend ? '<small class="w">● در انتظار مانده</small>' : ''}
          </div>
          ${metaParts.length ? `<div class="pcard-meta">${metaParts.map(m => `<span class="num">${escapeHtml(m)}</span>`).join('')}</div>` : ''}
        </div>
        <button class="pri sm" onclick="navigateTo('person',${p.id})">حساب</button>
      </div>
      ${renderBalanceRowsHtml(getPersonBalance(p.id))}
      ${lastTxHtml}
    </div>
  </div>`;
}

function setPeopleViewMode(mode) {
  PEOPLE_VIEW_MODE = mode === 'search' ? 'search' : 'list';
  renderApp();
  if (PEOPLE_VIEW_MODE === 'search') {
    const inp = byId('pq');
    if (inp) { try { inp.focus(); } catch (e) {} }
  }
}

function setPeopleSearchField(field) {
  PEOPLE_SEARCH_FIELD = ['all', 'name', 'ph', 'nc', 'tx'].includes(field) ? field : 'all';
  renderApp();
  const inp = byId('pq');
  if (inp) { try { inp.focus(); } catch (e) {} }
}

function setPeopleRecentFilter(recent) {
  PEOPLE_RECENT_FILTER = ['all', 'today', '7d', '30d', 'has_tx', 'no_tx'].includes(recent) ? recent : 'all';
  renderApp();
}

function setPeopleRoleFilter(roleKey) {
  PEOPLE_ROLE_FILTER = (roleKey === 'all' || roleKey === 'none' || isValidPersonRole(roleKey)) ? roleKey : 'all';
  renderApp();
}

function setPeopleSortMode(sortKey) {
  PEOPLE_SORT_MODE = ['recent', 'count', 'name'].includes(sortKey) ? sortKey : 'recent';
  renderApp();
}

function resetPeopleFilters() {
  PEOPLE_QUERY = '';
  PEOPLE_SEARCH_FIELD = 'all';
  PEOPLE_ROLE_FILTER = 'all';
  PEOPLE_RECENT_FILTER = 'all';
  PEOPLE_SORT_MODE = 'recent';
  renderApp();
}

function filterPeopleViewList() {
  const el = byId('plist');
  if (!el) return;
  const active = LEDGER_STATE.people.filter(p => !p.arch);
  const metrics = getPeoplePickerMetrics();
  const txIndex = getPeopleTxHistoryIndex();

  if (PEOPLE_VIEW_MODE === 'search') {
    const rawQ = String(PEOPLE_QUERY || '').trim();
    const list = active
      .filter(p => matchesSmartPersonQuery(p, rawQ, PEOPLE_SEARCH_FIELD, PEOPLE_ROLE_FILTER, PEOPLE_RECENT_FILTER))
      .sort((a, b) => {
        if (PEOPLE_SORT_MODE === 'count') {
          return ((metrics.counts[b.id] || 0) - (metrics.counts[a.id] || 0)) || ((txIndex[b.id] ? txIndex[b.id].lastTs : 0) - (txIndex[a.id] ? txIndex[a.id].lastTs : 0)) || a.name.localeCompare(b.name, 'fa');
        }
        if (PEOPLE_SORT_MODE === 'name') {
          return a.name.localeCompare(b.name, 'fa');
        }
        return ((txIndex[b.id] ? txIndex[b.id].lastTs : 0) - (txIndex[a.id] ? txIndex[a.id].lastTs : 0)) || ((metrics.counts[b.id] || 0) - (metrics.counts[a.id] || 0)) || a.name.localeCompare(b.name, 'fa');
      });
    const hasFilter = !!rawQ || PEOPLE_ROLE_FILTER !== 'all' || PEOPLE_RECENT_FILTER !== 'all';
    const hdr = `<div class="ppl-res-hdr"><small>نتایج هوشمند: <b>${toPersianDigits(list.length)}</b> از ${toPersianDigits(active.length)} نفر</small>${hasFilter ? '<button type="button" class="sm" onclick="resetPeopleFilters()">پاک کردن فیلترها</button>' : ''}</div>`;
    const body = list.length
      ? `<div class="ppl-grid">${list.map(p => buildPersonCardHtml(p, metrics.counts[p.id] || 0, txIndex[p.id], { showHistory: true })).join('')}</div>`
      : `<div class="card"><small>شخصی با این مشخصات یا سوابق پیدا نشد.</small>${rawQ ? `<div style="margin-top:8px"><button type="button" class="pri sm" onclick="openNewPerson(PEOPLE_QUERY)">+ ساخت طرف حساب «${escapeHtml(rawQ)}»</button></div>` : ''}</div>`;
    el.innerHTML = hdr + body;
    return;
  }

  if (!active.length) {
    el.innerHTML = '<div class="card"><small>هنوز شخصی ثبت نشده است. با دکمه «+ افزودن شخص جدید» شروع کنید.</small></div>';
    return;
  }

  const recent10 = active
    .filter(p => (metrics.counts[p.id] || 0) > 0)
    .sort((a, b) => {
      const aHasTrade = (metrics.lastTradeTsByPid[a.id] || 0) > 0 ? 1 : 0;
      const bHasTrade = (metrics.lastTradeTsByPid[b.id] || 0) > 0 ? 1 : 0;
      if (bHasTrade !== aHasTrade) return bHasTrade - aHasTrade;
      return ((metrics.lastTradeTsByPid[b.id] || 0) - (metrics.lastTradeTsByPid[a.id] || 0)) ||
        ((metrics.lastTradeIdByPid[b.id] || 0) - (metrics.lastTradeIdByPid[a.id] || 0)) ||
        ((metrics.lastTsByPid[b.id] || 0) - (metrics.lastTsByPid[a.id] || 0)) ||
        ((metrics.lastIdByPid[b.id] || 0) - (metrics.lastIdByPid[a.id] || 0)) ||
        (b.id - a.id);
    })
    .slice(0, 10);

  let html = '';
  html += `<details open class="card ppl-cat top10">
    <summary><span>۱۰ نفر اخیر (آخرین معاملات)</span><small>${recent10.length ? toPersianDigits(recent10.length) + ' شخص اخیر' : '۰ مورد'}</small></summary>
    <div class="ppl-cat-body"><div class="ppl-grid">${recent10.length
      ? recent10.map(p => buildPersonCardHtml(p, metrics.counts[p.id], txIndex[p.id], { showHistory: true })).join('')
      : '<small style="display:block;padding:6px 2px">هنوز معامله‌ای ثبت نشده است.</small>'
    }</div></div>
  </details>`;

  PERSON_ROLES.forEach(([rKey, rLabel]) => {
    const groupList = active.filter(p => p.role === rKey).sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    html += `<details class="card ppl-cat" data-role="${rKey}">
      <summary><span><span class="role-tag" data-role="${rKey}">${escapeHtml(rLabel)}</span></span><small>${toPersianDigits(groupList.length)} نفر</small></summary>
      <div class="ppl-cat-body">${groupList.length
        ? `<div class="ppl-grid">${groupList.map(p => buildPersonCardHtml(p, metrics.counts[p.id] || 0, txIndex[p.id])).join('')}</div>`
        : `<small style="display:block;padding:6px 2px">هنوز موردی در دسته «${escapeHtml(rLabel)}» ثبت نشده است.</small>`
      }</div>
    </details>`;
  });

  const noRoleList = active.filter(p => !isValidPersonRole(p.role)).sort((a, b) => a.name.localeCompare(b.name, 'fa'));
  if (noRoleList.length) {
    html += `<details class="card ppl-cat" data-role="none">
      <summary><span><span class="role-tag" data-role="none">سایر (بدون نقش)</span></span><small>${toPersianDigits(noRoleList.length)} نفر</small></summary>
      <div class="ppl-cat-body"><div class="ppl-grid">${noRoleList.map(p => buildPersonCardHtml(p, metrics.counts[p.id] || 0, txIndex[p.id])).join('')}</div></div>
    </details>`;
  }

  el.innerHTML = html;
}

function renderNewPersonView() {
  const isEdit = !!NEW_PERSON_FORM.editId;
  const role = isValidPersonRole(NEW_PERSON_FORM.role) ? NEW_PERSON_FORM.role : 'customer';
  const isLab = role === 'lab';
  const dispPreview = (isLab ? cleanPersonField(NEW_PERSON_FORM.biz, 60) : (cleanPersonField(NEW_PERSON_FORM.fn, 50) || cleanPersonField(NEW_PERSON_FORM.ln, 50)))
    ? getNewPersonPreviewName()
    : '';
  const fieldFn = renderTextFieldHtml('np_fn', isLab ? 'نام مسئول / رابط (اختیاری)' : 'نام *', `value="${escapeHtml(NEW_PERSON_FORM.fn)}" placeholder="${isLab ? 'اختیاری' : 'مثلاً علی'}" oninput="updateNewPersonDuplicateHint()"`, '');
  const fieldLn = renderTextFieldHtml('np_ln', isLab ? 'نام خانوادگی (اختیاری)' : 'نام خانوادگی', `value="${escapeHtml(NEW_PERSON_FORM.ln)}" placeholder="${isLab ? 'اختیاری' : 'مثلاً محمدی'}" oninput="updateNewPersonDuplicateHint()"`, '');
  const fieldBiz = renderTextFieldHtml('np_biz', isLab ? 'نام واحد صنفی آزمایشگاه *' : 'نام واحد صنفی (اختیاری)', `value="${escapeHtml(NEW_PERSON_FORM.biz)}" placeholder="${isLab ? 'مثلاً پارس / زرگر' : 'در صورت داشتن مغازه/گالری وارد کنید'}" oninput="updateNewPersonDuplicateHint()"`, '');
  const fieldPh = renderTextFieldHtml('np_ph', 'شماره تماس (اختیاری)', `inputmode="tel" value="${escapeHtml(NEW_PERSON_FORM.ph)}" placeholder="مثلاً ۰۹۱۲۳۴۵۶۷۸۹" oninput="updateNewPersonDuplicateHint()"`, 'n');
  const fieldNc = renderTextFieldHtml('np_nc', 'کدملی (۱۰ رقم — اختیاری)', `inputmode="numeric" maxlength="10" value="${escapeHtml(NEW_PERSON_FORM.nc)}" placeholder="مثلاً ۰۰۱۲۳۴۵۶۷۸" oninput="sanitizeDigitsOnlyInput(this);updateNewPersonDuplicateHint()"`, 'n');
  const fieldNote = renderTextFieldHtml('np_note', 'توضیح تکمیلی (اختیاری)', `value="${escapeHtml(NEW_PERSON_FORM.note)}" placeholder="آدرس یا یادداشت کوتاه" oninput="updateNewPersonDuplicateHint()"`, '');

  return `<div class="mob-pane">
    <div class="top"><button class="sm" onclick="cancelNewPerson(false)">بازگشت</button><h2>${isEdit ? 'ویرایش مشخصات و نقش شخص' : 'ساخت طرف حساب جدید'}</h2></div>
    <div class="mob-scroll">
      <div class="form-grid">
        <div class="form-col-main">
          <div class="card">
            <div class="lbl">نقش شخص در دفتر حساب *</div>
            <div class="cards">${PERSON_ROLES.map(([k, n]) => `<button type="button" class="chip${role === k ? ' on' : ''}" onclick="setNewPersonRole('${k}')">${n}</button>`).join('')}</div>
            ${isLab ? '<p class="hint" style="margin:6px 0 0;color:var(--ac);font-weight:700">برای ثبت آزمایشگاه، وارد کردن «نام واحد صنفی» کافی است و به شکل «آزمایشگاه (نام واحد صنفی)» نمایش داده می‌شود.</p>' : ''}
          </div>
          <div class="card">
            <div class="lbl">مشخصات طرف حساب</div>
            ${isLab
              ? `${fieldBiz}<div class="duo">${fieldPh}${fieldNc}</div><div class="duo">${fieldFn}${fieldLn}</div>${fieldNote}`
              : `<div class="duo">${fieldFn}${fieldLn}</div>${fieldBiz}<div class="duo">${fieldPh}${fieldNc}</div>${fieldNote}`}
            <div id="np_preview" class="np-preview">${dispPreview
              ? `<small>نام نمایشی: <b style="color:var(--fg)">${escapeHtml(dispPreview)}</b> · <span class="role-tag" data-role="${escapeHtml(role)}">${escapeHtml(getPersonRoleLabel(role))}</span></small>`
              : `<small>${isLab ? 'برای ثبت آزمایشگاه، وارد کردن نام واحد صنفی کافی است.' : 'با پر کردن مشخصات، نحوه نمایش نام در اینجا نشان داده می‌شود.'}</small>`}</div>
            <div id="np_hint" style="margin:2px 0 6px"></div>
          </div>
        </div>
        <div class="form-col-side">
          ${isEdit ? `<div class="card"><div class="lbl">راهنمای ویرایش</div><p class="hint">تغییر نام یا نقش بلافاصله در تمام فهرست‌ها، کارت‌ها و صورتحساب‌ها اعمال می‌شود و معاملات قبلی دست‌نخورده باقی می‌مانند.</p></div>` : `<div class="card">
            <div class="lbl">وضعیت شروع حساب</div>
            <div class="cards two">
              <button type="button" class="opt${NEW_PERSON_FORM.obMode === 'ob' ? ' on' : ''}" onclick="setNewPersonObMode('ob')">ثبت مانده اول دوره</button>
              <button type="button" class="opt${NEW_PERSON_FORM.obMode === 'zero' ? ' on' : ''}" onclick="setNewPersonObMode('zero')">شروع با حساب صفر</button>
            </div>
            <p class="hint">${NEW_PERSON_FORM.obMode === 'ob'
              ? 'پس از ساخت طرف حساب، وارد صفحه ثبت مانده اول دوره می‌شوید تا بدهی یا طلب قبلی را ثبت کنید.'
              : 'حساب این طرف حساب بدون بدهی و طلب اولیه (با موجودی صفر) فوراً آماده ثبت تراکنش می‌شود.'}</p>
          </div>`}
        </div>
      </div>
    </div>
    <div class="subbar">
      <div class="subbar-actions">
        <button type="button" class="pri wide" onclick="submitNewPerson()">${isEdit ? 'ذخیره تغییرات مشخصات' : (NEW_PERSON_FORM.obMode === 'ob' ? 'ثبت طرف حساب و ورود مانده اول دوره' : 'ثبت طرف حساب جدید (حساب صفر)')}</button>
        <button type="button" class="bad wide" onclick="cancelNewPerson(false)">انصراف</button>
      </div>
    </div>
  </div>`;
}

function renderPeopleView() {
  const active = LEDGER_STATE.people.filter(p => !p.arch);
  const cnt = active.length;
  const hasNoRole = active.some(p => !isValidPersonRole(p.role));
  const phMap = {
    all: 'جستجو در نام، واحد صنفی، شماره تماس، کدملی یا سوابق معاملات…',
    name: 'نام، نام خانوادگی یا نام واحد صنفی…',
    ph: 'شماره تماس را وارد کنید…',
    nc: 'کدملی را وارد کنید…',
    tx: 'شماره سند، نام کالا، روش پرداخت، آزمایشگاه یا شرح معامله…'
  };
  const inpMode = PEOPLE_SEARCH_FIELD === 'ph' ? 'tel' : PEOPLE_SEARCH_FIELD === 'nc' ? 'numeric' : 'text';
  const searchFields = [['all', 'همه'], ['name', 'نام / واحد صنفی'], ['ph', 'شماره تماس'], ['nc', 'کدملی'], ['tx', 'سوابق معاملات']];
  const recentFilters = [['all', 'همه'], ['today', 'امروز'], ['7d', '۷ روز اخیر'], ['30d', '۳۰ روز اخیر'], ['has_tx', 'دارای معامله'], ['no_tx', 'بدون معامله']];
  const sortModes = [['recent', 'جدیدترین معامله'], ['count', 'بیشترین معامله'], ['name', 'حروف الفبا']];

  const subtabs = `<div class="subtabs">
    <button type="button" class="${PEOPLE_VIEW_MODE === 'list' ? 'on' : ''}" onclick="setPeopleViewMode('list')">فهرست و دسته‌بندی</button>
    <button type="button" class="${PEOPLE_VIEW_MODE === 'search' ? 'on' : ''}" onclick="setPeopleViewMode('search')">جستجوی هوشمند</button>
  </div>`;

  const searchCard = PEOPLE_VIEW_MODE === 'search'
    ? `<div class="card ppl-search-card smart-search-panel">
        <div class="row" style="margin:0;flex-wrap:nowrap">
          <input id="pq" class="${PEOPLE_SEARCH_FIELD === 'ph' || PEOPLE_SEARCH_FIELD === 'nc' ? 'n' : ''}" inputmode="${inpMode}" placeholder="${phMap[PEOPLE_SEARCH_FIELD] || phMap.all}" value="${escapeHtml(PEOPLE_QUERY)}" oninput="PEOPLE_QUERY=this.value;filterPeopleViewList()">
          ${PEOPLE_QUERY ? '<button type="button" class="sm" onclick="PEOPLE_QUERY=\'\';renderApp()">پاک</button>' : ''}
        </div>
        <div class="ppl-adv">
          <span class="ppl-adv-lbl">جستجو در:</span>
          ${searchFields.map(([k, n]) => `<button type="button" class="chip${PEOPLE_SEARCH_FIELD === k ? ' on' : ''}" onclick="setPeopleSearchField('${k}')">${n}</button>`).join('')}
        </div>
        <div class="ppl-adv">
          <span class="ppl-adv-lbl">سوابق اخیر:</span>
          ${recentFilters.map(([k, n]) => `<button type="button" class="chip${PEOPLE_RECENT_FILTER === k ? ' on' : ''}" onclick="setPeopleRecentFilter('${k}')">${n}</button>`).join('')}
        </div>
        <div class="ppl-adv">
          <span class="ppl-adv-lbl">نقش:</span>
          <button type="button" class="chip${PEOPLE_ROLE_FILTER === 'all' ? ' on' : ''}" onclick="setPeopleRoleFilter('all')">همه</button>
          ${PERSON_ROLES.map(([k, n]) => `<button type="button" class="chip${PEOPLE_ROLE_FILTER === k ? ' on' : ''}" onclick="setPeopleRoleFilter('${k}')">${n}</button>`).join('')}
          ${hasNoRole ? `<button type="button" class="chip${PEOPLE_ROLE_FILTER === 'none' ? ' on' : ''}" onclick="setPeopleRoleFilter('none')">بدون نقش</button>` : ''}
        </div>
        <div class="ppl-adv">
          <span class="ppl-adv-lbl">مرتب‌سازی:</span>
          ${sortModes.map(([k, n]) => `<button type="button" class="chip${PEOPLE_SORT_MODE === k ? ' on' : ''}" onclick="setPeopleSortMode('${k}')">${n}</button>`).join('')}
        </div>
      </div>`
    : '';

  return `<div class="mob-pane">
    <div class="top">
      <h2>اشخاص <small style="font-weight:700">(${formatNum(cnt)} نفر)</small></h2>
      <button type="button" class="pri sm" onclick="openNewPerson(PEOPLE_VIEW_MODE==='search'?PEOPLE_QUERY:'')">+ افزودن شخص جدید</button>
    </div>
    ${subtabs}
    <div class="mob-scroll">
      ${searchCard}
      <div class="swipe-hint">لمس و کشیدن کارت به چپ: ورود به حساب · به راست: صورتحساب</div>
      <div id="plist"></div>
    </div>
  </div>`;
}

const renderBalanceBadgeList = sn => {
  const k = LEDGER_STATE.units.map(u => u[0]).filter(k2 => sn[k2]);
  return k.length ? k.map(u => `<div class="${sn[u] > 0 ? 'd' : 'c'}"><b class="num">${formatUnitAmount(sn[u], u)}</b> <small>${formatBalanceDirection(sn[u])}</small></div>`).join('') : '<div class="d"><b>تسویه‌شده (۰)</b></div>';
};

function buildTxAfterBalanceMap(pid) {
  const map = {};
  buildChronologicalLedger(0, Infinity, pid).rows.forEach(r => { map[r.t.id] = { ef: r.ef, after: r.after }; });
  return map;
}

const renderLegendHtml = () => '<div class="lg"><span class="d">● سبز: طلب ما</span><span class="c">● قرمز: بدهی ما</span><span class="w">● نارنجی: معلق</span></div>';

const renderTransactionCard = (docOrTx, R, AF) => {
  const t = docOrTx && docOrTx.main ? docOrTx.main : docOrTx;
  const leg2 = docOrTx && docOrTx.leg2 ? docOrTx.leg2 : null;
  const legs = docOrTx && docOrTx.legs && docOrTx.legs.length ? docOrTx.legs : [t];
  const isBundle = !!(docOrTx && docOrTx.isBundle);
  const isMultiBatch = !isBundle && !leg2 && legs.length > 1 && !!(docOrTx && (docOrTx.isMultiIrr || docOrTx.isMultiBatch));
  const lastLeg = docOrTx && docOrTx.lastLeg ? docOrTx.lastLeg : t;
  const canE = !t.void && t.k !== 'bounce' && !(t.d && t.d.adj) && !legs.some(r => r.d && r.d.bn);
  const af = AF && !t.void ? AF[lastLeg.id] : null;

  const obParts = [];
  if (!t.void) {
    if (isMultiBatch) {
      let anySettled = false;
      const byU = {};
      const uOrder = [];
      legs.forEach(leg => {
        if (!byU[leg.u]) { byU[leg.u] = { u: leg.u, rem: 0, tot: 0, sign: leg.v >= 0 ? 1 : -1, hasRem: false, hasOwn: false }; uOrder.push(leg.u); }
        const slot = byU[leg.u];
        const rem = R ? R[leg.id] : null;
        slot.tot += Math.abs(leg.v);
        if (rem > 0) { slot.rem += rem; slot.hasRem = true; }
        else if (rem === 0 && ['buy', 'sell', 'open', 'cv', 'tr'].includes(leg.k)) slot.hasOwn = true;
      });
      uOrder.forEach(uk => {
        const slot = byU[uk];
        if (slot.hasRem && slot.rem > 0) {
          const unitNote = uOrder.length > 1 ? ` (${escapeHtml(getUnitMeta(slot.u)[1])})` : '';
          obParts.push(`<small class="${slot.sign > 0 ? 'd' : 'c'}">${slot.sign > 0 ? 'باقی‌مانده طلب ما' : 'باقی‌مانده بدهی ما'}${unitNote}: <b class="num">${formatUnitAmount(slot.rem, slot.u)}</b> از ${formatUnitAmount(slot.tot, slot.u)}</small>`);
        } else if (slot.hasOwn) {
          anySettled = true;
        }
      });
      if (!obParts.length && anySettled) obParts.push('<small class="d">تسویه شد</small>');
    } else {
      const obLegs = leg2 ? [leg2, t] : [t];
      let anySettled = false;
      obLegs.forEach(leg => {
        const rem = R ? R[leg.id] : null;
        const own = ['buy', 'sell', 'open', 'cv', 'tr'].includes(leg.k);
        if (rem > 0) {
          const unitNote = leg2 ? ` (${getUnitMeta(leg.u)[1]})` : '';
          obParts.push(`<small class="${leg.v > 0 ? 'd' : 'c'}">${leg.v > 0 ? 'باقی‌مانده طلب ما' : 'باقی‌مانده بدهی ما'}${unitNote}: <b class="num">${formatUnitAmount(rem, leg.u)}</b> از ${formatUnitAmount(leg.v, leg.u)}</small>`);
        } else if (rem === 0 && own) {
          anySettled = true;
        }
      });
      if (!obParts.length && anySettled) obParts.push('<small class="d">تسویه شد</small>');
    }
  }
  const obHtml = obParts.length ? `<div>${obParts.join('<br>')}</div>` : '';

  const allEf = isMultiBatch ? legs.every(r => isEffectiveTx(r)) : !!(af && af.ef);
  const someEf = isMultiBatch ? legs.some(r => isEffectiveTx(r)) : allEf;
  const hasAnyBn = legs.some(r => r.d && r.d.bn);
  const noEffLabel = isMultiBatch
    ? (someEf ? ' — بخشی از این سند (چک در انتظار وصول / برگشتی) هنوز در حساب نیامده' : (hasAnyBn ? ' — چک برگشتی؛ بدون اثر در مانده' : ' — این سند هنوز در حساب نیامده'))
    : (t.d && t.d.bn ? ' — برگشت خورد؛ بدون اثر در مانده' : ' — این ردیف هنوز در حساب نیامده');
  const showNoEffNote = af && (isMultiBatch ? !allEf : !af.ef);
  const aft = t.void
    ? `<div class="aft"><small>باطل‌شده؛ در مانده حساب اثری ندارد.${t.mt ? ' · زمان ابطال: ' + formatJalaliDateTime(t.mt) : ''}</small></div>`
    : (af ? `<div class="aft"><div class="lbl">مانده حساب پس از این سند${showNoEffNote ? noEffLabel : ''}</div>${renderBalanceBadgeList(af.after)}</div>` : '');

  const bundleUnitSums = isBundle && typeof summarizeBundleByUnit === 'function' ? summarizeBundleByUnit(legs) : [];
  const bundleSubCnt = isBundle && typeof extractBundleSubItems === 'function' ? extractBundleSubItems(legs).length : 0;
  const multiUnitSums = isMultiBatch ? summarizeMultiBatchByUnit(legs) : [];
  const valsHtml = isBundle
    ? `<div class="tx-pair-vals">${bundleUnitSums.map(us => {
        const sig = us.u === 'irr' ? isSignificantMoney(us.sumSigned) : Math.abs(us.sumSigned) > 0;
        return sig
          ? `<b class="num ${us.sumSigned > 0 ? 'd' : 'c'}">${formatUnitAmount(us.sumSigned, us.u)}</b>`
          : `<b class="num zero">${escapeHtml(getUnitMeta(us.u)[1])}: تسویه</b>`;
      }).join('<span class="tx-pair-sep">·</span>')}</div><span class="kd">${toPersianDigits(bundleSubCnt)} ردیف</span>`
    : leg2
    ? `<div class="tx-pair-vals"><b class="num ${leg2.v > 0 ? 'd' : 'c'}">${formatUnitAmount(leg2.v, leg2.u)}</b><span class="tx-pair-sep">⇄</span><b class="num ${t.v > 0 ? 'd' : 'c'}">${formatUnitAmount(t.v, t.u)}</b></div>`
    : isMultiBatch
      ? (multiUnitSums.length === 1
          ? `<b class="num ${multiUnitSums[0].sumSigned > 0 ? 'd' : 'c'}">${formatUnitAmount(multiUnitSums[0].sumSigned, multiUnitSums[0].u)}</b><span class="kd">${toPersianDigits(legs.length)} مورد</span>`
          : `<div class="tx-pair-vals">${multiUnitSums.map(us => `<b class="num ${us.sumSigned > 0 ? 'd' : 'c'}">${formatUnitAmount(us.sumSigned, us.u)}</b>`).join('<span class="tx-pair-sep">+</span>')}</div><span class="kd">${toPersianDigits(legs.length)} مورد</span>`)
      : `<b class="num ${t.v > 0 ? 'd' : 'c'}">${formatUnitAmount(t.v, t.u)}</b>`;

  const hasMultiPieces = !!(t.d && Array.isArray(t.d.gp) && t.d.gp.length);
  const detLines = isBundle
    ? (typeof buildBundleDetailLines === 'function' ? buildBundleDetailLines(t, legs) : null)
    : (leg2 || isMultiBatch || hasMultiPieces)
      ? buildUnifiedDocDetailLines(t, leg2, isMultiBatch ? legs : null)
      : null;
  const detLineCls = ln => {
    if (ln.startsWith('دلیل ابطال:')) return 'det-vr';
    if (ln.startsWith('توضیح سند:') || ln.startsWith('توضیح:')) return 'det-note';
    if (ln.startsWith('اثر خالص سند:')) return 'det-bundle-net';
    if (/^[۰-۹0-9]+\)\s/.test(ln)) return 'det-bundle-item';
    if (ln.includes('معامله دوطرفه')) return 'det-duo-priv';
    return '';
  };
  const detHtml = detLines
    ? `<div class="tx-det-list">${detLines.map(ln => { const c = detLineCls(ln); return `<div${c ? ' class="' + c + '"' : ''}>${escapeHtml(ln)}</div>`; }).join('')}</div>`
    : (formatTxDescription(t) ? `<small class="det">${escapeHtml(formatTxDescription(t))}</small>` : '') +
      (t.n ? `<div class="det-note">توضیح: ${escapeHtml(t.n)}</div>` : '');

  const labId = (t.d && t.d.g && !t.d.adj) ? t.id : (leg2 && leg2.d && leg2.d.g && !leg2.d.adj ? leg2.id : 0);
  const actsHtml = t.void
    ? `<button type="button" class="sm" onclick="openViewTransactionModal(${t.id})">مشاهده</button><button type="button" class="ok sm" onclick="toggleVoidTransaction(${t.id})">بازگردانی به کارنامه</button><button type="button" class="sm badf" onclick="permanentlyDeleteTransaction(${t.id})">حذف کامل</button>`
    : `<button type="button" class="sm" onclick="openViewTransactionModal(${t.id})">مشاهده</button>${canE ? `<button type="button" class="sm" onclick="editTransaction(${t.id})">ویرایش</button>` : ''}<button type="button" class="sm" onclick="editTransactionDateAndNote(${t.id})">تاریخ و توضیح</button><button type="button" class="sm bad" onclick="toggleVoidTransaction(${t.id})">ابطال</button>${labId ? `<button type="button" class="sm" onclick="adjustGoldLabPurity(${labId})">اصلاح آزمایش</button>` : ''}`;

  const leftAct = t.void ? 'بازگردانی' : (canE ? 'ویرایش' : 'تاریخ / توضیح');
  const rightAct = t.void ? 'حذف کامل' : 'ابطال';
  const kindBadgeCls = isBundle ? 'k-bundle' : ('k-' + (t.k || 'x'));
  const kindBadgeLbl = isBundle ? TX_LABELS.bundle : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'));
  return `<div class="swipe-slot tx-slot sw-danger">
    <div class="swipe-bg" aria-hidden="true">
      <div class="swipe-act r">${leftAct}</div>
      <div class="swipe-act l">${rightAct}</div>
    </div>
    <div class="tx swipe-card${t.void ? ' v' : ''}" data-txid="${t.id}" data-pid="${t.p}" data-editable="${canE ? 1 : 0}" data-void="${t.void ? 1 : 0}"><div class="r1">${valsHtml}<span class="kd ${kindBadgeCls}">${kindBadgeLbl}</span>${t.void ? '<span class="kd k-void">باطل‌شده</span>' : ''}<span class="doc-no num">سند ${escapeHtml(formatTxDocNumber(t))}</span><small>${formatJalaliDateTime(t.t)}</small></div>${detHtml}${obHtml}${aft}<div class="acts">${actsHtml}</div></div>
  </div>`;
};

function renderPersonView() {
  const p = LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID), b = getPersonBalance(ACTIVE_PERSON_ID);
  const activeRaw = LEDGER_STATE.tx.filter(t => t.p === ACTIVE_PERSON_ID && !t.void).sort((a, b2) => b2.t - a.t || b2.id - a.id);
  const voidRaw = LEDGER_STATE.tx.filter(t => t.p === ACTIVE_PERSON_ID && t.void).sort((a, b2) => b2.t - a.t || b2.id - a.id);
  const activeDocs = groupUnifiedDocuments(activeRaw);
  const voidDocs = groupUnifiedDocuments(voidRaw);
  const OB = computeOpenObligations(ACTIVE_PERSON_ID), AF = buildTxAfterBalanceMap(ACTIVE_PERSON_ID);
  const obPend = p.ob && p.ob.st === 'pending';
  const obZero = p.ob && p.ob.st === 'zero';
  const obRows = LEDGER_STATE.tx.filter(t => t.p === ACTIVE_PERSON_ID && !t.void && t.k === 'open');
  const obActiveCnt = obRows.length;
  const roleLbl = getPersonRoleLabel(p.role);
  const infoBits = [];
  if (p.biz) infoBits.push('واحد صنفی: ' + p.biz);
  if (p.ph) infoBits.push('تماس: ' + toPersianDigits(p.ph));
  if (p.nc) infoBits.push('کدملی: ' + toPersianDigits(p.nc));

  if (PERSON_TAB === 'void') PERSON_TAB = 'tools';
  const tabs = `<div class="subtabs">
    <button type="button" class="${PERSON_TAB === 'ops' ? 'on' : ''}" onclick="PERSON_TAB='ops';renderApp()">حساب و عملیات</button>
    <button type="button" class="${PERSON_TAB === 'ob' ? 'on' : ''}" onclick="PERSON_TAB='ob';renderApp()">مانده اول دوره${obPend ? ' ●' : ''}</button>
    <button type="button" class="${PERSON_TAB === 'tx' ? 'on' : ''}" onclick="PERSON_TAB='tx';renderApp()">کارنامه (${formatNum(activeDocs.length)})</button>
    <button type="button" class="${PERSON_TAB === 'tools' ? 'on' : ''}" onclick="PERSON_TAB='tools';renderApp()">ابزار حساب${voidDocs.length ? ` (${formatNum(voidDocs.length)})` : ''}</button>
  </div>`;

  let body = '';
  if (PERSON_TAB === 'ops') {
    body = `<div class="mob-scroll">
      <div class="person-ops-grid">
        <div class="card">
          <div class="top" style="margin-bottom:4px">
            <div class="lbl" style="margin:0">وضعیت حساب${obZero && !obActiveCnt ? ' <small>(حساب صفر)</small>' : obActiveCnt ? ` <small>(${formatNum(obActiveCnt)} نماد اول دوره)</small>` : ''}</div>
            <button type="button" class="sm" onclick="openEditPersonView(${p.id})">ویرایش مشخصات</button>
          </div>
          <div class="pcard-meta" style="margin-bottom:6px">
            ${roleLbl ? `<span class="role-tag" data-role="${escapeHtml(p.role)}">${escapeHtml(roleLbl)}</span>` : '<span class="role-tag" data-role="none">بدون نقش</span>'}
            ${infoBits.map(bit => `<span class="num">${escapeHtml(bit)}</span>`).join('')}
          </div>
          ${p.note ? `<small style="display:block;margin-bottom:4px;color:var(--mut)">توضیح: ${escapeHtml(p.note)}</small>` : ''}${renderBalanceRowsHtml(b)}${renderValuationSummaryHtml(b)}${renderLegendHtml()}<button class="pri wide" onclick="openPersonStatement(${ACTIVE_PERSON_ID})">صورت‌حساب</button>
        </div>
        <div class="card"><div class="lbl">ثبت تراکنش</div><div class="row4">${['buy', 'sell', 'recv', 'pay'].map(m => `<button class="${TX_BTN_CLASSES[m]}" onclick="openTransactionForm('${m}',${ACTIVE_PERSON_ID},'person')">${TX_LABELS[m]}</button>`).join('')}</div><div class="duo" style="margin-top:8px"><button class="${TX_BTN_CLASSES.tr}" onclick="openTransactionForm('tr',${ACTIVE_PERSON_ID},'person')">${TX_LABELS.tr}</button><button class="${TX_BTN_CLASSES.cv}" onclick="openTransactionForm('cv',${ACTIVE_PERSON_ID},'person')">${TX_LABELS.cv}</button></div></div>
      </div>
    </div>`;
  } else if (PERSON_TAB === 'ob') {
    const obListHTML = obRows.length
      ? obRows.map(t => `<div class="r"><span><b class="num ${t.v > 0 ? 'd' : 'c'}">${formatUnitAmount(t.v, t.u)}</b> <small>${formatBalanceDirection(t.v)}</small></span><small>${formatJalaliIso(t.t)}</small></div>`).join('')
      : (obZero
          ? '<p class="hint">وضعیت فعلی: حساب صفر (بدون بدهی یا طلب اول دوره).</p>'
          : '<p class="hint">هنوز مانده اول دوره‌ای برای این شخص ثبت نشده است.</p>');
    body = `<div class="mob-scroll">
      <div class="card"${obPend ? ' style="border-color:var(--w)"' : ''}>
        <div class="top" style="margin-bottom:4px">
          <div class="lbl" style="margin:0">مانده اول دوره «${escapeHtml(p.name)}»</div>
          <small class="${obPend ? 'w' : 'd'}">${obPend ? '● در انتظار تکمیل' : (obActiveCnt ? `${formatNum(obActiveCnt)} نماد فعال` : (obZero ? 'حساب صفر' : 'ثبت‌نشده'))}</small>
        </div>
        ${obListHTML}
        <button class="pri wide" style="margin-top:8px" onclick="openOpeningBalanceView(${ACTIVE_PERSON_ID},'person')">${obPend ? 'تکمیل مانده اول دوره یا حساب صفر' : (obActiveCnt || obZero ? 'مشاهده / ویرایش مانده اول دوره' : 'ثبت مانده اول دوره')}</button>
        <small class="hint">برای تغییر مانده اول دوره نمادهای قبلی، تأیید دومرحله‌ای انجام می‌شود.</small>
      </div>
    </div>`;
  } else if (PERSON_TAB === 'tx') {
    body = `<div class="mob-scroll">
      ${renderOpenObligationsCard(OB)}
      <div class="top" style="margin:2px 0 6px"><h3 style="margin:0">کارنامه تراکنش‌ها</h3><small>${formatNum(activeDocs.length)} سند</small></div>
      ${activeDocs.length ? '<div class="swipe-hint">سوایپ به چپ: ویرایش · سوایپ به راست: ابطال و انتقال به «اسناد باطل‌شده» در ابزار حساب</div>' : ''}
      <div class="tx-grid">${activeDocs.slice(0, TX_PAGE_LIMIT).map(doc => renderTransactionCard(doc, OB.rem, AF)).join('') || '<div class="card"><small>تراکنش فعالی ثبت نشده.</small></div>'}</div>
      ${activeDocs.length > TX_PAGE_LIMIT ? `<button class="wide" onclick="TX_PAGE_LIMIT+=40;renderApp()">نمایش ۴۰ سند دیگر (${formatNum(activeDocs.length - TX_PAGE_LIMIT)} مانده)</button>` : ''}
    </div>`;
  } else {
    body = `<div class="mob-scroll">
      <div class="card"><div class="lbl">ابزار و مدیریت حساب «${escapeHtml(p.name)}»</div>
        <div class="duo">
          <button onclick="printCurrentPage()">چاپ کارنامه</button>
          <button onclick="showTextModal(buildPersonShareSummary())">متن برای ارسال</button>
          <button onclick="openEditPersonView(${p.id})">ویرایش مشخصات و نقش</button>
          ${p.lockTs > 0
            ? `<button onclick="clearPersonSettlementLock(${p.id})">باز کردن قفل تسویه (${toPersianDigits(formatJalaliIso(p.lockTs))})</button>`
            : `<button onclick="setPersonSettlementLock(${p.id})">قفل تاریخ تسویه حساب</button>`}
          ${p.arch ? `<button onclick="unarchivePerson(${p.id});navigateTo('person')">بازگردانی از بایگانی</button>` : '<button onclick="archiveActivePerson()">بایگانی شخص</button>'}
        </div>
        <button class="bad wide" style="margin-top:8px" onclick="deleteActivePerson()">حذف کامل شخص</button>
      </div>
      <div class="card">
        <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">اسناد باطل‌شده</div><small>${formatNum(voidDocs.length)} سند</small></div>
        <div class="callout" style="margin-bottom:8px"><small>اسناد باطل‌شده در مانده حساب شخص تأثیری ندارند. می‌توانید هر سند را به «کارنامه» بازگردانید یا به‌صورت کامل و همیشگی حذف کنید.</small></div>
        ${voidDocs.length ? '<div class="swipe-hint">سوایپ به چپ: بازگردانی به کارنامه · سوایپ به راست: حذف کامل</div>' : ''}
        <div class="tx-grid">${voidDocs.slice(0, TX_VOID_LIMIT).map(doc => renderTransactionCard(doc, OB.rem, AF)).join('') || '<small>سند باطل‌شده‌ای برای این شخص وجود ندارد.</small>'}</div>
        ${voidDocs.length > TX_VOID_LIMIT ? `<button class="wide" style="margin-top:8px" onclick="TX_VOID_LIMIT+=40;renderApp()">نمایش ۴۰ سند باطل‌شده دیگر (${formatNum(voidDocs.length - TX_VOID_LIMIT)} مانده)</button>` : ''}
      </div>
    </div>`;
  }

  return `<div class="mob-pane"><div class="top"><button class="sm" onclick="goBackOneStep(false)">بازگشت</button><h2>${escapeHtml(p.name)}${p.arch ? ' <small>(بایگانی)</small>' : ''}${p.lockTs > 0 ? ` <span class="lock-badge">🔒 قفل تا ${toPersianDigits(formatJalaliIso(p.lockTs))}</span>` : ''}</h2></div>${tabs}${body}</div>`;
}

function printCurrentPage() { window.print(); }

function renderStatementSideList(sign) {
  const rows = [], totals = {};
  LEDGER_STATE.people.forEach(p => {
    const b = getPersonBalance(p.id), l = LEDGER_STATE.units.map(u => u[0]).filter(k => b[k] && (sign > 0 ? b[k] > 0 : b[k] < 0));
    if (l.length) {
      l.forEach(k => { totals[k] = (totals[k] || 0) + b[k]; });
      rows.push(`<div class="r"><span><b>${escapeHtml(p.name)}</b>${p.arch ? ' <small>(بایگانی)</small>' : ''}<br><span class="num">${l.map(k => formatUnitAmount(b[k], k)).join(' + ')}</span></span><span class="cards" style="margin:0"><button class="pri sm" onclick="navigateTo('person',${p.id})">حساب</button><button class="sm" onclick="openPersonStatement(${p.id})">صورتحساب</button></span></div>`);
    }
  });
  return rows.length ? rows.join('') + `<div class="r tot"><span>جمع</span><span class="num">${Object.keys(totals).map(k => formatUnitAmount(totals[k], k)).join(' + ')}</span></div>` + renderWeightSummaryHtml(totals) + (typeof renderSilverWeightSummaryHtml === 'function' ? renderSilverWeightSummaryHtml(totals) : '') + renderValuationSummaryHtml(totals) : '<small>موردی نیست.</small>';
}

let STATEMENT_BALANCE_ONLY = false;
let STMT_TAB_BALANCE_ONLY = false;
let INSTANT_BAL_ONLY_NONZERO = false;
let INSTANT_BAL_RECENT_COUNT = 0;
let STMT_SELECTED_PID = 0;
let STMT_PERSON_QUERY = '';

function toggleStatementBalanceOnly() {
  STATEMENT_BALANCE_ONLY = !STATEMENT_BALANCE_ONLY;
  renderApp();
}

function toggleStatementTabBalanceOnly() {
  STMT_TAB_BALANCE_ONLY = !STMT_TAB_BALANCE_ONLY;
  if (STMT_TAB_BALANCE_ONLY && STMT_SELECTED_PID && !LEDGER_STATE.people.find(x => x.id === STMT_SELECTED_PID)) {
    STMT_SELECTED_PID = 0;
  }
  renderApp();
}

function toggleInstantBalNonZero() {
  INSTANT_BAL_ONLY_NONZERO = !INSTANT_BAL_ONLY_NONZERO;
  renderApp();
}

function setInstantBalRecentCount(n) {
  const v = [0, 5, 10, 20].includes(+n) ? +n : 0;
  INSTANT_BAL_RECENT_COUNT = v;
  renderApp();
}

function renderInstantBalToggleHtml(isOn, onclickExpr) {
  return `<button type="button" class="stmt-bal-tog${isOn ? ' on' : ''}" role="switch" aria-checked="${isOn ? 'true' : 'false'}" onclick="${onclickExpr}">
    <span class="stmt-bal-info">
      <span class="stmt-bal-title">حالت مانده حساب لحظه‌ای</span>
      <small class="stmt-bal-sub">${isOn ? 'فعال — نمایش و خروجی مانده لحظه‌ای فعلی' : 'غیرفعال — برای دریافت مانده لحظه‌ای بزنید'}</small>
    </span>
    <span class="stmt-bal-state">
      <span class="stmt-bal-badge">${isOn ? '● فعال' : 'غیرفعال'}</span>
      <span class="stmt-bal-switch" aria-hidden="true"><span class="stmt-bal-knob"></span></span>
    </span>
  </button>`;
}

function renderInstantBalanceOptionsBar() {
  const recentDefs = [
    [0, 'بدون معامله'],
    [5, '۵ معامله آخر'],
    [10, '۱۰ معامله آخر'],
    [20, '۲۰ معامله آخر']
  ];
  return `<div class="inst-opts-bar">
    <div class="inst-opts-row">
      <button type="button" class="inst-nz-btn${INSTANT_BAL_ONLY_NONZERO ? ' on' : ''}" role="switch" aria-checked="${INSTANT_BAL_ONLY_NONZERO ? 'true' : 'false'}" onclick="toggleInstantBalNonZero()">
        <span>فقط نمایش موارد دارای مانده (بدهکار / بستانکار)</span>
        <span class="inst-nz-pill">${INSTANT_BAL_ONLY_NONZERO ? '● فعال — بدون تسویه‌شده‌ها' : 'خاموش — همه کالاها'}</span>
      </button>
    </div>
    <div class="inst-opts-recent">
      <span class="inst-opts-lbl">افزودن معاملات آخر با جزئیات به خروجی:</span>
      <div class="inst-recent-chips">${recentDefs.map(([n, lbl]) => `<button type="button" class="chip${INSTANT_BAL_RECENT_COUNT === n ? ' on' : ''}" onclick="setInstantBalRecentCount(${n})">${lbl}</button>`).join('')}</div>
    </div>
  </div>`;
}

function selectStatementPerson(pid) {
  STMT_SELECTED_PID = pid;
  STMT_PERSON_QUERY = '';
  renderApp();
}

function filterStatementPeopleList() {
  const el = byId('stmt_pl');
  if (!el) return;
  el.innerHTML = buildCategorizedPeopleHtml({
    query: STMT_PERSON_QUERY,
    selectedId: STMT_SELECTED_PID,
    onSelect: id => `selectStatementPerson(${id})`
  });
}

function renderStatementView() {
  if (STMT_TAB_BALANCE_ONLY) {
    const p = STMT_SELECTED_PID ? LEDGER_STATE.people.find(x => x.id === STMT_SELECTED_PID) : null;
    if (!p) STMT_SELECTED_PID = 0;
    const togBtn = renderInstantBalToggleHtml(true, 'toggleStatementTabBalanceOnly()');
    if (!p) {
      ACTIVE_REPORT_DOC = null;
      const listHtml = buildCategorizedPeopleHtml({
        query: STMT_PERSON_QUERY,
        selectedId: 0,
        onSelect: id => `selectStatementPerson(${id})`
      });
      return `<div class="mob-pane">
        <div class="top"><h2>صورتحساب</h2>${renderLegendHtml()}</div>
        ${togBtn}
        <div class="card" style="display:flex;flex-direction:column;flex:1;min-height:0">
          <div class="lbl">انتخاب شخص برای دریافت مانده حساب لحظه‌ای</div>
          <input id="stmt_ps" value="${escapeHtml(STMT_PERSON_QUERY)}" placeholder="جستجوی نام، واحد صنفی، تماس یا کدملی…" oninput="STMT_PERSON_QUERY=this.value;filterStatementPeopleList()" style="margin-bottom:8px">
          <div class="pp-list step1-list" id="stmt_pl">${listHtml}</div>
        </div>
      </div>`;
    }
    const m = buildPersonInstantBalanceReport(p.id);
    ACTIVE_REPORT_DOC = {
      m: () => buildPersonInstantBalanceReport(p.id),
      name: () => 'مانده-حساب-' + p.name + '_' + getTodayJalali().replace(/\//g, '-'),
      meta: () => ({
        title: 'مانده حساب لحظه‌ای',
        person: p.name,
        range: 'لحظه‌ای — ' + formatJalaliFull(Date.now()) + ' ساعت ' + toPersianDigits(formatTimeHm(Date.now()))
      })
    };
    return `<div class="mob-pane">
      <div class="top"><h2>مانده حساب — ${escapeHtml(p.name)}</h2><button type="button" class="sm" onclick="STMT_SELECTED_PID=0;renderApp()">تغییر شخص</button></div>
      ${togBtn}
      ${renderInstantBalanceOptionsBar()}
      ${renderExportToolbarHtml()}
      <div class="mob-scroll">${renderLegendHtml()}${renderReportHtml(m)}</div>
    </div>`;
  }

  if (STATEMENT_TAB === 'aging' && typeof buildDebtAgingReportDoc === 'function') {
    const af = (typeof STMT_AGING_FILTER === 'string' && STMT_AGING_FILTER) ? STMT_AGING_FILTER : 'all';
    ACTIVE_REPORT_DOC = {
      m: () => buildDebtAgingReportDoc(af),
      name: () => 'سن-بدهی-و-پیگیری_' + getTodayJalali().replace(/\//g, '-'),
      meta: () => ({
        title: 'گزارش سن بدهی و پیگیری',
        person: `همه بدهکاران (${getActiveShop().name})`,
        range: `وضعیت فعلی تا ${formatJalaliText(Date.now())}`
      })
    };
  } else {
    ACTIVE_REPORT_DOC = {
      m: buildAllBalancesReport,
      name: () => 'صورتحساب-کل_' + getTodayJalali().replace(/\//g, '-'),
      meta: () => ({
        title: 'صورتحساب مانده حساب‌ها',
        person: `همه اشخاص (${getActiveShop().name})`,
        range: `وضعیت فعلی تا ${formatJalaliText(Date.now())}`
      })
    };
  }
  return `<div class="mob-pane">
    <div class="top"><h2>صورتحساب</h2>${renderLegendHtml()}</div>
    ${renderInstantBalToggleHtml(false, 'toggleStatementTabBalanceOnly()')}
    ${renderExportToolbarHtml()}
    <div class="subtabs">
      <button type="button" class="${STATEMENT_TAB === 'debtors' ? 'on' : ''}" onclick="STATEMENT_TAB='debtors';renderApp()">بدهکاران (طلب ما)</button>
      <button type="button" class="${STATEMENT_TAB === 'creditors' ? 'on' : ''}" onclick="STATEMENT_TAB='creditors';renderApp()">بستانکاران (بدهی ما)</button>
      <button type="button" class="${STATEMENT_TAB === 'aging' ? 'on' : ''}" onclick="STATEMENT_TAB='aging';renderApp()">سن بدهی و پیگیری</button>
    </div>
    <div class="mob-scroll">
      ${STATEMENT_TAB === 'debtors'
        ? `<div class="card"><h3 class="d">بدهکاران <small>(به ما بدهکارند)</small></h3>${renderStatementSideList(1)}</div>`
        : STATEMENT_TAB === 'creditors'
          ? `<div class="card"><h3 class="c">بستانکاران <small>(ما به آن‌ها بدهکاریم)</small></h3>${renderStatementSideList(-1)}</div>`
          : renderStatementAgingBody()}
    </div>
  </div>`;
}

let STMT_AGING_FILTER = 'all';

function openDebtFollowupDialog(pid) {
  if (typeof buildDebtFollowupText !== 'function') return;
  const txt = buildDebtFollowupText(pid);
  if (!txt) return;
  const p = LEDGER_STATE.people.find(x => x.id === pid);
  const modal = document.createElement('div');
  modal.className = 'mo';
  const closeModal = () => { modal.remove(); syncHostNavDepth(); };
  modal._onBack = closeModal;
  modal.innerHTML = `<div class="md">
    <div class="top" style="margin-bottom:6px">
      <b style="font-size:15.5px">متن یادآوری تسویه — ${escapeHtml(p ? p.name : '')}</b>
    </div>
    <textarea readonly style="min-height:170px;font-size:13.5px;line-height:1.7">${escapeHtml(txt)}</textarea>
    <p class="hint" style="margin:6px 0">این پیام بدون هیچ اطلاعات محرمانه‌ای برای ارسال مستقیم به مشتری آماده شده است.</p>
    <div class="row">
      <button type="button" class="pri" id="df_cp" style="flex:1">کپی متن</button>
      <button type="button" id="df_sh">اشتراک‌گذاری</button>
      <button type="button" id="df_cl">بستن</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
  syncHostNavDepth();
  modal.querySelector('#df_cp').onclick = () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(() => toast('✔ متن پیگیری کپی شد', 'ok')).catch(() => showTextModal(txt));
    } else showTextModal(txt);
  };
  modal.querySelector('#df_sh').onclick = () => shareTextNative('یادآوری مانده حساب', txt);
  modal.querySelector('#df_cl').onclick = closeModal;
}

function renderStatementAgingBody() {
  if (typeof computeDebtAgingReport !== 'function') return '<div class="card"><small>بخش سن بدهی در دسترس نیست.</small></div>';
  const rep = computeDebtAgingReport('all');
  const bf = rep.buckets[STMT_AGING_FILTER] ? STMT_AGING_FILTER : 'all';
  const shownRows = bf === 'all' ? rep.rows : rep.buckets[bf].rows;
  const kpiCards = rep.order.slice().reverse().map(k => {
    const b = rep.buckets[k];
    const active = bf === k;
    return `<button type="button" class="aging-kpi ${b.tone}${active ? ' on' : ''}" onclick="STMT_AGING_FILTER='${active ? 'all' : k}';renderApp()">
      <small>${escapeHtml(b.short)}</small>
      <b class="num">${toPersianDigits(b.count)} نفر</b>
      ${b.irrEst > 0 ? `<small class="num">≈ ${formatUnitAmount(b.irrEst, 'irr')}</small>` : '<small>بدون نرخ روز</small>'}
    </button>`;
  }).join('');

  const listHtml = shownRows.length
    ? shownRows.map(r => {
        const ageTxt = r.daysIdle >= 999 ? 'بدون گردش' : `${toPersianDigits(r.daysIdle)} روز`;
        return `<div class="aging-row">
          <div class="aging-row-top">
            <div>
              <b style="font-size:15px">${escapeHtml(r.name)}</b>
              <span class="aging-tag b${r.bucket}" style="margin-inline-start:6px">${ageTxt}</span>
            </div>
            <small class="num">آخرین گردش: ${toPersianDigits(r.lastJalali)}</small>
          </div>
          <div class="num d" style="font-size:13.5px;font-weight:700">${escapeHtml(r.summaryText)}</div>
          <div class="acts" style="margin-top:2px">
            <button type="button" class="sm pri" onclick="openDebtFollowupDialog(${r.pid})">متن پیگیری</button>
            <button type="button" class="sm" onclick="openPersonStatement(${r.pid})">صورتحساب</button>
            <button type="button" class="sm" onclick="navigateTo('person',${r.pid})">پرونده</button>
          </div>
        </div>`;
      }).join('')
    : '<small>بدهکاری در این بازه زمانی وجود ندارد.</small>';

  return `<div class="aging-grid">${kpiCards}</div>
    <div class="card">
      <div class="top" style="margin-bottom:6px">
        <h3 style="margin:0">فهرست پیگیری مطالبات (${toPersianDigits(shownRows.length)} نفر)</h3>
        ${bf !== 'all' ? `<button type="button" class="sm" onclick="STMT_AGING_FILTER='all';renderApp()">نمایش همه</button>` : ''}
      </div>
      ${listHtml}
    </div>`;
}

function openPersonStatement(id) {
  REPORT_PERIODS.pst.k = 'all';
  REPORT_PERIODS.pst.a = null;
  STATEMENT_BALANCE_ONLY = false;
  navigateTo('pst', id);
}

const formatDateRangeSuffix = (a, b) => (formatJalaliIso(a) + '_' + formatTimeHm(a).replace(':', '-') + '_تا_' + formatJalaliIso(b) + '_' + formatTimeHm(b).replace(':', '-')).replace(/\//g, '-');

function renderPersonStatementView() {
  const p = LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID);
  if (!p) return '<div class="card"><small>شخص مورد نظر پیدا نشد.</small></div>';
  const togBtn = renderInstantBalToggleHtml(STATEMENT_BALANCE_ONLY, 'toggleStatementBalanceOnly()');

  if (STATEMENT_BALANCE_ONLY) {
    const m = buildPersonInstantBalanceReport(ACTIVE_PERSON_ID);
    ACTIVE_REPORT_DOC = {
      m: () => buildPersonInstantBalanceReport(ACTIVE_PERSON_ID),
      name: () => 'مانده-حساب-' + p.name + '_' + getTodayJalali().replace(/\//g, '-'),
      meta: () => ({
        title: 'مانده حساب لحظه‌ای',
        person: p.name,
        range: 'لحظه‌ای — ' + formatJalaliFull(Date.now()) + ' ساعت ' + toPersianDigits(formatTimeHm(Date.now()))
      })
    };
    return `<div class="mob-pane"><div class="top"><button class="sm" onclick="goBackOneStep(false)">بازگشت</button><h2>مانده حساب — ${escapeHtml(p.name)}</h2></div>${togBtn}${renderInstantBalanceOptionsBar()}${renderExportToolbarHtml(ACTIVE_PERSON_ID)}<div class="mob-scroll">${renderLegendHtml()}${renderReportHtml(m)}</div></div>`;
  }

  const o = REPORT_PERIODS.pst, r = getPeriodRange(o), m = buildPersonStatementReport(ACTIVE_PERSON_ID, r[0], r[1]);
  ACTIVE_REPORT_DOC = {
    m: () => { const q = getPeriodRange(REPORT_PERIODS.pst); return buildPersonStatementReport(ACTIVE_PERSON_ID, q[0], q[1]); },
    name: () => { const q = getPeriodRange(REPORT_PERIODS.pst); return 'صورتحساب-' + p.name + '_' + (o.k === 'all' ? 'همه-تراکنش‌ها_تا-' + getTodayJalali().replace(/\//g, '-') : formatDateRangeSuffix(q[0], q[1])); },
    meta: () => {
      const q = getPeriodRange(REPORT_PERIODS.pst);
      let rangeTxt;
      if (REPORT_PERIODS.pst.k === 'all') {
        const pTx = LEDGER_STATE.tx.filter(t => t.p === ACTIVE_PERSON_ID && !t.void);
        const minT = pTx.length ? getMinMaxTimestamps(pTx).first || Date.now() : Date.now();
        rangeTxt = `از ${formatJalaliText(minT)} تا ${formatJalaliText(Date.now())} (همه تراکنش‌ها)`;
      } else {
        rangeTxt = `از ${formatJalaliText(q[0])} تا ${formatJalaliText(q[1])}`;
      }
      return {
        title: 'صورت‌حساب',
        person: p.name,
        range: rangeTxt
      };
    }
  };
  return `<div class="mob-pane"><div class="top"><button class="sm" onclick="goBackOneStep(false)">بازگشت</button><h2>صورتحساب — ${escapeHtml(p.name)}</h2></div>${togBtn}${renderPeriodSelectorBar('pst', true)}${renderExportToolbarHtml(ACTIVE_PERSON_ID)}<div class="mob-scroll">${renderLegendHtml()}${renderReportHtml(m)}</div></div>`;
}

function renderPeriodSelectorBar(w, all) {
  const o = REPORT_PERIODS[w], r = getPeriodRange(o);
  const kb = (k, n) => `<button class="opt${o.k === k ? ' on' : ''}" onclick="setPeriodPreset('${w}','${k}')">${n}</button>`;
  return `<div class="card period-card"><div class="cards g4">${kb('day', 'روزانه')}${kb('week', 'هفتگی')}${kb('month', 'ماهانه')}${kb('custom', 'دلخواه')}</div>${all ? `<div class="cards" style="margin-bottom:0">${kb('all', 'همه تراکنش‌ها (از ابتدا تا امروز)')}</div>` : ''}
  ${o.k === 'all' ? '' : `<div class="row period-step-row" style="flex-wrap:nowrap"><button class="sm" onclick="stepReportPeriod('${w}',-1)">قبلی</button><div class="eq num" style="flex:1;text-align:center;line-height:1.45">${formatPeriodLabel(r[0], r[1])}</div><button class="sm" onclick="stepReportPeriod('${w}',1)">بعدی</button></div>`}
  ${o.k === 'custom' ? `<div class="duo">${renderDateFieldHtml('pa_' + w, 'از تاریخ', formatJalaliIso(o.ca))}${renderTextFieldHtml('pt_' + w, 'شروع', 'type="time" value="' + formatTimeHm(o.ca) + '"', 'n')}</div><div class="duo">${renderDateFieldHtml('pb_' + w, 'تا تاریخ', formatJalaliIso(o.cb))}${renderTextFieldHtml('pe_' + w, 'پایان', 'type="time" value="' + formatTimeHm(o.cb) + '"', 'n')}</div><button class="pri wide" onclick="applyCustomPeriod('${w}')">اعمال بازه</button>` : ''}</div>`;
}

let REPORT_TAB = 'per';
let TX_SEARCH_FILTER = { name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };

function matchJalaliDate(ts, queryStr) {
  const nd = toLatinDigits(queryStr).trim().replace(/[-.]/g, '/');
  if (!nd) return true;
  const dStr = formatJalaliIso(ts);
  if (dStr.includes(nd)) return true;
  const parts = nd.split('/').filter(Boolean);
  const dParts = dStr.split('/');
  if (parts.length >= 1 && parts.length <= 3 && parts.every(x => /^\d+$/.test(x))) {
    if (parts.length === 3) {
      const parsed = parseJalaliDate(nd);
      if (parsed) return formatJalaliIso(parsed) === dStr;
    }
    return parts.every((seg, idx) => +seg === +dParts[idx]);
  }
  return false;
}

function filterTransactions(q) {
  q = q || TX_SEARCH_FILTER;
  const rawQ = String(q.name || '').trim();
  const nq = normalizeSearchText(rawQ);
  const ndoc = normalizeSearchText(q.doc || '');
  const roleF = q.role || 'all';
  const fromStr = String(q.from || '').trim();
  const toStr = String(q.to || '').trim();
  const tsA = fromStr ? parseJalaliDateTime(fromStr, '00:00', 0) : 0;
  const tsB = toStr ? parseJalaliDateTime(toStr, '23:59', 1) : Infinity;
  const badFrom = !!(fromStr && !tsA);
  const badTo = !!(toStr && !tsB);
  if (badFrom || badTo) {
    const dateErr = (badFrom && badTo) ? 'تاریخ شروع و پایان نامعتبر است.' : badFrom ? 'تاریخ «از» نامعتبر است.' : 'تاریخ «تا» نامعتبر است.';
    return { items: [], stats: { count: 0, buyIrr: 0, sellIrr: 0, goldG: 0, silverG: 0 }, dateErr };
  }
  if (tsA && isFinite(tsB) && tsA > tsB) {
    return { items: [], stats: { count: 0, buyIrr: 0, sellIrr: 0, goldG: 0, silverG: 0 }, dateErr: 'تاریخ «از» نمی‌تواند بعد از تاریخ «تا» باشد.' };
  }
  const tp = q.type || 'all';
  const showV = !!q.showVoid;

  const peopleById = {};
  LEDGER_STATE.people.forEach(p => { peopleById[p.id] = p; });

  const primaryByG = {};
  const multiIrrGroups = {};
  const bundleGroups = {};
  LEDGER_STATE.tx.forEach(t => {
    if (!showV && t.void) return;
    if (t.g != null && ((t.u === 'irr' && t.d && t.d.it) || (t.k === 'cv' && !(t.d && t.d.lg) && t.d && t.d.tu) || (t.k === 'tr' && t.v < 0))) {
      primaryByG[t.g] = 1;
    }
  });
  LEDGER_STATE.tx.forEach(t => {
    if (!showV && t.void) return;
    if (t.g != null && typeof isBundleTx === 'function' && isBundleTx(t)) {
      const bk = 'bd|' + (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      if (!bundleGroups[bk]) bundleGroups[bk] = [];
      bundleGroups[bk].push(t);
      return;
    }
    if (t.g != null && primaryByG[t.g] && ((t.d && t.d.lg) || (t.k === 'tr' && t.v > 0))) return;
    const isBatchSearch = typeof isMultiBatchLeg === 'function' ? isMultiBatchLeg(t) : (typeof isMultiMoneyLeg === 'function' && isMultiMoneyLeg(t));
    if (isBatchSearch) {
      const gk = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
      if (!multiIrrGroups[gk]) multiIrrGroups[gk] = [];
      multiIrrGroups[gk].push(t);
    }
  });
  const bundlePrimaryIdByKey = {};
  const bundleLegsByPrimaryId = {};
  Object.keys(bundleGroups).forEach(bk => {
    const arr = bundleGroups[bk];
    arr.sort((a, b) => a.t - b.t || a.id - b.id);
    bundlePrimaryIdByKey[bk] = arr[0].id;
    bundleLegsByPrimaryId[arr[0].id] = arr;
  });
  const multiPrimaryIdByKey = {};
  const multiLegsByPrimaryId = {};
  Object.keys(multiIrrGroups).forEach(gk => {
    const arr = multiIrrGroups[gk];
    if (arr.length <= 1 || !arr.every(r => r.k === arr[0].k)) return;
    arr.sort((a, b) => a.t - b.t || a.id - b.id);
    multiPrimaryIdByKey[gk] = arr[0].id;
    multiLegsByPrimaryId[arr[0].id] = arr;
  });

  const leg2ByPrimaryId = {};
  const findPairedLeg2 = t => {
    if (!t || (t.d && t.d.adj) || t.g == null || !['buy', 'sell', 'cv'].includes(t.k)) return null;
    if (leg2ByPrimaryId[t.id] !== undefined) return leg2ByPrimaryId[t.id];
    const match = LEDGER_STATE.tx.find(x => x.id !== t.id && x.p === t.p && x.g === t.g && !!x.void === !!t.void && !(x.d && x.d.adj) && ((x.d && x.d.lg) || x.u !== 'irr')) || null;
    leg2ByPrimaryId[t.id] = match;
    return match;
  };

  const items = LEDGER_STATE.tx
    .filter(t => {
      if (!showV && t.void) return false;
      const isB = t.g != null && typeof isBundleTx === 'function' && isBundleTx(t);
      if (isB) {
        const bk = 'bd|' + (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
        if (bundlePrimaryIdByKey[bk] && t.id !== bundlePrimaryIdByKey[bk]) return false;
      } else {
        if (t.g != null && primaryByG[t.g] && ((t.d && t.d.lg) || (t.k === 'tr' && t.v > 0))) return false;
        const isBatchSearch = typeof isMultiBatchLeg === 'function' ? isMultiBatchLeg(t) : (typeof isMultiMoneyLeg === 'function' && isMultiMoneyLeg(t));
        if (isBatchSearch) {
          const gk = (t.p || 0) + '|' + (t.void ? 'v|' : 'a|') + t.g;
          if (multiPrimaryIdByKey[gk] && t.id !== multiPrimaryIdByKey[gk]) return false;
        }
      }
      const bLegs = isB ? (bundleLegsByPrimaryId[t.id] || [t]) : null;
      if (tp !== 'all') {
        if (isB) {
          if (tp !== 'bundle' && !bLegs.some(r => r.k === tp)) return false;
        } else if (t.k !== tp) return false;
      }
      if (ndoc) {
        const docStr = normalizeSearchText(t.doc || String(t.g || t.id));
        if (!docStr.includes(ndoc)) return false;
      }
      if (roleF && roleF !== 'all') {
        const p1 = peopleById[t.p];
        const p2 = t.d && t.d.to ? peopleById[t.d.to] : null;
        const p3 = t.d && t.d.from ? peopleById[t.d.from] : null;
        const p4 = t.d && t.d.linkP ? peopleById[t.d.linkP] : null;
        let hitRole = [p1, p2, p3, p4].some(px => px && (roleF === 'none' ? !isValidPersonRole(px.role) : px.role === roleF));
        if (!hitRole && roleF === 'lab') {
          const leg2 = findPairedLeg2(t);
          const mLegs = bLegs || multiLegsByPrimaryId[t.id] || null;
          const hasLabMeta = dObj => !!(dObj && ((dObj.g && dObj.g.lab) || (Array.isArray(dObj.gp) && dObj.gp.some(gp => gp && gp.lab))));
          hitRole = hasLabMeta(t.d) || (leg2 && hasLabMeta(leg2.d)) || (mLegs && mLegs.some(ml => hasLabMeta(ml.d)));
        }
        if (!hitRole) return false;
      }
      if (nq) {
        const pObj1 = peopleById[t.p];
        const pObj2 = t.d && t.d.to ? peopleById[t.d.to] : null;
        const pObj3 = t.d && t.d.from ? peopleById[t.d.from] : null;
        const pObj4 = t.d && t.d.linkP ? peopleById[t.d.linkP] : null;
        const leg2 = isB ? null : findPairedLeg2(t);
        const mLegs = bLegs || multiLegsByPrimaryId[t.id] || null;
        const hitPerson = [pObj1, pObj2, pObj3, pObj4].some(px => px && matchesPersonQuery(px, rawQ, 'profile', 'all'));
        const hasMetaQuery = dObj => !!(dObj && (
          (dObj.rf && normalizeSearchText(dObj.rf).includes(nq)) ||
          (dObj.pt && normalizeSearchText(dObj.pt).includes(nq)) ||
          (dObj.b && normalizeSearchText(dObj.b).includes(nq)) ||
          (dObj.ln && normalizeSearchText(dObj.ln).includes(nq)) ||
          (dObj.g && ((dObj.g.lab && normalizeSearchText(dObj.g.lab).includes(nq)) || (dObj.g.st && normalizeSearchText(dObj.g.st).includes(nq)))) ||
          (Array.isArray(dObj.gp) && dObj.gp.some(gp => gp && ((gp.st && normalizeSearchText(gp.st).includes(nq)) || (gp.lab && normalizeSearchText(gp.lab).includes(nq))))) ||
          (dObj.sb && Array.isArray(dObj.sb.items) && dObj.sb.items.some(sbIt => sbIt && sbIt.br && normalizeSearchText(sbIt.br).includes(nq)))
        ));
        const hitParty = hasMetaQuery(t.d) || (leg2 && hasMetaQuery(leg2.d)) || (mLegs && mLegs.some(ml => hasMetaQuery(ml.d)));
        const hitDoc = normalizeSearchText(t.doc || String(t.g || t.id)).includes(nq);
        const hitUnit = normalizeSearchText(getUnitMeta(t.u)[1]).includes(nq) || (leg2 && normalizeSearchText(getUnitMeta(leg2.u)[1]).includes(nq)) || (mLegs && mLegs.some(ml => normalizeSearchText(getUnitMeta(ml.u)[1]).includes(nq)));
        const hitNote = (t.n && normalizeSearchText(t.n).includes(nq)) || (isB && typeof buildBundleDetailLines === 'function' ? buildBundleDetailLines(t, bLegs).some(ln => normalizeSearchText(ln).includes(nq)) : normalizeSearchText(formatTxDescription(t, leg2, mLegs)).includes(nq));
        if (!hitPerson && !hitParty && !hitDoc && !hitUnit && !hitNote) return false;
      }
      if (q.dateText && !matchJalaliDate(t.t, q.dateText)) return false;
      if (tsA && t.t < tsA) return false;
      if (isFinite(tsB) && t.t > tsB) return false;
      return true;
    })
    .sort((a, b) => b.t - a.t || b.id - a.id);

  const txById = {};
  LEDGER_STATE.tx.forEach(x => { txById[x.id] = x; });
  const isSvU = k => k === 'ag' || k === 'agb' || k === 'agm';
  let buyIrr = 0, sellIrr = 0, goldMg = 0, silverMg = 0;
  items.forEach(t => {
    if (t.void) return;
    const bLegs = bundleLegsByPrimaryId[t.id];
    const mLegs = bLegs || multiLegsByPrimaryId[t.id];
    const unitRows = (mLegs && mLegs.length > 0) ? mLegs : [t];
    unitRows.forEach(row => {
      if (row.k === 'buy' && row.u === 'irr') buyIrr += Math.abs(row.v);
      if (row.k === 'sell' && row.u === 'irr') sellIrr += Math.abs(row.v);
      if (row.d && row.d.it === 'g') goldMg += row.d.q || 0;
      else if (row.d && row.d.tu === 'g') goldMg += row.d.tq || 0;
      else if (row.u === 'g' && !(row.d && row.d.lg)) {
        if (row.d && row.d.adj) {
          const parent = txById[row.d.adj];
          const dirSign = parent ? (parent.v < 0 ? -1 : 1) : (row.k === 'recv' ? -1 : 1);
          goldMg += dirSign * row.v;
        } else {
          goldMg += Math.abs(row.v);
        }
      }
      if (row.d && isSvU(row.d.it)) silverMg += row.d.q || 0;
      else if (row.d && isSvU(row.d.tu)) silverMg += (row.d.tq != null ? row.d.tq : (row.d.q || 0));
      else if (isSvU(row.u) && !(row.d && row.d.lg)) silverMg += Math.abs(row.v);
    });
  });

  return { items, stats: { count: items.length, buyIrr, sellIrr, goldG: goldMg, silverG: silverMg }, multiLegsByPrimaryId, bundleLegsByPrimaryId };
}

function renderSearchResults() {
  const el = byId('srch-res');
  if (!el) return;
  const { items, stats, dateErr, multiLegsByPrimaryId, bundleLegsByPrimaryId } = filterTransactions(TX_SEARCH_FILTER);
  if (dateErr) {
    el.innerHTML = `<div class="card"><small class="c">${escapeHtml(dateErr)} با دکمه تقویم انتخاب کنید یا با فرمت ۱۴۰۰/۰۱/۰۱ بنویسید.</small></div>`;
    return;
  }
  const shown = items.slice(0, 120);
  const kpi = `<div class="srch-sum">
    <div class="srch-kpi"><small>تراکنش‌های یافت‌شده</small><b class="num">${formatNum(stats.count)} مورد</b></div>
    ${stats.buyIrr ? `<div class="srch-kpi"><small>جمع خریدها</small><b class="num">${formatUnitAmount(stats.buyIrr, 'irr')}</b></div>` : ''}
    ${stats.sellIrr ? `<div class="srch-kpi"><small>جمع فروش‌ها</small><b class="num d">${formatUnitAmount(stats.sellIrr, 'irr')}</b></div>` : ''}
    ${stats.goldG ? `<div class="srch-kpi"><small>جمع وزن طلا (آبشده)</small><b class="num">${formatUnitAmount(stats.goldG, 'g')}</b></div>` : ''}
    ${stats.silverG ? `<div class="srch-kpi"><small>جمع وزن نقره</small><b class="num">${(stats.silverG / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></div>` : ''}
  </div>`;

  const detLineCls = ln => {
    if (ln.startsWith('دلیل ابطال:')) return 'det-vr';
    if (ln.startsWith('توضیح سند:') || ln.startsWith('توضیح:')) return 'det-note';
    if (ln.startsWith('اثر خالص سند:')) return 'det-bundle-net';
    if (/^[۰-۹0-9]+\)\s/.test(ln)) return 'det-bundle-item';
    return '';
  };

  const list = shown.map(t => {
    const bLegs = bundleLegsByPrimaryId ? (bundleLegsByPrimaryId[t.id] || null) : null;
    const isBundle = !!(bLegs && bLegs.length);
    const leg2 = (!isBundle && !(t.d && t.d.adj) && t.g != null && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv'))
      ? LEDGER_STATE.tx.find(x => x.id !== t.id && x.p === t.p && x.g === t.g && !!x.void === !!t.void && !(x.d && x.d.adj) && ((x.d && x.d.lg) || x.u !== 'irr'))
      : null;
    const mLegs = !isBundle && !leg2 && multiLegsByPrimaryId ? (multiLegsByPrimaryId[t.id] || null) : null;
    const isMultiBatch = !!(mLegs && mLegs.length > 1);
    const canE = !t.void && t.k !== 'bounce' && !(t.d && t.d.adj) && !((isBundle ? bLegs : isMultiBatch ? mLegs : [t]).some(r => r.d && r.d.bn));
    const bundleUnitSums = isBundle && typeof summarizeBundleByUnit === 'function' ? summarizeBundleByUnit(bLegs) : [];
    const bundleSubCnt = isBundle && typeof extractBundleSubItems === 'function' ? extractBundleSubItems(bLegs).length : 0;
    const multiUnitSums = isMultiBatch ? summarizeMultiBatchByUnit(mLegs) : [];
    const valsHtml = isBundle
      ? `<div class="tx-pair-vals">${bundleUnitSums.map(us => {
          const sig = us.u === 'irr' ? isSignificantMoney(us.sumSigned) : Math.abs(us.sumSigned) > 0;
          return sig
            ? `<b class="num ${us.sumSigned > 0 ? 'd' : 'c'}">${formatUnitAmount(us.sumSigned, us.u)}</b>`
            : `<b class="num zero">${escapeHtml(getUnitMeta(us.u)[1])}: تسویه</b>`;
        }).join('<span class="tx-pair-sep">·</span>')}</div><span class="kd">${toPersianDigits(bundleSubCnt)} ردیف</span>`
      : leg2
      ? `<div class="tx-pair-vals"><b class="num ${leg2.v > 0 ? 'd' : 'c'}">${formatUnitAmount(leg2.v, leg2.u)}</b><span class="tx-pair-sep">⇄</span><b class="num ${t.v > 0 ? 'd' : 'c'}">${formatUnitAmount(t.v, t.u)}</b></div>`
      : isMultiBatch
        ? (multiUnitSums.length === 1
            ? `<b class="num ${multiUnitSums[0].sumSigned > 0 ? 'd' : 'c'}">${formatUnitAmount(multiUnitSums[0].sumSigned, multiUnitSums[0].u)}</b><span class="kd">${toPersianDigits(mLegs.length)} مورد</span>`
            : `<div class="tx-pair-vals">${multiUnitSums.map(us => `<b class="num ${us.sumSigned > 0 ? 'd' : 'c'}">${formatUnitAmount(us.sumSigned, us.u)}</b>`).join('<span class="tx-pair-sep">+</span>')}</div><span class="kd">${toPersianDigits(mLegs.length)} مورد</span>`)
        : `<b class="num ${t.v > 0 ? 'd' : 'c'}">${formatUnitAmount(t.v, t.u)}</b>`;
    const hasMultiPieces = !!(t.d && Array.isArray(t.d.gp) && t.d.gp.length);
    const detLines = isBundle
      ? (typeof buildBundleDetailLines === 'function' ? buildBundleDetailLines(t, bLegs) : null)
      : (leg2 || isMultiBatch || hasMultiPieces)
        ? buildUnifiedDocDetailLines(t, leg2, isMultiBatch ? mLegs : null)
        : null;
    const detHtml = detLines
      ? `<div class="tx-det-list">${detLines.map(ln => { const c = detLineCls(ln); return `<div${c ? ' class="' + c + '"' : ''}>${escapeHtml(ln)}</div>`; }).join('')}</div>`
      : (formatTxDescription(t) ? `<small class="det">${escapeHtml(formatTxDescription(t))}</small>` : '') +
        (t.n ? `<div class="det-note">توضیح: ${escapeHtml(t.n)}</div>` : '');
    const srchRightAct = t.void ? 'بازگردانی' : (canE ? 'ویرایش' : 'تاریخ / توضیح');
    return `<div class="swipe-slot tx-slot">
      <div class="swipe-bg" aria-hidden="true">
        <div class="swipe-act r">حساب شخص</div>
        <div class="swipe-act l">${srchRightAct}</div>
      </div>
      <div class="tx swipe-card${t.void ? ' v' : ''}" data-txid="${t.id}" data-pid="${t.p}" data-editable="${canE ? 1 : 0}" data-void="${t.void ? 1 : 0}" data-srch="1">
        <div class="r1">
          ${valsHtml}
          <span class="kd ${isBundle ? 'k-bundle' : 'k-' + (t.k || 'x')}">${isBundle ? TX_LABELS.bundle : (TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'))}</span>
          ${t.void ? '<span class="kd k-void">باطل‌شده</span>' : ''}
          <span class="doc-no num">سند ${escapeHtml(formatTxDocNumber(t))}</span>
          <button type="button" class="sm" onclick="openViewTransactionModal(${t.id})">مشاهده</button>
          <button type="button" class="sm" onclick="navigateTo('person',${t.p})">${escapeHtml(getPersonName(t.p))}</button>
          <small>${formatJalaliDateTime(t.t)}</small>
        </div>
        ${detHtml}
      </div>
    </div>`;
  }).join('') + (items.length > shown.length ? `<p class="hint">فقط ${formatNum(shown.length)} مورد اول از ${formatNum(items.length)} نتیجه نمایش داده شده است؛ با تاریخ یا نام دقیق‌تر فیلتر کنید.</p>` : '');

  el.innerHTML = kpi + (shown.length ? '<div class="swipe-hint">سوایپ کارت به چپ: حساب شخص · به راست: ویرایش</div>' : '') + (list || '<div class="card"><small>معامله‌ای با این فیلترها پیدا نشد.</small></div>');
}

function pickSearchFilterDate(fieldKey, inputId) {
  const curVal = byId(inputId) ? byId(inputId).value : TX_SEARCH_FILTER[fieldKey];
  openCalendarPicker(curVal).then(v => {
    if (!v) return;
    TX_SEARCH_FILTER[fieldKey] = v;
    if (byId(inputId)) byId(inputId).value = v;
    renderSearchResults();
  });
}

function resetSearchFilters() {
  TX_SEARCH_FILTER = { name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
  renderApp();
}

function renderSearchPanel() {
  const types = [
    ['all', 'همه'],
    ['buy', 'خرید'],
    ['sell', 'فروش'],
    ['recv', 'دریافت'],
    ['pay', 'پرداخت'],
    ['cv', 'تبدیل / تسویه'],
    ['tr', 'حواله'],
    ['open', 'مانده اول دوره']
  ];
  const hasFilter = TX_SEARCH_FILTER.name || TX_SEARCH_FILTER.doc || (TX_SEARCH_FILTER.role && TX_SEARCH_FILTER.role !== 'all') || TX_SEARCH_FILTER.dateText || TX_SEARCH_FILTER.from || TX_SEARCH_FILTER.to || TX_SEARCH_FILTER.type !== 'all' || TX_SEARCH_FILTER.showVoid;
  const hasAdvFilter = !!(TX_SEARCH_FILTER.from || TX_SEARCH_FILTER.to || TX_SEARCH_FILTER.showVoid || (TX_SEARCH_FILTER.role && TX_SEARCH_FILTER.role !== 'all'));
  return `<div class="card">
    <div class="top" style="margin-bottom:4px"><div class="lbl" style="margin:0">فیلتر هوشمند (${escapeHtml(getActiveShop().name)})</div>${hasFilter ? '<button type="button" class="sm" onclick="resetSearchFilters()">پاک کردن</button>' : ''}</div>
    <div class="duo srch-duo">
      <div class="f"><label for="sq_name">نام، تماس، کدملی، واحد صنفی یا شرح</label><input id="sq_name" value="${escapeHtml(TX_SEARCH_FILTER.name)}" placeholder="شخص، موبایل، کدملی، شرح…" oninput="TX_SEARCH_FILTER.name=this.value;renderSearchResults()"></div>
      <div class="f"><label for="sq_doc">شماره سند</label><input class="n" id="sq_doc" value="${escapeHtml(TX_SEARCH_FILTER.doc)}" placeholder="مثلاً 1405-0001" oninput="TX_SEARCH_FILTER.doc=this.value;renderSearchResults()"></div>
    </div>
    <div class="f"><label for="sq_date">تاریخ شمسی</label><div class="row" style="margin:0;flex-wrap:nowrap"><input class="n" id="sq_date" value="${escapeHtml(TX_SEARCH_FILTER.dateText)}" placeholder="1405/08/30" oninput="TX_SEARCH_FILTER.dateText=this.value;renderSearchResults()"><button type="button" class="pri sm" onclick="pickSearchFilterDate('dateText','sq_date')">تقویم</button></div></div>
    <div class="cards seg" style="margin-top:4px">${types.map(([k, n]) => `<button type="button" class="chip${TX_SEARCH_FILTER.type === k ? ' on' : ''}" onclick="TX_SEARCH_FILTER.type='${k}';renderApp()">${n}</button>`).join('')}</div>
    <details style="margin-top:4px"${hasAdvFilter ? ' open' : ''}>
      <summary style="font-size:12.5px;color:var(--mut);cursor:pointer">نقش شخص، بازه تاریخ و باطل‌شده‌ها</summary>
      <div class="ppl-adv" style="margin-top:6px">
        <span class="ppl-adv-lbl">نقش:</span>
        <button type="button" class="chip${(TX_SEARCH_FILTER.role || 'all') === 'all' ? ' on' : ''}" onclick="TX_SEARCH_FILTER.role='all';renderApp()">همه</button>
        ${PERSON_ROLES.map(([k, n]) => `<button type="button" class="chip${TX_SEARCH_FILTER.role === k ? ' on' : ''}" onclick="TX_SEARCH_FILTER.role='${k}';renderApp()">${n}</button>`).join('')}
      </div>
      <div class="duo srch-duo" style="margin-top:6px">
        <div class="f"><label for="sq_from">از تاریخ</label><div class="row" style="margin:0;flex-wrap:nowrap"><input class="n" id="sq_from" value="${escapeHtml(TX_SEARCH_FILTER.from)}" placeholder="1405/01/01" oninput="TX_SEARCH_FILTER.from=this.value;renderSearchResults()"><button type="button" class="sm" onclick="pickSearchFilterDate('from','sq_from')">تقویم</button></div></div>
        <div class="f"><label for="sq_to">تا تاریخ</label><div class="row" style="margin:0;flex-wrap:nowrap"><input class="n" id="sq_to" value="${escapeHtml(TX_SEARCH_FILTER.to)}" placeholder="1405/12/29" oninput="TX_SEARCH_FILTER.to=this.value;renderSearchResults()"><button type="button" class="sm" onclick="pickSearchFilterDate('to','sq_to')">تقویم</button></div></div>
      </div>
      <div class="row" style="margin-top:4px"><button type="button" class="chip${TX_SEARCH_FILTER.showVoid ? ' on' : ''}" onclick="TX_SEARCH_FILTER.showVoid=!TX_SEARCH_FILTER.showVoid;renderApp()">نمایش باطل‌شده‌ها</button></div>
    </details>
  </div>
  <div id="srch-res"></div>`;
}

function buildPeriodReportFilename(o) {
  const q = getPeriodRange(o), j = t => formatJalaliIso(t).replace(/\//g, '-');
  return o.k === 'day'
    ? 'گزارش-روزانه_' + j(q[0])
    : o.k === 'week'
      ? 'گزارش-هفتگی_' + j(q[0]) + '_تا_' + j(q[1])
      : o.k === 'month'
        ? 'گزارش-ماهانه_' + j(q[0]).slice(0, 7)
        : 'گزارش-بازه_' + formatDateRangeSuffix(q[0], q[1]);
}

function renderPeriodReportBody() {
  const o = REPORT_PERIODS.rep, r = getPeriodRange(o);
  const T0 = { day: 'گزارش روزانه', week: 'گزارش هفتگی', month: 'گزارش ماهانه', custom: 'گزارش بازه‌ای' }[o.k];
  const m = buildPeriodReport(r[0], r[1], T0);
  ACTIVE_REPORT_DOC = {
    m: () => { const q = getPeriodRange(REPORT_PERIODS.rep); return buildPeriodReport(q[0], q[1], T0); },
    name: () => buildPeriodReportFilename(REPORT_PERIODS.rep),
    meta: () => {
      const q = getPeriodRange(REPORT_PERIODS.rep);
      return {
        title: T0,
        person: `همه اشخاص (${getActiveShop().name})`,
        range: `از ${formatJalaliText(q[0])} تا ${formatJalaliText(q[1])}`
      };
    }
  };
  return renderLegendHtml() + renderPeriodSelectorBar('rep', false) + renderExportToolbarHtml() + renderReportHtml(m);
}

function renderMarketRatesFields() {
  const rtTs = LEDGER_STATE.rtTs || 0;
  const rtFreshTxt = rtTs
    ? `آخرین به‌روزرسانی نرخ روز: ${toPersianDigits(formatJalaliTimestamp(rtTs))}`
    : 'زمان به‌روزرسانی نرخ روز ثبت نشده است';
  return `<div class="top" style="margin-bottom:6px"><small>${escapeHtml(rtFreshTxt)}</small><button type="button" class="pri sm" onclick="syncRatesFromLatestTrades()">بروزرسانی از آخرین معاملات</button></div><div class="duo">${LEDGER_STATE.units.filter(u => u[0] !== 'irr').map(u => renderMoneyFieldHtml('rt_' + u[0], escapeHtml(u[1]) + (u[0] === 'g' ? ' (مظنه)' : ''), `onchange="saveMarketRateInput('${u[0]}',this)"`)).join('')}</div><p class="hint" style="margin-top:6px">مظنه = قیمت یک مثقال؛ سایر موارد قیمت هر گرم یا واحد. ارزش‌گذاری گزارش‌ها خودکار به‌روز می‌شود.</p>`;
}

let PNL_FILTER = { preset: 'all', from: '', to: '', unit: 'all', status: 'all' };

function resolvePnlFilterRange() {
  const todayIso = getTodayJalali();
  const todayTs = parseJalaliDate(todayIso) || Date.now();
  const todayEnd = endOfDayTs(todayTs);
  const preset = PNL_FILTER.preset || 'all';
  if (preset === 'today') {
    return { fromTs: startOfDayTs(todayTs), toTs: todayEnd, label: `امروز (${toPersianDigits(todayIso)})` };
  }
  if (preset === '7d') {
    const f = startOfDayTs(todayTs - 6 * 864e5);
    return { fromTs: f, toTs: todayEnd, label: '۷ روز اخیر' };
  }
  if (preset === '30d') {
    const f = startOfDayTs(todayTs - 29 * 864e5);
    return { fromTs: f, toTs: todayEnd, label: '۳۰ روز اخیر' };
  }
  if (preset === 'month') {
    const jp = getJalaliParts(todayTs);
    const f = parseJalaliDate(`${jp[0]}/${String(jp[1]).padStart(2, '0')}/01`) || startOfDayTs(todayTs);
    return { fromTs: startOfDayTs(f), toTs: todayEnd, label: `ماه جاری (${JALALI_MONTHS[(jp[1] || 1) - 1] || ''} ${toPersianDigits(jp[0])})` };
  }
  if (preset === 'year') {
    const jp = getJalaliParts(todayTs);
    const f = parseJalaliDate(`${jp[0]}/01/01`) || startOfDayTs(todayTs);
    return { fromTs: startOfDayTs(f), toTs: todayEnd, label: `سال جاری (${toPersianDigits(jp[0])})` };
  }
  if (preset === 'custom') {
    const fTs = PNL_FILTER.from ? parseJalaliDate(PNL_FILTER.from) : 0;
    const tTs = PNL_FILTER.to ? parseJalaliDate(PNL_FILTER.to) : 0;
    const fromTs = fTs > 0 ? startOfDayTs(fTs) : 0;
    const toTs = tTs > 0 ? endOfDayTs(tTs) : Infinity;
    const lbl = (PNL_FILTER.from || PNL_FILTER.to)
      ? `از ${toPersianDigits(PNL_FILTER.from || 'ابتدا')} تا ${toPersianDigits(PNL_FILTER.to || 'امروز')}`
      : 'بازه دلخواه (همه زمان‌ها)';
    return { fromTs, toTs, label: lbl };
  }
  return { fromTs: 0, toTs: Infinity, label: 'همه زمان‌ها' };
}

function setPnlPreset(preset) {
  PNL_FILTER.preset = preset || 'all';
  if (preset !== 'custom') {
    PNL_FILTER.from = '';
    PNL_FILTER.to = '';
  }
  renderApp();
}

function applyPnlCustomDates() {
  const fEl = byId('pnl_from');
  const tEl = byId('pnl_to');
  const fRaw = fEl ? fEl.value.trim() : '';
  const tRaw = tEl ? tEl.value.trim() : '';
  if (fRaw && !parseJalaliDate(fRaw)) return showAlert('تاریخ شروع معتبر نیست (مثال: ۱۴۰۵/۰۹/۰۱).');
  if (tRaw && !parseJalaliDate(tRaw)) return showAlert('تاریخ پایان معتبر نیست (مثال: ۱۴۰۵/۰۹/۳۰).');
  if (fRaw && tRaw && parseJalaliDate(fRaw) > parseJalaliDate(tRaw)) return showAlert('تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.');
  PNL_FILTER.preset = 'custom';
  PNL_FILTER.from = fRaw;
  PNL_FILTER.to = tRaw;
  renderApp();
}

function setPnlUnitFilter(u) {
  PNL_FILTER.unit = u || 'all';
  renderApp();
}

function setPnlStatusFilter(st) {
  PNL_FILTER.status = st || 'all';
  renderApp();
}

function formatGold750Signed(gVal, showZeroLabel) {
  if (gVal == null || !Number.isFinite(gVal)) return '—';
  if (Math.abs(gVal) < 0.0005) return showZeroLabel ? '۰ گرم ۷۵۰' : '۰ گرم';
  const sign = gVal > 0 ? '+' : '−';
  return `\u2066${sign}${formatNum(Math.abs(gVal))}\u2069 گرم ۷۵۰`;
}

async function exportPnlPeriodCsv() {
  const rng = resolvePnlFilterRange();
  const comp = computeComprehensivePnl({ fromTs: rng.fromTs, toTs: rng.toTs, unitFilter: PNL_FILTER.unit });
  const ops = (comp.operations || []).filter(op => {
    if (PNL_FILTER.status === 'closed') return op.closedQ > 0;
    if (PNL_FILTER.status === 'win') return op.closedQ > 0 && isSignificantMoney(op.deltaPnlIrr) && op.deltaPnlIrr > 0;
    if (PNL_FILTER.status === 'loss') return op.closedQ > 0 && isSignificantMoney(op.deltaPnlIrr) && op.deltaPnlIrr < 0;
    return true;
  });
  if (!ops.length) return showAlert('معامله‌ای در بازه انتخابی برای خروجی اکسل وجود ندارد.');
  const curName = getCurrencyName();
  const div = getCurrencyFactor();
  const rows = [
    ['ردیف', 'تاریخ شمسی', 'شماره سند', 'طرف حساب', 'نوع عملیات', 'کالا', 'مقدار', `نرخ معامله (${curName})`, `مبلغ کل (${curName})`, `میانگین قبل (${curName})`, `میانگین بعد (${curName})`, 'مانده باز بعد', 'سود/زیان وزنی طلا (گرم ۷۵۰)', `سود/زیان (${curName})`, 'توضیح محاسبه']
  ];
  ops.forEach((op, idx) => {
    rows.push([
      idx + 1,
      op.dateIso,
      op.doc,
      op.personName,
      op.kindLabel,
      op.unitName,
      csvCleanValue(op.qtyFmt),
      Math.round(op.rateIrr / div),
      Math.round(op.totIrr / div),
      Math.round((op.avgBeforeIrr || 0) / div),
      Math.round(op.avgAfterIrr / div),
      csvCleanValue(op.netQAfterFmt),
      op.deltaGoldEq750 != null ? op.deltaGoldEq750 : '',
      Math.round(roundMoneyByCurrency(op.deltaPnlIrr) / div),
      op.reasonLabel
    ]);
  });
  exportCsvFile(rows, 'pnl-gold-report');
}

function openPnlCardexModal(unitCode) {
  const rng = resolvePnlFilterRange();
  const steps = computeItemPnlCardex(unitCode, { fromTs: rng.fromTs, toTs: rng.toTs });
  const titleUnit = unitCode && unitCode !== 'all'
    ? (unitCode === 'g' ? 'طلا (آبشده)' : getUnitMeta(unitCode)[1])
    : 'همه کالاها';
  const fmtSigned = v => {
    const rv = roundMoneyByCurrency(v);
    const sig = isSignificantMoney(v);
    return `\u2066${sig ? (rv > 0 ? '+' : '−') : ''}${formatUnitAmount(rv, 'irr')}\u2069`;
  };
  const rowsHtml = steps.slice().reverse().map(st => {
    const hasDelta = isSignificantMoney(st.deltaPnlIrr);
    const pCls = hasDelta ? (st.deltaPnlIrr > 0 ? 'd' : 'c') : '';
    const gTxt = hasDelta && st.deltaGoldEq750 != null ? formatGold750Signed(st.deltaGoldEq750, false) : '—';
    const rateSub = st.mazanehIrr > 0
      ? `مظنه ${formatUnitAmount(st.mazanehIrr, 'irr')}`
      : `فی ${formatUnitAmount(st.rateIrr, 'irr')}`;
    return `<tr>
      <td data-label="تاریخ" class="num">${toPersianDigits(st.dateIso)}<br><small>سند ${escapeHtml(st.doc)}</small></td>
      <td data-label="شخص">${escapeHtml(st.personName)}<br><small>${escapeHtml(st.kindLabel)}${unitCode === 'all' ? ' · ' + escapeHtml(st.unitName) : ''}</small></td>
      <td data-label="مقدار / نرخ" class="num">${escapeHtml(st.qtyFmt)}<br><small>${rateSub}</small></td>
      <td data-label="میانگین بعد" class="num">${formatUnitAmount(st.avgAfterIrr, 'irr')}<br><small>مانده ${escapeHtml(st.netQAfterFmt)}</small></td>
      <td data-label="سود وزنی (۷۵۰)" class="num ${pCls}"><b>${gTxt}</b><br><small>${hasDelta ? fmtSigned(st.deltaPnlIrr) : escapeHtml(st.reasonLabel)}</small></td>
    </tr>`;
  }).join('');
  const html = `<div class="top" style="margin-bottom:6px"><h3 style="margin:0">کاردکس ریز محاسبه سود · ${escapeHtml(titleUnit)}</h3><small>${toPersianDigits(steps.length)} معامله · ${escapeHtml(rng.label)}</small></div>
    <p class="hint" style="margin:0 0 8px">ردیف‌به‌ردیف نحوه ساخته شدن میانگین قیمت و سود/زیان وزنی طلا (۷۵۰) و مبلغی هر معامله (جدیدترین بالا).</p>
    <div class="tbl-wrap" style="max-height:58dvh;overflow-y:auto"><table class="rt"><thead><tr><th>تاریخ / سند</th><th>طرف حساب</th><th>مقدار / نرخ</th><th>میانگین بعد</th><th>سود وزنی / مبلغی</th></tr></thead><tbody>${rowsHtml || '<tr><td colspan="5"><small>معامله‌ای در این بازه برای نمایش وجود ندارد.</small></td></tr>'}</tbody></table></div>`;
  openDialog('', { html, al: 1, okLbl: 'بستن' });
}

function renderPositionReportBody() {
  const rng = resolvePnlFilterRange();
  const posMap = computeShopPosition();
  const compAllUnits = computeComprehensivePnl({ fromTs: rng.fromTs, toTs: rng.toTs, unitFilter: 'all' });
  const comp = PNL_FILTER.unit && PNL_FILTER.unit !== 'all'
    ? computeComprehensivePnl({ fromTs: rng.fromTs, toTs: rng.toTs, unitFilter: PNL_FILTER.unit })
    : compAllUnits;
  const totals = comp.totals;
  const hasGoldRef = totals.refGoldMazanehIrr > 0;
  let tv = 0, tn = 0;
  const sideLabel = v => !isSignificantMoney(v) ? 'سر به سر' : (v > 0 ? 'به نفع ما' : 'به نفع او');
  const sideCls = v => !isSignificantMoney(v) ? '' : (v > 0 ? 'd' : 'c');
  const pnlLabel = v => !isSignificantMoney(v) ? 'سر به سر' : (v > 0 ? 'سود' : 'زیان');
  const pnlCls = v => !isSignificantMoney(v) ? '' : (v > 0 ? 'd' : 'c');
  const fmtSignedIrr = v => {
    const rv = roundMoneyByCurrency(v);
    const sig = isSignificantMoney(v);
    const prefix = sig ? (rv > 0 ? '+' : '−') : '';
    return `\u2066${prefix}${formatUnitAmount(rv, 'irr')}\u2069`;
  };
  const fmtSignedPct = v => `\u2066${v > 0 ? '+' : v < 0 ? '−' : ''}${toPersianDigits(Math.abs(v))}٪\u2069`;

  const unpricedNames = totals.unpricedOpenItems.map(x => x.name);
  const hasAllOpenPriced = totals.hasAllOpenPriced;
  const unrlCls = !totals.hasAnyOpenPosition || (!hasAllOpenPriced && !totals.unrealizedIrr)
    ? ''
    : pnlCls(totals.unrealizedIrr);

  const realHeroPrimary = hasGoldRef
    ? formatGold750Signed(totals.realizedGoldEq750, true)
    : fmtSignedIrr(totals.realizedIrr);
  const realHeroSub = hasGoldRef
    ? `${fmtSignedIrr(totals.realizedIrr)}${totals.marginPct != null ? ` · حاشیه ${fmtSignedPct(totals.marginPct)}` : ''}`
    : (totals.marginPct != null ? `حاشیه سود: ${fmtSignedPct(totals.marginPct)}` : pnlLabel(totals.realizedIrr));

  const unrlHeroPrimary = !totals.hasAnyOpenPosition
    ? (hasGoldRef ? '۰ گرم ۷۵۰' : formatUnitAmount(0, 'irr'))
    : (!hasAllOpenPriced && !totals.unrealizedIrr)
      ? 'نرخ روز ثبت نشده'
      : (hasGoldRef && totals.unrealizedGoldEq750 != null ? formatGold750Signed(totals.unrealizedGoldEq750, true) : fmtSignedIrr(totals.unrealizedIrr));
  const unrlHeroSub = !totals.hasAnyOpenPosition
    ? 'بدون پوزیشن باز'
    : !hasAllOpenPriced
      ? `${toPersianDigits(unpricedNames.length)} کالا بدون نرخ روز`
      : (hasGoldRef ? `${fmtSignedIrr(totals.unrealizedIrr)} (${pnlLabel(totals.unrealizedIrr)})` : `ارزش‌گذاری با نرخ روز (${pnlLabel(totals.unrealizedIrr)})`);

  const netHeroPrimary = hasGoldRef
    ? formatGold750Signed(totals.netTotalGoldEq750, true)
    : fmtSignedIrr(totals.netTotalIrr);
  const netHeroSub = hasGoldRef
    ? `${fmtSignedIrr(totals.netTotalIrr)}${totals.hasAnyOpenPosition && !hasAllOpenPriced ? ' · نیازمند تکمیل نرخ روز' : ''}`
    : (totals.hasAnyOpenPosition && !hasAllOpenPriced ? 'نیازمند تکمیل نرخ روز' : `${pnlLabel(totals.netTotalIrr)} جامع`);

  const nw = totals.netWeight;
  const nwEq = nw ? nw.e : 0;
  const duoPartsHtml = Object.keys(totals.duoWeightByUnit || {})
    .filter(uk => totals.duoWeightByUnit[uk])
    .map(uk => {
      const val = totals.duoWeightByUnit[uk];
      const cls = val > 0 ? 'd' : 'c';
      return `<b class="num ${cls}">\u2066${val > 0 ? '+' : '−'}${escapeHtml(formatUnitAmount(Math.abs(val), uk))}\u2069</b>`;
    });

  const kpi4Html = totals.hasWeightActivity
    ? `<div class="kpi2-box fin-kpi">
        <small>خالص وزنی باز (خرید − فروش ۷۵۰)</small>
        <b class="num ${Math.abs(nwEq) < 1e-9 ? '' : (nwEq > 0 ? 'd' : 'c')}">${Math.abs(nwEq) < 1e-9 ? '۰ گرم (تسویه)' : `\u2066${nwEq > 0 ? '+' : '−'}${formatNum(Math.abs(nwEq))}\u2069 گرم ۷۵۰`}</b>
        <small>${nwEq > 0 ? 'مازاد خرید طلا (پوزیشن باز)' : nwEq < 0 ? 'مازاد فروش / تعهد خرید' : 'تراز وزنی متعادل'}</small>
      </div>`
    : `<div class="kpi2-box fin-kpi">
        <small>حجم خرید و فروش بازه</small>
        <b class="num">${formatUnitAmount(roundMoneyByCurrency(totals.sellIrr + totals.buyIrr), 'irr')}</b>
        <small>${toPersianDigits(totals.tradeCount)} معامله قیمت‌گذاری‌شده</small>
      </div>`;

  const rtTs = totals.ratesUpdatedAt || 0;
  const rtStale = hasAnyMarketRates() && (!rtTs || (Date.now() - rtTs) > 864e5);
  const rtFreshWarn = rtStale
    ? `<div class="fin-warn"><span>نرخ روز ${rtTs ? 'مربوط به ' + toPersianDigits(formatJalaliTimestamp(rtTs)) + ' است و ممکن است قدیمی باشد' : 'تاریخ به‌روزرسانی ندارد'}.</span><button type="button" class="sm pri" onclick="syncRatesFromLatestTrades()">بروزرسانی از آخرین معاملات</button></div>`
    : '';

  const unpricedWarn = unpricedNames.length
    ? `<div class="fin-warn"><span>برای محاسبه سود/زیان شناور پوزیشن باز <b>${escapeHtml(unpricedNames.join('، '))}</b> نرخ روز ثبت نشده است.</span><span class="cards" style="margin:0"><button type="button" class="sm pri" onclick="syncRatesFromLatestTrades()">پر کردن از آخرین معاملات</button><button type="button" class="sm" onclick="SETTINGS_TAB='rates';navigateTo('set')">ثبت دستی نرخ</button></span></div>`
    : rtFreshWarn;

  // خلاصه ساده و انسانی برای طلافروش
  const closedTradesCnt = totals.winTrades + totals.lossTrades;
  let plainSummaryHtml = '';
  if (totals.tradeCount > 0) {
    const verdictTxt = !isSignificantMoney(totals.realizedIrr)
      ? 'سر به سر'
      : (totals.realizedIrr > 0 ? 'سود خالص' : 'زیان خالص');
    const goldPart = hasGoldRef
      ? `معادل <b class="num ${pnlCls(totals.realizedIrr)}">${formatGold750Signed(totals.realizedGoldEq750, true)}</b> (${fmtSignedIrr(totals.realizedIrr)})`
      : `<b class="num ${pnlCls(totals.realizedIrr)}">${fmtSignedIrr(totals.realizedIrr)}</b>`;
    const tradeTimeNote = (hasGoldRef && totals.realizedGoldAtTradeEq750 != null && Math.abs((totals.realizedGoldAtTradeEq750 || 0) - (totals.realizedGoldEq750 || 0)) >= 0.005)
      ? ` · جمع وزنی لحظه هر معامله: <b class="num">${formatGold750Signed(totals.realizedGoldAtTradeEq750, true)}</b>`
      : '';
    const refRateNote = hasGoldRef
      ? `مظنه مرجع ۷۵۰: <b class="num">${formatUnitAmount(totals.refGoldMazanehIrr, 'irr')}</b> (هر گرم ${formatUnitAmount(roundMoneyByCurrency(totals.refGoldPerGramIrr), 'irr')})`
      : 'مظنه مرجع طلا ثبت نشده (برای نمایش سود به گرم طلای ۷۵۰، نرخ روز طلا را ثبت یا از معاملات بروزرسانی کنید).';
    plainSummaryHtml = `<div class="pnl-story">
      <div>در بازه <b>${escapeHtml(rng.label)}</b> از مجموع <b>${toPersianDigits(totals.tradeCount)}</b> عملیات (${toPersianDigits(totals.winTrades)} سودده، ${toPersianDigits(totals.lossTrades)} زیان‌ده${totals.openOnlyTrades ? `، ${toPersianDigits(totals.openOnlyTrades)} باز/افزایش موجودی` : ''})، نتیجه معاملات بسته‌شده شما <b>${verdictTxt}</b> ${goldPart} بوده است${closedTradesCnt === 0 ? ' (هنوز معامله بسته‌شده‌ای در این بازه ندارید)' : ''}.${tradeTimeNote}</div>
      <div class="pnl-story-sub"><span>${refRateNote}</span><button type="button" class="sm" onclick="syncRatesFromLatestTrades()">بروزرسانی نرخ روز</button></div>
    </div>`;
  }

  // نوار انتخاب بازه زمانی و فیلتر کالا
  const presetDefs = [
    ['all', 'همه زمان‌ها'],
    ['today', 'امروز'],
    ['7d', '۷ روز'],
    ['30d', '۳۰ روز'],
    ['month', 'ماه جاری'],
    ['year', 'سال جاری'],
    ['custom', 'بازه دلخواه']
  ];
  const tradedUnits = compAllUnits.byItem.map(x => [x.u, x.name]);
  const filterBarHtml = `<div class="pnl-filter-bar">
    <div class="pnl-presets">${presetDefs.map(([k, lbl]) => `<button type="button" class="chip${PNL_FILTER.preset === k ? ' on' : ''}" onclick="setPnlPreset('${k}')">${lbl}</button>`).join('')}</div>
    ${PNL_FILTER.preset === 'custom' ? `<div class="pnl-custom-dates">
      <input id="pnl_from" type="text" inputmode="numeric" placeholder="از تاریخ (مثلاً ۱۴۰۵/۰۹/۰۱)" value="${escapeHtml(PNL_FILTER.from)}" dir="ltr">
      <input id="pnl_to" type="text" inputmode="numeric" placeholder="تا تاریخ (مثلاً ۱۴۰۵/۰۹/۳۰)" value="${escapeHtml(PNL_FILTER.to)}" dir="ltr">
      <button type="button" class="pri sm" onclick="applyPnlCustomDates()">اعمال بازه</button>
    </div>` : ''}
    ${tradedUnits.length > 1 ? `<div class="pnl-unit-chips">
      <button type="button" class="chip${PNL_FILTER.unit === 'all' ? ' on' : ''}" onclick="setPnlUnitFilter('all')">همه کالاها</button>
      ${tradedUnits.map(([u, name]) => `<button type="button" class="chip${PNL_FILTER.unit === u ? ' on' : ''}" onclick="setPnlUnitFilter('${escapeHtml(u)}')">${escapeHtml(name)}</button>`).join('')}
    </div>` : ''}
  </div>`;

  const kpiGrid = `<div class="fin-kpi-grid pnl-gold-kpis" style="margin-top:8px">
    <div class="kpi2-box fin-kpi pnl-hero ${pnlCls(totals.realizedIrr)}">
      <small>سود / زیان محقق ${hasGoldRef ? '(طلای ۷۵۰)' : ''}</small>
      <b class="num ${pnlCls(totals.realizedIrr)}">${realHeroPrimary}</b>
      <small>${realHeroSub}</small>
    </div>
    <div class="kpi2-box fin-kpi pnl-hero ${unrlCls}">
      <small>سود / زیان شناور (نرخ روز)</small>
      <b class="num ${unrlCls}">${unrlHeroPrimary}</b>
      <small>${unrlHeroSub}</small>
    </div>
    <div class="kpi2-box fin-kpi pnl-hero ${pnlCls(totals.netTotalIrr)}">
      <small>سود جامع کل (محقق + شناور)</small>
      <b class="num ${pnlCls(totals.netTotalIrr)}">${netHeroPrimary}</b>
      <small>${netHeroSub}</small>
    </div>
    ${kpi4Html}
  </div>`;

  const duoStrip = totals.duoVarCount > 0
    ? `<div class="fin-substrip">
        <span><b>سود وزنی مستقیم معاملات دوطرفه متغیر (${toPersianDigits(totals.duoVarCount)} معامله):</b> ${duoPartsHtml.length ? `تفاوت کالایی ${duoPartsHtml.join(' · ')}` : ''}${totals.duoWeightEq750 ? ` <b class="num ${totals.duoWeightEq750 > 0 ? 'd' : 'c'}">(${formatGold750Signed(totals.duoWeightEq750, false)})</b>` : ''}${isSignificantMoney(totals.duoWeightApproxIrr) ? ` <small>≈ ${fmtSignedIrr(totals.duoWeightApproxIrr)}</small>` : ''}</span>
        ${isSignificantMoney(totals.duoMoneyProfitIrr) ? `<span class="num">تفاوت پولی: <b class="${pnlCls(totals.duoMoneyProfitIrr)}">${fmtSignedIrr(totals.duoMoneyProfitIrr)}</b></span>` : ''}
      </div>`
    : '';

  let h = `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div><div class="lbl" style="margin:0">گزارش جامع سود و زیان طلامحور (وزن طلای ۷۵۰ + ریال)</div><small>بازه فعال: ${escapeHtml(rng.label)} · محاسبه دقیق میانگین موزون با انتقال بهای تمام‌شده از قبل بازه</small></div>
      <span class="cards" style="margin:0">
        <button type="button" class="sm" onclick="exportPnlPeriodCsv()">خروجی اکسل</button>
        <button type="button" class="sm" onclick="openPnlCardexModal('${escapeHtml(PNL_FILTER.unit || 'all')}')">کاردکس کل</button>
        <button type="button" class="pri sm" onclick="openPnlChart()">نمودار مالی سود و زیان</button>
      </span>
    </div>
    ${filterBarHtml}
    ${kpiGrid}
    ${plainSummaryHtml}
    ${duoStrip}
    ${unpricedWarn}
    <div class="tbl-wrap" style="margin-top:8px"><table class="rt"><thead><tr><th>کالا</th><th>گردش بازه (خرید / فروش)</th><th>مانده باز / میانگین فی</th><th>سود محقق (۷۵۰ / مبلغ)</th><th>سود شناور (۷۵۰ / مبلغ)</th><th>جمع کل</th></tr></thead><tbody>` +
    (comp.byItem.map(it => {
      const mTxt = it.marginPct != null ? ` (${fmtSignedPct(it.marginPct)})` : '';
      const realGoldLine = hasGoldRef && it.realizedGoldEq750 != null
        ? `<b class="num ${pnlCls(it.realizedIrr)}">${formatGold750Signed(it.realizedGoldEq750, true)}</b><br><small class="num">${fmtSignedIrr(it.realizedIrr)}${mTxt}</small>`
        : `<b class="num ${pnlCls(it.realizedIrr)}">${fmtSignedIrr(it.realizedIrr)}</b><br><small>${pnlLabel(it.realizedIrr)}${mTxt}</small>`;
      const unrlCell = it.netQ === 0
        ? '<small>۰ (بسته)</small>'
        : (it.unrealizedIrr == null
          ? '<small>نرخ ثبت نشده</small>'
          : (hasGoldRef && it.unrealizedGoldEq750 != null
            ? `<b class="num ${pnlCls(it.unrealizedIrr)}">${formatGold750Signed(it.unrealizedGoldEq750, true)}</b><br><small class="num">${fmtSignedIrr(it.unrealizedIrr)}</small>`
            : `<span class="num ${pnlCls(it.unrealizedIrr)}">${fmtSignedIrr(it.unrealizedIrr)}</span>`));
      const totCell = hasGoldRef && it.totalGoldEq750 != null
        ? `<b class="num ${pnlCls(it.totalIrr)}">${formatGold750Signed(it.totalGoldEq750, true)}</b><br><small class="num">${fmtSignedIrr(it.totalIrr)}</small>`
        : `<b class="num ${pnlCls(it.totalIrr)}">${fmtSignedIrr(it.totalIrr)}</b>`;
      const netSideLbl = it.netQ > 0 ? 'موجودی خرید باز' : it.netQ < 0 ? 'پیش‌فروش باز' : 'تسویه';
      return `<tr>
        <td data-label="کالا"><b>${escapeHtml(it.name)}</b> <button type="button" class="sm" style="min-height:26px;padding:2px 7px;font-size:11.5px;margin-inline-start:4px" onclick="openPnlCardexModal('${escapeHtml(it.u)}')">کاردکس</button><br><small>${toPersianDigits(it.trades)} عملیات</small></td>
        <td data-label="گردش بازه" class="num"><small>خرید:</small> ${escapeHtml(it.buyQFmt)}<br><small>فروش:</small> ${escapeHtml(it.sellQFmt)}</td>
        <td data-label="مانده باز / میانگین" class="num">${escapeHtml(it.netQFmt)} <small>${netSideLbl}</small><br><small>فی ${formatUnitAmount(it.avgPriceIrr, 'irr')} / ${it.dec === 3 ? 'گرم' : 'واحد'}</small></td>
        <td data-label="سود محقق">${realGoldLine}</td>
        <td data-label="سود شناور">${unrlCell}</td>
        <td data-label="جمع کل">${totCell}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="6"><small>معامله خرید، فروش یا تبدیلی در این بازه ثبت نشده است.</small></td></tr>');

  h += `</tbody></table></div>
    <div class="b" style="margin-top:8px"><span>جمع سود و زیان محقق</span><b class="num ${pnlCls(totals.realizedIrr)}">${hasGoldRef ? `${formatGold750Signed(totals.realizedGoldEq750, true)} <small>(${fmtSignedIrr(totals.realizedIrr)}${totals.marginPct != null ? ` · حاشیه ${fmtSignedPct(totals.marginPct)}` : ''})</small>` : `${fmtSignedIrr(totals.realizedIrr)} <small>${pnlLabel(totals.realizedIrr)}${totals.marginPct != null ? ` · حاشیه ${fmtSignedPct(totals.marginPct)}` : ''}</small>`}</b></div>
    ${totals.hasAnyOpenPosition && (hasAllOpenPriced || totals.unrealizedIrr !== 0) ? `<div class="b"><span>جمع سود و زیان کل (محقق + شناور)</span><b class="num ${pnlCls(totals.netTotalIrr)}">${hasGoldRef ? `${formatGold750Signed(totals.netTotalGoldEq750, true)} <small>(${fmtSignedIrr(totals.netTotalIrr)})</small>` : `${fmtSignedIrr(totals.netTotalIrr)} <small>${pnlLabel(totals.netTotalIrr)}</small>`}</b></div>` : ''}
  </div>`;

  // جدول کامل ریز سود و زیان تک‌تک معاملات و عملیات بازه
  const allOps = comp.operations || [];
  const filteredOps = allOps.filter(op => {
    if (PNL_FILTER.status === 'closed') return op.closedQ > 0;
    if (PNL_FILTER.status === 'win') return op.closedQ > 0 && isSignificantMoney(op.deltaPnlIrr) && op.deltaPnlIrr > 0;
    if (PNL_FILTER.status === 'loss') return op.closedQ > 0 && isSignificantMoney(op.deltaPnlIrr) && op.deltaPnlIrr < 0;
    return true;
  });
  const opStatusDefs = [
    ['all', `همه عملیات (${toPersianDigits(allOps.length)})`],
    ['closed', `بسته‌شده (${toPersianDigits(allOps.filter(x => x.closedQ > 0).length)})`],
    ['win', `سودده (${toPersianDigits(totals.winTrades)})`],
    ['loss', `زیان‌ده (${toPersianDigits(totals.lossTrades)})`]
  ];
  const opsRowsHtml = filteredOps.slice().reverse().slice(0, 100).map(op => {
    const hasDelta = isSignificantMoney(op.deltaPnlIrr);
    const pCls = hasDelta ? (op.deltaPnlIrr > 0 ? 'd' : 'c') : '';
    const rateLine = op.mazanehIrr > 0
      ? `مظنه ${formatUnitAmount(op.mazanehIrr, 'irr')}`
      : `فی ${formatUnitAmount(op.rateIrr, 'irr')}`;
    const avgFlow = op.avgBeforeIrr > 0
      ? `${formatUnitAmount(op.avgBeforeIrr, 'irr')} ← ${formatUnitAmount(op.avgAfterIrr, 'irr')}`
      : formatUnitAmount(op.avgAfterIrr, 'irr');
    const goldPnlCell = hasDelta
      ? (op.deltaGoldEq750 != null
        ? `<b class="num ${pCls}">${formatGold750Signed(op.deltaGoldEq750, false)}</b><br><small class="num ${pCls}">${fmtSignedIrr(op.deltaPnlIrr)}</small>`
        : `<b class="num ${pCls}">${fmtSignedIrr(op.deltaPnlIrr)}</b>`)
      : (op.isDuoVar && op.duoWeightEq750
        ? `<b class="num ${op.duoWeightEq750 > 0 ? 'd' : 'c'}">${formatGold750Signed(op.duoWeightEq750, false)}</b><br><small>سود وزنی دوطرفه</small>`
        : `<small class="pnl-open-tag">${escapeHtml(op.reasonLabel)}</small>`);
    return `<tr>
      <td data-label="تاریخ / سند" class="num">${toPersianDigits(op.dateIso)}<br><small>سند ${escapeHtml(op.doc)}</small></td>
      <td data-label="طرف حساب / عملیات"><button type="button" class="link-btn" onclick="navigateTo('person',${op.pid})">${escapeHtml(op.personName)}</button><br><small class="${op.isBuy ? 'd' : 'c'}">${escapeHtml(op.kindLabel)}</small> · <small>${escapeHtml(op.unitName)}</small></td>
      <td data-label="مقدار و نرخ" class="num"><b>${escapeHtml(op.qtyFmt)}</b><br><small>${rateLine} · کل ${formatUnitAmount(roundMoneyByCurrency(op.totIrr), 'irr')}</small></td>
      <td data-label="میانگین / مانده باز" class="num"><small>${avgFlow}</small><br><small>مانده: ${escapeHtml(op.netQAfterFmt)}</small></td>
      <td data-label="سود و زیان (۷۵۰ / مبلغ)">${goldPnlCell}${hasDelta ? `<br><small>${escapeHtml(op.reasonLabel)}</small>` : ''}</td>
    </tr>`;
  }).join('');

  h += `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div><div class="lbl" style="margin:0">ریز سود و زیان هر معامله و عملیات</div><small>شفافیت کامل نحوه محاسبه سود وزنی (۷۵۰) و مبلغی هر ردیف (جدیدترین بالا${filteredOps.length > 100 ? ` · نمایش ۱۰۰ مورد اخیر از ${toPersianDigits(filteredOps.length)}` : ''})</small></div>
    </div>
    <div class="pnl-presets" style="margin-bottom:8px">${opStatusDefs.map(([k, lbl]) => `<button type="button" class="chip${PNL_FILTER.status === k ? ' on' : ''}" onclick="setPnlStatusFilter('${k}')">${lbl}</button>`).join('')}</div>
    <div class="tbl-wrap"><table class="rt"><thead><tr><th>تاریخ / سند</th><th>طرف حساب / عملیات</th><th>مقدار و نرخ</th><th>میانگین / مانده باز</th><th>سود و زیان (وزن ۷۵۰ / مبلغ)</th></tr></thead><tbody>${opsRowsHtml || '<tr><td colspan="5"><small>عملیاتی مطابق فیلتر انتخابی یافت نشد.</small></td></tr>'}</tbody></table></div>
  </div>`;

  if (comp.byPerson.length) {
    const topPeople = comp.byPerson.slice(0, 12);
    const maxPnlMag = Math.max(1, ...topPeople.map(x => Math.abs(x.realizedIrr)));
    const maxVolMag = Math.max(1, ...topPeople.map(x => x.volumeIrr));
    h += `<div class="card">
      <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">پُرسودترین و پُرحجم‌ترین طرف‌های حساب (${escapeHtml(rng.label)})</div><small>${toPersianDigits(comp.byPerson.length)} طرف معامله</small></div>
      <div class="fin-bars">
        ${topPeople.map(p => {
          const hasPnl = isSignificantMoney(p.realizedIrr);
          const mag = hasPnl ? Math.abs(p.realizedIrr) : p.volumeIrr;
          const baseMax = hasPnl ? maxPnlMag : maxVolMag;
          const pct = Math.min(100, Math.max(4, Math.round((mag / baseMax) * 100)));
          const cls = hasPnl ? pnlCls(p.realizedIrr) : 'ac';
          const personMainVal = hasGoldRef && p.realizedGoldEq750 != null && hasPnl
            ? `${formatGold750Signed(p.realizedGoldEq750, false)} <small>(${fmtSignedIrr(p.realizedIrr)})</small>`
            : `${fmtSignedIrr(p.realizedIrr)}${p.marginPct != null ? ` <small>(${fmtSignedPct(p.marginPct)})</small>` : ''}`;
          return `<button type="button" class="fin-bar-btn" onclick="navigateTo('person',${p.id})">
            <div class="fin-bar-head">
              <span class="fin-bar-name">${escapeHtml(p.name)} <span class="role-tag" data-role="${escapeHtml(p.role)}">${escapeHtml(p.roleLabel)}</span></span>
              <span class="num fin-bar-num ${cls}"><b>${personMainVal}</b><span class="fin-bar-chev" aria-hidden="true">‹</span></span>
            </div>
            <div class="fin-pm-stats">
              <span>${toPersianDigits(p.trades)} معامله</span>
              ${p.buyIrr > 0 ? `<span class="num">خرید: ${formatUnitAmount(roundMoneyByCurrency(p.buyIrr), 'irr')}</span>` : ''}
              ${p.sellIrr > 0 ? `<span class="num">فروش: ${formatUnitAmount(roundMoneyByCurrency(p.sellIrr), 'irr')}</span>` : ''}
              ${p.cvIrr > 0 ? `<span class="num">تبدیل: ${formatUnitAmount(roundMoneyByCurrency(p.cvIrr), 'irr')}</span>` : ''}
            </div>
            <div class="fin-bar-track"><div class="fin-bar-fill ${cls}" style="width:${pct}%"></div></div>
          </button>`;
        }).join('')}
      </div>
    </div>`;
  }

  // تراز کل طلب و بدهی اشخاص (پوزیشن مغازه)
  h += '<div class="card"><div class="top" style="margin-bottom:4px"><div class="lbl" style="margin:0">تراز کل طلب و بدهی اشخاص (پوزیشن مغازه)</div><small>شامل اول دوره، خرید/فروش و دریافت/پرداخت</small></div><div class="tbl-wrap"><table class="rt"><thead><tr><th>واحد</th><th>طلب ما</th><th>بدهی ما</th><th>خالص</th><th>ارزش خالص</th></tr></thead><tbody>' +
    (LEDGER_STATE.units.filter(u => posMap[u[0]]).map(u => {
      const k = u[0], a = posMap[k][0], b = posMap[k][1], n = a + b, x = n === 0 ? 0 : computeUnitValueIrr(k, n);
      if (x != null) tv += x;
      else tn++;
      return `<tr><td data-label="واحد">${escapeHtml(u[1])}</td><td data-label="طلب ما" class="num d">${formatUnitAmount(a, k)}</td><td data-label="بدهی ما" class="num c">${formatUnitAmount(b, k)}</td><td data-label="خالص" class="num ${n > 0 ? 'd' : n < 0 ? 'c' : ''}">${formatUnitAmount(n, k)} <small>${n > 0 ? 'طلب خالص' : n < 0 ? 'بدهی خالص' : ''}</small></td><td data-label="ارزش خالص" class="num">${x == null ? '<small>بدون نرخ</small>' : formatUnitAmount(roundMoneyByCurrency(x), 'irr') + ' <small>' + sideLabel(x) + '</small>'}</td></tr>`;
    }).join('') || '<tr><td colspan="5"><small>تراکنشی ثبت نشده.</small></td></tr>');

  h += `</tbody></table></div>${hasAnyMarketRates() ? `<div class="b" style="margin-top:6px"><span>جمع ارزش خالص</span><b class="num ${sideCls(tv)}">${formatUnitAmount(roundMoneyByCurrency(tv), 'irr')} <small>${sideLabel(tv)}</small>${tn ? ` <small>(${formatNum(tn)} واحد بدون نرخ)</small>` : ''}</b></div>` : ''}</div>`;

  return h;
}

function renderChecksReportBody() {
  const cqs = LEDGER_STATE.tx.filter(t => !t.void && t.d && t.d.pm === 'چک');
  const stOf = t => t.d.cl ? 'cl' : t.d.bn ? 'bn' : 'open';
  const cq = cqs.filter(t => stOf(t) === CHECK_STATUS_TAB).sort((a, b) => (a.d.cd || 0) - (b.d.cd || 0));
  return '<div class="card"><div class="lbl">دفتر چک‌ها</div><div class="cards">' +
    [['open', 'در جریان'], ['cl', 'وصول‌شده'], ['bn', 'برگشتی']].map(([k, n]) => `<button class="chip${CHECK_STATUS_TAB === k ? ' on' : ''}" onclick="CHECK_STATUS_TAB='${k}';renderApp()">${n} (${formatNum(cqs.filter(t => stOf(t) === k).length)})</button>`).join('') + '</div>' +
    (cq.map(t => `<div class="r"><span>${t.v < 0 ? 'دریافتی' : 'پرداختی'} · ${escapeHtml(getPersonName(t.p))} · شماره ${escapeHtml(t.d.ck || '—')}${t.d.cd ? ' · سررسید ' + formatJalaliText(t.d.cd) : ''}${t.d.pend && !t.d.cl && !t.d.bn ? ' <small class="w">(معلق)</small>' : ''}</span><b class="num ${t.v < 0 ? 'd' : 'c'}">${formatUnitAmount(t.v, 'irr')}</b></div>`).join('') || '<small>موردی نیست.</small>') +
    (cq.length ? `<div class="b" style="margin-top:6px"><span>جمع دریافتی</span><b class="num d">${formatUnitAmount(cq.filter(t => t.v < 0).reduce((a, t) => a + t.v, 0), 'irr')}</b></div><div class="b"><span>جمع پرداختی</span><b class="num c">${formatUnitAmount(cq.filter(t => t.v > 0).reduce((a, t) => a + t.v, 0), 'irr')}</b></div>` : '') +
    '</div>';
}

function renderAuditLogBody() {
  return '<div class="card"><div class="lbl">گزارش تغییرات</div>' +
    ((LEDGER_STATE.log || []).slice(-60).reverse().map(l => `<div class="r"><small>${formatJalaliDateTime(l.t)}${l.u ? ' · ' + escapeHtml(l.u) : ''}</small><span>${escapeHtml(l.a)}</span></div>`).join('') || '<small>هنوز ثبتی نیست.</small>') +
    '</div>';
}

function openFinancialAnalysisReport() {
  if (typeof REPORT_HUB !== 'undefined') REPORT_HUB = 'reports';
  REPORT_TAB = 'fin';
  navigateTo('rep');
}

function setFinancialReportScope(sc) {
  FIN_REPORT_SCOPE = ['all', 'irr', 'gold', 'coins', 'silver', 'fx'].includes(sc) ? sc : 'all';
  renderApp();
}

function renderFinancialDonutSvg(rec, pay, unitCode, netBal) {
  const total = rec + pay;
  const r = 52;
  const c = 2 * Math.PI * r;
  const recDash = total > 0 ? (rec / total) * c : 0;
  const recPct = total > 0 ? Math.round((rec / total) * 1000) / 10 : 0;
  const payPct = total > 0 ? Math.round((100 - recPct) * 10) / 10 : 0;
  const isNetZero = unitCode === 'irr' ? !isSignificantMoney(netBal) : Math.abs(netBal) < 1;
  const netFmt = unitCode === 'irr'
    ? formatUnitAmount(roundMoneyByCurrency(netBal), 'irr')
    : (Math.abs(netBal) / 1000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم';
  const netSignLbl = isNetZero ? 'سر به سر' : (netBal > 0 ? 'تراز طلب ما' : 'تراز بدهی ما');

  return `<div class="fin-donut-wrap">
    <svg class="fin-donut-svg" viewBox="0 0 144 144" role="img" aria-label="نمودار نسبت بدهکاران و بستانکاران">
      <circle cx="72" cy="72" r="${r}" fill="none" stroke="var(--hd)" stroke-width="15"/>
      ${total > 0 ? `<circle cx="72" cy="72" r="${r}" fill="none" stroke="var(--c)" stroke-width="15" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="0" transform="rotate(-90 72 72)"/>
      <circle cx="72" cy="72" r="${r}" fill="none" stroke="var(--d)" stroke-width="15" stroke-dasharray="${recDash.toFixed(2)} ${Math.max(0, c - recDash).toFixed(2)}" stroke-dashoffset="0" transform="rotate(-90 72 72)"/>` : ''}
      <text x="72" y="65" text-anchor="middle" class="fin-donut-sub">${netSignLbl}</text>
      <text x="72" y="86" text-anchor="middle" class="fin-donut-val num">${total > 0 ? toPersianDigits(recPct) + '٪' : '۰'}</text>
    </svg>
    <div class="fin-donut-leg">
      <div class="fin-leg-item">
        <span class="fin-dot d"></span>
        <div class="fin-leg-txt"><small>طلب ما (بدهکاران)</small><b class="num d">${unitCode === 'irr' ? formatUnitAmount(roundMoneyByCurrency(rec), 'irr') : (rec / 1000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم'}</b></div>
        <span class="fin-pct num">${toPersianDigits(recPct)}٪</span>
      </div>
      <div class="fin-leg-item">
        <span class="fin-dot c"></span>
        <div class="fin-leg-txt"><small>بدهی ما (بستانکاران)</small><b class="num c">${unitCode === 'irr' ? formatUnitAmount(roundMoneyByCurrency(pay), 'irr') : (pay / 1000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم'}</b></div>
        <span class="fin-pct num">${toPersianDigits(payPct)}٪</span>
      </div>
      <div class="fin-leg-net">
        <small>خالص:</small>
        <b class="num ${netBal > 0 ? 'd' : netBal < 0 ? 'c' : ''}">${netFmt}</b>
      </div>
    </div>
  </div>`;
}

function renderFinancialAnalysisBody() {
  const fin = computeFinancialAnalysis(FIN_REPORT_SCOPE);
  const fmtAmt = v => fin.unit === 'irr'
    ? formatUnitAmount(roundMoneyByCurrency(v), 'irr')
    : (Math.abs(v) / 1000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + (fin.scope === 'coins' ? ' گرم (۷۵۰)' : fin.scope === 'silver' ? ' گرم نقره (۹۹۹)' : ' گرم');
  const scopes = [['all', 'ارزش کل'], ['irr', 'پول'], ['gold', 'طلا (گرم)'], ['coins', 'سکه و پارسیان (معادل ۷۵۰)'], ['silver', 'نقره (معادل ۹۹۹)'], ['fx', 'ارزها']];
  const maxDeb = fin.debtors.length ? fin.debtors[0].val : 1;
  const maxCred = fin.creditors.length ? fin.creditors[0].val : 1;
  const maxRole = fin.byRole.reduce((mx, r) => Math.max(mx, r.receivable, r.payable), 1);
  const maxPmDir = fin.byPaymentMethod.reduce((mx, x) => Math.max(mx, x.recvIrr || 0, x.payIrr || 0), 1);
  const chk = fin.upcomingChecks || { buckets: [], totalCount: 0, totalRecvIrr: 0, totalPayIrr: 0, netIrr: 0, overdueCount: 0 };
  const maxChkDir = chk.buckets.reduce((mx, b) => Math.max(mx, b.recvIrr || 0, b.payIrr || 0), 1);
  const totalMix = Object.values(fin.txMix).reduce((a, b) => a + b, 0) || 1;
  const mixList = [['buy', 'خرید', 'var(--buy)'], ['sell', 'فروش', 'var(--sell)'], ['recv', 'دریافت', 'var(--recv)'], ['pay', 'پرداخت', 'var(--pay)'], ['tr', 'حواله', 'var(--ac)'], ['cv', 'تبدیل / تسویه', 'var(--cv)']];
  if ((fin.txMix.open || 0) > 0) mixList.push(['open', 'مانده اول دوره', 'var(--mut)']);

  const renderPersonBarList = (list, maxVal, sideCls, emptyTxt) => {
    if (!list.length) return `<small>${emptyTxt}</small>`;
    return `<div class="fin-bars">${list.slice(0, 12).map(it => {
      const pct = maxVal > 0 ? Math.max(4, Math.round((it.val / maxVal) * 100)) : 0;
      return `<button type="button" class="fin-bar-btn" onclick="navigateTo('person',${it.id})">
        <div class="fin-bar-head">
          <span class="fin-bar-name">${escapeHtml(it.name)} <span class="role-tag" data-role="${escapeHtml(it.role)}">${escapeHtml(it.roleLabel)}</span></span>
          <span class="num fin-bar-num ${sideCls}"><b>${fmtAmt(it.val)}</b> <small>(${toPersianDigits(it.sharePct)}٪)</small><span class="fin-bar-chev" aria-hidden="true">‹</span></span>
        </div>
        <div class="fin-bar-track"><div class="fin-bar-fill ${sideCls}" style="width:${pct}%"></div></div>
      </button>`;
    }).join('')}</div>${list.length > 12 ? `<small class="hint" style="display:block;margin-top:6px">نمایش ۱۲ نفر اول از ${toPersianDigits(list.length)} نفر</small>` : ''}`;
  };

  return `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">دامنه تحلیل گرافیکی بدهی و بستانکاری</div>
      <small>${toPersianDigits(fin.activePeopleCount)} شخص فعال · ${toPersianDigits(fin.activeTxCount)} تراکنش</small>
    </div>
    <div class="cards seg">${scopes.map(([k, n]) => `<button type="button" class="chip${fin.scope === k ? ' on' : ''}" onclick="setFinancialReportScope('${k}')">${n}</button>`).join('')}</div>
    ${fin.unpriced.length ? `<div class="fin-warn"><span>برای ارزش‌گذاری ریالی <b>${escapeHtml(fin.unpriced.join('، '))}</b> نرخ روز ثبت نشده است؛ از تب «طلا» یا «سکه» یا با ثبت نرخ در تنظیمات ببینید.</span><button type="button" class="sm" onclick="SETTINGS_TAB='rates';navigateTo('set')">ثبت نرخ روز</button></div>` : ''}
  </div>

  <div class="fin-kpi-grid">
    <div class="kpi2-box fin-kpi d"><small>جمع طلب ما (بدهکاران)</small><b class="num d">${fmtAmt(fin.totalReceivable)}</b><small>${toPersianDigits(fin.debtors.length)} شخص</small></div>
    <div class="kpi2-box fin-kpi c"><small>جمع بدهی ما (بستانکاران)</small><b class="num c">${fmtAmt(fin.totalPayable)}</b><small>${toPersianDigits(fin.creditors.length)} شخص</small></div>
    <div class="kpi2-box fin-kpi"><small>تراز خالص حساب‌ها</small><b class="num ${fin.netBalance > 0 ? 'd' : fin.netBalance < 0 ? 'c' : ''}">${fmtAmt(fin.netBalance)}</b><small>${(fin.unit === 'irr' ? !isSignificantMoney(fin.netBalance) : Math.abs(fin.netBalance) < 1) ? 'سر به سر' : (fin.netBalance > 0 ? 'به نفع مغازه' : 'بدهی خالص مغازه')}</small></div>
    <div class="kpi2-box fin-kpi"><small>وضعیت تسویه اشخاص</small><b class="num">${toPersianDigits(fin.settledCount)} نفر تسویه</b><small>${toPersianDigits(fin.debtors.length + fin.creditors.length)} حساب باز${fin.unpricedCount ? ` · ${toPersianDigits(fin.unpricedCount)} بدون نرخ` : ''}</small></div>
  </div>

  <div class="fin-charts-grid">
    <div class="card">
      <div class="lbl">نسبت کلی طلب و بدهی</div>
      ${renderFinancialDonutSvg(fin.totalReceivable, fin.totalPayable, fin.unit, fin.netBalance)}
    </div>
    <div class="card">
      <div class="lbl">تحلیل گرافیکی بر اساس نقش اشخاص</div>
      ${fin.byRole.length ? `<div class="fin-role-list">${fin.byRole.map(r => {
        const wD = maxRole > 0 ? Math.round((r.receivable / maxRole) * 100) : 0;
        const wC = maxRole > 0 ? Math.round((r.payable / maxRole) * 100) : 0;
        return `<div class="fin-role-row">
          <div class="fin-bar-head">
            <span><span class="role-tag" data-role="${escapeHtml(r.role)}">${escapeHtml(r.label)}</span></span>
            <small class="num">${toPersianDigits(r.debtorsCount)} بدهکار · ${toPersianDigits(r.creditorsCount)} بستانکار</small>
          </div>
          <div class="fin-dual-bars">
            <div class="fin-dual-line"><span class="d num">${fmtAmt(r.receivable)}</span><div class="fin-bar-track"><div class="fin-bar-fill d" style="width:${r.receivable ? Math.max(4, wD) : 0}%"></div></div></div>
            <div class="fin-dual-line"><span class="c num">${fmtAmt(r.payable)}</span><div class="fin-bar-track"><div class="fin-bar-fill c" style="width:${r.payable ? Math.max(4, wC) : 0}%"></div></div></div>
          </div>
        </div>`;
      }).join('')}</div>` : '<small>حساب بازی برای تحلیل نقش‌ها وجود ندارد.</small>'}
    </div>
  </div>

  <div class="fin-charts-grid">
    <div class="card">
      <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">بدهکاران (طلب ما از اشخاص)</div><small class="d">${toPersianDigits(fin.debtors.length)} نفر</small></div>
      ${renderPersonBarList(fin.debtors, maxDeb, 'd', 'در این دامنه هیچ شخصی به ما بدهکار نیست.')}
    </div>
    <div class="card">
      <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">بستانکاران (بدهی ما به اشخاص)</div><small class="c">${toPersianDigits(fin.creditors.length)} نفر</small></div>
      ${renderPersonBarList(fin.creditors, maxCred, 'c', 'در این دامنه هیچ بدهی به اشخاص نداریم.')}
    </div>
  </div>

  <div class="fin-charts-grid">
    <div class="card">
      <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">تحلیل روش‌های دریافت و پرداخت پول</div></div>
      <div class="fin-chk-leg">
        <span class="fin-chk-leg-it"><span class="fin-dot d"></span>دریافتی (ورودی)</span>
        <span class="fin-chk-leg-it"><span class="fin-dot c"></span>پرداختی (خروجی)</span>
      </div>
      <div class="fin-bars">
        ${fin.byPaymentMethod.map(pm => {
          const wRecv = maxPmDir > 0 && pm.recvIrr > 0 ? Math.max(4, Math.round((pm.recvIrr / maxPmDir) * 100)) : 0;
          const wPay = maxPmDir > 0 && pm.payIrr > 0 ? Math.max(4, Math.round((pm.payIrr / maxPmDir) * 100)) : 0;
          return `<div class="fin-bar-item">
            <div class="fin-bar-head">
              <b>${escapeHtml(pm.pm)}</b>
              <span class="num"><small>${toPersianDigits(pm.count)} مورد · جمع </small><b>${formatUnitAmount(roundMoneyByCurrency(pm.totalIrr), 'irr')}</b></span>
            </div>
            <div class="fin-dual-bars">
              <div class="fin-dual-line"><span class="d num">دریافت: ${formatUnitAmount(roundMoneyByCurrency(pm.recvIrr), 'irr')}</span><div class="fin-bar-track"><div class="fin-bar-fill d" style="width:${wRecv}%"></div></div></div>
              <div class="fin-dual-line"><span class="c num">پرداخت: ${formatUnitAmount(roundMoneyByCurrency(pm.payIrr), 'irr')}</span><div class="fin-bar-track"><div class="fin-bar-fill c" style="width:${wPay}%"></div></div></div>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>
    <div class="card">
      <div class="lbl">ترکیب معاملات و عملیات ثبت‌شده</div>
      <div class="fin-bars">
        ${mixList.map(([k, lbl, clr]) => {
          const cnt = fin.txMix[k] || 0;
          const pct = Math.round((cnt / totalMix) * 100);
          return `<div class="fin-bar-item">
            <div class="fin-bar-head"><span>${lbl}</span><span class="num"><b>${toPersianDigits(cnt)}</b> <small>(${toPersianDigits(pct)}٪)</small></span></div>
            <div class="fin-bar-track"><div class="fin-bar-fill" style="width:${cnt ? Math.max(4, pct) : 0}%;background:${clr}"></div></div>
          </div>`;
        }).join('')}
      </div>
    </div>
  </div>

  <div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">نقدینگی چک‌های در جریان بر اساس سررسید</div>
      <button type="button" class="sm" onclick="if(typeof REPORT_HUB!=='undefined')REPORT_HUB='reports';REPORT_TAB='chq';renderApp()">دفتر چک‌ها (${toPersianDigits(chk.totalCount)})</button>
    </div>
    ${chk.totalCount === 0
      ? '<small>هیچ چک در جریانی ثبت نشده است.</small>'
      : `<div class="fin-kpi-grid">
          <div class="kpi2-box fin-kpi d"><small>چک‌های دریافتی در جریان</small><b class="num d">${formatUnitAmount(roundMoneyByCurrency(chk.totalRecvIrr), 'irr')}</b></div>
          <div class="kpi2-box fin-kpi c"><small>چک‌های پرداختی در جریان</small><b class="num c">${formatUnitAmount(roundMoneyByCurrency(chk.totalPayIrr), 'irr')}</b></div>
          <div class="kpi2-box fin-kpi ${chk.netIrr > 0 ? 'd' : chk.netIrr < 0 ? 'c' : ''}"><small>خالص نقدینگی چک‌ها</small><b class="num ${chk.netIrr > 0 ? 'd' : chk.netIrr < 0 ? 'c' : ''}">\u2066${chk.netIrr > 0 ? '+' : chk.netIrr < 0 ? '−' : ''}${formatUnitAmount(roundMoneyByCurrency(chk.netIrr), 'irr')}\u2069</b></div>
          <div class="kpi2-box fin-kpi ${chk.overdueCount > 0 ? 'c' : ''}"><small>چک‌های سررسید گذشته</small><b class="num ${chk.overdueCount > 0 ? 'c' : ''}">${toPersianDigits(chk.overdueCount)} فقره</b></div>
        </div>
        <div class="fin-chk-list">
          ${chk.buckets.map(bk => {
            const wR = maxChkDir > 0 && bk.recvIrr > 0 ? Math.max(4, Math.round((bk.recvIrr / maxChkDir) * 100)) : 0;
            const wP = maxChkDir > 0 && bk.payIrr > 0 ? Math.max(4, Math.round((bk.payIrr / maxChkDir) * 100)) : 0;
            const netSig = isSignificantMoney(bk.netIrr);
            const netCls = netSig ? (bk.netIrr > 0 ? 'd' : 'c') : '';
            const netStr = `\u2066${netSig ? (bk.netIrr > 0 ? '+' : '−') : ''}${formatUnitAmount(roundMoneyByCurrency(bk.netIrr), 'irr')}\u2069`;
            return `<div class="fin-chk-row${bk.key === 'overdue' && bk.count > 0 ? ' overdue' : ''}">
              <div class="fin-bar-head">
                <span class="fin-bar-name">${escapeHtml(bk.label)} <small>(${toPersianDigits(bk.count)} فقره)</small></span>
                <span class="num ${netCls}">خالص: <b>${netStr}</b></span>
              </div>
              <div class="fin-dual-bars">
                <div class="fin-dual-line"><span class="d num">دریافتی (${toPersianDigits(bk.recvCount)}): ${formatUnitAmount(roundMoneyByCurrency(bk.recvIrr), 'irr')}</span><div class="fin-bar-track"><div class="fin-bar-fill d" style="width:${wR}%"></div></div></div>
                <div class="fin-dual-line"><span class="c num">پرداختی (${toPersianDigits(bk.payCount)}): ${formatUnitAmount(roundMoneyByCurrency(bk.payIrr), 'irr')}</span><div class="fin-bar-track"><div class="fin-bar-fill c" style="width:${wP}%"></div></div></div>
              </div>
            </div>`;
          }).join('')}
        </div>`}
  </div>`;
}

let DAILY_RECON_DATE = '';

function setDailyReconDate(offsetOrIso) {
  if (typeof offsetOrIso === 'number') {
    const base = DAILY_RECON_DATE && parseJalaliDate(DAILY_RECON_DATE) ? new Date(parseJalaliDate(DAILY_RECON_DATE)) : new Date();
    if (offsetOrIso === 0) {
      DAILY_RECON_DATE = getTodayJalali();
    } else {
      base.setDate(base.getDate() + offsetOrIso);
      DAILY_RECON_DATE = formatJalaliIso(base.getTime());
    }
  } else if (typeof offsetOrIso === 'string' && parseJalaliDate(offsetOrIso)) {
    DAILY_RECON_DATE = formatJalaliIso(parseJalaliDate(offsetOrIso));
  }
  renderApp();
}

function pickDailyReconDate() {
  openCalendarPicker(DAILY_RECON_DATE || getTodayJalali()).then(v => {
    if (v) setDailyReconDate(v);
  });
}

function renderDailyReconciliationBody() {
  const rec = computeDailyReconciliation(DAILY_RECON_DATE || getTodayJalali());
  const netCls = !isSignificantMoney(rec.cashNetIrr) ? '' : (rec.cashNetIrr > 0 ? 'd' : 'c');
  const netPrefix = isSignificantMoney(rec.cashNetIrr) ? (rec.cashNetIrr > 0 ? '+' : '−') : '';
  return `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">تراز و مغایرت‌گیری روزانه (صندوق هوشمند، بانک و نقدینگی)</div>
      <small class="num">${formatJalaliFull(rec.dayTs)}</small>
    </div>
    <div class="cards" style="margin-bottom:6px">
      <button type="button" class="sm" onclick="setDailyReconDate(-1)">روز قبل</button>
      <button type="button" class="sm pri" onclick="setDailyReconDate(0)">امروز</button>
      <button type="button" class="sm" onclick="setDailyReconDate(1)">روز بعد</button>
      <button type="button" class="sm" onclick="pickDailyReconDate()">انتخاب از تقویم</button>
    </div>
    <div class="fin-kpi-grid">
      <div class="kpi2-box fin-kpi d"><small>ورودی پول امروز (دریافت)</small><b class="num d">${formatUnitAmount(roundMoneyByCurrency(rec.cashInIrr), 'irr')}</b></div>
      <div class="kpi2-box fin-kpi c"><small>خروجی پول امروز (پرداخت)</small><b class="num c">${formatUnitAmount(roundMoneyByCurrency(rec.cashOutIrr), 'irr')}</b></div>
      <div class="kpi2-box fin-kpi ${netCls}"><small>خالص جریان نقدی امروز</small><b class="num ${netCls}">\u2066${netPrefix}${formatUnitAmount(roundMoneyByCurrency(rec.cashNetIrr), 'irr')}\u2069</b></div>
      <div class="kpi2-box fin-kpi"><small>تعداد اسناد ثبت‌شده</small><b class="num">${toPersianDigits(rec.docs.length)} سند</b>${rec.pendingCheckCount ? `<small class="w">${toPersianDigits(rec.pendingCheckCount)} چک معلق</small>` : ''}${rec.bouncedCheckCount ? `<small class="c">${toPersianDigits(rec.bouncedCheckCount)} چک برگشتی</small>` : ''}</div>
    </div>
    ${rec.bouncedCheckCount > 0 ? `<div class="fin-warn" style="margin-top:8px"><span><b>چک برگشتی در این روز:</b> ${toPersianDigits(rec.bouncedCheckCount)} فقره به مبلغ <b class="num c">${formatUnitAmount(roundMoneyByCurrency(rec.bouncedCheckIrr), 'irr')}</b> <small>(در جریان نقدی لحاظ نشده و در حساب طرف حساب اعمال شده است)</small></span></div>` : ''}
  </div>
  <div class="fin-charts-grid">
    <div class="card">
      <div class="lbl">تفکیک ورودی و خروجی پول بر اساس روش پرداخت</div>
      ${rec.cashByPm.length
        ? rec.cashByPm.map(x => `<div class="r"><span><b>${escapeHtml(x.pm)}</b> <small>(${toPersianDigits(x.count)} مورد)</small></span><span class="num"><span class="d">+${formatUnitAmount(roundMoneyByCurrency(x.inIrr), 'irr')}</span> · <span class="c">−${formatUnitAmount(roundMoneyByCurrency(x.outIrr), 'irr')}</span></span></div>`).join('')
        : '<small>در این روز دریافت یا پرداخت پولی مؤثر ثبت نشده است.</small>'}
    </div>
    <div class="card">
      <div class="lbl">ورودی و خروجی فیزیکی طلا، سکه و ارز (دریافت / پرداخت)</div>
      ${rec.physByUnit.length
        ? rec.physByUnit.map(x => `<div class="r"><span><b>${escapeHtml(getUnitMeta(x.u)[1])}</b> <small>(${toPersianDigits(x.count)} مورد)</small></span><span class="num"><span class="d">ورود: ${formatUnitAmount(x.inV, x.u)}</span> · <span class="c">خروج: ${formatUnitAmount(x.outV, x.u)}</span></span></div>`).join('')
        : '<small>در این روز دریافت یا پرداخت فیزیکی طلا/سکه/ارز ثبت نشده است.</small>'}
    </div>
  </div>
  ${rec.tradeByUnit.length ? `<div class="card"><div class="lbl">خلاصه خرید و فروش قیمت‌گذاری‌شده امروز</div>${rec.tradeByUnit.map(x => `<div class="r"><span><b>${escapeHtml(getUnitMeta(x.u)[1])}</b></span><span class="num"><span class="d">خرید: ${formatUnitAmount(x.buyQ, x.u)}</span> · <span class="c">فروش: ${formatUnitAmount(x.sellQ, x.u)}</span></span></div>`).join('')}</div>` : ''}
  <div class="card">
    <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">اسناد ثبت‌شده در این روز</div><small>${toPersianDigits(rec.docs.length)} سند</small></div>
    ${rec.docs.length
      ? rec.docs.map(doc => {
          const t = doc.main;
          return `<div class="r"><span><b>${escapeHtml(getPersonName(t.p))}</b> · <small>${escapeHtml(TX_LABELS[t.k] || '')} · سند ${formatTxDocNumber(t)}</small></span><button type="button" class="sm" onclick="navigateTo('person',${t.p})">مشاهده حساب</button></div>`;
        }).join('')
      : '<small>هیچ سندی در این تاریخ ثبت نشده است.</small>'}
  </div>`;
}

function renderPhysicalBookReconBody() {
  const r = computePhysicalVsBookReconciliation();
  const fmtG = v => (v > 0 ? '+' : v < 0 ? '−' : '') + formatNum(Math.abs(v)) + ' گرم';
  const toneCls = v => Math.abs(v) < 1e-6 ? '' : (v > 0 ? 'd' : 'c');
  const diffGHtml = r.diffGold750 === null
    ? '<small>برای مشاهده مغایرت دقیق (تا سوت)، سرمایه اولیه مغازه را پایین وارد کنید.</small>'
    : `<b class="num ${Math.abs(r.diffGold750) < 0.001 ? 'd' : 'c'}">${Math.abs(r.diffGold750) < 0.001 ? '✔ تراز کامل (مغایرت ۰ گرم)' : (r.diffGold750 > 0 ? `مازاد فیزیکی: ${fmtG(r.diffGold750)}` : `کسری فیزیکی: ${fmtG(r.diffGold750)}`)}</b>`;
  const diffIrrHtml = r.diffIrr === null
    ? '<small>—</small>'
    : `<b class="num ${!isSignificantMoney(r.diffIrr) ? 'd' : 'c'}">${!isSignificantMoney(r.diffIrr) ? '✔ تراز کامل' : formatUnitAmount(r.diffIrr, 'irr')}</b>`;

  return `<div class="card priv-blur">
    <div class="lbl">تراز فیزیکی صندوق هوشمند در برابر دفتر کل</div>
    <p class="hint">مقایسه لحظه‌ای موجودی فیزیکی داخل <b>صندوق هوشمند</b> با خالص تعهد دفتری اشخاص (طلب ما منهای بدهی ما) جهت کشف کسری یا مازاد.</p>
    <div class="tbl-wrap recon-table-wrap">
      <table class="rt">
        <thead><tr><th>دارایی / واحد</th><th>موجودی فیزیکی صندوق</th><th>خالص دفتری اشخاص</th><th>خالص دارایی واقعی مغازه</th></tr></thead>
        <tbody>
          <tr>
            <td data-label="دارایی / واحد"><b>طلای معادل ۷۵۰</b></td>
            <td data-label="موجودی فیزیکی صندوق" class="num">${formatNum(r.safeGold750)} گرم</td>
            <td data-label="خالص دفتری اشخاص" class="num ${toneCls(r.bookGold750)}">${fmtG(r.bookGold750)}</td>
            <td data-label="خالص دارایی واقعی مغازه" class="num ${toneCls(r.equityGold750)}"><b>${fmtG(r.equityGold750)}</b></td>
          </tr>
          <tr>
            <td data-label="دارایی / واحد"><b>نقره معادل ۹۹۹</b></td>
            <td data-label="موجودی فیزیکی صندوق" class="num">${formatNum(r.safeSilver999)} گرم</td>
            <td data-label="خالص دفتری اشخاص" class="num ${toneCls(r.bookSilver999)}">${fmtG(r.bookSilver999)}</td>
            <td data-label="خالص دارایی واقعی مغازه" class="num ${toneCls(r.equitySilver999)}"><b>${fmtG(r.equitySilver999)}</b></td>
          </tr>
          <tr>
            <td data-label="دارایی / واحد"><b>وجه نقد (${LEDGER_STATE.cur === 'irt' ? 'تومان' : 'ریال'})</b></td>
            <td data-label="موجودی فیزیکی صندوق" class="num">${formatUnitAmount(r.safeIrr, 'irr')}</td>
            <td data-label="خالص دفتری اشخاص" class="num ${r.bookIrr > 0 ? 'd' : r.bookIrr < 0 ? 'c' : ''}">${formatUnitAmount(r.bookIrr, 'irr')}</td>
            <td data-label="خالص دارایی واقعی مغازه" class="num ${r.equityIrr > 0 ? 'd' : r.equityIrr < 0 ? 'c' : ''}"><b>${formatUnitAmount(r.equityIrr, 'irr')}</b></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div class="kpi2" style="margin-top:10px">
      <div class="kpi2-box"><small>وضعیت مغایرت وزنی (طلای ۷۵۰)</small>${diffGHtml}</div>
      <div class="kpi2-box"><small>وضعیت مغایرت نقدی</small>${diffIrrHtml}</div>
    </div>
  </div>
  <div class="card">
    <div class="lbl">تنظیم سرمایه اولیه مغازه (برای محاسبه دقیق کسری / مازاد)</div>
    <p class="hint">سرمایه خالص ابتدای دوره خود را وارد کنید تا برنامه «سرمایه اولیه + سود خالص» را با «دارایی واقعی فعلی» مقایسه کند.</p>
    <div class="duo">
      ${renderTextFieldHtml('rc_init_g', 'سرمایه اولیه طلا (گرم ۷۵۰)', `value="${r.initCap.gold750 ? escapeHtml(String(r.initCap.gold750)) : ''}" inputmode="decimal" placeholder="مثلاً ۵۰۰"`, 'n')}
      ${renderTextFieldHtml('rc_init_ag', 'سرمایه اولیه نقره (گرم ۹۹۹)', `value="${r.initCap.silver999 ? escapeHtml(String(r.initCap.silver999)) : ''}" inputmode="decimal" placeholder="مثلاً ۱۰۰۰"`, 'n')}
    </div>
    ${renderMoneyFieldHtml('rc_init_irr', 'سرمایه اولیه نقدی')}
    <button type="button" class="pri wide" style="margin-top:8px" onclick="saveInitialCapitalFromRecon()">ذخیره سرمایه اولیه و محاسبه مغایرت</button>
  </div>`;
}

let MELT_CALC_STATE = {
  sent: [{ w: '', k: '' }],
  recvW: '',
  recvK: ''
};

function syncMeltCalcFromDom() {
  if (!Array.isArray(MELT_CALC_STATE.sent) || !MELT_CALC_STATE.sent.length) {
    MELT_CALC_STATE.sent = [{ w: '', k: '' }];
  }
  MELT_CALC_STATE.sent.forEach((it, idx) => {
    const wEl = byId('mc_w_' + idx);
    const kEl = byId('mc_k_' + idx);
    if (wEl) it.w = wEl.value;
    if (kEl) it.k = kEl.value;
  });
  const rwEl = byId('mc_rw');
  const rkEl = byId('mc_rk');
  if (rwEl) MELT_CALC_STATE.recvW = rwEl.value;
  if (rkEl) MELT_CALC_STATE.recvK = rkEl.value;
}

function addMeltCalcRow() {
  syncMeltCalcFromDom();
  MELT_CALC_STATE.sent.push({ w: '', k: '' });
  renderApp();
  const el = byId('mc_w_' + (MELT_CALC_STATE.sent.length - 1));
  if (el) { try { el.focus(); } catch (e) {} }
}

function removeMeltCalcRow(idx) {
  syncMeltCalcFromDom();
  if (MELT_CALC_STATE.sent.length <= 1) return;
  MELT_CALC_STATE.sent.splice(idx, 1);
  renderApp();
}

function clearMeltCalcForm() {
  MELT_CALC_STATE = { sent: [{ w: '', k: '' }], recvW: '', recvK: '' };
  renderApp();
}

function buildMeltCalcResultHtml() {
  const sentData = (MELT_CALC_STATE.sent || []).map(it => ({ w: parseNumber(it.w), k: parseNumber(it.k) }));
  const rw = parseNumber(MELT_CALC_STATE.recvW);
  const rk = parseNumber(MELT_CALC_STATE.recvK);
  const res = calculateMeltAssayAnalysis(sentData, rw, rk, DEFAULT_MELT_NORMAL_LOSS_RATE);
  if (!(res.sentTotalW > 0)) {
    return '<small class="hint">وزن و عیار قطعات ارسالی را وارد کنید تا عیار میانگین ارسالی، وزن مورد انتظار (با حد نرمال ۰٫۰۰۵ گرم در هر گرم) و کسری دقیق محاسبه شود.</small>';
  }
  const fmtG = v => formatNum(v) + ' گرم';
  const fmtSignedG = v => (v > 0 ? '+' : v < 0 ? '−' : '') + formatNum(Math.abs(v)) + ' گرم';
  const fmtSignedK = v => (v > 0 ? '+' : v < 0 ? '−' : '') + formatNum(Math.abs(v));

  let recvHtml = '';
  if (res.hasRecv) {
    const scaleLbl = res.scaleLossW > 0 ? `کسری وزن ترازو: ${fmtG(res.scaleLossW)}` : res.scaleLossW < 0 ? `مازاد وزن ترازو: ${fmtG(Math.abs(res.scaleLossW))}` : 'بدون تغییر وزن ترازو';
    const scaleNormNote = res.excessScaleLossW > 0.0005
      ? `(${fmtG(res.excessScaleLossW)} بیشتر از حد نرمال)`
      : (res.excessScaleLossW < -0.0005 ? `(${fmtG(Math.abs(res.excessScaleLossW))} بهتر از حد نرمال)` : '(دقیقاً در حد نرمال)');
    const kTone = res.purityDiffK > 0 ? 'd' : res.purityDiffK < 0 ? 'c' : '';
    const kLbl = res.purityDiffK > 0 ? `افزایش عیار (${fmtSignedK(res.purityDiffK)})` : res.purityDiffK < 0 ? `افت عیار (${fmtSignedK(res.purityDiffK)})` : 'بدون تغییر عیار';
    const eqTone = res.eq750Loss > 0.0005 ? 'c' : res.eq750Loss < -0.0005 ? 'd' : '';
    const eqLbl = res.eq750Loss > 0.0005
      ? `کسری واقعی ۷۵۰: ${fmtG(res.eq750Loss)}`
      : res.eq750Loss < -0.0005
        ? `مازاد واقعی ۷۵۰: ${fmtG(Math.abs(res.eq750Loss))}`
        : 'بدون کسری ۷۵۰ (تراز کامل)';
    const eqNormNote = res.excessEq750Loss > 0.0005
      ? `کسری غیرنرمال (مازاد بر ۰٫۰۰۵): ${fmtG(res.excessEq750Loss)}`
      : `در محدوده نرمال / مطلوب (${fmtSignedG(-res.excessEq750Loss)} نسبت به حد نرمال)`;

    recvHtml = `<div class="kpi2" style="margin-top:8px">
      <div class="kpi2-box"><small>مقایسه وزنی (ترازو)</small><b class="num ${res.excessScaleLossW > 0.0005 ? 'c' : 'd'}">${scaleLbl}</b><small>${scaleNormNote}</small></div>
      <div class="kpi2-box"><small>مقایسه عیاری (ارسالی ${formatNum(res.sentAvgK)} ← دریافتی ${formatNum(res.recvK)})</small><b class="num ${kTone}">${kLbl}</b><small>وزن مورد انتظار در عیار ${formatNum(res.recvK)}: ${fmtG(res.expectedWAtRecvK)}</small></div>
      <div class="kpi2-box"><small>معادل ۷۵۰ دریافتی در برابر ارسالی</small><b class="num">${fmtG(res.recvEq750)} از ${fmtG(res.sentEq750)}</b><small>حداقل مورد انتظار (با حد نرمال): ${fmtG(res.expectedEq750)}</small></div>
      <div class="kpi2-box"><small>نتیجه نهایی (کسری / مازاد واقعی طلای ۷۵۰)</small><b class="num ${eqTone}">${eqLbl}</b><small>${eqNormNote}</small></div>
    </div>
    ${res.eq750Loss > 0.0005 ? `<button type="button" class="pri wide" style="margin-top:8px" onclick="recordMeltLossToExpenses()">ثبت کسری واقعی (${fmtG(res.eq750Loss)} طلای ۷۵۰) در هزینه‌های مغازه</button>` : ''}`;
  }

  return `<div class="kpi2" style="margin-top:8px">
    <div class="kpi2-box"><small>جمع وزن و عیار ارسالی (${formatNum(res.pieceCount)} قطعه)</small><b class="num">${fmtG(res.sentTotalW)} · عیار ${formatNum(res.sentAvgK)}</b><small>معادل ۷۵۰ ارسالی: ${fmtG(res.sentEq750)}</small></div>
    <div class="kpi2-box"><small>وزن مورد انتظار پس از ذوب (حد نرمال ۰٫۰۰۵ گرم/گرم)</small><b class="num d">${fmtG(res.expectedWAtSentK)}</b><small>کسر نرمال مجاز: ${fmtG(res.normalLossW)} (${fmtG(res.normalLossEq750)} به ۷۵۰)</small></div>
  </div>${recvHtml}`;
}

function updateMeltCalcLive() {
  syncMeltCalcFromDom();
  const box = byId('melt_calc_res');
  if (box) box.innerHTML = buildMeltCalcResultHtml();
}

function recordMeltLossToExpenses() {
  syncMeltCalcFromDom();
  const sentData = (MELT_CALC_STATE.sent || []).map(it => ({ w: parseNumber(it.w), k: parseNumber(it.k) }));
  const rw = parseNumber(MELT_CALC_STATE.recvW);
  const rk = parseNumber(MELT_CALC_STATE.recvK);
  const res = calculateMeltAssayAnalysis(sentData, rw, rk, DEFAULT_MELT_NORMAL_LOSS_RATE);
  if (!(res.eq750Loss > 0)) {
    return showAlert('کسری وزنی ۷۵۰ برای ثبت وجود ندارد.');
  }
  const note = `ذوب ${formatNum(res.sentTotalW)} گرم (عیار ${formatNum(res.sentAvgK)}) ← دریافت ${formatNum(res.recvW)} گرم (عیار ${formatNum(res.recvK)})`;
  addShopExpense({ cat: 'melt_loss', g750: res.eq750Loss, irr: 0, note });
  renderApp();
  if (typeof toast === 'function') toast('✔ کسری ذوب در هزینه‌های مغازه ثبت شد', 'ok');
}

function renderExpensesAndMeltBody() {
  const exp = computeShopExpensesSummary();
  const pnl = typeof computeGoldFirstPnL === 'function' ? computeGoldFirstPnL({}) : null;
  const grossG = pnl ? (pnl.totals.netGold750 || 0) : 0;
  const grossIrr = pnl ? (pnl.totals.netIrr || 0) : 0;
  const netG = Math.round((grossG - exp.totalGold750) * 1000) / 1000;
  const netIrr = Math.round(grossIrr - exp.totalIrr);

  return `<div class="card">
    <div class="top" style="margin-bottom:4px">
      <div>
        <div class="lbl" style="margin:0">محاسبه‌گر ذوب و ری‌گیری</div>
        <small class="hint">برای دسترسی یکپارچه به همه محاسبه‌گرها، ابزار دقیق ذوب و ری‌گیری (حد نرمال ۰٫۰۰۵ گرم/گرم) به بخش «ابزار» منتقل شده است.</small>
      </div>
      <button type="button" class="pri sm" onclick="openToolsHub('melt')">باز کردن در ابزار</button>
    </div>
  </div>
  <div class="card">
    <div class="lbl">ثبت مستقیم اجرت، کارمزد و هزینه‌های مغازه</div>
    <p class="hint">کسری ذوب وزنی و هزینه‌های آزمایشگاه/کارمزد به‌طور خودکار از سود خالص وزنی و ریالی مغازه کسر می‌شوند.</p>
    <div class="f"><label for="exp_cat">نوع هزینه / کسری</label><select id="exp_cat">${Object.keys(SHOP_EXPENSE_LABELS).map(k => `<option value="${k}">${SHOP_EXPENSE_LABELS[k]}</option>`).join('')}</select></div>
    <div class="duo">
      ${renderTextFieldHtml('exp_g', 'کسری وزنی (گرم ۷۵۰ — اختیاری)', 'inputmode="decimal" placeholder="مثلاً ۰/۱۵۰"', 'n')}
      ${renderMoneyFieldHtml('exp_irr', 'مبلغ هزینه (اختیاری)')}
    </div>
    ${renderTextFieldHtml('exp_note', 'شرح / بابت (اختیاری)', 'placeholder="مثلاً هزینه آزمایشگاه یا کارمزد حواله"', '')}
    <button type="button" class="pri wide" style="margin-top:6px" onclick="submitShopExpenseForm()">+ ثبت هزینه / کسری ذوب</button>
  </div>
  <div class="card priv-blur">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">خلاصه هزینه‌ها و اثر بر سود خالص (${formatNum(exp.items.length)} مورد)</div>
    </div>
    <div class="kpi2">
      <div class="kpi2-box"><small>کل کسری وزنی ثبت‌شده</small><b class="num c">${formatNum(exp.totalGold750)} گرم ۷۵۰</b></div>
      <div class="kpi2-box"><small>کل هزینه‌های نقدی ثبت‌شده</small><b class="num c">${formatUnitAmount(exp.totalIrr, 'irr')}</b></div>
      <div class="kpi2-box"><small>سود خالص طلا (پس از کسر کسری)</small><b class="num ${netG >= 0 ? 'd' : 'c'}">${(netG > 0 ? '+' : netG < 0 ? '−' : '') + formatNum(Math.abs(netG))} گرم ۷۵۰</b></div>
      <div class="kpi2-box"><small>سود خالص پولی (پس از کسر هزینه)</small><b class="num ${netIrr >= 0 ? 'd' : 'c'}">${formatUnitAmount(netIrr, 'irr')}</b></div>
    </div>
    ${exp.items.length
      ? exp.items.slice(0, 30).map(it => `<div class="exp-row">
          <span><b>${escapeHtml(SHOP_EXPENSE_LABELS[it.cat] || it.cat)}</b> · <small class="num">${toPersianDigits(formatJalaliIso(it.t))}</small>${it.note ? ' · ' + escapeHtml(it.note) : ''}</span>
          <span class="row" style="margin:0;gap:6px">${it.g750 > 0 ? `<b class="num c">${formatNum(it.g750)} گرم</b>` : ''}${it.irr > 0 ? `<b class="num c">${formatUnitAmount(it.irr, 'irr')}</b>` : ''}<button type="button" class="sm bad" onclick="deleteShopExpense('${escapeHtml(it.id)}')">حذف</button></span>
        </div>`).join('')
      : '<small class="hint">هنوز هزینه یا کسری ذوبی ثبت نشده است.</small>'}
  </div>`;
}

function renderPeriodCloseBody() {
  const exp = computeShopExpensesSummary();
  const pnl = typeof computeGoldFirstPnL === 'function' ? computeGoldFirstPnL({}) : null;
  const rec = computePhysicalVsBookReconciliation();
  const grossG = pnl ? (pnl.totals.netGold750 || 0) : 0;
  const grossIrr = pnl ? (pnl.totals.netIrr || 0) : 0;
  const netG = Math.round((grossG - exp.totalGold750) * 1000) / 1000;
  const netIrr = Math.round(grossIrr - exp.totalIrr);
  const periods = Array.isArray(LEDGER_STATE.periods) ? LEDGER_STATE.periods.slice().reverse() : [];

  return `<div class="card priv-blur">
    <div class="lbl">پیش‌نمایش ترازنامه دوره فعلی</div>
    <div class="kpi2">
      <div class="kpi2-box"><small>سود خالص طلا (پس از کسر هزینه‌ها)</small><b class="num ${netG >= 0 ? 'd' : 'c'}">${(netG > 0 ? '+' : netG < 0 ? '−' : '') + formatNum(Math.abs(netG))} گرم ۷۵۰</b></div>
      <div class="kpi2-box"><small>سود خالص پولی (پس از کسر هزینه‌ها)</small><b class="num ${netIrr >= 0 ? 'd' : 'c'}">${formatUnitAmount(netIrr, 'irr')}</b></div>
      <div class="kpi2-box"><small>موجودی فیزیکی طلا در صندوق</small><b class="num">${formatNum(rec.safeGold750)} گرم ۷۵۰</b></div>
      <div class="kpi2-box"><small>خالص دفتری طلای اشخاص</small><b class="num ${rec.bookGold750 >= 0 ? 'd' : 'c'}">${(rec.bookGold750 > 0 ? '+' : rec.bookGold750 < 0 ? '−' : '') + formatNum(Math.abs(rec.bookGold750))} گرم ۷۵۰</b></div>
    </div>
  </div>
  <div class="card">
    <div class="lbl">بستن دوره مالی (ترازنامه ماهانه / سالانه)</div>
    <p class="hint">یک ترازنامه قطعی از سود خالص وزنی و ریالی، موجودی صندوق و مانده دفتری ثبت می‌کند. تاریخچه معاملات شما کاملاً محفوظ می‌ماند.</p>
    ${renderTextFieldHtml('pc_title', 'عنوان دوره مالی', `value="بستن دوره ${toPersianDigits(getTodayJalali())}" placeholder="مثلاً ترازنامه آذر ۱۴۰۵"`, '')}
    <label class="row" style="margin:8px 0;cursor:pointer"><input type="checkbox" id="pc_lock" checked style="width:auto;min-height:auto"><span>قفل کردن حساب همه اشخاص فعال تا لحظه فعلی (جلوگیری از تغییر اسناد دوره بسته‌شده)</span></label>
    <button type="button" class="pri wide" onclick="submitCloseFinancialPeriod()">ثبت ترازنامه و بستن دوره مالی</button>
    ${periods.length
      ? `<div style="margin-top:12px"><div class="lbl">تاریخچه دوره‌های بسته‌شده (${formatNum(periods.length)})</div>${periods.map(pr => `<div class="exp-row">
          <span><b>${escapeHtml(pr.title)}</b> <small class="num">(${toPersianDigits(pr.closeJalali)})</small>${pr.lockedCount ? ` · <small>قفل ${formatNum(pr.lockedCount)} حساب</small>` : ''}</span>
          <span class="num"><b>طلا: ${formatNum(pr.netGold750)} گرم</b> · <b>پولی: ${formatUnitAmount(pr.netIrr, 'irr')}</b></span>
        </div>`).join('')}</div>`
      : ''}
  </div>`;
}

function renderReportsView() {
  const isTools = typeof REPORT_HUB !== 'undefined' && REPORT_HUB === 'tools';
  const tabs = [['per', 'دوره‌ای'], ['daily', 'تراز روزانه'], ['recon', 'تراز فیزیکی/دفتری'], ['fin', 'گزارش مالی'], ['search', 'جستجو'], ['pos', 'پوزیشن و سود'], ['exp', 'هزینه‌ها'], ['close', 'بستن دوره'], ['chq', 'چک‌ها'], ['log', 'تغییرات']];
  if (!tabs.some(x => x[0] === REPORT_TAB)) REPORT_TAB = 'per';
  ACTIVE_REPORT_DOC = null;
  const hubSwitch = `<div class="hub-switch" role="tablist" aria-label="بخش گزارش و ابزار">
    <button type="button" role="tab" aria-selected="${!isTools ? 'true' : 'false'}" class="${!isTools ? 'on' : ''}" onclick="REPORT_HUB='reports';renderApp()">گزارش‌ها</button>
    <button type="button" role="tab" aria-selected="${isTools ? 'true' : 'false'}" class="${isTools ? 'on' : ''}" onclick="REPORT_HUB='tools';if(typeof TOOLS_PENDING_AUTO_FOCUS!=='undefined')TOOLS_PENDING_AUTO_FOCUS=(typeof TOOLS_TAB==='undefined'||TOOLS_TAB==='eq750');renderApp()">ابزارهای محاسباتی</button>
  </div>`;
  if (isTools && typeof renderToolsContentHtml === 'function') {
    return `<div class="mob-pane">
      <div class="top"><h2>گزارش و ابزار <small style="font-weight:700">(${escapeHtml(getActiveShop().name)})</small></h2></div>
      ${hubSwitch}
      <div class="mob-scroll">${renderToolsContentHtml()}</div>
    </div>`;
  }
  return `<div class="mob-pane">
    <div class="top"><h2>گزارش و ابزار <small style="font-weight:700">(${escapeHtml(getActiveShop().name)})</small></h2><button type="button" class="pri sm" onclick="openPnlChart()">نمودار سود و زیان</button></div>
    ${hubSwitch}
    <div class="cards seg rep-chips">${tabs.map(([k, n]) => `<button class="chip${REPORT_TAB === k ? ' on' : ''}" onclick="REPORT_TAB='${k}';renderApp()">${n}</button>`).join('')}</div>
    <div class="mob-scroll">${({ per: renderPeriodReportBody, daily: renderDailyReconciliationBody, recon: renderPhysicalBookReconBody, fin: renderFinancialAnalysisBody, search: renderSearchPanel, pos: renderPositionReportBody, exp: renderExpensesAndMeltBody, close: renderPeriodCloseBody, chq: renderChecksReportBody, log: renderAuditLogBody })[REPORT_TAB]()}</div>
  </div>`;
}

function renderBackupContentHtml() {
  let lb = null;
  try { lb = JSON.parse(localStorage.getItem(getShopBackupKey()) || 'null'); } catch (e) {}
  const last = getMinMaxTimestamps(LEDGER_STATE.tx).last, kb = Math.round(JSON.stringify(LEDGER_STATE).length * 2 / 1024);

  const tabs = `<div class="safe-subnav" style="margin-bottom:8px">
    <button type="button" class="${BACKUP_TAB === 'save' ? 'on' : ''}" onclick="BACKUP_TAB='save';renderApp()">پشتیبان و خروجی</button>
    <button type="button" class="${BACKUP_TAB === 'restore' ? 'on' : ''}" onclick="BACKUP_TAB='restore';renderApp()">بازیابی و ادغام</button>
    <button type="button" class="${BACKUP_TAB === 'storage' ? 'on' : ''}" onclick="BACKUP_TAB='storage';renderApp()">حافظه و ایمنی</button>
  </div>`;

  let body = '';
  if (BACKUP_TAB === 'save') {
    body = `<div class="kpi2 kpi4">
        <div class="kpi2-box"><small>اشخاص مغازه</small><b class="num">${formatNum(LEDGER_STATE.people.length)} نفر</b></div>
        <div class="kpi2-box"><small>تراکنش‌ها</small><b class="num">${formatNum(LEDGER_STATE.tx.length)} ردیف</b></div>
        <div class="kpi2-box"><small>آخرین تراکنش</small><b class="num">${last ? toPersianDigits(formatJalaliTimestamp(last)) : '—'}</b></div>
        <div class="kpi2-box"><small>آخرین پشتیبان</small><b class="num">${lb ? toPersianDigits(lb.j) : 'دانلود نشده'}</b></div>
      </div>
      <div class="cards-grid">
        <div class="card"><div class="lbl">دانلود پشتیبان کامل مغازه (JSON)</div><p class="hint">همه اطلاعات مغازه «${escapeHtml(getActiveShop().name)}» با کد کنترل SHA-256 ذخیره می‌شود.</p><button class="pri wide" onclick="downloadShopBackup()">دانلود فایل پشتیبان (JSON)</button></div>
        <div class="card"><div class="lbl">خروجی اکسل و جدول مالی (CSV)</div><p class="hint">خروجی استاندارد اکسل و مهاجرت تراکنش‌ها و مانده حساب‌های مغازه فعلی با فرمت CSV.</p><div class="duo"><button onclick="exportAllTransactionsCsv()">خروجی تراکنش‌ها (CSV)</button><button onclick="exportAllBalancesCsv()">خروجی مانده اشخاص (CSV)</button></div></div>
        <div class="card"><div class="lbl">مهاجرت یکپارچه همه مغازه‌ها (JSON)</div><p class="hint">تمامی ${formatNum(SHOPS_REGISTRY.shops.length)} مغازه و اطلاعات آن‌ها را در یک فایل پشتیبان برای انتقال به دستگاه جدید خروجی می‌گیرد.</p><button class="wide" onclick="downloadAllShopsBackup()">دانلود بسته مهاجرت کل مغازه‌ها (JSON)</button></div>
      </div>`;
  } else if (BACKUP_TAB === 'restore') {
    body = `<div class="cards-grid">
        <div class="card"><div class="lbl">بررسی سلامت فایل پشتیبان</div><p class="hint">بدون تغییر اطلاعات، کد کنترل و تعداد رکوردها را بررسی می‌کند.</p><label class="btn">انتخاب فایل برای بررسی (JSON)<input type="file" accept=".json" onchange="verifyBackupFile(event)" hidden></label></div>
        <div class="card"><div class="lbl">بازیابی و مهاجرت کامل (JSON)</div><p class="hint">پشتیبان تک‌مغازه فقط «${escapeHtml(getActiveShop().name)}» و بسته مهاجرت همه مغازه‌ها را جایگزین می‌کند.</p><label class="btn">بازیابی از فایل پشتیبان (JSON)<input type="file" accept=".json" onchange="importRestoreBackup(event)" hidden></label></div>
        <div class="card"><div class="lbl">ادغام با دستگاه دیگر (JSON)</div><p class="hint">تراکنش‌های جدید را اضافه می‌کند و چیزی پاک نمی‌شود.</p><label class="btn">ادغام فایل پشتیبان (JSON)<input type="file" accept=".json" onchange="importMergeBackup(event)" hidden></label></div>
        <div class="card"><div class="lbl">درون‌ریزی و مهاجرت از فایل CSV</div><p class="hint">فایل CSV خروجی دفتر حساب یا اکسل را خوانده و اشخاص و تراکنش‌ها را به مغازه «${escapeHtml(getActiveShop().name)}» اضافه می‌کند.</p><label class="btn">انتخاب و درون‌ریزی فایل CSV<input type="file" accept=".csv,text/csv" onchange="importCsvBackupFile(event)" hidden></label></div>
      </div>`;
  } else {
    const rem = typeof getBackupReminderSettings === 'function' ? getBackupReminderSettings() : { everyTx: 10, everyHours: 24 };
    const txOpts = [5, 10, 25, 50];
    const hrOpts = [[12, '۱۲ ساعت'], [24, '۱ روز'], [72, '۳ روز'], [168, '۷ روز']];
    body = `<div class="cards-grid">
        <div class="card"><div class="lbl">تنظیم یادآور پشتیبان‌گیری محلی</div><p class="hint">داده‌ها فقط روی این دستگاه ذخیره می‌شوند. مشخص کنید هر چند تراکنش یا چند ساعت یک‌بار هشدار پشتیبان نمایش داده شود.</p>
          <div class="lbl" style="font-size:12.5px;margin:6px 0 4px">یادآوری بر اساس تعداد تراکنش جدید</div>
          <div class="cards g4">${txOpts.map(n => `<button type="button" class="chip${rem.everyTx === n ? ' on' : ''}" onclick="saveBackupReminderSettings({everyTx:${n}})">هر ${toPersianDigits(n)} ردیف</button>`).join('')}</div>
          <div class="lbl" style="font-size:12.5px;margin:8px 0 4px">یادآوری بر اساس گذشت زمان</div>
          <div class="cards g4">${hrOpts.map(([h, l]) => `<button type="button" class="chip${rem.everyHours === h ? ' on' : ''}" onclick="saveBackupReminderSettings({everyHours:${h}})">${l}</button>`).join('')}</div>
        </div>
        <div class="card"><div class="lbl">محل و حجم ذخیره‌سازی</div><p class="hint">اطلاعات مغازه «${escapeHtml(getActiveShop().name)}» به‌صورت محلی و آفلاین ذخیره می‌شود (${ACTIVE_IDB ? 'IndexedDB: ' + escapeHtml(getShopDbName()) : 'حافظه مرورگر'}).</p><div class="b"><span>حجم مصرفی فعلی</span><b class="num">${formatNum(kb)} کیلوبایت${ACTIVE_IDB ? '' : ' (' + formatNum(Math.round(kb / 50)) + '٪)'}</b></div></div>
        ${getLegacySafetyKeys().length ? `<div class="card"><div class="lbl">نسخه‌های ایمنی قدیمی (${formatNum(getLegacySafetyKeys().length)} مورد)</div><p class="hint">نسخه‌های اضطراری بازمانده از ارتقا که در صورت نیاز قابل پاک‌سازی هستند.</p><button class="bad wide" onclick="clearLegacySafetyKeys()">پاک کردن نسخه‌های ایمنی قدیمی</button></div>` : '<div class="card"><small>هیچ نسخه ایمنی اضافی یا قدیمی در حافظه وجود ندارد.</small></div>'}
      </div>`;
  }

  return `<div class="mob-scroll">${tabs}${body}</div>`;
}

function renderBackupView() {
  return `<div class="mob-pane"><div class="top"><h2>پشتیبان‌گیری <small style="font-weight:700">(${escapeHtml(getActiveShop().name)})</small></h2></div>${renderBackupContentHtml()}</div>`;
}

let SETTINGS_EDIT_LOCK = { dv: false, cw: false };
let CALC_ACCORDION = { rt: false, dv: false, cw: false, cur: false, usr: false, test: false, arch: false };

function setDisplayDecimals(n) {
  const valDp = n === 2 ? 2 : 3;
  if (LEDGER_STATE.dp === valDp) return;
  LEDGER_STATE.dp = valDp;
  saveLedger();
  renderApp();
}

function unlockSettingsEdit(k) {
  SETTINGS_TAB = 'rates';
  SETTINGS_EDIT_LOCK[k] = true;
  CALC_ACCORDION[k] = true;
  renderApp();
}

function cancelSettingsEdit(k) {
  SETTINGS_EDIT_LOCK[k] = false;
  renderApp();
}

async function confirmSaveMizanDivisor() {
  const el = byId('dvf');
  if (!el) return;
  const v = parseNumber(el.value);
  if (!isFinite(v) || v <= 0 || v >= 20) {
    el.value = String(getMizanDivisor());
    return showAlert('ضریب مظنه باید عددی مثبت و معتبر باشد (مقدار استاندارد: ۴٫۳۳۱۸).');
  }
  const prev = getMizanDivisor();
  if (Math.abs(v - prev) < 1e-9) {
    SETTINGS_EDIT_LOCK.dv = false;
    return renderApp();
  }
  if (!await showConfirm(`آیا از تغییر ضریب مظنه از ${prev.toLocaleString('fa-IR', { maximumFractionDigits: 4 })} به ${v.toLocaleString('fa-IR', { maximumFractionDigits: 4 })} مطمئن هستید؟\n\nمقدار استاندارد بازار ۴٫۳۳۱۸ است و تغییر آن قیمت هر گرم طلای ۷۵۰ را از روی مظنه تغییر می‌دهد.`)) {
    return;
  }
  if (Math.abs(v - DEFAULT_MIZAN_DIVISOR) < 1e-9) delete LEDGER_STATE.dv;
  else LEDGER_STATE.dv = v;
  SETTINGS_EDIT_LOCK.dv = false;
  appendAuditLog(`تغییر ضریب مظنه از ${prev} به ${v}`);
  saveLedger();
  renderApp();
  showAlert('✔ ضریب مظنه با موفقیت تغییر یافت و ذخیره شد.');
}

async function resetMizanDivisorDefault() {
  const prev = getMizanDivisor();
  if (Math.abs(prev - DEFAULT_MIZAN_DIVISOR) < 1e-9) {
    SETTINGS_EDIT_LOCK.dv = false;
    return renderApp();
  }
  if (!await showConfirm(`ضریب مظنه از ${prev.toLocaleString('fa-IR', { maximumFractionDigits: 4 })} به مقدار استاندارد ۴٫۳۳۱۸ بازگردانده شود؟`)) return;
  delete LEDGER_STATE.dv;
  SETTINGS_EDIT_LOCK.dv = false;
  appendAuditLog(`بازگردانی ضریب مظنه از ${prev} به استاندارد ${DEFAULT_MIZAN_DIVISOR}`);
  saveLedger();
  renderApp();
  showAlert('✔ ضریب مظنه به مقدار استاندارد ۴٫۳۳۱۸ بازگشت.');
}

const COIN_WEIGHT_GROUPS = [
  { id: '1', label: 'تمام سکه (بانکی و غیربانکی)', keys: ['cb1', 'cn1'], std: 8.13 },
  { id: '2', label: 'نیم سکه (بانکی و غیربانکی)', keys: ['cb2', 'cn2'], std: 4.06 },
  { id: '3', label: 'ربع سکه (بانکی و غیربانکی)', keys: ['cb3', 'cn3'], std: 2.03 },
  { id: '4', label: 'سکه گرمی بانکی', keys: ['c4'], std: 1.01 }
];

async function confirmSaveCoinWeights() {
  const diffs = [];
  for (const g of COIN_WEIGHT_GROUPS) {
    const el = byId('cw_g' + g.id);
    if (!el) continue;
    const v = parseNumber(el.value);
    if (!isFinite(v) || v <= 0 || v > 100) {
      el.value = String(LEDGER_STATE.cw[g.keys[0]] || g.std);
      return showAlert(`وزن ${g.label} باید عددی مثبت و معتبر (بر حسب گرم) باشد.`);
    }
    const prev = LEDGER_STATE.cw[g.keys[0]] || g.std;
    const mismatch = g.keys.some(k => Math.abs((LEDGER_STATE.cw[k] || 0) - v) > 1e-9);
    if (mismatch) diffs.push({ g, prev, next: v });
  }
  if (!diffs.length) {
    SETTINGS_EDIT_LOCK.cw = false;
    return renderApp();
  }
  const msg = diffs.map(d => `• ${d.g.label}: ${d.prev} ← ${d.next} گرم`).join('\n');
  if (!await showConfirm(`آیا تغییرات وزن سکه‌ها را تأیید می‌کنید؟\n\n${msg}\n\nتوجه: وزن ثبت‌شده در تراکنش‌های قبلی تغییر نمی‌کند، اما «حساب وزنی» مانده‌های فعلی با وزن جدید محاسبه می‌شود.`)) {
    return;
  }
  diffs.forEach(d => {
    d.g.keys.forEach(k => { LEDGER_STATE.cw[k] = d.next; });
    appendAuditLog(`تغییر وزن ${d.g.label} از ${d.prev} به ${d.next} گرم`);
  });
  SETTINGS_EDIT_LOCK.cw = false;
  saveLedger();
  renderApp();
  showAlert('✔ وزن سکه‌ها با موفقیت به‌روزرسانی شد.');
}

async function resetCoinWeightsDefault() {
  const hasDiff = COIN_WEIGHT_GROUPS.some(g => g.keys.some(k => Math.abs((LEDGER_STATE.cw[k] || 0) - g.std) > 1e-9));
  if (!hasDiff) {
    SETTINGS_EDIT_LOCK.cw = false;
    return renderApp();
  }
  if (!await showConfirm('وزن همه سکه‌ها به مقدار استاندارد پیش‌فرض (تمام ۸٫۱۳۰، نیم ۴٫۰۶، ربع ۲٫۰۳ و سکه گرمی بانکی ۱٫۰۱ گرم) بازگردانده شود؟')) return;
  COIN_WEIGHT_GROUPS.forEach(g => { g.keys.forEach(k => { LEDGER_STATE.cw[k] = g.std; }); });
  SETTINGS_EDIT_LOCK.cw = false;
  appendAuditLog('بازگردانی وزن سکه‌ها به مقادیر استاندارد');
  saveLedger();
  renderApp();
  showAlert('✔ وزن سکه‌ها به مقادیر استاندارد بازگشت.');
}

function renderSettingsView() {
  const curTheme = getThemePreference();
  const curDp = getDisplayDecimals();
  const curDv = getMizanDivisor();
  const isDvStd = Math.abs(curDv - DEFAULT_MIZAN_DIVISOR) < 1e-9;
  const isCwStd = COIN_WEIGHT_GROUPS.every(g => g.keys.every(k => Math.abs((LEDGER_STATE.cw[k] || 0) - g.std) < 1e-9));
  const lockAttr = on => on ? 'inputmode="decimal"' : 'disabled readonly';

  const tabs = `<div class="subtabs">
    <button type="button" class="${SETTINGS_TAB === 'general' ? 'on' : ''}" onclick="SETTINGS_TAB='general';renderApp()">ظاهر و نمایش</button>
    <button type="button" class="${SETTINGS_TAB === 'shops' ? 'on' : ''}" onclick="SETTINGS_TAB='shops';renderApp()">مغازه‌ها (${formatNum(SHOPS_REGISTRY.shops.length)})</button>
    <button type="button" class="${SETTINGS_TAB === 'rates' ? 'on' : ''}" onclick="SETTINGS_TAB='rates';renderApp()">محاسبات</button>
    <button type="button" class="${SETTINGS_TAB === 'bak' ? 'on' : ''}" onclick="SETTINGS_TAB='bak';renderApp()">پشتیبان‌گیری</button>
    <button type="button" class="${SETTINGS_TAB === 'update' ? 'on' : ''}" onclick="SETTINGS_TAB='update';renderApp()">بروزرسانی</button>
  </div>`;

  let body = '';
  if (SETTINGS_TAB === 'general') {
    body = `<div class="mob-scroll">
      <div class="cards-grid">
        <div class="card">
          <div class="lbl">ظاهر برنامه</div>
          <div class="cards two">${[['light', 'روشن'], ['dark', 'تاریک'], ['auto', 'خودکار']].map(([k, n]) => `<button type="button" class="opt${curTheme === k ? ' on' : ''}" onclick="setThemePreference('${k}')">${n}</button>`).join('')}</div>
        </div>
        <div class="card">
          <div class="lbl">واحد پول</div>
          <div class="cards two">${[['irt', 'تومان'], ['irr', 'ریال']].map(([k, n]) => `<button type="button" class="opt${LEDGER_STATE.cur === k ? ' on' : ''}" onclick="setCurrencyUnit('${k}')">${n}</button>`).join('')}</div>
          <p class="hint">همه مبلغ‌ها به ریال ذخیره می‌شوند و تغییر واحد پول محاسبات را تغییر نمی‌دهد.</p>
        </div>
        <div class="card">
          <div class="lbl">رند کردن و تعداد ارقام اعشار</div>
          <div class="cards two">
            <button type="button" class="opt${curDp === 2 ? ' on' : ''}" onclick="setDisplayDecimals(2)">۲ رقم اعشار <small style="color:inherit;opacity:.85">(۱٫۲۵)</small></button>
            <button type="button" class="opt${curDp === 3 ? ' on' : ''}" onclick="setDisplayDecimals(3)">۳ رقم اعشار <small style="color:inherit;opacity:.85">(۱٫۲۵۴)</small></button>
          </div>
          <p class="hint">فقط نمایش و گزارش‌ها را تغییر می‌دهد؛ دقت هزارم در حافظه ثابت می‌ماند و جابه‌جایی مکرر اشتباهی در محاسبات ایجاد نمی‌کند.</p>
        </div>
      </div>
    </div>`;
  } else if (SETTINGS_TAB === 'shops') {
    const br = typeof getShopBrand === 'function' ? getShopBrand() : { title: '', phone: '', address: '', footerNote: '', logoDataUrl: '' };
    body = `<div class="mob-scroll">
      <div class="card">
        <div class="top" style="margin-bottom:4px">
          <div class="lbl" style="margin:0">مغازه‌های دفتر حساب</div>
          <small>${formatNum(SHOPS_REGISTRY.shops.length)} مغازه</small>
        </div>
        <p class="hint">حساب، اشخاص، معاملات، چک‌ها و سود هر مغازه کاملاً مستقل ذخیره می‌شود.</p>
        <button type="button" class="pri wide" style="margin:8px 0 4px" onclick="openShopForm(null,'set')">+ افزودن مغازه جدید</button>
      </div>
      <div class="card">
        <div class="lbl">سربرگ، قالب فاکتور و شماره رسید (PDF / PNG / رسید)</div>
        <p class="hint">این مشخصات و قالب انتخاب‌شده در خروجی‌های PDF، تصویر (PNG) و متن رسید مشتری اعمال می‌شوند.</p>
        <div class="lbl" style="font-size:12.5px;margin:8px 0 4px">انتخاب قالب فاکتور و گزارش</div>
        <input type="hidden" id="sb_tpl" value="${escapeHtml(br.template || 'classic')}">
        <div class="tpl-grid">
          <button type="button" class="tpl-card${(br.template || 'classic') === 'classic' ? ' on' : ''}" onclick="setShopBrandTemplate('classic')"><b>کلاسیک رسمی</b><small>سرمه‌ای و طلایی، مناسب صورتحساب بایگانی</small></button>
          <button type="button" class="tpl-card${br.template === 'modern' ? ' on' : ''}" onclick="setShopBrandTemplate('modern')"><b>مدرن نارنجی + امضا</b><small>نوار رنگی برند، کادر مهر و امضای تحویل</small></button>
          <button type="button" class="tpl-card${br.template === 'compact' ? ' on' : ''}" onclick="setShopBrandTemplate('compact')"><b>فشرده موبایلی</b><small>فاصله کمتر، مناسب اسکرین‌شات و چاپ قبض</small></button>
        </div>
        <div class="duo">
          ${renderTextFieldHtml('sb_title', 'عنوان سربرگ مغازه (اختیاری)', `value="${escapeHtml(br.title)}" placeholder="${escapeHtml(getActiveShop().name)}"`, '')}
          ${renderTextFieldHtml('sb_prefix', 'پیشوند شماره رسید / فاکتور', `value="${escapeHtml(br.docPrefix || '')}" placeholder="مثلاً F- یا 1405-"`, '')}
        </div>
        <div class="duo">
          ${renderTextFieldHtml('sb_phone', 'شماره تماس مغازه', `value="${escapeHtml(br.phone)}" placeholder="مثلاً ۰۲۱-۵۵۵۵۵۵۵۵"`, '')}
          ${renderTextFieldHtml('sb_addr', 'آدرس مغازه', `value="${escapeHtml(br.address)}" placeholder="بازار بزرگ، پاساژ..."`, '')}
        </div>
        ${renderTextFieldHtml('sb_foot', 'جمله پایین فاکتور', `value="${escapeHtml(br.footerNote)}" placeholder="مثلاً: تحویل کالا به منزله تأیید وزن و عیار است"`, '')}
        <div class="row" style="margin-top:8px">
          <label class="btn sm" style="min-height:38px;padding:6px 12px">آپلود لوگو / مهر مغازه<input type="file" accept="image/*" style="display:none" onchange="onShopBrandLogoUpload(event)"></label>
          ${br.logoDataUrl ? `<img src="${br.logoDataUrl}" alt="لوگوی مغازه" style="height:40px;border-radius:6px;border:1px solid var(--bd);background:#fff;padding:2px"><button type="button" class="sm bad" onclick="clearShopBrandLogo()">حذف لوگو</button>` : ''}
          <button type="button" class="pri sm" onclick="saveShopBrandFromSettings()">ذخیره سربرگ</button>
        </div>
      </div>
      <div class="cards-grid">${SHOPS_REGISTRY.shops.map(s => buildShopCardHtml(s, false)).join('')}</div>
    </div>`;
  } else if (SETTINGS_TAB === 'rates') {
    const rtCnt = LEDGER_STATE.units.filter(u => u[0] !== 'irr' && LEDGER_STATE.rt[u[0]] > 0).length;
    const xUnits = LEDGER_STATE.units.filter(u => u[0].startsWith('x'));
    const archList = LEDGER_STATE.people.filter(p => p.arch);
    body = `<div class="mob-scroll">
      <details class="card calc-acc"${CALC_ACCORDION.rt ? ' open' : ''} ontoggle="CALC_ACCORDION.rt=this.open">
        <summary><span>نرخ روز (ارزش‌گذاری و پوزیشن)</span><small id="calc_rt_sum">${rtCnt ? formatNum(rtCnt) + ' نرخ ثبت‌شده' : 'نرخی ثبت نشده'}</small></summary>
        <div class="calc-body">${renderMarketRatesFields()}</div>
      </details>

      <details class="card calc-acc"${CALC_ACCORDION.dv || SETTINGS_EDIT_LOCK.dv ? ' open' : ''} ontoggle="CALC_ACCORDION.dv=this.open" style="${SETTINGS_EDIT_LOCK.dv ? 'border-color:var(--w)' : ''}">
        <summary><span>ضریب مظنه (فرمول ۷۵۰)</span><small class="${isDvStd ? 'd' : 'w'}">${isDvStd ? 'استاندارد (۴٫۳۳۱۸)' : 'دستی: ' + curDv.toLocaleString('fa-IR', { maximumFractionDigits: 4 })}</small></summary>
        <div class="calc-body">
          ${renderTextFieldHtml('dvf', 'مظنه ÷ ضریب = هر گرم ۷۵۰', `value="${curDv}" ${lockAttr(SETTINGS_EDIT_LOCK.dv)}`)}
          <div class="row" style="margin-top:6px">
            ${SETTINGS_EDIT_LOCK.dv
              ? `<button type="button" class="pri sm" onclick="confirmSaveMizanDivisor()">تأیید و ذخیره</button>
                 <button type="button" class="sm" onclick="resetMizanDivisorDefault()">استاندارد (۴٫۳۳۱۸)</button>
                 <button type="button" class="bad sm" onclick="cancelSettingsEdit('dv')">انصراف</button>`
              : `<button type="button" class="pri sm" onclick="unlockSettingsEdit('dv')">تغییر و تأیید ضریب مظنه</button>` +
                (!isDvStd ? `<button type="button" class="sm" onclick="resetMizanDivisorDefault()">استاندارد</button>` : '')}
          </div>
        </div>
      </details>

      <details class="card calc-acc"${CALC_ACCORDION.cw || SETTINGS_EDIT_LOCK.cw ? ' open' : ''} ontoggle="CALC_ACCORDION.cw=this.open" style="${SETTINGS_EDIT_LOCK.cw ? 'border-color:var(--w)' : ''}">
        <summary><span>وزن سکه‌ها (گرم)</span><small class="${isCwStd ? 'd' : 'w'}">${isCwStd ? 'استاندارد' : 'دستی'}</small></summary>
        <div class="calc-body">
          <div class="duo">${COIN_WEIGHT_GROUPS.map(g => renderTextFieldHtml('cw_g' + g.id, escapeHtml(g.label.replace(' (بانکی و غیربانکی)', '')), `value="${LEDGER_STATE.cw[g.keys[0]] || g.std}" ${lockAttr(SETTINGS_EDIT_LOCK.cw)}`)).join('')}</div>
          <div class="row" style="margin-top:6px">
            ${SETTINGS_EDIT_LOCK.cw
              ? `<button type="button" class="pri sm" onclick="confirmSaveCoinWeights()">تأیید و ذخیره</button>
                 <button type="button" class="sm" onclick="resetCoinWeightsDefault()">استاندارد</button>
                 <button type="button" class="bad sm" onclick="cancelSettingsEdit('cw')">انصراف</button>`
              : `<button type="button" class="pri sm" onclick="unlockSettingsEdit('cw')">تغییر و تأیید وزن سکه‌ها</button>` +
                (!isCwStd ? `<button type="button" class="sm" onclick="resetCoinWeightsDefault()">استاندارد</button>` : '')}
          </div>
        </div>
      </details>

      <details class="card calc-acc"${CALC_ACCORDION.cur ? ' open' : ''} ontoggle="CALC_ACCORDION.cur=this.open">
        <summary><span>ارزهای دفتر حساب</span><small>${formatNum(xUnits.length)} ارز افزوده‌شده</small></summary>
        <div class="calc-body">
          ${xUnits.length ? `<div class="cards" style="margin:0 0 6px">${xUnits.map(u => `<span class="chip">${escapeHtml(u[1])}</span>`).join('')}</div>` : '<p class="hint">ارزهای پیش‌فرض فعال هستند؛ برای ثبت معامله با ارز دلخواه می‌توانید ارز جدید اضافه کنید.</p>'}
          <button type="button" class="pri wide" style="margin-top:4px" onclick="addCustomCurrency()">+ افزودن ارز جدید</button>
        </div>
      </details>

      <details class="card calc-acc"${CALC_ACCORDION.usr ? ' open' : ''} ontoggle="CALC_ACCORDION.usr=this.open">
        <summary><span>نام کاربر فعلی</span><small>${LEDGER_STATE.user ? escapeHtml(LEDGER_STATE.user) : 'ثبت‌نشده'}</small></summary>
        <div class="calc-body">
          ${renderTextFieldHtml('usr', 'در گزارش تغییرات ثبت می‌شود', `value="${escapeHtml(LEDGER_STATE.user || '')}" onchange="LEDGER_STATE.user=this.value.trim();saveLedger();renderApp()"`, '')}
        </div>
      </details>

      <details class="card calc-acc"${CALC_ACCORDION.test ? ' open' : ''} ontoggle="CALC_ACCORDION.test=this.open">
        <summary><span>آزمون سلامت محاسبات</span><small>بررسی فرمول‌ها</small></summary>
        <div class="calc-body">
          <p class="hint">بررسی خودکار صحت فرمول‌های طلا، سکه، مانده اول دوره و تراز حساب‌ها.</p>
          <button type="button" class="wide" style="margin-top:4px" onclick="runSelfDiagnostics()">اجرای آزمون خودکار محاسبات</button>
        </div>
      </details>` +
      (archList.length ? `<details class="card calc-acc"${CALC_ACCORDION.arch ? ' open' : ''} ontoggle="CALC_ACCORDION.arch=this.open">
        <summary><span>اشخاص بایگانی‌شده</span><small>${formatNum(archList.length)} نفر</small></summary>
        <div class="calc-body">${archList.map(p => `<div class="r"><span>${escapeHtml(p.name)}</span><button type="button" class="sm" onclick="unarchivePerson(${p.id})">بازگردانی</button></div>`).join('')}</div>
      </details>` : '') +
    `</div>`;
  } else if (SETTINGS_TAB === 'bak') {
    body = renderBackupContentHtml();
  } else {
    body = `<div class="mob-scroll">
      ${window.parent && window.parent !== window
        ? `<div class="card" id="host_ver_box">${buildHostUpdateCardHtml()}</div>`
        : `<div class="card"><div class="lbl">نسخه و به‌روزرسانی برنامه</div><p class="hint">برای بررسی و نصب آخرین نسخه با تأیید شما، برنامه را از آدرس اصلی یا نسخه نصب‌شده PWA باز کنید.</p></div>`}
    </div>`;
  }

  return `<div class="mob-pane"><div class="top"><h2>تنظیمات</h2></div>${tabs}${body}</div>`;
}
