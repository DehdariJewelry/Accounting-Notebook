// ================= چک‌ها و مدیریت اشخاص =================
const getOpenChecks = () => LEDGER_STATE.tx.filter(t => !t.void && t.d && t.d.pm === 'چک' && !t.d.cl && !t.d.bn).sort((a, b) => (a.d.cd || 0) - (b.d.cd || 0));

function getCheckActionLockError(tx, nowTs) {
  if (!tx || typeof getPersonLockError !== 'function') return '';
  const pids = new Set();
  if (tx.p) pids.add(tx.p);
  const d = tx.d || {};
  if (d.to) pids.add(d.to);
  if (d.from) pids.add(d.from);
  if (d.linkP) pids.add(d.linkP);
  if (tx.g != null || d.linkG != null) {
    LEDGER_STATE.tx.forEach(x => {
      if (x.void) return;
      if ((tx.g != null && x.g === tx.g) || (d.linkG != null && x.g === d.linkG)) {
        if (x.p) pids.add(x.p);
        if (x.d) {
          if (x.d.to) pids.add(x.d.to);
          if (x.d.from) pids.add(x.d.from);
          if (x.d.linkP) pids.add(x.d.linkP);
        }
      }
    });
  }
  const tsList = [tx.t, nowTs || Date.now()];
  for (const pid of pids) {
    for (const ts of tsList) {
      const err = getPersonLockError(pid, ts);
      if (err) return err;
    }
  }
  return '';
}

let CHECK_ACTION_LOCK = 0;
async function markCheckBounced(id) {
  if (CHECK_ACTION_LOCK) return;
  CHECK_ACTION_LOCK = 1;
  try {
    const t = LEDGER_STATE.tx.find(x => x.id === id);
    if (!t || t.void || !t.d || t.d.bn || t.d.cl) return;
    const lockErr0 = getCheckActionLockError(t, Date.now());
    if (lockErr0) return showAlert(lockErr0);
    if (!await showConfirm(`برگشت خوردن چک ${t.d.ck || ''} ثبت شود؟` + (t.d.pend ? '\nاین چک هنوز در حساب نیامده بود و تأثیری در مانده ایجاد نمی‌شود.' : '\nمبلغ چک از حساب برگردانده می‌شود (یک ردیف «برگشت چک» ثبت می‌شود).'))) return;
    const freshTx = LEDGER_STATE.tx.find(x => x.id === id);
    if (!freshTx || freshTx.void || !freshTx.d || freshTx.d.bn || freshTx.d.cl) return;
    const now = Date.now();
    const lockErr1 = getCheckActionLockError(freshTx, now);
    if (lockErr1) return showAlert(lockErr1);
    freshTx.d.bn = now;
    freshTx.mt = now;
    if (!freshTx.d.pend) {
      const revRow = {
        id: LEDGER_STATE.n++,
        uid: generateUid(),
        g: LEDGER_STATE.n++,
        doc: allocateDocNumber(now),
        mt: now,
        t: now,
        p: freshTx.p,
        k: 'bounce',
        u: freshTx.u,
        v: -freshTx.v,
        n: 'برگشت چک ' + (freshTx.d.ck || ''),
        void: 0,
        d: { rev: freshTx.id }
      };
      LEDGER_STATE.tx.push(revRow);
      freshTx.d.bnId = revRow.id;
    }
    appendAuditLog('برگشت چک ' + getPersonName(freshTx.p) + ' ' + (freshTx.d.ck || ''));
    saveLedger();
    renderApp();
  } finally {
    CHECK_ACTION_LOCK = 0;
  }
}

async function markCheckCleared(id) {
  if (CHECK_ACTION_LOCK) return;
  CHECK_ACTION_LOCK = 1;
  try {
    const t = LEDGER_STATE.tx.find(x => x.id === id);
    if (!t || t.void || !t.d || t.d.bn || t.d.cl) return;
    const lockErr0 = getCheckActionLockError(t, Date.now());
    if (lockErr0) return showAlert(lockErr0);
    if (!await showConfirm(`وصول چک ${t.d.ck || ''} به مبلغ ${formatUnitAmount(t.v, t.u)} ثبت شود؟` + (t.d.pend ? '\nبا وصول این چک معلق، مبلغ آن در مانده حساب اعمال می‌شود.' : ''))) return;
    const freshTx = LEDGER_STATE.tx.find(x => x.id === id);
    if (!freshTx || freshTx.void || !freshTx.d || freshTx.d.bn || freshTx.d.cl) return;
    const now = Date.now();
    const lockErr1 = getCheckActionLockError(freshTx, now);
    if (lockErr1) return showAlert(lockErr1);
    freshTx.d.cl = now;
    freshTx.mt = now;
    appendAuditLog('وصول چک ' + getPersonName(freshTx.p) + ' ' + (freshTx.d.ck || ''));
    saveLedger();
    renderApp();
  } finally {
    CHECK_ACTION_LOCK = 0;
  }
}

const findDuplicatePerson = (name, excludedId) => {
  const norm = normalizeSearchText(name);
  if (!norm) return null;
  return LEDGER_STATE.people.find(p => normalizeSearchText(p.name) === norm && p.id !== excludedId) || null;
};

const findDuplicateNationalCode = (nc, excludedId) => {
  const norm = normalizeNationalCode(nc);
  if (!norm) return null;
  return LEDGER_STATE.people.find(p => p.nc && normalizeNationalCode(p.nc) === norm && p.id !== excludedId) || null;
};

let NEW_PERSON_FORM = {
  editId: 0,
  role: 'customer',
  fn: '',
  ln: '',
  nc: '',
  ph: '',
  biz: '',
  note: '',
  obMode: 'ob',
  ret: 'people',
  retForm: null,
  retKey: null
};

function syncNewPersonDomFields() {
  if (byId('np_fn')) NEW_PERSON_FORM.fn = byId('np_fn').value;
  if (byId('np_ln')) NEW_PERSON_FORM.ln = byId('np_ln').value;
  if (byId('np_nc')) NEW_PERSON_FORM.nc = byId('np_nc').value;
  if (byId('np_ph')) NEW_PERSON_FORM.ph = byId('np_ph').value;
  if (byId('np_biz')) NEW_PERSON_FORM.biz = byId('np_biz').value;
  if (byId('np_note')) NEW_PERSON_FORM.note = byId('np_note').value;
}

function openNewPerson(prefillName, ret, retForm, retKey) {
  if (ACTIVE_VIEW !== 'newperson') {
    NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
  }
  ACTIVE_VIEW = 'newperson';
  const raw = cleanPersonField(prefillName || '', 80);
  const labMatch = /^آزمایشگاه\s*(?:\((.+)\)|(.+))?$/.exec(raw);
  const isPureDigits = /^\d{4,}$/.test(toLatinDigits(raw).replace(/[\s-]/g, ''));
  const cleanDigits = toLatinDigits(raw).replace(/\D/g, '');
  let initRole = 'customer', initFn = raw, initLn = '', initBiz = '', initPh = '', initNc = '';
  if (labMatch && (labMatch[1] || labMatch[2])) {
    initRole = 'lab';
    initBiz = cleanPersonField(labMatch[1] || labMatch[2] || '', 60);
    initFn = '';
  } else if (isPureDigits) {
    initFn = '';
    if (cleanDigits.length === 10 && !cleanDigits.startsWith('09')) initNc = cleanDigits;
    else initPh = cleanDigits;
  }
  NEW_PERSON_FORM = {
    editId: 0,
    role: initRole,
    fn: initFn,
    ln: initLn,
    nc: initNc,
    ph: initPh,
    biz: initBiz,
    note: '',
    obMode: 'ob',
    ret: ret || 'people',
    retForm: retForm || null,
    retKey: retKey || null
  };
  renderApp();
  window.scrollTo(0, 0);
}

function openEditPersonView(pid) {
  const p = LEDGER_STATE.people.find(x => x.id === (pid || ACTIVE_PERSON_ID));
  if (!p) return;
  if (ACTIVE_VIEW !== 'newperson') {
    NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
  }
  ACTIVE_VIEW = 'newperson';
  let role = isValidPersonRole(p.role) ? p.role : '';
  let fn = p.fn || '';
  let ln = p.ln || '';
  let biz = p.biz || '';
  if (!fn && !ln && !biz) {
    const labM = /^آزمایشگاه\s*\((.+)\)$/.exec(p.name || '');
    const parM = /^(.+?)\s*\(([^()]+)\)$/.exec(p.name || '');
    if (labM) {
      role = role || 'lab';
      biz = labM[1].trim();
    } else if (parM) {
      fn = parM[1].trim();
      biz = parM[2].trim();
    } else {
      fn = p.name || '';
    }
  }
  NEW_PERSON_FORM = {
    editId: p.id,
    role: role || 'customer',
    fn,
    ln,
    nc: p.nc || '',
    ph: p.ph || '',
    biz,
    note: p.note || '',
    obMode: 'zero',
    ret: 'person',
    retForm: null,
    retKey: null
  };
  renderApp();
  window.scrollTo(0, 0);
}

function setNewPersonRole(roleKey) {
  if (!isValidPersonRole(roleKey)) return;
  syncNewPersonDomFields();
  const prevRole = NEW_PERSON_FORM.role;
  NEW_PERSON_FORM.role = roleKey;
  if (roleKey === 'lab' && !NEW_PERSON_FORM.biz && NEW_PERSON_FORM.fn && !NEW_PERSON_FORM.ln && !NEW_PERSON_FORM.editId) {
    NEW_PERSON_FORM.biz = NEW_PERSON_FORM.fn;
    NEW_PERSON_FORM.fn = '';
  } else if (prevRole === 'lab' && roleKey !== 'lab' && !NEW_PERSON_FORM.fn && NEW_PERSON_FORM.biz && !NEW_PERSON_FORM.editId) {
    NEW_PERSON_FORM.fn = NEW_PERSON_FORM.biz;
    NEW_PERSON_FORM.biz = '';
  }
  renderApp();
}

function setNewPersonObMode(mode) {
  syncNewPersonDomFields();
  NEW_PERSON_FORM.obMode = mode === 'zero' ? 'zero' : 'ob';
  renderApp();
}

function getNewPersonPreviewName() {
  return formatPersonDisplayName({
    role: NEW_PERSON_FORM.role,
    fn: byId('np_fn') ? byId('np_fn').value : NEW_PERSON_FORM.fn,
    ln: byId('np_ln') ? byId('np_ln').value : NEW_PERSON_FORM.ln,
    biz: byId('np_biz') ? byId('np_biz').value : NEW_PERSON_FORM.biz,
    name: ''
  });
}

function updateNewPersonDuplicateHint() {
  syncNewPersonDomFields();
  const prevEl = byId('np_preview');
  const role = NEW_PERSON_FORM.role || 'customer';
  const hasCore = role === 'lab'
    ? !!cleanPersonField(NEW_PERSON_FORM.biz, 60)
    : !!(cleanPersonField(NEW_PERSON_FORM.fn, 50) || cleanPersonField(NEW_PERSON_FORM.ln, 50));
  const dispName = hasCore ? getNewPersonPreviewName() : '';
  if (prevEl) {
    prevEl.innerHTML = dispName
      ? `<small>نام نمایشی: <b style="color:var(--fg)">${escapeHtml(dispName)}</b> · <span class="role-tag" data-role="${escapeHtml(role)}">${escapeHtml(getPersonRoleLabel(role))}</span></small>`
      : `<small>${role === 'lab' ? 'برای ثبت آزمایشگاه، وارد کردن نام واحد صنفی کافی است.' : 'با پر کردن مشخصات، نحوه نمایش نام در اینجا نشان داده می‌شود.'}</small>`;
  }
  const h = byId('np_hint');
  if (!h) return;
  const msgs = [];
  if (dispName) {
    const dup = findDuplicatePerson(dispName, NEW_PERSON_FORM.editId || 0);
    if (dup) {
      msgs.push(dup.arch
        ? `<small class="w">شخصی با نام «${escapeHtml(dup.name)}» در بایگانی وجود دارد. با زدن دکمه ثبت می‌توانید او را بازگردانی کنید.</small>`
        : `<small class="c">طرف حسابی با نام «${escapeHtml(dup.name)}» از قبل در دفتر وجود دارد.</small>`);
    }
  }
  const nc = normalizeNationalCode(NEW_PERSON_FORM.nc);
  if (nc.length > 0 && nc.length < 10) {
    msgs.push('<small class="w">کدملی باید ۱۰ رقم باشد.</small>');
  } else if (nc.length === 10) {
    const dupNc = findDuplicateNationalCode(nc, NEW_PERSON_FORM.editId || 0);
    if (dupNc) {
      msgs.push(`<small class="c">این کدملی قبلاً برای «${escapeHtml(dupNc.name)}» ثبت شده است.</small>`);
    }
  }
  h.innerHTML = msgs.join('<br>');
}

function cancelNewPerson(fromHardwareBack) {
  if (NEW_PERSON_FORM.editId) {
    navigateTo('person', NEW_PERSON_FORM.editId, { commit: true });
    return;
  }
  if (NEW_PERSON_FORM.ret === 'form' && NEW_PERSON_FORM.retForm) {
    trimTrailingTransientNav();
    ACTIVE_VIEW = 'form';
    FORM_STATE = NEW_PERSON_FORM.retForm;
    renderApp();
    return;
  }
  if (fromHardwareBack && NAV_STACK.length) {
    restoreNavSnapshot(NAV_STACK.pop());
    return;
  }
  navigateTo('people', 0, { commit: true });
}

let PERSON_SUBMIT_LOCK = 0;
async function submitNewPerson() {
  if (PERSON_SUBMIT_LOCK) return;
  PERSON_SUBMIT_LOCK = 1;
  try { await submitNewPersonImpl(); } finally { PERSON_SUBMIT_LOCK = 0; }
}

async function submitNewPersonImpl() {
  syncNewPersonDomFields();
  const editId = NEW_PERSON_FORM.editId || 0;
  const role = isValidPersonRole(NEW_PERSON_FORM.role) ? NEW_PERSON_FORM.role : 'customer';
  const fn = cleanPersonField(NEW_PERSON_FORM.fn, 50);
  const ln = cleanPersonField(NEW_PERSON_FORM.ln, 50);
  const nc = normalizeNationalCode(NEW_PERSON_FORM.nc);
  const ph = normalizePhoneNumber(NEW_PERSON_FORM.ph);
  const biz = cleanPersonField(NEW_PERSON_FORM.biz, 60);
  const note = cleanPersonField(NEW_PERSON_FORM.note, 120);

  if (role === 'lab') {
    if (!biz) {
      if (byId('np_biz')) byId('np_biz').focus();
      return showAlert('برای ثبت آزمایشگاه، نام واحد صنفی را وارد کنید.');
    }
  } else if (!fn && !ln) {
    if (byId('np_fn')) byId('np_fn').focus();
    return showAlert('نام طرف حساب را وارد کنید.');
  }

  if (nc && nc.length !== 10) {
    if (byId('np_nc')) byId('np_nc').focus();
    return showAlert('کدملی باید ۱۰ رقم باشد (یا فیلد کدملی را خالی بگذارید).');
  }

  const name = formatPersonDisplayName({ role, fn, ln, biz, name: '' });
  const dup = findDuplicatePerson(name, editId);
  if (dup) {
    if (!editId && dup.arch) {
      if (nc) {
        const dupNc = findDuplicateNationalCode(nc, dup.id);
        if (dupNc) return showAlert(`کدملی واردشده قبلاً برای «${dupNc.name}» ثبت شده است.`);
      }
      if (!await showConfirm(`شخصی با نام «${dup.name}» در بایگانی وجود دارد. از بایگانی خارج و انتخاب شود؟`)) return;
      dup.arch = 0;
      dup.mt = Date.now();
      dup.role = role;
      if (fn) dup.fn = fn; else delete dup.fn;
      if (ln) dup.ln = ln; else delete dup.ln;
      if (biz) dup.biz = biz; else delete dup.biz;
      if (nc) dup.nc = nc;
      if (ph) dup.ph = ph;
      if (note && !dup.note) dup.note = note;
      dup.name = formatPersonDisplayName(dup);
      appendAuditLog('بازگردانی از بایگانی ' + dup.name);
      saveLedger();
      PEOPLE_QUERY = '';
      if (NEW_PERSON_FORM.ret === 'form' && NEW_PERSON_FORM.retForm) {
        trimTrailingTransientNav();
        ACTIVE_VIEW = 'form';
        FORM_STATE = NEW_PERSON_FORM.retForm;
        if (NEW_PERSON_FORM.retKey) FORM_STATE[NEW_PERSON_FORM.retKey] = dup.id;
        if (FORM_STATE.pid && FORM_STATE.step === 1) FORM_STATE.step = 2;
        renderApp();
        return;
      }
      return navigateTo('person', dup.id, { commit: true });
    }
    return showAlert('طرف حسابی با این نام از قبل ثبت شده است.');
  }

  if (nc) {
    const dupNc = findDuplicateNationalCode(nc, editId);
    if (dupNc) return showAlert(`کدملی واردشده قبلاً برای «${dupNc.name}» ثبت شده است.`);
  }

  const now = Date.now();
  if (editId) {
    const existing = LEDGER_STATE.people.find(x => x.id === editId);
    if (!existing) return cancelNewPerson(false);
    const oldName = existing.name;
    existing.role = role;
    if (fn) existing.fn = fn; else delete existing.fn;
    if (ln) existing.ln = ln; else delete existing.ln;
    if (nc) existing.nc = nc; else delete existing.nc;
    if (ph) existing.ph = ph; else delete existing.ph;
    if (biz) existing.biz = biz; else delete existing.biz;
    if (note) existing.note = note; else delete existing.note;
    existing.name = name;
    existing.mt = now;
    appendAuditLog(`ویرایش مشخصات ${oldName} به ${name} (${getPersonRoleLabel(role)})`);
    saveLedger();
    navigateTo('person', existing.id, { commit: true });
    return;
  }

  const id = LEDGER_STATE.n++;
  const obSt = NEW_PERSON_FORM.obMode === 'zero' ? 'zero' : 'pending';
  const personObj = { id, uid: generateUid(), name, role, arch: 0, mt: now, ob: { st: obSt, at: now } };
  if (fn) personObj.fn = fn;
  if (ln) personObj.ln = ln;
  if (nc) personObj.nc = nc;
  if (ph) personObj.ph = ph;
  if (biz) personObj.biz = biz;
  if (note) personObj.note = note;
  LEDGER_STATE.people.push(personObj);
  appendAuditLog(`شخص جدید (${getPersonRoleLabel(role)}): ${name}${obSt === 'zero' ? ' (حساب صفر)' : ''}`);
  saveLedger();
  PEOPLE_QUERY = '';

  if (NEW_PERSON_FORM.obMode === 'zero') {
    if (NEW_PERSON_FORM.ret === 'form' && NEW_PERSON_FORM.retForm) {
      trimTrailingTransientNav();
      ACTIVE_VIEW = 'form';
      FORM_STATE = NEW_PERSON_FORM.retForm;
      if (NEW_PERSON_FORM.retKey) FORM_STATE[NEW_PERSON_FORM.retKey] = id;
      if (FORM_STATE.pid && FORM_STATE.step === 1) FORM_STATE.step = 2;
      renderApp();
      return;
    }
    return navigateTo('person', id, { commit: true });
  }
  openOpeningBalanceView(id, NEW_PERSON_FORM.ret === 'form' ? 'form' : 'people', NEW_PERSON_FORM.retForm, NEW_PERSON_FORM.retKey);
}

async function archiveActivePerson() {
  if (PERSON_DELETE_LOCK) return;
  PERSON_DELETE_LOCK = 1;
  try {
    const pid = ACTIVE_PERSON_ID;
    const p = LEDGER_STATE.people.find(x => x.id === pid);
    if (!p) return;
    if (!await showConfirm(`«${p.name}» بایگانی شود؟ از لیست‌ها و فرم‌ها کنار می‌رود، ولی تاریخچه و مانده‌اش در صورتحساب می‌ماند.`)) return;
    const freshP = LEDGER_STATE.people.find(x => x.id === pid);
    if (!freshP) return;
    freshP.arch = 1;
    freshP.mt = Date.now();
    appendAuditLog('بایگانی ' + freshP.name);
    saveLedger();
    navigateTo('people', 0, { commit: true });
  } finally {
    PERSON_DELETE_LOCK = 0;
  }
}

function unarchivePerson(id) {
  const p = LEDGER_STATE.people.find(x => x.id === id);
  if (!p) return;
  p.arch = 0;
  p.mt = Date.now();
  appendAuditLog('بازگردانی از بایگانی ' + p.name);
  saveLedger();
  renderApp();
}

let PERSON_DELETE_LOCK = 0;
async function deleteActivePerson() {
  if (PERSON_DELETE_LOCK) return;
  PERSON_DELETE_LOCK = 1;
  try {
    const pid = ACTIVE_PERSON_ID;
    const p = LEDGER_STATE.people.find(x => x.id === pid), b = getPersonBalance(pid);
    if (!p) return;
    const k = LEDGER_STATE.tx.filter(t => t.p === pid).length;
    if (Object.keys(b).some(x => b[x])) return showAlert('این شخص هنوز مانده دارد. ابتدا تسویه کنید، یا او را بایگانی کنید.');
    if (LEDGER_STATE.tx.some(t => t.p === pid && !t.void && t.d && t.d.pm === 'چک' && !t.d.cl && !t.d.bn)) {
      return showAlert('این شخص چک باز (در انتظار وصول) دارد. ابتدا وضعیت چک‌ها را مشخص کنید، یا او را بایگانی کنید.');
    }
    if (LEDGER_STATE.tx.some(t => t.p !== pid && t.d && (t.d.to === pid || t.d.from === pid || t.d.linkP === pid))) {
      return showAlert('در حواله‌ها یا معاملات دوطرفه اشخاص دیگر به این شخص اشاره شده است؛ به‌جای حذف، او را بایگانی کنید.');
    }
    if (!await showConfirm(`حذف «${p.name}»؟\n` + (k ? `${k} تراکنش تسویه‌شده او هم برای همیشه حذف می‌شود.` : 'این شخص تراکنشی ندارد.'))) return;
    if (((await showPrompt(`تأیید نهایی: نام شخص را دقیقاً بنویسید\n(${p.name})`, '')) || '').trim() !== p.name) return showAlert('نام مطابقت نداشت؛ حذف انجام نشد.');
    const freshP = LEDGER_STATE.people.find(x => x.id === pid);
    if (!freshP) return;
    const freshB = getPersonBalance(pid);
    if (Object.keys(freshB).some(x => freshB[x]) || LEDGER_STATE.tx.some(t => t.p === pid && !t.void && t.d && t.d.pm === 'چک' && !t.d.cl && !t.d.bn)) {
      return showAlert('وضعیت حساب یا چک‌های این شخص تغییر کرده است؛ حذف انجام نشد.');
    }
    appendAuditLog('حذف ' + freshP.name);
    LEDGER_STATE.dead[freshP.uid] = Date.now();
    LEDGER_STATE.people = LEDGER_STATE.people.filter(x => x.id !== pid);
    LEDGER_STATE.tx = LEDGER_STATE.tx.filter(t => t.p !== pid);
    saveLedger();
    navigateTo('people', 0, { commit: true });
  } finally {
    PERSON_DELETE_LOCK = 0;
  }
}

function buildPersonShareSummary() {
  const p = LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID), b = getPersonBalance(ACTIVE_PERSON_ID);
  if (!p) return '';
  const roleLbl = getPersonRoleLabel(p.role);
  const lines = [`صورتحساب ${p.name}${roleLbl ? ' [' + roleLbl + ']' : ''} — ${getActiveShop().name}`, 'تاریخ: ' + toPersianDigits(getTodayJalali()) + ' (' + formatJalaliFull(Date.now()) + ')', ''];
  LEDGER_STATE.units.map(u => u[0]).filter(k => b[k]).forEach(k => lines.push(`${formatUnitAmount(b[k], k)} — ${formatBalanceDirection(b[k])}`));
  if (lines.length === 3) lines.push('تسویه‌شده');
  const w = computeGoldWeightSummary(b);
  const hasGoldW = Math.abs(w.g) > 1e-9;
  if (hasGoldW) lines.push('', 'جمع وزنی خالص: ' + formatNum(Math.abs(w.g)) + ' گرم (' + formatBalanceDirection(w.g) + ')');
  if (typeof computeSilverWeightSummary === 'function' && Object.keys(b).some(k => b[k] && getUnitGroup(k) === 'sv')) {
    const sw = computeSilverWeightSummary(b);
    if (Math.abs(sw.g) > 1e-9 || Math.abs(sw.e) > 1e-9) {
      const svDir = Math.abs(sw.e) > 1e-9 ? ' (' + formatBalanceDirection(sw.e) + ')' : (Math.abs(sw.g) > 1e-9 ? ' (' + formatBalanceDirection(sw.g) + ')' : '');
      if (!hasGoldW) lines.push('');
      lines.push(`جمع وزنی نقره: ${formatNum(Math.abs(sw.g))} گرم · معادل ۹۹۹ نقره: ${formatNum(Math.abs(sw.e))} گرم${svDir}`);
    }
  }
  const docs = groupUnifiedDocuments(LEDGER_STATE.tx.filter(t => t.p === ACTIVE_PERSON_ID && !t.void).sort((a, b2) => b2.t - a.t || b2.id - a.id)).slice(0, 10);
  if (docs.length) {
    lines.push('', 'آخرین اسناد:');
    docs.forEach(doc => {
      const t = doc.main, leg2 = doc.leg2, legs = doc.legs;
      if (leg2) {
        const det = buildUnifiedDocDetailLines(t, leg2, null, { customerSafe: true }).slice(0, 2).join(' · ');
        lines.push(`${toPersianDigits(formatJalaliText(t.t))} [سند ${formatTxDocNumber(t)}] ${TX_LABELS[t.k] || ''} ${formatUnitAmount(leg2.v, leg2.u)} ⇄ ${formatUnitAmount(t.v, t.u)}${det ? ' — ' + det : ''}`);
      } else if (legs && legs.length > 1) {
        const unitSums = summarizeMultiBatchByUnit(legs);
        const sumTxt = unitSums.map(us => formatUnitAmount(us.sumSigned, us.u)).join(' + ');
        const detLines = buildUnifiedDocDetailLines(t, null, legs, { customerSafe: true });
        const head = detLines[0] || '';
        const bNames = Array.from(new Set(legs.map(r => r.d && r.d.b).filter(Boolean)));
        const bPart = bNames.length ? ' — بابت ' + bNames.slice(0, 3).join('، ') + (bNames.length > 3 ? '…' : '') : '';
        lines.push(`${toPersianDigits(formatJalaliText(t.t))} [سند ${formatTxDocNumber(t)}] ${TX_LABELS[t.k] || ''} ${sumTxt} (${toPersianDigits(legs.length)} مورد) ${t.v > 0 ? '(او به ما بدهکار می‌شود)' : '(ما به او بدهکار می‌شویم)'}${bPart}${head ? ' — ' + head : ''}`);
      } else {
        const tag = t.d && t.d.bn ? (t.d.pend ? ' [برگشت‌خورده — بدون اثر]' : ' [برگشت‌خورده]') : (t.d && t.d.pend && !t.d.cl ? ' [در انتظار وصول — بدون اثر]' : '');
        const bNote = t.d && t.d.b ? ' — بابت ' + t.d.b : '';
        lines.push(`${toPersianDigits(formatJalaliText(t.t))} [سند ${formatTxDocNumber(t)}] ${TX_LABELS[t.k] || ''} ${formatUnitAmount(t.v, t.u)} ${t.v > 0 ? '(او به ما بدهکار می‌شود)' : '(ما به او بدهکار می‌شویم)'}${bNote}${tag}`);
        if (t.d && Array.isArray(t.d.gp) && t.d.gp.length && typeof formatMeltedPiecesDetailLines === 'function') {
          formatMeltedPiecesDetailLines(t.d.gp).forEach(l => lines.push('  ' + l));
        }
      }
    });
  }
  return lines.join('\n');
}

function getPersonLockError(pid, ts) {
  if (!pid || !ts || !LEDGER_STATE || !Array.isArray(LEDGER_STATE.people)) return '';
  const p = LEDGER_STATE.people.find(x => x.id === pid);
  if (!p || !(p.lockTs > 0)) return '';
  if (ts <= p.lockTs) {
    return `حساب «${p.name}» تا تاریخ ${toPersianDigits(formatJalaliIso(p.lockTs))} قفل تسویه شده است. برای ثبت یا تغییر سند در این بازه، ابتدا قفل تسویه را از «ابزار حساب» باز کنید.`;
  }
  return '';
}

async function setPersonSettlementLock(pid) {
  const p = LEDGER_STATE.people.find(x => x.id === pid);
  if (!p) return;
  const initialDate = p.lockTs > 0 ? formatJalaliIso(p.lockTs) : getTodayJalali();
  const picked = await openCalendarPicker(initialDate);
  if (!picked) return;
  const ts = parseJalaliDate(picked);
  if (!ts) return showAlert('تاریخ انتخابی نامعتبر است.');
  const lockEnd = endOfDayTs(ts);
  p.lockTs = lockEnd;
  p.mt = Date.now();
  appendAuditLog(`قفل تسویه حساب ${p.name} تا تاریخ ${formatJalaliIso(lockEnd)}`);
  saveLedger();
  renderApp();
  if (typeof toast === 'function') toast(`حساب «${p.name}» تا ${toPersianDigits(formatJalaliIso(lockEnd))} قفل شد.`);
}

async function clearPersonSettlementLock(pid) {
  const p = LEDGER_STATE.people.find(x => x.id === pid);
  if (!p || !(p.lockTs > 0)) return;
  if (!await showConfirm(`آیا از باز کردن قفل تسویه حساب «${p.name}» (قفل‌شده تا ${toPersianDigits(formatJalaliIso(p.lockTs))}) مطمئن هستید؟`)) return;
  delete p.lockTs;
  p.mt = Date.now();
  appendAuditLog(`باز کردن قفل تسویه حساب ${p.name}`);
  saveLedger();
  renderApp();
  if (typeof toast === 'function') toast(`قفل تسویه حساب «${p.name}» باز شد.`);
}
