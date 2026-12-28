// ================= بخش ابزارها و محاسبه‌گرهای تخصصی طلافروشی =================
let REPORT_HUB = 'reports'; // 'reports' | 'tools'
let TOOLS_TAB = 'eq750';
let TOOLS_PENDING_AUTO_FOCUS = false;
let EQ750_CALC_ITEMS = null;
let EQ750_LOADED_SHOP_ID = '';
let EQ750_UNDO_STACK = [];
let EQ750_EDIT_IDX = -1;
let EQ750_INLINE_MSG = '';
let EQ750_INLINE_TONE = '';
let EQ750_LAST_ADDED_ID = 0;
let EQ750_NEXT_ID = 1;

// وضعیت سایر ابزارها
function makeDefaultAlloyState() {
  return {
    mode: 'adjust', // 'adjust' | 'mix'
    w: '',
    k: '',
    targetK: '750',
    addK: '999',
    diluteK: '0',
    mixRows: [{ w: '', k: '' }, { w: '', k: '' }]
  };
}
function makeDefaultJewelryState() {
  return {
    w: '',
    k: '750',
    rateR: 0, // ریال به ازای هر گرم ۷۵۰
    wageMode: 'pct', // 'pct' | 'per_g' | 'fixed'
    wagePct: '12',
    wageAmtR: 0,
    profitPct: '7',
    taxPct: '10',
    taxBase: 'wp' // 'wp' = فقط اجرت و سود | 'all' = کل فاکتور
  };
}
function makeDefaultConvState() {
  return {
    mzR: 0, // مظنه (ریال)
    usdR: 0,
    eurR: 0,
    aedR: 0,
    amt: '1',
    fromU: 'g750'
  };
}
function makeDefaultDiffState() {
  return {
    w1: '',
    k1: '750',
    w2: '',
    k2: '750',
    settleK: '750',
    rateR: 0 // ریال به ازای هر گرم ۷۵۰
  };
}
let ALLOY_STATE = makeDefaultAlloyState();
let JEWELRY_STATE = makeDefaultJewelryState();
let CONV_STATE = makeDefaultConvState();
let DIFF_STATE = makeDefaultDiffState();


// ---------------- ابزار مشترک نمایش وزن / عیار / پول ----------------
function formatEq750Weight(v) {
  return Number(v || 0).toLocaleString('fa-IR', {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3
  });
}

function formatEq750Purity(v) {
  const n = Number(v || 0);
  return n.toLocaleString('fa-IR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  });
}

function formatEq750InputValue(v) {
  const s = String(v == null ? '' : v);
  if (!s) return '';
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function formatToolMoneyRial(rialVal) {
  const r = Number(rialVal) || 0;
  if (typeof formatUnitAmount === 'function') return formatUnitAmount(Math.round(r), 'irr');
  const isToman = LEDGER_STATE && LEDGER_STATE.cur === 'irt';
  const v = isToman ? Math.round(r / 10) : Math.round(r);
  return v.toLocaleString('fa-IR') + (isToman ? ' تومان' : ' ریال');
}

function getShopGram750RateRial() {
  const rt = (LEDGER_STATE && LEDGER_STATE.rt) || {};
  if (+rt.gm > 0) return Math.round(+rt.gm);
  if (+rt.g > 0) {
    const dv = typeof getMizanDivisor === 'function' ? getMizanDivisor() : DEFAULT_MIZAN_DIVISOR;
    return Math.round(+rt.g / dv);
  }
  return 0;
}

function getShopMazanehRateRial() {
  const rt = (LEDGER_STATE && LEDGER_STATE.rt) || {};
  if (+rt.g > 0) return Math.round(+rt.g);
  if (+rt.gm > 0) {
    const dv = typeof getMizanDivisor === 'function' ? getMizanDivisor() : DEFAULT_MIZAN_DIVISOR;
    return Math.round(+rt.gm * dv);
  }
  return 0;
}

function copyToolText(txt, okMsg) {
  if (!txt) return;
  const done = () => {
    if (typeof toast === 'function') toast(okMsg || 'کپی شد', 'ok');
  };
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(txt).then(done).catch(() => fallbackCopyEq750Text(txt, done));
    return;
  }
  fallbackCopyEq750Text(txt, done);
}

function fallbackCopyEq750Text(txt, onDone) {
  try {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    if (onDone) onDone();
  } catch (e) {
    setEq750Message('امکان کپی خودکار در این مرورگر نیست.', 'err');
  }
}

function readToolMoneyInputRial(el) {
  if (!el) return 0;
  if (el.dataset && +el.dataset.r > 0) return Math.round(+el.dataset.r);
  const raw = parseNumber(el.value);
  if (!(raw > 0)) return 0;
  const f = typeof getCurrencyFactor === 'function' ? getCurrencyFactor() : 10;
  return Math.round(raw * f);
}

// ---------------- ۱) معادل ۷۵۰ آبشده (ورود سریع + ارسال یک‌لمسی) ----------------
function getActiveEq750StorageKey() {
  if (typeof getShopEq750Key === 'function') return getShopEq750Key();
  const sid = (typeof ACTIVE_SHOP_ID !== 'undefined' && ACTIVE_SHOP_ID) ? ACTIVE_SHOP_ID : 'default';
  return sid === 'default' ? 'goldledger.tools.eq750' : ('goldledger.tools.eq750.' + sid);
}

function resetToolsSessionState() {
  REPORT_HUB = 'reports';
  TOOLS_TAB = 'eq750';
  TOOLS_PENDING_AUTO_FOCUS = false;
  EQ750_CALC_ITEMS = null;
  EQ750_LOADED_SHOP_ID = '';
  EQ750_UNDO_STACK = [];
  EQ750_EDIT_IDX = -1;
  EQ750_INLINE_MSG = '';
  EQ750_INLINE_TONE = '';
  EQ750_LAST_ADDED_ID = 0;
  EQ750_NEXT_ID = 1;
  ALLOY_STATE = makeDefaultAlloyState();
  JEWELRY_STATE = makeDefaultJewelryState();
  CONV_STATE = makeDefaultConvState();
  DIFF_STATE = makeDefaultDiffState();
  if (typeof MELT_CALC_STATE !== 'undefined') {
    MELT_CALC_STATE = { sent: [{ w: '', k: '' }], recvW: '', recvK: '' };
  }
}

function loadEq750Items() {
  const curShopId = (typeof ACTIVE_SHOP_ID !== 'undefined' && ACTIVE_SHOP_ID) ? ACTIVE_SHOP_ID : 'default';
  if (Array.isArray(EQ750_CALC_ITEMS) && EQ750_LOADED_SHOP_ID === curShopId) return EQ750_CALC_ITEMS;
  EQ750_CALC_ITEMS = [];
  EQ750_LOADED_SHOP_ID = curShopId;
  EQ750_NEXT_ID = 1;
  try {
    const raw = localStorage.getItem(getActiveEq750StorageKey());
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        EQ750_CALC_ITEMS = parsed
          .map((it, idx) => ({
            id: Number(it && it.id) > 0 ? Number(it.id) : (idx + 1),
            w: Number(it && it.w),
            k: Number(it && it.k)
          }))
          .filter(it => Number.isFinite(it.w) && it.w > 0 && Number.isFinite(it.k) && it.k > 0 && it.k <= 1000);
        EQ750_NEXT_ID = EQ750_CALC_ITEMS.reduce((mx, it) => Math.max(mx, it.id), 0) + 1;
      }
    }
  } catch (e) {
    EQ750_CALC_ITEMS = [];
  }
  return EQ750_CALC_ITEMS;
}

function saveEq750Items() {
  try {
    localStorage.setItem(getActiveEq750StorageKey(), JSON.stringify(loadEq750Items()));
  } catch (e) {}
}

function pushEq750UndoSnapshot() {
  const snapshot = loadEq750Items().map(it => ({ id: it.id, w: it.w, k: it.k }));
  EQ750_UNDO_STACK.push(snapshot);
  if (EQ750_UNDO_STACK.length > 30) EQ750_UNDO_STACK.shift();
}

function computeEq750Summary(items) {
  const list = Array.isArray(items) ? items : [];
  let totalWeight = 0;
  let totalFine = 0;
  const rows = list.map((it, idx) => {
    const w = Number(it.w) || 0;
    const k = Number(it.k) || 0;
    const eq750 = (w * k) / 750;
    totalWeight += w;
    totalFine += w * k;
    return {
      index: idx,
      id: it.id || (idx + 1),
      w,
      k,
      eq750
    };
  });
  const totalEq750 = totalFine / 750;
  const avgPurity = totalWeight > 0 ? totalFine / totalWeight : 0;
  return {
    count: rows.length,
    totalWeight,
    totalEq750,
    avgPurity,
    rows
  };
}

function setEq750Message(msg, tone) {
  EQ750_INLINE_MSG = msg || '';
  EQ750_INLINE_TONE = tone || '';
  const el = byId('eq750_msg');
  if (!el) return;
  if (!EQ750_INLINE_MSG) {
    el.textContent = '';
    el.className = 'eq750-msg';
    return;
  }
  el.textContent = EQ750_INLINE_MSG;
  el.className = 'eq750-msg show' + (EQ750_INLINE_TONE ? ' ' + EQ750_INLINE_TONE : '');
}

function updateEq750EntryPreview() {
  const wEl = byId('eq750_w');
  const kEl = byId('eq750_k');
  const pvEl = byId('eq750_prev');
  if (!pvEl) return;
  const w = wEl ? parseNumber(wEl.value) : 0;
  const k = kEl ? parseNumber(kEl.value) : 0;
  if (w > 0 && k > 0 && k <= 1000) {
    const eq = (w * k) / 750;
    pvEl.innerHTML = `معادل ۷۵۰ این قطعه: <b class="num">${formatEq750Weight(eq)} گرم</b>`;
    pvEl.classList.add('ready');
  } else if (w > 0 && k > 1000) {
    pvEl.innerHTML = 'عیار باید بین ۱ تا ۱۰۰۰ باشد.';
    pvEl.classList.remove('ready');
  } else if (w > 0) {
    pvEl.innerHTML = `وزن ثبت شد (<b class="num">${formatEq750Weight(w)} گرم</b>) — حالا عیار را وارد کنید و اینتر بزنید.`;
    pvEl.classList.remove('ready');
  } else {
    pvEl.innerHTML = 'وزن را وارد کنید، اینتر بزنید؛ سپس عیار را وارد کنید و اینتر بزنید.';
    pvEl.classList.remove('ready');
  }
}

function buildEq750SummaryHtml(sum) {
  const hasItems = sum.count > 0;
  return `
    <div class="eq750-total-hero">
      <div class="eq750-total-main">
        <span class="eq750-total-lbl">جمع کل وزن معادل ۷۵۰</span>
        <strong class="eq750-total-val num">${formatEq750Weight(sum.totalEq750)} <small>گرم</small></strong>
      </div>
      <div class="eq750-total-stats">
        <div class="eq750-stat"><small>تعداد قطعات</small><b class="num">${toPersianDigits(sum.count)}</b></div>
        <div class="eq750-stat"><small>جمع وزن ترازو</small><b class="num">${formatEq750Weight(sum.totalWeight)} گرم</b></div>
        <div class="eq750-stat"><small>عیار میانگین وزنی</small><b class="num">${hasItems ? formatEq750Purity(sum.avgPurity) : '—'}</b></div>
      </div>
    </div>
    <div class="eq750-send-bar">
      <span class="eq750-send-lbl">ارسال مستقیم به معامله یا صندوق هوشمند:</span>
      <div class="eq750-send-btns">
        <button type="button" class="sm pri" onclick="sendEq750ToTrade('buy')" ${hasItems ? '' : 'disabled'}>خرید</button>
        <button type="button" class="sm pri" onclick="sendEq750ToTrade('sell')" ${hasItems ? '' : 'disabled'}>فروش</button>
        <button type="button" class="sm" onclick="sendEq750ToTrade('recv')" ${hasItems ? '' : 'disabled'}>دریافت</button>
        <button type="button" class="sm" onclick="sendEq750ToTrade('pay')" ${hasItems ? '' : 'disabled'}>پرداخت</button>
        <button type="button" class="sm" onclick="openEq750ToSafeModal()" ${hasItems ? '' : 'disabled'}>صندوق هوشمند</button>
      </div>
    </div>
    <div class="eq750-actions">
      <button type="button" class="sm" onclick="copyEq750Summary()" ${hasItems ? '' : 'disabled'}>کپی خلاصه</button>
      <button type="button" class="sm" onclick="undoEq750Action()" ${EQ750_UNDO_STACK.length ? '' : 'disabled'}>واگرد</button>
      <button type="button" class="sm bad" onclick="clearEq750Items()" ${hasItems ? '' : 'disabled'}>پاک‌سازی همه</button>
    </div>`;
}

function buildEq750ListHtml(sum) {
  if (!sum.rows.length) {
    return `<div class="eq750-empty">
      <b>هنوز قطعه‌ای اضافه نشده است</b>
      <small>برای محاسبه سریع ۲۰ قطعه یا بیشتر، کافی است وزن و عیار را یکی‌یکی با کلید اینتر وارد کنید.</small>
    </div>`;
  }
  return `<div class="eq750-list">
    <div class="eq750-list-head" aria-hidden="true">
      <span>#</span>
      <span>وزن ترازو</span>
      <span>عیار</span>
      <span>معادل ۷۵۰</span>
      <span>عملیات</span>
    </div>
    ${sum.rows.map(r => {
      if (EQ750_EDIT_IDX === r.index) {
        return `<div class="eq750-row editing" data-eq-row="${r.index}">
          <span class="eq750-idx num">${toPersianDigits(r.index + 1)}</span>
          <input id="eq750_ew_${r.index}" class="eq750-mini-in num" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" aria-label="ویرایش وزن قطعه ${r.index + 1}" value="${escapeHtml(formatEq750InputValue(r.w))}" oninput="formatNumericInput(this)" onkeydown="onEq750EditKey(event, ${r.index}, 'w')">
          <input id="eq750_ek_${r.index}" class="eq750-mini-in num" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" aria-label="ویرایش عیار قطعه ${r.index + 1}" value="${escapeHtml(formatEq750InputValue(r.k))}" oninput="formatNumericInput(this)" onkeydown="onEq750EditKey(event, ${r.index}, 'k')">
          <span class="eq750-eq num">${formatEq750Weight(r.eq750)} گرم</span>
          <span class="eq750-row-acts">
            <button type="button" class="sm pri" onclick="saveEq750Edit(${r.index})">ذخیره</button>
            <button type="button" class="sm" onclick="cancelEq750Edit()">لغو</button>
          </span>
        </div>`;
      }
      const isFresh = EQ750_LAST_ADDED_ID && EQ750_LAST_ADDED_ID === r.id;
      return `<div class="eq750-row${isFresh ? ' fresh' : ''}" data-eq-row="${r.index}">
        <span class="eq750-idx num">${toPersianDigits(r.index + 1)}</span>
        <span class="eq750-cell num" data-lbl="وزن">${formatEq750Weight(r.w)} <small>گرم</small></span>
        <span class="eq750-cell num" data-lbl="عیار">${formatEq750Purity(r.k)}</span>
        <span class="eq750-eq num" data-lbl="معادل ۷۵۰">${formatEq750Weight(r.eq750)} <small>گرم</small></span>
        <span class="eq750-row-acts">
          <button type="button" class="sm" onclick="startEq750Edit(${r.index})" aria-label="ویرایش قطعه ${r.index + 1}">ویرایش</button>
          <button type="button" class="sm bad" onclick="removeEq750Piece(${r.index})" aria-label="حذف قطعه ${r.index + 1}">حذف</button>
        </span>
      </div>`;
    }).join('')}
    <div class="eq750-list-foot">
      <span>جمع کل (${toPersianDigits(sum.count)} قطعه)</span>
      <span class="num">${formatEq750Weight(sum.totalWeight)} گرم</span>
      <span class="num">میانگین ${formatEq750Purity(sum.avgPurity)}</span>
      <span class="eq750-foot-eq num">${formatEq750Weight(sum.totalEq750)} گرم</span>
      <span></span>
    </div>
  </div>`;
}

function refreshEq750Dom(options) {
  const opts = options || {};
  const sum = computeEq750Summary(loadEq750Items());
  const badgeEl = byId('eq750_next_badge');
  if (badgeEl) badgeEl.textContent = `قطعه ${toPersianDigits(sum.count + 1)}`;
  const sumEl = byId('eq750_summary');
  if (sumEl) sumEl.innerHTML = buildEq750SummaryHtml(sum);
  const listEl = byId('eq750_list_wrap');
  if (listEl) listEl.innerHTML = buildEq750ListHtml(sum);
  updateEq750EntryPreview();

  if (opts.scrollLast && sum.count > 0 && typeof document !== 'undefined') {
    const lastRow = document.querySelector(`[data-eq-row="${sum.count - 1}"]`);
    if (lastRow && typeof lastRow.scrollIntoView === 'function') {
      try { lastRow.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }
  }
  if (opts.focusWeight) {
    const wEl = byId('eq750_w');
    if (wEl && typeof wEl.focus === 'function') {
      try { wEl.focus({ preventScroll: true }); } catch (e) { wEl.focus(); }
    }
  }
}

function onEq750WeightKey(ev) {
  if (!ev || (ev.key !== 'Enter' && ev.key !== 'NumpadEnter')) return;
  ev.preventDefault();
  const wEl = byId('eq750_w');
  const kEl = byId('eq750_k');
  const w = wEl ? parseNumber(wEl.value) : 0;
  if (!(w > 0)) {
    setEq750Message('لطفاً ابتدا وزن قطعه را بیشتر از صفر وارد کنید.', 'err');
    if (wEl && typeof wEl.focus === 'function') wEl.focus();
    return;
  }
  setEq750Message('', '');
  if (kEl && typeof kEl.focus === 'function') {
    try { kEl.focus({ preventScroll: true }); } catch (e) { kEl.focus(); }
    if (typeof kEl.select === 'function') kEl.select();
  }
  updateEq750EntryPreview();
}

function onEq750PurityKey(ev) {
  if (!ev || (ev.key !== 'Enter' && ev.key !== 'NumpadEnter')) return;
  ev.preventDefault();
  addEq750Piece();
}

function addEq750Piece() {
  const wEl = byId('eq750_w');
  const kEl = byId('eq750_k');
  const w = wEl ? parseNumber(wEl.value) : 0;
  const k = kEl ? parseNumber(kEl.value) : 0;
  if (!(w > 0)) {
    setEq750Message('لطفاً ابتدا وزن معتبر (بیشتر از صفر) وارد کنید.', 'err');
    if (wEl && typeof wEl.focus === 'function') wEl.focus();
    return false;
  }
  if (!(k > 0 && k <= 1000)) {
    setEq750Message('عیار باید عددی بین ۱ تا ۱۰۰۰ باشد (مثلاً ۷۳۸ یا ۷۵۰ یا ۹۹۵).', 'err');
    if (kEl && typeof kEl.focus === 'function') {
      kEl.focus();
      if (typeof kEl.select === 'function') kEl.select();
    }
    return false;
  }

  const items = loadEq750Items();
  pushEq750UndoSnapshot();
  const id = EQ750_NEXT_ID++;
  items.push({ id, w, k });
  EQ750_LAST_ADDED_ID = id;
  EQ750_EDIT_IDX = -1;
  saveEq750Items();

  if (wEl) wEl.value = '';
  if (kEl) kEl.value = '';
  const eq = (w * k) / 750;
  setEq750Message(`✔ قطعه ${toPersianDigits(items.length)} اضافه شد (معادل ۷۵۰: ${formatEq750Weight(eq)} گرم)`, 'ok');
  refreshEq750Dom({ focusWeight: true, scrollLast: true });
  return true;
}

function startEq750Edit(idx) {
  const items = loadEq750Items();
  if (idx < 0 || idx >= items.length) return;
  EQ750_EDIT_IDX = idx;
  EQ750_LAST_ADDED_ID = 0;
  setEq750Message('', '');
  refreshEq750Dom();
  const ew = byId('eq750_ew_' + idx);
  if (ew && typeof ew.focus === 'function') {
    ew.focus();
    if (typeof ew.select === 'function') ew.select();
  }
}

function cancelEq750Edit() {
  EQ750_EDIT_IDX = -1;
  refreshEq750Dom({ focusWeight: true });
}

function onEq750EditKey(ev, idx, field) {
  if (!ev) return;
  if (ev.key === 'Escape') {
    ev.preventDefault();
    cancelEq750Edit();
    return;
  }
  if (ev.key !== 'Enter' && ev.key !== 'NumpadEnter') return;
  ev.preventDefault();
  if (field === 'w') {
    const ek = byId('eq750_ek_' + idx);
    if (ek && typeof ek.focus === 'function') {
      ek.focus();
      if (typeof ek.select === 'function') ek.select();
    }
    return;
  }
  saveEq750Edit(idx);
}

function saveEq750Edit(idx) {
  const items = loadEq750Items();
  if (idx < 0 || idx >= items.length) return false;
  const ew = byId('eq750_ew_' + idx);
  const ek = byId('eq750_ek_' + idx);
  const w = ew ? parseNumber(ew.value) : 0;
  const k = ek ? parseNumber(ek.value) : 0;
  if (!(w > 0)) {
    setEq750Message('وزن ویرایش‌شده باید بیشتر از صفر باشد.', 'err');
    if (ew && typeof ew.focus === 'function') ew.focus();
    return false;
  }
  if (!(k > 0 && k <= 1000)) {
    setEq750Message('عیار ویرایش‌شده باید بین ۱ تا ۱۰۰۰ باشد.', 'err');
    if (ek && typeof ek.focus === 'function') ek.focus();
    return false;
  }
  pushEq750UndoSnapshot();
  items[idx] = { id: items[idx].id, w, k };
  EQ750_EDIT_IDX = -1;
  saveEq750Items();
  setEq750Message(`✔ قطعه ${toPersianDigits(idx + 1)} ویرایش شد.`, 'ok');
  refreshEq750Dom({ focusWeight: true });
  return true;
}

function removeEq750Piece(idx) {
  const items = loadEq750Items();
  if (idx < 0 || idx >= items.length) return;
  pushEq750UndoSnapshot();
  items.splice(idx, 1);
  if (EQ750_EDIT_IDX === idx) EQ750_EDIT_IDX = -1;
  else if (EQ750_EDIT_IDX > idx) EQ750_EDIT_IDX--;
  EQ750_LAST_ADDED_ID = 0;
  saveEq750Items();
  setEq750Message('قطعه حذف شد. برای بازگردانی می‌توانید از «واگرد» استفاده کنید.', '');
  refreshEq750Dom({ focusWeight: true });
}

function undoEq750Action() {
  if (!EQ750_UNDO_STACK.length) return false;
  EQ750_CALC_ITEMS = EQ750_UNDO_STACK.pop();
  EQ750_NEXT_ID = EQ750_CALC_ITEMS.reduce((mx, it) => Math.max(mx, it.id || 0), 0) + 1;
  EQ750_EDIT_IDX = -1;
  EQ750_LAST_ADDED_ID = 0;
  saveEq750Items();
  setEq750Message('آخرین تغییر بازگردانی شد.', 'ok');
  refreshEq750Dom({ focusWeight: true });
  return true;
}

async function clearEq750Items() {
  const items = loadEq750Items();
  if (!items.length) return;
  if (typeof showConfirm === 'function') {
    const ok = await showConfirm(`همه ${toPersianDigits(items.length)} قطعه از لیست پاک شوند؟ (امکان واگرد وجود دارد)`);
    if (!ok) return;
  }
  pushEq750UndoSnapshot();
  EQ750_CALC_ITEMS = [];
  EQ750_EDIT_IDX = -1;
  EQ750_LAST_ADDED_ID = 0;
  saveEq750Items();
  setEq750Message('لیست قطعات پاک شد.', '');
  refreshEq750Dom({ focusWeight: true });
}

function buildEq750CopyText() {
  const sum = computeEq750Summary(loadEq750Items());
  if (!sum.rows.length) return '';
  const lines = [
    'محاسبه معادل ۷۵۰ طلای آبشده',
    `تعداد قطعات: ${toPersianDigits(sum.count)}`,
    '--------------------'
  ];
  sum.rows.forEach(r => {
    lines.push(`${toPersianDigits(r.index + 1)}) وزن ${formatEq750Weight(r.w)} گرم | عیار ${formatEq750Purity(r.k)} | معادل ۷۵۰: ${formatEq750Weight(r.eq750)} گرم`);
  });
  lines.push('--------------------');
  lines.push(`جمع وزن ترازو: ${formatEq750Weight(sum.totalWeight)} گرم`);
  lines.push(`عیار میانگین وزنی: ${formatEq750Purity(sum.avgPurity)}`);
  lines.push(`جمع کل معادل ۷۵۰: ${formatEq750Weight(sum.totalEq750)} گرم`);
  return lines.join('\n');
}

function copyEq750Summary() {
  const txt = buildEq750CopyText();
  if (!txt) return;
  setEq750Message('✔ خلاصه محاسبه در حافظه کپی شد.', 'ok');
  copyToolText(txt, 'خلاصه محاسبه معادل ۷۵۰ کپی شد');
}

// ارسال یک‌لمسی به فرم معامله جدید (خرید/فروش/دریافت/پرداخت)
function sendEq750ToTrade(mode) {
  const sum = computeEq750Summary(loadEq750Items());
  if (!sum.rows.length) {
    setEq750Message('ابتدا حداقل یک قطعه وارد کنید.', 'err');
    return false;
  }
  const validMode = ['buy', 'sell', 'recv', 'pay'].includes(mode) ? mode : 'buy';
  REPORT_HUB = 'tools';
  TOOLS_TAB = 'eq750';
  openTransactionForm(validMode, 0, 'tools');
  FORM_STATE.u = 'g';

  if (validMode === 'recv' || validMode === 'pay') {
    if (sum.rows.length > 1) {
      FORM_STATE.multiGold = true;
      FORM_STATE.meltedPieces = sum.rows.map(r => ({
        w: String(Math.round(r.w * 1000) / 1000),
        st: '',
        k: String(Math.round(r.k * 100) / 100),
        lab: ''
      }));
      FORM_STATE._draft = { u: 'g', safePrefill: true };
    } else {
      const p0 = sum.rows[0];
      FORM_STATE.multiGold = false;
      FORM_STATE._draft = {
        u: 'g',
        fw: String(Math.round(p0.w * 1000) / 1000),
        fk: String(Math.round(p0.k * 100) / 100),
        safePrefill: true
      };
    }
  } else {
    // خرید/فروش: ارسال جمع دقیق معادل ۷۵۰ در فیلد وزن
    const eqRounded = Math.round(sum.totalEq750 * 1000) / 1000;
    FORM_STATE.multiGold = false;
    FORM_STATE._draft = {
      u: 'g',
      fw: String(eqRounded),
      fk: '750',
      safePrefill: true
    };
  }
  renderApp();
  if (typeof toast === 'function') {
    toast(`✔ ${toPersianDigits(sum.count)} قطعه (معادل ${formatEq750Weight(sum.totalEq750)} گرم ۷۵۰) به فرم «${TX_LABELS[validMode]}» ارسال شد`, 'ok');
  }
  return true;
}

// ارسال دسته‌ای به صندوق هوشمند (با دریافت آزمایشگاه و شماره انگ واقعی)
function openEq750ToSafeModal() {
  const sum = computeEq750Summary(loadEq750Items());
  if (!sum.rows.length) {
    setEq750Message('ابتدا حداقل یک قطعه وارد کنید.', 'err');
    return;
  }
  const labs = typeof getKnownLabNames === 'function' ? getKnownLabNames() : [];
  const modal = document.createElement('div');
  modal.className = 'mo';
  const closeModal = () => {
    modal.remove();
    if (typeof syncHostNavDepth === 'function') syncHostNavDepth();
  };
  modal._onBack = closeModal;
  modal.innerHTML = `<div class="md" style="max-width:560px">
    <div class="top" style="margin-bottom:6px">
      <b style="font-size:16px">افزودن قطعات به صندوق هوشمند</b>
      <small class="num">${toPersianDigits(sum.count)} قطعه · ${formatEq750Weight(sum.totalEq750)} گرم ۷۵۰</small>
    </div>
    <p class="hint" style="margin-bottom:8px">برای ثبت استاندارد در صندوق هوشمند، نام آزمایشگاه و شماره انگ هر قطعه را وارد کنید.</p>
    <div class="f">
      <label for="eqs_lab">نام آزمایشگاه مشترک *</label>
      <input id="eqs_lab" placeholder="مثلاً ری‌گیری تهران" autocomplete="off">
      ${labs.length ? `<div class="row" style="margin:6px 0 0;gap:5px;flex-wrap:wrap">${labs.slice(0, 6).map(l => `<button type="button" class="sm" data-lab="${escapeHtml(l)}">${escapeHtml(l)}</button>`).join('')}</div>` : ''}
    </div>
    <div style="max-height:42dvh;overflow-y:auto;margin-top:8px;display:flex;flex-direction:column;gap:6px">
      ${sum.rows.map(r => `<div class="eqs-row">
        <span class="num"><b>${toPersianDigits(r.index + 1)}.</b> ${formatEq750Weight(r.w)} گرم · عیار ${formatEq750Purity(r.k)}</span>
        <input id="eqs_st_${r.index}" class="num" inputmode="numeric" placeholder="شماره انگ *" autocomplete="off" style="max-width:130px;min-height:38px">
      </div>`).join('')}
    </div>
    <div id="eqs_err" class="eq750-msg err" style="margin-top:8px"></div>
    <div class="row" style="margin-top:10px">
      <button type="button" class="pri" id="eqs_save" style="flex:1">ثبت در صندوق هوشمند</button>
      <button type="button" id="eqs_cancel">انصراف</button>
    </div>
  </div>`;
  document.body.appendChild(modal);
  if (typeof syncHostNavDepth === 'function') syncHostNavDepth();

  modal.querySelectorAll('[data-lab]').forEach(btn => {
    btn.onclick = () => {
      const inp = modal.querySelector('#eqs_lab');
      if (inp) inp.value = btn.getAttribute('data-lab') || '';
    };
  });
  modal.querySelector('#eqs_cancel').onclick = closeModal;
  modal.querySelector('#eqs_save').onclick = () => {
    const errEl = modal.querySelector('#eqs_err');
    const labRaw = modal.querySelector('#eqs_lab') ? modal.querySelector('#eqs_lab').value : '';
    const lab = typeof normalizeLabName === 'function' ? normalizeLabName(labRaw) : String(labRaw || '').trim();
    if (!lab) {
      if (errEl) { errEl.textContent = 'نام آزمایشگاه الزامی است.'; errEl.className = 'eq750-msg err show'; }
      return;
    }
    const stamps = [];
    for (let i = 0; i < sum.rows.length; i++) {
      const stInp = modal.querySelector('#eqs_st_' + i);
      const stRaw = stInp ? stInp.value : '';
      const st = typeof normalizeEngStamp === 'function' ? normalizeEngStamp(stRaw) : toLatinDigits(stRaw).replace(/\D/g, '');
      if (!st || !/^\d+$/.test(st)) {
        if (errEl) { errEl.textContent = `شماره انگ قطعه ${toPersianDigits(i + 1)} را با عدد وارد کنید.`; errEl.className = 'eq750-msg err show'; }
        if (stInp && typeof stInp.focus === 'function') stInp.focus();
        return;
      }
      stamps.push(st);
    }
    const safe = ensureSafeState();
    const now = Date.now();
    sum.rows.forEach((r, i) => {
      const eq = typeof calcMeltedEq750 === 'function' ? calcMeltedEq750(r.w, r.k) : Math.round(((r.w * r.k) / 750) * 1000) / 1000;
      safe.melted.push({
        id: 'sm_' + generateUid(),
        st: stamps[i],
        lab,
        k: Math.round(r.k * 100) / 100,
        w: Math.round(r.w * 1000) / 1000,
        eq,
        note: 'ثبت از ابزار معادل ۷۵۰',
        ts: now + i,
        mt: now + i
      });
    });
    appendAuditLog(`افزودن ${formatNum(sum.rows.length)} قطعه آبشده از ابزار معادل ۷۵۰ به صندوق هوشمند (${lab})`);
    saveLedger();
    closeModal();
    SAFE_TAB = 'melted';
    SAFE_MELTED_SECTION = 'stock';
    navigateTo('safe');
    if (typeof toast === 'function') toast(`✔ ${toPersianDigits(sum.rows.length)} قطعه آبشده در صندوق هوشمند ثبت شد`, 'ok');
  };
}

function renderEq750ToolBody() {
  const sum = computeEq750Summary(loadEq750Items());
  return `
    <div class="card eq750-entry-card">
      <div class="eq750-entry-head">
        <div>
          <h3 style="margin:0">تبدیل سریع آبشده به معادل ۷۵۰</h3>
          <small class="hint">وزن ← اینتر ← عیار ← اینتر (دقت ثابت ۳ رقم اعشار)</small>
        </div>
        <span class="eq750-badge num" id="eq750_next_badge">قطعه ${toPersianDigits(sum.count + 1)}</span>
      </div>

      <div class="eq750-inputs">
        <div class="f">
          <label for="eq750_w">وزن ترازو (گرم)</label>
          <input id="eq750_w" class="num eq750-in" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off" placeholder="مثلاً ۲۵/۴۳۰" oninput="formatNumericInput(this);updateEq750EntryPreview()" onkeydown="onEq750WeightKey(event)">
        </div>
        <div class="f">
          <label for="eq750_k">عیار</label>
          <input id="eq750_k" class="num eq750-in" type="text" inputmode="decimal" enterkeyhint="done" autocomplete="off" placeholder="مثلاً ۷۳۸" oninput="formatNumericInput(this);updateEq750EntryPreview()" onkeydown="onEq750PurityKey(event)">
        </div>
        <div class="eq750-add-wrap">
          <button type="button" class="pri eq750-add-btn" onclick="addEq750Piece()">+ افزودن</button>
        </div>
      </div>

      <div id="eq750_prev" class="eq750-prev">وزن را وارد کنید، اینتر بزنید؛ سپس عیار را وارد کنید و اینتر بزنید.</div>
      <div id="eq750_msg" class="eq750-msg${EQ750_INLINE_MSG ? ' show' + (EQ750_INLINE_TONE ? ' ' + EQ750_INLINE_TONE : '') : ''}" role="status" aria-live="polite">${escapeHtml(EQ750_INLINE_MSG)}</div>
    </div>

    <div id="eq750_summary" class="card eq750-sum-card">${buildEq750SummaryHtml(sum)}</div>

    <div class="card eq750-list-card">
      <div class="lbl" style="margin-bottom:8px">فهرست قطعات واردشده</div>
      <div id="eq750_list_wrap">${buildEq750ListHtml(sum)}</div>
    </div>`;
}

// ---------------- ۲) محاسبه عیار هدف و ترکیب (۷۵۰ / ۹۰۰ / ۹۹۵) ----------------
function computeAlloyAdjustment(w, k, targetK, addK, diluteK) {
  const W = Number(w) || 0;
  const K = Number(k) || 0;
  const T = Number(targetK) || 750;
  const A = Number(addK) > 0 ? Number(addK) : 999;
  const D = Number.isFinite(Number(diluteK)) && Number(diluteK) >= 0 ? Number(diluteK) : 0;

  if (!(W > 0 && K > 0 && K <= 1000 && T > 0 && T <= 1000)) {
    return { status: 'empty' };
  }
  if (Math.abs(K - T) < 0.01) {
    return { status: 'exact', W, K, T, addW: 0, finalW: W, eq750: (W * K) / 750 };
  }
  if (K < T) {
    if (!(A > T && A <= 1000)) {
      return { status: 'error', msg: `برای بالا بردن عیار از ${formatEq750Purity(K)} به ${formatEq750Purity(T)}، عیار طلای افزودنی باید بالاتر از ${formatEq750Purity(T)} باشد.` };
    }
    const addW = (W * (T - K)) / (A - T);
    return {
      status: 'raise',
      W, K, T, sourceK: A,
      addW,
      finalW: W + addW,
      eq750: ((W + addW) * T) / 750
    };
  }
  // K > T → نیاز به بار / مس / آلیاژ برای پایین آوردن عیار
  if (!(D >= 0 && D < T)) {
    return { status: 'error', msg: `برای پایین آوردن عیار از ${formatEq750Purity(K)} به ${formatEq750Purity(T)}، عیار آلیاژ افزودنی باید کمتر از ${formatEq750Purity(T)} باشد (برای مس/نقره خالص صفر بگذارید).` };
  }
  const addW = (W * (K - T)) / (T - D);
  return {
    status: 'lower',
    W, K, T, sourceK: D,
    addW,
    finalW: W + addW,
    eq750: ((W + addW) * T) / 750
  };
}

function syncAlloyFromDom() {
  if (byId('al_w')) ALLOY_STATE.w = byId('al_w').value;
  if (byId('al_k')) ALLOY_STATE.k = byId('al_k').value;
  if (byId('al_tk')) ALLOY_STATE.targetK = byId('al_tk').value;
  if (byId('al_ak')) ALLOY_STATE.addK = byId('al_ak').value;
  if (byId('al_dk')) ALLOY_STATE.diluteK = byId('al_dk').value;
  if (Array.isArray(ALLOY_STATE.mixRows)) {
    ALLOY_STATE.mixRows.forEach((r, i) => {
      if (byId('alm_w_' + i)) r.w = byId('alm_w_' + i).value;
      if (byId('alm_k_' + i)) r.k = byId('alm_k_' + i).value;
    });
  }
}

function setAlloyTarget(val) {
  ALLOY_STATE.targetK = String(val);
  renderApp();
}

function addAlloyMixRow() {
  syncAlloyFromDom();
  ALLOY_STATE.mixRows.push({ w: '', k: '' });
  renderApp();
  const el = byId('alm_w_' + (ALLOY_STATE.mixRows.length - 1));
  if (el && el.focus) el.focus();
}

function removeAlloyMixRow(idx) {
  syncAlloyFromDom();
  if (ALLOY_STATE.mixRows.length <= 2) return;
  ALLOY_STATE.mixRows.splice(idx, 1);
  renderApp();
}

function buildAlloyResultHtml() {
  const tk = parseNumber(ALLOY_STATE.targetK) || 750;
  const addK = parseNumber(ALLOY_STATE.addK) || 999;
  const dilK = ALLOY_STATE.diluteK === '' ? 0 : parseNumber(ALLOY_STATE.diluteK);
  let w = parseNumber(ALLOY_STATE.w);
  let k = parseNumber(ALLOY_STATE.k);

  if (ALLOY_STATE.mode === 'mix') {
    let sumW = 0, sumFine = 0, validCnt = 0;
    (ALLOY_STATE.mixRows || []).forEach(r => {
      const rw = parseNumber(r.w), rk = parseNumber(r.k);
      if (rw > 0 && rk > 0 && rk <= 1000) {
        sumW += rw;
        sumFine += rw * rk;
        validCnt++;
      }
    });
    if (!(sumW > 0)) return '<small class="hint">وزن و عیار حداقل دو قطعه را وارد کنید تا عیار ترکیب و مقدار بارگذاری لازم محاسبه شود.</small>';
    w = sumW;
    k = sumFine / sumW;
    const adj = computeAlloyAdjustment(w, k, tk, addK, dilK);
    const mixHead = `<div class="kpi2" style="margin-bottom:8px">
      <div class="kpi2-box"><small>وزن کل ترکیب (${toPersianDigits(validCnt)} قطعه)</small><b class="num">${formatEq750Weight(w)} گرم</b></div>
      <div class="kpi2-box"><small>عیار میانگین مخلوط</small><b class="num">${formatEq750Purity(k)}</b><small>معادل ۷۵۰: ${formatEq750Weight((w * k) / 750)} گرم</small></div>
    </div>`;
    return mixHead + formatAlloyAdjustmentCard(adj);
  }

  return formatAlloyAdjustmentCard(computeAlloyAdjustment(w, k, tk, addK, dilK));
}

function formatAlloyAdjustmentCard(adj) {
  if (adj.status === 'empty') return '<small class="hint">وزن، عیار فعلی و عیار هدف را وارد کنید تا دقیقاً مقدار طلای خالص یا آلیاژ لازم محاسبه شود.</small>';
  if (adj.status === 'error') return `<div class="eq750-msg err show">${escapeHtml(adj.msg)}</div>`;
  if (adj.status === 'exact') {
    return `<div class="eq750-total-main" style="margin-top:8px">
      <span class="eq750-total-lbl">عیار فعلی دقیقاً برابر عیار هدف است</span>
      <strong class="eq750-total-val num" style="color:var(--d)">۰٫۰۰۰ <small>گرم افزودنی</small></strong>
    </div>`;
  }
  const isRaise = adj.status === 'raise';
  const lbl = isRaise
    ? `مقدار طلای با عیار ${formatEq750Purity(adj.sourceK)} برای افزودن`
    : (adj.sourceK > 0 ? `مقدار آلیاژ / طلای عیار ${formatEq750Purity(adj.sourceK)} برای افزودن` : 'مقدار بار خالص (مس / نقره / آلیاژ صفر) برای افزودن');
  return `<div class="eq750-total-main" style="margin-top:8px">
      <span class="eq750-total-lbl">${lbl}</span>
      <strong class="eq750-total-val num">${formatEq750Weight(adj.addW)} <small>گرم</small></strong>
    </div>
    <div class="eq750-total-stats" style="margin-top:8px">
      <div class="eq750-stat"><small>وزن نهایی پس از ترکیب</small><b class="num">${formatEq750Weight(adj.finalW)} گرم</b></div>
      <div class="eq750-stat"><small>عیار نهایی دقیق</small><b class="num">${formatEq750Purity(adj.T)}</b></div>
      <div class="eq750-stat"><small>معادل ۷۵۰ نهایی</small><b class="num">${formatEq750Weight(adj.eq750)} گرم</b></div>
    </div>`;
}

function updateAlloyLive() {
  syncAlloyFromDom();
  const box = byId('alloy_res');
  if (box) box.innerHTML = buildAlloyResultHtml();
}

function renderAlloyToolBody() {
  const mode = ALLOY_STATE.mode === 'mix' ? 'mix' : 'adjust';
  const tk = parseNumber(ALLOY_STATE.targetK) || 750;
  return `<div class="card">
    <div class="subtabs" style="margin-bottom:10px">
      <button type="button" class="${mode === 'adjust' ? 'on' : ''}" onclick="ALLOY_STATE.mode='adjust';renderApp()">تنظیم عیار یک قطعه</button>
      <button type="button" class="${mode === 'mix' ? 'on' : ''}" onclick="ALLOY_STATE.mode='mix';renderApp()">ترکیب چند قطعه</button>
    </div>
    <div class="lbl" style="font-size:12.5px">عیار هدف</div>
    <div class="cards g4" style="margin-bottom:10px">
      ${[750, 900, 995, 999].map(v => `<button type="button" class="chip${Math.abs(tk - v) < 0.01 ? ' on' : ''}" onclick="setAlloyTarget(${v})">${toPersianDigits(v)}</button>`).join('')}
    </div>
    ${mode === 'adjust'
      ? `<div class="duo">
          ${renderTextFieldHtml('al_w', 'وزن فعلی (گرم)', `value="${escapeHtml(ALLOY_STATE.w)}" inputmode="decimal" placeholder="مثلاً ۱۰۰" oninput="formatNumericInput(this);updateAlloyLive()"`, 'n')}
          ${renderTextFieldHtml('al_k', 'عیار فعلی', `value="${escapeHtml(ALLOY_STATE.k)}" inputmode="decimal" placeholder="مثلاً ۷۳۵ یا ۸۲۰" oninput="formatNumericInput(this);updateAlloyLive()"`, 'n')}
        </div>`
      : `<div style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px">
          ${ALLOY_STATE.mixRows.map((r, i) => `<div class="mc-row">
            <div class="mc-row-head"><b>قطعه ${toPersianDigits(i + 1)}</b>${ALLOY_STATE.mixRows.length > 2 ? `<button type="button" class="sm bad" onclick="removeAlloyMixRow(${i})">حذف</button>` : ''}</div>
            <div class="duo">
              ${renderTextFieldHtml('alm_w_' + i, 'وزن (گرم)', `value="${escapeHtml(r.w)}" inputmode="decimal" placeholder="مثلاً ۵۰" oninput="formatNumericInput(this);updateAlloyLive()"`, 'n')}
              ${renderTextFieldHtml('alm_k_' + i, 'عیار', `value="${escapeHtml(r.k)}" inputmode="decimal" placeholder="مثلاً ۷۴۰" oninput="formatNumericInput(this);updateAlloyLive()"`, 'n')}
            </div>
          </div>`).join('')}
          <button type="button" class="sm" onclick="addAlloyMixRow()">+ افزودن قطعه دیگر</button>
        </div>`
    }
    <div class="duo" style="margin-top:6px">
      ${renderTextFieldHtml('al_tk', 'عیار هدف دلخواه', `value="${escapeHtml(ALLOY_STATE.targetK)}" inputmode="decimal" placeholder="۷۵۰" oninput="formatNumericInput(this);updateAlloyLive()"`, 'n')}
      ${renderTextFieldHtml('al_ak', 'عیار طلای افزودنی (برای افزایش عیار)', `value="${escapeHtml(ALLOY_STATE.addK)}" inputmode="decimal" placeholder="۹۹۹" oninput="formatNumericInput(this);updateAlloyLive()"`, 'n')}
    </div>
    <div class="f" style="margin-top:6px">
      ${renderTextFieldHtml('al_dk', 'عیار آلیاژ / بار (برای کاهش عیار — مس/نقره خالص = ۰)', `value="${escapeHtml(ALLOY_STATE.diluteK)}" inputmode="decimal" placeholder="۰" oninput="formatNumericInput(this);updateAlloyLive()"`, 'n')}
    </div>
    <div id="alloy_res" style="margin-top:10px">${buildAlloyResultHtml()}</div>
  </div>`;
}

// ---------------- ۳) اجرت، سود و مالیات (قیمت نهایی طلای ساخته‌شده) ----------------
function computeJewelryPrice(st) {
  const w = parseNumber(st.w);
  const kRaw = String(st.k == null ? '' : st.k).trim();
  const k = kRaw === '' ? 750 : parseNumber(kRaw);
  const kInvalid = !(k > 0 && k <= 1000);
  const rate750R = Math.max(0, Number(st.rateR) || 0);
  const profitPct = Math.max(0, parseNumber(st.profitPct));
  const taxPct = Math.max(0, parseNumber(st.taxPct));
  const rawGoldR = kInvalid ? 0 : (w * (k / 750)) * rate750R;
  let wageR = 0;
  if (st.wageMode === 'pct') {
    wageR = rawGoldR * (Math.max(0, parseNumber(st.wagePct)) / 100);
  } else if (st.wageMode === 'per_g') {
    wageR = w * Math.max(0, Number(st.wageAmtR) || 0);
  } else {
    wageR = Math.max(0, Number(st.wageAmtR) || 0);
  }
  const profitR = (rawGoldR + wageR) * (profitPct / 100);
  const taxBaseR = st.taxBase === 'all' ? (rawGoldR + wageR + profitR) : (wageR + profitR);
  const taxR = taxBaseR * (taxPct / 100);
  const finalR = rawGoldR + wageR + profitR + taxR;
  return { w, k, kInvalid, rate750R, rawGoldR, wageR, profitR, taxR, finalR, taxBaseR };
}

function loadShopRateIntoJewelry() {
  const r = getShopGram750RateRial();
  if (!(r > 0)) return toast('هنوز نرخ طلا در تنظیمات یا نرخ لحظه‌ای ثبت نشده است', 'err');
  JEWELRY_STATE.rateR = r;
  renderApp();
  if (typeof toast === 'function') toast('✔ نرخ هر گرم ۷۵۰ از نرخ لحظه‌ای بارگذاری شد', 'ok');
}

function syncJewelryFromDom() {
  if (byId('jw_w')) JEWELRY_STATE.w = byId('jw_w').value;
  if (byId('jw_k')) JEWELRY_STATE.k = byId('jw_k').value;
  if (byId('jw_rate')) JEWELRY_STATE.rateR = readToolMoneyInputRial(byId('jw_rate'));
  if (byId('jw_wpct')) JEWELRY_STATE.wagePct = byId('jw_wpct').value;
  if (byId('jw_wamt')) JEWELRY_STATE.wageAmtR = readToolMoneyInputRial(byId('jw_wamt'));
  if (byId('jw_prof')) JEWELRY_STATE.profitPct = byId('jw_prof').value;
  if (byId('jw_tax')) JEWELRY_STATE.taxPct = byId('jw_tax').value;
}

function buildJewelryResultHtml() {
  const c = computeJewelryPrice(JEWELRY_STATE);
  if (c.kInvalid) {
    return '<small class="eq750-msg err" style="display:block;margin-top:8px">عیار واردشده معتبر نیست؛ عددی بین ۱ تا ۱۰۰۰ (مثلاً ۷۵۰) وارد کنید.</small>';
  }
  if (!(c.w > 0 && c.rate750R > 0)) {
    return '<small class="hint">وزن و نرخ هر گرم ۷۵۰ را وارد کنید تا مبلغ اجرت، سود، مالیات و قیمت نهایی محاسبه شود.</small>';
  }
  return `
    <div class="eq750-total-main" style="margin-top:8px">
      <span class="eq750-total-lbl">قیمت نهایی قابل پرداخت</span>
      <strong class="eq750-total-val num">${formatToolMoneyRial(c.finalR)}</strong>
    </div>
    <div class="kpi2" style="margin-top:8px">
      <div class="kpi2-box"><small>ارزش طلای خام (عیار ${formatEq750Purity(c.k)})</small><b class="num">${formatToolMoneyRial(c.rawGoldR)}</b></div>
      <div class="kpi2-box"><small>اجرت ساخت</small><b class="num">${formatToolMoneyRial(c.wageR)}</b></div>
      <div class="kpi2-box"><small>سود فروشنده (${toPersianDigits(JEWELRY_STATE.profitPct || '0')}٪)</small><b class="num">${formatToolMoneyRial(c.profitR)}</b></div>
      <div class="kpi2-box"><small>مالیات (${toPersianDigits(JEWELRY_STATE.taxPct || '0')}٪ ${JEWELRY_STATE.taxBase === 'all' ? 'کل فاکتور' : 'اجرت و سود'})</small><b class="num">${formatToolMoneyRial(c.taxR)}</b></div>
    </div>
    <button type="button" class="sm wide" style="margin-top:8px" onclick="copyJewelryQuote()">کپی پیش‌فاکتور مشتری</button>`;
}

function updateJewelryLive() {
  syncJewelryFromDom();
  const box = byId('jw_res');
  if (box) box.innerHTML = buildJewelryResultHtml();
}

function copyJewelryQuote() {
  const c = computeJewelryPrice(JEWELRY_STATE);
  if (!(c.finalR > 0)) return;
  const txt = [
    'پیش‌فاکتور محاسبه طلای ساخته‌شده',
    `وزن: ${formatEq750Weight(c.w)} گرم · عیار: ${formatEq750Purity(c.k)}`,
    `نرخ هر گرم ۷۵۰: ${formatToolMoneyRial(c.rate750R)}`,
    '--------------------',
    `طلای خام: ${formatToolMoneyRial(c.rawGoldR)}`,
    `اجرت ساخت: ${formatToolMoneyRial(c.wageR)}`,
    `سود فروشنده (${toPersianDigits(JEWELRY_STATE.profitPct || '0')}٪): ${formatToolMoneyRial(c.profitR)}`,
    `مالیات ارزش افزوده (${toPersianDigits(JEWELRY_STATE.taxPct || '0')}٪): ${formatToolMoneyRial(c.taxR)}`,
    '--------------------',
    `مبلغ نهایی: ${formatToolMoneyRial(c.finalR)}`
  ].join('\n');
  copyToolText(txt, 'پیش‌فاکتور مشتری کپی شد');
}

function renderJewelryToolBody() {
  if (!(JEWELRY_STATE.rateR > 0)) {
    const r = getShopGram750RateRial();
    if (r > 0) JEWELRY_STATE.rateR = r;
  }
  const wm = JEWELRY_STATE.wageMode;
  return `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">محاسبه‌گر اجرت، سود، مالیات و قیمت نهایی</div>
      <button type="button" class="sm" onclick="loadShopRateIntoJewelry()">بارگذاری از نرخ لحظه‌ای</button>
    </div>
    <div class="duo">
      ${renderTextFieldHtml('jw_w', 'وزن کار (گرم)', `value="${escapeHtml(JEWELRY_STATE.w)}" inputmode="decimal" placeholder="مثلاً ۴/۵۲۰" oninput="formatNumericInput(this);updateJewelryLive()"`, 'n')}
      ${renderTextFieldHtml('jw_k', 'عیار', `value="${escapeHtml(JEWELRY_STATE.k)}" inputmode="decimal" placeholder="۷۵۰" oninput="formatNumericInput(this);updateJewelryLive()"`, 'n')}
    </div>
    <div class="f" style="margin-top:6px">
      ${renderMoneyFieldHtml('jw_rate', 'نرخ هر گرم طلای ۷۵۰')}
    </div>
    <div class="lbl" style="font-size:12.5px;margin-top:8px">نحوه محاسبه اجرت ساخت</div>
    <div class="cards g3" style="margin-bottom:6px">
      <button type="button" class="chip${wm === 'pct' ? ' on' : ''}" onclick="syncJewelryFromDom();JEWELRY_STATE.wageMode='pct';renderApp()">درصدی (٪)</button>
      <button type="button" class="chip${wm === 'per_g' ? ' on' : ''}" onclick="syncJewelryFromDom();JEWELRY_STATE.wageMode='per_g';renderApp()">هر گرم</button>
      <button type="button" class="chip${wm === 'fixed' ? ' on' : ''}" onclick="syncJewelryFromDom();JEWELRY_STATE.wageMode='fixed';renderApp()">مبلغ ثابت</button>
    </div>
    ${wm === 'pct'
      ? renderTextFieldHtml('jw_wpct', 'درصد اجرت ساخت (٪)', `value="${escapeHtml(JEWELRY_STATE.wagePct)}" inputmode="decimal" placeholder="۱۲" oninput="formatNumericInput(this);updateJewelryLive()"`, 'n')
      : renderMoneyFieldHtml('jw_wamt', wm === 'per_g' ? 'اجرت هر گرم' : 'مبلغ کل اجرت ثابت')}
    <div class="duo" style="margin-top:6px">
      ${renderTextFieldHtml('jw_prof', 'سود فروشنده (٪)', `value="${escapeHtml(JEWELRY_STATE.profitPct)}" inputmode="decimal" placeholder="۷" oninput="formatNumericInput(this);updateJewelryLive()"`, 'n')}
      ${renderTextFieldHtml('jw_tax', 'مالیات ارزش افزوده (٪)', `value="${escapeHtml(JEWELRY_STATE.taxPct)}" inputmode="decimal" placeholder="۱۰" oninput="formatNumericInput(this);updateJewelryLive()"`, 'n')}
    </div>
    <div class="cards two" style="margin-top:6px">
      <button type="button" class="chip${JEWELRY_STATE.taxBase === 'wp' ? ' on' : ''}" onclick="syncJewelryFromDom();JEWELRY_STATE.taxBase='wp';renderApp()">مالیات فقط روی اجرت + سود</button>
      <button type="button" class="chip${JEWELRY_STATE.taxBase === 'all' ? ' on' : ''}" onclick="syncJewelryFromDom();JEWELRY_STATE.taxBase='all';renderApp()">مالیات روی کل فاکتور</button>
    </div>
    <div id="jw_res" style="margin-top:10px">${buildJewelryResultHtml()}</div>
  </div>`;
}

// ---------------- ۴) افت ذوب و ری‌گیری (منتقل‌شده به بخش ابزار) ----------------
function onMeltCalcKey(ev, idx, field) {
  if (!ev || ev.key !== 'Enter') return;
  ev.preventDefault();
  syncMeltCalcFromDom();
  const focusById = id => {
    const el = byId(id);
    if (el && typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
      if (typeof el.select === 'function') { try { el.select(); } catch (e) {} }
    }
  };
  if (field === 'w') {
    focusById('mc_k_' + idx);
    return;
  }
  if (field === 'k') {
    const nextW = byId('mc_w_' + (idx + 1));
    if (nextW) {
      focusById('mc_w_' + (idx + 1));
    } else {
      focusById('mc_rw');
    }
    return;
  }
  if (field === 'rw') {
    focusById('mc_rk');
    return;
  }
  if (field === 'rk') {
    updateMeltCalcLive();
    const rkEl = byId('mc_rk');
    if (rkEl && typeof rkEl.blur === 'function') rkEl.blur();
  }
}

function renderMeltLossToolBody() {
  const sentRows = (Array.isArray(MELT_CALC_STATE.sent) && MELT_CALC_STATE.sent.length) ? MELT_CALC_STATE.sent : [{ w: '', k: '' }];
  return `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">محاسبه‌گر دقیق ذوب و ری‌گیری (کسری وزنی و عیاری)</div>
      <button type="button" class="sm" onclick="clearMeltCalcForm()">پاک‌سازی</button>
    </div>
    <p class="hint">وزن و عیار هر قطعه ارسالی به آزمایشگاه را وارد کنید (با کلید <b>Enter</b> بین خانه‌ها حرکت کنید)؛ برنامه عیار میانگین ارسالی، وزن مورد انتظار با حد نرمال <b>۰٫۰۰۵ گرم در هر گرم</b> و کسری دقیق وزنی و عیاری را محاسبه می‌کند.</p>
    <div id="mc_sent_list">
      ${sentRows.map((it, idx) => `<div class="mc-row">
        <div class="mc-row-head"><b>قطعه ارسالی ${toPersianDigits(idx + 1)}</b>${sentRows.length > 1 ? `<button type="button" class="sm bad" onclick="removeMeltCalcRow(${idx})">حذف</button>` : ''}</div>
        <div class="duo">
          ${renderTextFieldHtml('mc_w_' + idx, 'وزن ارسالی (گرم)', `value="${escapeHtml(String(it.w || ''))}" inputmode="decimal" placeholder="مثلاً ۵۰" enterkeyhint="next" oninput="formatNumericInput(this);updateMeltCalcLive()" onkeydown="onMeltCalcKey(event,${idx},'w')"`, 'n')}
          ${renderTextFieldHtml('mc_k_' + idx, 'عیار ارسالی', `value="${escapeHtml(String(it.k || ''))}" inputmode="decimal" placeholder="مثلاً ۷۸۰" enterkeyhint="next" oninput="updateMeltCalcLive()" onkeydown="onMeltCalcKey(event,${idx},'k')"`, 'n')}
        </div>
      </div>`).join('')}
    </div>
    <button type="button" class="sm" style="margin:4px 0 10px" onclick="addMeltCalcRow()">+ افزودن قطعه ارسالی</button>
    <div class="duo" style="padding-top:8px;border-top:1px dashed var(--bd)">
      ${renderTextFieldHtml('mc_rw', 'وزن دریافتی از آزمایشگاه (گرم)', `value="${escapeHtml(String(MELT_CALC_STATE.recvW || ''))}" inputmode="decimal" placeholder="مثلاً ۹۸" enterkeyhint="next" oninput="formatNumericInput(this);updateMeltCalcLive()" onkeydown="onMeltCalcKey(event,0,'rw')"`, 'n')}
      ${renderTextFieldHtml('mc_rk', 'عیار نهایی دریافتی', `value="${escapeHtml(String(MELT_CALC_STATE.recvK || ''))}" inputmode="decimal" placeholder="مثلاً ۸۲۰" enterkeyhint="done" oninput="updateMeltCalcLive()" onkeydown="onMeltCalcKey(event,0,'rk')"`, 'n')}
    </div>
    <div id="melt_calc_res">${buildMeltCalcResultHtml()}</div>
  </div>`;
}

// ---------------- ۵) تبدیل سریع مظنه، گرم، سکه و ارز ----------------
function loadShopRatesIntoConv() {
  const rt = (LEDGER_STATE && LEDGER_STATE.rt) || {};
  CONV_STATE.mzR = getShopMazanehRateRial();
  CONV_STATE.usdR = Math.round(+rt.usd || 0);
  CONV_STATE.eurR = Math.round(+rt.eur || 0);
  CONV_STATE.aedR = Math.round(+rt.aed || 0);
}

function syncConvFromDom() {
  if (byId('cv_mz')) CONV_STATE.mzR = readToolMoneyInputRial(byId('cv_mz'));
  if (byId('cv_usd')) CONV_STATE.usdR = readToolMoneyInputRial(byId('cv_usd'));
  if (byId('cv_eur')) CONV_STATE.eurR = readToolMoneyInputRial(byId('cv_eur'));
  if (byId('cv_aed')) CONV_STATE.aedR = readToolMoneyInputRial(byId('cv_aed'));
  if (byId('cv_amt')) CONV_STATE.amt = byId('cv_amt').value;
  if (byId('cv_from')) CONV_STATE.fromU = byId('cv_from').value;
}

function computeConvSnapshot(st) {
  const dv = typeof getMizanDivisor === 'function' ? getMizanDivisor() : DEFAULT_MIZAN_DIVISOR;
  const cw = (LEDGER_STATE && LEDGER_STATE.cw) || DEFAULT_COIN_WEIGHTS;
  const mzR = Number(st.mzR) || 0;
  const g750R = mzR > 0 ? Math.round(mzR / dv) : 0;
  const g999R = g750R > 0 ? Math.round((g750R * 999.9) / 750) : 0;
  const cb1R = g750R > 0 ? Math.round(g750R * (cw.cb1 || 8.13) * (900 / 750)) : 0;
  const cb2R = g750R > 0 ? Math.round(g750R * (cw.cb2 || 4.06) * (900 / 750)) : 0;
  const cb3R = g750R > 0 ? Math.round(g750R * (cw.cb3 || 2.03) * (900 / 750)) : 0;
  const c4R = g750R > 0 ? Math.round(g750R * (cw.c4 || 1.01) * (900 / 750)) : 0;
  const unitRial = {
    g750: g750R,
    mz: mzR,
    cb1: cb1R,
    cb2: cb2R,
    cb3: cb3R,
    usd: Number(st.usdR) || 0,
    eur: Number(st.eurR) || 0,
    aed: Number(st.aedR) || 0,
    money: typeof getCurrencyFactor === 'function' ? getCurrencyFactor() : 10
  };
  const amt = parseNumber(st.amt);
  const srcRate = unitRial[st.fromU] || 0;
  const rialTotal = amt > 0 && srcRate > 0 ? amt * srcRate : 0;
  return { mzR, g750R, g999R, cb1R, cb2R, cb3R, c4R, rialTotal, amt };
}

function buildConvResultHtml() {
  const s = computeConvSnapshot(CONV_STATE);
  if (!(s.mzR > 0 || CONV_STATE.usdR > 0 || CONV_STATE.eurR > 0 || CONV_STATE.aedR > 0)) {
    return '<small class="hint">مظنه یا نرخ ارزها را وارد کنید تا تبدیل لحظه‌ای طلا، سکه و ارز نمایش داده شود.</small>';
  }
  const refGrid = s.mzR > 0 ? `<div class="kpi2 kpi4" style="margin-top:8px">
    <div class="kpi2-box"><small>هر گرم ۷۵۰ (۱۸ عیار)</small><b class="num">${formatToolMoneyRial(s.g750R)}</b></div>
    <div class="kpi2-box"><small>هر گرم ۹۹۹/۹ (۲۴ عیار)</small><b class="num">${formatToolMoneyRial(s.g999R)}</b></div>
    <div class="kpi2-box"><small>ذاتی تمام بانکی</small><b class="num">${formatToolMoneyRial(s.cb1R)}</b></div>
    <div class="kpi2-box"><small>ذاتی نیم / ربع</small><b class="num" style="font-size:12.5px">${formatToolMoneyRial(s.cb2R)} / ${formatToolMoneyRial(s.cb3R)}</b></div>
  </div>` : '';

  let cross = '';
  if (s.rialTotal > 0) {
    cross = `<div class="eq750-total-main" style="margin-top:10px">
      <span class="eq750-total-lbl">معادل نقدی</span>
      <strong class="eq750-total-val num">${formatToolMoneyRial(s.rialTotal)}</strong>
    </div>
    <div class="kpi2 kpi4" style="margin-top:8px">
      <div class="kpi2-box"><small>معادل گرم ۷۵۰</small><b class="num">${s.g750R > 0 ? formatEq750Weight(s.rialTotal / s.g750R) + ' گرم' : '—'}</b></div>
      <div class="kpi2-box"><small>معادل دلار</small><b class="num">${CONV_STATE.usdR > 0 ? (s.rialTotal / CONV_STATE.usdR).toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + ' $' : '—'}</b></div>
      <div class="kpi2-box"><small>معادل یورو</small><b class="num">${CONV_STATE.eurR > 0 ? (s.rialTotal / CONV_STATE.eurR).toLocaleString('fa-IR', { maximumFractionDigits: 2 }) + ' €' : '—'}</b></div>
      <div class="kpi2-box"><small>معادل درهم</small><b class="num">${CONV_STATE.aedR > 0 ? (s.rialTotal / CONV_STATE.aedR).toLocaleString('fa-IR', { maximumFractionDigits: 2 }) : '—'}</b></div>
    </div>`;
  }
  return refGrid + cross;
}

function updateConvLive() {
  syncConvFromDom();
  const box = byId('conv_res');
  if (box) box.innerHTML = buildConvResultHtml();
}

function applyConvRatesToShop() {
  syncConvFromDom();
  LEDGER_STATE.rt = LEDGER_STATE.rt || {};
  let count = 0;
  if (CONV_STATE.mzR > 0 && typeof computeQuickRatesFromMazaneh === 'function') {
    const derived = computeQuickRatesFromMazaneh(CONV_STATE.mzR);
    if (derived) {
      Object.keys(derived).forEach(k => {
        if (derived[k] > 0) { LEDGER_STATE.rt[k] = derived[k]; count++; }
      });
    }
  }
  if (CONV_STATE.usdR > 0) { LEDGER_STATE.rt.usd = CONV_STATE.usdR; count++; }
  if (CONV_STATE.eurR > 0) { LEDGER_STATE.rt.eur = CONV_STATE.eurR; count++; }
  if (CONV_STATE.aedR > 0) { LEDGER_STATE.rt.aed = CONV_STATE.aedR; count++; }
  if (!count) return toast('نرخ معتبری برای اعمال وجود ندارد', 'err');
  LEDGER_STATE.rtTs = Date.now();
  appendAuditLog('بروزرسانی نرخ لحظه‌ای از بخش ابزار');
  saveLedger();
  if (typeof toast === 'function') toast(`✔ ${toPersianDigits(count)} نرخ در دفتر بروزرسانی شد`, 'ok');
}

function renderConvToolBody() {
  if (!CONV_STATE.mzR && !CONV_STATE.usdR && !CONV_STATE.eurR && !CONV_STATE.aedR) {
    loadShopRatesIntoConv();
  }
  const unitOpts = [
    ['g750', 'گرم طلای ۷۵۰'],
    ['mz', 'مظنه مثقال'],
    ['cb1', 'تمام سکه بانکی'],
    ['cb2', 'نیم سکه بانکی'],
    ['cb3', 'ربع سکه بانکی'],
    ['usd', 'دلار'],
    ['eur', 'یورو'],
    ['aed', 'درهم'],
    ['money', typeof getCurrencyName === 'function' ? getCurrencyName() : 'تومان']
  ];
  return `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">تبدیل سریع مظنه، گرم، سکه و ارز</div>
      <div class="row" style="margin:0;gap:5px">
        <button type="button" class="sm" onclick="loadShopRatesIntoConv();renderApp()">نرخ فعلی دفتر</button>
        <button type="button" class="sm pri" onclick="applyConvRatesToShop()">اعمال در دفتر</button>
      </div>
    </div>
    <div class="duo">
      ${renderMoneyFieldHtml('cv_mz', 'مظنه مثقال (۷۰۵)')}
      ${renderMoneyFieldHtml('cv_usd', 'نرخ دلار')}
    </div>
    <div class="duo" style="margin-top:6px">
      ${renderMoneyFieldHtml('cv_eur', 'نرخ یورو')}
      ${renderMoneyFieldHtml('cv_aed', 'نرخ درهم')}
    </div>
    <div class="duo" style="margin-top:10px;padding-top:10px;border-top:1px dashed var(--bd)">
      ${renderTextFieldHtml('cv_amt', 'مقدار برای تبدیل', `value="${escapeHtml(CONV_STATE.amt)}" inputmode="decimal" placeholder="۱" oninput="formatNumericInput(this);updateConvLive()"`, 'n')}
      <div class="f"><label for="cv_from">از واحد</label><select id="cv_from" onchange="updateConvLive()">${unitOpts.map(([k, l]) => `<option value="${k}"${CONV_STATE.fromU === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    </div>
    <div id="conv_res" style="margin-top:8px">${buildConvResultHtml()}</div>
  </div>`;
}

// ---------------- ۶) اختلاف وزن و تسویه طلا ----------------
function computeGoldWeightDiff(st) {
  const w1 = parseNumber(st.w1), w2 = parseNumber(st.w2);
  const k1Raw = String(st.k1 == null ? '' : st.k1).trim();
  const k2Raw = String(st.k2 == null ? '' : st.k2).trim();
  const skRaw = String(st.settleK == null ? '' : st.settleK).trim();
  const k1 = k1Raw === '' ? 750 : parseNumber(k1Raw);
  const k2 = k2Raw === '' ? 750 : parseNumber(k2Raw);
  const sk = skRaw === '' ? 750 : parseNumber(skRaw);
  const rate750R = Math.max(0, Number(st.rateR) || 0);
  if (!(w1 > 0 || w2 > 0)) return null;
  if (!(k1 > 0 && k1 <= 1000) || !(k2 > 0 && k2 <= 1000) || !(sk > 0 && sk <= 1000)) {
    return { invalidPurity: true };
  }
  const eq1 = (w1 * k1) / 750;
  const eq2 = (w2 * k2) / 750;
  const diff750 = eq2 - eq1; // مثبت = تحویلی بیشتر (مازاد)، منفی = کسری
  const diffAtSettleK = (diff750 * 750) / sk;
  const moneyR = rate750R > 0 ? diff750 * rate750R : 0;
  return { w1, k1, eq1, w2, k2, eq2, diff750, settleK: sk, diffAtSettleK, moneyR };
}

function syncDiffFromDom() {
  if (byId('df_w1')) DIFF_STATE.w1 = byId('df_w1').value;
  if (byId('df_k1')) DIFF_STATE.k1 = byId('df_k1').value;
  if (byId('df_w2')) DIFF_STATE.w2 = byId('df_w2').value;
  if (byId('df_k2')) DIFF_STATE.k2 = byId('df_k2').value;
  if (byId('df_sk')) DIFF_STATE.settleK = byId('df_sk').value;
  if (byId('df_rate')) DIFF_STATE.rateR = readToolMoneyInputRial(byId('df_rate'));
}

function loadShopRateIntoDiff() {
  const r = getShopGram750RateRial();
  if (!(r > 0)) return toast('هنوز نرخ طلا ثبت نشده است', 'err');
  DIFF_STATE.rateR = r;
  renderApp();
}

function buildDiffResultHtml() {
  const d = computeGoldWeightDiff(DIFF_STATE);
  if (!d) return '<small class="hint">وزن و عیار مورد انتظار و تحویلی را وارد کنید تا اختلاف دقیق بر مبنای ۷۵۰ و مبلغ تسویه محاسبه شود.</small>';
  if (d.invalidPurity) return '<small class="eq750-msg err" style="display:block;margin-top:8px">عیارهای واردشده باید بین ۱ تا ۱۰۰۰ باشند.</small>';
  const absDiff = Math.abs(d.diff750);
  const isZero = absDiff < 0.0005;
  const tone = isZero ? '' : (d.diff750 > 0 ? 'd' : 'c');
  const lbl = isZero ? 'تراز کامل (بدون اختلاف)' : (d.diff750 > 0 ? 'مازاد / اضافه تحویلی' : 'کسری / باقی‌مانده بدهی');
  return `
    <div class="eq750-total-main" style="margin-top:8px">
      <span class="eq750-total-lbl">${lbl}</span>
      <strong class="eq750-total-val num ${tone}">${formatEq750Weight(absDiff)} <small>گرم ۷۵۰</small></strong>
    </div>
    <div class="kpi2 kpi4" style="margin-top:8px">
      <div class="kpi2-box"><small>معادل ۷۵۰ مورد انتظار</small><b class="num">${formatEq750Weight(d.eq1)} گرم</b></div>
      <div class="kpi2-box"><small>معادل ۷۵۰ تحویلی</small><b class="num">${formatEq750Weight(d.eq2)} گرم</b></div>
      <div class="kpi2-box"><small>معادل در عیار ${formatEq750Purity(d.settleK)}</small><b class="num">${formatEq750Weight(Math.abs(d.diffAtSettleK))} گرم</b></div>
      <div class="kpi2-box"><small>معادل نقدی تسویه</small><b class="num">${DIFF_STATE.rateR > 0 ? formatToolMoneyRial(Math.abs(d.moneyR)) : '—'}</b></div>
    </div>
    <button type="button" class="sm wide" style="margin-top:8px" onclick="copyDiffSummary()">کپی نتیجه تسویه</button>`;
}

function updateDiffLive() {
  syncDiffFromDom();
  const box = byId('diff_res');
  if (box) box.innerHTML = buildDiffResultHtml();
}

function copyDiffSummary() {
  const d = computeGoldWeightDiff(DIFF_STATE);
  if (!d) return;
  const dirTxt = Math.abs(d.diff750) < 0.0005 ? 'تراز کامل' : (d.diff750 > 0 ? 'مازاد تحویلی' : 'کسری تحویلی');
  const lines = [
    'محاسبه اختلاف وزن و تسویه طلا',
    `مورد انتظار: ${formatEq750Weight(d.w1)} گرم (عیار ${formatEq750Purity(d.k1)}) ← ۷۵۰: ${formatEq750Weight(d.eq1)} گرم`,
    `تحویلی: ${formatEq750Weight(d.w2)} گرم (عیار ${formatEq750Purity(d.k2)}) ← ۷۵۰: ${formatEq750Weight(d.eq2)} گرم`,
    `نتیجه (${dirTxt}): ${formatEq750Weight(Math.abs(d.diff750))} گرم ۷۵۰`,
    `معادل در عیار ${formatEq750Purity(d.settleK)}: ${formatEq750Weight(Math.abs(d.diffAtSettleK))} گرم`
  ];
  if (DIFF_STATE.rateR > 0) lines.push(`معادل نقدی تسویه: ${formatToolMoneyRial(Math.abs(d.moneyR))}`);
  copyToolText(lines.join('\n'), 'نتیجه تسویه کپی شد');
}

function renderDiffToolBody() {
  if (!(DIFF_STATE.rateR > 0)) {
    const r = getShopGram750RateRial();
    if (r > 0) DIFF_STATE.rateR = r;
  }
  return `<div class="card">
    <div class="top" style="margin-bottom:6px">
      <div class="lbl" style="margin:0">محاسبه‌گر اختلاف وزن و تسویه طلا</div>
      <button type="button" class="sm" onclick="loadShopRateIntoDiff()">بارگذاری نرخ ۷۵۰</button>
    </div>
    <div class="lbl" style="font-size:12.5px">۱. وزن مورد انتظار / بدهی</div>
    <div class="duo">
      ${renderTextFieldHtml('df_w1', 'وزن (گرم)', `value="${escapeHtml(DIFF_STATE.w1)}" inputmode="decimal" placeholder="مثلاً ۲۵/۰۰۰" oninput="formatNumericInput(this);updateDiffLive()"`, 'n')}
      ${renderTextFieldHtml('df_k1', 'عیار', `value="${escapeHtml(DIFF_STATE.k1)}" inputmode="decimal" placeholder="۷۵۰" oninput="formatNumericInput(this);updateDiffLive()"`, 'n')}
    </div>
    <div class="lbl" style="font-size:12.5px;margin-top:8px">۲. وزن تحویلی / پرداختی</div>
    <div class="duo">
      ${renderTextFieldHtml('df_w2', 'وزن (گرم)', `value="${escapeHtml(DIFF_STATE.w2)}" inputmode="decimal" placeholder="مثلاً ۲۴/۵۱۰" oninput="formatNumericInput(this);updateDiffLive()"`, 'n')}
      ${renderTextFieldHtml('df_k2', 'عیار', `value="${escapeHtml(DIFF_STATE.k2)}" inputmode="decimal" placeholder="۷۳۸" oninput="formatNumericInput(this);updateDiffLive()"`, 'n')}
    </div>
    <div class="duo" style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--bd)">
      ${renderTextFieldHtml('df_sk', 'نمایش اختلاف در عیار', `value="${escapeHtml(DIFF_STATE.settleK)}" inputmode="decimal" placeholder="۷۵۰" oninput="formatNumericInput(this);updateDiffLive()"`, 'n')}
      ${renderMoneyFieldHtml('df_rate', 'نرخ هر گرم ۷۵۰ (اختیاری)')}
    </div>
    <div id="diff_res" style="margin-top:8px">${buildDiffResultHtml()}</div>
  </div>`;
}

// ---------------- رجیستری ماژولار ابزارها ----------------
const TOOLS_REGISTRY = [
  {
    id: 'eq750',
    label: 'معادل ۷۵۰ آبشده',
    desc: 'محاسبه سریع وزن معادل ۷۵۰ برای چند قطعه و ارسال یک‌لمسی به معامله یا صندوق هوشمند',
    render: renderEq750ToolBody
  },
  {
    id: 'jewelry',
    label: 'اجرت، سود و مالیات',
    desc: 'محاسبه قیمت نهایی طلای ساخته‌شده با پشتیبانی از قانون جدید مالیات',
    render: renderJewelryToolBody
  },
  {
    id: 'alloy',
    label: 'عیار هدف و ترکیب',
    desc: 'محاسبه مقدار طلای خالص یا آلیاژ لازم برای رسیدن به عیار ۷۵۰، ۹۰۰، ۹۹۵ یا ۹۹۹',
    render: renderAlloyToolBody
  },
  {
    id: 'melt',
    label: 'افت ذوب و ری‌گیری',
    desc: 'مقایسه وزن و عیار ارسالی و دریافتی از آزمایشگاه با حد نرمال ۰٫۰۰۵ گرم/گرم',
    render: renderMeltLossToolBody
  },
  {
    id: 'conv',
    label: 'تبدیل مظنه، سکه و ارز',
    desc: 'تبدیل فوری مظنه، هر گرم ۱۸ و ۲۴ عیار، سکه بانکی و ارزها',
    render: renderConvToolBody
  },
  {
    id: 'diff',
    label: 'اختلاف وزن و تسویه',
    desc: 'محاسبه سریع کسری یا مازاد بین وزن مورد انتظار و تحویلی با معادل نقدی',
    render: renderDiffToolBody
  }
];

function renderToolsContentHtml() {
  const activeTool = TOOLS_REGISTRY.find(t => t.id === TOOLS_TAB) || TOOLS_REGISTRY[0];
  TOOLS_TAB = activeTool.id;
  const subtabs = `<div class="subtabs tool-tabs" role="tablist" aria-label="ابزارهای محاسباتی">
    ${TOOLS_REGISTRY.map(t => `<button type="button" role="tab" aria-selected="${TOOLS_TAB === t.id ? 'true' : 'false'}" class="chip${TOOLS_TAB === t.id ? ' on' : ''}" onclick="TOOLS_TAB='${t.id}';TOOLS_PENDING_AUTO_FOCUS=(TOOLS_TAB==='eq750');renderApp()">${escapeHtml(t.label)}</button>`).join('')}
  </div>`;
  return `
    ${subtabs}
    <small class="hint" style="display:block;margin:2px 0 8px">${escapeHtml(activeTool.desc)}</small>
    <div class="tools-body">${activeTool.render()}</div>`;
}

function renderToolsView() {
  REPORT_HUB = 'tools';
  return renderReportsView();
}

function initToolsView() {
  if (TOOLS_TAB === 'eq750' && EQ750_EDIT_IDX < 0) {
    updateEq750EntryPreview();
    if (TOOLS_PENDING_AUTO_FOCUS) {
      TOOLS_PENDING_AUTO_FOCUS = false;
      const wEl = byId('eq750_w');
      if (wEl && typeof wEl.focus === 'function') {
        try { wEl.focus({ preventScroll: true }); } catch (e) { wEl.focus(); }
      }
    }
  } else {
    TOOLS_PENDING_AUTO_FOCUS = false;
  }
  if (TOOLS_TAB === 'jewelry' && byId('jw_rate') && JEWELRY_STATE.rateR > 0) {
    setMoneyInputRial(byId('jw_rate'), JEWELRY_STATE.rateR);
  }
  if (TOOLS_TAB === 'jewelry' && byId('jw_wamt') && JEWELRY_STATE.wageAmtR > 0) {
    setMoneyInputRial(byId('jw_wamt'), JEWELRY_STATE.wageAmtR);
  }
  if (TOOLS_TAB === 'conv') {
    if (byId('cv_mz') && CONV_STATE.mzR > 0) setMoneyInputRial(byId('cv_mz'), CONV_STATE.mzR);
    if (byId('cv_usd') && CONV_STATE.usdR > 0) setMoneyInputRial(byId('cv_usd'), CONV_STATE.usdR);
    if (byId('cv_eur') && CONV_STATE.eurR > 0) setMoneyInputRial(byId('cv_eur'), CONV_STATE.eurR);
    if (byId('cv_aed') && CONV_STATE.aedR > 0) setMoneyInputRial(byId('cv_aed'), CONV_STATE.aedR);
  }
  if (TOOLS_TAB === 'diff' && byId('df_rate') && DIFF_STATE.rateR > 0) {
    setMoneyInputRial(byId('df_rate'), DIFF_STATE.rateR);
  }
}

function openToolsHub(toolId) {
  REPORT_HUB = 'tools';
  if (toolId) TOOLS_TAB = toolId;
  TOOLS_PENDING_AUTO_FOCUS = (TOOLS_TAB === 'eq750');
  navigateTo('rep');
}
