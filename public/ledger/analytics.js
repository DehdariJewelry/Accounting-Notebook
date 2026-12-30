// ================= پوزیشن، سود و زیان، بروزرسانی و خودآزمایی =================
function computeShopPosition() {
  const position = {};
  LEDGER_STATE.people.forEach(p => {
    const b = getPersonBalance(p.id);
    for (const k in b) {
      if (!b[k]) continue;
      position[k] = position[k] || [0, 0];
      if (b[k] > 0) position[k][0] += b[k];
      else position[k][1] += b[k];
    }
  });
  return position;
}

let FIN_REPORT_SCOPE = 'all';

function computeFinancialAnalysis(scope) {
  const sc = ['all', 'irr', 'gold', 'coins', 'silver', 'fx'].includes(scope) ? scope : 'all';
  const statsIndex = typeof getPeopleTxHistoryIndex === 'function' ? getPeopleTxHistoryIndex() : {};
  const debtors = [];
  const creditors = [];
  const unpricedSet = new Set();
  const roleMap = {};
  const initRole = r => {
    const key = isValidPersonRole(r) ? r : 'none';
    if (!roleMap[key]) {
      roleMap[key] = {
        role: key,
        label: key === 'none' ? 'سایر (بدون نقش)' : getPersonRoleLabel(key),
        receivable: 0,
        payable: 0,
        net: 0,
        debtorsCount: 0,
        creditorsCount: 0
      };
    }
    return roleMap[key];
  };

  let totalReceivable = 0;
  let totalPayable = 0;
  let settledCount = 0;
  let unpricedCount = 0;
  let activePeopleCount = 0;

  LEDGER_STATE.people.forEach(p => {
    const b = getPersonBalance(p.id);
    let val = 0;
    let hasRelevant = false;
    let personHasUnpriced = false;

    if (sc === 'irr') {
      val = Math.round(b.irr || 0);
      hasRelevant = val !== 0;
    } else if (sc === 'gold') {
      val = Math.round((b.g || 0) + (b.gm || 0));
      hasRelevant = val !== 0;
    } else if (sc === 'coins') {
      Object.keys(b).forEach(k => {
        if (!b[k]) return;
        const grp = getUnitGroup(k);
        if (grp === 'cp') {
          val += b[k];
          hasRelevant = true;
        } else if (grp === 'cb' || grp === 'cn') {
          val += Math.round(b[k] * (LEDGER_STATE.cw[k] || 0) * 1200);
          hasRelevant = true;
        }
      });
    } else if (sc === 'silver') {
      Object.keys(b).forEach(k => {
        if (!b[k] || getUnitGroup(k) !== 'sv') return;
        hasRelevant = true;
        if (k === 'agm') val += Math.round(b[k] * 925 / 999);
        else val += Math.round(b[k]);
      });
    } else if (sc === 'fx') {
      Object.keys(b).forEach(k => {
        if (!b[k] || getUnitGroup(k) !== 'm') return;
        hasRelevant = true;
        const irrV = computeUnitValueIrr(k, b[k]);
        if (irrV == null) {
          unpricedSet.add(getUnitMeta(k)[1]);
          personHasUnpriced = true;
        } else {
          val += irrV;
        }
      });
      val = Math.round(val);
    } else {
      Object.keys(b).forEach(k => {
        if (!b[k]) return;
        hasRelevant = true;
        const irrV = computeUnitValueIrr(k, b[k]);
        if (irrV == null) {
          unpricedSet.add(getUnitMeta(k)[1]);
          personHasUnpriced = true;
        } else {
          val += irrV;
        }
      });
      val = Math.round(val);
    }

    if (p.arch && !hasRelevant) return;
    activePeopleCount += 1;

    const pStat = statsIndex[p.id] || { txCount: 0, lastTs: 0 };
    const minSig = (sc === 'gold' || sc === 'coins' || sc === 'silver') ? 1 : getCurrencyFactor();
    if (!hasRelevant || Math.abs(val) < minSig) {
      if (!hasRelevant) settledCount += 1;
      else if (personHasUnpriced) unpricedCount += 1;
      else settledCount += 1;
      return;
    }

    const rEntry = initRole(p.role);
    if (val > 0) {
      totalReceivable += val;
      rEntry.receivable += val;
      rEntry.net += val;
      rEntry.debtorsCount += 1;
      debtors.push({
        id: p.id,
        name: p.name,
        arch: !!p.arch,
        role: p.role || 'none',
        roleLabel: isValidPersonRole(p.role) ? getPersonRoleLabel(p.role) : 'بدون نقش',
        val,
        txCount: pStat.txCount || 0,
        lastTs: pStat.lastTs || 0
      });
    } else if (val < 0) {
      const mag = Math.abs(val);
      totalPayable += mag;
      rEntry.payable += mag;
      rEntry.net -= mag;
      rEntry.creditorsCount += 1;
      creditors.push({
        id: p.id,
        name: p.name,
        arch: !!p.arch,
        role: p.role || 'none',
        roleLabel: isValidPersonRole(p.role) ? getPersonRoleLabel(p.role) : 'بدون نقش',
        val: mag,
        txCount: pStat.txCount || 0,
        lastTs: pStat.lastTs || 0
      });
    }
  });

  debtors.sort((a, b) => b.val - a.val || a.name.localeCompare(b.name, 'fa'));
  creditors.sort((a, b) => b.val - a.val || a.name.localeCompare(b.name, 'fa'));
  debtors.forEach(x => { x.sharePct = totalReceivable > 0 ? Math.round((x.val / totalReceivable) * 1000) / 10 : 0; });
  creditors.forEach(x => { x.sharePct = totalPayable > 0 ? Math.round((x.val / totalPayable) * 1000) / 10 : 0; });

  const pmStats = {};
  PAYMENT_METHODS.forEach(pm => { pmStats[pm] = { pm, count: 0, totalIrr: 0, recvIrr: 0, payIrr: 0 }; });
  const txMix = { buy: 0, sell: 0, recv: 0, pay: 0, tr: 0, cv: 0, open: 0 };
  const primaryByG = {};
  let activeTxCount = 0;

  LEDGER_STATE.tx.forEach(t => {
    if (!t.void && t.g != null && ((t.u === 'irr' && t.d && t.d.it) || (t.k === 'cv' && !(t.d && t.d.lg) && t.d && t.d.tu) || (t.k === 'tr' && t.v < 0))) {
      primaryByG[t.g] = 1;
    }
  });

  const countedBatchDocs = new Set();
  LEDGER_STATE.tx.forEach(t => {
    if (t.void) return;
    if (t.g != null && primaryByG[t.g] && ((t.d && t.d.lg) || (t.k === 'tr' && t.v > 0))) return;
    const isAuxRow = !!(t.d && (t.d.autoRcv || t.d.rev));
    if (!isAuxRow) {
      const isBundleLeg = !!(t.d && t.d.bundle);
      const isBatchDocLeg = !isBundleLeg && t.g != null && !(t.d && t.d.adj) && (((t.k === 'recv' || t.k === 'pay') && t.u === 'irr') || t.k === 'tr');
      const batchDocKey = isBatchDocLeg ? ((t.p || 0) + '|' + t.k + '|' + t.g) : '';
      if (!isBatchDocLeg || !countedBatchDocs.has(batchDocKey)) {
        if (isBatchDocLeg) countedBatchDocs.add(batchDocKey);
        activeTxCount += 1;
        if (Object.prototype.hasOwnProperty.call(txMix, t.k)) txMix[t.k] += 1;
      }
    }
    if ((t.k === 'recv' || t.k === 'pay') && t.u === 'irr' && isEffectiveTx(t) && !(t.d && t.d.bn)) {
      const pmKey = normalizePaymentMethod((t.d && t.d.pm) || 'نقد');
      const slot = pmStats[pmKey] || (pmStats[pmKey] = { pm: pmKey, count: 0, totalIrr: 0, recvIrr: 0, payIrr: 0 });
      const amt = Math.abs(t.v);
      slot.count += 1;
      slot.totalIrr += amt;
      if (t.k === 'recv' || t.v < 0) slot.recvIrr += amt;
      else slot.payIrr += amt;
    }
  });

  const byRole = Object.values(roleMap).sort((a, b) => (b.receivable + b.payable) - (a.receivable + a.payable));
  const byPaymentMethod = PAYMENT_METHODS.map(pm => pmStats[pm]);
  Object.keys(pmStats).forEach(k => {
    if (!PAYMENT_METHODS.includes(k)) byPaymentMethod.push(pmStats[k]);
  });

  return {
    scope: sc,
    unit: (sc === 'gold' || sc === 'coins') ? 'g' : sc === 'silver' ? 'ag' : 'irr',
    totalReceivable,
    totalPayable,
    netBalance: totalReceivable - totalPayable,
    debtors,
    creditors,
    byRole,
    byPaymentMethod,
    txMix,
    upcomingChecks: computeUpcomingChecksSummary(),
    activeTxCount,
    activePeopleCount,
    settledCount,
    unpricedCount,
    unpriced: Array.from(unpricedSet)
  };
}

function computeUpcomingChecksSummary() {
  const todayStart = startOfDayTs(Date.now());
  const dayMs = 86400000;
  const defs = [
    ['overdue', 'سررسید گذشته'],
    ['week', 'تا ۷ روز آینده'],
    ['month', '۸ تا ۳۰ روز آینده'],
    ['later', 'بالای ۳۰ روز / بدون تاریخ']
  ];
  const map = {};
  const buckets = defs.map(([key, label]) => {
    const obj = { key, label, recvIrr: 0, payIrr: 0, recvCount: 0, payCount: 0, netIrr: 0, count: 0 };
    map[key] = obj;
    return obj;
  });

  let totalCount = 0;
  let totalRecvIrr = 0;
  let totalPayIrr = 0;

  LEDGER_STATE.tx.forEach(t => {
    if (t.void || !t.d || t.d.pm !== 'چک' || t.d.cl || t.d.bn) return;
    const dueTs = t.d.cd ? startOfDayTs(t.d.cd) : 0;
    const diff = dueTs ? Math.round((dueTs - todayStart) / dayMs) : null;
    let bKey = 'later';
    if (diff !== null) {
      if (diff < 0) bKey = 'overdue';
      else if (diff <= 6) bKey = 'week';
      else if (diff <= 30) bKey = 'month';
    }
    const amt = Math.abs(t.v);
    const bk = map[bKey];
    bk.count += 1;
    totalCount += 1;
    if (t.v < 0) {
      bk.recvIrr += amt;
      bk.recvCount += 1;
      totalRecvIrr += amt;
    } else if (t.v > 0) {
      bk.payIrr += amt;
      bk.payCount += 1;
      totalPayIrr += amt;
    }
    bk.netIrr = bk.recvIrr - bk.payIrr;
  });

  return {
    buckets,
    totalCount,
    totalRecvIrr,
    totalPayIrr,
    netIrr: totalRecvIrr - totalPayIrr,
    overdueCount: map.overdue.count,
    overdueNetIrr: map.overdue.netIrr
  };
}

function applyRealizedPnlStep(stats, t) {
  const k = t.d.it;
  const tot = Math.abs(t.v);
  const q = t.d.q;
  if (!(q > 0) || !Number.isFinite(q) || !Number.isFinite(tot) || tot === 0) return null;
  const r = stats[k] = stats[k] || { q: 0, c: 0, p: 0, l: 0, buyQ: 0, buyIrr: 0, sellQ: 0, sellIrr: 0, cvIrr: 0, closedCost: 0, closedRev: 0, trades: 0 };
  const prevP = r.p;
  const prevQ = r.q;
  const prevAvg = prevQ > 0 ? r.c / prevQ : prevQ < 0 ? r.c / (-prevQ) : 0;
  let closedCost = 0;
  let closedRev = 0;
  let closedQ = 0;
  let actionType = 'open_long';
  if (t.v < 0) {
    if (r.q < 0) {
      const cov = Math.min(q, -r.q);
      closedQ = cov;
      const avgShort = r.c / (-r.q);
      const costCov = tot * (cov / q);
      closedRev = avgShort * cov;
      closedCost = costCov;
      r.p += closedRev - closedCost;
      if (cov === -r.q) { r.c = 0; r.q = 0; }
      else { r.c -= avgShort * cov; r.q += cov; }
      const rem = q - cov;
      if (rem > 0) {
        r.c += tot - costCov;
        r.q += rem;
        actionType = 'flip_short_to_long';
      } else {
        actionType = 'cover_short';
      }
    } else {
      r.q += q;
      r.c += tot;
      actionType = 'open_long';
    }
    r.l = tot / q;
    if (t.k === 'cv') r.cvIrr += tot;
    else { r.buyQ += q; r.buyIrr += tot; }
  } else {
    if (r.q > 0) {
      const cls = Math.min(q, r.q);
      closedQ = cls;
      const avgLong = r.c / r.q;
      const procCls = tot * (cls / q);
      closedCost = avgLong * cls;
      closedRev = procCls;
      r.p += closedRev - closedCost;
      if (cls === r.q) { r.c = 0; r.q = 0; }
      else { r.c -= avgLong * cls; r.q -= cls; }
      const rem = q - cls;
      if (rem > 0) {
        r.c += tot - procCls;
        r.q -= rem;
        actionType = 'flip_long_to_short';
      } else {
        actionType = 'close_long';
      }
    } else {
      r.q -= q;
      r.c += tot;
      actionType = 'open_short';
    }
    if (t.k === 'cv') r.cvIrr += tot;
    else { r.sellQ += q; r.sellIrr += tot; }
  }
  if (r.q === 0) r.c = 0;
  r.closedCost += closedCost;
  r.closedRev += closedRev;
  r.trades += 1;
  return { deltaP: r.p - prevP, tot, q, closedQ, closedCost, closedRev, prevQ, prevAvg, actionType };
}

function getPnlActionReasonLabel(actionType, deltaP, isDuoVar) {
  if (actionType === 'open_long') return isDuoVar ? 'خرید (دوطرفه متغیر)' : 'افزایش موجودی خرید (باز)';
  if (actionType === 'open_short') return isDuoVar ? 'پیش‌فروش (دوطرفه متغیر)' : 'پیش‌فروش / تعهد خرید (باز)';
  const sig = isSignificantMoney(deltaP);
  const resTxt = !sig ? 'سر به سر' : (deltaP > 0 ? 'سود' : 'زیان');
  if (actionType === 'close_long') return `بستن خرید (${resTxt})`;
  if (actionType === 'cover_short') return `پوشش پیش‌فروش (${resTxt})`;
  if (actionType === 'flip_long_to_short') return `بستن خرید + پیش‌فروش (${resTxt})`;
  if (actionType === 'flip_short_to_long') return `پوشش پیش‌فروش + خرید (${resTxt})`;
  return resTxt;
}

function getRefGoldMazanehIrr() {
  let refGoldMazanehIrr = (LEDGER_STATE && LEDGER_STATE.rt && LEDGER_STATE.rt.g > 0) ? Math.round(LEDGER_STATE.rt.g) : 0;
  if (!refGoldMazanehIrr && LEDGER_STATE && Array.isArray(LEDGER_STATE.tx)) {
    const latestGoldTx = LEDGER_STATE.tx
      .filter(t => !t.void && t.u === 'irr' && t.d && t.d.it === 'g' && (t.d.m > 0 || (t.d.q > 0 && Math.abs(t.v) > 0)) && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv'))
      .sort((a, b) => b.t - a.t || b.id - a.id)[0];
    if (latestGoldTx) {
      if (latestGoldTx.d.m > 0) {
        refGoldMazanehIrr = Math.round(latestGoldTx.d.m);
      } else if (latestGoldTx.d.q > 0) {
        refGoldMazanehIrr = Math.round((Math.abs(latestGoldTx.v) / (latestGoldTx.d.q / 1000)) * getMizanDivisor());
      }
    }
  }
  return refGoldMazanehIrr;
}

function irrToGold750Grams(irr, perGramIrr) {
  if (!(perGramIrr > 0) || !Number.isFinite(irr)) return null;
  const g = Math.round((irr / perGramIrr) * 1000) / 1000;
  return Object.is(g, -0) ? 0 : g;
}

function computeRealizedPnl() {
  const stats = {};
  LEDGER_STATE.tx
    .filter(t => !t.void && t.d && t.d.it && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv') && t.u === 'irr')
    .sort((a, b) => a.t - b.t || a.id - b.id)
    .forEach(t => {
      applyRealizedPnlStep(stats, t);
    });
  return stats;
}

function computeComprehensivePnl(opts) {
  const options = (opts && typeof opts === 'object') ? opts : {};
  const fromTs = (Number.isFinite(+options.fromTs) && +options.fromTs > 0) ? +options.fromTs : 0;
  const toTs = (Number.isFinite(+options.toTs) && +options.toTs > 0 && +options.toTs < Infinity) ? +options.toTs : Infinity;
  const unitFilter = (options.unitFilter && options.unitFilter !== 'all') ? String(options.unitFilter) : null;
  const isDateFiltered = fromTs > 0 || toTs < Infinity;

  const stats = {};
  const periodStats = {};
  const personMap = {};
  const peopleById = {};
  LEDGER_STATE.people.forEach(p => { peopleById[p.id] = p; });
  const seenDuoPair = new Set();
  const duoWeightByUnit = {};
  let duoMoneyProfitIrr = 0;
  let duoVarCount = 0;

  const mDiv = getMizanDivisor();
  const refGoldMazanehIrr = getRefGoldMazanehIrr();
  const refGoldPerGramIrr = refGoldMazanehIrr > 0 ? (refGoldMazanehIrr / mDiv) : 0;

  const sorted = LEDGER_STATE.tx
    .filter(t => !t.void && t.d && t.d.it && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv') && t.u === 'irr' && t.t <= toTs)
    .sort((a, b) => a.t - b.t || a.id - b.id);

  let runningGoldPerGramIrr = 0;
  let cumPeriodPnlIrr = 0;
  let cumPeriodGoldTradeEq750 = 0;
  let winTrades = 0;
  let lossTrades = 0;
  let openOnlyTrades = 0;
  const operations = [];

  sorted.forEach(t => {
    const k = t.d.it;
    if (k === 'g') {
      if (t.d.m > 0) runningGoldPerGramIrr = t.d.m / mDiv;
      else if (t.d.q > 0 && Math.abs(t.v) > 0) runningGoldPerGramIrr = Math.abs(t.v) / (t.d.q / 1000);
    }
    const step = applyRealizedPnlStep(stats, t);
    if (!step) return;

    const inRange = t.t >= fromTs && t.t <= toTs;
    if (!inRange) return;
    if (unitFilter && k !== unitFilter) return;

    const r = stats[k];
    const meta = getUnitMeta(k);
    const dec = meta[3];
    const pItem = periodStats[k] || (periodStats[k] = {
      p: 0,
      goldTradeEq750: 0,
      buyQ: 0,
      buyIrr: 0,
      sellQ: 0,
      sellIrr: 0,
      cvIrr: 0,
      closedCost: 0,
      closedRev: 0,
      trades: 0,
      winTrades: 0,
      lossTrades: 0
    });

    const tradeGoldPerGram = (k === 'g')
      ? (t.d.m > 0 ? (t.d.m / mDiv) : (step.tot / (step.q / 1000)))
      : (runningGoldPerGramIrr > 0 ? runningGoldPerGramIrr : refGoldPerGramIrr);

    const deltaGoldTradeEq750 = irrToGold750Grams(step.deltaP, tradeGoldPerGram);
    const deltaGoldRefEq750 = irrToGold750Grams(step.deltaP, refGoldPerGramIrr);

    pItem.p += step.deltaP;
    if (deltaGoldTradeEq750 != null) pItem.goldTradeEq750 += deltaGoldTradeEq750;
    pItem.closedCost += step.closedCost;
    pItem.closedRev += step.closedRev;
    pItem.trades += 1;
    if (t.k === 'cv') pItem.cvIrr += step.tot;
    else if (t.v < 0) { pItem.buyQ += step.q; pItem.buyIrr += step.tot; }
    else { pItem.sellQ += step.q; pItem.sellIrr += step.tot; }

    if (step.closedQ > 0 && isSignificantMoney(step.deltaP)) {
      if (step.deltaP > 0) { winTrades += 1; pItem.winTrades += 1; }
      else { lossTrades += 1; pItem.lossTrades += 1; }
    } else if (step.closedQ === 0) {
      openOnlyTrades += 1;
    }

    const pid = t.p || 0;
    const pObj = peopleById[pid];
    const pSlot = personMap[pid] || (personMap[pid] = {
      id: pid,
      name: getPersonName(pid),
      role: (pObj && isValidPersonRole(pObj.role)) ? pObj.role : 'none',
      roleLabel: (pObj && isValidPersonRole(pObj.role)) ? getPersonRoleLabel(pObj.role) : 'بدون نقش',
      arch: !!(pObj && pObj.arch),
      trades: 0,
      buyIrr: 0,
      sellIrr: 0,
      cvIrr: 0,
      realizedIrr: 0,
      realizedGoldTradeEq750: 0,
      closedCostIrr: 0,
      closedRevIrr: 0
    });
    pSlot.trades += 1;
    if (t.k === 'cv') pSlot.cvIrr += step.tot;
    else if (t.v < 0) pSlot.buyIrr += step.tot;
    else pSlot.sellIrr += step.tot;
    pSlot.realizedIrr += step.deltaP;
    if (deltaGoldTradeEq750 != null) pSlot.realizedGoldTradeEq750 += deltaGoldTradeEq750;
    pSlot.closedCostIrr += step.closedCost;
    pSlot.closedRevIrr += step.closedRev;

    let stepDuoWeightDiff = 0;
    let stepDuoWeightEq750 = 0;
    const isDuoVar = !!(t.d && t.d.duoVar === 1);
    if (isDuoVar && t.d.qpf) {
      const pairKey = (t.g != null && t.d.linkG != null)
        ? (Math.min(t.g, t.d.linkG) + '|' + Math.max(t.g, t.d.linkG))
        : ('id|' + t.id);
      if (!seenDuoPair.has(pairKey)) {
        seenDuoPair.add(pairKey);
        duoVarCount += 1;
        const qpfVal = Number(t.d.qpf) || 0;
        duoWeightByUnit[k] = (duoWeightByUnit[k] || 0) + qpfVal;
        duoMoneyProfitIrr += Number(t.d.pf) || 0;
        stepDuoWeightDiff = qpfVal;
        stepDuoWeightEq750 = computeGoldWeightSummary({ [k]: qpfVal }).e;
      }
    }

    const avgBeforeIrr = step.prevAvg > 0 ? Math.round(step.prevAvg * (10 ** dec)) : 0;
    const avgAfter = r.q > 0 ? r.c / r.q : r.q < 0 ? r.c / (-r.q) : r.l;
    const avgAfterIrr = Math.round(avgAfter * (10 ** dec));
    const rateIrr = Math.round((step.tot / step.q) * (10 ** dec));
    cumPeriodPnlIrr += step.deltaP;
    if (deltaGoldTradeEq750 != null) cumPeriodGoldTradeEq750 = Math.round((cumPeriodGoldTradeEq750 + deltaGoldTradeEq750) * 1000) / 1000;
    const kindLabel = t.k === 'cv'
      ? (t.v < 0 ? 'تبدیل (خرید)' : 'تبدیل (فروش)')
      : isDuoVar
        ? (t.v < 0 ? 'خرید دوطرفه متغیر' : 'فروش دوطرفه متغیر')
        : (t.v < 0 ? 'خرید' : 'فروش');

    operations.push({
      id: t.id,
      doc: formatTxDocNumber(t),
      t: t.t,
      dateIso: formatJalaliIso(t.t),
      pid,
      personName: getPersonName(pid),
      kind: t.k,
      kindLabel,
      isBuy: t.v < 0,
      isDuoVar,
      u: k,
      unitName: k === 'g' ? 'طلا (آبشده)' : meta[1],
      dec,
      q: step.q,
      qtyFmt: formatUnitAmount(step.q, k),
      rateIrr,
      mazanehIrr: (k === 'g' && t.d.m > 0) ? Math.round(t.d.m) : 0,
      totIrr: Math.round(step.tot),
      avgBeforeIrr,
      avgAfterIrr,
      netQBefore: step.prevQ,
      netQAfter: r.q,
      netQAfterFmt: formatUnitAmount(r.q, k),
      closedQ: step.closedQ,
      closedQFmt: step.closedQ > 0 ? formatUnitAmount(step.closedQ, k) : '',
      actionType: step.actionType,
      reasonLabel: getPnlActionReasonLabel(step.actionType, step.deltaP, isDuoVar),
      deltaPnlIrr: Math.round(step.deltaP),
      deltaGoldEq750: deltaGoldTradeEq750,
      deltaGoldRefEq750,
      cumPnlIrr: Math.round(cumPeriodPnlIrr),
      cumGoldEq750: cumPeriodGoldTradeEq750,
      duoWeightDiff: stepDuoWeightDiff,
      duoWeightEq750: stepDuoWeightEq750
    });
  });

  const unitOrder = LEDGER_STATE.units.map(u => u[0]);
  const statKeySet = new Set(Object.keys(periodStats));
  if (!isDateFiltered) {
    Object.keys(stats).forEach(k => { if (!unitFilter || k === unitFilter) statKeySet.add(k); });
  } else {
    Object.keys(stats).forEach(k => {
      if ((!unitFilter || k === unitFilter) && stats[k].q !== 0) statKeySet.add(k);
    });
  }
  const statKeys = Array.from(statKeySet).sort((a, b) => {
    const ia = unitOrder.indexOf(a);
    const ib = unitOrder.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });

  let totRealized = 0;
  let totUnrealized = 0;
  let totClosedCost = 0;
  let totClosedRev = 0;
  let totBuyIrr = 0;
  let totSellIrr = 0;
  let totCvIrr = 0;
  let totTrades = 0;
  let hasAnyOpenPosition = false;
  const unpricedOpenItems = [];
  const netQtyMap = {};

  const byItem = statKeys.map(k => {
    const r = stats[k] || { q: 0, c: 0, p: 0, l: 0 };
    const pr = periodStats[k] || { p: 0, goldTradeEq750: 0, buyQ: 0, buyIrr: 0, sellQ: 0, sellIrr: 0, cvIrr: 0, closedCost: 0, closedRev: 0, trades: 0, winTrades: 0, lossTrades: 0 };
    const meta = getUnitMeta(k);
    const dec = meta[3];
    const name = k === 'g' ? 'طلا (آبشده)' : meta[1];
    const avgCost = r.q > 0 ? r.c / r.q : r.q < 0 ? r.c / (-r.q) : r.l;
    const avgPriceIrr = Math.round(avgCost * (10 ** dec));
    const realizedIrr = Math.round(pr.p);
    let unrealizedIrr = 0;
    if (r.q !== 0) {
      hasAnyOpenPosition = true;
      const mkt = computeUnitValueIrr(k, r.q);
      if (mkt == null) {
        unrealizedIrr = null;
        unpricedOpenItems.push({ u: k, name });
      } else {
        unrealizedIrr = Math.round(mkt + (r.q > 0 ? -r.c : r.c));
        totUnrealized += unrealizedIrr;
      }
    }
    const marginPct = pr.closedCost > 0 ? Math.round((pr.p / pr.closedCost) * 1000) / 10 : null;
    const totalIrr = realizedIrr + (unrealizedIrr || 0);
    const realizedGoldEq750 = irrToGold750Grams(realizedIrr, refGoldPerGramIrr);
    const realizedGoldAtTradeEq750 = refGoldPerGramIrr > 0 || k === 'g' ? Math.round(pr.goldTradeEq750 * 1000) / 1000 : null;
    const unrealizedGoldEq750 = unrealizedIrr == null ? null : irrToGold750Grams(unrealizedIrr, refGoldPerGramIrr);
    const totalGoldEq750 = irrToGold750Grams(totalIrr, refGoldPerGramIrr);
    netQtyMap[k] = r.q;
    totRealized += pr.p;
    totClosedCost += pr.closedCost;
    totClosedRev += pr.closedRev;
    totBuyIrr += pr.buyIrr;
    totSellIrr += pr.sellIrr;
    totCvIrr += pr.cvIrr;
    totTrades += pr.trades;

    return {
      u: k,
      name,
      unitLabel: meta[2] || '',
      dec,
      netQ: r.q,
      netQFmt: formatUnitAmount(r.q, k),
      avgPriceIrr,
      realizedIrr,
      unrealizedIrr,
      totalIrr,
      realizedGoldEq750,
      realizedGoldAtTradeEq750,
      unrealizedGoldEq750,
      totalGoldEq750,
      marginPct,
      buyQ: pr.buyQ,
      sellQ: pr.sellQ,
      buyQFmt: formatUnitAmount(pr.buyQ, k),
      sellQFmt: formatUnitAmount(pr.sellQ, k),
      buyIrr: Math.round(pr.buyIrr),
      sellIrr: Math.round(pr.sellIrr),
      cvIrr: Math.round(pr.cvIrr),
      closedCostIrr: Math.round(pr.closedCost),
      closedRevIrr: Math.round(pr.closedRev),
      trades: pr.trades,
      winTrades: pr.winTrades,
      lossTrades: pr.lossTrades,
      duoWeightDiff: duoWeightByUnit[k] || 0
    };
  });

  const byPerson = Object.values(personMap)
    .filter(x => x.trades > 0)
    .map(x => {
      const volumeIrr = Math.round(x.buyIrr + x.sellIrr + x.cvIrr);
      const realizedIrr = Math.round(x.realizedIrr);
      const closedCostIrr = Math.round(x.closedCostIrr);
      const marginPct = x.closedCostIrr > 0 ? Math.round((x.realizedIrr / x.closedCostIrr) * 1000) / 10 : null;
      return {
        id: x.id,
        name: x.name,
        role: x.role,
        roleLabel: x.roleLabel,
        arch: x.arch,
        trades: x.trades,
        buyIrr: Math.round(x.buyIrr),
        sellIrr: Math.round(x.sellIrr),
        cvIrr: Math.round(x.cvIrr),
        volumeIrr,
        realizedIrr,
        realizedGoldEq750: irrToGold750Grams(realizedIrr, refGoldPerGramIrr),
        realizedGoldAtTradeEq750: Math.round(x.realizedGoldTradeEq750 * 1000) / 1000,
        closedCostIrr,
        marginPct
      };
    })
    .sort((a, b) => b.realizedIrr - a.realizedIrr || b.volumeIrr - a.volumeIrr);

  const isGoldWeightUnit = k => ['g', 'cb', 'cn', 'cp'].includes(getUnitGroup(k));
  const netWeight = computeGoldWeightSummary(netQtyMap);
  const duoWeightSummary = computeGoldWeightSummary(duoWeightByUnit);
  const hasWeightActivity = Object.keys(netQtyMap).some(k => netQtyMap[k] !== 0 && isGoldWeightUnit(k)) ||
    Object.keys(duoWeightByUnit).some(k => duoWeightByUnit[k] !== 0 && isGoldWeightUnit(k));

  const realizedRounded = Math.round(totRealized);
  const unrealizedRounded = Math.round(totUnrealized);
  const netTotalRounded = realizedRounded + unrealizedRounded;

  const realizedGoldEq750 = refGoldMazanehIrr > 0 ? Math.round((realizedRounded * mDiv / refGoldMazanehIrr) * 1000) / 1000 : null;
  const unrealizedGoldEq750 = !hasAnyOpenPosition
    ? (refGoldMazanehIrr > 0 ? 0 : null)
    : (unpricedOpenItems.length > 0 && unrealizedRounded === 0)
      ? null
      : (refGoldMazanehIrr > 0 ? Math.round((unrealizedRounded * mDiv / refGoldMazanehIrr) * 1000) / 1000 : null);
  const netTotalGoldEq750 = refGoldMazanehIrr > 0 ? Math.round((netTotalRounded * mDiv / refGoldMazanehIrr) * 1000) / 1000 : null;
  const realizedGoldAtTradeEq750 = (refGoldPerGramIrr > 0 || operations.some(op => op.deltaGoldEq750 != null))
    ? Math.round(cumPeriodGoldTradeEq750 * 1000) / 1000
    : null;

  let duoWeightApproxIrr = 0;
  Object.keys(duoWeightByUnit).forEach(uk => {
    const qDiff = duoWeightByUnit[uk];
    if (!qDiff) return;
    const mkt = computeUnitValueIrr(uk, qDiff);
    if (mkt != null) {
      duoWeightApproxIrr += mkt;
    } else if (uk === 'g' && refGoldMazanehIrr > 0) {
      duoWeightApproxIrr += Math.round((qDiff / 1000) * refGoldMazanehIrr / mDiv);
    } else {
      const slot = stats[uk];
      if (slot && slot.l > 0) duoWeightApproxIrr += Math.round(qDiff * slot.l);
    }
  });

  return {
    byItem,
    byPerson,
    operations,
    period: { fromTs, toTs: toTs < Infinity ? toTs : 0, isDateFiltered, unitFilter: unitFilter || 'all' },
    totals: {
      realizedIrr: realizedRounded,
      unrealizedIrr: unrealizedRounded,
      netTotalIrr: netTotalRounded,
      closedCostIrr: Math.round(totClosedCost),
      closedRevIrr: Math.round(totClosedRev),
      marginPct: totClosedCost > 0 ? Math.round((totRealized / totClosedCost) * 1000) / 10 : null,
      buyIrr: Math.round(totBuyIrr),
      sellIrr: Math.round(totSellIrr),
      cvIrr: Math.round(totCvIrr),
      tradeCount: totTrades,
      winTrades,
      lossTrades,
      openOnlyTrades,
      hasAnyOpenPosition,
      hasAllOpenPriced: unpricedOpenItems.length === 0,
      unpricedOpenItems,
      hasWeightActivity,
      netWeight,
      duoVarCount,
      duoMoneyProfitIrr: Math.round(duoMoneyProfitIrr),
      duoWeightByUnit,
      duoWeightEq750: duoWeightSummary.e,
      duoWeightApproxIrr: Math.round(duoWeightApproxIrr),
      refGoldMazanehIrr,
      refGoldPerGramIrr: Math.round(refGoldPerGramIrr),
      realizedGoldEq750,
      realizedGoldAtTradeEq750,
      unrealizedGoldEq750,
      netTotalGoldEq750,
      ratesUpdatedAt: LEDGER_STATE.rtTs || 0
    }
  };
}

function computeItemPnlCardex(unitFilter, opts) {
  const options = (opts && typeof opts === 'object') ? opts : {};
  const comp = computeComprehensivePnl({
    fromTs: options.fromTs || 0,
    toTs: options.toTs || Infinity,
    unitFilter: unitFilter || 'all'
  });
  return comp.operations;
}

function syncRatesFromLatestTrades(silent) {
  if (!LEDGER_STATE || !Array.isArray(LEDGER_STATE.tx)) return 0;
  const latestByUnit = {};
  const sorted = LEDGER_STATE.tx
    .filter(t => !t.void && t.u === 'irr' && t.d && t.d.it && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv'))
    .sort((a, b) => b.t - a.t || b.id - a.id);
  sorted.forEach(t => {
    const uk = t.d.it;
    if (latestByUnit[uk]) return;
    if (uk === 'g' && t.d.m > 0) {
      latestByUnit[uk] = Math.round(t.d.m);
    } else if (uk !== 'g') {
      const dec = getUnitMeta(uk)[3];
      const rate = t.d.r > 0 ? Math.round(t.d.r) : (t.d.q > 0 ? Math.round(Math.abs(t.v) / (t.d.q / (10 ** dec))) : 0);
      if (rate > 0) latestByUnit[uk] = rate;
    }
  });
  const keys = Object.keys(latestByUnit);
  if (!keys.length) {
    if (!silent) showAlert('هنوز معامله قیمت‌گذاری‌شده‌ای برای استخراج نرخ روز ثبت نشده است.');
    return 0;
  }
  LEDGER_STATE.rt = LEDGER_STATE.rt || {};
  keys.forEach(k => { LEDGER_STATE.rt[k] = latestByUnit[k]; });
  LEDGER_STATE.rtTs = Date.now();
  saveLedger();
  syncWithHost('gl:sync');
  renderApp();
  if (!silent && typeof toast === 'function') {
    toast(`نرخ روز ${toPersianDigits(keys.length)} کالا از آخرین معاملات به‌روزرسانی شد.`);
  }
  return keys.length;
}

function computeDailyReconciliation(dateIso) {
  const iso = dateIso && parseJalaliDate(dateIso) ? formatJalaliIso(parseJalaliDate(dateIso)) : getTodayJalali();
  const dayTs = parseJalaliDate(iso) || Date.now();
  const a = startOfDayTs(dayTs);
  const b = endOfDayTs(dayTs);

  const cashByPm = {};
  PAYMENT_METHODS.forEach(pm => { cashByPm[pm] = { pm, inIrr: 0, outIrr: 0, count: 0 }; });
  const physByUnit = {};
  const tradeByUnit = {};
  const dayRows = [];
  const seenDayIds = new Set();
  let cashInIrr = 0, cashOutIrr = 0, pendingCheckIrr = 0, pendingCheckCount = 0;
  let bouncedCheckIrr = 0, bouncedCheckCount = 0;

  const creditCashRow = (t, defaultPm) => {
    const d = t.d || {};
    const pm = normalizePaymentMethod(d.pm || defaultPm || 'نقد');
    const slot = cashByPm[pm] || (cashByPm[pm] = { pm, inIrr: 0, outIrr: 0, count: 0 });
    slot.count += 1;
    if (t.v < 0) {
      cashInIrr += Math.abs(t.v);
      slot.inIrr += Math.abs(t.v);
    } else {
      cashOutIrr += Math.abs(t.v);
      slot.outIrr += Math.abs(t.v);
    }
  };

  const txs = LEDGER_STATE.tx
    .filter(t => !t.void && t.t >= a && t.t <= b)
    .sort((x, y) => x.t - y.t || x.id - y.id);

  txs.forEach(t => {
    dayRows.push(t);
    seenDayIds.add(t.id);
    const d = t.d || {};
    if (t.k === 'bounce') {
      bouncedCheckCount += 1;
      if (t.u === 'irr') bouncedCheckIrr += Math.abs(t.v);
      return;
    }
    if (d.pend) {
      if (t.u === 'irr' && (!d.cl || d.cl > b) && !d.bn) {
        pendingCheckIrr += Math.abs(t.v);
        pendingCheckCount += 1;
      }
      return;
    }
    if (!isEffectiveTx(t)) return;
    if (t.k === 'recv' || t.k === 'pay') {
      if (t.u === 'irr') {
        creditCashRow(t, 'نقد');
      } else if (!d.adj) {
        const slot = physByUnit[t.u] || (physByUnit[t.u] = { u: t.u, inV: 0, outV: 0, count: 0 });
        slot.count += 1;
        if (t.v < 0) slot.inV += Math.abs(t.v);
        else slot.outV += Math.abs(t.v);
      }
    } else if ((t.k === 'buy' || t.k === 'sell') && t.u === 'irr' && d.it && d.q > 0) {
      const slot = tradeByUnit[d.it] || (tradeByUnit[d.it] = { u: d.it, buyQ: 0, sellQ: 0, buyIrr: 0, sellIrr: 0, count: 0 });
      slot.count += 1;
      if (t.k === 'buy') {
        slot.buyQ += d.q;
        slot.buyIrr += Math.abs(t.v);
      } else {
        slot.sellQ += d.q;
        slot.sellIrr += Math.abs(t.v);
      }
    }
  });

  // چک‌های معلق (pend === 1) که در بازه [a, b] وصول شده‌اند (اعتبار در تاریخ وصول d.cl)
  LEDGER_STATE.tx
    .filter(t => !t.void && (t.k === 'recv' || t.k === 'pay') && t.u === 'irr' && t.d && (t.d.pend === 1 || t.d.pend === true) && t.d.cl && !t.d.bn && t.d.cl >= a && t.d.cl <= b)
    .sort((x, y) => x.d.cl - y.d.cl || x.id - y.id)
    .forEach(t => {
      if (!seenDayIds.has(t.id)) {
        dayRows.push(t);
        seenDayIds.add(t.id);
      }
      creditCashRow(t, 'چک');
    });

  const trPayerGroups = new Set();
  dayRows.forEach(t => {
    if (t.k === 'tr' && t.g != null && t.v < 0 && t.d && t.d.to) trPayerGroups.add(t.g);
  });
  const docRows = dayRows
    .filter(t => !(t.k === 'tr' && t.v > 0 && t.g != null && trPayerGroups.has(t.g)))
    .sort((x, y) => x.t - y.t || x.id - y.id);

  const unitOrder = LEDGER_STATE.units.map(u => u[0]);
  const sortUnits = obj => Object.values(obj).sort((x, y) => {
    const ix = unitOrder.indexOf(x.u), iy = unitOrder.indexOf(y.u);
    return (ix < 0 ? 999 : ix) - (iy < 0 ? 999 : iy);
  });

  return {
    dateIso: iso,
    dayTs,
    cashInIrr: Math.round(cashInIrr),
    cashOutIrr: Math.round(cashOutIrr),
    cashNetIrr: Math.round(cashInIrr - cashOutIrr),
    pendingCheckIrr: Math.round(pendingCheckIrr),
    pendingCheckCount,
    bouncedCheckIrr: Math.round(bouncedCheckIrr),
    bouncedCheckCount,
    cashByPm: Object.values(cashByPm).filter(x => x.count > 0),
    physByUnit: sortUnits(physByUnit),
    tradeByUnit: sortUnits(tradeByUnit),
    txCount: dayRows.length,
    docs: groupUnifiedDocuments(docRows.slice().reverse())
  };
}

function computePnlTimeSeries(gran, unitFilter) {
  const gMode = gran === 'month' ? 'month' : 'day';
  const uFilter = unitFilter && unitFilter !== 'all' ? unitFilter : null;
  const stats = {}, buckets = {};
  const mDiv = getMizanDivisor();
  const refGoldMazanehIrr = getRefGoldMazanehIrr();
  const refGoldPerGramIrr = refGoldMazanehIrr > 0 ? (refGoldMazanehIrr / mDiv) : 0;
  let runningGoldPerGramIrr = 0;

  LEDGER_STATE.tx
    .filter(t => !t.void && t.d && t.d.it && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv') && t.u === 'irr')
    .sort((a, b) => a.t - b.t || a.id - b.id)
    .forEach(t => {
      if (t.d.it === 'g') {
        if (t.d.m > 0) runningGoldPerGramIrr = t.d.m / mDiv;
        else if (t.d.q > 0 && Math.abs(t.v) > 0) runningGoldPerGramIrr = Math.abs(t.v) / (t.d.q / 1000);
      }
      if (uFilter && t.d.it !== uFilter) return;
      const step = applyRealizedPnlStep(stats, t);
      if (!step) return;
      const { deltaP, tot, closedCost, closedRev } = step;
      const tradeGoldPerGram = (t.d.it === 'g')
        ? (t.d.m > 0 ? (t.d.m / mDiv) : (tot / (step.q / 1000)))
        : (runningGoldPerGramIrr > 0 ? runningGoldPerGramIrr : refGoldPerGramIrr);
      const deltaGold = irrToGold750Grams(deltaP, tradeGoldPerGram);
      const dStr = formatJalaliIso(t.t);
      const bKey = gMode === 'month' ? dStr.slice(0, 7) : dStr;
      if (!buckets[bKey]) {
        let label = toPersianDigits(bKey);
        if (gMode === 'month') {
          const pts = bKey.split('/');
          const mIdx = (+pts[1] || 1) - 1;
          label = (JALALI_MONTHS[mIdx] || pts[1]) + ' ' + toPersianDigits(pts[0]);
        }
        buckets[bKey] = { key: bKey, label, pnlIrr: 0, pnlGoldEq750: 0, hasGoldEq: false, trades: 0, buyIrr: 0, sellIrr: 0, cvIrr: 0, closedCostIrr: 0, closedRevIrr: 0 };
      }
      const bk = buckets[bKey];
      bk.pnlIrr += deltaP;
      if (deltaGold != null) {
        bk.pnlGoldEq750 += deltaGold;
        bk.hasGoldEq = true;
      }
      bk.trades += 1;
      bk.closedCostIrr += closedCost;
      bk.closedRevIrr += closedRev;
      if (t.k === 'cv') bk.cvIrr += tot;
      else if (t.v < 0) bk.buyIrr += tot;
      else bk.sellIrr += tot;
    });

  let cum = 0;
  let cumGold = 0;
  return Object.keys(buckets)
    .sort()
    .map(k => {
      const b = buckets[k];
      const pnlIrr = Math.round(b.pnlIrr);
      cum += b.pnlIrr;
      const pnlGold = b.hasGoldEq ? Math.round(b.pnlGoldEq750 * 1000) / 1000 : irrToGold750Grams(pnlIrr, refGoldPerGramIrr);
      if (pnlGold != null) cumGold = Math.round((cumGold + pnlGold) * 1000) / 1000;
      return {
        key: b.key,
        label: b.label,
        pnlIrr,
        cumPnlIrr: Math.round(cum),
        pnlGoldEq750: pnlGold,
        cumGoldEq750: pnlGold != null ? cumGold : null,
        trades: b.trades,
        buyIrr: Math.round(b.buyIrr),
        sellIrr: Math.round(b.sellIrr),
        cvIrr: Math.round(b.cvIrr),
        closedCostIrr: Math.round(b.closedCostIrr),
        closedRevIrr: Math.round(b.closedRevIrr),
        marginPct: b.closedCostIrr > 0 ? Math.round((b.pnlIrr / b.closedCostIrr) * 1000) / 10 : null
      };
    });
}

function buildChartSyncPayload() {
  if (!LEDGER_STATE) return null;
  const comp = computeComprehensivePnl();
  const unitSeries = {
    all: {
      daily: computePnlTimeSeries('day', 'all'),
      monthly: computePnlTimeSeries('month', 'all')
    }
  };
  comp.byItem.forEach(it => {
    unitSeries[it.u] = {
      daily: computePnlTimeSeries('day', it.u),
      monthly: computePnlTimeSeries('month', it.u)
    };
  });
  const tMode = getThemePreference();
  const dark = tMode === 'dark' || (tMode === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  const rtTs = LEDGER_STATE.rtTs || 0;
  const hasRates = hasAnyMarketRates();
  const ratesStale = hasRates && (!rtTs || (Date.now() - rtTs) > 864e5);
  return {
    shopId: ACTIVE_SHOP_ID,
    shopName: getActiveShop().name,
    cur: LEDGER_STATE.cur || 'irt',
    theme: dark ? 'dark' : 'light',
    todayJalali: getTodayJalali(),
    hasMarketRates: hasRates,
    ratesUpdatedAt: rtTs,
    ratesStale,
    txCount: LEDGER_STATE.tx.filter(t => !t.void).length,
    totalRealizedIrr: comp.totals.realizedIrr,
    daily: unitSeries.all.daily,
    monthly: unitSeries.all.monthly,
    unitSeries,
    cardex: computeItemPnlCardex('all').slice(-120).reverse(),
    comprehensive: {
      totals: comp.totals,
      byItem: comp.byItem,
      byPerson: comp.byPerson.slice(0, 20)
    }
  };
}

function syncWithHost(msgType) {
  try {
    const payload = buildChartSyncPayload();
    if (!payload) return;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: msgType || 'gl:sync', payload }, window.location.origin);
    }
  } catch (e) {}
}

function openPnlChart() {
  if (window.parent && window.parent !== window) {
    syncWithHost('gl:open-chart');
  } else {
    showAlert('برای مشاهده نمودار تعاملی سود و زیان (Recharts)، برنامه را از آدرس اصلی اجرا کنید.');
  }
}

let HOST_VERSION = '';
let HOST_BUILD_TIME = '';
let HOST_UPDATE_AVAILABLE = false;
let HOST_UPDATE_APPLYING = false;
let HOST_REMOTE_VERSION = '';
let HOST_REMOTE_NOTES = null;
let HOST_CURRENT_NOTES = null;
let HOST_CHECKING_UPDATE = false;
let HOST_CHECK_STATUS = 'idle';
let HOST_CHECK_TIMER = 0;
let HOST_APPLY_TIMER = 0;

function clearHostCheckTimer() {
  if (HOST_CHECK_TIMER) {
    clearTimeout(HOST_CHECK_TIMER);
    HOST_CHECK_TIMER = 0;
  }
}

function clearHostApplyTimer() {
  if (HOST_APPLY_TIMER) {
    clearTimeout(HOST_APPLY_TIMER);
    HOST_APPLY_TIMER = 0;
  }
}

const SHOP_EXPENSE_LABELS = {
  melt_loss: 'کسری ذوب / ری‌گیری (وزنی)',
  assay_fee: 'هزینه آزمایشگاه / ری‌گیری',
  wage_fee: 'اجرت ساخت / کارمزد معامله',
  bank_fee: 'کارمزد حواله بانکی',
  other: 'سایر هزینه‌های مغازه'
};

function computeShopExpensesSummary(fromTs, toTs) {
  const list = Array.isArray(LEDGER_STATE && LEDGER_STATE.expenses) ? LEDGER_STATE.expenses : [];
  const hasFrom = Number.isFinite(fromTs) && fromTs > 0;
  const hasTo = Number.isFinite(toTs) && toTs > 0 && toTs < Infinity;
  let totalGold750 = 0;
  let totalIrr = 0;
  const filtered = [];
  list.forEach(e => {
    if (!e) return;
    if (hasFrom && e.t < fromTs) return;
    if (hasTo && e.t > toTs) return;
    filtered.push(e);
    totalGold750 += (+e.g750 || 0);
    totalIrr += (+e.irr || 0);
  });
  return {
    items: filtered.sort((a, b) => b.t - a.t),
    totalGold750: Math.round(totalGold750 * 1000) / 1000,
    totalIrr: Math.round(totalIrr)
  };
}

function addShopExpense(payload) {
  const p = payload || {};
  const cat = SHOP_EXPENSE_LABELS[p.cat] ? p.cat : 'other';
  const g750 = Number.isFinite(+p.g750) && +p.g750 > 0 ? Math.round(+p.g750 * 1000) / 1000 : 0;
  const rawIrr = Number.isFinite(+p.irr) && +p.irr > 0 ? Math.round(+p.irr) : 0;
  const irr = rawIrr > 0 ? (typeof roundMoneyByCurrency === 'function' ? roundMoneyByCurrency(rawIrr) : rawIrr) : 0;
  if (!(g750 > 0 || irr > 0)) return false;
  const note = String(p.note || '').replace(/[<>&"`]/g, '').trim().slice(0, 120);
  const t = Number.isFinite(+p.t) && +p.t > 0 ? Math.round(+p.t) : Date.now();
  if (!Array.isArray(LEDGER_STATE.expenses)) LEDGER_STATE.expenses = [];
  const rec = {
    id: 'exp_' + t + '_' + Math.random().toString(36).slice(2, 6),
    t,
    cat,
    g750,
    irr,
    note
  };
  LEDGER_STATE.expenses.push(rec);
  appendAuditLog(`ثبت ${SHOP_EXPENSE_LABELS[cat]}${g750 > 0 ? ' · ' + formatNum(g750) + ' گرم ۷۵۰' : ''}${irr > 0 ? ' · ' + formatUnitAmount(irr, 'irr') : ''}${note ? ' — ' + note : ''}`);
  saveLedger();
  return rec;
}

async function deleteShopExpense(id) {
  if (!Array.isArray(LEDGER_STATE.expenses)) return;
  const idx = LEDGER_STATE.expenses.findIndex(x => x.id === id);
  if (idx < 0) return;
  if (!await showConfirm('این ردیف هزینه / کسری ذوب حذف شود؟')) return;
  const removed = LEDGER_STATE.expenses.splice(idx, 1)[0];
  appendAuditLog('حذف هزینه: ' + (SHOP_EXPENSE_LABELS[removed.cat] || removed.cat));
  saveLedger();
  renderApp();
}

const DEFAULT_MELT_NORMAL_LOSS_RATE = 0.005;

function calculateMeltAssayAnalysis(sentPieces, recvW, recvK, normalLossRate) {
  const rate = (Number.isFinite(+normalLossRate) && +normalLossRate >= 0 && +normalLossRate <= 0.1)
    ? +normalLossRate
    : DEFAULT_MELT_NORMAL_LOSS_RATE;
  const cleanSent = (Array.isArray(sentPieces) ? sentPieces : [])
    .map(p => ({ w: +p.w || 0, k: +p.k || 0 }))
    .filter(p => p.w > 0 && p.k > 0);
  const r3 = v => Math.round(v * 1000) / 1000;
  const r2 = v => Math.round(v * 100) / 100;

  const sentTotalWRaw = cleanSent.reduce((s, p) => s + p.w, 0);
  const sentPure1000Raw = cleanSent.reduce((s, p) => s + (p.w * p.k / 1000), 0);
  const sentEq750Raw = cleanSent.reduce((s, p) => s + (p.w * p.k / 750), 0);
  const sentTotalW = r3(sentTotalWRaw);
  const sentPure1000 = r3(sentPure1000Raw);
  const sentEq750 = r3(sentEq750Raw);
  const sentAvgKRaw = sentTotalWRaw > 0 ? ((sentPure1000Raw * 1000) / sentTotalWRaw) : 0;
  const sentAvgK = r2(sentAvgKRaw);

  const normalLossWRaw = sentTotalWRaw * rate;
  const normalLossEq750Raw = sentEq750Raw * rate;
  const normalLossW = r3(normalLossWRaw);
  const normalLossEq750 = r3(normalLossEq750Raw);
  const expectedWAtSentK = r3(sentTotalWRaw - normalLossWRaw);
  const expectedEq750 = r3(sentEq750Raw - normalLossEq750Raw);

  const rwRaw = (+recvW > 0) ? +recvW : 0;
  const rkRaw = (+recvK > 0) ? +recvK : 0;
  const rw = r3(rwRaw);
  const rk = r2(rkRaw);
  const hasRecv = rwRaw > 0 && rkRaw > 0;
  const recvPure1000Raw = hasRecv ? (rwRaw * rkRaw / 1000) : 0;
  const recvEq750Raw = hasRecv ? (rwRaw * rkRaw / 750) : 0;
  const recvPure1000 = r3(recvPure1000Raw);
  const recvEq750 = r3(recvEq750Raw);
  const expectedWAtRecvK = (hasRecv && sentPure1000Raw > 0) ? r3((sentPure1000Raw * (1 - rate) * 1000) / rkRaw) : 0;

  // مثبت = کسری، منفی = مازاد
  const scaleLossWRaw = hasRecv ? (sentTotalWRaw - rwRaw) : 0;
  const scaleLossW = r3(scaleLossWRaw);
  const excessScaleLossW = hasRecv ? r3(scaleLossWRaw - normalLossWRaw) : 0;
  const purityDiffK = hasRecv ? r2(rkRaw - sentAvgKRaw) : 0;
  const eq750LossRaw = hasRecv ? (sentEq750Raw - recvEq750Raw) : 0;
  const eq750Loss = r3(eq750LossRaw);
  const excessEq750Loss = hasRecv ? r3(eq750LossRaw - normalLossEq750Raw) : 0;

  return {
    rate,
    pieceCount: cleanSent.length,
    sentTotalW,
    sentAvgK,
    sentPure1000,
    sentEq750,
    normalLossW,
    normalLossEq750,
    expectedWAtSentK,
    expectedEq750,
    hasRecv,
    recvW: rw,
    recvK: rk,
    recvPure1000,
    recvEq750,
    expectedWAtRecvK,
    scaleLossW,
    excessScaleLossW,
    purityDiffK,
    eq750Loss,
    excessEq750Loss
  };
}

function submitShopExpenseForm() {
  const cat = byId('exp_cat') ? byId('exp_cat').value : 'melt_loss';
  const g750 = parseNumber(byId('exp_g') ? byId('exp_g').value : '');
  const irrEl = byId('exp_irr');
  const irr = irrEl && irrEl.dataset ? Math.round(+irrEl.dataset.r || 0) : 0;
  const note = byId('exp_note') ? byId('exp_note').value : '';
  if (!(g750 > 0 || irr > 0)) {
    return showAlert('حداقل یکی از فیلدهای کسری وزنی (گرم ۷۵۰) یا مبلغ هزینه را وارد کنید.');
  }
  addShopExpense({ cat, g750, irr, note });
  renderApp();
  if (typeof toast === 'function') toast('✔ هزینه / کسری ذوب با موفقیت ثبت شد', 'ok');
}

function computePhysicalVsBookReconciliation() {
  const safeSum = typeof computeSafeInventorySummary === 'function' ? computeSafeInventorySummary() : null;
  const safeGold750 = safeSum && safeSum.totals ? Math.round((safeSum.totals.totalGoldEq750 || 0) * 1000) / 1000 : 0;
  const safeSilver999 = safeSum && safeSum.totals ? Math.round((safeSum.totals.totalSilverEq999 || 0) * 1000) / 1000 : 0;
  const safeIrr = safeSum && safeSum.totals ? Math.round(safeSum.totals.totalCashRial || 0) : 0;

  let bookGold750 = 0;
  let bookSilver999 = 0;
  let bookIrr = 0;
  (LEDGER_STATE.people || []).forEach(p => {
    const b = getPersonBalance(p.id);
    const gw = computeGoldWeightSummary(b);
    bookGold750 += (gw.e || 0);
    if (typeof computeSilverWeightSummary === 'function') {
      const sw = computeSilverWeightSummary(b);
      bookSilver999 += (sw.e || 0);
    }
    bookIrr += (b.irr || 0);
  });
  bookGold750 = Math.round(bookGold750 * 1000) / 1000;
  bookSilver999 = Math.round(bookSilver999 * 1000) / 1000;
  bookIrr = Math.round(bookIrr);

  const equityGold750 = Math.round((safeGold750 + bookGold750) * 1000) / 1000;
  const equitySilver999 = Math.round((safeSilver999 + bookSilver999) * 1000) / 1000;
  const equityIrr = Math.round(safeIrr + bookIrr);

  const initCap = (LEDGER_STATE.meta && LEDGER_STATE.meta.initCap) ? LEDGER_STATE.meta.initCap : { gold750: 0, silver999: 0, irr: 0 };
  const pnl = typeof computeGoldFirstPnL === 'function' ? computeGoldFirstPnL({}) : null;
  const exp = computeShopExpensesSummary();
  const netGoldPnl = Math.round(((pnl ? pnl.totals.netGold750 : 0) - exp.totalGold750) * 1000) / 1000;
  const netIrrPnl = Math.round((pnl ? pnl.totals.netIrr : 0) - exp.totalIrr);

  const hasInitGold = Math.abs(initCap.gold750 || 0) > 1e-6;
  const hasInitIrr = Math.abs(initCap.irr || 0) >= 1;
  const expectedGold750 = Math.round(((initCap.gold750 || 0) + netGoldPnl) * 1000) / 1000;
  const expectedIrr = Math.round((initCap.irr || 0) + netIrrPnl);
  const diffGold750 = hasInitGold ? Math.round((equityGold750 - expectedGold750) * 1000) / 1000 : null;
  const diffIrr = hasInitIrr ? Math.round(equityIrr - expectedIrr) : null;

  return {
    safeGold750,
    safeSilver999,
    safeIrr,
    bookGold750,
    bookSilver999,
    bookIrr,
    equityGold750,
    equitySilver999,
    equityIrr,
    initCap,
    netGoldPnl,
    netIrrPnl,
    expectedGold750,
    expectedIrr,
    diffGold750,
    diffIrr
  };
}

function saveInitialCapitalFromRecon() {
  LEDGER_STATE.meta = LEDGER_STATE.meta || {};
  const g750 = parseNumber(byId('rc_init_g') ? byId('rc_init_g').value : '');
  const s999 = parseNumber(byId('rc_init_ag') ? byId('rc_init_ag').value : '');
  const irrEl = byId('rc_init_irr');
  const irr = irrEl && irrEl.dataset ? Math.round(+irrEl.dataset.r || 0) : 0;
  LEDGER_STATE.meta.initCap = {
    gold750: g750 > 0 ? Math.round(g750 * 1000) / 1000 : 0,
    silver999: s999 > 0 ? Math.round(s999 * 1000) / 1000 : 0,
    irr: irr > 0 ? (typeof roundMoneyByCurrency === 'function' ? roundMoneyByCurrency(irr) : irr) : 0
  };
  saveLedger();
  renderApp();
  if (typeof toast === 'function') toast('✔ سرمایه اولیه مغازه ذخیره و تراز مغایرت محاسبه شد', 'ok');
}

function closeFinancialPeriod(opts) {
  const o = opts || {};
  const closeTs = Number.isFinite(+o.closeTs) && +o.closeTs > 0 ? Math.round(+o.closeTs) : Date.now();
  const title = String(o.title || ('بستن دوره ' + toPersianDigits(formatJalaliIso(closeTs)))).replace(/[<>&"`]/g, '').trim().slice(0, 80);
  const pnl = typeof computeGoldFirstPnL === 'function' ? computeGoldFirstPnL({ toTs: closeTs }) : null;
  const exp = computeShopExpensesSummary(0, closeTs);
  const rec = computePhysicalVsBookReconciliation();
  const goldPnl750 = pnl ? Math.round((pnl.totals.netGold750 || 0) * 1000) / 1000 : 0;
  const irrPnl = pnl ? Math.round(pnl.totals.netIrr || 0) : 0;
  const netGold750 = Math.round((goldPnl750 - exp.totalGold750) * 1000) / 1000;
  const netIrr = Math.round(irrPnl - exp.totalIrr);
  let lockedCount = 0;
  if (o.lockPeople) {
    (LEDGER_STATE.people || []).forEach(p => {
      if (!p.arch) {
        p.lockTs = Math.max(p.lockTs || 0, closeTs);
        lockedCount += 1;
      }
    });
  }
  if (!Array.isArray(LEDGER_STATE.periods)) LEDGER_STATE.periods = [];
  const snap = {
    id: 'per_' + closeTs,
    title,
    closeTs,
    closeJalali: formatJalaliIso(closeTs),
    goldPnl750,
    irrPnl,
    expGold750: exp.totalGold750,
    expIrr: exp.totalIrr,
    netGold750,
    netIrr,
    safeGold750: rec.safeGold750,
    bookGold750: rec.bookGold750,
    safeIrr: rec.safeIrr,
    bookIrr: rec.bookIrr,
    lockedCount
  };
  LEDGER_STATE.periods.push(snap);
  appendAuditLog(`بستن دوره مالی «${title}» · سود خالص طلا: ${formatNum(netGold750)} گرم ۷۵۰ · سود خالص پولی: ${formatUnitAmount(netIrr, 'irr')}${lockedCount ? ` (قفل ${formatNum(lockedCount)} حساب)` : ''}`);
  saveLedger();
  return snap;
}

async function submitCloseFinancialPeriod() {
  const title = byId('pc_title') ? byId('pc_title').value.trim() : '';
  const lockPeople = !!(byId('pc_lock') && byId('pc_lock').checked);
  const msg = lockPeople
    ? 'ترازنامه دوره مالی ثبت شده و حساب همه اشخاص فعال تا لحظه فعلی قفل شود؟ (تاریخچه اسناد محفوظ می‌ماند و قابل مشاهده است.)'
    : 'ترازنامه دوره مالی بدون قفل کردن حساب‌ها ثبت شود؟';
  if (!await showConfirm(msg)) return;
  closeFinancialPeriod({ title: title || undefined, lockPeople });
  renderApp();
  if (typeof toast === 'function') toast('✔ ترازنامه دوره مالی با موفقیت ثبت شد', 'ok');
}

function formatReleaseNotesHtml(notes) {
  if (!notes || typeof notes !== 'object') return '';
  let out = '';
  if (notes.summary) {
    out += `<div style="margin:6px 0 8px;font-size:12.5px;color:var(--a);font-weight:700;line-height:1.7">${escapeHtml(notes.summary)}</div>`;
  }
  if (notes.added && notes.added.length) {
    out += `<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:rgba(16,185,129,.12);border:1px solid rgba(16,185,129,.32);text-align:right">
      <div style="font-size:12px;font-weight:800;color:#10b981;margin-bottom:4px">چه امکاناتی اضافه شده؟</div>
      <ul style="margin:0;padding:0 16px 0 0;font-size:12px;line-height:1.75">${notes.added.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
    </div>`;
  }
  if (notes.changed && notes.changed.length) {
    out += `<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.32);text-align:right">
      <div style="font-size:12px;font-weight:800;color:#d97706;margin-bottom:4px">چه چیزی تغییر کرده؟</div>
      <ul style="margin:0;padding:0 16px 0 0;font-size:12px;line-height:1.75">${notes.changed.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
    </div>`;
  }
  return out;
}

function buildHostUpdateCardHtml() {
  if (!window.parent || window.parent === window) return '';
  const isOffline = navigator.onLine === false || HOST_CHECK_STATUS === 'offline';
  const curTxt = HOST_VERSION ? `<span dir="ltr">${escapeHtml(HOST_VERSION)}</span>` : '—';
  let latestTxt = 'در حال بررسی…';
  if (HOST_REMOTE_VERSION) {
    latestTxt = `<span dir="ltr">${escapeHtml(HOST_REMOTE_VERSION)}</span>`;
  } else if (HOST_CHECKING_UPDATE || HOST_CHECK_STATUS === 'checking') {
    latestTxt = 'در حال بررسی…';
  } else if (isOffline) {
    latestTxt = 'آفلاین';
  } else if (HOST_CHECK_STATUS === 'error') {
    latestTxt = 'خطای ارتباط';
  }
  const latestCls = HOST_UPDATE_AVAILABLE ? 'w' : (HOST_REMOTE_VERSION ? 'd' : '');

  let st = '<small>در حال استعلام…</small>';
  if (HOST_UPDATE_APPLYING) {
    st = '<small class="w">● در حال نصب نسخه جدید…</small>';
  } else if (HOST_CHECKING_UPDATE || HOST_CHECK_STATUS === 'checking') {
    st = '<small>در حال استعلام از سرور…</small>';
  } else if (HOST_UPDATE_AVAILABLE) {
    st = '<small class="w">● نسخه جدید آماده نصب</small>';
  } else if (isOffline) {
    st = '<small>آفلاین (بدون اینترنت)</small>';
  } else if (HOST_CHECK_STATUS === 'error') {
    st = '<small class="c">بررسی ناموفق بود</small>';
  } else if (HOST_REMOTE_VERSION) {
    st = '<small class="d">✔ به‌روز است</small>';
  }

  const remDetails = HOST_UPDATE_AVAILABLE && HOST_REMOTE_NOTES
    ? `<div style="margin:8px 0">${formatReleaseNotesHtml(HOST_REMOTE_NOTES)}</div>`
    : '';
  const installBtn = HOST_UPDATE_AVAILABLE
    ? `<button type="button" class="pri wide" onclick="applyAppUpdate()"${HOST_UPDATE_APPLYING || HOST_CHECKING_UPDATE ? ' disabled' : ''}>${HOST_UPDATE_APPLYING ? 'در حال نصب و بارگذاری مجدد…' : `تأیید و نصب نسخه جدید (${HOST_REMOTE_VERSION ? `<span dir="ltr">${escapeHtml(HOST_REMOTE_VERSION)}</span>` : 'به‌روزرسانی'})`}</button>`
    : '';
  const checkBtn = `<button type="button" class="wide" style="${HOST_UPDATE_AVAILABLE ? 'margin-top:6px' : ''}" onclick="checkAppUpdate()"${HOST_CHECKING_UPDATE || HOST_UPDATE_APPLYING ? ' disabled' : ''}>${HOST_CHECKING_UPDATE ? 'در حال بررسی نسخه جدید…' : 'بررسی دستی نسخه جدید'}</button>`;
  const notesBtn = HOST_CURRENT_NOTES
    ? `<button type="button" class="wide" style="margin-top:6px" onclick="openWhatsNewModal()">تغییرات این نسخه</button>`
    : '';
  return `<div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">نسخه و به‌روزرسانی برنامه</div>${st}</div>
    <div class="kpi2" style="margin-bottom:6px">
      <div class="kpi2-box"><small>نسخه فعلی شما</small><b class="num">${curTxt}</b></div>
      <div class="kpi2-box"><small>جدیدترین نسخه</small><b class="num ${latestCls}">${latestTxt}</b></div>
    </div>
    ${remDetails}
    ${installBtn}${checkBtn}${notesBtn}`;
}

function openWhatsNewModal() {
  if (!window.parent || window.parent === window) return;
  try {
    window.parent.postMessage({ type: 'gl:show-whats-new' }, window.location.origin);
  } catch (e) {}
}

function requestHostUpdateInfo() {
  if (!window.parent || window.parent === window) return;
  try {
    window.parent.postMessage({ type: 'gl:request-host-info' }, window.location.origin);
  } catch (e) {}
}

function refreshHostUpdateUI() {
  const el = byId('host_ver_box');
  if (el) el.innerHTML = buildHostUpdateCardHtml();
}

function checkAppUpdate() {
  if (!window.parent || window.parent === window) return;
  if (HOST_CHECKING_UPDATE || HOST_UPDATE_APPLYING) return;
  HOST_CHECKING_UPDATE = true;
  HOST_CHECK_STATUS = 'checking';
  refreshHostUpdateUI();
  clearHostCheckTimer();
  HOST_CHECK_TIMER = setTimeout(() => {
    if (!HOST_CHECKING_UPDATE) return;
    HOST_CHECKING_UPDATE = false;
    HOST_CHECK_STATUS = navigator.onLine === false ? 'offline' : 'error';
    refreshHostUpdateUI();
    showAlert('پاسخی از سرور دریافت نشد؛ اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
  }, 12000);
  try {
    window.parent.postMessage({ type: 'gl:check-update' }, window.location.origin);
  } catch (e) {
    clearHostCheckTimer();
    HOST_CHECKING_UPDATE = false;
    HOST_CHECK_STATUS = 'error';
    refreshHostUpdateUI();
  }
}

async function applyAppUpdate(skipConfirmDirty) {
  if (!window.parent || window.parent === window) return;
  if (HOST_UPDATE_APPLYING || HOST_CHECKING_UPDATE) return;
  if (navigator.onLine === false) {
    showAlert('برای دریافت و نصب نسخه جدید، اتصال اینترنت مورد نیاز است.');
    return;
  }
  if (!skipConfirmDirty && typeof hasUnsavedFormChanges === 'function' && hasUnsavedFormChanges()) {
    const ok = await showConfirm('فرم ثبت‌نشده‌ای در برنامه باز است؛ با به‌روزرسانی، مقادیر تایپ‌شده آن فرم پاک می‌شوند. ادامه می‌دهید؟');
    if (!ok) return;
  }
  HOST_UPDATE_APPLYING = true;
  refreshHostUpdateUI();
  clearHostApplyTimer();
  HOST_APPLY_TIMER = setTimeout(() => {
    if (!HOST_UPDATE_APPLYING) return;
    HOST_UPDATE_APPLYING = false;
    refreshHostUpdateUI();
    showAlert('به‌روزرسانی انجام نشد؛ اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
  }, 15000);
  try {
    window.parent.postMessage({ type: 'gl:apply-update' }, window.location.origin);
  } catch (e) {
    clearHostApplyTimer();
    HOST_UPDATE_APPLYING = false;
    refreshHostUpdateUI();
  }
}

try {
  window.addEventListener('message', e => {
    if (e.origin !== window.location.origin) return;
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'gl:nav-back') {
      goBackOneStep(true);
    } else if (d.type === 'gl:request-sync') {
      syncWithHost('gl:sync');
      syncHostNavDepth();
    } else if (d.type === 'gl:sync-rates-from-trades') {
      syncRatesFromLatestTrades(true);
    } else if (d.type === 'gl:host-info') {
      HOST_VERSION = d.version || HOST_VERSION;
      HOST_BUILD_TIME = d.buildTime || HOST_BUILD_TIME;
      HOST_UPDATE_AVAILABLE = !!d.updateAvailable;
      if (typeof d.checking === 'boolean') HOST_CHECKING_UPDATE = d.checking;
      if (typeof d.checkStatus === 'string') HOST_CHECK_STATUS = d.checkStatus;
      if (typeof d.updateApplying === 'boolean') {
        HOST_UPDATE_APPLYING = d.updateApplying;
        if (!d.updateApplying) clearHostApplyTimer();
      }
      if (d.remoteVersion) HOST_REMOTE_VERSION = d.remoteVersion;
      if (d.remoteReleaseNotes !== undefined) HOST_REMOTE_NOTES = d.remoteReleaseNotes;
      if (d.currentReleaseNotes !== undefined) HOST_CURRENT_NOTES = d.currentReleaseNotes;
      refreshHostUpdateUI();
    } else if (d.type === 'gl:apply-update-result') {
      clearHostApplyTimer();
      HOST_UPDATE_APPLYING = false;
      refreshHostUpdateUI();
      if (!d.ok) {
        showAlert(d.error || 'نصب نسخه جدید ناموفق بود؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
      }
    } else if (d.type === 'gl:update-status') {
      clearHostCheckTimer();
      HOST_CHECKING_UPDATE = false;
      HOST_CHECK_STATUS = d.status || 'error';
      if (d.version) HOST_VERSION = d.version;
      if (d.remoteVersion) HOST_REMOTE_VERSION = d.remoteVersion;
      if (d.remoteReleaseNotes !== undefined) HOST_REMOTE_NOTES = d.remoteReleaseNotes;
      if (d.status === 'update-available') {
        HOST_UPDATE_AVAILABLE = true;
        refreshHostUpdateUI();
        const verLine = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
          <b style="font-size:14px">نسخه جدید برنامه آماده است</b>
          <span dir="ltr" style="font-size:12px;font-weight:800;padding:2px 8px;border-radius:8px;background:rgba(245,158,11,.16);color:#d97706">${escapeHtml(d.remoteVersion || 'جدید')}</span>
        </div>`;
        const curLine = HOST_VERSION
          ? `<div class="hint" style="margin:0 0 6px">نسخه فعلی: <span dir="ltr">${escapeHtml(HOST_VERSION)}</span> ← نسخه جدید: <span dir="ltr">${escapeHtml(d.remoteVersion || '—')}</span></div>`
          : '';
        const notesHtml = formatReleaseNotesHtml(d.remoteReleaseNotes) || '<p class="hint">امکانات و بهبودهای جدید آماده نصب است.</p>';
        const footerNote = '<div class="hint" style="margin:8px 0 0;font-size:11.5px">تمامی حساب‌ها و اطلاعات شما بدون تغییر حفظ می‌شوند و پس از نصب، فهرست تغییرات نمایش داده می‌شود.</div>';
        showConfirmHtml(`${verLine}${curLine}<div style="max-height:52vh;overflow-y:auto;padding-left:2px">${notesHtml}</div>${footerNote}`, 'تأیید و نصب نسخه جدید')
          .then(ok => {
            if (ok) applyAppUpdate(true);
          });
      } else if (d.status === 'up-to-date') {
        HOST_UPDATE_AVAILABLE = false;
        refreshHostUpdateUI();
        showAlert(`✔ شما در حال استفاده از آخرین نسخه برنامه هستید${HOST_VERSION ? ' (نسخه ' + HOST_VERSION + ')' : ''}.`);
      } else if (d.status === 'offline') {
        refreshHostUpdateUI();
        showAlert('اینترنت متصل نیست؛ پس از اتصال دوباره بررسی کنید.');
      } else {
        refreshHostUpdateUI();
        showAlert('بررسی به‌روزرسانی ناموفق بود؛ لحظاتی دیگر دوباره تلاش کنید.');
      }
    }
  });
} catch (e) {}

const csvCleanValue = s => String(s == null ? '' : s)
  .replace(/[\u200E\u200F]/g, '')
  .replace(/\u00B7/g, ' - ')
  .replace(/\r?\n/g, ' - ')
  .replace(/\s{2,}/g, ' ')
  .trim();
const csvFormatValue = (v, k) => {
  if (k === 'irr') return LEDGER_STATE.cur === 'irt' ? v / 10 : v;
  const dec = getUnitMeta(k)[3];
  return v / 10 ** dec;
};
const csvUnitLabel = k => k === 'irr' ? getCurrencyName() : (getUnitMeta(k)[2] || 'عدد');
const csvEffectiveLabel = t => t.void ? 'باطل‌شده' : (isEffectiveTx(t) ? 'مؤثر در مانده' : (t.d && t.d.bn ? 'چک برگشتی (بدون اثر)' : 'در انتظار وصول (بدون اثر)'));

function exportCsvFile(rows, name) {
  const filename = sanitizeFileName(name + '-' + getActiveShop().name) + '-' + getTodayJalali().replace(/\//g, '-') + '.csv';
  saveBlob(new Blob([rowsToCsv(rows)], { type: 'text/csv;charset=utf-8' }), filename);
  return filename;
}

async function exportAllTransactionsCsv() {
  const sorted = LEDGER_STATE.tx.slice().sort((a, b) => a.t - b.t || a.id - b.id);
  const shop = getActiveShop().name;
  const filename = sanitizeFileName('transactions-' + shop) + '-' + getTodayJalali().replace(/\//g, '-') + '.csv';
  const rangeTxt = sorted.length
    ? `از ${formatJalaliText(sorted[0].t)} تا ${formatJalaliText(sorted[sorted.length - 1].t)} (${formatNum(sorted.length)} ردیف)`
    : `تا ${formatJalaliText(Date.now())} (بدون تراکنش)`;
  if (!await confirmExportDownload({
    title: 'خروجی تراکنش‌های دفتر حساب',
    fmtLabel: 'جدول اکسل (CSV)',
    fmtUpper: 'CSV',
    person: `همه اشخاص (${shop})`,
    range: rangeTxt,
    fileName: filename
  })) return;
  const rows = [
    ['ردیف', 'مغازه', 'شماره سند', 'تاریخ شمسی', 'ساعت', 'طرف حساب', 'نوع عملیات', 'کالا / واحد', 'واحد اندازه‌گیری', 'بدهکار (طلب ما)', 'بستانکار (بدهی ما)', 'اثر خالص', 'شرح', 'وضعیت']
  ];
  sorted.forEach((t, idx) => {
    const ef = !t.void && isEffectiveTx(t);
    const signedVal = csvFormatValue(t.v, t.u);
    const absVal = Math.abs(signedVal);
    rows.push([
      idx + 1,
      shop,
      t.doc || String(t.g || t.id),
      formatJalaliIso(t.t),
      formatTimeHm(t.t),
      getPersonName(t.p),
      TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'),
      getUnitMeta(t.u)[1],
      csvUnitLabel(t.u),
      ef && t.v > 0 ? absVal : 0,
      ef && t.v < 0 ? absVal : 0,
      ef ? signedVal : 0,
      csvCleanValue(formatTxDescription(t)),
      csvEffectiveLabel(t)
    ]);
  });
  exportCsvFile(rows, 'transactions');
}

async function exportAllBalancesCsv() {
  const shop = getActiveShop().name;
  const filename = sanitizeFileName('balances-' + shop) + '-' + getTodayJalali().replace(/\//g, '-') + '.csv';
  if (!await confirmExportDownload({
    title: 'خروجی مانده حساب اشخاص',
    fmtLabel: 'جدول اکسل (CSV)',
    fmtUpper: 'CSV',
    person: `همه اشخاص (${shop})`,
    range: `وضعیت فعلی تا ${formatJalaliText(Date.now())}`,
    fileName: filename
  })) return;
  const rows = buildAllBalancesReport().csv();
  exportCsvFile(rows, 'balances');
}

function saveMarketRateInput(k, el) {
  const v = Math.round(+el.dataset.r || 0);
  const next = v > 0 ? v : 0;
  if ((LEDGER_STATE.rt[k] || 0) === next) return;
  if (v > 0) LEDGER_STATE.rt[k] = v;
  else delete LEDGER_STATE.rt[k];
  LEDGER_STATE.rtTs = Date.now();
  saveLedger();
  const sm = byId('calc_rt_sum');
  if (sm) {
    const cnt = LEDGER_STATE.units.filter(u => u[0] !== 'irr' && LEDGER_STATE.rt[u[0]] > 0).length;
    sm.textContent = cnt ? `${formatNum(cnt)} نرخ ثبت‌شده` : 'نرخی ثبت نشده';
  }
}

function runSelfDiagnostics() {
  const results = [], check = (name, cond) => results.push((cond ? '✔ ' : '✘ ') + name);
  check('عدد به حروف', numberToPersianWords(45000000) === 'چهل و پنج میلیون' && numberToPersianWords(1250300) === 'یک میلیون و دویست و پنجاه هزار و سیصد');
  check('تاریخ امروز', formatJalaliIso(new Date(2026, 10, 21).getTime()) === '1405/08/30' && formatJalaliFull(new Date(2026, 10, 21).getTime()) === 'شنبه ۳۰ آبان ۱۴۰۵');
  check('نوروز ۱۴۰۳ تا ۱۴۰۵', formatJalaliIso(new Date(2024, 2, 20)) === '1403/01/01' && formatJalaliIso(new Date(2025, 2, 21)) === '1404/01/01' && formatJalaliIso(new Date(2026, 2, 21)) === '1405/01/01');
  check('سال کبیسه', isJalaliLeap(1403) && isJalaliLeap(1408) && !isJalaliLeap(1404) && getJalaliMonthDays(1403, 12) === 30 && getJalaliMonthDays(1404, 12) === 29 && !isValidJalaliDate(1404, 12, 30) && !isValidJalaliDate(1405.5, 1, 1));
  check('رفت‌وبرگشت تاریخ', jalaliToGregorian(...gregorianToJalali(2026, 11, 21)).join() === '2026,11,21');
  check('حفظ ساعت در ویرایش تاریخ', parseJalaliDate('1405/08/30', new Date(2026, 10, 1, 14, 35, 12).getTime()) > 0 && formatTimeHm(parseJalaliDate('1405/08/30', new Date(2026, 10, 1, 14, 35, 12).getTime())) === '14:35');
  check('وزن معادل ۷۵۰ (۱۰۰ گرم، عیار ۷۴۰)', Math.round(100 * 740 / 750 * 1000) / 1000 === 98.667);
  check('مظنه به قیمت هر گرم', Math.round(2e8 / 4.3318) === 46170183);
  check('ارزش‌گذاری پول', computeUnitValueIrr('irr', 123) === 123);
  check('ارقام فارسی و انگلیسی و ممیز', parseNumber('۱٬۲۳۴٫۵') === 1234.5 && parseNumber('۱۲/۵') === 12.5 && parseNumber('١٠٫٢٥') === 10.25 && normalizeSearchText('علي‌اكبر') === 'علی اکبر');
  check('جداسازی سه‌رقمی و فارسی', (() => { const e = { value: '۱۲۳۴٫۵' }; formatNumericInput(e); const f = { value: '۱۲/۲۵' }; formatNumericInput(f); return e.value === '1,234.5' && f.value === '12.25'; })());
  check('انگ فقط عددی (فارسی و انگلیسی)', (() => { const e = { value: '۱۴۰۵ الف-۲۳' }; sanitizeDigitsOnlyInput(e); return e.value === '140523'; })());
  check('وزن معادل ۷۵۰ سکه', Math.abs(computeGoldWeightSummary({ cb1: 20 }).e - computeGoldWeightSummary({ cb1: 20 }).g * 1.2) < 1e-9);
  check('تعطیلات رسمی', getJalaliHoliday(1405, 4, 4).indexOf('عاشورا') >= 0 && getJalaliHoliday(1406, 1, 1) === 'نوروز' && getJalaliHoliday(1406, 4, 4) === '' && getJalaliHoliday(1405, 1, 1).indexOf('نوروز') >= 0 && getJalaliHoliday(1405, 12, 29).indexOf('نفت') >= 0);
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    showAlert(results.join('\n'));
  }
  return results;
}

// ================= v2.585.11: سن بدهی و پیگیری + بروزرسانی سریع نرخ‌ها =================
const DEBT_AGING_BUCKETS = [
  { key: '0_7', label: '۰ تا ۷ روز', short: 'تازه (۰–۷)', tone: 't-ok' },
  { key: '8_30', label: '۸ تا ۳۰ روز', short: '۸–۳۰ روز', tone: 't-mid' },
  { key: '31_60', label: '۳۱ تا ۶۰ روز', short: '۳۱–۶۰ روز', tone: 't-warn' },
  { key: '60p', label: 'بیش از ۶۰ روز', short: '+۶۰ روز', tone: 't-hot' }
];

function computeDebtAgingReport(unitFilter, nowTs) {
  const refNow = Number.isFinite(nowTs) && nowTs > 0 ? nowTs : Date.now();
  const todayStart = startOfDayTs(refNow);
  const uf = unitFilter || 'all';
  const balAll = getAllBalances();
  const lastTxByPerson = {};
  (LEDGER_STATE.tx || []).forEach(t => {
    if (!t || t.void) return;
    if (t.d && t.d.pend) return;
    const cur = lastTxByPerson[t.p] || 0;
    if (t.t > cur) lastTxByPerson[t.p] = t.t;
  });
  const gmRate = (LEDGER_STATE.rt && LEDGER_STATE.rt.g > 0)
    ? (LEDGER_STATE.rt.g / getMizanDivisor())
    : ((LEDGER_STATE.rt && LEDGER_STATE.rt.gm > 0) ? LEDGER_STATE.rt.gm : 0);

  const buckets = {};
  DEBT_AGING_BUCKETS.forEach(b => {
    buckets[b.key] = { key: b.key, label: b.label, short: b.short, tone: b.tone, count: 0, irrEst: 0, goldEq750: 0, rows: [] };
  });

  let totalCount = 0;
  let totalIrrEst = 0;
  const allRows = [];

  (LEDGER_STATE.people || []).forEach(p => {
    if (!p || p.arch) return;
    const map = balAll[p.id];
    if (!map) return;
    const posUnits = LEDGER_STATE.units
      .map(u => u[0])
      .filter(k => {
        if (uf !== 'all' && k !== uf) return false;
        const val = map[k] || 0;
        return val > 0 && (k !== 'irr' || isSignificantMoney(val));
      });
    if (!posUnits.length) return;

    let estIrr = 0;
    let hasAllPrices = true;
    const debtItems = posUnits.map(k => {
      const v = map[k];
      const iv = computeUnitValueIrr(k, v);
      if (iv != null) estIrr += iv;
      else hasAllPrices = false;
      return { u: k, v, text: formatUnitAmount(v, k), irrEst: iv };
    });

    const lastTs = lastTxByPerson[p.id] || 0;
    const daysIdle = lastTs ? Math.max(0, Math.round((todayStart - startOfDayTs(lastTs)) / 864e5)) : 999;
    const bucketKey = daysIdle <= 7 ? '0_7' : daysIdle <= 30 ? '8_30' : daysIdle <= 60 ? '31_60' : '60p';
    const row = {
      pid: p.id,
      name: p.name,
      ph: p.ph || '',
      role: p.role || '',
      daysIdle,
      lastTs,
      lastJalali: lastTs ? formatJalaliIso(lastTs) : '—',
      bucket: bucketKey,
      debtItems,
      summaryText: debtItems.map(x => x.text).join(' · '),
      irrEst: Math.round(estIrr),
      hasAllPrices,
      goldEq750: gmRate > 0 ? Math.round((estIrr / gmRate) * 1000) / 1000 : 0
    };
    buckets[bucketKey].count += 1;
    buckets[bucketKey].irrEst += row.irrEst;
    buckets[bucketKey].goldEq750 = Math.round((buckets[bucketKey].goldEq750 + row.goldEq750) * 1000) / 1000;
    buckets[bucketKey].rows.push(row);
    allRows.push(row);
    totalCount += 1;
    totalIrrEst += row.irrEst;
  });

  DEBT_AGING_BUCKETS.forEach(b => {
    buckets[b.key].rows.sort((a, c) => c.daysIdle - a.daysIdle || c.irrEst - a.irrEst);
  });
  allRows.sort((a, c) => c.daysIdle - a.daysIdle || c.irrEst - a.irrEst);

  return {
    buckets,
    order: DEBT_AGING_BUCKETS.map(b => b.key),
    rows: allRows,
    totalCount,
    totalIrrEst: Math.round(totalIrrEst),
    totalGoldEq750: gmRate > 0 ? Math.round((totalIrrEst / gmRate) * 1000) / 1000 : 0
  };
}

function buildDebtFollowupText(pid) {
  const p = (LEDGER_STATE.people || []).find(x => x.id === pid);
  if (!p) return '';
  const balAll = getAllBalances();
  const map = balAll[p.id] || {};
  const debtParts = LEDGER_STATE.units
    .map(u => u[0])
    .filter(k => map[k] > 0 && (k !== 'irr' || isSignificantMoney(map[k])))
    .map(k => '• ' + formatUnitAmount(map[k], k));
  const brand = typeof getShopBrand === 'function' ? getShopBrand() : {};
  const shopName = (brand && brand.title) ? brand.title : getActiveShop().name;
  let lastTs = 0;
  (LEDGER_STATE.tx || []).forEach(t => {
    if (!t.void && !(t.d && t.d.pend) && t.p === pid && t.t > lastTs) lastTs = t.t;
  });
  const lines = [
    `سلام و احترام ${p.name} عزیز`,
    `یادآوری دوستانه مانده حساب شما نزد ${shopName} تا تاریخ ${toPersianDigits(formatJalaliIso(Date.now()))}:`,
    ...(debtParts.length ? debtParts : ['• تسویه‌شده']),
    ...(lastTs ? [`آخرین گردش حساب: ${toPersianDigits(formatJalaliIso(lastTs))}`] : []),
    'خواهشمندیم در صورت امکان جهت تسویه یا هماهنگی زمان پرداخت اطلاع دهید.',
    ...(brand && brand.phone ? [`تلفن تماس: ${toPersianDigits(brand.phone)}`] : [])
  ];
  return lines.join('\n');
}

function buildDebtAgingReportDoc(bucketFilter) {
  const rep = computeDebtAgingReport('all');
  const bf = bucketFilter && rep.buckets[bucketFilter] ? bucketFilter : 'all';
  const rows = bf === 'all' ? rep.rows : rep.buckets[bf].rows;
  const bucketLbl = bf === 'all' ? 'همه بازه‌ها' : rep.buckets[bf].label;
  const cols = [
    { h: 'نام طرف حساب', w: 2.2 },
    { h: 'سن بدهی (روز)', w: 1.0 },
    { h: 'آخرین گردش', w: 1.2 },
    { h: 'مانده طلب ما', w: 3.0 },
    { h: 'ارزش تقریبی', w: 1.6 }
  ];
  const tblRows = rows.map(r => [
    r.name,
    toPersianDigits(r.daysIdle >= 999 ? '—' : r.daysIdle + ' روز'),
    toPersianDigits(r.lastJalali),
    r.summaryText,
    r.irrEst > 0 ? formatUnitAmount(r.irrEst, 'irr') : '—'
  ]);
  const summaryRows = rep.order.map(k => {
    const b = rep.buckets[k];
    return [b.label, `${toPersianDigits(b.count)} نفر${b.irrEst > 0 ? ' · حدود ' + formatUnitAmount(b.irrEst, 'irr') : ''}`];
  });
  return {
    title: `گزارش سن بدهی و پیگیری — ${getActiveShop().name}`,
    sub: [`بازه فیلتر: ${bucketLbl}`, `تاریخ تهیه: ${formatJalaliText(Date.now())}`],
    blocks: [
      { t: 'kv', rows: summaryRows },
      { t: 'h', x: `فهرست بدهکاران (${toPersianDigits(rows.length)} نفر)` },
      { t: 'tbl', cols, rows: tblRows.length ? tblRows : [['موردی در این بازه ثبت نشده است.', '', '', '', '']] }
    ],
    txt: () => [
      `گزارش سن بدهی و پیگیری — ${getActiveShop().name} (${bucketLbl})`,
      ...rows.map(r => `${r.name} | ${r.daysIdle >= 999 ? '—' : r.daysIdle + ' روز'} | ${r.summaryText}`)
    ].join('\n'),
    csv: () => [
      ['نام طرف حساب', 'سن بدهی (روز)', 'آخرین گردش', 'مانده طلب ما', 'ارزش تقریبی'],
      ...tblRows
    ]
  };
}

function computeQuickRatesFromMazaneh(mizanIrr) {
  const m = Math.round(+mizanIrr || 0);
  if (m <= 0) return null;
  const dv = getMizanDivisor();
  const gm750 = Math.round(m / dv);
  const out = { g: m, gm: gm750, cp: gm750 };
  const cw = (LEDGER_STATE && LEDGER_STATE.cw) ? LEDGER_STATE.cw : DEFAULT_COIN_WEIGHTS;
  Object.keys(DEFAULT_COIN_WEIGHTS).forEach(code => {
    const w = +(cw[code] || DEFAULT_COIN_WEIGHTS[code]) || 0;
    const purity = getFixedCoinPurity(code) || 900;
    if (w > 0) {
      out[code] = Math.round(gm750 * w * (purity / 750));
    }
  });
  return out;
}

function getRatesFreshnessStatus() {
  const rt = (LEDGER_STATE && LEDGER_STATE.rt) ? LEDGER_STATE.rt : {};
  const cnt = (LEDGER_STATE && Array.isArray(LEDGER_STATE.units))
    ? LEDGER_STATE.units.filter(u => u[0] !== 'irr' && +rt[u[0]] > 0).length
    : 0;
  const ts = (LEDGER_STATE && LEDGER_STATE.rtTs) ? +LEDGER_STATE.rtTs : 0;
  if (!cnt) return { state: 'empty', count: 0, label: 'نرخ ثبت نشده', hours: Infinity, ts: 0 };
  const hours = ts ? Math.max(0, (Date.now() - ts) / 36e5) : Infinity;
  if (!ts || hours > 24) {
    const age = ts ? (hours >= 48 ? `${toPersianDigits(Math.floor(hours / 24))} روز پیش` : 'قدیمی') : 'بدون تاریخ';
    return { state: 'stale', count: cnt, label: `نرخ (${age})`, hours, ts };
  }
  return { state: 'fresh', count: cnt, label: `${toPersianDigits(cnt)} نرخ روز`, hours, ts };
}

function openQuickRatesModal() {
  const rt = LEDGER_STATE.rt || {};
  const goldUnits = LEDGER_STATE.units.filter(u => ['g', 'cp', 'cb', 'cn'].includes(getUnitGroup(u[0])));
  const silverUnits = LEDGER_STATE.units.filter(u => getUnitGroup(u[0]) === 'sv');
  const fxUnits = LEDGER_STATE.units.filter(u => getUnitGroup(u[0]) === 'm');

  const mkGroup = (title, list) => list.length
    ? `<div class="lbl" style="margin-top:8px">${title}</div><div class="qr-grid">${list.map(u =>
        renderMoneyFieldHtml('qr_' + u[0], escapeHtml(u[1]) + (u[0] === 'g' ? ' (مظنه)' : ''), '')
      ).join('')}</div>`
    : '';

  const fresh = getRatesFreshnessStatus();
  const modal = document.createElement('div');
  modal.className = 'mo';
  const closeModal = () => {
    modal.remove();
    syncHostNavDepth();
  };
  modal._onBack = closeModal;
  modal.innerHTML = `<div class="md" style="max-width:560px">
    <div class="top" style="margin-bottom:4px">
      <b style="font-size:16px">بروزرسانی سریع نرخ لحظه‌ای</b>
      <small>${fresh.ts ? toPersianDigits(formatJalaliTimestamp(fresh.ts)) : 'هنوز نرخی ثبت نشده'}</small>
    </div>
    <div class="row" style="margin:6px 0 10px">
      <button type="button" class="sm pri" id="qr_calc_mz">محاسبه طلا و سکه از مظنه</button>
      <button type="button" class="sm" id="qr_sync_tr">از آخرین معاملات</button>
    </div>
    <div style="max-height:56dvh;overflow-y:auto;padding-inline-end:2px">
      ${mkGroup('طلا و سکه (ارزش ذاتی)', goldUnits)}
      ${mkGroup('نقره', silverUnits)}
      ${mkGroup('ارزها', fxUnits)}
    </div>
    <div class="row" style="margin-top:10px">
      <button type="button" class="pri" id="qr_save" style="flex:1">ذخیره و بستن</button>
      <button type="button" id="qr_close">انصراف</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
  syncHostNavDepth();

  LEDGER_STATE.units.filter(u => u[0] !== 'irr').forEach(u => {
    const inp = modal.querySelector('#qr_' + u[0]);
    if (inp && rt[u[0]] > 0) setMoneyInputRial(inp, rt[u[0]]);
  });

  modal.querySelector('#qr_calc_mz').onclick = () => {
    const mzEl = modal.querySelector('#qr_g');
    const mzVal = mzEl ? Math.round(+mzEl.dataset.r || 0) : 0;
    const derived = computeQuickRatesFromMazaneh(mzVal);
    if (!derived) return toast('ابتدا مظنه طلا را وارد کنید', 'err');
    let filled = 0;
    Object.keys(derived).forEach(k => {
      if (k === 'g') return;
      const el = modal.querySelector('#qr_' + k);
      if (el && derived[k] > 0) { setMoneyInputRial(el, derived[k]); filled++; }
    });
    toast(`✔ ${toPersianDigits(filled)} نرخ طلا و سکه از مظنه محاسبه شد`, 'ok');
  };

  modal.querySelector('#qr_sync_tr').onclick = () => {
    const n = syncRatesFromLatestTrades(true);
    if (!n) return toast('هنوز معامله قیمت‌گذاری‌شده‌ای پیدا نشد', 'err');
    LEDGER_STATE.units.filter(u => u[0] !== 'irr').forEach(u => {
      const inp = modal.querySelector('#qr_' + u[0]);
      if (inp && LEDGER_STATE.rt[u[0]] > 0) setMoneyInputRial(inp, LEDGER_STATE.rt[u[0]]);
    });
    toast(`✔ نرخ ${toPersianDigits(n)} کالا از آخرین معاملات پر شد`, 'ok');
  };

  modal.querySelector('#qr_save').onclick = () => {
    LEDGER_STATE.rt = LEDGER_STATE.rt || {};
    LEDGER_STATE.units.filter(u => u[0] !== 'irr').forEach(u => {
      const inp = modal.querySelector('#qr_' + u[0]);
      if (!inp) return;
      const v = Math.round(+inp.dataset.r || 0);
      if (v > 0) LEDGER_STATE.rt[u[0]] = v;
      else delete LEDGER_STATE.rt[u[0]];
    });
    LEDGER_STATE.rtTs = Date.now();
    saveLedger();
    syncWithHost('gl:sync');
    closeModal();
    renderApp();
    toast('✔ نرخ‌های لحظه‌ای ذخیره شدند', 'ok');
  };
  modal.querySelector('#qr_close').onclick = closeModal;
}

