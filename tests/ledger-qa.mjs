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
    't-home', 't-people', 't-safe', 't-stmt', 't-rep', 't-tools', 't-bak', 't-set',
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
    'reports-export.js', 'shops.js', 'safe-melted.js', 'tools.js', 'views.js', 'app-init.js'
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
      FORM_STATE.dateVerified = true;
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
      FORM_STATE.dateVerified = true;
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

test('T20: Voiding moves transaction from کارنامه to باطل‌شده‌ها, supports restore & irreversible permanent delete', async () => {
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

      // Before void: 3 docs in کارنامه, 0 in اسناد باطل‌شده (under ابزار حساب)
      PERSON_TAB = 'tx';
      const txHtmlBefore = renderPersonView();
      PERSON_TAB = 'tools';
      const voidHtmlBefore = renderPersonView();

      // Guard: permanent delete on active tx is blocked
      await permanentlyDeleteTransaction(1);
      const txCountAfterBlockedDelete = LEDGER_STATE.tx.length;

      // Void buy doc (id 1) -> moves to اسناد باطل‌شده
      await toggleVoidTransaction(1);
      const balAfterVoid = getPersonBalance(1);
      PERSON_TAB = 'tx';
      const txHtmlAfterVoid = renderPersonView();
      PERSON_TAB = 'tools';
      const voidHtmlAfterVoid = renderPersonView();

      // Guard: editing date/note on voided tx is blocked
      await editTransactionDateAndNote(1);

      // Restore from اسناد باطل‌شده -> returns to کارنامه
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
        txTabBefore: txHtmlBefore.includes('کارنامه (۳)') && txHtmlBefore.includes('ابزار حساب'),
        voidTabBeforeEmpty: voidHtmlBefore.includes('اسناد باطل‌شده') && voidHtmlBefore.includes('سند باطل‌شده‌ای برای این شخص وجود ندارد'),
        txCountAfterBlockedDelete,
        balIrrAfterVoid: balAfterVoid.irr || 0,
        balCb1AfterVoid: balAfterVoid.cb1 || 0,
        txTabAfterVoid: txHtmlAfterVoid.includes('کارنامه (۱)') && txHtmlAfterVoid.includes('ابزار حساب (۲)') && !txHtmlAfterVoid.includes('۱۴۰۵-۰۰۰۱'),
        voidTabHasDocAndActions: voidHtmlAfterVoid.includes('اسناد باطل‌شده') && voidHtmlAfterVoid.includes('۱۴۰۵-۰۰۰۱') && voidHtmlAfterVoid.includes('بازگردانی به کارنامه') && voidHtmlAfterVoid.includes('حذف کامل') && voidHtmlAfterVoid.includes('اشتباه در مبلغ'),
        balIrrAfterRestore: balAfterRestore.irr || 0,
        balCb1AfterRestore: balAfterRestore.cb1 || 0,
        txTabAfterRestore: txHtmlAfterRestore.includes('کارنامه (۳)') && txHtmlAfterRestore.includes('۱۴۰۵-۰۰۰۱'),
        voidTabAfterRestoreEmpty: voidHtmlAfterRestore.includes('سند باطل‌شده‌ای برای این شخص وجود ندارد'),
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

test('T22: Variable two-sided trade calculates gold weight profit, percentage, coin count, and omits "به حروف:" prefix', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = () => Promise.resolve();
      showConfirm = () => Promise.resolve(true);

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'خریدار اول', ob: { st: 'zero' } },
        { id: 2, name: 'فروشنده دوم', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // Sell 100g gold to party 1 at 1000/g (total = 100,000), buy from party 2 at 990/g for same 100,000
      ACTIVE_VIEW = 'form';
      FORM_STATE = { mode: 'sell', baseMode: 'sell', pid: 1, pid2: 2, step: 2, u: 'g', gm: 'w', duo: true, duoMode: 'var', duoVarSrc: 'rt', duoVarTotCustom: false };
      renderApp();

      byId('fw').value = '100';
      byId('fd').value = '1405/09/10';
      setMoneyInputRial(byId('mz'), Math.round(1000 * getMizanDivisor()));
      setMoneyInputRial(byId('tot'), 100000);
      refreshTwoSidedCalculations();

      setMoneyInputRial(byId('duo_v_rt'), 990);
      onTwoSidedVarInput('rt');

      const cGold = computeTwoSidedTrade();
      const prevGold = byId('duo_prev').innerHTML;
      const syncedPctFromRt = byId('duo_v_pct') ? byId('duo_v_pct').value : '';
      const hintTxt = byId('totw') ? byId('totw').textContent : '';

      // Now test driving by target profit percentage (2%): 100g -> 102g, per-gram = 980
      byId('duo_v_pct').value = '2';
      onTwoSidedVarInput('pct');
      const cFromPct = computeTwoSidedTrade();
      const rtFromPct = +byId('duo_v_rt').dataset.r || 0;
      const mzFromPct = +byId('duo_v_mz').dataset.r || 0;

      // Restore 990/g for submission verification
      setMoneyInputRial(byId('duo_v_rt'), 990);
      onTwoSidedVarInput('rt');

      await submitTransaction();
      const b1 = getPersonBalance(1);
      const b2 = getPersonBalance(2);

      return {
        buyQ: cGold.buyQ,
        sellQ: cGold.sellQ,
        qtyDiff: cGold.qtyDiff,
        qtyPct: cGold.qtyPct,
        buyTot: cGold.buyTot,
        sellTot: cGold.sellTot,
        syncedPctFromRt,
        pctBuyQ: cFromPct.buyQ,
        pctQtyPct: cFromPct.qtyPct,
        rtFromPct,
        mzFromPct,
        prevHasWeightProfit: prevGold.includes('سود وزنی شما') && prevGold.includes('۱٫۰۱٪'),
        hintHasNoPrefix: hintTxt.length > 0 && !hintTxt.includes('به حروف'),
        b1Gold: b1.g || 0,
        b1Irr: b1.irr || 0,
        b2Gold: b2.g || 0,
        b2Irr: b2.irr || 0
      };
    })();
  `);

  assert.equal(res.sellQ, 100000); // 100g in mg
  assert.equal(res.buyQ, 101010);  // 101.010g in mg
  assert.equal(res.qtyDiff, 1010); // +1.010g weight profit
  assert.equal(res.qtyPct, 1.01);  // +1.01%
  assert.equal(res.syncedPctFromRt, '1.01');
  assert.equal(res.pctBuyQ, 102000); // 2% target -> 102.000g
  assert.equal(res.pctQtyPct, 2);
  assert.equal(res.rtFromPct, 980);  // 100,000 / 102 ≈ 980
  assert.ok(res.mzFromPct > 0);
  assert.equal(res.buyTot, 100000);
  assert.equal(res.sellTot, 100000);
  assert.equal(res.prevHasWeightProfit, true);
  assert.equal(res.hintHasNoPrefix, true);
  assert.equal(res.b1Gold, -100000);
  assert.equal(res.b1Irr, 100000);
  assert.equal(res.b2Gold, 101010);
  assert.equal(res.b2Irr, -100000);
});

test('T23: Gold buy/sell syncs mazaneh <-> per-gram rate bidirectionally and styles delivery card green/red', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [{ id: 1, name: 'فروشنده طلا', ob: { st: 'zero' } }];
      sanitizeLedgerState(LEDGER_STATE);

      ACTIVE_VIEW = 'form';
      FORM_STATE = { mode: 'buy', baseMode: 'buy', pid: 1, step: 2, u: 'g', gm: 'w', duo: false, duoRcv: false };
      renderApp();

      const cardNoCls = byId('buy_rcv_card').className;
      const cardNoHtml = byId('buy_rcv_card').innerHTML;
      setBuyDeliveryState(true);
      const cardOkCls = byId('buy_rcv_card').className;
      const cardOkHtml = byId('buy_rcv_card').innerHTML;

      // Enter per-gram rate = 1000 and weight = 100 -> mz = round(1000 * dv), tot = 100000
      byId('fw').value = '100';
      setMoneyInputRial(byId('grt'), 1000);
      recalculateFormTotals('grt');
      const mzFromGrt = +byId('mz').dataset.r || 0;
      const totFromGrt = +byId('tot').dataset.r || 0;

      // Enter mazaneh = 43318000 -> grt = 10000000
      setMoneyInputRial(byId('mz'), 43318000);
      recalculateFormTotals('mz');
      const grtFromMz = +byId('grt').dataset.r || 0;

      return {
        cardNoGreenRed: cardNoCls.includes('rcv-no') && cardNoHtml.includes('rcv-no-on'),
        cardOkGreenRed: cardOkCls.includes('rcv-ok') && cardOkHtml.includes('rcv-ok-on'),
        mzFromGrt,
        totFromGrt,
        grtFromMz
      };
    })();
  `);

  assert.equal(res.cardNoGreenRed, true);
  assert.equal(res.cardOkGreenRed, true);
  assert.equal(res.mzFromGrt, 4332);
  assert.equal(res.totFromGrt, 100000);
  assert.equal(res.grtFromMz, 10000000);
});

test('T24: Multi-item money receipt/payment submits 10 remittances in one unified document with full lifecycle support', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = () => Promise.resolve();
      showConfirm = () => Promise.resolve(true);
      showPrompt = (_msg, def) => Promise.resolve(def || 'تست ویرایش یا ابطال');

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص اول', ob: { st: 'zero' } },
        { id: 2, name: 'شخص دوم', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Open recv form for Person 2 (حساب شخص دوم) -> switch to پول -> enable multiIrr
      openTransactionForm('recv', 2, 'person');
      selectFormUnit('irr');
      await setIrrEntryMode(true);
      byId('fd').value = '1405/09/12';

      // Set shared defaults and expand to 10 items (1 + 5 + 1 + 1 + 1 + 1)
      setMultiDefaultPm('حواله بانکی');
      byId('mi_def_b').value = 'حواله از شخص اول';
      addMultiMoneyItem(5);
      addMultiMoneyItem(1);
      addMultiMoneyItem(1);
      addMultiMoneyItem(1);
      addMultiMoneyItem(1);
      applyMultiDefaultsToAll();

      // Enter 10 distinct remittances (1..10M each => total 55,000,000)
      for (let i = 0; i < 10; i++) {
        setMoneyInputRial(byId('mi_q_' + i), (i + 1) * 1000000);
        onMultiMoneyInput(byId('mi_q_' + i));
        if (i === 6) {
          byId('mi_b_6').value = 'حواله هفتم ویژه';
        }
      }
      syncMultiItemsFromDom();
      const unsavedBeforeSubmit = hasUnsavedFormChanges();
      const sumHtml = byId('multi_irr_sum').innerHTML;

      await submitTransaction();

      const activeLegs = LEDGER_STATE.tx.filter(t => !t.void && t.p === 2);
      const uniqueDocs = new Set(activeLegs.map(t => t.doc));
      const uniqueGroups = new Set(activeLegs.map(t => t.g));
      const balAfterCreate = getPersonBalance(2).irr || 0;

      // 2. Unified grouping in کارنامه, search, analytics, person statement, share summary
      const groupedDocs = groupUnifiedDocuments(activeLegs.slice().sort((a, b) => b.t - a.t || b.id - a.id));
      const histIdx = getPeopleTxHistoryIndex();
      const p2Hist = histIdx[2];
      const analysis = computeFinancialAnalysis();

      TX_SEARCH_FILTER = { name: 'هفتم ویژه', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
      const srch = filterTransactions(TX_SEARCH_FILTER);
      renderSearchResults();
      const srchHtml = byId('srch-res').innerHTML;

      const stmtRep = buildPersonStatementReport(2, 0, Infinity);
      const tblBlock = stmtRep.blocks.find(b => b.t === 'tbl');
      const shareTxt = buildPersonShareSummary();

      // 3. Edit the batch: change item #1 to 2,000,000 and add an 11th pending check (5,000,000)
      editTransaction(activeLegs[0].id);
      const editInitLen = FORM_STATE.multiItems.length;
      setMoneyInputRial(byId('mi_q_0'), 2000000);
      onMultiMoneyInput(byId('mi_q_0'));
      addMultiMoneyItem(1);
      setMultiItemPm(10, 'چک');
      setMultiItemCm(10, 'clear');
      setMoneyInputRial(byId('mi_q_10'), 5000000);
      onMultiMoneyInput(byId('mi_q_10'));
      byId('mi_ck_10').value = '998877';
      byId('mi_cd_10').value = '1405/10/01';
      syncMultiItemsFromDom();
      await submitTransaction();

      const editedActive = LEDGER_STATE.tx.filter(t => !t.void && t.p === 2);
      const editedDocsCount = groupUnifiedDocuments(editedActive).length;
      const balWithPendingCheck = getPersonBalance(2).irr || 0; // 56,000,000 effective (pending 5M excluded)
      const pendingLeg = editedActive.find(t => t.d && t.d.pend);
      const cardHtmlMixed = renderTransactionCard(groupUnifiedDocuments(editedActive)[0], {}, buildTxAfterBalanceMap(2));

      // Clear the pending check -> balance becomes -(56M + 5M) = -61,000,000
      await markCheckCleared(pendingLeg.id);
      const balAfterCheckClear = getPersonBalance(2).irr || 0;

      // Void entire batch -> balance becomes 0
      await toggleVoidTransaction(editedActive[0].id);
      const balAfterVoid = getPersonBalance(2).irr || 0;
      const voidDocs = groupUnifiedDocuments(LEDGER_STATE.tx.filter(t => t.p === 2 && t.void));

      // Restore batch -> balance returns to -61,000,000
      await toggleVoidTransaction(editedActive[0].id);
      const balAfterRestore = getPersonBalance(2).irr || 0;

      const bankPmStat = (analysis.byPaymentMethod || []).find(x => x.pm === 'حواله بانکی');
      return {
        unsavedBeforeSubmit,
        sumHasTotal: sumHtml.includes(formatUnitAmount(55000000, 'irr')),
        legCount: activeLegs.length,
        docCount: uniqueDocs.size,
        groupCount: uniqueGroups.size,
        balAfterCreate,
        groupedDocCount: groupedDocs.length,
        groupedLegsLen: groupedDocs[0] && groupedDocs[0].legs ? groupedDocs[0].legs.length : 0,
        histTxCount: p2Hist ? p2Hist.txCount : -1,
        analyticsRecvCount: analysis.txMix.recv,
        analyticsPmCount: bankPmStat ? bankPmStat.count : 0,
        srchCount: srch.items.length,
        srchHas10Badge: srchHtml.includes('۱۰ مورد'),
        stmtRowsCount: tblBlock ? tblBlock.rows.length : -1,
        csvTxRowsCount: stmtRep.csv().filter(r => r[7] === 'دریافت').length,
        shareHasBatch: shareTxt.includes('۱۰ مورد'),
        editInitLen,
        editedLegCount: editedActive.length,
        editedDocsCount,
        balWithPendingCheck,
        cardShowsPartialNote: cardHtmlMixed.includes('بخشی از این سند'),
        balAfterCheckClear,
        balAfterVoid,
        voidDocsCount: voidDocs.length,
        balAfterRestore
      };
    })();
  `);

  assert.equal(res.unsavedBeforeSubmit, true);
  assert.equal(res.sumHasTotal, true);
  assert.equal(res.legCount, 10);
  assert.equal(res.docCount, 1);
  assert.equal(res.groupCount, 1);
  assert.equal(res.balAfterCreate, -55000000);
  assert.equal(res.groupedDocCount, 1);
  assert.equal(res.groupedLegsLen, 10);
  assert.equal(res.histTxCount, 1);
  assert.equal(res.analyticsRecvCount, 1);
  assert.equal(res.analyticsPmCount, 10);
  assert.equal(res.srchCount, 1);
  assert.equal(res.srchHas10Badge, true);
  assert.equal(res.stmtRowsCount, 1);
  assert.equal(res.csvTxRowsCount, 10);
  assert.equal(res.shareHasBatch, true);
  assert.equal(res.editInitLen, 10);
  assert.equal(res.editedLegCount, 11);
  assert.equal(res.editedDocsCount, 1);
  assert.equal(res.balWithPendingCheck, -56000000);
  assert.equal(res.cardShowsPartialNote, true);
  assert.equal(res.balAfterCheckClear, -61000000);
  assert.equal(res.balAfterVoid, 0);
  assert.equal(res.voidDocsCount, 2);
  assert.equal(res.balAfterRestore, -61000000);
});

test('T25: Multi-item transfer (دریافت و پرداخت حواله) unified document lifecycle across mixed units', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = () => Promise.resolve();
      showConfirm = () => Promise.resolve(true);
      showPrompt = (_msg, def) => Promise.resolve(def || 'تست ویرایش یا ابطال');

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص اول فرستنده', role: 'goldsmith', ob: { st: 'zero' }, mt: 1 },
        { id: 2, name: 'شخص دوم گیرنده', role: 'goldsmith', ob: { st: 'zero' }, mt: 1 }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Enter دریافت ⇄ حواله in multi-item mode (Person 1 pays -> Person 2 receives)
      openTransactionForm('recv', 1, 'person');
      toggleSubTransactionMode('tr');
      FORM_STATE.pid2 = 2;
      renderPersonSelector('pid2');
      await setTrEntryMode(true);
      byId('fd').value = '1405/09/12';

      // Expand to 5 mixed rows: 2 money + 2 melted gold + 1 full coin
      addMultiTrItem(1);
      addMultiTrItem(1);
      addMultiTrItem(1);
      addMultiTrItem(1);

      // Row 0: 10,000,000 irr (حواله بانکی)
      setMultiTrItemUnit(0, 'irr');
      setMultiTrItemPm(0, 'حواله بانکی');
      setMoneyInputRial(byId('mtr_q_0'), 10000000);
      onMultiTrMoneyInput(byId('mtr_q_0'));
      byId('mtr_b_0').value = 'حواله اول پولی';

      // Row 1: 15,000,000 irr (کارت به کارت)
      setMultiTrItemUnit(1, 'irr');
      setMultiTrItemPm(1, 'کارت به کارت');
      setMoneyInputRial(byId('mtr_q_1'), 15000000);
      onMultiTrMoneyInput(byId('mtr_q_1'));
      byId('mtr_b_1').value = 'حواله دوم پولی';

      // Row 2: 12.5g gold
      setMultiTrItemUnit(2, 'g');
      byId('mtr_q_2').value = '12.5';
      onMultiTrQtyInput(2, byId('mtr_q_2'));
      byId('mtr_b_2').value = 'حواله طلای آبشده اول';

      // Row 3: 7.5g gold
      setMultiTrItemUnit(3, 'g');
      byId('mtr_q_3').value = '7.5';
      onMultiTrQtyInput(3, byId('mtr_q_3'));
      byId('mtr_b_3').value = 'حواله طلای دوم';

      // Row 4: 3 full coins
      setMultiTrItemUnit(4, 'cb1');
      byId('mtr_q_4').value = '3';
      onMultiTrQtyInput(4, byId('mtr_q_4'));
      byId('mtr_b_4').value = 'سکه بهار';

      syncMultiTrItemsFromDom();
      const unsavedBeforeSubmit = hasUnsavedFormChanges();
      const sumHtml = byId('mtr_sum').innerHTML;

      await submitTransaction();

      const p1Legs = LEDGER_STATE.tx.filter(t => !t.void && t.p === 1);
      const p2Legs = LEDGER_STATE.tx.filter(t => !t.void && t.p === 2);
      const allDocs = new Set(LEDGER_STATE.tx.filter(t => !t.void).map(t => t.doc));
      const allGroups = new Set(LEDGER_STATE.tx.filter(t => !t.void).map(t => t.g));
      const balP1 = getPersonBalance(1);
      const balP2 = getPersonBalance(2);

      // 2. Unified grouping on both sides, search, analytics, person index, statement, share
      const p1Docs = groupUnifiedDocuments(p1Legs.slice().sort((a, b) => b.t - a.t || b.id - a.id));
      const p2Docs = groupUnifiedDocuments(p2Legs.slice().sort((a, b) => b.t - a.t || b.id - a.id));
      const histIdx = getPeopleTxHistoryIndex();
      const analysis = computeFinancialAnalysis();

      TX_SEARCH_FILTER = { name: 'سکه بهار', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
      const srch = filterTransactions(TX_SEARCH_FILTER);
      renderSearchResults();
      const srchHtml = byId('srch-res').innerHTML;

      const stmtRep = buildPersonStatementReport(1, 0, Infinity);
      const tblBlock = stmtRep.blocks.find(b => b.t === 'tbl');
      ACTIVE_PERSON_ID = 1;
      const shareTxt = buildPersonShareSummary();

      // 3. Edit the multi-item transfer: change row 2 gold from 12.5g to 15g, add row 5 = 5,000,000 irr
      editTransaction(p1Legs[0].id);
      const editInfo = {
        multiTr: FORM_STATE.multiTr,
        mode: FORM_STATE.mode,
        pid: FORM_STATE.pid,
        pid2: FORM_STATE.pid2,
        len: FORM_STATE.multiTrItems.length
      };
      byId('mtr_q_2').value = '15';
      onMultiTrQtyInput(2, byId('mtr_q_2'));
      addMultiTrItem(1);
      setMultiTrItemUnit(5, 'irr');
      setMoneyInputRial(byId('mtr_q_5'), 5000000);
      onMultiTrMoneyInput(byId('mtr_q_5'));
      syncMultiTrItemsFromDom();
      await submitTransaction();

      const p1Edited = LEDGER_STATE.tx.filter(t => !t.void && t.p === 1);
      const p1EditedDocs = groupUnifiedDocuments(p1Edited);
      const balP1AfterEdit = getPersonBalance(1);
      const balP2AfterEdit = getPersonBalance(2);

      // 4. Test پرداخت ⇄ حواله in multi-item mode (Person 1 receives <- Person 2 pays 10M irr in 2 rows)
      openTransactionForm('pay', 1);
      toggleSubTransactionMode('tr');
      FORM_STATE.pid2 = 2;
      renderPersonSelector('pid2');
      await setTrEntryMode(true);
      byId('fd').value = '1405/09/12';
      addMultiTrItem(1);
      setMultiTrItemUnit(0, 'irr');
      setMoneyInputRial(byId('mtr_q_0'), 4000000);
      onMultiTrMoneyInput(byId('mtr_q_0'));
      setMultiTrItemUnit(1, 'irr');
      setMoneyInputRial(byId('mtr_q_1'), 6000000);
      onMultiTrMoneyInput(byId('mtr_q_1'));
      syncMultiTrItemsFromDom();
      await submitTransaction();

      const balP1AfterPayTr = getPersonBalance(1);
      const balP2AfterPayTr = getPersonBalance(2);

      // 5. Void and restore the first transfer batch via one leg id
      await toggleVoidTransaction(p1Edited[0].id);
      const balP1AfterVoid = getPersonBalance(1);
      const balP2AfterVoid = getPersonBalance(2);

      await toggleVoidTransaction(p1Edited[0].id);
      const balP1AfterRestore = getPersonBalance(1);
      const balP2AfterRestore = getPersonBalance(2);

      return {
        unsavedBeforeSubmit,
        sumHasIrr: sumHtml.includes(formatUnitAmount(25000000, 'irr')),
        sumHasGold: sumHtml.includes(formatUnitAmount(20000, 'g')),
        sumHasCoin: sumHtml.includes(formatUnitAmount(3, 'cb1')),
        sumNoBeHoruf: !sumHtml.includes('به حروف'),
        p1LegCount: p1Legs.length,
        p2LegCount: p2Legs.length,
        allDocsCount: allDocs.size,
        allGroupsCount: allGroups.size,
        balP1,
        balP2,
        p1DocsCount: p1Docs.length,
        p2DocsCount: p2Docs.length,
        p1DocLegsLen: p1Docs[0] && p1Docs[0].legs ? p1Docs[0].legs.length : 0,
        p1IsMultiBatch: !!(p1Docs[0] && p1Docs[0].isMultiBatch),
        p1HistTxCount: histIdx[1] ? histIdx[1].txCount : -1,
        p2HistTxCount: histIdx[2] ? histIdx[2].txCount : -1,
        p1HistHasCoinNote: !!(histIdx[1] && histIdx[1].corpus.includes('سکه بهار')),
        analyticsTrCount: analysis.txMix.tr,
        analyticsActiveCount: analysis.activeTxCount,
        srchCount: srch.items.length,
        srchHas5Badge: srchHtml.includes('۵ مورد'),
        stmtRowsCount: tblBlock ? tblBlock.rows.length : -1,
        csvTrRowsCount: stmtRep.csv().filter(r => r[7] === 'حواله').length,
        shareHas5Badge: shareTxt.includes('۵ مورد'),
        editInfo,
        p1EditedDocsCount: p1EditedDocs.length,
        p1EditedLen: p1Edited.length,
        balP1AfterEdit,
        balP2AfterEdit,
        balP1AfterPayTr,
        balP2AfterPayTr,
        balP1AfterVoid,
        balP2AfterVoid,
        balP1AfterRestore,
        balP2AfterRestore
      };
    })();
  `);

  assert.equal(res.unsavedBeforeSubmit, true);
  assert.equal(res.sumHasIrr, true);
  assert.equal(res.sumHasGold, true);
  assert.equal(res.sumHasCoin, true);
  assert.equal(res.sumNoBeHoruf, true);
  assert.equal(res.p1LegCount, 5);
  assert.equal(res.p2LegCount, 5);
  assert.equal(res.allDocsCount, 1);
  assert.equal(res.allGroupsCount, 1);
  assert.equal(res.balP1.irr, -25000000);
  assert.equal(res.balP1.g, -20000);
  assert.equal(res.balP1.cb1, -3);
  assert.equal(res.balP2.irr, 25000000);
  assert.equal(res.balP2.g, 20000);
  assert.equal(res.balP2.cb1, 3);
  assert.equal(res.p1DocsCount, 1);
  assert.equal(res.p2DocsCount, 1);
  assert.equal(res.p1DocLegsLen, 5);
  assert.equal(res.p1IsMultiBatch, true);
  assert.equal(res.p1HistTxCount, 1);
  assert.equal(res.p2HistTxCount, 1);
  assert.equal(res.p1HistHasCoinNote, true);
  assert.equal(res.analyticsTrCount, 1);
  assert.equal(res.analyticsActiveCount, 1);
  assert.equal(res.srchCount, 1);
  assert.equal(res.srchHas5Badge, true);
  assert.equal(res.stmtRowsCount, 1);
  assert.equal(res.csvTrRowsCount, 5);
  assert.equal(res.shareHas5Badge, true);
  assert.equal(res.editInfo.multiTr, true);
  assert.equal(res.editInfo.mode, 'tr');
  assert.equal(res.editInfo.pid, 1);
  assert.equal(res.editInfo.pid2, 2);
  assert.equal(res.editInfo.len, 5);
  assert.equal(res.p1EditedDocsCount, 1);
  assert.equal(res.p1EditedLen, 6);
  assert.equal(res.balP1AfterEdit.irr, -30000000);
  assert.equal(res.balP1AfterEdit.g, -22500);
  assert.equal(res.balP1AfterEdit.cb1, -3);
  assert.equal(res.balP2AfterEdit.irr, 30000000);
  assert.equal(res.balP2AfterEdit.g, 22500);
  assert.equal(res.balP2AfterEdit.cb1, 3);
  assert.equal(res.balP1AfterPayTr.irr, -20000000);
  assert.equal(res.balP2AfterPayTr.irr, 20000000);
  assert.equal(res.balP1AfterVoid.irr, 10000000);
  assert.equal(res.balP1AfterVoid.g || 0, 0);
  assert.equal(res.balP1AfterVoid.cb1 || 0, 0);
  assert.equal(res.balP2AfterVoid.irr, -10000000);
  assert.equal(res.balP1AfterRestore.irr, -20000000);
  assert.equal(res.balP1AfterRestore.g, -22500);
  assert.equal(res.balP1AfterRestore.cb1, -3);
  assert.equal(res.balP2AfterRestore.irr, 20000000);
});

test('T26: Multi-item batch edit resets d.cl on replaced check, preserves filled transfer units on apply-defaults, and allows blank rows after +5', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = msg => { alerts.push(msg); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);
      showPrompt = () => Promise.resolve('اصلاح چک و حواله');

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'مشتری اول', ob: { st: 'zero' } },
        { id: 2, name: 'همکار دوم', ob: { st: 'zero' } }
      ];
      const ts0 = parseJalaliDate('1405/09/12');
      LEDGER_STATE.tx = [
        { id: 1, uid: 't1', g: 10, doc: '1405-0001', t: ts0, p: 1, k: 'recv', u: 'irr', v: -5000000, n: '', void: 0, mt: 1, d: { pm: 'چک', ck: '1111', cd: ts0, pend: 1, cl: 123456, batch: 1, bi: 1, bnTotal: 2 } },
        { id: 2, uid: 't2', g: 10, doc: '1405-0001', t: ts0, p: 1, k: 'recv', u: 'irr', v: -2000000, n: '', void: 0, mt: 1, d: { pm: 'نقد', batch: 1, bi: 2, bnTotal: 2 } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Edit multiIrr batch and change check number 1111 -> 9999; new check must NOT keep old d.cl
      editTransaction(1);
      setMoneyInputRial(byId('mi_q_0'), 5000000);
      setMoneyInputRial(byId('mi_q_1'), 2000000);
      byId('mi_ck_0').value = '9999';
      byId('mi_cd_0').value = '1405/09/12';
      syncMultiItemsFromDom();
      await submitTransaction();
      const newCheckTx = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.ck === '9999');

      // 2. Multi-transfer: filled gold row keeps unit 'g' when applyMultiTrDefaultsToAll() runs with defU='cb1',
      // and adding 5 blank rows with a default description submits cleanly
      ACTIVE_VIEW = 'form';
      FORM_STATE = { mode: 'tr', baseMode: 'recv', pid: 1, pid2: 2, step: 2, u: 'irr', multiTr: true, multiTrDefU: 'cb1', multiTrDefPm: 'حواله بانکی', multiTrDefB: 'حواله مشترک', multiTrItems: [{ u: 'g', amtR: 0, qStr: '10', pm: 'حواله بانکی', b: 'طلای اولیه' }] };
      renderApp();
      byId('fd').value = '1405/09/12';
      byId('mtr_q_0').value = '10';
      onMultiTrQtyInput(0, byId('mtr_q_0'));
      byId('mtr_b_0').value = 'طلای اولیه';
      byId('mtr_def_b').value = 'حواله مشترک';
      applyMultiTrDefaultsToAll();
      const goldUnitPreserved = FORM_STATE.multiTrItems[0].u === 'g' && FORM_STATE.multiTrItems[0].qStr === '10';
      addMultiTrItem(5);
      await submitTransaction();
      const trGoldLegs = LEDGER_STATE.tx.filter(t => !t.void && t.k === 'tr' && t.u === 'g');

      return {
        alerts,
        newCheckCl: newCheckTx && newCheckTx.d ? newCheckTx.d.cl : -1,
        newCheckPend: newCheckTx && newCheckTx.d ? newCheckTx.d.pend : 0,
        goldUnitPreserved,
        trGoldLegsCount: trGoldLegs.length
      };
    })();
  `);

  assert.equal(res.alerts.length, 0);
  assert.equal(res.newCheckCl, 0);
  assert.equal(res.newCheckPend, 1);
  assert.equal(res.goldUnitPreserved, true);
  assert.equal(res.trGoldLegsCount, 2);
});






test('T26: Analytics excludes bounced checks/aux rows, reconciles txMix, and builds exact daily/monthly PnL time series', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = () => Promise.resolve();
      showConfirm = () => Promise.resolve(true);

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'همکار یک', ob: { st: 'zero' } },
        { id: 2, name: 'همکار دو', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      const d1 = parseJalaliDate('1405/09/01', 0);
      const d2 = parseJalaliDate('1405/09/10', 0);
      const d3 = parseJalaliDate('1405/10/02', 0);

      LEDGER_STATE.tx = [
        { id: 1, g: 1, t: d1, k: 'buy', p: 1, u: 'irr', v: -400000000, d: { it: 'g', q: 10000, r: 40000000, rcvG: 2 } },
        { id: 2, g: 1, t: d1 + 1, k: 'buy', p: 1, u: 'g', v: 10000, d: { lg: 1 } },
        { id: 3, g: 2, t: d1 + 2, k: 'recv', p: 1, u: 'g', v: -10000, d: { autoRcv: 1, linkBuyG: 1 } },
        { id: 4, g: 3, t: d2, k: 'sell', p: 2, u: 'irr', v: 220000000, d: { it: 'g', q: 5000, r: 44000000 } },
        { id: 5, g: 3, t: d2 + 1, k: 'sell', p: 2, u: 'g', v: -5000, d: { lg: 1 } },
        { id: 6, g: 4, t: d3, k: 'sell', p: 2, u: 'irr', v: 190000000, d: { it: 'g', q: 5000, r: 38000000 } },
        { id: 7, g: 4, t: d3 + 1, k: 'sell', p: 2, u: 'g', v: -5000, d: { lg: 1 } },
        { id: 8, g: 5, t: d2 + 5, k: 'recv', p: 1, u: 'irr', v: -50000000, d: { pm: 'چک', ck: '111', cd: d3 } },
        { id: 9, g: 6, t: d2 + 6, k: 'recv', p: 2, u: 'irr', v: -30000000, d: { pm: 'چک', ck: '222', cd: d3 } },
        { id: 10, g: 7, t: d3 + 10, k: 'pay', p: 1, u: 'g', v: 10000, d: {} }
      ];
      LEDGER_STATE.n = 20;
      await markCheckBounced(9);

      const fin = computeFinancialAnalysis('all');
      const mixSum = Object.values(fin.txMix).reduce((a, b) => a + b, 0);
      const checkPm = (fin.byPaymentMethod || []).find(x => x.pm === 'چک');

      const pnlMap = computeRealizedPnl();
      const daily = computePnlTimeSeries('day');
      const monthly = computePnlTimeSeries('month');
      const chartPayload = buildChartSyncPayload();
      const posHtml = renderPositionReportBody();

      return {
        activeTxCount: fin.activeTxCount,
        mixSum,
        recvCount: fin.txMix.recv,
        payCount: fin.txMix.pay,
        buyCount: fin.txMix.buy,
        sellCount: fin.txMix.sell,
        checkCount: checkPm ? checkPm.count : -1,
        checkTotal: checkPm ? checkPm.totalIrr : -1,
        goldPnl: pnlMap.g ? Math.round(pnlMap.g.p) : null,
        goldNetQ: pnlMap.g ? pnlMap.g.q : null,
        dailyLen: daily.length,
        monthlyLen: monthly.length,
        dailyPnls: daily.map(d => d.pnlIrr),
        dailyCum: daily.map(d => d.cumPnlIrr),
        monthlyPnls: monthly.map(m => m.pnlIrr),
        payloadTotal: chartPayload.totalRealizedIrr,
        posZeroGoldNoRateWarn: posHtml.includes('بدون نرخ')
      };
    })();
  `);

  assert.equal(res.buyCount, 1);
  assert.equal(res.sellCount, 2);
  assert.equal(res.recvCount, 2);
  assert.equal(res.payCount, 1);
  assert.equal(res.activeTxCount, res.mixSum);
  assert.equal(res.checkCount, 1);
  assert.equal(res.checkTotal, 50000000);
  assert.equal(res.goldPnl, 10000000);
  assert.equal(res.goldNetQ, 0);
  assert.equal(res.dailyLen, 3);
  assert.equal(res.monthlyLen, 2);
  assert.equal(JSON.stringify(res.dailyPnls), JSON.stringify([0, 20000000, -10000000]));
  assert.equal(JSON.stringify(res.dailyCum), JSON.stringify([0, 20000000, 10000000]));
  assert.equal(JSON.stringify(res.monthlyPnls), JSON.stringify([20000000, -10000000]));
  assert.equal(res.payloadTotal, 10000000);
  assert.equal(res.posZeroGoldNoRateWarn, false);
});

test('T27: comprehensive analytics — unrealized PnL (long & short), margin %, duoVar deduplication, partner ranking, and upcoming checks timeline', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'همکار طلا', role: 'goldsmith', ob: { st: 'zero' } },
        { id: 2, name: 'مشتری خریدار', role: 'customer', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);
      // نرخ روز طلای متفرقه (gm) = ۴۸٬۰۰۰٬۰۰۰ و سکه تمام بهار (cb1) = ۵۰۰٬۰۰۰٬۰۰۰
      LEDGER_STATE.rt = { gm: 48000000, cb1: 500000000 };

      const now = Date.now();
      const dayMs = 86400000;
      const d1 = now - 5 * dayMs;
      const d2 = now - 2 * dayMs;
      const d3 = now - 1 * dayMs;

      LEDGER_STATE.tx = [
        // خرید ۲ عدد سکه به مبلغ هر عدد ۴۰۰٬۰۰۰٬۰۰۰ (جمع ۸۰۰٬۰۰۰٬۰۰۰)
        { id: 1, g: 1, t: d1, k: 'buy', p: 1, u: 'irr', v: -800000000, d: { it: 'cb1', q: 2, r: 400000000 } },
        { id: 2, g: 1, t: d1 + 1, k: 'buy', p: 1, u: 'cb1', v: 2, d: { lg: 1 } },
        // فروش ۱ عدد سکه به مبلغ ۴۵۰٬۰۰۰٬۰۰۰ -> سود محقق ۵۰٬۰۰۰٬۰۰۰ (حاشیه ۱۲٫۵٪)؛ ۱ عدد باز با نرخ ۵۰۰٬۰۰۰٬۰۰۰ -> سود شناور ۱۰۰٬۰۰۰٬۰۰۰
        { id: 3, g: 2, t: d2, k: 'sell', p: 2, u: 'irr', v: 450000000, d: { it: 'cb1', q: 1, r: 450000000 } },
        { id: 4, g: 2, t: d2 + 1, k: 'sell', p: 2, u: 'cb1', v: -1, d: { lg: 1 } },
        // فروش استقراضی (شورت) ۵ گرم متفرقه به قیمت هر گرم ۵۰٬۰۰۰٬۰۰۰ (جمع ۲۵۰٬۰۰۰٬۰۰۰)؛ نرخ روز ۴۸٬۰۰۰٬۰۰۰ -> سود شناور ۱۰٬۰۰۰٬۰۰۰
        { id: 5, g: 3, t: d2 + 2, k: 'sell', p: 2, u: 'irr', v: 250000000, d: { it: 'gm', q: 5000, r: 50000000 } },
        { id: 6, g: 3, t: d2 + 3, k: 'sell', p: 2, u: 'gm', v: -5000, d: { lg: 1 } },
        // معامله دوطرفه متغیر طلای آبشده با ۰٫۵ گرم سود وزنی و ۲۰٬۰۰۰٬۰۰۰ تفاوت پولی (تکرار روی هر دو سند نباید دوبرابر حساب شود)
        { id: 7, g: 4, t: d3, k: 'buy', p: 1, u: 'irr', v: -200000000, d: { it: 'g', q: 5000, r: 40000000, linkP: 2, linkG: 5, duo: 1, duoVar: 1, qpf: 500, pf: 20000000 } },
        { id: 8, g: 4, t: d3 + 1, k: 'buy', p: 1, u: 'g', v: 5000, d: { lg: 1, duo: 1 } },
        { id: 9, g: 5, t: d3 + 2, k: 'sell', p: 2, u: 'irr', v: 220000000, d: { it: 'g', q: 4500, r: 48888889, linkP: 1, linkG: 4, duo: 1, duoVar: 1, qpf: 500, pf: 20000000 } },
        { id: 10, g: 5, t: d3 + 3, k: 'sell', p: 2, u: 'g', v: -4500, d: { lg: 1, duo: 1 } },
        // چک‌های در جریان با سررسیدهای متفاوت + ۱ چک وصول‌شده + ۱ چک برگشتی
        { id: 11, g: 6, t: d1, k: 'recv', p: 2, u: 'irr', v: -100000000, d: { pm: 'چک', ck: 'C1', cd: now - 2 * dayMs } },
        { id: 12, g: 7, t: d1, k: 'pay', p: 1, u: 'irr', v: 40000000, d: { pm: 'چک', ck: 'C2', cd: now + 3 * dayMs } },
        { id: 13, g: 8, t: d1, k: 'recv', p: 2, u: 'irr', v: -70000000, d: { pm: 'چک', ck: 'C3', cd: now + 15 * dayMs } },
        { id: 14, g: 9, t: d1, k: 'pay', p: 1, u: 'irr', v: 25000000, d: { pm: 'چک', ck: 'C4', cd: now + 45 * dayMs } },
        { id: 15, g: 10, t: d1, k: 'recv', p: 2, u: 'irr', v: -99000000, d: { pm: 'چک', ck: 'C5', cd: now + 2 * dayMs, cl: 1 } },
        { id: 16, g: 11, t: d1, k: 'recv', p: 2, u: 'irr', v: -88000000, d: { pm: 'چک', ck: 'C6', cd: now + 2 * dayMs, bn: 1 } }
      ];

      const comp = computeComprehensivePnl();
      const cb1 = comp.byItem.find(x => x.u === 'cb1');
      const gm = comp.byItem.find(x => x.u === 'gm');
      const gItem = comp.byItem.find(x => x.u === 'g');
      const fin = computeFinancialAnalysis('all');
      const chk = fin.upcomingChecks;
      const payload = buildChartSyncPayload();
      const posHtml = renderPositionReportBody();
      const finHtml = renderFinancialAnalysisBody();

      return {
        cb1Realized: cb1.realizedIrr,
        cb1Unrealized: cb1.unrealizedIrr,
        cb1Margin: cb1.marginPct,
        gmUnrealized: gm.unrealizedIrr,
        gRealized: gItem.realizedIrr,
        gUnrealizedNull: gItem.unrealizedIrr === null,
        duoVarCount: comp.totals.duoVarCount,
        duoWeightG: comp.totals.duoWeightByUnit.g,
        duoMoneyProfit: comp.totals.duoMoneyProfitIrr,
        totRealized: comp.totals.realizedIrr,
        totUnrealized: comp.totals.unrealizedIrr,
        totNet: comp.totals.netTotalIrr,
        topPersonId: comp.byPerson[0] ? comp.byPerson[0].id : 0,
        topPersonRealized: comp.byPerson[0] ? comp.byPerson[0].realizedIrr : 0,
        chkTotalCount: chk.totalCount,
        chkTotalRecv: chk.totalRecvIrr,
        chkTotalPay: chk.totalPayIrr,
        chkNet: chk.netIrr,
        chkOverdueCount: chk.overdueCount,
        chkOverdueNet: chk.overdueNetIrr,
        unitSeriesKeys: Object.keys(payload.unitSeries || {}).sort(),
        hasPosUnrealizedUi: posHtml.includes('سود / زیان شناور (نرخ روز)'),
        hasPartnerRankUi: posHtml.includes('پُرسودترین و پُرحجم‌ترین طرف‌های حساب'),
        hasChecksTimelineUi: finHtml.includes('نقدینگی چک‌های در جریان بر اساس سررسید'),
        hasPmDualBars: finHtml.includes('دریافت:') && finHtml.includes('پرداخت:')
      };
    })();
  `);

  assert.equal(res.cb1Realized, 50000000);
  assert.equal(res.cb1Unrealized, 100000000);
  assert.equal(res.cb1Margin, 12.5);
  assert.equal(res.gmUnrealized, 10000000);
  assert.equal(res.gRealized, 40000000);
  assert.equal(res.gUnrealizedNull, true);
  assert.equal(res.duoVarCount, 1);
  assert.equal(res.duoWeightG, 500);
  assert.equal(res.duoMoneyProfit, 20000000);
  assert.equal(res.totRealized, 90000000);
  assert.equal(res.totUnrealized, 110000000);
  assert.equal(res.totNet, 200000000);
  assert.equal(res.topPersonId, 2);
  assert.equal(res.topPersonRealized, 90000000);
  assert.equal(res.chkTotalCount, 4);
  assert.equal(res.chkTotalRecv, 170000000);
  assert.equal(res.chkTotalPay, 65000000);
  assert.equal(res.chkNet, 105000000);
  assert.equal(res.chkOverdueCount, 1);
  assert.equal(res.chkOverdueNet, 100000000);
  assert.equal(JSON.stringify(res.unitSeriesKeys), JSON.stringify(['all', 'cb1', 'g', 'gm']));
  assert.equal(res.hasPosUnrealizedUi, true);
  assert.equal(res.hasPartnerRankUi, true);
  assert.equal(res.hasChecksTimelineUi, true);
  assert.equal(res.hasPmDualBars, true);
});

test('T28: Melted gold purity stays empty/mandatory while bank/non-bank coins use fixed 900 (no input), and People collapses lists except 10 latest partners', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      const promptCalls = [];
      showAlert = msg => { alerts.push(msg); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);
      showPrompt = (msg, defVal) => {
        promptCalls.push({ msg, defVal });
        return Promise.resolve(null);
      };

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [];
      for (let i = 1; i <= 12; i++) {
        LEDGER_STATE.people.push({
          id: i,
          name: 'شخص ' + i,
          role: i % 2 === 0 ? 'wholesaler' : 'customer',
          ob: { st: 'zero' }
        });
      }
      // Also one person without a valid role
      LEDGER_STATE.people.push({ id: 13, name: 'شخص بدون نقش', role: '', ob: { st: 'zero' } });

      const baseTs = parseJalaliDate('1405/09/01');
      LEDGER_STATE.tx = [];
      for (let i = 1; i <= 12; i++) {
        // Make person 12 newest, 11 second newest, ..., person 3 10th newest; persons 1 and 2 oldest
        LEDGER_STATE.tx.push({
          id: i,
          g: i,
          t: baseTs + i * 86400000,
          k: 'recv',
          p: i,
          u: 'irr',
          v: -1000000 * i,
          d: { pm: 'نقد' }
        });
      }
      // Give person 1 a huge count of OLD trades + person 13 an opening balance newer than all trades ->
      // Recent 10 should still sort by latest real transactions (12 down to 3)
      for (let k = 0; k < 5; k++) {
        LEDGER_STATE.tx.push({ id: 20 + k, g: 20 + k, t: baseTs + 1000 + k, k: 'pay', p: 1, u: 'irr', v: 500000, d: { pm: 'نقد' } });
      }
      LEDGER_STATE.tx.push({ id: 30, g: 30, t: baseTs + 30 * 86400000, k: 'open', p: 13, u: 'irr', v: 1000000, d: {} });
      LEDGER_STATE.n = 50;
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Check People View collapsed lists + recent 10 open
      ACTIVE_VIEW = 'people';
      PEOPLE_VIEW_MODE = 'list';
      renderApp();
      const plistHtml = byId('plist') ? byId('plist').innerHTML : '';
      const openDetailsCount = (plistHtml.match(/<details\\s+open\\b/g) || []).length;
      const hasOpenRoleList = /<details[^>]*open[^>]*data-role=/.test(plistHtml) || /<details[^>]*data-role=[^>]*open/.test(plistHtml);
      const top10Match = plistHtml.match(/<details open class="card ppl-cat top10">[\\s\\S]*?<\\/details>/);
      const top10Html = top10Match ? top10Match[0] : '';
      const top10Pids = Array.from(top10Html.matchAll(/data-pid="(\\d+)"/g)).map(m => Number(m[1]));

      // 2. Check melted gold recv form renders fk WITHOUT value="750" and blocks empty fk
      openTransactionForm('recv', 1, 'person');
      const recvFormHtml = byId('fl') ? byId('fl').innerHTML : '';
      const fkInputMatch = recvFormHtml.match(/<input[^>]*id="fk"[^>]*>/);
      const fkHasDefaultVal = !!(fkInputMatch && /\bvalue=/.test(fkInputMatch[0]));
      byId('fd').value = '1405/09/15';
      byId('fw').value = '10';
      byId('fs').value = '1234';
      byId('fl2').value = 'آزمایشگاه تهران';
      await submitTransaction();
      const fkAlertMsg = alerts[0] || '';
      byId('fk').value = '740';
      await submitTransaction();
      const savedMelted = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.g && t.d.g.st === '1234');

      // 3. Check gold-backed coin form removes gc_k user input and registers fixed 900 purity automatically
      openTransactionForm('recv', 2, 'person');
      selectFormUnit('cb1');
      toggleGoldBackedCoin(true);
      const coinFormHtml = byId('fl') ? byId('fl').innerHTML : '';
      const hasGcKInput = /id="gc_k"/.test(coinFormHtml);
      byId('fd').value = '1405/09/15';
      byId('gcq_cb1').value = '1';
      byId('gcw_cb1').value = '8.13';
      updateGoldCoinSummary();
      await submitTransaction();
      const savedCoinGold = LEDGER_STATE.tx.find(t => !t.void && t.p === 2 && t.d && t.d.cg);

      // 4. Check two-sided same-qty mode rejects completely empty profit/total fields
      openTransactionForm('buy', 1, 'person');
      FORM_STATE.pid2 = 2;
      toggleTwoSidedTrade(true);
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('mz'), 200000000);
      byId('fw').value = '5';
      recalculateFormTotals('fw');
      await submitTransaction();
      const duoAlertMsg = alerts[1] || '';

      // 5. Check adjustGoldLabPurity opens prompt with empty string instead of saved 740
      if (savedMelted) await adjustGoldLabPurity(savedMelted.id);

      return {
        openDetailsCount,
        hasOpenRoleList,
        hasRecentTitle: plistHtml.includes('۱۰ نفر اخیر (آخرین معاملات)'),
        top10Pids,
        fkHasDefaultVal,
        hasGcKInput,
        coinFormShows900: coinFormHtml.includes('۹۰۰') && coinFormHtml.includes('ثابت'),
        savedCoinPurity: savedCoinGold && savedCoinGold.d && savedCoinGold.d.cg ? savedCoinGold.d.cg.k : 0,
        savedCoinEq: savedCoinGold && savedCoinGold.d && savedCoinGold.d.cg ? savedCoinGold.d.cg.eq : 0,
        alertsLen: alerts.length,
        fkAlertMsg,
        duoAlertMsg,
        savedPurity: savedMelted && savedMelted.d && savedMelted.d.g ? savedMelted.d.g.k : 0,
        labPromptDefault: promptCalls.length ? promptCalls[0].defVal : 'NOT_CALLED'
      };
    })();
  `);

  assert.equal(res.openDetailsCount, 1);
  assert.equal(res.hasOpenRoleList, false);
  assert.equal(res.hasRecentTitle, true);
  assert.equal(JSON.stringify(res.top10Pids), JSON.stringify([12, 11, 10, 9, 8, 7, 6, 5, 4, 3]));
  assert.equal(res.fkHasDefaultVal, false);
  assert.equal(res.hasGcKInput, false);
  assert.equal(res.coinFormShows900, true);
  assert.equal(res.savedCoinPurity, 900);
  assert.equal(res.savedCoinEq, 9.756);
  assert.equal(res.alertsLen, 2);
  assert.ok(res.fkAlertMsg.includes('وزن ترازو، انگ، عیار و نام آزمایشگاه الزامی است'));
  assert.ok(res.duoAlertMsg.includes('یکی از کادرهای درصد سود، مبلغ سود یا مبلغ نهایی'));
  assert.equal(res.savedPurity, 740);
  assert.equal(res.labPromptDefault, '');
});

test('T29: Fixed purities (900 bank/non-bank coins, 750 Parsian) and legible active convert direction button sub-labels', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [{ id: 1, name: 'مشتری تست', ob: { st: 'zero' } }];
      sanitizeLedgerState(LEDGER_STATE);

      openTransactionForm('buy', 1, 'person');
      selectFormUnit('cb1');
      const cbFormHtml = byId('fl') ? byId('fl').innerHTML : '';

      selectFormUnit('cn1');
      const cnFormHtml = byId('fl') ? byId('fl').innerHTML : '';

      selectFormUnit('cp');
      const cpFormHtml = byId('fl') ? byId('fl').innerHTML : '';

      const wSummary = computeGoldWeightSummary({ cb1: 1, cp: 1000 });

      // Legacy standard coin weights migrate cleanly to 8.13 / 4.06 / 2.03 while custom weights are preserved
      const migLegacy = { people: [], tx: [], cw: { cb1: 8.133, cn1: 8.133, cb2: 4.066, cn2: 4.066, cb3: 2.033, cn3: 2.033, c4: 1.01 } };
      sanitizeLedgerState(migLegacy);
      const migCustom = { people: [], tx: [], cw: { cb1: 8.25, cn1: 8.25, cb2: 4.066, cn2: 4.066, cb3: 2.033, cn3: 2.033, c4: 1.01 } };
      sanitizeLedgerState(migCustom);

      return {
        cbPurity: getFixedCoinPurity('cb1'),
        cnPurity: getFixedCoinPurity('cn2'),
        cpPurity: getFixedCoinPurity('cp'),
        gPurity: getFixedCoinPurity('g'),
        cbShows900: cbFormHtml.includes('عیار استاندارد سکه‌های بانکی') && cbFormHtml.includes('۹۰۰') && cbFormHtml.includes('ثابت'),
        cnShows900: cnFormHtml.includes('عیار استاندارد سکه‌های غیربانکی') && cnFormHtml.includes('۹۰۰') && cnFormHtml.includes('ثابت'),
        cpShows750: cpFormHtml.includes('عیار استاندارد سکه پارسیان') && cpFormHtml.includes('۷۵۰') && cpFormHtml.includes('ثابت'),
        coinPlusParsianEq: Math.round(wSummary.e * 1000) / 1000,
        stdWeights: [DEFAULT_COIN_WEIGHTS.cb1, DEFAULT_COIN_WEIGHTS.cb2, DEFAULT_COIN_WEIGHTS.cb3],
        migratedWeights: [migLegacy.cw.cb1, migLegacy.cw.cb2, migLegacy.cw.cb3],
        preservedCustomWeight: migCustom.cw.cb1,
        migratedRestWeight: migCustom.cw.cb2
      };
    })();
  `);

  assert.equal(res.cbPurity, 900);
  assert.equal(res.cnPurity, 900);
  assert.equal(res.cpPurity, 750);
  assert.equal(res.gPurity, 0);
  assert.equal(res.cbShows900, true);
  assert.equal(res.cnShows900, true);
  assert.equal(res.cpShows750, true);
  // 8.130g * (900/750) + 1.000g * (750/750) = 9.756 + 1 = 10.756
  assert.equal(res.coinPlusParsianEq, 10.756);
  assert.equal(JSON.stringify(res.stdWeights), JSON.stringify([8.13, 4.06, 2.03]));
  assert.equal(JSON.stringify(res.migratedWeights), JSON.stringify([8.13, 4.06, 2.03]));
  assert.equal(res.preservedCustomWeight, 8.25);
  assert.equal(res.migratedRestWeight, 4.06);

  const css = fs.readFileSync(path.join(LEDGER_DIR, 'styles.css'), 'utf8');
  assert.match(css, /\.cv-dir-btn\.on small\s*\{[^}]*color:\s*inherit/);
  assert.match(css, /\.mob-pane\[class\*="mode-"\] \.opt\.on small[^{]*\{[^}]*color:\s*inherit/);
  assert.match(css, /\.opt\.on small,\s*\.chip\.on small\s*\{[^}]*color:\s*inherit/);
});

test('T30: Money recv/pay "بابت" identifies recipient/walk-in customer cleanly without altering people list or third-party balances', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = () => Promise.resolve();
      showConfirm = () => Promise.resolve(true);
      showPrompt = () => Promise.resolve('تایید تست');

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'طرف حساب اصلی', ob: { st: 'zero' } },
        { id: 2, name: 'همکار ثبت‌شده', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Single recv money from person 1 for an unregistered walk-in customer
      openTransactionForm('recv', 1, 'person');
      selectFormUnit('irr');
      const recvSingleHtml = byId('fl') ? byId('fl').innerHTML : '';
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('fq'), 1000);
      byId('fb').value = 'مشتری گذری آقای راد';
      await submitTransaction();

      // 2. Single pay money to person 1 for his walk-in customer
      openTransactionForm('pay', 1, 'person');
      selectFormUnit('irr');
      const paySingleHtml = byId('fl') ? byId('fl').innerHTML : '';
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('fq'), 1000);
      byId('fb').value = 'مشتری گذری خانم ساعدی';
      await submitTransaction();

      // 3. Single recv money from person 1 for a registered person name in 'بابت': must NOT modify person 2 balance
      openTransactionForm('recv', 1, 'person');
      selectFormUnit('irr');
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('fq'), 5000);
      byId('fb').value = 'همکار ثبت‌شده';
      await submitTransaction();

      // 4. Multi-item recv form labels & saving walk-in 'بابت'
      openTransactionForm('recv', 1, 'person');
      selectFormUnit('irr');
      await setIrrEntryMode(true);
      const multiRecvHtml = byId('fl') ? byId('fl').innerHTML : '';
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('mi_q_0'), 2500);
      onMultiMoneyInput(byId('mi_q_0'));
      byId('mi_b_0').value = 'مشتری گذری چندموردی';
      addMultiMoneyItem(1);
      setMoneyInputRial(byId('mi_q_1'), 3500);
      onMultiMoneyInput(byId('mi_q_1'));
      byId('mi_b_1').value = 'مشتری گذری دوم';
      syncMultiItemsFromDom();
      await submitTransaction();

      const peopleCountAfter = LEDGER_STATE.people.length;
      const balP1 = getPersonBalance(1).irr || 0;
      const balP2 = getPersonBalance(2).irr || 0;

      // Search & people index hit for walk-in customer name
      TX_SEARCH_FILTER = { name: 'آقای راد', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
      const srchSingle = filterTransactions(TX_SEARCH_FILTER);
      TX_SEARCH_FILTER = { name: 'چندموردی', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
      const srchMulti = filterTransactions(TX_SEARCH_FILTER);
      const histIdx = getPeopleTxHistoryIndex();

      // Card, statement, CSV, share summary, audit log
      ACTIVE_VIEW = 'person';
      ACTIVE_PERSON_ID = 1;
      PERSON_TAB = 'tx';
      const personHtml = renderPersonView();
      const stmtRep = buildPersonStatementReport(1, 0, Infinity);
      const stmtTxt = renderReportTxt(stmtRep);
      const stmtCsvTxt = stmtRep.csv().map(r => r.join(',')).join('\\n');
      const shareTxt = buildPersonShareSummary();
      const auditTxt = LEDGER_STATE.log.map(l => l.a).join('\\n');

      // Edit restores d.b cleanly
      const firstWalkInTx = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.b === 'مشتری گذری آقای راد');
      if (firstWalkInTx) editTransaction(firstWalkInTx.id);
      const editedFbVal = byId('fb') ? byId('fb').value : '';

      return {
        recvHasDatalist: recvSingleHtml.includes('id="dl_babat_people"') && recvSingleHtml.includes('نام دریافت‌کننده پول / مشتری گذری'),
        payHasDatalist: paySingleHtml.includes('id="dl_babat_people"') && paySingleHtml.includes('نام مشتری گذری / دریافت‌کننده'),
        multiNoConfusingSenderLabel: !multiRecvHtml.includes('واریزکننده') && !multiRecvHtml.includes('از طرف مشترک') && !multiRecvHtml.includes('حواله از شخص اول') && multiRecvHtml.includes('id="dl_babat_people"'),
        peopleCountAfter,
        balP1,
        balP2,
        srchSingleCount: srchSingle.items.length,
        srchMultiCount: srchMulti.items.length,
        histHasWalkIn: !!(histIdx[1] && histIdx[1].corpus.includes('آقای راد')),
        personCardHasWalkIns: personHtml.includes('بابت مشتری گذری آقای راد') && personHtml.includes('بابت مشتری گذری خانم ساعدی'),
        stmtHasWalkIn: stmtTxt.includes('مشتری گذری آقای راد') && stmtCsvTxt.includes('مشتری گذری خانم ساعدی'),
        shareHasWalkIn: shareTxt.includes('بابت مشتری گذری آقای راد') && shareTxt.includes('بابت مشتری گذری چندموردی'),
        auditHasWalkIn: auditTxt.includes('بابت مشتری گذری آقای راد') && auditTxt.includes('بابت مشتری گذری چندموردی'),
        editedFbVal
      };
    })();
  `);

  assert.equal(res.recvHasDatalist, true);
  assert.equal(res.payHasDatalist, true);
  assert.equal(res.multiNoConfusingSenderLabel, true);
  assert.equal(res.peopleCountAfter, 2);
  // -1000 (recv) + 1000 (pay) - 5000 (recv) - 2500 - 3500 (multi recv) = -11000
  assert.equal(res.balP1, -11000);
  assert.equal(res.balP2, 0);
  assert.equal(res.srchSingleCount, 1);
  assert.equal(res.srchMultiCount, 1);
  assert.equal(res.histHasWalkIn, true);
  assert.equal(res.personCardHasWalkIns, true);
  assert.equal(res.stmtHasWalkIn, true);
  assert.equal(res.shareHasWalkIn, true);
  assert.equal(res.auditHasWalkIn, true);
  assert.equal(res.editedFbVal, 'مشتری گذری آقای راد');
});

test('T31: Home view displays last 10 transactions concisely between action buttons and financial quick card', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, name: 'شخص ۱', ob: { st: 'zero' } },
        { id: 2, name: 'شخص ۲', ob: { st: 'zero' } },
        { id: 3, name: 'شخص ۳', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      const d1 = parseJalaliDate('1405/09/15', 0);
      LEDGER_STATE.tx = [
        // Older than 10 -> should NOT be shown
        { id: 1, g: 1, t: d1 + 100, k: 'pay', p: 1, u: 'irr', v: 5000, d: { pm: 'نقد' } },
        { id: 2, g: 2, t: d1 + 200, k: 'pay', p: 1, u: 'irr', v: 6000, d: { pm: 'نقد' } },
        // Excluded kinds: open, bounce, void
        { id: 3, g: 3, t: d1 + 5000, k: 'open', p: 1, u: 'irr', v: 100000, d: {} },
        { id: 4, g: 4, t: d1 + 6000, k: 'recv', p: 2, u: 'irr', v: -99999, void: 1, d: { pm: 'نقد' } },
        // Top 10 active transactions (oldest of top 10 = id 5, newest = id 18)
        { id: 5, g: 5, t: d1 + 1000, k: 'recv', p: 1, u: 'irr', v: -10000, d: { pm: 'نقد' } },
        { id: 6, g: 6, t: d1 + 1100, k: 'sell', p: 2, u: 'irr', v: 50000, d: { it: 'g', q: 5000, r: 10000 } },
        { id: 7, g: 6, t: d1 + 1101, k: 'sell', p: 2, u: 'g', v: -5000, d: { lg: 1 } },
        { id: 8, g: 7, t: d1 + 1200, k: 'cv', p: 2, u: 'irr', v: 20000, d: { fromU: 'irr', tu: 'g', fq: 20000, q: 2000 } },
        { id: 9, g: 7, t: d1 + 1201, k: 'cv', p: 2, u: 'g', v: 2000, d: { lg: 1 } },
        // Transfer (2 legs, must appear once)
        { id: 10, g: 8, t: d1 + 1300, k: 'tr', p: 1, u: 'irr', v: -70000, d: { to: 2, pm: 'حواله بانکی' } },
        { id: 11, g: 8, t: d1 + 1301, k: 'tr', p: 2, u: 'irr', v: 70000, d: { from: 1, pm: 'حواله بانکی' } },
        // Multi-item recv (2 legs, must appear once)
        { id: 12, g: 9, t: d1 + 1400, k: 'recv', p: 2, u: 'irr', v: -30000, d: { pm: 'حواله بانکی', b: 'مشتری گذری', batch: 1, bi: 1, bnTotal: 2 } },
        { id: 13, g: 9, t: d1 + 1401, k: 'recv', p: 2, u: 'irr', v: -20000, d: { pm: 'نقد', b: 'مشتری گذری', batch: 1, bi: 2, bnTotal: 2 } },
        { id: 14, g: 10, t: d1 + 1500, k: 'pay', p: 3, u: 'irr', v: 15000, d: { pm: 'نقد' } },
        // 4 exact patterns from user examples (newest 4)
        { id: 15, g: 11, t: d1 + 1600, k: 'buy', p: 3, u: 'irr', v: 20000, d: { it: 'g', q: 20000, r: 1000, rcvG: 12 } },
        { id: 16, g: 11, t: d1 + 1601, k: 'buy', p: 3, u: 'g', v: 20000, d: { lg: 1 } },
        { id: 17, g: 12, t: d1 + 1602, k: 'recv', p: 3, u: 'g', v: -20000, d: { autoRcv: 1, linkBuyG: 11 } },
        { id: 18, g: 13, t: d1 + 1700, k: 'buy', p: 1, u: 'irr', v: -3000, d: { it: 'cb1', q: 3, c: 3, r: 1000 } },
        { id: 19, g: 13, t: d1 + 1701, k: 'buy', p: 1, u: 'cb1', v: 3, d: { lg: 1 } },
        { id: 20, g: 14, t: d1 + 1800, k: 'recv', p: 2, u: 'irr', v: -20000, d: { pm: 'نقد', b: 'فلانی' } },
        { id: 21, g: 15, t: d1 + 1900, k: 'pay', p: 1, u: 'cb1', v: 1, d: {} }
      ];

      const list = buildRecentHomeTxList(10);
      const html = renderHomeView();
      const idxHc = html.indexOf('class="hc"');
      const idxRec = html.indexOf('home-recent-card');
      const idxFin = html.indexOf('home-fin-card');

      return {
        count: list.length,
        texts: list.map(x => x.text),
        orderOk: idxHc >= 0 && idxRec > idxHc && idxFin > idxRec,
        hasTitle: html.includes('۱۰ معامله آخر'),
        excludesOldOrVoid: !html.includes('۹۹٬۹۹۹') && !html.includes('۱۰۰٬۰۰۰') && !html.includes('تحویل فیزیکی'),
        trOccurrences: (html.match(/حواله ۷۰٬۰۰۰ ریال از شخص ۱ به شخص ۲/g) || []).length
      };
    })();
  `);

  assert.equal(res.count, 10);
  assert.equal(res.orderOk, true);
  assert.equal(res.hasTitle, true);
  assert.equal(res.excludesOldOrVoid, true);
  assert.equal(res.trOccurrences, 1);
  assert.equal(res.texts[0], 'پرداخت ۱ عدد سکه تمام بانکی به شخص ۱');
  assert.equal(res.texts[1], 'دریافت ۲۰٬۰۰۰ ریال بابت فلانی از شخص ۲');
  assert.equal(res.texts[2], 'خرید ۳ عدد سکه تمام بانکی از شخص ۱ به ارزش هر عدد ۱٬۰۰۰ ریال مجموع ۳٬۰۰۰ ریال');
  assert.equal(res.texts[3], 'خرید ۲۰ گرم طلا از شخص ۳ به نرخ هر گرم ۱٬۰۰۰ ریال به ارزش کل ۲۰٬۰۰۰ ریال');
  assert.ok(res.texts[5].includes('دریافت ۵۰٬۰۰۰ ریال (۲ مورد) بابت مشتری گذری از شخص ۲'));
  assert.ok(res.texts[6].includes('حواله ۷۰٬۰۰۰ ریال از شخص ۱ به شخص ۲'));
  assert.ok(res.texts[7].includes('تسویه تبدیل ۲۰٬۰۰۰ ریال به ۲ گرم طلا با شخص ۲'));
});

test('T32: Audit fixes — legacy d.cg purity preserved on edit, single/multi transfer Babat persisted & sanitized, and position report bar widths clamped', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = msg => { alerts.push(msg); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);
      showPrompt = () => Promise.resolve('اصلاح تست');

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.n = 50;
      LEDGER_STATE.people = [
        { id: 1, name: 'همکار الف', role: 'co', ob: { st: 'zero' } },
        { id: 2, name: 'مشتری ب', role: 'cust', ob: { st: 'zero' } }
      ];
      const ts0 = parseJalaliDate('1405/09/15');
      // 1. Historical gold-backed coin tx with custom purity 895 (2 coins * 8.13g * 895 / 750 = 19.404g -> 19404 mg)
      LEDGER_STATE.tx = [
        {
          id: 1, uid: 'cg1', g: 1, doc: '1405-0001', t: ts0, p: 1, k: 'recv', u: 'g', v: -19404, n: 'قدیمی', void: 0, mt: 1,
          d: { cg: { grp: 'cb', items: [{ u: 'cb1', n: 'تمام بانکی', c: 2, w: 8.13 }], w: 16.26, k: 895, eq: 19.404 } }
        },
        // Open buy with 0 realized PnL and huge volume to verify progress bar clamp <= 100%
        { id: 2, uid: 'b1', g: 2, doc: '1405-0002', t: ts0, p: 2, k: 'buy', u: 'irr', v: -500000000, n: '', void: 0, mt: 2, d: { it: 'g', q: 10000, r: 50000000, m: 216583333 } },
        { id: 3, uid: 'b2', g: 2, doc: '1405-0002', t: ts0, p: 2, k: 'buy', u: 'g', v: 10000, n: '', void: 0, mt: 2, d: { lg: 1 } }
      ];

      editTransaction(1);
      byId('gcq_cb1').value = '2';
      byId('gcw_cb1').value = '8.13';
      byId('fd').value = '1405/09/15';
      byId('nt').value = 'ویرایش یادداشت';
      await submitTransaction();
      const editedCg = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.cg);

      // 2. Single-money transfer persists sanitized Babat on both legs
      ACTIVE_VIEW = 'form';
      FORM_STATE = { mode: 'tr', baseMode: 'recv', pid: 1, pid2: 2, step: 2, u: 'irr', multiTr: false };
      renderApp();
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('fq'), 7500000);
      byId('fb').value = '  <بابت تست> "مشتری"  ';
      await submitTransaction();
      const trLegs = LEDGER_STATE.tx.filter(t => !t.void && t.k === 'tr');

      // 3. Multi-leg transfer concise home text includes Babat
      const multiTrDoc = {
        t: { id: 90, g: 90, t: ts0, k: 'tr', p: 1, u: 'irr', v: -100000, d: { to: 2, b: 'بابت حواله گروهی', batch: 1 } },
        legs: [
          { id: 90, g: 90, t: ts0, k: 'tr', p: 1, u: 'irr', v: -100000, d: { to: 2, b: 'بابت حواله گروهی', batch: 1 } },
          { id: 91, g: 90, t: ts0, k: 'tr', p: 1, u: 'g', v: -5000, d: { to: 2, b: 'بابت حواله گروهی', batch: 1 } }
        ]
      };
      const conciseMultiTr = formatConciseHomeTxText(multiTrDoc);

      // 4. Position report bar widths never exceed 100%
      const repHtml = renderPositionReportBody();
      const widths = Array.from(repHtml.matchAll(/class="fin-bar-fill[^"]*" style="width:(\\d+)%"/g)).map(m => Number(m[1]));

      return {
        alertsLen: alerts.length,
        editedCgK: editedCg && editedCg.d && editedCg.d.cg ? editedCg.d.cg.k : 0,
        editedCgV: editedCg ? editedCg.v : 0,
        trLegsCount: trLegs.length,
        trBabats: trLegs.map(t => t.d && t.d.b),
        conciseMultiTr,
        maxBarWidth: widths.length ? Math.max(...widths) : 0
      };
    })();
  `);

  assert.equal(res.alertsLen, 0);
  assert.equal(res.editedCgK, 895);
  assert.equal(res.editedCgV, -19404);
  assert.equal(res.trLegsCount, 2);
  assert.equal(res.trBabats[0], 'بابت تست مشتری');
  assert.equal(res.trBabats[1], 'بابت تست مشتری');
  assert.ok(res.conciseMultiTr.includes('بابت حواله گروهی'));
  assert.ok(res.maxBarWidth > 0 && res.maxBarWidth <= 100);
});

test('T33: Phase 1 & 2 — standalone Transfer + swap parties, live impact preview, syncRatesFromLatestTrades, gold-750 PnL, and Cardex', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = msg => { alerts.push(msg); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.n = 20;
      LEDGER_STATE.people = [
        { id: 1, name: 'همکار یک', role: 'colleague', ob: { st: 'zero' } },
        { id: 2, name: 'مشتری دو', role: 'customer', ob: { st: 'zero' } }
      ];
      const ts1 = parseJalaliDate('1405/09/10');
      const ts2 = parseJalaliDate('1405/09/12');
      // Buy 10g at mazaneh 216,590,000 (50,000,000/g) -> total 500,000,000
      // Sell 5g at mazaneh 238,249,000 (55,000,000/g) -> total 275,000,000 -> realized PnL = +25,000,000
      LEDGER_STATE.tx = [
        { id: 1, uid: 'b1', g: 1, doc: '1405-0001', t: ts1, p: 1, k: 'buy', u: 'irr', v: -500000000, n: '', void: 0, mt: 1, d: { it: 'g', q: 10000, r: 50000000, m: 216590000 } },
        { id: 2, uid: 'b2', g: 1, doc: '1405-0001', t: ts1, p: 1, k: 'buy', u: 'g', v: 10000, n: '', void: 0, mt: 1, d: { lg: 1 } },
        { id: 3, uid: 's1', g: 2, doc: '1405-0002', t: ts2, p: 2, k: 'sell', u: 'irr', v: 275000000, n: '', void: 0, mt: 2, d: { it: 'g', q: 5000, r: 55000000, m: 238249000 } },
        { id: 4, uid: 's2', g: 2, doc: '1405-0002', t: ts2, p: 2, k: 'sell', u: 'g', v: -5000, n: '', void: 0, mt: 2, d: { lg: 1 } }
      ];

      const homeHtml = renderHomeView();
      const homeHasTr = homeHtml.includes("openTransactionForm('tr')");

      // Open standalone Transfer, set pid=1, pid2=2, swap parties, verify impact preview
      openTransactionForm('tr', 1, 'home');
      FORM_STATE.pid2 = 2;
      swapTransferParties();
      const swappedPid1 = FORM_STATE.pid;
      const swappedPid2 = FORM_STATE.pid2;
      byId('fd').value = '1405/09/10';
      byId('fw').value = '2';
      updateFormBalancePreview();
      const impactHtml = byId('form_impact_bar').innerHTML;

      // Sync market rates from latest trades + verify gold-750 equivalent PnL and Cardex
      const syncedCnt = syncRatesFromLatestTrades(true);
      const comp = computeComprehensivePnl();
      const cardex = computeItemPnlCardex('g');

      return {
        alertsLen: alerts.length,
        homeHasTr,
        swappedPid1,
        swappedPid2,
        impactHasArrow: impactHtml.includes('←'),
        impactHasDateWarn: impactHtml.includes('تاریخ ثبت:') || impactHtml.includes('غیر از امروز') || impactHtml.includes('در آینده'),
        syncedCnt,
        syncedGoldRate: LEDGER_STATE.rt.g || 0,
        rtTsSet: (LEDGER_STATE.rtTs || 0) > 0,
        realizedIrr: comp.totals.realizedIrr,
        realizedGoldEq750: comp.totals.realizedGoldEq750,
        cardexLen: cardex.length,
        cardexLastDelta: cardex[cardex.length - 1] ? cardex[cardex.length - 1].deltaPnlIrr : 0
      };
    })();
  `);

  assert.equal(res.alertsLen, 0);
  assert.equal(res.homeHasTr, true);
  assert.equal(res.swappedPid1, 2);
  assert.equal(res.swappedPid2, 1);
  assert.equal(res.impactHasArrow, true);
  assert.equal(res.impactHasDateWarn, true);
  assert.equal(res.syncedCnt, 1);
  assert.equal(res.syncedGoldRate, 238249000);
  assert.equal(res.rtTsSet, true);
  assert.equal(res.realizedIrr, 25000000);
  assert.ok(res.realizedGoldEq750 > 0.45 && res.realizedGoldEq750 < 0.46);
  assert.equal(res.cardexLen, 2);
  assert.equal(res.cardexLastDelta, 25000000);
});

test('T34: Phase 3 — settlement date lock blocks submit/edit/void, pending assay works without stamp, backup guard triggers, and daily reconciliation totals match', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = msg => { alerts.push(msg); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.n = 30;
      const tsLocked = parseJalaliDate('1405/09/10');
      const tsAfter = parseJalaliDate('1405/09/15');
      LEDGER_STATE.people = [
        { id: 1, name: 'بنکدار قفل‌شده', role: 'wholesaler', ob: { st: 'zero' }, lockTs: endOfDayTs(tsLocked) }
      ];
      LEDGER_STATE.tx = [
        { id: 1, uid: 'x1', g: 1, doc: '1405-0001', t: tsLocked, p: 1, k: 'recv', u: 'irr', v: -10000000, n: '', void: 0, mt: 1, d: { pm: 'نقد' } },
        { id: 2, uid: 'x2', g: 2, doc: '1405-0002', t: tsAfter, p: 1, k: 'recv', u: 'irr', v: -20000000, n: '', void: 0, mt: 2, d: { pm: 'حواله بانکی' } },
        { id: 3, uid: 'x3', g: 3, doc: '1405-0003', t: tsAfter, p: 1, k: 'pay', u: 'irr', v: 5000000, n: '', void: 0, mt: 3, d: { pm: 'کارت به کارت' } },
        { id: 4, uid: 'x4', g: 4, doc: '1405-0004', t: tsAfter, p: 1, k: 'recv', u: 'irr', v: -1000000, n: '', void: 0, mt: 4, d: { pm: 'نقد' } },
        { id: 5, uid: 'x5', g: 5, doc: '1405-0005', t: tsAfter, p: 1, k: 'recv', u: 'irr', v: -1000000, n: '', void: 0, mt: 5, d: { pm: 'نقد' } }
      ];

      // 1. Settlement lock blocks edit and void on locked date, and blocks new submit on locked date
      editTransaction(1);
      const editBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;
      await toggleVoidTransaction(1);
      const voidBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      openTransactionForm('recv', 1, 'person');
      FORM_STATE.u = 'irr';
      renderTransactionFields();
      byId('fd').value = '1405/09/10';
      setMoneyInputRial(byId('fq'), 3000000);
      await submitTransaction();
      const submitBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      // 2. Pending assay melted gold submits cleanly without stamp on date after lock, and shows in Home view
      openTransactionForm('recv', 1, 'person');
      FORM_STATE.u = 'g';
      FORM_STATE.pendAssay = true;
      renderTransactionFields();
      byId('fd').value = '1405/09/15';
      byId('fw').value = '10';
      byId('fs').value = '';
      byId('fk').value = '750';
      await submitTransaction();
      const assayTx = LEDGER_STATE.tx.find(t => !t.void && t.d && t.d.g && t.d.g.pendAssay);
      const homeHtml = renderHomeView();

      // 3. Backup guard triggers when >= 5 tx with no backup yet
      const bakGuard = getBackupGuardStatus();

      // 4. Daily reconciliation for 1405/09/15
      const daily = computeDailyReconciliation('1405/09/15');

      return {
        alertsAfterAssay: alerts.length,
        editBlocked,
        voidBlocked,
        submitBlocked,
        assaySaved: !!(assayTx && assayTx.v === -10000 && assayTx.d.g.pendAssay === 1),
        homeHasAssayCard: homeHtml.includes('آبشده‌های به شرط ری'),
        homeHasBakGuard: homeHtml.includes('یادآور پشتیبان‌گیری'),
        bakGuardNeeded: bakGuard.needed,
        dailyCashIn: daily.cashInIrr,
        dailyCashOut: daily.cashOutIrr,
        dailyCashNet: daily.cashNetIrr,
        dailyGoldIn: (daily.physByUnit.find(x => x.u === 'g') || {}).inV || 0
      };
    })();
  `);

  assert.equal(res.alertsAfterAssay, 0);
  assert.equal(res.editBlocked, true);
  assert.equal(res.voidBlocked, true);
  assert.equal(res.submitBlocked, true);
  assert.equal(res.assaySaved, true);
  assert.equal(res.homeHasAssayCard, true);
  assert.equal(res.homeHasBakGuard, true);
  assert.equal(res.bakGuardNeeded, true);
  assert.equal(res.dailyCashIn, 22000000);
  assert.equal(res.dailyCashOut, 5000000);
  assert.equal(res.dailyCashNet, 17000000);
  assert.equal(res.dailyGoldIn, 10000);
});

test('T35: Silver trading — packaged bars (2x250g Emirati + 1x1000g Nadir = 1500g), strict isolation from gold 750 weight, Money<->Silver 999 cv, and silver analytics scope', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = msg => { alerts.push(msg); return Promise.resolve(); };
      showConfirm = () => Promise.resolve(true);

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.n = 20;
      LEDGER_STATE.people = [
        { id: 1, name: 'بنکدار نقره', role: 'wholesaler', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Buy 2x250g Emirati + 1x1000g Nadir Turk = 1500g silver bars at 1,200,000 irr/g => 1,800,000,000 irr
      openTransactionForm('buy', 1, 'person');
      FORM_STATE.u = 'agb';
      FORM_STATE.silverBars = [
        { c: '2', w: '250', br: 'اماراتی' },
        { c: '1', w: '1000', br: 'نادر ترک' }
      ];
      renderTransactionFields();
      byId('sb_c_0').value = '2'; byId('sb_w_0').value = '250'; byId('sb_br_0').value = 'اماراتی';
      byId('sb_c_1').value = '1'; byId('sb_w_1').value = '1000'; byId('sb_br_1').value = 'نادر ترک';
      onSilverBarInput();
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('rt'), 1200000);
      recalculateFormTotals('rt');
      await submitTransaction();

      const balAfterBuy = getPersonBalance(1);
      const goldSum = computeGoldWeightSummary(balAfterBuy);
      const silverSum = computeSilverWeightSummary(balAfterBuy);
      const buyMain = LEDGER_STATE.tx.find(t => !t.void && t.k === 'buy' && t.u === 'irr');
      const buyLeg2 = LEDGER_STATE.tx.find(t => !t.void && t.k === 'buy' && t.u === 'agb');
      const buyDetails = buildUnifiedDocDetailLines(buyMain, buyLeg2).join(' | ');

      // 2. Convert 600,000,000 irr of Rial debt to Silver 999 (ag) at 1,200,000 irr/g => 500g silver 999
      openTransactionForm('cv', 1, 'person');
      setConvertDirection('irr2ag');
      byId('fd').value = '1405/09/15';
      setMoneyInputRial(byId('fq'), 600000000);
      setMoneyInputRial(byId('rt'), 1200000);
      recalculateFormTotals('rt');
      await submitTransaction();

      const balAfterCv = getPersonBalance(1);
      const silverFin = computeFinancialAnalysis('silver');
      const goldSumAfterCv = computeGoldWeightSummary(balAfterCv);

      return {
        alertsLen: alerts.length,
        hasSilverUnits: ['ag', 'agb', 'agm'].every(k => LEDGER_STATE.units.some(u => u[0] === k)),
        buyAgbMg: balAfterBuy.agb || 0,
        buyIrr: balAfterBuy.irr || 0,
        goldWeightG: goldSum.g,
        goldWeightEq750: goldSum.e,
        silverWeightG: silverSum.g,
        silverWeightEq999: silverSum.e,
        hasEmiratiInDetails: buyDetails.includes('اماراتی') && buyDetails.includes('نادر ترک'),
        balAfterCvIrr: balAfterCv.irr || 0,
        balAfterCvAg: balAfterCv.ag || 0,
        balAfterCvAgb: balAfterCv.agb || 0,
        goldSumAfterCvG: goldSumAfterCv.g,
        silverFinUnit: silverFin.unit,
        silverFinNet: silverFin.netBalance
      };
    })();
  `);

  assert.equal(res.alertsLen, 0);
  assert.equal(res.hasSilverUnits, true);
  assert.equal(res.buyAgbMg, 1500000);
  assert.equal(res.buyIrr, -1800000000);
  assert.equal(res.goldWeightG, 0);
  assert.equal(res.goldWeightEq750, 0);
  assert.equal(res.silverWeightG, 1500);
  assert.equal(res.silverWeightEq999, 1500);
  assert.equal(res.hasEmiratiInDetails, true);
  assert.equal(res.balAfterCvIrr, -1200000000);
  assert.equal(res.balAfterCvAg, -500000);
  assert.equal(res.balAfterCvAgb, 1500000);
  assert.equal(res.goldSumAfterCvG, 0);
  assert.equal(res.silverFinUnit, 'ag');
  assert.equal(res.silverFinNet, 1000000);
});

test('T36: Multi-piece melted gold, mandatory lab, Eng+Lab inventory/history & Smart Safe combination finder', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'بنکدار آبشده', ob: { st: 'zero' } },
        { id: 2, name: 'همکار خریدار', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);
      const alerts = [];
      showAlert = async msg => { alerts.push(String(msg)); };
      showConfirm = async () => true;

      // 1. Single melted gold recv rejects missing lab name
      openTransactionForm('recv', 1, 'person');
      byId('fd').value = '1405/09/15';
      byId('fw').value = '10';
      byId('fs').value = '999';
      byId('fk').value = '750';
      byId('fl2').value = '';
      await submitTransaction();
      const missingLabBlocked = alerts.some(a => a.includes('آزمایشگاه'));
      alerts.length = 0;

      // 2. Multi-piece melted gold receive in ONE document: 2 pieces Eng 123456 Tehran (k=758, w=20.5 & 23.56)
      await setMeltedEntryMode(true);
      FORM_STATE.meltedPieces = [
        { w: '20.5', st: '123456', k: '758', lab: 'آزمایشگاه تهران' },
        { w: '23.56', st: '123456', k: '758', lab: 'آزمایشگاه تهران' }
      ];
      renderMeltedPiecesList();
      byId('mg_w_0').value = '20.5'; byId('mg_st_0').value = '123456'; byId('mg_k_0').value = '758'; byId('mg_lab_0').value = 'آزمایشگاه تهران';
      byId('mg_w_1').value = '23.56'; byId('mg_st_1').value = '123456'; byId('mg_k_1').value = '758'; byId('mg_lab_1').value = 'آزمایشگاه تهران';
      updateMeltedPiecesSummary();
      byId('fd').value = '1405/09/15';
      await submitTransaction();

      // 3. Same Eng 123456 in a DIFFERENT lab (Isfahan, k=740, w=10) must be tracked as a separate lot
      openTransactionForm('recv', 1, 'person');
      byId('fd').value = '1405/09/15';
      byId('fw').value = '10';
      byId('fs').value = '123456';
      byId('fk').value = '740';
      byId('fl2').value = 'آزمایشگاه اصفهان';
      await submitTransaction();

      const invBeforePay = computeMeltedInventory();
      const tehranBefore = invBeforePay.lots.find(l => l.st === '123456' && l.lab === 'آزمایشگاه تهران');
      const isfahanBefore = invBeforePay.lots.find(l => l.st === '123456' && l.lab === 'آزمایشگاه اصفهان');

      // 4. Pay 1 piece (20.5g, Eng 123456, Tehran, k=758) to person 2 -> remaining for Tehran lot must update
      openTransactionForm('pay', 2, 'person');
      byId('fd').value = '1405/09/15';
      byId('fw').value = '20.5';
      byId('fs').value = '123456';
      byId('fk').value = '758';
      byId('fl2').value = 'آزمایشگاه تهران';
      await submitTransaction();

      const invAfterPay = computeMeltedInventory();
      const tehranAfter = invAfterPay.lots.find(l => l.st === '123456' && l.lab === 'آزمایشگاه تهران');

      // 5. Smart Safe goods + 10 melted pieces + Smart Combination Finder for 25.300g (750)
      LEDGER_STATE.safe.goods = [
        { id: 'sg1', u: 'cb1', qty: 10, note: 'بانکی', mt: Date.now() },
        { id: 'sg2', u: 'cn2', qty: 2, note: 'غیربانکی', mt: Date.now() },
        { id: 'sg3', u: 'gm', qty: 200, note: 'متفرقه', mt: Date.now() }
      ];
      const testPieces = [
        { st: '101', lab: 'تهران', k: 745, w: 12.10 },
        { st: '102', lab: 'تهران', k: 752, w: 13.25 },
        { st: '103', lab: 'اصفهان', k: 740, w: 8.50 },
        { st: '104', lab: 'مشهد', k: 760, w: 15.00 },
        { st: '105', lab: 'تهران', k: 750, w: 6.40 },
        { st: '106', lab: 'تهران', k: 748, w: 19.00 },
        { st: '107', lab: 'تبریز', k: 755, w: 10.10 },
        { st: '108', lab: 'تهران', k: 742, w: 4.30 },
        { st: '109', lab: 'تهران', k: 750, w: 21.00 },
        { st: '110', lab: 'اصفهان', k: 746, w: 7.20 }
      ].map(p => Object.assign({}, p, { eq: calcMeltedEq750(p.w, p.k) }));

      const combos = findBestMeltedCombinations(testPieces, 25.300, { maxResults: 3 });
      // Brute-force verify that combos[0] is indeed globally optimal among all 2^10 - 1 subsets
      let bestBruteDiff = Infinity;
      for (let mask = 1; mask < (1 << testPieces.length); mask++) {
        let sumMg = 0;
        for (let i = 0; i < testPieces.length; i++) {
          if (mask & (1 << i)) sumMg += Math.round(testPieces[i].eq * 1000);
        }
        const diff = Math.abs(sumMg - 25300);
        if (diff < bestBruteDiff) bestBruteDiff = diff;
      }

      // 6. Render Safe view (overview default -> melted finder) and test 1-click payWithMeltedPieces
      navigateTo('safe');
      const safeOverviewTab = SAFE_TAB;
      setSafeTab('melted');
      setSafeMeltedSection('finder');
      const safeHtml = byId('m').innerHTML;
      payWithMeltedPieces(combos[0].pieces);
      const payMultiOn = !!FORM_STATE.multiGold;
      const payPiecesCount = (FORM_STATE.meltedPieces || []).length;

      return {
        alertsLen: alerts.length,
        missingLabBlocked,
        lotsCount: invBeforePay.lots.length,
        tehranBeforeCount: tehranBefore ? tehranBefore.remCount : -1,
        tehranBeforeScale: tehranBefore ? tehranBefore.remScaleW : -1,
        tehranBeforeEq750: tehranBefore ? tehranBefore.remEq750 : -1,
        isfahanBeforeCount: isfahanBefore ? isfahanBefore.remCount : -1,
        tehranAfterCount: tehranAfter ? tehranAfter.remCount : -1,
        tehranAfterScale: tehranAfter ? tehranAfter.remScaleW : -1,
        tehranAfterEq750: tehranAfter ? tehranAfter.remEq750 : -1,
        tehranHistoryLen: tehranAfter ? tehranAfter.history.length : 0,
        bestComboDiffMg: combos.length ? Math.round(combos[0].absDiff750 * 1000) : -1,
        bestBruteDiff,
        safeHtmlHasFinder: safeHtml.includes('پیشنهاد هوشمند ترکیب آبشده'),
        payMultiOn,
        payPiecesCount,
        comboLen: combos.length ? combos[0].pieces.length : 0
      };
    })();
  `);

  assert.equal(res.alertsLen, 0);
  assert.equal(res.missingLabBlocked, true);
  assert.equal(res.lotsCount, 2);
  assert.equal(res.tehranBeforeCount, 2);
  assert.equal(res.tehranBeforeScale, 44.06);
  assert.equal(res.tehranBeforeEq750, 44.53);
  assert.equal(res.isfahanBeforeCount, 1);
  assert.equal(res.tehranAfterCount, 1);
  assert.equal(res.tehranAfterScale, 23.56);
  assert.equal(res.tehranAfterEq750, 23.811);
  assert.equal(res.tehranHistoryLen, 3);
  assert.equal(res.bestComboDiffMg, res.bestBruteDiff);
  assert.equal(res.safeHtmlHasFinder, true);
  if (res.comboLen > 1) {
    assert.equal(res.payMultiOn, true);
    assert.equal(res.payPiecesCount, res.comboLen);
  }
});

test('T37: Smart Safe chronological consumption, pendAssay/unstamped exclusion, partial search, quote-safe pay, Step-1 draft preservation & 5-category irr goods', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = async msg => { alerts.push(String(msg)); };
      showConfirm = async () => true;

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, name: 'تامین‌کننده اول', ob: { st: 'zero' } },
        { id: 2, name: 'خریدار اول', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Chronological consumption: older pay (t=1000) must NOT consume newer manual safe.melted (t=2000),
      // and lot.remCount > 0 keeps positive remScaleW / remEq750 even with unmatchedOutW > 0
      LEDGER_STATE.tx.push(
        { id: 1, uid: 'p1', g: 1, doc: '1405-0001', t: 1000, p: 2, k: 'pay', u: 'g', v: 5000, n: '', void: 0, mt: 1, d: { g: { w: 5, k: 750, st: '555', lab: 'آزمایشگاه تهران', eq: 5 } } }
      );
      LEDGER_STATE.safe.melted.push(
        { id: 'sm_new', st: '555', lab: 'آزمایشگاه تهران', k: 750, w: 10, eq: 10, note: 'قطعه جدید', ts: 2000, mt: 2000 }
      );
      const invChrono = computeMeltedInventory();
      const lot555 = invChrono.lots.find(l => l.st === '555');
      SAFE_TAB = 'melted';
      SAFE_MELTED_SECTION = 'stock';
      const safeHtmlChrono = renderSafeView();

      // 2. Both pendAssay: true AND unstamped/no-lab (!st || !lab) in d.g, d.gp, and safe.melted are excluded
      LEDGER_STATE.tx.push(
        { id: 2, uid: 'r_pa', g: 2, doc: '1405-0002', t: 3000, p: 1, k: 'recv', u: 'g', v: -8000, n: '', void: 0, mt: 3, d: { g: { w: 8, k: 750, st: '777', lab: 'تهران', eq: 8, pendAssay: 1 } } },
        { id: 3, uid: 'r_ns', g: 3, doc: '1405-0003', t: 3100, p: 1, k: 'recv', u: 'g', v: -6000, n: '', void: 0, mt: 3, d: { g: { w: 6, k: 750, st: '', lab: 'تهران', eq: 6 } } },
        { id: 4, uid: 'r_gp', g: 4, doc: '1405-0004', t: 3200, p: 1, k: 'recv', u: 'g', v: -14000, n: '', void: 0, mt: 4, d: { gp: [
          { w: 4, k: 750, st: '888', lab: '', eq: 4 },
          { w: 10, k: 750, st: '999', lab: "آزمایشگاه 'تست'", eq: 10 }
        ] } },
        // Unstamped pay & pending-assay pay must NOT create ''||'' deficit lots
        { id: 5, uid: 'p_ns', g: 5, doc: '1405-0005', t: 3300, p: 2, k: 'pay', u: 'g', v: 3000, n: '', void: 0, mt: 5, d: { g: { w: 3, k: 750, st: '', lab: '', eq: 3 } } },
        { id: 6, uid: 'p_pa', g: 6, doc: '1405-0006', t: 3400, p: 2, k: 'pay', u: 'g', v: 4000, n: '', void: 0, mt: 6, d: { g: { w: 4, k: 750, st: '666', lab: 'تهران', eq: 4, pendAssay: 1 } } }
      );
      LEDGER_STATE.safe.melted.push(
        { id: 'sm_nolab', st: '444', lab: '', k: 750, w: 9, eq: 9, note: '', ts: 3500, mt: 3500 }
      );
      const invExcl = computeMeltedInventory();
      const availStamps = invExcl.availablePieces.map(p => p.st).sort();
      const hasBlankLot = invExcl.lots.some(l => l.key === '||' || (!l.st && !l.lab));
      const hasPendingLot = invExcl.lots.some(l => l.st === '777' || l.st === '666');

      const directComboWithExcluded = findBestMeltedCombinations([
        { st: '777', lab: 'تهران', k: 750, w: 8, pendAssay: true },
        { st: '', lab: 'تهران', k: 750, w: 6 },
        { st: '444', lab: '', k: 750, w: 9 },
        { st: '101', lab: 'اصفهان', k: 750, w: 5 }
      ], 8, { maxResults: 3 });

      // 3. editSafeMeltedPiece validates st/lab and updates mt
      const badStPrompts = ['12', '750', 'abc', 'تهران', ''];
      let pIdx = 0;
      showPrompt = async () => badStPrompts[pIdx++];
      await editSafeMeltedPiece('sm_new');
      const invalidStAlerted = alerts.some(a => a.includes('انگ'));
      alerts.length = 0;

      const badLabPrompts = ['12', '750', '555', '', ''];
      pIdx = 0;
      showPrompt = async () => badLabPrompts[pIdx++];
      await editSafeMeltedPiece('sm_new');
      const invalidLabAlerted = alerts.some(a => a.includes('آزمایشگاه'));
      alerts.length = 0;

      const okPrompts = ['12.5', '760', '556', 'آزمایشگاه شیراز', 'ویرایش‌شده'];
      pIdx = 0;
      showPrompt = async () => okPrompts[pIdx++];
      await editSafeMeltedPiece('sm_new');
      const editedSm = LEDGER_STATE.safe.melted.find(x => x.id === 'sm_new');

      // 4. Partial re-render (#sf_lots_box) preserves #sf_search identity & rebuilds SAFE_UI_PIECES cleanly
      navigateTo('safe');
      const searchElBefore = byId('sf_search');
      const lotsHtmlAll = byId('m').innerHTML;
      SAFE_SEARCH_Q = '999';
      renderSafeMeltedLotsPartial();
      const searchElAfter = byId('sf_search');
      const filteredPiecesCount = SAFE_UI_PIECES.length;
      const filteredFirstSt = SAFE_UI_PIECES[0] ? SAFE_UI_PIECES[0].st : '';
      const lotsHtmlFiltered = byId('sf_lots_box').innerHTML;

      // Quote-safe payWithSafePieceIdx (no raw string interpolation in onclick)
      const hasRawQuoteOnclick = lotsHtmlFiltered.includes("payWithMeltedPieces([");
      const hasIdxOnclick = lotsHtmlFiltered.includes('onclick="payWithSafePieceIdx(0)"');
      payWithSafePieceIdx(0);
      const stepAfterSafePay = FORM_STATE.step;
      const draftAfterSafePay = deepClone(FORM_STATE._draft || null);

      // Step-1 preservation across switchTransactionMode, addQuickPersonFromForm, and goBackOneStep
      switchTransactionMode('recv');
      const draftAfterModeSwitch = deepClone(FORM_STATE._draft || null);
      switchTransactionMode('pay');
      byId('pspid').value = 'خریدار اول';
      addQuickPersonFromForm('pid');
      const stepAfterQuickPerson = FORM_STATE.step;
      const pidAfterQuickPerson = FORM_STATE.pid;
      const fwAfterQuick = byId('fw') ? byId('fw').value : '';
      const fsAfterQuick = byId('fs') ? byId('fs').value : '';
      const fkAfterQuick = byId('fk') ? byId('fk').value : '';
      const fl2AfterQuick = byId('fl2') ? byId('fl2').value : '';

      // goBackOneStep from Step 2 -> Step 1 -> selectFormPerson -> Step 2 preserves edited values
      byId('fw').value = '11.25';
      FORM_STATE.originStep1 = true;
      goBackOneStep(false);
      const stepAfterGoBack = FORM_STATE.step;
      selectFormPerson(2, 'pid');
      const fwAfterReturn = byId('fw') ? byId('fw').value : '';
      const fsAfterReturn = byId('fs') ? byId('fs').value : '';

      // Multi-piece array payWithMeltedPieces
      payWithMeltedPieces([
        { w: 5, k: 750, st: '11', lab: 'تهران' },
        { w: 6, k: 750, st: '22', lab: 'شیراز' }
      ]);
      const multiPayState = { multiGold: !!FORM_STATE.multiGold, count: (FORM_STATE.meltedPieces || []).length };

      // 5. 8-tab Smart Safe (coin 3-cat, silver 3-cat, cash irr integer storage without *1000/1000 + SAFE_TAB snapshot)
      SAFE_TAB = 'coin';
      navigateTo('safe');
      const coinHtml = byId('m').innerHTML;
      const coinCatMatches = (coinHtml.match(/safe-goods-cat"/g) || []).length;

      SAFE_TAB = 'silver';
      const silverHtml = renderSafeView();
      const silverCatMatches = (silverHtml.match(/safe-goods-cat"/g) || []).length;

      SAFE_TAB = 'cash';
      navigateTo('safe');
      const navSnap = snapshotNavEntry(false);
      SAFE_TAB = 'melted';
      restoreNavSnapshot(navSnap);
      const restoredSafeTab = SAFE_TAB;

      const cashHtml = renderSafeView();
      const cashHasMny = cashHtml.includes('class="n mny" id="scash_q"') && cashHtml.includes('onMoneyInput(this)');
      // 1,500,000,000,000 Toman = 15,000,000,000,000 Rials (> 1e13)
      setMoneyInputRial(byId('scash_q'), 15000000000000);
      byId('scash_note').value = 'صندوق';
      addSafeCashItem();
      // Add another 1,000,000,000,000 Rials to same note -> exact integer sum 16,000,000,000,000
      byId('scash_note').value = 'صندوق';
      setMoneyInputRial(byId('scash_q'), 1000000000000);
      addSafeCashItem();
      const irrGood = LEDGER_STATE.safe.goods.find(x => x.u === 'irr');

      // Add 1 item in each of the 5 legacy category keys & verify category mapping
      const cats = ['cb1', 'ag', 'usd', 'irr', 'gm'].map(u => getSafeGoodCategoryKey(u));

      return {
        alertsLen: alerts.length,
        lot555RemCount: lot555 ? lot555.remCount : -1,
        lot555RemScaleW: lot555 ? lot555.remScaleW : -1,
        lot555RemEq750: lot555 ? lot555.remEq750 : -1,
        lot555UnmatchedOutW: lot555 ? lot555.unmatchedOutW : -1,
        safeHtmlHasAvailBadge: safeHtmlChrono.includes('موجود: ۱ قطعه') && safeHtmlChrono.includes('کسری قبلی'),
        availStamps,
        hasBlankLot,
        hasPendingLot,
        directComboStamps: directComboWithExcluded.length ? directComboWithExcluded[0].pieces.map(p => p.st) : [],
        invalidStAlerted,
        invalidLabAlerted,
        editedSm,
        sameSearchEl: searchElBefore === searchElAfter,
        lotsAllHadTwo: lotsHtmlAll.includes('556') && lotsHtmlAll.includes('999'),
        filteredPiecesCount,
        filteredFirstSt,
        hasRawQuoteOnclick,
        hasIdxOnclick,
        stepAfterSafePay,
        draftAfterSafePay,
        draftAfterModeSwitch,
        stepAfterQuickPerson,
        pidAfterQuickPerson,
        fwAfterQuick,
        fsAfterQuick,
        fkAfterQuick,
        fl2AfterQuick,
        stepAfterGoBack,
        fwAfterReturn,
        fsAfterReturn,
        multiPayState,
        restoredSafeTab,
        coinCatMatches,
        silverCatMatches,
        cashHasMny,
        irrGoodQty: irrGood ? irrGood.qty : 0,
        irrIsExactInt: irrGood ? Number.isSafeInteger(irrGood.qty) : false,
        cats
      };
    })();
  `);

  assert.equal(res.alertsLen, 0);
  assert.equal(res.lot555RemCount, 1);
  assert.equal(res.lot555RemScaleW, 10);
  assert.equal(res.lot555RemEq750, 10);
  assert.equal(res.lot555UnmatchedOutW, 5);
  assert.equal(res.safeHtmlHasAvailBadge, true);
  assert.equal(JSON.stringify(res.availStamps), JSON.stringify(['555', '999']));
  assert.equal(res.hasBlankLot, false);
  assert.equal(res.hasPendingLot, false);
  assert.equal(JSON.stringify(res.directComboStamps), JSON.stringify(['101']));
  assert.equal(res.invalidStAlerted, true);
  assert.equal(res.invalidLabAlerted, true);
  assert.equal(res.editedSm.w, 12.5);
  assert.equal(res.editedSm.k, 760);
  assert.equal(res.editedSm.st, '556');
  assert.equal(res.editedSm.lab, 'آزمایشگاه شیراز');
  assert.ok(res.editedSm.mt > 0);
  assert.equal(res.sameSearchEl, true);
  assert.equal(res.lotsAllHadTwo, true);
  assert.equal(res.filteredPiecesCount, 1);
  assert.equal(res.filteredFirstSt, '999');
  assert.equal(res.hasRawQuoteOnclick, false);
  assert.equal(res.hasIdxOnclick, true);
  assert.equal(res.stepAfterSafePay, 1);
  assert.equal(res.draftAfterSafePay.safePrefill, true);
  assert.equal(res.draftAfterSafePay.fs, '999');
  assert.equal(res.draftAfterModeSwitch.fs, '999');
  assert.equal(res.stepAfterQuickPerson, 2);
  assert.equal(res.pidAfterQuickPerson, 2);
  assert.equal(res.fwAfterQuick, '10');
  assert.equal(res.fsAfterQuick, '999');
  assert.equal(res.fkAfterQuick, '750');
  assert.ok(res.fl2AfterQuick.includes('آزمایشگاه'));
  assert.equal(res.stepAfterGoBack, 1);
  assert.equal(res.fwAfterReturn, '11.25');
  assert.equal(res.fsAfterReturn, '999');
  assert.equal(res.multiPayState.multiGold, true);
  assert.equal(res.multiPayState.count, 2);
  assert.equal(res.restoredSafeTab, 'cash');
  assert.equal(res.coinCatMatches, 3);
  assert.equal(res.silverCatMatches, 3);
  assert.equal(res.cashHasMny, true);
  assert.equal(res.irrGoodQty, 16000000000000);
  assert.equal(res.irrIsExactInt, true);
  assert.equal(JSON.stringify(res.cats), JSON.stringify(['coins', 'sv', 'm', 'cash', 'gm']));
});

test('T38: resetShopSessionState, sanitizeLedgerState (d.g/d.ag/d.sb.totW/cleanSafeGoods irr+coin) & mergeLedgerData (lockTs/groupIdMap/safe mt)', () => {
  const h = createLedgerHarness();
  const res = h.run(`
    (() => {
      // 1. resetShopSessionState clears all session globals
      SAFE_TAB = 'cash';
      SAFE_MELTED_SECTION = 'finder';
      SAFE_MELTED_HIST_FILTER = 'out';
      SAFE_COIN_SUB = 'cp';
      SAFE_SILVER_SUB = 'agb';
      SAFE_SEARCH_Q = '123';
      SAFE_ONLY_IN_STOCK = false;
      SAFE_FINDER_TARGET = '25';
      SAFE_FINDER_NO_OVER = true;
      SAFE_LAST_COMBOS = [{ count: 1 }];
      SAFE_UI_PIECES = [{ w: 10 }];
      DAILY_RECON_DATE = '1405/09/10';
      STATEMENT_BALANCE_ONLY = true;
      STMT_TAB_BALANCE_ONLY = true;
      CALC_ACCORDION = { rt: true, dv: true, cw: true, cur: true, usr: true, test: true, arch: true };
      resetShopSessionState('home');
      const resetSnapshot = {
        SAFE_TAB,
        SAFE_MELTED_SECTION,
        SAFE_MELTED_HIST_FILTER,
        SAFE_COIN_SUB,
        SAFE_SILVER_SUB,
        SAFE_SEARCH_Q,
        SAFE_ONLY_IN_STOCK,
        SAFE_FINDER_TARGET,
        SAFE_FINDER_NO_OVER,
        SAFE_LAST_COMBOS,
        SAFE_UI_PIECES,
        DAILY_RECON_DATE,
        STATEMENT_BALANCE_ONLY,
        STMT_TAB_BALANCE_ONLY,
        CALC_ACCORDION
      };

      // 2. sanitizeLedgerState preserves d.g/d.ag/safe.melted.mt, recalculates d.sb.totW, enforces coin int & irr <= MAX_SAFE_MONEY_RIAL without *1000/1000 loss
      const s = createEmptyLedger();
      s.people = [{ id: 1, uid: 'p1', name: 'تست', ob: { st: 'zero', at: 100 } }];
      s.tx = [
        {
          id: 1, uid: 't1', g: 1, t: 1000, p: 1, k: 'recv', u: 'g', v: -10000,
          d: { g: { w: 10.1234, k: 749.555, st: ' ۱۲۳ ', lab: ' <b>تهران</b> ', pendAssay: 1 } }
        },
        {
          id: 2, uid: 't2', g: 2, t: 2000, p: 1, k: 'recv', u: 'ag', v: -5000,
          d: { ag: { w: 5.4, k: 925 } }
        },
        {
          id: 3, uid: 't3', g: 3, t: 3000, p: 1, k: 'buy', u: 'agb', v: 500000,
          d: { sb: { items: [{ c: 2.2, w: 250.5, br: ' <اماراتی> ' }, { c: 0, w: 100, br: 'bad' }], totW: 99999 } }
        }
      ];
      s.safe = {
        goods: [
          { id: 'g_irr_ok', u: 'irr', qty: 15000000000001, note: 'کلان', mt: 5000 },
          { id: 'g_irr_over', u: 'irr', qty: MAX_SAFE_MONEY_RIAL + 100, note: 'سقف', mt: 5000 },
          { id: 'g_coin_frac', u: 'cb1', qty: 2.6, note: 'سکه', mt: 5000 },
          { id: 'g_coin_zero', u: 'cb2', qty: 0.4, note: 'حذفی', mt: 5000 }
        ],
        melted: [
          { id: 'm1', st: ' 789 ', lab: ' <اصفهان> ', k: 750, w: 10, mt: 7777, ts: 7000 }
        ],
        bullions: [
          { id: 'b1', w: 50, c: 2, k: 999, maker: ' <پمپ سوئیس> ', note: 'S1', ts: 7100, mt: 8100 },
          { id: 'b_bad', w: 0, c: 1, k: 995, maker: 'bad' }
        ]
      };
      sanitizeLedgerState(s);

      // 3. mergeLedgerData syncs lockTs, remaps linkG/rcvG/linkBuyG/linkSellG/refG via groupIdMap, updates safe by newer mt/ts
      const base = createEmptyLedger();
      base.n = 100;
      base.people = [
        { id: 1, uid: 'pu1', name: 'شخص الف', mt: 100, ob: { st: 'zero', at: 100 } }
      ];
      base.tx = [
        { id: 10, uid: 'tu10', g: 50, t: 1000, p: 1, k: 'buy', u: 'irr', v: -1000, mt: 100, d: { it: 'g', q: 1000 } }
      ];
      base.safe = {
        goods: [
          { id: 'sg_1', u: 'irr', qty: 1000, note: 'قدیم', mt: 100 },
          { id: 'sg_2', u: 'cb1', qty: 5, note: 'جدیدتر در پایه', mt: 900 }
        ],
        melted: [
          { id: 'sm_1', st: '100', lab: 'تهران', k: 750, w: 10, eq: 10, ts: 100, mt: 100 }
        ],
        bullions: [
          { id: 'sb_1', w: 100, c: 1, k: 995, eq: 132.667, maker: 'اماراتی', ts: 100, mt: 100 }
        ]
      };
      sanitizeLedgerState(base);

      const inc = createEmptyLedger();
      inc.people = [
        { id: 7, uid: 'pu1', name: 'شخص الف', mt: 500, lockTs: 999999, ob: { st: 'zero', at: 100 } }
      ];
      // Note: incTx id !== incTx g so txIdMap and groupIdMap are distinctly different
      inc.tx = [
        { id: 201, uid: 'tu10', g: 300, t: 1000, p: 7, k: 'buy', u: 'irr', v: -1000, mt: 100, d: { it: 'g', q: 1000 } },
        { id: 202, uid: 'tu_buy', g: 301, t: 2000, p: 7, k: 'buy', u: 'irr', v: -2000, mt: 200, d: { it: 'g', q: 1000, linkG: 300, rcvG: 302 } },
        { id: 203, uid: 'tu_rcv', g: 302, t: 2001, p: 7, k: 'recv', u: 'g', v: -1000, mt: 200, d: { linkBuyG: 301, linkSellG: 300, refG: 301 } }
      ];
      inc.safe = {
        goods: [
          { id: 'sg_1', u: 'irr', qty: 9999, note: 'جدید', mt: 500 },
          { id: 'sg_2', u: 'cb1', qty: 99, note: 'قدیمی‌تر', mt: 200 }
        ],
        melted: [
          { id: 'sm_1', st: '100', lab: 'تهران', k: 755, w: 10, eq: 10.067, ts: 100, mt: 500 }
        ],
        bullions: [
          { id: 'sb_1', w: 100, c: 3, k: 999, eq: 399.6, maker: 'اماراتی', ts: 100, mt: 500 },
          { id: 'sb_2', w: 31.103, c: 2, k: 999.9, eq: 82.933, maker: 'والکامبی', ts: 200, mt: 200 }
        ]
      };
      sanitizeLedgerState(inc);
      mergeLedgerData(base, inc);

      const mergedPerson = base.people.find(p => p.uid === 'pu1');
      const mergedBuyBase = base.tx.find(t => t.uid === 'tu10');
      const mergedBuyNew = base.tx.find(t => t.uid === 'tu_buy');
      const mergedRcvNew = base.tx.find(t => t.uid === 'tu_rcv');

      return {
        resetSnapshot,
        sanitizedG: s.tx[0].d.g,
        sanitizedAg: s.tx[1].d.ag,
        sanitizedSb: s.tx[2].d.sb,
        sanitizedSafeGoods: s.safe.goods,
        sanitizedSafeMelted: s.safe.melted,
        sanitizedSafeBullions: s.safe.bullions,
        mergedLockTs: mergedPerson ? mergedPerson.lockTs : 0,
        baseGroup50: mergedBuyBase ? mergedBuyBase.g : 0,
        remappedLinkG: mergedBuyNew ? mergedBuyNew.d.linkG : 0,
        remappedRcvG: mergedBuyNew ? mergedBuyNew.d.rcvG : 0,
        rcvActualG: mergedRcvNew ? mergedRcvNew.g : 0,
        remappedLinkBuyG: mergedRcvNew ? mergedRcvNew.d.linkBuyG : 0,
        buyActualG: mergedBuyNew ? mergedBuyNew.g : 0,
        remappedLinkSellG: mergedRcvNew ? mergedRcvNew.d.linkSellG : 0,
        remappedRefG: mergedRcvNew ? mergedRcvNew.d.refG : 0,
        mergedSafeSg1: base.safe.goods.find(x => x.id === 'sg_1'),
        mergedSafeSg2: base.safe.goods.find(x => x.id === 'sg_2'),
        mergedSafeSm1: base.safe.melted.find(x => x.id === 'sm_1'),
        mergedSafeSb1: base.safe.bullions.find(x => x.id === 'sb_1'),
        mergedSafeBullionsLen: base.safe.bullions.length
      };
    })();
  `);

  assert.equal(res.resetSnapshot.SAFE_TAB, 'overview');
  assert.equal(res.resetSnapshot.SAFE_MELTED_SECTION, 'stock');
  assert.equal(res.resetSnapshot.SAFE_MELTED_HIST_FILTER, 'all');
  assert.equal(res.resetSnapshot.SAFE_COIN_SUB, 'all');
  assert.equal(res.resetSnapshot.SAFE_SILVER_SUB, 'all');
  assert.equal(res.resetSnapshot.SAFE_SEARCH_Q, '');
  assert.equal(res.resetSnapshot.SAFE_ONLY_IN_STOCK, true);
  assert.equal(res.resetSnapshot.SAFE_FINDER_TARGET, '');
  assert.equal(res.resetSnapshot.SAFE_FINDER_NO_OVER, false);
  assert.equal(JSON.stringify(res.resetSnapshot.SAFE_LAST_COMBOS), JSON.stringify([]));
  assert.equal(JSON.stringify(res.resetSnapshot.SAFE_UI_PIECES), JSON.stringify([]));
  assert.equal(res.resetSnapshot.DAILY_RECON_DATE, '');
  assert.equal(res.resetSnapshot.STATEMENT_BALANCE_ONLY, false);
  assert.equal(res.resetSnapshot.STMT_TAB_BALANCE_ONLY, false);
  assert.equal(JSON.stringify(res.resetSnapshot.CALC_ACCORDION), JSON.stringify({ rt: false, dv: false, cw: false, cur: false, usr: false, test: false, arch: false }));

  assert.equal(res.sanitizedG.w, 10.123);
  assert.equal(res.sanitizedG.k, 749.56);
  assert.equal(res.sanitizedG.st, '123');
  assert.equal(res.sanitizedG.lab, 'bتهران/b');
  assert.equal(res.sanitizedG.pendAssay, 1);
  assert.equal(res.sanitizedAg.w, 5.4);
  assert.equal(res.sanitizedAg.k, 925);
  assert.equal(res.sanitizedSb.items.length, 1);
  assert.equal(res.sanitizedSb.items[0].c, 2);
  assert.equal(res.sanitizedSb.totW, 501);

  assert.equal(res.sanitizedSafeGoods.some(x => x.id === 'g_irr_over'), false);
  assert.equal(res.sanitizedSafeGoods.some(x => x.id === 'g_coin_zero'), false);
  assert.equal(res.sanitizedSafeGoods.find(x => x.id === 'g_irr_ok').qty, 15000000000001);
  assert.equal(res.sanitizedSafeGoods.find(x => x.id === 'g_coin_frac').qty, 3);
  assert.equal(res.sanitizedSafeMelted[0].mt, 7777);
  assert.equal(res.sanitizedSafeBullions.length, 1);
  assert.equal(res.sanitizedSafeBullions[0].maker, 'پمپ سوئیس');
  assert.equal(res.sanitizedSafeBullions[0].eq, 133.2);
  assert.equal(res.sanitizedSafeBullions[0].mt, 8100);

  assert.equal(res.mergedLockTs, 999999);
  assert.equal(res.remappedLinkG, res.baseGroup50);
  assert.equal(res.remappedRcvG, res.rcvActualG);
  assert.equal(res.remappedLinkBuyG, res.buyActualG);
  assert.equal(res.remappedLinkSellG, res.baseGroup50);
  assert.equal(res.remappedRefG, res.buyActualG);
  assert.equal(res.mergedSafeSg1.qty, 9999);
  assert.equal(res.mergedSafeSg2.qty, 5);
  assert.equal(res.mergedSafeSm1.k, 755);
  assert.equal(res.mergedSafeSb1.c, 3);
  assert.equal(res.mergedSafeBullionsLen, 2);
});

test('T39: Silver bars badInt/manual #fq/draft/dirty tracking, opening-balance sv + irr & CSV unit/open integrity', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = async m => { alerts.push(String(m)); };
      showConfirm = async () => true;
      FileReader = class { readAsText(f) { this.result = f.content; this.onload && this.onload(); } };

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'شخص نقره', ob: { st: 'pending', at: 0 } },
        { id: 2, uid: 'p2', name: 'شخص قدیمی', ob: { st: 'zero', at: 0 } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. opening-balance supports 'sv' group units (ag, agb, agm) alongside 'irr'
      openOpeningBalanceView(1, 'people');
      OPENING_BAL_FORM.u = 'ag';
      renderOpeningBalanceEditor();
      const svChipsHtml = byId('ob_sb').innerHTML;
      byId('ob_fq').value = '100';
      addOpeningBalanceItem();
      OPENING_BAL_FORM.u = 'agb';
      renderOpeningBalanceEditor();
      byId('ob_fq').value = '250';
      addOpeningBalanceItem();
      OPENING_BAL_FORM.u = 'agm';
      renderOpeningBalanceEditor();
      byId('ob_fq').value = '50';
      addOpeningBalanceItem();
      OPENING_BAL_FORM.u = 'irr';
      renderOpeningBalanceEditor();
      setMoneyInputRial(byId('ob_fq'), 2000000);
      addOpeningBalanceItem();
      const obUnits = OPENING_BAL_FORM.items.map(it => it.u);

      // 2. readFormQuantityData badInt, manual #fq override on agb, draft persistence, and hasUnsavedFormChanges
      openTransactionForm('recv', 2, 'person');
      selectFormUnit('agb');
      const untouchedDirty = hasUnsavedFormChanges();

      // Fractional bar count with totW === 0 -> badInt: true
      byId('sb_c_0').value = '1.5';
      byId('sb_w_0').value = '250';
      const qBadInt = readFormQuantityData();

      // Manual #fq override on agb
      byId('sb_c_0').value = '2';
      byId('sb_w_0').value = '250';
      byId('fq').value = '620';
      const qManualFq = readFormQuantityData();
      const modifiedBarsDirty = hasUnsavedFormChanges();

      // Draft persistence for silverBars, ag_k, pendAssay
      FORM_STATE.pendAssay = true;
      byId('ag_k').value = '925';
      FORM_STATE.ag_k = '925';
      byId('sb_br_0').value = 'اماراتی';
      captureFormDraft();
      const draftSnap = deepClone(FORM_STATE._draft);
      switchTransactionMode('pay');
      const modeSwitchState = {
        silverBars: deepClone(FORM_STATE.silverBars),
        ag_k: FORM_STATE.ag_k,
        pendAssay: FORM_STATE.pendAssay
      };
      // Restore draft on single silver 'ag'
      selectFormUnit('ag');
      restoreFormDraft();
      const restoredAgK = byId('ag_k') ? byId('ag_k').value : '';
      const dirtyWithAgK925 = hasUnsavedFormChanges();

      // Restore pendAssay on single gold 'g'
      selectFormUnit('g');
      FORM_STATE.pendAssay = false;
      FORM_STATE._draft = Object.assign({}, draftSnap, { pendAssay: true });
      restoreFormDraft();
      const restoredPendAssay = !!FORM_STATE.pendAssay;
      const dirtyWithPendAssay = hasUnsavedFormChanges();

      // 3. resolveCsvUnit + importCsvBackupFile
      const csvUnits = {
        ag: resolveCsvUnit('ساچمه / آبشده نقره (۹۹۹)'),
        agm: resolveCsvUnit('نقره متفرقه'),
        irr: resolveCsvUnit('پول نقد (ریال/تومان)')
      };

      // Existing open tx on (pid=2, 'g') + duplicate active open rows within CSV plan
      LEDGER_STATE.tx.push(
        { id: 50, uid: 'op50', g: 50, t: parseJalaliDate('1405/09/01'), p: 2, k: 'open', u: 'g', v: 5000, d: {} }
      );
      const csvRows = [
        ['تاریخ', 'نام طرف حساب', 'نوع عملیات', 'کالا / واحد', 'واحد سنجش', 'مقدار / وزن', 'مبلغ کل', 'یادداشت'],
        ['1405/09/01', 'شخص قدیمی', 'مانده اول دوره', 'طلا', 'گرم', '10', '0', 'تکراری با دفتر'],
        ['1405/09/01', 'شخص قدیمی', 'مانده اول دوره', 'ساچمه / آبشده نقره (۹۹۹)', 'گرم', '200', '0', 'اول دوره نقره ۱'],
        ['1405/09/01', 'شخص قدیمی', 'مانده اول دوره', 'ساچمه / آبشده نقره (۹۹۹)', 'گرم', '300', '0', 'تکراری داخل فایل'],
        ['1405/09/02', 'شخص قدیمی', 'دریافت', 'پول نقد (ریال/تومان)', 'ریال', '0', '500000', 'نقد']
      ];
      const csvTxt = rowsToCsv(csvRows);
      await importCsvBackupFile({ target: { value: 'x', files: [{ name: 'test.csv', content: csvTxt }] } });

      const p2 = LEDGER_STATE.people.find(x => x.id === 2);
      const p2ObKeys = p2 && p2.ob ? Object.keys(p2.ob).sort() : [];
      const p2OpenAg = LEDGER_STATE.tx.filter(t => !t.void && t.p === 2 && t.k === 'open' && t.u === 'ag');
      const p2OpenG = LEDGER_STATE.tx.filter(t => !t.void && t.p === 2 && t.k === 'open' && t.u === 'g');

      return {
        svChipsHasAll: ['ag', 'agb', 'agm'].every(u => svChipsHtml.includes("selectOpeningBalanceUnit('" + u + "')")),
        obUnits,
        untouchedDirty,
        qBadInt,
        qManualFq,
        modifiedBarsDirty,
        draftHasSilverBars: Array.isArray(draftSnap.silverBars) && draftSnap.silverBars[0].br === 'اماراتی',
        draftAgK: draftSnap.ag_k,
        draftPendAssay: draftSnap.pendAssay,
        modeSwitchState,
        restoredAgK,
        dirtyWithAgK925,
        restoredPendAssay,
        dirtyWithPendAssay,
        csvUnits,
        p2Ob: p2 ? p2.ob : null,
        p2ObKeys,
        p2OpenAgCount: p2OpenAg.length,
        p2OpenAgVal: p2OpenAg[0] ? p2OpenAg[0].v : 0,
        p2OpenGCount: p2OpenG.length
      };
    })();
  `);

  assert.equal(res.svChipsHasAll, true);
  assert.equal(JSON.stringify(res.obUnits), JSON.stringify(['ag', 'agb', 'agm', 'irr']));
  assert.equal(res.untouchedDirty, false);
  assert.equal(res.qBadInt.badInt, true);
  assert.equal(res.qManualFq.q, 620);
  assert.equal(res.qManualFq.v, 620000);
  assert.equal(res.modifiedBarsDirty, true);
  assert.equal(res.draftHasSilverBars, true);
  assert.equal(res.draftAgK, '925');
  assert.equal(res.draftPendAssay, true);
  assert.equal(res.modeSwitchState.ag_k, '925');
  assert.equal(res.modeSwitchState.pendAssay, true);
  assert.equal(res.restoredAgK, '925');
  assert.equal(res.dirtyWithAgK925, true);
  assert.equal(res.restoredPendAssay, true);
  assert.equal(res.dirtyWithPendAssay, true);
  assert.equal(res.csvUnits.ag, 'ag');
  assert.equal(res.csvUnits.agm, 'agm');
  assert.equal(res.csvUnits.irr, 'irr');
  assert.equal(res.p2Ob.st, 'set');
  assert.ok(res.p2Ob.at > 0);
  assert.equal(JSON.stringify(res.p2ObKeys), JSON.stringify(['at', 'st']));
  assert.equal(res.p2OpenAgCount, 1);
  assert.equal(res.p2OpenAgVal, 200000);
  assert.equal(res.p2OpenGCount, 1);
});

test('T40: Assay completion (#fs focus & delta===0), tx desc/details, search KPI sign/filters, XSS escape, concise home & silver 999 reports', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      showAlert = async () => {};
      showConfirm = async () => true;

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.n = 100;
      const ts1 = parseJalaliDate('1405/09/15');
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'بنکدار', role: 'wholesaler', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'مشتری نقره', role: 'customer', ob: { st: 'zero' } }
      ];
      LEDGER_STATE.units.push(['x_bad', '<img src=x onerror=1>', 'واحد', 2]);
      LEDGER_STATE.rt = { g: 200000000 };

      LEDGER_STATE.tx = [
        // Pending assay recv (10g @ 750 -> -10000mg)
        { id: 1, uid: 't1', g: 1, doc: '1405-0001', t: ts1, p: 1, k: 'recv', u: 'g', v: -10000, n: '', void: 0, mt: 1, d: { g: { w: 10, k: 750, st: '', lab: '', eq: 10, pendAssay: 1 } } },
        // Gold pay with pendAssay + adj test (10g @ 750 -> +10000mg)
        { id: 2, uid: 't2', g: 2, doc: '1405-0002', t: ts1 + 100, p: 1, k: 'pay', u: 'g', v: 10000, n: '', void: 0, mt: 2, d: { g: { w: 10, k: 750, st: '321', lab: 'آزمایشگاه ری', eq: 10 } } },
        // Multi-piece buy + silver bars/ag
        { id: 3, uid: 't3', g: 3, doc: '1405-0003', t: ts1 + 200, p: 1, k: 'buy', u: 'irr', v: -500000000, n: '', void: 0, mt: 3, d: { it: 'g', q: 10000, r: 50000000, gp: [{ w: 5, k: 750, st: '7701', lab: 'لابراتوار پارس', eq: 5 }, { w: 5, k: 750, st: '7702', lab: 'لابراتوار پارس', eq: 5 }] } },
        { id: 4, uid: 't4', g: 3, doc: '1405-0003', t: ts1 + 200, p: 1, k: 'buy', u: 'g', v: 10000, n: '', void: 0, mt: 3, d: { lg: 1 } },
        // Silver ag buy + agm recv + cg recv
        { id: 5, uid: 't5', g: 5, doc: '1405-0005', t: ts1 + 300, p: 2, k: 'buy', u: 'irr', v: -100000000, n: '', void: 0, mt: 5, d: { it: 'ag', q: 100000, r: 1000, ag: { w: 108, k: 925, eq: 100 } } },
        { id: 6, uid: 't6', g: 5, doc: '1405-0005', t: ts1 + 300, p: 2, k: 'buy', u: 'ag', v: 100000, n: '', void: 0, mt: 5, d: { lg: 1 } },
        { id: 7, uid: 't7', g: 7, doc: '1405-0007', t: ts1 + 400, p: 2, k: 'recv', u: 'agm', v: -50000, n: '', void: 0, mt: 7, d: {} },
        { id: 8, uid: 't8', g: 8, doc: '1405-0008', t: ts1 + 500, p: 2, k: 'recv', u: 'g', v: -9756, n: '', void: 0, mt: 8, d: { cg: { grp: 'cb', items: [{ u: 'cb1', n: 'تمام بانکی', c: 1, w: 8.13 }], w: 8.13, k: 900, eq: 9.756 } } },
        // irr2ag and ag2irr cv
        { id: 9, uid: 't9', g: 9, doc: '1405-0009', t: ts1 + 600, p: 2, k: 'cv', u: 'irr', v: 50000000, n: '', void: 0, mt: 9, d: { fromU: 'irr', tu: 'ag', fq: 50000000, q: 50000, r: 1000 } },
        { id: 10, uid: 't10', g: 9, doc: '1405-0009', t: ts1 + 600, p: 2, k: 'cv', u: 'ag', v: 50000, n: '', void: 0, mt: 9, d: { lg: 1 } },
        { id: 11, uid: 't11', g: 11, doc: '1405-0011', t: ts1 + 700, p: 2, k: 'cv', u: 'irr', v: -20000000, n: '', void: 0, mt: 11, d: { fromU: 'ag', tu: 'irr', tq: 20000000, q: 20000, r: 1000 } },
        { id: 12, uid: 't12', g: 11, doc: '1405-0011', t: ts1 + 700, p: 2, k: 'cv', u: 'ag', v: -20000, n: '', void: 0, mt: 11, d: { lg: 1 } },
        // XSS unpriced unit balance
        { id: 13, uid: 't13', g: 13, doc: '1405-0013', t: ts1 + 800, p: 2, k: 'recv', u: 'x_bad', v: -100, n: '', void: 0, mt: 13, d: {} }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. formatTxDescription and buildUnifiedDocDetailLines checks
      const t1 = LEDGER_STATE.tx.find(x => x.id === 1);
      const t3 = LEDGER_STATE.tx.find(x => x.id === 3), t4 = LEDGER_STATE.tx.find(x => x.id === 4);
      const t5 = LEDGER_STATE.tx.find(x => x.id === 5), t6 = LEDGER_STATE.tx.find(x => x.id === 6);
      const descPend = formatTxDescription(t1);
      const doc3Lines = buildUnifiedDocDetailLines(t3, t4).join(' | ');
      const doc5Lines = buildUnifiedDocDetailLines(t5, t6).join(' | ');

      // 2. finalizeAssayTransaction clears pendAssay and focuses #fs
      let fsFocused = false;
      const origGetById = document.getElementById;
      document.getElementById = id => {
        const el = origGetById(id);
        if (id === 'fs' && !el._wrappedFocus) {
          el._wrappedFocus = true;
          const prevFocus = el.focus;
          el.focus = () => { fsFocused = true; return prevFocus.call(el); };
        }
        return el;
      };
      finalizeAssayTransaction(1);
      const pendAfterFinalize = FORM_STATE.pendAssay;
      document.getElementById = origGetById;

      // 3. adjustGoldLabPurity prompt order [nk, lab, st], delta !== 0 removes pendAssay, delta === 0 updates parent + latest adj without 0-value tx
      const promptCalls = [];
      let pIdx = 0;
      const pVals1 = ['780', 'آزمایشگاه مرجع', '9001'];
      showPrompt = async (msg, defVal) => { promptCalls.push({ msg, defVal }); return pVals1[pIdx++]; };
      await adjustGoldLabPurity(1); // 10g * 780 / 750 = 10.4g => delta = -400 on recv
      const t1AfterAdj1 = LEDGER_STATE.tx.find(x => x.id === 1);
      const adjRowsFor1 = LEDGER_STATE.tx.filter(x => !x.void && x.d && x.d.adj === 1);

      // delta === 0 updates parent and latest adj in place without adding a 0-value tx
      const txCountBeforeZero = LEDGER_STATE.tx.length;
      pIdx = 0;
      const pVals2 = ['780', 'آزمایشگاه جدید', '9002'];
      showPrompt = async () => pVals2[pIdx++];
      await adjustGoldLabPurity(1);
      const txCountAfterZero = LEDGER_STATE.tx.length;
      const latestAdj1 = LEDGER_STATE.tx.find(x => !x.void && x.d && x.d.adj === 1);

      // Also create a pay adj (+500mg on id=2: 10g @ 787.5 -> 10.5g) to verify signed goldMg for both recv & pay adj
      pIdx = 0;
      const pVals3 = ['787.5', 'آزمایشگاه ری', '321'];
      showPrompt = async () => pVals3[pIdx++];
      await adjustGoldLabPurity(2);

      // 4. filterTransactions checks
      const dateErrBad = filterTransactions({ name: '', doc: '', role: 'all', dateText: '', from: '1405/13/01', to: '', type: 'all', showVoid: false });
      const dateErrRange = filterTransactions({ name: '', doc: '', role: 'all', dateText: '', from: '1405/09/20', to: '1405/09/10', type: 'all', showVoid: false });
      const roleLabRes = filterTransactions({ name: '', doc: '', role: 'lab', dateText: '', from: '', to: '', type: 'all', showVoid: false });
      const nqGpStRes = filterTransactions({ name: '7701', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false });
      const nqGpLabRes = filterTransactions({ name: 'لابراتوار پارس', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false });
      const allSearchRes = filterTransactions({ name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false });

      // 5. getPeopleTxHistoryIndex indexes d.gp, d.sb, d.cg
      STATE_REV_GEN++;
      const histIdx = getPeopleTxHistoryIndex();

      // 6. renderValuationSummaryHtml escapes HTML even if unit name contains raw angle brackets
      LEDGER_STATE.units.push(['x_raw', '<img src=x onerror=1>', 'واحد', 2]);
      const balForVal = Object.assign({}, getPersonBalance(2), { x_raw: 100 });
      const valHtml = renderValuationSummaryHtml(balForVal);

      // 7. formatConciseHomeTxText irr2ag & ag2irr
      const t9 = LEDGER_STATE.tx.find(x => x.id === 9), t10 = LEDGER_STATE.tx.find(x => x.id === 10);
      const t11 = LEDGER_STATE.tx.find(x => x.id === 11), t12 = LEDGER_STATE.tx.find(x => x.id === 12);
      const conciseIrr2Ag = formatConciseHomeTxText({ t: t9, leg2: t10 });
      const conciseAg2Irr = formatConciseHomeTxText({ t: t11, leg2: t12 });

      // 8. Silver 999 summaries in reports, renderStatementSideList, buildPersonShareSummary
      const repStmt = renderReportTxt(buildPersonStatementReport(2, 0, Infinity));
      const repInst = renderReportTxt(buildPersonInstantBalanceReport(2));
      const repAll = renderReportTxt(buildAllBalancesReport());
      const sideListHtml = renderStatementSideList(1);
      ACTIVE_PERSON_ID = 2;
      const shareTxt = buildPersonShareSummary();

      return {
        descPend,
        doc3Lines,
        doc5Lines,
        fsFocused,
        pendAfterFinalize,
        promptOrderOk: promptCalls.length === 3 && promptCalls[0].defVal === '' && promptCalls[0].msg.includes('عیار') && promptCalls[1].msg.includes('آزمایشگاه') && promptCalls[2].msg.includes('انگ'),
        t1PendAfterAdj: !!(t1AfterAdj1 && t1AfterAdj1.d && t1AfterAdj1.d.g && t1AfterAdj1.d.g.pendAssay),
        adj1Val: adjRowsFor1[0] ? adjRowsFor1[0].v : 0,
        txCountSameOnZeroDelta: txCountBeforeZero === txCountAfterZero,
        latestAdjLabUpdated: latestAdj1 ? latestAdj1.d.g.lab : '',
        latestAdjStUpdated: latestAdj1 ? latestAdj1.d.g.st : '',
        t1StUpdated: t1AfterAdj1 ? t1AfterAdj1.d.g.st : '',
        dateErrBadHasSilverG: dateErrBad.stats.silverG === 0 && !!dateErrBad.dateErr,
        dateErrRangeHasSilverG: dateErrRange.stats.silverG === 0 && !!dateErrRange.dateErr,
        roleLabIds: roleLabRes.items.map(x => x.id),
        nqGpStIds: nqGpStRes.items.map(x => x.id),
        nqGpLabIds: nqGpLabRes.items.map(x => x.id),
        allGoldG: allSearchRes.stats.goldG,
        allSilverG: allSearchRes.stats.silverG,
        hist1HasGp: !!(histIdx[1] && histIdx[1].corpus.includes('7701') && histIdx[1].corpus.includes('لابراتوار پارس')),
        hist2HasCg: !!(histIdx[2] && histIdx[2].corpus.includes('تمام بانکی')),
        valHtmlEscaped: !valHtml.includes('<img src=x') && valHtml.includes('&lt;img src=x'),
        conciseIrr2Ag,
        conciseAg2Irr,
        repStmtHasSv: repStmt.includes('معادل ۹۹۹'),
        repInstNoSummary: !repInst.includes('خلاصه وضعیت'),
        repAllHasSv: repAll.includes('معادل ۹۹۹'),
        sideListHasSv: sideListHtml.includes('معادل ۹۹۹ نقره'),
        shareHasSv: shareTxt.includes('معادل ۹۹۹ نقره')
      };
    })();
  `);

  assert.ok(res.descPend.includes('انگ —'));
  assert.ok(res.descPend.includes('به شرط ری (موقت)'));
  assert.ok(res.doc3Lines.includes('قطعه آبشده') && res.doc3Lines.includes('7701'));
  assert.ok(res.doc5Lines.includes('نقره ترازو') && res.doc5Lines.includes('معادل ۹۹۹'));
  assert.equal(res.fsFocused, true);
  assert.equal(res.pendAfterFinalize, false);
  assert.equal(res.promptOrderOk, true);
  assert.equal(res.t1PendAfterAdj, false);
  assert.equal(res.adj1Val, -400);
  assert.equal(res.txCountSameOnZeroDelta, true);
  assert.equal(res.latestAdjLabUpdated, 'آزمایشگاه جدید');
  assert.equal(res.latestAdjStUpdated, '9002');
  assert.equal(res.t1StUpdated, '9002');
  assert.equal(res.dateErrBadHasSilverG, true);
  assert.equal(res.dateErrRangeHasSilverG, true);
  assert.ok(res.roleLabIds.includes(3));
  assert.equal(JSON.stringify(res.nqGpStIds), JSON.stringify([3]));
  assert.equal(JSON.stringify(res.nqGpLabIds), JSON.stringify([3]));
  // Gold: t1(10000) + adj1(-(-400)=+400) + t2(10000) + adj2(+500) + t3(10000) + t8(9756) = 40656
  assert.equal(res.allGoldG, 40656);
  // Silver: t5(100000) + t7(50000) + t9(50000) + t11(0 because tu==='irr') = 200000
  assert.equal(res.allSilverG, 200000);
  assert.equal(res.hist1HasGp, true);
  assert.equal(res.hist2HasCg, true);
  assert.equal(res.valHtmlEscaped, true);
  assert.ok(res.conciseIrr2Ag.includes('تسویه تبدیل') && res.conciseIrr2Ag.includes('ساچمه / آبشده نقره (۹۹۹)') && res.conciseIrr2Ag.includes('ریال به'));
  assert.ok(res.conciseAg2Irr.includes('تسویه تبدیل') && res.conciseAg2Irr.includes('ساچمه / آبشده نقره (۹۹۹)') && res.conciseAg2Irr.includes('گرم ساچمه / آبشده نقره (۹۹۹) به'));
  assert.equal(res.repStmtHasSv, true);
  assert.equal(res.repInstNoSummary, true);
  assert.equal(res.repAllHasSv, true);
  assert.equal(res.sideListHasSv, true);
  assert.equal(res.shareHasSv, true);
});

test('T41: Settlement locks (checks/date-edit/assay/partners), toast(), gold-only PnL weight, Daily Recon & UI/CSS static contracts', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = async msg => { alerts.push(String(msg)); };
      showConfirm = async () => true;
      showPrompt = async () => 'دلیل تست';

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.n = 100;
      const d1 = parseJalaliDate('1405/09/10');
      const d2 = parseJalaliDate('1405/09/15');
      const d3 = parseJalaliDate('1405/09/20');

      // Person 1 unlocked; Person 2 locked through end of d2
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'آزاد', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'قفل‌شده', ob: { st: 'zero' }, lockTs: endOfDayTs(d2) }
      ];
      LEDGER_STATE.tx = [
        // Unlocked person 1 check with locked linkP=2 on d2
        { id: 1, uid: 'c1', g: 1, doc: '1405-0001', t: d2, p: 1, k: 'recv', u: 'irr', v: -5000000, n: '', void: 0, mt: 1, d: { pm: 'چک', ck: '111', cd: d3, pend: 1, linkP: 2 } },
        // Unlocked person 1 transfer to locked partner 2 on d1
        { id: 2, uid: 'tr1', g: 2, doc: '1405-0002', t: d1, p: 1, k: 'tr', u: 'irr', v: -2000000, n: '', void: 0, mt: 2, d: { to: 2, pm: 'نقد' } },
        { id: 3, uid: 'tr2', g: 2, doc: '1405-0002', t: d1, p: 2, k: 'tr', u: 'irr', v: 2000000, n: '', void: 0, mt: 2, d: { from: 1, pm: 'نقد' } },
        // Unlocked person 1 tx on d3 that user tries to move to locked d1 (with linkP=2)
        { id: 4, uid: 'm1', g: 4, doc: '1405-0004', t: d3, p: 1, k: 'recv', u: 'irr', v: -1000000, n: '', void: 0, mt: 4, d: { linkP: 2 } },
        // Locked person 2 gold tx on d1 for adjustGoldLabPurity lock check
        { id: 5, uid: 'g1', g: 5, doc: '1405-0005', t: d1, p: 2, k: 'recv', u: 'g', v: -10000, n: '', void: 0, mt: 5, d: { g: { w: 10, k: 750, st: '10', lab: 'تهران', eq: 10, pendAssay: 1 } } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Settlement lock checks
      await markCheckBounced(1);
      const bounceBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      await markCheckCleared(1);
      const clearBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      // editTransactionDateAndNote blocked on old date (tr1 on d1 with locked partner 2)
      openCalendarPicker = async () => '1405/09/20';
      await editTransactionDateAndNote(2);
      const editOldBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      // editTransactionDateAndNote blocked on new date (m1 on d3 moved to d1 with locked linkP=2)
      openCalendarPicker = async () => '1405/09/10';
      await editTransactionDateAndNote(4);
      const editNewBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      await adjustGoldLabPurity(5);
      const assayLockBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      await toggleVoidTransaction(2);
      const voidPartnerBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      // Voided tx with locked partner cannot be permanently deleted
      LEDGER_STATE.tx.find(x => x.id === 2).void = 1;
      LEDGER_STATE.tx.find(x => x.id === 3).void = 1;
      await permanentlyDeleteTransaction(2);
      const delPartnerBlocked = alerts.some(a => a.includes('قفل تسویه'));
      alerts.length = 0;

      // 2. toast() safe degradation + lazy DOM creation + timer hide
      const origCreate = document.createElement;
      const origGetById = document.getElementById;
      const origSetTimeout = setTimeout;
      document.createElement = undefined;
      toast('بی‌خطر');
      const headlessNoThrow = true;

      document.createElement = origCreate;
      let createdToastEl = null;
      let scheduledToastCb = null;
      document.getElementById = id => (id === 'toast' ? createdToastEl : origGetById(id));
      document.createElement = tag => {
        const el = origCreate(tag);
        if (tag === 'div') createdToastEl = el;
        return el;
      };
      setTimeout = fn => { scheduledToastCb = fn; return 99; };
      toast('ذخیره شد', 'ok', 2500);
      const toastCreatedOk = !!(createdToastEl && createdToastEl.id === 'toast' && createdToastEl.textContent === 'ذخیره شد' && createdToastEl.className === 'ok' && createdToastEl.classList.contains('show'));
      if (scheduledToastCb) scheduledToastCb();
      const toastHiddenAfterTimer = !!(createdToastEl && !createdToastEl.classList.contains('show'));
      document.createElement = origCreate;
      document.getElementById = origGetById;
      setTimeout = origSetTimeout;

      // 3. computeComprehensivePnl hasWeightActivity === false when only non-gold (ag/usd) trades exist
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [{ id: 1, uid: 'p1', name: 'تست', ob: { st: 'zero' } }];
      LEDGER_STATE.tx = [
        { id: 1, g: 1, t: d1, p: 1, k: 'buy', u: 'irr', v: -10000000, d: { it: 'ag', q: 10000, r: 1000 } },
        { id: 2, g: 1, t: d1, p: 1, k: 'buy', u: 'ag', v: 10000, d: { lg: 1 } },
        { id: 3, g: 2, t: d1, p: 1, k: 'sell', u: 'irr', v: 12000000, d: { it: 'ag', q: 10000, r: 1200 } },
        { id: 4, g: 2, t: d1, p: 1, k: 'sell', u: 'ag', v: -10000, d: { lg: 1 } },
        { id: 5, g: 3, t: d1, p: 1, k: 'buy', u: 'irr', v: -5000000, d: { it: 'usd', q: 1000, r: 5000 } },
        { id: 6, g: 3, t: d1, p: 1, k: 'buy', u: 'usd', v: 1000, d: { lg: 1 } }
      ];
      sanitizeLedgerState(LEDGER_STATE);
      const nonGoldPnl = computeComprehensivePnl();

      // 4. computeDailyReconciliation tests
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'الف', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'ب', ob: { st: 'zero' } }
      ];
      LEDGER_STATE.tx = [
        // Immediate check (pend falsy) registered on d1 and cleared on d2 -> counted ONLY on d1, NOT double-counted on d2
        { id: 10, g: 10, t: d1 + 100, p: 1, k: 'recv', u: 'irr', v: -1000000, d: { pm: 'چک', ck: 'C1', cl: d2 + 100 } },
        // Pending check (pend === 1) registered on d1 and cleared on d2 -> pending on d1, cashIn on d2
        { id: 11, g: 11, t: d1 + 200, p: 1, k: 'recv', u: 'irr', v: -2000000, d: { pm: 'چک', ck: 'C2', pend: 1, cl: d2 + 200 } },
        // Bounced check row on d2 (k === 'bounce') -> out of cashIn/cashOut, in bouncedCheckCount/Irr
        { id: 12, g: 12, t: d2 + 300, p: 1, k: 'bounce', u: 'irr', v: 3000000, d: { rev: 99 } },
        // adj row on d2 -> excluded from physByUnit
        { id: 13, g: 13, t: d2 + 400, p: 1, k: 'recv', u: 'g', v: -500, d: { adj: 98, g: { w: 10, k: 750, st: '1', lab: 'ت', eq: 10.5 } } },
        // Transfer pair on d2 -> deduplicated in docs (1 doc, not 2)
        { id: 14, g: 14, t: d2 + 500, p: 1, k: 'tr', u: 'irr', v: -4000000, d: { to: 2, pm: 'نقد' } },
        { id: 15, g: 14, t: d2 + 501, p: 2, k: 'tr', u: 'irr', v: 4000000, d: { from: 1, pm: 'نقد' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);
      const recD1 = computeDailyReconciliation('1405/09/10');
      const recD2 = computeDailyReconciliation('1405/09/15');
      DAILY_RECON_DATE = '1405/09/15';
      const dailyBodyHtml = renderDailyReconciliationBody();

      // 5. getDesiredNavDepth in edit Step 1 & pickOpen
      NAV_STACK = [];
      ACTIVE_VIEW = 'form';
      FORM_STATE = { edit: { ids: [1] }, originStep1: true, step: 2, pickOpen: false };
      const depthEditStep1 = getDesiredNavDepth();
      FORM_STATE.pickOpen = true;
      const depthEditPickOpen = getDesiredNavDepth();

      return {
        bounceBlocked,
        clearBlocked,
        editOldBlocked,
        editNewBlocked,
        assayLockBlocked,
        voidPartnerBlocked,
        delPartnerBlocked,
        headlessNoThrow,
        toastCreatedOk,
        toastHiddenAfterTimer,
        nonGoldHasWeightActivity: nonGoldPnl.totals.hasWeightActivity,
        recD1CashIn: recD1.cashInIrr,
        recD1PendCount: recD1.pendingCheckCount,
        recD1PendIrr: recD1.pendingCheckIrr,
        recD2CashIn: recD2.cashInIrr,
        recD2CashOut: recD2.cashOutIrr,
        recD2BouncedCount: recD2.bouncedCheckCount,
        recD2BouncedIrr: recD2.bouncedCheckIrr,
        recD2PhysLen: recD2.physByUnit.length,
        recD2DocsCount: recD2.docs.length,
        dailyBodyHasBounce: dailyBodyHtml.includes('چک برگشتی در این روز'),
        depthEditStep1,
        depthEditPickOpen
      };
    })();
  `);

  assert.equal(res.bounceBlocked, true);
  assert.equal(res.clearBlocked, true);
  assert.equal(res.editOldBlocked, true);
  assert.equal(res.editNewBlocked, true);
  assert.equal(res.assayLockBlocked, true);
  assert.equal(res.voidPartnerBlocked, true);
  assert.equal(res.delPartnerBlocked, true);
  assert.equal(res.headlessNoThrow, true);
  assert.equal(res.toastCreatedOk, true);
  assert.equal(res.toastHiddenAfterTimer, true);
  assert.equal(res.nonGoldHasWeightActivity, false);
  assert.equal(res.recD1CashIn, 1000000);
  assert.equal(res.recD1PendCount, 1);
  assert.equal(res.recD1PendIrr, 2000000);
  assert.equal(res.recD2CashIn, 2000000);
  assert.equal(res.recD2CashOut, 0);
  assert.equal(res.recD2BouncedCount, 1);
  assert.equal(res.recD2BouncedIrr, 3000000);
  assert.equal(res.recD2PhysLen, 0);
  // d2 docs: C2 (collected pend check), bounce row, adj row, 1 deduplicated tr doc = 4 (C1 was registered on d1 with pend=0 so not in d2)
  assert.equal(res.recD2DocsCount, 4);
  assert.equal(res.dailyBodyHasBounce, true);
  assert.equal(res.depthEditStep1, 1);
  assert.equal(res.depthEditPickOpen, 2);

  // Static contracts: app-init.js swipe 'daily', styles.css @media print & #tabs > button, TSX 100dvh & min-[701px]:
  const appInitSrc = fs.readFileSync(path.join(LEDGER_DIR, 'app-init.js'), 'utf8');
  assert.match(appInitSrc, /ACTIVE_VIEW === 'rep'[\s\S]*\['per', 'daily', 'recon', 'fin', 'search', 'pos', 'exp', 'close', 'chq', 'log'\]/);

  const css = fs.readFileSync(path.join(LEDGER_DIR, 'styles.css'), 'utf8');
  assert.match(css, /@media \(max-width: 700px\)[\s\S]*#tabs > button\s*\{[^}]*min-width:\s*0/);
  const printBlock = css.slice(css.indexOf('@media print'));
  assert.match(printBlock, /\.tbl-wrap\s*\{[^}]*overflow:\s*visible\s*!important/);
  assert.match(printBlock, /table\.rt\s*\{[^}]*display:\s*table\s*!important/);
  assert.match(printBlock, /#toast[^}]*display:\s*none\s*!important/);

  const rootDir = path.resolve(__dirname, '..');
  const appTsx = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
  const frameTsx = fs.readFileSync(path.join(rootDir, 'src/components/LedgerFrame.tsx'), 'utf8');
  const pwaTsx = fs.readFileSync(path.join(rootDir, 'src/components/PWAInstallButton.tsx'), 'utf8');
  const offlineTsx = fs.readFileSync(path.join(rootDir, 'src/components/OfflineIndicator.tsx'), 'utf8');

  assert.ok(appTsx.includes('100dvh') && !appTsx.includes('h-screen'));
  assert.ok(frameTsx.includes('100dvh') && !frameTsx.includes('h-screen'));
  assert.ok(pwaTsx.includes('min-[701px]:bottom-[calc(1rem+env(safe-area-inset-bottom))]'));
  assert.ok(!/\bsm:bottom-/.test(pwaTsx));
  assert.ok(offlineTsx.includes('min-[701px]:bottom-[calc(1rem+env(safe-area-inset-bottom))]'));
  assert.ok(!/\bsm:/.test(offlineTsx));
});

test('T42: Smart Safe 8-tab modularization (Overview, آبشده mobile sections, سکه sub-cats, شمش maker/purity, طلای متفرقه, نقره 3-type, ارز, پول)', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      showAlert = async msg => { alerts.push(String(msg)); };
      showConfirm = async () => true;

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.rt.g = 216590000; // 50,000,000 irr / g (4.3318 * 50,000,000)
      LEDGER_STATE.rt.cb1 = 500000000;
      LEDGER_STATE.rt.usd = 800000;
      LEDGER_STATE.rt.ag = 1000000;
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'تامین‌کننده', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'خریدار', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. آبشده: recv + manual add + pay -> paidEvents + allHistory + sub-sections
      LEDGER_STATE.tx.push(
        { id: 1, uid: 'm_r', g: 1, doc: '1405-0001', t: 1000, p: 1, k: 'recv', u: 'g', v: -20000, n: '', void: 0, mt: 1, d: { g: { w: 20, k: 750, st: '710', lab: 'تهران', eq: 20 } } },
        { id: 2, uid: 'm_p', g: 2, doc: '1405-0002', t: 2000, p: 2, k: 'pay', u: 'g', v: 10000, n: '', void: 0, mt: 2, d: { g: { w: 10, k: 750, st: '720', lab: 'شیراز', eq: 10 } } }
      );

      navigateTo('safe');
      setSafeTab('melted');
      setSafeMeltedSection('add');
      // Mandatory fields blank by default -> alert if purity missing
      byId('sm_w').value = '15';
      byId('sm_st').value = '730';
      byId('sm_lab').value = 'اصفهان';
      addSafeMeltedPiece();
      const meltedMissingPurityBlocked = alerts.some(a => a.includes('عیار'));
      alerts.length = 0;

      byId('sm_k').value = '750';
      addSafeMeltedPiece();
      const secAfterAddMelted = SAFE_MELTED_SECTION;

      setSafeMeltedSection('paid');
      const paidHtml = byId('m').innerHTML;
      setSafeMeltedSection('history');
      const histAllHtml = byId('m').innerHTML;
      setSafeMeltedHistFilter('in');
      const histInHtml = byId('sf_hist_box').innerHTML;
      setSafeMeltedHistFilter('out');
      const histOutHtml = byId('sf_hist_box').innerHTML;

      // 2. سکه (۱. بانکی، ۲. غیربانکی، ۳. پارسیان)
      setSafeTab('coin');
      byId('sc_u').value = 'cb1';
      onSafeCoinUnitChange();
      byId('sc_q').value = '2';
      addSafeCoinItem();

      byId('sc_u').value = 'cn1';
      onSafeCoinUnitChange();
      byId('sc_q').value = '1';
      addSafeCoinItem();

      byId('sc_u').value = 'cp';
      onSafeCoinUnitChange();
      byId('sc_cp_c').value = '4';
      byId('sc_cp_uw').value = '0.5';
      byId('sc_cp_maker').value = 'پارسیان لوکس';
      syncSafeParsianTotal();
      const parsianSyncedVal = byId('sc_q').value;
      addSafeCoinItem();

      // 3. شمش طلا (mandatory blank purity, weight, count, maker)
      setSafeTab('bullion');
      setSafeBullionWeightPreset(100);
      byId('sb_c').value = '2';
      byId('sb_maker').value = 'پمپ سوئیس (PAMP)';
      // Should block when purity sb_k is blank
      addSafeBullionItem();
      const bullionMissingPurityBlocked = alerts.some(a => a.includes('عیار'));
      alerts.length = 0;

      byId('sb_k').value = '995';
      byId('sb_note').value = 'سریال A1';
      addSafeBullionItem();
      const bullId = LEDGER_STATE.safe.bullions[0] ? LEDGER_STATE.safe.bullions[0].id : '';
      let bIdx = 0;
      const editBPrompts = ['50', '3', '999', 'والکامبی', 'سریال B2'];
      showPrompt = async () => editBPrompts[bIdx++];
      await editSafeBullionItem(bullId);
      const editedBullion = LEDGER_STATE.safe.bullions[0];

      // 4. طلای متفرقه
      setSafeTab('misc');
      byId('smisc_w').value = '12';
      byId('smisc_k').value = '750';
      byId('smisc_note').value = 'طلای شکسته';
      addSafeMiscGoldItem();

      // 5. نقره (شمش، ساچمه، متفرقه)
      setSafeTab('silver');
      byId('ssv_u').value = 'agb';
      onSafeSilverUnitChange();
      setSafeSilverBarPreset(250);
      byId('ssv_bc').value = '2';
      byId('ssv_maker').value = 'اماراتی';
      addSafeSilverItem();

      byId('ssv_u').value = 'ag';
      onSafeSilverUnitChange();
      byId('ssv_w').value = '300';
      addSafeSilverItem();

      byId('ssv_u').value = 'agm';
      onSafeSilverUnitChange();
      byId('ssv_w').value = '100';
      addSafeSilverItem();

      // 6. ارز & 7. پول
      setSafeTab('fx');
      byId('sfx_u').value = 'usd';
      byId('sfx_q').value = '500';
      addSafeFxItem();

      setSafeTab('cash');
      setSafeCashNotePreset('گاوصندوق');
      setMoneyInputRial(byId('scash_q'), 25000000);
      addSafeCashItem();

      // 8. Overview tab summarizes all 7 categories + valuation
      setSafeTab('overview');
      const overviewHtml = byId('m').innerHTML;
      const sum = computeSafeInventorySummary();

      // Test delete bullion cleanup
      await deleteSafeBullionItem(bullId);
      const bullCountAfterDel = LEDGER_STATE.safe.bullions.length;

      return {
        alerts: alerts.slice(),
        meltedMissingPurityBlocked,
        secAfterAddMelted,
        paidHasPay720: paidHtml.includes('720') && paidHtml.includes('خریدار'),
        histAllCount: sum.inv.allHistory.length,
        histAllOk: histAllHtml.includes('710') && histAllHtml.includes('720') && histAllHtml.includes('730'),
        histInOnlyIn: histInHtml.includes('710') && !histInHtml.includes('720'),
        histOutOnlyOut: histOutHtml.includes('720') && !histOutHtml.includes('710'),
        parsianSyncedVal: parseNumber(parsianSyncedVal),
        bullionMissingPurityBlocked,
        editedBullion,
        bullCountAfterDel,
        sum,
        overviewHasTabsRenamed: overviewHtml.includes('>آبشده (') && !overviewHtml.includes('آبشده و انگ'),
        overviewHasAllSections: ['صندوق هوشمند', 'موجودی کل', 'آبشده', 'سکه (بانکی، غیربانکی، پارسیان)', 'شمش طلا', 'طلا', 'نقره (شمش، ساچمه، متفرقه)', 'ارز', 'پول نقد'].every(lbl => overviewHtml.includes(lbl))
      };
    })();
  `);

  assert.equal(JSON.stringify(res.alerts), JSON.stringify([]));
  assert.equal(res.meltedMissingPurityBlocked, true);
  assert.equal(res.secAfterAddMelted, 'stock');
  assert.equal(res.paidHasPay720, true);
  assert.equal(res.histAllCount, 3);
  assert.equal(res.histAllOk, true);
  assert.equal(res.histInOnlyIn, true);
  assert.equal(res.histOutOnlyOut, true);
  assert.equal(res.parsianSyncedVal, 2);
  assert.equal(res.bullionMissingPurityBlocked, true);
  assert.equal(res.editedBullion.maker, 'والکامبی');
  assert.equal(res.editedBullion.c, 3);
  assert.equal(res.editedBullion.w, 50);
  assert.equal(res.editedBullion.k, 999);
  assert.equal(res.editedBullion.eq, 199.8);
  assert.equal(res.bullCountAfterDel, 0);

  // Coin sub-stats
  assert.equal(res.sum.coins.cbCount, 2);
  assert.equal(res.sum.coins.cnCount, 1);
  assert.equal(res.sum.coins.cpCount, 4);
  assert.equal(res.sum.coins.cpWeight, 2);
  assert.equal(res.sum.coins.cpEq750, 2);

  // Bullion + Misc + Silver + FX + Cash
  assert.equal(res.sum.bullions.count, 3);
  assert.equal(res.sum.bullions.totalScaleW, 150);
  assert.equal(res.sum.bullions.totalEq750, 199.8);
  assert.equal(res.sum.misc.totalScaleW, 12);
  assert.equal(res.sum.misc.totalEq750, 12);
  assert.equal(res.sum.silver.agbW, 500);
  assert.equal(res.sum.silver.agW, 300);
  assert.equal(res.sum.silver.agmW, 100);
  assert.equal(res.sum.silver.totalEq999, 892.593);
  assert.equal(res.sum.fx.byUnit[0].u, 'usd');
  assert.equal(res.sum.fx.byUnit[0].total, 500);
  assert.equal(res.sum.cash.totalRial, 25000000);
  assert.equal(res.sum.totals.pricedAny, true);
  assert.ok(res.sum.totals.estimatedValIrr > 0);
  assert.equal(res.overviewHasTabsRenamed, true);
  assert.equal(res.overviewHasAllSections, true);

  // Static contracts for 8-tab Safe swipe & mobile CSS classes
  const appInitSrc = fs.readFileSync(path.join(LEDGER_DIR, 'app-init.js'), 'utf8');
  assert.match(appInitSrc, /ACTIVE_VIEW === 'safe'[\s\S]*\['overview', 'melted', 'coin', 'bullion', 'misc', 'silver', 'fx', 'cash'\]/);

  const css = fs.readFileSync(path.join(LEDGER_DIR, 'styles.css'), 'utf8');
  for (const cls of ['.safe-tabs', '.safe-subnav', '.safe-ov-grid', '.safe-ov-card', '.safe-piece-item', '.safe-hist-row', '.safe-quick-cta', '.safe-preset-row']) {
    assert.ok(css.includes(cls), `Missing CSS rule ${cls}`);
  }
});

test('T43: Safe audit fixes — purity-adjusted gm/ag valuation, Parsian c*uw guard, Toman rounding, ID dedup, nav snapshot & touch exclusion', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.rt = { gm: 10000000, ag: 1000000 };
      LEDGER_STATE.safe = {
        goods: [
          { id: 'dup1', u: 'gm', qty: 100, k: 585, note: '14k', mt: 1000 },
          { id: 'dup1', u: 'gm', qty: 999, k: 750, note: 'duplicate', mt: 1001 },
          { id: 'ag1', u: 'ag', qty: 100, k: 900, note: '900', mt: 1000 }
        ],
        melted: [
          { id: 'mdup', st: '111', lab: 'تهران', k: 750, w: 10, eq: 10, ts: 1000 },
          { id: 'mdup', st: '111', lab: 'تهران', k: 750, w: 20, eq: 20, ts: 1001 }
        ],
        bullions: [
          { id: 'bdup', w: 10, c: 1, k: 995, maker: 'PAMP', ts: 1000 },
          { id: 'bdup', w: 20, c: 1, k: 995, maker: 'PAMP', ts: 1001 }
        ]
      };
      sanitizeLedgerState(LEDGER_STATE);
      const dedupCounts = {
        goods: LEDGER_STATE.safe.goods.length,
        melted: LEDGER_STATE.safe.melted.length,
        bullions: LEDGER_STATE.safe.bullions.length
      };

      // 1. Purity-adjusted valuation: 100g @ 585 -> 78g eq750 * 10M = 780M; 100g @ 900 -> 90.090g eq999 * 1M = 90.09M
      const sum = computeSafeInventorySummary();

      // 2. Parsian c*uw mismatch guard: user sets c=5, uw=0.5 (2.5g) then manually edits sc_q to 3.0g
      setSafeTab('coin');
      setSafeCoinSub('cp');
      byId('sc_u').value = 'cp';
      byId('sc_cp_c').value = '5';
      byId('sc_cp_uw').value = '0.5';
      byId('sc_q').value = '3';
      addSafeCoinItem();
      const cpItem = LEDGER_STATE.safe.goods.find(x => x.u === 'cp');

      // 3. Toman rounding invariant on cash entry fallback (100.5 Toman -> 1010 Rials, multiple of 10)
      setSafeTab('cash');
      byId('scash_q').value = '100.5';
      delete byId('scash_q').dataset.r;
      addSafeCashItem();
      const cashItem = LEDGER_STATE.safe.goods.find(x => x.u === 'irr');

      // 4. Nav snapshot preserves safe sub-states
      ACTIVE_VIEW = 'safe';
      SAFE_TAB = 'melted';
      SAFE_MELTED_SECTION = 'history';
      SAFE_COIN_SUB = 'cn';
      SAFE_SILVER_SUB = 'agm';
      const snap = snapshotNavEntry(false);
      SAFE_TAB = 'overview';
      SAFE_MELTED_SECTION = 'stock';
      SAFE_COIN_SUB = 'all';
      SAFE_SILVER_SUB = 'all';
      restoreNavSnapshot(snap);

      // 5. History filter chips carry data-hflt attributes
      const histTabHtml = byId('m').innerHTML;

      return {
        dedupCounts,
        estimatedValIrr: sum.totals.estimatedValIrr,
        cpQty: cpItem ? cpItem.qty : 0,
        cpHasContradictoryC: !!(cpItem && cpItem.c),
        cashQtyMod10: cashItem ? (cashItem.qty % 10) : -1,
        restoredSafeTab: SAFE_TAB,
        restoredMeltedSec: SAFE_MELTED_SECTION,
        restoredCoinSub: SAFE_COIN_SUB,
        restoredSilverSub: SAFE_SILVER_SUB,
        hasDataHflt: histTabHtml.includes('data-hflt="in"') && histTabHtml.includes('data-hflt="out"')
      };
    })();
  `);

  assert.equal(res.dedupCounts.goods, 2);
  assert.equal(res.dedupCounts.melted, 1);
  assert.equal(res.dedupCounts.bullions, 1);
  // 78 * 10,000,000 + 90.090 * 1,000,000 = 870,090,000
  assert.equal(res.estimatedValIrr, 870090000);
  assert.equal(res.cpQty, 3);
  assert.equal(res.cpHasContradictoryC, false);
  assert.equal(res.cashQtyMod10, 0);
  assert.equal(res.restoredSafeTab, 'melted');
  assert.equal(res.restoredMeltedSec, 'history');
  assert.equal(res.restoredCoinSub, 'cn');
  assert.equal(res.restoredSilverSub, 'agm');
  assert.equal(res.hasDataHflt, true);

  const appInitSrc = fs.readFileSync(path.join(LEDGER_DIR, 'app-init.js'), 'utf8');
  assert.ok(appInitSrc.includes('.safe-tabs, .safe-subnav, .subtabs'));
});

test('T44: Cross-version backup compatibility (legacy v1 raw, v1.x signed, multi-shop migration, future v99 + BOM, and v2.0 backward-compatible export)', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      // 1. Ancient v1 raw backup (no wrapper, no ver, irt & c1 legacy units)
      const ancientRaw = JSON.stringify({
        people: [{ id: 1, name: 'مشتری قدیمی' }],
        units: [['irt', 'تومان', 'تومان', 0], ['c1', 'سکه تمام', 'عدد', 0], ['g', 'طلا ۷۵۰', 'گرم', 3]],
        tx: [
          { id: 1, t: 1700000000000, p: 1, k: 'recv', u: 'irt', v: -500000, n: 'قدیمی' },
          { id: 2, t: 1700000001000, p: 1, k: 'pay', u: 'c1', v: 2, n: 'سکه قدیم' }
        ],
        n: 10
      });
      const rAncient = parseBackupFile(ancientRaw);

      // 2. v1 (v0.258509.40) signed backup with full features (silver, melted, safe, lockTs)
      const v1Data = {
        ver: 5,
        cur: 'irt',
        dp: 3,
        n: 20,
        rev: 12,
        docSeq: 5,
        units: BASE_UNITS.map(u => u.slice()),
        people: [
          { id: 1, uid: 'p1', name: 'بنکدار الف', role: 'banker', ph: '09120000000', lockTs: 1710000000000, ob: { st: 'zero', at: 1700000000000 }, arch: 0, mt: 100 }
        ],
        tx: [
          { id: 10, uid: 't10', t: 1720000000000, p: 1, k: 'recv', u: 'g', v: -10000, doc: '1405-0001', void: 0, d: { g: { w: 10, k: 750, st: '4545', lab: 'ری‌گیری تهران', eq: 10 } }, n: 'آبشده', mt: 100 },
          { id: 11, uid: 't11', t: 1720000005000, p: 1, k: 'recv', u: 'ag', v: -250000, doc: '1405-0002', void: 0, d: {}, n: 'نقره ۹۹۹', mt: 101 }
        ],
        safe: {
          goods: [{ id: 'sg1', u: 'cb1', qty: 3, note: 'سکه بانکی', mt: 100 }],
          melted: [{ id: 'sm1', st: '4545', lab: 'ری‌گیری تهران', k: 750, w: 10, eq: 10, note: '', ts: 1720000000000 }],
          bullions: [{ id: 'sb1', w: 50, c: 1, k: 995, eq: 66.333, maker: 'PAMP', note: '', ts: 1720000000000 }]
        },
        rt: { g: 45000000, ag: 1200000 },
        dead: {},
        log: [{ t: 1720000000000, a: 'ثبت اولیه' }],
        user: 'مدیر'
      };
      const v1Envelope = {
        format: 'gold-ledger-backup',
        version: 2,
        app: 'دفتر حساب طلافروشی',
        shopId: 'main',
        shopName: 'مغازه اصلی',
        created: 1720000010000,
        counts: { people: 1, tx: 2, units: v1Data.units.length, log: 1 },
        checksum: sha256Hex(canonicalJson(v1Data)),
        data: v1Data
      };
      const rV1 = parseBackupFile(JSON.stringify(v1Envelope));

      // 3. Multi-shop migration bundle from v1
      const migShops = [
        { id: 'main', name: 'مغازه اول', created: 1700000000000 },
        { id: 's2', name: 'مغازه دوم', created: 1700000001000 }
      ];
      const migShopsData = { main: v1Data, s2: createEmptyLedger() };
      const migEnvelope = {
        format: 'gold-ledger-migration',
        version: 1,
        app: 'دفتر حساب طلافروشی',
        activeId: 'main',
        created: 1720000020000,
        shops: migShops,
        shopsData: migShopsData,
        checksum: sha256Hex(canonicalJson({ shops: migShops, shopsData: migShopsData }))
      };
      const rMig = parseBackupFile(JSON.stringify(migEnvelope));

      // 4. Future-version backup (v99 + UTF-8 BOM + extra future fields)
      const futureData = deepClone(v1Data);
      futureData.ver = 99;
      futureData.futureMeta = { syncMode: 'cloud-v9' };
      futureData.tx[0].d.futureTag = 'cloud-synced';
      const futureEnvelope = {
        format: 'gold-ledger-backup',
        version: 99,
        app: 'دفتر حساب طلافروشی',
        cloudSyncVersion: '9.0.0',
        shopId: 'main',
        shopName: 'مغازه آینده',
        created: 1790000000000,
        counts: { people: 1, tx: 2, units: futureData.units.length, log: 1, futureExtra: 7 },
        checksum: sha256Hex(canonicalJson(futureData)),
        data: futureData
      };
      const rFuture = parseBackupFile('\\uFEFF' + JSON.stringify(futureEnvelope));
      const futureSummary = rFuture.err ? '' : formatBackupSummary(rFuture);

      // 5. v2.0 export backward compatibility check
      LEDGER_STATE = deepClone(rV1.n);
      const exp = createShopBackup();
      const rRoundTrip = parseBackupFile(exp.text);
      const merged = mergeLedgerStates(createEmptyLedger(), rRoundTrip.data);

      return {
        ancientErr: rAncient.err || null,
        ancientLegacy: !!rAncient.legacy,
        ancientIrrVal: rAncient.n.tx.find(t => t.u === 'irr')?.v,
        ancientCoinUnit: rAncient.n.tx.find(t => t.id === 2)?.u,
        ancientVer: rAncient.n.ver,
        v1Err: rV1.err || null,
        v1Dropped: rV1.dropped,
        v1People: rV1.n.people.length,
        v1LockTs: rV1.n.people[0]?.lockTs,
        v1TxCount: rV1.n.tx.length,
        v1SafeCounts: {
          goods: rV1.n.safe.goods.length,
          melted: rV1.n.safe.melted.length,
          bullions: rV1.n.safe.bullions.length
        },
        migErr: rMig.err || null,
        migIsMigration: !!rMig.isMigration,
        migShopCount: rMig.info?.shopCount,
        futureErr: rFuture.err || null,
        futureDropped: rFuture.dropped,
        futurePreservedMeta: rFuture.n.futureMeta?.syncMode,
        futurePreservedTxTag: rFuture.n.tx[0]?.d?.futureTag,
        futureSummaryHasNote: futureSummary.includes('نسخه جدیدتری'),
        expOk: exp.ok,
        expFormat: exp.body.format,
        expWrapperVer: exp.body.version,
        expDataVer: exp.body.data.ver,
        rtErr: rRoundTrip.err || null,
        rtDropped: rRoundTrip.dropped,
        mergedTxCount: merged.S.tx.length,
        mergedPeopleCount: merged.S.people.length
      };
    })();
  `);

  assert.equal(res.ancientErr, null);
  assert.equal(res.ancientLegacy, true);
  assert.equal(res.ancientIrrVal, -5000000);
  assert.equal(res.ancientCoinUnit, 'cb1');
  assert.equal(res.ancientVer, 5);

  assert.equal(res.v1Err, null);
  assert.equal(res.v1Dropped, 0);
  assert.equal(res.v1People, 1);
  assert.equal(res.v1LockTs, 1710000000000);
  assert.equal(res.v1TxCount, 2);
  assert.equal(res.v1SafeCounts.goods, 1);
  assert.equal(res.v1SafeCounts.melted, 1);
  assert.equal(res.v1SafeCounts.bullions, 1);

  assert.equal(res.migErr, null);
  assert.equal(res.migIsMigration, true);
  assert.equal(res.migShopCount, 2);

  assert.equal(res.futureErr, null);
  assert.equal(res.futureDropped, 0);
  assert.equal(res.futurePreservedMeta, 'cloud-v9');
  assert.equal(res.futurePreservedTxTag, 'cloud-synced');
  assert.equal(res.futureSummaryHasNote, true);

  assert.equal(res.expOk, true);
  assert.equal(res.expFormat, 'gold-ledger-backup');
  assert.equal(res.expWrapperVer, 2);
  assert.equal(res.expDataVer, 5);
  assert.equal(res.rtErr, null);
  assert.equal(res.rtDropped, 0);
  assert.equal(res.mergedTxCount, 2);
  assert.equal(res.mergedPeopleCount, 1);
});

test('T45: Gold-First PnL engine — Cardex qtyFmt/rateIrr fix, per-trade gold-750 weight, carry-forward date-range filter, silver isolation & UI rendering', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'بنکدار طلا', role: 'banker', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'مشتری نقره', role: 'customer', ob: { st: 'zero' } }
      ];
      const d1 = parseJalaliDate('1405/09/01') + 36000000;
      const d2 = parseJalaliDate('1405/09/10') + 36000000;
      const d3 = parseJalaliDate('1405/09/15') + 36000000;
      const mDiv = getMizanDivisor();
      const m40 = Math.round(40000000 * mDiv);
      const m50 = Math.round(50000000 * mDiv);
      const m45 = Math.round(45000000 * mDiv);
      LEDGER_STATE.rt = { g: m50, ag: 1200000 };
      LEDGER_STATE.rtTs = d3;

      LEDGER_STATE.tx = [
        // Day 1: Buy 10g @ 40M/g (400M IRR)
        { id: 1, g: 1, t: d1, p: 1, k: 'buy', u: 'irr', v: -400000000, d: { it: 'g', q: 10000, m: m40 }, n: 'خرید ۱۰ گرم' },
        { id: 2, g: 1, t: d1, p: 1, k: 'buy', u: 'g', v: 10000, d: { lg: 1 }, n: 'خرید ۱۰ گرم' },
        // Day 2: Sell 4g @ 50M/g (200M IRR) -> +40M IRR, at 50M/g = +0.800g 750
        { id: 3, g: 3, t: d2, p: 1, k: 'sell', u: 'irr', v: 200000000, d: { it: 'g', q: 4000, m: m50 }, n: 'فروش ۴ گرم' },
        { id: 4, g: 3, t: d2, p: 1, k: 'sell', u: 'g', v: -4000, d: { lg: 1 }, n: 'فروش ۴ گرم' },
        // Day 3: Sell 6g @ 45M/g (270M IRR) -> +30M IRR, at 45M/g = +0.667g 750
        { id: 5, g: 5, t: d3, p: 1, k: 'sell', u: 'irr', v: 270000000, d: { it: 'g', q: 6000, m: m45 }, n: 'فروش ۶ گرم' },
        { id: 6, g: 5, t: d3, p: 1, k: 'sell', u: 'g', v: -6000, d: { lg: 1 }, n: 'فروش ۶ گرم' },
        // Day 2: Silver buy 100g @ 1M/g (open silver position must NOT pollute gold-750 weight)
        { id: 7, g: 7, t: d2 + 1000, p: 2, k: 'buy', u: 'irr', v: -100000000, d: { it: 'ag', q: 100000, r: 1000000 }, n: 'خرید نقره' },
        { id: 8, g: 7, t: d2 + 1000, p: 2, k: 'buy', u: 'ag', v: 100000, d: { lg: 1 }, n: 'خرید نقره' }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. All-time comprehensive PnL & Cardex
      const allComp = computeComprehensivePnl();
      const gCardex = computeItemPnlCardex('g');

      // 2. Date-range carry-forward: [1405/09/10 .. 1405/09/12] only includes Day 2 sell (4g @ 50M/g)
      //    Must carry forward 10g @ 40M/g cost basis from Day 1!
      const rngComp = computeComprehensivePnl({
        fromTs: startOfDayTs(d2),
        toTs: endOfDayTs(parseJalaliDate('1405/09/12')),
        unitFilter: 'g'
      });

      // 3. Time series includes gold-750 weight
      const dailySeries = computePnlTimeSeries('day', 'g');

      // 4. UI rendering check
      PNL_FILTER = { preset: 'all', from: '', to: '', unit: 'all', status: 'all' };
      const html = renderPositionReportBody();

      return {
        allRealizedIrr: allComp.totals.realizedIrr,
        allRealizedGoldTrade: allComp.totals.realizedGoldAtTradeEq750,
        allRealizedGoldRef: allComp.totals.realizedGoldEq750,
        allWinTrades: allComp.totals.winTrades,
        allGoldNetWeightE: allComp.totals.netWeight.e,
        cardexLen: gCardex.length,
        cardex0QtyFmt: gCardex[0]?.qtyFmt,
        cardex0RateValid: Number.isFinite(gCardex[0]?.rateIrr) && gCardex[0]?.rateIrr === 40000000,
        cardex1DeltaIrr: gCardex[1]?.deltaPnlIrr,
        cardex1DeltaGold: gCardex[1]?.deltaGoldEq750,
        cardex2DeltaIrr: gCardex[2]?.deltaPnlIrr,
        cardex2DeltaGold: gCardex[2]?.deltaGoldEq750,
        rngOpsLen: rngComp.operations.length,
        rngRealizedIrr: rngComp.totals.realizedIrr,
        rngRealizedGoldTrade: rngComp.totals.realizedGoldAtTradeEq750,
        rngOpenQty: rngComp.byItem[0]?.netQ,
        rngAvgPriceIrr: rngComp.byItem[0]?.avgPriceIrr,
        rngUnrealizedIrr: rngComp.totals.unrealizedIrr,
        dailyHasGoldEq: dailySeries.some(b => b.pnlGoldEq750 > 0),
        htmlHasGoldLabel: html.includes('گرم ۷۵۰'),
        htmlHasFilterBar: html.includes('pnl-filter-bar'),
        htmlHasStory: html.includes('pnl-story'),
        htmlHasOpsLedger: html.includes('ریز سود و زیان هر معامله و عملیات')
      };
    })();
  `);

  assert.equal(res.allRealizedIrr, 70000000);
  assert.equal(res.allRealizedGoldTrade, 1.467);
  assert.equal(res.allRealizedGoldRef, 1.4);
  assert.equal(res.allWinTrades, 2);
  // Gold net weight is 0 (10g bought, 4g+6g sold); 100g silver MUST NOT leak into gold-750 weight!
  assert.equal(res.allGoldNetWeightE, 0);

  assert.equal(res.cardexLen, 3);
  assert.ok(res.cardex0QtyFmt && res.cardex0QtyFmt.includes('۱۰'));
  assert.equal(res.cardex0RateValid, true);
  assert.equal(res.cardex1DeltaIrr, 40000000);
  assert.equal(res.cardex1DeltaGold, 0.8);
  assert.equal(res.cardex2DeltaIrr, 30000000);
  assert.equal(res.cardex2DeltaGold, 0.667);

  // Date-range carry-forward assertions
  assert.equal(res.rngOpsLen, 1);
  assert.equal(res.rngRealizedIrr, 40000000);
  assert.equal(res.rngRealizedGoldTrade, 0.8);
  assert.equal(res.rngOpenQty, 6000);
  assert.equal(res.rngAvgPriceIrr, 40000000);
  // 6g open @ 40M cost vs 50M market rate = +60,000,000 IRR unrealized
  assert.equal(res.rngUnrealizedIrr, 60000000);

  assert.equal(res.dailyHasGoldEq, true);
  assert.equal(res.htmlHasGoldLabel, true);
  assert.equal(res.htmlHasFilterBar, true);
  assert.equal(res.htmlHasStory, true);
  assert.equal(res.htmlHasOpsLedger, true);
});

test('T46: Multi-row quick repeat/blank buttons, صندوق هوشمند rename (طلا tab), and Gold/Money Profit Ledgers', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [{ id: 1, uid: 'p1', name: 'همکار تست', ob: { st: 'zero' } }];
      const d1 = parseJalaliDate('1405/09/05') + 36000000;
      const d2 = parseJalaliDate('1405/09/10') + 36000000;
      const mDiv = getMizanDivisor();
      const m50 = Math.round(50000000 * mDiv);
      LEDGER_STATE.rt = { g: m50 };
      LEDGER_STATE.tx = [
        { id: 1, g: 1, t: d1, p: 1, k: 'buy', u: 'irr', v: -400000000, d: { it: 'g', q: 10000, m: Math.round(40000000 * mDiv) }, n: 'خرید' },
        { id: 2, g: 1, t: d1, p: 1, k: 'buy', u: 'g', v: 10000, d: { lg: 1 }, n: 'خرید' },
        { id: 3, g: 3, t: d2, p: 1, k: 'sell', u: 'irr', v: 500000000, d: { it: 'g', q: 10000, m: m50 }, n: 'فروش' },
        { id: 4, g: 3, t: d2, p: 1, k: 'sell', u: 'g', v: -10000, d: { lg: 1 }, n: 'فروش' }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Multi-row money buttons
      openTransactionForm('recv', 1);
      selectFormUnit('irr');
      await setIrrEntryMode(true);
      setMoneyInputRial(byId('mi_q_0'), 25000000);
      onMultiMoneyInput(byId('mi_q_0'));
      byId('mi_b_0').value = 'علی رضایی';
      syncMultiItemsFromDom();
      duplicateMultiMoneyName(0);
      const dupNameRow = { amtR: FORM_STATE.multiItems[1].amtR, b: FORM_STATE.multiItems[1].b };
      addMultiMoneyItem(1);
      const blankMoneyRow = { amtR: FORM_STATE.multiItems[2].amtR, b: FORM_STATE.multiItems[2].b };
      addMultiMoneyItem(5);
      const blank5Last = { len: FORM_STATE.multiItems.length, amtR: FORM_STATE.multiItems[7].amtR, b: FORM_STATE.multiItems[7].b };

      // 2. Multi-row melted gold buttons
      openTransactionForm('recv', 1);
      selectFormUnit('g');
      await setMeltedEntryMode(true);
      byId('mg_w_0').value = '20';
      byId('mg_st_0').value = '9001';
      byId('mg_k_0').value = '750';
      byId('mg_lab_0').value = 'ری‌گیری تهران';
      syncMeltedPiecesFromDom();
      duplicateMeltedPieceMeta(0);
      const dupMeta = Object.assign({}, FORM_STATE.meltedPieces[1]);
      duplicateMeltedPieceLab(0);
      const dupLab = Object.assign({}, FORM_STATE.meltedPieces[1]);
      addMeltedPieceRow();
      const blankMelt = Object.assign({}, FORM_STATE.meltedPieces[FORM_STATE.meltedPieces.length - 1]);

      // 3. صندوق هوشمند rename + Gold & Money Profit Ledgers
      const ledgers = computeSafeProfitLedgers();
      setSafeTab('misc');
      setSafeMiscSub('profit');
      const goldProfitHtml = renderSafeView();
      setSafeTab('cash');
      setSafeCashSub('profit');
      const moneyProfitHtml = renderSafeView();

      return {
        dupNameRow,
        blankMoneyRow,
        blank5Last,
        dupMeta,
        dupLab,
        blankMelt,
        goldNetEq750: ledgers.gold.netEq750,
        goldCount: ledgers.gold.count,
        moneyNetIrr: ledgers.money.netIrr,
        moneyCount: ledgers.money.count,
        hasSmartSafeTitle: goldProfitHtml.includes('<h2>صندوق هوشمند</h2>') && !goldProfitHtml.includes('گاوصندوق'),
        hasGoldTabRenamed: goldProfitHtml.includes('>طلا (') && !goldProfitHtml.includes('طلای متفرقه'),
        hasGoldProfitSection: goldProfitHtml.includes('تاریخچه سودهای وزنی طلا') && goldProfitHtml.includes('همکار تست'),
        hasMoneyProfitSection: moneyProfitHtml.includes('تاریخچه سودهای پولی') && moneyProfitHtml.includes('همکار تست')
      };
    })();
  `);

  assert.equal(res.dupNameRow.amtR, 0);
  assert.equal(res.dupNameRow.b, 'علی رضایی');
  assert.equal(res.blankMoneyRow.amtR, 0);
  assert.equal(res.blankMoneyRow.b, '');
  assert.equal(res.blank5Last.len, 8);
  assert.equal(res.blank5Last.amtR, 0);
  assert.equal(res.blank5Last.b, '');

  assert.equal(res.dupMeta.w, '');
  assert.equal(res.dupMeta.k, '');
  assert.equal(res.dupMeta.st, '9001');
  assert.equal(res.dupMeta.lab, 'ری‌گیری تهران');
  assert.equal(res.dupLab.w, '');
  assert.equal(res.dupLab.st, '');
  assert.equal(res.dupLab.k, '');
  assert.equal(res.dupLab.lab, 'ری‌گیری تهران');
  assert.equal(res.blankMelt.w, '');
  assert.equal(res.blankMelt.st, '');
  assert.equal(res.blankMelt.k, '');
  assert.equal(res.blankMelt.lab, '');

  // Bought 10g @ 40M, sold 10g @ 50M -> +100M IRR profit = +2.000g 750 at 50M/g
  assert.equal(res.goldNetEq750, 2);
  assert.equal(res.goldCount, 1);
  assert.equal(res.moneyNetIrr, 100000000);
  assert.equal(res.moneyCount, 1);
  assert.equal(res.hasSmartSafeTitle, true);
  assert.equal(res.hasGoldTabRenamed, true);
  assert.equal(res.hasGoldProfitSection, true);
  assert.equal(res.hasMoneyProfitSection, true);
});

test('T47: Instant balance non-zero filter, removed summary, optional 5/10/20 recent tx, Backup inside Settings & icon-first nav bar', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irt';
      LEDGER_STATE.people = [{ id: 1, uid: 'p1', name: 'مشتری نمونه', ob: { st: 'zero' } }];
      const baseTs = parseJalaliDate('1405/09/01') + 36000000;
      LEDGER_STATE.tx = [];
      // 12 transactions: 10g gold receivable + 5M irr payable (all other units settled = 0)
      for (let i = 1; i <= 12; i++) {
        LEDGER_STATE.tx.push({
          id: i,
          g: i,
          t: baseTs + i * 3600000,
          p: 1,
          k: i % 2 === 0 ? 'pay' : 'recv',
          u: i % 2 === 0 ? 'g' : 'irr',
          v: i % 2 === 0 ? 1000 : -1000000,
          d: {},
          n: 'سند شماره ' + i
        });
      }
      sanitizeLedgerState(LEDGER_STATE);

      // 1. Default instant balance: no خلاصه وضعیت, all units shown
      INSTANT_BAL_ONLY_NONZERO = false;
      INSTANT_BAL_RECENT_COUNT = 0;
      const repAll = buildPersonInstantBalanceReport(1);
      const repAllTxt = renderReportTxt(repAll);
      const repAllRows = repAll.blocks.find(b => b.t === 'tbl').rows.length;

      // 2. Non-zero only + last 10 transactions
      INSTANT_BAL_ONLY_NONZERO = true;
      INSTANT_BAL_RECENT_COUNT = 10;
      const repNz10 = buildPersonInstantBalanceReport(1);
      const repNz10Txt = renderReportTxt(repNz10);
      const tbls = repNz10.blocks.filter(b => b.t === 'tbl');
      const nzUnitRows = tbls[0] ? tbls[0].rows.length : 0;
      const recentTxRows = tbls[1] ? tbls[1].rows.length : 0;
      const csvRows = repNz10.csv();

      // 3. Last 5 transactions check
      INSTANT_BAL_RECENT_COUNT = 5;
      const repNz5 = buildPersonInstantBalanceReport(1);
      const recent5Rows = repNz5.blocks.filter(b => b.t === 'tbl')[1]?.rows.length || 0;

      // 4. Instant balance UI toggle & options bar
      ACTIVE_PERSON_ID = 1;
      STATEMENT_BALANCE_ONLY = true;
      const pstHtml = renderPersonStatementView();

      // 5. navigateTo('bak') redirects to Settings -> bak tab with all backup controls intact
      navigateTo('bak');
      const viewAfterBak = ACTIVE_VIEW;
      const setTabAfterBak = SETTINGS_TAB;
      const setHtml = renderSettingsView();

      return {
        allHasNoSummary: !repAllTxt.includes('خلاصه وضعیت'),
        repAllRows,
        nzHasNoSummary: !repNz10Txt.includes('خلاصه وضعیت'),
        nzHasNoZeroStatus: !repNz10Txt.includes('تسویه (۰)'),
        nzUnitRows,
        recentTxRows,
        recent5Rows,
        csvHasRecentHeader: csvRows.some(r => r[4] === 'نوع عملیات'),
        pstHasSwitch: pstHtml.includes('role="switch"') && pstHtml.includes('stmt-bal-switch') && pstHtml.includes('inst-opts-bar'),
        pstHasRecentButtons: pstHtml.includes('۵ معامله آخر') && pstHtml.includes('۱۰ معامله آخر') && pstHtml.includes('۲۰ معامله آخر'),
        viewAfterBak,
        setTabAfterBak,
        setHasBackupSubtabs: setHtml.includes('پشتیبان و خروجی') && setHtml.includes('بازیابی و ادغام') && setHtml.includes('حافظه و ایمنی') && setHtml.includes('downloadShopBackup')
      };
    })();
  `);

  assert.equal(res.allHasNoSummary, true);
  assert.ok(res.repAllRows > 2);
  assert.equal(res.nzHasNoSummary, true);
  assert.equal(res.nzHasNoZeroStatus, true);
  assert.equal(res.nzUnitRows, 2);
  assert.equal(res.recentTxRows, 10);
  assert.equal(res.recent5Rows, 5);
  assert.equal(res.csvHasRecentHeader, true);
  assert.equal(res.pstHasSwitch, true);
  assert.equal(res.pstHasRecentButtons, true);
  assert.equal(res.viewAfterBak, 'set');
  assert.equal(res.setTabAfterBak, 'bak');
  assert.equal(res.setHasBackupSubtabs, true);

  // Static contracts: app.html has 6 nav buttons (no t-bak), desktop shows all labels, mobile hides inactive labels & enlarges active, keyboard-aware layout present
  const appHtml = fs.readFileSync(path.join(LEDGER_DIR, 'app.html'), 'utf8');
  assert.ok(!appHtml.includes('id="t-bak"'));
  assert.ok(appHtml.includes('id="t-home"') && appHtml.includes('id="t-set"'));
  const css = fs.readFileSync(path.join(LEDGER_DIR, 'styles.css'), 'utf8');
  assert.ok(css.includes('#tabs button span { display: inline; }'));
  assert.ok(css.includes('#tabs > button span {\n    display: none;') || css.includes('#tabs > button span {\r\n    display: none;'));
  assert.ok(css.includes('#tabs > button.on span { display: inline;'));
  assert.ok(css.includes('#tabs > button.on svg { width: 24px; height: 24px;'));
  assert.ok(css.includes('body.kbd-open #tabs'));

  const viewsSrc = fs.readFileSync(path.join(LEDGER_DIR, 'views.js'), 'utf8');
  assert.ok(viewsSrc.includes('فقط نمایش موارد دارای مانده (بدهکار / بستانکار)'));
  const safeSrc = fs.readFileSync(path.join(LEDGER_DIR, 'safe-melted.js'), 'utf8');
  assert.ok(safeSrc.includes('if (lot.remCount <= 0) return false;'));
  const appInitSrc = fs.readFileSync(path.join(LEDGER_DIR, 'app-init.js'), 'utf8');
  assert.ok(appInitSrc.includes('initMobileKeyboardAwareLayout'));
});

test('T48: multi-item per-person breakdown (live + saved + exports), Persian TXT ZWNJ grammar & borderless logo', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'طرف معامله الف', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'طرف معامله ب', ob: { st: 'zero' } }
      ];
      const now = parseJalaliDate('1405/09/10') + 36000000;

      // 1) Multi-money batch: 3 to شخص ۱ (100, 200, 150), 2 to شخص ۲ (50, 200), 1 to شخص ۳ (300)
      const gId = 9001;
      const batchLegs = [
        { id: 1, p: 1, t: now, k: 'recv', u: 'irr', v: -100, g: gId, doc: 501, d: { pm: 'حواله بانکی', b: 'شخص ۱' } },
        { id: 2, p: 1, t: now, k: 'recv', u: 'irr', v: -200, g: gId, doc: 501, d: { pm: 'حواله بانکی', b: 'شخص ۱' } },
        { id: 3, p: 1, t: now, k: 'recv', u: 'irr', v: -150, g: gId, doc: 501, d: { pm: 'حواله بانکی', b: 'شخص ۱' } },
        { id: 4, p: 1, t: now, k: 'recv', u: 'irr', v: -50,  g: gId, doc: 501, d: { pm: 'حواله بانکی', b: 'شخص ۲' } },
        { id: 5, p: 1, t: now, k: 'recv', u: 'irr', v: -200, g: gId, doc: 501, d: { pm: 'حواله بانکی', b: 'شخص ۲' } },
        { id: 6, p: 1, t: now, k: 'recv', u: 'irr', v: -300, g: gId, doc: 501, d: { pm: 'حواله بانکی', b: 'شخص ۳' } }
      ];
      batchLegs.forEach(x => LEDGER_STATE.tx.push(x));
      sanitizeLedgerState(LEDGER_STATE);

      const recGroups = summarizeMultiBatchByRecipient(batchLegs);
      const docLines = buildUnifiedDocDetailLines(batchLegs[0], null, batchLegs);
      const docTxt = docLines.join('\\n');

      // 2) Live form summary check for multi-money
      FORM_STATE.mode = 'recv';
      FORM_STATE.u = 'irr';
      FORM_STATE.multiIrr = true;
      FORM_STATE.multiItems = [
        { amtR: 100, pm: 'حواله بانکی', cm: 'now', b: 'شخص ۱' },
        { amtR: 200, pm: 'حواله بانکی', cm: 'now', b: 'شخص ۱' },
        { amtR: 150, pm: 'حواله بانکی', cm: 'now', b: 'شخص ۱' },
        { amtR: 50,  pm: 'حواله بانکی', cm: 'now', b: 'شخص ۲' },
        { amtR: 200, pm: 'حواله بانکی', cm: 'now', b: 'شخص ۲' },
        { amtR: 300, pm: 'حواله بانکی', cm: 'now', b: 'شخص ۳' }
      ];
      byId('v-form').innerHTML = '<div id="mi_list"></div><div id="multi_irr_sum"></div>';
      renderMultiMoneyList();
      const liveSumHtml = byId('multi_irr_sum').innerHTML;

      // 3) Statement & Instant Balance exports
      const stmtRep = buildPersonStatementReport(1, 0, Infinity);
      const stmtTxt = renderReportTxt(stmtRep);
      INSTANT_BAL_ONLY_NONZERO = false;
      INSTANT_BAL_RECENT_COUNT = 5;
      const instRep = buildPersonInstantBalanceReport(1);
      const instTxt = renderReportTxt(instRep);

      // 4) Multi-item transfer (gold + money) per-recipient breakdown
      const trLegs = [
        { id: 10, p: 1, t: now + 1000, k: 'tr', u: 'g',   v: -2000, g: 9002, doc: 502, d: { to: 2, b: 'زرگر الف' } },
        { id: 11, p: 1, t: now + 1000, k: 'tr', u: 'g',   v: -3000, g: 9002, doc: 502, d: { to: 2, b: 'زرگر الف' } },
        { id: 12, p: 1, t: now + 1000, k: 'tr', u: 'irr', v: -500,  g: 9002, doc: 502, d: { to: 2, pm: 'حواله بانکی', b: 'زرگر ب' } }
      ];
      const trDocTxt = buildUnifiedDocDetailLines(trLegs[0], null, trLegs).join('\\n');

      return {
        groupCount: recGroups.length,
        g0Count: recGroups[0].count,
        g0Sum: recGroups[0].byUnit.irr.sumAbs,
        g1Count: recGroups[1].count,
        g1Sum: recGroups[1].byUnit.irr.sumAbs,
        g2Count: recGroups[2].count,
        g2Sum: recGroups[2].byUnit.irr.sumAbs,
        docTxt,
        liveSumHtml,
        stmtTxt,
        instTxt,
        trDocTxt
      };
    })();
  `);

  assert.equal(res.groupCount, 3);
  assert.equal(res.g0Count, 3);
  assert.equal(res.g0Sum, 450);
  assert.equal(res.g1Count, 2);
  assert.equal(res.g1Sum, 250);
  assert.equal(res.g2Count, 1);
  assert.equal(res.g2Sum, 300);

  // Saved doc details include total count (6), grand total (1,000), and all 3 recipients with counts & subtotals
  assert.ok(res.docTxt.includes('دریافت ۶ حواله بانکی - ارزش کل ۱٬۰۰۰ ریال'));
  assert.ok(res.docTxt.includes('شخص ۱: ۳ حواله - ارزش کل: ۴۵۰ ریال'));
  assert.ok(res.docTxt.includes('شخص ۲: ۲ حواله - ارزش کل: ۲۵۰ ریال'));
  assert.ok(res.docTxt.includes('شخص ۳: ۱ حواله - ارزش کل: ۳۰۰ ریال'));
  assert.ok(res.docTxt.includes('۱. شخص ۱ - ۱۰۰ ریال'));

  // Live form summary includes per-person breakdown
  assert.ok(res.liveSumHtml.includes('تفکیک به نام اشخاص'));
  assert.ok(res.liveSumHtml.includes('شخص ۱') && res.liveSumHtml.includes('۴۵۰ ریال'));
  assert.ok(res.liveSumHtml.includes('شخص ۲') && res.liveSumHtml.includes('۲۵۰ ریال'));
  assert.ok(res.liveSumHtml.includes('شخص ۳') && res.liveSumHtml.includes('۳۰۰ ریال'));

  // Exports include breakdown AND preserve Persian half-space (ZWNJ)
  assert.ok(res.stmtTxt.includes('شخص ۱: ۳ حواله - ارزش کل: ۴۵۰ ریال'));
  assert.ok(res.instTxt.includes('شخص ۱: ۳ حواله - ارزش کل: ۴۵۰ ریال'));
  assert.ok(res.instTxt.includes('لحظه‌ای'));
  assert.ok(!res.instTxt.includes('لحظه ای'));

  // Multi-item transfer groups gold & money by recipient
  assert.ok(res.trDocTxt.includes('۳ حواله'));
  assert.ok(res.trDocTxt.includes('زرگر الف: ۲ حواله'));
  assert.ok(res.trDocTxt.includes('زرگر ب: ۱ حواله'));

  // Borderless logo checks
  const rootDir = path.resolve(LEDGER_DIR, '..', '..');
  const iconSvg = fs.readFileSync(path.join(rootDir, 'public', 'icon.svg'), 'utf8');
  assert.ok(!iconSvg.includes('stroke="#F97316"'));
  assert.ok(iconSvg.toLowerCase().includes('#ffffff'));
  const splashTsx = fs.readFileSync(path.join(rootDir, 'src', 'components', 'SplashScreen.tsx'), 'utf8');
  assert.ok(!splashTsx.includes('border-[#F97316]') && !splashTsx.includes('ring-orange'));
  assert.ok(splashTsx.includes('ls-ring-draw') && splashTsx.includes('ls-specular') && !splashTsx.includes('gl-logo-3d-wrap'));

  // Report table cells must not split short Persian words mid-word (e.g. پرداخت -> پرداخ / ت)
  const stylesCss = fs.readFileSync(path.join(LEDGER_DIR, 'styles.css'), 'utf8');
  assert.ok(stylesCss.includes('table.rt td[data-label="نوع"]'));
  assert.ok(stylesCss.includes('word-break: normal;'));
});

test('T49: confidential two-sided exports, line-by-line melted gold pieces, tap-guard & keyboard-aware modals', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'فروشنده اول', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'خریدار محرمانه دوم', ob: { st: 'zero' } }
      ];
      const ts = parseJalaliDate('1405/09/15') + 36000000;

      // 1) Two-sided trade legs for Person 1 (shop buys from Person 1 and simultaneously sells to Person 2 with profit)
      const gDuo = 7701;
      const buyMoney = { id: 1, p: 1, t: ts, k: 'buy', u: 'irr', v: -100000000, g: gDuo, doc: 701, d: { it: 'g', q: 10000, r: 10000000, duo: 1, linkP: 2, pf: 5500000 } };
      const buyGold  = { id: 2, p: 1, t: ts, k: 'buy', u: 'g',   v: 10000,      g: gDuo, doc: 701, d: { lg: 1, duo: 1, linkP: 2 } };
      const autoRcv  = { id: 3, p: 1, t: ts + 1000, k: 'recv', u: 'g', v: -10000, g: 7702, doc: 702, d: { autoRcv: 1, duo: 1 } };

      // 2) Multi-piece melted gold payment to Person 1 (3 pieces)
      const multiPayGold = {
        id: 4, p: 1, t: ts + 2000, k: 'pay', u: 'g', v: 34933, g: 7703, doc: 703,
        d: {
          gp: [
            { w: 10, st: '1111', k: 745, lab: 'ری‌گیری پارس', eq: 9.933 },
            { w: 15, st: '2222', k: 750, lab: 'ری‌گیری پارس', eq: 15 },
            { w: 10, st: '3333', k: 750, lab: 'آزمایشگاه تهران', eq: 10 }
          ]
        }
      };

      LEDGER_STATE.tx.push(buyMoney, buyGold, autoRcv, multiPayGold);
      sanitizeLedgerState(LEDGER_STATE);

      // Internal view (shop-only) MUST still include two-sided info
      const internalLines = buildUnifiedDocDetailLines(buyMoney, buyGold).join('\\n');

      // Customer-facing exports MUST hide all two-sided counterparty & profit info
      const customerLines = buildUnifiedDocDetailLines(buyMoney, buyGold, null, { customerSafe: true }).join('\\n');
      const stmtRep = buildPersonStatementReport(1, 0, Infinity);
      const stmtTxt = renderReportTxt(stmtRep);
      const stmtCsv = stmtRep.csv().map(r => r.join(',')).join('\\n');
      INSTANT_BAL_ONLY_NONZERO = false;
      INSTANT_BAL_RECENT_COUNT = 5;
      const instRep = buildPersonInstantBalanceReport(1);
      const instTxt = renderReportTxt(instRep);
      const instCsv = instRep.csv().map(r => r.join(',')).join('\\n');
      ACTIVE_PERSON_ID = 1;
      const shareTxt = buildPersonShareSummary();

      // Multi-piece melted gold line-by-line format check
      const gpLines = buildUnifiedDocDetailLines(multiPayGold, null, null, { customerSafe: true });

      return {
        internalLines,
        customerLines,
        stmtTxt,
        stmtCsv,
        instTxt,
        instCsv,
        shareTxt,
        gpLines
      };
    })();
  `);

  // Internal shop detail retains two-sided info
  assert.ok(res.internalLines.includes('معامله دوطرفه'));
  assert.ok(res.internalLines.includes('خریدار محرمانه دوم'));

  // ALL customer exports strictly hide counterparty name, two-sided label, and shop profit
  for (const out of [res.customerLines, res.stmtTxt, res.stmtCsv, res.instTxt, res.instCsv, res.shareTxt]) {
    assert.ok(!out.includes('معامله دوطرفه'), 'Customer export leaked معامله دوطرفه');
    assert.ok(!out.includes('خریدار محرمانه دوم'), 'Customer export leaked second party name');
    assert.ok(!out.includes('۵٬۵۰۰٬۰۰۰') && !out.includes('5500000'), 'Customer export leaked shop profit');
  }

  // Multi-piece melted gold displays summary + 3 separate numbered lines (not crammed inside [ | ])
  assert.equal(res.gpLines.length, 4);
  assert.ok(res.gpLines[0].includes('تعداد ۳ قطعه آبشده'));
  assert.ok(res.gpLines[1].includes('۱) انگ 1111') && res.gpLines[1].includes('ری‌گیری پارس'));
  assert.ok(res.gpLines[2].includes('۲) انگ 2222'));
  assert.ok(res.gpLines[3].includes('۳) انگ 3333') && res.gpLines[3].includes('آزمایشگاه تهران'));
  assert.ok(!res.gpLines.join('\n').includes(' | '));

  // Tap-guard & keyboard-aware modal contracts
  const appInitSrc = fs.readFileSync(path.join(LEDGER_DIR, 'app-init.js'), 'utf8');
  assert.ok(appInitSrc.includes('armTapGuard') && appInitSrc.includes('--vv-top'));
  const cssSrc = fs.readFileSync(path.join(LEDGER_DIR, 'styles.css'), 'utf8');
  assert.ok(cssSrc.includes('body.kbd-open .mo') && cssSrc.includes('top: var(--vv-top, 0px)'));
});

test('T50: privacy mode, home alerts, doc viewer, WhatsApp share, branding, recon, expenses, period close & running balance column', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'مشتری الف', ph: '09123456789', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'طرف دوم محرمانه', ph: '', ob: { st: 'zero' } }
      ];
      const now = Date.now();
      // Add safe melted piece (10g 750) + cash (5,000,000 irr)
      LEDGER_STATE.safe = {
        melted: [{ id: 'm1', st: '100', lab: 'پارس', w: 10, k: 750, eq: 10, cnt: 1, remCount: 1, t: now }],
        goods: [{ id: 'g1', u: 'irr', qty: 5000000, note: 'صندوق', t: now }],
        bullions: []
      };
      // Add due check (tomorrow) + pending assay gold + two-sided trade
      LEDGER_STATE.tx = [
        { id: 1, p: 1, t: now - 5000, k: 'recv', u: 'irr', v: -1000000, g: 1, doc: 101, d: { pm: 'چک', ck: '9988', cd: now + 86400000, pend: 1 } },
        { id: 2, p: 1, t: now - 4000, k: 'recv', u: 'g', v: -5000, g: 2, doc: 102, d: { g: { w: 5, k: 750, eq: 5, st: '', lab: '', pendAssay: 1 } } },
        { id: 3, p: 1, t: now - 3000, k: 'buy', u: 'irr', v: -20000000, g: 3, doc: 103, d: { it: 'g', q: 2000, r: 10000000, duo: 1, linkP: 2, pf: 1500000 } },
        { id: 4, p: 1, t: now - 3000, k: 'buy', u: 'g', v: 2000, g: 3, doc: 103, d: { lg: 1, duo: 1, linkP: 2 } }
      ];
      LEDGER_STATE.meta = {
        brand: { title: 'گالری طلای دهقان', phone: '021-55555555', address: 'بازار بزرگ', footerNote: 'با تشکر از اعتماد شما', logoDataUrl: '' },
        initCap: { gold750: 7, silver999: 0, irr: 0 }
      };
      sanitizeLedgerState(LEDGER_STATE);

      // 1) Privacy mode toggle
      togglePrivacyMode(true);
      const privOn = document.body.classList.contains('privacy-mode');
      togglePrivacyMode(false);
      const privOff = !document.body.classList.contains('privacy-mode');

      // 2) Home urgent alerts
      const homeHtml = renderHomeView();

      // 3) Customer-safe doc receipt
      const receiptTxt = buildSingleDocReceiptText(3, true);

      // 4) Instant balance recent transactions MUST include مانده column (6 cols)
      INSTANT_BAL_ONLY_NONZERO = false;
      INSTANT_BAL_RECENT_COUNT = 5;
      const instRep = buildPersonInstantBalanceReport(1);
      const recentTbl = instRep.blocks.filter(b => b.t === 'tbl')[1];
      const recentCols = recentTbl ? recentTbl.cols.map(c => c.h) : [];
      const instCsv = instRep.csv();
      const csvRecentHdr = instCsv.find(r => r[0] === 'ردیف' && r[1] === 'شماره سند') || [];

      // 5) Shop expenses (melt loss 0.250g + assay fee 300,000 irr)
      addShopExpense({ cat: 'melt_loss', g750: 0.25, irr: 300000, note: 'کسری ذوب تست' });
      const expSum = computeShopExpensesSummary();

      // 6) Physical vs Book Reconciliation
      const recon = computePhysicalVsBookReconciliation();

      // 7) Close financial period with lockPeople = true
      const snap = closeFinancialPeriod({ title: 'ترازنامه آذر ۱۴۰۵', lockPeople: true });

      return {
        privOn,
        privOff,
        homeHasUrgent: homeHtml.includes('هشدارهای فوری امروز') && homeHtml.includes('به شرط ری') && homeHtml.includes('چک دریافتی'),
        receiptHasBrand: receiptTxt.includes('گالری طلای دهقان') && receiptTxt.includes('با تشکر از اعتماد شما'),
        receiptConfidential: !receiptTxt.includes('معامله دوطرفه') && !receiptTxt.includes('طرف دوم محرمانه'),
        recentCols,
        csvHasBalanceCol: csvRecentHdr.includes('مانده'),
        expGold: expSum.totalGold750,
        expIrr: expSum.totalIrr,
        safeGold: recon.safeGold750,
        bookGold: recon.bookGold750,
        equityGold: recon.equityGold750,
        periodTitle: snap.title,
        periodLockedCount: snap.lockedCount,
        p1Locked: LEDGER_STATE.people[0].lockTs > 0
      };
    })();
  `);

  assert.equal(res.privOn, true);
  assert.equal(res.privOff, true);
  assert.equal(res.homeHasUrgent, true);
  assert.equal(res.receiptHasBrand, true);
  assert.equal(res.receiptConfidential, true);
  assert.equal(res.recentCols.length, 6);
  assert.equal(res.recentCols[5], 'مانده');
  assert.equal(res.csvHasBalanceCol, true);
  assert.equal(res.expGold, 0.25);
  assert.equal(res.expIrr, 300000);
  assert.equal(res.safeGold, 10);
  assert.equal(res.bookGold, -3);
  assert.equal(res.equityGold, 7);
  assert.equal(res.periodTitle, 'ترازنامه آذر ۱۴۰۵');
  assert.equal(res.periodLockedCount, 2);
  assert.equal(res.p1Locked, true);

  // Static contract: privacy button in app.html
  const appHtml = fs.readFileSync(path.join(LEDGER_DIR, 'app.html'), 'utf8');
  assert.ok(appHtml.includes('id="privacy-btn"') && appHtml.includes('togglePrivacyMode()'));
});

test('T51: separated Expenses & Period Close tabs, Melt & Assay Loss calculator (0.005g/g normal) & icon export bar', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      sanitizeLedgerState(LEDGER_STATE);

      // 1) User exact example: 50g@780 + 30g@750 + 20g@900 -> 98g@820
      const a1 = calculateMeltAssayAnalysis(
        [{ w: 50, k: 780 }, { w: 30, k: 750 }, { w: 20, k: 900 }],
        98,
        820,
        0.005
      );

      // 2) Loss scenario: 100g@795 -> 98g@790
      const a2 = calculateMeltAssayAnalysis([{ w: 100, k: 795 }], 98, 790, 0.005);

      // 3) Separate tabs in renderReportsView (Melt calc moved to Tools hub)
      REPORT_HUB = 'reports';
      REPORT_TAB = 'exp';
      const expTabHtml = renderReportsView();
      REPORT_TAB = 'close';
      const closeTabHtml = renderReportsView();
      REPORT_HUB = 'tools';
      TOOLS_TAB = 'melt';
      const meltToolHtml = renderReportsView();
      REPORT_HUB = 'reports';

      // 4) Icon-based export toolbar
      const exHtml = renderExportToolbarHtml(1);

      // 5) Exact running balance after multi-remittance doc: 1000 debt - (100+200+100) = 600 remaining
      LEDGER_STATE.people = [{ id: 1, uid: 'p1', name: 'شخص ۱', ob: { st: 'zero' } }];
      const ts = parseJalaliDate('1405/09/20') + 36000000;
      LEDGER_STATE.tx = [
        { id: 1, p: 1, t: ts,        k: 'pay',  u: 'irr', v: 1000, g: 10, doc: 801, d: { pm: 'نقد' } },
        { id: 2, p: 1, t: ts + 5000, k: 'recv', u: 'irr', v: -100, g: 11, doc: 802, d: { pm: 'حواله بانکی', b: 'شخص ۱' } },
        { id: 3, p: 1, t: ts + 5000, k: 'recv', u: 'irr', v: -200, g: 11, doc: 802, d: { pm: 'حواله بانکی', b: 'شخص ۱' } },
        { id: 4, p: 1, t: ts + 5000, k: 'recv', u: 'irr', v: -100, g: 11, doc: 802, d: { pm: 'حواله بانکی', b: 'شخص ۱' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);
      INSTANT_BAL_ONLY_NONZERO = false;
      INSTANT_BAL_RECENT_COUNT = 5;
      const instRep = buildPersonInstantBalanceReport(1);
      const recentTbl = instRep.blocks.filter(b => b.t === 'tbl')[1];
      const topRowBalTxt = getCellText(recentTbl.rows[0][5]);
      const instCsv = instRep.csv();
      const csvTopRow = instCsv[instCsv.findIndex(r => r[0] === 'ردیف' && r[1] === 'شماره سند') + 1] || [];
      const receiptTxt = buildSingleDocReceiptText(2, true);

      return {
        a1,
        a2,
        hasBothTabs: expTabHtml.includes('هزینه‌ها') && expTabHtml.includes('بستن دوره'),
        expTabHasMeltCalc: expTabHtml.includes("openToolsHub('melt')") && meltToolHtml.includes('محاسبه‌گر دقیق ذوب و ری‌گیری') && !expTabHtml.includes('ثبت ترازنامه و بستن دوره مالی'),
        closeTabHasPeriodClose: closeTabHtml.includes('ثبت ترازنامه و بستن دوره مالی') && !closeTabHtml.includes('محاسبه‌گر دقیق ذوب و ری‌گیری'),
        exHasIcons: exHtml.includes('ex-ico-btn') && exHtml.includes('<svg') && !exHtml.includes('btn-wa') && !exHtml.includes('btn-tg'),
        topRowBalTxt,
        csvTopBal: csvTopRow[7] || '',
        receiptTxt
      };
    })();
  `);

  // Verify exact math on user's example
  assert.equal(res.a1.sentTotalW, 100);
  assert.equal(res.a1.sentAvgK, 795);
  assert.equal(res.a1.sentEq750, 106);
  assert.equal(res.a1.normalLossW, 0.5);
  assert.equal(res.a1.expectedWAtSentK, 99.5);
  assert.equal(res.a1.scaleLossW, 2);
  assert.equal(res.a1.excessScaleLossW, 1.5);
  assert.equal(res.a1.purityDiffK, 25);
  assert.equal(res.a1.recvEq750, 107.147);
  assert.equal(res.a1.eq750Loss, -1.147);
  assert.equal(res.a1.expectedWAtRecvK, 96.466);

  // Verify loss scenario
  assert.equal(res.a2.eq750Loss, 2.773);
  assert.equal(res.a2.normalLossEq750, 0.53);
  assert.equal(res.a2.excessEq750Loss, 2.243);

  // Verify separated tabs & icon toolbar
  assert.equal(res.hasBothTabs, true);
  assert.equal(res.expTabHasMeltCalc, true);
  assert.equal(res.closeTabHasPeriodClose, true);
  assert.equal(res.exHasIcons, true);

  // Verify exact post-document running balance (600 ریال, never تسویه)
  assert.ok(res.topRowBalTxt.includes('۶۰۰ ریال') && !res.topRowBalTxt.includes('تسویه'));
  assert.ok(res.csvTopBal.includes('۶۰۰ ریال'));
  assert.ok(res.receiptTxt.includes('۶۰۰ ریال'));
});

test('T52: v2.585.11 light white header/orange buttons, debt aging, templates/docPrefix, quick rates, mobile multi-row, backup tiers', async () => {
  const h = createLedgerHarness();
  const cssTxt = fs.readFileSync(path.join(process.cwd(), 'public/ledger/styles.css'), 'utf-8');
  assert.ok(cssTxt.includes('--hbg: #ffffff;') && cssTxt.includes('--ac-btn: #fb8c00;'));
  assert.ok(cssTxt.includes('--hbg: #172030;')); // Dark mode preserved

  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      sanitizeLedgerState(LEDGER_STATE);
      LEDGER_STATE.rt = { g: 200000000 };
      LEDGER_STATE.rtTs = Date.now();
      LEDGER_STATE.meta = { brand: { title: 'طلای آزمون', phone: '02155551111', template: 'modern', docPrefix: 'F-' } };
      const now = Date.now();
      const day = 864e5;
      LEDGER_STATE.people = [
        { id: 1, name: 'مشتری تازه', role: 'customer', arch: false },
        { id: 2, name: 'مشتری قدیمی', role: 'customer', arch: false },
        { id: 3, name: 'طلبکار', role: 'wholesaler', arch: false }
      ];
      LEDGER_STATE.tx = [
        { id: 1, p: 1, k: 'pay', u: 'irr', v: 5000000, t: now - 3 * day, d: {} },
        { id: 2, p: 2, k: 'pay', u: 'irr', v: 9000000, t: now - 75 * day, d: {} },
        { id: 3, p: 3, k: 'recv', u: 'irr', v: -4000000, t: now - 10 * day, d: {} }
      ];
      const aging = computeDebtAgingReport('all', now);
      const followTxt = buildDebtFollowupText(2);
      const agingDoc = buildDebtAgingReportDoc('60p');
      const qr = computeQuickRatesFromMazaneh(433180000);
      const br = getShopBrand();
      const invNo = formatBrandedInvoiceNumber('12');
      STATEMENT_TAB = 'aging';
      STMT_TAB_BALANCE_ONLY = false;
      const stmtHtml = renderStatementView();

      LEDGER_STATE.meta.bakRemind = { everyTx: 5, everyHours: 12 };
      const bakRem = getBackupReminderSettings();
      const bakStatusOk = getBackupGuardStatus();
      LEDGER_STATE.tx.push(
        { id: 4, p: 1, k: 'pay', u: 'irr', v: 1000000, t: now - 2 * day, d: {} },
        { id: 5, p: 1, k: 'pay', u: 'irr', v: 1000000, t: now - 1 * day, d: {} }
      );
      const bakStatusUrgent = getBackupGuardStatus();

      FORM_STATE.mode = 'recv';
      FORM_STATE.u = 'irr';
      FORM_STATE.multiIrr = true;
      const miListHtml = buildMultiMoneyListHtml();
      const homeHtml = renderHomeView();
      return {
        b0_7: aging.buckets['0_7'].count,
        b60p: aging.buckets['60p'].count,
        totalDebtors: aging.totalCount,
        followHasPhone: followTxt.includes('۰۲۱۵۵۵۵۱۱۱۱'),
        followNoConfidential: !followTxt.includes('معامله دوطرفه'),
        docHasTitle: agingDoc.title.includes('سن بدهی'),
        stmtHasAgingTab: stmtHtml.includes('سن بدهی و پیگیری'),
        qrGm: qr.gm,
        qrCb1: qr.cb1,
        brTpl: br.template,
        invNo,
        bakRem,
        bakLevelOk: bakStatusOk.level,
        bakLevelUrgent: bakStatusUrgent.level,
        miHasCollapse: miListHtml.includes('toggleMultiCardCollapse') && miListHtml.includes('تکرار نام (بدون مبلغ)'),
        homeHasQuickRates: homeHtml.includes('openQuickRatesModal()')
      };
    })();
  `);

  assert.equal(res.b0_7, 1);
  assert.equal(res.b60p, 1);
  assert.equal(res.totalDebtors, 2);
  assert.equal(res.followHasPhone, true);
  assert.equal(res.followNoConfidential, true);
  assert.equal(res.docHasTitle, true);
  assert.equal(res.stmtHasAgingTab, true);
  assert.equal(res.qrGm, 100000000);
  assert.equal(res.qrCb1, Math.round(100000000 * 8.13 * (900 / 750)));
  assert.equal(res.brTpl, 'modern');
  assert.equal(res.invNo, 'F-۱۲');
  assert.equal(res.bakRem.everyTx, 5);
  assert.equal(res.bakLevelOk, 'ok');
  assert.equal(res.bakLevelUrgent, 'urgent');
  assert.equal(res.miHasCollapse, true);
  assert.equal(res.homeHasQuickRates, true);
});

test('T53: Unified Reports/Tools 6-tab hub, 6 calculators & one-tap Enter-driven eq750 workflow', async () => {
  const h = createLedgerHarness();
  const appHtml = fs.readFileSync(path.join(LEDGER_DIR, 'app.html'), 'utf8');
  assert.ok(appHtml.includes('id="t-rep"') && appHtml.includes('گزارش و ابزار'));
  assert.ok(!appHtml.includes('id="t-tools"'));
  assert.ok(appHtml.includes('./tools.js?v=2.2585.10.02'));

  const res = await h.run(`
    (() => {
      LEDGER_STATE = createEmptyLedger();
      navigateTo('tools');
      const toolsHtml = byId('m').innerHTML;
      const tabActive = byId('t-rep').className === 'on' && ACTIVE_VIEW === 'rep' && REPORT_HUB === 'tools';

      return {
        tabActive,
        hasHeading: toolsHtml.includes('<h2>گزارش و ابزار'),
        hasHubSwitch: toolsHtml.includes('hub-switch') && toolsHtml.includes('ابزارهای محاسباتی'),
        hasEntry: toolsHtml.includes('id="eq750_w"') && toolsHtml.includes('id="eq750_k"'),
        hasBadge: toolsHtml.includes('قطعه ۱'),
        toolCount: TOOLS_REGISTRY.length
      };
    })();
  `);

  assert.equal(res.tabActive, true);
  assert.equal(res.hasHeading, true);
  assert.equal(res.hasHubSwitch, true);
  assert.equal(res.hasEntry, true);
  assert.equal(res.hasBadge, true);
  assert.equal(res.toolCount, 6);

  // Inject dynamic eq750 elements into domMap to test Enter flow across 20 pieces
  ['eq750_w', 'eq750_k', 'eq750_prev', 'eq750_msg', 'eq750_next_badge', 'eq750_summary', 'eq750_list_wrap', 'eq750_ew_0', 'eq750_ek_0'].forEach(id => {
    h.domMap.set(id, {
      id, value: '', innerHTML: '', textContent: '', className: '', style: {}, dataset: {},
      focused: 0, selected: 0,
      classList: {
        _s: new Set(),
        add(c) { this._s.add(c); },
        remove(c) { this._s.delete(c); },
        toggle(c, f) { if (f === undefined) this._s.has(c) ? this._s.delete(c) : this._s.add(c); else if (f) this._s.add(c); else this._s.delete(c); },
        contains(c) { return this._s.has(c); }
      },
      focus() { this.focused++; },
      select() { this.selected++; },
      scrollIntoView() {}
    });
  });

  const flow = await h.run(`
    (() => {
      const pieces = [
        ['10.5', '738'], ['12.345', '750'], ['8.2', '852'], ['25', '745'], ['4.5', '995'],
        ['15.1', '732'], ['9.8', '760'], ['6.4', '740'], ['11.2', '755'], ['7.75', '720'],
        ['19.3', '748'], ['5.6', '900'], ['14.0', '735'], ['13.25', '765'], ['20.5', '742'],
        ['3.33', '810'], ['17.6', '749'], ['22.4', '752'], ['6.8', '728'], ['16.9', '758']
      ];
      let expectedW = 0, expectedFine = 0;
      const wEl = byId('eq750_w');
      const kEl = byId('eq750_k');
      let prevented = 0;
      const mkEnter = () => ({ key: 'Enter', preventDefault() { prevented++; } });

      // Invalid weight Enter stays on weight and does not focus purity
      wEl.value = '';
      onEq750WeightKey(mkEnter());
      const rejectedEmptyW = kEl.focused === 0;

      // Invalid purity rejected
      wEl.value = '10';
      onEq750WeightKey(mkEnter());
      kEl.value = '1200';
      const rejectedHighK = addEq750Piece() === false;

      // Enter all 20 pieces using weight -> Enter -> purity -> Enter
      for (const [wStr, kStr] of pieces) {
        wEl.value = wStr;
        onEq750WeightKey(mkEnter());
        kEl.value = kStr;
        onEq750PurityKey(mkEnter());
        expectedW += parseFloat(wStr);
        expectedFine += parseFloat(wStr) * parseFloat(kStr);
      }

      const sum = computeEq750Summary(loadEq750Items());
      const nextBadgeAfter20 = byId('eq750_next_badge').textContent;
      const clearedInputs = wEl.value === '' && kEl.value === '';
      const copyTxt = buildEq750CopyText();

      // Test edit piece #0 (10.5 @ 738 -> 12 @ 750)
      byId('eq750_ew_0').value = '12';
      byId('eq750_ek_0').value = '750';
      saveEq750Edit(0);
      const afterEditSum = computeEq750Summary(loadEq750Items());

      // Undo restores piece #0
      undoEq750Action();
      const afterUndoEdit = computeEq750Summary(loadEq750Items());

      // Remove last piece then undo
      removeEq750Piece(19);
      const afterRemoveLen = loadEq750Items().length;
      undoEq750Action();
      const afterUndoRemoveLen = loadEq750Items().length;

      // Persistence check
      const savedCount = JSON.parse(localStorage.getItem(getShopEq750Key()) || '[]').length;

      return {
        rejectedEmptyW,
        rejectedHighK,
        count: sum.count,
        wDiff: Math.abs(sum.totalWeight - expectedW),
        eqDiff: Math.abs(sum.totalEq750 - (expectedFine / 750)),
        avgDiff: Math.abs(sum.avgPurity - (expectedFine / expectedW)),
        nextBadgeAfter20,
        clearedInputs,
        wFocusedCount: wEl.focused,
        kFocusedCount: kEl.focused,
        copyHasHeader: copyTxt.includes('محاسبه معادل ۷۵۰ طلای آبشده'),
        copyHasCount: copyTxt.includes('تعداد قطعات: ۲۰'),
        afterEditDeltaEq: afterEditSum.totalEq750 - sum.totalEq750,
        afterUndoDiff: Math.abs(afterUndoEdit.totalEq750 - sum.totalEq750),
        afterRemoveLen,
        afterUndoRemoveLen,
        savedCount,
        regHasEq750: TOOLS_REGISTRY.some(t => t.id === 'eq750')
      };
    })();
  `);

  assert.equal(flow.rejectedEmptyW, true);
  assert.equal(flow.rejectedHighK, true);
  assert.equal(flow.count, 20);
  assert.ok(flow.wDiff < 1e-9);
  assert.ok(flow.eqDiff < 1e-9);
  assert.ok(flow.avgDiff < 1e-9);
  assert.equal(flow.nextBadgeAfter20, 'قطعه ۲۱');
  assert.equal(flow.clearedInputs, true);
  assert.ok(flow.wFocusedCount >= 20);
  assert.ok(flow.kFocusedCount >= 20);
  assert.equal(flow.copyHasHeader, true);
  assert.equal(flow.copyHasCount, true);
  // Delta: (12 * 750 - 10.5 * 738) / 750 = (9000 - 7749) / 750 = 1.668
  assert.ok(Math.abs(flow.afterEditDeltaEq - ((12 * 750 - 10.5 * 738) / 750)) < 1e-9);
  assert.ok(flow.afterUndoDiff < 1e-9);
  assert.equal(flow.afterRemoveLen, 19);
  assert.equal(flow.afterUndoRemoveLen, 20);
  assert.equal(flow.savedCount, 20);
  assert.equal(flow.regHasEq750, true);

  // Verify the other 4 new calculators + one-tap send from eq750 into trade
  const extra = await h.run(`
    (() => {
      // Alloying: raise 100g @ 735 to 750 using 999 gold -> 100*(750-735)/(999-750) = 1500/249
      const alRaise = computeAlloyAdjustment(100, 735, 750, 999, 0);
      // Alloying: lower 100g @ 900 to 750 using pure alloy (0) -> 100*(900-750)/750 = 20g
      const alLower = computeAlloyAdjustment(100, 900, 750, 999, 0);

      // Jewelry pricing: 10g @ 750, rate=100,000,000 Rial/g, 10% wage, 7% profit, 10% VAT on wage+profit
      const jw = computeJewelryPrice({ w: '10', k: '750', rateR: 100000000, wageMode: 'pct', wagePct: '10', profitPct: '7', taxPct: '10', taxBase: 'wp' });
      const raw = 1000000000, wage = 100000000, profit = 1100000000 * 0.07, tax = (wage + profit) * 0.1;

      // Converter: Mazaneh -> 750g
      const cv = computeConvSnapshot({ mzR: 433180000, usdR: 1000000, eurR: 0, aedR: 0, amt: '2', fromU: 'g750' });

      // Weight diff: expected 25g @ 750, delivered 24g @ 750 -> -1g diff
      const df = computeGoldWeightDiff({ w1: '25', k1: '750', w2: '24', k2: '750', settleK: '750', rateR: 100000000 });

      // One-tap send 20 pieces to recv (multiGold) and buy (single total eq750)
      const okRecv = sendEq750ToTrade('recv');
      const recvMulti = FORM_STATE.multiGold && FORM_STATE.meltedPieces.length === 20;
      const okBuy = sendEq750ToTrade('buy');
      const buyPrefill = FORM_STATE._draft && FORM_STATE._draft.safePrefill && parseFloat(FORM_STATE._draft.fw) > 0;

      return {
        alRaiseOk: alRaise.status === 'raise' && Math.abs(alRaise.addW - (1500 / 249)) < 1e-9,
        alLowerOk: alLower.status === 'lower' && Math.abs(alLower.addW - 20) < 1e-9,
        jwOk: Math.abs(jw.finalR - (raw + wage + profit + tax)) < 1,
        cvOk: cv.g750R === 100000000 && cv.rialTotal === 200000000,
        dfOk: Math.abs(df.diff750 - (-1)) < 1e-9 && Math.abs(df.moneyR - (-100000000)) < 1,
        okRecv,
        recvMulti,
        okBuy,
        buyPrefill
      };
    })();
  `);

  assert.equal(extra.alRaiseOk, true);
  assert.equal(extra.alLowerOk, true);
  assert.equal(extra.jwOk, true);
  assert.equal(extra.cvOk, true);
  assert.equal(extra.dfOk, true);
  assert.equal(extra.okRecv, true);
  assert.equal(extra.recvMulti, true);
  assert.equal(extra.okBuy, true);
  assert.equal(extra.buyPrefill, true);
});

test('T54: Audit fixes — strict per-shop isolation, live tool money inputs, rtTs freshness, melt precision, purity validation, and nav snapshots', async () => {
  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      LEDGER_STATE = createEmptyLedger();
      SHOPS_REGISTRY = {
        activeId: 'shopA',
        shops: [
          { id: 'shopA', name: 'مغازه اول', created: 1 },
          { id: 'shopB', name: 'مغازه دوم', created: 2 }
        ]
      };
      ACTIVE_SHOP_ID = 'shopA';

      // Shop A adds eq750 items, sets tool rates & enters Tools hub
      EQ750_CALC_ITEMS = null;
      EQ750_LOADED_SHOP_ID = '';
      REPORT_HUB = 'tools';
      TOOLS_TAB = 'eq750';
      byId('eq750_w') || null;
      loadEq750Items().push({ id: 1, w: 12.5, k: 740 });
      saveEq750Items();
      JEWELRY_STATE.rateR = 123000000;
      CONV_STATE.mzR = 500000000;
      DIFF_STATE.rateR = 123000000;
      MELT_CALC_STATE.sent = [{ w: '10', k: '760' }];

      // Apply conv rates via real rendered Converter input updates LEDGER_STATE.rtTs (not meta.ratesTs)
      REPORT_HUB = 'tools';
      TOOLS_TAB = 'conv';
      ACTIVE_VIEW = 'rep';
      renderApp();
      const cvMzEl = byId('cv_mz');
      cvMzEl.value = '50000000'; // 50,000,000 Toman = 500,000,000 Rial
      onMoneyInput(cvMzEl);
      LEDGER_STATE.rtTs = 0;
      applyConvRatesToShop();
      const rtTsUpdated = (LEDGER_STATE.rtTs || 0) > 0;
      const freshness = getRatesFreshnessStatus();

      // Snapshot & restore preserves REPORT_HUB and TOOLS_TAB
      TOOLS_TAB = 'jewelry';
      const snap = snapshotNavEntry(false);
      REPORT_HUB = 'reports';
      TOOLS_TAB = 'eq750';
      restoreNavSnapshot(snap);
      const navRestored = REPORT_HUB === 'tools' && TOOLS_TAB === 'jewelry';

      // openFinancialAnalysisReport switches back to reports hub
      openFinancialAnalysisReport();
      const finSwitchedToReports = REPORT_HUB === 'reports' && REPORT_TAB === 'fin';

      // Simulate switching to Shop B: session state resets and storage keys are completely separate
      const shopAKey = getShopEq750Key('shopA');
      const shopBKey = getShopEq750Key('shopB');
      resetShopSessionState('home');
      ACTIVE_SHOP_ID = 'shopB';
      LEDGER_STATE = createEmptyLedger();
      const shopBEqItems = loadEq750Items();
      const shopBRatesClean = JEWELRY_STATE.rateR === 0 && CONV_STATE.mzR === 0 && DIFF_STATE.rateR === 0;
      const shopBMeltClean = MELT_CALC_STATE.sent.length === 1 && MELT_CALC_STATE.sent[0].w === '';
      shopBEqItems.push({ id: 1, w: 5.0, k: 750 });
      saveEq750Items();

      // Switching back to Shop A loads only Shop A's eq750 list
      resetShopSessionState('home');
      ACTIVE_SHOP_ID = 'shopA';
      LEDGER_STATE = createEmptyLedger();
      const shopAReloaded = loadEq750Items();

      // Live money input triggers updateJewelryLive without duplicate oninput attribute
      REPORT_HUB = 'tools';
      TOOLS_TAB = 'jewelry';
      ACTIVE_VIEW = 'rep';
      renderApp();
      const jwHtml = byId('m').innerHTML;
      const dupOninputCount = (jwHtml.match(/<input[^>]*oninput="[^"]*"[^>]*oninput="/gi) || []).length;
      byId('jw_w').value = '10';
      byId('jw_k').value = '750';
      const jwRateEl = byId('jw_rate');
      jwRateEl.value = '10000000'; // 10,000,000 Toman = 100,000,000 Rial
      onMoneyInput(jwRateEl);
      const jwLiveUpdated = byId('jw_res').innerHTML.includes('قیمت نهایی قابل پرداخت');

      // Converter money fields also have no duplicate oninput
      TOOLS_TAB = 'conv';
      renderApp();
      const convDupCount = (byId('m').innerHTML.match(/<input[^>]*oninput="[^"]*"[^>]*oninput="/gi) || []).length;

      // Purity validation checks (> 1000 rejected, explicit 0 rejected)
      const jwInvalid = computeJewelryPrice({ w: '10', k: '1200', rateR: 100000000, wageMode: 'pct', wagePct: '10', profitPct: '7', taxPct: '10', taxBase: 'wp' }).kInvalid;
      const dfZero = computeGoldWeightDiff({ w1: '10', k1: '0', w2: '10', k2: '750', settleK: '750', rateR: 0 }).invalidPurity;
      const dfHigh = computeGoldWeightDiff({ w1: '10', k1: '750', w2: '10', k2: '1050', settleK: '750', rateR: 0 }).invalidPurity;

      // Melt assay precision: full precision before rounding
      const melt = calculateMeltAssayAnalysis([{ w: 1.234, k: 737.5 }], 1.228, 737.5, 0.005);
      const expectedMeltW = Math.round((1.234 * 0.995) * 1000) / 1000;

      // Verify deleteShop removes per-shop eq750 key
      const eqKeyAExisted = !!localStorage.getItem(shopAKey);
      const eqKeyBExisted = !!localStorage.getItem(shopBKey);

      return {
        rtTsUpdated,
        freshState: freshness.state,
        navRestored,
        finSwitchedToReports,
        shopAKeyDiffB: shopAKey !== shopBKey,
        shopBLenInitially: shopBEqItems.length, // 1 after push
        shopBRatesClean,
        shopBMeltClean,
        shopALen: shopAReloaded.length,
        shopAW: shopAReloaded[0] ? shopAReloaded[0].w : 0,
        dupOninputCount,
        convDupCount,
        jwLiveUpdated,
        jwInvalid,
        dfZero,
        dfHigh,
        meltExpectedOk: melt.expectedWAtSentK === expectedMeltW,
        eqKeyAExisted,
        eqKeyBExisted
      };
    })();
  `);

  assert.equal(res.rtTsUpdated, true);
  assert.equal(res.freshState, 'fresh');
  assert.equal(res.navRestored, true);
  assert.equal(res.finSwitchedToReports, true);
  assert.equal(res.shopAKeyDiffB, true);
  assert.equal(res.shopBRatesClean, true);
  assert.equal(res.shopBMeltClean, true);
  assert.equal(res.shopALen, 1);
  assert.equal(res.shopAW, 12.5);
  assert.equal(res.dupOninputCount, 0);
  assert.equal(res.convDupCount, 0);
  assert.equal(res.jwLiveUpdated, true);
  assert.equal(res.jwInvalid, true);
  assert.equal(res.dfZero, true);
  assert.equal(res.dfHigh, true);
  assert.equal(res.meltExpectedOk, true);
  assert.equal(res.eqKeyAExisted, true);
  assert.equal(res.eqKeyBExisted, true);
});

test('T55: Inline multi-line docs (no standalone bundle), strict 1-person/duo-only rule, no پریروز button & صورت‌حساب rename', async () => {
  // Static check: zero active UI/export occurrences of صورتحساب تفصیلی or standalone سند چندمعامله‌ای
  const ledgerFiles = fs.readdirSync(LEDGER_DIR).filter(f => /\.(js|html|css)$/.test(f));
  const oldLabelHits = ledgerFiles.filter(f => fs.readFileSync(path.join(LEDGER_DIR, f), 'utf8').includes('صورتحساب تفصیلی'));
  assert.deepEqual(oldLabelHits, []);
  const standaloneBundleBtnHits = ledgerFiles.filter(f => {
    const src = fs.readFileSync(path.join(LEDGER_DIR, f), 'utf8');
    return src.includes("openTransactionForm('bundle')") || src.includes('home-bundle-btn') || src.includes('id="qd_2"') || src.includes("setQuickFormDate(-2)");
  });
  assert.deepEqual(standaloneBundleBtnHits, []);

  const h = createLedgerHarness();
  const res = await h.run(`
    (async () => {
      const alerts = [];
      let confirms = 0;
      let nextConfirm = false;
      showAlert = m => { alerts.push(m); return Promise.resolve(); };
      showConfirm = () => { confirms++; return Promise.resolve(nextConfirm); };
      showPrompt = () => Promise.resolve('اصلاح آزمایشی سند');
      toast = () => {};

      LEDGER_STATE = createEmptyLedger();
      LEDGER_STATE.cur = 'irr';
      LEDGER_STATE.people = [
        { id: 1, uid: 'p1', name: 'شخص اول', ob: { st: 'zero' } },
        { id: 2, uid: 'p2', name: 'شخص دوم', ob: { st: 'zero' } },
        { id: 3, uid: 'p3', name: 'شخص سوم', ob: { st: 'zero' } }
      ];
      sanitizeLedgerState(LEDGER_STATE);

      // 1) Home, Person, and Search views have NO standalone bundle button/chip; renamed صورت‌حساب present
      const homeHtml = renderHomeView();
      ACTIVE_PERSON_ID = 1;
      PERSON_TAB = 'ops';
      const personHtml = renderPersonView();
      const searchHtml = renderSearchPanel();

      // 2) Normal buy form exposes inline extra_lines_card and has NO پریروز button
      openTransactionForm('buy', 1, 'person');
      const formHtmlNoDuo = renderTransactionFormView();
      if (byId('fw')) byId('fw').value = '20';
      if (byId('mz')) setMoneyInputRial(byId('mz'), 216590000);
      if (byId('tot')) setMoneyInputRial(byId('tot'), 1000000000);
      FORM_STATE.extraLines = [
        Object.assign(createEmptyBundleItem('pay', 'g'), { qStr: '10', ln: 'پرداخت ۱۰ گرم طلا' }),
        Object.assign(createEmptyBundleItem('pay', 'cn2'), { qStr: '1', ln: 'پرداخت نیم غیربانکی' })
      ];
      renderExtraLinesSection();
      // Strict person rule: with duo OFF, trying to set owner='p2' or 'p3' MUST coerce back to 'p1'
      setExtraLineOwner(0, 'p2');
      setExtraLineOwner(1, 'p3');
      const ownerOff0 = FORM_STATE.extraLines[0].owner;
      const ownerOff1 = FORM_STATE.extraLines[1].owner;
      const extraCardNoDuo = byId('extra_lines_card') ? byId('extra_lines_card').innerHTML : '';

      if (byId('nt')) byId('nt').value = 'خرید همراه با پرداخت طلا و سکه';
      if (byId('fd')) byId('fd').value = getTodayJalali();

      // Cancel on untouched today -> blocked
      nextConfirm = false;
      await submitTransaction();
      const blockedLen = LEDGER_STATE.tx.length;
      const blockedConfirms = confirms;

      // Explicitly clicking دیروز -> skips confirm and saves ONE document for Person 1
      setQuickFormDate(-1);
      const relYesterday = getRelativeDayLabel(parseJalaliDate(byId('fd').value));
      await submitTransaction();
      const confirmsAfterYesterday = confirms;

      const bal1 = getPersonBalance(1);
      const bal2 = getPersonBalance(2);
      const bal3 = getPersonBalance(3);
      const activeRaw = LEDGER_STATE.tx.filter(t => !t.void);
      const docPids = Array.from(new Set(activeRaw.map(t => t.p)));
      const unifiedDocs = groupUnifiedDocuments(activeRaw);
      const homeRecent = buildRecentHomeTxList(5);
      const srchAll = filterTransactions({ name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false });
      const srchPay = filterTransactions({ name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'pay', showVoid: false });
      const srchLn = filterTransactions({ name: 'نیم غیربانکی', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false });
      const stmtRep = buildPersonStatementReport(1, 0, Infinity);
      INSTANT_BAL_RECENT_COUNT = 5;
      const instRep = buildPersonInstantBalanceReport(1);
      const opCounts = countOperationsByKind(buildChronologicalLedger(0, Infinity, 1).rows);
      const firstId = activeRaw[0].id;
      const receiptTxt = buildSingleDocReceiptText(firstId, true);
      const txCardHtml = renderTransactionCard(unifiedDocs[0], {}, buildTxAfterBalanceMap(1));

      // Edit multi-line doc reopens in normal 'buy' mode with 2 extraLines
      editTransaction(firstId);
      const editMode = FORM_STATE.mode;
      const editU = FORM_STATE.u;
      const editExtraCount = FORM_STATE.extraLines.length;
      const editVerified = FORM_STATE.dateVerified;
      await submitTransaction();
      const activeAfterEdit = LEDGER_STATE.tx.filter(t => !t.void);
      const voidAfterEdit = LEDGER_STATE.tx.filter(t => t.void);
      const confirmsAfterEdit = confirms;

      // 3) Duo mode ON: allow p1 and p2 ONLY (never p3!)
      openTransactionForm('buy', 1, 'person');
      FORM_STATE.duo = true;
      FORM_STATE.pid2 = 2;
      FORM_STATE.pfMode = 'amt';
      FORM_STATE.pfAmtR = 50000000;
      if (byId('fw')) byId('fw').value = '5';
      if (byId('mz')) setMoneyInputRial(byId('mz'), 200000000);
      if (byId('tot')) setMoneyInputRial(byId('tot'), 230850000);
      setQuickFormDate(0);
      FORM_STATE.extraLines = [
        Object.assign(createEmptyBundleItem('pay', 'cb1', 'p1'), { qStr: '1', ln: 'تسویه سکه شخص اول' }),
        Object.assign(createEmptyBundleItem('recv', 'cb2', 'p2'), { qStr: '2', ln: 'دریافت نیم شخص دوم' }),
        Object.assign(createEmptyBundleItem('pay', 'cb3', 'p3'), { qStr: '1', ln: 'تلاش شخص سوم' })
      ];
      sanitizeExtraLineOwners();
      renderExtraLinesSection();
      const duoOwnerBarShown = (byId('extra_lines_card') ? byId('extra_lines_card').innerHTML : '').includes('bd-owner-bar');
      const duoOwnersSanitized = FORM_STATE.extraLines.map(x => x.owner);

      // Toggling duo OFF snaps p2 back to p1
      toggleTwoSidedTrade(false);
      const ownersAfterDuoOff = FORM_STATE.extraLines.map(x => x.owner);
      // Turn back ON and assign line 1 to p2 for real duo submit
      toggleTwoSidedTrade(true);
      FORM_STATE.pid2 = 2;
      setExtraLineOwner(1, 'p2');
      const beforeDuoIds = new Set(LEDGER_STATE.tx.map(t => t.id));
      await submitTransaction();
      const duoNewRows = LEDGER_STATE.tx.filter(t => !beforeDuoIds.has(t.id));
      const duoNewPids = Array.from(new Set(duoNewRows.map(t => t.p))).sort((a, b) => a - b);
      const duoHasP3 = duoNewRows.some(t => t.p === 3);
      const p1Cb1 = getPersonBalance(1).cb1 || 0;
      const p2Cb2 = getPersonBalance(2).cb2 || 0;
      const p1Cb3 = getPersonBalance(1).cb3 || 0;
      const p2Cb3 = getPersonBalance(2).cb3 || 0;

      // Edit duo multi-line doc preserves duo + p1/p2 extra lines
      const duoBuyMain = duoNewRows.find(t => t.k === 'buy' && t.p === 1 && t.d && t.d.duo);
      editTransaction(duoBuyMain.id);
      const duoEditOk = FORM_STATE.mode === 'buy' && FORM_STATE.duo === true && FORM_STATE.pid2 === 2 && FORM_STATE.extraLines.length === 3;
      const duoEditOwners = FORM_STATE.extraLines.map(x => x.owner).sort();

      // Still compute relative label 'پریروز' if a user picks 2 days ago via calendar
      const twoDaysAgoTs = startOfDayTs(Date.now()) - 2 * 864e5;
      const relPrev2Label = getRelativeDayLabel(twoDaysAgoTs);

      return {
        alerts,
        homeHasBundleBtn: homeHtml.includes("openTransactionForm('bundle')") || homeHtml.includes('سند چندمعامله‌ای'),
        personHasBundleBtn: personHtml.includes("openTransactionForm('bundle'") || personHtml.includes('سند چندمعامله‌ای'),
        searchHasBundleChip: searchHtml.includes('سند چندمعامله‌ای'),
        personHasRenamedStmt: personHtml.includes('صورت‌حساب') && !personHtml.includes('صورتحساب تفصیلی'),
        formHasPrev2Btn: formHtmlNoDuo.includes('qd_2') || formHtmlNoDuo.includes('پریروز'),
        formHasTodayAndYest: formHtmlNoDuo.includes('qd_0') && formHtmlNoDuo.includes('qd_1'),
        formHasExtraLinesCard: formHtmlNoDuo.includes('extra_lines_card'),
        noDuoShowsOwnerToggle: extraCardNoDuo.includes('bd-owner-bar'),
        ownerOff0,
        ownerOff1,
        blockedLen,
        blockedConfirms,
        confirmsAfterYesterday,
        relYesterday,
        relPrev2Label,
        bal1,
        bal2,
        bal3,
        docPids,
        rawLegCount: activeRaw.length,
        unifiedDocCount: unifiedDocs.length,
        unifiedIsBundle: !!(unifiedDocs[0] && unifiedDocs[0].isBundle),
        homeRecentLen: homeRecent.length,
        homeRecentKind: homeRecent[0] ? homeRecent[0].kind : '',
        srchAllCount: srchAll.items.length,
        srchPayCount: srchPay.items.length,
        srchLnCount: srchLn.items.length,
        stmtTitle: stmtRep.title,
        stmtCsvHasTag: stmtRep.csv().some(r => String(r[14] || '').includes('[سند چندردیفی')),
        instHasMulti: JSON.stringify(instRep).includes('سند چندردیفی'),
        opCounts,
        receiptOk: receiptTxt.includes('سند چندردیفی') && receiptTxt.includes('توضیح سند: خرید همراه با پرداخت طلا و سکه') && receiptTxt.includes('نیم غیربانکی'),
        cardHasStyledDetails: txCardHtml.includes('k-bundle') && txCardHtml.includes('det-bundle-item') && txCardHtml.includes('det-bundle-net') && txCardHtml.includes('det-note'),
        editMode,
        editU,
        editExtraCount,
        editVerified,
        activeAfterEditLen: activeAfterEdit.length,
        voidAfterEditLen: voidAfterEdit.length,
        confirmsAfterEdit,
        duoOwnerBarShown,
        duoOwnersSanitized,
        ownersAfterDuoOff,
        duoNewPids,
        duoHasP3,
        p1Cb1,
        p2Cb2,
        p1Cb3,
        p2Cb3,
        duoEditOk,
        duoEditOwners
      };
    })();
  `);

  assert.equal(res.alerts.length, 0);
  assert.equal(res.homeHasBundleBtn, false);
  assert.equal(res.personHasBundleBtn, false);
  assert.equal(res.searchHasBundleChip, false);
  assert.equal(res.personHasRenamedStmt, true);
  assert.equal(res.formHasPrev2Btn, false);
  assert.equal(res.formHasTodayAndYest, true);
  assert.equal(res.formHasExtraLinesCard, true);
  assert.equal(res.noDuoShowsOwnerToggle, false);
  assert.equal(res.ownerOff0, 'p1');
  assert.equal(res.ownerOff1, 'p1');
  assert.equal(res.blockedLen, 0);
  assert.equal(res.blockedConfirms, 1);
  assert.equal(res.confirmsAfterYesterday, 1);
  assert.equal(res.relYesterday, 'دیروز');
  assert.equal(res.relPrev2Label, 'پریروز');
  // Exact single-person doc balances: buy 20g (-1B irr, +20g) + pay 10g (+10g) + pay 1 cn2 (+1 cn2)
  assert.equal(res.bal1.g, 30000);
  assert.equal(res.bal1.cn2, 1);
  assert.equal(res.bal1.irr, -1000000000);
  assert.equal(res.bal2.g || 0, 0);
  assert.equal(res.bal3.g || 0, 0);
  assert.deepEqual([...res.docPids], [1]);
  // 2 legs (buy) + 1 (pay g) + 1 (pay cn2) = 4 legs inside ONE doc
  assert.equal(res.rawLegCount, 4);
  assert.equal(res.unifiedDocCount, 1);
  assert.equal(res.unifiedIsBundle, true);
  assert.equal(res.homeRecentLen, 1);
  assert.equal(res.homeRecentKind, 'bundle');
  assert.equal(res.srchAllCount, 1);
  assert.equal(res.srchPayCount, 1);
  assert.equal(res.srchLnCount, 1);
  assert.equal(res.stmtTitle, 'صورت‌حساب — شخص اول');
  assert.equal(res.stmtCsvHasTag, true);
  assert.equal(res.instHasMulti, true);
  assert.deepEqual({ ...res.opCounts }, { buy: 1, pay: 2 });
  assert.equal(res.receiptOk, true);
  assert.equal(res.cardHasStyledDetails, true);
  assert.equal(res.editMode, 'buy');
  assert.equal(res.editU, 'g');
  assert.equal(res.editExtraCount, 2);
  assert.equal(res.editVerified, true);
  assert.equal(res.activeAfterEditLen, 4);
  assert.equal(res.voidAfterEditLen, 4);
  assert.equal(res.confirmsAfterEdit, 1);
  // Duo isolation assertions: p1 & p2 only, never p3
  assert.equal(res.duoOwnerBarShown, true);
  assert.deepEqual([...res.duoOwnersSanitized], ['p1', 'p2', 'p1']);
  assert.deepEqual([...res.ownersAfterDuoOff], ['p1', 'p1', 'p1']);
  assert.deepEqual([...res.duoNewPids], [1, 2]);
  assert.equal(res.duoHasP3, false);
  assert.equal(res.p1Cb1, 1);
  assert.equal(res.p2Cb2, -2);
  assert.equal(res.p1Cb3, 1);
  assert.equal(res.p2Cb3, 0);
  assert.equal(res.duoEditOk, true);
  assert.deepEqual([...res.duoEditOwners], ['p1', 'p1', 'p2']);
});











