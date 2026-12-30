// ================= رندر اصلی، ژست‌های لمسی و راه‌اندازی برنامه =================
function renderApp() {
  if (!LEDGER_STATE) return;
  updateHeaderShopLabel();
  if ((ACTIVE_VIEW === 'person' || ACTIVE_VIEW === 'pst') && !LEDGER_STATE.people.find(x => x.id === ACTIVE_PERSON_ID)) {
    ACTIVE_VIEW = 'people';
  }
  ['home', 'people', 'safe', 'stmt', 'rep', 'set'].forEach(k => {
    const tabEl = byId('t-' + k);
    if (!tabEl) return;
    const isPplForm = (ACTIVE_VIEW === 'form' && (FORM_STATE.mode === 'open' || FORM_STATE.ret === 'people' || FORM_STATE.ret === 'person')) || ACTIVE_VIEW === 'openbal' || ACTIVE_VIEW === 'newperson';
    const isSafeForm = ACTIVE_VIEW === 'form' && FORM_STATE.ret === 'safe';
    const isRepForm = (ACTIVE_VIEW === 'form' && (FORM_STATE.ret === 'tools' || FORM_STATE.ret === 'rep')) || ACTIVE_VIEW === 'tools';
    const isShopSet = ACTIVE_VIEW === 'newshop' || ACTIVE_VIEW === 'bak';
    tabEl.className = (ACTIVE_VIEW === k || ((ACTIVE_VIEW === 'person' || ACTIVE_VIEW === 'pst') && k === 'people') || (isPplForm && k === 'people') || (isSafeForm && k === 'safe') || (isRepForm && k === 'rep') || (isShopSet && k === 'set') || (ACTIVE_VIEW === 'form' && !isPplForm && !isSafeForm && !isRepForm && k === 'home')) ? 'on' : '';
  });

  const viewMap = {
    home: renderHomeView,
    form: renderTransactionFormView,
    openbal: renderOpeningBalanceView,
    newperson: renderNewPersonView,
    newshop: renderShopFormView,
    people: renderPeopleView,
    safe: renderSafeView,
    person: renderPersonView,
    pst: renderPersonStatementView,
    stmt: renderStatementView,
    rep: renderReportsView,
    tools: renderToolsView,
    bak: renderBackupView,
    set: renderSettingsView
  };
  byId('m').innerHTML = viewMap[ACTIVE_VIEW]();

  if (ACTIVE_VIEW === 'form') {
    if (FORM_STATE.step === 1) {
      renderPersonSelector('pid');
    } else {
      renderPersonSelector('pid');
      if (FORM_STATE.mode === 'tr') renderPersonSelector('pid2');
      if (FORM_STATE._draft && FORM_STATE._draft.u && FORM_STATE._draft.safePrefill && !FORM_STATE.edit) {
        FORM_STATE.u = FORM_STATE._draft.u;
      }
      renderTransactionFields();
      if (FORM_STATE._draft) restoreFormDraft();
      if (typeof renderBuyDeliveryCard === 'function') renderBuyDeliveryCard();
      renderTwoSidedCard();
      if (typeof renderExtraLinesSection === 'function') renderExtraLinesSection();
      updateTopPersonCard();
      if (FORM_STATE._draft) {
        if (FORM_STATE.duo) refreshTwoSidedCalculations();
        const keepSafeDraft = FORM_STATE._draft.safePrefill && !FORM_STATE.multiGold && !byId('fw');
        if (!keepSafeDraft) delete FORM_STATE._draft;
      }
      if (typeof updateTransferFlowBanner === 'function') updateTransferFlowBanner();
      if (typeof syncFormDateGuardUi === 'function') syncFormDateGuardUi();
      if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
    }
  }
  if (ACTIVE_VIEW === 'newperson') {
    updateNewPersonDuplicateHint();
    const focusEl = NEW_PERSON_FORM.role === 'lab' ? byId('np_biz') : byId('np_fn');
    if (focusEl && !NEW_PERSON_FORM.editId && !focusEl.value) focusEl.focus();
  }
  if (ACTIVE_VIEW === 'newshop') {
    updateShopDuplicateHint();
    if (byId('sh_name') && !SHOP_FORM.name) byId('sh_name').focus();
  }
  if (ACTIVE_VIEW === 'openbal') {
    initOpeningBalanceView();
  }
  if (ACTIVE_VIEW === 'people') filterPeopleViewList();
  if (ACTIVE_VIEW === 'safe' && SAFE_TAB === 'melted' && (typeof SAFE_MELTED_SECTION === 'undefined' || SAFE_MELTED_SECTION === 'finder') && typeof runSafeCombinationFinder === 'function') {
    runSafeCombinationFinder();
  }
  const isToolsHubActive = (typeof REPORT_HUB !== 'undefined' && REPORT_HUB === 'tools');
  if (ACTIVE_VIEW === 'rep' && !isToolsHubActive && REPORT_TAB === 'search') {
    renderSearchResults();
  }
  if (ACTIVE_VIEW === 'rep' && !isToolsHubActive && REPORT_TAB === 'recon') {
    const icIrr = LEDGER_STATE.meta && LEDGER_STATE.meta.initCap ? LEDGER_STATE.meta.initCap.irr : 0;
    if (icIrr > 0 && byId('rc_init_irr')) setMoneyInputRial(byId('rc_init_irr'), icIrr);
  }
  if ((ACTIVE_VIEW === 'tools' || (ACTIVE_VIEW === 'rep' && typeof REPORT_HUB !== 'undefined' && REPORT_HUB === 'tools')) && typeof initToolsView === 'function') {
    initToolsView();
  }
  if (ACTIVE_VIEW === 'set' && SETTINGS_TAB === 'rates') {
    LEDGER_STATE.units.forEach(u => {
      const e = byId('rt_' + u[0]);
      if (e && LEDGER_STATE.rt[u[0]]) setMoneyInputRial(e, LEDGER_STATE.rt[u[0]]);
    });
  }
  if (ACTIVE_VIEW === 'set' && SETTINGS_TAB === 'update') {
    requestHostUpdateInfo();
  }
  syncWithHost();
  syncHostNavDepth();
  syncHostDirtyState();
}

function hasUnsavedFormChanges() {
  if (typeof HOST_UPDATE_APPLYING !== 'undefined' && HOST_UPDATE_APPLYING) return false;
  const hasVal = id => {
    const el = byId(id);
    if (!el) return false;
    if (el.dataset && +el.dataset.r > 0) return true;
    return String(el.value || '').trim().length > 0;
  };
  if (ACTIVE_VIEW === 'form' && (FORM_STATE.step === 2 || FORM_STATE.edit)) {
    if (FORM_STATE.edit || FORM_STATE.duo || FORM_STATE.goldCoin) return true;
    if (Array.isArray(FORM_STATE.extraLines) && FORM_STATE.extraLines.length > 0) {
      if (FORM_STATE.extraLines.some(it => {
        if (!it) return false;
        return (+it.amtR > 0 || +it.totR > 0 || String(it.qStr || '').trim().length > 0 || String(it.ln || '').trim().length > 0 || String(it.b || '').trim().length > 0 || String(it.ck || '').trim().length > 0);
      })) return true;
    }
    if (typeof isMultiIrrMode === 'function' && isMultiIrrMode() && Array.isArray(FORM_STATE.multiItems)) {
      if (FORM_STATE.multiItems.some((it, i) => {
        const qEl = byId('mi_q_' + i), bEl = byId('mi_b_' + i), ckEl = byId('mi_ck_' + i), cdEl = byId('mi_cd_' + i);
        const amt = qEl ? (+qEl.dataset.r || 0) : (+it.amtR || 0);
        const over = qEl ? qEl.dataset.overMax === '1' : !!it.overMax;
        const bVal = bEl ? String(bEl.value || '').trim() : String(it.b || '').trim();
        const ckVal = ckEl ? String(ckEl.value || '').trim() : String(it.ck || '').trim();
        const cdVal = cdEl ? String(cdEl.value || '').trim() : String(it.cd || '').trim();
        return amt > 0 || over || bVal.length > 0 || ckVal.length > 0 || cdVal.length > 0;
      })) return true;
    }
    if (typeof isMultiTrMode === 'function' && isMultiTrMode() && Array.isArray(FORM_STATE.multiTrItems)) {
      if (FORM_STATE.multiTrItems.some((it, i) => {
        const qEl = byId('mtr_q_' + i), bEl = byId('mtr_b_' + i);
        const valOk = it.u === 'irr'
          ? (qEl ? (+qEl.dataset.r > 0 || qEl.dataset.overMax === '1') : (+it.amtR > 0 || !!it.overMax))
          : (qEl ? String(qEl.value || '').trim().length > 0 : String(it.qStr || '').trim().length > 0);
        const bVal = bEl ? String(bEl.value || '').trim() : String(it.b || '').trim();
        return valOk || bVal.length > 0;
      })) return true;
    }
    if (typeof isMultiGoldMode === 'function' && isMultiGoldMode() && Array.isArray(FORM_STATE.meltedPieces)) {
      if (FORM_STATE.meltedPieces.some((it, i) => {
        const wEl = byId('mg_w_' + i), stEl = byId('mg_st_' + i), kEl = byId('mg_k_' + i), labEl = byId('mg_lab_' + i);
        return (wEl ? wEl.value : it.w) || (stEl ? stEl.value : it.st) || (kEl ? kEl.value : it.k) || (labEl ? labEl.value : it.lab);
      })) return true;
    }
    if (FORM_STATE.pendAssay) return true;
    if (FORM_STATE.u === 'agb' && Array.isArray(FORM_STATE.silverBars)) {
      if (FORM_STATE.silverBars.some((it, i) => {
        const cEl = byId('sb_c_' + i), wEl = byId('sb_w_' + i), brEl = byId('sb_br_' + i);
        const c = cEl ? String(cEl.value || '').trim() : String(it.c || '').trim();
        const w = wEl ? String(wEl.value || '').trim() : String(it.w || '').trim();
        const br = brEl ? String(brEl.value || '').trim() : String(it.br || '').trim();
        if (i === 0 && FORM_STATE.silverBars.length === 1 && !c && toLatinDigits(w) === '250' && !br) return false;
        return !!(c || br || (w && toLatinDigits(w) !== '250'));
      })) return true;
    }
    const agKEl = byId('ag_k');
    const agKVal = agKEl ? toLatinDigits(String(agKEl.value || '').trim()) : toLatinDigits(String(FORM_STATE.ag_k || '').trim());
    if (agKVal && agKVal !== '999') return true;
    return ['fq', 'fw', 'tot', 'mz', 'grt', 'rt', 'fck', 'nt', 'fb', 'fp_party', 'duo_pf_pct', 'duo_pf_amt', 'duo_tot2'].some(hasVal);
  }
  if (ACTIVE_VIEW === 'newperson') {
    return ['np_fn', 'np_ln', 'np_biz', 'np_ph', 'np_nc', 'np_note'].some(hasVal);
  }
  if (ACTIVE_VIEW === 'openbal') {
    if (OPENING_BAL_FORM && Array.isArray(OPENING_BAL_FORM.items) && OPENING_BAL_FORM.items.length > 0) return true;
    return ['ob_fw', 'ob_fq', 'ob_nt'].some(hasVal);
  }
  if (ACTIVE_VIEW === 'newshop') {
    return ['sh_name', 'sh_addr', 'sh_phone', 'sh_note'].some(hasVal);
  }
  return false;
}

function syncHostDirtyState() {
  const dirty = hasUnsavedFormChanges();
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'gl:dirty-sync', dirty }, window.location.origin);
    }
  } catch (e) {}
  return dirty;
}

function renderStorageWarningBanner() {
  const e = byId('bn');
  if (!e) return;
  e.style.display = STORAGE_FULL ? 'block' : 'none';
  e.innerHTML = STORAGE_FULL ? 'هشدار: اطلاعات ذخیره نمی‌شود (حافظه مرورگر پر است یا ذخیره‌سازی بسته است). همین حالا پشتیبان بگیرید. <button class="sm" onclick="downloadShopBackup()">دانلود پشتیبان</button>' : '';
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const all = Array.from(queryAll('.mo'));
  if (!all.length || all[all.length - 1]._noBack) return;
  e.preventDefault();
  goBackOneStep(true);
});

function initTouchGestures() {
  const root = byId('m');
  if (!root) return;
  let sw = null;
  const THRESHOLD = 72;

  const getTabTrack = () => {
    if (ACTIVE_VIEW === 'people') return { list: ['list', 'search'], get: () => PEOPLE_VIEW_MODE, set: v => { PEOPLE_VIEW_MODE = v; } };
    if (ACTIVE_VIEW === 'safe') return { list: ['overview', 'melted', 'coin', 'bullion', 'misc', 'silver', 'fx', 'cash'], get: () => SAFE_TAB, set: v => { SAFE_TAB = v; } };
    if (ACTIVE_VIEW === 'person') return { list: ['ops', 'ob', 'tx', 'tools'], get: () => PERSON_TAB, set: v => { PERSON_TAB = v; } };
    if (ACTIVE_VIEW === 'stmt') return STMT_TAB_BALANCE_ONLY ? null : { list: ['debtors', 'creditors'], get: () => STATEMENT_TAB, set: v => { STATEMENT_TAB = v; } };
    if (ACTIVE_VIEW === 'bak') return { list: ['save', 'restore', 'storage'], get: () => BACKUP_TAB, set: v => { BACKUP_TAB = v; } };
    if (ACTIVE_VIEW === 'set') return { list: ['general', 'shops', 'rates', 'bak', 'update'], get: () => SETTINGS_TAB, set: v => { SETTINGS_TAB = v; } };
    if (ACTIVE_VIEW === 'rep') {
      if (typeof REPORT_HUB !== 'undefined' && REPORT_HUB === 'tools' && typeof TOOLS_REGISTRY !== 'undefined') {
        return { list: TOOLS_REGISTRY.map(t => t.id), get: () => TOOLS_TAB, set: v => { TOOLS_TAB = v; } };
      }
      return { list: ['per', 'daily', 'recon', 'fin', 'search', 'pos', 'exp', 'close', 'chq', 'log'], get: () => REPORT_TAB, set: v => { REPORT_TAB = v; } };
    }
    if (ACTIVE_VIEW === 'tools' && typeof TOOLS_REGISTRY !== 'undefined' && TOOLS_REGISTRY.length > 1) return { list: TOOLS_REGISTRY.map(t => t.id), get: () => TOOLS_TAB, set: v => { TOOLS_TAB = v; } };
    return null;
  };

  const resetCard = (el, slot) => {
    if (el) {
      el.classList.remove('swiping', 'sw-dir-l', 'sw-dir-r', 'sw-act-l', 'sw-act-r', 'sw-danger');
      el.style.transform = '';
    }
    if (slot) {
      slot.classList.remove('swiping', 'sw-dir-l', 'sw-dir-r', 'sw-act-l', 'sw-act-r', 'sw-danger');
    }
  };

  root.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) return;
    const targetEl = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
    if (!targetEl) return;
    if (targetEl.closest('input, textarea, select, button, label.btn, .cards.seg, .tbl-wrap, .safe-tabs, .safe-subnav, .subtabs')) return;
    const t = e.touches[0];
    const card = targetEl.closest('.swipe-card');
    const slot = card ? card.closest('.swipe-slot') : null;
    sw = {
      sx: t.clientX,
      sy: t.clientY,
      dx: 0,
      dy: 0,
      card,
      slot,
      mode: card ? 'pending-card' : 'pending-tab',
      buzzed: false
    };
  }, { passive: true });

  root.addEventListener('touchmove', e => {
    if (!sw || e.touches.length !== 1) return;
    const t = e.touches[0];
    sw.dx = t.clientX - sw.sx;
    sw.dy = t.clientY - sw.sy;

    if (sw.mode === 'pending-card' || sw.mode === 'pending-tab') {
      if (Math.abs(sw.dy) > 12 && Math.abs(sw.dy) >= Math.abs(sw.dx)) {
        sw = null;
        return;
      }
      const ratio = sw.mode === 'pending-card' ? 1.35 : 1.7;
      if (Math.abs(sw.dx) > 14 && Math.abs(sw.dx) > Math.abs(sw.dy) * ratio) {
        sw.mode = sw.mode === 'pending-card' ? 'card' : 'tab';
        if (sw.mode === 'card' && sw.card) {
          sw.card.classList.add('swiping');
          if (sw.slot) sw.slot.classList.add('swiping');
        }
      } else {
        return;
      }
    }

    if (sw.mode === 'card' && sw.card) {
      const clamped = Math.max(-108, Math.min(108, sw.dx));
      sw.card.style.transform = `translateX(${clamped}px)`;
      const hasDirL = clamped < -10;
      const hasDirR = clamped > 10;
      const isLeft = clamped <= -THRESHOLD;
      const isRight = clamped >= THRESHOLD;
      const isDanger = sw.card.hasAttribute('data-txid') && sw.card.getAttribute('data-srch') !== '1';
      const targetEl = sw.slot || sw.card;
      targetEl.classList.toggle('sw-dir-l', hasDirL);
      targetEl.classList.toggle('sw-dir-r', hasDirR);
      targetEl.classList.toggle('sw-act-l', isLeft);
      targetEl.classList.toggle('sw-act-r', isRight);
      targetEl.classList.toggle('sw-danger', hasDirR && isDanger);
      if (sw.slot && sw.card !== sw.slot) {
        sw.card.classList.toggle('sw-act-l', isLeft);
        sw.card.classList.toggle('sw-act-r', isRight);
        sw.card.classList.toggle('sw-danger', hasDirR && isDanger);
      }
      if ((isLeft || isRight) && !sw.buzzed) {
        sw.buzzed = true;
        try { if (navigator.vibrate) navigator.vibrate(10); } catch (x) {}
      } else if (!isLeft && !isRight) {
        sw.buzzed = false;
      }
    }
  }, { passive: true });

  const endSwipe = () => {
    if (!sw) return;
    const cur = sw;
    sw = null;
    if (cur.mode === 'card' && cur.card) {
      const card = cur.card;
      const dx = cur.dx;
      resetCard(card, cur.slot);
      if (Math.abs(dx) < THRESHOLD) return;
      if (card.hasAttribute('data-txid')) {
        const id = +card.getAttribute('data-txid');
        const pid = +card.getAttribute('data-pid');
        const canE = card.getAttribute('data-editable') === '1';
        const isSrch = card.getAttribute('data-srch') === '1';
        const isVoid = card.getAttribute('data-void') === '1';
        if (isSrch) {
          if (dx < 0) navigateTo('person', pid);
          else if (canE) editTransaction(id);
          else if (!isVoid) editTransactionDateAndNote(id);
          else toggleVoidTransaction(id);
        } else if (isVoid) {
          if (dx < 0) toggleVoidTransaction(id);
          else permanentlyDeleteTransaction(id);
        } else {
          if (dx < 0) {
            if (canE) editTransaction(id);
            else editTransactionDateAndNote(id);
          } else {
            toggleVoidTransaction(id);
          }
        }
      } else if (card.hasAttribute('data-pid')) {
        const pid = +card.getAttribute('data-pid');
        if (dx < 0) navigateTo('person', pid);
        else openPersonStatement(pid);
      }
      return;
    }

    if (cur.mode === 'tab' && Math.abs(cur.dx) > 80 && Math.abs(cur.dy) < 55) {
      const tr = getTabTrack();
      if (!tr) return;
      const idx = tr.list.indexOf(tr.get());
      if (idx < 0) return;
      const nextIdx = cur.dx > 0 ? idx + 1 : idx - 1;
      if (nextIdx >= 0 && nextIdx < tr.list.length) {
        tr.set(tr.list[nextIdx]);
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (x) {}
        renderApp();
      }
    }
  };

  root.addEventListener('touchend', endSwipe, { passive: true });
  root.addEventListener('touchcancel', () => {
    if (sw) resetCard(sw.card, sw.slot);
    sw = null;
  }, { passive: true });
}

setInterval(() => {
  if (typeof ACTIVE_VIEW !== 'undefined' && ACTIVE_VIEW === 'home') {
    const now = Date.now();
    const ht = byId('home_time'), hd = byId('home_date');
    if (ht) ht.textContent = toPersianDigits(formatTimeHm(now));
    if (hd) hd.textContent = formatJalaliFull(now);
  }
}, 15000);

document.addEventListener('input', () => syncHostDirtyState(), true);
document.addEventListener('change', () => syncHostDirtyState(), true);
window.addEventListener('beforeunload', e => {
  if (hasUnsavedFormChanges()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

let syncMobileKeyboardViewport = () => {};
function initMobileKeyboardAwareLayout() {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !document.body) return;
  const isEditable = el => {
    if (!el || !el.tagName) return false;
    const tag = el.tagName.toUpperCase();
    if (tag === 'TEXTAREA') return !el.readOnly && !el.disabled;
    if (tag === 'INPUT') {
      const tp = String(el.type || 'text').toLowerCase();
      if (['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color', 'hidden'].includes(tp)) return false;
      return !el.readOnly && !el.disabled;
    }
    return false;
  };
  let blurTimer = 0;
  let tapGuardUntil = 0;

  const syncViewport = force => {
    const vv = window.visualViewport;
    const activeEditable = isEditable(document.activeElement);
    const vvHeight = vv && vv.height ? Math.round(vv.height) : window.innerHeight;
    const vvTop = vv && typeof vv.offsetTop === 'number' ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    const shrunk = vv && window.innerHeight > 0 && vv.height < window.innerHeight * 0.85;
    const narrow = window.innerWidth <= 900;
    const kbdOpen = shrunk || (narrow && activeEditable);

    // جلوگیری از پرش دکمه‌ها زیر انگشت کاربر هنگام زدن دکمه ثبت/افزودن بلافاصله بعد از تایپ
    if (!force && !kbdOpen && document.body.classList.contains('kbd-open') && Date.now() < tapGuardUntil) {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(() => syncViewport(true), Math.max(80, tapGuardUntil - Date.now() + 20));
      return;
    }

    document.body.classList.toggle('kbd-open', !!kbdOpen);
    if (kbdOpen && vvHeight > 160) {
      document.documentElement.style.setProperty('--vvh', vvHeight + 'px');
      document.documentElement.style.setProperty('--vv-top', vvTop + 'px');
    } else {
      document.documentElement.style.removeProperty('--vvh');
      document.documentElement.style.removeProperty('--vv-top');
    }
  };
  syncMobileKeyboardViewport = () => syncViewport(true);

  const armTapGuard = e => {
    const t = e && e.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('button, label.btn, [role="button"], a')) {
      tapGuardUntil = Date.now() + 380;
    }
  };
  document.addEventListener('pointerdown', armTapGuard, true);
  document.addEventListener('touchstart', armTapGuard, { capture: true, passive: true });

  document.addEventListener('focusin', e => {
    clearTimeout(blurTimer);
    syncViewport(true);
    if (isEditable(e.target)) {
      setTimeout(() => {
        syncViewport(true);
        try { e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (x) {}
      }, 140);
    }
  }, true);
  document.addEventListener('focusout', () => {
    clearTimeout(blurTimer);
    const delay = Date.now() < tapGuardUntil ? Math.max(220, tapGuardUntil - Date.now() + 30) : 140;
    blurTimer = setTimeout(() => syncViewport(false), delay);
  }, true);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => syncViewport(false));
    window.visualViewport.addEventListener('scroll', () => syncViewport(false));
  }
  window.addEventListener('resize', () => syncViewport(false));
}

let PRIVACY_MODE = false;
function applyPrivacyModeUi() {
  if (typeof document === 'undefined' || !document.body) return;
  document.body.classList.toggle('privacy-mode', !!PRIVACY_MODE);
  const btn = byId('privacy-btn');
  if (btn) {
    btn.classList.toggle('on', !!PRIVACY_MODE);
    btn.setAttribute('aria-pressed', PRIVACY_MODE ? 'true' : 'false');
    btn.setAttribute('title', PRIVACY_MODE ? 'حالت حریم خصوصی فعال است (برای نمایش اعداد لمس کنید)' : 'حالت حریم خصوصی (مخفی‌سازی اعداد مغازه در حضور مشتری)');
  }
}
function togglePrivacyMode(forceVal) {
  PRIVACY_MODE = typeof forceVal === 'boolean' ? forceVal : !PRIVACY_MODE;
  try { sessionStorage.setItem('goldledger.privacy', PRIVACY_MODE ? '1' : '0'); } catch (e) {}
  applyPrivacyModeUi();
  if (typeof toast === 'function') {
    toast(PRIVACY_MODE ? 'حالت حریم خصوصی فعال شد (اعداد داخلی مغازه مخفی شدند)' : 'حالت حریم خصوصی غیرفعال شد', PRIVACY_MODE ? 'w' : '');
  }
}
function initPrivacyMode() {
  try { PRIVACY_MODE = sessionStorage.getItem('goldledger.privacy') === '1'; } catch (e) { PRIVACY_MODE = false; }
  applyPrivacyModeUi();
}

registerStandaloneNavListener();
initTouchGestures();
initMobileKeyboardAwareLayout();
initPrivacyMode();
Promise.resolve(bootApp()).catch(() => { try { startLocalStorageMode(); } catch (e) {} });
