// ================= چک‌ها و مدیریت اشخاص =================
const getOpenChecks = () => LEDGER_STATE.tx.filter(t => !t.void && t.d && t.d.pm === 'چک' && !t.d.cl && !t.d.bn).sort((a, b) => a.d.cd - b.d.cd);

async function markCheckBounced(id) {
  const t = LEDGER_STATE.tx.find(x => x.id === id);
  if (!t || t.void || !t.d || t.d.bn || t.d.cl) return;
  if (!await showConfirm(`برگشت خوردن چک ${t.d.ck || ''} ثبت شود؟` + (t.d.pend ? '\nاین چک هنوز در حساب نیامده بود و تأثیری در مانده ایجاد نمی‌شود.' : '\nمبلغ چک از حساب برگردانده می‌شود (یک ردیف «برگشت چک» ثبت می‌شود).'))) return;
  const freshTx = LEDGER_STATE.tx.find(x => x.id === id);
  if (!freshTx || freshTx.void || !freshTx.d || freshTx.d.bn || freshTx.d.cl) return;
  const now = Date.now();
  freshTx.d.bn = now;
  freshTx.mt = now;
  if (!freshTx.d.pend) {
    const revRow = {
      id: LEDGER_STATE.n++,
      uid: generateUid(),
      g: LEDGER_STATE.n++,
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
}

function markCheckCleared(id) {
  const t = LEDGER_STATE.tx.find(x => x.id === id);
  if (!t || t.void || !t.d || t.d.bn || t.d.cl) return;
  const now = Date.now();
  t.d.cl = now;
  t.mt = now;
  appendAuditLog('وصول چک ' + getPersonName(t.p) + ' ' + (t.d.ck || ''));
  saveLedger();
  renderApp();
}

const findDuplicatePerson = (name, excludedId) => {
  const norm = normalizeSearchText(name);
  return LEDGER_STATE.people.find(p => normalizeSearchText(p.name) === norm && p.id !== excludedId) || null;
};

let NEW_PERSON_FORM = { name: '', note: '', obMode: 'ob', ret: 'people', retForm: null, retKey: null };

function openNewPerson(prefillName, ret, retForm, retKey) {
  if (ACTIVE_VIEW !== 'newperson') {
    NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
  }
  ACTIVE_VIEW = 'newperson';
  NEW_PERSON_FORM = {
    name: String(prefillName || '').trim(),
    note: '',
    obMode: 'ob',
    ret: ret || 'people',
    retForm: retForm || null,
    retKey: retKey || null
  };
  renderApp();
  window.scrollTo(0, 0);
}

function setNewPersonObMode(mode) {
  NEW_PERSON_FORM.name = byId('np_name') ? byId('np_name').value : NEW_PERSON_FORM.name;
  NEW_PERSON_FORM.note = byId('np_note') ? byId('np_note').value : NEW_PERSON_FORM.note;
  NEW_PERSON_FORM.obMode = mode === 'zero' ? 'zero' : 'ob';
  renderApp();
}

function updateNewPersonDuplicateHint() {
  const h = byId('np_hint'), nEl = byId('np_name');
  if (!h || !nEl) return;
  const v = nEl.value.trim();
  if (!v) { h.innerHTML = ''; return; }
  const dup = findDuplicatePerson(v);
  if (!dup) { h.innerHTML = ''; return; }
  h.innerHTML = dup.arch
    ? `<small class="w">شخصی با نام «${escapeHtml(dup.name)}» در بایگانی وجود دارد. با زدن دکمه ثبت می‌توانید او را بازگردانی کنید.</small>`
    : `<small class="c">طرف حسابی با نام «${escapeHtml(dup.name)}» از قبل در دفتر وجود دارد.</small>`;
}

function cancelNewPerson(fromHardwareBack) {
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

async function submitNewPerson() {
  const name = (byId('np_name') ? byId('np_name').value : NEW_PERSON_FORM.name).trim();
  const note = (byId('np_note') ? byId('np_note').value : NEW_PERSON_FORM.note).replace(/[<>&"`']/g, '').trim().slice(0, 120);
  if (!name) {
    if (byId('np_name')) byId('np_name').focus();
    return showAlert('نام طرف حساب را وارد کنید.');
  }
  const dup = findDuplicatePerson(name);
  if (dup) {
    if (dup.arch) {
      if (!await showConfirm(`شخصی با نام «${dup.name}» در بایگانی وجود دارد. از بایگانی خارج و انتخاب شود؟`)) return;
      dup.arch = 0;
      dup.mt = Date.now();
      if (note && !dup.note) dup.note = note;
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

  const now = Date.now();
  const id = LEDGER_STATE.n++;
  const obSt = NEW_PERSON_FORM.obMode === 'zero' ? 'zero' : 'pending';
  const personObj = { id, uid: generateUid(), name, arch: 0, mt: now, ob: { st: obSt, at: now } };
  if (note) personObj.note = note;
  LEDGER_STATE.people.push(personObj);
  appendAuditLog('شخص جدید: ' + name + (obSt === 'zero' ? ' (حساب صفر)' : ''));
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

function openAddPersonFromSearch() { openNewPerson(PEOPLE_QUERY); }

async function renameActivePerson() {
  const p = LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID);
  const newName = ((await showPrompt('نام جدید:', p.name)) || '').trim();
  if (!newName || newName === p.name) return;
  const dup = findDuplicatePerson(newName, p.id);
  if (dup) return showAlert(dup.arch ? `شخصی با نام «${dup.name}» در بایگانی وجود دارد.` : 'شخصی با این نام از قبل هست.');
  if (!await showConfirm(`نام «${p.name}» به «${newName}» تغییر کند؟`)) return;
  appendAuditLog(`تغییر نام ${p.name} به ${newName}`);
  p.name = newName;
  p.mt = Date.now();
  saveLedger();
  renderApp();
}

async function archiveActivePerson() {
  const p = LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID);
  if (!await showConfirm(`«${p.name}» بایگانی شود؟ از لیست‌ها و فرم‌ها کنار می‌رود، ولی تاریخچه و مانده‌اش در صورتحساب می‌ماند.`)) return;
  p.arch = 1;
  p.mt = Date.now();
  appendAuditLog('بایگانی ' + p.name);
  saveLedger();
  navigateTo('people', 0, { commit: true });
}

function unarchivePerson(id) {
  const p = LEDGER_STATE.people.find(x => x.id === id);
  p.arch = 0;
  p.mt = Date.now();
  appendAuditLog('بازگردانی از بایگانی ' + p.name);
  saveLedger();
  renderApp();
}

async function deleteActivePerson() {
  const p = LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID), b = getPersonBalance(ACTIVE_PERSON_ID);
  const k = LEDGER_STATE.tx.filter(t => t.p === ACTIVE_PERSON_ID).length;
  if (Object.keys(b).some(x => b[x])) return showAlert('این شخص هنوز مانده دارد. ابتدا تسویه کنید، یا او را بایگانی کنید.');
  if (LEDGER_STATE.tx.some(t => t.p !== ACTIVE_PERSON_ID && t.d && (t.d.to === ACTIVE_PERSON_ID || t.d.from === ACTIVE_PERSON_ID))) {
    return showAlert('در حواله‌های اشخاص دیگر به این شخص اشاره شده است؛ به‌جای حذف، او را بایگانی کنید.');
  }
  if (!await showConfirm(`حذف «${p.name}»؟\n` + (k ? `${k} تراکنش تسویه‌شده او هم برای همیشه حذف می‌شود.` : 'این شخص تراکنشی ندارد.'))) return;
  if (((await showPrompt(`تأیید نهایی: نام شخص را دقیقاً بنویسید\n(${p.name})`, '')) || '').trim() !== p.name) return showAlert('نام مطابقت نداشت؛ حذف انجام نشد.');
  appendAuditLog('حذف ' + p.name);
  LEDGER_STATE.dead[p.uid] = Date.now();
  LEDGER_STATE.people = LEDGER_STATE.people.filter(x => x.id !== ACTIVE_PERSON_ID);
  LEDGER_STATE.tx = LEDGER_STATE.tx.filter(t => t.p !== ACTIVE_PERSON_ID);
  saveLedger();
  navigateTo('people', 0, { commit: true });
}

function buildPersonShareSummary() {
  const p = LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID), b = getPersonBalance(ACTIVE_PERSON_ID);
  const lines = [`صورتحساب ${p.name} — ${getActiveShop().name}`, 'تاریخ: ' + toPersianDigits(getTodayJalali()) + ' (' + formatJalaliFull(Date.now()) + ')', ''];
  LEDGER_STATE.units.map(u => u[0]).filter(k => b[k]).forEach(k => lines.push(`${formatUnitAmount(b[k], k)} — ${formatBalanceDirection(b[k])}`));
  if (lines.length === 3) lines.push('تسویه‌شده');
  const w = computeGoldWeightSummary(b);
  if (Math.abs(w.g) > 1e-9) lines.push('', 'جمع وزنی خالص: ' + formatNum(Math.abs(w.g)) + ' گرم (' + formatBalanceDirection(w.g) + ')');
  const tx = LEDGER_STATE.tx.filter(t => t.p === ACTIVE_PERSON_ID && !t.void).sort((a, b2) => b2.t - a.t || b2.id - a.id).slice(0, 10);
  if (tx.length) {
    lines.push('', 'آخرین تراکنش‌ها:');
    tx.forEach(t => {
      const tag = t.d && t.d.bn ? ' [برگشت خورد — بدون اثر]' : (t.d && t.d.pend && !t.d.cl ? ' [در انتظار وصول — بدون اثر]' : '');
      lines.push(`${toPersianDigits(formatJalaliText(t.t))} ${TX_LABELS[t.k] || ''} ${formatUnitAmount(t.v, t.u)} ${t.v > 0 ? '(او به ما بدهکار می‌شود)' : '(ما به او بدهکار می‌شویم)'}${tag}`);
    });
  }
  return lines.join('\n');
}
