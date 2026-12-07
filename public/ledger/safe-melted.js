// ================= گاوصندوق هوشمند، رهگیری آبشده (انگ + آزمایشگاه) و پیشنهاد ترکیب =================
let SAFE_TAB = 'melted';
let SAFE_SEARCH_Q = '';
let SAFE_ONLY_IN_STOCK = true;
let SAFE_FINDER_TARGET = '';
let SAFE_FINDER_NO_OVER = false;
let SAFE_LAST_COMBOS = [];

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
      }));
  }
  if (t.d.g && +t.d.g.w > 0 && +t.d.g.k > 0) {
    const adjList = adjByTxId && adjByTxId.get(t.id);
    const effG = (adjList && adjList.length) ? adjList[adjList.length - 1].d.g : t.d.g;
    return [{
      w: Math.round(+effG.w * 1000) / 1000,
      k: Math.round(+effG.k * 100) / 100,
      st: normalizeEngStamp(effG.st),
      lab: normalizeLabName(effG.lab),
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
    lot.history.push({
      type: meta.src === 'safe' ? 'safe' : 'recv',
      ts: meta.ts || 0,
      pid: meta.pid || 0,
      doc: meta.doc || '',
      txId: meta.txId || 0,
      safeId: meta.safeId || '',
      w: p.w,
      k: p.k,
      eq: p.eq,
      note: meta.note || ''
    });
  };

  const applyOutPiece = (p, meta) => {
    const lot = getOrCreateLot(p.st, p.lab);
    if (!lot.karats.includes(p.k)) lot.karats.push(p.k);
    lot.outCount += 1;
    lot.outScaleW = Math.round((lot.outScaleW + p.w) * 1000) / 1000;
    lot.outEq750 = Math.round((lot.outEq750 + p.eq) * 1000) / 1000;
    if (meta.ts > lot.lastTs) lot.lastTs = meta.ts;
    lot.history.push({
      type: 'pay',
      ts: meta.ts || 0,
      pid: meta.pid || 0,
      doc: meta.doc || '',
      txId: meta.txId || 0,
      w: p.w,
      k: p.k,
      eq: p.eq,
      note: meta.note || ''
    });

    // ۱) اولویت با تطبیق دقیق وزن ترازو (و عیار همسان)
    let exactIdx = lot.pieces.findIndex(x => Math.abs(x.w - p.w) < 0.005 && Math.abs(x.k - p.k) < 0.5);
    if (exactIdx < 0) exactIdx = lot.pieces.findIndex(x => Math.abs(x.w - p.w) < 0.005);
    if (exactIdx >= 0) {
      lot.pieces.splice(exactIdx, 1);
      return;
    }

    // ۲) در صورت برش بخشی از یک قطعه بزرگ‌تر، از کوچک‌ترین قطعه بزرگ‌تر کسر کن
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

    // ۳) در غیر این صورت به‌صورت FIFO از قطعات موجود همان انگ+آزمایشگاه کسر کن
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

  // ابتدا موجودی دستی گاوصندوق (موجودی اولیه/فیزیکی)
  safeMelted.slice().sort((a, b) => (a.ts || 0) - (b.ts || 0)).forEach(p => {
    if (!p || !(p.w > 0) || !(p.k > 0)) return;
    addInPiece({
      w: Math.round(+p.w * 1000) / 1000,
      k: Math.round(+p.k * 100) / 100,
      st: normalizeEngStamp(p.st),
      lab: normalizeLabName(p.lab),
      eq: calcMeltedEq750(p.w, p.k)
    }, { src: 'safe', safeId: p.id, ts: p.ts || 0, note: p.note || '' });
  });

  // سپس تراکنش‌های دریافت و پرداخت آبشده به ترتیب زمانی
  const meltedTxs = txs
    .filter(t => t && !t.void && t.u === 'g' && !(t.d && t.d.adj) && (t.k === 'recv' || t.k === 'pay'))
    .sort((a, b) => a.t - b.t || a.id - b.id);

  meltedTxs.forEach(t => {
    const pieces = getTxMeltedPieces(t, adjByTxId);
    if (!pieces.length) return;
    const isRecv = t.k === 'recv' || t.v < 0;
    const meta = {
      src: 'tx',
      txId: t.id,
      doc: typeof formatTxDocNumber === 'function' ? formatTxDocNumber(t) : (t.doc || ''),
      pid: t.p,
      ts: t.t,
      note: t.n || ''
    };
    pieces.forEach(p => {
      if (isRecv) addInPiece(p, meta);
      else applyOutPiece(p, meta);
    });
  });

  const lots = [];
  const availablePieces = [];
  let totalScaleW = 0;
  let totalEq750 = 0;
  let activeLotCount = 0;

  lotsMap.forEach(lot => {
    const availScale = Math.round(lot.pieces.reduce((s, p) => s + p.w, 0) * 1000) / 1000;
    const availEq = Math.round(lot.pieces.reduce((s, p) => s + p.eq, 0) * 1000) / 1000;
    lot.remCount = lot.pieces.length;
    lot.remScaleW = Math.round((availScale - lot.unmatchedOutW) * 1000) / 1000;
    lot.remEq750 = Math.round((availEq - lot.unmatchedOutEq) * 1000) / 1000;
    lot.history.sort((a, b) => (b.ts || 0) - (a.ts || 0));
    if (lot.remCount > 0) {
      activeLotCount += 1;
      totalScaleW = Math.round((totalScaleW + availScale) * 1000) / 1000;
      totalEq750 = Math.round((totalEq750 + availEq) * 1000) / 1000;
      lot.pieces.forEach(p => availablePieces.push(p));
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

  return {
    lots,
    availablePieces,
    totals: {
      lotCount: lots.length,
      activeLotCount,
      pieceCount: availablePieces.length,
      totalScaleW,
      totalEq750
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
    // جستجوی دقیق Branch-and-Bound با هرس سریع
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
      // اگر از هدف عبور کردیم و بدتر از بدترین نتیجه برتر هستیم، هرس کن
      if (curSum >= targetMg) {
        if (noOver || (curSum - targetMg) > worstDiff) return;
        // افزودن قطعات بیشتر فقط اختلاف را بزرگ‌تر می‌کند
        return;
      }
      // اگر حتی با جمع تمام قطعات باقی‌مانده به بازه هدف نمی‌رسیم، هرس کن
      if (curSum + suffix[idx] < targetMg - worstDiff) return;

      // شاخه انتخاب قطعه idx
      const nextSum = curSum + items[idx].eqMg;
      if (!noOver || nextSum <= targetMg) {
        chosen.push(idx);
        dfs(idx + 1, nextSum);
        chosen.pop();
      }
      // شاخه عدم انتخاب قطعه idx
      dfs(idx + 1, curSum);
    };
    dfs(0, 0);
  } else {
    // برای تعداد خیلی زیاد قطعه (> ۲۲): Beam Search روی مجموع‌های نزدیک به هدف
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
      // نگهداری متنوع‌ترین و نزدیک‌ترین حالت‌ها به هدف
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

// ================= مدیریت اقلام گاوصندوق =================
function ensureSafeState() {
  if (!LEDGER_STATE.safe || typeof LEDGER_STATE.safe !== 'object') {
    LEDGER_STATE.safe = { goods: [], melted: [] };
  }
  if (!Array.isArray(LEDGER_STATE.safe.goods)) LEDGER_STATE.safe.goods = [];
  if (!Array.isArray(LEDGER_STATE.safe.melted)) LEDGER_STATE.safe.melted = [];
  return LEDGER_STATE.safe;
}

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
  safe.melted.push({
    id: 'sm_' + generateUid(),
    st,
    lab,
    k: Math.round(k * 100) / 100,
    w: Math.round(w * 1000) / 1000,
    eq,
    note,
    ts: Date.now()
  });
  appendAuditLog(`افزودن آبشده به گاوصندوق · انگ ${st} (${lab}) · ترازو ${formatNum(w)} گرم · عیار ${formatNum(k)} · معادل ۷۵۰: ${formatNum(eq)} گرم`);
  saveLedger();
  if (typeof toast === 'function') toast('قطعه آبشده به گاوصندوق اضافه شد.');
  renderApp();
}

async function deleteSafeMeltedPiece(safeId) {
  const safe = ensureSafeState();
  const idx = safe.melted.findIndex(x => x.id === safeId);
  if (idx < 0) return;
  const p = safe.melted[idx];
  if (!await showConfirm(`حذف قطعه آبشده دستی از گاوصندوق؟\nانگ ${p.st} (${p.lab}) · وزن ترازو ${formatNum(p.w)} گرم · عیار ${formatNum(p.k)}`)) return;
  safe.melted.splice(idx, 1);
  appendAuditLog(`حذف آبشده از گاوصندوق · انگ ${p.st} (${p.lab}) · ${formatNum(p.w)} گرم`);
  saveLedger();
  renderApp();
}

function addSafeGoodItem() {
  const u = byId('sg_u') ? byId('sg_u').value : '';
  const qty = parseNumber(byId('sg_q') ? byId('sg_q').value : '');
  const note = String(byId('sg_note') ? byId('sg_note').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
  if (!u || u === 'g') return showAlert('واحد کالا را انتخاب کنید.');
  if (!(qty > 0)) return showAlert('مقدار یا تعداد معتبر بیشتر از صفر وارد کنید.');
  if (isCoinUnit(u) && Math.abs(qty - Math.round(qty)) > 1e-9) {
    return showAlert('تعداد سکه باید عدد صحیح باشد.');
  }
  const safe = ensureSafeState();
  const cleanQty = isCoinUnit(u) ? Math.round(qty) : Math.round(qty * 1000) / 1000;
  // اگر همان کالا با همان توضیح وجود دارد، به مقدارش اضافه کن
  const existing = safe.goods.find(x => x.u === u && (x.note || '') === note);
  if (existing) {
    existing.qty = Math.round((existing.qty + cleanQty) * 1000) / 1000;
    existing.mt = Date.now();
  } else {
    safe.goods.push({
      id: 'sg_' + generateUid(),
      u,
      qty: cleanQty,
      note,
      mt: Date.now()
    });
  }
  appendAuditLog(`به‌روزرسانی موجودی گاوصندوق · ${getUnitMeta(u)[1]}: ${formatNum(cleanQty)} ${getUnitMeta(u)[2] || ''}`);
  saveLedger();
  if (typeof toast === 'function') toast('موجودی کالا در گاوصندوق ذخیره شد.');
  renderApp();
}

async function editSafeGoodQty(id) {
  const safe = ensureSafeState();
  const item = safe.goods.find(x => x.id === id);
  if (!item) return;
  const meta = getUnitMeta(item.u);
  const res = await showPrompt(`مقدار جدید «${meta[1]}»${item.note ? ' (' + item.note + ')' : ''} (${meta[2] || 'واحد'}):`, String(item.qty));
  if (res === null) return;
  const q = parseNumber(res);
  if (!(q >= 0)) return showAlert('مقدار معتبر وارد کنید.');
  if (q === 0) {
    safe.goods = safe.goods.filter(x => x.id !== id);
  } else {
    if (isCoinUnit(item.u) && Math.abs(q - Math.round(q)) > 1e-9) return showAlert('تعداد سکه باید عدد صحیح باشد.');
    item.qty = isCoinUnit(item.u) ? Math.round(q) : Math.round(q * 1000) / 1000;
    item.mt = Date.now();
  }
  saveLedger();
  renderApp();
}

async function deleteSafeGoodItem(id) {
  const safe = ensureSafeState();
  const item = safe.goods.find(x => x.id === id);
  if (!item) return;
  if (!await showConfirm(`حذف «${getUnitMeta(item.u)[1]}» (${formatNum(item.qty)}) از گاوصندوق؟`)) return;
  safe.goods = safe.goods.filter(x => x.id !== id);
  saveLedger();
  renderApp();
}

function runSafeCombinationFinder() {
  const inp = byId('sf_target');
  const raw = inp ? inp.value : SAFE_FINDER_TARGET;
  SAFE_FINDER_TARGET = raw;
  const target = parseNumber(raw);
  const box = byId('sf_results');
  if (!box) return;
  if (!(target > 0)) {
    SAFE_LAST_COMBOS = [];
    box.innerHTML = '<small class="hint">وزن معادل ۷۵۰ درخواستی (مثلاً ۲۵/۳۰۰ یا ۳۵/۶۲۰ گرم) را وارد کنید تا نزدیک‌ترین ترکیب از قطعات آبشده گاوصندوق محاسبه شود.</small>';
    return;
  }
  const inv = computeMeltedInventory();
  if (!inv.availablePieces.length) {
    SAFE_LAST_COMBOS = [];
    box.innerHTML = '<small class="c">هیچ قطعه آبشده‌ای در گاوصندوق موجود نیست. ابتدا قطعات خود را ثبت یا دریافت کنید.</small>';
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

function payWithMeltedPieces(piecesList) {
  if (!Array.isArray(piecesList) || !piecesList.length) return;
  openTransactionForm('pay', 0, 'safe');
  FORM_STATE.u = 'g';
  if (piecesList.length > 1) {
    FORM_STATE.multiGold = true;
    FORM_STATE.meltedPieces = piecesList.map(p => ({
      w: String(p.w),
      st: String(p.st || ''),
      k: String(p.k),
      lab: String(p.lab || '')
    }));
  } else {
    const p = piecesList[0];
    FORM_STATE.multiGold = false;
    FORM_STATE._draft = Object.assign({}, FORM_STATE._draft || {}, {
      fw: String(p.w),
      fs: String(p.st || ''),
      fk: String(p.k),
      fl2: String(p.lab || '')
    });
  }
  renderApp();
}

function openSafeMeltedPickerModal() {
  const inv = computeMeltedInventory();
  if (!inv.availablePieces.length) {
    return showAlert('در حال حاضر هیچ قطعه آبشده موجودی در گاوصندوق ثبت نشده است.');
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
      <h3 style="margin:0">انتخاب قطعه آبشده از گاوصندوق</h3>
      <button type="button" class="sm" id="no">بستن</button>
    </div>
    <small class="hint" style="display:block;margin-bottom:8px">یک یا چند قطعه را انتخاب کنید تا مستقیم در فرم پرداخت بنشیند.</small>
    <div class="sf-pick-list">${rowsHtml}</div>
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

function renderSafeView() {
  const inv = computeMeltedInventory();
  const safe = ensureSafeState();

  const tabs = `<div class="subtabs">
    <button type="button" class="${SAFE_TAB === 'melted' ? 'on' : ''}" onclick="SAFE_TAB='melted';renderApp()">آبشده و انگ‌ها (${toPersianDigits(inv.totals.pieceCount)})</button>
    <button type="button" class="${SAFE_TAB === 'goods' ? 'on' : ''}" onclick="SAFE_TAB='goods';renderApp()">سکه و سایر کالاها (${toPersianDigits(safe.goods.length)})</button>
  </div>`;

  let body = '';
  if (SAFE_TAB === 'melted') {
    const qNorm = typeof normalizeSearchText === 'function' ? normalizeSearchText(SAFE_SEARCH_Q) : SAFE_SEARCH_Q.trim().toLowerCase();
    const filteredLots = inv.lots.filter(lot => {
      if (SAFE_ONLY_IN_STOCK && lot.remCount <= 0 && !(lot.unmatchedOutW > 0)) return false;
      if (!qNorm) return true;
      const hay = normalizeSearchText(lot.st + ' ' + lot.lab + ' ' + lot.karats.join(' '));
      return hay.includes(qNorm);
    });

    const lotsHtml = filteredLots.length
      ? filteredLots.map(lot => {
          const karatTxt = lot.karats.map(k => toPersianDigits(k)).join('، ');
          const statusCls = lot.unmatchedOutW > 0 ? 'c' : (lot.remCount > 0 ? 'd' : '');
          const statusBadge = lot.unmatchedOutW > 0
            ? `<span class="c">کسری ثبت‌شده: ${formatNum(lot.unmatchedOutW)} گرم</span>`
            : (lot.remCount > 0
              ? `<span class="d">${toPersianDigits(lot.remCount)} قطعه موجود</span>`
              : '<small>تسویه شده (۰ قطعه)</small>');
          const piecesListHtml = lot.pieces.length
            ? `<div class="sf-lot-pieces">${lot.pieces.map((p, idx) => `<div class="r" style="padding:5px 0">
                <span class="num">${toPersianDigits(idx + 1)}. ترازو <b>${formatNum(p.w)} گرم</b> · عیار ${toPersianDigits(p.k)} · معادل ۷۵۰: <b>${p.eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b> <small>(${p.src === 'safe' ? 'ثبت دستی گاوصندوق' : 'دریافت از ' + escapeHtml(getPersonName(p.pid))})</small></span>
                <span class="cards" style="margin:0">
                  <button type="button" class="sm" onclick="payWithMeltedPieces([{w:${p.w},k:${p.k},st:'${escapeHtml(p.st)}',lab:'${escapeHtml(p.lab)}'}])">پرداخت</button>
                  ${p.src === 'safe' && p.safeId ? `<button type="button" class="sm bad" onclick="deleteSafeMeltedPiece('${escapeHtml(p.safeId)}')">حذف</button>` : ''}
                </span>
              </div>`).join('')}</div>`
            : '';
          const histHtml = `<details class="sf-hist-acc">
            <summary>تاریخچه دریافت و پرداخت این انگ (${toPersianDigits(lot.history.length)} رویداد)</summary>
            <div style="margin-top:6px">${lot.history.map(h => {
              const typeLbl = h.type === 'safe' ? 'موجودی دستی گاوصندوق' : (h.type === 'recv' ? 'دریافت از ' + getPersonName(h.pid) : 'پرداخت به ' + getPersonName(h.pid));
              const cls = h.type === 'pay' ? 'c' : 'd';
              const dt = h.ts ? toPersianDigits(formatJalaliIso(h.ts)) : '';
              return `<div class="r" style="padding:4px 0;font-size:12.5px">
                <span><b class="${cls}">${h.type === 'pay' ? '▲' : '▼'}</b> ${escapeHtml(typeLbl)}${h.doc ? ' <small>(سند ' + escapeHtml(h.doc) + ')</small>' : ''}${dt ? ' · <small>' + dt + '</small>' : ''}</span>
                <span class="num ${cls}">${h.type === 'pay' ? '−' : '+'}${formatNum(h.w)} گرم <small>(عیار ${toPersianDigits(h.k)} · ۷۵۰: ${formatNum(h.eq)})</small></span>
              </div>`;
            }).join('')}</div>
          </details>`;
          return `<div class="card sf-lot-card">
            <div class="top" style="margin-bottom:4px">
              <div>
                <b style="font-size:15px">انگ ${escapeHtml(lot.st || 'بدون انگ')}</b>
                <span class="sf-lab-badge">${escapeHtml(lot.lab || 'بدون آزمایشگاه')}</span>
              </div>
              <small>${statusBadge}</small>
            </div>
            <div class="kpi2" style="margin:6px 0">
              <div class="kpi2-box"><small>مانده وزن ترازو (عیار ${karatTxt || '—'})</small><b class="num ${statusCls}">${formatNum(lot.remScaleW)} گرم</b></div>
              <div class="kpi2-box"><small>مانده معادل ۷۵۰</small><b class="num ${statusCls}">${lot.remEq750.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></div>
            </div>
            <small style="display:block;color:var(--mut);margin-bottom:4px">جمع کل ورود: ${toPersianDigits(lot.inCount)} قطعه (${formatNum(lot.inScaleW)} گرم) · جمع خروج: ${toPersianDigits(lot.outCount)} قطعه (${formatNum(lot.outScaleW)} گرم)</small>
            ${piecesListHtml}
            ${histHtml}
          </div>`;
        }).join('')
      : '<div class="card"><small class="hint">موردی مطابق فیلتر فعلی پیدا نشد. با فرم بالا می‌توانید قطعات آبشده موجود در گاوصندوق را ثبت کنید یا از بخش دریافت آبشده سند بزنید.</small></div>';

    body = `<div class="mob-scroll">
      <div class="card">
        <div class="lbl">خلاصه آبشده‌های موجود در گاوصندوق</div>
        <div class="kpi2">
          <div class="kpi2-box"><small>تعداد قطعات موجود (${toPersianDigits(inv.totals.activeLotCount)} انگ)</small><b class="num">${toPersianDigits(inv.totals.pieceCount)} قطعه</b></div>
          <div class="kpi2-box"><small>مجموع وزن معادل ۷۵۰</small><b class="num" style="color:var(--ac)">${inv.totals.totalEq750.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></div>
        </div>
        <small style="display:block;margin-top:6px;color:var(--mut)">مجموع وزن ترازوی قطعات موجود: <b class="num">${formatNum(inv.totals.totalScaleW)} گرم</b></small>
      </div>

      <div class="card sf-finder-card">
        <div class="lbl" style="color:var(--ac)">پیشنهاد هوشمند ترکیب آبشده برای پرداخت</div>
        <small class="hint" style="display:block;margin-bottom:8px">وزن معادل ۷۵۰ که می‌خواهید به طرف معامله پرداخت کنید را وارد کنید تا برنامه با بررسی وزن و عیار تک‌تک قطعات گاوصندوق، نزدیک‌ترین ترکیب را پیشنهاد دهد.</small>
        <div class="row" style="margin:0;align-items:flex-end">
          <div style="flex:1 1 180px;min-width:0">${renderTextFieldHtml('sf_target', 'وزن درخواستی (معیار ۷۵۰ — گرم)', `value="${escapeHtml(SAFE_FINDER_TARGET)}" inputmode="decimal" placeholder="مثلاً ۲۵/۳۰۰ یا ۳۵/۶۲۰" oninput="formatNumericInput(this);runSafeCombinationFinder()"`, '')}</div>
          <button type="button" class="pri" onclick="runSafeCombinationFinder()">پیشنهاد ترکیب</button>
        </div>
        <label class="sf-chk-row">
          <input type="checkbox" ${SAFE_FINDER_NO_OVER ? 'checked' : ''} onchange="SAFE_FINDER_NO_OVER=this.checked;runSafeCombinationFinder()">
          <small>فقط ترکیب‌های بدون اضافه (کمتر یا مساوی وزن درخواستی)</small>
        </label>
        <div id="sf_results" style="margin-top:8px"></div>
      </div>

      <details class="card calc-acc">
        <summary><span>+ افزودن قطعه آبشده به گاوصندوق (موجودی فیزیکی)</span><small>انگ و آزمایشگاه</small></summary>
        <div class="calc-body">
          <div class="duo">
            ${renderTextFieldHtml('sm_w', 'وزن ترازو (گرم) *', 'inputmode="decimal" placeholder="مثلاً ۲۰/۵" oninput="formatNumericInput(this);updateSafeNewMeltedPreview()"')}
            ${renderTextFieldHtml('sm_st', 'شماره انگ *', 'inputmode="numeric" placeholder="مثلاً ۱۲۳۴۵۶" oninput="sanitizeDigitsOnlyInput(this)"')}
            ${renderTextFieldHtml('sm_k', 'عیار *', 'inputmode="decimal" placeholder="مثلاً ۷۵۸" oninput="updateSafeNewMeltedPreview()"')}
            ${renderTextFieldHtml('sm_lab', 'نام آزمایشگاه *', 'list="dl_safe_labs" placeholder="مثلاً آزمایشگاه تهران"', '')}
          </div>
          ${buildLabDatalistHtml('dl_safe_labs')}
          <div class="eq" id="sm_eq_prev"></div>
          ${renderTextFieldHtml('sm_note', 'توضیح (اختیاری)', 'placeholder="مثلاً موجودی اول گاوصندوق"', '')}
          <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeMeltedPiece()">افزودن قطعه به گاوصندوق</button>
        </div>
      </details>

      <div class="card" style="padding:10px 12px">
        <div class="row" style="margin:0;align-items:center">
          <input style="flex:1 1 160px;min-width:0" placeholder="جستجو بر اساس شماره انگ یا نام آزمایشگاه..." value="${escapeHtml(SAFE_SEARCH_Q)}" oninput="SAFE_SEARCH_Q=this.value;renderApp()">
          <button type="button" class="chip${SAFE_ONLY_IN_STOCK ? ' on' : ''}" onclick="SAFE_ONLY_IN_STOCK=!SAFE_ONLY_IN_STOCK;renderApp()">${SAFE_ONLY_IN_STOCK ? 'فقط موجودها' : 'همه (با تسویه‌شده)'}</button>
        </div>
      </div>

      ${lotsHtml}
    </div>`;
  } else {
    const selectableUnits = (LEDGER_STATE.units || []).filter(u => u[0] !== 'g' && u[0] !== 'irr');
    const goodsGoldEq = safe.goods.reduce((sum, it) => {
      if (it.u === 'gm' || it.u === 'cp') return sum + it.qty;
      if (isCoinUnit(it.u)) {
        const cw = LEDGER_STATE.cw[it.u] || 0;
        const k = getFixedCoinPurity(it.u) || 900;
        return sum + (it.qty * cw * k / 750);
      }
      return sum;
    }, 0);
    const totalVaultGold750 = Math.round((inv.totals.totalEq750 + goodsGoldEq) * 1000) / 1000;

    const goodsRows = safe.goods.length
      ? safe.goods.map(it => {
          const meta = getUnitMeta(it.u);
          const suffix = meta[2] || '';
          const extra = isCoinUnit(it.u)
            ? ` <small>(وزن کل ${formatNum(Math.round(it.qty * (LEDGER_STATE.cw[it.u] || 0) * 1000) / 1000)} گرم)</small>`
            : '';
          return `<div class="r">
            <span><b>${escapeHtml(meta[1])}</b>: <b class="num" style="color:var(--ac)">${formatNum(it.qty)} ${escapeHtml(suffix)}</b>${extra}${it.note ? ' · <small>' + escapeHtml(it.note) + '</small>' : ''}</span>
            <span class="cards" style="margin:0">
              <button type="button" class="sm" onclick="editSafeGoodQty('${escapeHtml(it.id)}')">ویرایش</button>
              <button type="button" class="sm bad" onclick="deleteSafeGoodItem('${escapeHtml(it.id)}')">حذف</button>
            </span>
          </div>`;
        }).join('')
      : '<small class="hint">هنوز کالایی (سکه، طلای متفرقه، نقره و...) در گاوصندوق ثبت نشده است.</small>';

    body = `<div class="mob-scroll">
      <div class="card">
        <div class="lbl">جمع تقریبی طلای گاوصندوق (معادل ۷۵۰)</div>
        <div class="kpi2">
          <div class="kpi2-box"><small>آبشده موجود</small><b class="num">${inv.totals.totalEq750.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></div>
          <div class="kpi2-box"><small>جمع کل طلا (آبشده + سکه + متفرقه)</small><b class="num" style="color:var(--ac)">${totalVaultGold750.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b></div>
        </div>
      </div>

      <div class="card">
        <div class="lbl">افزودن موجودی سکه / متفرقه / نقره به گاوصندوق</div>
        <div class="duo">
          <div class="f">
            <label for="sg_u">نوع کالا *</label>
            <select id="sg_u">${selectableUnits.map(u => `<option value="${escapeHtml(u[0])}">${escapeHtml(u[1])}${u[2] ? ' (' + escapeHtml(u[2]) + ')' : ''}</option>`).join('')}</select>
          </div>
          ${renderTextFieldHtml('sg_q', 'تعداد یا وزن *', 'inputmode="decimal" placeholder="مثلاً ۱۰ سکه یا ۲۰۰ گرم" oninput="formatNumericInput(this)"')}
        </div>
        ${renderTextFieldHtml('sg_note', 'توضیح (اختیاری)', 'placeholder="مثلاً بانکی ۸۶ / متفرقه دست‌دوم"', '')}
        <button type="button" class="pri wide" style="margin-top:6px" onclick="addSafeGoodItem()">ذخیره در گاوصندوق</button>
      </div>

      <div class="card">
        <div class="lbl">موجودی ثبت‌شده کالاها (${toPersianDigits(safe.goods.length)})</div>
        ${goodsRows}
      </div>
    </div>`;
  }

  return `<div class="mob-pane"><div class="top"><h2>گاوصندوق هوشمند</h2></div>${tabs}${body}</div>`;
}
