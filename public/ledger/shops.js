// ================= مدیریت مغازه‌ها (کاملاً ایزوله و مستقل) =================
let SHOP_FORM = { editId: '', name: '', addr: '', phone: '', note: '', ret: 'set' };

function buildShopCardHtml(s, inModal) {
  const act = s.id === ACTIVE_SHOP_ID;
  const infoParts = [];
  if (s.addr) infoParts.push(`<span>آدرس: ${escapeHtml(s.addr)}</span>`);
  if (s.phone) infoParts.push(`<span>تلفن: <span class="num">${escapeHtml(s.phone)}</span></span>`);
  if (s.note) infoParts.push(`<span>توضیح: ${escapeHtml(s.note)}</span>`);
  if (!infoParts.length) infoParts.push(`<span>ثبت‌شده در ${formatJalaliIso(s.created || Date.now())}</span>`);

  const swAttr = inModal ? `data-sw="${escapeHtml(s.id)}"` : `onclick="switchActiveShop('${escapeHtml(s.id)}')"`;
  const edAttr = inModal ? `data-ed="${escapeHtml(s.id)}"` : `onclick="openShopForm('${escapeHtml(s.id)}','set')"`;
  const dlAttr = inModal ? `data-dl="${escapeHtml(s.id)}"` : `onclick="deleteShop('${escapeHtml(s.id)}')"`;

  return `<div class="shop-card${act ? ' act' : ''}">
    <div class="shop-card-top">
      <div class="shop-card-title">${escapeHtml(s.name)}</div>
      ${act ? '<span class="shop-act-mark">مغازه فعال</span>' : '<small>غیرفعال</small>'}
    </div>
    <div class="shop-card-info">${infoParts.join('')}</div>
    <div class="shop-card-acts">
      ${act ? '' : `<button type="button" class="pri sm" ${swAttr}>انتخاب و ورود به مغازه</button>`}
      <button type="button" class="sm" ${edAttr}>ویرایش مشخصات</button>
      ${SHOPS_REGISTRY.shops.length > 1 ? `<button type="button" class="sm bad" ${dlAttr}>حذف</button>` : ''}
    </div>
  </div>`;
}

function openShopForm(editId, ret) {
  const ex = editId ? SHOPS_REGISTRY.shops.find(x => x.id === editId) : null;
  if (ACTIVE_VIEW !== 'newshop') {
    NAV_STACK.push(snapshotNavEntry(['form', 'newperson', 'newshop', 'openbal'].includes(ACTIVE_VIEW)));
  }
  ACTIVE_VIEW = 'newshop';
  SHOP_FORM = {
    editId: ex ? ex.id : '',
    name: ex ? ex.name : '',
    addr: ex ? (ex.addr || '') : '',
    phone: ex ? (ex.phone || '') : '',
    note: ex ? (ex.note || '') : '',
    ret: ret || 'set'
  };
  renderApp();
  window.scrollTo(0, 0);
}

function updateShopDuplicateHint() {
  const h = byId('sh_hint'), nEl = byId('sh_name');
  if (!h || !nEl) return;
  const v = nEl.value.trim();
  if (!v) { h.innerHTML = ''; return; }
  const dup = SHOPS_REGISTRY.shops.find(x => normalizeSearchText(x.name) === normalizeSearchText(v) && x.id !== SHOP_FORM.editId);
  h.innerHTML = dup ? `<small class="c">مغازه‌ای با نام «${escapeHtml(dup.name)}» از قبل وجود دارد.</small>` : '';
}

function cancelShopForm(fromHardwareBack) {
  if (fromHardwareBack && NAV_STACK.length) {
    restoreNavSnapshot(NAV_STACK.pop());
    return;
  }
  if (SHOP_FORM.ret === 'set') {
    SETTINGS_TAB = 'shops';
    return navigateTo('set', 0, { commit: true });
  }
  navigateTo('home', 0, { commit: true });
}

let SHOP_SUBMIT_LOCK = 0;
async function submitShopForm() {
  if (SHOP_SUBMIT_LOCK) return;
  SHOP_SUBMIT_LOCK = 1;
  try {
    const name = sanitizeShopText(byId('sh_name') ? byId('sh_name').value : SHOP_FORM.name, 50);
    const addr = sanitizeShopText(byId('sh_addr') ? byId('sh_addr').value : SHOP_FORM.addr, 140);
    const phone = sanitizeShopText(byId('sh_phone') ? byId('sh_phone').value : SHOP_FORM.phone, 40);
    const note = sanitizeShopText(byId('sh_note') ? byId('sh_note').value : SHOP_FORM.note, 140);
    if (!name) {
      if (byId('sh_name')) byId('sh_name').focus();
      return showAlert('نام مغازه را وارد کنید.');
    }
    if (SHOPS_REGISTRY.shops.some(x => x.id !== SHOP_FORM.editId && normalizeSearchText(x.name) === normalizeSearchText(name))) {
      return showAlert('مغازه‌ای با این نام از قبل وجود دارد.');
    }

    if (SHOP_FORM.editId) {
      const sh = SHOPS_REGISTRY.shops.find(x => x.id === SHOP_FORM.editId);
      if (!sh) return cancelShopForm();
      sh.name = name;
      if (addr) sh.addr = addr; else delete sh.addr;
      if (phone) sh.phone = phone; else delete sh.phone;
      if (note) sh.note = note; else delete sh.note;
      saveShopsRegistry();
      updateHeaderShopLabel();
      SETTINGS_TAB = 'shops';
      navigateTo(SHOP_FORM.ret === 'home' ? 'home' : 'set', 0, { commit: true });
      return;
    }

    const id = 's_' + generateUid();
    const obj = { id, name, created: Date.now() };
    if (addr) obj.addr = addr;
    if (phone) obj.phone = phone;
    if (note) obj.note = note;
    SHOPS_REGISTRY.shops.push(obj);
    saveShopsRegistry();
    const retView = SHOP_FORM.ret === 'set' ? 'set' : 'home';
    if (retView === 'set') SETTINGS_TAB = 'shops';
    await switchActiveShop(id, retView);
    await showAlert(`✔ مغازه «${name}» ساخته و به‌عنوان مغازه فعال انتخاب شد.`);
  } finally {
    SHOP_SUBMIT_LOCK = 0;
  }
}

function renderShopFormView() {
  const isEd = !!SHOP_FORM.editId;
  return `<div class="mob-pane">
    <div class="top"><button class="sm" onclick="goBackOneStep(false)">بازگشت</button><h2>${isEd ? 'ویرایش مشخصات مغازه' : 'ساخت مغازه جدید'}</h2></div>
    <div class="mob-scroll">
      <div class="form-grid">
        <div class="card">
          <div class="lbl">اطلاعات مغازه</div>
          ${renderTextFieldHtml('sh_name', 'نام مغازه یا شعبه *', `value="${escapeHtml(SHOP_FORM.name)}" placeholder="مثلاً گالری طلای زرین / شعبه بازار" oninput="SHOP_FORM.name=this.value;updateShopDuplicateHint()"`, '')}
          <div id="sh_hint" style="margin:2px 0 6px"></div>
          ${renderTextFieldHtml('sh_addr', 'آدرس مغازه (اختیاری)', `value="${escapeHtml(SHOP_FORM.addr)}" placeholder="مثلاً بازار بزرگ، پاساژ …، پلاک ۱۲" oninput="SHOP_FORM.addr=this.value"`, '')}
          ${renderTextFieldHtml('sh_phone', 'شماره تماس (اختیاری)', `value="${escapeHtml(SHOP_FORM.phone)}" placeholder="مثلاً ۰۲۱۵۵۵۵ یا ۰۹۱۲…" oninput="SHOP_FORM.phone=this.value"`, '')}
          ${renderTextFieldHtml('sh_note', 'توضیح یا مشخصات (اختیاری)', `value="${escapeHtml(SHOP_FORM.note)}" placeholder="مثلاً حساب اصلی آبشده یا صندوق شعبه" oninput="SHOP_FORM.note=this.value"`, '')}
        </div>
        <div class="form-col-side">
          <div class="card">
            <div class="lbl">جداسازی کامل مغازه‌ها</div>
            <small class="hint">حساب، اشخاص، معاملات، چک‌ها و گزارش‌های هر مغازه کاملاً مستقل و بدون تداخل با سایر مغازه‌ها نگهداری می‌شود.</small>
          </div>
        </div>
      </div>
    </div>
    <div class="subbar">
      <div class="subbar-actions">
        <button type="button" class="pri wide" onclick="submitShopForm()">${isEd ? 'ذخیره تغییرات مغازه' : 'ثبت و ورود به مغازه جدید'}</button>
        <button type="button" class="bad wide" onclick="cancelShopForm(false)">انصراف</button>
      </div>
    </div>
  </div>`;
}

function resetShopSessionState(targetView) {
  LEDGER_STATE = null; RAW_STORAGE_DATA = null; STORAGE_FULL = false; CORRUPT_DATA_FLAG = 0; KNOWN_SAVED_REV = 0; MERGE_NOTICE_PENDING = 0; SAVE_PENDING = 0; ACTIVE_SAVE_LOOP = null;
  STATE_REV_GEN++;
  BALANCE_CACHE = { g: -1, m: {} };
  if (typeof PEOPLE_TX_INDEX_CACHE !== 'undefined') PEOPLE_TX_INDEX_CACHE = { g: -1, map: {} };
  NAV_STACK = [];
  ACTIVE_VIEW = targetView || 'home';
  ACTIVE_PERSON_ID = 0;
  FORM_STATE = {};
  if (typeof OPENING_BAL_FORM !== 'undefined') OPENING_BAL_FORM = { pid: 0, u: 'g', dir: 'd', items: [], ret: 'people', retForm: null, retKey: '', hasExisting: false };
  if (typeof NEW_PERSON_FORM !== 'undefined') NEW_PERSON_FORM = { editId: 0, role: 'customer', fn: '', ln: '', nc: '', ph: '', biz: '', note: '', obMode: 'zero', ret: 'people', retForm: null, retKey: '' };
  PEOPLE_VIEW_MODE = 'list';
  PEOPLE_QUERY = '';
  PEOPLE_SEARCH_FIELD = 'all';
  PEOPLE_ROLE_FILTER = 'all';
  PEOPLE_RECENT_FILTER = 'all';
  PEOPLE_SORT_MODE = 'recent';
  TX_PAGE_LIMIT = 40;
  TX_VOID_LIMIT = 40;
  CHECK_STATUS_TAB = 'open';
  REPORT_TAB = 'per';
  if (typeof PNL_FILTER !== 'undefined') PNL_FILTER = { preset: 'all', from: '', to: '', unit: 'all', status: 'all' };
  if (typeof PERSON_TAB !== 'undefined') PERSON_TAB = 'ops';
  if (typeof STATEMENT_TAB !== 'undefined') STATEMENT_TAB = 'debtors';
  if (typeof STMT_SELECTED_PID !== 'undefined') STMT_SELECTED_PID = 0;
  if (typeof STMT_PERSON_QUERY !== 'undefined') STMT_PERSON_QUERY = '';
  if (typeof BACKUP_TAB !== 'undefined') BACKUP_TAB = 'save';
  if (typeof FIN_REPORT_SCOPE !== 'undefined') FIN_REPORT_SCOPE = 'all';
  ACTIVE_REPORT_DOC = null;
  SETTINGS_EDIT_LOCK = { dv: false, cw: false };
  REPORT_PERIODS.rep = { k: 'day', a: null };
  REPORT_PERIODS.pst = { k: 'all', a: null };
  TX_SEARCH_FILTER = { name: '', doc: '', role: 'all', dateText: '', from: '', to: '', type: 'all', showVoid: false };
  if (typeof SAFE_TAB !== 'undefined') SAFE_TAB = 'overview';
  if (typeof SAFE_MELTED_SECTION !== 'undefined') SAFE_MELTED_SECTION = 'stock';
  if (typeof SAFE_MELTED_HIST_FILTER !== 'undefined') SAFE_MELTED_HIST_FILTER = 'all';
  if (typeof SAFE_COIN_SUB !== 'undefined') SAFE_COIN_SUB = 'all';
  if (typeof SAFE_SILVER_SUB !== 'undefined') SAFE_SILVER_SUB = 'all';
  if (typeof SAFE_MISC_SUB !== 'undefined') SAFE_MISC_SUB = 'stock';
  if (typeof SAFE_CASH_SUB !== 'undefined') SAFE_CASH_SUB = 'stock';
  if (typeof SAFE_SEARCH_Q !== 'undefined') SAFE_SEARCH_Q = '';
  if (typeof SAFE_ONLY_IN_STOCK !== 'undefined') SAFE_ONLY_IN_STOCK = true;
  if (typeof SAFE_FINDER_TARGET !== 'undefined') SAFE_FINDER_TARGET = '';
  if (typeof SAFE_FINDER_NO_OVER !== 'undefined') SAFE_FINDER_NO_OVER = false;
  if (typeof SAFE_LAST_COMBOS !== 'undefined') SAFE_LAST_COMBOS = [];
  if (typeof SAFE_UI_PIECES !== 'undefined') SAFE_UI_PIECES = [];
  if (typeof DAILY_RECON_DATE !== 'undefined') DAILY_RECON_DATE = '';
  if (typeof STATEMENT_BALANCE_ONLY !== 'undefined') STATEMENT_BALANCE_ONLY = false;
  if (typeof STMT_TAB_BALANCE_ONLY !== 'undefined') STMT_TAB_BALANCE_ONLY = false;
  if (typeof EXPORT_NONZERO_ONLY !== 'undefined') EXPORT_NONZERO_ONLY = false;
  if (typeof CALC_ACCORDION !== 'undefined') CALC_ACCORDION = { rt: false, dv: false, cw: false, cur: false, usr: false, test: false, arch: false };
}

let SHOP_SWITCH_LOCK = 0;
async function switchActiveShop(id, targetView) {
  if (!SHOPS_REGISTRY.shops.some(s => s.id === id)) return;
  const tv = targetView || 'home';
  if (id === ACTIVE_SHOP_ID) {
    if (ACTIVE_VIEW !== tv) navigateTo(tv, 0, { commit: true });
    return;
  }
  if (SHOP_SWITCH_LOCK) return;
  SHOP_SWITCH_LOCK = 1;
  try {
    await flushLedgerSaves();
    stopSyncListeners();
    if (ACTIVE_IDB) {
      try { ACTIVE_IDB.close(); } catch (e) {}
      ACTIVE_IDB = null;
    }
    resetShopSessionState(tv);

    ACTIVE_SHOP_ID = id;
    SHOPS_REGISTRY.activeId = id;
    saveShopsRegistry();
    await bootActiveShop();
    window.scrollTo(0, 0);
  } finally {
    SHOP_SWITCH_LOCK = 0;
  }
}

async function createShop(rawName) {
  const name = sanitizeShopText(rawName, 50);
  if (!name) return showAlert('نام مغازه را وارد کنید.');
  if (SHOPS_REGISTRY.shops.some(s => normalizeSearchText(s.name) === normalizeSearchText(name))) {
    return showAlert('مغازه‌ای با این نام از قبل وجود دارد.');
  }
  const id = 's_' + generateUid();
  SHOPS_REGISTRY.shops.push({ id, name, created: Date.now() });
  saveShopsRegistry();
  await switchActiveShop(id);
}

async function renameShop(id, rawName) {
  const s = SHOPS_REGISTRY.shops.find(x => x.id === id);
  if (!s) return;
  const name = sanitizeShopText(rawName, 50);
  if (!name || name === s.name) return;
  if (SHOPS_REGISTRY.shops.some(x => x.id !== id && normalizeSearchText(x.name) === normalizeSearchText(name))) {
    return showAlert('مغازه دیگری با این نام وجود دارد.');
  }
  s.name = name;
  saveShopsRegistry();
  updateHeaderShopLabel();
  renderApp();
}

let SHOP_DELETE_LOCK = 0;
async function deleteShop(id) {
  if (SHOP_DELETE_LOCK) return;
  SHOP_DELETE_LOCK = 1;
  try {
    if (SHOPS_REGISTRY.shops.length <= 1) return showAlert('حداقل یک مغازه باید باقی بماند.');
    const s = SHOPS_REGISTRY.shops.find(x => x.id === id);
    if (!s) return;
    if (!await showConfirm(`مغازه «${s.name}» و تمامی حساب‌ها، اشخاص و تراکنش‌های آن برای همیشه حذف شود؟\nاین عمل بر مغازه‌های دیگر هیچ اثری ندارد.`)) return;
    const check = ((await showPrompt(`برای تأیید حذف، نام مغازه را دقیقاً بنویسید:\n(${s.name})`, '')) || '').trim();
    if (check !== s.name) return showAlert('نام مطابقت نداشت؛ حذف انجام نشد.');

    const wasActive = id === ACTIVE_SHOP_ID;
    if (wasActive) {
      await flushLedgerSaves();
      stopSyncListeners();
      if (ACTIVE_IDB) { try { ACTIVE_IDB.close(); } catch (e) {} ACTIVE_IDB = null; }
    }
    try {
      localStorage.removeItem(getShopStorageKey(id));
      localStorage.removeItem(getShopBackupKey(id));
      localStorage.removeItem(getShopPreMigrationKey(id));
      localStorage.removeItem(getShopPreIdbKey(id));
      localStorage.removeItem(getShopCorruptKey(id));
      localStorage.removeItem(getShopShadowKey(id));
    } catch (e) {}
    try { if (window.indexedDB) indexedDB.deleteDatabase(getShopDbName(id)); } catch (e) {}

    SHOPS_REGISTRY.shops = SHOPS_REGISTRY.shops.filter(x => x.id !== id);
    if (wasActive) {
      const nextId = SHOPS_REGISTRY.shops[0].id;
      ACTIVE_SHOP_ID = nextId;
      SHOPS_REGISTRY.activeId = nextId;
      saveShopsRegistry();
      resetShopSessionState('home');
      await bootActiveShop();
    } else {
      saveShopsRegistry();
      renderApp();
    }
  } finally {
    SHOP_DELETE_LOCK = 0;
  }
}

function openShopModal() {
  const modal = document.createElement('div');
  modal.className = 'mo';
  const closeModal = () => {
    modal.remove();
    syncHostNavDepth();
  };
  modal._onBack = closeModal;
  const draw = () => {
    modal.innerHTML = `<div class="md">
      <div class="top" style="margin-bottom:6px"><h3 style="margin:0">انتخاب و مدیریت مغازه</h3><button type="button" class="sm" id="shm-x">بستن</button></div>
      <p class="hint" style="margin-bottom:10px">حساب، اشخاص، تراکنش‌ها، چک‌ها و سود و زیان هر مغازه کاملاً جداگانه ذخیره می‌شود.</p>
      <div id="shm-list" style="max-height:55vh;overflow-y:auto">${SHOPS_REGISTRY.shops.map(s => buildShopCardHtml(s, true)).join('')}</div>
      <div style="border-top:1px solid var(--bd);padding-top:10px;margin-top:8px">
        <button type="button" class="pri wide" id="shm-new-btn">+ افزودن مغازه جدید</button>
      </div>
    </div>`;

    modal.querySelector('#shm-x').onclick = closeModal;
    modal.querySelectorAll('[data-sw]').forEach(b => {
      b.onclick = async () => {
        const sid = b.getAttribute('data-sw');
        closeModal();
        await switchActiveShop(sid);
      };
    });
    modal.querySelectorAll('[data-ed]').forEach(b => {
      b.onclick = () => {
        const sid = b.getAttribute('data-ed');
        closeModal();
        openShopForm(sid, 'home');
      };
    });
    modal.querySelectorAll('[data-dl]').forEach(b => {
      b.onclick = async () => {
        const sid = b.getAttribute('data-dl');
        closeModal();
        await deleteShop(sid);
      };
    });
    modal.querySelector('#shm-new-btn').onclick = () => {
      closeModal();
      openShopForm(null, 'home');
    };
  };
  document.body.appendChild(modal);
  draw();
  syncHostNavDepth();
}
