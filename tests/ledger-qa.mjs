import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LEDGER_DIR = path.resolve(__dirname, '../public/ledger');

function createLedgerHarness() {
  const makeEl = id => ({
    id,
    value: '',
    innerHTML: '',
    textContent: '',
    className: '',
    checked: false,
    disabled: false,
    open: false,
    readOnly: false,
    style: {},
    dataset: {},
    classList: {
      _s: new Set(),
      add(c) { this._s.add(c); },
      remove(c) { this._s.delete(c); },
      toggle(c, f) {
        if (f === undefined) this._s.has(c) ? this._s.delete(c) : this._s.add(c);
        else if (f) this._s.add(c);
        else this._s.delete(c);
      },
      contains(c) { return this._s.has(c); }
    },
    children: [],
    appendChild(c) { this.children.push(c); return c; },
    remove() {},
    focus() {},
    select() {},
    scrollIntoView() {},
    click() {},
    addEventListener() {},
    removeEventListener() {},
    setAttribute() {},
    removeAttribute() {},
    hasAttribute() { return false; },
    getAttribute() { return ''; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; }
  });

  const domMap = new Map();
  [
    't-home', 't-people', 't-stmt', 't-rep', 't-bak', 't-set',
    'm', 'bn', 'shop-label', 'host_ver_box', 'toast', 'fab', 'bd', 'sh', 'cdlg'
  ].forEach(id => domMap.set(id, makeEl(id)));

  const ls = new Map();
  const listeners = new Map();
  const postedMessages = [];
  const sandbox = {
    console, Math, Date, JSON, Number, String, Array, Object, Set, Map, RegExp, Error, Promise,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    addEventListener: (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    removeEventListener: (ev, fn) => {
      const arr = listeners.get(ev);
      if (arr) listeners.set(ev, arr.filter(x => x !== fn));
    },
    _dispatchWindowEvent: (ev, payload) => {
      for (const fn of (listeners.get(ev) || [])) fn(payload);
    },
    _postedMessages: postedMessages,
    URL: { createObjectURL: () => 'blob:1', revokeObjectURL: () => {} },
    Blob: class { constructor(parts, opts) { this.parts = parts; this.opts = opts; } },
    crypto: {
      subtle: {
        digest: async (_alg, buf) => crypto.createHash('sha256').update(Buffer.from(buf)).digest()
      }
    },
    TextEncoder: class { encode(s) { return Buffer.from(s, 'utf8'); } },
    localStorage: {
      getItem: k => (ls.has(k) ? ls.get(k) : null),
      setItem: (k, v) => ls.set(k, String(v)),
      removeItem: k => ls.delete(k)
    },
    document: {
      getElementById: id => {
        if (!domMap.has(id)) domMap.set(id, makeEl(id));
        return domMap.get(id);
      },
      querySelector: () => null,
      querySelectorAll: sel => {
        if (sel === '.mny') {
          return Array.from(domMap.values()).filter(el => el.dataset && ('r' in el.dataset || 'overMax' in el.dataset));
        }
        return [];
      },
      createElement: tag => makeEl(tag),
      body: makeEl('body'),
      documentElement: makeEl('html'),
      addEventListener: () => {}
    },
    navigator: { clipboard: { writeText: async () => {} } },
    BroadcastChannel: class { postMessage() {} close() {} addEventListener() {} },
    indexedDB: null,
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    scrollTo: () => {}
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.parent = sandbox;
  sandbox.top = sandbox;
  sandbox.history = { replaceState() {}, pushState() {} };
  sandbox.location = { href: 'http://localhost:3000/ledger/app.html', origin: 'http://localhost:3000', search: '', hash: '' };
  sandbox.matchMedia = () => ({ matches: false, addEventListener() {} });

  vm.createContext(sandbox);
  const files = [
    'config.js', 'storage.js', 'calendar-balance.js', 'ui-dialogs.js',
    'form-calculator.js', 'opening-balance.js', 'transaction-form.js',
    'transaction-actions.js', 'people-checks.js', 'analytics.js',
    'reports-export.js', 'shops.js', 'views.js', 'app-init.js'
  ];
  for (const f of files) {
    vm.runInContext(fs.readFileSync(path.join(LEDGER_DIR, f), 'utf8'), sandbox, { filename: f });
  }

  return {
    run: code => vm.runInContext(code, sandbox),
    domMap
  };
}

test('T1: Weighted average realized PnL on partial closes', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    LEDGER_STATE.cur = 'irt';
    LEDGER_STATE.people = [
      { id: 1, name: 'فروشنده', ob: { st: 'ok' } },
      { id: 2, name: 'خریدار ۱', ob: { st: 'ok' } },
      { id: 3, name: 'خریدار ۲', ob: { st: 'ok' } }
    ];
    sanitizeLedgerState(LEDGER_STATE);
    LEDGER_STATE.tx = [
      { id: 1, g: 1, t: 1000, k: 'buy', p: 1, u: 'irr', v: -300000000, d: { it: 'cb1', q: 3, r: 100000000 } },
      { id: 2, g: 1, t: 1001, k: 'buy', p: 1, u: 'cb1', v: 3, d: {} },
      { id: 3, g: 2, t: 2000, k: 'sell', p: 2, u: 'irr', v: 240000000, d: { it: 'cb1', q: 2, r: 120000000 } },
      { id: 4, g: 2, t: 2001, k: 'sell', p: 2, u: 'cb1', v: -2, d: {} },
      { id: 5, g: 3, t: 3000, k: 'sell', p: 3, u: 'irr', v: 150000000, d: { it: 'cb1', q: 1, r: 150000000 } },
      { id: 6, g: 3, t: 3001, k: 'sell', p: 3, u: 'cb1', v: -1, d: {} }
    ];
    computeRealizedPnl();
  `);
  assert.equal(res.cb1.q, 0);
  assert.equal(res.cb1.p, 90000000);
});

test('T2: Toman mode rounds form & two-sided totals to multiples of 10 Rials (no 1-9 Rial dust)', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    LEDGER_STATE.cur = 'irt';
    LEDGER_STATE.people = [
      { id: 1, name: 'الف', ob: { st: 'ok' } },
      { id: 2, name: 'ب', ob: { st: 'ok' } }
    ];
    sanitizeLedgerState(LEDGER_STATE);
    openTransactionForm('sell', 1);
    FORM_STATE.step = 2;
    FORM_STATE.pid = 1;
    FORM_STATE.pid2 = 2;
    FORM_STATE.u = 'g';
    FORM_STATE.gm = 'w';
    FORM_STATE.duo = 1;
    FORM_STATE.pfMode = 'pct';
    byId('fw').value = '10';
    byId('mz').dataset.r = '206000000';
    byId('mz').value = '20,600,000';
    byId('tot').dataset.r = '0';
    byId('cw') && (byId('cw').textContent = '');
    byId('eq') && (byId('eq').textContent = '');
    byId('duo_pf_pct').value = '3';
    recalculateFormTotals();
    const dc = computeTwoSidedTrade();
    ({ mainTot: +byId('tot').dataset.r, buyTot: dc.buyTot, sellTot: dc.sellTot, profit: dc.profit });
  `);
  assert.equal(res.mainTot % 10, 0);
  assert.equal(res.buyTot % 10, 0);
  assert.equal(res.sellTot % 10, 0);
  assert.equal(res.profit % 10, 0);
  assert.equal(res.sellTot - res.buyTot, res.profit);
});

test('T3: Editing two-sided trade in tot mode from second party loads counterparty total accurately', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    LEDGER_STATE.cur = 'irt';
    LEDGER_STATE.people = [
      { id: 1, name: 'فروشنده', ob: { st: 'ok' } },
      { id: 2, name: 'خریدار', ob: { st: 'ok' } }
    ];
    sanitizeLedgerState(LEDGER_STATE);
    LEDGER_STATE.tx = [
      { id: 10, g: 10, t: 1000, k: 'buy', p: 1, u: 'irr', v: -500000000, d: { it: 'g', q: 10, r: 216590000, duo: 1, linkP: 2, linkG: 11, pft: 'tot', pfv: 550000000 } },
      { id: 11, g: 10, t: 1001, k: 'buy', p: 1, u: 'g', v: 10, d: { lg: 1, duo: 1 } },
      { id: 12, g: 11, t: 1002, k: 'sell', p: 2, u: 'irr', v: 550000000, d: { it: 'g', q: 10, r: 238249000, duo: 1, linkP: 1, linkG: 10, pft: 'tot', pfv: 550000000 } },
      { id: 13, g: 11, t: 1003, k: 'sell', p: 2, u: 'g', v: -10, d: { lg: 1, duo: 1 } }
    ];
    ACTIVE_PERSON_ID = 2;
    editTransaction(12);
    const dc = computeTwoSidedTrade();
    ({ mode: FORM_STATE.mode, pfMode: FORM_STATE.pfMode, duoTotR: FORM_STATE.duoTotR, buyTot: dc.buyTot, sellTot: dc.sellTot, profit: dc.profit });
  `);
  assert.equal(res.mode, 'sell');
  assert.equal(res.pfMode, 'tot');
  assert.equal(res.duoTotR, 500000000);
  assert.equal(res.buyTot, 500000000);
  assert.equal(res.sellTot, 550000000);
  assert.equal(res.profit, 50000000);
});

test('T4: Deleting counterparty referenced by two-sided linkP is blocked cleanly', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = m => { alerts.push(m); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);
      showPrompt = () => Promise.resolve('خریدار');
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.people = [
        { id: 1, name: 'فروشنده', ob: { st: 'ok' } },
        { id: 2, name: 'خریدار', ob: { st: 'ok' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);
      LEDGER_STATE.tx = [
        { id: 10, g: 10, t: 1000, k: 'buy', p: 1, u: 'irr', v: -500000000, d: { it: 'g', q: 10, duo: 1, linkP: 2, linkG: 11 } },
        { id: 11, g: 10, t: 1001, k: 'buy', p: 1, u: 'g', v: 10, d: { lg: 1, duo: 1 } },
        { id: 12, g: 11, t: 1002, k: 'sell', p: 2, u: 'irr', v: 550000000, d: { it: 'g', q: 10, duo: 1, linkP: 1, linkG: 10 } },
        { id: 13, g: 11, t: 1003, k: 'sell', p: 2, u: 'g', v: -10, d: { lg: 1, duo: 1 } },
        { id: 14, g: 14, t: 2000, k: 'recv', p: 2, u: 'irr', v: -550000000, d: { m: 'نقد' } },
        { id: 15, g: 15, t: 2001, k: 'pay', p: 2, u: 'g', v: 10, d: { m: 'نقد' } }
      ];
      ACTIVE_PERSON_ID = 2;
      await deleteActivePerson();
      return { stillExists: LEDGER_STATE.people.some(x => x.id === 2), alerts };
    })();
  `);
  assert.equal(res.stillExists, true);
  assert.equal(res.alerts.length, 1);
});

test('T5: Instant balance CSV export preserves gold unit, Toman cash, and open kind on re-import', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    LEDGER_STATE.cur = 'irt';
    LEDGER_STATE.people = [{ id: 1, name: 'علی رضایی', ob: { st: 'ok' } }];
    sanitizeLedgerState(LEDGER_STATE);
    LEDGER_STATE.tx = [
      { id: 1, g: 1, t: 5000, k: 'buy', p: 1, u: 'g', v: 15000, d: {} },
      { id: 2, g: 1, t: 5001, k: 'buy', p: 1, u: 'irr', v: -100000000, d: {} }
    ];
    const rep = buildPersonInstantBalanceReport(1);
    const csvTxt = rowsToCsv(extractReportRows(rep));
    buildCsvImportPlan(csvTxt);
  `);
  assert.equal(res.err, undefined);
  const goldItem = res.txs.find(x => x.u === 'g');
  const cashItem = res.txs.find(x => x.u === 'irr');
  assert.ok(goldItem, 'Gold row should resolve to unit g');
  assert.equal(goldItem.v, 15000);
  assert.equal(goldItem.k, 'open');
  assert.ok(cashItem, 'Cash row should resolve to unit irr');
  assert.equal(cashItem.v, -100000000);
  assert.equal(cashItem.k, 'open');
});

test('T6: Transfers deduplicate in search results, gold KPI, and financial analysis', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    LEDGER_STATE.people = [{ id: 1, name: 'الف', ob: { st: 'ok' } }, { id: 2, name: 'ب', ob: { st: 'ok' } }];
    sanitizeLedgerState(LEDGER_STATE);
    LEDGER_STATE.tx = [
      { id: 1, g: 1, t: 6000, k: 'tr', p: 1, u: 'g', v: -10000, d: { to: 2 } },
      { id: 2, g: 1, t: 6001, k: 'tr', p: 2, u: 'g', v: 10000, d: { from: 1 } }
    ];
    TX_SEARCH_FILTER = { name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
    const f = filterTransactions();
    const fin = computeFinancialAnalysis('all');
    ({ searchCount: f.items.length, goldG: f.stats.goldG, finTr: fin.txMix.tr, finActiveTx: fin.activeTxCount });
  `);
  assert.equal(res.searchCount, 1);
  assert.equal(res.goldG, 10000);
  assert.equal(res.finTr, 1);
  assert.equal(res.finActiveTx, 1);
});

test('T7: Invalid search date returns explicit dateErr instead of silent empty results', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    sanitizeLedgerState(LEDGER_STATE);
    TX_SEARCH_FILTER = { name: '', doc: '', role: 'all', dateText: '', from: '', to: '1405/13/01', type: 'all', showVoid: false };
    filterTransactions();
  `);
  assert.ok(res.dateErr);
  assert.equal(res.items.length, 0);
});

test('T8: Same-day opening balance is allowed when person already has tx today, and edits preserve audit trail', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = m => { alerts.push(m); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);
      showConfirmHtml = () => Promise.resolve(true);
      showPrompt = (_msg) => Promise.resolve('تایید');
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.people = [{ id: 1, name: 'شخص تست', ob: { st: 'pending' } }];
      sanitizeLedgerState(LEDGER_STATE);
      LEDGER_STATE.tx = [{ id: 1, g: 1, t: Date.now(), k: 'recv', p: 1, u: 'irr', v: 1000000, d: {} }];

      const today = getTodayJalali();
      const safety = validateOpeningBalanceSafety(1, { g: 5000 }, startOfDayTs(parseJalaliDate(today, 0)));
      openOpeningBalanceView(1, 'people');
      OPENING_BAL_FORM.items = [{ u: 'g', v: 5000 }];
      byId('ob_fd').value = today;
      byId('ob_nt').value = 'اول دوره';
      await submitOpeningBalance();
      const firstOpen = LEDGER_STATE.tx.filter(t => t.k === 'open' && !t.void);

      // Edit note on existing opening balance -> must void old leg and insert replacement with edOf
      openOpeningBalanceView(1, 'people');
      byId('ob_fd').value = today;
      byId('ob_nt').value = 'توضیح اصلاحی';
      await submitOpeningBalance();
      const voidOpen = LEDGER_STATE.tx.filter(t => t.k === 'open' && t.void);
      const activeOpen = LEDGER_STATE.tx.filter(t => t.k === 'open' && !t.void);
      return { safetyOk: safety.ok, firstCount: firstOpen.length, voidCount: voidOpen.length, activeCount: activeOpen.length, activeEdOf: activeOpen[0] && activeOpen[0].d && activeOpen[0].d.edOf, alerts };
    })();
  `);
  assert.equal(res.safetyOk, true);
  assert.equal(res.firstCount, 1);
  assert.equal(res.voidCount, 1);
  assert.equal(res.activeCount, 1);
  assert.ok(res.activeEdOf);
});

test('T9: Financial analysis accounts for unpriced assets in unpricedCount so category sums equal activePeopleCount', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    LEDGER_STATE.people = [{ id: 1, name: 'طلا دار', ob: { st: 'ok' } }, { id: 2, name: 'بی حساب', ob: { st: 'ok' } }];
    sanitizeLedgerState(LEDGER_STATE);
    LEDGER_STATE.tx = [{ id: 1, g: 1, t: 1000, k: 'recv', p: 1, u: 'g', v: 5000, d: {} }];
    computeFinancialAnalysis('all');
  `);
  assert.equal(res.activePeopleCount, 2);
  assert.equal(res.settledCount, 1);
  assert.equal(res.unpricedCount, 1);
  assert.equal(res.debtors.length + res.creditors.length + res.settledCount + res.unpricedCount, res.activePeopleCount);
});

test('T10: CSV injection neutralizes leading whitespace + formula and money input rejects unsafe precision overflow', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    LEDGER_STATE = createEmptyLedger();
    LEDGER_STATE.cur = 'irt';
    sanitizeLedgerState(LEDGER_STATE);
    const csvOut = rowsToCsv([[' =CMD()'], ['\\t+1+1']]);
    const el = byId('fq');
    el.value = '900719925474099312';
    onMoneyInput(el);
    const wordsOver = numberToPersianWords(1e21);
    ({ csvOut, overMax: el.dataset.overMax, rVal: el.dataset.r, wordsOver });
  `);
  assert.ok(res.csvOut.includes('"\' =CMD()"'));
  assert.ok(res.csvOut.includes('"\'\t+1+1"'));
  assert.equal(res.overMax, '1');
  assert.equal(res.rVal, '0');
  assert.ok(res.wordsOver.length > 0);
});

test('T11: Backup SHA-256 verification detects tampering and check bounce restores balance', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = () => Promise.resolve();
      showConfirm = () => Promise.resolve(true);
      toast = () => {};
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [{ id: 1, name: 'مشتری چک', ob: { st: 'ok' } }];
      sanitizeLedgerState(LEDGER_STATE);

      ACTIVE_PERSON_ID = 1;
      openTransactionForm('recv', 1);
      FORM_STATE.step = 2;
      FORM_STATE.pid = 1;
      FORM_STATE.u = 'irr';
      FORM_STATE.pm = 'چک';
      byId('fd').value = '1405/08/10';
      byId('fq').dataset.r = '50000000';
      byId('fq').value = '5,000,000';
      byId('fb').value = 'بابت چک';
      byId('fcn').value = '12345';
      byId('fcd').value = '1405/10/10';
      byId('fcb').value = 'ملی';
      byId('nt').value = '';
      await submitTransaction();
      const chkId = LEDGER_STATE.tx[0].id;
      const balBefore = getPersonBalance(1).irr;
      await markCheckBounced(chkId);
      const balAfterBounce = getPersonBalance(1).irr;

      const bak = await createShopBackup();
      const obj = JSON.parse(bak.text);
      obj.data.cur = 'irr';
      const parsedTampered = await parseBackupFile(JSON.stringify(obj));
      const tamperDetected = Boolean(parsedTampered && parsedTampered.err);
      return { balBefore, balAfterBounce, tamperDetected };
    })();
  `);
  assert.equal(res.balBefore, -50000000);
  assert.equal(res.balAfterBounce, 0);
  assert.equal(res.tamperDetected, true);
});

test('T12: Standalone cv placement & buying 10 coins then converting Rial debt to 750 gold leaves 10 coins untouched', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      let confirmCount = 0;
      showAlert = m => { throw new Error('Unexpected alert: ' + m); };
      showConfirm = () => { confirmCount++; return Promise.resolve(true); };
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [{ id: 1, name: 'شخص یک', ob: { st: 'ok' } }];
      sanitizeLedgerState(LEDGER_STATE);

      // Verify standalone placement in Home & Person views, and absence from recv/pay subOpsBar
      const homeHtml = renderHomeView();
      ACTIVE_PERSON_ID = 1;
      PERSON_TAB = 'ops';
      const personHtml = renderPersonView();
      openTransactionForm('recv', 1);
      const recvFormHtml = renderTransactionFormView();

      // 1) خرید ۱۰ عدد سکه تمام بانکی به ارزش هر عدد ۱,۰۰۰,۰۰۰,۰۰۰ ریال
      openTransactionForm('buy', 1);
      FORM_STATE.step = 2;
      FORM_STATE.pid = 1;
      FORM_STATE.u = 'cb1';
      byId('fd').value = getTodayJalali();
      byId('fq').value = '10';
      byId('rt').dataset.r = '1000000000';
      byId('rt').value = '100,000,000';
      recalculateFormTotals();
      byId('nt').value = 'خرید سکه';
      await submitTransaction();

      const balAfterBuy = getPersonBalance(1);

      // 2) ورود مستقیم به بخش مستقل «تبدیل / تسویه» -> خودکار جهت پول ← طلا را برمی‌گزیند
      openTransactionForm('cv', 1);
      const autoDir = getConvertDirection();
      const autoPickedU = FORM_STATE.u;
      const autoPickedTu = FORM_STATE.tu;

      byId('fd').value = getTodayJalali();
      byId('mz').dataset.r = '200000000';
      byId('mz').value = '20,000,000';
      recalculateFormTotals('mz');
      const calcWeightG = +byId('fw').value;
      await submitTransaction();

      const balAfterCv = getPersonBalance(1);
      return {
        homeHasCv: homeHtml.includes("openTransactionForm('cv')"),
        personHasCv: personHtml.includes("openTransactionForm('cv',1,'person')"),
        recvHasSubCv: recvFormHtml.includes("toggleSubTransactionMode('cv')"),
        recvHasSubTr: recvFormHtml.includes("toggleSubTransactionMode('tr')"),
        balAfterBuy,
        autoDir,
        autoPickedU,
        autoPickedTu,
        calcWeightG,
        balAfterCv,
        confirmCount
      };
    })();
  `);
  assert.equal(res.homeHasCv, true);
  assert.equal(res.personHasCv, true);
  assert.equal(res.recvHasSubCv, false);
  assert.equal(res.recvHasSubTr, true);
  assert.equal(res.balAfterBuy.cb1, 10);
  assert.equal(res.balAfterBuy.irr, -10000000000);
  assert.equal(res.autoDir, 'irr2g');
  assert.equal(res.autoPickedU, 'irr');
  assert.equal(res.autoPickedTu, 'g');
  assert.equal(res.calcWeightG, 216.59);
  assert.equal(res.balAfterCv.irr || 0, 0);
  assert.equal(res.balAfterCv.cb1, 10);
  assert.equal(res.balAfterCv.g, -216590);
  assert.equal(res.confirmCount, 1);
});

test('T13: Credit sale Rial receivable converted to 750 gold via open trade chip preserves coins and records refDoc', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = m => { throw new Error('Unexpected alert: ' + m); };
      showConfirm = () => Promise.resolve(true);
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [{ id: 1, name: 'خریدار سکه', ob: { st: 'ok' } }];
      sanitizeLedgerState(LEDGER_STATE);

      // فروش نسیه ۱۰ سکه به قیمت هر سکه ۱,۰۰۰,۰۰۰,۰۰۰ ریال -> cb1 = -10 (بدهی ما)، irr = +۱۰,۰۰۰,۰۰۰,۰۰۰ (طلب ما)
      ACTIVE_PERSON_ID = 1;
      openTransactionForm('sell', 1);
      FORM_STATE.step = 2;
      FORM_STATE.pid = 1;
      FORM_STATE.u = 'cb1';
      byId('fd').value = getTodayJalali();
      byId('fq').value = '10';
      byId('rt').dataset.r = '1000000000';
      byId('rt').value = '100,000,000';
      recalculateFormTotals();
      await submitTransaction();

      openTransactionForm('cv', 1);
      const obs = getConvertOpenObligations(1, 'irr');
      selectConvertObligation(obs[0].id, obs[0].r, obs[0].g, obs[0].doc);

      byId('fd').value = getTodayJalali();
      byId('mz').dataset.r = '200000000';
      recalculateFormTotals('mz');
      await submitTransaction();

      const bal = getPersonBalance(1);
      const cvPrimary = LEDGER_STATE.tx.find(t => t.k === 'cv' && !(t.d && t.d.lg));
      return {
        obsCount: obs.length,
        refDocSaved: cvPrimary && cvPrimary.d && cvPrimary.d.refDoc,
        bal,
        desc: formatTxDescription(cvPrimary)
      };
    })();
  `);
  assert.equal(res.obsCount, 1);
  assert.ok(res.refDocSaved);
  assert.equal(res.bal.irr || 0, 0);
  assert.equal(res.bal.cb1, -10);
  assert.equal(res.bal.g, 216590);
  assert.ok(res.desc.includes('تبدیل مانده پولی'));
  assert.ok(res.desc.includes('بابت معامله سند'));
});

test('T14: Gold-to-Money (g -> irr) partial & full conversions work symmetrically and block invalid over-balance or missing mazaneh', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = m => { alerts.push(m); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص بستانکار طلا', ob: { st: 'ok' } },
        { id: 2, name: 'شخص بدهکار طلا', ob: { st: 'ok' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);
      LEDGER_STATE.tx = [
        { id: 1, g: 1, t: Date.now() - 2000, k: 'open', p: 1, u: 'g', v: -216590, d: {} },
        { id: 2, g: 2, t: Date.now() - 1000, k: 'open', p: 2, u: 'g', v: 100000, d: {} }
      ];

      // 1) شخص ۱: بدهی طلایی به مغازه (-۲۱۶.۵۹ گرم)؛ تبدیل جزئی با باقی‌ماندن ۱۰۰ گرم و مسدودکردن خطاها
      ACTIVE_PERSON_ID = 1;
      openTransactionForm('cv', 1);
      const dir1 = getConvertDirection();
      byId('fd').value = getTodayJalali();
      await submitTransaction(); // بدون مظنه -> خطا (۱)

      byId('mz').dataset.r = '200000000';
      byId('fw').value = '300'; // بیشتر از مانده -> خطا (۲)
      recalculateFormTotals('fw');
      await submitTransaction();

      byId('cv_rem').value = '100';
      applyConvertDesiredRemaining(); // تبدیل ۱۱۶.۵۹ گرم
      await submitTransaction();
      const bal1 = getPersonBalance(1);

      // 2) شخص ۲: طلب طلایی مغازه (+۱۰۰ گرم) -> تبدیل کامل به پول
      ACTIVE_PERSON_ID = 2;
      openTransactionForm('cv', 2);
      byId('fd').value = getTodayJalali();
      byId('mz').dataset.r = '200000000';
      fillConvertFullBalance();
      await submitTransaction();
      const bal2 = getPersonBalance(2);

      return { dir1, alertCount: alerts.length, bal1, bal2 };
    })();
  `);
  assert.equal(res.dir1, 'g2irr');
  assert.equal(res.alertCount, 2);
  assert.equal(res.bal1.g, -100000);
  assert.equal(res.bal1.irr, -5382981670);
  assert.equal(res.bal2.g || 0, 0);
  assert.equal(res.bal2.irr, 4617018330);
});

test('T15: Editing a Money <-> Gold cv transaction allows direction switch, enforces edit reason, preserves void trail and PnL safety', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = m => { throw new Error('Unexpected alert: ' + m); };
      showConfirm = () => Promise.resolve(true);
      showPrompt = () => Promise.resolve('توافق جدید مظنه و جهت');
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [{ id: 1, name: 'شخص ویرایش', ob: { st: 'ok' } }];
      LEDGER_STATE.tx = [
        { id: 1, g: 1, t: Date.now() - 4000, k: 'open', p: 1, u: 'irr', v: -10000000000, d: {} },
        { id: 2, g: 2, t: Date.now() - 3000, k: 'open', p: 1, u: 'g', v: 200000, d: {} }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      ACTIVE_PERSON_ID = 1;
      openTransactionForm('cv', 1);
      byId('fd').value = getTodayJalali();
      byId('mz').dataset.r = '200000000';
      recalculateFormTotals('mz');
      await submitTransaction();

      const origPrimary = LEDGER_STATE.tx.find(t => t.k === 'cv' && !(t.d && t.d.lg));
      const origGoldLeg = LEDGER_STATE.tx.find(t => t.k === 'cv' && t.d && t.d.lg);
      // ویرایش حتی با کلیک روی لگ دوم (طلا) باید به فرم اصلی پول<-طلا بازگردد
      editTransaction(origGoldLeg.id);
      const loadedDir = getConvertDirection();
      const loadedMz = +byId('mz').dataset.r;
      const loadedFq = +byId('fq').dataset.r;

      // تغییر جهت در ویرایش از پول<-طلا به طلا<-پول برای ۱۰۰ گرم با مظنه ۲۵۰,۰۰۰,۰۰۰
      setConvertDirection('g2irr');
      byId('fw').value = '100';
      byId('mz').dataset.r = '250000000';
      recalculateFormTotals('fw');
      await submitTransaction();

      const bal = getPersonBalance(1);
      const activePrimary = LEDGER_STATE.tx.find(t => !t.void && t.k === 'cv' && !(t.d && t.d.lg));
      const voidedCount = LEDGER_STATE.tx.filter(t => t.k === 'cv' && t.void).length;
      const pnlMap = computeRealizedPnl();
      return {
        loadedDir, loadedMz, loadedFq,
        bal,
        voidedCount,
        edOf: activePrimary && activePrimary.d && activePrimary.d.edOf,
        origId: origPrimary.id,
        obSafe: validateOpeningBalanceSafety(1, { irr: -10000000000, g: 200000 }),
        pnlGold: pnlMap.g || null
      };
    })();
  `);
  assert.equal(res.loadedDir, 'irr2g');
  assert.equal(res.loadedMz, 200000000);
  assert.equal(res.loadedFq, 10000000000);
  assert.equal(res.bal.irr, -4228727090);
  assert.equal(res.bal.g, 100000);
  assert.equal(res.voidedCount, 2);
  assert.equal(res.edOf, res.origId);
  assert.equal(res.obSafe.ok, true);
  assert.equal(res.pnlGold.q, -100000);
  assert.equal(res.pnlGold.c, 5771272910);
  assert.equal(res.pnlGold.p, 0);
});

async function loadAppUpdateCore() {
  const esbuild = await import('esbuild');
  const corePath = path.resolve(__dirname, '../src/utils/appUpdateCore.ts');
  const src = fs.readFileSync(corePath, 'utf8');
  const { code } = esbuild.transformSync(src, { loader: 'ts', format: 'esm' });
  const dataUrl = 'data:text/javascript;base64,' + Buffer.from(code, 'utf8').toString('base64');
  return import(dataUrl);
}

test('T16: appUpdateCore version comparison prevents downgrades and validates version segments', async () => {
  const core = await loadAppUpdateCore();
  assert.equal(core.isNewerVersion('v0.258509.20', 'v0.258509.19'), true);
  assert.equal(core.isNewerVersion('0.258510.01', 'v0.258509.19'), true);
  assert.equal(core.isNewerVersion('v0.258509.19', 'v0.258509.19'), false);
  assert.equal(core.isNewerVersion('v0.258509.18', 'v0.258509.19'), false);
  assert.equal(core.isNewerVersion('v2.585.1', 'v0.258509.19'), false); // zero-epoch beats legacy scheme
  assert.equal(core.isNewerVersion('v0.258509.19', 'v2.585.1'), true);
  assert.equal(core.parseVersionParts('1.2.3a'), null);
  assert.deepEqual(core.parseVersionParts('v0.258509.19'), [0, 258509, 19]);
  assert.equal(core.normalizeReleaseNote({ version: '0.258509.20', added: ['  مورد جدید  ', ''] })?.added.length, 1);
});

test('T17: performSafeUpdateActivation preserves offline caches and SW when offline or server fails', async () => {
  const core = await loadAppUpdateCore();

  const makeMockEnv = (fetchImpl, online = true) => {
    const deletedCaches = [];
    const unregistered = [];
    const stored = new Map();
    let reloaded = 0;
    return {
      deletedCaches,
      unregistered,
      stored,
      get reloaded() { return reloaded; },
      opts: {
        fetchFn: fetchImpl,
        baseUrl: '/',
        currentVersion: 'v0.258509.19',
        remoteVersion: 'v0.258509.20',
        isOnline: () => online,
        cachesApi: {
          keys: async () => ['workbox-precache-v1', 'gold-ledger-html-cache'],
          delete: async k => { deletedCaches.push(k); return true; }
        },
        swApi: {
          getRegistrations: async () => [{
            installing: null,
            waiting: null,
            update: async () => {},
            unregister: async () => { unregistered.push('sw'); return true; }
          }]
        },
        storage: {
          setItem: (k, v) => stored.set(k, v),
          removeItem: k => stored.delete(k)
        },
        reloadPage: () => { reloaded += 1; },
        timeoutMs: 200
      }
    };
  };

  // Case 1: Offline
  const envOffline = makeMockEnv(async () => { throw new Error('should not fetch'); }, false);
  const resOffline = await core.performSafeUpdateActivation(envOffline.opts);
  assert.equal(resOffline.ok, false);
  assert.equal(envOffline.deletedCaches.length, 0);
  assert.equal(envOffline.unregistered.length, 0);
  assert.equal(envOffline.reloaded, 0);
  assert.equal(envOffline.stored.has(core.JUST_UPDATED_KEY), false);

  // Case 2: version.json returns 503
  const env503 = makeMockEnv(async () => ({ ok: false, status: 503, json: async () => ({}) }), true);
  const res503 = await core.performSafeUpdateActivation(env503.opts);
  assert.equal(res503.ok, false);
  assert.equal(env503.deletedCaches.length, 0);
  assert.equal(env503.unregistered.length, 0);
  assert.equal(env503.reloaded, 0);

  // Case 3: version.json ok, but /ledger/app.html fails with 502
  const envLedgerFail = makeMockEnv(async url => {
    if (String(url).includes('version.json')) {
      return { ok: true, status: 200, json: async () => ({ version: 'v0.258509.20' }) };
    }
    if (String(url).includes('ledger/app.html')) {
      return { ok: false, status: 502 };
    }
    return { ok: true, status: 200 };
  }, true);
  const resLedgerFail = await core.performSafeUpdateActivation(envLedgerFail.opts);
  assert.equal(resLedgerFail.ok, false);
  assert.equal(envLedgerFail.deletedCaches.length, 0);
  assert.equal(envLedgerFail.unregistered.length, 0);
  assert.equal(envLedgerFail.reloaded, 0);
});

test('T18: performSafeUpdateActivation clears caches, unregisters old SW, records marker, and reloads only after preflight succeeds', async () => {
  const core = await loadAppUpdateCore();
  const callOrder = [];
  const deletedCaches = [];
  const stored = new Map();
  let unregisteredCount = 0;
  let reloadedCount = 0;

  const res = await core.performSafeUpdateActivation({
    fetchFn: async (url, init) => {
      callOrder.push(`${init?.cache || 'default'}:${String(url).split('?')[0]}`);
      return { ok: true, status: 200, json: async () => ({ version: 'v0.258509.20' }) };
    },
    baseUrl: '/',
    currentVersion: 'v0.258509.19',
    remoteVersion: 'v0.258509.20',
    isOnline: () => true,
    cachesApi: {
      keys: async () => ['workbox-precache-v1'],
      delete: async k => { callOrder.push(`cache-del:${k}`); deletedCaches.push(k); return true; }
    },
    swApi: {
      getRegistrations: async () => [{
        installing: null,
        waiting: null,
        update: async () => { callOrder.push('sw-update'); },
        unregister: async () => { callOrder.push('sw-unreg'); unregisteredCount += 1; return true; }
      }]
    },
    storage: {
      setItem: (k, v) => { callOrder.push(`storage:${k}`); stored.set(k, v); },
      removeItem: k => stored.delete(k)
    },
    reloadPage: () => { callOrder.push('reload'); reloadedCount += 1; },
    installWaitMs: 50
  });

  assert.equal(res.ok, true);
  assert.equal(stored.get(core.JUST_UPDATED_KEY), 'v0.258509.19');
  assert.ok(deletedCaches.includes('workbox-precache-v1'));
  assert.equal(unregisteredCount, 1);
  assert.equal(reloadedCount, 1);
  // Preflight probes must execute BEFORE cache deletion and SW unregister
  const firstDelIdx = callOrder.findIndex(x => x.startsWith('cache-del:'));
  const preflightIdx = callOrder.indexOf('no-store:/ledger/app.html');
  assert.ok(preflightIdx >= 0 && firstDelIdx > preflightIdx);
});

test('T19: Consent-only update policy and manual Settings update buttons sync cleanly without auto-reloading', async () => {
  const viteCfg = fs.readFileSync(path.resolve(__dirname, '../vite.config.ts'), 'utf8');
  const hookSrc = fs.readFileSync(path.resolve(__dirname, '../src/hooks/useAppUpdate.ts'), 'utf8');
  const hookCodeNoComments = hookSrc.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  assert.match(viteCfg, /registerType:\s*['"]prompt['"]/);
  assert.doesNotMatch(hookCodeNoComments, /updateSW(?:Ref\.current)?\s*\(\s*true\s*\)/);

  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const sent = [];
      const alerts = [];
      let confirmAnswer = false;
      window.parent = {
        postMessage(msg, origin) { sent.push({ msg, origin }); }
      };
      navigator.onLine = true;
      showAlert = m => { alerts.push(m); return Promise.resolve(); };
      showConfirmHtml = () => Promise.resolve(confirmAnswer);

      // Simulate receiving gl:host-info with update available -> must NOT apply or reload automatically
      window._dispatchWindowEvent('message', {
        origin: 'http://localhost:3000',
        data: {
          type: 'gl:host-info',
          version: 'v0.258509.19',
          remoteVersion: 'v0.258509.20',
          updateAvailable: true,
          updateApplying: false,
          checking: false,
          checkStatus: 'update-available',
          currentReleaseNotes: { version: 'v0.258509.19', added: ['a'], changed: [] },
          remoteReleaseNotes: { version: 'v0.258509.20', added: ['b'], changed: [] }
        }
      });
      const autoAppliedCount = sent.filter(x => x.msg.type === 'gl:apply-update').length;
      const cardBefore = buildHostUpdateCardHtml();

      // Manual check -> update-available -> user clicks Cancel (later) -> must NOT apply
      confirmAnswer = false;
      checkAppUpdate();
      const checkDispatched = sent.some(x => x.msg.type === 'gl:check-update');
      const cardWhileChecking = buildHostUpdateCardHtml();
      window._dispatchWindowEvent('message', {
        origin: 'http://localhost:3000',
        data: {
          type: 'gl:update-status',
          status: 'update-available',
          version: 'v0.258509.19',
          remoteVersion: 'v0.258509.20',
          remoteReleaseNotes: { version: 'v0.258509.20', added: ['b'], changed: [] }
        }
      });
      await Promise.resolve();
      await Promise.resolve();
      const appliedAfterCancel = sent.filter(x => x.msg.type === 'gl:apply-update').length;

      // User explicitly clicks Install button -> sends gl:apply-update -> failure resets button and alerts user
      await applyAppUpdate();
      const appliedAfterClick = sent.filter(x => x.msg.type === 'gl:apply-update').length;
      const applyingFlagDuring = HOST_UPDATE_APPLYING;
      window._dispatchWindowEvent('message', {
        origin: 'http://localhost:3000',
        data: {
          type: 'gl:apply-update-result',
          ok: false,
          error: 'اتصال برقرار نیست'
        }
      });

      // Manual check -> up-to-date
      checkAppUpdate();
      window._dispatchWindowEvent('message', {
        origin: 'http://localhost:3000',
        data: {
          type: 'gl:update-status',
          status: 'up-to-date',
          version: 'v0.258509.19',
          remoteVersion: 'v0.258509.19'
        }
      });

      return {
        autoAppliedCount,
        hasInstallBtn: cardBefore.includes('تأیید و نصب نسخه جدید'),
        hasCheckBtn: cardBefore.includes('بررسی دستی نسخه جدید'),
        hasNotesBtn: cardBefore.includes('تغییرات این نسخه'),
        checkDispatched,
        checkingDisabled: cardWhileChecking.includes('در حال بررسی نسخه جدید…'),
        appliedAfterCancel,
        appliedAfterClick,
        applyingFlagDuring,
        applyingFlagAfterFail: HOST_UPDATE_APPLYING,
        alerts
      };
    })();
  `);

  assert.equal(res.autoAppliedCount, 0);
  assert.equal(res.hasInstallBtn, true);
  assert.equal(res.hasCheckBtn, true);
  assert.equal(res.hasNotesBtn, true);
  assert.equal(res.checkDispatched, true);
  assert.equal(res.checkingDisabled, true);
  assert.equal(res.appliedAfterCancel, 0);
  assert.equal(res.appliedAfterClick, 1);
  assert.equal(res.applyingFlagDuring, true);
  assert.equal(res.applyingFlagAfterFail, false);
  assert.equal(res.alerts.length, 2);
  assert.match(res.alerts[0], /اتصال برقرار نیست/);
  assert.match(res.alerts[1], /آخرین نسخه برنامه هستید/);
});

test('T20: Voiding moves transaction from کارنامه to اسناد باطل شده inside ابزار حساب, supports restore & irreversible permanent delete', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = msg => { alerts.push(msg); return Promise.resolve(); };
      showPrompt = () => Promise.resolve('اشتباه در مبلغ');
      showConfirm = () => Promise.resolve(true);
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'فروشنده اول', ob: { st: 'ok' } },
        { id: 2, name: 'خریدار دوم', ob: { st: 'ok' } }
      ];
      LEDGER_STATE.tx = [
        { id: 1, g: 1, doc: '1405-0001', t: 1000, k: 'buy', p: 1, u: 'irr', v: -1000000000, d: { it: 'cb1', q: 10, c: 10, wt: 81.33, r: 100000000, rcvG: 2 } },
        { id: 2, g: 1, doc: '1405-0001', t: 1001, k: 'buy', p: 1, u: 'cb1', v: 10, d: { lg: 1, wt: 81.33 } },
        { id: 3, g: 2, doc: '1405-0002', t: 1002, k: 'recv', p: 1, u: 'cb1', v: -10, d: { autoRcv: 1, linkBuyG: 1 } },
        { id: 4, g: 3, doc: '1405-0003', t: 2000, k: 'recv', p: 1, u: 'irr', v: -50000000, d: { pm: 'نقد' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      ACTIVE_VIEW = 'person';
      ACTIVE_PERSON_ID = 1;

      // Before void: 3 docs in کارنامه, 0 in اسناد باطل شده (inside ابزار حساب)
      PERSON_TAB = 'tx';
      const txHtmlBefore = renderPersonView();
      PERSON_TAB = 'tools';
      const voidHtmlBefore = renderPersonView();

      // Guard: permanent delete on active tx is blocked
      await permanentlyDeleteTransaction(1);
      const txCountAfterBlockedDelete = LEDGER_STATE.tx.length;

      // Void buy doc (id 1) -> moves to اسناد باطل شده inside ابزار حساب
      await toggleVoidTransaction(1);
      const balAfterVoid = getPersonBalance(1);
      PERSON_TAB = 'tx';
      const txHtmlAfterVoid = renderPersonView();
      PERSON_TAB = 'tools';
      const voidHtmlAfterVoid = renderPersonView();

      // Guard: editing date/note on voided tx is blocked
      await editTransactionDateAndNote(1);

      // Restore from اسناد باطل شده -> returns to کارنامه
      await toggleVoidTransaction(1);
      const balAfterRestore = getPersonBalance(1);
      PERSON_TAB = 'tx';
      const txHtmlAfterRestore = renderPersonView();
      PERSON_TAB = 'tools';
      const voidHtmlAfterRestore = renderPersonView();

      // Void again: wrong confirmation keyword must abort permanent delete, then 'تایید' succeeds
      await toggleVoidTransaction(1);
      showPrompt = () => Promise.resolve('حذف');
      await permanentlyDeleteTransaction(1);
      const countAfterWrongKeyword = LEDGER_STATE.tx.length;

      showPrompt = () => Promise.resolve('تایید');
      await permanentlyDeleteTransaction(1);
      const remainingIds = LEDGER_STATE.tx.map(t => t.id);
      const hasDeleteAudit = LEDGER_STATE.log.some(l => l.a && l.a.includes('حذف کامل سند باطل‌شده'));

      return {
        alerts,
        txTabBefore: txHtmlBefore.includes('کارنامه (۳)') && txHtmlBefore.includes('ابزار حساب') && !txHtmlBefore.includes('باطل‌شده‌ها ('),
        voidTabBeforeEmpty: voidHtmlBefore.includes('اسناد باطل شده') && voidHtmlBefore.includes('۰ سند') && voidHtmlBefore.includes('سند باطل‌شده‌ای برای این شخص وجود ندارد'),
        txCountAfterBlockedDelete,
        balIrrAfterVoid: balAfterVoid.irr || 0,
        balCb1AfterVoid: balAfterVoid.cb1 || 0,
        txTabAfterVoid: txHtmlAfterVoid.includes('کارنامه (۱)') && !txHtmlAfterVoid.includes('۱۴۰۵-۰۰۰۱'),
        voidTabHasDocAndActions: voidHtmlAfterVoid.includes('اسناد باطل شده') && voidHtmlAfterVoid.includes('۲ سند') && voidHtmlAfterVoid.includes('۱۴۰۵-۰۰۰۱') && voidHtmlAfterVoid.includes('بازگردانی به کارنامه') && voidHtmlAfterVoid.includes('حذف کامل') && voidHtmlAfterVoid.includes('اشتباه در مبلغ'),
        balIrrAfterRestore: balAfterRestore.irr || 0,
        balCb1AfterRestore: balAfterRestore.cb1 || 0,
        txTabAfterRestore: txHtmlAfterRestore.includes('کارنامه (۳)') && txHtmlAfterRestore.includes('۱۴۰۵-۰۰۰۱'),
        voidTabAfterRestoreEmpty: voidHtmlAfterRestore.includes('اسناد باطل شده') && voidHtmlAfterRestore.includes('۰ سند'),
        countAfterWrongKeyword,
        remainingIds,
        hasDeleteAudit
      };
    })();
  `);

  assert.equal(res.txTabBefore, true);
  assert.equal(res.voidTabBeforeEmpty, true);
  assert.equal(res.txCountAfterBlockedDelete, 4);
  assert.equal(res.balIrrAfterVoid, -50000000);
  assert.equal(res.balCb1AfterVoid, 0);
  assert.equal(res.txTabAfterVoid, true);
  assert.equal(res.voidTabHasDocAndActions, true);
  assert.equal(res.balIrrAfterRestore, -1050000000);
  assert.equal(res.balCb1AfterRestore, 0);
  assert.equal(res.txTabAfterRestore, true);
  assert.equal(res.voidTabAfterRestoreEmpty, true);
  assert.equal(res.countAfterWrongKeyword, 4);
  assert.equal(JSON.stringify(res.remainingIds), JSON.stringify([4]));
  assert.equal(res.hasDeleteAudit, true);
  assert.ok(res.alerts.some(a => a.includes('کلمه «تایید» وارد نشد')));
});

test('T21: Buy and Sell transactions render as a single unified document with exact details across ledger, search, statements, reports, and share text', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [{ id: 1, name: 'همکار طلا', ob: { st: 'ok' } }];
      LEDGER_STATE.tx = [
        { id: 1, g: 1, doc: '1405-0010', t: 10000, k: 'buy', p: 1, u: 'irr', v: -1000000000, d: { it: 'cb1', q: 10, c: 10, wt: 81.33, r: 100000000 } },
        { id: 2, g: 1, doc: '1405-0010', t: 10001, k: 'buy', p: 1, u: 'cb1', v: 10, d: { lg: 1, wt: 81.33 } },
        { id: 3, g: 2, doc: '1405-0011', t: 20000, k: 'sell', p: 1, u: 'irr', v: 300000000, d: { it: 'g', q: 5000, r: 60000000, m: 259908000 } },
        { id: 4, g: 2, doc: '1405-0011', t: 20001, k: 'sell', p: 1, u: 'g', v: -5000, d: { lg: 1 } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      ACTIVE_VIEW = 'person';
      ACTIVE_PERSON_ID = 1;
      PERSON_TAB = 'tx';
      const personHtml = renderPersonView();
      const cardCount = (personHtml.match(/class="tx swipe-card/g) || []).length;
      const hasNoLegacyCommitPhrase = !personHtml.includes('تعهد کالا');

      const coinAmtTxt = formatUnitAmount(10, 'cb1');
      const buyCashTxt = formatUnitAmount(1000000000, 'irr');
      const goldAmtTxt = formatUnitAmount(5000, 'g');

      // Search results
      TX_SEARCH_FILTER = { name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
      renderSearchResults();
      const srchHtml = byId('srch-res').innerHTML;
      const srchCardCount = (srchHtml.match(/class="tx swipe-card/g) || []).length;

      // Person Statement & Period Report
      const pstRep = buildPersonStatementReport(1, 0, Infinity);
      const pstHtml = renderReportHtml(pstRep);
      const pstTxt = renderReportTxt(pstRep);
      const pstCsv = pstRep.csv();
      const pstTableBlock = pstRep.blocks.find(b => b.t === 'tbl' && b.cols && b.cols[0] && b.cols[0].h === 'ردیف / سند');

      const perRep = buildPeriodReport(0, Infinity, 'گزارش جامع');
      const perTableBlock = perRep.blocks.find(b => b.t === 'tbl' && b.cols && b.cols[0] && b.cols[0].h === 'زمان / شماره سند');

      // Share text
      const shareTxt = buildPersonShareSummary();

      return {
        rawTxCount: LEDGER_STATE.tx.length,
        cardCount,
        hasNoLegacyCommitPhrase,
        hasUnifiedTabCount: personHtml.includes('کارنامه (۲)'),
        hasPairValsInCard: personHtml.includes('tx-pair-vals') && personHtml.includes(coinAmtTxt) && personHtml.includes(buyCashTxt),
        hasRateAndEffectInCard: personHtml.includes('نرخ هر واحد') && personHtml.includes('اثر حساب: طلب کالا'),
        srchCardCount,
        srchHasNoLegacyCommit: !srchHtml.includes('تعهد کالا'),
        srchHasPairVals: srchHtml.includes('tx-pair-vals') && srchHtml.includes(goldAmtTxt),
        pstRowCount: pstTableBlock ? pstTableBlock.rows.length : -1,
        perRowCount: perTableBlock ? perTableBlock.rows.length : -1,
        pstHtmlNoLegacyCommit: !pstHtml.includes('تعهد کالا'),
        pstTxtHasBothAmounts: pstTxt.includes(coinAmtTxt) && pstTxt.includes(buyCashTxt),
        pstCsvRowCount: pstCsv.length,
        shareHasTwoUnifiedDocs: (shareTxt.match(/\\[سند /g) || []).length === 2 && shareTxt.includes('⇄') && !shareTxt.includes('تعهد کالا')
      };
    })();
  `);

  assert.equal(res.rawTxCount, 4);
  assert.equal(res.cardCount, 2);
  assert.equal(res.hasNoLegacyCommitPhrase, true);
  assert.equal(res.hasUnifiedTabCount, true);
  assert.equal(res.hasPairValsInCard, true);
  assert.equal(res.hasRateAndEffectInCard, true);
  assert.equal(res.srchCardCount, 2);
  assert.equal(res.srchHasNoLegacyCommit, true);
  assert.equal(res.srchHasPairVals, true);
  assert.equal(res.pstRowCount, 2);
  assert.equal(res.perRowCount, 2);
  assert.equal(res.pstHtmlNoLegacyCommit, true);
  assert.equal(res.pstTxtHasBothAmounts, true);
  assert.ok(res.pstCsvRowCount >= 5);
  assert.equal(res.shareHasTwoUnifiedDocs, true);
});

test('T22: Flexible equal-value Two-Sided gold trade (100g @ 1000 = 100000 sold to P1, bought from P2 @ 990/g => 101.010g) & auto-delivery', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = m => { throw new Error('unexpected alert: ' + m); };
      showConfirm = () => Promise.resolve(true);
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص اول (خریدار)', ob: { st: 'zero' } },
        { id: 2, name: 'شخص دوم (فروشنده)', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // Start selling 100g gold @ 1,000 per gram (= 100,000) to Person 1
      openTransactionForm('sell', 1);
      toggleTwoSidedTrade(true);
      selectFormPerson(2, 'pid2');
      setTwoSidedCalcType('flex');

      byId('fd').value = getTodayJalali();
      byId('fw').value = '100';
      setMoneyInputRial(byId('fpg'), 1000);
      recalculateFormTotals('fpg');

      // Person 2: equal-value enabled by default, enter 990 per gram -> should calculate 101.010 g
      setMoneyInputRial(byId('duo2_pg'), 990);
      onDuoFlexInput('pg');

      const preview1 = byId('duo_prev').innerHTML;
      const calcBeforeSave = computeTwoSidedTrade();
      const q2InputAfterPg = byId('duo2_q').value;
      const tot2AfterPg = +byId('duo2_tot').dataset.r;
      const mz2AfterPg = +byId('duo2_mz').dataset.r;

      await submitTransaction();

      const bal1 = getPersonBalance(1);
      const bal2 = getPersonBalance(2);
      const netGold = (bal1.g || 0) + (bal2.g || 0);
      const netCash = (bal1.irr || 0) + (bal2.irr || 0);
      const pnl = computeRealizedPnl();

      // Now verify a second trade with auto-delivery (duoRcv = true) delivers P2's buyQv (-101010 mg), NOT P1's -100000 mg
      openTransactionForm('sell', 1);
      toggleTwoSidedTrade(true);
      selectFormPerson(2, 'pid2');
      setTwoSidedCalcType('flex');
      toggleTwoSidedDelivery(true);
      byId('fd').value = getTodayJalali();
      byId('fw').value = '100';
      setMoneyInputRial(byId('fpg'), 1000);
      recalculateFormTotals('fpg');
      setMoneyInputRial(byId('duo2_pg'), 990);
      onDuoFlexInput('pg');
      await submitTransaction();

      const recvLeg = LEDGER_STATE.tx.find(t => t.k === 'recv' && t.d && t.d.autoRcv);
      const bal2AfterRcv = getPersonBalance(2);

      return {
        q2InputAfterPg,
        tot2AfterPg,
        mz2AfterPg,
        calcBuyQv: calcBeforeSave.buyQv,
        calcSellQv: calcBeforeSave.sellQv,
        calcQDiff: calcBeforeSave.qDiff,
        calcQDiffPct: calcBeforeSave.qDiffPct,
        previewHas101: preview1.includes('۱۰۱') && preview1.includes('۱٫۰۱۰') && preview1.includes('۱٫۰۱٪'),
        bal1Irr: bal1.irr || 0,
        bal1G: bal1.g || 0,
        bal2Irr: bal2.irr || 0,
        bal2G: bal2.g || 0,
        netGold,
        netCash,
        realizedGold: pnl.g ? pnl.g.p : 0,
        recvLegV: recvLeg ? recvLeg.v : 0,
        bal2GoldAfterRcv: bal2AfterRcv.g || 0
      };
    })();
  `);

  assert.equal(res.q2InputAfterPg, '101.01');
  assert.equal(res.tot2AfterPg, 100000);
  assert.equal(res.mz2AfterPg, 4290);
  assert.equal(res.calcBuyQv, 101010);
  assert.equal(res.calcSellQv, 100000);
  assert.equal(res.calcQDiff, 1010);
  assert.equal(res.calcQDiffPct, 1.01);
  assert.equal(res.previewHas101, true);
  assert.equal(res.bal1Irr, 100000);
  assert.equal(res.bal1G, -100000);
  assert.equal(res.bal2Irr, -100000);
  assert.equal(res.bal2G, 101010);
  assert.equal(res.netGold, 1010);
  assert.equal(res.netCash, 0);
  assert.ok(Math.abs(res.realizedGold - 1000) <= 10, 'Realized PnL on 100g @ 1000 minus weighted avg 990 should be ~1,000');
  assert.equal(res.recvLegV, -101010);
  assert.equal(res.bal2GoldAfterRcv, 101010);
});

test('T23: Multi-driver bidirectional field calculations (mz<->pg, qty<->tot, coins integer guard, Party 1 fpg, edit round-trip)', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = m => { alerts.push(m); return Promise.resolve(); };
      showPrompt = () => Promise.resolve('اصلاح نرخ');
      showConfirm = () => Promise.resolve(true);
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص الف', ob: { st: 'zero' } },
        { id: 2, name: 'شخص ب', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1) Party 1 mizan -> fpg sync, and fpg -> mizan sync
      openTransactionForm('sell', 1);
      toggleTwoSidedTrade(true);
      selectFormPerson(2, 'pid2');
      setTwoSidedCalcType('flex');

      byId('fd').value = getTodayJalali();
      byId('fw').value = '50';
      setMoneyInputRial(byId('fpg'), 2000);
      recalculateFormTotals('fpg');
      const mainTotFromFpg = +byId('tot').dataset.r;
      const mainMzFromFpg = +byId('mz').dataset.r;

      // 2) Turn equal-value OFF -> edit rate & qty -> total updates; then edit tot -> qty updates
      toggleTwoSidedEqualValue(false);
      setMoneyInputRial(byId('duo2_pg'), 1900);
      onDuoFlexInput('pg');
      byId('duo2_q').value = '60';
      onDuoFlexInput('q');
      const totAfterRateAndQty = +byId('duo2_tot').dataset.r; // 60 * 1900 = 114000

      setMoneyInputRial(byId('duo2_tot'), 152000);
      onDuoFlexInput('tot');
      // Since prevDim was 'rate' (pg=1900), editing tot computes q2 = 152000 / 1900 = 80
      const qAfterTotEdit = byId('duo2_q').value;

      // Submit and test edit round-trip
      await submitTransaction();
      const sellTx = LEDGER_STATE.tx.find(t => t.k === 'sell' && t.u === 'irr');
      editTransaction(sellTx.id);
      const restoredMode = FORM_STATE.duoCalcType;
      const restoredEq = FORM_STATE.duo2Eq;
      const restoredQ2 = byId('duo2_q') ? byId('duo2_q').value : '';
      const restoredTot2 = byId('duo2_tot') ? +byId('duo2_tot').dataset.r : 0;

      return {
        mainTotFromFpg,
        mainMzFromFpg,
        totAfterRateAndQty,
        qAfterTotEdit,
        restoredMode,
        restoredEq,
        restoredQ2,
        restoredTot2,
        alerts
      };
    })();
  `);

  const hCoins = createLedgerHarness();
  const resCoins = await hCoins.run(`
    (async () => {
      const alerts = [];
      showAlert = m => { alerts.push(m); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص الف', ob: { st: 'zero' } },
        { id: 2, name: 'شخص ب', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      openTransactionForm('sell', 1);
      selectFormUnit('cb1');
      toggleTwoSidedTrade(true);
      selectFormPerson(2, 'pid2');
      setTwoSidedCalcType('flex');
      byId('fd').value = getTodayJalali();
      byId('fq').value = '10';
      setMoneyInputRial(byId('rt'), 100000);
      recalculateFormTotals('rt');
      setMoneyInputRial(byId('duo2_rt'), 90000);
      onDuoFlexInput('rt');
      const coinAutoQ = byId('duo2_q').value; // 1000000 / 90000 = 11.111 -> rounded integer '11'
      const coinPreview = byId('duo_prev').innerHTML;
      snapDuoFlexCoinTotal();
      const coinSnappedTot = +byId('duo2_tot').dataset.r; // 11 * 90000 = 990000

      // Typing fractional coin manually triggers warning preview & blocked alert on submit
      byId('duo2_q').value = '11.5';
      onDuoFlexInput('q');
      const badCoinPreview = byId('duo_prev').innerHTML;
      await submitTransaction();

      return {
        coinAutoQ,
        coinHasSnapBtn: coinPreview.includes('snapDuoFlexCoinTotal()'),
        coinSnappedTot,
        badCoinPreviewWarn: badCoinPreview.includes('عدد صحیح'),
        blockedCoinAlert: alerts.some(a => a.includes('تعداد سکه در معامله شخص دوم باید عدد صحیح باشد'))
      };
    })();
  `);

  assert.equal(res.mainTotFromFpg, 100000);
  assert.equal(res.mainMzFromFpg, 8660);
  assert.equal(res.totAfterRateAndQty, 114000);
  assert.equal(res.qAfterTotEdit, '80');
  assert.equal(res.restoredMode, 'flex');
  assert.equal(res.restoredEq, false);
  assert.equal(res.restoredQ2, '80');
  assert.equal(res.restoredTot2, 152000);
  assert.equal(resCoins.coinAutoQ, '11');
  assert.equal(resCoins.coinHasSnapBtn, true);
  assert.equal(resCoins.coinSnappedTot, 990000);
  assert.equal(resCoins.badCoinPreviewWarn, true);
  assert.equal(resCoins.blockedCoinAlert, true);
});

test('T24: UI/UX & Persian RTL regression checks (swipe directions, swipe CSS accent edge, undefined CSS vars)', () => {
  const cssSrc = fs.readFileSync(path.resolve(__dirname, '../public/ledger/styles.css'), 'utf8');
  const appInitSrc = fs.readFileSync(path.resolve(__dirname, '../public/ledger/app-init.js'), 'utf8');
  const analyticsSrc = fs.readFileSync(path.resolve(__dirname, '../public/ledger/analytics.js'), 'utf8');
  const viewsSrc = fs.readFileSync(path.resolve(__dirname, '../public/ledger/views.js'), 'utf8');

  // Undefined var(--a) removed from analytics.js
  assert.equal(/var\(--a\)/.test(analyticsSrc), false);
  // RTL swipe card left edge / right edge accent bar alignment
  assert.match(cssSrc, /\.swipe-card\.sw-act-l\s*\{[^}]*inset\s+-4px\s+0\s+0\s+var\(--ac\)/);
  assert.match(cssSrc, /\.swipe-card\.sw-act-r\s*\{[^}]*inset\s+4px\s+0\s+0\s+var\(--w\)/);
  // Disabled hover suppression and RTL numeric isolation
  assert.match(cssSrc, /button:not\(:disabled\):hover/);
  assert.match(cssSrc, /\.home-time\s*\{[^}]*direction:\s*ltr;[^}]*unicode-bidi:\s*isolate/);
  // RTL tab swipe advances left swipe (dx < 0) forward to next tab in DOM order
  assert.match(appInitSrc, /cur\.dx\s*<\s*0\s*\?\s*idx\s*\+\s*1\s*:\s*idx\s*-\s*1/);
  // RTL period step arrows & search hint
  assert.ok(viewsSrc.includes('› قبلی') && viewsSrc.includes('بعدی ‹'));
  assert.ok(viewsSrc.includes('به راست: ویرایش / بازگردانی'));
});

test('T25: Money word hints omit به حروف and use fixed CSS height; two-sided profit/weight percentages render in both modes and saved docs', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = m => { throw new Error('unexpected alert: ' + m); };
      showConfirm = () => Promise.resolve(true);
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص اول', ob: { st: 'zero' } },
        { id: 2, name: 'شخص دوم', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1) Word hints omit 'به حروف' in both Toman and Rial modes
      openTransactionForm('recv', 1);
      selectFormUnit('irr');
      const fqEl = byId('fq');
      setMoneyInputRial(fqEl, 450000000); // 45,000,000 Toman -> 450M Rial words
      const hintTomanMode = byId('fqw').textContent;
      LEDGER_STATE.cur = 'irr';
      setMoneyInputRial(fqEl, 450000000); // Rial currency -> 45M Toman words
      const hintRialMode = byId('fqw').textContent;
      LEDGER_STATE.cur = 'irt';

      // 2) Profit percentage in 'هم‌مقدار' (profit) mode
      openTransactionForm('buy', 1);
      toggleTwoSidedTrade(true);
      selectFormPerson(2, 'pid2');
      setTwoSidedCalcType('profit');
      byId('fd').value = getTodayJalali();
      byId('fw').value = '10';
      setMoneyInputRial(byId('fpg'), 100000);
      recalculateFormTotals('fpg');
      byId('duo_pf_pct').value = '2.5';
      onTwoSidedFieldInput('pct');
      const profitPreviewHtml = byId('duo_prev').innerHTML;

      await submitTransaction();

      // 3) Weight + weight % in 'مقدار و نرخ متغیر' (flex) mode + saved doc details
      openTransactionForm('sell', 1);
      toggleTwoSidedTrade(true);
      selectFormPerson(2, 'pid2');
      setTwoSidedCalcType('flex');
      byId('fd').value = getTodayJalali();
      byId('fw').value = '100';
      setMoneyInputRial(byId('fpg'), 1000);
      recalculateFormTotals('fpg');
      setMoneyInputRial(byId('duo2_pg'), 990);
      onDuoFlexInput('pg');
      const flexPreviewHtml = byId('duo_prev').innerHTML;

      await submitTransaction();

      ACTIVE_VIEW = 'person';
      ACTIVE_PERSON_ID = 1;
      PERSON_TAB = 'tx';
      const personTxHtml = renderPersonView();

      return {
        hintTomanMode,
        hintRialMode,
        profitPreviewHtml,
        flexPreviewHtml,
        personTxHtml
      };
    })();
  `);

  assert.equal(res.hintTomanMode.includes('به حروف'), false);
  assert.equal(res.hintRialMode.includes('به حروف'), false);
  assert.ok(res.hintTomanMode.includes('میلیون') && res.hintTomanMode.includes('ریال'));
  assert.ok(res.hintRialMode.includes('میلیون') && res.hintRialMode.includes('تومان'));

  assert.ok(res.profitPreviewHtml.includes('۲٫۵٪'));
  assert.ok(res.flexPreviewHtml.includes('۱٫۰۱۰ گرم') && res.flexPreviewHtml.includes('۱٫۰۱٪'));
  assert.ok(res.personTxHtml.includes('۲٫۵٪'));
  assert.ok(res.personTxHtml.includes('۱٫۰۱٪'));

  const cssSrc = fs.readFileSync(path.resolve(__dirname, '../public/ledger/styles.css'), 'utf8');
  assert.match(cssSrc, /\.wd\s*\{[^}]*height:\s*2\.84em;/);
  assert.match(cssSrc, /@media\s*\(max-width:\s*520px\)\s*\{[^}]*\.wd\s*\{[^}]*height:\s*4\.2em;/);
});



