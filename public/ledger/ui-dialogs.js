// ================= ناوبری بازگشت، ورودی‌های عددی و گفتگوها =================
function getOpenBackableModalCount() {
  let count = 0;
  document.querySelectorAll('.mo').forEach(m => {
    if (!m._noBack) count++;
  });
  return count;
}

function getDesiredNavDepth() {
  let depth = NAV_STACK.length;
  if (ACTIVE_VIEW === 'form' && !FORM_STATE.edit) {
    if (FORM_STATE.originStep1 && FORM_STATE.step === 2) depth += 1;
    if (FORM_STATE.pickOpen) depth += 1;
  }
  depth += getOpenBackableModalCount();
  return depth;
}

let STANDALONE_DEPTH = 0;
let STANDALONE_IGNORE_POP = 0;
let STANDALONE_SYNC_TIMER = null;

function syncHostNavDepth() {
  const depth = getDesiredNavDepth();
  if (window.parent && window.parent !== window) {
    try {
      window.parent.postMessage({ type: 'gl:nav-sync', depth }, window.location.origin);
    } catch (e) {}
    return;
  }
  // حالت مستقل (خارج از فریم میزبان)
  try {
    if (STANDALONE_SYNC_TIMER) clearTimeout(STANDALONE_SYNC_TIMER);
    STANDALONE_SYNC_TIMER = setTimeout(() => {
      STANDALONE_SYNC_TIMER = null;
      const diff = depth - STANDALONE_DEPTH;
      if (diff > 0) {
        for (let i = 0; i < diff; i++) {
          STANDALONE_DEPTH += 1;
          window.history.pushState({ glStandalone: true, glDepth: STANDALONE_DEPTH }, '');
        }
      } else if (diff < 0) {
        STANDALONE_IGNORE_POP += 1;
        STANDALONE_DEPTH = depth;
        window.history.go(diff);
      }
    }, 0);
  } catch (e) {}
}

function registerStandaloneNavListener() {
  if (window.parent && window.parent !== window) return;
  try {
    window.history.replaceState({ glRoot: true, glDepth: 0 }, '');
    window.addEventListener('popstate', ev => {
      if (STANDALONE_SYNC_TIMER) {
        clearTimeout(STANDALONE_SYNC_TIMER);
        STANDALONE_SYNC_TIMER = null;
      }
      if (STANDALONE_IGNORE_POP > 0) {
        STANDALONE_IGNORE_POP -= 1;
        if (ev.state && typeof ev.state.glDepth === 'number') STANDALONE_DEPTH = ev.state.glDepth;
        return;
      }
      STANDALONE_DEPTH = (ev.state && typeof ev.state.glDepth === 'number')
        ? ev.state.glDepth
        : Math.max(0, STANDALONE_DEPTH - 1);
      goBackOneStep(true);
    });
  } catch (e) {}
}

// ================= ورودی‌های عددی، پولی و تم =================
function formatNumericInput(el) {
  const raw = String(el.value || '');
  const hasSel = typeof el.selectionStart === 'number' && typeof el.setSelectionRange === 'function';
  let sigBefore = 0;
  if (hasSel) {
    const head = toLatinDigits(raw.slice(0, el.selectionStart)).replace(/[٫\/]/g, '.').replace(/[^0-9.]/g, '');
    sigBefore = head.length;
  }

  const s = toLatinDigits(raw).replace(/[٫\/]/g, '.').replace(/[^0-9.]/g, '');
  const dotIdx = s.indexOf('.');
  let intPart = dotIdx < 0 ? s : s.slice(0, dotIdx);
  const decPart = dotIdx < 0 ? '' : '.' + s.slice(dotIdx + 1).replace(/\./g, '');
  const trimmedZeros = intPart.length - intPart.replace(/^0+(?=\d)/, '').length;
  intPart = intPart.replace(/^0+(?=\d)/, '');
  const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + decPart;
  el.value = formatted;

  if (hasSel && document.activeElement === el) {
    const targetSig = Math.max(0, sigBefore - trimmedZeros);
    let pos = 0, seen = 0;
    while (pos < formatted.length && seen < targetSig) {
      if (formatted[pos] !== ',') seen++;
      pos++;
    }
    try { el.setSelectionRange(pos, pos); } catch (e) {}
  }
}

function sanitizeDigitsOnlyInput(el) {
  if (!el) return;
  const raw = String(el.value || '');
  const hasSel = typeof el.selectionStart === 'number' && typeof el.setSelectionRange === 'function';
  let keptBefore = 0;
  if (hasSel) {
    keptBefore = toLatinDigits(raw.slice(0, el.selectionStart)).replace(/\D/g, '').length;
  }
  const cleaned = toLatinDigits(raw).replace(/\D/g, '');
  if (el.value !== cleaned) el.value = cleaned;
  if (hasSel && document.activeElement === el) {
    try { el.setSelectionRange(keptBefore, keptBefore); } catch (e) {}
  }
}

function updateMoneyWordsHint(el) {
  const hintEl = byId(el.id + 'w');
  if (el.dataset.overMax === '1') {
    if (hintEl) {
      hintEl.textContent = 'خطا: مبلغ واردشده از سقف مجاز محاسبات ایمن بیشتر است.';
      hintEl.style.color = 'var(--c)';
    }
    return;
  }
  const rialVal = +el.dataset.r || 0;
  const isToman = LEDGER_STATE.cur === 'irt';
  const wordsNum = isToman ? rialVal : Math.floor(rialVal / 10);
  if (hintEl) {
    hintEl.style.color = '';
    hintEl.textContent = wordsNum >= 1 ? 'به حروف: ' + numberToPersianWords(wordsNum) + (isToman ? ' ریال' : ' تومان') : '';
  }
}

function onMoneyInput(el) {
  if (!el || el.readOnly) return;
  formatNumericInput(el);
  const rawR = Math.round(parseNumber(el.value) * getCurrencyFactor());
  if (!Number.isSafeInteger(rawR) || Math.abs(rawR) > MAX_SAFE_MONEY_RIAL) {
    el.dataset.r = '0';
    el.dataset.overMax = '1';
  } else {
    delete el.dataset.overMax;
    el.dataset.r = roundMoneyByCurrency(rawR);
  }
  updateMoneyWordsHint(el);
  if (ACTIVE_VIEW === 'form') {
    if (el.id === 'duo_pf_amt') {
      onTwoSidedFieldInput('amt');
    } else if (el.id === 'duo_tot2') {
      onTwoSidedFieldInput('tot');
    } else if (el.id === 'duo2_mz') {
      onDuoFlexInput('mz');
    } else if (el.id === 'duo2_pg') {
      onDuoFlexInput('pg');
    } else if (el.id === 'duo2_rt') {
      onDuoFlexInput('rt');
    } else if (el.id === 'duo2_tot') {
      onDuoFlexInput('tot');
    } else if (FORM_STATE.mode === 'cv') {
      if (el.id === 'fq') {
        FORM_STATE.cvRef = null;
        if (typeof refreshConvertRefChipsUi === 'function') refreshConvertRefChipsUi();
      }
      recalculateFormTotals(el.id);
    } else if (el.id !== 'tot' || isGoldAmountMode()) {
      recalculateFormTotals(el.id);
    }
  } else if (ACTIVE_VIEW === 'set' && SETTINGS_TAB === 'rates' && el.id && el.id.startsWith('rt_')) {
    saveMarketRateInput(el.id.slice(3), el);
  }
}

function setMoneyInputRial(el, rialVal) {
  if (!el) return;
  const val = Math.round(+rialVal || 0);
  el.dataset.r = val;
  el.value = val ? String(val / getCurrencyFactor()) : '';
  if (val) formatNumericInput(el);
  updateMoneyWordsHint(el);
}

function setCurrencyUnit(c) {
  LEDGER_STATE.cur = c;
  saveLedger();
  queryAll('.mny').forEach(e => {
    const r = +e.dataset.r;
    if (r) setMoneyInputRial(e, r);
  });
  queryAll('.cu').forEach(e => e.textContent = getCurrencyName());
  updatePerGramPriceHint();
  if (ACTIVE_VIEW !== 'form') renderApp();
}

function getThemePreference() {
  try { return localStorage.getItem('goldledger.theme') || 'auto'; } catch (e) { return 'auto'; }
}

function applyThemePreference() {
  const pref = getThemePreference(), rootEl = document.documentElement;
  if (pref === 'dark' || pref === 'light') rootEl.setAttribute('data-theme', pref);
  else rootEl.removeAttribute('data-theme');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', (getComputedStyle(rootEl).getPropertyValue('--hbg') || '#14211c').trim() || '#14211c');
  if (typeof LEDGER_STATE !== 'undefined' && LEDGER_STATE) syncWithHost();
}

function setThemePreference(pref) {
  try { localStorage.setItem('goldledger.theme', pref); } catch (e) {}
  applyThemePreference();
  renderApp();
}

const renderTextFieldHtml = (id, label, attrs, cls) =>
  `<div class="f"><label for="${id}">${label}</label><input class="${cls == null ? 'n' : cls}" id="${id}" ${attrs || ''}></div>`;
const renderMoneyFieldHtml = (id, label, attrs) =>
  `<div class="f"><label for="${id}">${label} (<span class="cu">${getCurrencyName()}</span>)</label><input class="n mny" id="${id}" inputmode="numeric" oninput="onMoneyInput(this)" ${attrs || ''}><small class="wd" id="${id}w"></small></div>`;

// ================= پنجره‌های گفتگو و اعلان =================
let GL_TOAST_TIMER = null;
function toast(msg, tone) {
  const txt = String(msg || '').trim();
  if (!txt || typeof document === 'undefined' || !document.body || typeof document.createElement !== 'function') return;
  try {
    let host = document.getElementById('gl_toast_host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'gl_toast_host';
      host.className = 'gl-toast-host';
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    const kind = tone === 'err' ? 'err' : tone === 'warn' ? 'warn' : 'ok';
    host.innerHTML = `<div class="gl-toast ${kind}" role="status">${escapeHtml(txt)}</div>`;
    if (GL_TOAST_TIMER) clearTimeout(GL_TOAST_TIMER);
    GL_TOAST_TIMER = setTimeout(() => {
      GL_TOAST_TIMER = null;
      if (host && host.parentNode) host.innerHTML = '';
    }, 3200);
  } catch (e) {}
}

function openDialog(msg, opts) {
  opts = opts || {};
  return new Promise(resolve => {
    const prevFocus = typeof document !== 'undefined' ? document.activeElement : null;
    const modal = document.createElement('div');
    modal.className = 'mo';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const body = opts.html != null ? opts.html : `<p>${escapeHtml(msg).replace(/\n/g, '<br>')}</p>`;
    const okBtnHtml = opts.okLbl !== '' ? `<button class="pri" id="ok">${opts.okLbl || (opts.al ? 'باشه' : 'تأیید')}</button>` : '';
    const noBtnHtml = opts.al ? '' : `<button class="bad" id="no">${opts.noLbl || 'انصراف'}</button>`;
    modal.innerHTML = `<div class="md">${body}${opts.inp != null ? `<input id="mi2" value="${escapeHtml(opts.inp)}">` : ''}<div class="row">${okBtnHtml}${noBtnHtml}</div></div>`;
    document.body.appendChild(modal);
    const inp = modal.querySelector('#mi2'), okBtn = modal.querySelector('#ok'), noBtn = modal.querySelector('#no');
    const close = val => {
      modal.remove();
      syncHostNavDepth();
      try { if (prevFocus && typeof prevFocus.focus === 'function') prevFocus.focus(); } catch (e) {}
      resolve(val);
    };
    modal._onBack = () => close(null);
    syncHostNavDepth();
    if (okBtn) okBtn.onclick = () => close(inp ? inp.value : true);
    if (noBtn) noBtn.onclick = () => close(null);
    if (inp) {
      inp.focus();
      inp.onkeydown = e => { if (e.key === 'Enter' && okBtn) okBtn.click(); };
    } else if (okBtn) {
      okBtn.focus();
    }
  });
}

function showAlert(msg) { return openDialog(msg, { al: 1 }); }
async function showConfirm(msg) { return !!(await openDialog(msg)); }
async function showConfirmHtml(html, okLbl) { return !!(await openDialog('', { html, okLbl })); }
function showPrompt(msg, initialVal) { return openDialog(msg, { inp: initialVal || '' }); }

function showTextModal(text) {
  const modal = document.createElement('div');
  modal.className = 'mo';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  const closeModal = () => {
    modal.remove();
    syncHostNavDepth();
  };
  modal._onBack = closeModal;
  modal.innerHTML = '<div class="md"><textarea id="stxa" rows="12" readonly></textarea><div class="row"><button class="pri" id="cp1">کپی متن</button><button class="bad" id="cl1">بستن</button></div></div>';
  document.body.appendChild(modal);
  syncHostNavDepth();
  const area = modal.querySelector('#stxa');
  area.value = text;
  area.select();
  modal.querySelector('#cp1').onclick = () => {
    area.select();
    try { navigator.clipboard.writeText(text); } catch (e) { try { document.execCommand('copy'); } catch (x) {} }
    toast('متن صورتحساب کپی شد.');
  };
  modal.querySelector('#cl1').onclick = closeModal;
}
