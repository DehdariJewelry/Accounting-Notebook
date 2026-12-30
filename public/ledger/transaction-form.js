// ================= ناوبری صفحات و فرم تراکنش =================
const UNIT_GROUPS = [['g', 'طلا'], ['cb', 'سکه بانکی'], ['cn', 'سکه غیربانکی'], ['cp', 'پارسیان'], ['sv', 'نقره'], ['m', 'ارز'], ['cash', 'پول']];
const GROUP_DEFAULT_UNITS = { g: 'g', cb: 'cb1', cn: 'cn1', cp: 'cp', sv: 'ag', m: 'usd', cash: 'irr' };

let PERSON_TAB = 'ops';
let STATEMENT_TAB = 'debtors';
let BACKUP_TAB = 'save';
let SETTINGS_TAB = 'general';

function snapshotNavEntry(isTransient) {
  return {
    view: ACTIVE_VIEW,
    pid: ACTIVE_PERSON_ID,
    personTab: PERSON_TAB,
    stmtTab: STATEMENT_TAB,
    backupTab: BACKUP_TAB,
    settingsTab: SETTINGS_TAB,
    safeTab: typeof SAFE_TAB !== 'undefined' ? SAFE_TAB : 'overview',
    safeMeltedSection: typeof SAFE_MELTED_SECTION !== 'undefined' ? SAFE_MELTED_SECTION : 'stock',
    safeCoinSub: typeof SAFE_COIN_SUB !== 'undefined' ? SAFE_COIN_SUB : 'all',
    safeSilverSub: typeof SAFE_SILVER_SUB !== 'undefined' ? SAFE_SILVER_SUB : 'all',
    repTab: typeof REPORT_TAB !== 'undefined' ? REPORT_TAB : 'per',
    reportHub: typeof REPORT_HUB !== 'undefined' ? REPORT_HUB : 'reports',
    toolsTab: typeof TOOLS_TAB !== 'undefined' ? TOOLS_TAB : 'eq750',
    isTransient: !!isTransient
  };
}

function trimTrailingTransientNav() {
  while (NAV_STACK.length && NAV_STACK[NAV_STACK.length - 1].isTransient) {
    NAV_STACK.pop();
  }
}

function restoreNavSnapshot(entry) {
  if (!entry) {
    navigateTo('home', 0, { fromBack: true });
    return;
  }
  ACTIVE_VIEW = entry.view || 'home';
  ACTIVE_PERSON_ID = entry.pid || 0;
  if (entry.personTab) PERSON_TAB = entry.personTab;
  if (entry.stmtTab) STATEMENT_TAB = entry.stmtTab;
  if (entry.backupTab) BACKUP_TAB = entry.backupTab;
  if (entry.settingsTab) SETTINGS_TAB = entry.settingsTab;
  if (entry.safeTab && typeof SAFE_TAB !== 'undefined') SAFE_TAB = entry.safeTab;
  if (entry.safeMeltedSection && typeof SAFE_MELTED_SECTION !== 'undefined') SAFE_MELTED_SECTION = entry.safeMeltedSection;
  if (entry.safeCoinSub && typeof SAFE_COIN_SUB !== 'undefined') SAFE_COIN_SUB = entry.safeCoinSub;
  if (entry.safeSilverSub && typeof SAFE_SILVER_SUB !== 'undefined') SAFE_SILVER_SUB = entry.safeSilverSub;
  if (entry.repTab && typeof REPORT_TAB !== 'undefined') REPORT_TAB = entry.repTab;
  if (entry.reportHub && typeof REPORT_HUB !== 'undefined') REPORT_HUB = entry.reportHub;
  if (entry.toolsTab && typeof TOOLS_TAB !== 'undefined') TOOLS_TAB = entry.toolsTab;
  TX_PAGE_LIMIT = 40;
  TX_VOID_LIMIT = 40;
  renderApp();
  const mainEl = byId('m');
  if (mainEl) mainEl.scrollTop = 0;
  window.scrollTo(0, 0);
}

function navigateTo(view, personId, opts) {
  opts = opts || {};
  if (view === 'bak') {
    SETTINGS_TAB = 'bak';
    view = 'set';
  }
  if (view === 'tools') {
    if (typeof REPORT_HUB !== 'undefined') REPORT_HUB = 'tools';
    view = 'rep';
  }
  if (view !== 'set') SETTINGS_EDIT_LOCK = { dv: false, cw: false };
  const resolvedPid = personId || ACTIVE_PERSON_ID;

  if (opts.fromBack) {
    // بازگشت از پشته
  } else if (opts.commit) {
    trimTrailingTransientNav();
    const top = NAV_STACK[NAV_STACK.length - 1];
    if (top && top.view === view && (top.pid || 0) === (resolvedPid || 0)) {
      NAV_STACK.pop();
    }
  } else if (view === 'home') {
    NAV_STACK = [];
  } else if (!opts.replace) {
    const changingScreen = view !== ACTIVE_VIEW || (personId && personId !== ACTIVE_PERSON_ID);
    if (changingScreen) {
      const top = NAV_STACK[NAV_STACK.length - 1];
      const curPid = ACTIVE_PERSON_ID || 0;
      if (!top || top.view !== ACTIVE_VIEW || (top.pid || 0) !== curPid) {
        NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
      }
    }
  }

  if (view === 'person' && personId && personId !== ACTIVE_PERSON_ID) PERSON_TAB = 'ops';
  else if (view === 'person' && ACTIVE_VIEW === 'people') PERSON_TAB = 'ops';
  ACTIVE_VIEW = view;
  if (personId) ACTIVE_PERSON_ID = personId;
  TX_PAGE_LIMIT = 40;
  TX_VOID_LIMIT = 40;
  renderApp();
  const mainEl = byId('m');
  if (mainEl) mainEl.scrollTop = 0;
  window.scrollTo(0, 0);
}

function goBackOneStep(fromHardwareBack) {
  const modals = Array.from(document.querySelectorAll('.mo')).filter(m => !m._noBack);
  if (modals.length) {
    const topModal = modals[modals.length - 1];
    if (typeof topModal._onBack === 'function') {
      topModal._onBack();
      return true;
    }
    const closeBtn = topModal.querySelector('#no,#cl1,[data-a="x"]') || topModal.querySelector('#ok');
    if (closeBtn) {
      closeBtn.click();
      return true;
    }
    topModal.remove();
    syncHostNavDepth();
    return true;
  }

  if (ACTIVE_VIEW === 'form') {
    if (FORM_STATE.pickOpen) {
      FORM_STATE.pickOpen = false;
      renderPersonSelector('pid');
      return true;
    }
    if (FORM_STATE.originStep1 && FORM_STATE.step === 2) {
      captureFormDraft();
      FORM_STATE.step = 1;
      if (!FORM_STATE.edit) FORM_STATE.pid = 0;
      FORM_STATE.pickOpen = false;
      renderApp();
      window.scrollTo(0, 0);
      return true;
    }
    if (NAV_STACK.length) {
      restoreNavSnapshot(NAV_STACK.pop());
      return true;
    }
    const target = FORM_STATE.edit ? 'person' : (FORM_STATE.ret === 'person' && FORM_STATE.pid ? 'person' : (FORM_STATE.ret === 'people' ? 'people' : 'home'));
    navigateTo(target, target === 'person' ? FORM_STATE.pid : 0, { fromBack: true });
    return true;
  }

  if (ACTIVE_VIEW === 'newperson') {
    cancelNewPerson(fromHardwareBack);
    return true;
  }

  if (ACTIVE_VIEW === 'newshop') {
    cancelShopForm(fromHardwareBack);
    return true;
  }

  if (ACTIVE_VIEW === 'openbal') {
    const person = OPENING_BAL_FORM.pid ? LEDGER_STATE.people.find(x => x.id === OPENING_BAL_FORM.pid) : null;
    const isPend = person && person.ob && person.ob.st === 'pending';
    const canDelNew = isPend && !LEDGER_STATE.tx.some(t => t.p === person.id);
    if (canDelNew) cancelPendingNewPerson();
    else navigateBackFromOpeningBalance(fromHardwareBack);
    return true;
  }

  if (NAV_STACK.length) {
    restoreNavSnapshot(NAV_STACK.pop());
    return true;
  }

  if (ACTIVE_VIEW !== 'home') {
    navigateTo('home', 0, { fromBack: true });
    return true;
  }

  return false;
}

function cancelTransactionForm() {
  delete FORM_STATE._draft;
  trimTrailingTransientNav();
  if (NAV_STACK.length) {
    restoreNavSnapshot(NAV_STACK.pop());
    return;
  }
  const target = FORM_STATE.edit
    ? 'person'
    : (FORM_STATE.ret === 'person' && ACTIVE_PERSON_ID ? 'person' : (FORM_STATE.ret === 'people' ? 'people' : 'home'));
  navigateTo(target, target === 'person' ? (FORM_STATE.pid || ACTIVE_PERSON_ID) : 0, { commit: true });
}

const PERSON_ROLE_LABELS = {
  buy: 'خرید از',
  sell: 'فروش به',
  recv: 'دریافت از',
  pay: 'پرداخت به',
  tr: 'حواله از',
  cv: 'تبدیل حساب (پول ⇄ طلا)',
  open: 'شخص'
};
const isPayTransferMode = () => FORM_STATE.mode === 'tr' && FORM_STATE.baseMode === 'pay';
const getPrimaryPersonRoleLabel = () => isPayTransferMode() ? 'حواله به' : (PERSON_ROLE_LABELS[FORM_STATE.mode] || 'شخص');

function openTransactionForm(mode, pid, ret) {
  if (mode === 'open') return openOpeningBalanceView(pid || 0, ret || (pid ? 'person' : 'people'));
  if (pid) {
    const person = LEDGER_STATE.people.find(x => x.id === pid);
    if (person && person.ob && person.ob.st === 'pending') {
      showAlert(`برای «${person.name}» ابتدا باید مانده اول دوره (یا حساب صفر) ثبت و تأیید شود.`);
      return openOpeningBalanceView(pid, ret || 'person');
    }
  }
  if (ACTIVE_VIEW !== 'form') {
    NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
  }
  ACTIVE_VIEW = 'form';
  const defaultRet = pid ? 'person' : 'home';
  const baseMode = mode === 'tr' ? 'recv' : mode;
  FORM_STATE = {
    mode,
    baseMode,
    pid: pid || 0,
    pid2: 0,
    step: pid ? 2 : 1,
    originStep1: !pid,
    u: mode === 'cv' ? 'irr' : 'g',
    tu: mode === 'cv' ? 'g' : 'irr',
    cvRef: null,
    dir: 'd',
    pm: 'نقد',
    goldCoin: false,
    multiGold: false,
    meltedPieces: [{ w: '', st: '', k: '', lab: '' }],
    silverBars: [{ c: '', w: '250', br: '' }],
    pendAssay: false,
    ag_k: '',
    multiIrr: false,
    multiItems: [{ amtR: 0, pm: 'حواله بانکی', cm: 'now', b: '', ck: '', cd: '', origCdTs: 0, origCl: 0, origPend: false, bn: 0 }],
    multiDefPm: 'حواله بانکی',
    multiDefB: '',
    multiTr: false,
    multiTrItems: [{ u: 'irr', amtR: 0, qStr: '', pm: 'حواله بانکی', b: '' }],
    multiTrDefU: 'irr',
    multiTrDefPm: 'حواله بانکی',
    multiTrDefB: '',
    party: '',
    duo: false,
    duoRcv: false,
    pfMode: 'pct',
    pfVal: '',
    pfAmtR: 0,
    duoTotR: 0,
    dateVerified: false,
    dateIso: getTodayJalali(),
    extraLines: [],
    ret: ret || defaultRet
  };
  if (mode === 'cv' && pid) {
    const dir = pickDefaultConvertDirection(pid);
    FORM_STATE.u = dir === 'g2irr' ? 'g' : dir === 'ag2irr' ? 'ag' : 'irr';
    FORM_STATE.tu = dir === 'irr2g' ? 'g' : dir === 'irr2ag' ? 'ag' : 'irr';
  }
  renderApp();
  window.scrollTo(0, 0);
}

function openEditStep1() {
  if (FORM_STATE.step === 2) captureFormDraft();
  FORM_STATE.originStep1 = true;
  FORM_STATE.step = 1;
  FORM_STATE.pickOpen = false;
  renderApp();
  window.scrollTo(0, 0);
}

function toggleSubTransactionMode(target) {
  if (target !== 'tr') return;
  const fallback = (FORM_STATE.baseMode === 'pay' || FORM_STATE.baseMode === 'recv') ? FORM_STATE.baseMode : 'recv';
  switchTransactionMode(FORM_STATE.mode === target ? fallback : target);
}

function switchTransactionMode(mode) {
  if (FORM_STATE.mode === mode || !['buy', 'sell', 'recv', 'pay', 'tr', 'cv'].includes(mode)) return;
  if (FORM_STATE.step === 2) captureFormDraft();
  const keepDraft = FORM_STATE._draft ? deepClone(FORM_STATE._draft) : null;
  const keepEdit = FORM_STATE.edit ? deepClone(FORM_STATE.edit) : undefined;
  const keepPid = FORM_STATE.pid || 0;
  const keepPid2 = (mode === 'buy' || mode === 'sell' || mode === 'tr') ? (FORM_STATE.pid2 || 0) : 0;
  const keepStep = FORM_STATE.step || (keepPid ? 2 : 1);
  const keepOriginStep1 = !!FORM_STATE.originStep1;
  const keepRet = FORM_STATE.ret || (keepPid ? 'person' : 'home');
  const keepBase = mode === 'tr'
    ? ((FORM_STATE.baseMode === 'pay' || FORM_STATE.baseMode === 'recv') ? FORM_STATE.baseMode : 'recv')
    : mode;
  let u = FORM_STATE.u || 'g';
  let tu = FORM_STATE.tu || 'irr';
  if ((mode === 'buy' || mode === 'sell') && u === 'irr') u = 'g';
  if (mode === 'cv') {
    const cvDir = keepPid ? pickDefaultConvertDirection(keepPid) : 'irr2g';
    u = cvDir === 'g2irr' ? 'g' : cvDir === 'ag2irr' ? 'ag' : 'irr';
    tu = cvDir === 'irr2g' ? 'g' : cvDir === 'irr2ag' ? 'ag' : 'irr';
  }
  const wasMultiIrrOn = !!FORM_STATE.multiIrr && FORM_STATE.u === 'irr' && (FORM_STATE.mode === 'recv' || FORM_STATE.mode === 'pay');
  const prevMultiItems = Array.isArray(FORM_STATE.multiItems) ? deepClone(FORM_STATE.multiItems) : [];
  const prevMultiTrOn = !!FORM_STATE.multiTr && FORM_STATE.mode === 'tr';
  const prevMultiTrItems = Array.isArray(FORM_STATE.multiTrItems) ? deepClone(FORM_STATE.multiTrItems) : [];
  let nextMultiTr = prevMultiTrOn && mode === 'tr';
  let nextMultiTrItems = prevMultiTrItems.length
    ? prevMultiTrItems
    : [{ u: 'irr', amtR: 0, qStr: '', pm: 'حواله بانکی', b: '' }];
  if (mode === 'tr' && wasMultiIrrOn && !nextMultiTr) {
    const filledIrr = prevMultiItems.filter(it => it && (+it.amtR > 0 || String(it.b || '').trim()));
    const trEmpty = !nextMultiTrItems.some(it => it && (+it.amtR > 0 || String(it.qStr || '').trim() || String(it.b || '').trim()));
    if (filledIrr.length && trEmpty) {
      nextMultiTr = true;
      nextMultiTrItems = prevMultiItems.map(it => ({
        u: 'irr',
        amtR: Math.round(+it.amtR || 0),
        qStr: '',
        pm: TR_IRR_METHODS.includes(normalizePaymentMethod(it.pm)) ? normalizePaymentMethod(it.pm) : 'حواله بانکی',
        b: String(it.b || '')
      }));
    }
  }
  FORM_STATE = {
    mode,
    baseMode: keepBase,
    pid: keepPid,
    pid2: keepPid2,
    step: keepStep,
    originStep1: keepOriginStep1,
    u,
    tu,
    cvRef: null,
    dir: FORM_STATE.dir || 'd',
    pm: FORM_STATE.pm || 'نقد',
    cm: FORM_STATE.cm || 'now',
    gm: FORM_STATE.gm || 'w',
    goldCoin: !!FORM_STATE.goldCoin && (mode === 'recv' || mode === 'pay' || mode === 'tr'),
    multiGold: !!FORM_STATE.multiGold && (mode === 'recv' || mode === 'pay'),
    meltedPieces: Array.isArray(FORM_STATE.meltedPieces) && FORM_STATE.meltedPieces.length
      ? deepClone(FORM_STATE.meltedPieces)
      : [{ w: '', st: '', k: '', lab: '' }],
    editCoinPurity: FORM_STATE.editCoinPurity || 0,
    silverBars: Array.isArray(FORM_STATE.silverBars) && FORM_STATE.silverBars.length
      ? deepClone(FORM_STATE.silverBars)
      : [{ c: '', w: '250', br: '' }],
    pendAssay: !!FORM_STATE.pendAssay && (mode === 'recv' || mode === 'pay'),
    ag_k: FORM_STATE.ag_k || '',
    multiIrr: !!FORM_STATE.multiIrr && (mode === 'recv' || mode === 'pay'),
    multiItems: prevMultiItems.length
      ? prevMultiItems
      : [{ amtR: 0, pm: 'حواله بانکی', cm: 'now', b: '', ck: '', cd: '', origCdTs: 0, origCl: 0, origPend: false, bn: 0 }],
    multiDefPm: FORM_STATE.multiDefPm || 'حواله بانکی',
    multiDefB: FORM_STATE.multiDefB || '',
    multiTr: nextMultiTr,
    multiTrItems: nextMultiTrItems,
    multiTrDefU: FORM_STATE.multiTrDefU || 'irr',
    multiTrDefPm: FORM_STATE.multiTrDefPm || 'حواله بانکی',
    multiTrDefB: FORM_STATE.multiTrDefB || '',
    party: FORM_STATE.party || '',
    duo: (mode === 'buy' || mode === 'sell') ? !!FORM_STATE.duo : false,
    duoRcv: (mode === 'buy' || ((mode === 'sell') && !!FORM_STATE.duo)) ? !!FORM_STATE.duoRcv : false,
    pfMode: FORM_STATE.pfMode || 'pct',
    pfVal: FORM_STATE.pfVal || '',
    pfAmtR: FORM_STATE.pfAmtR || 0,
    duoTotR: FORM_STATE.duoTotR || 0,
    extraLines: Array.isArray(FORM_STATE.extraLines)
      ? deepClone(FORM_STATE.extraLines).map(it => Object.assign({}, it, {
          owner: ((mode === 'buy' || mode === 'sell') && FORM_STATE.duo && keepPid2 && keepPid2 !== keepPid && it.owner === 'p2') ? 'p2' : 'p1'
        }))
      : [],
    ret: keepRet
  };
  if (keepEdit) FORM_STATE.edit = keepEdit;
  if (keepDraft) FORM_STATE._draft = keepDraft;
  renderApp();
}

function selectFormUnit(u) {
  if (u === FORM_STATE.u) return;
  FORM_STATE.u = u;
  if (!isCoinUnit(u)) FORM_STATE.goldCoin = false;
  renderTransactionFields();
  if (FORM_STATE.duo) {
    if (FORM_STATE.duoMode === 'var') renderTwoSidedCard();
    else if (typeof refreshTwoSidedCalculations === 'function') refreshTwoSidedCalculations();
  }
}

function setConvertDirection(dir) {
  const valid = ['irr2g', 'g2irr', 'irr2ag', 'ag2irr'];
  const nextDir = valid.includes(dir) ? dir : 'irr2g';
  const nextU = nextDir === 'g2irr' ? 'g' : nextDir === 'ag2irr' ? 'ag' : 'irr';
  const nextTu = nextDir === 'irr2g' ? 'g' : nextDir === 'irr2ag' ? 'ag' : 'irr';
  if (FORM_STATE.u === nextU && FORM_STATE.tu === nextTu) return;
  FORM_STATE.u = nextU;
  FORM_STATE.tu = nextTu;
  FORM_STATE.cvRef = null;
  if (FORM_STATE._draft) {
    delete FORM_STATE._draft.fq;
    delete FORM_STATE._draft.fqR;
    delete FORM_STATE._draft.fw;
    delete FORM_STATE._draft.totR;
    delete FORM_STATE._draft.rtR;
  }
  renderTransactionFields();
}

function applySavedRateToField(fieldId, unitKey) {
  const rate = LEDGER_STATE.rt && LEDGER_STATE.rt[unitKey];
  const el = byId(fieldId);
  if (!rate || !el) return;
  setMoneyInputRial(el, rate);
  recalculateFormTotals(fieldId);
}

function toggleGoldBackedCoin(on) {
  FORM_STATE.goldCoin = !!on;
  renderTransactionFields();
}

function setGoldEntryMode(x) {
  const m = byId('mz') ? +byId('mz').dataset.r || 0 : 0;
  FORM_STATE.gm = x;
  renderTransactionFields();
  if (m) {
    setMoneyInputRial(byId('mz'), m);
    if (byId('grt')) setMoneyInputRial(byId('grt'), roundMoneyByCurrency(m / getMizanDivisor()));
    updatePerGramPriceHint();
  }
  if (FORM_STATE.duo && typeof refreshTwoSidedCalculations === 'function') refreshTwoSidedCalculations();
}

function setOpeningDirection(x) {
  FORM_STATE.dir = x;
  byId('dd1').className = 'opt' + (x === 'd' ? ' on' : '');
  byId('dd2').className = 'opt' + (x === 'c' ? ' on' : '');
}

function buildTopPersonBannerHtml() {
  const m = FORM_STATE.mode;
  const role = getPrimaryPersonRoleLabel();
  const p = LEDGER_STATE.people.find(x => x.id === FORM_STATE.pid);
  const isDuo = (m === 'buy' || m === 'sell') && !!FORM_STATE.duo;
  const p2 = (m === 'tr' || isDuo) ? LEDGER_STATE.people.find(x => x.id === FORM_STATE.pid2) : null;
  const nameTxt = p ? escapeHtml(p.name) : '<small style="font-weight:600;color:var(--c)">(انتخاب نشده)</small>';
  const p2Role = m === 'buy' ? 'فروش به:' : m === 'sell' ? 'خرید از:' : (isPayTransferMode() ? 'از:' : 'به:');
  const toPart = (m === 'tr' || isDuo) && p2 ? `<span class="fhp-role" style="margin-inline-start:6px">${p2Role}</span><b class="fhp-name">${escapeHtml(p2.name)}</b>` : '';
  const isOpen = !p || !!FORM_STATE.pickOpen;
  return `<div class="fhp-main"><span class="fhp-role">${role}:</span><b class="fhp-name">${nameTxt}</b>${toPart}</div>${p ? `<button type="button" class="sm" onclick="toggleTopPersonPicker()">${isOpen ? 'بستن' : 'تغییر شخص'}</button>` : ''}`;
}

function updateTopPersonCard() {
  const el = byId('top_person_head');
  if (el) el.innerHTML = buildTopPersonBannerHtml();
  const ppWrap = byId('pp');
  if (ppWrap && FORM_STATE.step !== 1) {
    const show = !FORM_STATE.pid || !!FORM_STATE.pickOpen;
    ppWrap.className = 'fhp-pp' + (show ? ' open' : '');
  }
}

function toggleTopPersonPicker() {
  FORM_STATE.pickOpen = !FORM_STATE.pickOpen;
  renderPersonSelector('pid');
  if (FORM_STATE.pickOpen && byId('pspid')) {
    try { byId('pspid').focus(); } catch (e) {}
  }
}

function selectFormPerson(id, fieldKey) {
  fieldKey = fieldKey || 'pid';
  const prevId = FORM_STATE[fieldKey];
  FORM_STATE[fieldKey] = id;
  if (fieldKey === 'pid') FORM_STATE.pickOpen = false;
  if (fieldKey === 'pid' && FORM_STATE.mode === 'cv' && prevId !== id) {
    FORM_STATE.cvRef = null;
    if (FORM_STATE.pid) {
      const dir = pickDefaultConvertDirection(FORM_STATE.pid);
      FORM_STATE.u = dir === 'g2irr' ? 'g' : dir === 'ag2irr' ? 'ag' : 'irr';
      FORM_STATE.tu = dir === 'irr2g' ? 'g' : dir === 'irr2ag' ? 'ag' : 'irr';
    }
  }
  if (fieldKey === 'pid' && FORM_STATE.step === 1) {
    FORM_STATE.step = 2;
    renderApp();
    window.scrollTo(0, 0);
    return;
  }
  renderPersonSelector(fieldKey);
  if (fieldKey === 'pid' && FORM_STATE.mode === 'cv') renderTransactionFields();
  if (fieldKey === 'pid') renderBuyDeliveryCard();
  if (typeof updateTransferFlowBanner === 'function') updateTransferFlowBanner();
  if (typeof isMultiTrMode === 'function' && isMultiTrMode() && typeof updateMultiTrSummary === 'function') {
    updateMultiTrSummary();
  }
  if (typeof sanitizeExtraLineOwners === 'function') sanitizeExtraLineOwners();
  if (typeof renderExtraLinesSection === 'function') renderExtraLinesSection();
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function getPeoplePickerMetrics() {
  const opsByPid = {}, lastTsByPid = {}, lastIdByPid = {}, lastTradeTsByPid = {}, lastTradeIdByPid = {};
  LEDGER_STATE.tx.forEach(t => {
    if (t.void || (t.d && t.d.lg)) return;
    const s = opsByPid[t.p] || (opsByPid[t.p] = new Set());
    s.add(t.g != null ? t.g : t.id);
    if (!lastTsByPid[t.p] || t.t > lastTsByPid[t.p] || (t.t === lastTsByPid[t.p] && t.id > (lastIdByPid[t.p] || 0))) {
      lastTsByPid[t.p] = t.t;
      lastIdByPid[t.p] = t.id;
    }
    if (t.k !== 'open') {
      if (!lastTradeTsByPid[t.p] || t.t > lastTradeTsByPid[t.p] || (t.t === lastTradeTsByPid[t.p] && t.id > (lastTradeIdByPid[t.p] || 0))) {
        lastTradeTsByPid[t.p] = t.t;
        lastTradeIdByPid[t.p] = t.id;
      }
    }
  });
  const counts = {};
  Object.keys(opsByPid).forEach(pid => { counts[pid] = opsByPid[pid].size; });
  return { counts, lastTsByPid, lastIdByPid, lastTradeTsByPid, lastTradeIdByPid };
}

function buildCategorizedPeopleHtml(opts) {
  const rawQ = String(opts.query || '').trim();
  const normQ = normalizeSearchText(rawQ);
  const excludeId = opts.excludeId || 0;
  const active = LEDGER_STATE.people.filter(p => !p.arch && p.id !== excludeId);
  const metrics = getPeoplePickerMetrics();

  const renderBtn = (p, subText) => {
    const isSel = opts.selectedId === p.id;
    const pend = p.ob && p.ob.st === 'pending';
    const subParts = [];
    if (subText) subParts.push(subText);
    if (pend) subParts.push('<span class="w">(بدون اول دوره)</span>');
    return `<button type="button" class="pp-btn${isSel ? ' on' : ''}" onclick="${opts.onSelect(p.id)}"><span>${escapeHtml(p.name)}</span>${subParts.length ? `<span class="pp-btn-sub">${subParts.join(' · ')}</span>` : ''}</button>`;
  };

  if (normQ) {
    const matched = active
      .filter(p => matchesPersonQuery(p, rawQ, 'all', 'all'))
      .sort((a, b) => {
        const na = normalizeSearchText(a.name), nb = normalizeSearchText(b.name);
        const sa = na.startsWith(normQ) ? 0 : 1, sb = nb.startsWith(normQ) ? 0 : 1;
        return sa !== sb ? sa - sb : na.localeCompare(nb, 'fa');
      });
    const archived = opts.onUnarchive
      ? LEDGER_STATE.people.filter(p => p.arch && p.id !== excludeId && matchesPersonQuery(p, rawQ, 'all', 'all')).slice(0, 8)
      : [];
    const qNc = normalizeNationalCode(rawQ), qPh = normalizePhoneNumber(rawQ);
    const exactAny = LEDGER_STATE.people.some(p =>
      normalizeSearchText(p.name) === normQ ||
      (qNc && p.nc && normalizeNationalCode(p.nc) === qNc) ||
      (qPh && p.ph && normalizePhoneNumber(p.ph) === qPh)
    );
    let h = matched.length
      ? `<div class="pp-grid">${matched.map(p => renderBtn(p, getPersonRoleLabel(p.role))).join('')}</div>`
      : '<small style="display:block;padding:4px 2px">شخصی با این عبارت پیدا نشد.</small>';
    if (archived.length) {
      h += `<div class="pp-group"><div class="pp-group-hdr"><span>در بایگانی</span></div><div class="pp-grid">${archived.map(p => `<button type="button" class="pp-btn" onclick="${opts.onUnarchive(p.id)}"><span>${escapeHtml(p.name)}</span><span class="pp-btn-sub">بازگردانی و انتخاب</span></button>`).join('')}</div></div>`;
    }
    if (opts.onQuickAdd && !exactAny) {
      h += `<button type="button" class="pp-btn pri" onclick="${opts.onQuickAdd}"><span>+ افزودن «${escapeHtml(rawQ)}»</span><span class="pp-btn-sub">ثبت طرف حساب جدید</span></button>`;
    }
    return h;
  }

  const mostUsed = active
    .filter(p => (metrics.counts[p.id] || 0) > 0)
    .sort((a, b) => ((metrics.counts[b.id] || 0) - (metrics.counts[a.id] || 0)) || ((metrics.lastTsByPid[b.id] || 0) - (metrics.lastTsByPid[a.id] || 0)) || (b.id - a.id))
    .slice(0, 10);

  const recentTs = p => Math.max(metrics.lastTsByPid[p.id] || 0, (p.ob && p.ob.at) || 0, p.mt || 0);
  const recent = active
    .slice()
    .sort((a, b) => (recentTs(b) - recentTs(a)) || (b.id - a.id))
    .slice(0, 6);

  const allSorted = active
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'fa'));

  return `<div class="pp-group">
      <div class="pp-group-hdr"><span>۱. بیشترین</span><small>${mostUsed.length ? toPersianDigits(mostUsed.length) + ' شخص پرکاربرد' : ''}</small></div>
      ${mostUsed.length ? `<div class="pp-grid">${mostUsed.map(p => renderBtn(p, toPersianDigits(metrics.counts[p.id]) + ' معامله' + (getPersonRoleLabel(p.role) ? ' · ' + getPersonRoleLabel(p.role) : ''))).join('')}</div>` : '<small style="display:block;padding:2px 4px">هنوز تراکنشی ثبت نشده است.</small>'}
    </div>
    <div class="pp-group">
      <div class="pp-group-hdr"><span>۲. جدیدترین</span><small>${recent.length ? toPersianDigits(recent.length) + ' مورد اخیر' : ''}</small></div>
      ${recent.length ? `<div class="pp-grid">${recent.map(p => renderBtn(p, getPersonRoleLabel(p.role))).join('')}</div>` : '<small style="display:block;padding:2px 4px">شخصی ثبت نشده است.</small>'}
    </div>
    <div class="pp-group">
      <div class="pp-group-hdr"><span>۳. همه</span><small>${toPersianDigits(allSorted.length)} شخص</small></div>
      ${allSorted.length ? `<div class="pp-grid">${allSorted.map(p => renderBtn(p, getPersonRoleLabel(p.role))).join('')}</div>` : '<small style="display:block;padding:2px 4px">هنوز شخصی اضافه نشده است.</small>'}
    </div>`;
}

function captureFormDraft() {
  if (typeof isMultiIrrMode === 'function' && isMultiIrrMode() && typeof syncMultiItemsFromDom === 'function') {
    syncMultiItemsFromDom();
  }
  if (typeof isMultiTrMode === 'function' && isMultiTrMode() && typeof syncMultiTrItemsFromDom === 'function') {
    syncMultiTrItemsFromDom();
  }
  if (typeof isMultiGoldMode === 'function' && isMultiGoldMode() && typeof syncMeltedPiecesFromDom === 'function') {
    syncMeltedPiecesFromDom();
  }
  if (FORM_STATE.u === 'agb' && typeof syncSilverBarsFromDom === 'function') {
    syncSilverBarsFromDom();
  }
  const valOf = id => (byId(id) ? byId(id).value : undefined);
  const rialOf = id => (byId(id) ? Math.round(+byId(id).dataset.r || 0) : undefined);
  if (byId('duo_pf_pct')) FORM_STATE.pfVal = byId('duo_pf_pct').value;
  if (byId('duo_pf_amt')) FORM_STATE.pfAmtR = Math.round(+byId('duo_pf_amt').dataset.r || 0);
  if (byId('duo_tot2')) FORM_STATE.duoTotR = Math.round(+byId('duo_tot2').dataset.r || 0);
  if (byId('fp_party')) FORM_STATE.party = byId('fp_party').value;
  if (byId('ag_k')) FORM_STATE.ag_k = byId('ag_k').value;
  const prevSafePrefill = !!(FORM_STATE._draft && FORM_STATE._draft.safePrefill);
  FORM_STATE._draft = {
    fw: valOf('fw'),
    fk: valOf('fk'),
    fs: valOf('fs'),
    fl2: valOf('fl2'),
    fq: valOf('fq'),
    fqR: rialOf('fq'),
    mzR: rialOf('mz'),
    rtR: rialOf('rt'),
    totR: rialOf('tot'),
    fd: valOf('fd'),
    nt: valOf('nt'),
    fb: valOf('fb'),
    fck: valOf('fck'),
    fcd: valOf('fcd'),
    fp_party: valOf('fp_party'),
    ag_k: valOf('ag_k'),
    silverBars: Array.isArray(FORM_STATE.silverBars) ? deepClone(FORM_STATE.silverBars) : undefined,
    pendAssay: !!FORM_STATE.pendAssay
  };
  if (prevSafePrefill) FORM_STATE._draft.safePrefill = true;
}

function restoreFormDraft() {
  const dr = FORM_STATE._draft;
  if (!dr) return;
  if (dr.pendAssay !== undefined && (FORM_STATE.mode === 'recv' || FORM_STATE.mode === 'pay') && FORM_STATE.u === 'g' && !FORM_STATE.multiGold) {
    const wantPend = !!dr.pendAssay;
    if (!!FORM_STATE.pendAssay !== wantPend) {
      FORM_STATE.pendAssay = wantPend;
      renderTransactionFields();
    }
  }
  if (Array.isArray(dr.silverBars) && dr.silverBars.length) {
    FORM_STATE.silverBars = deepClone(dr.silverBars);
    if (FORM_STATE.u === 'agb' && typeof renderSilverBarsList === 'function') {
      renderSilverBarsList();
    }
  }
  const setVal = (id, v) => { if (v !== undefined && byId(id)) byId(id).value = v; };
  setVal('fw', dr.fw);
  setVal('fk', dr.fk);
  setVal('fs', dr.fs);
  setVal('fl2', dr.fl2);
  if (FORM_STATE.u === 'irr') {
    if (byId('fq') && dr.fqR) setMoneyInputRial(byId('fq'), dr.fqR);
  } else {
    setVal('fq', dr.fq);
  }
  if (dr.ag_k !== undefined) {
    FORM_STATE.ag_k = dr.ag_k;
    setVal('ag_k', dr.ag_k);
  }
  if (byId('mz') && dr.mzR) setMoneyInputRial(byId('mz'), dr.mzR);
  if (byId('rt') && dr.rtR) setMoneyInputRial(byId('rt'), dr.rtR);
  if (byId('tot') && dr.totR) setMoneyInputRial(byId('tot'), dr.totR);
  if (dr.fd !== undefined && byId('fd')) {
    byId('fd').value = dr.fd;
    updateDateInputPreview('fd');
  }
  setVal('nt', dr.nt);
  setVal('fb', dr.fb);
  setVal('fck', dr.fck);
  if (dr.fcd !== undefined && byId('fcd')) {
    byId('fcd').value = dr.fcd;
    updateDateInputPreview('fcd');
  }
  setVal('fp_party', dr.fp_party);
  if (typeof isMultiTrMode === 'function' && isMultiTrMode()) {
    if (typeof restoreMultiTrDom === 'function') restoreMultiTrDom();
    if (typeof updateMultiTrSummary === 'function') updateMultiTrSummary();
  } else if (typeof isMultiIrrMode === 'function' && isMultiIrrMode()) {
    if (typeof restoreMultiMoneyDom === 'function') restoreMultiMoneyDom();
    if (typeof updateMultiMoneySummary === 'function') updateMultiMoneySummary();
  } else if (FORM_STATE.mode === 'cv') {
    updateConvertPreview();
  } else if (isPricedTransactionMode()) {
    if (FORM_STATE.u === 'g') updatePerGramPriceHint();
    else if (isCoinUnit(FORM_STATE.u)) updateCoinWeightHint();
  } else if (FORM_STATE.u === 'g' && !isGoldWeightOnlyMode()) {
    updateMeltedEquiv750();
  } else if (FORM_STATE.u === 'ag' && !isPricedTransactionMode() && FORM_STATE.mode !== 'tr' && FORM_STATE.mode !== 'open') {
    if (typeof updateSilverPurityEquiv999 === 'function') updateSilverPurityEquiv999();
  } else if (isCoinUnit(FORM_STATE.u) && !isGoldBackedCoinMode()) {
    updateCoinWeightHint();
  }
}

function renderPersonSelector(fieldKey) {
  fieldKey = fieldKey || 'pid';
  const container = byId(fieldKey === 'pid' ? 'pp' : 'pp2');
  if (!container) return;
  const person = LEDGER_STATE.people.find(x => x.id === FORM_STATE[fieldKey]);
  const isStep1 = fieldKey === 'pid' && FORM_STATE.step === 1;
  const searchBar = `<div class="pp-search-row"><input id="ps${fieldKey}" placeholder="جستجوی نام، واحد صنفی، تماس یا کدملی…" oninput="filterFormPeopleList('${fieldKey}')"><button type="button" class="pri pp-add-btn" onclick="addQuickPersonFromForm('${fieldKey}',true)">+ شخص جدید</button></div>`;
  if (fieldKey === 'pid') {
    if (isStep1) {
      container.className = '';
      container.innerHTML = `${searchBar}<div class="pp-list step1-list" id="plpid"></div>`;
      filterFormPeopleList('pid');
      syncHostNavDepth();
      return;
    }
    const showPicker = !person || !!FORM_STATE.pickOpen;
    container.className = 'fhp-pp' + (showPicker ? ' open' : '');
    container.innerHTML = showPicker
      ? `${searchBar}<div class="pp-list pl-scroll" id="plpid"></div>`
      : '';
    if (showPicker) filterFormPeopleList('pid');
    updateTopPersonCard();
    syncHostNavDepth();
    return;
  }
  container.innerHTML = person
    ? `<div class="row"><b style="font-size:18px">${escapeHtml(person.name)}</b><button type="button" class="sm" onclick="FORM_STATE.${fieldKey}=0;renderPersonSelector('${fieldKey}')">تغییر شخص</button></div>`
    : `${searchBar}<div class="pp-list pl-scroll" id="pl${fieldKey}"></div>`;
  if (!person) filterFormPeopleList(fieldKey);
  updateTopPersonCard();
  if (typeof updateTransferFlowBanner === 'function') updateTransferFlowBanner();
  updateTwoSidedPreview();
}

function renderBuyDeliveryCard() {
  const box = byId('buy_rcv_card');
  if (!box) return;
  if (FORM_STATE.mode !== 'buy' || FORM_STATE.duo) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  box.style.display = '';
  const rcvOn = !!FORM_STATE.duoRcv;
  const sellerName = FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'فروشنده';
  box.className = 'card ' + (rcvOn ? 'rcv-ok' : 'rcv-no');
  box.innerHTML = `<div class="lbl">وضعیت دریافت جنس خریداری‌شده از ${escapeHtml(sellerName)}</div>
    <div class="cards two">
      <button type="button" class="opt${rcvOn ? ' rcv-ok-on' : ''}" onclick="setBuyDeliveryState(true)">تأیید دریافت کالا</button>
      <button type="button" class="opt${rcvOn ? '' : ' rcv-no-on'}" onclick="setBuyDeliveryState(false)">دریافت نشده (رد)</button>
    </div>
    <small class="hint">${rcvOn
      ? 'کالا تحویل گرفته شد — فروشنده در این معامله کالا را بدهکار نمی‌شود (رسید تحویل هم‌زمان ثبت می‌گردد).'
      : 'کالا هنوز دریافت نشده — فروشنده در حساب خود کالا را بدهکار می‌ماند.'}</small>`;
}

function setBuyDeliveryState(confirmed) {
  FORM_STATE.duoRcv = !!confirmed;
  renderBuyDeliveryCard();
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function setTwoSidedMode(mode) {
  const next = mode === 'var' ? 'var' : 'same';
  if ((FORM_STATE.duoMode || 'same') === next) return;
  FORM_STATE.duoMode = next;
  if (next === 'var') {
    FORM_STATE.duoVarSrc = FORM_STATE.u === 'g' ? 'mz' : 'rt';
    FORM_STATE.duoVarTotCustom = false;
  }
  renderTwoSidedCard();
}

function snapTwoSidedVarEqualValue() {
  if (!FORM_STATE.duo || FORM_STATE.duoMode !== 'var') return;
  const mainTot = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;
  FORM_STATE.duoVarTotCustom = false;
  FORM_STATE.duoVarTotR = mainTot;
  if (byId('duo_v_tot')) setMoneyInputRial(byId('duo_v_tot'), mainTot);
  const src = FORM_STATE.duoVarSrc || (FORM_STATE.u === 'g' ? 'mz' : 'rt');
  syncTwoSidedVarFields(src === 'tot' ? (FORM_STATE.u === 'g' ? 'mz' : 'rt') : src);
}

function buildTwoSidedCardHtml() {
  const m = FORM_STATE.mode;
  if (!(m === 'buy' || m === 'sell')) return '';
  const on = !!FORM_STATE.duo;
  const u = FORM_STATE.u;
  const duoMode = FORM_STATE.duoMode === 'var' ? 'var' : 'same';
  const pfMode = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
  const subTxt = m === 'buy'
    ? 'کالا را از شخص اول می‌خرید و هم‌زمان به شخص دوم می‌فروشید'
    : 'کالا را هم‌زمان از شخص دوم تأمین می‌کنید و به شخص اول می‌فروشید';
  if (!on) {
    return `<button type="button" class="duo-tog" onclick="toggleTwoSidedTrade(true)"><span><span>معامله دوطرفه (اختیاری)</span><small>${subTxt}</small></span><span class="duo-badge">خاموش</span></button>`;
  }
  const p2Lbl = m === 'buy' ? 'فروش هم‌زمان به شخص دوم (خریدار)' : 'تأمین/خرید هم‌زمان از شخص دوم (فروشنده)';
  const tot2Lbl = m === 'buy' ? 'مبلغ نهایی فروش به شخص دوم' : 'مبلغ نهایی خرید از شخص دوم';
  const srcTag = k => `<span class="duo-src-tag" id="duo_src_${k}">${pfMode === k ? '(مبنا)' : ''}</span>`;
  const varSrc = ['pct', 'mz', 'rt', 'q', 'tot'].includes(FORM_STATE.duoVarSrc) ? FORM_STATE.duoVarSrc : (u === 'g' ? 'mz' : 'rt');
  const vTag = k => `<span class="duo-src-tag" id="duo_vsrc_${k}">${varSrc === k ? '(مبنا)' : ''}</span>`;
  const rcvOn = !!FORM_STATE.duoRcv;
  const sellerNameRcv = m === 'buy'
    ? (FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'فروشنده')
    : (FORM_STATE.pid2 ? getPersonName(FORM_STATE.pid2) : 'فروشنده (شخص دوم)');

  const modeSwitchHtml = `<div style="margin-top:10px">
    <div class="lbl" style="margin-bottom:4px">نوع محاسبه معامله دوطرفه</div>
    <div class="cards two" style="margin-bottom:6px">
      <button type="button" class="opt${duoMode === 'same' ? ' on' : ''}" onclick="setTwoSidedMode('same')">هم‌مقدار (سود پولی)</button>
      <button type="button" class="opt${duoMode === 'var' ? ' on' : ''}" onclick="setTwoSidedMode('var')">مقدار و نرخ متغیر (سود وزنی / هم‌ارزش)</button>
    </div>
  </div>`;

  let calcInputsHtml = '';
  if (duoMode === 'same') {
    calcInputsHtml =
      `<div style="margin-top:6px">` +
        `<div class="lbl" style="margin-bottom:2px">تعیین سود یا مبلغ نهایی</div>` +
        `<small class="duo-calc-hint">فقط یکی از ۳ گزینه زیر را وارد کنید؛ دو گزینه دیگر و درصد سود خودکار محاسبه می‌شوند.</small>` +
        `<div class="duo" style="margin-bottom:8px">` +
          `<div class="duo-field-wrap${pfMode === 'pct' ? ' src' : ''}" id="duo_box_pct">${renderTextFieldHtml('duo_pf_pct', 'درصد سود (٪)' + srcTag('pct'), `inputmode="decimal" value="${escapeHtml(FORM_STATE.pfVal || '')}" placeholder="مثلاً ۱ یا ۱/۵" oninput="onTwoSidedFieldInput('pct')"`)}</div>` +
          `<div class="duo-field-wrap${pfMode === 'amt' ? ' src' : ''}" id="duo_box_amt">${renderMoneyFieldHtml('duo_pf_amt', 'مبلغ سود' + srcTag('amt'), `placeholder="مثلاً ۱۵۰۰۰۰۰۰"`)}</div>` +
        `</div>` +
        `<div class="duo-field-wrap${pfMode === 'tot' ? ' src' : ''}" id="duo_box_tot">${renderMoneyFieldHtml('duo_tot2', tot2Lbl + srcTag('tot'), `placeholder="مثال: ۵۰۰۰۰۰۰۰۰"`)}</div>` +
      `</div>`;
  } else {
    const uMeta = getUnitMeta(u);
    const sideVerb = m === 'buy' ? 'فروش به شخص دوم' : 'خرید از شخص دوم';
    const isCoin = isCoinUnit(u);
    const qLbl = u === 'g'
      ? `وزن طلای ${sideVerb} (گرم)`
      : isCoin
        ? `تعداد ${uMeta[1]} (${sideVerb})`
        : `مقدار ${uMeta[1]} (${sideVerb})`;
    const rtLbl = u === 'g'
      ? `قیمت هر گرم (${sideVerb})`
      : isCoin
        ? `ارزش یک ${uMeta[1]} (${sideVerb})`
        : `نرخ هر واحد ${uMeta[1]} (${sideVerb})`;
    const qInputMode = isCoin ? 'numeric' : 'decimal';
    const qPlaceholder = u === 'g' ? 'مثلاً ۱۰۱.۰۱۰' : isCoin ? 'مثلاً ۱۰' : 'مقدار';

    if (u === 'g') {
      calcInputsHtml =
        `<div style="margin-top:6px">` +
          `<div class="top" style="margin-bottom:2px"><div class="lbl" style="margin:0">مشخصات ${sideVerb}</div><button type="button" class="sm" onclick="snapTwoSidedVarEqualValue()">هم‌ارزش با معامله اول</button></div>` +
          `<small class="duo-calc-hint">درصد سود مورد نظر یا یکی از کادرهای مظنه، قیمت هر گرم، وزن یا ارزش کل را وارد کنید تا بقیه کادرها خودکار محاسبه شوند.</small>` +
          `<div class="duo-field-wrap${varSrc === 'pct' ? ' src' : ''}" id="duo_vbox_pct" style="margin-bottom:6px">${renderTextFieldHtml('duo_v_pct', 'درصد سود وزنی مورد نظر (٪)' + vTag('pct'), `inputmode="decimal" value="${escapeHtml(FORM_STATE.duoVarPct || '')}" placeholder="مثلاً ۱ یا ۱/۵" oninput="onTwoSidedVarInput('pct')"`)}</div>` +
          `<div class="duo" style="margin-bottom:6px">` +
            `<div class="duo-field-wrap${varSrc === 'mz' ? ' src' : ''}" id="duo_vbox_mz">${renderMoneyFieldHtml('duo_v_mz', 'مظنه ' + sideVerb + vTag('mz'), 'placeholder="مثلاً ۱۸۵۰۰۰۰۰۰"')}</div>` +
            `<div class="duo-field-wrap${varSrc === 'rt' ? ' src' : ''}" id="duo_vbox_rt">${renderMoneyFieldHtml('duo_v_rt', rtLbl + vTag('rt'), 'placeholder="مثلاً ۴۲۷۰۰۰۰۰"')}</div>` +
          `</div>` +
          `<div class="duo" style="margin-bottom:6px">` +
            `<div class="duo-field-wrap${varSrc === 'q' ? ' src' : ''}" id="duo_vbox_q">${renderTextFieldHtml('duo_v_q', qLbl + vTag('q'), `inputmode="${qInputMode}" value="${escapeHtml(FORM_STATE.duoVarQ || '')}" placeholder="${qPlaceholder}" oninput="formatNumericInput(this);onTwoSidedVarInput('q')"`)}</div>` +
            `<div class="duo-field-wrap${varSrc === 'tot' ? ' src' : ''}" id="duo_vbox_tot">${renderMoneyFieldHtml('duo_v_tot', 'ارزش کل ' + sideVerb + vTag('tot'), 'placeholder="پیش‌فرض: هم‌ارزش با طرف اول"')}</div>` +
          `</div>` +
        `</div>`;
    } else {
      calcInputsHtml =
        `<div style="margin-top:6px">` +
          `<div class="top" style="margin-bottom:2px"><div class="lbl" style="margin:0">مشخصات ${sideVerb}</div><button type="button" class="sm" onclick="snapTwoSidedVarEqualValue()">هم‌ارزش با معامله اول</button></div>` +
          `<small class="duo-calc-hint">با وارد کردن درصد سود مورد نظر، ${isCoin ? 'ارزش یک سکه' : 'نرخ واحد'}، تعداد/مقدار یا ارزش کل، بقیه محاسبات خودکار نمایش داده می‌شود.</small>` +
          `<div class="duo-field-wrap${varSrc === 'pct' ? ' src' : ''}" id="duo_vbox_pct" style="margin-bottom:6px">${renderTextFieldHtml('duo_v_pct', 'درصد سود مورد نظر (٪)' + vTag('pct'), `inputmode="decimal" value="${escapeHtml(FORM_STATE.duoVarPct || '')}" placeholder="مثلاً ۱ یا ۲" oninput="onTwoSidedVarInput('pct')"`)}</div>` +
          `<div class="duo" style="margin-bottom:6px">` +
            `<div class="duo-field-wrap${varSrc === 'rt' ? ' src' : ''}" id="duo_vbox_rt">${renderMoneyFieldHtml('duo_v_rt', rtLbl + vTag('rt'), 'placeholder="نرخ واحد"')}</div>` +
            `<div class="duo-field-wrap${varSrc === 'q' ? ' src' : ''}" id="duo_vbox_q">${renderTextFieldHtml('duo_v_q', qLbl + vTag('q'), `inputmode="${qInputMode}" value="${escapeHtml(FORM_STATE.duoVarQ || '')}" placeholder="${qPlaceholder}" oninput="formatNumericInput(this);onTwoSidedVarInput('q')"`)}</div>` +
          `</div>` +
          `<div class="duo-field-wrap${varSrc === 'tot' ? ' src' : ''}" id="duo_vbox_tot">${renderMoneyFieldHtml('duo_v_tot', 'ارزش کل ' + sideVerb + vTag('tot'), 'placeholder="پیش‌فرض: هم‌ارزش با طرف اول"')}</div>` +
        `</div>`;
    }
  }

  return `<button type="button" class="duo-tog on" onclick="toggleTwoSidedTrade(false)"><span><span>معامله دوطرفه فعال است</span><small>${subTxt}</small></span><span class="duo-badge">روشن</span></button>` +
    `<div style="margin-top:10px"><div class="lbl">${p2Lbl}</div><div id="pp2"></div></div>` +
    modeSwitchHtml +
    calcInputsHtml +
    `<button type="button" class="duo-rcv-tog${rcvOn ? ' on' : ''}" id="duo_rcv_btn" onclick="toggleTwoSidedDelivery()">` +
      `<span><span>تأیید دریافت کالا از <b id="duo_rcv_who">${escapeHtml(sellerNameRcv)}</b></span>` +
      `<small id="duo_rcv_sub">${rcvOn ? 'کالا تحویل گرفته شد — پس از ثبت، فروشنده کالا را بدهکار نمی‌شود' : 'در صورت تحویل کالا توسط مشتری در این معامله روشن کنید تا بدهکار کالا نباشد'}</small></span>` +
      `<span class="duo-badge" id="duo_rcv_bdg">${rcvOn ? 'دریافت شد' : 'دریافت نشده'}</span>` +
    `</button>` +
    `<div class="duo-prev" id="duo_prev"></div>`;
}

function renderTwoSidedCard() {
  const card = byId('duo_card');
  if (!card) return;
  card.className = 'card duo-card' + (FORM_STATE.duo ? ' on' : '');
  card.innerHTML = buildTwoSidedCardHtml();
  if (FORM_STATE.duo) {
    renderPersonSelector('pid2');
    if (FORM_STATE.duoMode === 'var') {
      const mainTot = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;
      if (byId('duo_v_pct') && FORM_STATE.duoVarPct) byId('duo_v_pct').value = FORM_STATE.duoVarPct;
      if (byId('duo_v_mz') && FORM_STATE.duoVarMzR) setMoneyInputRial(byId('duo_v_mz'), FORM_STATE.duoVarMzR);
      if (byId('duo_v_rt') && FORM_STATE.duoVarRtR) setMoneyInputRial(byId('duo_v_rt'), FORM_STATE.duoVarRtR);
      if (byId('duo_v_q') && FORM_STATE.duoVarQ) {
        byId('duo_v_q').value = FORM_STATE.duoVarQ;
        formatNumericInput(byId('duo_v_q'));
      }
      const initTot = FORM_STATE.duoVarTotCustom ? (+FORM_STATE.duoVarTotR || 0) : (FORM_STATE.duoVarTotR || mainTot);
      if (byId('duo_v_tot') && initTot) setMoneyInputRial(byId('duo_v_tot'), initTot);
      const src = FORM_STATE.duoVarSrc || (FORM_STATE.u === 'g' ? 'mz' : 'rt');
      syncTwoSidedVarFields(src);
    } else {
      const pfMode = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
      if (byId('duo_pf_pct') && FORM_STATE.pfVal) byId('duo_pf_pct').value = FORM_STATE.pfVal;
      if (byId('duo_pf_amt') && FORM_STATE.pfAmtR) setMoneyInputRial(byId('duo_pf_amt'), FORM_STATE.pfAmtR);
      if (byId('duo_tot2') && FORM_STATE.duoTotR) setMoneyInputRial(byId('duo_tot2'), FORM_STATE.duoTotR);
      syncTwoSidedFields(pfMode);
    }
  }
}

function toggleTwoSidedDelivery(force) {
  if (!FORM_STATE.duo || !(FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell')) return;
  FORM_STATE.duoRcv = force !== undefined ? !!force : !FORM_STATE.duoRcv;
  const rcvOn = !!FORM_STATE.duoRcv;
  const btn = byId('duo_rcv_btn');
  if (btn) btn.className = 'duo-rcv-tog' + (rcvOn ? ' on' : '');
  const sub = byId('duo_rcv_sub');
  if (sub) sub.textContent = rcvOn
    ? 'کالا تحویل گرفته شد — پس از ثبت، فروشنده کالا را بدهکار نمی‌شود'
    : 'در صورت تحویل کالا توسط مشتری در این معامله روشن کنید تا بدهکار کالا نباشد';
  const bdg = byId('duo_rcv_bdg');
  if (bdg) bdg.textContent = rcvOn ? 'تأیید شد' : 'رد / دریافت نشده';
  updateTwoSidedPreview();
}

function toggleTwoSidedTrade(on) {
  if (!(FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell')) return;
  FORM_STATE.duo = !!on;
  if (!FORM_STATE.duo && FORM_STATE.mode !== 'buy') FORM_STATE.duoRcv = false;
  if (typeof sanitizeExtraLineOwners === 'function') sanitizeExtraLineOwners();
  renderTwoSidedCard();
  renderBuyDeliveryCard();
  if (typeof renderExtraLinesSection === 'function') renderExtraLinesSection();
  updateTopPersonCard();
}

function formatTwoSidedPctValue(v) {
  if (!Number.isFinite(v)) return '';
  const r = Math.round(v * 100) / 100;
  return String(r);
}

function onTwoSidedFieldInput(src) {
  if (!FORM_STATE.duo) return;
  const key = ['pct', 'amt', 'tot'].includes(src) ? src : 'pct';
  FORM_STATE.pfMode = key;
  if (key === 'pct' && byId('duo_pf_pct')) FORM_STATE.pfVal = byId('duo_pf_pct').value;
  if (key === 'amt' && byId('duo_pf_amt')) FORM_STATE.pfAmtR = Math.round(+byId('duo_pf_amt').dataset.r || 0);
  if (key === 'tot' && byId('duo_tot2')) FORM_STATE.duoTotR = Math.round(+byId('duo_tot2').dataset.r || 0);
  syncTwoSidedFields(key);
}

function onTwoSidedVarInput(src) {
  if (!FORM_STATE.duo || FORM_STATE.duoMode !== 'var') return;
  const key = ['pct', 'mz', 'rt', 'q', 'tot'].includes(src) ? src : (FORM_STATE.u === 'g' ? 'mz' : 'rt');
  FORM_STATE.duoVarSrc = key;
  if (key === 'pct' && byId('duo_v_pct')) FORM_STATE.duoVarPct = byId('duo_v_pct').value;
  if (key === 'mz' && byId('duo_v_mz')) FORM_STATE.duoVarMzR = Math.round(+byId('duo_v_mz').dataset.r || 0);
  if (key === 'rt' && byId('duo_v_rt')) FORM_STATE.duoVarRtR = Math.round(+byId('duo_v_rt').dataset.r || 0);
  if (key === 'q' && byId('duo_v_q')) FORM_STATE.duoVarQ = byId('duo_v_q').value;
  if (key === 'tot' && byId('duo_v_tot')) {
    FORM_STATE.duoVarTotR = Math.round(+byId('duo_v_tot').dataset.r || 0);
    FORM_STATE.duoVarTotCustom = true;
  }
  syncTwoSidedVarFields(key);
}

function syncTwoSidedVarFields(skipSrc) {
  if (!FORM_STATE.duo || FORM_STATE.duoMode !== 'var') return;
  const m = FORM_STATE.mode;
  const u = FORM_STATE.u;
  const dv = getMizanDivisor();
  const dec = getUnitMeta(u)[3];
  const scale = 10 ** dec;
  const isCoin = isCoinUnit(u);
  const varSrc = ['pct', 'mz', 'rt', 'q', 'tot'].includes(FORM_STATE.duoVarSrc) ? FORM_STATE.duoVarSrc : (u === 'g' ? 'mz' : 'rt');
  ['pct', 'mz', 'rt', 'q', 'tot'].forEach(k => {
    const box = byId('duo_vbox_' + k);
    if (box) box.className = 'duo-field-wrap' + (varSrc === k ? ' src' : '');
    const tag = byId('duo_vsrc_' + k);
    if (tag) tag.textContent = varSrc === k ? '(مبنا)' : '';
  });

  const q1Data = readFormQuantityData();
  const q1v = q1Data.v || 0;
  const q1Human = q1v ? q1v / scale : 0;
  const mainTot = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;
  const pctRaw = byId('duo_v_pct') ? byId('duo_v_pct').value : (FORM_STATE.duoVarPct || '');
  const pctVal = parseNumber(pctRaw);
  let mz2 = byId('duo_v_mz') ? roundMoneyByCurrency(+byId('duo_v_mz').dataset.r || 0) : (FORM_STATE.duoVarMzR || 0);
  let rt2 = byId('duo_v_rt') ? roundMoneyByCurrency(+byId('duo_v_rt').dataset.r || 0) : (FORM_STATE.duoVarRtR || 0);
  let q2Human = byId('duo_v_q') ? parseNumber(byId('duo_v_q').value) : parseNumber(FORM_STATE.duoVarQ || '');
  let tot2 = byId('duo_v_tot') ? roundMoneyByCurrency(+byId('duo_v_tot').dataset.r || 0) : (FORM_STATE.duoVarTotR || 0);

  if (!FORM_STATE.duoVarTotCustom && mainTot > 0 && skipSrc !== 'tot') {
    tot2 = mainTot;
    if (byId('duo_v_tot')) setMoneyInputRial(byId('duo_v_tot'), tot2);
    FORM_STATE.duoVarTotR = tot2;
  }

  const setQ2 = valInt => {
    const h = valInt > 0 ? valInt / scale : 0;
    const str = h > 0 ? String(h) : '';
    if (byId('duo_v_q')) {
      byId('duo_v_q').value = str;
      if (str) formatNumericInput(byId('duo_v_q'));
    }
    FORM_STATE.duoVarQ = byId('duo_v_q') ? byId('duo_v_q').value : str;
    q2Human = h;
  };

  if (skipSrc === 'pct') {
    if (String(pctRaw).trim() !== '' && q1Human > 0 && (100 + pctVal) > 0) {
      const targetQ2Human = m === 'sell'
        ? q1Human * (1 + pctVal / 100)
        : q1Human / (1 + pctVal / 100);
      const qInt = isCoin ? Math.max(1, Math.round(targetQ2Human)) : Math.round(targetQ2Human * scale);
      setQ2(qInt);
      if (tot2 > 0 && q2Human > 0) {
        rt2 = roundMoneyByCurrency(tot2 / q2Human);
        if (byId('duo_v_rt')) setMoneyInputRial(byId('duo_v_rt'), rt2);
        FORM_STATE.duoVarRtR = rt2;
        if (u === 'g') {
          mz2 = roundMoneyByCurrency(tot2 * dv / q2Human);
          if (byId('duo_v_mz')) setMoneyInputRial(byId('duo_v_mz'), mz2);
          FORM_STATE.duoVarMzR = mz2;
        }
      }
    }
  } else if (skipSrc === 'mz' && u === 'g') {
    rt2 = mz2 > 0 ? roundMoneyByCurrency(mz2 / dv) : 0;
    if (byId('duo_v_rt')) setMoneyInputRial(byId('duo_v_rt'), rt2);
    FORM_STATE.duoVarRtR = rt2;
    if (mz2 > 0 && tot2 > 0) {
      const qInt = Math.round((tot2 * dv / mz2) * 1000);
      setQ2(qInt);
    } else if (mz2 > 0 && q2Human > 0) {
      tot2 = roundMoneyByCurrency(q2Human * mz2 / dv);
      if (byId('duo_v_tot')) setMoneyInputRial(byId('duo_v_tot'), tot2);
      FORM_STATE.duoVarTotR = tot2;
    }
  } else if (skipSrc === 'rt') {
    if (u === 'g') {
      mz2 = rt2 > 0 ? roundMoneyByCurrency(rt2 * dv) : 0;
      if (byId('duo_v_mz')) setMoneyInputRial(byId('duo_v_mz'), mz2);
      FORM_STATE.duoVarMzR = mz2;
    }
    if (rt2 > 0 && tot2 > 0) {
      if (isCoin) {
        const qInt = Math.max(0, Math.floor(tot2 / rt2 + 1e-9));
        setQ2(qInt);
        if (qInt > 0 && !FORM_STATE.duoVarTotCustom) {
          tot2 = roundMoneyByCurrency(qInt * rt2);
          if (byId('duo_v_tot')) setMoneyInputRial(byId('duo_v_tot'), tot2);
          FORM_STATE.duoVarTotR = tot2;
        }
      } else {
        const qInt = Math.round((tot2 / rt2) * scale);
        setQ2(qInt);
      }
    } else if (rt2 > 0 && q2Human > 0) {
      tot2 = roundMoneyByCurrency(q2Human * rt2);
      if (byId('duo_v_tot')) setMoneyInputRial(byId('duo_v_tot'), tot2);
      FORM_STATE.duoVarTotR = tot2;
    }
  } else if (skipSrc === 'q') {
    if (q2Human > 0) {
      if (u === 'g' && mz2 > 0) {
        tot2 = roundMoneyByCurrency(q2Human * mz2 / dv);
        if (byId('duo_v_tot')) setMoneyInputRial(byId('duo_v_tot'), tot2);
        FORM_STATE.duoVarTotR = tot2;
        FORM_STATE.duoVarTotCustom = true;
      } else if (rt2 > 0) {
        tot2 = roundMoneyByCurrency(q2Human * rt2);
        if (byId('duo_v_tot')) setMoneyInputRial(byId('duo_v_tot'), tot2);
        FORM_STATE.duoVarTotR = tot2;
        FORM_STATE.duoVarTotCustom = true;
      } else if (tot2 > 0) {
        rt2 = roundMoneyByCurrency(tot2 / q2Human);
        if (byId('duo_v_rt')) setMoneyInputRial(byId('duo_v_rt'), rt2);
        FORM_STATE.duoVarRtR = rt2;
        if (u === 'g') {
          mz2 = roundMoneyByCurrency(rt2 * dv);
          if (byId('duo_v_mz')) setMoneyInputRial(byId('duo_v_mz'), mz2);
          FORM_STATE.duoVarMzR = mz2;
        }
      }
    }
  } else if (skipSrc === 'tot') {
    if (tot2 > 0) {
      if (u === 'g' && mz2 > 0) {
        setQ2(Math.round((tot2 * dv / mz2) * 1000));
      } else if (rt2 > 0) {
        const qInt = isCoin ? Math.max(0, Math.floor(tot2 / rt2 + 1e-9)) : Math.round((tot2 / rt2) * scale);
        setQ2(qInt);
      } else if (q2Human > 0) {
        rt2 = roundMoneyByCurrency(tot2 / q2Human);
        if (byId('duo_v_rt')) setMoneyInputRial(byId('duo_v_rt'), rt2);
        FORM_STATE.duoVarRtR = rt2;
        if (u === 'g') {
          mz2 = roundMoneyByCurrency(rt2 * dv);
          if (byId('duo_v_mz')) setMoneyInputRial(byId('duo_v_mz'), mz2);
          FORM_STATE.duoVarMzR = mz2;
        }
      }
    }
  }
  if (skipSrc !== 'pct' && byId('duo_v_pct')) {
    const q2Int = Math.round(q2Human * scale);
    const buyQ = m === 'buy' ? q1v : q2Int;
    const sellQ = m === 'buy' ? q2Int : q1v;
    const effQtyPct = (q1v > 0 && q2Int > 0 && sellQ > 0) ? formatTwoSidedPctValue(((buyQ - sellQ) / sellQ) * 100) : '';
    byId('duo_v_pct').value = effQtyPct;
    FORM_STATE.duoVarPct = effQtyPct;
  }
  updateTwoSidedPreview();
}

function refreshTwoSidedCalculations() {
  if (!FORM_STATE.duo || !(FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell')) return;
  if (FORM_STATE.duoMode === 'var') {
    const src = FORM_STATE.duoVarSrc || (FORM_STATE.u === 'g' ? 'mz' : 'rt');
    syncTwoSidedVarFields(src);
    return;
  }
  const key = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
  syncTwoSidedFields(key);
}

function syncTwoSidedFields(skipSrc) {
  if (FORM_STATE.duoMode === 'var') {
    syncTwoSidedVarFields(skipSrc);
    return;
  }
  const pfMode = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
  ['pct', 'amt', 'tot'].forEach(k => {
    const box = byId('duo_box_' + k);
    if (box) box.className = 'duo-field-wrap' + (pfMode === k ? ' src' : '');
    const tag = byId('duo_src_' + k);
    if (tag) tag.textContent = pfMode === k ? '(مبنا)' : '';
  });
  const c = computeTwoSidedTrade();
  if (!c.active) { updateTwoSidedPreview(); return; }
  const isValid = c.hasDriverInput && c.mainTot > 0 && c.buyTot > 0 && c.sellTot > 0 && c.profit >= 0 && (pfMode !== 'tot' || c.tot2R > 0);

  if (skipSrc !== 'pct' && byId('duo_pf_pct')) {
    const val = isValid ? formatTwoSidedPctValue(c.effPct) : '';
    byId('duo_pf_pct').value = val;
    FORM_STATE.pfVal = val;
  }
  if (skipSrc !== 'amt' && byId('duo_pf_amt')) {
    const amt = isValid ? c.profit : 0;
    setMoneyInputRial(byId('duo_pf_amt'), amt);
    FORM_STATE.pfAmtR = amt;
  }
  if (skipSrc !== 'tot' && byId('duo_tot2')) {
    const t2 = isValid ? (c.m === 'buy' ? c.sellTot : c.buyTot) : 0;
    setMoneyInputRial(byId('duo_tot2'), t2);
    FORM_STATE.duoTotR = t2;
  }
  updateTwoSidedPreview();
}

function computeTwoSidedTrade() {
  const m = FORM_STATE.mode, u = FORM_STATE.u;
  if (!(m === 'buy' || m === 'sell') || !FORM_STATE.duo) return { active: false };
  const q = readFormQuantityData();
  const qv = q.v || 0;
  const dec = getUnitMeta(u)[3];
  const scale = 10 ** dec;
  const humanQ = qv ? (qv / scale) : 0;
  const mainTot = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;
  const mainMz = (u === 'g' && byId('mz')) ? roundMoneyByCurrency(+byId('mz').dataset.r || 0) : 0;
  const duoMode = FORM_STATE.duoMode === 'var' ? 'var' : 'same';

  if (duoMode === 'var') {
    const isCoin = isCoinUnit(u);
    const q2Raw = byId('duo_v_q') ? parseNumber(byId('duo_v_q').value) : parseNumber(FORM_STATE.duoVarQ || '');
    const q2BadInt = isCoin && q2Raw > 0 && Math.abs(q2Raw - Math.round(q2Raw)) > 1e-9;
    const q2v = Math.round(q2Raw * scale);
    const humanQ2 = q2v ? (q2v / scale) : 0;
    const tot2El = byId('duo_v_tot');
    const tot2R = tot2El ? roundMoneyByCurrency(+tot2El.dataset.r || 0) : roundMoneyByCurrency(+FORM_STATE.duoVarTotR || 0);
    const mz2El = byId('duo_v_mz');
    const mz2R = mz2El ? roundMoneyByCurrency(+mz2El.dataset.r || 0) : roundMoneyByCurrency(+FORM_STATE.duoVarMzR || 0);
    const rt2El = byId('duo_v_rt');
    const rt2R = rt2El ? roundMoneyByCurrency(+rt2El.dataset.r || 0) : roundMoneyByCurrency(+FORM_STATE.duoVarRtR || 0);

    const buyTot = m === 'buy' ? mainTot : tot2R;
    const sellTot = m === 'buy' ? tot2R : mainTot;
    const buyQ = m === 'buy' ? qv : q2v;
    const sellQ = m === 'buy' ? q2v : qv;
    const buyHumanQ = buyQ ? (buyQ / scale) : 0;
    const sellHumanQ = sellQ ? (sellQ / scale) : 0;
    const profit = sellTot - buyTot;
    const effPct = buyTot > 0 ? Math.round((profit / buyTot) * 10000) / 100 : 0;
    const qtyDiff = buyQ - sellQ;
    const qtyPct = sellQ > 0 ? Math.round((qtyDiff / sellQ) * 10000) / 100 : 0;
    const buyRate = (buyHumanQ && buyTot > 0) ? Math.round(buyTot / buyHumanQ) : (m === 'sell' ? rt2R : 0);
    const sellRate = (sellHumanQ && sellTot > 0) ? Math.round(sellTot / sellHumanQ) : (m === 'buy' ? rt2R : 0);
    const buyMz = u === 'g' ? (m === 'buy' ? mainMz : (mz2R || (buyHumanQ && buyTot > 0 ? roundMoneyByCurrency(buyTot * getMizanDivisor() / buyHumanQ) : 0))) : 0;
    const sellMz = u === 'g' ? (m === 'sell' ? mainMz : (mz2R || (sellHumanQ && sellTot > 0 ? roundMoneyByCurrency(sellTot * getMizanDivisor() / sellHumanQ) : 0))) : 0;
    const coinW = isCoin ? (LEDGER_STATE.cw[u] || 0) : 0;
    const buyWt = isCoin ? Math.round(buyHumanQ * coinW * 1000) / 1000 : null;
    const sellWt = isCoin ? Math.round(sellHumanQ * coinW * 1000) / 1000 : null;
    return {
      active: true, duoMode: 'var', m, u, q, qv, q2v, q2BadInt, mainTot,
      pfMode: 'var', pct: 0, pfAmtR: 0, tot2R, hasDriverInput: q2v > 0 && tot2R > 0,
      buyTot, sellTot, buyQ, sellQ, buyHumanQ, sellHumanQ, buyWt, sellWt,
      profit, effPct, qtyDiff, qtyPct, buyRate, sellRate, buyMz, sellMz
    };
  }

  const pfMode = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
  const pctRaw = byId('duo_pf_pct') ? byId('duo_pf_pct').value : (FORM_STATE.pfVal || '');
  const pct = parseNumber(pctRaw);
  const pfAmtEl = byId('duo_pf_amt');
  const pfAmtR = pfAmtEl ? roundMoneyByCurrency(+pfAmtEl.dataset.r || 0) : roundMoneyByCurrency(+FORM_STATE.pfAmtR || 0);
  const tot2El = byId('duo_tot2');
  const tot2R = tot2El ? roundMoneyByCurrency(+tot2El.dataset.r || 0) : roundMoneyByCurrency(+FORM_STATE.duoTotR || 0);

  const hasDriverInput = pfMode === 'pct'
    ? String(pctRaw).trim() !== ''
    : pfMode === 'amt'
      ? (pfAmtEl ? String(pfAmtEl.value || '').trim() !== '' : pfAmtR > 0)
      : tot2R > 0;

  let buyTot = 0, sellTot = 0, profit = 0;
  if (m === 'buy') {
    buyTot = mainTot;
    if (pfMode === 'tot') {
      sellTot = tot2R;
      profit = tot2R > 0 ? (sellTot - buyTot) : 0;
    } else if (pfMode === 'amt') {
      profit = pfAmtR;
      sellTot = buyTot + profit;
    } else {
      profit = roundMoneyByCurrency(buyTot * pct / 100);
      sellTot = buyTot + profit;
    }
  } else {
    sellTot = mainTot;
    if (pfMode === 'tot') {
      buyTot = tot2R;
      profit = tot2R > 0 ? (sellTot - buyTot) : 0;
    } else if (pfMode === 'amt') {
      profit = pfAmtR;
      buyTot = sellTot - profit;
    } else {
      buyTot = (100 + pct) > 0 ? roundMoneyByCurrency(sellTot / (1 + pct / 100)) : 0;
      profit = sellTot - buyTot;
    }
  }
  const effPct = buyTot > 0 ? Math.round((profit / buyTot) * 10000) / 100 : 0;
  const buyRate = (humanQ && buyTot > 0) ? Math.round(buyTot / humanQ) : 0;
  const sellRate = (humanQ && sellTot > 0) ? Math.round(sellTot / humanQ) : 0;
  const buyMz = (u === 'g' && humanQ && buyTot > 0) ? (m === 'buy' && mainMz ? mainMz : roundMoneyByCurrency(buyTot * getMizanDivisor() / humanQ)) : 0;
  const sellMz = (u === 'g' && humanQ && sellTot > 0) ? (m === 'sell' && mainMz ? mainMz : roundMoneyByCurrency(sellTot * getMizanDivisor() / humanQ)) : 0;
  return {
    active: true, duoMode: 'same', m, u, q, qv, q2v: qv, q2BadInt: false, mainTot,
    pfMode, pct, pfAmtR, tot2R, hasDriverInput,
    buyTot, sellTot, buyQ: qv, sellQ: qv, buyHumanQ: humanQ, sellHumanQ: humanQ, buyWt: q.wt, sellWt: q.wt,
    profit, effPct, qtyDiff: 0, qtyPct: 0, buyRate, sellRate, buyMz, sellMz
  };
}

function updateTwoSidedPreview() {
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
  const sellerNameRcv = FORM_STATE.mode === 'buy'
    ? (FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'فروشنده')
    : (FORM_STATE.pid2 ? getPersonName(FORM_STATE.pid2) : 'فروشنده (شخص دوم)');
  if (byId('duo_rcv_who')) byId('duo_rcv_who').textContent = sellerNameRcv;
  const box = byId('duo_prev');
  if (!box) return;
  const c = computeTwoSidedTrade();
  if (!c.active) { box.innerHTML = ''; return; }
  const sellerName = c.m === 'buy' ? getPersonName(FORM_STATE.pid) : (FORM_STATE.pid2 ? getPersonName(FORM_STATE.pid2) : 'انتخاب نشده');
  const buyerName = c.m === 'buy' ? (FORM_STATE.pid2 ? getPersonName(FORM_STATE.pid2) : 'انتخاب نشده') : getPersonName(FORM_STATE.pid);
  if (!c.mainTot || !c.qv) {
    box.innerHTML = '<small>مقدار و مبلغ یا مظنه معامله اول را وارد کنید تا حساب خرید، فروش و سود دوطرفه محاسبه شود.</small>';
    return;
  }

  const rateLbl = c.u === 'g'
    ? (mz, rt) => mz ? ` <small>(مظنه ${formatUnitAmount(mz, 'irr')}${rt ? ' · گرمی ' + formatUnitAmount(rt, 'irr') : ''})</small>` : ''
    : (mz, rt) => rt ? ` <small>(نرخ ${formatUnitAmount(rt, 'irr')})</small>` : '';
  const rcvRow = FORM_STATE.duoRcv
    ? `<div class="duo-prev-row"><span>تحویل کالا از <b>${escapeHtml(sellerName)}</b>:</span><span class="num"><b class="d">تأیید شد — مانده کالا ۰ (بدهکار کالا نیست)</b></span></div>`
    : '';

  if (c.duoMode === 'var') {
    if (c.q2BadInt) {
      box.innerHTML = '<b class="c" style="font-size:13px">تعداد سکه طرف دوم باید عدد صحیح باشد.</b>';
      return;
    }
    if (!c.q2v || !c.tot2R) {
      box.innerHTML = '<small>یکی از فیلدهای نرخ، مظنه، مقدار یا ارزش کل طرف دوم را وارد کنید تا مقدار دریافتی و سود محاسبه شود.</small>';
      return;
    }
    const fmtSign = n => n > 0 ? '+' : (n < 0 ? '−' : '');
    const qtyProfitRow = c.qtyDiff !== 0
      ? `<div class="duo-prev-row"><span>${c.qtyDiff > 0 ? (c.u === 'g' ? 'سود وزنی شما' : 'سود کالایی شما') : (c.u === 'g' ? 'کسری وزنی' : 'کسری کالایی')}:</span><span class="num"><b class="${c.qtyDiff > 0 ? 'd' : 'c'}">${fmtSign(c.qtyDiff)}${formatUnitAmount(c.qtyDiff, c.u)}</b> <small>(${fmtSign(c.qtyPct)}${Math.abs(c.qtyPct).toLocaleString('fa-IR', { maximumFractionDigits: 2 })}٪)</small></span></div>`
      : '';
    const moneyProfitRow = (c.profit !== 0 || c.qtyDiff === 0)
      ? `<div class="duo-prev-row"><span>${c.profit >= 0 ? 'سود پولی شما' : 'اختلاف پولی (پرداختی)'}:</span><span class="num"><b class="${c.profit > 0 ? 'd' : (c.profit < 0 ? 'c' : '')}">${fmtSign(c.profit)}${formatUnitAmount(c.profit, 'irr')}</b> <small>(${fmtSign(c.effPct)}${Math.abs(c.effPct).toLocaleString('fa-IR', { maximumFractionDigits: 2 })}٪)</small></span></div>`
      : '';
    box.innerHTML =
      `<div class="lbl" style="margin-bottom:4px">پیش‌نمایش ثبت معامله دوطرفه (مقدار و نرخ متغیر)</div>` +
      `<div class="duo-prev-row"><span>خرید از <b>${escapeHtml(sellerName)}</b>:</span><span class="num"><b>${formatUnitAmount(c.buyQ, c.u)}</b> · <b class="c">${formatUnitAmount(c.buyTot, 'irr')}</b>${rateLbl(c.buyMz, c.buyRate)}</span></div>` +
      rcvRow +
      `<div class="duo-prev-row"><span>فروش به <b>${escapeHtml(buyerName)}</b>:</span><span class="num"><b>${formatUnitAmount(c.sellQ, c.u)}</b> · <b class="d">${formatUnitAmount(c.sellTot, 'irr')}</b>${rateLbl(c.sellMz, c.sellRate)}</span></div>` +
      qtyProfitRow +
      moneyProfitRow;
    return;
  }

  if (c.pfMode === 'tot' && !c.tot2R) {
    box.innerHTML = `<small>${c.m === 'buy' ? 'مبلغ نهایی فروش به شخص دوم' : 'مبلغ نهایی خرید از شخص دوم'} (یا درصد/مبلغ سود) را وارد کنید تا حساب و درصد سود محاسبه شود.</small>`;
    return;
  }
  const bad = c.mainTot > 0 && (c.buyTot <= 0 || c.sellTot <= 0 || c.profit < 0);
  if (bad) {
    const errTxt = c.pfMode === 'tot'
      ? (c.m === 'buy' ? 'مبلغ نهایی فروش نباید کمتر از مبلغ خرید باشد.' : 'مبلغ نهایی خرید باید مثبت و حداکثر برابر مبلغ فروش باشد.')
      : 'مقدار سود نامعتبر است (مبلغ خرید نباید صفر یا منفی شود).';
    box.innerHTML = `<b class="c" style="font-size:13px">${errTxt}</b>`;
    return;
  }
  box.innerHTML =
    `<div class="lbl" style="margin-bottom:4px">پیش‌نمایش ثبت معامله دوطرفه (هم‌مقدار)</div>` +
    `<div class="duo-prev-row"><span>خرید از <b>${escapeHtml(sellerName)}</b>:</span><span class="num"><b>${formatUnitAmount(c.buyQ, c.u)}</b> · <b class="c">${formatUnitAmount(c.buyTot, 'irr')}</b>${rateLbl(c.buyMz, c.buyRate)}</span></div>` +
    rcvRow +
    `<div class="duo-prev-row"><span>فروش به <b>${escapeHtml(buyerName)}</b>:</span><span class="num"><b>${formatUnitAmount(c.sellQ, c.u)}</b> · <b class="d">${formatUnitAmount(c.sellTot, 'irr')}</b>${rateLbl(c.sellMz, c.sellRate)}</span></div>` +
    `<div class="duo-prev-row"><span>سود پولی شما:</span><span class="num"><b style="color:var(--ac)">${formatUnitAmount(c.profit, 'irr')}</b> <small>(${c.effPct.toLocaleString('fa-IR', { maximumFractionDigits: 2 })}٪)</small></span></div>`;
}

function unarchiveAndSelectPerson(id, fieldKey) {
  const person = LEDGER_STATE.people.find(x => x.id === id);
  if (!person) return;
  person.arch = 0;
  person.mt = Date.now();
  appendAuditLog('بازگردانی از بایگانی ' + person.name);
  saveLedger();
  selectFormPerson(id, fieldKey);
}

function filterFormPeopleList(fieldKey) {
  fieldKey = fieldKey || 'pid';
  const el = byId('pl' + fieldKey);
  if (!el) return;
  const rawQ = byId('ps' + fieldKey) ? byId('ps' + fieldKey).value : '';
  el.innerHTML = buildCategorizedPeopleHtml({
    query: rawQ,
    selectedId: FORM_STATE[fieldKey],
    excludeId: fieldKey === 'pid2' ? FORM_STATE.pid : 0,
    onSelect: id => `selectFormPerson(${id},'${fieldKey}')`,
    onUnarchive: id => `unarchiveAndSelectPerson(${id},'${fieldKey}')`,
    onQuickAdd: `addQuickPersonFromForm('${fieldKey}')`
  });
}

function addQuickPersonFromForm(fieldKey, allowEmpty) {
  fieldKey = fieldKey || 'pid';
  const name = (byId('ps' + fieldKey) ? byId('ps' + fieldKey).value : '').trim();
  if (!name && !allowEmpty) return;
  if (FORM_STATE.step === 2) captureFormDraft();
  const keepStep1Draft = !!(FORM_STATE.step === 1 && FORM_STATE._draft);
  if (name) {
    const ex = LEDGER_STATE.people.find(p => normalizeSearchText(p.name) === normalizeSearchText(name));
    if (ex) {
      if (ex.arch) {
        if (!keepStep1Draft) delete FORM_STATE._draft;
        return unarchiveAndSelectPerson(ex.id, fieldKey);
      }
      if (ex.ob && ex.ob.st === 'pending') {
        const snap = deepClone(FORM_STATE);
        snap[fieldKey] = ex.id;
        if (snap.pid && snap.step === 1) snap.step = 2;
        return openOpeningBalanceView(ex.id, 'form', snap, fieldKey);
      }
      if (!keepStep1Draft) delete FORM_STATE._draft;
      return selectFormPerson(ex.id, fieldKey);
    }
  }
  openNewPerson(name, 'form', deepClone(FORM_STATE), fieldKey);
}

function renderPaymentMethodFields() {
  const e = byId('pmx');
  if (!e) return;
  if (!(FORM_STATE.mode === 'recv' || FORM_STATE.mode === 'pay')) {
    e.innerHTML = '';
    return;
  }
  const activePm = normalizePaymentMethod(FORM_STATE.pm || 'نقد');
  FORM_STATE.pm = activePm;
  const prevCheckNum = byId('fck') ? byId('fck').value : '';
  const prevCheckDate = byId('fcd') ? byId('fcd').value : '';
  const methodTitle = FORM_STATE.mode === 'recv' ? 'روش دریافت' : 'روش پرداخت';
  e.innerHTML = `<h3 style="margin-top:12px">${methodTitle}</h3><div class="cards">${
    PAYMENT_METHODS.map(x => `<button type="button" class="chip${activePm === x ? ' on' : ''}" onclick="FORM_STATE.pm='${x}';renderPaymentMethodFields()">${x}</button>`).join('')
  }</div>` + (activePm === 'چک'
    ? `<div class="row">${renderTextFieldHtml('fck', 'شماره چک', '', '')}${renderDateFieldHtml('fcd', 'سررسید چک (شمسی) *', '')}</div><div class="lbl" style="margin-top:6px">زمان نشستن در حساب</div><div class="cards two"><button type="button" class="chip${FORM_STATE.cm === 'clear' ? '' : ' on'}" onclick="FORM_STATE.cm='now';renderPaymentMethodFields()">هنگام ثبت</button><button type="button" class="chip${FORM_STATE.cm === 'clear' ? ' on' : ''}" onclick="FORM_STATE.cm='clear';renderPaymentMethodFields()">پس از وصول</button></div>`
    : '');
  if (activePm === 'چک') {
    if (byId('fck')) byId('fck').value = prevCheckNum;
    if (byId('fcd')) { byId('fcd').value = prevCheckDate; updateDateInputPreview('fcd'); }
  }
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function initConvertSourceBalance() {
  const bv = byId('cv_bals'), un = byId('cv_untouched'), rf = byId('cv_refs'), h = byId('cvh');
  const dir = getConvertDirection();
  const isSilver = isSilverConvertDir(dir);
  const u = (dir === 'g2irr' || dir === 'ag2irr') ? (isSilver ? 'ag' : 'g') : 'irr';
  if (!FORM_STATE.pid) {
    if (bv) bv.innerHTML = '';
    if (un) un.innerHTML = '';
    if (rf) rf.innerHTML = '';
    if (h) h.textContent = '';
    updateConvertPreview();
    return;
  }

  const bIrr = getConvertSourceBalance('irr');
  const bGold = getConvertSourceBalance('g');
  const bAg = getConvertSourceBalance('ag');
  const fmtSigned = (v, uk) => !v ? '۰ (تسویه)' : `${formatUnitAmount(v, uk)} (${formatBalanceDirection(v)})`;
  if (bv) {
    bv.innerHTML = `<div class="cv-bals-grid">
      <button type="button" class="cv-bal-pill${dir === 'irr2g' || dir === 'irr2ag' ? ' act' : ''}" onclick="setConvertDirection('${isSilver ? 'irr2ag' : 'irr2g'}')">
        <small>مانده پولی (${getCurrencyName()})</small>
        <b class="num ${bIrr > 0 ? 'd' : bIrr < 0 ? 'c' : ''}">${fmtSigned(bIrr, 'irr')}</b>
      </button>
      <button type="button" class="cv-bal-pill${dir === 'g2irr' ? ' act' : ''}" onclick="setConvertDirection('g2irr')">
        <small>مانده طلای ۷۵۰ (آبشده)</small>
        <b class="num ${bGold > 0 ? 'd' : bGold < 0 ? 'c' : ''}">${fmtSigned(bGold, 'g')}</b>
      </button>
      ${(bAg || isSilver) ? `<button type="button" class="cv-bal-pill${dir === 'ag2irr' ? ' act' : ''}" onclick="setConvertDirection('ag2irr')">
        <small>مانده نقره ۹۹۹</small>
        <b class="num ${bAg > 0 ? 'd' : bAg < 0 ? 'c' : ''}">${fmtSigned(bAg, 'ag')}</b>
      </button>` : ''}
    </div>`;
  }

  if (un) {
    const activeMetal = isSilver ? 'ag' : 'g';
    const others = LEDGER_STATE.units
      .filter(a => a[0] !== 'irr' && a[0] !== activeMetal)
      .map(a => ({ u: a[0], name: a[1], v: getConvertSourceBalance(a[0]) }))
      .filter(x => !!x.v);
    un.innerHTML = others.length
      ? `<div class="cv-untouched"><b>سایر مانده‌ها (در این تبدیل دست‌نخورده باقی می‌مانند):</b><br>${others.map(x => `<span class="num ${x.v > 0 ? 'd' : 'c'}">${escapeHtml(x.name)}: ${formatUnitAmount(x.v, x.u)} (${formatBalanceDirection(x.v)})</span>`).join(' · ')}</div>`
      : '';
  }

  if (rf) {
    const obs = getConvertOpenObligations(FORM_STATE.pid, u);
    const activeId = FORM_STATE.cvRef ? FORM_STATE.cvRef.id : 0;
    rf.innerHTML = obs.length
      ? `<div class="lbl" style="margin-bottom:4px">معاملات باز قابل تبدیل با این مانده (برای انتخاب لمس کنید)</div><div class="cv-refs">${obs.map(o => `<button type="button" class="cv-ref-chip${activeId === o.id ? ' on' : ''}" data-txid="${o.id}" onclick="selectConvertObligation(${o.id},${o.r},${o.g},'${escapeHtml(o.doc)}')"><span>سند ${escapeHtml(o.doc)} · ${escapeHtml(o.summary)}</span><b class="num">${formatUnitAmount(o.r, u)}</b></button>`).join('')}</div>`
      : '';
  }

  const b = getConvertSourceBalance(u);
  if (h) {
    h.textContent = b
      ? `مانده فعلی ${getUnitMeta(u)[1]}: ${formatUnitAmount(b, u)} (${formatBalanceDirection(b)})`
      : `این شخص در حال حاضر مانده‌ای در «${getUnitMeta(u)[1]}» ندارد.`;
  }
  if (!b) { updateConvertPreview(); return; }

  if (u === 'irr') {
    if (byId('fq') && !+byId('fq').dataset.r) setMoneyInputRial(byId('fq'), Math.abs(b));
    recalculateFormTotals('fq');
  } else {
    const fwEl = byId('fw');
    if (fwEl && !fwEl.value) {
      fwEl.value = String(Math.abs(b) / 1000);
      formatNumericInput(fwEl);
    }
    recalculateFormTotals('fw');
  }
}

function buildExternalPartyFieldHtml() {
  if (!(FORM_STATE.mode === 'recv' || FORM_STATE.mode === 'pay') || FORM_STATE.u === 'irr') return '';
  const lbl = FORM_STATE.mode === 'recv' ? 'از:' : 'به:';
  const ph = FORM_STATE.mode === 'recv' ? 'نام شخص یا تحویل‌دهنده' : 'نام شخص یا تحویل‌گیرنده';
  const opts = LEDGER_STATE.people.filter(p => !p.arch).map(p => `<option value="${escapeHtml(p.name)}"></option>`).join('');
  return renderTextFieldHtml('fp_party', lbl, `list="dl_people" value="${escapeHtml(FORM_STATE.party || '')}" placeholder="${ph}" oninput="FORM_STATE.party=this.value"`, '') +
    `<datalist id="dl_people">${opts}</datalist>`;
}

function buildBabatPeopleDatalistHtml() {
  const opts = LEDGER_STATE.people.filter(p => !p.arch).map(p => `<option value="${escapeHtml(p.name)}"></option>`).join('');
  return `<datalist id="dl_babat_people">${opts}</datalist>`;
}

function renderCvRateFieldHtml(fieldId, label, unitKey) {
  const saved = LEDGER_STATE.rt && LEDGER_STATE.rt[unitKey];
  const btn = saved
    ? `<button type="button" class="sm" style="margin:2px 0 4px" onclick="applySavedRateToField('${fieldId}','${unitKey}')">نرخ روز ثبت‌شده: ${formatUnitAmount(saved, 'irr')}</button>`
    : '';
  return `<div>${renderMoneyFieldHtml(fieldId, label)}${btn}</div>`;
}

const isMultiIrrMode = () => !!(FORM_STATE.multiIrr && FORM_STATE.u === 'irr' && (FORM_STATE.mode === 'recv' || FORM_STATE.mode === 'pay'));

function createEmptyMultiMoneyItem(seed) {
  const src = seed || {};
  return {
    amtR: Math.round(+src.amtR || 0),
    pm: normalizePaymentMethod(src.pm || FORM_STATE.multiDefPm || FORM_STATE.pm || 'حواله بانکی'),
    cm: src.cm === 'clear' ? 'clear' : 'now',
    b: String(src.b != null ? src.b : (FORM_STATE.multiDefB || '')),
    ck: String(src.ck || ''),
    cd: String(src.cd || ''),
    origCdTs: src.origCdTs || 0,
    origCl: src.origCl || 0,
    origPend: !!src.origPend,
    bn: src.bn || 0
  };
}

function ensureMultiMoneyItems() {
  if (!Array.isArray(FORM_STATE.multiItems) || !FORM_STATE.multiItems.length) {
    FORM_STATE.multiItems = [createEmptyMultiMoneyItem()];
  }
  return FORM_STATE.multiItems;
}

function syncMultiItemsFromDom() {
  if (!Array.isArray(FORM_STATE.multiItems)) return;
  if (byId('mi_def_b')) FORM_STATE.multiDefB = byId('mi_def_b').value;
  FORM_STATE.multiItems.forEach((it, idx) => {
    const qEl = byId('mi_q_' + idx);
    if (qEl) {
      it.overMax = qEl.dataset && qEl.dataset.overMax === '1';
      it.amtR = it.overMax ? 0 : Math.round(+qEl.dataset.r || 0);
    }
    const bEl = byId('mi_b_' + idx);
    if (bEl) it.b = bEl.value;
    const ckEl = byId('mi_ck_' + idx);
    if (ckEl) it.ck = ckEl.value;
    const cdEl = byId('mi_cd_' + idx);
    if (cdEl) it.cd = cdEl.value;
  });
}

function restoreMultiMoneyDom() {
  const items = ensureMultiMoneyItems();
  if (byId('mi_def_b')) byId('mi_def_b').value = FORM_STATE.multiDefB || '';
  items.forEach((it, idx) => {
    const qEl = byId('mi_q_' + idx);
    if (qEl) {
      if (it.amtR > 0) setMoneyInputRial(qEl, it.amtR);
      else {
        qEl.value = '';
        qEl.dataset.r = '0';
        delete qEl.dataset.overMax;
        updateMoneyWordsHint(qEl);
      }
    }
    const bEl = byId('mi_b_' + idx);
    if (bEl) bEl.value = it.b || '';
    if (normalizePaymentMethod(it.pm) === 'چک') {
      const ckEl = byId('mi_ck_' + idx);
      if (ckEl) ckEl.value = it.ck || '';
      const cdEl = byId('mi_cd_' + idx);
      if (cdEl) {
        cdEl.value = it.cd || '';
        updateDateInputPreview('mi_cd_' + idx);
      }
    }
  });
}

function onMultiMoneyInput(el) {
  if (!el || !el.id || !el.id.startsWith('mi_q_')) return;
  const idx = +el.id.slice(5);
  const items = ensureMultiMoneyItems();
  if (items[idx]) {
    items[idx].overMax = !!(el.dataset && el.dataset.overMax === '1');
    items[idx].amtR = items[idx].overMax ? 0 : Math.round(+el.dataset.r || 0);
  }
  updateMultiMoneySummary();
}

function onMultiMoneyBabatInput(idx, el) {
  const items = ensureMultiMoneyItems();
  if (items[idx] && el) items[idx].b = el.value;
  updateMultiMoneySummary();
}

function updateMultiMoneySummary() {
  const box = byId('multi_irr_sum');
  if (!box) return;
  const items = ensureMultiMoneyItems();
  const m = FORM_STATE.mode === 'pay' ? 'pay' : 'recv';
  let totalR = 0;
  let effR = 0;
  let pendR = 0;
  let pendCount = 0;
  let filledCount = 0;
  let hasOverMax = false;
  const peopleOrder = [];
  const peopleMap = {};

  items.forEach((it, idx) => {
    const qEl = byId('mi_q_' + idx);
    const isOver = qEl ? (qEl.dataset && qEl.dataset.overMax === '1') : !!it.overMax;
    if (isOver) hasOverMax = true;
    const amt = qEl ? (isOver ? 0 : Math.round(+qEl.dataset.r || 0)) : Math.round(+it.amtR || 0);
    if (amt > 0) {
      filledCount += 1;
      totalR += amt;
      if (normalizePaymentMethod(it.pm) === 'چک' && it.cm === 'clear') {
        pendR += amt;
        pendCount += 1;
      } else {
        effR += amt;
      }
      const bEl = byId('mi_b_' + idx);
      const rawB = String(bEl ? bEl.value : (it.b || '')).trim().replace(/\s+/g, ' ');
      const bKey = rawB || '__unnamed__';
      if (!peopleMap[bKey]) {
        peopleMap[bKey] = { label: rawB || 'بدون نام (عمومی)', named: !!rawB, count: 0, total: 0, values: [] };
        peopleOrder.push(bKey);
      }
      peopleMap[bKey].count += 1;
      peopleMap[bKey].total += amt;
      peopleMap[bKey].values.push(amt);
    }
  });

  const isToman = LEDGER_STATE.cur === 'irt';
  const wordsNum = isToman ? totalR : Math.floor(totalR / 10);
  const wordsTxt = wordsNum >= 1 ? numberToPersianWords(wordsNum) + (isToman ? ' ریال' : ' تومان') : '';
  const totalCls = m === 'pay' ? 'c' : 'd';
  const verbLbl = m === 'pay' ? 'مجموع ارزش پرداختی' : 'مجموع ارزش دریافتی';
  const countTxt = `${toPersianDigits(filledCount)} مورد دارای مبلغ از ${toPersianDigits(items.length)} ردیف`;
  const pendLine = pendCount > 0
    ? `<div class="mi-sum-sub"><small>مؤثر در حساب همین الان: <b class="num">${formatUnitAmount(effR, 'irr')}</b> · چک معلق (${toPersianDigits(pendCount)} فقره): <b class="num w">${formatUnitAmount(pendR, 'irr')}</b></small></div>`
    : '';
  const peopleGroups = peopleOrder.map(k => peopleMap[k]);
  const peopleHtml = peopleGroups.some(g => g.named)
    ? `<div class="mi-sum-sub mi-sum-people"><small class="mi-sum-people-ttl">تفکیک به نام اشخاص (${toPersianDigits(peopleGroups.length)} گروه):</small>${peopleGroups.map(g => {
        const itemsTxt = g.values.length > 1 ? ` <span class="mut">(${g.values.map(v => formatUnitAmount(v, 'irr')).join(' + ')})</span>` : '';
        return `<div class="mi-sum-person"><span><b>${escapeHtml(g.label)}</b> <small class="num">(${toPersianDigits(g.count)} مورد)</small></span><b class="num ${totalCls}">${formatUnitAmount(g.total, 'irr')}${itemsTxt}</b></div>`;
      }).join('')}</div>`
    : '';
  const warnLine = hasOverMax || totalR > MAX_SAFE_MONEY_RIAL
    ? `<div class="mi-sum-sub"><small class="c">مجموع یا یکی از ردیف‌ها از سقف مجاز محاسبات ایمن بیشتر است.</small></div>`
    : '';

  box.innerHTML = `<div class="mi-sum-top">
      <div class="mi-sum-lbl"><span>${verbLbl}</span><small class="num">${countTxt}</small></div>
      <b class="mi-sum-val num ${totalR > 0 ? totalCls : ''}">${formatUnitAmount(totalR, 'irr')}</b>
    </div>
    <small class="wd" style="min-height:1.5em;margin-top:2px">${escapeHtml(wordsTxt)}</small>
    ${pendLine}${peopleHtml}${warnLine}`;
  const stickyEl = byId('mi_sticky_sum');
  if (stickyEl) {
    stickyEl.innerHTML = `<span class="num">${toPersianDigits(filledCount)} / ${toPersianDigits(items.length)} ردیف</span><b class="num ${totalR > 0 ? totalCls : ''}">${formatUnitAmount(totalR, 'irr')}</b>`;
  }
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

const MULTI_COLLAPSED_MI = {};
const MULTI_COLLAPSED_MTR = {};

function toggleMultiCardCollapse(kind, idx) {
  const map = kind === 'mtr' ? MULTI_COLLAPSED_MTR : MULTI_COLLAPSED_MI;
  map[idx] = !map[idx];
  const card = byId((kind === 'mtr' ? 'mtr_card_' : 'mi_card_') + idx);
  if (card) card.classList.toggle('collapsed', !!map[idx]);
  const btn = byId((kind === 'mtr' ? 'mtr_col_' : 'mi_col_') + idx);
  if (btn) btn.textContent = map[idx] ? 'باز کردن' : 'جمع‌کردن';
}

function toggleAllMultiCardsCollapse(kind, collapse) {
  const map = kind === 'mtr' ? MULTI_COLLAPSED_MTR : MULTI_COLLAPSED_MI;
  const items = kind === 'mtr' ? ensureMultiTrItems() : ensureMultiMoneyItems();
  items.forEach((_, idx) => { map[idx] = !!collapse; });
  if (kind === 'mtr') renderMultiTrList();
  else renderMultiMoneyList();
}

function onMultiRowEnter(ev, prefix, idx) {
  if (!ev || ev.key !== 'Enter') return;
  const nextEl = byId(prefix + (idx + 1));
  if (nextEl) {
    ev.preventDefault();
    try { nextEl.focus(); } catch (e) {}
  }
}

function buildMultiMoneyListHtml() {
  const items = ensureMultiMoneyItems();
  return items.map((it, idx) => {
    const activePm = normalizePaymentMethod(it.pm || 'حواله بانکی');
    const checkHtml = activePm === 'چک'
      ? `<div class="row" style="margin-top:4px">${renderTextFieldHtml('mi_ck_' + idx, 'شماره چک', `value="${escapeHtml(it.ck || '')}" placeholder="شماره چک"`, '')}${renderDateFieldHtml('mi_cd_' + idx, 'سررسید چک (شمسی) *', it.cd || '')}</div>
         <div class="lbl" style="margin-top:4px;font-size:12px">زمان نشستن در حساب</div>
         <div class="cards two" style="margin-bottom:4px">
           <button type="button" class="chip${it.cm === 'clear' ? '' : ' on'}" onclick="setMultiItemCm(${idx},'now')">هنگام ثبت</button>
           <button type="button" class="chip${it.cm === 'clear' ? ' on' : ''}" onclick="setMultiItemCm(${idx},'clear')">پس از وصول</button>
         </div>`
      : '';
    const isPayMode = FORM_STATE.mode === 'pay';
    const bLbl = isPayMode ? 'بابت (نام مشتری گذری / دریافت‌کننده — اختیاری)' : 'بابت (نام دریافت‌کننده پول / مشتری گذری — اختیاری)';
    const bPh = isPayMode ? 'نام مشتری گذری او یا دریافت‌کننده پول' : 'نام دریافت‌کننده یا مشتری گذری که وجه بابت او دریافت شده';
    const collapsed = !!MULTI_COLLAPSED_MI[idx];
    const previewTxt = it.amtR > 0 ? `${formatUnitAmount(it.amtR, 'irr')} · ${activePm}` : activePm;
    return `<div class="mi-card${collapsed ? ' collapsed' : ''}" id="mi_card_${idx}">
      <div class="mi-head">
        <div class="mi-head-main">
          <b class="mi-num">مورد ${toPersianDigits(idx + 1)}</b>
          <span class="mi-row-preview">${escapeHtml(previewTxt)}</span>
          <button type="button" class="mi-col-btn" id="mi_col_${idx}" onclick="toggleMultiCardCollapse('mi',${idx})">${collapsed ? 'باز کردن' : 'جمع‌کردن'}</button>
        </div>
        <div class="mi-acts">
          <button type="button" class="sm" onclick="duplicateMultiMoneyName(${idx})" title="ردیف جدید با همین نام/بابت و روش پرداخت، بدون مبلغ">تکرار نام (بدون مبلغ)</button>
          <button type="button" class="sm" onclick="duplicateMultiMoneyItem(${idx})" title="کپی کامل همین ردیف">تکرار کامل</button>
          ${items.length > 1 ? `<button type="button" class="sm bad" onclick="removeMultiMoneyItem(${idx})">حذف</button>` : ''}
        </div>
      </div>
      ${renderMoneyFieldHtml('mi_q_' + idx, 'مبلغ', `enterkeyhint="next" onkeydown="onMultiRowEnter(event,'mi_q_',${idx})"`)}
      <div class="mi-pm">
        ${PAYMENT_METHODS.map(pm => `<button type="button" class="chip${activePm === pm ? ' on' : ''}" onclick="setMultiItemPm(${idx},'${pm}')">${pm}</button>`).join('')}
      </div>
      ${checkHtml}
      ${renderTextFieldHtml('mi_b_' + idx, bLbl, `list="dl_babat_people" value="${escapeHtml(it.b || '')}" placeholder="${bPh}" oninput="onMultiMoneyBabatInput(${idx},this)"`, '')}
    </div>`;
  }).join('');
}

function renderMultiMoneyList() {
  const box = byId('mi_list');
  if (!box) return;
  box.innerHTML = buildMultiMoneyListHtml();
  restoreMultiMoneyDom();
  updateMultiMoneySummary();
}

function setMultiDefaultPm(pm) {
  syncMultiItemsFromDom();
  FORM_STATE.multiDefPm = normalizePaymentMethod(pm);
  const bar = byId('mi_def_pm_bar');
  if (bar) {
    bar.innerHTML = PAYMENT_METHODS.map(x => `<button type="button" class="chip${FORM_STATE.multiDefPm === x ? ' on' : ''}" onclick="setMultiDefaultPm('${x}')">${x}</button>`).join('');
  }
}

function applyMultiDefaultsToAll() {
  syncMultiItemsFromDom();
  const defPm = normalizePaymentMethod(FORM_STATE.multiDefPm || 'حواله بانکی');
  const defB = (byId('mi_def_b') ? byId('mi_def_b').value : (FORM_STATE.multiDefB || '')).trim();
  FORM_STATE.multiDefB = defB;
  const items = ensureMultiMoneyItems();
  items.forEach(it => {
    it.pm = defPm;
    if (defB) it.b = defB;
  });
  renderMultiMoneyList();
}

function addMultiMoneyItem(count) {
  syncMultiItemsFromDom();
  const n = Math.max(1, Math.min(25, +count || 1));
  const items = ensureMultiMoneyItems();
  const firstNewIdx = items.length;
  // ردیف‌های جدید کاملاً خالی (بدون کپی مبلغ یا نام)؛ فقط روش پرداخت پیش‌فرض انتخاب می‌شود
  const defPm = normalizePaymentMethod(FORM_STATE.multiDefPm || 'حواله بانکی');
  for (let i = 0; i < n; i++) {
    items.push(createEmptyMultiMoneyItem({ amtR: 0, pm: defPm, cm: 'now', b: '' }));
  }
  renderMultiMoneyList();
  if (n === 1) {
    const newInp = byId('mi_q_' + firstNewIdx);
    if (newInp) { try { newInp.focus(); } catch (e) {} }
  }
}

function duplicateMultiMoneyName(idx) {
  syncMultiItemsFromDom();
  const items = ensureMultiMoneyItems();
  const src = items[idx];
  if (!src) return;
  const copy = createEmptyMultiMoneyItem({ amtR: 0, pm: src.pm, cm: src.cm, b: src.b || '' });
  items.splice(idx + 1, 0, copy);
  renderMultiMoneyList();
  const newInp = byId('mi_q_' + (idx + 1));
  if (newInp) { try { newInp.focus(); } catch (e) {} }
}

function duplicateMultiMoneyItem(idx) {
  syncMultiItemsFromDom();
  const items = ensureMultiMoneyItems();
  const src = items[idx];
  if (!src) return;
  const copy = createEmptyMultiMoneyItem(Object.assign({}, src, { origCdTs: 0, origCl: 0, origPend: false, bn: 0 }));
  items.splice(idx + 1, 0, copy);
  renderMultiMoneyList();
  const newInp = byId('mi_q_' + (idx + 1));
  if (newInp) { try { newInp.focus(); } catch (e) {} }
}

function removeMultiMoneyItem(idx) {
  syncMultiItemsFromDom();
  const items = ensureMultiMoneyItems();
  if (items.length <= 1) return;
  items.splice(idx, 1);
  renderMultiMoneyList();
}

function setMultiItemPm(idx, pm) {
  syncMultiItemsFromDom();
  const items = ensureMultiMoneyItems();
  if (!items[idx]) return;
  const nextPm = normalizePaymentMethod(pm);
  if (items[idx].pm === 'چک' && nextPm !== 'چک') {
    items[idx].origCl = 0;
    items[idx].origCdTs = 0;
    items[idx].origCk = '';
    items[idx].origPend = false;
  }
  items[idx].pm = nextPm;
  renderMultiMoneyList();
}

function setMultiItemCm(idx, cm) {
  syncMultiItemsFromDom();
  const items = ensureMultiMoneyItems();
  if (!items[idx]) return;
  items[idx].cm = cm === 'clear' ? 'clear' : 'now';
  renderMultiMoneyList();
}

async function setIrrEntryMode(on) {
  const wantMulti = !!on;
  if (!!FORM_STATE.multiIrr === wantMulti) return;
  if (wantMulti) {
    const singleAmtR = byId('fq') ? Math.round(+byId('fq').dataset.r || 0) : 0;
    const singlePm = normalizePaymentMethod(FORM_STATE.pm || 'نقد');
    const singleCm = FORM_STATE.cm === 'clear' ? 'clear' : 'now';
    const singleB = byId('fb') ? byId('fb').value : '';
    const singleCk = byId('fck') ? byId('fck').value : '';
    const singleCd = byId('fcd') ? byId('fcd').value : '';
    const items = ensureMultiMoneyItems();
    const firstIsBlank = items.length === 1 && !items[0].amtR && !items[0].b && !items[0].ck;
    if (firstIsBlank && (singleAmtR > 0 || singleB.trim() || singleCk.trim() || singlePm !== 'نقد')) {
      items[0] = createEmptyMultiMoneyItem({
        amtR: singleAmtR,
        pm: singlePm,
        cm: singleCm,
        b: singleB,
        ck: singleCk,
        cd: singleCd
      });
    }
    if (singlePm !== 'نقد') FORM_STATE.multiDefPm = singlePm;
    if (singleB.trim() && !FORM_STATE.multiDefB) FORM_STATE.multiDefB = singleB.trim();
    FORM_STATE.multiIrr = true;
    renderTransactionFields();
    return;
  }

  syncMultiItemsFromDom();
  const items = ensureMultiMoneyItems();
  const extraFilled = items.filter((it, idx) => idx > 0 && (it.amtR > 0 || String(it.ck || '').trim())).length;
  if (extraFilled > 0) {
    const ok = await showConfirm(`در حالت چندموردی، ${toPersianDigits(extraFilled + 1)} ردیف وارد شده است. با بازگشت به «ثبت تکی»، فقط مورد اول نگه داشته می‌شود. ادامه می‌دهید؟`);
    if (!ok) return;
  }
  const first = items[0] || createEmptyMultiMoneyItem();
  FORM_STATE.multiIrr = false;
  FORM_STATE.pm = normalizePaymentMethod(first.pm || 'نقد');
  FORM_STATE.cm = first.cm === 'clear' ? 'clear' : 'now';
  renderTransactionFields();
  if (byId('fq') && first.amtR > 0) setMoneyInputRial(byId('fq'), first.amtR);
  if (byId('fb')) byId('fb').value = first.b || '';
  if (normalizePaymentMethod(FORM_STATE.pm) === 'چک') {
    if (byId('fck')) byId('fck').value = first.ck || '';
    if (byId('fcd')) {
      byId('fcd').value = first.cd || '';
      updateDateInputPreview('fcd');
    }
  }
}

const TR_IRR_METHODS = ['حواله بانکی', 'کارت به کارت', 'نقد', 'پوز'];
const isMultiTrMode = () => !!(FORM_STATE.multiTr && FORM_STATE.mode === 'tr');

function getMultiTrUnitLabel(u) {
  if (u === 'irr') return 'پول (' + getCurrencyName() + ')';
  const meta = getUnitMeta(u);
  const name = u === 'g' ? 'طلا (آبشده)' : meta[1];
  return meta[2] ? `${name} (${meta[2]})` : name;
}

function getOrderedMultiTrUnits() {
  const units = (LEDGER_STATE && Array.isArray(LEDGER_STATE.units)) ? LEDGER_STATE.units : [];
  const grpOrder = ['cash', 'g', 'cp', 'cb', 'cn', 'sv', 'm'];
  const out = [];
  grpOrder.forEach(gk => {
    units.forEach(u => {
      if (getUnitGroup(u[0]) === gk) out.push(u[0]);
    });
  });
  units.forEach(u => {
    if (!out.includes(u[0])) out.push(u[0]);
  });
  return out;
}

function buildMultiTrUnitSelectHtml(id, selectedU, onchangeExpr) {
  const ordered = getOrderedMultiTrUnits();
  const sel = ordered.includes(selectedU) ? selectedU : (ordered[0] || 'irr');
  const opts = ordered.map(u => `<option value="${escapeHtml(u)}"${u === sel ? ' selected' : ''}>${escapeHtml(getMultiTrUnitLabel(u))}</option>`).join('');
  return `<select class="mtr-unit-sel" id="${id}" onchange="${onchangeExpr}">${opts}</select>`;
}

function createEmptyMultiTrItem(seed) {
  const src = seed || {};
  const validUnits = (LEDGER_STATE && Array.isArray(LEDGER_STATE.units)) ? LEDGER_STATE.units.map(u => u[0]) : ['irr', 'g'];
  const defU = validUnits.includes(FORM_STATE.multiTrDefU) ? FORM_STATE.multiTrDefU : (validUnits.includes(FORM_STATE.u) ? FORM_STATE.u : 'irr');
  const u = (src.u && validUnits.includes(src.u)) ? src.u : defU;
  const pmNorm = normalizePaymentMethod(src.pm || FORM_STATE.multiTrDefPm || 'حواله بانکی');
  return {
    u,
    amtR: Math.round(+src.amtR || 0),
    qStr: String(src.qStr != null ? src.qStr : ''),
    pm: TR_IRR_METHODS.includes(pmNorm) ? pmNorm : 'حواله بانکی',
    b: String(src.b != null ? src.b : (FORM_STATE.multiTrDefB || '')),
    overMax: !!src.overMax
  };
}

function ensureMultiTrItems() {
  if (!Array.isArray(FORM_STATE.multiTrItems) || !FORM_STATE.multiTrItems.length) {
    FORM_STATE.multiTrItems = [createEmptyMultiTrItem()];
  }
  return FORM_STATE.multiTrItems;
}

function syncMultiTrItemsFromDom() {
  if (!Array.isArray(FORM_STATE.multiTrItems)) return;
  if (byId('mtr_def_u')) FORM_STATE.multiTrDefU = byId('mtr_def_u').value;
  if (byId('mtr_def_b')) FORM_STATE.multiTrDefB = byId('mtr_def_b').value;
  FORM_STATE.multiTrItems.forEach((it, idx) => {
    const uEl = byId('mtr_u_' + idx);
    if (uEl && uEl.value) it.u = uEl.value;
    const qEl = byId('mtr_q_' + idx);
    if (qEl) {
      if (it.u === 'irr') {
        it.overMax = qEl.dataset && qEl.dataset.overMax === '1';
        it.amtR = it.overMax ? 0 : Math.round(+qEl.dataset.r || 0);
      } else {
        it.overMax = false;
        it.qStr = String(qEl.value || '');
      }
    }
    const bEl = byId('mtr_b_' + idx);
    if (bEl) it.b = bEl.value;
  });
}

function updateMultiTrCoinHint(idx, it) {
  const cwEl = byId('mtr_cw_' + idx);
  if (!cwEl || !it || !isCoinUnit(it.u)) return;
  const c = Math.round(parseNumber(it.qStr || (byId('mtr_q_' + idx) ? byId('mtr_q_' + idx).value : '')));
  const w = LEDGER_STATE.cw[it.u] || 0;
  cwEl.textContent = c > 0
    ? `وزن کل: ${(Math.round(c * w * 10000) / 10000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() })} گرم (${c.toLocaleString('fa-IR')} × ${w.toLocaleString('fa-IR')} گرم)`
    : '';
}

function restoreMultiTrDom() {
  const items = ensureMultiTrItems();
  if (byId('mtr_def_u') && FORM_STATE.multiTrDefU) byId('mtr_def_u').value = FORM_STATE.multiTrDefU;
  if (byId('mtr_def_b')) byId('mtr_def_b').value = FORM_STATE.multiTrDefB || '';
  items.forEach((it, idx) => {
    const uEl = byId('mtr_u_' + idx);
    if (uEl) uEl.value = it.u;
    const qEl = byId('mtr_q_' + idx);
    if (qEl) {
      if (it.u === 'irr') {
        if (it.amtR > 0) setMoneyInputRial(qEl, it.amtR);
        else {
          qEl.value = '';
          qEl.dataset.r = '0';
          delete qEl.dataset.overMax;
          updateMoneyWordsHint(qEl);
        }
      } else {
        qEl.value = it.qStr || '';
        if (qEl.value) formatNumericInput(qEl);
        updateMultiTrCoinHint(idx, it);
      }
    }
    const bEl = byId('mtr_b_' + idx);
    if (bEl) bEl.value = it.b || '';
  });
}

function onMultiTrMoneyInput(el) {
  if (!el || !el.id || !el.id.startsWith('mtr_q_')) return;
  const idx = +el.id.slice(6);
  const items = ensureMultiTrItems();
  if (items[idx]) {
    items[idx].overMax = !!(el.dataset && el.dataset.overMax === '1');
    items[idx].amtR = items[idx].overMax ? 0 : Math.round(+el.dataset.r || 0);
  }
  updateMultiTrSummary();
}

function onMultiTrQtyInput(idx, el) {
  if (!el) return;
  formatNumericInput(el);
  const items = ensureMultiTrItems();
  if (items[idx]) {
    items[idx].qStr = String(el.value || '');
    items[idx].overMax = false;
    updateMultiTrCoinHint(idx, items[idx]);
  }
  updateMultiTrSummary();
}

function onMultiTrBabatInput(idx, el) {
  const items = ensureMultiTrItems();
  if (items[idx] && el) items[idx].b = el.value;
  updateMultiTrSummary();
}

function updateMultiTrSummary() {
  const box = byId('mtr_sum');
  if (!box) return;
  const items = ensureMultiTrItems();
  const order = [];
  const totalsByUnit = {};
  const peopleOrder = [];
  const peopleMap = {};
  let filledCount = 0;
  let hasOverMax = false;
  let hasBadCoin = false;

  const pushPersonRow = (idx, it, u, scaledVal) => {
    const bEl = byId('mtr_b_' + idx);
    const rawB = String(bEl ? bEl.value : (it.b || '')).trim().replace(/\s+/g, ' ');
    const bKey = rawB || '__unnamed__';
    if (!peopleMap[bKey]) {
      peopleMap[bKey] = { label: rawB || 'بدون نام (عمومی)', named: !!rawB, count: 0, unitOrder: [], byUnit: {} };
      peopleOrder.push(bKey);
    }
    const grp = peopleMap[bKey];
    grp.count += 1;
    if (!grp.byUnit[u]) {
      grp.byUnit[u] = { u, total: 0, values: [] };
      grp.unitOrder.push(u);
    }
    grp.byUnit[u].total += scaledVal;
    grp.byUnit[u].values.push(scaledVal);
  };

  items.forEach((it, idx) => {
    const u = it.u || 'irr';
    if (u === 'irr') {
      const qEl = byId('mtr_q_' + idx);
      const isOver = qEl ? (qEl.dataset && qEl.dataset.overMax === '1') : !!it.overMax;
      if (isOver) hasOverMax = true;
      const amt = qEl ? (isOver ? 0 : Math.round(+qEl.dataset.r || 0)) : Math.round(+it.amtR || 0);
      if (amt > 0) {
        filledCount += 1;
        if (!totalsByUnit[u]) { totalsByUnit[u] = { u, val: 0, count: 0 }; order.push(u); }
        totalsByUnit[u].val += amt;
        totalsByUnit[u].count += 1;
        pushPersonRow(idx, it, u, amt);
      }
    } else {
      const qEl = byId('mtr_q_' + idx);
      const rawVal = qEl ? qEl.value : it.qStr;
      const num = parseNumber(rawVal);
      if (num > 0) {
        if (isCoinUnit(u) && Math.abs(num - Math.round(num)) > 1e-9) hasBadCoin = true;
        const scaled = Math.round(num * (10 ** getUnitMeta(u)[3]));
        if (Number.isSafeInteger(scaled) && scaled > 0) {
          filledCount += 1;
          if (!totalsByUnit[u]) { totalsByUnit[u] = { u, val: 0, count: 0 }; order.push(u); }
          totalsByUnit[u].val += scaled;
          totalsByUnit[u].count += 1;
          pushPersonRow(idx, it, u, scaled);
        } else {
          hasOverMax = true;
        }
      }
    }
  });

  const payTr = isPayTransferMode();
  const payerName = payTr ? (FORM_STATE.pid2 ? getPersonName(FORM_STATE.pid2) : 'شخص دوم') : (FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'شخص اول');
  const payeeName = payTr ? (FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'شخص اول') : (FORM_STATE.pid2 ? getPersonName(FORM_STATE.pid2) : 'شخص دوم');
  const dirTxt = `از «${payerName}» (کسر از حساب) ← به «${payeeName}» (افزودن به حساب)`;

  const irrTotal = totalsByUnit.irr ? totalsByUnit.irr.val : 0;
  if (irrTotal > MAX_SAFE_MONEY_RIAL) hasOverMax = true;
  const isToman = LEDGER_STATE.cur === 'irt';
  const wordsNum = isToman ? irrTotal : Math.floor(irrTotal / 10);
  const wordsTxt = wordsNum >= 1 ? numberToPersianWords(wordsNum) + (isToman ? ' ریال' : ' تومان') : '';

  const unitBadges = order.map(u => {
    const slot = totalsByUnit[u];
    return `<div class="mtr-sum-item"><span class="num">${escapeHtml(getMultiTrUnitLabel(u))} (${toPersianDigits(slot.count)} مورد)</span><b class="num" style="color:var(--ac)">${formatUnitAmount(slot.val, u)}</b></div>`;
  }).join('');

  const peopleGroups = peopleOrder.map(k => peopleMap[k]);
  const peopleHtml = peopleGroups.some(g => g.named)
    ? `<div class="mi-sum-sub mi-sum-people"><small class="mi-sum-people-ttl">تفکیک به نام اشخاص (${toPersianDigits(peopleGroups.length)} گروه):</small>${peopleGroups.map(g => {
        const unitParts = g.unitOrder.map(uk => {
          const us = g.byUnit[uk];
          const tot = formatUnitAmount(us.total, uk);
          const sub = us.values.length > 1 ? ` <span class="mut">(${us.values.map(v => formatUnitAmount(v, uk)).join(' + ')})</span>` : '';
          return tot + sub;
        }).join(' + ');
        return `<div class="mi-sum-person"><span><b>${escapeHtml(g.label)}</b> <small class="num">(${toPersianDigits(g.count)} مورد)</small></span><b class="num" style="color:var(--ac)">${unitParts}</b></div>`;
      }).join('')}</div>`
    : '';

  const warnHtml = [
    hasOverMax ? '<div class="mi-sum-sub"><small class="c">مجموع یا یکی از مبالغ پولی از سقف مجاز محاسبات ایمن بیشتر است.</small></div>' : '',
    hasBadCoin ? '<div class="mi-sum-sub"><small class="c">تعداد سکه در یکی از ردیف‌ها باید عدد صحیح باشد.</small></div>' : ''
  ].join('');

  box.innerHTML = `<div class="mi-sum-top">
      <div class="mi-sum-lbl"><span>مجموع موارد حواله در این سند</span><small class="num">${toPersianDigits(filledCount)} مورد آماده ثبت از ${toPersianDigits(items.length)} ردیف</small></div>
      <small style="font-weight:700;color:var(--fg)">${escapeHtml(dirTxt)}</small>
    </div>
    ${unitBadges ? `<div class="mtr-sum-grid">${unitBadges}</div>` : '<small style="display:block;margin-top:6px">مبالغ یا وزن/تعداد موارد را وارد کنید تا جمع کل نمایش داده شود.</small>'}
    <small class="wd" style="min-height:1.5em;margin-top:4px">${escapeHtml(wordsTxt)}</small>
    ${peopleHtml}${warnHtml}`;
  const mtrSticky = byId('mtr_sticky_sum');
  if (mtrSticky) {
    const firstUnit = order[0] ? formatUnitAmount(totalsByUnit[order[0]].val, order[0]) : '۰';
    const extraUnits = order.length > 1 ? ` (+${toPersianDigits(order.length - 1)} واحد)` : '';
    mtrSticky.innerHTML = `<span class="num">${toPersianDigits(filledCount)} / ${toPersianDigits(items.length)} ردیف</span><b class="num" style="color:var(--ac)">${firstUnit}${extraUnits}</b>`;
  }
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function buildTransferFlowBannerHtml() {
  if (!FORM_STATE || FORM_STATE.mode !== 'tr') return '';
  const payTr = isPayTransferMode();
  const payerPid = payTr ? FORM_STATE.pid2 : FORM_STATE.pid;
  const payeePid = payTr ? FORM_STATE.pid : FORM_STATE.pid2;
  const payerName = payerPid ? getPersonName(payerPid) : 'انتخاب نشده';
  const payeeName = payeePid ? getPersonName(payeePid) : 'انتخاب نشده';
  return `<div class="tr-flow-sides">
      <span class="tr-flow-box"><small>از (کسر):</small> <b class="${payerPid ? 'c' : ''}">${escapeHtml(payerName)}</b></span>
      <span class="tr-flow-arrow" aria-hidden="true">←</span>
      <span class="tr-flow-box"><small>به (افزودن):</small> <b class="${payeePid ? 'd' : ''}">${escapeHtml(payeeName)}</b></span>
    </div>
    <button type="button" class="sm" onclick="swapTransferParties()">⇅ جابه‌جایی طرفین</button>`;
}

function updateTransferFlowBanner() {
  const el = byId('tr_flow_banner');
  if (!el) return;
  if (!FORM_STATE || FORM_STATE.mode !== 'tr') {
    el.style.display = 'none';
    el.innerHTML = '';
    return;
  }
  el.style.display = '';
  el.innerHTML = buildTransferFlowBannerHtml();
}

function swapTransferParties() {
  if (!FORM_STATE || FORM_STATE.mode !== 'tr') return;
  if (FORM_STATE.pid && FORM_STATE.pid2) {
    const tmp = FORM_STATE.pid;
    FORM_STATE.pid = FORM_STATE.pid2;
    FORM_STATE.pid2 = tmp;
  } else {
    FORM_STATE.baseMode = isPayTransferMode() ? 'recv' : 'pay';
  }
  renderPersonSelector('pid');
  renderPersonSelector('pid2');
  updateTransferFlowBanner();
  if (isMultiTrMode()) updateMultiTrSummary();
  updateFormBalancePreview();
}

function updateFormBalancePreview() {
  const box = byId('form_impact_bar');
  if (!box || !FORM_STATE || ACTIVE_VIEW !== 'form' || FORM_STATE.step === 1) {
    if (box) box.innerHTML = '';
    return;
  }
  const m = FORM_STATE.mode, u = FORM_STATE.u;
  const excludedIds = FORM_STATE.edit && Array.isArray(FORM_STATE.edit.ids) ? FORM_STATE.edit.ids : [];
  const getBaseBal = (pid, uk) => {
    if (!pid) return 0;
    return excludedIds.length ? getBalanceExcludingTx(pid, uk, excludedIds) : (getPersonBalance(pid)[uk] || 0);
  };
  const fmtBal = (v, uk) => {
    const sig = uk === 'irr' ? isSignificantMoney(v) : Math.abs(v) > 0;
    if (!sig) return '۰ (تسویه)';
    return `${formatUnitAmount(v, uk)} <small>(${formatBalanceDirection(v)})</small>`;
  };
  const deltas = [];
  const addDelta = (pid, uk, dv, note) => {
    if (!pid || !uk || !dv) return;
    let slot = deltas.find(x => x.pid === pid && x.u === uk);
    if (!slot) {
      slot = { pid, u: uk, dv: 0, note: note || '' };
      deltas.push(slot);
    }
    slot.dv += dv;
    if (note && !slot.note) slot.note = note;
  };
  let extraNote = '';

  try {
    if (m === 'cv' && FORM_STATE.pid) {
      const c = computeConvertPreviewData();
      if (c && c.bSrc && c.srcQ > 0 && c.dstQ > 0) {
        const srcSign = c.bSrc > 0 ? -1 : 1;
        addDelta(FORM_STATE.pid, c.u, srcSign * c.srcQ);
        addDelta(FORM_STATE.pid, c.tu, -srcSign * c.dstQ);
      }
    } else if (isMultiIrrMode() && FORM_STATE.pid) {
      const items = ensureMultiMoneyItems();
      let effTotal = 0, pendTotal = 0;
      items.forEach((it, idx) => {
        const qEl = byId('mi_q_' + idx);
        const amt = qEl ? (qEl.dataset && qEl.dataset.overMax === '1' ? 0 : Math.round(+qEl.dataset.r || 0)) : Math.round(+it.amtR || 0);
        if (amt > 0) {
          if (normalizePaymentMethod(it.pm) === 'چک' && it.cm === 'clear') pendTotal += amt;
          else effTotal += amt;
        }
      });
      if (effTotal > 0) addDelta(FORM_STATE.pid, 'irr', (m === 'pay' ? 1 : -1) * effTotal);
      if (pendTotal > 0) extraNote = `چک معلق (پس از وصول): ${formatUnitAmount(pendTotal, 'irr')}`;
    } else if (isMultiTrMode() && FORM_STATE.pid && FORM_STATE.pid2 && FORM_STATE.pid !== FORM_STATE.pid2) {
      const payTr = isPayTransferMode();
      const payerPid = payTr ? FORM_STATE.pid2 : FORM_STATE.pid;
      const payeePid = payTr ? FORM_STATE.pid : FORM_STATE.pid2;
      const items = ensureMultiTrItems();
      items.forEach((it, idx) => {
        const uk = it.u || 'irr';
        if (uk === 'irr') {
          const qEl = byId('mtr_q_' + idx);
          const amt = qEl ? (qEl.dataset && qEl.dataset.overMax === '1' ? 0 : Math.round(+qEl.dataset.r || 0)) : Math.round(+it.amtR || 0);
          if (amt > 0) { addDelta(payerPid, 'irr', -amt); addDelta(payeePid, 'irr', amt); }
        } else {
          const qEl = byId('mtr_q_' + idx);
          const qNum = parseNumber(qEl ? qEl.value : it.qStr);
          const vInt = qNum > 0 ? Math.round(qNum * (10 ** getUnitMeta(uk)[3])) : 0;
          if (vInt > 0) { addDelta(payerPid, uk, -vInt); addDelta(payeePid, uk, vInt); }
        }
      });
    } else if ((m === 'buy' || m === 'sell') && FORM_STATE.duo && FORM_STATE.pid) {
      const dc = computeTwoSidedTrade();
      const sellerPid = m === 'buy' ? FORM_STATE.pid : FORM_STATE.pid2;
      const buyerPid = m === 'buy' ? FORM_STATE.pid2 : FORM_STATE.pid;
      if (dc.active && dc.buyTot > 0 && dc.buyQ > 0 && sellerPid) {
        addDelta(sellerPid, 'irr', -dc.buyTot);
        if (!FORM_STATE.duoRcv) addDelta(sellerPid, u, dc.buyQ);
      }
      if (dc.active && dc.sellTot > 0 && dc.sellQ > 0 && buyerPid) {
        addDelta(buyerPid, 'irr', dc.sellTot);
        addDelta(buyerPid, u, -dc.sellQ);
      }
    } else if ((m === 'buy' || m === 'sell') && FORM_STATE.pid) {
      const q = readFormQuantityData();
      const tot = byId('tot') ? Math.round(+byId('tot').dataset.r || 0) : 0;
      if (tot > 0 && q.v > 0) {
        addDelta(FORM_STATE.pid, 'irr', (m === 'sell' ? 1 : -1) * tot);
        if (!(m === 'buy' && FORM_STATE.duoRcv)) {
          addDelta(FORM_STATE.pid, u, (m === 'buy' ? 1 : -1) * q.v);
        }
      }
    } else if (m === 'tr' && FORM_STATE.pid && FORM_STATE.pid2 && FORM_STATE.pid !== FORM_STATE.pid2) {
      const q = readFormQuantityData();
      const effU = isGoldBackedCoinMode() ? 'g' : u;
      if (q.v > 0) {
        const payTr = isPayTransferMode();
        const payerPid = payTr ? FORM_STATE.pid2 : FORM_STATE.pid;
        const payeePid = payTr ? FORM_STATE.pid : FORM_STATE.pid2;
        addDelta(payerPid, effU, -q.v);
        addDelta(payeePid, effU, q.v);
      }
    } else if ((m === 'recv' || m === 'pay') && FORM_STATE.pid) {
      const q = readFormQuantityData();
      const effU = isGoldBackedCoinMode() ? 'g' : u;
      const isPendChk = effU === 'irr' && normalizePaymentMethod(FORM_STATE.pm || 'نقد') === 'چک' && FORM_STATE.cm === 'clear';
      if (q.v > 0) {
        if (isPendChk) extraNote = `چک معلق (${formatUnitAmount(q.v, 'irr')}) تا زمان وصول در مانده حساب اعمال نمی‌شود.`;
        else addDelta(FORM_STATE.pid, effU, (m === 'pay' ? 1 : -1) * q.v);
      }
    }
    if (['buy', 'sell', 'recv', 'pay'].includes(m) && Array.isArray(FORM_STATE.extraLines) && FORM_STATE.extraLines.length && FORM_STATE.pid) {
      FORM_STATE.extraLines.forEach(it => {
        const calc = computeBundleItemCalc(it);
        if (!calc.valid) return;
        const effOwner = getEffectiveExtraLineOwner(it);
        const targetPid = effOwner === 'p2' ? FORM_STATE.pid2 : FORM_STATE.pid;
        if (!targetPid) return;
        if (it.k === 'buy' || it.k === 'sell') {
          addDelta(targetPid, 'irr', (it.k === 'sell' ? 1 : -1) * calc.totR);
          addDelta(targetPid, it.u, (it.k === 'buy' ? 1 : -1) * calc.qInt);
        } else {
          const isPendChk = it.u === 'irr' && normalizePaymentMethod(it.pm || 'نقد') === 'چک' && it.cm === 'clear';
          if (isPendChk) {
            extraNote = (extraNote ? extraNote + ' · ' : '') + `چک معلق (${formatUnitAmount(calc.effInt, 'irr')}) تا وصول در مانده نمی‌آید.`;
          } else {
            addDelta(targetPid, it.u, (it.k === 'pay' ? 1 : -1) * calc.effInt);
          }
        }
      });
    }
  } catch (e) {}
  if (byId('bd_summary') && typeof updateBundleSummary === 'function') {
    try { updateBundleSummary(); } catch (e) {}
  }

  let dateWarnHtml = '';
  const fdEl = byId('fd');
  if (fdEl && fdEl.value) {
    const ts = parseJalaliDate(fdEl.value);
    if (ts) {
      const diffDays = Math.round((startOfDayTs(ts) - startOfDayTs(Date.now())) / 864e5);
      const isToday = diffDays === 0;
      const isFuture = diffDays > 0;
      const rel = typeof getRelativeDayLabel === 'function' ? getRelativeDayLabel(ts) : '';
      const unverified = !FORM_STATE.edit && !FORM_STATE.dateVerified && isToday;
      if (!isToday) {
        dateWarnHtml = `<div class="impact-date-warn ${isFuture ? 'future' : 'past'}">تاریخ ثبت: <b>${escapeHtml(formatJalaliFull(ts))}</b> (${escapeHtml(rel)})</div>`;
      } else if (unverified) {
        dateWarnHtml = `<div class="impact-date-warn unverified"><span>تاریخ امروز (${escapeHtml(formatJalaliIso(ts))}) هنوز تأیید نشده — معامله روز قبل نیست؟</span><span class="impact-date-acts"><button type="button" class="sm ok" onclick="confirmTodayDate()">تأیید امروز</button><button type="button" class="sm" onclick="setQuickFormDate(-1)">دیروز</button><button type="button" class="sm" onclick="pickDateForInput('fd')">تقویم</button></span></div>`;
      }
    }
  }

  let lockWarnHtml = '';
  if (typeof getPersonLockError === 'function' && fdEl && fdEl.value) {
    const ts = parseJalaliDate(fdEl.value);
    if (ts) {
      const checkPids = [FORM_STATE.pid, FORM_STATE.pid2].filter(Boolean);
      for (let i = 0; i < checkPids.length; i++) {
        const err = getPersonLockError(checkPids[i], ts);
        if (err) {
          lockWarnHtml = `<div class="impact-date-warn" style="color:var(--c);border-color:var(--c)">🔒 ${escapeHtml(err)}</div>`;
          break;
        }
      }
    }
  }

  if (!deltas.length && !extraNote && !dateWarnHtml && !lockWarnHtml) {
    box.innerHTML = '';
    return;
  }

  const rowsHtml = deltas.slice(0, 4).map(d => {
    const before = getBaseBal(d.pid, d.u);
    const after = before + d.dv;
    const afterCls = (d.u === 'irr' ? isSignificantMoney(after) : Math.abs(after) > 0) ? (after > 0 ? 'd' : 'c') : '';
    return `<div class="impact-row">
      <span>اثر روی <b>${escapeHtml(getPersonName(d.pid))}</b>:</span>
      <span class="num">${fmtBal(before, d.u)} ← <b class="${afterCls}">${fmtBal(after, d.u)}</b></span>
    </div>`;
  }).join('');
  const moreHtml = deltas.length > 4 ? `<small>+ ${toPersianDigits(deltas.length - 4)} اثر دیگر در همین سند</small>` : '';
  const noteHtml = extraNote ? `<div><small class="w">${escapeHtml(extraNote)}</small></div>` : '';
  box.innerHTML = rowsHtml + moreHtml + noteHtml + dateWarnHtml + lockWarnHtml;
}

function buildMultiTrListHtml() {
  const items = ensureMultiTrItems();
  return items.map((it, idx) => {
    const u = it.u || 'irr';
    const unitSel = `<div class="f"><label for="mtr_u_${idx}">نوع مورد / واحد</label>${buildMultiTrUnitSelectHtml('mtr_u_' + idx, u, `setMultiTrItemUnit(${idx},this.value)`)}</div>`;
    let valHtml = '';
    if (u === 'irr') {
      valHtml = renderMoneyFieldHtml('mtr_q_' + idx, 'مبلغ', `enterkeyhint="next" onkeydown="onMultiRowEnter(event,'mtr_q_',${idx})"`);
    } else {
      const dec = getUnitMeta(u)[3];
      const lbl = isCoinUnit(u) ? 'تعداد' : dec === 3 ? 'وزن (گرم)' : dec === 2 ? 'مبلغ' : 'تعداد';
      const ph = isCoinUnit(u) ? 'مثلاً ۲' : dec === 3 ? 'مثلاً ۱۲/۵' : '۰';
      valHtml = renderTextFieldHtml('mtr_q_' + idx, lbl, `value="${escapeHtml(it.qStr || '')}" placeholder="${ph}" inputmode="decimal" enterkeyhint="next" onkeydown="onMultiRowEnter(event,'mtr_q_',${idx})" oninput="onMultiTrQtyInput(${idx},this)"`) +
        (isCoinUnit(u) ? `<div class="eq" id="mtr_cw_${idx}"></div>` : '<small class="wd" style="min-height:1.2em"></small>');
    }
    const pmHtml = u === 'irr'
      ? `<div class="mi-pm">${TR_IRR_METHODS.map(pmName => `<button type="button" class="chip${it.pm === pmName ? ' on' : ''}" onclick="setMultiTrItemPm(${idx},'${pmName}')">${pmName}</button>`).join('')}</div>`
      : '';
    const collapsed = !!MULTI_COLLAPSED_MTR[idx];
    const rowPreview = u === 'irr'
      ? (it.amtR > 0 ? formatUnitAmount(it.amtR, 'irr') : getMultiTrUnitLabel(u))
      : (parseNumber(it.qStr) > 0 ? `${it.qStr} ${getUnitMeta(u)[2] || ''}`.trim() : getMultiTrUnitLabel(u));
    return `<div class="mi-card${collapsed ? ' collapsed' : ''}" id="mtr_card_${idx}">
      <div class="mi-head">
        <div class="mi-head-main">
          <b class="mi-num">مورد ${toPersianDigits(idx + 1)} <span class="kd">${escapeHtml(getMultiTrUnitLabel(u))}</span></b>
          ${collapsed ? `<span class="mi-row-preview">${escapeHtml(rowPreview)}</span>` : ''}
          <button type="button" class="mi-col-btn" id="mtr_col_${idx}" onclick="toggleMultiCardCollapse('mtr',${idx})">${collapsed ? 'باز کردن' : 'جمع‌کردن'}</button>
        </div>
        <div class="mi-acts">
          <button type="button" class="sm" onclick="duplicateMultiTrMeta(${idx})" title="ردیف جدید با همین کالا و بابت، بدون مقدار">تکرار بابت (بدون مقدار)</button>
          <button type="button" class="sm" onclick="duplicateMultiTrItem(${idx})" title="کپی کامل همین ردیف">تکرار کامل</button>
          ${items.length > 1 ? `<button type="button" class="sm bad" onclick="removeMultiTrItem(${idx})">حذف</button>` : ''}
        </div>
      </div>
      <div class="duo mtr-row-fields">${unitSel}<div>${valHtml}</div></div>
      ${pmHtml}
      ${renderTextFieldHtml('mtr_b_' + idx, 'بابت / شرح (اختیاری)', `value="${escapeHtml(it.b || '')}" placeholder="مثلاً حواله یا تحویل از شخص اول بابت شخص دوم" oninput="onMultiTrBabatInput(${idx},this)"`, '')}
    </div>`;
  }).join('');
}

function renderMultiTrList() {
  const box = byId('mtr_list');
  if (!box) return;
  box.innerHTML = buildMultiTrListHtml();
  restoreMultiTrDom();
  updateMultiTrSummary();
}

function setMultiTrDefaultUnit(u) {
  syncMultiTrItemsFromDom();
  FORM_STATE.multiTrDefU = u || 'irr';
  if (byId('mtr_def_u')) byId('mtr_def_u').value = FORM_STATE.multiTrDefU;
  const bar = byId('mtr_def_pm_wrap');
  if (bar) bar.style.display = FORM_STATE.multiTrDefU === 'irr' ? '' : 'none';
}

function setMultiTrDefaultPm(pm) {
  syncMultiTrItemsFromDom();
  const n = normalizePaymentMethod(pm);
  FORM_STATE.multiTrDefPm = TR_IRR_METHODS.includes(n) ? n : 'حواله بانکی';
  const bar = byId('mtr_def_pm_bar');
  if (bar) {
    bar.innerHTML = TR_IRR_METHODS.map(x => `<button type="button" class="chip${FORM_STATE.multiTrDefPm === x ? ' on' : ''}" onclick="setMultiTrDefaultPm('${x}')">${x}</button>`).join('');
  }
}

function applyMultiTrDefaultsToAll() {
  syncMultiTrItemsFromDom();
  const defU = FORM_STATE.multiTrDefU || 'irr';
  const defPm = TR_IRR_METHODS.includes(normalizePaymentMethod(FORM_STATE.multiTrDefPm)) ? normalizePaymentMethod(FORM_STATE.multiTrDefPm) : 'حواله بانکی';
  const defB = (byId('mtr_def_b') ? byId('mtr_def_b').value : (FORM_STATE.multiTrDefB || '')).trim();
  FORM_STATE.multiTrDefB = defB;
  const items = ensureMultiTrItems();
  items.forEach(it => {
    const hasVal = it.u === 'irr' ? (+it.amtR > 0) : (parseNumber(it.qStr) > 0);
    if (!hasVal && it.u !== defU) {
      it.u = defU;
      it.amtR = 0;
      it.qStr = '';
      it.overMax = false;
    }
    if (it.u === 'irr') it.pm = defPm;
    if (defB) it.b = defB;
  });
  renderMultiTrList();
}

function addMultiTrItem(count) {
  syncMultiTrItemsFromDom();
  const n = Math.max(1, Math.min(25, +count || 1));
  const items = ensureMultiTrItems();
  const last = items[items.length - 1] || {};
  const seedU = last.u || FORM_STATE.multiTrDefU || 'irr';
  const seedPm = TR_IRR_METHODS.includes(normalizePaymentMethod(last.pm)) ? normalizePaymentMethod(last.pm) : (FORM_STATE.multiTrDefPm || 'حواله بانکی');
  const firstNewIdx = items.length;
  for (let i = 0; i < n; i++) {
    items.push(createEmptyMultiTrItem({ u: seedU, amtR: 0, qStr: '', pm: seedPm, b: '' }));
  }
  renderMultiTrList();
  if (n === 1) {
    const newInp = byId('mtr_q_' + firstNewIdx);
    if (newInp) { try { newInp.focus(); } catch (e) {} }
  }
}

function duplicateMultiTrMeta(idx) {
  syncMultiTrItemsFromDom();
  const items = ensureMultiTrItems();
  const src = items[idx];
  if (!src) return;
  items.splice(idx + 1, 0, createEmptyMultiTrItem({ u: src.u, amtR: 0, qStr: '', pm: src.pm, b: src.b || '' }));
  renderMultiTrList();
  const newInp = byId('mtr_q_' + (idx + 1));
  if (newInp) { try { newInp.focus(); } catch (e) {} }
}

function duplicateMultiTrItem(idx) {
  syncMultiTrItemsFromDom();
  const items = ensureMultiTrItems();
  const src = items[idx];
  if (!src) return;
  items.splice(idx + 1, 0, createEmptyMultiTrItem(src));
  renderMultiTrList();
  const newInp = byId('mtr_q_' + (idx + 1));
  if (newInp) { try { newInp.focus(); } catch (e) {} }
}

function removeMultiTrItem(idx) {
  syncMultiTrItemsFromDom();
  const items = ensureMultiTrItems();
  if (items.length <= 1) return;
  items.splice(idx, 1);
  renderMultiTrList();
}

function setMultiTrItemUnit(idx, u) {
  syncMultiTrItemsFromDom();
  const items = ensureMultiTrItems();
  if (!items[idx] || !u) return;
  if (items[idx].u !== u) {
    items[idx].u = u;
    items[idx].amtR = 0;
    items[idx].qStr = '';
    items[idx].overMax = false;
  }
  renderMultiTrList();
  const newInp = byId('mtr_q_' + idx);
  if (newInp) { try { newInp.focus(); } catch (e) {} }
}

function setMultiTrItemPm(idx, pm) {
  syncMultiTrItemsFromDom();
  const items = ensureMultiTrItems();
  if (!items[idx]) return;
  const n = normalizePaymentMethod(pm);
  items[idx].pm = TR_IRR_METHODS.includes(n) ? n : 'حواله بانکی';
  renderMultiTrList();
}

async function setTrEntryMode(on) {
  const wantMulti = !!on;
  if (!!FORM_STATE.multiTr === wantMulti) return;
  if (wantMulti) {
    const curU = FORM_STATE.u || 'irr';
    const items = ensureMultiTrItems();
    const firstIsBlank = items.length === 1 && !items[0].amtR && !String(items[0].qStr || '').trim() && !items[0].b;
    if (firstIsBlank) {
      if (curU === 'irr') {
        const singleAmtR = byId('fq') ? Math.round(+byId('fq').dataset.r || 0) : 0;
        const singleB = byId('fb') ? byId('fb').value : '';
        items[0] = createEmptyMultiTrItem({ u: 'irr', amtR: singleAmtR, qStr: '', b: singleB });
      } else if (curU === 'g') {
        const wStr = byId('fw') ? byId('fw').value : '';
        items[0] = createEmptyMultiTrItem({ u: 'g', amtR: 0, qStr: wStr, b: '' });
      } else if (!isGoldBackedCoinMode()) {
        const qStr = byId('fq') ? byId('fq').value : '';
        items[0] = createEmptyMultiTrItem({ u: curU, amtR: 0, qStr, b: '' });
      } else {
        items[0] = createEmptyMultiTrItem({ u: curU });
      }
    }
    FORM_STATE.multiTrDefU = curU;
    FORM_STATE.goldCoin = false;
    FORM_STATE.multiTr = true;
    renderTransactionFields();
    return;
  }

  syncMultiTrItemsFromDom();
  const items = ensureMultiTrItems();
  const isItemFilled = it => it && (it.u === 'irr' ? it.amtR > 0 : parseNumber(it.qStr) > 0);
  const extraFilled = items.filter((it, idx) => idx > 0 && isItemFilled(it)).length;
  if (extraFilled > 0) {
    const ok = await showConfirm(`در حالت حواله چندموردی، ${toPersianDigits(extraFilled + 1)} ردیف وارد شده است. با بازگشت به «ثبت تکی»، فقط مورد اول نگه داشته می‌شود. ادامه می‌دهید؟`);
    if (!ok) return;
  }
  const first = items[0] || createEmptyMultiTrItem();
  FORM_STATE.multiTr = false;
  FORM_STATE.u = first.u || FORM_STATE.u || 'g';
  renderTransactionFields();
  if (FORM_STATE.u === 'irr') {
    if (byId('fq') && first.amtR > 0) setMoneyInputRial(byId('fq'), first.amtR);
    if (byId('fb')) byId('fb').value = first.b || '';
  } else if (FORM_STATE.u === 'g') {
    if (byId('fw') && first.qStr) { byId('fw').value = first.qStr; formatNumericInput(byId('fw')); }
  } else if (byId('fq') && first.qStr) {
    byId('fq').value = first.qStr;
    formatNumericInput(byId('fq'));
    recalculateFormTotals();
  }
}

// ================= معاملات اضافی درون همین سند (مختص شخص اول، و در صورت فعال بودن دوطرفه: شخص اول یا دوم) =================
function isDuoSecondPersonEnabled() {
  return !!(FORM_STATE && (FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell') && FORM_STATE.duo && FORM_STATE.pid2 && FORM_STATE.pid2 !== FORM_STATE.pid);
}

function getEffectiveExtraLineOwner(it) {
  return (isDuoSecondPersonEnabled() && it && it.owner === 'p2') ? 'p2' : 'p1';
}

function sanitizeExtraLineOwners() {
  if (!FORM_STATE || !Array.isArray(FORM_STATE.extraLines)) return;
  const allowP2 = isDuoSecondPersonEnabled();
  FORM_STATE.extraLines.forEach(it => {
    if (!it) return;
    if (!allowP2 || it.owner !== 'p2') it.owner = 'p1';
  });
}

function createEmptyBundleItem(k, u, owner) {
  const kind = ['buy', 'sell', 'recv', 'pay'].includes(k) ? k : 'pay';
  let unit = u || (kind === 'buy' || kind === 'sell' ? 'g' : 'irr');
  if ((kind === 'buy' || kind === 'sell') && unit === 'irr') unit = 'g';
  const defMz = (LEDGER_STATE && LEDGER_STATE.rt && LEDGER_STATE.rt.g) ? Math.round(+LEDGER_STATE.rt.g || 0) : 0;
  return {
    k: kind,
    u: unit,
    owner: (isDuoSecondPersonEnabled() && owner === 'p2') ? 'p2' : 'p1',
    qStr: '',
    amtR: 0,
    mzR: (kind === 'buy' || kind === 'sell') && unit === 'g' ? defMz : 0,
    rtR: 0,
    totR: 0,
    totCustom: false,
    pm: 'حواله بانکی',
    cm: 'now',
    ck: '',
    cd: '',
    origCk: '',
    origCdTs: 0,
    origCl: 0,
    origPend: false,
    b: '',
    party: '',
    ln: '',
    gW: '',
    gSt: '',
    gK: '',
    gLab: '',
    gOpen: false
  };
}

function ensureExtraLines() {
  if (!FORM_STATE) return [];
  if (!Array.isArray(FORM_STATE.extraLines)) FORM_STATE.extraLines = [];
  sanitizeExtraLineOwners();
  return FORM_STATE.extraLines;
}

function buildBundleUnitOptions(kind, selectedU) {
  const allowIrr = kind === 'recv' || kind === 'pay';
  const allUnits = (LEDGER_STATE && Array.isArray(LEDGER_STATE.units)) ? LEDGER_STATE.units : [];
  return UNIT_GROUPS
    .filter(([gk]) => allowIrr || gk !== 'cash')
    .map(([gk, glbl]) => {
      const units = allUnits.filter(x => getUnitGroup(x[0]) === gk && (allowIrr || x[0] !== 'irr'));
      if (!units.length) return '';
      return `<optgroup label="${escapeHtml(glbl)}">${units.map(x => `<option value="${x[0]}"${x[0] === selectedU ? ' selected' : ''}>${escapeHtml(x[1])}</option>`).join('')}</optgroup>`;
    }).join('');
}

function computeBundleItemCalc(it) {
  if (!it) return { valid: false, qNum: 0, qInt: 0, effInt: 0, totR: 0, rateR: 0, mzR: 0 };
  const isBs = it.k === 'buy' || it.k === 'sell';
  const u = it.u || (isBs ? 'g' : 'irr');
  const meta = getUnitMeta(u);
  const dec = meta[3];
  const scale = 10 ** dec;

  if (!isBs && u === 'irr') {
    const amtR = Math.round(+it.amtR || 0);
    return { valid: amtR > 0 && amtR <= MAX_SAFE_MONEY_RIAL, qNum: 0, qInt: 0, effInt: amtR, totR: amtR, rateR: 0, mzR: 0 };
  }

  let qNum = parseNumber(it.qStr);
  let qInt = qNum > 0 ? Math.round(qNum * scale) : 0;
  if (u === 'g' && it.gOpen) {
    const gw = parseNumber(it.gW), gk = parseNumber(it.gK);
    if (gw > 0 && gk > 0 && gk <= 1000) {
      qInt = Math.round((gw * gk / 750) * 1000);
      qNum = qInt / 1000;
    }
  }
  if (!isBs) {
    return { valid: qInt > 0 && (!isCoinUnit(u) || Number.isInteger(qNum)), qNum, qInt, effInt: qInt, totR: 0, rateR: 0, mzR: 0 };
  }

  const mzR = u === 'g' ? Math.round(+it.mzR || 0) : 0;
  const rtR = u !== 'g' ? Math.round(+it.rtR || 0) : 0;
  let totR = Math.round(+it.totR || 0);
  if (!it.totCustom) {
    if (u === 'g' && qNum > 0 && mzR > 0) totR = Math.round(qNum * mzR / getMizanDivisor());
    else if (u !== 'g' && qNum > 0 && rtR > 0) totR = Math.round(qNum * rtR);
    else totR = 0;
  }
  const rateR = (qInt > 0 && totR > 0) ? Math.round(totR / (qInt / scale)) : (u === 'g' ? (mzR > 0 ? Math.round(mzR / getMizanDivisor()) : 0) : rtR);
  const valid = qInt > 0 && totR > 0 && totR <= MAX_SAFE_MONEY_RIAL && (u !== 'g' || mzR > 0) && (!isCoinUnit(u) || Number.isInteger(qNum));
  return { valid, qNum, qInt, effInt: qInt, totR, rateR, mzR };
}

function syncBundleItemsFromDom() {
  if (!FORM_STATE || !Array.isArray(FORM_STATE.extraLines) || !FORM_STATE.extraLines.length) return;
  const items = FORM_STATE.extraLines;
  items.forEach((it, i) => {
    const isBs = it.k === 'buy' || it.k === 'sell';
    const qEl = byId('bd_q_' + i);
    if (qEl) {
      if (!isBs && it.u === 'irr') it.amtR = Math.round(+qEl.dataset.r || 0);
      else it.qStr = qEl.value;
    }
    if (isBs && it.u === 'g') {
      const mzEl = byId('bd_mz_' + i);
      if (mzEl) it.mzR = Math.round(+mzEl.dataset.r || 0);
    }
    if (isBs && it.u !== 'g') {
      const rtEl = byId('bd_rt_' + i);
      if (rtEl) it.rtR = Math.round(+rtEl.dataset.r || 0);
    }
    if (isBs && it.totCustom) {
      const totEl = byId('bd_tot_' + i);
      if (totEl) it.totR = Math.round(+totEl.dataset.r || 0);
    }
    if (!isBs && it.u === 'irr') {
      const bEl = byId('bd_b_' + i);
      if (bEl) it.b = bEl.value;
      if (normalizePaymentMethod(it.pm) === 'چک') {
        const ckEl = byId('bd_ck_' + i);
        if (ckEl) it.ck = ckEl.value;
        const cdEl = byId('bd_cd_' + i);
        if (cdEl) it.cd = cdEl.value;
      }
    }
    if (!isBs && it.u !== 'irr') {
      const ptEl = byId('bd_pt_' + i);
      if (ptEl) it.party = ptEl.value;
    }
    const lnEl = byId('bd_ln_' + i);
    if (lnEl) it.ln = lnEl.value;
    if (it.u === 'g' && it.gOpen) {
      const gwEl = byId('bd_gw_' + i);
      if (gwEl) it.gW = gwEl.value;
      const gkEl = byId('bd_gk_' + i);
      if (gkEl) it.gK = gkEl.value;
      const gstEl = byId('bd_gst_' + i);
      if (gstEl) it.gSt = gstEl.value;
      const glabEl = byId('bd_glab_' + i);
      if (glabEl) it.gLab = glabEl.value;
    }
  });
}

function updateBundleRowLive(idx) {
  const items = ensureExtraLines();
  const it = items[idx];
  if (!it) return;
  const calc = computeBundleItemCalc(it);
  if ((it.k === 'buy' || it.k === 'sell') && !it.totCustom) {
    it.totR = calc.totR;
    const totEl = byId('bd_tot_' + idx);
    if (totEl && document.activeElement !== totEl) setMoneyInputRial(totEl, calc.totR);
  }
  const eqEl = byId('bd_eq_' + idx);
  if (eqEl) {
    if (it.k === 'buy' || it.k === 'sell') {
      if (it.u === 'g' && calc.mzR > 0) {
        eqEl.textContent = `هر گرم: ${formatUnitAmount(Math.round(calc.mzR / getMizanDivisor()), 'irr')}` + (calc.qInt > 0 && it.gOpen ? ` · معادل ۷۵۰: ${formatUnitAmount(calc.qInt, 'g')}` : '');
      } else if (isCoinUnit(it.u) && calc.qNum > 0 && calc.totR > 0) {
        eqEl.textContent = `جمع: ${formatUnitAmount(calc.totR, 'irr')}`;
      } else {
        eqEl.textContent = '';
      }
    } else if (it.u === 'g' && it.gOpen && calc.qInt > 0) {
      eqEl.textContent = `وزن معادل ۷۵۰: ${formatUnitAmount(calc.qInt, 'g')}`;
    } else {
      eqEl.textContent = '';
    }
  }
  updateFormBalancePreview();
}

function onBundleMoneyInput(el, idx, key) {
  onMoneyInput(el);
  const items = ensureExtraLines();
  const it = items[idx];
  if (!it) return;
  const rVal = Math.round(+el.dataset.r || 0);
  if (key === 'amtR') it.amtR = rVal;
  else if (key === 'mzR') { it.mzR = rVal; it.totCustom = false; }
  else if (key === 'rtR') { it.rtR = rVal; it.totCustom = false; }
  else if (key === 'totR') { it.totR = rVal; it.totCustom = rVal > 0; }
  updateBundleRowLive(idx);
}

function onBundleQtyInput(idx, el) {
  formatNumericInput(el);
  const items = ensureExtraLines();
  const it = items[idx];
  if (!it) return;
  it.qStr = el.value;
  updateBundleRowLive(idx);
}

function onBundleFieldInput(idx, key, val) {
  const items = ensureExtraLines();
  if (!items[idx]) return;
  items[idx][key] = val;
  if (key === 'gW' || key === 'gK') {
    const it = items[idx];
    const gw = parseNumber(it.gW), gk = parseNumber(it.gK);
    if (gw > 0 && gk > 0 && gk <= 1000) {
      const eq = Math.round((gw * gk / 750) * 1000) / 1000;
      it.qStr = String(eq);
      const qEl = byId('bd_q_' + idx);
      if (qEl) qEl.value = formatNum(eq);
    }
    updateBundleRowLive(idx);
  }
}

function addExtraLine(kind, owner) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  const last = items[items.length - 1];
  const k = ['buy', 'sell', 'recv', 'pay'].includes(kind) ? kind : 'pay';
  const seedU = (k === 'buy' || k === 'sell')
    ? (last && last.u !== 'irr' ? last.u : (FORM_STATE.u && FORM_STATE.u !== 'irr' ? FORM_STATE.u : 'g'))
    : (last ? last.u : (FORM_STATE.u || 'g'));
  const effOwner = (isDuoSecondPersonEnabled() && owner === 'p2') ? 'p2' : 'p1';
  items.push(createEmptyBundleItem(k, seedU, effOwner));
  renderExtraLinesSection();
  const newIdx = items.length - 1;
  const focusEl = byId('bd_q_' + newIdx);
  if (focusEl) { try { focusEl.focus(); } catch (e) {} }
}

function removeExtraLine(idx) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  if (idx < 0 || idx >= items.length) return;
  items.splice(idx, 1);
  renderExtraLinesSection();
  updateFormBalancePreview();
}

function setExtraLineOwner(idx, owner) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  const it = items[idx];
  if (!it) return;
  // شخص سوم هرگز مجاز نیست؛ شخص دوم فقط وقتی معامله دوطرفه فعال باشد
  it.owner = (isDuoSecondPersonEnabled() && owner === 'p2') ? 'p2' : 'p1';
  renderExtraLinesSection();
  updateFormBalancePreview();
}

function setBundleItemKind(idx, kind) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  const it = items[idx];
  if (!it || it.k === kind) return;
  it.k = kind;
  if ((kind === 'buy' || kind === 'sell') && it.u === 'irr') {
    it.u = 'g';
    it.amtR = 0;
    it.qStr = '';
  }
  if (kind === 'buy' || kind === 'sell') {
    it.totCustom = false;
    if (it.u === 'g' && !it.mzR && LEDGER_STATE.rt && LEDGER_STATE.rt.g) it.mzR = Math.round(+LEDGER_STATE.rt.g || 0);
  }
  renderExtraLinesSection();
  updateFormBalancePreview();
}

function setBundleItemUnit(idx, u) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  const it = items[idx];
  if (!it || it.u === u) return;
  it.u = u;
  it.qStr = '';
  it.amtR = 0;
  it.totR = 0;
  it.totCustom = false;
  it.rtR = 0;
  if (u === 'g' && (it.k === 'buy' || it.k === 'sell')) {
    it.mzR = (LEDGER_STATE.rt && LEDGER_STATE.rt.g) ? Math.round(+LEDGER_STATE.rt.g || 0) : 0;
  }
  if (u !== 'g') it.gOpen = false;
  renderExtraLinesSection();
  updateFormBalancePreview();
}

function setBundleItemPm(idx, pm) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  if (!items[idx]) return;
  items[idx].pm = normalizePaymentMethod(pm);
  renderExtraLinesSection();
  updateFormBalancePreview();
}

function setBundleItemCm(idx, cm) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  if (!items[idx]) return;
  items[idx].cm = cm === 'clear' ? 'clear' : 'now';
  renderExtraLinesSection();
  updateFormBalancePreview();
}

function toggleBundleGoldDetails(idx) {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  if (!items[idx]) return;
  items[idx].gOpen = !items[idx].gOpen;
  renderExtraLinesSection();
}

function pickBundleCheckDate(idx) {
  const el = byId('bd_cd_' + idx);
  const initVal = el ? el.value : '';
  openCalendarPicker(initVal).then(v => {
    if (!v) return;
    const items = ensureExtraLines();
    if (items[idx]) items[idx].cd = v;
    if (el) el.value = v;
  });
}

function updateBundleSummary() {
  const box = byId('bd_summary');
  if (!box) return;
  const items = ensureExtraLines();
  if (!items.length) { box.innerHTML = ''; return; }
  const allowP2 = isDuoSecondPersonEnabled();
  const p1Name = FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'شخص اول';
  const p2Name = allowP2 ? getPersonName(FORM_STATE.pid2) : '';
  const m = FORM_STATE.mode, u = FORM_STATE.u;

  const byOwner = { p1: { uOrder: [], map: {} }, p2: { uOrder: [], map: {} } };
  const addNet = (owner, uk, dv) => {
    if (!uk || !dv) return;
    const slot = byOwner[owner === 'p2' && allowP2 ? 'p2' : 'p1'];
    if (!slot.map[uk]) { slot.map[uk] = 0; slot.uOrder.push(uk); }
    slot.map[uk] += dv;
  };
  let pendChkR = 0;
  try {
    if ((m === 'buy' || m === 'sell') && allowP2 && FORM_STATE.pid) {
      const dc = computeTwoSidedTrade();
      const sOwn = m === 'buy' ? 'p1' : 'p2';
      const bOwn = m === 'buy' ? 'p2' : 'p1';
      if (dc.active && dc.buyTot > 0 && dc.buyQ > 0) {
        addNet(sOwn, 'irr', -dc.buyTot);
        if (!FORM_STATE.duoRcv) addNet(sOwn, u, dc.buyQ);
      }
      if (dc.active && dc.sellTot > 0 && dc.sellQ > 0) {
        addNet(bOwn, 'irr', dc.sellTot);
        addNet(bOwn, u, -dc.sellQ);
      }
    } else if ((m === 'buy' || m === 'sell') && FORM_STATE.pid) {
      const q = readFormQuantityData();
      const tot = byId('tot') ? Math.round(+byId('tot').dataset.r || 0) : 0;
      if (tot > 0 && q.v > 0) {
        addNet('p1', 'irr', (m === 'sell' ? 1 : -1) * tot);
        if (!(m === 'buy' && FORM_STATE.duoRcv)) addNet('p1', u, (m === 'buy' ? 1 : -1) * q.v);
      }
    } else if ((m === 'recv' || m === 'pay') && FORM_STATE.pid) {
      const q = readFormQuantityData();
      const effU = isGoldBackedCoinMode() ? 'g' : u;
      const isPendChk = effU === 'irr' && normalizePaymentMethod(FORM_STATE.pm || 'نقد') === 'چک' && FORM_STATE.cm === 'clear';
      if (q.v > 0) {
        if (isPendChk) pendChkR += q.v;
        else addNet('p1', effU, (m === 'pay' ? 1 : -1) * q.v);
      }
    }
  } catch (e) {}

  let validExtra = 0;
  items.forEach(it => {
    const c = computeBundleItemCalc(it);
    if (!c.valid) return;
    validExtra++;
    const owner = getEffectiveExtraLineOwner(it);
    if (it.k === 'buy' || it.k === 'sell') {
      addNet(owner, 'irr', (it.k === 'sell' ? 1 : -1) * c.totR);
      addNet(owner, it.u, (it.k === 'buy' ? 1 : -1) * c.qInt);
    } else {
      const isPendChk = it.u === 'irr' && normalizePaymentMethod(it.pm || 'نقد') === 'چک' && it.cm === 'clear';
      if (isPendChk) pendChkR += c.effInt;
      else addNet(owner, it.u, (it.k === 'pay' ? 1 : -1) * c.effInt);
    }
  });

  const fmtSlot = (slot, label) => {
    if (!slot.uOrder.length) return '';
    const chips = slot.uOrder.map(uk => {
      const val = slot.map[uk];
      const sig = uk === 'irr' ? isSignificantMoney(val) : Math.abs(val) > 0;
      if (!sig) return `<span class="bd-net-chip zero"><b>${escapeHtml(getUnitMeta(uk)[1])}:</b> تسویه (۰)</span>`;
      return `<span class="bd-net-chip ${val > 0 ? 'd' : 'c'}"><b>${escapeHtml(getUnitMeta(uk)[1])}:</b> ${formatUnitAmount(Math.abs(val), uk)} (${val > 0 ? 'طلب ما' : 'بدهی ما'})</span>`;
    }).join('');
    return `<div style="margin-top:4px"><small style="color:var(--mut);font-weight:700;display:block;margin-bottom:3px">${escapeHtml(label)}</small><div class="bd-net-row">${chips}</div></div>`;
  };

  const body = allowP2
    ? fmtSlot(byOwner.p1, `اثر خالص روی «${p1Name}» (شخص اول):`) + fmtSlot(byOwner.p2, `اثر خالص روی «${p2Name}» (شخص دوم):`)
    : fmtSlot(byOwner.p1, `اثر خالص کل سند روی «${p1Name}»:`);

  box.innerHTML = `<div class="bd-sum-head"><b>جمع کل این سند (${toPersianDigits(1 + validExtra)} معامله آماده از ${toPersianDigits(1 + items.length)})</b></div>` +
    (body || '<small style="color:var(--mut)">مقادیر ردیف‌های اضافی را وارد کنید تا اثر خالص کل سند نمایش داده شود.</small>') +
    (pendChkR > 0 ? `<small class="w" style="display:block;margin-top:4px">چک معلق (پس از وصول): ${formatUnitAmount(pendChkR, 'irr')}</small>` : '');
}

function renderExtraLinesSection() {
  const card = byId('extra_lines_card');
  if (!card || !FORM_STATE) return;
  if (!['buy', 'sell', 'recv', 'pay'].includes(FORM_STATE.mode)) {
    card.style.display = 'none';
    card.innerHTML = '';
    return;
  }
  card.style.display = '';
  const items = ensureExtraLines();
  card.className = 'card extra-lines-card' + (items.length ? ' has-items' : '');

  const allowP2 = isDuoSecondPersonEnabled();
  const p1Name = FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'شخص اول';
  const p2Name = allowP2 ? getPersonName(FORM_STATE.pid2) : '';
  const ruleText = allowP2
    ? `فقط «${escapeHtml(p1Name)}» یا «${escapeHtml(p2Name)}» (دوطرفه فعال)`
    : `فقط «${escapeHtml(p1Name)}»`;

  const kindMeta = [
    ['buy', 'خرید', 't-buy'],
    ['sell', 'فروش', 't-sell'],
    ['recv', 'دریافت', 't-recv'],
    ['pay', 'پرداخت', 't-pay']
  ];

  const cardsHtml = items.map((it, idx) => {
    const isBs = it.k === 'buy' || it.k === 'sell';
    const isIrrCash = !isBs && it.u === 'irr';
    const isChk = isIrrCash && normalizePaymentMethod(it.pm || 'نقد') === 'چک';
    const uMeta = getUnitMeta(it.u);
    const dec = uMeta[3];
    const qLbl = isCoinUnit(it.u) ? 'تعداد (عدد)' : dec === 3 ? (it.u === 'g' ? 'وزن طلای ۷۵۰ (گرم)' : 'وزن (گرم)') : 'مقدار';
    const effOwner = getEffectiveExtraLineOwner(it);

    const ownerBar = allowP2
      ? `<div class="bd-owner-bar">
          <button type="button" class="bd-owner-btn${effOwner === 'p1' ? ' on' : ''}" onclick="setExtraLineOwner(${idx},'p1')">شخص اول: ${escapeHtml(p1Name)}</button>
          <button type="button" class="bd-owner-btn p2${effOwner === 'p2' ? ' on' : ''}" onclick="setExtraLineOwner(${idx},'p2')">شخص دوم: ${escapeHtml(p2Name)}</button>
        </div>`
      : '';
    const ownerTag = allowP2
      ? `<span class="bd-owner-tag${effOwner === 'p2' ? ' p2' : ''}">${effOwner === 'p2' ? 'شخص دوم' : 'شخص اول'}</span>`
      : '';

    const kindBtns = kindMeta.map(([k, lbl, cls]) => `<button type="button" class="bd-kbtn ${cls}${it.k === k ? ' on' : ''}" onclick="setBundleItemKind(${idx},'${k}')">${lbl}</button>`).join('');
    const unitSel = `<div class="f"><label for="bd_u_${idx}">کالا / واحد</label><select id="bd_u_${idx}" onchange="setBundleItemUnit(${idx},this.value)">${buildBundleUnitOptions(it.k, it.u)}</select></div>`;
    const qtyField = isIrrCash
      ? `<div class="f"><label for="bd_q_${idx}">مبلغ (${escapeHtml(getCurrencyName())})</label><input class="n mny" id="bd_q_${idx}" inputmode="numeric" placeholder="۰" oninput="onBundleMoneyInput(this,${idx},'amtR')"><small class="wd" id="bd_q_${idx}_w"></small></div>`
      : `<div class="f"><label for="bd_q_${idx}">${qLbl}</label><input class="n" id="bd_q_${idx}" inputmode="decimal" placeholder="${isCoinUnit(it.u) ? 'مثلاً ۱۰' : 'مثلاً ۱۰۰'}" value="${escapeHtml(it.qStr || '')}" oninput="onBundleQtyInput(${idx},this)"></div>`;

    let bsFields = '';
    if (isBs) {
      const rateField = it.u === 'g'
        ? `<div class="f"><label for="bd_mz_${idx}">مظنه (${escapeHtml(getCurrencyName())})</label><input class="n mny" id="bd_mz_${idx}" inputmode="numeric" placeholder="مثلاً ..." oninput="onBundleMoneyInput(this,${idx},'mzR')"><small class="wd" id="bd_mz_${idx}_w"></small></div>`
        : `<div class="f"><label for="bd_rt_${idx}">نرخ هر واحد (${escapeHtml(getCurrencyName())})</label><input class="n mny" id="bd_rt_${idx}" inputmode="numeric" placeholder="۰" oninput="onBundleMoneyInput(this,${idx},'rtR')"><small class="wd" id="bd_rt_${idx}_w"></small></div>`;
      const totField = `<div class="f"><label for="bd_tot_${idx}">مبلغ کل (${escapeHtml(getCurrencyName())})</label><input class="n mny" id="bd_tot_${idx}" inputmode="numeric" placeholder="خودکار" oninput="onBundleMoneyInput(this,${idx},'totR')"><small class="wd" id="bd_tot_${idx}_w"></small></div>`;
      bsFields = `<div class="duo">${rateField}${totField}</div>`;
    }

    let cashFields = '';
    if (isIrrCash) {
      const pmBtns = PAYMENT_METHODS.map(pmName => `<button type="button" class="chip${normalizePaymentMethod(it.pm) === pmName ? ' on' : ''}" onclick="setBundleItemPm(${idx},'${pmName}')">${pmName}</button>`).join('');
      const chkFields = isChk
        ? `<div class="duo" style="margin-top:6px">
            <div class="f"><label for="bd_ck_${idx}">شماره چک</label><input class="n" id="bd_ck_${idx}" value="${escapeHtml(it.ck || '')}" oninput="onBundleFieldInput(${idx},'ck',this.value)"></div>
            <div class="f"><label for="bd_cd_${idx}">سررسید چک</label><div class="dr"><input class="n" id="bd_cd_${idx}" value="${escapeHtml(it.cd || '')}" placeholder="1405/08/30" oninput="onBundleFieldInput(${idx},'cd',this.value)"><button type="button" class="sm" onclick="pickBundleCheckDate(${idx})">تقویم</button></div></div>
          </div>
          <div class="cards two" style="margin-top:6px">
            <button type="button" class="chip${it.cm !== 'clear' ? ' on' : ''}" onclick="setBundleItemCm(${idx},'now')">ثبت قطعی در حساب</button>
            <button type="button" class="chip${it.cm === 'clear' ? ' on' : ''}" onclick="setBundleItemCm(${idx},'clear')">معلق تا وصول</button>
          </div>`
        : '';
      cashFields = `<div class="bd-pm-bar">${pmBtns}</div>${chkFields}<div class="f" style="margin-top:6px"><label for="bd_b_${idx}">بابت (اختیاری)</label><input id="bd_b_${idx}" value="${escapeHtml(it.b || '')}" placeholder="مثلاً علی‌الحساب / تسویه" oninput="onBundleFieldInput(${idx},'b',this.value)"></div>`;
    } else if (!isBs) {
      cashFields = `<div class="f"><label for="bd_pt_${idx}">${it.k === 'recv' ? 'تحویل‌دهنده (اختیاری)' : 'تحویل‌گیرنده (اختیاری)'}</label><input id="bd_pt_${idx}" value="${escapeHtml(it.party || '')}" oninput="onBundleFieldInput(${idx},'party',this.value)"></div>`;
    }

    const goldBtn = it.u === 'g'
      ? `<button type="button" class="sm bd-gold-toggle" onclick="toggleBundleGoldDetails(${idx})">${it.gOpen ? 'بستن مشخصات آبشده' : 'مشخصات آبشده (وزن ترازو / عیار / انگ)'}</button>`
      : '';
    const goldBox = (it.u === 'g' && it.gOpen)
      ? `<div class="bd-gold-box">
          <div class="duo">
            <div class="f"><label for="bd_gw_${idx}">وزن ترازو (گرم)</label><input class="n" id="bd_gw_${idx}" inputmode="decimal" value="${escapeHtml(it.gW || '')}" oninput="onBundleFieldInput(${idx},'gW',this.value)"></div>
            <div class="f"><label for="bd_gk_${idx}">عیار (مثلاً ۷۵۰ یا ۷۴۵)</label><input class="n" id="bd_gk_${idx}" inputmode="decimal" value="${escapeHtml(it.gK || '')}" oninput="onBundleFieldInput(${idx},'gK',this.value)"></div>
          </div>
          <div class="duo">
            <div class="f"><label for="bd_gst_${idx}">شماره انگ</label><input class="n" id="bd_gst_${idx}" value="${escapeHtml(it.gSt || '')}" oninput="onBundleFieldInput(${idx},'gSt',this.value)"></div>
            <div class="f"><label for="bd_glab_${idx}">نام آزمایشگاه</label><input id="bd_glab_${idx}" value="${escapeHtml(it.gLab || '')}" oninput="onBundleFieldInput(${idx},'gLab',this.value)"></div>
          </div>
        </div>`
      : '';

    return `<div class="bundle-card k-${it.k}" id="bd_card_${idx}">
      <div class="bundle-card-head">
        <b class="bundle-num">ردیف اضافی ${toPersianDigits(idx + 1)}</b>
        ${ownerTag}
        <div class="bd-kind-bar">${kindBtns}</div>
        <button type="button" class="sm bad" onclick="removeExtraLine(${idx})">حذف</button>
      </div>
      ${ownerBar}
      <div class="duo">${unitSel}${qtyField}</div>
      ${bsFields}
      <div class="eq" id="bd_eq_${idx}"></div>
      ${cashFields}
      ${goldBtn}${goldBox}
      <div class="f" style="margin-top:6px"><label for="bd_ln_${idx}">توضیح این ردیف (اختیاری)</label><input id="bd_ln_${idx}" value="${escapeHtml(it.ln || '')}" placeholder="مثلاً بخشی از قرارداد یا شماره پاکت" oninput="onBundleFieldInput(${idx},'ln',this.value)"></div>
    </div>`;
  }).join('');

  card.innerHTML = `<div class="extra-lines-head">
      <div class="lbl">معامله دیگر در همین سند${items.length ? ` (${toPersianDigits(items.length)} ردیف اضافی)` : ''}</div>
      <span class="extra-lines-rule">${ruleText}</span>
    </div>
    ${items.length ? `<div class="bundle-list">${cardsHtml}</div>` : ''}
    <div class="bundle-add-bar" style="${items.length ? '' : 'margin-top:2px'}">
      <span class="bundle-add-lbl">افزودن به همین سند:</span>
      <button type="button" class="sm t-buy" onclick="addExtraLine('buy')">+ خرید</button>
      <button type="button" class="sm t-sell" onclick="addExtraLine('sell')">+ فروش</button>
      <button type="button" class="sm t-recv" onclick="addExtraLine('recv')">+ دریافت</button>
      <button type="button" class="sm t-pay" onclick="addExtraLine('pay')">+ پرداخت</button>
    </div>
    ${items.length ? '<div class="bundle-net-box" id="bd_summary"></div>' : ''}`;

  items.forEach((it, idx) => {
    const isBs = it.k === 'buy' || it.k === 'sell';
    if (!isBs && it.u === 'irr' && byId('bd_q_' + idx) && it.amtR > 0) setMoneyInputRial(byId('bd_q_' + idx), it.amtR);
    if (it.u !== 'irr' && byId('bd_q_' + idx)) byId('bd_q_' + idx).value = it.qStr || '';
    if (isBs && it.u === 'g' && byId('bd_mz_' + idx) && it.mzR > 0) setMoneyInputRial(byId('bd_mz_' + idx), it.mzR);
    if (isBs && it.u !== 'g' && byId('bd_rt_' + idx) && it.rtR > 0) setMoneyInputRial(byId('bd_rt_' + idx), it.rtR);
    if (isBs && byId('bd_tot_' + idx)) {
      const c = computeBundleItemCalc(it);
      if (c.totR > 0) setMoneyInputRial(byId('bd_tot_' + idx), c.totR);
    }
    if (byId('bd_ln_' + idx)) byId('bd_ln_' + idx).value = it.ln || '';
    if (!isBs && it.u === 'irr' && byId('bd_b_' + idx)) byId('bd_b_' + idx).value = it.b || '';
    if (!isBs && it.u === 'irr' && normalizePaymentMethod(it.pm) === 'چک') {
      if (byId('bd_ck_' + idx)) byId('bd_ck_' + idx).value = it.ck || '';
      if (byId('bd_cd_' + idx)) byId('bd_cd_' + idx).value = it.cd || '';
    }
    if (!isBs && it.u !== 'irr' && byId('bd_pt_' + idx)) byId('bd_pt_' + idx).value = it.party || '';
    if (it.u === 'g' && it.gOpen) {
      if (byId('bd_gw_' + idx)) byId('bd_gw_' + idx).value = it.gW || '';
      if (byId('bd_gk_' + idx)) byId('bd_gk_' + idx).value = it.gK || '';
      if (byId('bd_gst_' + idx)) byId('bd_gst_' + idx).value = it.gSt || '';
      if (byId('bd_glab_' + idx)) byId('bd_glab_' + idx).value = it.gLab || '';
    }
    const eqEl = byId('bd_eq_' + idx);
    if (eqEl) {
      const c = computeBundleItemCalc(it);
      if (isBs && it.u === 'g' && c.mzR > 0) {
        eqEl.textContent = `هر گرم: ${formatUnitAmount(Math.round(c.mzR / getMizanDivisor()), 'irr')}` + (c.qInt > 0 && it.gOpen ? ` · معادل ۷۵۰: ${formatUnitAmount(c.qInt, 'g')}` : '');
      } else if (isBs && isCoinUnit(it.u) && c.qNum > 0 && c.totR > 0) {
        eqEl.textContent = `جمع: ${formatUnitAmount(c.totR, 'irr')}`;
      }
    }
  });
  if (items.length) updateBundleSummary();
}

function prepareExtraLinesForSubmit() {
  syncBundleItemsFromDom();
  const items = ensureExtraLines();
  const allowP2 = isDuoSecondPersonEnabled();
  const p1Rows = [];
  const p2Rows = [];

  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const rowNum = toPersianDigits(i + 1);
    const isBs = it.k === 'buy' || it.k === 'sell';
    const calc = computeBundleItemCalc(it);
    if (isCoinUnit(it.u) && calc.qNum > 0 && !Number.isInteger(calc.qNum)) {
      showAlert(`تعداد سکه در ردیف اضافی ${rowNum} باید عدد صحیح باشد.`);
      return { ok: false, p1Rows: [], p2Rows: [] };
    }
    if (!calc.valid) {
      showAlert(`اطلاعات ردیف اضافی ${rowNum} (${TX_LABELS[it.k]} · ${getUnitMeta(it.u)[1]}) کامل یا معتبر نیست.`);
      return { ok: false, p1Rows: [], p2Rows: [] };
    }
    const lnVal = String(it.ln || '').replace(/[<>&"`']/g, '').trim().slice(0, 160);
    let gObj = null;
    if (it.u === 'g' && it.gOpen && (String(it.gW || '').trim() || String(it.gK || '').trim())) {
      const gw = parseNumber(it.gW), gk = parseNumber(it.gK);
      if (gw <= 0 || gk <= 0 || gk > 1000) {
        showAlert(`وزن یا عیار آبشده در ردیف اضافی ${rowNum} نامعتبر است.`);
        return { ok: false, p1Rows: [], p2Rows: [] };
      }
      gObj = { w: gw, k: gk, st: String(it.gSt || '').replace(/[<>&"`']/g, '').trim().slice(0, 60), lab: String(it.gLab || '').replace(/[<>&"`']/g, '').trim().slice(0, 80) };
    }

    const owner = (allowP2 && it.owner === 'p2') ? 'p2' : 'p1';
    const targetArr = owner === 'p2' ? p2Rows : p1Rows;
    if (isBs) {
      const d = { it: it.u, q: calc.qInt, r: calc.rateR, bundle: 1 };
      if (it.u === 'g') d.m = calc.mzR;
      if (isCoinUnit(it.u)) d.c = calc.qNum;
      if (gObj) d.g = gObj;
      if (lnVal) d.ln = lnVal;
      const dLeg = { lg: 1, bundle: 1 };
      if (gObj) dLeg.g = gObj;
      targetArr.push({
        k: it.k,
        legs: [
          { u: 'irr', v: (it.k === 'sell' ? 1 : -1) * calc.totR, d },
          { u: it.u, v: (it.k === 'buy' ? 1 : -1) * calc.qInt, d: dLeg }
        ]
      });
    } else {
      const d = { bundle: 1 };
      if (lnVal) d.ln = lnVal;
      if (it.u === 'irr') {
        d.pm = normalizePaymentMethod(it.pm || 'نقد');
        const bVal = String(it.b || '').replace(/[<>&"`']/g, '').trim().slice(0, 120);
        if (bVal) d.b = bVal;
        if (d.pm === 'چک') {
          d.ck = String(it.ck || '').replace(/[<>&"`']/g, '').trim().slice(0, 40);
          d.cd = parseJalaliDate(it.cd || '', it.origCdTs || 0);
          if (!d.cd) {
            showAlert(`سررسید چک در ردیف اضافی ${rowNum} را با دکمه «تقویم» انتخاب کنید.`);
            return { ok: false, p1Rows: [], p2Rows: [] };
          }
          const sameChk = it.origCl && it.origCk === d.ck && startOfDayTs(it.origCdTs) === startOfDayTs(d.cd);
          if (it.cm === 'clear') { d.pend = 1; d.cl = (sameChk && it.origPend) ? it.origCl : 0; }
          else { d.cl = (sameChk && !it.origPend) ? it.origCl : 0; }
        }
      } else {
        const ptVal = String(it.party || '').replace(/[<>&"`']/g, '').trim().slice(0, 80);
        if (ptVal) { if (it.k === 'recv') d.rf = ptVal; else d.pt = ptVal; }
        if (gObj) d.g = gObj;
      }
      targetArr.push({
        k: it.k,
        legs: [{ u: it.u, v: (it.k === 'pay' ? 1 : -1) * calc.effInt, d }]
      });
    }
  }

  return { ok: true, p1Rows, p2Rows };
}

function renderTransactionFields() {
  if (byId('fp_party')) FORM_STATE.party = byId('fp_party').value;
  if (isMultiIrrMode()) syncMultiItemsFromDom();
  if (isMultiTrMode()) syncMultiTrItemsFromDom();
  if (isMultiGoldMode()) syncMeltedPiecesFromDom();
  const u = FORM_STATE.u, g = getUnitGroup(u), pm = isPricedTransactionMode(), isCv = FORM_STATE.mode === 'cv', d = getUnitMeta(u)[3], ga = isGoldAmountMode();
  const duo = (a, b) => `<div class="duo">${a}${b}</div>`;
  const hideCash = pm && !isCv;

  if (isCv) {
    const dir = getConvertDirection();
    const isSilver = isSilverConvertDir(dir);
    const metalLbl = isSilver ? 'نقره ۹۹۹' : 'طلای ۷۵۰';
    const remHelper = `<div class="row" style="margin:6px 0"><button type="button" class="sm pri" onclick="fillConvertFullBalance()">تبدیل کل مانده (صفر شدن)</button><div style="display:flex;align-items:center;gap:6px;flex:1 1 170px;min-width:0;max-width:100%"><label for="cv_rem" style="font-size:13px;white-space:nowrap">یا مانده نهایی دلخواه:</label><input class="n" id="cv_rem" placeholder="مثلاً ۰ یا ۰/۵" inputmode="decimal" oninput="applyConvertDesiredRemaining()" style="min-height:36px;padding:6px 8px;flex:1;min-width:0"></div></div>`;
    let f = `<div id="cv_bals"></div><div id="cv_untouched"></div>` +
      `<div class="lbl">جهت تبدیل</div>` +
      `<div class="cards two" style="margin-bottom:8px">` +
      `<button type="button" class="opt cv-dir-btn${dir === 'irr2g' ? ' on' : ''}" onclick="setConvertDirection('irr2g')"><span>پول ← طلای ۷۵۰</span><small>تبدیل بدهی/طلب پولی به وزن طلای ۷۵۰</small></button>` +
      `<button type="button" class="opt cv-dir-btn${dir === 'g2irr' ? ' on' : ''}" onclick="setConvertDirection('g2irr')"><span>طلای ۷۵۰ ← پول</span><small>تبدیل بدهی/طلب طلایی به مبلغ پولی</small></button>` +
      `<button type="button" class="opt cv-dir-btn${dir === 'irr2ag' ? ' on' : ''}" onclick="setConvertDirection('irr2ag')"><span>پول ← نقره ۹۹۹</span><small>تبدیل بدهی/طلب پولی به وزن نقره ۹۹۹</small></button>` +
      `<button type="button" class="opt cv-dir-btn${dir === 'ag2irr' ? ' on' : ''}" onclick="setConvertDirection('ag2irr')"><span>نقره ۹۹۹ ← پول</span><small>تبدیل بدهی/طلب نقره به مبلغ پولی</small></button>` +
      `</div>` +
      `<div class="eq" id="cvh" style="margin-bottom:6px"></div>` +
      `<div id="cv_refs"></div>`;

    const rateField = isSilver
      ? renderCvRateFieldHtml('rt', 'نرخ توافقی هر گرم نقره ۹۹۹', 'ag')
      : renderCvRateFieldHtml('mz', 'مظنه توافقی طلا (قیمت مثقال)', 'g');

    if (dir === 'irr2g' || dir === 'irr2ag') {
      f += renderMoneyFieldHtml('fq', 'مبلغ پولی تبدیل‌شونده (' + getCurrencyName() + ')') + remHelper +
        duo(rateField, renderTextFieldHtml('fw', `وزن ${metalLbl} معادل (گرم) — محاسبه خودکار`, 'readonly tabindex="-1"')) +
        (isSilver ? '' : '<div class="eq" id="pg"></div>');
    } else {
      f += duo(renderTextFieldHtml('fw', `وزن ${metalLbl} تبدیل‌شونده (گرم)`, 'inputmode="decimal" oninput="formatNumericInput(this);FORM_STATE.cvRef=null;refreshConvertRefChipsUi();recalculateFormTotals(\'fw\')"'), rateField) +
        remHelper + (isSilver ? '' : '<div class="eq" id="pg"></div>') + renderMoneyFieldHtml('tot', 'مبلغ پولی معادل (' + getCurrencyName() + ') — محاسبه خودکار', 'readonly tabindex="-1"');
    }
    f += '<div class="cv-prev" id="cv_prev"></div>';
    byId('fl').innerHTML = f;
    initConvertSourceBalance();
    return;
  }

  const trMultiToggleHtml = FORM_STATE.mode === 'tr'
    ? `<div class="cards two" style="margin-bottom:8px">
        <button type="button" class="chip${FORM_STATE.multiTr ? '' : ' on'}" onclick="setTrEntryMode(false)">ثبت تکی</button>
        <button type="button" class="chip${FORM_STATE.multiTr ? ' on' : ''}" onclick="setTrEntryMode(true)">ثبت چندموردی در یک سند</button>
      </div>`
    : '';

  if (isMultiTrMode()) {
    if (byId('tp')) byId('tp').innerHTML = '';
    if (byId('sb')) byId('sb').innerHTML = '';
    const defU = FORM_STATE.multiTrDefU || 'irr';
    const defPm = TR_IRR_METHODS.includes(normalizePaymentMethod(FORM_STATE.multiTrDefPm)) ? normalizePaymentMethod(FORM_STATE.multiTrDefPm) : 'حواله بانکی';
    byId('fl').innerHTML = trMultiToggleHtml +
      `<div class="callout" style="margin-bottom:8px"><small>می‌توانید چند حواله (پولی، طلا، سکه، پارسیان یا ارز — از یک نوع یا ترکیبی) را پشت‌سرهم وارد کرده و همه را با هم در یک سند حواله از شخص اول به شخص دوم ثبت کنید.</small></div>` +
      `<div class="mi-quick">
        <div class="lbl" style="margin-bottom:4px">تنظیمات مشترک سریع <small style="font-weight:500">(اختیاری — برای ثبت پشت‌سرهم)</small></div>
        <div class="duo mtr-row-fields" style="margin-bottom:6px">
          <div class="f"><label for="mtr_def_u">واحد پیش‌فرض</label>${buildMultiTrUnitSelectHtml('mtr_def_u', defU, 'setMultiTrDefaultUnit(this.value)')}</div>
          ${renderTextFieldHtml('mtr_def_b', 'بابت / شرح مشترک', `value="${escapeHtml(FORM_STATE.multiTrDefB || '')}" placeholder="مثلاً بابت تسویه / تحویل از شخص اول"`, '')}
        </div>
        <div id="mtr_def_pm_wrap" style="${defU === 'irr' ? '' : 'display:none'}">
          <div class="cards" id="mtr_def_pm_bar" style="margin-bottom:6px">${TR_IRR_METHODS.map(pmName => `<button type="button" class="chip${defPm === pmName ? ' on' : ''}" onclick="setMultiTrDefaultPm('${pmName}')">${pmName}</button>`).join('')}</div>
        </div>
        <button type="button" class="sm" onclick="applyMultiTrDefaultsToAll()">اعمال به همه ردیف‌ها</button>
      </div>` +
      `<div class="mi-sticky-sum" id="mtr_sticky_sum"><span>۰ / ۱ ردیف</span><b>۰</b></div>` +
      `<div class="mi-toolbar"><small>برای سرعت بیشتر در موبایل ردیف‌های پرشده را جمع کنید:</small><span class="row" style="margin:0;gap:6px"><button type="button" class="sm" onclick="toggleAllMultiCardsCollapse('mtr',true)">جمع‌کردن همه</button><button type="button" class="sm" onclick="toggleAllMultiCardsCollapse('mtr',false)">باز کردن همه</button></span></div>` +
      `<div class="mi-list" id="mtr_list"></div>` +
      `<div class="mi-add-bar">
        <button type="button" class="pri" onclick="addMultiTrItem(1)">+ افزودن مورد جدید</button>
        <button type="button" onclick="addMultiTrItem(5)">+ افزودن ۵ ردیف</button>
      </div>` +
      `<div class="mi-sum" id="mtr_sum"></div>`;
    renderMultiTrList();
    return;
  }

  if (byId('tp')) {
    byId('tp').innerHTML = UNIT_GROUPS.filter(x => !(hideCash && x[0] === 'cash'))
      .map(([x, n]) => `<button type="button" class="opt${x === g ? ' on' : ''}" onclick="selectFormUnit('${x === g ? u : GROUP_DEFAULT_UNITS[x]}')">${n}</button>`)
      .join('');
  }

  if (byId('sb')) {
    byId('sb').innerHTML = ['g', 'cb', 'cn', 'sv', 'm'].includes(g)
      ? LEDGER_STATE.units.filter(a => getUnitGroup(a[0]) === g).map(a => `<button type="button" class="chip${a[0] === u ? ' on' : ''}" onclick="selectFormUnit('${a[0]}')">${escapeHtml(a[1])}</button>`).join('')
      : '';
  }

  let f = trMultiToggleHtml;
  if (!pm && isCoinUnit(u)) {
    const gcOn = !!FORM_STATE.goldCoin;
    f += `<div class="cards two" style="margin-bottom:8px"><button type="button" class="chip${gcOn ? '' : ' on'}" onclick="toggleGoldBackedCoin(false)">ثبت تعدادی سکه</button><button type="button" class="chip${gcOn ? ' on' : ''}" onclick="toggleGoldBackedCoin(true)">طلایی کردن سکه (معادل ۷۵۰)</button></div>`;
    if (gcOn) {
      byId('sb').innerHTML = '';
      const codes = getCoinGroupCodes(g);
      const stdK = getFixedCoinPurity(u) || 900;
      const fixedK = (FORM_STATE.edit && FORM_STATE.editCoinPurity > 0) ? FORM_STATE.editCoinPurity : stdK;
      const kNote = fixedK !== stdK ? 'عیار ثبت‌شده سند' : 'ثابت';
      f += `<div class="gc-box"><div class="lbl">تعداد سکه‌های ${g === 'cn' ? 'غیربانکی' : 'بانکی'} (تمام، نیم یا ربع)</div>` +
        codes.map(c => `<div class="gc-row"><b>${escapeHtml(getUnitMeta(c)[1])}</b><div><label for="gcq_${c}" style="font-size:12px">تعداد *</label><input class="n" id="gcq_${c}" placeholder="وارد کنید" inputmode="numeric" oninput="updateGoldCoinSummary()"></div><div><label for="gcw_${c}" style="font-size:12px">وزن هر عدد (گرم)</label><input class="n" id="gcw_${c}" value="${LEDGER_STATE.cw[c] || 0}" inputmode="decimal" oninput="updateGoldCoinSummary()"></div></div>`).join('') +
        `<div class="eq" id="gc_k_info" style="margin-top:8px">عیار استاندارد سکه‌های ${g === 'cn' ? 'غیربانکی' : 'بانکی'}: <b class="num">${toPersianDigits(fixedK)}</b> (${kNote})</div>` +
        `<div id="gc_sum" style="margin-top:8px"></div></div>` +
        buildExternalPartyFieldHtml();
      byId('fl').innerHTML = f;
      renderPaymentMethodFields();
      updateGoldCoinSummary();
      return;
    }
  }

  if (u === 'g' && pm) {
    f += `<div class="cards two"><button type="button" class="chip${ga ? '' : ' on'}" onclick="setGoldEntryMode('w')">ورود بر اساس وزن</button><button type="button" class="chip${ga ? ' on' : ''}" onclick="setGoldEntryMode('a')">ورود بر اساس مبلغ</button></div>`;
    const mzGrtRow = duo(renderMoneyFieldHtml('mz', 'مظنه (قیمت مثقال) *'), renderMoneyFieldHtml('grt', 'نرخ هر گرم طلا (۷۵۰)'));
    f += ga
      ? mzGrtRow + duo(renderMoneyFieldHtml('tot', 'مبلغ معامله *'), renderTextFieldHtml('fw', 'وزن معادل (گرم) — محاسبه خودکار', 'readonly tabindex="-1"')) + '<div class="eq" id="eq" style="display:none"></div><div class="eq" id="pg" style="display:none"></div>'
      : mzGrtRow + duo(renderTextFieldHtml('fw', 'وزن (گرم) *', 'inputmode="decimal" oninput="formatNumericInput(this);recalculateFormTotals(\'fw\')"'), renderMoneyFieldHtml('tot', 'مبلغ کل — محاسبه خودکار', 'readonly tabindex="-1"')) + '<div class="eq" id="pg" style="display:none"></div>';
  } else if (u === 'g' && isGoldWeightOnlyMode()) {
    f += renderTextFieldHtml('fw', 'وزن (گرم) *', 'inputmode="decimal" oninput="formatNumericInput(this);recalculateFormTotals()"');
  } else if (u === 'g') {
    const labDatalistHtml = typeof buildLabDatalistHtml === 'function'
      ? buildLabDatalistHtml('dl_labs')
      : `<datalist id="dl_labs">${LEDGER_STATE.people.filter(p => !p.arch && p.role === 'lab').map(p => `<option value="${escapeHtml(p.biz || p.name)}"></option>`).join('')}</datalist>`;
    const multiGoldOn = !!FORM_STATE.multiGold;
    const isPayGold = FORM_STATE.mode === 'pay';
    const goldModeBar = `<div class="cards two" style="margin-bottom:8px">
      <button type="button" class="chip${multiGoldOn ? '' : ' on'}" onclick="setMeltedEntryMode(false)">ثبت تکی آبشده</button>
      <button type="button" class="chip${multiGoldOn ? ' on' : ''}" onclick="setMeltedEntryMode(true)">ثبت چند قطعه در یک سند</button>
    </div>` + (isPayGold && typeof openSafeMeltedPickerModal === 'function'
      ? `<div style="margin-bottom:8px"><button type="button" class="sm pri" onclick="openSafeMeltedPickerModal()">انتخاب قطعات از صندوق هوشمند</button></div>`
      : '');
    if (multiGoldOn) {
      f += goldModeBar +
        `<div class="callout" style="margin-bottom:8px"><small>می‌توانید چند قطعه آبشده با انگ، عیار و آزمایشگاه‌های مختلف را در یک سند ثبت کنید. مجموع وزن ترازو و مجموع وزن معادل ۷۵۰ هم‌زمان محاسبه می‌شود.</small></div>` +
        `<div class="mi-list" id="mg_list"></div>` +
        `<div class="mi-add-bar">
          <button type="button" class="pri" onclick="addMeltedPieceRow()">+ افزودن قطعه آبشده</button>
        </div>` +
        `<div class="mi-sum" id="mg_sum"></div>` +
        labDatalistHtml +
        buildExternalPartyFieldHtml();
    } else {
      const pendAssayOn = !!FORM_STATE.pendAssay;
      f += goldModeBar +
        `<div class="assay-chip-bar"><button type="button" class="chip${pendAssayOn ? ' on' : ''}" onclick="togglePendingAssay()">${pendAssayOn ? '✔ ' : ''}عیار موقت (به شرط ری آزمایشگاه)</button></div>` +
        '<div class="duo">' +
        renderTextFieldHtml('fw', 'وزن ترازو (گرم) *', 'inputmode="decimal" placeholder="مثلاً ۲۵/۵" oninput="formatNumericInput(this);updateMeltedEquiv750()"') +
        renderTextFieldHtml('fs', pendAssayOn ? 'انگ (اختیاری در حالت موقت)' : 'انگ *', 'inputmode="numeric" pattern="[0-9\\u06F0-\\u06F9\\u0660-\\u0669]*" placeholder="فقط عدد" oninput="sanitizeDigitsOnlyInput(this)"') +
        renderTextFieldHtml('fk', pendAssayOn ? 'عیار موقت *' : 'عیار *', `inputmode="decimal" placeholder="${pendAssayOn ? 'مثلاً ۷۵۰ (موقت)' : 'مثلاً ۷۴۰'}" oninput="updateMeltedEquiv750()"`) +
        renderTextFieldHtml('fl2', pendAssayOn ? 'آزمایشگاه (اختیاری در حالت موقت)' : 'نام آزمایشگاه *', 'list="dl_labs" placeholder="مثلاً آزمایشگاه تهران"', '') +
        '</div>' + labDatalistHtml + '<div class="eq" id="eq"></div>' +
        `<div style="margin:4px 0 6px"><button type="button" class="sm" onclick="addAnotherMeltedPieceFromSingle()">+ افزودن قطعه آبشده دیگر در همین سند</button></div>` +
        (pendAssayOn ? '<small class="w" style="display:block;margin-bottom:4px">این قبض در صفحه اصلی زیر بخش «آبشده‌های به شرط ری» نمایش داده می‌شود تا پس از دریافت جواب قطعی آزمایشگاه تکمیل شود.</small>' : '') +
        buildExternalPartyFieldHtml();
    }
  } else if (u === 'irr') {
    if (FORM_STATE.mode === 'recv' || FORM_STATE.mode === 'pay') {
      const multiOn = !!FORM_STATE.multiIrr;
      const modeToggleHtml = `<div class="cards two" style="margin-bottom:8px">
        <button type="button" class="chip${multiOn ? '' : ' on'}" onclick="setIrrEntryMode(false)">ثبت تکی</button>
        <button type="button" class="chip${multiOn ? ' on' : ''}" onclick="setIrrEntryMode(true)">ثبت چندموردی در یک سند</button>
      </div>`;
      if (multiOn) {
        const defPm = normalizePaymentMethod(FORM_STATE.multiDefPm || 'حواله بانکی');
        const actionVerb = FORM_STATE.mode === 'recv' ? 'دریافت' : 'پرداخت';
        const isPayDef = FORM_STATE.mode === 'pay';
        f = modeToggleHtml +
          `<div class="callout" style="margin-bottom:8px"><small>می‌توانید چند ${actionVerb} (مثلاً ۱۰ حواله بانکی یا چک) را یک‌جا وارد کرده و همه را با هم در یک سند واحد ثبت کنید. اگر وجه بابت شخص دیگری یا مشتری گذری است، نام دریافت‌کننده را در «بابت» بنویسید (بدون نیاز به ثبت در لیست اشخاص).</small></div>` +
          `<div class="mi-quick">
            <div class="lbl" style="margin-bottom:4px">تنظیمات مشترک سریع <small style="font-weight:500">(اختیاری — برای ثبت پشت‌سرهم)</small></div>
            <div class="cards" id="mi_def_pm_bar" style="margin-bottom:6px">${PAYMENT_METHODS.map(pmName => `<button type="button" class="chip${defPm === pmName ? ' on' : ''}" onclick="setMultiDefaultPm('${pmName}')">${pmName}</button>`).join('')}</div>
            <div class="row" style="margin:0;align-items:flex-end">
              <div style="flex:1 1 180px;min-width:0">${renderTextFieldHtml('mi_def_b', 'بابت مشترک (نام دریافت‌کننده / مشتری گذری)', `list="dl_babat_people" value="${escapeHtml(FORM_STATE.multiDefB || '')}" placeholder="${isPayDef ? 'نام مشتری گذری او یا دریافت‌کننده پول' : 'نام دریافت‌کننده یا مشتری گذری'}"`, '')}</div>
              <button type="button" class="sm" onclick="applyMultiDefaultsToAll()">اعمال به همه ردیف‌ها</button>
            </div>
          </div>` +
          `<div class="mi-sticky-sum" id="mi_sticky_sum"><span>۰ / ۱ ردیف</span><b>۰</b></div>` +
          `<div class="mi-toolbar"><small>برای سرعت بیشتر در موبایل ردیف‌های پرشده را جمع کنید:</small><span class="row" style="margin:0;gap:6px"><button type="button" class="sm" onclick="toggleAllMultiCardsCollapse('mi',true)">جمع‌کردن همه</button><button type="button" class="sm" onclick="toggleAllMultiCardsCollapse('mi',false)">باز کردن همه</button></span></div>` +
          `<div class="mi-list" id="mi_list"></div>` +
          `<div class="mi-add-bar">
            <button type="button" class="pri" onclick="addMultiMoneyItem(1)">+ افزودن مورد جدید</button>
            <button type="button" onclick="addMultiMoneyItem(5)">+ افزودن ۵ ردیف</button>
          </div>` +
          `<div class="mi-sum" id="multi_irr_sum"></div>` +
          buildBabatPeopleDatalistHtml();
        byId('fl').innerHTML = f;
        renderMultiMoneyList();
        return;
      }
      const isPaySingle = FORM_STATE.mode === 'pay';
      const bSingleLabel = isPaySingle ? 'بابت (نام مشتری گذری / دریافت‌کننده — اختیاری)' : 'بابت (نام دریافت‌کننده پول / مشتری گذری — اختیاری)';
      const bSinglePlaceholder = isPaySingle ? 'نام مشتری گذری او یا شخصی که این مبلغ بابت او پرداخت شده' : 'نام شخص یا مشتری گذری که این مبلغ بابت او دریافت شده';
      const bSingleHint = isPaySingle
        ? 'مبلغ به طرف حساب انتخاب‌شده پرداخت می‌شود؛ در صورت پرداخت بابت مشتری گذری او، نامش را بنویسید (نیازی به ثبت در لیست اشخاص نیست و حساب شخص دیگری تغییر نمی‌کند).'
        : 'مبلغ از طرف حساب انتخاب‌شده دریافت می‌شود؛ در صورت دریافت بابت شخص دیگر یا مشتری گذری، نامش را بنویسید (نیازی به ثبت در لیست اشخاص نیست و حساب شخص دیگری تغییر نمی‌کند).';
      f = modeToggleHtml + renderMoneyFieldHtml('fq', 'مبلغ *') + '<div id="pmx"></div>' +
        renderTextFieldHtml('fb', bSingleLabel, `list="dl_babat_people" placeholder="${bSinglePlaceholder}"`, '') +
        buildBabatPeopleDatalistHtml() +
        `<small style="display:block;margin-top:4px;color:var(--mut)">${bSingleHint}</small>`;
    } else {
      f += renderMoneyFieldHtml('fq', 'مبلغ *') + '<div id="pmx"></div>' + renderTextFieldHtml('fb', 'بابت', '', '');
    }
  } else {
    const isAgBar = u === 'agb';
    const isAgRecvPay = u === 'ag' && !pm && FORM_STATE.mode !== 'tr' && FORM_STATE.mode !== 'open';
    const qInputOn = isAgRecvPay
      ? 'formatNumericInput(this);updateSilverPurityEquiv999()'
      : 'formatNumericInput(this);recalculateFormTotals()';
    const q = renderTextFieldHtml('fq', (isCoinUnit(u) ? 'تعداد' : isAgBar ? 'وزن کل شمش‌ها (گرم)' : d === 3 ? 'وزن (گرم)' : d === 2 ? 'مبلغ' : 'تعداد') + ' *', `inputmode="decimal" oninput="${qInputOn}"`);
    const fixedK = getFixedCoinPurity(u);
    const kInfo = fixedK
      ? `<div class="eq" id="${u === 'cp' ? 'cp_k' : 'ck_info'}">عیار استاندارد ${u === 'cp' ? 'سکه پارسیان' : 'سکه‌های ' + (g === 'cn' ? 'غیربانکی' : 'بانکی')}: <b class="num">${toPersianDigits(fixedK)}</b> (ثابت)</div>`
      : '';
    const cw = isCoinUnit(u) ? '<div class="eq" id="cw"></div>' : '';
    const agBarBox = isAgBar
      ? `<div class="gc-box" style="margin-bottom:8px">
          <div class="top" style="margin-bottom:6px">
            <div class="lbl" style="margin:0">ثبت تعدادی شمش نقره بسته‌بندی‌شده (اختیاری)</div>
            <button type="button" class="pri sm" onclick="addSilverBarRow()">+ افزودن نوع شمش</button>
          </div>
          <div id="sb_list"></div>
          <div id="sb_sum" style="margin-top:6px"></div>
          <datalist id="dl_sb_brands">${SILVER_BAR_BRANDS.map(b => `<option value="${escapeHtml(b)}"></option>`).join('')}</datalist>
        </div>`
      : '';
    const agPurityHtml = isAgRecvPay
      ? duo(q, renderTextFieldHtml('ag_k', 'عیار نقره (پیش‌فرض ۹۹۹)', `value="${escapeHtml(FORM_STATE.ag_k || '999')}" inputmode="decimal" placeholder="۹۹۹" oninput="FORM_STATE.ag_k=this.value;updateSilverPurityEquiv999()"`, '')) + '<div class="eq" id="ag_eq"></div>'
      : '';
    if (isAgRecvPay) {
      f += agPurityHtml + buildExternalPartyFieldHtml();
    } else {
      f += agBarBox + (pm ? duo(q, renderMoneyFieldHtml('rt', 'نرخ هر ' + (isCoinUnit(u) ? 'عدد' : d === 3 ? 'گرم' : 'واحد') + ' *')) + kInfo + cw + renderMoneyFieldHtml('tot', 'مبلغ کل — محاسبه خودکار', 'readonly tabindex="-1"') : q + kInfo + cw + buildExternalPartyFieldHtml());
    }
  }

  byId('fl').innerHTML = f;
  if (u === 'g' && isMultiGoldMode() && typeof renderMeltedPiecesList === 'function') renderMeltedPiecesList();
  if (u === 'agb' && typeof renderSilverBarsList === 'function') renderSilverBarsList();
  renderPaymentMethodFields();
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

const isMultiGoldMode = () => !!(FORM_STATE.multiGold && FORM_STATE.u === 'g' && (FORM_STATE.mode === 'recv' || FORM_STATE.mode === 'pay'));

function ensureMeltedPieces() {
  if (!Array.isArray(FORM_STATE.meltedPieces) || !FORM_STATE.meltedPieces.length) {
    FORM_STATE.meltedPieces = [{ w: '', st: '', k: '', lab: '' }];
  }
  return FORM_STATE.meltedPieces;
}

function syncMeltedPiecesFromDom() {
  const items = ensureMeltedPieces();
  items.forEach((it, idx) => {
    const wEl = byId('mg_w_' + idx);
    const stEl = byId('mg_st_' + idx);
    const kEl = byId('mg_k_' + idx);
    const labEl = byId('mg_lab_' + idx);
    if (wEl) it.w = wEl.value;
    if (stEl) it.st = stEl.value;
    if (kEl) it.k = kEl.value;
    if (labEl) it.lab = labEl.value;
  });
}

function readMeltedPiecesData() {
  syncMeltedPiecesFromDom();
  const raw = ensureMeltedPieces();
  const items = [];
  let totW = 0;
  let totEq = 0;
  raw.forEach((it, idx) => {
    const w = parseNumber(it.w);
    const k = parseNumber(it.k);
    const st = toLatinDigits(String(it.st || '')).replace(/\s+/g, '');
    const lab = String(it.lab || '').replace(/[<>&"`']/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const touched = !!(String(it.w || '').trim() || st || String(it.k || '').trim() || lab);
    const eq = (w > 0 && k > 0) ? Math.round(w * k / 750 * 1000) / 1000 : 0;
    const valid = w > 0 && k >= 100 && k <= 1000 && /^\d+$/.test(st) && lab.length > 0;
    items.push({ idx, w: Math.round(w * 1000) / 1000, k: Math.round(k * 100) / 100, st, lab, eq, touched, valid });
    if (w > 0 && k > 0) {
      totW = Math.round((totW + w) * 1000) / 1000;
      totEq = Math.round((totEq + eq) * 1000) / 1000;
    }
  });
  return { items, validItems: items.filter(x => x.valid), totW, totEq, totV: Math.round(totEq * 1000) };
}

function renderMeltedPiecesList() {
  const box = byId('mg_list');
  if (!box) return;
  const items = ensureMeltedPieces();
  box.innerHTML = items.map((it, idx) => {
    const w = parseNumber(it.w);
    const k = parseNumber(it.k);
    const eq = (w > 0 && k > 0) ? Math.round(w * k / 750 * 1000) / 1000 : 0;
    const eqTxt = eq > 0
      ? `معادل ۷۵۰ این قطعه: <b class="num">${eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b>`
      : '';
    return `<div class="mi-card" id="mg_card_${idx}" style="padding:10px;margin-bottom:8px">
      <div class="mi-head" style="margin-bottom:6px">
        <b class="mi-num">قطعه ${toPersianDigits(idx + 1)}</b>
        <div class="mi-acts">
          <button type="button" class="sm" onclick="duplicateMeltedPieceMeta(${idx})" title="ردیف جدید با همین انگ و آزمایشگاه؛ وزن و عیار خالی">تکرار انگ + آزمایشگاه</button>
          <button type="button" class="sm" onclick="duplicateMeltedPieceLab(${idx})" title="ردیف جدید فقط با نام همین آزمایشگاه؛ بقیه خالی">تکرار آزمایشگاه</button>
          ${items.length > 1 ? `<button type="button" class="sm bad" onclick="removeMeltedPieceRow(${idx})">حذف</button>` : ''}
        </div>
      </div>
      <div class="duo">
        ${renderTextFieldHtml('mg_w_' + idx, 'وزن ترازو (گرم) *', `value="${escapeHtml(String(it.w || ''))}" inputmode="decimal" placeholder="مثلاً ۲۰/۵" oninput="formatNumericInput(this);onMeltedPieceInput(${idx})"`)}
        ${renderTextFieldHtml('mg_st_' + idx, 'انگ *', `value="${escapeHtml(String(it.st || ''))}" inputmode="numeric" pattern="[0-9\\u06F0-\\u06F9\\u0660-\\u0669]*" placeholder="فقط عدد" oninput="sanitizeDigitsOnlyInput(this);onMeltedPieceInput(${idx})"`)}
        ${renderTextFieldHtml('mg_k_' + idx, 'عیار *', `value="${escapeHtml(String(it.k || ''))}" inputmode="decimal" placeholder="مثلاً ۷۵۸" oninput="onMeltedPieceInput(${idx})"`)}
        ${renderTextFieldHtml('mg_lab_' + idx, 'نام آزمایشگاه *', `value="${escapeHtml(String(it.lab || ''))}" list="dl_labs" placeholder="مثلاً آزمایشگاه تهران" oninput="onMeltedPieceInput(${idx})"`, '')}
      </div>
      <div class="eq" id="mg_eq_${idx}" style="margin:4px 0 0">${eqTxt}</div>
    </div>`;
  }).join('');
  items.forEach((it, idx) => {
    const wEl = byId('mg_w_' + idx);
    const stEl = byId('mg_st_' + idx);
    const kEl = byId('mg_k_' + idx);
    const labEl = byId('mg_lab_' + idx);
    if (wEl) wEl.value = String(it.w || '');
    if (stEl) stEl.value = String(it.st || '');
    if (kEl) kEl.value = String(it.k || '');
    if (labEl) labEl.value = String(it.lab || '');
  });
  updateMeltedPiecesSummary();
}

function onMeltedPieceInput(idx) {
  syncMeltedPiecesFromDom();
  const items = ensureMeltedPieces();
  const it = items[idx];
  const eqEl = byId('mg_eq_' + idx);
  if (it && eqEl) {
    const w = parseNumber(it.w);
    const k = parseNumber(it.k);
    const eq = (w > 0 && k > 0) ? Math.round(w * k / 750 * 1000) / 1000 : 0;
    eqEl.innerHTML = eq > 0
      ? `معادل ۷۵۰ این قطعه: <b class="num">${eq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b>`
      : '';
  }
  updateMeltedPiecesSummary();
}

function updateMeltedPiecesSummary() {
  const box = byId('mg_sum');
  if (!box) return;
  const mp = readMeltedPiecesData();
  const filledCnt = mp.items.filter(x => x.w > 0 && x.k > 0).length;
  const verbLbl = FORM_STATE.mode === 'pay' ? 'مجموع وزن ۷۵۰ پرداختی' : 'مجموع وزن ۷۵۰ دریافتی';
  const totalCls = FORM_STATE.mode === 'pay' ? 'c' : 'd';
  box.innerHTML = `<div class="mi-sum-top">
      <div class="mi-sum-lbl"><span>${verbLbl}</span><small class="num">${toPersianDigits(filledCnt)} قطعه دارای وزن از ${toPersianDigits(mp.items.length)} ردیف</small></div>
      <b class="mi-sum-val num ${mp.totEq > 0 ? totalCls : ''}">${mp.totEq.toLocaleString('fa-IR', { minimumFractionDigits: getDisplayDecimals(), maximumFractionDigits: getDisplayDecimals() })} گرم</b>
    </div>
    <div class="mi-sum-sub"><small>مجموع وزن ترازو: <b class="num">${formatNum(mp.totW)} گرم</b></small></div>`;
  if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
}

function addMeltedPieceRow() {
  syncMeltedPiecesFromDom();
  const items = ensureMeltedPieces();
  // قطعه جدید کاملاً خالی؛ کاربر همه فیلدها را خودش وارد می‌کند
  items.push({ w: '', st: '', k: '', lab: '' });
  renderMeltedPiecesList();
  const newW = byId('mg_w_' + (items.length - 1));
  if (newW) { try { newW.focus(); } catch (e) {} }
}

function duplicateMeltedPieceMeta(idx) {
  syncMeltedPiecesFromDom();
  const items = ensureMeltedPieces();
  const src = items[idx] || {};
  items.splice(idx + 1, 0, { w: '', st: src.st || '', k: '', lab: src.lab || '' });
  renderMeltedPiecesList();
  const newW = byId('mg_w_' + (idx + 1));
  if (newW) { try { newW.focus(); } catch (e) {} }
}

function duplicateMeltedPieceLab(idx) {
  syncMeltedPiecesFromDom();
  const items = ensureMeltedPieces();
  const src = items[idx] || {};
  items.splice(idx + 1, 0, { w: '', st: '', k: '', lab: src.lab || '' });
  renderMeltedPiecesList();
  const newW = byId('mg_w_' + (idx + 1));
  if (newW) { try { newW.focus(); } catch (e) {} }
}

function removeMeltedPieceRow(idx) {
  syncMeltedPiecesFromDom();
  const items = ensureMeltedPieces();
  if (items.length <= 1) return;
  items.splice(idx, 1);
  renderMeltedPiecesList();
}

function addAnotherMeltedPieceFromSingle() {
  const curW = byId('fw') ? byId('fw').value : '';
  const curSt = byId('fs') ? byId('fs').value : '';
  const curK = byId('fk') ? byId('fk').value : '';
  const curLab = byId('fl2') ? byId('fl2').value : '';
  FORM_STATE.multiGold = true;
  FORM_STATE.pendAssay = false;
  FORM_STATE.meltedPieces = [
    { w: curW, st: curSt, k: curK, lab: curLab },
    { w: '', st: curSt, k: '', lab: curLab }
  ];
  renderTransactionFields();
  const newW = byId('mg_w_1');
  if (newW) { try { newW.focus(); } catch (e) {} }
}

async function setMeltedEntryMode(on) {
  const wantMulti = !!on;
  if (!!FORM_STATE.multiGold === wantMulti) return;
  if (wantMulti) {
    const curW = byId('fw') ? byId('fw').value : '';
    const curSt = byId('fs') ? byId('fs').value : '';
    const curK = byId('fk') ? byId('fk').value : '';
    const curLab = byId('fl2') ? byId('fl2').value : '';
    const items = ensureMeltedPieces();
    const firstBlank = items.length === 1 && !items[0].w && !items[0].st && !items[0].k && !items[0].lab;
    if (firstBlank && (curW || curSt || curK || curLab)) {
      items[0] = { w: curW, st: curSt, k: curK, lab: curLab };
    }
    FORM_STATE.pendAssay = false;
    FORM_STATE.multiGold = true;
    renderTransactionFields();
    return;
  }
  syncMeltedPiecesFromDom();
  const items = ensureMeltedPieces();
  const extraFilled = items.filter((it, idx) => idx > 0 && (String(it.w || '').trim() || String(it.st || '').trim())).length;
  if (extraFilled > 0) {
    const ok = await showConfirm(`در حالت چندقطعه‌ای، ${toPersianDigits(extraFilled + 1)} قطعه وارد شده است. با بازگشت به «ثبت تکی»، فقط قطعه اول نگه داشته می‌شود. ادامه می‌دهید؟`);
    if (!ok) return;
  }
  const first = items[0] || { w: '', st: '', k: '', lab: '' };
  FORM_STATE.multiGold = false;
  renderTransactionFields();
  if (byId('fw')) { byId('fw').value = first.w || ''; formatNumericInput(byId('fw')); }
  if (byId('fs')) byId('fs').value = first.st || '';
  if (byId('fk')) byId('fk').value = first.k || '';
  if (byId('fl2')) byId('fl2').value = first.lab || '';
  updateMeltedEquiv750();
}

function ensureSilverBarItems() {
  if (!Array.isArray(FORM_STATE.silverBars) || !FORM_STATE.silverBars.length) {
    FORM_STATE.silverBars = [{ c: '', w: '250', br: '' }];
  }
  return FORM_STATE.silverBars;
}

function syncSilverBarsFromDom() {
  const items = ensureSilverBarItems();
  items.forEach((it, idx) => {
    const cEl = byId('sb_c_' + idx);
    const wEl = byId('sb_w_' + idx);
    const brEl = byId('sb_br_' + idx);
    if (cEl) it.c = cEl.value;
    if (wEl) it.w = wEl.value;
    if (brEl) it.br = brEl.value;
  });
}

function readSilverBarsData() {
  syncSilverBarsFromDom();
  const raw = ensureSilverBarItems();
  const items = [];
  let totW = 0;
  raw.forEach(it => {
    const cNum = parseNumber(it.c);
    const wNum = parseNumber(it.w);
    const br = String(it.br || '').replace(/[<>&"`']/g, '').trim().slice(0, 40);
    const ci = Math.round(cNum);
    if (cNum > 0 && Math.abs(cNum - ci) > 1e-9) {
      items.push({ c: cNum, w: wNum, br, badInt: 1 });
    } else if (ci > 0 && wNum > 0) {
      items.push({ c: ci, w: Math.round(wNum * 1000) / 1000, br });
      totW += ci * wNum;
    }
  });
  totW = Math.round(totW * 1000) / 1000;
  return { items, totW, totV: Math.round(totW * 1000) };
}

function renderSilverBarsList() {
  const box = byId('sb_list');
  if (!box) return;
  const items = ensureSilverBarItems();
  box.innerHTML = items.map((it, idx) => `<div class="mi-card" style="padding:8px;margin-bottom:6px">
    <div class="mi-head" style="margin-bottom:4px">
      <b class="mi-num">نوع شمش ${toPersianDigits(idx + 1)}</b>
      ${items.length > 1 ? `<button type="button" class="sm bad" onclick="removeSilverBarRow(${idx})">حذف</button>` : ''}
    </div>
    <div class="row" style="margin:0 0 6px;gap:4px">
      ${SILVER_BAR_PRESETS.map(pw => `<button type="button" class="chip${parseNumber(it.w) === pw ? ' on' : ''}" style="min-height:30px;padding:2px 8px;font-size:12px" onclick="setSilverBarPresetWeight(${idx},${pw})">${pw === 1000 ? '۱ کیلو' : toPersianDigits(pw) + ' گرم'}</button>`).join('')}
    </div>
    <div class="row" style="margin:0;gap:6px">
      <div class="f" style="flex:0 1 90px;margin:0"><label for="sb_c_${idx}" style="font-size:12px">تعداد</label><input class="n" id="sb_c_${idx}" value="${escapeHtml(String(it.c || ''))}" placeholder="مثلاً ۲" inputmode="numeric" oninput="onSilverBarInput()"></div>
      <div class="f" style="flex:0 1 115px;margin:0"><label for="sb_w_${idx}" style="font-size:12px">وزن هر شمش (گرم)</label><input class="n" id="sb_w_${idx}" value="${escapeHtml(String(it.w || ''))}" placeholder="۲۵۰" inputmode="decimal" oninput="onSilverBarInput()"></div>
      <div class="f" style="flex:1 1 130px;margin:0"><label for="sb_br_${idx}" style="font-size:12px">برند / نوع (اختیاری)</label><input id="sb_br_${idx}" list="dl_sb_brands" value="${escapeHtml(String(it.br || ''))}" placeholder="اماراتی / نادر ترک" oninput="onSilverBarInput()"></div>
    </div>
  </div>`).join('');
  updateSilverBarsSummary(false);
}

function addSilverBarRow() {
  syncSilverBarsFromDom();
  ensureSilverBarItems().push({ c: '', w: '1000', br: '' });
  renderSilverBarsList();
}

function removeSilverBarRow(idx) {
  syncSilverBarsFromDom();
  const items = ensureSilverBarItems();
  if (items.length <= 1) return;
  items.splice(idx, 1);
  renderSilverBarsList();
  updateSilverBarsSummary(true);
}

function setSilverBarPresetWeight(idx, pw) {
  syncSilverBarsFromDom();
  const items = ensureSilverBarItems();
  if (items[idx]) items[idx].w = String(pw);
  renderSilverBarsList();
  updateSilverBarsSummary(true);
}

function onSilverBarInput() {
  updateSilverBarsSummary(true);
}

function updateSilverBarsSummary(syncFq) {
  const sb = readSilverBarsData();
  const sumEl = byId('sb_sum');
  if (syncFq && byId('fq') && sb.totW > 0) {
    byId('fq').value = String(sb.totW);
    formatNumericInput(byId('fq'));
  }
  if (sumEl) {
    if (sb.items.some(x => x.badInt)) {
      sumEl.innerHTML = '<small class="c">تعداد شمش باید عدد صحیح باشد.</small>';
    } else if (sb.totW > 0) {
      const desc = sb.items.map(x => `${toPersianDigits(x.c)} شمش ${x.w === 1000 ? '۱ کیلویی' : formatNum(x.w) + ' گرمی'}${x.br ? ' ' + escapeHtml(x.br) : ''}`).join(' + ');
      sumEl.innerHTML = `<small>${desc}</small><div style="margin-top:3px">جمع وزن کل شمش‌ها: <b class="num" style="color:var(--ac)">${formatNum(sb.totW)} گرم نقره ۹۹۹</b></div>`;
    } else {
      sumEl.innerHTML = '<small>تعداد و وزن شمش‌ها را وارد کنید تا جمع وزن کل خودکار در کادر وزن بنشیند (یا وزن کل را مستقیم زیر همین کادر وارد کنید).</small>';
    }
  }
  if (syncFq) recalculateFormTotals();
}

function togglePendingAssay() {
  const prevFw = byId('fw') ? byId('fw').value : '';
  const prevFs = byId('fs') ? byId('fs').value : '';
  const prevFk = byId('fk') ? byId('fk').value : '';
  const prevFl2 = byId('fl2') ? byId('fl2').value : '';
  FORM_STATE.pendAssay = !FORM_STATE.pendAssay;
  renderTransactionFields();
  if (byId('fw')) byId('fw').value = prevFw;
  if (byId('fs')) byId('fs').value = prevFs;
  if (byId('fk')) byId('fk').value = prevFk || (FORM_STATE.pendAssay ? '750' : '');
  if (byId('fl2')) byId('fl2').value = prevFl2;
  updateMeltedEquiv750();
}

let SUBMIT_LOCK = 0;
async function submitTransaction() {
  if (SUBMIT_LOCK) return;
  SUBMIT_LOCK = 1;
  try { await submitTransactionImpl(); } finally { SUBMIT_LOCK = 0; }
}

async function submitTransactionImpl() {
  const m = FORM_STATE.mode, u = FORM_STATE.u, d = {}, pm = isPricedTransactionMode();
  const isDuo = (m === 'buy' || m === 'sell') && !!FORM_STATE.duo;
  if (!FORM_STATE.pid) return showAlert('شخص را انتخاب کنید.');
  if (m === 'tr' && (!FORM_STATE.pid2 || FORM_STATE.pid2 === FORM_STATE.pid)) {
    return showAlert(isPayTransferMode()
      ? 'شخص پرداخت‌کننده (مبدأ حواله) را انتخاب کنید (باید با شخص اول فرق کند).'
      : 'شخص مقصد حواله را انتخاب کنید (باید با شخص اول فرق کند).');
  }
  if (isDuo && (!FORM_STATE.pid2 || FORM_STATE.pid2 === FORM_STATE.pid)) {
    return showAlert(m === 'buy' ? 'خریدار (شخص دوم) را برای معامله دوطرفه انتخاب کنید (باید با شخص اول فرق کند).' : 'فروشنده (شخص دوم) را برای معامله دوطرفه انتخاب کنید (باید با شخص اول فرق کند).');
  }
  if (m !== 'open') {
    const p1 = LEDGER_STATE.people.find(x => x.id === FORM_STATE.pid);
    if (p1 && p1.ob && p1.ob.st === 'pending') {
      await showAlert(`برای «${p1.name}» ابتدا باید مانده اول دوره (یا حساب صفر) ثبت و تأیید شود.`);
      captureFormDraft();
      return openOpeningBalanceView(p1.id, 'form', deepClone(FORM_STATE), 'pid');
    }
    if ((m === 'tr' || isDuo) && FORM_STATE.pid2) {
      const p2 = LEDGER_STATE.people.find(x => x.id === FORM_STATE.pid2);
      if (p2 && p2.ob && p2.ob.st === 'pending') {
        await showAlert(`برای «${p2.name}» ابتدا باید مانده اول دوره (یا حساب صفر) ثبت و تأیید شود.`);
        captureFormDraft();
        return openOpeningBalanceView(p2.id, 'form', deepClone(FORM_STATE), 'pid2');
      }
    }
  }

  const overMaxEl = Array.from(queryAll('.mny')).find(e => e && e.dataset && e.dataset.overMax === '1');
  if (overMaxEl) {
    overMaxEl.focus();
    return showAlert('یکی از مبالغ واردشده از سقف مجاز محاسبات ایمن بیشتر است؛ لطفاً آن را اصلاح کنید.');
  }
  const origTx = FORM_STATE.edit ? LEDGER_STATE.tx.find(t => t.id === FORM_STATE.edit.main) : null;
  const ts = parseJalaliDate(byId('fd').value, origTx ? origTx.t : 0);
  if (!ts) {
    const dt0 = byId('dtl');
    if (dt0) dt0.open = true;
    return showAlert('تاریخ نامعتبر است. با دکمه «تقویم» انتخاب کنید یا به شکل 1405/08/30 بنویسید.');
  }
  if (m !== 'open' && typeof getPersonLockError === 'function') {
    const lockPids = [FORM_STATE.pid, (m === 'tr' || isDuo) ? FORM_STATE.pid2 : 0].filter(Boolean);
    for (let i = 0; i < lockPids.length; i++) {
      const errNew = getPersonLockError(lockPids[i], ts);
      if (errNew) return showAlert(errNew);
      if (origTx) {
        const errOld = getPersonLockError(lockPids[i], origTx.t);
        if (errOld) return showAlert(errOld);
      }
    }
  }

  // Date safety guard: prevent accidentally recording past transactions with untouched today's date
  if (m !== 'open' && !FORM_STATE.edit && !FORM_STATE.dateVerified && startOfDayTs(ts) === startOfDayTs(Date.now())) {
    const okToday = await showConfirm(`تاریخ ثبت «امروز (${formatJalaliFull(ts)})» است.\nمطمئن هستید این معامله مربوط به امروز است و مال روزهای قبل نیست؟`);
    if (!okToday) {
      const dtCard = byId('dtl');
      if (dtCard) {
        dtCard.classList.remove('date-pulse');
        void dtCard.offsetWidth;
        dtCard.classList.add('date-pulse');
        if (typeof dtCard.scrollIntoView === 'function') {
          try { dtCard.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        }
      }
      return;
    }
    FORM_STATE.dateVerified = true;
    if (typeof syncFormDateGuardUi === 'function') syncFormDateGuardUi();
  }

  if (m === 'cv') {
    const c = computeConvertPreviewData();
    const metalLbl = c.isSilver ? 'نقره ۹۹۹' : 'طلای ۷۵۰';
    if (!c.bSrc) return showAlert(`این شخص در واحد «${getUnitMeta(c.u)[1]}» مانده‌ای برای تبدیل ندارد.`);
    if (c.isSilver) {
      if (!Number.isSafeInteger(c.rt) || c.rt <= 0 || c.rt > MAX_SAFE_MONEY_RIAL) return showAlert('نرخ هر گرم نقره ۹۹۹ را معتبر وارد کنید.');
    } else {
      if (!Number.isSafeInteger(c.mz) || c.mz <= 0 || c.mz > MAX_SAFE_MONEY_RIAL) return showAlert('مظنه طلا را معتبر وارد کنید.');
    }
    if (!Number.isSafeInteger(c.srcQ) || c.srcQ <= 0 || !Number.isSafeInteger(c.dstQ) || c.dstQ <= 0) return showAlert(`مقدار تبدیل و ${c.isSilver ? 'نرخ نقره' : 'مظنه طلا'} را کامل و معتبر وارد کنید.`);
    if ((c.u === 'irr' && c.srcQ > MAX_SAFE_MONEY_RIAL) || (c.tu === 'irr' && c.dstQ > MAX_SAFE_MONEY_RIAL)) return showAlert('مبلغ تبدیل از سقف مجاز محاسبات ایمن بیشتر است.');
    if (c.srcQ > Math.abs(c.bSrc)) return showAlert('مقدار تبدیل بیشتر از مانده فعلی شخص است.');
    if (startOfDayTs(ts) > startOfDayTs(Date.now()) && !await showConfirm('تاریخ انتخابی در آینده است (' + formatJalaliFull(ts) + '). ادامه می‌دهید؟')) return;

    const srcSign = c.bSrc > 0 ? -1 : 1;
    const dstSign = -srcSign;
    const afterSrc = c.bSrc + srcSign * c.srcQ;
    const afterDst = c.bDst + dstSign * c.dstQ;
    const afterIrr = c.u === 'irr' ? afterSrc : afterDst;
    const afterMetal = c.u === c.metalU ? afterSrc : afterDst;
    const fmtBal = (val, unit) => !val ? '۰ (تسویه کامل)' : `${formatUnitAmount(val, unit)} (${formatBalanceDirection(val)})`;
    const dirLabel = c.u === 'irr' ? `پول ← ${metalLbl}` : `${metalLbl} ← پول`;
    const rateLine = c.isSilver
      ? `• نرخ هر گرم نقره ۹۹۹: ${formatUnitAmount(c.rt, 'irr')}`
      : `• مظنه طلا: ${formatUnitAmount(c.mz, 'irr')} (هر گرم ${formatUnitAmount(c.perGramR, 'irr')})`;
    const confirmLines = [
      `تبدیل / تسویه حساب برای «${getPersonName(FORM_STATE.pid)}»:`,
      `• جهت: ${dirLabel}`,
      `• مقدار مبادله: ${formatUnitAmount(c.srcQ, c.u)} ⇄ ${formatUnitAmount(c.dstQ, c.tu)}`,
      rateLine,
      `• مانده جدید پول: ${fmtBal(afterIrr, 'irr')}`,
      `• مانده جدید ${metalLbl}: ${fmtBal(afterMetal, c.metalU)}`
    ];
    if (FORM_STATE.cvRef && FORM_STATE.cvRef.doc) confirmLines.push(`• بابت معامله سند: ${FORM_STATE.cvRef.doc}`);
    confirmLines.push('سایر کالاها و مانده‌های این حساب بدون تغییر باقی می‌مانند.', 'آیا این تبدیل ثبت شود؟');
    if (!await showConfirm(confirmLines.join('\n'))) return;

    let editReason = '';
    if (FORM_STATE.edit) {
      const rs = await showPrompt('دلیل ویرایش (در ردپا ثبت می‌شود):', '');
      if (rs === null) return;
      if (!rs.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
      editReason = rs.trim();
    }

    const now = Date.now();
    const grpId = LEDGER_STATE.n++, cvDoc = allocateDocNumber(ts), base = { t: ts, k: 'cv', doc: cvDoc, n: byId('nt').value.trim(), void: 0, mt: now }, legs = [];
    const addLeg = (p, uu, v, dd) => legs.push(Object.assign({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, p, u: uu, v, d: dd }, base));
    const refExtra = (FORM_STATE.cvRef && FORM_STATE.cvRef.doc)
      ? { refG: FORM_STATE.cvRef.g, refDoc: FORM_STATE.cvRef.doc }
      : {};
    const rateExtra = c.isSilver ? {} : { m: c.mz };

    if (c.u === 'irr') {
      addLeg(FORM_STATE.pid, 'irr', srcSign * c.srcQ, Object.assign({
        it: c.metalU, q: c.dstQ, r: c.perGramR, fromU: 'irr', tu: c.metalU, fq: c.srcQ
      }, rateExtra, refExtra));
      addLeg(FORM_STATE.pid, c.metalU, dstSign * c.dstQ, Object.assign({
        lg: 1, fromU: 'irr', fq: c.srcQ, eqIrr: c.srcQ
      }, rateExtra, refExtra));
    } else {
      addLeg(FORM_STATE.pid, 'irr', dstSign * c.dstQ, Object.assign({
        it: c.metalU, q: c.srcQ, r: c.perGramR, fromU: c.metalU, tu: 'irr', tq: c.dstQ, eqIrr: c.dstQ
      }, rateExtra, refExtra));
      addLeg(FORM_STATE.pid, c.metalU, srcSign * c.srcQ, Object.assign({
        lg: 1, fromU: c.metalU, fq: c.srcQ, eqIrr: c.dstQ
      }, rateExtra, refExtra));
    }

    if (FORM_STATE.edit) {
      LEDGER_STATE.tx.forEach(t => {
        if (FORM_STATE.edit.ids.indexOf(t.id) >= 0 && !t.void) {
          t.void = 1;
          t.vr = 'ویرایش شد: ' + editReason;
          t.mt = now;
        }
      });
      legs.forEach(x => { x.d = Object.assign({}, x.d, { edOf: FORM_STATE.edit.main }); });
    }
    legs.forEach(x => LEDGER_STATE.tx.push(x));
    appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}${TX_LABELS.cv} · ${getPersonName(FORM_STATE.pid)} · ${formatUnitAmount(c.srcQ, c.u)} ← ${formatUnitAmount(c.dstQ, c.tu)}`);
    saveLedger();
    navigateTo('person', FORM_STATE.pid, { commit: true });
    return;
  }

  if (isMultiIrrMode()) {
    syncMultiItemsFromDom();
    const items = ensureMultiMoneyItems();
    const badCheckNoAmt = items.findIndex(it => it.amtR <= 0 && normalizePaymentMethod(it.pm) === 'چک' && (String(it.ck || '').trim() || String(it.cd || '').trim()));
    if (badCheckNoAmt >= 0) {
      const qEl = byId('mi_q_' + badCheckNoAmt);
      if (qEl) qEl.focus();
      return showAlert(`برای مورد ${toPersianDigits(badCheckNoAmt + 1)} که مشخصات چک وارد شده، مبلغ معتبر را هم وارد کنید.`);
    }
    const validItems = items.filter(it => it.amtR > 0);
    if (!validItems.length) {
      if (byId('mi_q_0')) byId('mi_q_0').focus();
      return showAlert('حداقل برای یک مورد، مبلغ معتبر بیشتر از صفر وارد کنید.');
    }
    if (validItems.length < items.length) {
      const emptyCnt = items.length - validItems.length;
      if (!await showConfirm(`${toPersianDigits(emptyCnt)} ردیف بدون مبلغ است؛ ردیف‌های خالی نادیده گرفته شوند و ${toPersianDigits(validItems.length)} مورد دارای مبلغ در یک سند ثبت شود؟`)) {
        return;
      }
    }
    const totalAmtR = validItems.reduce((s, it) => s + it.amtR, 0);
    if (!Number.isSafeInteger(totalAmtR) || totalAmtR <= 0 || totalAmtR > MAX_SAFE_MONEY_RIAL) {
      return showAlert('مجموع مبالغ واردشده از سقف مجاز محاسبات ایمن بیشتر است.');
    }
    const origAll = FORM_STATE.edit
      ? LEDGER_STATE.tx.filter(t => FORM_STATE.edit.ids.indexOf(t.id) >= 0 && t.k === m && t.u === 'irr' && !t.void).sort((a, b) => a.t - b.t || a.id - b.id)
      : [];
    const batchLegs = [];
    for (let i = 0; i < validItems.length; i++) {
      const it = validItems[i];
      if (!Number.isSafeInteger(it.amtR) || it.amtR <= 0 || it.amtR > MAX_SAFE_MONEY_RIAL) {
        return showAlert(`مبلغ مورد ${toPersianDigits(i + 1)} نامعتبر است.`);
      }
      const legD = { pm: normalizePaymentMethod(it.pm || 'نقد') };
      const bTxt = String(it.b || '').replace(/[<>&"`']/g, '').trim().slice(0, 120);
      if (bTxt) legD.b = bTxt;
      if (legD.pm === 'چک') {
        legD.ck = String(it.ck || '').trim();
        const fallbackTs = it.origCdTs || (origAll[i] && origAll[i].d && origAll[i].d.cd ? origAll[i].d.cd : 0);
        legD.cd = parseJalaliDate(it.cd, fallbackTs);
        if (!legD.cd) {
          return showAlert(`سررسید چک در مورد ${toPersianDigits(i + 1)} را با دکمه «تقویم» انتخاب کنید.`);
        }
        const sameCheck = !!(it.origCl && it.origCk === legD.ck && it.origCdTs && startOfDayTs(it.origCdTs) === startOfDayTs(legD.cd));
        if (it.cm === 'clear') {
          legD.pend = 1;
          legD.cl = (sameCheck && it.origPend) ? it.origCl : 0;
        } else {
          legD.cl = (sameCheck && !it.origPend) ? it.origCl : 0;
        }
      }
      legD.batch = 1;
      legD.bi = i + 1;
      legD.bnTotal = validItems.length;
      batchLegs.push({ p: FORM_STATE.pid, u: 'irr', v: (m === 'pay' ? 1 : -1) * it.amtR, d: legD });
    }
    if (startOfDayTs(ts) > startOfDayTs(Date.now()) && !await showConfirm('تاریخ انتخابی در آینده است (' + formatJalaliFull(ts) + '). ادامه می‌دهید؟')) return;
    let editReason = '';
    if (FORM_STATE.edit) {
      const rs = await showPrompt('دلیل ویرایش (در ردپا ثبت می‌شود):', '');
      if (rs === null) return;
      if (!rs.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
      editReason = rs.trim();
    }
    const noteValMulti = byId('nt') ? byId('nt').value.trim() : '';
    const mtCommit = Date.now();
    const grpId = LEDGER_STATE.n++, txDoc = allocateDocNumber(ts);
    const base = { t: ts, k: m, doc: txDoc, n: noteValMulti, void: 0, mt: mtCommit };
    const legs = batchLegs.map(item => Object.assign({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, p: item.p, u: item.u, v: item.v, d: item.d }, base));
    if (FORM_STATE.edit) {
      LEDGER_STATE.tx.forEach(t => {
        if (FORM_STATE.edit.ids.indexOf(t.id) >= 0 && !t.void) {
          t.void = 1;
          t.vr = 'ویرایش شد: ' + editReason;
          t.mt = mtCommit;
        }
      });
      legs.forEach(x => { x.d = Object.assign({}, x.d, { edOf: FORM_STATE.edit.main }); });
    }
    legs.forEach(x => LEDGER_STATE.tx.push(x));
    const bNames = Array.from(new Set(legs.map(l => l.d && l.d.b).filter(Boolean)));
    const bLogTxt = bNames.length ? ' · بابت ' + (bNames.length <= 2 ? bNames.join('، ') : `${bNames.slice(0, 2).join('، ')} و ${toPersianDigits(bNames.length - 2)} مورد دیگر`) : '';
    appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}${TX_LABELS[m]} · ${getPersonName(FORM_STATE.pid)} · ${formatUnitAmount(totalAmtR, 'irr')} (${toPersianDigits(validItems.length)} مورد در یک سند)${bLogTxt}${editReason ? ' — ' + editReason : ''}`);
    saveLedger();
    navigateTo('person', FORM_STATE.pid, { commit: true });
    return;
  }

  if (isMultiTrMode()) {
    syncMultiTrItemsFromDom();
    const items = ensureMultiTrItems();
    const defBTrim = String(FORM_STATE.multiTrDefB || '').trim();
    const badBOnly = items.findIndex(it => {
      const hasVal = it.u === 'irr' ? it.amtR > 0 : parseNumber(it.qStr) > 0;
      const bTxt = String(it.b || '').trim();
      return !hasVal && bTxt.length > 0 && (!defBTrim || bTxt !== defBTrim);
    });
    if (badBOnly >= 0) {
      const qEl = byId('mtr_q_' + badBOnly);
      if (qEl) qEl.focus();
      return showAlert(`برای مورد ${toPersianDigits(badBOnly + 1)} که شرح وارد شده، مقدار معتبر را هم وارد کنید.`);
    }
    const prepared = [];
    let emptyCnt = 0;
    let totalIrrR = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const uItem = it.u || 'irr';
      if (uItem === 'irr') {
        if (it.overMax) {
          if (byId('mtr_q_' + i)) byId('mtr_q_' + i).focus();
          return showAlert(`مبلغ مورد ${toPersianDigits(i + 1)} از سقف مجاز محاسبات ایمن بیشتر است.`);
        }
        if (it.amtR <= 0) { emptyCnt += 1; continue; }
        if (!Number.isSafeInteger(it.amtR) || it.amtR > MAX_SAFE_MONEY_RIAL) {
          if (byId('mtr_q_' + i)) byId('mtr_q_' + i).focus();
          return showAlert(`مبلغ مورد ${toPersianDigits(i + 1)} نامعتبر است.`);
        }
        totalIrrR += it.amtR;
        const legD = { pm: TR_IRR_METHODS.includes(normalizePaymentMethod(it.pm)) ? normalizePaymentMethod(it.pm) : 'حواله بانکی' };
        const bTxt = String(it.b || '').replace(/[<>&"`']/g, '').trim().slice(0, 120);
        if (bTxt) legD.b = bTxt;
        prepared.push({ u: 'irr', v: it.amtR, d: legD });
      } else {
        const qNum = parseNumber(it.qStr);
        if (qNum <= 0) { emptyCnt += 1; continue; }
        if (isCoinUnit(uItem) && Math.abs(qNum - Math.round(qNum)) > 1e-9) {
          if (byId('mtr_q_' + i)) byId('mtr_q_' + i).focus();
          return showAlert(`تعداد سکه در مورد ${toPersianDigits(i + 1)} باید عدد صحیح باشد.`);
        }
        const dec = getUnitMeta(uItem)[3];
        const vInt = Math.round(qNum * (10 ** dec));
        if (!Number.isSafeInteger(vInt) || vInt <= 0) {
          if (byId('mtr_q_' + i)) byId('mtr_q_' + i).focus();
          return showAlert(`مقدار مورد ${toPersianDigits(i + 1)} نامعتبر است.`);
        }
        const legD = {};
        if (isCoinUnit(uItem)) {
          legD.wt = Math.round(Math.round(qNum) * (LEDGER_STATE.cw[uItem] || 0) * 10000) / 10000;
        }
        const bTxt = String(it.b || '').replace(/[<>&"`']/g, '').trim().slice(0, 120);
        if (bTxt) legD.b = bTxt;
        prepared.push({ u: uItem, v: vInt, d: legD });
      }
    }
    if (!prepared.length) {
      if (byId('mtr_q_0')) byId('mtr_q_0').focus();
      return showAlert('حداقل برای یک مورد، مقدار یا مبلغ معتبر بیشتر از صفر وارد کنید.');
    }
    if (totalIrrR > MAX_SAFE_MONEY_RIAL) {
      return showAlert('مجموع مبالغ پولی واردشده از سقف مجاز محاسبات ایمن بیشتر است.');
    }
    if (emptyCnt > 0) {
      if (!await showConfirm(`${toPersianDigits(emptyCnt)} ردیف خالی است؛ ردیف‌های خالی نادیده گرفته شوند و ${toPersianDigits(prepared.length)} مورد در یک سند حواله ثبت شود؟`)) {
        return;
      }
    }
    if (startOfDayTs(ts) > startOfDayTs(Date.now()) && !await showConfirm('تاریخ انتخابی در آینده است (' + formatJalaliFull(ts) + '). ادامه می‌دهید؟')) return;

    let editReason = '';
    if (FORM_STATE.edit) {
      const rs = await showPrompt('دلیل ویرایش (در ردپا ثبت می‌شود):', '');
      if (rs === null) return;
      if (!rs.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
      editReason = rs.trim();
    }

    const noteValMultiTr = byId('nt') ? byId('nt').value.trim() : '';
    const mtCommit = Date.now();
    const grpId = LEDGER_STATE.n++, txDoc = allocateDocNumber(ts);
    const payTr = isPayTransferMode();
    const payerPid = payTr ? FORM_STATE.pid2 : FORM_STATE.pid;
    const payeePid = payTr ? FORM_STATE.pid : FORM_STATE.pid2;
    const base = { t: ts, k: 'tr', doc: txDoc, n: noteValMultiTr, void: 0, mt: mtCommit };
    const legs = [];
    prepared.forEach((item, idx) => {
      const sharedMeta = Object.assign({}, item.d, { batch: 1, bi: idx + 1, bnTotal: prepared.length });
      legs.push(Object.assign({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, p: payerPid, u: item.u, v: -item.v, d: Object.assign({ to: payeePid }, sharedMeta) }, base));
      legs.push(Object.assign({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, p: payeePid, u: item.u, v: item.v, d: Object.assign({ from: payerPid }, sharedMeta) }, base));
    });
    if (FORM_STATE.edit) {
      LEDGER_STATE.tx.forEach(t => {
        if (FORM_STATE.edit.ids.indexOf(t.id) >= 0 && !t.void) {
          t.void = 1;
          t.vr = 'ویرایش شد: ' + editReason;
          t.mt = mtCommit;
        }
      });
      legs.forEach(x => { x.d = Object.assign({}, x.d, { edOf: FORM_STATE.edit.main }); });
    }
    legs.forEach(x => LEDGER_STATE.tx.push(x));
    const unitSumMap = {};
    const unitOrder = [];
    prepared.forEach(it => {
      if (!unitSumMap[it.u]) { unitSumMap[it.u] = 0; unitOrder.push(it.u); }
      unitSumMap[it.u] += it.v;
    });
    const sumLogTxt = unitOrder.map(uk => formatUnitAmount(unitSumMap[uk], uk)).join(' + ');
    appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}${TX_LABELS.tr} · از ${getPersonName(payerPid)} به ${getPersonName(payeePid)} · ${sumLogTxt} (${toPersianDigits(prepared.length)} مورد در یک سند)${editReason ? ' — ' + editReason : ''}`);
    saveLedger();
    navigateTo('person', FORM_STATE.pid, { commit: true });
    return;
  }

  const q = readFormQuantityData();
  if (isGoldBackedCoinMode()) {
    const gc = q.cg;
    if (gc.items.some(it => it.badInt)) return showAlert('تعداد سکه باید عدد صحیح باشد.');
    if (!gc.items.length || gc.w <= 0) return showAlert('تعداد و وزن حداقل یک نوع سکه را وارد کنید.');
    if (!q.v) return showAlert('مقدار معادل ۷۵۰ معتبر نیست.');
    d.cg = { grp: gc.g, items: gc.items, w: gc.w, k: gc.k, eq: gc.eq };
  } else if (u === 'g' && isMultiGoldMode()) {
    const mp = readMeltedPiecesData();
    const touched = mp.items.filter(x => x.touched);
    if (!touched.length) {
      if (byId('mg_w_0')) byId('mg_w_0').focus();
      return showAlert('حداقل یک قطعه آبشده با وزن، انگ، عیار و نام آزمایشگاه وارد کنید.');
    }
    for (let i = 0; i < touched.length; i++) {
      const p = touched[i];
      const nLbl = toPersianDigits(p.idx + 1);
      if (!(p.w > 0)) {
        if (byId('mg_w_' + p.idx)) byId('mg_w_' + p.idx).focus();
        return showAlert(`وزن ترازو برای قطعه ${nLbl} الزامی است.`);
      }
      if (!p.st || !/^\d+$/.test(p.st)) {
        if (byId('mg_st_' + p.idx)) byId('mg_st_' + p.idx).focus();
        return showAlert(`شماره انگ برای قطعه ${nLbl} الزامی است و باید فقط شامل عدد باشد.`);
      }
      if (!(p.k >= 100 && p.k <= 1000)) {
        if (byId('mg_k_' + p.idx)) byId('mg_k_' + p.idx).focus();
        return showAlert(`عیار قطعه ${nLbl} باید عددی بین ۱۰۰ تا ۱۰۰۰ باشد.`);
      }
      if (!p.lab) {
        if (byId('mg_lab_' + p.idx)) byId('mg_lab_' + p.idx).focus();
        return showAlert(`نام آزمایشگاه برای قطعه ${nLbl} الزامی است.`);
      }
    }
    const cleanPieces = touched.map(p => ({ w: p.w, k: p.k, st: p.st, lab: p.lab, eq: p.eq }));
    if (cleanPieces.length === 1) {
      d.g = cleanPieces[0];
    } else {
      d.gp = cleanPieces;
    }
  } else if (u === 'g' && !isGoldWeightOnlyMode()) {
    const st = toLatinDigits(byId('fs').value).replace(/\s+/g, '');
    const lab = String(byId('fl2') ? byId('fl2').value : '').replace(/[<>&"`']/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
    const isPendAssay = !!FORM_STATE.pendAssay;
    if (!q.w || !q.kr || (!isPendAssay && (!st || !lab))) {
      if (!q.w && byId('fw')) byId('fw').focus();
      else if (!isPendAssay && !st && byId('fs')) byId('fs').focus();
      else if (!q.kr && byId('fk')) byId('fk').focus();
      else if (!isPendAssay && !lab && byId('fl2')) byId('fl2').focus();
      return showAlert(isPendAssay ? 'وزن ترازو و عیار موقت الزامی است.' : 'وزن ترازو، انگ، عیار و نام آزمایشگاه الزامی است.');
    }
    if (st && !/^\d+$/.test(st)) {
      if (byId('fs')) byId('fs').focus();
      return showAlert('انگ باید فقط شامل عدد باشد.');
    }
    if (q.kr < 100 || q.kr > 1000) {
      if (byId('fk')) byId('fk').focus();
      return showAlert('عیار را به‌صورت هزارم وارد کنید (مثلاً ۷۵۰ یا ۷۴۰)، عددی بین ۱۰۰ تا ۱۰۰۰.');
    }
    d.g = { w: q.w, k: q.kr, st, lab, eq: q.eq };
    if (isPendAssay) d.g.pendAssay = 1;
  } else if (u === 'agb' && q.sb && q.sb.items && q.sb.items.length) {
    if (q.sb.items.some(it => it.badInt)) return showAlert('تعداد شمش نقره باید عدد صحیح باشد.');
    d.sb = { items: q.sb.items.map(it => ({ c: it.c, w: it.w, br: it.br || '' })), totW: q.sb.totW };
  } else if (u === 'ag' && !isPricedTransactionMode() && m !== 'tr' && m !== 'open' && q.kr && Math.abs(q.kr - 999) > 1e-6) {
    if (q.kr < 100 || q.kr > 1000) return showAlert('عیار نقره را عددی بین ۱۰۰ تا ۱۰۰۰ وارد کنید (مبنا: ۹۹۹).');
    d.ag = { w: q.w, k: q.kr, eq: q.eq };
  }
  if (!Number.isSafeInteger(q.v) || q.v <= 0) return showAlert(isGoldAmountMode() ? 'مظنه و مبلغ معامله را معتبر وارد کنید تا وزن معادل محاسبه شود.' : 'مقدار معتبر بیشتر از صفر وارد کنید.');
  if (!isGoldBackedCoinMode() && u === 'irr' && q.v > MAX_SAFE_MONEY_RIAL) return showAlert('مبلغ واردشده از سقف مجاز محاسبات ایمن بیشتر است.');
  if (!isGoldBackedCoinMode() && isCoinUnit(u)) {
    const x = parseNumber(byId('fq').value);
    if (Math.abs(x - Math.round(x)) > 1e-9) return showAlert('تعداد سکه باید عدد صحیح باشد.');
  }
  if (startOfDayTs(ts) > startOfDayTs(Date.now()) && !await showConfirm('تاریخ انتخابی در آینده است (' + formatJalaliFull(ts) + '). ادامه می‌دهید؟')) return;
  if (q.wt != null) d.wt = q.wt;

  const effU = isGoldBackedCoinMode() ? 'g' : u;
  const noteVal = byId('nt').value.trim();

  if (isDuo) {
    const tot = Math.round(+byId('tot').dataset.r || 0);
    if (!Number.isSafeInteger(tot) || tot <= 0 || tot > MAX_SAFE_MONEY_RIAL) return showAlert('مبلغ کل معتبر وارد کنید.');
    let mainMz = 0;
    if (u === 'g') {
      mainMz = Math.round(+byId('mz').dataset.r || 0);
      if (!Number.isSafeInteger(mainMz) || mainMz <= 0 || mainMz > MAX_SAFE_MONEY_RIAL) return showAlert('مظنه معتبر وارد کنید.');
    }
    const dc = computeTwoSidedTrade();
    if (dc.duoMode === 'var') {
      if (dc.q2BadInt) return showAlert('تعداد سکه طرف دوم باید عدد صحیح باشد.');
      if (!Number.isSafeInteger(dc.buyQ) || dc.buyQ <= 0 || !Number.isSafeInteger(dc.sellQ) || dc.sellQ <= 0) {
        return showAlert('مقدار یا نرخ معامله طرف دوم را معتبر وارد کنید.');
      }
      if (!Number.isSafeInteger(dc.buyTot) || !Number.isSafeInteger(dc.sellTot) || dc.buyTot <= 0 || dc.sellTot <= 0 || dc.buyTot > MAX_SAFE_MONEY_RIAL || dc.sellTot > MAX_SAFE_MONEY_RIAL) {
        return showAlert('مبلغ معامله دوطرفه نامعتبر یا خارج از سقف مجاز است.');
      }
      if (dc.qtyDiff <= 0 && dc.profit < 0) {
        if (!await showConfirm('در این معامله دوطرفه، هم مقدار خرید کمتر یا مساوی فروش است و هم مبلغ فروش کمتر از خرید (زیان). ادامه می‌دهید؟')) return;
      }
    } else {
      if (!dc.hasDriverInput) return showAlert(m === 'buy' ? 'یکی از کادرهای درصد سود، مبلغ سود یا مبلغ نهایی فروش را وارد کنید.' : 'یکی از کادرهای درصد سود، مبلغ سود یا مبلغ نهایی خرید را وارد کنید.');
      if (dc.pfMode === 'tot' && !dc.tot2R) return showAlert(m === 'buy' ? 'مبلغ نهایی فروش را وارد کنید (یا درصد/مبلغ سود را بنویسید).' : 'مبلغ نهایی خرید را وارد کنید (یا درصد/مبلغ سود را بنویسید).');
      if (dc.pfMode === 'pct' && (!Number.isFinite(dc.pct) || dc.pct < 0)) return showAlert('درصد سود نامعتبر است.');
      if (dc.pfMode === 'amt' && (!Number.isFinite(dc.pfAmtR) || dc.pfAmtR < 0)) return showAlert('مبلغ سود نمی‌تواند منفی باشد.');
      if (!Number.isSafeInteger(dc.buyTot) || !Number.isSafeInteger(dc.sellTot) || !Number.isSafeInteger(dc.profit) || dc.buyTot <= 0 || dc.sellTot <= 0 || dc.profit < 0 || dc.buyTot > MAX_SAFE_MONEY_RIAL || dc.sellTot > MAX_SAFE_MONEY_RIAL) {
        return showAlert(dc.pfMode === 'tot'
          ? (m === 'buy' ? 'مبلغ نهایی فروش نباید کمتر از مبلغ خرید باشد.' : 'مبلغ نهایی خرید باید مثبت و حداکثر برابر مبلغ فروش باشد.')
          : 'مقدار سود یا مبلغ معامله دوطرفه نامعتبر یا خارج از سقف مجاز است.');
      }
    }
    const ex = u === 'g' ? q.q * mainMz / getMizanDivisor() : (+byId('rt').dataset.r || 0) * q.q;
    if (!isGoldAmountMode() && ex > 0 && Math.abs(tot - ex) > Math.max(10, ex * 0.005) &&
        !await showConfirm(`مبلغ کل (${formatUnitAmount(tot, 'irr')}) با «${u === 'g' ? 'مظنه × وزن' : 'نرخ × مقدار'}» (${formatUnitAmount(Math.round(ex), 'irr')}) فرق دارد. مبلغ کل را همین‌طور ثبت کنم؟`)) {
      return;
    }
    const extraRes = (Array.isArray(FORM_STATE.extraLines) && FORM_STATE.extraLines.length)
      ? prepareExtraLinesForSubmit()
      : { ok: true, p1Rows: [], p2Rows: [] };
    if (!extraRes.ok) return;
    const p1Extras = extraRes.p1Rows;
    const p2Extras = extraRes.p2Rows;
    const buyExtras = m === 'buy' ? p1Extras : p2Extras;
    const sellExtras = m === 'buy' ? p2Extras : p1Extras;

    const sellerPid = m === 'buy' ? FORM_STATE.pid : FORM_STATE.pid2;
    const buyerPid = m === 'buy' ? FORM_STATE.pid2 : FORM_STATE.pid;
    let editReason = '';
    if (FORM_STATE.edit) {
      const rs = await showPrompt('دلیل ویرایش (در ردپا ثبت می‌شود):', '');
      if (rs === null) return;
      if (!rs.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
      editReason = rs.trim();
    }
    const gBuy = LEDGER_STATE.n++, gSell = LEDGER_STATE.n++, gRecv = FORM_STATE.duoRcv ? LEDGER_STATE.n++ : 0, mtNow = Date.now();
    if (FORM_STATE.edit) {
      LEDGER_STATE.tx.forEach(t => {
        if (FORM_STATE.edit.ids.indexOf(t.id) >= 0 && !t.void) {
          t.void = 1;
          t.vr = 'ویرایش شد: ' + editReason;
          t.mt = mtNow;
        }
      });
    }
    const docBuy = allocateDocNumber(ts), docRecv = gRecv ? allocateDocNumber(ts) : '', docSell = allocateDocNumber(ts);
    const pfMeta = dc.duoMode === 'var'
      ? { duo: 1, duoVar: 1, pf: dc.profit, pfPct: dc.effPct, qpf: dc.qtyDiff, qpct: dc.qtyPct, pft: 'var' }
      : { duo: 1, pf: dc.profit, pfPct: dc.effPct, pft: dc.pfMode, pfv: dc.pfMode === 'pct' ? dc.pct : (dc.pfMode === 'amt' ? dc.pfAmtR : dc.tot2R) };
    if (FORM_STATE.edit) pfMeta.edOf = FORM_STATE.edit.main;
    const dBuy = Object.assign({ it: u, q: dc.buyQ, r: dc.buyRate, linkP: buyerPid, linkG: gSell }, pfMeta);
    if (buyExtras.length) Object.assign(dBuy, { bundle: 1, sg: 1, bi: 1, bnTotal: 1 + buyExtras.length });
    if (gRecv) dBuy.rcvG = gRecv;
    const dSell = Object.assign({ it: u, q: dc.sellQ, r: dc.sellRate, linkP: sellerPid, linkG: gBuy }, pfMeta);
    if (sellExtras.length) Object.assign(dSell, { bundle: 1, sg: 1, bi: 1, bnTotal: 1 + sellExtras.length });
    if (u === 'g') {
      if (dc.buyMz) dBuy.m = dc.buyMz;
      if (dc.sellMz) dSell.m = dc.sellMz;
    }
    if (dc.buyWt != null) {
      dBuy.wt = dc.buyWt; dBuy.c = dc.buyHumanQ;
    }
    if (dc.sellWt != null) {
      dSell.wt = dc.sellWt; dSell.c = dc.sellHumanQ;
    }
    if (isGoldAmountMode()) {
      if (m === 'buy') dBuy.am = 1;
      else dSell.am = 1;
    }
    // ردیف خرید همیشه با شناسه کوچک‌تر پیش از فروش ثبت می‌شود تا محاسبه سود میانگین موزون کاملاً دقیق باشد
    const dBuyLeg2 = { lg: 1, wt: dc.buyWt, duo: 1, ...(FORM_STATE.edit ? { edOf: FORM_STATE.edit.main } : {}) };
    if (buyExtras.length) Object.assign(dBuyLeg2, { bundle: 1, sg: 1, bi: 1, bnTotal: 1 + buyExtras.length });
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gBuy, doc: docBuy, p: sellerPid, u: 'irr', v: -dc.buyTot, d: dBuy, t: ts, k: 'buy', n: noteVal, void: 0, mt: mtNow });
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gBuy, doc: docBuy, p: sellerPid, u, v: dc.buyQ, d: dBuyLeg2, t: ts, k: 'buy', n: noteVal, void: 0, mt: mtNow });
    buyExtras.forEach((row, idx) => {
      const sg = idx + 2, bnTotal = 1 + buyExtras.length;
      row.legs.forEach(leg => {
        const dd = Object.assign({}, leg.d, { bundle: 1, sg, bi: sg, bnTotal }, FORM_STATE.edit ? { edOf: FORM_STATE.edit.main } : {});
        LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gBuy, doc: docBuy, p: sellerPid, u: leg.u, v: leg.v, d: dd, t: ts, k: row.k, n: noteVal, void: 0, mt: mtNow });
      });
    });
    if (gRecv) {
      const dRcv = { duo: 1, autoRcv: 1, linkBuyG: gBuy, linkSellG: gSell, linkP: buyerPid, rf: getPersonName(sellerPid) };
      if (FORM_STATE.edit) dRcv.edOf = FORM_STATE.edit.main;
      if (dc.buyWt != null) dRcv.wt = dc.buyWt;
      LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gRecv, doc: docRecv, p: sellerPid, u, v: -dc.buyQ, d: dRcv, t: ts, k: 'recv', n: noteVal, void: 0, mt: mtNow });
    }
    const dSellLeg2 = { lg: 1, wt: dc.sellWt, duo: 1, ...(FORM_STATE.edit ? { edOf: FORM_STATE.edit.main } : {}) };
    if (sellExtras.length) Object.assign(dSellLeg2, { bundle: 1, sg: 1, bi: 1, bnTotal: 1 + sellExtras.length });
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gSell, doc: docSell, p: buyerPid, u: 'irr', v: dc.sellTot, d: dSell, t: ts, k: 'sell', n: noteVal, void: 0, mt: mtNow });
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gSell, doc: docSell, p: buyerPid, u, v: -dc.sellQ, d: dSellLeg2, t: ts, k: 'sell', n: noteVal, void: 0, mt: mtNow });
    sellExtras.forEach((row, idx) => {
      const sg = idx + 2, bnTotal = 1 + sellExtras.length;
      row.legs.forEach(leg => {
        const dd = Object.assign({}, leg.d, { bundle: 1, sg, bi: sg, bnTotal }, FORM_STATE.edit ? { edOf: FORM_STATE.edit.main } : {});
        LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gSell, doc: docSell, p: buyerPid, u: leg.u, v: leg.v, d: dd, t: ts, k: row.k, n: noteVal, void: 0, mt: mtNow });
      });
    });
    const profSummary = dc.duoMode === 'var' && dc.qtyDiff !== 0
      ? `سود وزنی/کالایی ${formatUnitAmount(dc.qtyDiff, u)} (${dc.qtyPct}٪)` + (dc.profit ? ` · سود پولی ${formatUnitAmount(dc.profit, 'irr')} (${dc.effPct}٪)` : '')
      : `سود ${formatUnitAmount(dc.profit, 'irr')} (${dc.effPct}٪)`;
    const extraLog = (p1Extras.length + p2Extras.length) > 0 ? ` · ${toPersianDigits(p1Extras.length + p2Extras.length)} ردیف اضافی` : '';
    appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}معامله دوطرفه · خرید از ${getPersonName(sellerPid)} (${formatUnitAmount(dc.buyQ, u)} / ${formatUnitAmount(dc.buyTot, 'irr')})${gRecv ? ' با تحویل کالا' : ''} · فروش به ${getPersonName(buyerPid)} (${formatUnitAmount(dc.sellQ, u)} / ${formatUnitAmount(dc.sellTot, 'irr')}) · ${profSummary}${extraLog}${editReason ? ' — ' + editReason : ''}`);
    saveLedger();
    navigateTo('person', FORM_STATE.pid, { commit: true });
    return;
  }

  const pendingLegs = [];
  const queueLeg = (p, uu, v, dd) => pendingLegs.push({ p, u: uu, v, d: dd });

  if (pm) {
    const tot = Math.round(+byId('tot').dataset.r || 0);
    if (!Number.isSafeInteger(tot) || tot <= 0 || tot > MAX_SAFE_MONEY_RIAL) return showAlert('مبلغ کل معتبر وارد کنید.');
    if (u === 'g') {
      d.m = Math.round(+byId('mz').dataset.r || 0);
      if (!Number.isSafeInteger(d.m) || d.m <= 0 || d.m > MAX_SAFE_MONEY_RIAL) return showAlert('مظنه معتبر وارد کنید.');
    }
    const ex = u === 'g' ? q.q * d.m / getMizanDivisor() : (+byId('rt').dataset.r || 0) * q.q;
    if (!isGoldAmountMode() && ex > 0 && Math.abs(tot - ex) > Math.max(10, ex * 0.005) &&
        !await showConfirm(`مبلغ کل (${formatUnitAmount(tot, 'irr')}) با «${u === 'g' ? 'مظنه × وزن' : 'نرخ × مقدار'}» (${formatUnitAmount(Math.round(ex), 'irr')}) فرق دارد. مبلغ کل را همین‌طور ثبت کنم؟`)) {
      return;
    }
    d.r = Math.round(tot / (q.v / 10 ** getUnitMeta(u)[3]));
    d.it = u;
    d.q = q.v;
    if (q.wt != null) d.c = q.q;
    if (isGoldAmountMode()) d.am = 1;
    const s1 = m === 'sell' ? 1 : -1, ig = m === 'buy' ? 1 : -1;
    queueLeg(FORM_STATE.pid, 'irr', s1 * tot, d);
    queueLeg(FORM_STATE.pid, u, ig * q.v, { lg: 1, wt: d.wt });
  } else if (m === 'tr') {
    if (effU === 'irr') {
      const b = (byId('fb') ? byId('fb').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 120);
      if (b) d.b = b;
    }
    const payTr = isPayTransferMode();
    const payerPid = payTr ? FORM_STATE.pid2 : FORM_STATE.pid;
    const payeePid = payTr ? FORM_STATE.pid : FORM_STATE.pid2;
    queueLeg(payerPid, effU, -q.v, Object.assign({ to: payeePid }, d));
    queueLeg(payeePid, effU, q.v, Object.assign({ from: payerPid }, d));
  } else {
    if (effU === 'irr') {
      const b = (byId('fb') ? byId('fb').value : '').replace(/[<>&"`']/g, '').trim().slice(0, 120);
      if (b) d.b = b;
      if (m === 'recv' || m === 'pay') {
        d.pm = normalizePaymentMethod(FORM_STATE.pm || 'نقد');
        if (d.pm === 'چک') {
          d.ck = byId('fck').value.trim();
          d.cd = parseJalaliDate(byId('fcd').value, origTx && origTx.d && origTx.d.cd ? origTx.d.cd : 0);
          if (!d.cd) return showAlert('سررسید چک را با دکمه «تقویم» انتخاب کنید.');
          const sameCheck = origTx && origTx.d && origTx.d.cl && origTx.d.ck === d.ck && startOfDayTs(origTx.d.cd) === startOfDayTs(d.cd);
          if (FORM_STATE.cm === 'clear') {
            d.pend = 1;
            d.cl = (sameCheck && origTx.d.pend) ? origTx.d.cl : 0;
          } else {
            d.cl = (sameCheck && !origTx.d.pend) ? origTx.d.cl : 0;
          }
        }
      }
    } else if (m === 'recv' || m === 'pay') {
      const ptVal = (byId('fp_party') ? byId('fp_party').value : (FORM_STATE.party || '')).replace(/[<>&"`']/g, '').trim().slice(0, 80);
      if (ptVal) {
        if (m === 'recv') d.rf = ptVal;
        else d.pt = ptVal;
      }
    }
    queueLeg(FORM_STATE.pid, effU, (m === 'pay' ? 1 : m === 'open' ? (FORM_STATE.dir === 'c' ? -1 : 1) : -1) * q.v, d);
  }

  const nonDuoExtras = (['buy', 'sell', 'recv', 'pay'].includes(m) && Array.isArray(FORM_STATE.extraLines) && FORM_STATE.extraLines.length)
    ? prepareExtraLinesForSubmit()
    : { ok: true, p1Rows: [], p2Rows: [] };
  if (!nonDuoExtras.ok) return;
  const p1ExtraRows = nonDuoExtras.p1Rows;
  const hasExtras = p1ExtraRows.length > 0;
  const bnTotalMain = 1 + p1ExtraRows.length;

  let editReason = '';
  if (FORM_STATE.edit) {
    const rs = await showPrompt('دلیل ویرایش (در ردپا ثبت می‌شود):', '');
    if (rs === null) return;
    if (!rs.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
    editReason = rs.trim();
  }

  const mtCommit = Date.now();
  const grpId = LEDGER_STATE.n++, txDoc = allocateDocNumber(ts), base = { t: ts, k: m, doc: txDoc, n: noteVal, void: 0, mt: mtCommit };
  const legs = pendingLegs.map(item => {
    const dd = hasExtras ? Object.assign({}, item.d, { bundle: 1, sg: 1, bi: 1, bnTotal: bnTotalMain }) : item.d;
    return Object.assign({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, p: item.p, u: item.u, v: item.v, d: dd }, base);
  });
  if (hasExtras) {
    // سند غیر دوطرفه اکیداً مختص شخص اول است؛ هیچ شخص دومی یا سومی در این سند ثبت نمی‌شود
    p1ExtraRows.forEach((row, idx) => {
      const sg = idx + 2;
      row.legs.forEach(leg => {
        const dd = Object.assign({}, leg.d, { bundle: 1, sg, bi: sg, bnTotal: bnTotalMain });
        legs.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, doc: txDoc, p: FORM_STATE.pid, u: leg.u, v: leg.v, d: dd, t: ts, k: row.k, n: noteVal, void: 0, mt: mtCommit });
      });
    });
  }

  if (FORM_STATE.edit) {
    LEDGER_STATE.tx.forEach(t => {
      if (FORM_STATE.edit.ids.indexOf(t.id) >= 0 && !t.void) {
        t.void = 1;
        t.vr = 'ویرایش شد: ' + editReason;
        t.mt = mtCommit;
      }
    });
    legs.forEach(x => { x.d = Object.assign({}, x.d, { edOf: FORM_STATE.edit.main }); });
  }
  const wantBuyRcv = !isDuo && m === 'buy' && !!FORM_STATE.duoRcv;
  if (wantBuyRcv) {
    const gRecv = LEDGER_STATE.n++, docRecv = allocateDocNumber(ts);
    if (legs[0] && legs[0].d) legs[0].d.rcvG = gRecv;
    const dRcv = { autoRcv: 1, linkBuyG: grpId, rf: getPersonName(FORM_STATE.pid) };
    if (q.wt != null) dRcv.wt = q.wt;
    if (FORM_STATE.edit) dRcv.edOf = FORM_STATE.edit.main;
    legs.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gRecv, doc: docRecv, p: FORM_STATE.pid, u: effU, v: -q.v, d: dRcv, t: ts, k: 'recv', n: noteVal, void: 0, mt: Date.now() });
  }
  legs.forEach(x => LEDGER_STATE.tx.push(x));
  const trLogTxt = m === 'tr'
    ? `${TX_LABELS.tr} · از ${getPersonName(isPayTransferMode() ? FORM_STATE.pid2 : FORM_STATE.pid)} به ${getPersonName(isPayTransferMode() ? FORM_STATE.pid : FORM_STATE.pid2)}`
    : `${TX_LABELS[m]} · ${getPersonName(FORM_STATE.pid)}${wantBuyRcv ? ' (با تحویل کالا)' : ''}`;
  const babatLog = (!isDuo && m !== 'tr' && effU === 'irr' && d.b) ? ' · بابت ' + d.b : '';
  const extraLogTxt = hasExtras ? ` · به همراه ${toPersianDigits(p1ExtraRows.length)} معامله دیگر در همین سند` : '';
  appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}${trLogTxt} · ${formatUnitAmount(Math.abs(legs[0].v), legs[0].u)}${babatLog}${extraLogTxt}${editReason ? ' — ' + editReason : ''}`);
  saveLedger();
  navigateTo('person', FORM_STATE.pid, { commit: true });
}
