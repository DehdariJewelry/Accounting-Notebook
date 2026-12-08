// ================= سیستم جامع مانده اول دوره =================
const isConfirmKeyword = s => ['تایید', 'تائید'].includes(String(s || '').trim().replace(/\s+/g, ''));

function getActiveOpeningBalances(pid) {
  const map = {};
  LEDGER_STATE.tx.forEach(t => {
    if (t.p === pid && !t.void && t.k === 'open') map[t.u] = (map[t.u] || 0) + t.v;
  });
  Object.keys(map).forEach(k => { if (!map[k]) delete map[k]; });
  return map;
}

function hasNonOpeningTxForUnit(pid, u) {
  return LEDGER_STATE.tx.some(t =>
    t.p === pid && !t.void && t.k !== 'open' &&
    (t.u === u || (t.d && (t.d.it === u || t.d.tu === u || t.d.fromU === u)))
  );
}

function validateOpeningBalanceSafety(pid, newMap, newTs) {
  const oldMap = getActiveOpeningBalances(pid);
  const otherTxs = LEDGER_STATE.tx.filter(t => t.p === pid && !t.void && t.k !== 'open');
  if (!otherTxs.length) return { ok: true };

  const minOtherTs = Math.min(...otherTxs.map(t => t.t));
  const units = Array.from(new Set(Object.keys(oldMap).concat(Object.keys(newMap))));
  const changed = units.filter(u => (newMap[u] || 0) !== (oldMap[u] || 0));
  const hasAnyOpen = Object.keys(newMap).length > 0;

  if (hasAnyOpen && startOfDayTs(newTs) > startOfDayTs(minOtherTs)) {
    return {
      ok: false,
      msg: `هشدار: تاریخ مانده اول دوره (${formatJalaliIso(newTs)}) از تاریخ اولین معامله ثبت‌شده (${formatJalaliIso(minOtherTs)}) جلوتر است و ترتیب محاسبات و تعهدهای باز را به هم می‌ریزد.`
    };
  }

  for (let i = 0; i < changed.length; i++) {
    const u = changed[i];
    if (hasNonOpeningTxForUnit(pid, u)) {
      return {
        ok: false,
        msg: `هشدار: امکان تغییر یا حذف مانده اول دوره در نماد «${getUnitMeta(u)[1]}» وجود ندارد؛ برای این شخص روی «${getUnitMeta(u)[1]}» تراکنش، تبدیل یا تسویه بعدی ثبت شده و تغییر مانده اول دوره باعث به هم خوردن مانده‌ها و محاسبات می‌شود.`
      };
    }
  }

  // بررسی ایمنی تبدیل‌های بعدی روی بازه زمانی
  const baseOther = otherTxs.slice().sort((a, b) => a.t - b.t || a.id - b.id);
  const cvPrimaries = baseOther.filter(t => t.k === 'cv' && !(t.d && t.d.lg));
  for (let i = 0; i < cvPrimaries.length; i++) {
    const c = cvPrimaries[i];
    const srcU = (c.d && c.d.fromU) ? c.d.fromU : ((c.u === 'irr' && c.d && c.d.it) ? c.d.it : c.u);
    const legs = baseOther.filter(x => x.g === c.g);
    const srcLeg = legs.find(x => x.u === srcU);
    if (!srcLeg) continue;
    let balBefore = newMap[srcU] || 0;
    baseOther.forEach(x => {
      if (x.u === srcU && isEffectiveTx(x) && (x.t < c.t || (x.t === c.t && x.id < c.id)) && x.g !== c.g) balBefore += x.v;
    });
    if (!balBefore || Math.sign(balBefore) !== -Math.sign(srcLeg.v) || Math.abs(srcLeg.v) > Math.abs(balBefore)) {
      return {
        ok: false,
        msg: `هشدار: تغییر مانده اول دوره با تراکنش تبدیل مانده «${getUnitMeta(srcU)[1]}» در تاریخ ${formatJalaliIso(c.t)} تداخل دارد و محاسبات را نامعتبر می‌کند.`
      };
    }
  }

  return { ok: true };
}

let OPENING_BAL_FORM = { pid: 0, ret: 'people', retForm: null, retKey: null, u: 'g', dir: 'c', date: '', items: [], note: '', hasExisting: false };

function openOpeningBalanceView(pid, ret, retForm, retKey, opts) {
  opts = opts || {};
  if (!opts.replace && ACTIVE_VIEW !== 'openbal') {
    NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
  }
  ACTIVE_VIEW = 'openbal';
  const curId = pid || 0;
  const person = curId ? LEDGER_STATE.people.find(x => x.id === curId) : null;
  const openTxs = curId ? LEDGER_STATE.tx.filter(t => t.p === curId && !t.void && t.k === 'open') : [];
  const openMap = curId ? getActiveOpeningBalances(curId) : {};
  const items = LEDGER_STATE.units
    .map(x => x[0])
    .filter(u => openMap[u])
    .map(u => ({ u, v: openMap[u], locked: hasNonOpeningTxForUnit(curId, u) }));
  const hasExisting = !!(person && (openTxs.length || (person.ob && person.ob.st !== 'pending')));

  OPENING_BAL_FORM = {
    pid: curId,
    ret: ret || (curId ? 'person' : 'people'),
    retForm: retForm || null,
    retKey: retKey || null,
    u: 'g',
    dir: 'c',
    date: openTxs.length ? formatJalaliIso(Math.min(...openTxs.map(t => t.t))) : getTodayJalali(),
    items,
    note: openTxs.length ? (openTxs[0].n || '') : '',
    hasExisting
  };
  renderApp();
  window.scrollTo(0, 0);
}

function selectOpeningBalancePerson(pid) {
  openOpeningBalanceView(pid, OPENING_BAL_FORM.ret, OPENING_BAL_FORM.retForm, OPENING_BAL_FORM.retKey, { replace: true });
}

function selectOpeningBalanceUnit(u) {
  if (u === OPENING_BAL_FORM.u) return;
  OPENING_BAL_FORM.u = u;
  renderOpeningBalanceEditor();
}

function setOpeningBalanceDirection(d) {
  OPENING_BAL_FORM.dir = d === 'd' ? 'd' : 'c';
  if (byId('ob_dc')) byId('ob_dc').className = 'opt' + (OPENING_BAL_FORM.dir === 'c' ? ' on' : '');
  if (byId('ob_dd')) byId('ob_dd').className = 'opt' + (OPENING_BAL_FORM.dir === 'd' ? ' on' : '');
}

function updateOpeningCoinWeightHint() {
  const e = byId('ob_cw');
  if (!e || !byId('ob_fq')) return;
  const c = Math.round(parseNumber(byId('ob_fq').value)), w = LEDGER_STATE.cw[OPENING_BAL_FORM.u] || 0;
  e.textContent = c && w ? 'وزن کل: ' + (Math.round(c * w * 10000) / 10000).toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() }) + ' گرم' : '';
}

function renderOpeningBalanceEditor() {
  const u = OPENING_BAL_FORM.u, g = getUnitGroup(u), d = getUnitMeta(u)[3];
  const tp = byId('ob_tp'), sb = byId('ob_sb'), fl = byId('ob_fl'), ls = byId('ob_list');
  if (!tp || !sb || !fl || !ls) return;

  tp.innerHTML = UNIT_GROUPS.map(([x, n]) =>
    `<button type="button" class="opt${x === g ? ' on' : ''}" onclick="selectOpeningBalanceUnit('${x === g ? u : GROUP_DEFAULT_UNITS[x]}')">${n}</button>`
  ).join('');

  sb.innerHTML = ['g', 'cb', 'cn', 'sv', 'm'].includes(g)
    ? LEDGER_STATE.units.filter(a => getUnitGroup(a[0]) === g).map(a =>
      `<button type="button" class="chip${a[0] === u ? ' on' : ''}" onclick="selectOpeningBalanceUnit('${a[0]}')">${escapeHtml(a[1])}</button>`
    ).join('')
    : '';

  const exists = OPENING_BAL_FORM.items.find(it => it.u === u);
  const lockedU = OPENING_BAL_FORM.pid ? hasNonOpeningTxForUnit(OPENING_BAL_FORM.pid, u) : false;

  let inp = '';
  if (u === 'g') inp = renderTextFieldHtml('ob_fw', 'وزن طلای آبشده (گرم)', 'inputmode="decimal" oninput="formatNumericInput(this)"');
  else if (u === 'irr') inp = renderMoneyFieldHtml('ob_fq', 'مبلغ');
  else inp = renderTextFieldHtml('ob_fq', isCoinUnit(u) ? 'تعداد سکه' : d === 3 ? 'وزن (گرم)' : d === 2 ? 'مبلغ ارز' : 'تعداد', 'inputmode="decimal" oninput="formatNumericInput(this);updateOpeningCoinWeightHint()"') + (isCoinUnit(u) ? '<div class="eq" id="ob_cw"></div>' : '');

  const dirHtml = `<div class="lbl" style="margin-top:8px">وضعیت حساب در این نماد</div>
    <div class="cards two">
      <button type="button" class="opt${OPENING_BAL_FORM.dir === 'c' ? ' on' : ''}" id="ob_dc" onclick="setOpeningBalanceDirection('c')">مغازه بدهکار است <small>(بدهی مغازه / قرمز)</small></button>
      <button type="button" class="opt${OPENING_BAL_FORM.dir === 'd' ? ' on' : ''}" id="ob_dd" onclick="setOpeningBalanceDirection('d')">مغازه بستانکار است <small>(طلب مغازه / سبز)</small></button>
    </div>`;

  const warnU = lockedU
    ? '<small class="c" style="display:block;margin:6px 0">این نماد دارای معاملات یا تبدیل‌های بعدی است و مانده اول دوره آن قابل تغییر نیست.</small>'
    : exists
      ? `<small class="w" style="display:block;margin:6px 0">«${escapeHtml(getUnitMeta(u)[1])}» قبلاً در لیست پایین با وضعیت «${exists.v < 0 ? 'مغازه بدهکار است' : 'مغازه بستانکار است'}» ثبت شده است؛ برای تغییر ابتدا از لیست حذفش کنید.</small>`
      : '';

  fl.innerHTML = inp + dirHtml + warnU +
    `<button type="button" class="pri wide" style="margin-top:8px" onclick="addOpeningBalanceItem()">+ ثبت این نماد در لیست</button>`;

  const dirTxt = v => v < 0 ? 'مغازه بدهکار است' : 'مغازه بستانکار است';
  ls.innerHTML = OPENING_BAL_FORM.items.length
    ? OPENING_BAL_FORM.items.map(it => `<div class="r">
        <span><b>${escapeHtml(getUnitMeta(it.u)[1])}</b><br><b class="num ${it.v > 0 ? 'd' : 'c'}">${formatUnitAmount(it.v, it.u)}</b> · <small class="${it.v > 0 ? 'd' : 'c'}">${dirTxt(it.v)}</small></span>
        ${it.locked ? '<small class="w">قفل (دارای معامله بعدی)</small>' : `<button type="button" class="sm bad" onclick="removeOpeningBalanceItem('${it.u}')">حذف</button>`}
      </div>`).join('')
    : '<p style="margin:4px 0"><small>هنوز نمادی به لیست اضافه نشده است. می‌توانید چند نماد را یکی‌یکی اضافه کنید یا حساب را با مانده صفر (تمیز) تأیید کنید.</small></p>';
}

function addOpeningBalanceItem() {
  const u = OPENING_BAL_FORM.u;
  if (!OPENING_BAL_FORM.pid) return showAlert('ابتدا شخص را انتخاب کنید.');
  if (hasNonOpeningTxForUnit(OPENING_BAL_FORM.pid, u)) {
    return showAlert(`هشدار: نماد «${getUnitMeta(u)[1]}» دارای معاملات بعدی است و امکان تغییر یا افزودن مانده اول دوره برای آن وجود ندارد.`);
  }
  if (OPENING_BAL_FORM.items.some(it => it.u === u)) {
    return showAlert(`برای نماد «${getUnitMeta(u)[1]}» هم‌اکنون یک ردیف در لیست ثبت شده است. مغازه نمی‌تواند در یک نماد هم‌زمان هم بدهکار و هم بستانکار باشد؛ برای اصلاح، ابتدا ردیف قبلی را حذف کنید.`);
  }

  let absV = 0;
  if (u === 'g') {
    const w = parseNumber(byId('ob_fw') ? byId('ob_fw').value : '');
    absV = Math.round(w * 1000);
  } else if (u === 'irr') {
    const fqEl = byId('ob_fq');
    if (fqEl && fqEl.dataset && fqEl.dataset.overMax === '1') {
      return showAlert('مبلغ واردشده از سقف مجاز محاسباتی بیشتر است.');
    }
    absV = Math.round((fqEl && +fqEl.dataset.r) || 0);
    if (absV > MAX_SAFE_MONEY_RIAL) return showAlert('مبلغ واردشده از سقف مجاز محاسباتی بیشتر است.');
  } else if (isCoinUnit(u)) {
    const c = parseNumber(byId('ob_fq') ? byId('ob_fq').value : '');
    if (c > 0 && Math.abs(c - Math.round(c)) > 1e-9) return showAlert('تعداد سکه باید عدد صحیح باشد.');
    absV = Math.round(c);
  } else {
    const q = parseNumber(byId('ob_fq') ? byId('ob_fq').value : '');
    absV = Math.round(q * 10 ** getUnitMeta(u)[3]);
  }
  if (!Number.isSafeInteger(absV) || absV <= 0) return showAlert('مقدار معتبر بیشتر از صفر وارد کنید.');

  const signedV = (OPENING_BAL_FORM.dir === 'c' ? -1 : 1) * absV;
  OPENING_BAL_FORM.items.push({ u, v: signedV, locked: false });
  renderOpeningBalanceEditor();
}

function removeOpeningBalanceItem(u) {
  if (hasNonOpeningTxForUnit(OPENING_BAL_FORM.pid, u)) {
    return showAlert(`هشدار: نماد «${getUnitMeta(u)[1]}» دارای تراکنش یا تبدیل بعدی است و حذف مانده اول دوره آن محاسبات را به هم می‌ریزد.`);
  }
  OPENING_BAL_FORM.items = OPENING_BAL_FORM.items.filter(it => it.u !== u);
  renderOpeningBalanceEditor();
}

function completeOpeningBalanceNav() {
  if (OPENING_BAL_FORM.ret === 'form' && OPENING_BAL_FORM.retForm) {
    trimTrailingTransientNav();
    ACTIVE_VIEW = 'form';
    FORM_STATE = OPENING_BAL_FORM.retForm;
    if (OPENING_BAL_FORM.retKey) FORM_STATE[OPENING_BAL_FORM.retKey] = OPENING_BAL_FORM.pid;
    if (FORM_STATE.pid && FORM_STATE.step === 1) FORM_STATE.step = 2;
    renderApp();
    window.scrollTo(0, 0);
    return;
  }
  navigateTo(OPENING_BAL_FORM.ret === 'person' ? 'person' : 'people', OPENING_BAL_FORM.pid, { commit: true });
}

async function cancelPendingNewPerson() {
  if (OPENING_SUBMIT_LOCK) return;
  OPENING_SUBMIT_LOCK = 1;
  try {
    const pid = OPENING_BAL_FORM.pid;
    const person = LEDGER_STATE.people.find(x => x.id === pid);
    if (!person || !(person.ob && person.ob.st === 'pending') || LEDGER_STATE.tx.some(t => t.p === person.id)) {
      return navigateBackFromOpeningBalance();
    }
    const confirmed = await showConfirm(`ثبت مانده اول دوره برای «${person.name}» تکمیل نشده است. این شخص تازه اضافه‌شده حذف شود؟`);
    if (!confirmed) {
      syncHostNavDepth();
      return;
    }
    const freshPerson = LEDGER_STATE.people.find(x => x.id === pid);
    if (!freshPerson || !(freshPerson.ob && freshPerson.ob.st === 'pending') || LEDGER_STATE.tx.some(t => t.p === pid)) {
      return navigateBackFromOpeningBalance();
    }
    if (freshPerson.uid) LEDGER_STATE.dead[freshPerson.uid] = Date.now();
    appendAuditLog('انصراف و حذف شخص ناتمام ' + freshPerson.name);
    LEDGER_STATE.people = LEDGER_STATE.people.filter(x => x.id !== pid);
    saveLedger();
    if (OPENING_BAL_FORM.ret === 'form' && OPENING_BAL_FORM.retForm) {
      trimTrailingTransientNav();
      ACTIVE_VIEW = 'form';
      FORM_STATE = OPENING_BAL_FORM.retForm;
      if (OPENING_BAL_FORM.retKey) FORM_STATE[OPENING_BAL_FORM.retKey] = 0;
      renderApp();
      return;
    }
    navigateTo('people', 0, { commit: true });
  } finally {
    OPENING_SUBMIT_LOCK = 0;
  }
}

function navigateBackFromOpeningBalance(fromHardwareBack) {
  if (OPENING_BAL_FORM.ret === 'form' && OPENING_BAL_FORM.retForm) {
    const person = LEDGER_STATE.people.find(x => x.id === OPENING_BAL_FORM.pid);
    if (person && person.ob && person.ob.st === 'pending' && OPENING_BAL_FORM.retKey) OPENING_BAL_FORM.retForm[OPENING_BAL_FORM.retKey] = 0;
    trimTrailingTransientNav();
    ACTIVE_VIEW = 'form';
    FORM_STATE = OPENING_BAL_FORM.retForm;
    renderApp();
    return;
  }
  if (fromHardwareBack && NAV_STACK.length) {
    const prev = NAV_STACK.pop();
    restoreNavSnapshot(prev);
    return;
  }
  if (OPENING_BAL_FORM.ret === 'person' && OPENING_BAL_FORM.pid) navigateTo('person', OPENING_BAL_FORM.pid, { commit: true });
  else navigateTo('people', 0, { commit: true });
}

let OPENING_SUBMIT_LOCK = 0;

async function confirmZeroOpeningBalance() {
  if (OPENING_SUBMIT_LOCK) return;
  OPENING_SUBMIT_LOCK = 1;
  try { await confirmZeroOpeningBalanceImpl(); } finally { OPENING_SUBMIT_LOCK = 0; }
}

async function confirmZeroOpeningBalanceImpl() {
  const pid = OPENING_BAL_FORM.pid, person = LEDGER_STATE.people.find(x => x.id === pid);
  if (!person) return;
  if (OPENING_BAL_FORM.items.length > 0) {
    return showAlert('در لیست شما نمادهایی ثبت شده است. برای ثبت حساب صفر و تمیز، ابتدا ردیف‌های لیست را حذف کنید.');
  }
  const hasActiveOpen = LEDGER_STATE.tx.some(t => t.p === pid && !t.void && t.k === 'open');
  if (person.ob && person.ob.st === 'zero' && !hasActiveOpen) {
    return showAlert('مانده اول دوره این شخص هم‌اکنون صفر ثبت شده است.');
  }
  const ts = (byId('ob_fd') ? parseJalaliDate(byId('ob_fd').value) : 0) || Date.now();
  const safety = validateOpeningBalanceSafety(pid, {}, ts);
  if (!safety.ok) return showAlert(safety.msg);

  if (!await showConfirm(`تأیید نهایی: برای «${person.name}» مانده اول دوره صفر ثبت شود؟\nحساب این شخص بدون بدهی یا طلب اولیه (صفر و تمیز) فعال می‌شود.`)) return;

  let reason = 'تغییر مانده اول دوره به صفر';
  if (OPENING_BAL_FORM.hasExisting) {
    const r1 = await showPrompt('مرحله ۱ از ۲ (ویرایش مانده اول دوره موجود): دلیل تغییر را بنویسید:', '');
    if (r1 === null) return;
    if (!r1.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
    reason = r1.trim();
    const r2 = await showPrompt('مرحله ۲ از ۲ (تأیید نهایی ویرایش): برای ثبت تغییر، کلمه «تایید» را بنویسید:', '');
    if (!isConfirmKeyword(r2)) return showAlert('کلمه «تایید» وارد نشد؛ تغییری انجام نشد.');
  }

  const now = Date.now();
  LEDGER_STATE.tx.forEach(t => {
    if (t.p === pid && !t.void && t.k === 'open') {
      t.void = 1;
      t.vr = reason;
      t.mt = now;
    }
  });
  person.ob = { st: 'zero', at: now };
  person.mt = now;
  appendAuditLog(`تأیید مانده اول دوره صفر · ${person.name}${OPENING_BAL_FORM.hasExisting ? ' (' + reason + ')' : ''}`);
  saveLedger();
  completeOpeningBalanceNav();
}

async function submitOpeningBalance() {
  if (OPENING_SUBMIT_LOCK) return;
  OPENING_SUBMIT_LOCK = 1;
  try { await submitOpeningBalanceImpl(); } finally { OPENING_SUBMIT_LOCK = 0; }
}

async function submitOpeningBalanceImpl() {
  const pid = OPENING_BAL_FORM.pid, person = LEDGER_STATE.people.find(x => x.id === pid);
  if (!person) return showAlert('شخص را انتخاب کنید.');

  const pendingVal = (byId('ob_fw') && parseNumber(byId('ob_fw').value) > 0) ||
    (byId('ob_fq') && (parseNumber(byId('ob_fq').value) > 0 || +(byId('ob_fq').dataset.r || 0) > 0));
  if (pendingVal && !await showConfirm('عددی که در کادر وارد کرده‌اید هنوز با دکمه «ثبت این نماد در لیست» به لیست اضافه نشده است.\nبدون اضافه کردن آن ادامه می‌دهید؟')) return;

  if (!OPENING_BAL_FORM.items.length) return showAlert('حداقل یک نماد را با دکمه «ثبت این نماد در لیست» اضافه کنید، یا گزینه «تأیید مانده اول دوره صفر» را بزنید.');

  const oldTxs = LEDGER_STATE.tx.filter(t => t.p === pid && !t.void && t.k === 'open');
  const parsedTs = parseJalaliDate(byId('ob_fd') ? byId('ob_fd').value : '', 0);
  if (!parsedTs) return showAlert('تاریخ نامعتبر است. با دکمه «تقویم» انتخاب کنید یا به شکل 1405/08/30 بنویسید.');
  const ts = startOfDayTs(parsedTs);
  if (ts > startOfDayTs(Date.now()) && !await showConfirm('تاریخ انتخابی در آینده است (' + formatJalaliFull(ts) + '). ادامه می‌دهید؟')) return;

  const newMap = {}, oldMap = getActiveOpeningBalances(pid);
  OPENING_BAL_FORM.items.forEach(it => { newMap[it.u] = it.v; });
  const safety = validateOpeningBalanceSafety(pid, newMap, ts);
  if (!safety.ok) return showAlert(safety.msg);

  const note = byId('ob_nt') ? byId('ob_nt').value.trim() : '';
  const allUnits = Array.from(new Set(Object.keys(oldMap).concat(Object.keys(newMap))));
  const anyChanged = allUnits.some(u => (newMap[u] || 0) !== (oldMap[u] || 0));
  const dateChanged = oldTxs.some(t => startOfDayTs(ts) !== startOfDayTs(t.t));
  const noteChanged = oldTxs.some(t => note !== (t.n || ''));
  if (OPENING_BAL_FORM.hasExisting && !anyChanged && !dateChanged && !noteChanged && person.ob && person.ob.st === 'set') {
    return showAlert('تغییری در مانده اول دوره ایجاد نشده است.');
  }

  const rowsHtml = OPENING_BAL_FORM.items.map(it =>
    `<div class="r" style="padding:5px 0"><b>${escapeHtml(getUnitMeta(it.u)[1])}</b><span class="num ${it.v > 0 ? 'd' : 'c'}"><b>${formatUnitAmount(it.v, it.u)}</b> · <small>${it.v < 0 ? 'مغازه بدهکار است' : 'مغازه بستانکار است'}</small></span></div>`
  ).join('');
  const reviewHtml = `<h3 style="margin-top:0">تأیید کلی و ثبت نهایی مانده اول دوره</h3>
    <p style="margin:6px 0">شخص: <b>${escapeHtml(person.name)}</b> · تاریخ: <b>${formatJalaliIso(ts)}</b></p>
    <div style="border-top:1px solid var(--bd);border-bottom:1px solid var(--bd);padding:4px 0;margin:8px 0">${rowsHtml}</div>
    <small>لطفاً مبالغ و وضعیت «بدهکار / بستانکار» هر نماد را بررسی کرده و در صورت صحت تأیید نهایی کنید.</small>`;

  if (!await showConfirmHtml(reviewHtml, 'تأیید کلی و ثبت نهایی')) return;

  let reason = 'ثبت مانده اول دوره';
  if (OPENING_BAL_FORM.hasExisting) {
    const r1 = await showPrompt('مرحله ۱ از ۲ (ویرایش مانده اول دوره): دلیل تغییر مانده اول دوره را بنویسید:', '');
    if (r1 === null) return;
    if (!r1.trim()) return showAlert('ثبت دلیل ویرایش الزامی است.');
    reason = r1.trim();
    const r2 = await showPrompt('مرحله ۲ از ۲ (تأیید نهایی ویرایش): برای ثبت تغییر، کلمه «تایید» را بنویسید:', '');
    if (!isConfirmKeyword(r2)) return showAlert('کلمه «تایید» وارد نشد؛ تغییری انجام نشد.');
  }

  const now = Date.now();
  const replacedIdsByUnit = {};
  const inPlaceUpdatedUnits = new Set();
  LEDGER_STATE.tx.forEach(t => {
    if (t.p !== pid || t.void || t.k !== 'open') return;
    const valChanged = (newMap[t.u] || 0) !== (oldMap[t.u] || 0);
    const metaChanged = startOfDayTs(t.t) !== ts || (t.n || '') !== note;
    if (!valChanged && metaChanged && hasNonOpeningTxForUnit(pid, t.u)) {
      t.t = ts;
      t.n = note;
      t.mt = now;
      inPlaceUpdatedUnits.add(t.u);
    } else if (valChanged || metaChanged) {
      t.void = 1;
      t.vr = reason;
      t.mt = now;
      replacedIdsByUnit[t.u] = t.id;
    }
  });

  const itemsToInsert = OPENING_BAL_FORM.items.filter(it => !inPlaceUpdatedUnits.has(it.u) && ((oldMap[it.u] || 0) !== it.v || replacedIdsByUnit[it.u]));
  if (itemsToInsert.length) {
    const batchGroup = LEDGER_STATE.n++;
    const obDoc = allocateDocNumber(ts);
    itemsToInsert.forEach(it => {
      const dMeta = { obBatch: 1 };
      if (replacedIdsByUnit[it.u]) dMeta.edOf = replacedIdsByUnit[it.u];
      if (OPENING_BAL_FORM.hasExisting && reason) dMeta.edReason = reason;
      LEDGER_STATE.tx.push({
        id: LEDGER_STATE.n++,
        uid: generateUid(),
        g: batchGroup,
        doc: obDoc,
        t: ts,
        p: pid,
        k: 'open',
        u: it.u,
        v: it.v,
        n: note,
        void: 0,
        mt: now,
        d: dMeta
      });
    });
  }

  person.ob = { st: 'set', at: now };
  person.mt = now;
  const sumStr = OPENING_BAL_FORM.items.map(it => `${formatUnitAmount(it.v, it.u)} (${it.v < 0 ? 'مغازه بدهکار' : 'مغازه بستانکار'})`).join('، ');
  appendAuditLog(`${OPENING_BAL_FORM.hasExisting ? 'ویرایش ' : ''}مانده اول دوره · ${person.name} · ${sumStr}${OPENING_BAL_FORM.hasExisting ? ' (' + reason + ')' : ''}`);
  saveLedger();
  completeOpeningBalanceNav();
}

function renderOpeningBalanceView() {
  const person = OPENING_BAL_FORM.pid ? LEDGER_STATE.people.find(x => x.id === OPENING_BAL_FORM.pid) : null;
  if (!person) {
    const list = LEDGER_STATE.people.filter(x => !x.arch);
    return `<div class="mob-pane"><div class="top"><button class="sm" onclick="goBackOneStep(false)">بازگشت</button><h2>مانده اول دوره اشخاص</h2></div>
      <div class="card mob-scroll"><div class="lbl">انتخاب شخص برای ثبت یا ویرایش مانده اول دوره</div>
        ${list.length ? `<div class="cards">${list.map(x => `<button type="button" class="chip" onclick="selectOpeningBalancePerson(${x.id})">${escapeHtml(x.name)}${x.ob && x.ob.st === 'pending' ? ' <small class="w">(در انتظار)</small>' : ''}</button>`).join('')}</div>` : '<small>ابتدا یک شخص اضافه کنید.</small>'}
      </div></div>`;
  }
  const isPend = person.ob && person.ob.st === 'pending';
  const canDelNew = isPend && !LEDGER_STATE.tx.some(t => t.p === person.id);

  return `<div class="mob-pane"><div class="top"><button class="sm" onclick="${canDelNew ? 'cancelPendingNewPerson()' : 'goBackOneStep(false)'}">بازگشت</button><h2>مانده اول دوره · ${escapeHtml(person.name)}</h2></div>
    <div class="mob-scroll">
      <div class="callout${isPend ? ' warn' : ''}">
        <small>${isPend
          ? 'ورود مانده اول دوره الزامی است: هر نماد را با بدهکار یا بستانکار اضافه و تأیید نهایی کنید یا «حساب صفر» بزنید.'
          : (OPENING_BAL_FORM.hasExisting ? 'ویرایش مانده اول دوره با تأیید دومرحله‌ای انجام می‌شود (نمادهای دارای معامله قفل هستند).' : 'ثبت مانده اول دوره برای هر نماد با وضعیت بدهکار یا بستانکار.')}</small>
      </div>
      <div class="form-grid">
        <div class="card">
          <div class="lbl">افزودن نماد به مانده اول دوره</div>
          <div class="cards g3" id="ob_tp"></div>
          <div class="cards" id="ob_sb"></div>
          <div id="ob_fl"></div>
        </div>
        <div class="form-col-side">
          <div class="card">
            <div class="lbl">لیست نمادهای ثبت‌شده در مانده اول دوره</div>
            <div id="ob_list" class="pl-scroll"></div>
          </div>
          <details class="card"><summary><span>تاریخ و توضیح: <b id="ob_dsum">${formatJalaliFull((OPENING_BAL_FORM.date && parseJalaliDate(OPENING_BAL_FORM.date)) || Date.now())}</b></span><small>اختیاری</small></summary>
            <div style="margin-top:6px">${renderDateFieldHtml('ob_fd', 'تاریخ مانده اول دوره (شمسی)', OPENING_BAL_FORM.date || getTodayJalali())}${renderTextFieldHtml('ob_nt', 'توضیح (اختیاری)', '', '')}</div>
          </details>
        </div>
      </div>
    </div>
    <div class="subbar">
      <div class="subbar-actions tri">
        <button type="button" class="pri wide" onclick="submitOpeningBalance()">تأیید نهایی مانده</button>
        <button type="button" class="wide" onclick="confirmZeroOpeningBalance()">حساب صفر (مانده صفر)</button>
        ${canDelNew
          ? `<button type="button" class="bad wide" onclick="cancelPendingNewPerson()">انصراف و حذف شخص</button>`
          : `<button type="button" class="bad wide" onclick="navigateBackFromOpeningBalance(false)">انصراف</button>`}
      </div>
    </div></div>`;
}

function initOpeningBalanceView() {
  if (!OPENING_BAL_FORM.pid) return;
  if (byId('ob_nt') && OPENING_BAL_FORM.note) byId('ob_nt').value = OPENING_BAL_FORM.note;
  if (byId('ob_fd')) updateDateInputPreview('ob_fd');
  renderOpeningBalanceEditor();
}
