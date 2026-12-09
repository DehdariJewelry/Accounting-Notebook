// ================= صندوق هوشمند، تفکیک کالاها، رهگیری آبشده و شمش، و پیشنهاد ترکیب =================
let SAFE_TAB = 'overview';
let SAFE_MELTED_SECTION = 'stock';
let SAFE_MELTED_HIST_FILTER = 'all';
let SAFE_COIN_SUB = 'all';
let SAFE_SILVER_SUB = 'all';
let SAFE_MISC_SUB = 'stock';
let SAFE_CASH_SUB = 'stock';
let SAFE_SEARCH_Q = '';
let SAFE_ONLY_IN_STOCK = true;
let SAFE_FINDER_TARGET = '';
let SAFE_FINDER_NO_OVER = false;
let SAFE_LAST_COMBOS = [];
let SAFE_UI_PIECES = [];

function normalizeSafeTabKey(tab) {
  if (tab === 'goods') return 'overview';
  const valid = ['overview', 'melted', 'coin', 'bullion', 'misc', 'silver', 'fx', 'cash'];
  return valid.includes(tab) ? tab : 'overview';
}

function setSafeTab(tab) {
  SAFE_TAB = normalizeSafeTabKey(tab);
  renderApp();
}

function setSafeMeltedSection(sec) {
  const valid = ['stock', 'finder', 'add', 'paid', 'history'];
  SAFE_MELTED_SECTION = valid.includes(sec) ? sec : 'stock';
  renderApp();
}

function setSafeMeltedHistFilter(flt) {
  SAFE_MELTED_HIST_FILTER = ['all', 'in', 'out'].includes(flt) ? flt : 'all';
  if (byId('sf_hist_box')) renderSafeMeltedHistoryPartial();
  else renderApp();
}

function setSafeCoinSub(sub) {
  SAFE_COIN_SUB = ['all', 'cb', 'cn', 'cp'].includes(sub) ? sub : 'all';
  renderApp();
}

function setSafeSilverSub(sub) {
  SAFE_SILVER_SUB = ['all', 'agb', 'ag', 'agm'].includes(sub) ? sub : 'all';
  renderApp();
}

function setSafeMiscSub(sub) {
  SAFE_MISC_SUB = ['stock', 'profit'].includes(sub) ? sub : 'stock';
  renderApp();
}

function setSafeCashSub(sub) {
  SAFE_CASH_SUB = ['stock', 'profit'].includes(sub) ? sub : 'stock';
  renderApp();
}

function computeSafeProfitLedgers() {
  const goldEntries = [];
  const moneyEntries = [];
  let goldGain = 0, goldLoss = 0;
  let moneyGain = 0, moneyLoss = 0;

  if (typeof computeComprehensivePnl === 'function') {
    const comp = computeComprehensivePnl();
    const ops = Array.isArray(comp.operations) ? comp.operations : [];
    ops.forEach(op => {
      const hasMoneyDelta = op.closedQ > 0 && isSignificantMoney(op.deltaPnlIrr);
      const hasGoldDelta = hasMoneyDelta && op.deltaGoldEq750 != null && Math.abs(op.deltaGoldEq750) >= 0.0005;
      const hasDuoGold = !!(op.isDuoVar && op.duoWeightEq750 && Math.abs(op.duoWeightEq750) >= 0.0005);

      if (hasDuoGold) {
        const gVal = Math.round(op.duoWeightEq750 * 1000) / 1000;
        if (gVal > 0) goldGain += gVal;
        else goldLoss += Math.abs(gVal);
        goldEntries.push({
          id: op.id,
          doc: op.doc,
          t: op.t,
          dateIso: op.dateIso,
          pid: op.pid,
          personName: op.personName,
          unitName: op.unitName,
          kindLabel: op.kindLabel,
          qtyFmt: op.qtyFmt,
          rateIrr: op.rateIrr,
          mazanehIrr: op.mazanehIrr,
          goldEq750: gVal,
          irrEq: op.deltaPnlIrr || 0,
          source: 'duo_direct',
          reasonLabel: 'سود وزنی مستقیم (دوطرفه متغیر)'
        });
      }
      if (hasGoldDelta) {
        const gVal = Math.round(op.deltaGoldEq750 * 1000) / 1000;
        if (gVal > 0) goldGain += gVal;
        else goldLoss += Math.abs(gVal);
        goldEntries.push({
          id: op.id,
          doc: op.doc,
          t: op.t,
          dateIso: op.dateIso,
          pid: op.pid,
          personName: op.personName,
          unitName: op.unitName,
          kindLabel: op.kindLabel,
          qtyFmt: op.qtyFmt,
          rateIrr: op.rateIrr,
          mazanehIrr: op.mazanehIrr,
          goldEq750: gVal,
          irrEq: op.deltaPnlIrr,
          source: 'realized',
          reasonLabel: op.reasonLabel
        });
      }
      if (hasMoneyDelta) {
        const mVal = Math.round(op.deltaPnlIrr);
        if (mVal > 0) moneyGain += mVal;
        else moneyLoss += Math.abs(mVal);
        moneyEntries.push({
          id: op.id,
          doc: op.doc,
          t: op.t,
          dateIso: op.dateIso,
          pid: op.pid,
          personName: op.personName,
          unitName: op.unitName,
          kindLabel: op.kindLabel,
          qtyFmt: op.qtyFmt,
          rateIrr: op.rateIrr,
          mazanehIrr: op.mazanehIrr,
          deltaIrr: mVal,
          goldEq750: op.deltaGoldEq750,
          reasonLabel: op.reasonLabel
        });
      }
    });
  }

  return {
    gold: {
      entries: goldEntries,
      count: goldEntries.length,
      gainEq750: Math.round(goldGain * 1000) / 1000,
      lossEq750: Math.round(goldLoss * 1000) / 1000,
      netEq750: Math.round((goldGain - goldLoss) * 1000) / 1000
    },
    money: {
      entries: moneyEntries,
      count: moneyEntries.length,
      gainIrr: Math.round(moneyGain),
      lossIrr: Math.round(moneyLoss),
      netIrr: Math.round(moneyGain - moneyLoss)
    }
  };
}

function normalizeLabName(lab) {
  return String(lab || '').replace(/[<>&"`']/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}

function normalizeEngStamp(st) {
  return toLatinDigits(String(st || '')).replace(/\s+/g, '').slice(0, 32);
}

function makeMeltedLotKey(st, lab) {
  const normSt = normalizeEngStamp(st);
  const normLab = typeof normalizeSearchText === 'function'
    ? normalizeSearchText(normalizeLabName(lab))
    : normalizeLabName(lab).toLowerCase();
  return normSt + '||' + normLab;
}

function calcMeltedEq750(w, k) {
  const wn = +w || 0;
  const kn = +k || 0;
  if (!(wn > 0) || !(kn > 0)) return 0;
  return Math.round(wn * kn / 750 * 1000) / 1000;
}

function calcSilverEq999(w, k) {
  const wn = +w || 0;
  const kn = +k || 999;
  if (!(wn > 0) || !(kn > 0)) return 0;
  return Math.round(wn * kn / 999 * 1000) / 1000;
}

function getKnownLabNames() {
  const seen = new Map();
  const add = raw => {
    const clean = normalizeLabName(raw);
    if (!clean) return;
    const key = typeof normalizeSearchText === 'function' ? normalizeSearchText(clean) : clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  };
  if (LEDGER_STATE && Array.isArray(LEDGER_STATE.people)) {
    LEDGER_STATE.people.forEach(p => {
      if (p && !p.arch && p.role === 'lab') add(p.biz || p.name);
    });
  }
  if (LEDGER_STATE && Array.isArray(LEDGER_STATE.tx)) {
    LEDGER_STATE.tx.forEach(t => {
      if (!t || t.void || !t.d) return;
      if (t.d.g && t.d.g.lab) add(t.d.g.lab);
      if (Array.isArray(t.d.gp)) t.d.gp.forEach(p => { if (p && p.lab) add(p.lab); });
    });
  }
  if (LEDGER_STATE && LEDGER_STATE.safe && Array.isArray(LEDGER_STATE.safe.melted)) {
    LEDGER_STATE.safe.melted.forEach(p => { if (p && p.lab) add(p.lab); });
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, 'fa'));
}

function buildLabDatalistHtml(id) {
  const labs = getKnownLabNames();
  return `<datalist id="${id || 'dl_labs'}">${labs.map(l => `<option value="${escapeHtml(l)}"></option>`).join('')}</datalist>`;
}

function getKnownGoldBarMakers() {
  const seen = new Map();
  const add = raw => {
    const clean = normalizeLabName(raw);
    if (!clean) return;
    const key = typeof normalizeSearchText === 'function' ? normalizeSearchText(clean) : clean.toLowerCase();
    if (!seen.has(key)) seen.set(key, clean);
  };
  if (typeof GOLD_BAR_MAKERS !== 'undefined' && Array.isArray(GOLD_BAR_MAKERS)) {
    GOLD_BAR_MAKERS.forEach(add);
  }
  if (LEDGER_STATE && LEDGER_STATE.safe && Array.isArray(LEDGER_STATE.safe.bullions)) {
    LEDGER_STATE.safe.bullions.forEach(b => { if (b && b.maker) add(b.maker); });
  }
  return Array.from(seen.values());
}

function buildGoldBarMakersDatalistHtml(id) {
  const makers = getKnownGoldBarMakers();
  return `<datalist id="${id || 'dl_gold_bar_makers'}">${makers.map(m => `<option value="${escapeHtml(m)}"></option>`).join('')}</datalist>`;
}

function getTxMeltedPieces(t, adjByTxId) {
  if (!t || !t.d) return [];
  if (Array.isArray(t.d.gp) && t.d.gp.length) {
    return t.d.gp
      .filter(p => p && +p.w > 0 && +p.k > 0)
      .map(p => ({
        w: Math.round(+p.w * 1000) / 1000,
        k: Math.round(+p.k * 100) / 100,
        st: normalizeEngStamp(p.st),
        lab: normalizeLabName(p.lab),
        eq: calcMeltedEq750(p.w, p.k)
      }))
      .filter(p => p.st && p.lab);
  }
  if (t.d.g && +t.d.g.w > 0 && +t.d.g.k > 0) {
    const adjList = adjByTxId && adjByTxId.get(t.id);
    const effG = (adjList && adjList.length) ? adjList[adjList.length - 1].d.g : t.d.g;
    if (t.d.g.pendAssay && !(adjList && adjList.length && effG && !effG.pendAssay)) return [];
    if (effG && effG.pendAssay) return [];
    const st = normalizeEngStamp(effG.st);
    const lab = normalizeLabName(effG.lab);
    if (!st || !lab) return [];
    return [{
      w: Math.round(+effG.w * 1000) / 1000,
      k: Math.round(+effG.k * 100) / 100,
      st,
      lab,
      eq: calcMeltedEq750(effG.w, effG.k)
    }];
  }
  return [];
}

function computeMeltedInventory() {
  const state = LEDGER_STATE || {};
  const txs = Array.isArray(state.tx) ? state.tx : [];
  const safeMelted = (state.safe && Array.isArray(state.safe.melted)) ? state.safe.melted : [];

  const adjByTxId = new Map();
  txs.forEach(t => {
    if (t && !t.void && t.d && t.d.adj && t.d.g) {
      let arr = adjByTxId.get(t.d.adj);
      if (!arr) { arr = []; adjByTxId.set(t.d.adj, arr); }
      arr.push(t);
    }
  });
  adjByTxId.forEach(arr => arr.sort((a, b) => a.t - b.t || a.id - b.id));

  const lotsMap = new Map();
  const getOrCreateLot = (st, lab) => {
    const cleanSt = normalizeEngStamp(st);
    const cleanLab = normalizeLabName(lab);
    const key = makeMeltedLotKey(cleanSt, cleanLab);
    let lot = lotsMap.get(key);
    if (!lot) {
      lot = {
        key,
        st: cleanSt,
        lab: cleanLab,
        karats: [],
        inCount: 0,
        inScaleW: 0,
        inEq750: 0,
        outCount: 0,
        outScaleW: 0,
        outEq750: 0,
        unmatchedOutW: 0,
        unmatchedOutEq: 0,
        pieces: [],
        history: [],
        lastTs: 0
      };
      lotsMap.set(key, lot);
    }
    if (!lot.lab && cleanLab) lot.lab = cleanLab;
    return lot;
  };

  let pieceSeq = 1;
  const paidEvents = [];
  const allHistory = [];

  const addInPiece = (p, meta) => {
    const lot = getOrCreateLot(p.st, p.lab);
    if (!lot.karats.includes(p.k)) lot.karats.push(p.k);
    lot.inCount += 1;
    lot.inScaleW = Math.round((lot.inScaleW + p.w) * 1000) / 1000;
    lot.inEq750 = Math.round((lot.inEq750 + p.eq) * 1000) / 1000;
    if (meta.ts > lot.lastTs) lot.lastTs = meta.ts;
    const pieceObj = {
      uid: 'mp_' + (pieceSeq++),
      lotKey: lot.key,
      st: lot.st,
      lab: lot.lab,
      k: p.k,
      w: p.w,
      eq: p.eq,
      src: meta.src,
      safeId: meta.safeId || '',
      txId: meta.txId || 0,
      doc: meta.doc || '',
      pid: meta.pid || 0,
      ts: meta.ts || 0,
      note: meta.note || ''
    };
    lot.pieces.push(pieceObj);
    const evRec = {
      type: meta.src === 'safe' ? 'safe' : 'recv',
      st: lot.st,
      lab: lot.lab,
      ts: meta.ts || 0,
      pid: meta.pid || 0,
      doc: meta.doc || '',
      txId: meta.txId || 0,
      safeId: meta.safeId || '',
      w: p.w,
      k: p.k,
      eq: p.eq,
      note: meta.note || ''
    };
    lot.history.push(evRec);
    allHistory.push(evRec);
  };

  const applyOutPiece = (p, meta) => {
    const lot = getOrCreateLot(p.st, p.lab);
    if (!lot.karats.includes(p.k)) lot.karats.push(p.k);
    lot.outCount += 1;
    lot.outScaleW = Math.round((lot.outScaleW + p.w) * 1000) / 1000;
    lot.outEq750 = Math.round((lot.outEq750 + p.eq) * 1000) / 1000;
    if (meta.ts > lot.lastTs) lot.lastTs = meta.ts;
    const evRec = {
      type: 'pay',
      st: lot.st,
      lab: lot.lab,
      ts: meta.ts || 0,
      pid: meta.pid || 0,
      doc: meta.doc || '',
      txId: meta.txId || 0,
      w: p.w,
      k: p.k,
      eq: p.eq,
      note: meta.note || ''
    };
    lot.history.push(evRec);
    paidEvents.push(evRec);
    allHistory.push(evRec);

    let exactIdx = lot.pieces.findIndex(x => Math.abs(x.w - p.w) < 0.005 && Math.abs(x.k - p.k) < 0.5);
    if (exactIdx < 0) exactIdx = lot.pieces.findIndex(x => Math.abs(x.w - p.w) < 0.005);
    if (exactIdx >= 0) {
      lot.pieces.splice(exactIdx, 1);
      return;
    }

    let bestLargerIdx = -1;
    let bestLargerW = Infinity;
    for (let i = 0; i < lot.pieces.length; i++) {
      if (lot.pieces[i].w > p.w + 0.001 && lot.pieces[i].w < bestLargerW) {
        bestLargerW = lot.pieces[i].w;
        bestLargerIdx = i;
      }
    }
    if (bestLargerIdx >= 0) {
      const target = lot.pieces[bestLargerIdx];
      target.w = Math.round((target.w - p.w) * 1000) / 1000;
      target.eq = calcMeltedEq750(target.w, target.k);
      if (target.w <= 0.001) lot.pieces.splice(bestLargerIdx, 1);
      return;
    }

    let remW = p.w;
    while (remW > 0.001 && lot.pieces.length) {
      const head = lot.pieces[0];
      if (head.w <= remW + 0.001) {
        remW = Math.round((remW - head.w) * 1000) / 1000;
        lot.pieces.shift();
      } else {
        head.w = Math.round((head.w - remW) * 1000) / 1000;
        head.eq = calcMeltedEq750(head.w, head.k);
        remW = 0;
      }
    }
    if (remW > 0.001) {
      lot.unmatchedOutW = Math.round((lot.unmatchedOutW + remW) * 1000) / 1000;
      lot.unmatchedOutEq = Math.round((lot.unmatchedOutEq + calcMeltedEq750(remW, p.k)) * 1000) / 1000;
    }
  };

  const events = [];
  safeMelted.forEach(p => {
    if (!p || !(p.w > 0) || !(p.k > 0)) return;
    const st = normalizeEngStamp(p.st);
    const lab = normalizeLabName(p.lab);
    if (!st || !lab) return;
    events.push({
      ts: p.ts || 0,
      order: 0,
      id: 0,
      src: 'safe',
      piece: {
        w: Math.round(+p.w * 1000) / 1000,
        k: Math.round(+p.k * 100) / 100,
        st,
        lab,
        eq: calcMeltedEq750(p.w, p.k)
      },
      meta: { src: 'safe', safeId: p.id, ts: p.ts || 0, note: p.note || '' }
    });
  });

  txs
    .filter(t => t && !t.void && t.u === 'g' && !(t.d && t.d.adj) && (t.k === 'recv' || t.k === 'pay'))
    .forEach(t => {
      const pieces = getTxMeltedPieces(t, adjByTxId);
      if (!pieces.length) return;
      events.push({
        ts: t.t || 0,
        order: 1,
        id: t.id || 0,
        src: 'tx',
        t,
        pieces
      });
    });

  events.sort((a, b) => (a.ts - b.ts) || (a.order - b.order) || ((a.id || 0) - (b.id || 0)));

  events.forEach(ev => {
    if (ev.src === 'safe') {
      addInPiece(ev.piece, ev.meta);
      return;
    }
    const t = ev.t;
    const isRecv = t.k === 'recv' || t.v < 0;
    const meta = {
      src: 'tx',
      txId: t.id,
      doc: typeof formatTxDocNumber === 'function' ? formatTxDocNumber(t) : (t.doc || ''),
      pid: t.p,
      ts: t.t,
      note: t.n || ''
    };
    ev.pieces.forEach(p => {
      if (isRecv) addInPiece(p, meta);
      else applyOutPiece(p, meta);
    });
  });

  const lots = [];
  const settledLots = [];
  const availablePieces = [];
  let totalScaleW = 0;
  let totalEq750 = 0;
  let activeLotCount = 0;

  lotsMap.forEach(lot => {
    const availScale = Math.round(lot.pieces.reduce((s, p) => s + p.w, 0) * 1000) / 1000;
    const availEq = Math.round(lot.pieces.reduce((s, p) => s + p.eq, 0) * 1000) / 1000;
    lot.remCount = lot.pieces.length;
    if (lot.remCount > 0) {
      lot.remScaleW = availScale;
      lot.remEq750 = availEq;
    } else if (lot.unmatchedOutW > 0) {
      lot.remScaleW = Math.round(-lot.unmatchedOutW * 1000) / 1000;
      lot.remEq750 = Math.round(-lot.unmatchedOutEq * 1000) / 1000;
    } else {
      lot.remScaleW = 0;
      lot.remEq750 = 0;
    }
    lot.history.sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.txId || 0) - (a.txId || 0));
    if (lot.remCount > 0) {
      activeLotCount += 1;
      totalScaleW = Math.round((totalScaleW + availScale) * 1000) / 1000;
      totalEq750 = Math.round((totalEq750 + availEq) * 1000) / 1000;
      lot.pieces.forEach(p => availablePieces.push(p));
    } else if (lot.outCount > 0) {
      settledLots.push(lot);
    }
    lots.push(lot);
  });

  lots.sort((a, b) => {
    const aHas = a.remCount > 0 ? 1 : 0;
    const bHas = b.remCount > 0 ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas;
    if (Math.abs(b.remEq750 - a.remEq750) > 1e-6) return b.remEq750 - a.remEq750;
    return (b.lastTs || 0) - (a.lastTs || 0);
  });

  settledLots.sort((a, b) => (b.lastTs || 0) - (a.lastTs || 0));
  paidEvents.sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.txId || 0) - (a.txId || 0));
  allHistory.sort((a, b) => (b.ts || 0) - (a.ts || 0) || (b.txId || 0) - (a.txId || 0));

  const paidScaleW = Math.round(paidEvents.reduce((s, e) => s + e.w, 0) * 1000) / 1000;
  const paidEq750 = Math.round(paidEvents.reduce((s, e) => s + e.eq, 0) * 1000) / 1000;

  return {
    lots,
    settledLots,
    availablePieces,
    paidEvents,
    allHistory,
    totals: {
      lotCount: lots.length,
      activeLotCount,
      settledLotCount: settledLots.length,
      pieceCount: availablePieces.length,
      totalScaleW,
      totalEq750,
      paidCount: paidEvents.length,
      paidScaleW,
      paidEq750,
      historyCount: allHistory.length
    }
  };
}

// ================= الگوریتم هوشمند یافتن نزدیک‌ترین ترکیب قطعات آبشده =================
function findBestMeltedCombinations(pieces, target750, opts) {
  opts = opts || {};
  const maxResults = Math.max(1, Math.min(10, +opts.maxResults || 5));
  const noOver = !!opts.noOver;
  const targetMg = Math.round((+target750 || 0) * 1000);
  if (!(targetMg > 0) || !Array.isArray(pieces) || !pieces.length) return [];

  const items = pieces
    .filter(p => p && !p.pendAssay && normalizeEngStamp(p.st) && normalizeLabName(p.lab))
    .map((p, idx) => ({
      origIdx: idx,
      piece: p,
      eqMg: Math.round(calcMeltedEq750(p.w, p.k) * 1000),
      wMg: Math.round((+p.w || 0) * 1000)
    }))
    .filter(x => x.eqMg > 0)
    .sort((a, b) => b.eqMg - a.eqMg);

  if (!items.length) return [];

  const top = [];
  const seenSig = new Set();

  const tryPushCombo = (chosenIndices, sumEqMg) => {
    if (!chosenIndices.length) return;
    if (noOver && sumEqMg > targetMg) return;
    const diffMg = sumEqMg - targetMg;
    const absDiffMg = Math.abs(diffMg);
    if (top.length >= maxResults) {
      const worst = top[top.length - 1];
      if (absDiffMg > worst.absDiffMg || (absDiffMg === worst.absDiffMg && chosenIndices.length >= worst.count)) {
        return;
      }
    }
    const sig = chosenIndices.map(i => {
      const p = items[i].piece;
      return `${p.st}|${p.lab}|${p.k}|${items[i].wMg}`;
    }).sort().join(';');
    if (seenSig.has(sig)) return;
    seenSig.add(sig);

    const chosenPieces = chosenIndices.map(i => items[i].piece);
    const sumWMg = chosenIndices.reduce((s, i) => s + items[i].wMg, 0);
    top.push({
      pieces: chosenPieces,
      count: chosenPieces.length,
      totalScaleW: sumWMg / 1000,
      totalEq750: sumEqMg / 1000,
      diff750: diffMg / 1000,
      absDiff750: absDiffMg / 1000,
      absDiffMg
    });
    top.sort((a, b) => a.absDiffMg - b.absDiffMg || a.count - b.count || Math.abs(a.diff750) - Math.abs(b.diff750));
    if (top.length > maxResults) top.pop();
  };

  const n = items.length;
  if (n <= 22) {
    const suffix = new Array(n + 1).fill(0);
    for (let i = n - 1; i >= 0; i--) suffix[i] = suffix[i + 1] + items[i].eqMg;
    const chosen = [];
    let steps = 0;
    const MAX_STEPS = 450000;

    const dfs = (idx, curSum) => {
      if (++steps > MAX_STEPS) return;
      if (chosen.length > 0) tryPushCombo(chosen, curSum);
      if (idx >= n) return;
      const worstDiff = top.length >= maxResults ? top[top.length - 1].absDiffMg : Infinity;
      if (curSum >= targetMg) {
        if (noOver || (curSum - targetMg) > worstDiff) return;
        return;
      }
      if (curSum + suffix[idx] < targetMg - worstDiff) return;

      const nextSum = curSum + items[idx].eqMg;
      if (!noOver || nextSum <= targetMg) {
        chosen.push(idx);
        dfs(idx + 1, nextSum);
        chosen.pop();
      }
      dfs(idx + 1, curSum);
    };
    dfs(0, 0);
  } else {
    let states = [{ sum: 0, idxs: [] }];
    const BEAM = 350;
    for (let i = 0; i < n; i++) {
      const next = states.slice();
      const eqMg = items[i].eqMg;
      for (let s = 0; s < states.length; s++) {
        const st = states[s];
        const ns = st.sum + eqMg;
        if (noOver && ns > targetMg) continue;
        if (ns > targetMg * 1.6 && top.length >= maxResults) continue;
        const ni = st.idxs.concat(i);
        tryPushCombo(ni, ns);
        next.push({ sum: ns, idxs: ni });
      }
      next.sort((a, b) => Math.abs(a.sum - targetMg) - Math.abs(b.sum - targetMg));
      const dedup = [];
      const seenSum = new Set();
      for (let k = 0; k < next.length && dedup.length < BEAM; k++) {
        const bucket = Math.round(next[k].sum / 5);
        if (seenSum.has(bucket)) continue;
        seenSum.add(bucket);
        dedup.push(next[k]);
      }
      states = dedup;
    }
  }

  return top.map(({ absDiffMg, ...rest }) => rest);
}

// ================= مدیریت وضعیت صندوق هوشمند و عملیات کالاها =================
function ensureSafeState() {
  if (!LEDGER_STATE.safe || typeof LEDGER_STATE.safe !== 'object') {
    LEDGER_STATE.safe = { goods: [], melted: [], bullions: [] };
  }
  if (!Array.isArray(LEDGER_STATE.safe.goods)) LEDGER_STATE.safe.goods = [];
  if (!Array.isArray(LEDGER_STATE.safe.melted)) LEDGER_STATE.safe.melted = [];
  if (!Array.isArray(LEDGER_STATE.safe.bullions)) LEDGER_STATE.safe.bullions = [];
  return LEDGER_STATE.safe;
}

const SAFE_GOOD_CATEGORIES = [
  { key: 'coins', title: 'سکه‌ها (بانکی، غیربانکی و پارسیان)' },
  { key: 'sv', title: 'نقره (شمش، ساچمه و متفرقه)' },
  { key: 'm', title: 'ارز (دلار، یورو، درهم و سفارشی)' },
  { key: 'cash', title: 'پول نقد (ریال/تومان)' },
  { key: 'gm', title: 'طلای متفرقه' }
];

function getSafeGoodCategoryKey(u) {
  if (u === 'irr') return 'cash';
  if (u === 'gm') return 'gm';
  const g = getUnitGroup(u);
  if (g === 'cb' || g === 'cn' || g === 'cp') return 'coins';
  if (g === 'sv') return 'sv';
  return 'm';
}

function getSafeItemEq750(it) {
  if (!it) return 0;
  if (it.u === 'gm') {
    const k = (+it.k >= 100 && +it.k <= 1000) ? +it.k : 750;
    return calcMeltedEq750(it.qty, k);
  }
  if (it.u === 'cp') {
    const k = (+it.k >= 100 && +it.k <= 1000) ? +it.k : 750;
    return calcMeltedEq750(it.qty, k);
  }
  if (isCoinUnit(it.u)) {
    const cw = LEDGER_STATE.cw[it.u] || 0;
    const k = getFixedCoinPurity(it.u) || 900;
    return Math.round((it.qty * cw * k / 750) * 1000) / 1000;
  }
  return 0;
}

function getSafeSilverItemEq999(it) {
  if (!it) return 0;
  if (it.u === 'agm') {
    const k = (+it.k >= 100 && +it.k <= 1000) ? +it.k : 925;
    return calcSilverEq999(it.qty, k);
  }
  if (it.u === 'ag' || it.u === 'agb') {
    const k = (+it.k >= 100 && +it.k <= 1000) ? +it.k : 999;
    return calcSilverEq999(it.qty, k);
  }
  return 0;
}

function computeSafeInventorySummary() {
  const safe = ensureSafeState();
  const inv = computeMeltedInventory();
  const rt = (LEDGER_STATE && LEDGER_STATE.rt) || {};
  const mDiv = typeof getMizanDivisor === 'function' ? getMizanDivisor() : 4.3318;
  const goldPerGramIrr = rt.g > 0 ? (rt.g / mDiv) : 0;

  const cbItems = [], cnItems = [], cpItems = [];
  const agbItems = [], agItems = [], agmItems = [];
  const gmItems = [], fxItems = [], cashItems = [];

  safe.goods.forEach(it => {
    if (!it || !it.u || !(it.qty > 0)) return;
    if (it.u === 'irr') {
      cashItems.push(it);
      return;
    }
    if (it.u === 'gm') {
      gmItems.push(it);
      return;
    }
    const g = getUnitGroup(it.u);
    if (g === 'cb') cbItems.push(it);
    else if (g === 'cn') cnItems.push(it);
    else if (g === 'cp') cpItems.push(it);
    else if (it.u === 'agb') agbItems.push(it);
    else if (it.u === 'ag') agItems.push(it);
    else if (it.u === 'agm') agmItems.push(it);
    else fxItems.push(it);
  });

  const sumCoinGroup = list => {
    let count = 0, weight = 0, eq750 = 0;
    list.forEach(it => {
      if (it.u === 'cp') {
        count += it.c > 0 ? it.c : 0;
        weight += it.qty;
        eq750 += getSafeItemEq750(it);
      } else {
        count += it.qty;
        weight += it.qty * (LEDGER_STATE.cw[it.u] || 0);
        eq750 += getSafeItemEq750(it);
      }
    });
    return {
      count: Math.round(count),
      weight: Math.round(weight * 1000) / 1000,
      eq750: Math.round(eq750 * 1000) / 1000
    };
  };

  const cbStat = sumCoinGroup(cbItems);
  const cnStat = sumCoinGroup(cnItems);
  const cpStat = sumCoinGroup(cpItems);
  const coinTotalCount = cbStat.count + cnStat.count + cpStat.count;
  const coinTotalWeight = Math.round((cbStat.weight + cnStat.weight + cpStat.weight) * 1000) / 1000;
  const coinTotalEq750 = Math.round((cbStat.eq750 + cnStat.eq750 + cpStat.eq750) * 1000) / 1000;

  const bullions = safe.bullions.slice().sort((a, b) => (b.mt || b.ts || 0) - (a.mt || a.ts || 0));
  let bullCount = 0, bullScaleW = 0, bullEq750 = 0;
  bullions.forEach(b => {
    const cnt = Math.max(1, Math.round(+b.c || 1));
    const totW = cnt * b.w;
    bullCount += cnt;
    bullScaleW += totW;
    bullEq750 += calcMeltedEq750(totW, b.k);
  });
  bullScaleW = Math.round(bullScaleW * 1000) / 1000;
  bullEq750 = Math.round(bullEq750 * 1000) / 1000;

  let miscScaleW = 0, miscEq750 = 0;
  gmItems.forEach(it => {
    miscScaleW += it.qty;
    miscEq750 += getSafeItemEq750(it);
  });
  miscScaleW = Math.round(miscScaleW * 1000) / 1000;
  miscEq750 = Math.round(miscEq750 * 1000) / 1000;

  const sumSilverGroup = list => {
    let w = 0, eq999 = 0, count = 0;
    list.forEach(it => {
      w += it.qty;
      eq999 += getSafeSilverItemEq999(it);
      if (it.c > 0) count += it.c;
    });
    return {
      count,
      w: Math.round(w * 1000) / 1000,
      eq999: Math.round(eq999 * 1000) / 1000
    };
  };
  const agbStat = sumSilverGroup(agbItems);
  const agStat = sumSilverGroup(agItems);
  const agmStat = sumSilverGroup(agmItems);
  const silverTotalScaleW = Math.round((agbStat.w + agStat.w + agmStat.w) * 1000) / 1000;
  const silverTotalEq999 = Math.round((agbStat.eq999 + agStat.eq999 + agmStat.eq999) * 1000) / 1000;

  const fxByUnitMap = new Map();
  fxItems.forEach(it => {
    fxByUnitMap.set(it.u, Math.round(((fxByUnitMap.get(it.u) || 0) + it.qty) * 1000) / 1000);
  });
  const fxByUnit = Array.from(fxByUnitMap.entries()).map(([u, total]) => ({
    u,
    name: getUnitMeta(u)[1],
    total
  }));

  const totalCashRial = Math.round(cashItems.reduce((s, it) => s + it.qty, 0));

  const totalGoldScaleW = Math.round((inv.totals.totalScaleW + coinTotalWeight + bullScaleW + miscScaleW) * 1000) / 1000;
  const totalGoldEq750 = Math.round((inv.totals.totalEq750 + coinTotalEq750 + bullEq750 + miscEq750) * 1000) / 1000;

  // ارزش‌گذاری تقریبی کل صندوق هوشمند بر اساس نرخ روز ثبت‌شده
  let estimatedValIrr = totalCashRial;
  let unpricedCount = 0;
  let pricedAny = totalCashRial > 0;

  if (inv.totals.totalEq750 > 0) {
    if (goldPerGramIrr > 0) { estimatedValIrr += inv.totals.totalEq750 * goldPerGramIrr; pricedAny = true; }
    else unpricedCount++;
  }
  if (bullEq750 > 0) {
    if (goldPerGramIrr > 0) { estimatedValIrr += bullEq750 * goldPerGramIrr; pricedAny = true; }
    else unpricedCount++;
  }
  gmItems.forEach(it => {
    const eq750 = getSafeItemEq750(it);
    if (rt.gm > 0) { estimatedValIrr += eq750 * rt.gm; pricedAny = true; }
    else if (goldPerGramIrr > 0) { estimatedValIrr += eq750 * goldPerGramIrr; pricedAny = true; }
    else unpricedCount++;
  });
  cbItems.concat(cnItems, cpItems).forEach(it => {
    if (rt[it.u] > 0) { estimatedValIrr += it.qty * rt[it.u]; pricedAny = true; }
    else if (it.u === 'cp' && goldPerGramIrr > 0) { estimatedValIrr += getSafeItemEq750(it) * goldPerGramIrr; pricedAny = true; }
    else unpricedCount++;
  });
  agbItems.concat(agItems, agmItems).forEach(it => {
    if (it.u === 'ag' && rt.ag > 0) { estimatedValIrr += getSafeSilverItemEq999(it) * rt.ag; pricedAny = true; }
    else if (rt[it.u] > 0) { estimatedValIrr += it.qty * rt[it.u]; pricedAny = true; }
    else if (rt.ag > 0) { estimatedValIrr += getSafeSilverItemEq999(it) * rt.ag; pricedAny = true; }
    else unpricedCount++;
  });
  fxByUnit.forEach(fx => {
    if (rt[fx.u] > 0) { estimatedValIrr += fx.total * rt[fx.u]; pricedAny = true; }
    else unpricedCount++;
  });

  return {
    inv,
    melted: inv.totals,
    coins: {
      cbItems, cnItems, cpItems,
      cbCount: cbStat.count, cbWeight: cbStat.weight, cbEq750: cbStat.eq750,
      cnCount: cnStat.count, cnWeight: cnStat.weight, cnEq750: cnStat.eq750,
      cpCount: cpStat.count, cpWeight: cpStat.weight, cpEq750: cpStat.eq750,
      totalCount: coinTotalCount, totalWeight: coinTotalWeight, totalEq750: coinTotalEq750,
      rowCount: cbItems.length + cnItems.length + cpItems.length
    },
    bullions: {
      items: bullions,
      count: bullCount,
      rowCount: bullions.length,
      totalScaleW: bullScaleW,
      totalEq750: bullEq750
    },
    misc: {
      items: gmItems,
      count: gmItems.length,
      totalScaleW: miscScaleW,
      totalEq750: miscEq750
    },
    silver: {
      agbItems, agItems, agmItems,
      agbCount: agbStat.count, agbW: agbStat.w, agbEq999: agbStat.eq999,
      agW: agStat.w, agEq999: agStat.eq999,
      agmW: agmStat.w, agmEq999: agmStat.eq999,
      totalScaleW: silverTotalScaleW,
      totalEq999: silverTotalEq999,
      rowCount: agbItems.length + agItems.length + agmItems.length
    },
    fx: {
      items: fxItems,
      byUnit: fxByUnit,
      count: fxItems.length
    },
    cash: {
      items: cashItems,
      count: cashItems.length,
      totalRial: totalCashRial
    },
    totals: {
      totalGoldScaleW,
      totalGoldEq750,
      totalSilverScaleW: silverTotalScaleW,
      totalSilverEq999: silverTotalEq999,
      totalCashRial,
      estimatedValIrr: Math.round(estimatedValIrr),
      pricedAny,
      unpricedCount
    }
  };
}

// ================= ثبت، ویرایش و حذف آبشده در صندوق هوشمند =================
function addSafeMeltedPiece() {
  const w = parseNumber(byId('sm_w') ? byId('sm_w').value : '');
  const k = parseNumber(byId('sm_k') ? byId('sm_k').value : '');
  const st = normalizeEngStamp(byId('sm_st') ? byId('sm_st').value : '');
  const lab = normalizeLabName(byId('sm_lab') ? byId('sm_lab').value : '');
  const note = String(byId('sm_note') ? byId('sm_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);

  if (!(w > 0)) return showAlert('وزن ترازو (گرم) را معتبر وارد کنید.');
  if (!st || !/^\d+$/.test(st)) return showAlert('شماره انگ را فقط با عدد وارد کنید.');
  if (!(k >= 100 && k <= 1000)) return showAlert('عیار را عددی بین ۱۰۰ تا ۱۰۰۰ وارد کنید (مثلاً ۷۵۸ یا ۷۴۰).');
  if (!lab) return showAlert('نام آزمایشگاه الزامی است.');

  const eq = calcMeltedEq750(w, k);
  const safe = ensureSafeState();
  const now = Date.now();
  safe.melted.push({
    id: 'sm_' + generateUid(),
    st,
    lab,
    k: Math.round(k * 100) / 100,
    w: Math.round(w * 1000) / 1000,
    eq,
    note,
    ts: now,
    mt: now
  });
  appendAuditLog(`افزودن آبشده به صندوق هوشمند · انگ ${st} (${lab}) · ترازو ${formatNum(w)} گرم · عیار ${formatNum(k)} · معادل ۷۵۰: ${formatNum(eq)} گرم`);
  saveLedger();
  if (typeof toast === 'function') toast('قطعه آبشده به صندوق هوشمند اضافه شد.');
  SAFE_MELTED_SECTION = 'stock';
  renderApp();
}

async function editSafeMeltedPiece(id) {
  const safe = ensureSafeState();
  const item = safe.melted.find(x => x.id === id);
  if (!item) return;

  const wRes = await showPrompt('وزن ترازو (گرم) *:', String(item.w));
  if (wRes === null) return;
  const w = parseNumber(wRes);
  if (!(w > 0)) return showAlert('وزن ترازو (گرم) را معتبر وارد کنید.');

  const kRes = await showPrompt('عیار (۱۰۰ تا ۱۰۰۰) *:', String(item.k));
  if (kRes === null) return;
  const k = parseNumber(kRes);
  if (!(k >= 100 && k <= 1000)) return showAlert('عیار را عددی بین ۱۰۰ تا ۱۰۰۰ وارد کنید (مثلاً ۷۵۸ یا ۷۴۰).');

  const stRes = await showPrompt('شماره انگ (فقط عدد) *:', String(item.st || ''));
  if (stRes === null) return;
  const st = normalizeEngStamp(stRes);
  if (!st || !/^\d+$/.test(st)) return showAlert('شماره انگ را فقط با عدد وارد کنید.');

  const labRes = await showPrompt('نام آزمایشگاه *:', String(item.lab || ''));
  if (labRes === null) return;
  const lab = normalizeLabName(labRes);
  if (!lab) return showAlert('نام آزمایشگاه الزامی است.');

  const noteRes = await showPrompt('توضیح (اختیاری):', String(item.note || ''));
  if (noteRes === null) return;
  const note = String(noteRes).replace(/[<>&"`']/g, '').trim().slice(0, 80);

  const freshSafe = ensureSafeState();
  const freshItem = freshSafe.melted.find(x => x.id === id);
  if (!freshItem) return;
  freshItem.w = Math.round(w * 1000) / 1000;
  freshItem.k = Math.round(k * 100) / 100;
  freshItem.st = st;
  freshItem.lab = lab;
  freshItem.eq = calcMeltedEq750(freshItem.w, freshItem.k);
  freshItem.note = note;
  freshItem.mt = Date.now();

  appendAuditLog(`ویرایش آبشده در صندوق هوشمند · انگ ${st} (${lab}) · ترازو ${formatNum(freshItem.w)} گرم · عیار ${formatNum(freshItem.k)} · معادل ۷۵۰: ${formatNum(freshItem.eq)} گرم`);
  saveLedger();
  if (typeof toast === 'function') toast('مشخصات قطعه آبشده در صندوق هوشمند ویرایش شد.');
  renderApp();
}

async function deleteSafeMeltedPiece(safeId) {
  const safe = ensureSafeState();
  const idx = safe.melted.findIndex(x => x.id === safeId);
  if (idx < 0) return;
  const p = safe.melted[idx];
  if (!await showConfirm(`حذف قطعه آبشده دستی از صندوق هوشمند؟\nانگ ${p.st} (${p.lab}) · وزن ترازو ${formatNum(p.w)} گرم · عیار ${formatNum(p.k)}`)) return;
  safe.melted.splice(idx, 1);
  appendAuditLog(`حذف آبشده از صندوق هوشمند · انگ ${p.st} (${p.lab}) · ${formatNum(p.w)} گرم`);
  saveLedger();
  renderApp();
}

// ================= ثبت، ویرایش و حذف شمش طلا در صندوق هوشمند =================
function setSafeBullionWeightPreset(w) {
  const el = byId('sb_w');
  if (!el) return;
  el.value = String(w);
  formatNumericInput(el);
  updateSafeBullionPreview();
  queryAll('.safe-sb-preset').forEach(btn => {
    btn.classList.toggle('on', Math.abs(parseNumber(btn.dataset.w) - w) < 1e-6);
  });
}

function updateSafeBullionPreview() {
  const el = byId('sb_eq_prev');
  if (!el) return;
  const w = parseNumber(byId('sb_w') ? byId('sb_w').value : '');
  const cRaw = parseNumber(byId('sb_c') ? byId('sb_c').value : '1');
  const c = cRaw > 0 ? Math.round(cRaw) : 1;
  const k = parseNumber(byId('sb_k') ? byId('sb_k').value : '');
  if (!(w > 0)) {
    el.textContent = '';
    return;
  }
  const totW = Math.round(c * w * 1000) / 1000;
  const eq = k > 0 ? calcMeltedEq750(totW, k) : 0;
  const dp = getDisplayDecimals();
  el.textContent = eq > 0
    ? `وزن کل شمش‌ها: ${formatNum(totW)} گرم (${toPersianDigits(c)} × ${formatNum(w)} گرم) · معادل ۷۵۰: ${eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم`
    : `وزن کل ترازو: ${formatNum(totW)} گرم (${toPersianDigits(c)} × ${formatNum(w)} گرم)`;
}

function addSafeBullionItem() {
  const w = parseNumber(byId('sb_w') ? byId('sb_w').value : '');
  const cRaw = parseNumber(byId('sb_c') ? byId('sb_c').value : '1');
  const k = parseNumber(byId('sb_k') ? byId('sb_k').value : '');
  const maker = normalizeLabName(byId('sb_maker') ? byId('sb_maker').value : '');
  const note = String(byId('sb_note') ? byId('sb_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);

  if (!(w > 0)) return showAlert('وزن هر شمش (گرم) را معتبر وارد کنید.');
  if (!(cRaw >= 1) || Math.abs(cRaw - Math.round(cRaw)) > 1e-9) return showAlert('تعداد شمش باید عدد صحیح بزرگتر از صفر باشد.');
  if (!(k >= 100 && k <= 1000)) return showAlert('عیار شمش را عددی بین ۱۰۰ تا ۱۰۰۰ وارد کنید (مثلاً ۹۹۵، ۹۹۹ یا ۹۹۹٫۹).');
  if (!maker) return showAlert('نام شرکت سازنده شمش الزامی است.');

  const c = Math.round(cRaw);
  const bw = Math.round(w * 1000) / 1000;
  const bk = Math.round(k * 100) / 100;
  const totW = Math.round(c * bw * 1000) / 1000;
  const eq = calcMeltedEq750(totW, bk);
  const safe = ensureSafeState();
  const now = Date.now();

  const existing = safe.bullions.find(b => Math.abs(b.w - bw) < 1e-6 && Math.abs(b.k - bk) < 1e-6 && normalizeSearchText(b.maker || '') === normalizeSearchText(maker) && (b.note || '') === note);
  if (existing) {
    existing.c = Math.round((existing.c || 1) + c);
    existing.eq = calcMeltedEq750(existing.c * existing.w, existing.k);
    existing.mt = now;
  } else {
    safe.bullions.push({
      id: 'sb_' + generateUid(),
      w: bw,
      c,
      k: bk,
      eq,
      maker,
      note,
      ts: now,
      mt: now
    });
  }
  appendAuditLog(`افزودن شمش به صندوق هوشمند · ${maker} · ${toPersianDigits(c)} × ${formatNum(bw)} گرم · عیار ${formatNum(bk)} · معادل ۷۵۰: ${formatNum(eq)} گرم`);
  saveLedger();
  if (typeof toast === 'function') toast('شمش در صندوق هوشمند ثبت شد.');
  renderApp();
}

async function editSafeBullionItem(id) {
  const safe = ensureSafeState();
  const item = safe.bullions.find(x => x.id === id);
  if (!item) return;

  const wRes = await showPrompt('وزن هر شمش (گرم) *:', String(item.w));
  if (wRes === null) return;
  const w = parseNumber(wRes);
  if (!(w > 0)) return showAlert('وزن هر شمش را معتبر وارد کنید.');

  const cRes = await showPrompt('تعداد شمش (عدد صحیح) *:', String(item.c || 1));
  if (cRes === null) return;
  const cRaw = parseNumber(cRes);
  if (!(cRaw >= 1) || Math.abs(cRaw - Math.round(cRaw)) > 1e-9) return showAlert('تعداد شمش باید عدد صحیح باشد.');

  const kRes = await showPrompt('عیار شمش (۱۰۰ تا ۱۰۰۰) *:', String(item.k));
  if (kRes === null) return;
  const k = parseNumber(kRes);
  if (!(k >= 100 && k <= 1000)) return showAlert('عیار را بین ۱۰۰ تا ۱۰۰۰ وارد کنید.');

  const makerRes = await showPrompt('شرکت سازنده شمش *:', String(item.maker || ''));
  if (makerRes === null) return;
  const maker = normalizeLabName(makerRes);
  if (!maker) return showAlert('نام شرکت سازنده الزامی است.');

  const noteRes = await showPrompt('توضیح / سریال (اختیاری):', String(item.note || ''));
  if (noteRes === null) return;
  const note = String(noteRes).replace(/[<>&"`']/g, '').trim().slice(0, 80);

  const freshSafe = ensureSafeState();
  const freshItem = freshSafe.bullions.find(x => x.id === id);
  if (!freshItem) return;
  freshItem.w = Math.round(w * 1000) / 1000;
  freshItem.c = Math.round(cRaw);
  freshItem.k = Math.round(k * 100) / 100;
  freshItem.maker = maker;
  freshItem.note = note;
  freshItem.eq = calcMeltedEq750(freshItem.c * freshItem.w, freshItem.k);
  freshItem.mt = Date.now();

  appendAuditLog(`ویرایش شمش در صندوق هوشمند · ${maker} · ${toPersianDigits(freshItem.c)} × ${formatNum(freshItem.w)} گرم · عیار ${formatNum(freshItem.k)}`);
  saveLedger();
  if (typeof toast === 'function') toast('مشخصات شمش ویرایش شد.');
  renderApp();
}

async function deleteSafeBullionItem(id) {
  const safe = ensureSafeState();
  const idx = safe.bullions.findIndex(x => x.id === id);
  if (idx < 0) return;
  const b = safe.bullions[idx];
  if (!await showConfirm(`حذف شمش «${b.maker || 'بدون سازنده'}» (${toPersianDigits(b.c || 1)} × ${formatNum(b.w)} گرم · عیار ${formatNum(b.k)}) از صندوق هوشمند؟`)) return;
  safe.bullions.splice(idx, 1);
  appendAuditLog(`حذف شمش از صندوق هوشمند · ${b.maker} · ${toPersianDigits(b.c || 1)} × ${formatNum(b.w)} گرم`);
  saveLedger();
  renderApp();
}

// ================= ثبت، ویرایش و حذف کالاهای عمومی صندوق هوشمند =================
function upsertSafeGoodEntry(opts) {
  const u = opts.u;
  const note = String(opts.note || '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  const maker = normalizeLabName(opts.maker || '');
  const k = (+opts.k >= 100 && +opts.k <= 1000) ? Math.round(+opts.k * 100) / 100 : 0;
  const c = (opts.c > 0 && Math.abs(opts.c - Math.round(opts.c)) < 1e-9) ? Math.round(opts.c) : 0;
  const uw = (c > 0 && opts.uw > 0) ? Math.round(+opts.uw * 1000) / 1000 : 0;
  const cleanQty = opts.qty;
  const safe = ensureSafeState();

  const sameMeta = x => {
    if (x.u !== u || (x.note || '') !== note) return false;
    if ((x.maker || '') !== maker) return false;
    if ((x.k || 0) !== k) return false;
    if (c > 0 || x.c > 0) {
      return Math.abs((x.uw || 0) - uw) < 1e-6 && (x.c || 0) > 0 && c > 0;
    }
    return true;
  };

  const existing = safe.goods.find(sameMeta);
  if (existing) {
    if (u === 'irr') {
      const nextSum = Math.round((+existing.qty || 0) + cleanQty);
      if (!Number.isSafeInteger(nextSum) || nextSum > MAX_SAFE_MONEY_RIAL) {
        return showAlert('مجموع مبلغ واردشده از سقف مجاز محاسبات ایمن بیشتر است.');
      }
      existing.qty = nextSum;
    } else if (isCoinUnit(u)) {
      existing.qty = Math.round((+existing.qty || 0) + cleanQty);
    } else {
      existing.qty = Math.round(((+existing.qty || 0) + cleanQty) * 1000) / 1000;
      if (c > 0 && existing.c > 0) existing.c = Math.round(existing.c + c);
    }
    existing.mt = Date.now();
  } else {
    const newItem = {
      id: 'sg_' + generateUid(),
      u,
      qty: cleanQty,
      note,
      mt: Date.now()
    };
    if (k > 0) newItem.k = k;
    if (maker) newItem.maker = maker;
    if (c > 0 && uw > 0) {
      newItem.c = c;
      newItem.uw = uw;
    }
    safe.goods.push(newItem);
  }
  const logAmt = u === 'irr'
    ? formatUnitAmount(cleanQty, 'irr')
    : `${formatNum(cleanQty)} ${getUnitMeta(u)[2] || ''}`.trim();
  appendAuditLog(`به‌روزرسانی موجودی صندوق هوشمند · ${u === 'irr' ? 'پول نقد (ریال/تومان)' : getUnitMeta(u)[1]}: ${logAmt}`);
  saveLedger();
  if (typeof toast === 'function') toast('موجودی کالا در صندوق هوشمند ذخیره شد.');
  renderApp();
  return true;
}

function addSafeGoodItem() {
  const u = byId('sg_u') ? byId('sg_u').value : '';
  const qEl = byId('sg_q');
  const note = String(byId('sg_note') ? byId('sg_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  if (!u || u === 'g') return showAlert('واحد کالا را انتخاب کنید.');
  let cleanQty = 0;

  if (u === 'irr') {
    if (qEl && qEl.dataset && qEl.dataset.overMax === '1') {
      return showAlert('مبلغ واردشده از سقف مجاز محاسبات ایمن بیشتر است.');
    }
    const rFromDataset = qEl && qEl.dataset ? Math.round(+qEl.dataset.r || 0) : 0;
    if (rFromDataset > 0) {
      cleanQty = typeof roundMoneyByCurrency === 'function' ? roundMoneyByCurrency(rFromDataset) : rFromDataset;
    } else {
      const rawNum = parseNumber(qEl ? qEl.value : '');
      const rawR = rawNum > 0 ? Math.round(rawNum * getCurrencyFactor()) : 0;
      cleanQty = typeof roundMoneyByCurrency === 'function' ? roundMoneyByCurrency(rawR) : rawR;
    }
    if (!Number.isSafeInteger(cleanQty) || cleanQty <= 0 || cleanQty > MAX_SAFE_MONEY_RIAL) {
      return showAlert('مبلغ نقد معتبر بیشتر از صفر و در محدوده مجاز وارد کنید.');
    }
  } else {
    const qty = parseNumber(qEl ? qEl.value : '');
    if (!(qty > 0)) return showAlert('مقدار یا تعداد معتبر بیشتر از صفر وارد کنید.');
    if (isCoinUnit(u) && Math.abs(qty - Math.round(qty)) > 1e-9) {
      return showAlert('تعداد سکه باید عدد صحیح باشد.');
    }
    cleanQty = isCoinUnit(u) ? Math.round(qty) : Math.round(qty * 1000) / 1000;
  }

  upsertSafeGoodEntry({ u, qty: cleanQty, note });
}

function onSafeCoinUnitChange() {
  const sel = byId('sc_u');
  const u = sel ? sel.value : 'cb1';
  const isCp = u === 'cp';
  const wrap = byId('sc_cp_extra');
  if (wrap) wrap.style.display = isCp ? '' : 'none';
  const qLbl = byId('sc_q_lbl');
  const qEl = byId('sc_q');
  if (qLbl) qLbl.textContent = isCp ? 'جمع وزن پارسیان (گرم) *' : 'تعداد سکه (عدد) *';
  if (qEl) {
    qEl.setAttribute('inputmode', isCp ? 'decimal' : 'numeric');
    qEl.placeholder = isCp ? 'مثلاً ۲/۵۰۰ گرم' : 'مثلاً ۵';
    qEl.value = '';
  }
  updateSafeCoinPreview();
}

function syncSafeParsianTotal() {
  const cRaw = parseNumber(byId('sc_cp_c') ? byId('sc_cp_c').value : '');
  const uw = parseNumber(byId('sc_cp_uw') ? byId('sc_cp_uw').value : '');
  const qEl = byId('sc_q');
  if (qEl && cRaw > 0 && uw > 0) {
    qEl.value = String(Math.round(cRaw * uw * 1000) / 1000);
    formatNumericInput(qEl);
  }
  updateSafeCoinPreview();
}

function updateSafeCoinPreview() {
  const prev = byId('sc_prev');
  if (!prev) return;
  const u = byId('sc_u') ? byId('sc_u').value : 'cb1';
  const q = parseNumber(byId('sc_q') ? byId('sc_q').value : '');
  if (!(q > 0)) {
    const fixedK = getFixedCoinPurity(u);
    prev.textContent = fixedK ? `عیار ثابت: ${toPersianDigits(fixedK)}` : '';
    return;
  }
  const dp = getDisplayDecimals();
  if (u === 'cp') {
    const eq = calcMeltedEq750(q, 750);
    prev.textContent = `عیار ثابت: ۷۵۰ · وزن طلای معادل ۷۵۰: ${eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم`;
  } else {
    const w = Math.round(q * (LEDGER_STATE.cw[u] || 0) * 1000) / 1000;
    const eq = calcMeltedEq750(w, 900);
    prev.textContent = `عیار ثابت: ۹۰۰ · وزن کل سکه‌ها: ${formatNum(w)} گرم · معادل ۷۵۰: ${eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم`;
  }
}

function addSafeCoinItem() {
  const u = byId('sc_u') ? byId('sc_u').value : '';
  const q = parseNumber(byId('sc_q') ? byId('sc_q').value : '');
  const note = String(byId('sc_note') ? byId('sc_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  if (!u || !['cb', 'cn', 'cp'].includes(getUnitGroup(u))) return showAlert('نوع سکه را انتخاب کنید.');
  if (!(q > 0)) return showAlert(u === 'cp' ? 'وزن پارسیان (گرم) را وارد کنید.' : 'تعداد سکه را معتبر وارد کنید.');
  if (u !== 'cp' && Math.abs(q - Math.round(q)) > 1e-9) return showAlert('تعداد سکه باید عدد صحیح باشد.');
  const cpC = u === 'cp' ? parseNumber(byId('sc_cp_c') ? byId('sc_cp_c').value : '') : 0;
  const cpUw = u === 'cp' ? parseNumber(byId('sc_cp_uw') ? byId('sc_cp_uw').value : '') : 0;
  const maker = u === 'cp' ? normalizeLabName(byId('sc_cp_maker') ? byId('sc_cp_maker').value : '') : '';
  if (cpC > 0 && Math.abs(cpC - Math.round(cpC)) > 1e-9) return showAlert('تعداد سکه پارسیان باید عدد صحیح باشد.');
  const cpMatch = u === 'cp' && cpC > 0 && cpUw > 0 && Math.abs(cpC * cpUw - q) < 0.005;
  upsertSafeGoodEntry({
    u,
    qty: u === 'cp' ? Math.round(q * 1000) / 1000 : Math.round(q),
    note,
    maker,
    c: cpMatch ? Math.round(cpC) : 0,
    uw: cpMatch ? Math.round(cpUw * 1000) / 1000 : 0
  });
}

function updateSafeMiscPreview() {
  const prev = byId('smisc_eq_prev');
  if (!prev) return;
  const w = parseNumber(byId('smisc_w') ? byId('smisc_w').value : '');
  const kRaw = parseNumber(byId('smisc_k') ? byId('smisc_k').value : '');
  if (!(w > 0)) { prev.textContent = ''; return; }
  const k = kRaw > 0 ? kRaw : 750;
  const eq = calcMeltedEq750(w, k);
  const dp = getDisplayDecimals();
  prev.textContent = `معادل ۷۵۰ (عیار ${toPersianDigits(k)}): ${eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم`;
}

function addSafeMiscGoldItem() {
  const w = parseNumber(byId('smisc_w') ? byId('smisc_w').value : '');
  const kRaw = parseNumber(byId('smisc_k') ? byId('smisc_k').value : '');
  const note = String(byId('smisc_note') ? byId('smisc_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  if (!(w > 0)) return showAlert('وزن طلای متفرقه (گرم) را معتبر وارد کنید.');
  if (kRaw && !(kRaw >= 100 && kRaw <= 1000)) return showAlert('عیار طلای متفرقه را بین ۱۰۰ تا ۱۰۰۰ وارد کنید (یا برای پیش‌فرض ۷۵۰ خالی بگذارید).');
  upsertSafeGoodEntry({
    u: 'gm',
    qty: Math.round(w * 1000) / 1000,
    k: kRaw > 0 ? kRaw : 0,
    note
  });
}

function onSafeSilverUnitChange() {
  const u = byId('ssv_u') ? byId('ssv_u').value : 'agb';
  const barBox = byId('ssv_bar_fields');
  const wBox = byId('ssv_weight_fields');
  if (barBox) barBox.style.display = u === 'agb' ? '' : 'none';
  if (wBox) wBox.style.display = u === 'agb' ? 'none' : '';
  const kEl = byId('ssv_k');
  if (kEl) kEl.placeholder = u === 'agm' ? 'پیش‌فرض ۹۲۵' : 'پیش‌فرض ۹۹۹';
  updateSafeSilverPreview();
}

function setSafeSilverBarPreset(w) {
  const el = byId('ssv_bw');
  if (!el) return;
  el.value = String(w);
  formatNumericInput(el);
  updateSafeSilverPreview();
  queryAll('.safe-ssv-preset').forEach(btn => {
    btn.classList.toggle('on', Math.abs(parseNumber(btn.dataset.w) - w) < 1e-6);
  });
}

function updateSafeSilverPreview() {
  const prev = byId('ssv_prev');
  if (!prev) return;
  const u = byId('ssv_u') ? byId('ssv_u').value : 'agb';
  const dp = getDisplayDecimals();
  if (u === 'agb') {
    const bw = parseNumber(byId('ssv_bw') ? byId('ssv_bw').value : '');
    const bcRaw = parseNumber(byId('ssv_bc') ? byId('ssv_bc').value : '1');
    const bc = bcRaw > 0 ? Math.round(bcRaw) : 1;
    if (!(bw > 0)) { prev.textContent = ''; return; }
    const totW = Math.round(bc * bw * 1000) / 1000;
    prev.textContent = `جمع وزن شمش نقره ۹۹۹: ${totW.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم (${toPersianDigits(bc)} × ${formatNum(bw)} گرم)`;
  } else {
    const w = parseNumber(byId('ssv_w') ? byId('ssv_w').value : '');
    const kRaw = parseNumber(byId('ssv_k') ? byId('ssv_k').value : '');
    const defK = u === 'agm' ? 925 : 999;
    const k = kRaw > 0 ? kRaw : defK;
    if (!(w > 0)) { prev.textContent = ''; return; }
    const eq = calcSilverEq999(w, k);
    prev.textContent = `معادل نقره ۹۹۹ (عیار ${toPersianDigits(k)}): ${eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم`;
  }
}

function addSafeSilverItem() {
  const u = byId('ssv_u') ? byId('ssv_u').value : '';
  const note = String(byId('ssv_note') ? byId('ssv_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  if (!['agb', 'ag', 'agm'].includes(u)) return showAlert('نوع نقره را انتخاب کنید.');
  if (u === 'agb') {
    const bw = parseNumber(byId('ssv_bw') ? byId('ssv_bw').value : '');
    const bcRaw = parseNumber(byId('ssv_bc') ? byId('ssv_bc').value : '1');
    const maker = normalizeLabName(byId('ssv_maker') ? byId('ssv_maker').value : '');
    if (!(bw > 0)) return showAlert('وزن هر شمش نقره (گرم) را وارد کنید.');
    if (!(bcRaw >= 1) || Math.abs(bcRaw - Math.round(bcRaw)) > 1e-9) return showAlert('تعداد شمش نقره باید عدد صحیح باشد.');
    const bc = Math.round(bcRaw);
    const uw = Math.round(bw * 1000) / 1000;
    const totW = Math.round(bc * uw * 1000) / 1000;
    upsertSafeGoodEntry({ u: 'agb', qty: totW, maker, c: bc, uw, note });
    return;
  }
  const w = parseNumber(byId('ssv_w') ? byId('ssv_w').value : '');
  const kRaw = parseNumber(byId('ssv_k') ? byId('ssv_k').value : '');
  if (!(w > 0)) return showAlert('وزن نقره (گرم) را معتبر وارد کنید.');
  if (kRaw && !(kRaw >= 100 && kRaw <= 1000)) return showAlert('عیار نقره را بین ۱۰۰ تا ۱۰۰۰ وارد کنید.');
  upsertSafeGoodEntry({
    u,
    qty: Math.round(w * 1000) / 1000,
    k: kRaw > 0 ? kRaw : 0,
    note
  });
}

function addSafeFxItem() {
  const u = byId('sfx_u') ? byId('sfx_u').value : '';
  const q = parseNumber(byId('sfx_q') ? byId('sfx_q').value : '');
  const note = String(byId('sfx_note') ? byId('sfx_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  if (!u || getUnitGroup(u) !== 'm') return showAlert('نوع ارز را انتخاب کنید.');
  if (!(q > 0)) return showAlert('مقدار ارز را معتبر وارد کنید.');
  upsertSafeGoodEntry({ u, qty: Math.round(q * 1000) / 1000, note });
}

function setSafeCashNotePreset(txt) {
  const el = byId('scash_note');
  if (el) el.value = txt;
}

function addSafeCashItem() {
  const qEl = byId('scash_q');
  const note = String(byId('scash_note') ? byId('scash_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  if (qEl && qEl.dataset && qEl.dataset.overMax === '1') {
    return showAlert('مبلغ واردشده از سقف مجاز محاسبات ایمن بیشتر است.');
  }
  const rFromDataset = qEl && qEl.dataset ? Math.round(+qEl.dataset.r || 0) : 0;
  let cleanQty = 0;
  if (rFromDataset > 0) {
    cleanQty = typeof roundMoneyByCurrency === 'function' ? roundMoneyByCurrency(rFromDataset) : rFromDataset;
  } else {
    const rawNum = parseNumber(qEl ? qEl.value : '');
    const rawR = rawNum > 0 ? Math.round(rawNum * getCurrencyFactor()) : 0;
    cleanQty = typeof roundMoneyByCurrency === 'function' ? roundMoneyByCurrency(rawR) : rawR;
  }
  if (!Number.isSafeInteger(cleanQty) || cleanQty <= 0 || cleanQty > MAX_SAFE_MONEY_RIAL) {
    return showAlert('مبلغ نقد معتبر بیشتر از صفر و در محدوده مجاز وارد کنید.');
  }
  upsertSafeGoodEntry({ u: 'irr', qty: cleanQty, note });
}

async function editSafeGoodQty(id) {
  const safe = ensureSafeState();
  const item = safe.goods.find(x => x.id === id);
  if (!item) return;
  const meta = getUnitMeta(item.u);
  const isIrr = item.u === 'irr';
  const factor = isIrr ? getCurrencyFactor() : 1;
  const unitLbl = isIrr ? getCurrencyName() : (meta[2] || 'واحد');
  const titleLbl = isIrr ? 'پول نقد' : meta[1];
  const initVal = isIrr ? String(item.qty / factor) : String(item.qty);
  const res = await showPrompt(`مقدار جدید «${titleLbl}»${item.note ? ' (' + item.note + ')' : ''} (${unitLbl}):`, initVal);
  if (res === null) return;
  const q = parseNumber(res);
  if (!(q >= 0)) return showAlert('مقدار معتبر وارد کنید.');
  if (q === 0) {
    safe.goods = safe.goods.filter(x => x.id !== id);
  } else if (isIrr) {
    const rawR = Math.round(q * factor);
    const qRial = typeof roundMoneyByCurrency === 'function' ? roundMoneyByCurrency(rawR) : rawR;
    if (!Number.isSafeInteger(qRial) || qRial <= 0 || qRial > MAX_SAFE_MONEY_RIAL) {
      return showAlert('مبلغ نقد واردشده از سقف مجاز محاسبات ایمن بیشتر است.');
    }
    item.qty = qRial;
    item.mt = Date.now();
  } else {
    if (isCoinUnit(item.u) && Math.abs(q - Math.round(q)) > 1e-9) return showAlert('تعداد سکه باید عدد صحیح باشد.');
    item.qty = isCoinUnit(item.u) ? Math.round(q) : Math.round(q * 1000) / 1000;
    if (item.c && item.uw) {
      delete item.c;
      delete item.uw;
    }
    item.mt = Date.now();
  }
  saveLedger();
  renderApp();
}

async function deleteSafeGoodItem(id) {
  const safe = ensureSafeState();
  const item = safe.goods.find(x => x.id === id);
  if (!item) return;
  const amtTxt = item.u === 'irr' ? formatUnitAmount(item.qty, 'irr') : formatNum(item.qty);
  const titleTxt = item.u === 'irr' ? 'پول نقد (ریال/تومان)' : getUnitMeta(item.u)[1];
  if (!await showConfirm(`حذف «${titleTxt}» (${amtTxt}) از صندوق هوشمند؟`)) return;
  safe.goods = safe.goods.filter(x => x.id !== id);
  saveLedger();
  renderApp();
}

// ================= پیشنهاد هوشمند ترکیب آبشده و پرداخت =================
function runSafeCombinationFinder() {
  const inp = byId('sf_target');
  const raw = inp ? inp.value : SAFE_FINDER_TARGET;
  SAFE_FINDER_TARGET = raw;
  const target = parseNumber(raw);
  const box = byId('sf_results');
  if (!box) return;
  if (!(target > 0)) {
    SAFE_LAST_COMBOS = [];
    box.innerHTML = '<small class="hint">وزن معادل ۷۵۰ درخواستی (مثلاً ۲۵/۳۰۰ یا ۳۵/۶۲۰ گرم) را وارد کنید تا نزدیک‌ترین ترکیب از قطعات آبشده صندوق هوشمند محاسبه شود.</small>';
    return;
  }
  const inv = computeMeltedInventory();
  if (!inv.availablePieces.length) {
    SAFE_LAST_COMBOS = [];
    box.innerHTML = '<small class="c">هیچ قطعه آبشده‌ای در صندوق هوشمند موجود نیست. ابتدا قطعات خود را ثبت یا دریافت کنید.</small>';
    return;
  }
  const combos = findBestMeltedCombinations(inv.availablePieces, target, { maxResults: 5, noOver: SAFE_FINDER_NO_OVER });
  SAFE_LAST_COMBOS = combos;
  if (!combos.length) {
    box.innerHTML = '<small class="c">ترکیبی مطابق شرط انتخاب‌شده پیدا نشد. گزینه «بدون اضافه» را بردارید تا نزدیک‌ترین ترکیب‌ها نمایش داده شود.</small>';
    return;
  }
  box.innerHTML = combos.map((c, idx) => {
    const isBest = idx === 0;
    const diffSign = c.diff750 > 0.0005 ? '+' : c.diff750 < -0.0005 ? '−' : '';
    const diffTxt = Math.abs(c.diff750) < 0.0005
      ? '<b class="d">دقیقاً برابر با وزن درخواستی!</b>'
      : `<b class="${c.diff750 > 0 ? 'w' : 'c'}">${diffSign}${Math.abs(c.diff750).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b> <small>(${c.diff750 > 0 ? 'اضافه' : 'کسری'})</small>`;
    const rows = c.pieces.map((p, pi) => `<div class="sf-piece-row">
      <span>${toPersianDigits(pi + 1)}. انگ <b>${escapeHtml(p.st || '—')}</b> · ${escapeHtml(p.lab || 'بدون آزمایشگاه')}</span>
      <span class="num">ترازو ${formatNum(p.w)} گرم · عیار ${toPersianDigits(p.k)} · <b>۷۵۰: ${p.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></span>
    </div>`).join('');
    return `<div class="sf-combo-card${isBest ? ' best' : ''}">
      <div class="top" style="margin-bottom:4px">
        <div>
          <span class="sf-rank">${isBest ? '★ پیشنهاد اول (نزدیک‌ترین)' : 'پیشنهاد ' + toPersianDigits(idx + 1)}</span>
          <small style="margin-inline-start:6px">${toPersianDigits(c.count)} قطعه</small>
        </div>
        <button type="button" class="pri sm" onclick="payWithSafeCombo(${idx})">ثبت پرداخت با این ترکیب</button>
      </div>
      <div class="sf-combo-sum">
        <span>جمع معادل ۷۵۰: <b class="num" style="color:var(--ac)">${c.totalEq750.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></span>
        <span>جمع ترازو: <b class="num">${formatNum(c.totalScaleW)} گرم</b></span>
        <span>اختلاف: ${diffTxt}</span>
      </div>
      <div class="sf-pieces">${rows}</div>
    </div>`;
  }).join('');
}

function payWithSafeCombo(comboIdx) {
  const combo = SAFE_LAST_COMBOS[comboIdx];
  if (!combo || !combo.pieces || !combo.pieces.length) return;
  payWithMeltedPieces(combo.pieces);
}

function payWithSafePieceIdx(idx) {
  const p = SAFE_UI_PIECES[idx];
  if (!p) return;
  payWithMeltedPieces([p]);
}

function payWithMeltedPieces(piecesList) {
  if (!Array.isArray(piecesList) || !piecesList.length) return;
  const normalized = piecesList
    .filter(p => p && +p.w > 0 && +p.k > 0)
    .map(p => ({
      w: String(p.w),
      st: String(p.st || ''),
      k: String(p.k),
      lab: String(p.lab || '')
    }));
  if (!normalized.length) return;
  openTransactionForm('pay', 0, 'safe');
  FORM_STATE.u = 'g';
  if (normalized.length > 1) {
    FORM_STATE.multiGold = true;
    FORM_STATE.meltedPieces = normalized;
  } else {
    const p = normalized[0];
    FORM_STATE.multiGold = false;
    FORM_STATE._draft = {
      k: 'pay',
      u: 'g',
      fw: String(p.w),
      fk: String(p.k),
      fs: String(p.st || ''),
      fl2: String(p.lab || ''),
      safePrefill: true
    };
  }
  renderApp();
}

function openSafeMeltedPickerModal() {
  const inv = computeMeltedInventory();
  if (!inv.availablePieces.length) {
    return showAlert('در حال حاضر هیچ قطعه آبشده موجودی در صندوق هوشمند ثبت نشده است.');
  }
  const items = inv.availablePieces;
  const rowsHtml = items.map((p, idx) => `<label class="sf-pick-row">
    <input type="checkbox" class="sf-pick-cb" data-idx="${idx}" onchange="updateSafePickerTotal()">
    <div style="flex:1;min-width:0">
      <div><b>انگ ${escapeHtml(p.st || '—')}</b> · <small>${escapeHtml(p.lab || 'بدون آزمایشگاه')}</small></div>
      <small class="num">ترازو ${formatNum(p.w)} گرم · عیار ${toPersianDigits(p.k)} · معادل ۷۵۰: <b>${p.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></small>
    </div>
  </label>`).join('');

  const m = document.createElement('div');
  m.className = 'mo';
  m.id = 'safe_pick_mo';
  m._pieces = items;
  m.innerHTML = `<div class="md" style="max-width:520px">
    <div class="top" style="margin-bottom:6px">
      <h3 style="margin:0">انتخاب قطعه آبشده از صندوق هوشمند</h3>
      <button type="button" class="sm" id="no">بستن</button>
    </div>
    <small class="hint" style="display:block;margin-bottom:8px">یک یا چند قطعه را انتخاب کنید تا مستقیم در فرم پرداخت بنشیند.</small>
    <div class="sf-pick-list safe-modal-scroll">${rowsHtml}</div>
    <div class="eq" id="sf_pick_sum" style="margin:8px 0">هیچ قطعه‌ای انتخاب نشده است.</div>
    <div class="row" style="justify-content:flex-end">
      <button type="button" class="sm" id="cl1">انصراف</button>
      <button type="button" class="pri" id="sf_pick_ok">درج قطعات انتخاب‌شده</button>
    </div>
  </div>`;
  document.body.appendChild(m);
  if (typeof syncHostNavDepth === 'function') syncHostNavDepth();
  const close = () => { m.remove(); if (typeof syncHostNavDepth === 'function') syncHostNavDepth(); };
  m.querySelector('#no').onclick = close;
  m.querySelector('#cl1').onclick = close;
  m.querySelector('#sf_pick_ok').onclick = () => {
    const picked = [];
    m.querySelectorAll('.sf-pick-cb:checked').forEach(cb => {
      const idx = +cb.dataset.idx;
      if (items[idx]) picked.push(items[idx]);
    });
    if (!picked.length) return showAlert('حداقل یک قطعه انتخاب کنید.');
    close();
    applyPickedSafePiecesToForm(picked);
  };
}

function updateSafePickerTotal() {
  const m = byId('safe_pick_mo');
  const sumEl = byId('sf_pick_sum');
  if (!m || !sumEl || !m._pieces) return;
  let cnt = 0, totW = 0, totEq = 0;
  m.querySelectorAll('.sf-pick-cb:checked').forEach(cb => {
    const p = m._pieces[+cb.dataset.idx];
    if (p) {
      cnt += 1;
      totW += p.w;
      totEq += p.eq;
    }
  });
  sumEl.innerHTML = cnt
    ? `<b>${toPersianDigits(cnt)} قطعه</b> · جمع ترازو: <b class="num">${formatNum(Math.round(totW * 1000) / 1000)} گرم</b> · جمع معادل ۷۵۰: <b class="num" style="color:var(--ac)">${(Math.round(totEq * 1000) / 1000).toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b>`
    : 'هیچ قطعه‌ای انتخاب نشده است.';
}

function applyPickedSafePiecesToForm(picked) {
  if (!picked || !picked.length) return;
  if (picked.length === 1 && !FORM_STATE.multiGold) {
    const p = picked[0];
    if (byId('fw')) { byId('fw').value = String(p.w); formatNumericInput(byId('fw')); }
    if (byId('fs')) byId('fs').value = String(p.st || '');
    if (byId('fk')) byId('fk').value = String(p.k);
    if (byId('fl2')) byId('fl2').value = String(p.lab || '');
    updateMeltedEquiv750();
  } else {
    FORM_STATE.multiGold = true;
    FORM_STATE.meltedPieces = picked.map(p => ({
      w: String(p.w),
      st: String(p.st || ''),
      k: String(p.k),
      lab: String(p.lab || '')
    }));
    renderTransactionFields();
  }
}

function updateSafeNewMeltedPreview() {
  const el = byId('sm_eq_prev');
  if (!el) return;
  const w = parseNumber(byId('sm_w') ? byId('sm_w').value : '');
  const k = parseNumber(byId('sm_k') ? byId('sm_k').value : '');
  const eq = calcMeltedEq750(w, k);
  el.textContent = eq > 0
    ? `وزن معادل ۷۵۰: ${eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم`
    : '';
}

// ================= رندر قطعات موجود، پرداخت‌شده‌ها و تاریخچه آبشده =================
function buildSafeMeltedLotsHtml(inv) {
  SAFE_UI_PIECES = [];
  const dp = getDisplayDecimals();
  const qNorm = typeof normalizeSearchText === 'function' ? normalizeSearchText(SAFE_SEARCH_Q) : SAFE_SEARCH_Q.trim().toLowerCase();
  const filteredLots = inv.lots.filter(lot => {
    if (SAFE_ONLY_IN_STOCK && lot.remCount <= 0 && !(lot.unmatchedOutW > 0)) return false;
    if (!qNorm) return true;
    const hay = normalizeSearchText([
      lot.st,
      lot.lab,
      lot.karats.join(' '),
      lot.pieces.map(p => `${p.w} ${getPersonName(p.pid)} ${p.note || ''}`).join(' ')
    ].join(' '));
    return hay.includes(qNorm);
  });
  if (!filteredLots.length) {
    return '<div class="card"><small class="hint">قطعه آبشده‌ای مطابق فیلتر فعلی پیدا نشد. از دکمه «+ افزودن» قطعه جدید ثبت کنید یا از بخش دریافت آبشده سند بزنید.</small></div>';
  }
  return filteredLots.map(lot => {
    const karatTxt = lot.karats.map(k => toPersianDigits(k)).join('، ');
    const statusCls = lot.remCount > 0 ? 'd' : (lot.unmatchedOutW > 0 ? 'c' : '');
    const statusMeta = lot.remCount > 0
      ? `<span class="d">موجود: ${toPersianDigits(lot.remCount)} قطعه</span>${lot.unmatchedOutW > 0 ? ` <span class="w">(کسری قبلی: ${formatNum(lot.unmatchedOutW)} گرم)</span>` : ''}`
      : (lot.unmatchedOutW > 0
        ? `<span class="c">کسری ثبت‌شده: ${formatNum(lot.unmatchedOutW)} گرم</span>`
        : '<small>تسویه شده (۰ قطعه)</small>');
    const piecesListHtml = lot.pieces.length
      ? `<div class="safe-piece-list">${lot.pieces.map((p, idx) => {
          const pieceIdx = SAFE_UI_PIECES.push({
            w: p.w,
            k: p.k,
            st: p.st,
            lab: p.lab,
            eq: p.eq,
            safeId: p.safeId || ''
          }) - 1;
          const srcTxt = p.src === 'safe' ? 'ثبت دستی صندوق هوشمند' : ('دریافت از ' + getPersonName(p.pid));
          const dtTxt = p.ts ? toPersianDigits(formatJalaliIso(p.ts)) : '';
          return `<div class="safe-piece-item">
            <div class="safe-piece-top">
              <span class="safe-piece-weights num">${toPersianDigits(idx + 1)}. ترازو <b>${formatNum(p.w)} گرم</b> · عیار ${toPersianDigits(p.k)}</span>
              <span class="safe-piece-eq num">۷۵۰: <b style="color:var(--ac)">${p.eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</b></span>
            </div>
            <div class="safe-piece-sub">${escapeHtml(srcTxt)}${dtTxt ? ' · ' + dtTxt : ''}${p.note ? ' · ' + escapeHtml(p.note) : ''}</div>
            <div class="safe-lot-actions">
              <button type="button" class="sm pri" onclick="payWithSafePieceIdx(${pieceIdx})">پرداخت</button>
              ${p.src === 'safe' && p.safeId ? `<button type="button" class="sm" onclick="editSafeMeltedPiece('${escapeHtml(p.safeId)}')">ویرایش</button><button type="button" class="sm bad" onclick="deleteSafeMeltedPiece('${escapeHtml(p.safeId)}')">حذف</button>` : ''}
            </div>
          </div>`;
        }).join('')}</div>`
      : '';
    const histHtml = `<details class="sf-hist-acc">
      <summary>تاریخچه این انگ (${toPersianDigits(lot.history.length)} رویداد)</summary>
      <div style="margin-top:6px">${lot.history.map(h => {
        const typeLbl = h.type === 'safe' ? 'موجودی دستی صندوق هوشمند' : (h.type === 'recv' ? 'دریافت از ' + getPersonName(h.pid) : 'پرداخت به ' + getPersonName(h.pid));
        const cls = h.type === 'pay' ? 'c' : 'd';
        const dt = h.ts ? toPersianDigits(formatJalaliIso(h.ts)) : '';
        return `<div class="safe-hist-row">
          <span><b class="${cls}">${h.type === 'pay' ? '▲' : '▼'}</b> ${escapeHtml(typeLbl)}${h.doc ? ' · سند ' + escapeHtml(h.doc) : ''}${dt ? ' · ' + dt : ''}</span>
          <span class="num ${cls}">${h.type === 'pay' ? '−' : '+'}${formatNum(h.w)} گرم <small>(عیار ${toPersianDigits(h.k)} · ۷۵۰: ${formatNum(h.eq)})</small></span>
        </div>`;
      }).join('')}</div>
    </details>`;
    return `<div class="card sf-lot-card safe-lot-card">
      <div class="top safe-lot-head">
        <div>
          <b class="safe-lot-title">انگ <span class="num">${escapeHtml(lot.st || 'بدون انگ')}</span></b>
          <span class="safe-lot-lab">· ${escapeHtml(lot.lab || 'بدون آزمایشگاه')}</span>
        </div>
        <small>${statusMeta}</small>
      </div>
      <div class="kpi2 safe-kpi-grid" style="margin:6px 0">
        <div class="kpi2-box"><small>مانده وزن ترازو (عیار ${karatTxt || '—'})</small><b class="num ${statusCls}">${formatNum(lot.remScaleW)} گرم</b></div>
        <div class="kpi2-box"><small>مانده معادل ۷۵۰</small><b class="num ${statusCls}">${lot.remEq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</b></div>
      </div>
      <small class="safe-lot-meta">ورود: ${toPersianDigits(lot.inCount)} قطعه (${formatNum(lot.inScaleW)} گرم) · خروج: ${toPersianDigits(lot.outCount)} قطعه (${formatNum(lot.outScaleW)} گرم)</small>
      ${piecesListHtml}
      ${histHtml}
    </div>`;
  }).join('');
}

function buildSafeMeltedPaidHtml(inv) {
  const dp = getDisplayDecimals();
  const qNorm = typeof normalizeSearchText === 'function' ? normalizeSearchText(SAFE_SEARCH_Q) : SAFE_SEARCH_Q.trim().toLowerCase();
  const matchEv = h => {
    if (!qNorm) return true;
    const hay = normalizeSearchText([h.st, h.lab, String(h.k), String(h.w), h.doc, getPersonName(h.pid), h.note].filter(Boolean).join(' '));
    return hay.includes(qNorm);
  };
  const filteredPaid = inv.paidEvents.filter(matchEv);
  const filteredSettled = inv.settledLots.filter(lot => !qNorm || normalizeSearchText(lot.st + ' ' + lot.lab + ' ' + lot.karats.join(' ')).includes(qNorm));

  if (!filteredPaid.length && !filteredSettled.length) {
    return '<div class="card"><small class="hint">هنوز قطعه آبشده‌ای پرداخت یا تسویه نشده است.</small></div>';
  }

  let h = '';
  if (filteredPaid.length) {
    h += `<div class="card">
      <div class="top" style="margin-bottom:6px">
        <div class="lbl" style="margin:0">قطعات پرداخت‌شده (${toPersianDigits(filteredPaid.length)} مورد)</div>
        <small class="num c">جمع خروجی: ${formatNum(Math.round(filteredPaid.reduce((s, e) => s + e.w, 0) * 1000) / 1000)} گرم · ۷۵۰: ${filteredPaid.reduce((s, e) => s + e.eq, 0).toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</small>
      </div>
      <div class="safe-piece-list">${filteredPaid.map(ev => {
        const dt = ev.ts ? toPersianDigits(formatJalaliDateTime(ev.ts)) : '';
        return `<div class="safe-piece-item">
          <div class="safe-piece-top">
            <span>انگ <b class="num">${escapeHtml(ev.st || '—')}</b> · ${escapeHtml(ev.lab || 'بدون آزمایشگاه')}</span>
            <b class="num c">−${formatNum(ev.w)} گرم</b>
          </div>
          <div class="safe-piece-sub num">عیار ${toPersianDigits(ev.k)} · معادل ۷۵۰: ${ev.eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم · پرداخت به ${escapeHtml(getPersonName(ev.pid))}${ev.doc ? ' · سند ' + escapeHtml(ev.doc) : ''}${dt ? ' · ' + dt : ''}</div>
          ${ev.pid ? `<div class="safe-lot-actions"><button type="button" class="sm" onclick="navigateTo('person',${ev.pid})">مشاهده حساب ${escapeHtml(getPersonName(ev.pid))}</button></div>` : ''}
        </div>`;
      }).join('')}</div>
    </div>`;
  }

  if (filteredSettled.length) {
    h += `<div class="card">
      <div class="lbl">انگ‌های کاملاً تسویه‌شده (${toPersianDigits(filteredSettled.length)})</div>
      ${filteredSettled.map(lot => `<div class="safe-good-row">
        <div>
          <b>انگ <span class="num">${escapeHtml(lot.st || '—')}</span></b> · <small>${escapeHtml(lot.lab || 'بدون آزمایشگاه')}</small>
          <div class="safe-piece-sub num">ورود: ${toPersianDigits(lot.inCount)} قطعه (${formatNum(lot.inScaleW)} گرم) · خروج: ${toPersianDigits(lot.outCount)} قطعه (${formatNum(lot.outScaleW)} گرم)</div>
        </div>
        <small class="d">تسویه کامل</small>
      </div>`).join('')}
    </div>`;
  }
  return h;
}

function buildSafeMeltedHistoryHtml(inv) {
  const dp = getDisplayDecimals();
  const qNorm = typeof normalizeSearchText === 'function' ? normalizeSearchText(SAFE_SEARCH_Q) : SAFE_SEARCH_Q.trim().toLowerCase();
  const filtered = inv.allHistory.filter(h => {
    if (SAFE_MELTED_HIST_FILTER === 'in' && h.type === 'pay') return false;
    if (SAFE_MELTED_HIST_FILTER === 'out' && h.type !== 'pay') return false;
    if (!qNorm) return true;
    const pName = h.pid ? getPersonName(h.pid) : 'موجودی دستی صندوق هوشمند';
    const hay = normalizeSearchText([h.st, h.lab, String(h.k), String(h.w), h.doc, pName, h.note].filter(Boolean).join(' '));
    return hay.includes(qNorm);
  });

  if (!filtered.length) {
    return '<div class="card"><small class="hint">رویدادی در تاریخچه مطابق فیلتر فعلی یافت نشد.</small></div>';
  }

  return `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">خط زمانی ورود و خروج آبشده (${toPersianDigits(filtered.length)} رویداد)</div>
    </div>
    <div class="safe-piece-list">${filtered.map(h => {
      const isOut = h.type === 'pay';
      const cls = isOut ? 'c' : 'd';
      const typeLbl = h.type === 'safe'
        ? 'افزودن دستی به صندوق هوشمند'
        : (h.type === 'recv' ? 'دریافت از ' + getPersonName(h.pid) : 'پرداخت به ' + getPersonName(h.pid));
      const dt = h.ts ? toPersianDigits(formatJalaliDateTime(h.ts)) : '';
      return `<div class="safe-hist-row">
        <div style="min-width:0;flex:1">
          <div><b class="${cls}">${isOut ? '▲ خروج' : '▼ ورود'}</b> · ${escapeHtml(typeLbl)}</div>
          <div class="safe-piece-sub num">انگ ${escapeHtml(h.st || '—')} · ${escapeHtml(h.lab || 'بدون آزمایشگاه')} · عیار ${toPersianDigits(h.k)}${h.doc ? ' · سند ' + escapeHtml(h.doc) : ''}${dt ? ' · ' + dt : ''}${h.note ? ' · ' + escapeHtml(h.note) : ''}</div>
        </div>
        <div class="num ${cls}" style="text-align:end;white-space:nowrap">
          <b>${isOut ? '−' : '+'}${formatNum(h.w)} گرم</b>
          <div style="font-size:11.5px;color:var(--mut)">۷۵۰: ${h.eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</div>
        </div>
      </div>`;
    }).join('')}</div>
  </div>`;
}

function renderSafeMeltedLotsPartial() {
  const inv = computeMeltedInventory();
  const clr = byId('sf_search_clr');
  if (clr) clr.style.display = SAFE_SEARCH_Q ? '' : 'none';
  if (byId('sf_lots_box')) byId('sf_lots_box').innerHTML = buildSafeMeltedLotsHtml(inv);
}

function renderSafeMeltedPaidPartial() {
  const inv = computeMeltedInventory();
  const clr = byId('sf_search_clr');
  if (clr) clr.style.display = SAFE_SEARCH_Q ? '' : 'none';
  if (byId('sf_paid_box')) byId('sf_paid_box').innerHTML = buildSafeMeltedPaidHtml(inv);
}

function renderSafeMeltedHistoryPartial() {
  const inv = computeMeltedInventory();
  const clr = byId('sf_search_clr');
  if (clr) clr.style.display = SAFE_SEARCH_Q ? '' : 'none';
  queryAll('[data-hflt]').forEach(btn => {
    btn.classList.toggle('on', btn.dataset.hflt === SAFE_MELTED_HIST_FILTER);
  });
  if (byId('sf_hist_box')) byId('sf_hist_box').innerHTML = buildSafeMeltedHistoryHtml(inv);
}

function onSafeMeltedSearchInput(val) {
  SAFE_SEARCH_Q = val;
  if (SAFE_MELTED_SECTION === 'paid') renderSafeMeltedPaidPartial();
  else if (SAFE_MELTED_SECTION === 'history') renderSafeMeltedHistoryPartial();
  else renderSafeMeltedLotsPartial();
}

function clearSafeSearch() {
  SAFE_SEARCH_Q = '';
  const inp = byId('sf_search');
  if (inp) {
    inp.value = '';
    try { inp.focus(); } catch (e) {}
  }
  onSafeMeltedSearchInput('');
}

function buildSafeGoodQtyFieldHtml(u) {
  if (u === 'irr') {
    return renderMoneyFieldHtml('sg_q', 'مبلغ نقد *', 'placeholder="مثال: ۵۰۰۰۰۰۰۰"');
  }
  const meta = getUnitMeta(u);
  const isCoin = isCoinUnit(u);
  const lbl = isCoin ? 'تعداد *' : (meta[3] === 3 ? 'وزن (گرم) *' : (meta[3] === 2 ? 'مبلغ / مقدار *' : 'مقدار *'));
  const ph = isCoin ? 'مثلاً ۱۰' : (meta[3] === 3 ? 'مثلاً ۲۰۰' : 'مقدار');
  return renderTextFieldHtml('sg_q', lbl, `inputmode="${isCoin ? 'numeric' : 'decimal'}" placeholder="${ph}" oninput="formatNumericInput(this)"`);
}

function onSafeGoodUnitChange() {
  const sel = byId('sg_u');
  const u = sel ? sel.value : '';
  const wrap = byId('sg_q_wrap');
  if (wrap) {
    wrap.innerHTML = buildSafeGoodQtyFieldHtml(u);
    return;
  }
  const qEl = byId('sg_q');
  if (qEl) {
    if (u === 'irr') {
      qEl.className = 'n mny';
      qEl.setAttribute('inputmode', 'numeric');
      qEl.oninput = function() { onMoneyInput(this); };
      qEl.dataset.r = '0';
      delete qEl.dataset.overMax;
    } else {
      qEl.className = 'n';
      qEl.setAttribute('inputmode', isCoinUnit(u) ? 'numeric' : 'decimal');
      qEl.oninput = function() { formatNumericInput(this); };
      delete qEl.dataset.r;
      delete qEl.dataset.overMax;
    }
    qEl.value = '';
  }
}

// ================= رندر تب‌های ۸گانه صندوق هوشمند =================
function renderSafeOverviewTab(sum) {
  const dp = getDisplayDecimals();
  const fmtG = n => n.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp }) + ' گرم';

  const valuationLine = sum.totals.pricedAny
    ? `<div class="safe-ov-val">
        <span>ارزش ریالی برآوردی اقلام نرخ‌دار: <b class="num" style="color:var(--ac)">${formatUnitAmount(sum.totals.estimatedValIrr, 'irr')}</b></span>
        ${sum.totals.unpricedCount ? `<button type="button" class="sm" onclick="SETTINGS_TAB='rates';navigateTo('set')">ثبت نرخ برای ${toPersianDigits(sum.totals.unpricedCount)} قلم دیگر</button>` : ''}
      </div>`
    : `<div class="safe-ov-val">
        <small class="hint" style="margin:0">برای مشاهده ارزش ریالی لحظه‌ای موجودی صندوق هوشمند، نرخ روز را در تنظیمات ثبت کنید.</small>
        <button type="button" class="sm" onclick="SETTINGS_TAB='rates';navigateTo('set')">تنظیم نرخ روز</button>
      </div>`;

  const topCard = `<div class="card">
    <div class="lbl">نمای تفکیکی کل موجودی صندوق هوشمند</div>
    <div class="kpi2 safe-kpi-grid">
      <div class="kpi2-box"><small>جمع کل طلا (معادل ۷۵۰)</small><b class="num" style="color:var(--ac)">${fmtG(sum.totals.totalGoldEq750)}</b><small class="num">وزن ترازو: ${formatNum(sum.totals.totalGoldScaleW)} گرم</small></div>
      <div class="kpi2-box"><small>جمع کل نقره (معادل ۹۹۹)</small><b class="num">${fmtG(sum.totals.totalSilverEq999)}</b><small class="num">وزن ترازو: ${formatNum(sum.totals.totalSilverScaleW)} گرم</small></div>
      <div class="kpi2-box"><small>موجودی پول نقد</small><b class="num d">${formatUnitAmount(sum.totals.totalCashRial, 'irr')}</b><small>${toPersianDigits(sum.cash.count)} ردیف نقدی</small></div>
      <div class="kpi2-box"><small>ارزهای موجود</small><b class="num">${sum.fx.byUnit.length ? toPersianDigits(sum.fx.byUnit.length) + ' نوع ارز' : '۰ ارز'}</b><small class="num">${sum.fx.byUnit.slice(0, 2).map(x => `${formatNum(x.total)} ${escapeHtml(x.name)}`).join(' · ') || 'ثبت‌نشده'}</small></div>
    </div>
    ${valuationLine}
  </div>`;

  const ovCard = (tabKey, title, totalBadge, rowsHtml, emptyMsg) => `<div class="card safe-ov-card">
    <div class="safe-ov-head">
      <div>
        <div class="safe-ov-title">${title}</div>
        <div class="safe-ov-sub num">${totalBadge}</div>
      </div>
      <button type="button" class="sm pri" onclick="setSafeTab('${tabKey}')">ورود / مدیریت</button>
    </div>
    <div class="safe-ov-body">${rowsHtml || `<small class="hint" style="margin:0">${emptyMsg}</small>`}</div>
  </div>`;

  // ۱. آبشده
  const topLots = sum.inv.lots.filter(l => l.remCount > 0).slice(0, 4);
  const meltedRows = sum.melted.pieceCount
    ? `<div class="b"><span>قطعات موجود (${toPersianDigits(sum.melted.activeLotCount)} انگ)</span><b class="num">${toPersianDigits(sum.melted.pieceCount)} قطعه</b></div>
       <div class="b"><span>وزن ترازو / معادل ۷۵۰</span><b class="num">${formatNum(sum.melted.totalScaleW)} گرم · ${fmtG(sum.melted.totalEq750)}</b></div>
       ${topLots.map(l => `<div class="safe-ov-mini"><span>انگ ${escapeHtml(l.st)} · ${escapeHtml(l.lab)}</span><span class="num">${toPersianDigits(l.remCount)} قطعه (${formatNum(l.remScaleW)} گرم)</span></div>`).join('')}`
    : '';

  // ۲. سکه (۱. بانکی، ۲. غیربانکی، ۳. پارسیان)
  const coinRows = sum.coins.rowCount
    ? `<div class="b"><span>۱. بانکی</span><b class="num">${toPersianDigits(sum.coins.cbCount)} عدد (${formatNum(sum.coins.cbWeight)} گرم)</b></div>
       <div class="b"><span>۲. غیربانکی</span><b class="num">${toPersianDigits(sum.coins.cnCount)} عدد (${formatNum(sum.coins.cnWeight)} گرم)</b></div>
       <div class="b"><span>۳. پارسیان</span><b class="num">${formatNum(sum.coins.cpWeight)} گرم${sum.coins.cpCount ? ` (${toPersianDigits(sum.coins.cpCount)} عدد)` : ''}</b></div>`
    : '';

  // ۳. شمش طلا
  const bullionRows = sum.bullions.rowCount
    ? `<div class="b"><span>تعداد و وزن کل شمش</span><b class="num">${toPersianDigits(sum.bullions.count)} عدد · ${formatNum(sum.bullions.totalScaleW)} گرم</b></div>
       ${sum.bullions.items.slice(0, 4).map(b => `<div class="safe-ov-mini"><span>${escapeHtml(b.maker || 'شمش')} · عیار ${toPersianDigits(b.k)}</span><span class="num">${toPersianDigits(b.c || 1)} × ${formatNum(b.w)} گرم</span></div>`).join('')}`
    : '';

  const profLedgers = computeSafeProfitLedgers();
  const fmtGoldSign = g => {
    if (!Number.isFinite(g) || Math.abs(g) < 0.0005) return '۰ گرم ۷۵۰';
    return `\u2066${g > 0 ? '+' : '−'}${formatNum(Math.abs(g))}\u2069 گرم ۷۵۰`;
  };
  const fmtIrrSign = v => {
    const rv = roundMoneyByCurrency(v);
    const sig = isSignificantMoney(v);
    return `\u2066${sig ? (rv > 0 ? '+' : '−') : ''}${formatUnitAmount(rv, 'irr')}\u2069`;
  };

  // ۴. طلا
  const miscRows = (sum.misc.count
    ? `<div class="b"><span>وزن ترازو (${toPersianDigits(sum.misc.count)} ردیف)</span><b class="num">${formatNum(sum.misc.totalScaleW)} گرم</b></div>
       <div class="b"><span>معادل ۷۵۰</span><b class="num">${fmtG(sum.misc.totalEq750)}</b></div>`
    : '') + (profLedgers.gold.count
    ? `<div class="b"><span>سود وزنی ثبت‌شده (${toPersianDigits(profLedgers.gold.count)} معامله)</span><b class="num ${profLedgers.gold.netEq750 > 0 ? 'd' : profLedgers.gold.netEq750 < 0 ? 'c' : ''}">${fmtGoldSign(profLedgers.gold.netEq750)}</b></div>`
    : '');

  // ۵. نقره (شمش، ساچمه، متفرقه)
  const silverRows = sum.silver.rowCount
    ? `<div class="b"><span>شمش نقره (۹۹۹)</span><b class="num">${formatNum(sum.silver.agbW)} گرم${sum.silver.agbCount ? ` (${toPersianDigits(sum.silver.agbCount)} شمش)` : ''}</b></div>
       <div class="b"><span>ساچمه نقره (۹۹۹)</span><b class="num">${formatNum(sum.silver.agW)} گرم</b></div>
       <div class="b"><span>نقره متفرقه (۹۲۵)</span><b class="num">${formatNum(sum.silver.agmW)} گرم (۹۹۹: ${formatNum(sum.silver.agmEq999)} گرم)</b></div>`
    : '';

  // ۶. ارز
  const fxRows = sum.fx.byUnit.length
    ? sum.fx.byUnit.map(x => `<div class="b"><span>${escapeHtml(x.name)}</span><b class="num">${formatUnitAmount(Math.round(x.total * (10 ** getUnitMeta(x.u)[3])), x.u)}</b></div>`).join('')
    : '';

  // ۷. پول نقد
  const cashRows = (sum.cash.count
    ? sum.cash.items.slice(0, 4).map(c => `<div class="b"><span>${escapeHtml(c.note || 'صندوق نقد')}</span><b class="num d">${formatUnitAmount(c.qty, 'irr')}</b></div>`).join('')
    : '') + (profLedgers.money.count
    ? `<div class="b"><span>سود پولی ثبت‌شده (${toPersianDigits(profLedgers.money.count)} معامله)</span><b class="num ${isSignificantMoney(profLedgers.money.netIrr) ? (profLedgers.money.netIrr > 0 ? 'd' : 'c') : ''}">${fmtIrrSign(profLedgers.money.netIrr)}</b></div>`
    : '');

  return `<div class="mob-scroll">
    ${topCard}
    <div class="safe-ov-grid">
      ${ovCard('melted', 'آبشده', `${toPersianDigits(sum.melted.pieceCount)} قطعه · ۷۵۰: ${fmtG(sum.melted.totalEq750)}`, meltedRows, 'قطعه آبشده‌ای در صندوق هوشمند نیست.')}
      ${ovCard('coin', 'سکه (بانکی، غیربانکی، پارسیان)', `۷۵۰: ${fmtG(sum.coins.totalEq750)}`, coinRows, 'موجودی سکه‌ای ثبت نشده است.')}
      ${ovCard('bullion', 'شمش طلا', `${toPersianDigits(sum.bullions.count)} شمش · ۷۵۰: ${fmtG(sum.bullions.totalEq750)}`, bullionRows, 'شمش طلایی ثبت نشده است.')}
      ${ovCard('misc', 'طلا', `${formatNum(sum.misc.totalScaleW)} گرم · ۷۵۰: ${fmtG(sum.misc.totalEq750)}${profLedgers.gold.count ? ` · سود: ${fmtGoldSign(profLedgers.gold.netEq750)}` : ''}`, miscRows, 'موجودی یا سود طلایی ثبت نشده است.')}
      ${ovCard('silver', 'نقره (شمش، ساچمه، متفرقه)', `معادل ۹۹۹: ${fmtG(sum.silver.totalEq999)}`, silverRows, 'موجودی نقره‌ای ثبت نشده است.')}
      ${ovCard('fx', 'ارز', `${toPersianDigits(sum.fx.byUnit.length)} نوع ارز`, fxRows, 'موجودی ارزی ثبت نشده است.')}
      ${ovCard('cash', 'پول نقد', `${formatUnitAmount(sum.totals.totalCashRial, 'irr')}`, cashRows, 'موجودی پول نقدی ثبت نشده است.')}
    </div>
  </div>`;
}

function renderSafeMeltedTab(inv) {
  const dp = getDisplayDecimals();
  const topSummary = `<div class="card">
    <div class="lbl">موجودی و وضعیت قطعات آبشده</div>
    <div class="kpi2 safe-kpi-grid">
      <div class="kpi2-box"><small>قطعات موجود</small><b class="num">${toPersianDigits(inv.totals.pieceCount)} قطعه</b><small>${toPersianDigits(inv.totals.activeLotCount)} انگ فعال</small></div>
      <div class="kpi2-box"><small>جمع معادل ۷۵۰ موجود</small><b class="num" style="color:var(--ac)">${inv.totals.totalEq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</b><small class="num">ترازو: ${formatNum(inv.totals.totalScaleW)} گرم</small></div>
      <div class="kpi2-box"><small>پرداخت‌شده‌ها</small><b class="num c">${toPersianDigits(inv.totals.paidCount)} مورد</b><small class="num">${formatNum(inv.totals.paidScaleW)} گرم ترازو</small></div>
      <div class="kpi2-box"><small>کل تاریخچه گردش</small><b class="num">${toPersianDigits(inv.totals.historyCount)} رویداد</b><small>${toPersianDigits(inv.totals.settledLotCount)} انگ تسویه‌شده</small></div>
    </div>
  </div>`;

  const subNav = `<div class="safe-subnav" role="tablist" aria-label="بخش‌های آبشده">
    <button type="button" class="${SAFE_MELTED_SECTION === 'stock' ? 'on' : ''}" onclick="setSafeMeltedSection('stock')">قطعه‌های موجود (${toPersianDigits(inv.totals.pieceCount)})</button>
    <button type="button" class="${SAFE_MELTED_SECTION === 'finder' ? 'on' : ''}" onclick="setSafeMeltedSection('finder')">پیشنهاد هوشمند پرداخت</button>
    <button type="button" class="${SAFE_MELTED_SECTION === 'add' ? 'on' : ''}" onclick="setSafeMeltedSection('add')">+ افزودن</button>
    <button type="button" class="${SAFE_MELTED_SECTION === 'paid' ? 'on' : ''}" onclick="setSafeMeltedSection('paid')">پرداخت‌شده‌ها (${toPersianDigits(inv.totals.paidCount)})</button>
    <button type="button" class="${SAFE_MELTED_SECTION === 'history' ? 'on' : ''}" onclick="setSafeMeltedSection('history')">تاریخچه (${toPersianDigits(inv.totals.historyCount)})</button>
  </div>`;

  const searchBarHtml = `<div class="card safe-search-bar" style="padding:10px 12px">
    <input id="sf_search" style="flex:1 1 160px;min-width:0" placeholder="جستجو بر اساس شماره انگ، آزمایشگاه، عیار یا شخص..." value="${escapeHtml(SAFE_SEARCH_Q)}" oninput="onSafeMeltedSearchInput(this.value)">
    <button type="button" class="sm" id="sf_search_clr" style="${SAFE_SEARCH_Q ? '' : 'display:none'}" onclick="clearSafeSearch()">پاک کردن</button>
    ${SAFE_MELTED_SECTION === 'stock'
      ? `<button type="button" class="chip${SAFE_ONLY_IN_STOCK ? ' on' : ''}" onclick="SAFE_ONLY_IN_STOCK=!SAFE_ONLY_IN_STOCK;renderApp()">${SAFE_ONLY_IN_STOCK ? 'فقط موجودها' : 'همه (با تسویه‌شده)'}</button>`
      : ''}
  </div>`;

  let sectionHtml = '';
  if (SAFE_MELTED_SECTION === 'finder') {
    sectionHtml = `<div class="card sf-finder-card">
      <div class="lbl" style="color:var(--ac)">پیشنهاد هوشمند ترکیب آبشده برای پرداخت</div>
      <small class="hint" style="display:block;margin-bottom:8px">وزن معادل ۷۵۰ که می‌خواهید به طرف معامله پرداخت کنید را وارد کنید تا برنامه با بررسی وزن و عیار تک‌تک قطعات صندوق هوشمند، نزدیک‌ترین ترکیب را پیشنهاد دهد.</small>
      <div class="row" style="margin:0;align-items:flex-end">
        <div style="flex:1 1 180px;min-width:0">${renderTextFieldHtml('sf_target', 'وزن درخواستی (معیار ۷۵۰ — گرم)', `value="${escapeHtml(SAFE_FINDER_TARGET)}" inputmode="decimal" placeholder="مثلاً ۲۵/۳۰۰ یا ۳۵/۶۲۰" oninput="formatNumericInput(this);runSafeCombinationFinder()"`, '')}</div>
        <button type="button" class="pri" onclick="runSafeCombinationFinder()">پیشنهاد ترکیب</button>
      </div>
      <label class="sf-chk-row">
        <input type="checkbox" ${SAFE_FINDER_NO_OVER ? 'checked' : ''} onchange="SAFE_FINDER_NO_OVER=this.checked;runSafeCombinationFinder()">
        <small>فقط ترکیب‌های بدون اضافه (کمتر یا مساوی وزن درخواستی)</small>
      </label>
      <div id="sf_results" style="margin-top:8px"></div>
    </div>`;
  } else if (SAFE_MELTED_SECTION === 'add') {
    const manualList = ensureSafeState().melted.slice().sort((a, b) => (b.mt || b.ts || 0) - (a.mt || a.ts || 0));
    sectionHtml = `<div class="card">
      <div class="lbl">افزودن قطعه آبشده به صندوق هوشمند (موجودی فیزیکی)</div>
      <div class="duo">
        ${renderTextFieldHtml('sm_w', 'وزن ترازو (گرم) *', 'inputmode="decimal" placeholder="مثلاً ۲۰/۵" oninput="formatNumericInput(this);updateSafeNewMeltedPreview()"')}
        ${renderTextFieldHtml('sm_st', 'شماره انگ *', 'inputmode="numeric" placeholder="مثلاً ۱۲۳۴۵۶" oninput="sanitizeDigitsOnlyInput(this)"')}
        ${renderTextFieldHtml('sm_k', 'عیار *', 'inputmode="decimal" placeholder="مثلاً ۷۵۸" oninput="updateSafeNewMeltedPreview()"')}
        ${renderTextFieldHtml('sm_lab', 'نام آزمایشگاه *', 'list="dl_safe_labs" placeholder="مثلاً آزمایشگاه تهران"', '')}
      </div>
      ${buildLabDatalistHtml('dl_safe_labs')}
      <div class="eq" id="sm_eq_prev"></div>
      ${renderTextFieldHtml('sm_note', 'توضیح (اختیاری)', 'placeholder="مثلاً موجودی اول صندوق هوشمند"', '')}
      <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeMeltedPiece()">افزودن قطعه به صندوق هوشمند</button>
    </div>
    ${manualList.length ? `<div class="card">
      <div class="lbl">قطعات ثبت‌شده دستی در صندوق هوشمند (${toPersianDigits(manualList.length)})</div>
      <div class="safe-piece-list">${manualList.map(p => `<div class="safe-piece-item">
        <div class="safe-piece-top">
          <span>انگ <b class="num">${escapeHtml(p.st)}</b> · ${escapeHtml(p.lab)}</span>
          <b class="num">${formatNum(p.w)} گرم <small>(۷۵۰: ${formatNum(p.eq)})</small></b>
        </div>
        <div class="safe-piece-sub num">عیار ${toPersianDigits(p.k)}${p.note ? ' · ' + escapeHtml(p.note) : ''}</div>
        <div class="safe-lot-actions">
          <button type="button" class="sm" onclick="editSafeMeltedPiece('${escapeHtml(p.id)}')">ویرایش</button>
          <button type="button" class="sm bad" onclick="deleteSafeMeltedPiece('${escapeHtml(p.id)}')">حذف</button>
        </div>
      </div>`).join('')}</div>
    </div>` : ''}`;
  } else if (SAFE_MELTED_SECTION === 'paid') {
    sectionHtml = `${searchBarHtml}<div id="sf_paid_box">${buildSafeMeltedPaidHtml(inv)}</div>`;
  } else if (SAFE_MELTED_SECTION === 'history') {
    sectionHtml = `${searchBarHtml}
    <div class="cards seg" style="margin-bottom:8px">
      ${[['all', 'همه رویدادها'], ['in', 'فقط ورودی‌ها (دریافت/دستی)'], ['out', 'فقط خروجی‌ها (پرداخت)']].map(([fk, fn]) =>
        `<button type="button" class="chip${SAFE_MELTED_HIST_FILTER === fk ? ' on' : ''}" data-hflt="${fk}" onclick="setSafeMeltedHistFilter('${fk}')">${fn}</button>`
      ).join('')}
    </div>
    <div id="sf_hist_box">${buildSafeMeltedHistoryHtml(inv)}</div>`;
  } else {
    sectionHtml = `${searchBarHtml}
    <div class="card safe-quick-cta">
      <span>برای انتخاب بهترین قطعات متناسب با وزن پرداختی، از ابزار هوشمند استفاده کنید.</span>
      <button type="button" class="sm pri" onclick="setSafeMeltedSection('finder')">پیشنهاد هوشمند پرداخت</button>
    </div>
    <div id="sf_lots_box">${buildSafeMeltedLotsHtml(inv)}</div>`;
  }

  return `<div class="mob-scroll">${topSummary}${subNav}${sectionHtml}</div>`;
}

function renderSafeCoinTab(sum) {
  const dp = getDisplayDecimals();
  const c = sum.coins;
  const sub = SAFE_COIN_SUB;

  const coinUnitsAll = (LEDGER_STATE.units || []).filter(u => ['cb', 'cn', 'cp'].includes(getUnitGroup(u[0])));
  const filteredUnits = sub === 'all'
    ? coinUnitsAll
    : coinUnitsAll.filter(u => getUnitGroup(u[0]) === sub);
  const firstU = filteredUnits.length ? filteredUnits[0][0] : 'cb1';
  const isFirstCp = firstU === 'cp';

  const kpiCard = `<div class="card">
    <div class="lbl">خلاصه موجودی سکه در صندوق هوشمند</div>
    <div class="kpi2 safe-kpi-grid">
      <div class="kpi2-box"><small>۱. سکه بانکی (عیار ۹۰۰)</small><b class="num">${toPersianDigits(c.cbCount)} عدد</b><small class="num">${formatNum(c.cbWeight)} گرم · ۷۵۰: ${c.cbEq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</small></div>
      <div class="kpi2-box"><small>۲. سکه غیربانکی (عیار ۹۰۰)</small><b class="num">${toPersianDigits(c.cnCount)} عدد</b><small class="num">${formatNum(c.cnWeight)} گرم · ۷۵۰: ${c.cnEq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</small></div>
      <div class="kpi2-box"><small>۳. پارسیان (عیار ۷۵۰)</small><b class="num">${formatNum(c.cpWeight)} گرم</b><small>${c.cpCount ? toPersianDigits(c.cpCount) + ' قطعه ثبت‌شده' : 'بر اساس وزن گرم'}</small></div>
      <div class="kpi2-box"><small>جمع کل طلای سکه‌ها (۷۵۰)</small><b class="num" style="color:var(--ac)">${c.totalEq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</b><small class="num">وزن کل: ${formatNum(c.totalWeight)} گرم</small></div>
    </div>
  </div>`;

  const subNav = `<div class="safe-subnav" role="tablist" aria-label="دسته‌بندی سکه">
    <button type="button" class="${sub === 'all' ? 'on' : ''}" onclick="setSafeCoinSub('all')">همه (${toPersianDigits(c.rowCount)})</button>
    <button type="button" class="${sub === 'cb' ? 'on' : ''}" onclick="setSafeCoinSub('cb')">۱. بانکی (${toPersianDigits(c.cbCount)})</button>
    <button type="button" class="${sub === 'cn' ? 'on' : ''}" onclick="setSafeCoinSub('cn')">۲. غیربانکی (${toPersianDigits(c.cnCount)})</button>
    <button type="button" class="${sub === 'cp' ? 'on' : ''}" onclick="setSafeCoinSub('cp')">۳. پارسیان (${formatNum(c.cpWeight)} گرم)</button>
  </div>`;

  const addCard = `<div class="card">
    <div class="lbl">افزودن موجودی سکه به صندوق هوشمند</div>
    <div class="duo">
      <div class="f">
        <label for="sc_u">نوع سکه *</label>
        <select id="sc_u" onchange="onSafeCoinUnitChange()">${filteredUnits.map(u => `<option value="${escapeHtml(u[0])}">${escapeHtml(u[1])} (${u[0] === 'cp' ? 'گرم' : 'عدد'})</option>`).join('')}</select>
      </div>
      <div class="f">
        <label id="sc_q_lbl" for="sc_q">${isFirstCp ? 'جمع وزن پارسیان (گرم) *' : 'تعداد سکه (عدد) *'}</label>
        <input class="n" id="sc_q" inputmode="${isFirstCp ? 'decimal' : 'numeric'}" placeholder="${isFirstCp ? 'مثلاً ۲/۵۰۰ گرم' : 'مثلاً ۵'}" oninput="formatNumericInput(this);updateSafeCoinPreview()">
      </div>
    </div>
    <div id="sc_cp_extra" style="${isFirstCp ? '' : 'display:none'}">
      <div class="duo">
        ${renderTextFieldHtml('sc_cp_c', 'تعداد قطعه پارسیان (اختیاری)', 'inputmode="numeric" placeholder="مثلاً ۵" oninput="formatNumericInput(this);syncSafeParsianTotal()"')}
        ${renderTextFieldHtml('sc_cp_uw', 'وزن هر قطعه به گرم (اختیاری)', 'inputmode="decimal" placeholder="مثلاً ۰/۵۰۰" oninput="formatNumericInput(this);syncSafeParsianTotal()"')}
      </div>
      ${renderTextFieldHtml('sc_cp_maker', 'شرکت / ضرب پارسیان (اختیاری)', 'placeholder="مثلاً پارسیان لوکس"', '')}
    </div>
    <div class="eq" id="sc_prev">عیار ثابت: ${toPersianDigits(getFixedCoinPurity(firstU) || 900)}</div>
    ${renderTextFieldHtml('sc_note', 'توضیح (اختیاری)', 'placeholder="مثلاً بانکی ۸۶ / پلمپ"', '')}
    <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeCoinItem()">ذخیره سکه در صندوق هوشمند</button>
  </div>`;

  const renderSection = (secTitle, items, emptyTxt, isCp) => `<div class="card safe-goods-cat">
    <div class="safe-goods-cat-hdr"><span>${secTitle}</span><small>${toPersianDigits(items.length)} ردیف</small></div>
    ${items.length
      ? items.map(it => {
          const meta = getUnitMeta(it.u);
          const cw = LEDGER_STATE.cw[it.u] || 0;
          const eq750 = getSafeItemEq750(it);
          const amtTxt = isCp
            ? `${formatNum(it.qty)} گرم${it.c > 0 ? ` (${toPersianDigits(it.c)} عدد × ${formatNum(it.uw || 0)} گرم)` : ''}`
            : `${toPersianDigits(it.qty)} عدد (وزن ${formatNum(Math.round(it.qty * cw * 1000) / 1000)} گرم)`;
          return `<div class="safe-good-row">
            <div style="min-width:0;flex:1">
              <div><b>${escapeHtml(meta[1])}</b>: <b class="num" style="color:var(--ac)">${amtTxt}</b></div>
              <div class="safe-piece-sub num">معادل ۷۵۰: ${eq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم · عیار ${isCp ? '۷۵۰' : '۹۰۰'}${it.maker ? ' · ' + escapeHtml(it.maker) : ''}${it.note ? ' · ' + escapeHtml(it.note) : ''}</div>
            </div>
            <div class="safe-lot-actions">
              <button type="button" class="sm" onclick="editSafeGoodQty('${escapeHtml(it.id)}')">ویرایش</button>
              <button type="button" class="sm bad" onclick="deleteSafeGoodItem('${escapeHtml(it.id)}')">حذف</button>
            </div>
          </div>`;
        }).join('')
      : `<small class="hint" style="margin:0">${emptyTxt}</small>`}
  </div>`;

  let listsHtml = '';
  if (sub === 'all' || sub === 'cb') listsHtml += renderSection('۱. سکه‌های بانکی', c.cbItems, 'سکه بانکی در صندوق هوشمند ثبت نشده است.', false);
  if (sub === 'all' || sub === 'cn') listsHtml += renderSection('۲. سکه‌های غیربانکی', c.cnItems, 'سکه غیربانکی در صندوق هوشمند ثبت نشده است.', false);
  if (sub === 'all' || sub === 'cp') listsHtml += renderSection('۳. سکه‌های پارسیان', c.cpItems, 'سکه پارسیان در صندوق هوشمند ثبت نشده است.', true);

  return `<div class="mob-scroll">${kpiCard}${subNav}${addCard}${listsHtml}</div>`;
}

function renderSafeBullionTab(sum) {
  const dp = getDisplayDecimals();
  const b = sum.bullions;
  const presets = (typeof GOLD_BAR_PRESETS !== 'undefined' && Array.isArray(GOLD_BAR_PRESETS)) ? GOLD_BAR_PRESETS : [1, 2.5, 5, 10, 50, 100, 250, 500, 1000];

  const kpiCard = `<div class="card">
    <div class="lbl">خلاصه موجودی شمش طلا در صندوق هوشمند</div>
    <div class="kpi2 safe-kpi-grid">
      <div class="kpi2-box"><small>تعداد کل شمش</small><b class="num">${toPersianDigits(b.count)} عدد</b><small>${toPersianDigits(b.rowCount)} ردیف ثبت‌شده</small></div>
      <div class="kpi2-box"><small>جمع وزن ترازو</small><b class="num">${formatNum(b.totalScaleW)} گرم</b><small class="num">معادل ۷۵۰: ${b.totalEq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</small></div>
    </div>
  </div>`;

  const addCard = `<div class="card">
    <div class="lbl">افزودن شمش طلا به صندوق هوشمند</div>
    <div class="safe-preset-row">
      ${presets.map(pw => `<button type="button" class="chip safe-sb-preset" data-w="${pw}" onclick="setSafeBullionWeightPreset(${pw})">${pw === 1000 ? '۱ کیلو' : pw === 31.103 ? '۱ اونس (۳۱٫۱۰۳)' : formatNum(pw) + ' گرم'}</button>`).join('')}
    </div>
    <div class="duo">
      ${renderTextFieldHtml('sb_w', 'وزن هر شمش (گرم) *', 'inputmode="decimal" placeholder="مثلاً ۱۰۰ یا ۳۱/۱۰۳" oninput="formatNumericInput(this);updateSafeBullionPreview()"')}
      ${renderTextFieldHtml('sb_c', 'تعداد شمش *', 'inputmode="numeric" value="1" placeholder="مثلاً ۱" oninput="formatNumericInput(this);updateSafeBullionPreview()"')}
      ${renderTextFieldHtml('sb_k', 'عیار شمش *', 'inputmode="decimal" placeholder="مثلاً ۹۹۵ یا ۹۹۹/۹" oninput="formatNumericInput(this);updateSafeBullionPreview()"')}
      ${renderTextFieldHtml('sb_maker', 'شرکت سازنده شمش *', 'list="dl_gold_bar_makers" placeholder="مثلاً پمپ سوئیس / اماراتی"', '')}
    </div>
    ${buildGoldBarMakersDatalistHtml('dl_gold_bar_makers')}
    <div class="eq" id="sb_eq_prev"></div>
    ${renderTextFieldHtml('sb_note', 'شماره سریال / توضیح (اختیاری)', 'placeholder="مثلاً شماره سریال / پلمپ"', '')}
    <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeBullionItem()">افزودن شمش به صندوق هوشمند</button>
  </div>`;

  const listCard = `<div class="card">
    <div class="lbl">شمش‌های موجود (${toPersianDigits(b.rowCount)} ردیف)</div>
    ${b.items.length
      ? `<div class="safe-piece-list">${b.items.map(it => {
          const cnt = Math.max(1, Math.round(+it.c || 1));
          const totW = Math.round(cnt * it.w * 1000) / 1000;
          const eq = calcMeltedEq750(totW, it.k);
          return `<div class="safe-piece-item">
            <div class="safe-piece-top">
              <span><b>${escapeHtml(it.maker || 'شمش بدون نام سازنده')}</b></span>
              <b class="num" style="color:var(--ac)">${toPersianDigits(cnt)} × ${formatNum(it.w)} گرم</b>
            </div>
            <div class="safe-piece-sub num">وزن کل: ${formatNum(totW)} گرم · عیار ${toPersianDigits(it.k)} · معادل ۷۵۰: ${eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم${it.note ? ' · ' + escapeHtml(it.note) : ''}</div>
            <div class="safe-lot-actions">
              <button type="button" class="sm" onclick="editSafeBullionItem('${escapeHtml(it.id)}')">ویرایش</button>
              <button type="button" class="sm bad" onclick="deleteSafeBullionItem('${escapeHtml(it.id)}')">حذف</button>
            </div>
          </div>`;
        }).join('')}</div>`
      : '<small class="hint">هنوز شمشی در صندوق هوشمند ثبت نشده است. وزن، عیار و شرکت سازنده شمش را از فرم بالا وارد کنید.</small>'}
  </div>`;

  return `<div class="mob-scroll">${kpiCard}${addCard}${listCard}</div>`;
}

function renderSafeMiscTab(sum) {
  const dp = getDisplayDecimals();
  const m = sum.misc;
  const gp = computeSafeProfitLedgers().gold;
  const sub = SAFE_MISC_SUB === 'profit' ? 'profit' : 'stock';
  const fmtGSign = g => {
    if (!Number.isFinite(g) || Math.abs(g) < 0.0005) return '۰ گرم ۷۵۰';
    return `\u2066${g > 0 ? '+' : '−'}${formatNum(Math.abs(g))}\u2069 گرم ۷۵۰`;
  };
  const fmtIrrSign = v => {
    const rv = roundMoneyByCurrency(v);
    const sig = isSignificantMoney(v);
    return `\u2066${sig ? (rv > 0 ? '+' : '−') : ''}${formatUnitAmount(rv, 'irr')}\u2069`;
  };
  const netCls = Math.abs(gp.netEq750) < 0.0005 ? '' : (gp.netEq750 > 0 ? 'd' : 'c');

  const kpiCard = `<div class="card">
    <div class="lbl">خلاصه بخش طلا در صندوق هوشمند</div>
    <div class="kpi2 safe-kpi-grid">
      <div class="kpi2-box"><small>جمع وزن ترازو</small><b class="num">${formatNum(m.totalScaleW)} گرم</b><small>${toPersianDigits(m.count)} ردیف موجودی</small></div>
      <div class="kpi2-box"><small>جمع معادل ۷۵۰ موجودی</small><b class="num" style="color:var(--ac)">${m.totalEq750.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</b></div>
      <div class="kpi2-box" style="cursor:pointer" onclick="setSafeMiscSub('profit')"><small>جمع کل سود وزنی (۷۵۰)</small><b class="num ${netCls}">${fmtGSign(gp.netEq750)}</b><small>${toPersianDigits(gp.count)} معامله سود/زیان</small></div>
    </div>
  </div>`;

  const subNav = `<div class="safe-subnav" role="tablist" aria-label="زیربخش‌های طلا">
    <button type="button" class="${sub === 'stock' ? 'on' : ''}" onclick="setSafeMiscSub('stock')">موجودی طلا (${toPersianDigits(m.count)})</button>
    <button type="button" class="${sub === 'profit' ? 'on' : ''}" onclick="setSafeMiscSub('profit')">سود (${toPersianDigits(gp.count)})</button>
  </div>`;

  if (sub === 'profit') {
    const profSummary = `<div class="card">
      <div class="lbl">جمع‌بندی سود و زیان وزنی معاملات (گرم طلای ۷۵۰)</div>
      <div class="kpi2 safe-kpi-grid">
        <div class="kpi2-box"><small>جمع کل خالص سود وزنی</small><b class="num ${netCls}">${fmtGSign(gp.netEq750)}</b></div>
        <div class="kpi2-box"><small>مجموع سودها (+)</small><b class="num d">${fmtGSign(gp.gainEq750)}</b></div>
        <div class="kpi2-box"><small>مجموع زیان‌ها (−)</small><b class="num c">${gp.lossEq750 > 0 ? fmtGSign(-gp.lossEq750) : '۰ گرم ۷۵۰'}</b></div>
        <div class="kpi2-box"><small>تعداد رویداد سود/زیان</small><b class="num">${toPersianDigits(gp.count)} مورد</b></div>
      </div>
    </div>`;

    const profList = `<div class="card">
      <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">تاریخچه سودهای وزنی طلا (${toPersianDigits(gp.count)})</div><small>ثبت خودکار پس از هر معامله (جدیدترین بالا)</small></div>
      ${gp.entries.length
        ? gp.entries.slice().reverse().map(e => {
            const cls = e.goldEq750 > 0 ? 'd' : 'c';
            const rateTxt = e.mazanehIrr > 0
              ? `مظنه ${formatUnitAmount(e.mazanehIrr, 'irr')}`
              : `فی ${formatUnitAmount(e.rateIrr, 'irr')}`;
            return `<div class="safe-good-row">
              <div style="min-width:0;flex:1">
                <div><button type="button" class="link-btn" onclick="navigateTo('person',${e.pid})">${escapeHtml(e.personName)}</button> · <small>${escapeHtml(e.kindLabel)} ${escapeHtml(e.unitName)}</small></div>
                <div class="safe-piece-sub num">${toPersianDigits(e.dateIso)} · سند ${escapeHtml(e.doc)} · ${escapeHtml(e.qtyFmt)} (${rateTxt})</div>
                <div class="safe-piece-sub">${escapeHtml(e.reasonLabel)}${isSignificantMoney(e.irrEq) ? ` · معادل ${fmtIrrSign(e.irrEq)}` : ''}</div>
              </div>
              <div class="num ${cls}" style="text-align:left;white-space:nowrap"><b>${fmtGSign(e.goldEq750)}</b></div>
            </div>`;
          }).join('')
        : '<small class="hint">هنوز سود یا زیان وزنی ثبت نشده است. پس از ثبت معاملات خرید/فروش یا دوطرفه متغیر، تمام سودهای وزنی به‌صورت خودکار اینجا ذخیره و جمع‌بندی می‌شوند.</small>'}
    </div>`;

    return `<div class="mob-scroll">${kpiCard}${subNav}${profSummary}${profList}</div>`;
  }

  const addCard = `<div class="card">
    <div class="lbl">افزودن طلا به صندوق هوشمند</div>
    <div class="duo">
      ${renderTextFieldHtml('smisc_w', 'وزن طلا (گرم) *', 'inputmode="decimal" placeholder="مثلاً ۱۸۵/۵۰۰" oninput="formatNumericInput(this);updateSafeMiscPreview()"')}
      ${renderTextFieldHtml('smisc_k', 'عیار (اختیاری — پیش‌فرض ۷۵۰)', 'inputmode="decimal" placeholder="مثلاً ۷۵۰ یا ۷۴۰" oninput="formatNumericInput(this);updateSafeMiscPreview()"')}
    </div>
    <div class="eq" id="smisc_eq_prev"></div>
    ${renderTextFieldHtml('smisc_note', 'توضیح (اختیاری)', 'placeholder="مثلاً طلای شکسته / مستعمل / ویترین"', '')}
    <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeMiscGoldItem()">ذخیره طلا</button>
  </div>`;

  const listCard = `<div class="card">
    <div class="lbl">اقلام طلا (${toPersianDigits(m.count)})</div>
    ${m.items.length
      ? m.items.map(it => {
          const effK = (+it.k >= 100 && +it.k <= 1000) ? +it.k : 750;
          const eq = getSafeItemEq750(it);
          return `<div class="safe-good-row">
            <div style="min-width:0;flex:1">
              <div><b>${escapeHtml(it.note || 'طلا')}</b>: <b class="num" style="color:var(--ac)">${formatNum(it.qty)} گرم</b></div>
              <div class="safe-piece-sub num">عیار ${toPersianDigits(effK)} · معادل ۷۵۰: ${eq.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</div>
            </div>
            <div class="safe-lot-actions">
              <button type="button" class="sm" onclick="editSafeGoodQty('${escapeHtml(it.id)}')">ویرایش</button>
              <button type="button" class="sm bad" onclick="deleteSafeGoodItem('${escapeHtml(it.id)}')">حذف</button>
            </div>
          </div>`;
        }).join('')
      : '<small class="hint">موردی برای موجودی طلا ثبت نشده است.</small>'}
  </div>`;

  return `<div class="mob-scroll">${kpiCard}${subNav}${addCard}${listCard}</div>`;
}

function renderSafeSilverTab(sum) {
  const dp = getDisplayDecimals();
  const s = sum.silver;
  const sub = SAFE_SILVER_SUB;
  const activeU = sub === 'all' ? 'agb' : sub;
  const brands = (typeof SILVER_BAR_BRANDS !== 'undefined' && Array.isArray(SILVER_BAR_BRANDS)) ? SILVER_BAR_BRANDS : [];
  const barPresets = (typeof SILVER_BAR_PRESETS !== 'undefined' && Array.isArray(SILVER_BAR_PRESETS)) ? SILVER_BAR_PRESETS : [100, 250, 500, 1000];

  const kpiCard = `<div class="card">
    <div class="lbl">خلاصه موجودی نقره در صندوق هوشمند</div>
    <div class="kpi2 safe-kpi-grid">
      <div class="kpi2-box"><small>شمش نقره (۹۹۹)</small><b class="num">${formatNum(s.agbW)} گرم</b><small>${s.agbCount ? toPersianDigits(s.agbCount) + ' شمش' : toPersianDigits(s.agbItems.length) + ' ردیف'}</small></div>
      <div class="kpi2-box"><small>ساچمه نقره (۹۹۹)</small><b class="num">${formatNum(s.agW)} گرم</b><small class="num">معادل ۹۹۹: ${formatNum(s.agEq999)} گرم</small></div>
      <div class="kpi2-box"><small>نقره متفرقه (۹۲۵)</small><b class="num">${formatNum(s.agmW)} گرم</b><small class="num">معادل ۹۹۹: ${formatNum(s.agmEq999)} گرم</small></div>
      <div class="kpi2-box"><small>جمع کل معادل ۹۹۹</small><b class="num" style="color:var(--ac)">${s.totalEq999.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم</b><small class="num">وزن ترازو: ${formatNum(s.totalScaleW)} گرم</small></div>
    </div>
  </div>`;

  const subNav = `<div class="safe-subnav" role="tablist" aria-label="انواع نقره">
    <button type="button" class="${sub === 'all' ? 'on' : ''}" onclick="setSafeSilverSub('all')">همه (${toPersianDigits(s.rowCount)})</button>
    <button type="button" class="${sub === 'agb' ? 'on' : ''}" onclick="setSafeSilverSub('agb')">شمش (${formatNum(s.agbW)} گرم)</button>
    <button type="button" class="${sub === 'ag' ? 'on' : ''}" onclick="setSafeSilverSub('ag')">ساچمه (${formatNum(s.agW)} گرم)</button>
    <button type="button" class="${sub === 'agm' ? 'on' : ''}" onclick="setSafeSilverSub('agm')">متفرقه (${formatNum(s.agmW)} گرم)</button>
  </div>`;

  const addCard = `<div class="card">
    <div class="lbl">افزودن موجودی نقره به صندوق هوشمند</div>
    <div class="f">
      <label for="ssv_u">نوع نقره *</label>
      <select id="ssv_u" onchange="onSafeSilverUnitChange()">
        <option value="agb"${activeU === 'agb' ? ' selected' : ''}>شمش نقره (۹۹۹)</option>
        <option value="ag"${activeU === 'ag' ? ' selected' : ''}>ساچمه / آبشده نقره (۹۹۹)</option>
        <option value="agm"${activeU === 'agm' ? ' selected' : ''}>نقره متفرقه (۹۲۵)</option>
      </select>
    </div>
    <div id="ssv_bar_fields" style="${activeU === 'agb' ? '' : 'display:none'}">
      <div class="safe-preset-row">
        ${barPresets.map(pw => `<button type="button" class="chip safe-ssv-preset" data-w="${pw}" onclick="setSafeSilverBarPreset(${pw})">${pw === 1000 ? '۱ کیلو' : toPersianDigits(pw) + ' گرم'}</button>`).join('')}
      </div>
      <div class="duo">
        ${renderTextFieldHtml('ssv_bw', 'وزن هر شمش (گرم) *', 'inputmode="decimal" placeholder="مثلاً ۲۵۰ یا ۱۰۰۰" oninput="formatNumericInput(this);updateSafeSilverPreview()"')}
        ${renderTextFieldHtml('ssv_bc', 'تعداد *', 'inputmode="numeric" value="1" placeholder="مثلاً ۲" oninput="formatNumericInput(this);updateSafeSilverPreview()"')}
      </div>
      ${renderTextFieldHtml('ssv_maker', 'شرکت سازنده / برند (اختیاری)', 'list="dl_safe_sv_brands" placeholder="مثلاً اماراتی / نادر ترک"', '')}
      <datalist id="dl_safe_sv_brands">${brands.map(b => `<option value="${escapeHtml(b)}"></option>`).join('')}</datalist>
    </div>
    <div id="ssv_weight_fields" style="${activeU === 'agb' ? 'display:none' : ''}">
      <div class="duo">
        ${renderTextFieldHtml('ssv_w', 'وزن نقره (گرم) *', 'inputmode="decimal" placeholder="مثلاً ۵۰۰" oninput="formatNumericInput(this);updateSafeSilverPreview()"')}
        ${renderTextFieldHtml('ssv_k', 'عیار (اختیاری)', `inputmode="decimal" placeholder="${activeU === 'agm' ? 'پیش‌فرض ۹۲۵' : 'پیش‌فرض ۹۹۹'}" oninput="formatNumericInput(this);updateSafeSilverPreview()"`, '')}
      </div>
    </div>
    <div class="eq" id="ssv_prev"></div>
    ${renderTextFieldHtml('ssv_note', 'توضیح (اختیاری)', 'placeholder="مثلاً بسته پلمپ / آبشده نقره"', '')}
    <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeSilverItem()">ذخیره نقره در صندوق هوشمند</button>
  </div>`;

  const renderSilverSec = (title, items, emptyTxt, defK) => `<div class="card safe-goods-cat">
    <div class="safe-goods-cat-hdr"><span>${title}</span><small>${toPersianDigits(items.length)} ردیف</small></div>
    ${items.length
      ? items.map(it => {
          const effK = (+it.k >= 100 && +it.k <= 1000) ? +it.k : defK;
          const eq999 = getSafeSilverItemEq999(it);
          const barMeta = (it.u === 'agb' && it.c > 0 && it.uw > 0)
            ? ` (${toPersianDigits(it.c)} شمش ${it.uw === 1000 ? '۱ کیلویی' : formatNum(it.uw) + ' گرمی'})`
            : '';
          return `<div class="safe-good-row">
            <div style="min-width:0;flex:1">
              <div><b>${escapeHtml(getUnitMeta(it.u)[1])}</b>: <b class="num" style="color:var(--ac)">${formatNum(it.qty)} گرم</b><small class="num">${barMeta}</small></div>
              <div class="safe-piece-sub num">عیار ${toPersianDigits(effK)} · معادل ۹۹۹: ${eq999.toLocaleString('fa-IR', { minimumFractionDigits: dp, maximumFractionDigits: dp })} گرم${it.maker ? ' · برند ' + escapeHtml(it.maker) : ''}${it.note ? ' · ' + escapeHtml(it.note) : ''}</div>
            </div>
            <div class="safe-lot-actions">
              <button type="button" class="sm" onclick="editSafeGoodQty('${escapeHtml(it.id)}')">ویرایش</button>
              <button type="button" class="sm bad" onclick="deleteSafeGoodItem('${escapeHtml(it.id)}')">حذف</button>
            </div>
          </div>`;
        }).join('')
      : `<small class="hint" style="margin:0">${emptyTxt}</small>`}
  </div>`;

  let listsHtml = '';
  if (sub === 'all' || sub === 'agb') listsHtml += renderSilverSec('شمش نقره (۹۹۹)', s.agbItems, 'شمش نقره‌ای ثبت نشده است.', 999);
  if (sub === 'all' || sub === 'ag') listsHtml += renderSilverSec('ساچمه / آبشده نقره (۹۹۹)', s.agItems, 'ساچمه نقره‌ای ثبت نشده است.', 999);
  if (sub === 'all' || sub === 'agm') listsHtml += renderSilverSec('نقره متفرقه (۹۲۵)', s.agmItems, 'نقره متفرقه‌ای ثبت نشده است.', 925);

  return `<div class="mob-scroll">${kpiCard}${subNav}${addCard}${listsHtml}</div>`;
}

function renderSafeFxTab(sum) {
  const fx = sum.fx;
  const fxUnits = (LEDGER_STATE.units || []).filter(u => getUnitGroup(u[0]) === 'm');

  const kpiCard = `<div class="card">
    <div class="lbl">خلاصه موجودی ارز در صندوق هوشمند</div>
    ${fx.byUnit.length
      ? `<div class="kpi2 safe-kpi-grid">${fx.byUnit.map(x => `<div class="kpi2-box"><small>${escapeHtml(x.name)}</small><b class="num" style="color:var(--ac)">${formatUnitAmount(Math.round(x.total * (10 ** getUnitMeta(x.u)[3])), x.u)}</b></div>`).join('')}</div>`
      : '<small class="hint" style="margin:0">هنوز ارزی در صندوق هوشمند ثبت نشده است.</small>'}
  </div>`;

  const addCard = `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">افزودن موجودی ارز به صندوق هوشمند</div>
      <button type="button" class="sm" onclick="SETTINGS_TAB='rates';navigateTo('set')">مدیریت ارزها در تنظیمات</button>
    </div>
    <div class="duo">
      <div class="f">
        <label for="sfx_u">نوع ارز *</label>
        <select id="sfx_u">${fxUnits.map(u => `<option value="${escapeHtml(u[0])}">${escapeHtml(u[1])}</option>`).join('')}</select>
      </div>
      ${renderTextFieldHtml('sfx_q', 'مبلغ / مقدار *', 'inputmode="decimal" placeholder="مثلاً ۱۵۰۰" oninput="formatNumericInput(this)"')}
    </div>
    ${renderTextFieldHtml('sfx_note', 'توضیح (اختیاری)', 'placeholder="مثلاً اسکناس درشت / صندوق ارزی"', '')}
    <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeFxItem()">ذخیره ارز در صندوق هوشمند</button>
  </div>`;

  const listCard = `<div class="card">
    <div class="lbl">اقلام ارزی ثبت‌شده (${toPersianDigits(fx.count)})</div>
    ${fx.items.length
      ? fx.items.map(it => `<div class="safe-good-row">
          <div style="min-width:0;flex:1">
            <div><b>${escapeHtml(getUnitMeta(it.u)[1])}</b>: <b class="num" style="color:var(--ac)">${formatUnitAmount(Math.round(it.qty * (10 ** getUnitMeta(it.u)[3])), it.u)}</b></div>
            ${it.note ? `<div class="safe-piece-sub">${escapeHtml(it.note)}</div>` : ''}
          </div>
          <div class="safe-lot-actions">
            <button type="button" class="sm" onclick="editSafeGoodQty('${escapeHtml(it.id)}')">ویرایش</button>
            <button type="button" class="sm bad" onclick="deleteSafeGoodItem('${escapeHtml(it.id)}')">حذف</button>
          </div>
        </div>`).join('')
      : '<small class="hint">هنوز موجودی ارزی ثبت نشده است.</small>'}
  </div>`;

  return `<div class="mob-scroll">${kpiCard}${addCard}${listCard}</div>`;
}

function renderSafeCashTab(sum) {
  const ch = sum.cash;
  const mp = computeSafeProfitLedgers().money;
  const sub = SAFE_CASH_SUB === 'profit' ? 'profit' : 'stock';
  const fmtIrrSign = v => {
    const rv = roundMoneyByCurrency(v);
    const sig = isSignificantMoney(v);
    return `\u2066${sig ? (rv > 0 ? '+' : '−') : ''}${formatUnitAmount(rv, 'irr')}\u2069`;
  };
  const fmtGSign = g => (g != null && Number.isFinite(g) && Math.abs(g) >= 0.0005)
    ? `\u2066${g > 0 ? '+' : '−'}${formatNum(Math.abs(g))}\u2069 گرم ۷۵۰`
    : '';
  const netCls = !isSignificantMoney(mp.netIrr) ? '' : (mp.netIrr > 0 ? 'd' : 'c');

  const kpiCard = `<div class="card">
    <div class="lbl">خلاصه بخش پول در صندوق هوشمند</div>
    <div class="kpi2 safe-kpi-grid">
      <div class="kpi2-box"><small>جمع کل پول نقد</small><b class="num d">${formatUnitAmount(ch.totalRial, 'irr')}</b><small>${toPersianDigits(ch.count)} ردیف موجودی</small></div>
      <div class="kpi2-box" style="cursor:pointer" onclick="setSafeCashSub('profit')"><small>جمع کل سود پولی</small><b class="num ${netCls}">${fmtIrrSign(mp.netIrr)}</b><small>${toPersianDigits(mp.count)} معامله سود/زیان</small></div>
    </div>
  </div>`;

  const subNav = `<div class="safe-subnav" role="tablist" aria-label="زیربخش‌های پول">
    <button type="button" class="${sub === 'stock' ? 'on' : ''}" onclick="setSafeCashSub('stock')">موجودی پول نقد (${toPersianDigits(ch.count)})</button>
    <button type="button" class="${sub === 'profit' ? 'on' : ''}" onclick="setSafeCashSub('profit')">سود (${toPersianDigits(mp.count)})</button>
  </div>`;

  if (sub === 'profit') {
    const profSummary = `<div class="card">
      <div class="lbl">جمع‌بندی سود و زیان پولی معاملات (${getCurrencyName()})</div>
      <div class="kpi2 safe-kpi-grid">
        <div class="kpi2-box"><small>جمع کل خالص سود پولی</small><b class="num ${netCls}">${fmtIrrSign(mp.netIrr)}</b></div>
        <div class="kpi2-box"><small>مجموع سودها (+)</small><b class="num d">${fmtIrrSign(mp.gainIrr)}</b></div>
        <div class="kpi2-box"><small>مجموع زیان‌ها (−)</small><b class="num c">${mp.lossIrr > 0 ? fmtIrrSign(-mp.lossIrr) : formatUnitAmount(0, 'irr')}</b></div>
        <div class="kpi2-box"><small>تعداد رویداد سود/زیان</small><b class="num">${toPersianDigits(mp.count)} مورد</b></div>
      </div>
    </div>`;

    const profList = `<div class="card">
      <div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">تاریخچه سودهای پولی (${toPersianDigits(mp.count)})</div><small>ثبت خودکار پس از هر معامله (جدیدترین بالا)</small></div>
      ${mp.entries.length
        ? mp.entries.slice().reverse().map(e => {
            const cls = e.deltaIrr > 0 ? 'd' : 'c';
            const gSub = fmtGSign(e.goldEq750);
            const rateTxt = e.mazanehIrr > 0
              ? `مظنه ${formatUnitAmount(e.mazanehIrr, 'irr')}`
              : `فی ${formatUnitAmount(e.rateIrr, 'irr')}`;
            return `<div class="safe-good-row">
              <div style="min-width:0;flex:1">
                <div><button type="button" class="link-btn" onclick="navigateTo('person',${e.pid})">${escapeHtml(e.personName)}</button> · <small>${escapeHtml(e.kindLabel)} ${escapeHtml(e.unitName)}</small></div>
                <div class="safe-piece-sub num">${toPersianDigits(e.dateIso)} · سند ${escapeHtml(e.doc)} · ${escapeHtml(e.qtyFmt)} (${rateTxt})</div>
                <div class="safe-piece-sub">${escapeHtml(e.reasonLabel)}${gSub ? ` · معادل ${gSub}` : ''}</div>
              </div>
              <div class="num ${cls}" style="text-align:left;white-space:nowrap"><b>${fmtIrrSign(e.deltaIrr)}</b></div>
            </div>`;
          }).join('')
        : '<small class="hint">هنوز سود یا زیان پولی ثبت نشده است. پس از بسته شدن معاملات خرید، فروش یا تبدیل، تمامی سودها و زیان‌های ریالی به‌صورت خودکار اینجا ثبت و جمع‌بندی می‌شوند.</small>'}
    </div>`;

    return `<div class="mob-scroll">${kpiCard}${subNav}${profSummary}${profList}</div>`;
  }

  const addCard = `<div class="card">
    <div class="lbl">افزودن موجودی پول نقد (${getCurrencyName()})</div>
    ${renderMoneyFieldHtml('scash_q', 'مبلغ نقد *', 'placeholder="مثال: ۵۰۰۰۰۰۰۰"')}
    <div class="safe-preset-row">
      ${['صندوق مغازه', 'صندوق هوشمند', 'حساب بانکی'].map(lbl => `<button type="button" class="chip" onclick="setSafeCashNotePreset('${lbl}')">${lbl}</button>`).join('')}
    </div>
    ${renderTextFieldHtml('scash_note', 'محل نگهداری / توضیح (اختیاری)', 'placeholder="مثلاً صندوق مغازه / صندوق هوشمند"', '')}
    <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeCashItem()">ذخیره پول نقد</button>
  </div>`;

  const listCard = `<div class="card">
    <div class="lbl">ردیف‌های پول نقد ثبت‌شده (${toPersianDigits(ch.count)})</div>
    ${ch.items.length
      ? ch.items.map(it => `<div class="safe-good-row">
          <div style="min-width:0;flex:1">
            <div><b>${escapeHtml(it.note || 'پول نقد (صندوق)')}</b>: <b class="num d">${formatUnitAmount(it.qty, 'irr')}</b></div>
          </div>
          <div class="safe-lot-actions">
            <button type="button" class="sm" onclick="editSafeGoodQty('${escapeHtml(it.id)}')">ویرایش</button>
            <button type="button" class="sm bad" onclick="deleteSafeGoodItem('${escapeHtml(it.id)}')">حذف</button>
          </div>
        </div>`).join('')
      : '<small class="hint">هنوز موجودی نقدی در صندوق هوشمند ثبت نشده است.</small>'}
  </div>`;

  return `<div class="mob-scroll">${kpiCard}${subNav}${addCard}${listCard}</div>`;
}

function renderSafeView() {
  SAFE_TAB = normalizeSafeTabKey(SAFE_TAB);
  const sum = computeSafeInventorySummary();
  const inv = sum.inv;

  const tabDefs = [
    ['overview', 'موجودی کل'],
    ['melted', `آبشده (${toPersianDigits(inv.totals.pieceCount)})`],
    ['coin', `سکه (${toPersianDigits(sum.coins.rowCount)})`],
    ['bullion', `شمش (${toPersianDigits(sum.bullions.count)})`],
    ['misc', `طلا (${toPersianDigits(sum.misc.count)})`],
    ['silver', `نقره (${toPersianDigits(sum.silver.rowCount)})`],
    ['fx', `ارز (${toPersianDigits(sum.fx.byUnit.length)})`],
    ['cash', `پول (${toPersianDigits(sum.cash.count)})`]
  ];

  const tabs = `<div class="subtabs safe-tabs" role="tablist" aria-label="بخش‌های صندوق هوشمند">${tabDefs.map(([k, lbl]) =>
    `<button type="button" class="${SAFE_TAB === k ? 'on' : ''}" onclick="setSafeTab('${k}')">${lbl}</button>`
  ).join('')}</div>`;

  let body = '';
  if (SAFE_TAB === 'melted') body = renderSafeMeltedTab(inv);
  else if (SAFE_TAB === 'coin') body = renderSafeCoinTab(sum);
  else if (SAFE_TAB === 'bullion') body = renderSafeBullionTab(sum);
  else if (SAFE_TAB === 'misc') body = renderSafeMiscTab(sum);
  else if (SAFE_TAB === 'silver') body = renderSafeSilverTab(sum);
  else if (SAFE_TAB === 'fx') body = renderSafeFxTab(sum);
  else if (SAFE_TAB === 'cash') body = renderSafeCashTab(sum);
  else body = renderSafeOverviewTab(sum);

  return `<div class="mob-pane"><div class="top"><h2>صندوق هوشمند</h2></div>${tabs}${body}</div>`;
}
