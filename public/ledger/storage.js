// ================= مهاجرت، پاک‌سازی و ذخیره‌سازی داده =================
function migrateV1ToV2() {
  const legacyCoins = { c1: 'cb1', c2: 'cb2', c3: 'cb3' };
  LEDGER_STATE.tx.forEach(t => {
    if (t.u === 'irt') { t.u = 'irr'; t.v *= 10; }
    else if (legacyCoins[t.u]) t.u = legacyCoins[t.u];
  });
  LEDGER_STATE.units = BASE_UNITS.concat(LEDGER_STATE.units.filter(u => /^x/.test(u[0])));
  if (LEDGER_STATE.tx.some(t => t.u === 'c4') && !LEDGER_STATE.units.some(u => u[0] === 'c4')) {
    LEDGER_STATE.units.push(['c4', 'سکه گرمی بانکی', 'عدد', 0]);
  }
  LEDGER_STATE.ver = 2;
  LEDGER_STATE.cur = 'irt';
}

function migrateV2ToV3() {
  LEDGER_STATE.cw = LEDGER_STATE.cw || Object.assign({}, DEFAULT_COIN_WEIGHTS);
  LEDGER_STATE.units = LEDGER_STATE.units.map(u => /^cn/.test(u[0]) ? [u[0], u[1], 'عدد', 0] : u);
  LEDGER_STATE.tx.forEach(t => {
    if (/^cn/.test(t.u)) {
      const weight = LEDGER_STATE.cw[t.u] || 8.13;
      t.d = t.d || {};
      t.d.wt = Math.abs(t.v) / 1000;
      t.v = Math.sign(t.v) * Math.round(Math.abs(t.v) / 1000 / weight);
    }
  });
  LEDGER_STATE.ver = 3;
}

function migrateV3ToV4() {
  const addedLegs = [];
  LEDGER_STATE.tx.forEach(t => {
    const d = t && t.d;
    if (d && d.it && Number.isFinite(+d.q) && (t.k === 'buy' || t.k === 'sell') && t.u === 'irr') {
      t.g = t.g || t.id;
      addedLegs.push({
        id: LEDGER_STATE.n++,
        g: t.g,
        t: t.t,
        p: t.p,
        k: t.k,
        n: t.n,
        void: t.void,
        u: d.it,
        v: (t.k === 'buy' ? 1 : -1) * (+d.q),
        d: { lg: 1, wt: d.wt }
      });
    }
  });
  LEDGER_STATE.tx = LEDGER_STATE.tx.concat(addedLegs);
  LEDGER_STATE.ver = 4;
}

function allocateDocNumber(ts, stateObj) {
  const st = stateObj || LEDGER_STATE;
  const dt = ts || Date.now();
  const jy = typeof getJalaliParts === 'function' ? getJalaliParts(dt)[0] : (new Date(dt).getFullYear() - 621);
  st.docSeq = Math.max(1, Math.round(+st.docSeq) || 1);
  const used = new Set();
  (st.tx || []).forEach(t => { if (t && t.doc) used.add(String(t.doc)); });
  let code = '';
  do {
    const seq = st.docSeq++;
    code = jy + '-' + String(seq).padStart(4, '0');
  } while (used.has(code));
  return code;
}

function sanitizeLedgerState(stateObj) {
  stateObj = stateObj || LEDGER_STATE;
  const asArray = x => Array.isArray(x) ? x : [];
  const isFiniteNum = x => x !== null && x !== '' && x !== undefined && Number.isFinite(+x);
  const stripHtmlChars = x => String(x == null ? '' : x).replace(/[<>&"'`]/g, '');
  const toLatin = x => String(x == null ? '' : x).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
  const cleanField = (x, maxLen) => stripHtmlChars(x).replace(/\s+/g, ' ').trim().slice(0, maxLen || 80);

  stateObj.units = asArray(stateObj.units)
    .filter(u => Array.isArray(u) && u[0])
    .map(u => [
      String(u[0]).replace(/\W/g, ''),
      String(u[0]) === 'c4' ? 'سکه گرمی بانکی' : stripHtmlChars(u[1] == null ? u[0] : u[1]),
      stripHtmlChars(u[2]),
      Math.max(0, Math.min(4, Math.round(+u[3] || 0)))
    ])
    .filter(u => u[0]);
  BASE_UNITS.forEach(u => {
    if (!stateObj.units.some(x => x[0] === u[0])) {
      if (u[0] === 'gm') {
        const gIdx = stateObj.units.findIndex(x => x[0] === 'g');
        if (gIdx >= 0) {
          stateObj.units.splice(gIdx + 1, 0, u.slice());
          return;
        }
      }
      if (u[0] === 'ag' || u[0] === 'agb' || u[0] === 'agm') {
        const irrIdx = stateObj.units.findIndex(x => x[0] === 'irr');
        if (irrIdx >= 0) {
          stateObj.units.splice(irrIdx, 0, u.slice());
          return;
        }
      }
      stateObj.units.push(u.slice());
    }
  });

  const seenPersonId = new Set(), seenPersonUid = new Set();
  stateObj.people = asArray(stateObj.people)
    .filter(p => p && isFiniteNum(p.id) && +p.id > 0)
    .map(p => {
      const cleanPerson = {
        id: Math.round(+p.id),
        uid: String(p.uid || '') || ('p' + Math.round(+p.id)),
        name: cleanField(p.name, 80) || 'بدون نام',
        arch: p.arch ? 1 : 0,
        mt: Math.round(+p.mt) || 0
      };
      if (p.role && isValidPersonRole(p.role)) cleanPerson.role = p.role;
      const fn = cleanField(p.fn, 50);
      const ln = cleanField(p.ln, 50);
      const biz = cleanField(p.biz, 60);
      const nc = toLatin(p.nc).replace(/\D/g, '').slice(0, 10);
      const ph = toLatin(p.ph).replace(/[^0-9+]/g, '').slice(0, 20);
      if (fn) cleanPerson.fn = fn;
      if (ln) cleanPerson.ln = ln;
      if (biz) cleanPerson.biz = biz;
      if (nc) cleanPerson.nc = nc;
      if (ph) cleanPerson.ph = ph;
      if (fn || ln || biz || cleanPerson.role === 'lab') {
        if (typeof formatPersonDisplayName === 'function') {
          cleanPerson.name = formatPersonDisplayName(cleanPerson);
        }
      }
      if (p.note) {
        const cleanNote = String(p.note).replace(/[<>&"`']/g, '').trim().slice(0, 120);
        if (cleanNote) cleanPerson.note = cleanNote;
      }
      if (p.ob && typeof p.ob === 'object' && ['pending', 'zero', 'set'].includes(p.ob.st)) {
        cleanPerson.ob = { st: p.ob.st, at: Math.round(+p.ob.at) || 0 };
      }
      if (isFiniteNum(p.lockTs) && +p.lockTs > 0) {
        cleanPerson.lockTs = Math.round(+p.lockTs);
      }
      return cleanPerson;
    })
    .filter(p => {
      if (seenPersonId.has(p.id) || seenPersonUid.has(p.uid)) return false;
      seenPersonId.add(p.id);
      seenPersonUid.add(p.uid);
      return true;
    });

  const seenTxId = new Set(), seenTxUid = new Set();
  stateObj.tx = asArray(stateObj.tx)
    .filter(t => t && isFiniteNum(t.v) && isFiniteNum(t.t) && isFiniteNum(t.id) && isFiniteNum(t.p) && +t.p > 0 && t.u && Math.round(+t.v) !== 0)
    .map(t => {
      t.id = Math.round(+t.id);
      t.p = Math.round(+t.p);
      t.v = Math.round(+t.v);
      t.t = +t.t;
      t.u = String(t.u).replace(/\W/g, '');
      t.void = t.void ? 1 : 0;
      if (!t.d || typeof t.d !== 'object') t.d = {};
      if (t.d.rf != null) {
        const cleanFrom = String(t.d.rf).replace(/[<>&"`']/g, '').trim().slice(0, 80);
        if (cleanFrom) t.d.rf = cleanFrom; else delete t.d.rf;
      }
      if (t.d.pt != null) {
        const cleanTo = String(t.d.pt).replace(/[<>&"`']/g, '').trim().slice(0, 80);
        if (cleanTo) t.d.pt = cleanTo; else delete t.d.pt;
      }
      if (t.d.b != null) {
        const cleanBabat = String(t.d.b).replace(/[<>&"`']/g, '').trim().slice(0, 120);
        if (cleanBabat) t.d.b = cleanBabat; else delete t.d.b;
      }
      if (t.d.ln != null) {
        const cleanLn = String(t.d.ln).replace(/[<>&"`']/g, '').trim().slice(0, 160);
        if (cleanLn) t.d.ln = cleanLn; else delete t.d.ln;
      }
      if (t.d.sb && Array.isArray(t.d.sb.items)) {
        t.d.sb.items = t.d.sb.items
          .filter(it => it && isFiniteNum(it.c) && +it.c > 0 && isFiniteNum(it.w) && +it.w > 0)
          .map(it => ({
            c: Math.round(+it.c),
            w: Math.round(+it.w * 1000) / 1000,
            br: String(it.br || '').replace(/[<>&"`']/g, '').trim().slice(0, 40)
          }))
          .filter(it => it.c > 0 && it.w > 0);
        if (!t.d.sb.items.length) {
          delete t.d.sb;
        } else {
          t.d.sb.totW = Math.round(t.d.sb.items.reduce((s, it) => s + it.c * it.w, 0) * 1000) / 1000;
        }
      }
      if (t.d.g != null) {
        if (typeof t.d.g === 'object' && !Array.isArray(t.d.g) && isFiniteNum(t.d.g.w) && +t.d.g.w > 0 && isFiniteNum(t.d.g.k) && +t.d.g.k >= 100 && +t.d.g.k <= 1000) {
          const gw = Math.round(+t.d.g.w * 1000) / 1000;
          const gk = Math.round(+t.d.g.k * 100) / 100;
          const geq = (isFiniteNum(t.d.g.eq) && +t.d.g.eq > 0)
            ? Math.round(+t.d.g.eq * 1000) / 1000
            : Math.round(gw * gk / 750 * 1000) / 1000;
          const cleanG = {
            w: gw,
            k: gk,
            st: stripHtmlChars(toLatin(t.d.g.st || '')).replace(/\s+/g, '').slice(0, 32),
            lab: cleanField(t.d.g.lab || '', 60),
            eq: geq
          };
          if (t.d.g.pendAssay) cleanG.pendAssay = 1;
          t.d.g = cleanG;
        } else {
          delete t.d.g;
        }
      }
      if (t.d.ag != null) {
        if (typeof t.d.ag === 'object' && !Array.isArray(t.d.ag) && isFiniteNum(t.d.ag.w) && +t.d.ag.w > 0 && isFiniteNum(t.d.ag.k) && +t.d.ag.k >= 100 && +t.d.ag.k <= 1000) {
          const agw = Math.round(+t.d.ag.w * 1000) / 1000;
          const agk = Math.round(+t.d.ag.k * 100) / 100;
          const ageq = (isFiniteNum(t.d.ag.eq) && +t.d.ag.eq > 0)
            ? Math.round(+t.d.ag.eq * 1000) / 1000
            : Math.round(agw * agk / 999 * 1000) / 1000;
          t.d.ag = { w: agw, k: agk, eq: ageq };
        } else {
          delete t.d.ag;
        }
      }
      if (Array.isArray(t.d.gp)) {
        t.d.gp = t.d.gp
          .filter(p => p && isFiniteNum(p.w) && +p.w > 0 && isFiniteNum(p.k) && +p.k >= 100 && +p.k <= 1000)
          .map(p => {
            const pw = Math.round(+p.w * 1000) / 1000;
            const pk = Math.round(+p.k * 100) / 100;
            const peq = Math.round(pw * pk / 750 * 1000) / 1000;
            return {
              w: pw,
              k: pk,
              st: stripHtmlChars(toLatin(p.st || '')).replace(/\s+/g, '').slice(0, 32),
              lab: cleanField(p.lab || '', 60),
              eq: peq
            };
          });
        if (!t.d.gp.length) delete t.d.gp;
      }
      if (t.doc != null) {
        const cleanDoc = stripHtmlChars(toLatin(t.doc)).trim().slice(0, 32);
        if (cleanDoc) t.doc = cleanDoc; else delete t.doc;
      }
      t.uid = String(t.uid || '') || ('t' + t.id + '-' + t.t);
      t.mt = Math.round(+t.mt) || 0;
      return t;
    })
    .filter(t => {
      if (!t.u || seenTxId.has(t.id) || seenTxUid.has(t.uid)) return false;
      seenTxId.add(t.id);
      seenTxUid.add(t.uid);
      return true;
    });

  let maxId = 0;
  stateObj.people.forEach(p => { maxId = Math.max(maxId, p.id); });
  stateObj.tx.forEach(t => { maxId = Math.max(maxId, t.id, Math.round(+t.g) || 0); });
  stateObj.n = Math.max(Math.round(+stateObj.n) || 1, maxId + 1);

  let maxDocSeq = Math.max(0, (Math.round(+stateObj.docSeq) || 1) - 1);
  stateObj.tx.forEach(t => {
    if (t.doc) {
      const mSeq = /-(\d+)$/.exec(String(t.doc));
      if (mSeq) maxDocSeq = Math.max(maxDocSeq, +mSeq[1] || 0);
    }
  });
  stateObj.docSeq = Math.max(1, maxDocSeq + 1);
  const docGroupMap = new Map();
  stateObj.tx.forEach(t => {
    const gk = (t.d && t.d.adj) ? ('i:' + t.id) : (t.g != null ? ('g:' + t.g) : ('i:' + t.id));
    let grp = docGroupMap.get(gk);
    if (!grp) { grp = []; docGroupMap.set(gk, grp); }
    grp.push(t);
  });
  const docGroups = Array.from(docGroupMap.values()).sort((a, b) => {
    const ta = Math.min(...a.map(x => x.t)), tb = Math.min(...b.map(x => x.t));
    if (ta !== tb) return ta - tb;
    return Math.min(...a.map(x => x.id)) - Math.min(...b.map(x => x.id));
  });
  const usedDocCodes = new Set();
  docGroups.forEach(rows => {
    let chosen = '';
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].doc && !usedDocCodes.has(rows[i].doc)) {
        chosen = rows[i].doc;
        break;
      }
    }
    if (!chosen) {
      const minTs = Math.min(...rows.map(x => x.t));
      const jy = typeof getJalaliParts === 'function' ? getJalaliParts(minTs)[0] : (new Date(minTs).getFullYear() - 621);
      do {
        chosen = jy + '-' + String(stateObj.docSeq++).padStart(4, '0');
      } while (usedDocCodes.has(chosen));
    }
    usedDocCodes.add(chosen);
    rows.forEach(r => { r.doc = chosen; });
  });

  stateObj.dead = (stateObj.dead && typeof stateObj.dead === 'object' && !Array.isArray(stateObj.dead)) ? stateObj.dead : {};
  if (stateObj.cur !== 'irr' && stateObj.cur !== 'irt') stateObj.cur = 'irt';

  stateObj.cw = (stateObj.cw && typeof stateObj.cw === 'object') ? stateObj.cw : {};
  const legacyPairs = [
    ['cb1', 'cn1', [8.136, 8.133], 8.13],
    ['cb2', 'cn2', [4.068, 4.066], 4.06],
    ['cb3', 'cn3', [2.034, 2.033], 2.03]
  ];
  const isLegacyStd = (v, arr) => v > 0 && arr.some(x => Math.abs(v - x) < 1e-9);
  legacyPairs.forEach(([bankKey, nonBankKey, oldWeights, stdWeight]) => {
    const bankVal = stateObj.cw[bankKey], nonBankVal = stateObj.cw[nonBankKey];
    if ((!bankVal || isLegacyStd(bankVal, oldWeights)) && (!nonBankVal || isLegacyStd(nonBankVal, oldWeights))) {
      stateObj.cw[bankKey] = stateObj.cw[nonBankKey] = stdWeight;
    } else if (bankVal > 0 && !isLegacyStd(bankVal, oldWeights)) {
      stateObj.cw[nonBankKey] = bankVal;
    } else if (nonBankVal > 0 && !isLegacyStd(nonBankVal, oldWeights)) {
      stateObj.cw[bankKey] = nonBankVal;
    } else {
      stateObj.cw[bankKey] = stateObj.cw[nonBankKey] = stdWeight;
    }
  });
  if (Math.abs((stateObj.cw.c4 || 0) - 1.016) < 1e-9) stateObj.cw.c4 = 1.01;
  for (const k in DEFAULT_COIN_WEIGHTS) {
    if (!(stateObj.cw[k] > 0)) stateObj.cw[k] = DEFAULT_COIN_WEIGHTS[k];
  }

  const safeCopyObj = src => {
    const out = {};
    if (src && typeof src === 'object' && !Array.isArray(src)) {
      Object.keys(src).forEach(k => {
        if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
        out[k] = src[k];
      });
    }
    return out;
  };
  stateObj.rt = safeCopyObj(stateObj.rt);
  for (const k in stateObj.rt) {
    if (!(stateObj.rt[k] >= 0)) delete stateObj.rt[k];
  }
  if (isFiniteNum(stateObj.rtTs) && +stateObj.rtTs > 0) {
    stateObj.rtTs = Math.round(+stateObj.rtTs);
  } else {
    delete stateObj.rtTs;
  }
  stateObj.dead = safeCopyObj(stateObj.dead);

  const rawSafe = (stateObj.safe && typeof stateObj.safe === 'object' && !Array.isArray(stateObj.safe)) ? stateObj.safe : {};
  const maxMoneyRial = typeof MAX_SAFE_MONEY_RIAL === 'number' ? MAX_SAFE_MONEY_RIAL : 1000000000000000;
  const isSafeCoin = u => (typeof isCoinUnit === 'function') ? isCoinUnit(u) : (/^c[bn]/.test(u) || u === 'c4');
  const cleanSafeGoods = asArray(rawSafe.goods)
    .filter(it => it && it.u && isFiniteNum(it.qty) && +it.qty > 0)
    .map(it => {
      const u = String(it.u).replace(/\W/g, '');
      if (!u) return null;
      let qty = 0;
      if (u === 'irr') {
        qty = Math.round(+it.qty);
        if (!(qty > 0 && qty <= maxMoneyRial && Number.isSafeInteger(qty))) return null;
      } else if (isSafeCoin(u)) {
        qty = Math.round(+it.qty);
        if (!(qty > 0)) return null;
      } else {
        qty = Math.round(+it.qty * 1000) / 1000;
        if (!(qty > 0)) return null;
      }
      const cleanItem = {
        id: String(it.id || generateUid()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || generateUid(),
        u,
        qty,
        note: cleanField(it.note || '', 80),
        mt: Math.round(+it.mt) || Date.now()
      };
      if (isFiniteNum(it.k) && +it.k >= 100 && +it.k <= 1000) {
        cleanItem.k = Math.round(+it.k * 100) / 100;
      }
      const cleanMaker = cleanField(it.maker || '', 60);
      if (cleanMaker) cleanItem.maker = cleanMaker;
      if (isFiniteNum(it.c) && Math.round(+it.c) > 0 && isFiniteNum(it.uw) && +it.uw > 0) {
        cleanItem.c = Math.round(+it.c);
        cleanItem.uw = Math.round(+it.uw * 1000) / 1000;
      }
      return cleanItem;
    })
    .filter(Boolean);
  const cleanSafeMelted = asArray(rawSafe.melted)
    .filter(p => p && isFiniteNum(p.w) && +p.w > 0 && isFiniteNum(p.k) && +p.k >= 100 && +p.k <= 1000)
    .map(p => {
      const pw = Math.round(+p.w * 1000) / 1000;
      const pk = Math.round(+p.k * 100) / 100;
      const peq = Math.round(pw * pk / 750 * 1000) / 1000;
      const item = {
        id: String(p.id || generateUid()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || generateUid(),
        st: stripHtmlChars(toLatin(p.st || '')).replace(/\s+/g, '').slice(0, 32),
        lab: cleanField(p.lab || '', 60),
        k: pk,
        w: pw,
        eq: peq,
        note: cleanField(p.note || '', 80),
        ts: Math.round(+p.ts) || Date.now()
      };
      if (isFiniteNum(p.mt) && +p.mt > 0) item.mt = Math.round(+p.mt);
      return item;
    });
  const cleanSafeBullions = asArray(rawSafe.bullions)
    .filter(b => b && isFiniteNum(b.w) && +b.w > 0 && isFiniteNum(b.k) && +b.k >= 100 && +b.k <= 1000)
    .map(b => {
      const bw = Math.round(+b.w * 1000) / 1000;
      const bc = (isFiniteNum(b.c) && Math.round(+b.c) >= 1) ? Math.round(+b.c) : 1;
      const bk = Math.round(+b.k * 100) / 100;
      const beq = Math.round(bc * bw * bk / 750 * 1000) / 1000;
      const item = {
        id: String(b.id || generateUid()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || generateUid(),
        w: bw,
        c: bc,
        k: bk,
        eq: beq,
        maker: cleanField(b.maker || '', 60),
        note: cleanField(b.note || '', 80),
        ts: Math.round(+b.ts) || Date.now()
      };
      if (isFiniteNum(b.mt) && +b.mt > 0) item.mt = Math.round(+b.mt);
      return item;
    });
  const dedupById = arr => {
    const seen = new Set();
    return arr.filter(x => {
      if (!x || !x.id || seen.has(x.id)) return false;
      seen.add(x.id);
      return true;
    });
  };
  stateObj.safe = {
    goods: dedupById(cleanSafeGoods),
    melted: dedupById(cleanSafeMelted),
    bullions: dedupById(cleanSafeBullions)
  };

  const validExpCats = ['melt_loss', 'assay_fee', 'wage_fee', 'bank_fee', 'other'];
  stateObj.expenses = asArray(stateObj.expenses)
    .filter(e => e && isFiniteNum(e.t))
    .map(e => ({
      id: String(e.id || ('exp_' + Math.round(+e.t) + '_' + Math.random().toString(36).slice(2, 6))),
      t: Math.round(+e.t),
      cat: validExpCats.includes(e.cat) ? e.cat : 'other',
      g750: isFiniteNum(e.g750) && +e.g750 > 0 ? Math.round(+e.g750 * 1000) / 1000 : 0,
      irr: isFiniteNum(e.irr) && +e.irr > 0 ? Math.min(maxMoneyRial, Math.round(+e.irr)) : 0,
      note: cleanField(e.note || '', 120)
    }))
    .filter(e => e.g750 > 0 || e.irr > 0)
    .slice(-2000);

  stateObj.periods = asArray(stateObj.periods)
    .filter(pr => pr && isFiniteNum(pr.closeTs))
    .map(pr => ({
      id: String(pr.id || ('per_' + Math.round(+pr.closeTs))),
      title: cleanField(pr.title || 'دوره مالی', 80),
      closeTs: Math.round(+pr.closeTs),
      closeJalali: cleanField(pr.closeJalali || '', 30),
      goldPnl750: isFiniteNum(pr.goldPnl750) ? Math.round(+pr.goldPnl750 * 1000) / 1000 : 0,
      irrPnl: isFiniteNum(pr.irrPnl) ? Math.round(+pr.irrPnl) : 0,
      expGold750: isFiniteNum(pr.expGold750) ? Math.round(+pr.expGold750 * 1000) / 1000 : 0,
      expIrr: isFiniteNum(pr.expIrr) ? Math.round(+pr.expIrr) : 0,
      netGold750: isFiniteNum(pr.netGold750) ? Math.round(+pr.netGold750 * 1000) / 1000 : 0,
      netIrr: isFiniteNum(pr.netIrr) ? Math.round(+pr.netIrr) : 0,
      safeGold750: isFiniteNum(pr.safeGold750) ? Math.round(+pr.safeGold750 * 1000) / 1000 : 0,
      bookGold750: isFiniteNum(pr.bookGold750) ? Math.round(+pr.bookGold750 * 1000) / 1000 : 0,
      safeIrr: isFiniteNum(pr.safeIrr) ? Math.round(+pr.safeIrr) : 0,
      bookIrr: isFiniteNum(pr.bookIrr) ? Math.round(+pr.bookIrr) : 0,
      lockedCount: Math.max(0, Math.round(+pr.lockedCount) || 0)
    }))
    .slice(-200);

  const rawMeta = safeCopyObj(stateObj.meta);
  const rawBrand = safeCopyObj(rawMeta.brand);
  const rawInitCap = safeCopyObj(rawMeta.initCap);
  stateObj.meta = {
    brand: {
      title: cleanField(rawBrand.title || '', 70),
      phone: cleanField(rawBrand.phone || '', 40),
      address: cleanField(rawBrand.address || '', 140),
      footerNote: cleanField(rawBrand.footerNote || '', 160),
      logoDataUrl: (typeof rawBrand.logoDataUrl === 'string' && rawBrand.logoDataUrl.startsWith('data:image/') && rawBrand.logoDataUrl.length < 300000) ? rawBrand.logoDataUrl : ''
    },
    initCap: {
      gold750: isFiniteNum(rawInitCap.gold750) ? Math.round(+rawInitCap.gold750 * 1000) / 1000 : 0,
      silver999: isFiniteNum(rawInitCap.silver999) ? Math.round(+rawInitCap.silver999 * 1000) / 1000 : 0,
      irr: isFiniteNum(rawInitCap.irr) ? Math.round(+rawInitCap.irr) : 0
    }
  };

  stateObj.log = asArray(stateObj.log).filter(l => l && typeof l.a === 'string' && isFiniteNum(l.t)).slice(-3000);
  stateObj.user = stripHtmlChars(stateObj.user || '').slice(0, 60);
  if (!(stateObj.dv > 0 && stateObj.dv < 20)) delete stateObj.dv;
  stateObj.dp = stateObj.dp === 2 ? 2 : 3;
  stateObj.rev = Math.max(0, Math.round(+stateObj.rev) || 0);
  stateObj.ver = SCHEMA_VERSION;
}

function migrateAndSanitize() {
  if (!LEDGER_STATE || typeof LEDGER_STATE !== 'object') LEDGER_STATE = createEmptyLedger();
  if (!Array.isArray(LEDGER_STATE.tx)) LEDGER_STATE.tx = [];
  if (!Array.isArray(LEDGER_STATE.units)) LEDGER_STATE.units = [];
  if (!Array.isArray(LEDGER_STATE.people)) LEDGER_STATE.people = [];
  let maxId = 0;
  LEDGER_STATE.people.forEach(p => { if (p && Number.isFinite(+p.id)) maxId = Math.max(maxId, Math.round(+p.id)); });
  LEDGER_STATE.tx.forEach(t => { if (t && Number.isFinite(+t.id)) maxId = Math.max(maxId, Math.round(+t.id), Math.round(+t.g) || 0); });
  LEDGER_STATE.n = Math.max(Math.round(+LEDGER_STATE.n) || 1, maxId + 1);
  if (!LEDGER_STATE.ver) migrateV1ToV2();
  if (LEDGER_STATE.ver < 3) migrateV2ToV3();
  if (LEDGER_STATE.ver < 4) migrateV3ToV4();
  sanitizeLedgerState();
}

function normalizeLedgerSnapshot(snapshot) {
  const prev = LEDGER_STATE;
  LEDGER_STATE = snapshot;
  try { migrateAndSanitize(); } finally { LEDGER_STATE = prev; }
  return snapshot;
}

// ================= ادغام دو نسخه از اطلاعات =================
// تطبیق با شناسه یکتا؛ آخرین تغییر برنده است
function mergeLedgerData(base, incoming) {
  const stats = { np: 0, nt: 0, ut: 0, dp: 0, pm: 0 };
  const mapRef = (map, k) => (map.has(k) ? map.get(k) : null);
  const isSafeKey = k => k !== '__proto__' && k !== 'constructor' && k !== 'prototype';

  const mergedDead = {};
  if (incoming.dead && typeof incoming.dead === 'object') {
    Object.keys(incoming.dead).forEach(k => { if (isSafeKey(k)) mergedDead[k] = incoming.dead[k]; });
  }
  if (base.dead && typeof base.dead === 'object') {
    Object.keys(base.dead).forEach(k => { if (isSafeKey(k)) mergedDead[k] = base.dead[k]; });
  }
  base.dead = mergedDead;
  const isDeadUid = uid => Object.prototype.hasOwnProperty.call(base.dead, uid) && !!base.dead[uid];

  incoming.units.forEach(u => {
    if (!base.units.some(x => x[0] === u[0])) base.units.push(u.slice());
  });

  const personByUid = new Map(), personByName = new Map(), personIdMap = new Map();
  base.people.forEach(p => { personByUid.set(p.uid, p); personByName.set(p.name, p); });
  incoming.people.forEach(incPerson => {
    if (isDeadUid(incPerson.uid)) return;
    const basePerson = personByUid.get(incPerson.uid) || personByName.get(incPerson.name);
    if (basePerson) {
      personIdMap.set(incPerson.id, basePerson.id);
      if (basePerson.uid === incPerson.uid) {
        if ((incPerson.mt || 0) > (basePerson.mt || 0)) {
          basePerson.name = incPerson.name;
          basePerson.arch = incPerson.arch;
          basePerson.mt = incPerson.mt;
          ['role', 'fn', 'ln', 'nc', 'ph', 'biz', 'note'].forEach(fk => {
            if (incPerson[fk]) basePerson[fk] = incPerson[fk];
            else delete basePerson[fk];
          });
          if (incPerson.ob) basePerson.ob = deepClone(incPerson.ob);
          if (incPerson.lockTs > 0) basePerson.lockTs = Math.round(+incPerson.lockTs);
          else delete basePerson.lockTs;
        }
      } else {
        stats.pm++;
      }
    } else {
      const addedPerson = {
        id: base.n++,
        uid: incPerson.uid,
        name: incPerson.name,
        arch: incPerson.arch,
        mt: incPerson.mt || 0
      };
      ['role', 'fn', 'ln', 'nc', 'ph', 'biz', 'note'].forEach(fk => {
        if (incPerson[fk]) addedPerson[fk] = incPerson[fk];
      });
      if (incPerson.ob) addedPerson.ob = deepClone(incPerson.ob);
      if (incPerson.lockTs > 0) addedPerson.lockTs = Math.round(+incPerson.lockTs);
      base.people.push(addedPerson);
      personByUid.set(addedPerson.uid, addedPerson);
      personByName.set(addedPerson.name, addedPerson);
      personIdMap.set(incPerson.id, addedPerson.id);
      stats.np++;
    }
  });

  const txByUid = new Map(), groupIdMap = new Map(), txIdMap = new Map();
  base.tx.forEach(t => { txByUid.set(t.uid, t); });
  incoming.tx.forEach(incTx => {
    const baseTx = txByUid.get(incTx.uid);
    if (baseTx) {
      txIdMap.set(incTx.id, baseTx.id);
      if (incTx.g != null && baseTx.g != null) groupIdMap.set(incTx.g, baseTx.g);
    }
  });
  incoming.tx.forEach(incTx => {
    if (!txByUid.has(incTx.uid) && personIdMap.has(incTx.p)) {
      txIdMap.set(incTx.id, base.n++);
      if (incTx.g != null && !groupIdMap.has(incTx.g)) groupIdMap.set(incTx.g, base.n++);
    }
  });

  incoming.tx.forEach(incTx => {
    const mappedPersonId = personIdMap.get(incTx.p);
    if (mappedPersonId == null) return;
    const baseTx = txByUid.get(incTx.uid);
    const copiedTx = deepClone(incTx);
    copiedTx.p = mappedPersonId;

    if (copiedTx.d) {
      if (copiedTx.d.to != null) { const v = mapRef(personIdMap, copiedTx.d.to); if (v != null) copiedTx.d.to = v; else delete copiedTx.d.to; }
      if (copiedTx.d.from != null) { const v = mapRef(personIdMap, copiedTx.d.from); if (v != null) copiedTx.d.from = v; else delete copiedTx.d.from; }
      if (copiedTx.d.linkP != null) { const v = mapRef(personIdMap, copiedTx.d.linkP); if (v != null) copiedTx.d.linkP = v; else delete copiedTx.d.linkP; }
      if (copiedTx.d.adj != null) { const v = mapRef(txIdMap, copiedTx.d.adj); if (v != null) copiedTx.d.adj = v; else delete copiedTx.d.adj; }
      if (copiedTx.d.rev != null) { const v = mapRef(txIdMap, copiedTx.d.rev); if (v != null) copiedTx.d.rev = v; else delete copiedTx.d.rev; }
      if (copiedTx.d.edOf != null) { const v = mapRef(txIdMap, copiedTx.d.edOf); if (v != null) copiedTx.d.edOf = v; else delete copiedTx.d.edOf; }
      if (copiedTx.d.bnId != null) { const v = mapRef(txIdMap, copiedTx.d.bnId); if (v != null) copiedTx.d.bnId = v; else delete copiedTx.d.bnId; }
      if (copiedTx.d.linkG != null) { const v = mapRef(groupIdMap, copiedTx.d.linkG); if (v != null) copiedTx.d.linkG = v; else delete copiedTx.d.linkG; }
      if (copiedTx.d.rcvG != null) { const v = mapRef(groupIdMap, copiedTx.d.rcvG); if (v != null) copiedTx.d.rcvG = v; else delete copiedTx.d.rcvG; }
      if (copiedTx.d.linkBuyG != null) { const v = mapRef(groupIdMap, copiedTx.d.linkBuyG); if (v != null) copiedTx.d.linkBuyG = v; else delete copiedTx.d.linkBuyG; }
      if (copiedTx.d.linkSellG != null) { const v = mapRef(groupIdMap, copiedTx.d.linkSellG); if (v != null) copiedTx.d.linkSellG = v; else delete copiedTx.d.linkSellG; }
      if (copiedTx.d.refG != null) { const v = mapRef(groupIdMap, copiedTx.d.refG); if (v != null) copiedTx.d.refG = v; else delete copiedTx.d.refG; }
    }

    if (baseTx) {
      if ((incTx.mt || 0) > (baseTx.mt || 0)) {
        copiedTx.id = baseTx.id;
        copiedTx.g = baseTx.g;
        Object.keys(baseTx).forEach(k => delete baseTx[k]);
        Object.assign(baseTx, copiedTx);
        stats.ut++;
      }
    } else {
      copiedTx.id = txIdMap.get(incTx.id);
      if (incTx.g != null && groupIdMap.has(incTx.g)) copiedTx.g = groupIdMap.get(incTx.g);
      else delete copiedTx.g;
      base.tx.push(copiedTx);
      txByUid.set(copiedTx.uid, copiedTx);
      stats.nt++;
    }
  });

  const deletedPeople = base.people.filter(p => isDeadUid(p.uid));
  const deletedSet = new Set();
  deletedPeople.forEach(p => { deletedSet.add(p.id); });
  stats.dp = deletedPeople.length;
  if (deletedPeople.length) {
    base.people = base.people.filter(p => !deletedSet.has(p.id));
    base.tx = base.tx.filter(t => !deletedSet.has(t.p));
  }

  base.log = base.log
    .concat(incoming.log.filter(l => !base.log.some(x => x.t === l.t && x.a === l.a)))
    .sort((a, b) => a.t - b.t)
    .slice(-3000);
  if (!Object.keys(base.rt).length && incoming.rt) base.rt = deepClone(incoming.rt);
  if (incoming.safe && typeof incoming.safe === 'object') {
    base.safe = (base.safe && typeof base.safe === 'object') ? base.safe : { goods: [], melted: [] };
    if (!Array.isArray(base.safe.goods)) base.safe.goods = [];
    if (!Array.isArray(base.safe.melted)) base.safe.melted = [];
    const goodsIdxMap = new Map();
    base.safe.goods.forEach((x, idx) => { if (x && x.id) goodsIdxMap.set(x.id, idx); });
    (incoming.safe.goods || []).forEach(it => {
      if (!it || !it.id) return;
      if (goodsIdxMap.has(it.id)) {
        const idx = goodsIdxMap.get(it.id);
        const cur = base.safe.goods[idx];
        const incTs = (+it.mt || +it.ts || 0);
        const curTs = (+cur.mt || +cur.ts || 0);
        if (incTs > curTs) base.safe.goods[idx] = deepClone(it);
      } else {
        goodsIdxMap.set(it.id, base.safe.goods.length);
        base.safe.goods.push(deepClone(it));
      }
    });
    const meltedIdxMap = new Map();
    base.safe.melted.forEach((x, idx) => { if (x && x.id) meltedIdxMap.set(x.id, idx); });
    (incoming.safe.melted || []).forEach(it => {
      if (!it || !it.id) return;
      if (meltedIdxMap.has(it.id)) {
        const idx = meltedIdxMap.get(it.id);
        const cur = base.safe.melted[idx];
        const incTs = (+it.mt || +it.ts || 0);
        const curTs = (+cur.mt || +cur.ts || 0);
        if (incTs > curTs) base.safe.melted[idx] = deepClone(it);
      } else {
        meltedIdxMap.set(it.id, base.safe.melted.length);
        base.safe.melted.push(deepClone(it));
      }
    });

    if (!Array.isArray(base.safe.bullions)) base.safe.bullions = [];
    const bullIdxMap = new Map();
    base.safe.bullions.forEach((x, idx) => { if (x && x.id) bullIdxMap.set(x.id, idx); });
    (incoming.safe.bullions || []).forEach(it => {
      if (!it || !it.id) return;
      if (bullIdxMap.has(it.id)) {
        const idx = bullIdxMap.get(it.id);
        const cur = base.safe.bullions[idx];
        const incTs = (+it.mt || +it.ts || 0);
        const curTs = (+cur.mt || +cur.ts || 0);
        if (incTs > curTs) base.safe.bullions[idx] = deepClone(it);
      } else {
        bullIdxMap.set(it.id, base.safe.bullions.length);
        base.safe.bullions.push(deepClone(it));
      }
    });
  }
  sanitizeLedgerState(base);
  return stats;
}

function mergeLedgerStates(base, incoming) {
  const A = normalizeLedgerSnapshot(deepClone(base));
  const B = normalizeLedgerSnapshot(deepClone(incoming));
  const st = mergeLedgerData(A, B);
  A.rev = Math.max(+A.rev || 0, +B.rev || 0);
  return { S: A, st };
}

// ================= ذخیره‌سازی و همگام‌سازی تب‌ها =================
const CONCURRENT_MERGE_MSG = 'این اطلاعات هم‌زمان در پنجره یا دستگاه دیگری تغییر کرده بود؛ تغییرات هر دو ادغام شد و چیزی از دست نرفت.';

function loadFromLocalStorage() {
  let parsed = null;
  RAW_STORAGE_DATA = null;
  const key = getShopStorageKey();
  try { RAW_STORAGE_DATA = localStorage.getItem(key) || (isDefaultShop() ? localStorage.getItem('zd') : null); } catch (e) { STORAGE_FULL = true; }
  if (RAW_STORAGE_DATA) {
    try {
      parsed = JSON.parse(RAW_STORAGE_DATA);
    } catch (e) {
      parsed = null;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      parsed = null;
      CORRUPT_DATA_FLAG = 1;
      try { localStorage.setItem(getShopCorruptKey(), RAW_STORAGE_DATA); } catch (x) {}
    }
  }
  return parsed;
}

function saveToLocalStorage() {
  const key = getShopStorageKey();
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem(key) || 'null'); } catch (e) {}
  const prevRev = LEDGER_STATE.rev;
  try {
    if (stored && (+stored.rev || 0) > KNOWN_SAVED_REV) {
      LEDGER_STATE = mergeLedgerStates(stored, LEDGER_STATE).S;
      STATE_REV_GEN++;
      MERGE_NOTICE_PENDING = 1;
    }
    const nextRev = Math.max(KNOWN_SAVED_REV, +LEDGER_STATE.rev || 0, stored && +stored.rev || 0) + 1;
    LEDGER_STATE.rev = nextRev;
    localStorage.setItem(key, JSON.stringify(LEDGER_STATE));
    KNOWN_SAVED_REV = nextRev;
    STORAGE_FULL = false;
    renderStorageWarningBanner();
    if (MERGE_NOTICE_PENDING) {
      MERGE_NOTICE_PENDING = 0;
      renderApp();
      showAlert(CONCURRENT_MERGE_MSG);
    } else {
      syncWithHost();
    }
    return true;
  } catch (e) {
    LEDGER_STATE.rev = prevRev;
    STORAGE_FULL = true;
    renderStorageWarningBanner();
    return false;
  }
}

function openShopDatabase(shopId) {
  return new Promise((res, rej) => {
    try {
      const req = indexedDB.open(getShopDbName(shopId), 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('k'); };
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
      req.onblocked = () => rej(new Error('blocked'));
    } catch (e) {
      rej(e);
    }
  });
}

const idbReadValue = (db, k) => new Promise((res, rej) => {
  try {
    const req = db.transaction('k').objectStore('k').get(k);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  } catch (e) {
    rej(e);
  }
});

function readShadowSnapshot(shopId) {
  try {
    const raw = localStorage.getItem(getShopShadowKey(shopId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.data || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) {
      return null;
    }
    return {
      rev: +parsed.rev || 0,
      unflushed: !!parsed.unflushed,
      ts: +parsed.ts || 0,
      data: parsed.data
    };
  } catch (e) {
    return null;
  }
}

function writeShadowSnapshot(shopId, stateObj, unflushed) {
  if (!stateObj || typeof stateObj !== 'object') return false;
  try {
    const payload = JSON.stringify({
      rev: +stateObj.rev || 0,
      unflushed: !!unflushed,
      ts: Date.now(),
      data: stateObj
    });
    localStorage.setItem(getShopShadowKey(shopId), payload);
    return true;
  } catch (e) {
    return false;
  }
}

function saveToIndexedDb() {
  const dbRef = ACTIVE_IDB, bchRef = SHOP_BROADCAST, chShop = ACTIVE_SHOP_ID;
  return new Promise(res => {
    let done = false;
    const finish = v => { if (!done) { done = true; res(v); } };
    if (!dbRef || chShop !== ACTIVE_SHOP_ID) return finish(false);
    try {
      const tx = dbRef.transaction('k', 'readwrite');
      const store = tx.objectStore('k');
      const getReq = store.get('S');
      let committedRev = 0;
      const prevRev = LEDGER_STATE ? LEDGER_STATE.rev : 0;
      getReq.onsuccess = () => {
        if (chShop !== ACTIVE_SHOP_ID || ACTIVE_IDB !== dbRef || !LEDGER_STATE) {
          try { tx.abort(); } catch (x) {}
          return;
        }
        try {
          const curStored = getReq.result;
          if (curStored && (+curStored.rev || 0) > KNOWN_SAVED_REV) {
            LEDGER_STATE = mergeLedgerStates(curStored, LEDGER_STATE).S;
            STATE_REV_GEN++;
            MERGE_NOTICE_PENDING = 1;
          }
          committedRev = Math.max(KNOWN_SAVED_REV, +LEDGER_STATE.rev || 0, curStored && +curStored.rev || 0) + 1;
          LEDGER_STATE.rev = committedRev;
          store.put(LEDGER_STATE, 'S');
        } catch (e) {
          try { tx.abort(); } catch (x) {}
        }
      };
      tx.oncomplete = () => {
        if (chShop !== ACTIVE_SHOP_ID || ACTIVE_IDB !== dbRef) return finish(true);
        if (committedRev > KNOWN_SAVED_REV) KNOWN_SAVED_REV = committedRev;
        STORAGE_FULL = false;
        writeShadowSnapshot(chShop, LEDGER_STATE, !!SAVE_PENDING);
        renderStorageWarningBanner();
        try { if (bchRef) bchRef.postMessage(KNOWN_SAVED_REV); } catch (e) {}
        if (MERGE_NOTICE_PENDING) {
          MERGE_NOTICE_PENDING = 0;
          renderApp();
          showAlert(CONCURRENT_MERGE_MSG);
        } else {
          syncWithHost();
        }
        finish(true);
      };
      tx.onabort = tx.onerror = () => {
        if (chShop !== ACTIVE_SHOP_ID || ACTIVE_IDB !== dbRef) return finish(false);
        if (LEDGER_STATE) LEDGER_STATE.rev = prevRev;
        STORAGE_FULL = true;
        renderStorageWarningBanner();
        finish(false);
      };
    } catch (e) {
      STORAGE_FULL = true;
      renderStorageWarningBanner();
      finish(false);
    }
  });
}

function saveLedger() {
  STATE_REV_GEN++;
  if (!ACTIVE_IDB) return saveToLocalStorage();
  writeShadowSnapshot(ACTIVE_SHOP_ID, LEDGER_STATE, true);
  SAVE_PENDING = 1;
  if (!ACTIVE_SAVE_LOOP) ACTIVE_SAVE_LOOP = runSaveLoop();
  return true;
}

async function runSaveLoop() {
  try {
    while (SAVE_PENDING) {
      SAVE_PENDING = 0;
      await saveToIndexedDb();
    }
  } finally {
    ACTIVE_SAVE_LOOP = null;
  }
}

const flushLedgerSaves = () => ACTIVE_SAVE_LOOP || Promise.resolve();

function adoptExternalState(remoteState) {
  if (!remoteState || typeof remoteState !== 'object' || (+remoteState.rev || 0) <= KNOWN_SAVED_REV || SAVE_PENDING || ACTIVE_SAVE_LOOP) return;
  LEDGER_STATE = remoteState;
  migrateAndSanitize();
  KNOWN_SAVED_REV = +LEDGER_STATE.rev || 0;
  STATE_REV_GEN++;
  if (ACTIVE_VIEW !== 'form') renderApp();
  renderStorageWarningBanner();
}

function stopSyncListeners() {
  try { if (SHOP_BROADCAST) { SHOP_BROADCAST.close(); SHOP_BROADCAST = null; } } catch (e) { SHOP_BROADCAST = null; }
  if (STORAGE_EVENT_HANDLER) {
    try { window.removeEventListener('storage', STORAGE_EVENT_HANDLER); } catch (e) {}
    STORAGE_EVENT_HANDLER = null;
  }
}

function startSyncListeners() {
  stopSyncListeners();
  const key = getShopStorageKey(), ch = getShopChannelName(), dbRef = ACTIVE_IDB, sid = ACTIVE_SHOP_ID;
  try {
    if (dbRef) {
      SHOP_BROADCAST = new BroadcastChannel(ch);
      SHOP_BROADCAST.onmessage = async () => {
        if (sid !== ACTIVE_SHOP_ID || ACTIVE_IDB !== dbRef) return;
        try {
          const remote = await idbReadValue(dbRef, 'S');
          if (sid !== ACTIVE_SHOP_ID || ACTIVE_IDB !== dbRef) return;
          adoptExternalState(remote);
        } catch (e) {}
      };
    } else {
      STORAGE_EVENT_HANDLER = e => {
        if (sid === ACTIVE_SHOP_ID && e.key === key && e.newValue) {
          try { adoptExternalState(JSON.parse(e.newValue)); } catch (x) {}
        }
      };
      window.addEventListener('storage', STORAGE_EVENT_HANDLER);
    }
  } catch (e) {}
}

function onShopDataReady() {
  if (RAW_STORAGE_DATA && LEDGER_STATE.ver !== SCHEMA_VERSION) {
    try { localStorage.setItem(getShopPreMigrationKey(), RAW_STORAGE_DATA); } catch (e) {}
  }
  migrateAndSanitize();
  KNOWN_SAVED_REV = +LEDGER_STATE.rev || 0;
  updateHeaderShopLabel();
  renderApp();
  renderStorageWarningBanner();
  if (CORRUPT_DATA_FLAG) {
    showAlert('اطلاعات ذخیره‌شده خراب بود و خوانده نشد؛ یک نسخه از آن جداگانه نگه داشته شد. از فایل پشتیبان بازیابی کنید.');
  }
}

function startLocalStorageMode() {
  ACTIVE_IDB = null;
  LEDGER_STATE = loadFromLocalStorage() || createEmptyLedger();
  try { localStorage.setItem('_gl_t', '1'); localStorage.removeItem('_gl_t'); } catch (e) { STORAGE_FULL = true; }
  onShopDataReady();
  startSyncListeners();
}

let SHOP_BOOT_SEQ = 0;
async function bootShopDatabase() {
  const sid = ACTIVE_SHOP_ID;
  const mySeq = ++SHOP_BOOT_SEQ;
  let db, stored;
  try {
    db = await openShopDatabase(sid);
    if (sid !== ACTIVE_SHOP_ID || mySeq !== SHOP_BOOT_SEQ) {
      try { db.close(); } catch (e) {}
      return true;
    }
    stored = await idbReadValue(db, 'S');
  } catch (e) {
    return false;
  }
  if (sid !== ACTIVE_SHOP_ID || mySeq !== SHOP_BOOT_SEQ) {
    try { db.close(); } catch (e) {}
    return true;
  }
  ACTIVE_IDB = db;
  const shadow = readShadowSnapshot(sid);
  if (stored && typeof stored === 'object' && !Array.isArray(stored)) {
    let needsShadowSync = false;
    if (shadow && shadow.data && (shadow.unflushed || shadow.rev > (+stored.rev || 0))) {
      LEDGER_STATE = mergeLedgerStates(stored, shadow.data).S;
      needsShadowSync = true;
    } else {
      LEDGER_STATE = stored;
    }
    RAW_STORAGE_DATA = null;
    onShopDataReady();
    startSyncListeners();
    if (needsShadowSync) {
      saveLedger();
      await flushLedgerSaves();
    }
    return true;
  }
  const lsData = loadFromLocalStorage();
  const hadLegacyData = !!RAW_STORAGE_DATA;
  if (lsData && shadow && shadow.data) LEDGER_STATE = mergeLedgerStates(lsData, shadow.data).S;
  else LEDGER_STATE = lsData || (shadow && shadow.data ? shadow.data : createEmptyLedger());
  onShopDataReady();
  startSyncListeners();
  if (hadLegacyData || (shadow && shadow.data)) {
    saveLedger();
    await flushLedgerSaves();
    if (!STORAGE_FULL && hadLegacyData) {
      try { localStorage.setItem(getShopPreIdbKey(), RAW_STORAGE_DATA); localStorage.removeItem(getShopStorageKey()); } catch (e) {}
    }
  }
  return true;
}

async function bootActiveShop() {
  updateHeaderShopLabel();
  if (!window.indexedDB) { startLocalStorageMode(); return; }
  const mainEl = byId('m');
  if (mainEl) mainEl.innerHTML = '<p class="hint">در حال بارگذاری مغازه…</p>';
  const ok = await bootShopDatabase();
  if (!ok) startLocalStorageMode();
}

let LIFECYCLE_PERSIST_INIT = false;
function flushOnPageLeave() {
  if (typeof LEDGER_STATE !== 'object' || !LEDGER_STATE) return;
  if (ACTIVE_IDB && (SAVE_PENDING || ACTIVE_SAVE_LOOP)) {
    writeShadowSnapshot(ACTIVE_SHOP_ID, LEDGER_STATE, true);
    flushLedgerSaves();
  }
}

function bootApp() {
  loadShopsRegistry();
  applyThemePreference();
  try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyThemePreference); } catch (e) {}
  try {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
  } catch (e) {}
  if (!LIFECYCLE_PERSIST_INIT) {
    LIFECYCLE_PERSIST_INIT = true;
    try {
      window.addEventListener('pagehide', flushOnPageLeave);
      window.addEventListener('beforeunload', flushOnPageLeave);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushOnPageLeave();
      });
    } catch (e) {}
  }
  bootActiveShop();
}
