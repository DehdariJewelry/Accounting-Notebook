// ================= ناوبری صفحات و فرم تراکنش =================
const UNIT_GROUPS = [['g', 'طلا'], ['cb', 'سکه بانکی'], ['cn', 'سکه غیربانکی'], ['cp', 'پارسیان'], ['m', 'ارز'], ['cash', 'پول']];
const GROUP_DEFAULT_UNITS = { g: 'g', cb: 'cb1', cn: 'cn1', cp: 'cp', m: 'usd', cash: 'irr' };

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
    repTab: typeof REPORT_TAB !== 'undefined' ? REPORT_TAB : 'per',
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
  if (entry.repTab && typeof REPORT_TAB !== 'undefined') REPORT_TAB = entry.repTab;
  TX_PAGE_LIMIT = 40;
  TX_VOID_LIMIT = 40;
  renderApp();
  const mainEl = byId('m');
  if (mainEl) mainEl.scrollTop = 0;
  window.scrollTo(0, 0);
}

function navigateTo(view, personId, opts) {
  opts = opts || {};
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
      if (FORM_STATE.edit) captureFormDraft();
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
    party: '',
    duo: false,
    duoRcv: false,
    pfMode: 'pct',
    pfVal: '',
    pfAmtR: 0,
    duoTotR: 0,
    duoCalcType: 'profit',
    duo2Eq: true,
    duo2RateKind: 'mz',
    duo2CurDim: 'tot',
    duo2PrevDim: 'rate',
    duo2MzR: 0,
    duo2PgR: 0,
    duo2RtR: 0,
    duo2Q: '',
    duo2TotR: 0,
    _goldRateSrc: 'mz',
    ret: ret || defaultRet
  };
  if (mode === 'cv' && pid) {
    const dir = pickDefaultConvertDirection(pid);
    FORM_STATE.u = dir === 'g2irr' ? 'g' : 'irr';
    FORM_STATE.tu = dir === 'g2irr' ? 'irr' : 'g';
  }
  renderApp();
  window.scrollTo(0, 0);
}

function openEditStep1() {
  if (FORM_STATE.step === 2 || FORM_STATE.edit) captureFormDraft();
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
  if (FORM_STATE.step === 2 || FORM_STATE.edit) captureFormDraft();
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
    u = cvDir === 'g2irr' ? 'g' : 'irr';
    tu = cvDir === 'g2irr' ? 'irr' : 'g';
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
    party: FORM_STATE.party || '',
    duo: (mode === 'buy' || mode === 'sell') ? !!FORM_STATE.duo : false,
    duoRcv: (mode === 'buy' || ((mode === 'sell') && !!FORM_STATE.duo)) ? !!FORM_STATE.duoRcv : false,
    pfMode: FORM_STATE.pfMode || 'pct',
    pfVal: FORM_STATE.pfVal || '',
    pfAmtR: FORM_STATE.pfAmtR || 0,
    duoTotR: FORM_STATE.duoTotR || 0,
    duoCalcType: FORM_STATE.duoCalcType || 'profit',
    duo2Eq: FORM_STATE.duo2Eq !== undefined ? !!FORM_STATE.duo2Eq : true,
    duo2RateKind: FORM_STATE.duo2RateKind || (u === 'g' ? 'mz' : 'rt'),
    duo2CurDim: FORM_STATE.duo2CurDim || 'tot',
    duo2PrevDim: FORM_STATE.duo2PrevDim || 'rate',
    duo2MzR: FORM_STATE.duo2MzR || 0,
    duo2PgR: FORM_STATE.duo2PgR || 0,
    duo2RtR: FORM_STATE.duo2RtR || 0,
    duo2Q: FORM_STATE.duo2Q || '',
    duo2TotR: FORM_STATE.duo2TotR || 0,
    _goldRateSrc: FORM_STATE._goldRateSrc || 'mz',
    ret: keepRet
  };
  if (keepEdit) FORM_STATE.edit = keepEdit;
  if (keepDraft) FORM_STATE._draft = keepDraft;
  renderApp();
}

function selectFormUnit(u) {
  if (u === FORM_STATE.u) return;
  const wasGold = FORM_STATE.u === 'g';
  const nowGold = u === 'g';
  FORM_STATE.u = u;
  if (!isCoinUnit(u)) FORM_STATE.goldCoin = false;
  if (wasGold !== nowGold) {
    FORM_STATE.duo2MzR = 0;
    FORM_STATE.duo2PgR = 0;
    FORM_STATE.duo2RtR = 0;
    FORM_STATE.duo2Q = '';
    FORM_STATE.duo2TotR = 0;
    FORM_STATE.duo2RateKind = nowGold ? 'mz' : 'rt';
    FORM_STATE._goldRateSrc = 'mz';
  } else if (!nowGold) {
    FORM_STATE.duo2Q = '';
    FORM_STATE.duo2RtR = 0;
    FORM_STATE.duo2TotR = 0;
  }
  renderTransactionFields();
  if (FORM_STATE.duo && (FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell')) renderTwoSidedCard();
}

function setConvertDirection(dir) {
  const nextDir = dir === 'g2irr' ? 'g2irr' : 'irr2g';
  const nextU = nextDir === 'g2irr' ? 'g' : 'irr';
  const nextTu = nextDir === 'g2irr' ? 'irr' : 'g';
  if (FORM_STATE.u === nextU && FORM_STATE.tu === nextTu) return;
  FORM_STATE.u = nextU;
  FORM_STATE.tu = nextTu;
  FORM_STATE.cvRef = null;
  if (FORM_STATE._draft) {
    delete FORM_STATE._draft.fq;
    delete FORM_STATE._draft.fqR;
    delete FORM_STATE._draft.fw;
    delete FORM_STATE._draft.totR;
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
  const pg = byId('fpg') ? +byId('fpg').dataset.r || 0 : 0;
  const keepSrc = FORM_STATE._goldRateSrc || 'mz';
  FORM_STATE.gm = x;
  renderTransactionFields();
  if (keepSrc === 'fpg' && pg) {
    setMoneyInputRial(byId('mz'), m);
    setMoneyInputRial(byId('fpg'), pg);
    FORM_STATE._goldRateSrc = 'fpg';
    recalculateFormTotals('fpg');
  } else if (m) {
    setMoneyInputRial(byId('mz'), m);
    recalculateFormTotals('mz');
  }
  if (FORM_STATE.duo && (FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell')) renderTwoSidedCard();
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
  FORM_STATE[fieldKey] = id;
  if (fieldKey === 'pid') FORM_STATE.pickOpen = false;
  if (fieldKey === 'pid' && FORM_STATE.step === 1) {
    FORM_STATE.step = 2;
    renderApp();
    window.scrollTo(0, 0);
    return;
  }
  renderPersonSelector(fieldKey);
  if (fieldKey === 'pid') renderBuyDeliveryCard();
}

function getPeoplePickerMetrics() {
  const opsByPid = {}, lastTsByPid = {};
  LEDGER_STATE.tx.forEach(t => {
    if (t.void || (t.d && t.d.lg)) return;
    const s = opsByPid[t.p] || (opsByPid[t.p] = new Set());
    s.add(t.g != null ? t.g : t.id);
    if (!lastTsByPid[t.p] || t.t > lastTsByPid[t.p]) lastTsByPid[t.p] = t.t;
  });
  const counts = {};
  Object.keys(opsByPid).forEach(pid => { counts[pid] = opsByPid[pid].size; });
  return { counts, lastTsByPid };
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
  const valOf = id => (byId(id) ? byId(id).value : undefined);
  const rialOf = id => (byId(id) ? Math.round(+byId(id).dataset.r || 0) : undefined);
  if (byId('duo_pf_pct')) FORM_STATE.pfVal = byId('duo_pf_pct').value;
  if (byId('duo_pf_amt')) FORM_STATE.pfAmtR = Math.round(+byId('duo_pf_amt').dataset.r || 0);
  if (byId('duo_tot2')) FORM_STATE.duoTotR = Math.round(+byId('duo_tot2').dataset.r || 0);
  if (byId('duo2_mz')) FORM_STATE.duo2MzR = Math.round(+byId('duo2_mz').dataset.r || 0);
  if (byId('duo2_pg')) FORM_STATE.duo2PgR = Math.round(+byId('duo2_pg').dataset.r || 0);
  if (byId('duo2_rt')) FORM_STATE.duo2RtR = Math.round(+byId('duo2_rt').dataset.r || 0);
  if (byId('duo2_q')) FORM_STATE.duo2Q = byId('duo2_q').value;
  if (byId('duo2_tot')) FORM_STATE.duo2TotR = Math.round(+byId('duo2_tot').dataset.r || 0);
  if (byId('fp_party')) FORM_STATE.party = byId('fp_party').value;
  FORM_STATE._draft = {
    fw: valOf('fw'),
    fk: valOf('fk'),
    fs: valOf('fs'),
    fl2: valOf('fl2'),
    fq: valOf('fq'),
    fqR: rialOf('fq'),
    mzR: rialOf('mz'),
    fpgR: rialOf('fpg'),
    rtR: rialOf('rt'),
    totR: rialOf('tot'),
    duo2MzR: rialOf('duo2_mz'),
    duo2PgR: rialOf('duo2_pg'),
    duo2RtR: rialOf('duo2_rt'),
    duo2Q: valOf('duo2_q'),
    duo2TotR: rialOf('duo2_tot'),
    fd: valOf('fd'),
    nt: valOf('nt'),
    fb: valOf('fb'),
    fck: valOf('fck'),
    fcd: valOf('fcd'),
    fp_party: valOf('fp_party')
  };
}

function restoreFormDraft() {
  const dr = FORM_STATE._draft;
  if (!dr) return;
  const setVal = (id, v) => { if (v !== undefined && byId(id)) byId(id).value = v; };
  setVal('fw', dr.fw);
  setVal('fk', dr.fk);
  setVal('fs', dr.fs);
  setVal('fl2', dr.fl2);
  if (FORM_STATE.u === 'irr' && byId('fq') && dr.fqR) setMoneyInputRial(byId('fq'), dr.fqR);
  else setVal('fq', dr.fq);
  if (byId('mz') && dr.mzR) setMoneyInputRial(byId('mz'), dr.mzR);
  if (byId('fpg') && dr.fpgR) setMoneyInputRial(byId('fpg'), dr.fpgR);
  if (byId('rt') && dr.rtR) setMoneyInputRial(byId('rt'), dr.rtR);
  if (byId('tot') && dr.totR) setMoneyInputRial(byId('tot'), dr.totR);
  if (byId('duo2_mz') && dr.duo2MzR) setMoneyInputRial(byId('duo2_mz'), dr.duo2MzR);
  if (byId('duo2_pg') && dr.duo2PgR) setMoneyInputRial(byId('duo2_pg'), dr.duo2PgR);
  if (byId('duo2_rt') && dr.duo2RtR) setMoneyInputRial(byId('duo2_rt'), dr.duo2RtR);
  setVal('duo2_q', dr.duo2Q);
  if (byId('duo2_tot') && dr.duo2TotR) setMoneyInputRial(byId('duo2_tot'), dr.duo2TotR);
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
  if (FORM_STATE.mode === 'cv') {
    updateConvertPreview();
  } else if (isPricedTransactionMode()) {
    if (FORM_STATE.u === 'g') updatePerGramPriceHint();
    else if (isCoinUnit(FORM_STATE.u)) updateCoinWeightHint();
    if (FORM_STATE.duo) {
      if (FORM_STATE.duoCalcType === 'flex') syncDuoFlexUi(false);
      else refreshTwoSidedCalculations();
    }
  } else if (FORM_STATE.u === 'g' && !isGoldWeightOnlyMode()) {
    updateMeltedEquiv750();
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
    if (FORM_STATE.mode === 'cv') {
      FORM_STATE.cvRef = null;
      if (FORM_STATE.pid) {
        const dir = pickDefaultConvertDirection(FORM_STATE.pid);
        FORM_STATE.u = dir === 'g2irr' ? 'g' : 'irr';
        FORM_STATE.tu = dir === 'g2irr' ? 'irr' : 'g';
      }
      renderTransactionFields();
    }
    return;
  }
  container.innerHTML = person
    ? `<div class="row"><b style="font-size:18px">${escapeHtml(person.name)}</b><button type="button" class="sm" onclick="FORM_STATE.${fieldKey}=0;renderPersonSelector('${fieldKey}')">تغییر شخص</button></div>`
    : `${searchBar}<div class="pp-list pl-scroll" id="pl${fieldKey}"></div>`;
  if (!person) filterFormPeopleList(fieldKey);
  updateTopPersonCard();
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
  box.className = 'card' + (rcvOn ? ' duo-card on' : '');
  box.innerHTML = `<div class="lbl">وضعیت دریافت جنس خریداری‌شده از ${escapeHtml(sellerName)}</div>
    <div class="cards two">
      <button type="button" class="opt${rcvOn ? ' on' : ''}" onclick="setBuyDeliveryState(true)">تأیید دریافت کالا</button>
      <button type="button" class="opt${rcvOn ? '' : ' on'}" onclick="setBuyDeliveryState(false)">دریافت نشده (رد)</button>
    </div>
    <small class="hint">${rcvOn
      ? 'کالا تحویل گرفته شد — فروشنده در این معامله کالا را بدهکار نمی‌شود (رسید تحویل هم‌زمان ثبت می‌گردد).'
      : 'کالا هنوز دریافت نشده — فروشنده در حساب خود کالا را بدهکار می‌ماند.'}</small>`;
}

function setBuyDeliveryState(confirmed) {
  FORM_STATE.duoRcv = !!confirmed;
  renderBuyDeliveryCard();
}

function buildTwoSidedCardHtml() {
  const m = FORM_STATE.mode, u = FORM_STATE.u;
  if (!(m === 'buy' || m === 'sell')) return '';
  const on = !!FORM_STATE.duo;
  const pfMode = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
  const calcType = FORM_STATE.duoCalcType === 'flex' ? 'flex' : 'profit';
  const subTxt = m === 'buy'
    ? 'خرید از شخص اول و فروش هم‌زمان به شخص دوم (هم‌مقدار با سود یا نرخ و مقدار متغیر هم‌ارزش)'
    : 'فروش به شخص اول و تأمین/خرید هم‌زمان از شخص دوم (با تعیین سود یا هم‌ارزش با مظنه/مقدار متغیر)';
  if (!on) {
    return `<button type="button" class="duo-tog" onclick="toggleTwoSidedTrade(true)"><span><span>معامله دوطرفه (اختیاری)</span><small>${subTxt}</small></span><span class="duo-badge">خاموش</span></button>`;
  }
  const p2Lbl = m === 'buy' ? 'فروش هم‌زمان به شخص دوم (خریدار)' : 'تأمین/خرید هم‌زمان از شخص دوم (فروشنده)';
  const p2Short = m === 'buy' ? 'فروش به شخص دوم' : 'خرید از شخص دوم';
  const tot2Lbl = m === 'buy' ? 'مبلغ نهایی فروش به شخص دوم' : 'مبلغ نهایی خرید از شخص دوم';
  const srcTag = k => `<span class="duo-src-tag" id="duo_src_${k}">${pfMode === k ? '(مبنا)' : ''}</span>`;
  const rcvOn = !!FORM_STATE.duoRcv;
  const sellerNameRcv = m === 'buy'
    ? (FORM_STATE.pid ? getPersonName(FORM_STATE.pid) : 'فروشنده')
    : (FORM_STATE.pid2 ? getPersonName(FORM_STATE.pid2) : 'فروشنده (شخص دوم)');

  const modeSwitcher = `<div class="cards two" style="margin:10px 0 8px">` +
    `<button type="button" class="chip${calcType === 'profit' ? ' on' : ''}" onclick="setTwoSidedCalcType('profit')">هم‌مقدار (تعیین سود)</button>` +
    `<button type="button" class="chip${calcType === 'flex' ? ' on' : ''}" onclick="setTwoSidedCalcType('flex')">مقدار و نرخ متغیر (هم‌ارزش)</button>` +
    `</div>`;

  let bodyHtml = '';
  if (calcType === 'flex') {
    const eqOn = FORM_STATE.duo2Eq !== false;
    const dec = getUnitMeta(u)[3];
    const qLbl = isCoinUnit(u)
      ? `تعداد سکه (${p2Short})`
      : u === 'g'
        ? `مقدار/وزن طلای ۷۵۰ (${p2Short} — گرم)`
        : dLabelUnitQty(u, dec, p2Short);
    const rateFields = u === 'g'
      ? `<div class="duo">` +
          renderMoneyFieldHtml('duo2_mz', `مظنه شخص دوم (مثقال)`, `placeholder="مثلاً ۴۳۰۰"`) +
          renderMoneyFieldHtml('duo2_pg', `قیمت هر گرم شخص دوم`, `placeholder="مثلاً ۹۹۰"`) +
        `</div>` +
        `<div class="duo">` +
          renderTextFieldHtml('duo2_q', qLbl, `inputmode="decimal" placeholder="محاسبه خودکار یا ورود دستی" oninput="formatNumericInput(this);onDuoFlexInput('q')"`) +
          renderMoneyFieldHtml('duo2_tot', `ارزش کل معامله شخص دوم`, `placeholder="هم‌ارزش یا دلخواه"`) +
        `</div>`
      : renderMoneyFieldHtml('duo2_rt', isCoinUnit(u) ? `ارزش یک سکه (${p2Short})` : `نرخ هر ${dec === 3 ? 'گرم' : 'واحد'} (${p2Short})`, `placeholder="نرخ هر واحد"`) +
        `<div class="duo">` +
          renderTextFieldHtml('duo2_q', qLbl, `inputmode="decimal" placeholder="محاسبه خودکار یا ورود دستی" oninput="formatNumericInput(this);onDuoFlexInput('q')"`) +
          renderMoneyFieldHtml('duo2_tot', `ارزش کل معامله شخص دوم`, `placeholder="هم‌ارزش یا دلخواه"`) +
        `</div>`;

    const mainTotNow = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;
    const eqTxt = mainTotNow > 0 ? formatUnitAmount(mainTotNow, 'irr') : 'معامله اول';

    bodyHtml = `<div style="margin-top:4px">` +
      `<button type="button" class="duo-rcv-tog duo-eq-btn${eqOn ? ' on' : ''}" id="duo2_eq_btn" onclick="toggleTwoSidedEqualValue()">` +
        `<span><span>هم‌ارزش با معامله اول (<b id="duo2_eq_amt">${eqTxt}</b>)</span>` +
        `<small>وقتی روشن است ارزش کل معامله شخص دوم برابر معامله اول نگه داشته می‌شود و با وارد کردن نرخ یا مقدار، بقیه خودکار حساب می‌شود</small></span>` +
        `<span class="duo-badge" id="duo2_eq_bdg">${eqOn ? 'هم‌ارزش' : 'مبلغ دلخواه'}</span>` +
      `</button>` +
      `<small class="duo-calc-hint">با وارد کردن هر یک از کادرهای زیر (مظنه، قیمت هر گرم/سکه، مقدار یا ارزش کل)، بقیه فیلدها بلافاصله محاسبه و نمایش داده می‌شوند.</small>` +
      rateFields +
    `</div>`;
  } else {
    bodyHtml = `<div style="margin-top:4px">` +
      `<div class="lbl" style="margin-bottom:2px">تعیین سود یا مبلغ نهایی</div>` +
      `<small class="duo-calc-hint">فقط یکی از ۳ گزینه زیر را وارد کنید؛ دو گزینه دیگر و سود شما خودکار محاسبه می‌شوند.</small>` +
      `<div class="duo" style="margin-bottom:8px">` +
        `<div class="duo-field-wrap${pfMode === 'pct' ? ' src' : ''}" id="duo_box_pct">${renderTextFieldHtml('duo_pf_pct', 'درصد سود (٪)' + srcTag('pct'), `inputmode="decimal" value="${escapeHtml(FORM_STATE.pfVal || '')}" placeholder="مثلاً ۱ یا ۱/۵" oninput="onTwoSidedFieldInput('pct')"`)}</div>` +
        `<div class="duo-field-wrap${pfMode === 'amt' ? ' src' : ''}" id="duo_box_amt">${renderMoneyFieldHtml('duo_pf_amt', 'مبلغ سود' + srcTag('amt'), `placeholder="مثلاً ۱۵۰۰۰۰۰۰"`)}</div>` +
      `</div>` +
      `<div class="duo-field-wrap${pfMode === 'tot' ? ' src' : ''}" id="duo_box_tot">${renderMoneyFieldHtml('duo_tot2', tot2Lbl + srcTag('tot'), `placeholder="مثال: ۵۰۰۰۰۰۰۰۰"`)}</div>` +
    `</div>`;
  }

  return `<button type="button" class="duo-tog on" onclick="toggleTwoSidedTrade(false)"><span><span>معامله دوطرفه فعال است</span><small>${subTxt}</small></span><span class="duo-badge">روشن</span></button>` +
    `<div style="margin-top:10px"><div class="lbl">${p2Lbl}</div><div id="pp2"></div></div>` +
    modeSwitcher +
    bodyHtml +
    `<button type="button" class="duo-rcv-tog${rcvOn ? ' on' : ''}" id="duo_rcv_btn" onclick="toggleTwoSidedDelivery()">` +
      `<span><span>تأیید دریافت کالا از <b id="duo_rcv_who">${escapeHtml(sellerNameRcv)}</b></span>` +
      `<small id="duo_rcv_sub">${rcvOn ? 'کالا تحویل گرفته شد — پس از ثبت، فروشنده کالا را بدهکار نمی‌شود' : 'در صورت تحویل کالا توسط مشتری در این معامله روشن کنید تا بدهکار کالا نباشد'}</small></span>` +
      `<span class="duo-badge" id="duo_rcv_bdg">${rcvOn ? 'دریافت شد' : 'خاموش'}</span>` +
    `</button>` +
    `<div class="duo-prev" id="duo_prev"></div>`;
}

function dLabelUnitQty(u, dec, p2Short) {
  return dec === 3 ? `وزن (${p2Short} — گرم)` : dec === 2 ? `مبلغ ارز (${p2Short})` : `تعداد (${p2Short})`;
}

function renderTwoSidedCard() {
  const card = byId('duo_card');
  if (!card) return;
  card.className = 'card duo-card' + (FORM_STATE.duo ? ' on' : '');
  card.innerHTML = buildTwoSidedCardHtml();
  if (FORM_STATE.duo) {
    renderPersonSelector('pid2');
    if (FORM_STATE.duoCalcType === 'flex') {
      syncDuoFlexUi(true);
    } else {
      const pfMode = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
      if (byId('duo_pf_pct') && FORM_STATE.pfVal) byId('duo_pf_pct').value = FORM_STATE.pfVal;
      if (byId('duo_pf_amt') && FORM_STATE.pfAmtR) setMoneyInputRial(byId('duo_pf_amt'), FORM_STATE.pfAmtR);
      if (byId('duo_tot2') && FORM_STATE.duoTotR) setMoneyInputRial(byId('duo_tot2'), FORM_STATE.duoTotR);
      syncTwoSidedFields(pfMode);
    }
  }
}

function setTwoSidedCalcType(ct) {
  if (!FORM_STATE.duo) return;
  const next = ct === 'flex' ? 'flex' : 'profit';
  if (FORM_STATE.duoCalcType === next) return;
  FORM_STATE.duoCalcType = next;
  if (next === 'flex') {
    if (FORM_STATE.duo2Eq === undefined) FORM_STATE.duo2Eq = true;
    FORM_STATE.duo2RateKind = FORM_STATE.u === 'g' ? (FORM_STATE.duo2RateKind || 'mz') : 'rt';
    if (!FORM_STATE.duo2TotR && FORM_STATE.duo2Eq && byId('tot')) {
      FORM_STATE.duo2TotR = roundMoneyByCurrency(+byId('tot').dataset.r || 0);
    }
  }
  renderTwoSidedCard();
}

function toggleTwoSidedEqualValue(force) {
  if (!FORM_STATE.duo || FORM_STATE.duoCalcType !== 'flex') return;
  const next = force !== undefined ? !!force : !(FORM_STATE.duo2Eq !== false);
  FORM_STATE.duo2Eq = next;
  if (next) onDuoFlexInput('eq');
  else syncDuoFlexUi(false);
}

function snapDuoFlexCoinTotal() {
  if (!FORM_STATE.duo || FORM_STATE.duoCalcType !== 'flex' || !isCoinUnit(FORM_STATE.u)) return;
  const c = computeTwoSidedTrade();
  const q2Int = c.q2Human ? Math.max(1, Math.round(c.q2Human)) : 0;
  const rt2 = c.rt2 || (byId('duo2_rt') ? roundMoneyByCurrency(+byId('duo2_rt').dataset.r || 0) : 0);
  if (!q2Int || !rt2) return;
  FORM_STATE.duo2Eq = false;
  FORM_STATE.duo2Q = String(q2Int);
  FORM_STATE.duo2TotR = roundMoneyByCurrency(q2Int * rt2);
  if (byId('duo2_q')) {
    byId('duo2_q').value = FORM_STATE.duo2Q;
    formatNumericInput(byId('duo2_q'));
  }
  if (byId('duo2_tot')) setMoneyInputRial(byId('duo2_tot'), FORM_STATE.duo2TotR);
  FORM_STATE.duo2CurDim = 'q';
  FORM_STATE.duo2PrevDim = 'rate';
  syncDuoFlexUi(false);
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
  if (bdg) bdg.textContent = rcvOn ? 'دریافت شد' : 'خاموش';
  updateTwoSidedPreview();
}

function toggleTwoSidedTrade(on) {
  if (!(FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell')) return;
  FORM_STATE.duo = !!on;
  if (!FORM_STATE.duo && FORM_STATE.mode !== 'buy') FORM_STATE.duoRcv = false;
  renderTwoSidedCard();
  renderBuyDeliveryCard();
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

function syncDuoFlexUi(hydrateInputs) {
  const u = FORM_STATE.u;
  const eqOn = FORM_STATE.duo2Eq !== false;
  const mainTot = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;

  if (hydrateInputs) {
    if (u === 'g') {
      if (byId('duo2_mz') && FORM_STATE.duo2MzR) setMoneyInputRial(byId('duo2_mz'), FORM_STATE.duo2MzR);
      if (byId('duo2_pg') && FORM_STATE.duo2PgR) setMoneyInputRial(byId('duo2_pg'), FORM_STATE.duo2PgR);
    } else if (byId('duo2_rt') && FORM_STATE.duo2RtR) {
      setMoneyInputRial(byId('duo2_rt'), FORM_STATE.duo2RtR);
    }
    if (byId('duo2_q') && FORM_STATE.duo2Q) {
      byId('duo2_q').value = FORM_STATE.duo2Q;
      formatNumericInput(byId('duo2_q'));
    }
    if (eqOn) {
      FORM_STATE.duo2TotR = mainTot;
      if (byId('duo2_tot')) setMoneyInputRial(byId('duo2_tot'), mainTot);
    } else if (byId('duo2_tot') && FORM_STATE.duo2TotR) {
      setMoneyInputRial(byId('duo2_tot'), FORM_STATE.duo2TotR);
    }
  }

  const eqBtn = byId('duo2_eq_btn');
  if (eqBtn) eqBtn.className = 'duo-rcv-tog duo-eq-btn' + (eqOn ? ' on' : '');
  const eqAmt = byId('duo2_eq_amt');
  if (eqAmt) eqAmt.textContent = mainTot > 0 ? formatUnitAmount(mainTot, 'irr') : 'معامله اول';
  const eqBdg = byId('duo2_eq_bdg');
  if (eqBdg) eqBdg.textContent = eqOn ? 'هم‌ارزش' : 'مبلغ دلخواه';
  updateTwoSidedPreview();
}

function onDuoFlexInput(src) {
  if (!FORM_STATE.duo || FORM_STATE.duoCalcType !== 'flex') return;
  const u = FORM_STATE.u, dec = getUnitMeta(u)[3], div = getMizanDivisor();
  const mainTot = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;

  if (src === 'tot') FORM_STATE.duo2Eq = false;
  else if (src === 'eq') FORM_STATE.duo2Eq = true;

  const mzEl = byId('duo2_mz'), pgEl = byId('duo2_pg'), rtEl = byId('duo2_rt'), qEl = byId('duo2_q'), totEl = byId('duo2_tot');
  let mz2 = mzEl ? roundMoneyByCurrency(+mzEl.dataset.r || 0) : (FORM_STATE.duo2MzR || 0);
  let pg2 = pgEl ? roundMoneyByCurrency(+pgEl.dataset.r || 0) : (FORM_STATE.duo2PgR || 0);
  let rt2 = rtEl ? roundMoneyByCurrency(+rtEl.dataset.r || 0) : (FORM_STATE.duo2RtR || 0);
  let q2 = qEl ? parseNumber(qEl.value) : parseNumber(FORM_STATE.duo2Q || '');
  let tot2 = totEl ? roundMoneyByCurrency(+totEl.dataset.r || 0) : (FORM_STATE.duo2TotR || 0);

  if (src === 'mz') {
    FORM_STATE.duo2RateKind = 'mz';
    pg2 = mz2 > 0 ? roundMoneyByCurrency(mz2 / div) : 0;
    if (pgEl) setMoneyInputRial(pgEl, pg2);
  } else if (src === 'pg') {
    FORM_STATE.duo2RateKind = 'pg';
    mz2 = pg2 > 0 ? roundMoneyByCurrency(pg2 * div) : 0;
    if (mzEl) setMoneyInputRial(mzEl, mz2);
  } else if (src === 'rt') {
    FORM_STATE.duo2RateKind = 'rt';
  }

  let perUnit = 0;
  if (u === 'g') {
    if (FORM_STATE.duo2RateKind === 'pg' && pg2 > 0) perUnit = pg2;
    else if (mz2 > 0) perUnit = mz2 / div;
    else if (pg2 > 0) perUnit = pg2;
  } else {
    perUnit = rt2;
  }

  const dim = (src === 'mz' || src === 'pg' || src === 'rt') ? 'rate' : (src === 'q' ? 'q' : (src === 'tot' ? 'tot' : null));
  if (dim && dim !== FORM_STATE.duo2CurDim) {
    FORM_STATE.duo2PrevDim = FORM_STATE.duo2CurDim || 'rate';
    FORM_STATE.duo2CurDim = dim;
  }

  const setComputedQ = rawQ => {
    if (!(rawQ > 0) || !Number.isFinite(rawQ)) return;
    if (isCoinUnit(u)) q2 = Math.max(1, Math.round(rawQ));
    else q2 = Math.round(rawQ * 10 ** dec) / 10 ** dec;
    if (qEl) {
      qEl.value = q2 ? String(q2) : '';
      if (q2) formatNumericInput(qEl);
    }
    FORM_STATE.duo2Q = qEl ? qEl.value : String(q2 || '');
  };

  const setComputedRate = rawPerUnit => {
    if (!(rawPerUnit > 0) || !Number.isFinite(rawPerUnit)) return;
    FORM_STATE.duo2RateKind = 'implied';
    if (u === 'g') {
      pg2 = roundMoneyByCurrency(rawPerUnit);
      mz2 = roundMoneyByCurrency(rawPerUnit * div);
      if (pgEl) setMoneyInputRial(pgEl, pg2);
      if (mzEl) setMoneyInputRial(mzEl, mz2);
    } else {
      rt2 = roundMoneyByCurrency(rawPerUnit);
      if (rtEl) setMoneyInputRial(rtEl, rt2);
    }
  };

  const setComputedTot = rawTot => {
    if (!(rawTot > 0) || !Number.isFinite(rawTot)) return;
    tot2 = roundMoneyByCurrency(rawTot);
    if (totEl) setMoneyInputRial(totEl, tot2);
  };

  const eqOn = FORM_STATE.duo2Eq !== false;
  if (eqOn) {
    tot2 = mainTot;
    if (totEl) setMoneyInputRial(totEl, tot2);
    if (src === 'q') {
      if (tot2 > 0 && q2 > 0) setComputedRate(tot2 / q2);
    } else if (tot2 > 0 && perUnit > 0) {
      setComputedQ(tot2 / perUnit);
    } else if (tot2 > 0 && q2 > 0 && src === 'eq') {
      setComputedRate(tot2 / q2);
    }
  } else {
    const prev = FORM_STATE.duo2PrevDim;
    if (dim === 'rate' || src === 'main') {
      if (perUnit > 0) {
        if ((prev === 'q' && q2 > 0) || (!tot2 && q2 > 0)) setComputedTot(q2 * perUnit);
        else if (tot2 > 0) setComputedQ(tot2 / perUnit);
      }
    } else if (dim === 'q') {
      if (q2 > 0) {
        if ((prev === 'tot' && tot2 > 0) || (!perUnit && tot2 > 0)) setComputedRate(tot2 / q2);
        else if (perUnit > 0) setComputedTot(q2 * perUnit);
      } else {
        FORM_STATE.duo2Q = '';
      }
    } else if (dim === 'tot') {
      if (tot2 > 0) {
        if (perUnit > 0 && (FORM_STATE.duo2RateKind !== 'implied' || !q2)) setComputedQ(tot2 / perUnit);
        else if (q2 > 0) setComputedRate(tot2 / q2);
      }
    }
  }

  FORM_STATE.duo2MzR = mz2;
  FORM_STATE.duo2PgR = pg2;
  FORM_STATE.duo2RtR = rt2;
  FORM_STATE.duo2Q = qEl ? qEl.value : String(q2 || '');
  FORM_STATE.duo2TotR = tot2;
  syncDuoFlexUi(false);
}

function refreshTwoSidedCalculations(srcField) {
  if (!FORM_STATE.duo || !(FORM_STATE.mode === 'buy' || FORM_STATE.mode === 'sell')) return;
  if (FORM_STATE.duoCalcType === 'flex') {
    onDuoFlexInput(srcField === 'eq' ? 'eq' : 'main');
    return;
  }
  const key = ['pct', 'amt', 'tot'].includes(FORM_STATE.pfMode) ? FORM_STATE.pfMode : 'pct';
  syncTwoSidedFields(key);
}

function syncTwoSidedFields(skipSrc) {
  if (FORM_STATE.duoCalcType === 'flex') {
    syncDuoFlexUi(false);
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
  const dec = getUnitMeta(u)[3], div = getMizanDivisor();
  const humanQ = qv ? (qv / 10 ** dec) : 0;
  const mainTot = byId('tot') ? roundMoneyByCurrency(+byId('tot').dataset.r || 0) : 0;
  const mainMz = (u === 'g' && byId('mz')) ? roundMoneyByCurrency(+byId('mz').dataset.r || 0) : 0;
  const mainFpg = (u === 'g' && byId('fpg')) ? roundMoneyByCurrency(+byId('fpg').dataset.r || 0) : 0;
  const mainRate = humanQ && mainTot > 0 ? Math.round(mainTot / humanQ) : 0;

  if (FORM_STATE.duoCalcType === 'flex') {
    const eqOn = FORM_STATE.duo2Eq !== false;
    const mz2 = u === 'g' ? (byId('duo2_mz') ? roundMoneyByCurrency(+byId('duo2_mz').dataset.r || 0) : roundMoneyByCurrency(FORM_STATE.duo2MzR || 0)) : 0;
    const pg2 = u === 'g' ? (byId('duo2_pg') ? roundMoneyByCurrency(+byId('duo2_pg').dataset.r || 0) : roundMoneyByCurrency(FORM_STATE.duo2PgR || 0)) : 0;
    const rt2 = u !== 'g' ? (byId('duo2_rt') ? roundMoneyByCurrency(+byId('duo2_rt').dataset.r || 0) : roundMoneyByCurrency(FORM_STATE.duo2RtR || 0)) : 0;
    const q2RawStr = byId('duo2_q') ? byId('duo2_q').value : (FORM_STATE.duo2Q || '');
    const q2Raw = parseNumber(q2RawStr);
    const badCoinInt = isCoinUnit(u) && q2Raw > 0 && Math.abs(q2Raw - Math.round(q2Raw)) > 1e-9;
    const q2Human = isCoinUnit(u) ? Math.round(q2Raw) : q2Raw;
    const q2V = q2Human > 0 ? Math.round(q2Human * 10 ** dec) : 0;
    const q2Wt = isCoinUnit(u) && q2Human > 0 ? Math.round(q2Human * (LEDGER_STATE.cw[u] || 0) * 10000) / 10000 : null;
    const tot2R = eqOn ? mainTot : (byId('duo2_tot') ? roundMoneyByCurrency(+byId('duo2_tot').dataset.r || 0) : roundMoneyByCurrency(FORM_STATE.duo2TotR || 0));

    let perUnit2 = 0;
    if (u === 'g') {
      if (FORM_STATE.duo2RateKind === 'pg' && pg2 > 0) perUnit2 = pg2;
      else if (mz2 > 0) perUnit2 = mz2 / div;
      else if (pg2 > 0) perUnit2 = pg2;
    } else {
      perUnit2 = rt2;
    }
    const exactQ2 = (tot2R > 0 && perUnit2 > 0) ? (tot2R / perUnit2) : 0;
    const rate2 = (q2Human > 0 && tot2R > 0) ? Math.round(tot2R / q2Human) : (perUnit2 > 0 ? Math.round(perUnit2) : 0);

    const buyTot = m === 'buy' ? mainTot : tot2R;
    const sellTot = m === 'buy' ? tot2R : mainTot;
    const buyQv = m === 'buy' ? qv : q2V;
    const sellQv = m === 'buy' ? q2V : qv;
    const buyQ = m === 'buy' ? (q.q || 0) : q2Human;
    const sellQ = m === 'buy' ? q2Human : (q.q || 0);
    const buyWt = m === 'buy' ? q.wt : q2Wt;
    const sellWt = m === 'buy' ? q2Wt : q.wt;
    const buyRate = m === 'buy' ? (mainFpg || mainRate) : rate2;
    const sellRate = m === 'buy' ? rate2 : (mainFpg || mainRate);
    const buyMz = u === 'g' ? (m === 'buy' ? mainMz : mz2) : 0;
    const sellMz = u === 'g' ? (m === 'buy' ? mz2 : mainMz) : 0;
    const profit = sellTot - buyTot;
    const qDiff = buyQv - sellQv;
    const effPct = buyTot > 0 ? Math.round((profit / buyTot) * 10000) / 100 : 0;
    const qDiffPct = sellQv > 0 ? Math.round((qDiff / sellQv) * 10000) / 100 : 0;
    const wtDiff = (buyWt != null && sellWt != null) ? Math.round((buyWt - sellWt) * 10000) / 10000 : null;
    const ratePct = buyRate > 0 ? Math.round(((sellRate - buyRate) / buyRate) * 10000) / 100 : 0;

    return {
      active: true,
      calcType: 'flex',
      m, u, q, qv,
      mainTot, tot2R,
      eqOn,
      rateKind: FORM_STATE.duo2RateKind || (u === 'g' ? 'mz' : 'rt'),
      mz2, pg2, rt2,
      q2Human, q2V, q2Wt, exactQ2, badCoinInt,
      buyTot, sellTot,
      buyQv, sellQv, buyQ, sellQ, buyWt, sellWt,
      buyRate, sellRate, buyMz, sellMz,
      profit, qDiff, effPct, qDiffPct, wtDiff, ratePct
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
  const buyMz = (u === 'g' && humanQ && buyTot > 0) ? (m === 'buy' && mainMz ? mainMz : roundMoneyByCurrency(buyTot * div / humanQ)) : 0;
  const sellMz = (u === 'g' && humanQ && sellTot > 0) ? (m === 'sell' && mainMz ? mainMz : roundMoneyByCurrency(sellTot * div / humanQ)) : 0;
  return {
    active: true,
    calcType: 'profit',
    m, u, q, qv,
    mainTot, pfMode, pct, pfAmtR, tot2R, hasDriverInput,
    buyTot, sellTot,
    buyQv: qv, sellQv: qv, buyQ: q.q, sellQ: q.q, buyWt: q.wt, sellWt: q.wt,
    profit, qDiff: 0, effPct, buyRate, sellRate, buyMz, sellMz
  };
}

function updateTwoSidedPreview() {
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
    box.innerHTML = '<small>مقدار و مبلغ یا مظنه معامله اول را وارد کنید تا حساب خرید، فروش و تراز دوطرفه محاسبه شود.</small>';
    return;
  }

  const fmtPct = p => Math.abs(p).toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + '٪';

  if (c.calcType === 'flex') {
    if (!c.tot2R || !c.q2V) {
      box.innerHTML = '<small>مظنه، قیمت هر گرم/سکه یا مقدار شخص دوم را وارد کنید تا مقدار و تراز معامله دوطرفه محاسبه شود.</small>';
      return;
    }
    if (c.badCoinInt) {
      box.innerHTML = '<b class="c" style="font-size:13px">تعداد سکه در معامله شخص دوم باید عدد صحیح باشد.</b>';
      return;
    }
    const buyQTxt = formatUnitAmount(c.buyQv, c.u);
    const sellQTxt = formatUnitAmount(c.sellQv, c.u);
    const rateTxt = (mz, rt) => c.u === 'g'
      ? ((rt ? `هر گرم ${formatUnitAmount(rt, 'irr')}` : '') + (mz ? (rt ? ' · ' : '') + `مظنه ${formatUnitAmount(mz, 'irr')}` : ''))
      : (rt ? `نرخ ${formatUnitAmount(rt, 'irr')}` : '');
    const buyRateSub = rateTxt(c.buyMz, c.buyRate);
    const sellRateSub = rateTxt(c.sellMz, c.sellRate);
    const qDiffAbs = formatUnitAmount(Math.abs(c.qDiff), c.u);
    const wtDiffHtml = (c.wtDiff != null && c.wtDiff !== 0)
      ? ` · وزن ${c.wtDiff > 0 ? '+' : '-'}${Math.abs(c.wtDiff).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() })} گرم`
      : '';
    const qDiffRow = c.qDiff > 0
      ? `<b class="d">+${qDiffAbs} (+${fmtPct(c.qDiffPct)} · ${c.u === 'g' ? 'سود وزن' : 'سود کالایی'}${wtDiffHtml})</b>`
      : c.qDiff < 0
        ? `<b class="c">-${qDiffAbs} (-${fmtPct(c.qDiffPct)} · ${c.u === 'g' ? 'کسری وزن' : 'کسری کالایی'}${wtDiffHtml})</b>`
        : `<b class="num">۰ (۰٪ · هم‌مقدار)</b>`;
    const pfRow = c.profit > 0
      ? `<b class="d">+${formatUnitAmount(c.profit, 'irr')} (+${fmtPct(c.effPct)} · سود پولی)</b>`
      : c.profit < 0
        ? `<b class="c">-${formatUnitAmount(Math.abs(c.profit), 'irr')} (-${fmtPct(c.effPct)} · کسری وجه)</b>`
        : `<b style="color:var(--ac)">۰ (هم‌ارزش)</b>`;

    let totalProfitRow = '';
    if (c.profit === 0 && c.qDiff !== 0) {
      const sign = c.qDiff > 0 ? '+' : '-';
      const cls = c.qDiff > 0 ? 'd' : 'c';
      const lbl = c.u === 'g'
        ? (c.qDiff > 0 ? 'سود وزنی' : 'زیان وزنی')
        : (c.qDiff > 0 ? 'سود کالایی' : 'زیان کالایی');
      totalProfitRow = `<b class="${cls}">${sign}${qDiffAbs} (${sign}${fmtPct(c.qDiffPct)} · ${lbl})</b>`;
    } else if (c.qDiff === 0 && c.profit !== 0) {
      const sign = c.profit > 0 ? '+' : '-';
      const cls = c.profit > 0 ? 'd' : 'c';
      totalProfitRow = `<b class="${cls}">${sign}${formatUnitAmount(Math.abs(c.profit), 'irr')} (${sign}${fmtPct(c.effPct)})</b>`;
    } else if (c.qDiff === 0 && c.profit === 0) {
      totalProfitRow = `<b style="color:var(--ac)">۰٪ <small>(سر به سر)</small></b>`;
    } else {
      const rSign = c.ratePct > 0 ? '+' : c.ratePct < 0 ? '-' : '';
      const rCls = c.ratePct > 0 ? 'd' : c.ratePct < 0 ? 'c' : '';
      const wSign = c.qDiff > 0 ? '+' : '-';
      totalProfitRow = `<b class="${rCls}">${rSign}${fmtPct(c.ratePct)}</b> <small>(اختلاف نرخ${c.qDiff ? ` · ${c.u === 'g' ? 'سود/تراز وزن' : 'درصد کالا'}: ${wSign}${fmtPct(c.qDiffPct)}` : ''})</small>`;
    }

    let coinHelperHtml = '';
    if (isCoinUnit(c.u) && c.exactQ2 > 0 && Math.abs(c.exactQ2 - Math.round(c.exactQ2)) > 0.001) {
      const intQ2 = Math.max(1, Math.round(c.exactQ2));
      const snapTot = roundMoneyByCurrency(intQ2 * (c.rt2 || c.sellRate || c.buyRate));
      coinHelperHtml = `<div style="margin-top:6px;padding:7px 9px;border-radius:9px;background:color-mix(in srgb,var(--w) 12%,var(--card));font-size:12.5px">` +
        `<div>معادل دقیق: <b class="num">${c.exactQ2.toLocaleString('fa-IR', { maximumFractionDigits: 3 })}</b> سکه — نزدیک‌ترین تعداد صحیح: <b class="num">${intQ2.toLocaleString('fa-IR')}</b> سکه</div>` +
        (snapTot > 0 ? `<button type="button" class="sm pri" style="margin-top:5px" onclick="snapDuoFlexCoinTotal()">تنظیم ارزش کل بر اساس ${intQ2.toLocaleString('fa-IR')} عدد (${formatUnitAmount(snapTot, 'irr')})</button>` : '') +
        `</div>`;
    }

    const rcvRow = FORM_STATE.duoRcv
      ? `<div class="duo-prev-row"><span>تحویل ${buyQTxt} از <b>${escapeHtml(sellerName)}</b>:</span><span class="num"><b class="d">تأیید شد — مانده کالا ۰</b></span></div>`
      : '';
    box.innerHTML =
      `<div class="lbl" style="margin-bottom:4px">پیش‌نمایش ثبت معامله دوطرفه (مقدار/نرخ متغیر)</div>` +
      `<div class="duo-prev-row"><span>خرید از <b>${escapeHtml(sellerName)}</b>:</span><span class="num"><b class="c">${buyQTxt}</b> (${formatUnitAmount(c.buyTot, 'irr')})${buyRateSub ? ` <small>(${buyRateSub})</small>` : ''}</span></div>` +
      rcvRow +
      `<div class="duo-prev-row"><span>فروش به <b>${escapeHtml(buyerName)}</b>:</span><span class="num"><b class="d">${sellQTxt}</b> (${formatUnitAmount(c.sellTot, 'irr')})${sellRateSub ? ` <small>(${sellRateSub})</small>` : ''}</span></div>` +
      `<div class="duo-prev-row"><span>${c.u === 'g' ? 'تراز وزن (سود/کسری):' : 'تراز کالایی مغازه:'}</span><span class="num">${qDiffRow}</span></div>` +
      `<div class="duo-prev-row"><span>تراز پولی (اختلاف وجه):</span><span class="num">${pfRow}</span></div>` +
      `<div class="duo-prev-row"><span>میزان و درصد سود:</span><span class="num">${totalProfitRow}</span></div>` +
      coinHelperHtml;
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
  const rateLbl = c.u === 'g'
    ? (mz => mz ? ` <small>(مظنه ${formatUnitAmount(mz, 'irr')})</small>` : '')
    : (rt => rt ? ` <small>(نرخ ${formatUnitAmount(rt, 'irr')})</small>` : '');
  const rcvRow = FORM_STATE.duoRcv
    ? `<div class="duo-prev-row"><span>تحویل کالا از <b>${escapeHtml(sellerName)}</b>:</span><span class="num"><b class="d">تأیید شد — مانده کالا ۰ (بدهکار کالا نیست)</b></span></div>`
    : '';
  box.innerHTML =
    `<div class="lbl" style="margin-bottom:4px">پیش‌نمایش ثبت معامله دوطرفه</div>` +
    `<div class="duo-prev-row"><span>خرید از <b>${escapeHtml(sellerName)}</b>:</span><span class="num"><b class="c">${formatUnitAmount(c.buyTot, 'irr')}</b>${c.u === 'g' ? rateLbl(c.buyMz) : rateLbl(c.buyRate)}</span></div>` +
    rcvRow +
    `<div class="duo-prev-row"><span>فروش به <b>${escapeHtml(buyerName)}</b>:</span><span class="num"><b class="d">${formatUnitAmount(c.sellTot, 'irr')}</b>${c.u === 'g' ? rateLbl(c.sellMz) : rateLbl(c.sellRate)}</span></div>` +
    `<div class="duo-prev-row"><span>سود شما (مبلغ و درصد):</span><span class="num"><b style="color:var(--ac)">${formatUnitAmount(c.profit, 'irr')}</b> <b class="num" style="color:var(--ac)">(${fmtPct(c.effPct)})</b></span></div>`;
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
  if (FORM_STATE.step === 2 || FORM_STATE.edit) captureFormDraft();
  if (name) {
    const ex = LEDGER_STATE.people.find(p => normalizeSearchText(p.name) === normalizeSearchText(name));
    if (ex) {
      if (ex.arch) {
        delete FORM_STATE._draft;
        return unarchiveAndSelectPerson(ex.id, fieldKey);
      }
      if (ex.ob && ex.ob.st === 'pending') {
        const snap = deepClone(FORM_STATE);
        snap[fieldKey] = ex.id;
        if (snap.pid && snap.step === 1) snap.step = 2;
        return openOpeningBalanceView(ex.id, 'form', snap, fieldKey);
      }
      delete FORM_STATE._draft;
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
    ? `<div class="row">${renderTextFieldHtml('fck', 'شماره چک', '', '')}${renderDateFieldHtml('fcd', 'سررسید چک (شمسی)', '')}</div><div class="lbl" style="margin-top:6px">زمان نشستن در حساب</div><div class="cards two"><button type="button" class="chip${FORM_STATE.cm === 'clear' ? '' : ' on'}" onclick="FORM_STATE.cm='now';renderPaymentMethodFields()">هنگام ثبت</button><button type="button" class="chip${FORM_STATE.cm === 'clear' ? ' on' : ''}" onclick="FORM_STATE.cm='clear';renderPaymentMethodFields()">پس از وصول</button></div>`
    : '');
  if (activePm === 'چک') {
    if (byId('fck')) byId('fck').value = prevCheckNum;
    if (byId('fcd')) { byId('fcd').value = prevCheckDate; updateDateInputPreview('fcd'); }
  }
}

function initConvertSourceBalance() {
  const bv = byId('cv_bals'), un = byId('cv_untouched'), rf = byId('cv_refs'), h = byId('cvh');
  const dir = getConvertDirection();
  const u = dir === 'g2irr' ? 'g' : 'irr';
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
  const fmtSigned = (v, uk) => !v ? '۰ (تسویه)' : `${formatUnitAmount(v, uk)} (${formatBalanceDirection(v)})`;
  if (bv) {
    bv.innerHTML = `<div class="cv-bals-grid">
      <button type="button" class="cv-bal-pill${dir === 'irr2g' ? ' act' : ''}" onclick="setConvertDirection('irr2g')">
        <small>مانده پولی (${getCurrencyName()})</small>
        <b class="num ${bIrr > 0 ? 'd' : bIrr < 0 ? 'c' : ''}">${fmtSigned(bIrr, 'irr')}</b>
      </button>
      <button type="button" class="cv-bal-pill${dir === 'g2irr' ? ' act' : ''}" onclick="setConvertDirection('g2irr')">
        <small>مانده طلای ۷۵۰ (آبشده)</small>
        <b class="num ${bGold > 0 ? 'd' : bGold < 0 ? 'c' : ''}">${fmtSigned(bGold, 'g')}</b>
      </button>
    </div>`;
  }

  if (un) {
    const others = LEDGER_STATE.units
      .filter(a => a[0] !== 'irr' && a[0] !== 'g')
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

function renderCvRateFieldHtml(fieldId, label, unitKey) {
  const saved = LEDGER_STATE.rt && LEDGER_STATE.rt[unitKey];
  const btn = saved
    ? `<button type="button" class="sm" style="margin:2px 0 4px" onclick="applySavedRateToField('${fieldId}','${unitKey}')">نرخ روز ثبت‌شده: ${formatUnitAmount(saved, 'irr')}</button>`
    : '';
  return `<div>${renderMoneyFieldHtml(fieldId, label)}${btn}</div>`;
}

function renderTransactionFields() {
  if (byId('fp_party')) FORM_STATE.party = byId('fp_party').value;
  const u = FORM_STATE.u, g = getUnitGroup(u), pm = isPricedTransactionMode(), isCv = FORM_STATE.mode === 'cv', d = getUnitMeta(u)[3], ga = isGoldAmountMode();
  const duo = (a, b) => `<div class="duo">${a}${b}</div>`;
  const hideCash = pm && !isCv;

  if (isCv) {
    const dir = getConvertDirection();
    const remHelper = `<div class="row" style="margin:6px 0"><button type="button" class="sm pri" onclick="fillConvertFullBalance()">تبدیل کل مانده (صفر شدن)</button><div style="display:flex;align-items:center;gap:6px;flex:1 1 170px;min-width:0;max-width:100%"><label for="cv_rem" style="font-size:13px;white-space:nowrap">یا مانده نهایی دلخواه:</label><input class="n" id="cv_rem" placeholder="مثلاً ۰ یا ۰/۵" inputmode="decimal" oninput="applyConvertDesiredRemaining()" style="min-height:36px;padding:6px 8px;flex:1;min-width:0"></div></div>`;
    let f = `<div id="cv_bals"></div><div id="cv_untouched"></div>` +
      `<div class="lbl">جهت تبدیل</div>` +
      `<div class="cards two" style="margin-bottom:8px">` +
      `<button type="button" class="opt cv-dir-btn${dir === 'irr2g' ? ' on' : ''}" onclick="setConvertDirection('irr2g')"><span>پول ← طلای ۷۵۰</span><small>تبدیل بدهی/طلب پولی به وزن طلای ۷۵۰</small></button>` +
      `<button type="button" class="opt cv-dir-btn${dir === 'g2irr' ? ' on' : ''}" onclick="setConvertDirection('g2irr')"><span>طلای ۷۵۰ ← پول</span><small>تبدیل بدهی/طلب طلایی به مبلغ پولی</small></button>` +
      `</div>` +
      `<div class="eq" id="cvh" style="margin-bottom:6px"></div>` +
      `<div id="cv_refs"></div>`;

    if (dir === 'irr2g') {
      f += renderMoneyFieldHtml('fq', 'مبلغ پولی تبدیل‌شونده (' + getCurrencyName() + ')') + remHelper +
        duo(renderCvRateFieldHtml('mz', 'مظنه توافقی طلا (قیمت مثقال)', 'g'), renderTextFieldHtml('fw', 'وزن طلای ۷۵۰ معادل (گرم) — محاسبه خودکار', 'readonly tabindex="-1"')) +
        '<div class="eq" id="pg"></div>';
    } else {
      f += duo(renderTextFieldHtml('fw', 'وزن طلای ۷۵۰ تبدیل‌شونده (گرم)', 'inputmode="decimal" oninput="formatNumericInput(this);FORM_STATE.cvRef=null;refreshConvertRefChipsUi();recalculateFormTotals(\'fw\')"'), renderCvRateFieldHtml('mz', 'مظنه توافقی طلا (قیمت مثقال)', 'g')) +
        remHelper + '<div class="eq" id="pg"></div>' + renderMoneyFieldHtml('tot', 'مبلغ پولی معادل (' + getCurrencyName() + ') — محاسبه خودکار', 'readonly tabindex="-1"');
    }
    f += '<div class="cv-prev" id="cv_prev"></div>';
    byId('fl').innerHTML = f;
    initConvertSourceBalance();
    return;
  }

  if (byId('tp')) {
    byId('tp').innerHTML = UNIT_GROUPS.filter(x => !(hideCash && x[0] === 'cash'))
      .map(([x, n]) => `<button type="button" class="opt${x === g ? ' on' : ''}" onclick="selectFormUnit('${x === g ? u : GROUP_DEFAULT_UNITS[x]}')">${n}</button>`)
      .join('');
  }

  if (byId('sb')) {
    byId('sb').innerHTML = ['g', 'cb', 'cn', 'm'].includes(g)
      ? LEDGER_STATE.units.filter(a => getUnitGroup(a[0]) === g).map(a => `<button type="button" class="chip${a[0] === u ? ' on' : ''}" onclick="selectFormUnit('${a[0]}')">${escapeHtml(a[1])}</button>`).join('')
      : '';
  }

  let f = '';
  if (!pm && isCoinUnit(u)) {
    const gcOn = !!FORM_STATE.goldCoin;
    f += `<div class="cards two" style="margin-bottom:8px"><button type="button" class="chip${gcOn ? '' : ' on'}" onclick="toggleGoldBackedCoin(false)">ثبت تعدادی سکه</button><button type="button" class="chip${gcOn ? ' on' : ''}" onclick="toggleGoldBackedCoin(true)">طلایی کردن سکه (معادل ۷۵۰)</button></div>`;
    if (gcOn) {
      byId('sb').innerHTML = '';
      const codes = getCoinGroupCodes(g);
      f += `<div class="gc-box"><div class="lbl">تعداد سکه‌های ${g === 'cn' ? 'غیربانکی' : 'بانکی'} (تمام، نیم یا ربع)</div>` +
        codes.map(c => `<div class="gc-row"><b>${escapeHtml(getUnitMeta(c)[1])}</b><div><label for="gcq_${c}" style="font-size:12px">تعداد</label><input class="n" id="gcq_${c}" placeholder="۰" inputmode="numeric" oninput="updateGoldCoinSummary()"></div><div><label for="gcw_${c}" style="font-size:12px">وزن هر عدد (گرم)</label><input class="n" id="gcw_${c}" value="${LEDGER_STATE.cw[c] || 0}" inputmode="decimal" oninput="updateGoldCoinSummary()"></div></div>`).join('') +
        `<div style="margin-top:8px"><div class="lbl">عیار سکه (هزارم)</div><div class="row" style="margin:0"><input class="n" id="gc_k" value="900" inputmode="decimal" oninput="updateGoldCoinSummary()"><button type="button" class="sm" onclick="byId('gc_k').value='900';updateGoldCoinSummary()">۹۰۰</button><button type="button" class="sm" onclick="byId('gc_k').value='895';updateGoldCoinSummary()">۸۹۵</button><button type="button" class="sm" onclick="byId('gc_k').value='750';updateGoldCoinSummary()">۷۵۰</button></div></div>` +
        `<div id="gc_sum" style="margin-top:8px"></div></div>` +
        buildExternalPartyFieldHtml();
      byId('fl').innerHTML = f;
      renderPaymentMethodFields();
      updateGoldCoinSummary();
      return;
    }
  }

  if (u === 'g' && pm) {
    f = `<div class="cards two"><button type="button" class="chip${ga ? '' : ' on'}" onclick="setGoldEntryMode('w')">ورود بر اساس وزن</button><button type="button" class="chip${ga ? ' on' : ''}" onclick="setGoldEntryMode('a')">ورود بر اساس مبلغ</button></div>`;
    f += ga
      ? duo(renderMoneyFieldHtml('mz', 'مظنه (قیمت مثقال)'), renderMoneyFieldHtml('fpg', 'قیمت هر گرم (۷۵۰)')) + renderMoneyFieldHtml('tot', 'مبلغ معامله') + renderTextFieldHtml('fw', 'وزن معادل (گرم) — محاسبه خودکار', 'readonly tabindex="-1"') + '<div class="eq" id="eq" style="display:none"></div><div class="eq" id="pg"></div>'
      : renderTextFieldHtml('fw', 'وزن (گرم)', 'inputmode="decimal" oninput="formatNumericInput(this);recalculateFormTotals(\'fw\')"') + duo(renderMoneyFieldHtml('mz', 'مظنه (قیمت مثقال)'), renderMoneyFieldHtml('fpg', 'قیمت هر گرم (۷۵۰)')) + '<div class="eq" id="pg"></div>' + renderMoneyFieldHtml('tot', 'مبلغ کل — محاسبه خودکار', 'readonly tabindex="-1"');
  } else if (u === 'g' && isGoldWeightOnlyMode()) {
    f = renderTextFieldHtml('fw', 'وزن (گرم)', 'inputmode="decimal" oninput="formatNumericInput(this);recalculateFormTotals()"');
  } else if (u === 'g') {
    const labOpts = LEDGER_STATE.people.filter(p => !p.arch && p.role === 'lab').map(p => `<option value="${escapeHtml(p.biz || p.name)}"></option>`).join('');
    f = '<div class="duo">' +
      renderTextFieldHtml('fw', 'وزن ترازو (گرم) *', 'inputmode="decimal" oninput="formatNumericInput(this);updateMeltedEquiv750()"') +
      renderTextFieldHtml('fs', 'انگ *', 'inputmode="numeric" pattern="[0-9\\u06F0-\\u06F9\\u0660-\\u0669]*" placeholder="فقط عدد" oninput="sanitizeDigitsOnlyInput(this)"') +
      renderTextFieldHtml('fk', 'عیار *', 'value="750" inputmode="decimal" oninput="updateMeltedEquiv750()"') +
      renderTextFieldHtml('fl2', 'آزمایشگاه (اختیاری)', labOpts ? 'list="dl_labs"' : '', '') +
      '</div>' + (labOpts ? `<datalist id="dl_labs">${labOpts}</datalist>` : '') + '<div class="eq" id="eq"></div>' +
      buildExternalPartyFieldHtml();
  } else if (u === 'irr') {
    f = renderMoneyFieldHtml('fq', 'مبلغ') + '<div id="pmx"></div>' + renderTextFieldHtml('fb', 'بابت', '', '');
  } else {
    const q = renderTextFieldHtml('fq', isCoinUnit(u) ? 'تعداد' : d === 3 ? 'وزن (گرم)' : d === 2 ? 'مبلغ' : 'تعداد', 'inputmode="decimal" oninput="formatNumericInput(this);recalculateFormTotals()"');
    const cw = isCoinUnit(u) ? '<div class="eq" id="cw"></div>' : '';
    f = pm ? duo(q, renderMoneyFieldHtml('rt', 'نرخ هر ' + (isCoinUnit(u) ? 'عدد' : d === 3 ? 'گرم' : 'واحد'))) + cw + renderMoneyFieldHtml('tot', 'مبلغ کل — محاسبه خودکار', 'readonly tabindex="-1"') : q + cw + buildExternalPartyFieldHtml();
  }

  byId('fl').innerHTML = f;
  renderPaymentMethodFields();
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
      return openOpeningBalanceView(p1.id, 'form', deepClone(FORM_STATE), 'pid');
    }
    if ((m === 'tr' || isDuo) && FORM_STATE.pid2) {
      const p2 = LEDGER_STATE.people.find(x => x.id === FORM_STATE.pid2);
      if (p2 && p2.ob && p2.ob.st === 'pending') {
        await showAlert(`برای «${p2.name}» ابتدا باید مانده اول دوره (یا حساب صفر) ثبت و تأیید شود.`);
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

  if (m === 'cv') {
    const c = computeConvertPreviewData();
    if (!c.bSrc) return showAlert(`این شخص در واحد «${getUnitMeta(c.u)[1]}» مانده‌ای برای تبدیل ندارد.`);
    if (!c.mz) return showAlert('مظنه طلا را وارد کنید.');
    if (!c.srcQ || !c.dstQ) return showAlert('مقدار تبدیل و مظنه طلا را کامل وارد کنید.');
    if (c.srcQ > Math.abs(c.bSrc)) return showAlert('مقدار تبدیل بیشتر از مانده فعلی شخص است.');
    if (startOfDayTs(ts) > startOfDayTs(Date.now()) && !await showConfirm('تاریخ انتخابی در آینده است (' + formatJalaliFull(ts) + '). ادامه می‌دهید؟')) return;

    const srcSign = c.bSrc > 0 ? -1 : 1;
    const dstSign = -srcSign;
    const afterSrc = c.bSrc + srcSign * c.srcQ;
    const afterDst = c.bDst + dstSign * c.dstQ;
    const afterIrr = c.u === 'irr' ? afterSrc : afterDst;
    const afterGold = c.u === 'g' ? afterSrc : afterDst;
    const fmtBal = (val, unit) => !val ? '۰ (تسویه کامل)' : `${formatUnitAmount(val, unit)} (${formatBalanceDirection(val)})`;
    const confirmLines = [
      `تبدیل / تسویه حساب برای «${getPersonName(FORM_STATE.pid)}»:`,
      `• جهت: ${c.dir === 'irr2g' ? 'پول ← طلای ۷۵۰' : 'طلای ۷۵۰ ← پول'}`,
      `• مقدار مبادله: ${formatUnitAmount(c.srcQ, c.u)} ⇄ ${formatUnitAmount(c.dstQ, c.tu)}`,
      `• مظنه طلا: ${formatUnitAmount(c.mz, 'irr')} (هر گرم ${formatUnitAmount(c.perGramR, 'irr')})`,
      `• مانده جدید پول: ${fmtBal(afterIrr, 'irr')}`,
      `• مانده جدید طلای ۷۵۰: ${fmtBal(afterGold, 'g')}`
    ];
    if (FORM_STATE.cvRef && FORM_STATE.cvRef.doc) confirmLines.push(`• بابت معامله سند: ${FORM_STATE.cvRef.doc}`);
    confirmLines.push('سایر کالاها و مانده‌های این حساب بدون تغییر باقی می‌مانند.', 'آیا این تبدیل ثبت شود؟');
    if (!await showConfirm(confirmLines.join('\n'))) return;

    const grpId = LEDGER_STATE.n++, cvDoc = allocateDocNumber(ts), base = { t: ts, k: 'cv', doc: cvDoc, n: byId('nt').value.trim(), void: 0, mt: Date.now() }, legs = [];
    const addLeg = (p, uu, v, dd) => legs.push(Object.assign({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, p, u: uu, v, d: dd }, base));
    const refExtra = (FORM_STATE.cvRef && FORM_STATE.cvRef.doc)
      ? { refG: FORM_STATE.cvRef.g, refDoc: FORM_STATE.cvRef.doc }
      : {};

    if (c.dir === 'irr2g') {
      addLeg(FORM_STATE.pid, 'irr', srcSign * c.srcQ, Object.assign({
        it: 'g', q: c.dstQ, r: c.perGramR, m: c.mz, fromU: 'irr', tu: 'g', fq: c.srcQ
      }, refExtra));
      addLeg(FORM_STATE.pid, 'g', dstSign * c.dstQ, Object.assign({
        lg: 1, fromU: 'irr', fq: c.srcQ, eqIrr: c.srcQ, m: c.mz
      }, refExtra));
    } else {
      addLeg(FORM_STATE.pid, 'irr', dstSign * c.dstQ, Object.assign({
        it: 'g', q: c.srcQ, r: c.perGramR, m: c.mz, fromU: 'g', tu: 'irr', tq: c.dstQ, eqIrr: c.dstQ
      }, refExtra));
      addLeg(FORM_STATE.pid, 'g', srcSign * c.srcQ, Object.assign({
        lg: 1, fromU: 'g', fq: c.srcQ, eqIrr: c.dstQ, m: c.mz
      }, refExtra));
    }

    if (FORM_STATE.edit) {
      const rs = await showPrompt('دلیل ویرایش (در ردپا ثبت می‌شود):', '');
      if (rs === null) return;
      if (!rs.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
      const now = Date.now();
      LEDGER_STATE.tx.forEach(t => {
        if (FORM_STATE.edit.ids.indexOf(t.id) >= 0 && !t.void) {
          t.void = 1;
          t.vr = 'ویرایش شد: ' + rs.trim();
          t.mt = now;
        }
      });
      legs.forEach(x => { x.d = Object.assign({}, x.d, { edOf: FORM_STATE.edit.main }); });
    }
    legs.forEach(x => LEDGER_STATE.tx.push(x));
    appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}${TX_LABELS.cv} · ${getPersonName(FORM_STATE.pid)} · ${formatUnitAmount(c.srcQ, c.u)} ← ${formatUnitAmount(c.dstQ, c.tu)}`);
    saveLedger();
    if (typeof toast === 'function') toast(FORM_STATE.edit ? 'ویرایش تبدیل / تسویه ثبت شد.' : 'تبدیل / تسویه حساب ثبت شد.');
    navigateTo('person', FORM_STATE.pid, { commit: true });
    return;
  }

  const q = readFormQuantityData();
  if (isGoldBackedCoinMode()) {
    const gc = q.cg;
    if (gc.items.some(it => it.badInt)) return showAlert('تعداد سکه باید عدد صحیح باشد.');
    if (!gc.items.length || gc.w <= 0) return showAlert('تعداد و وزن حداقل یک نوع سکه را وارد کنید.');
    if (!gc.k || gc.k < 100 || gc.k > 1000) return showAlert('عیار را بین ۱۰۰ تا ۱۰۰۰ وارد کنید (پیش‌فرض سکه ۹۰۰ است).');
    if (!q.v) return showAlert('مقدار معادل ۷۵۰ معتبر نیست.');
    d.cg = { grp: gc.g, items: gc.items, w: gc.w, k: gc.k, eq: gc.eq };
  } else if (u === 'g' && !isGoldWeightOnlyMode()) {
    const st = toLatinDigits(byId('fs').value).replace(/\s+/g, '');
    if (!q.w || !q.kr || !st) return showAlert('وزن ترازو، انگ و عیار الزامی است.');
    if (!/^\d+$/.test(st)) return showAlert('انگ باید فقط شامل عدد باشد.');
    if (q.kr < 100 || q.kr > 1000) return showAlert('عیار را به‌صورت هزارم وارد کنید (مثلاً ۷۵۰ یا ۷۴۰)، عددی بین ۱۰۰ تا ۱۰۰۰.');
    d.g = { w: q.w, k: q.kr, st, lab: byId('fl2').value.trim(), eq: q.eq };
  }
  if (!q.v) return showAlert(isGoldAmountMode() ? 'مظنه و مبلغ معامله را وارد کنید تا وزن معادل محاسبه شود.' : 'مقدار را وارد کنید.');
  if (!isGoldBackedCoinMode() && isCoinUnit(u)) {
    const x = parseNumber(byId('fq').value);
    if (Math.abs(x - Math.round(x)) > 1e-9) return showAlert('تعداد سکه باید عدد صحیح باشد.');
  }
  if (startOfDayTs(ts) > startOfDayTs(Date.now()) && !await showConfirm('تاریخ انتخابی در آینده است (' + formatJalaliFull(ts) + '). ادامه می‌دهید؟')) return;
  if (q.wt != null) d.wt = q.wt;

  const effU = isGoldBackedCoinMode() ? 'g' : u;
  const noteVal = byId('nt').value.trim();
  const mainPgR = (u === 'g' && FORM_STATE._goldRateSrc === 'fpg' && byId('fpg')) ? (+byId('fpg').dataset.r || 0) : 0;

  if (isDuo) {
    const tot = Math.round(+byId('tot').dataset.r || 0);
    if (!tot) return showAlert('مبلغ کل را وارد کنید.');
    let mainMz = 0;
    if (u === 'g') {
      mainMz = Math.round(+byId('mz').dataset.r || 0);
      if (!mainMz && !mainPgR) return showAlert('مظنه یا قیمت هر گرم را وارد کنید.');
    }
    const dc = computeTwoSidedTrade();
    if (dc.calcType === 'flex') {
      if (dc.badCoinInt) return showAlert('تعداد سکه در معامله شخص دوم باید عدد صحیح باشد.');
      if (!dc.tot2R || dc.buyTot <= 0 || dc.sellTot <= 0) return showAlert('ارزش کل معامله شخص دوم باید بزرگ‌تر از صفر باشد.');
      if (!dc.buyQv || !dc.sellQv) return showAlert('مقدار یا نرخ معامله شخص دوم را کامل وارد کنید تا وزن/تعداد محاسبه شود.');
    } else {
      if (dc.pfMode === 'tot' && !dc.tot2R) return showAlert(m === 'buy' ? 'مبلغ نهایی فروش را وارد کنید (یا درصد/مبلغ سود را بنویسید).' : 'مبلغ نهایی خرید را وارد کنید (یا درصد/مبلغ سود را بنویسید).');
      if (dc.pfMode === 'pct' && dc.pct < 0) return showAlert('درصد سود نمی‌تواند منفی باشد.');
      if (dc.pfMode === 'amt' && dc.pfAmtR < 0) return showAlert('مبلغ سود نمی‌تواند منفی باشد.');
      if (dc.buyTot <= 0 || dc.sellTot <= 0 || dc.profit < 0) {
        return showAlert(dc.pfMode === 'tot'
          ? (m === 'buy' ? 'مبلغ نهایی فروش نباید کمتر از مبلغ خرید باشد.' : 'مبلغ نهایی خرید باید مثبت و حداکثر برابر مبلغ فروش باشد.')
          : 'مقدار سود یا مبلغ معامله دوطرفه نامعتبر است.');
      }
    }
    const ex = u === 'g' ? (mainPgR > 0 ? q.q * mainPgR : q.q * mainMz / getMizanDivisor()) : (+byId('rt').dataset.r || 0) * q.q;
    if (!isGoldAmountMode() && ex > 0 && Math.abs(tot - ex) > Math.max(10, ex * 0.005) &&
        !await showConfirm(`مبلغ کل (${formatUnitAmount(tot, 'irr')}) با «${u === 'g' ? (mainPgR > 0 ? 'قیمت هر گرم × وزن' : 'مظنه × وزن') : 'نرخ × مقدار'}» (${formatUnitAmount(Math.round(ex), 'irr')}) فرق دارد. مبلغ کل را همین‌طور ثبت کنم؟`)) {
      return;
    }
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
    const pfMeta = dc.calcType === 'flex'
      ? { duo: 1, pf: dc.profit, pft: 'flex', duo2Eq: dc.eqOn ? 1 : 0, duo2Rk: dc.rateKind, qDiff: dc.qDiff, qDiffPct: dc.qDiffPct, pfPct: dc.ratePct }
      : { duo: 1, pf: dc.profit, pft: dc.pfMode, pfv: dc.pfMode === 'pct' ? dc.pct : (dc.pfMode === 'amt' ? dc.pfAmtR : dc.tot2R), pfPct: dc.effPct };
    if (FORM_STATE.edit) pfMeta.edOf = FORM_STATE.edit.main;
    const buyQv = dc.buyQv || q.v;
    const sellQv = dc.sellQv || q.v;
    const dBuy = Object.assign({ it: u, q: buyQv, r: dc.buyRate, linkP: buyerPid, linkG: gSell }, pfMeta);
    if (gRecv) dBuy.rcvG = gRecv;
    const dSell = Object.assign({ it: u, q: sellQv, r: dc.sellRate, linkP: sellerPid, linkG: gBuy }, pfMeta);
    if (u === 'g') {
      if (dc.buyMz) dBuy.m = dc.buyMz;
      if (dc.sellMz) dSell.m = dc.sellMz;
      if (mainPgR > 0) {
        if (m === 'buy') dBuy.rSrc = 'fpg';
        else dSell.rSrc = 'fpg';
      }
    }
    if (dc.buyWt != null) { dBuy.wt = dc.buyWt; dBuy.c = dc.buyQ; }
    if (dc.sellWt != null) { dSell.wt = dc.sellWt; dSell.c = dc.sellQ; }
    if (isGoldAmountMode()) {
      if (m === 'buy') dBuy.am = 1;
      else dSell.am = 1;
    }
    // ردیف خرید همیشه با شناسه کوچک‌تر پیش از فروش ثبت می‌شود تا محاسبه سود میانگین موزون کاملاً دقیق باشد
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gBuy, doc: docBuy, p: sellerPid, u: 'irr', v: -dc.buyTot, d: dBuy, t: ts, k: 'buy', n: noteVal, void: 0, mt: mtNow });
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gBuy, doc: docBuy, p: sellerPid, u, v: buyQv, d: { lg: 1, wt: dc.buyWt, duo: 1, ...(FORM_STATE.edit ? { edOf: FORM_STATE.edit.main } : {}) }, t: ts, k: 'buy', n: noteVal, void: 0, mt: mtNow });
    if (gRecv) {
      const dRcv = { duo: 1, autoRcv: 1, linkBuyG: gBuy, linkSellG: gSell, linkP: buyerPid, rf: getPersonName(sellerPid) };
      if (FORM_STATE.edit) dRcv.edOf = FORM_STATE.edit.main;
      if (dc.buyWt != null) dRcv.wt = dc.buyWt;
      LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gRecv, doc: docRecv, p: sellerPid, u, v: -buyQv, d: dRcv, t: ts, k: 'recv', n: noteVal, void: 0, mt: mtNow });
    }
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gSell, doc: docSell, p: buyerPid, u: 'irr', v: dc.sellTot, d: dSell, t: ts, k: 'sell', n: noteVal, void: 0, mt: mtNow });
    LEDGER_STATE.tx.push({ id: LEDGER_STATE.n++, uid: generateUid(), g: gSell, doc: docSell, p: buyerPid, u, v: -sellQv, d: { lg: 1, wt: dc.sellWt, duo: 1, ...(FORM_STATE.edit ? { edOf: FORM_STATE.edit.main } : {}) }, t: ts, k: 'sell', n: noteVal, void: 0, mt: mtNow });
    const duoLogTail = dc.calcType === 'flex'
      ? `تراز کالا ${(dc.qDiff >= 0 ? '+' : '-') + formatUnitAmount(Math.abs(dc.qDiff), u)}`
      : `سود ${formatUnitAmount(dc.profit, 'irr')}`;
    appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}معامله دوطرفه · خرید از ${getPersonName(sellerPid)} (${formatUnitAmount(dc.buyTot, 'irr')})${gRecv ? ' با تحویل کالا' : ''} · فروش به ${getPersonName(buyerPid)} (${formatUnitAmount(dc.sellTot, 'irr')}) · ${duoLogTail}${editReason ? ' — ' + editReason : ''}`);
    saveLedger();
    if (typeof toast === 'function') toast(FORM_STATE.edit ? 'ویرایش معامله دوطرفه ثبت شد.' : 'معامله دوطرفه با موفقیت ثبت شد.');
    navigateTo('person', FORM_STATE.pid, { commit: true });
    return;
  }

  const grpId = LEDGER_STATE.n++, txDoc = allocateDocNumber(ts), base = { t: ts, k: m, doc: txDoc, n: noteVal, void: 0, mt: Date.now() }, legs = [];
  const addLeg = (p, uu, v, dd) => legs.push(Object.assign({ id: LEDGER_STATE.n++, uid: generateUid(), g: grpId, p, u: uu, v, d: dd }, base));

  if (pm) {
    const tot = Math.round(+byId('tot').dataset.r || 0);
    if (!tot) return showAlert('مبلغ کل را وارد کنید.');
    if (u === 'g') {
      d.m = Math.round(+byId('mz').dataset.r || 0);
      if (!d.m && !mainPgR) return showAlert('مظنه یا قیمت هر گرم را وارد کنید.');
    }
    const ex = u === 'g' ? (mainPgR > 0 ? q.q * mainPgR : q.q * d.m / getMizanDivisor()) : (+byId('rt').dataset.r || 0) * q.q;
    if (!isGoldAmountMode() && ex > 0 && Math.abs(tot - ex) > Math.max(10, ex * 0.005) &&
        !await showConfirm(`مبلغ کل (${formatUnitAmount(tot, 'irr')}) با «${u === 'g' ? (mainPgR > 0 ? 'قیمت هر گرم × وزن' : 'مظنه × وزن') : 'نرخ × مقدار'}» (${formatUnitAmount(Math.round(ex), 'irr')}) فرق دارد. مبلغ کل را همین‌طور ثبت کنم؟`)) {
      return;
    }
    d.r = Math.round(tot / (q.v / 10 ** getUnitMeta(u)[3]));
    if (u === 'g' && mainPgR > 0) d.rSrc = 'fpg';
    d.it = u;
    d.q = q.v;
    if (q.wt != null) d.c = q.q;
    if (isGoldAmountMode()) d.am = 1;
    const s1 = m === 'sell' ? 1 : -1, ig = m === 'buy' ? 1 : -1;
    addLeg(FORM_STATE.pid, 'irr', s1 * tot, d);
    addLeg(FORM_STATE.pid, u, ig * q.v, { lg: 1, wt: d.wt });
  } else if (m === 'tr') {
    const payTr = isPayTransferMode();
    const payerPid = payTr ? FORM_STATE.pid2 : FORM_STATE.pid;
    const payeePid = payTr ? FORM_STATE.pid : FORM_STATE.pid2;
    addLeg(payerPid, effU, -q.v, Object.assign({ to: payeePid }, d));
    addLeg(payeePid, effU, q.v, Object.assign({ from: payerPid }, d));
  } else {
    if (effU === 'irr') {
      const b = byId('fb').value.trim();
      if (b) d.b = b;
      if (m === 'recv' || m === 'pay') {
        d.pm = normalizePaymentMethod(FORM_STATE.pm || 'نقد');
        if (d.pm === 'چک') {
          d.ck = byId('fck').value.trim();
          d.cd = parseJalaliDate(byId('fcd').value, origTx && origTx.d && origTx.d.cd ? origTx.d.cd : 0);
          if (!d.cd) return showAlert('سررسید چک را با دکمه «تقویم» انتخاب کنید.');
          if (FORM_STATE.cm === 'clear') {
            d.pend = 1;
            const keepCleared = origTx && origTx.d && origTx.d.pend && origTx.d.cl && origTx.d.ck === d.ck && startOfDayTs(origTx.d.cd) === startOfDayTs(d.cd);
            d.cl = keepCleared ? origTx.d.cl : 0;
          } else {
            d.cl = 0;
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
    addLeg(FORM_STATE.pid, effU, (m === 'pay' ? 1 : m === 'open' ? (FORM_STATE.dir === 'c' ? -1 : 1) : -1) * q.v, d);
  }

  let editReason = '';
  if (FORM_STATE.edit) {
    const rs = await showPrompt('دلیل ویرایش (در ردپا ثبت می‌شود):', '');
    if (rs === null) return;
    if (!rs.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
    editReason = rs.trim();
    const now = Date.now();
    LEDGER_STATE.tx.forEach(t => {
      if (FORM_STATE.edit.ids.indexOf(t.id) >= 0 && !t.void) {
        t.void = 1;
        t.vr = 'ویرایش شد: ' + editReason;
        t.mt = now;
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
  appendAuditLog(`${FORM_STATE.edit ? 'ویرایش ' : ''}${trLogTxt} · ${formatUnitAmount(Math.abs(legs[0].v), legs[0].u)}${editReason ? ' — ' + editReason : ''}`);
  saveLedger();
  if (typeof toast === 'function') toast(FORM_STATE.edit ? 'ویرایش تراکنش ثبت شد.' : 'تراکنش با موفقیت ثبت شد.');
  navigateTo('person', FORM_STATE.pid, { commit: true });
}
