// ================= توابع کمکی و قالب‌بندی =================
let ACTIVE_VIEW = 'home', ACTIVE_PERSON_ID = 0, FORM_STATE = {}, PEOPLE_VIEW_MODE = 'list', PEOPLE_QUERY = '', PEOPLE_SEARCH_FIELD = 'all', PEOPLE_ROLE_FILTER = 'all', PEOPLE_RECENT_FILTER = 'all', PEOPLE_SORT_MODE = 'recent', TX_PAGE_LIMIT = 40, TX_VOID_LIMIT = 40, CHECK_STATUS_TAB = 'open';

const escapeHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toLatinDigits = s => String(s || '').replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c));
const normalizeSearchText = s => toLatinDigits(s).replace(/[يكى]/g, c => c === 'ك' ? 'ک' : 'ی').replace(/\u200c/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
const cleanPersonField = (v, maxLen) => String(v == null ? '' : v).replace(/[<>&"`']/g, '').replace(/\s+/g, ' ').trim().slice(0, maxLen || 80);
const normalizeNationalCode = v => toLatinDigits(v).replace(/\D/g, '').slice(0, 10);
const normalizePhoneNumber = v => toLatinDigits(v).replace(/[^0-9+]/g, '').slice(0, 20);
const parseNumber = s => {
  const t = toLatinDigits(s).replace(/\u2212/g, '-').replace(/[٫\/]/g, '.').replace(/[,،٬\s\u200c]/g, '');
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : 0;
};
const toPersianDigits = s => String(s).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
const getUnitMeta = k => LEDGER_STATE.units.find(u => u[0] === k) || [k, k, '', 0];
const getCurrencyFactor = () => LEDGER_STATE.cur === 'irt' ? 10 : 1;
const getCurrencyName = () => LEDGER_STATE.cur === 'irt' ? 'تومان' : 'ریال';
const getMizanDivisor = () => LEDGER_STATE.dv || DEFAULT_MIZAN_DIVISOR; // مظنه (قیمت مثقال ۷۰۵) ÷ ضریب = قیمت هر گرم ۷۵۰
const getDisplayDecimals = () => (LEDGER_STATE && LEDGER_STATE.dp === 2) ? 2 : 3; // تعداد ارقام اعشار نمایشی (۲ یا ۳؛ بدون اثر بر ذخیره و محاسبات)
const getUnitGroup = k => (k === 'g' || k === 'gm') ? 'g' : (/^cb/.test(k) || k === 'c4') ? 'cb' : /^cn/.test(k) ? 'cn' : k === 'cp' ? 'cp' : (k === 'ag' || k === 'agb' || k === 'agm') ? 'sv' : k === 'irr' ? 'cash' : 'm';
const isSilverUnit = k => getUnitGroup(k) === 'sv';
const formatNum = n => n.toLocaleString('fa-IR', { maximumFractionDigits: getDisplayDecimals() });

const formatUnitAmount = (v, k) => {
  const a = Math.abs(v);
  if (k === 'irr') {
    const isToman = LEDGER_STATE.cur === 'irt';
    return (isToman ? a / 10 : a).toLocaleString('fa-IR', { maximumFractionDigits: 1 }) + ' ' + getCurrencyName();
  }
  const u = getUnitMeta(k), d = u[3], dispDec = d === 3 ? getDisplayDecimals() : d;
  return (a / 10 ** d).toLocaleString('fa-IR', { minimumFractionDigits: dispDec, maximumFractionDigits: dispDec }) + ' ' + (u[2] ? u[2] + ' ' : '') + u[1];
};

const MAX_SAFE_MONEY_RIAL = 1000000000000000;
const roundMoneyByCurrency = x => { const q = getCurrencyFactor(); return Math.round(x / q) * q; };
const isSignificantMoney = x => Math.abs(roundMoneyByCurrency(x)) >= getCurrencyFactor();

function formatPersonDisplayName(p) {
  if (!p || typeof p !== 'object') return 'بدون نام';
  const role = p.role || '';
  const fn = cleanPersonField(p.fn, 50);
  const ln = cleanPersonField(p.ln, 50);
  const biz = cleanPersonField(p.biz, 60);
  const fallback = cleanPersonField(p.name, 90);
  if (role === 'lab') {
    const cleanBiz = (biz || fn || fallback).replace(/^آزمایشگاه\s*\((.*)\)$/, '$1').trim();
    return cleanBiz ? (cleanBiz === 'آزمایشگاه' ? 'آزمایشگاه' : 'آزمایشگاه (' + cleanBiz + ')') : 'آزمایشگاه';
  }
  const fullName = [fn, ln].filter(Boolean).join(' ') || fallback;
  if (biz) return fullName ? `${fullName} (${biz})` : biz;
  return fullName || 'بدون نام';
}

function matchesPersonQuery(p, rawQuery, fieldMode, roleFilter) {
  return matchesSmartPersonQuery(p, rawQuery, fieldMode, roleFilter, 'all');
}

let PEOPLE_TX_INDEX_CACHE = { g: -1, map: {} };
function getPeopleTxHistoryIndex() {
  if (PEOPLE_TX_INDEX_CACHE.g === STATE_REV_GEN) return PEOPLE_TX_INDEX_CACHE.map;
  const map = {};
  const ensure = id => (map[id] || (map[id] = { txCount: 0, lastTs: 0, lastTx: null, parts: [] }));

  const primaryByG = {};
  const batchByPidG = {};
  LEDGER_STATE.tx.forEach(t => {
    if (t.void) return;
    if (t.g != null && ((t.u === 'irr' && t.d && t.d.it) || (t.k === 'cv' && !(t.d && t.d.lg) && t.d && t.d.tu))) {
      primaryByG[t.g] = 1;
    }
    if (t.g != null && !(t.d && t.d.adj) && !(t.d && t.d.rev) && !(t.d && t.d.autoRcv) && (((t.k === 'recv' || t.k === 'pay') && t.u === 'irr') || t.k === 'tr')) {
      const bKey = (t.p || 0) + '|' + t.g;
      let arr = batchByPidG[bKey];
      if (!arr) { arr = []; batchByPidG[bKey] = arr; }
      arr.push(t);
    }
  });

  const countedDocByPid = {};
  LEDGER_STATE.tx.forEach(t => {
    if (t.void) return;
    if (t.d && t.d.lg && t.g != null && primaryByG[t.g]) return;
    const lbl = TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت');
    const unitName = getUnitMeta((t.d && (t.d.it || t.d.tu)) || t.u)[1];
    const docNum = formatTxDocNumber(t);
    const d = t.d || {};
    const pmTxt = d.pm ? normalizePaymentMethod(d.pm) : '';
    const gpTxt = Array.isArray(d.gp)
      ? d.gp.map(p => p ? [p.st || '', p.lab || ''].filter(Boolean).join(' ') : '').filter(Boolean).join(' ')
      : '';
    const sbTxt = (d.sb && Array.isArray(d.sb.items))
      ? d.sb.items.map(it => it ? [it.br || '', it.w ? String(it.w) : ''].filter(Boolean).join(' ') : '').filter(Boolean).join(' ')
      : '';
    const cgTxt = (d.cg && Array.isArray(d.cg.items))
      ? d.cg.items.map(it => (it && it.n) ? it.n : '').filter(Boolean).join(' ')
      : '';
    const snippet = [
      lbl,
      unitName,
      t.doc || String(t.g || t.id),
      docNum,
      pmTxt,
      d.ck || '',
      d.rf || '',
      d.pt || '',
      d.g && d.g.lab ? d.g.lab : '',
      d.g && d.g.st ? d.g.st : '',
      gpTxt,
      sbTxt,
      cgTxt,
      d.b || '',
      t.n || '',
      formatJalaliIso(t.t)
    ].filter(Boolean).join(' ');

    const pids = new Set([t.p]);
    if (d.to) pids.add(d.to);
    if (d.from) pids.add(d.from);
    if (d.linkP) pids.add(d.linkP);

    pids.forEach(pid => {
      if (!pid) return;
      const entry = ensure(pid);
      if (pid === t.p) {
        const docKey = t.g != null ? (t.p + '|' + t.g) : ('id|' + t.id);
        const bList = t.g != null ? batchByPidG[docKey] : null;
        if (!bList || bList.length <= 1 || !countedDocByPid[docKey]) {
          entry.txCount += 1;
          countedDocByPid[docKey] = 1;
        }
        if (t.t > entry.lastTs || (t.t === entry.lastTs && entry.lastTx && t.id > entry.lastTx.id)) {
          entry.lastTs = t.t;
          entry.lastTx = t;
        }
      } else if (!entry.lastTs || t.t > entry.lastTs) {
        entry.lastTs = t.t;
        if (!entry.lastTx) entry.lastTx = t;
      }
      entry.parts.push(snippet);
    });
  });

  Object.keys(map).forEach(pid => {
    const e = map[pid];
    e.corpus = normalizeSearchText(e.parts.join(' '));
    delete e.parts;
    if (e.lastTx) {
      const lt = e.lastTx;
      const lbl = TX_LABELS[lt.k] || (lt.v > 0 ? 'پرداخت' : 'دریافت');
      const bList = (lt.g != null && !(lt.d && lt.d.adj) && !(lt.d && lt.d.rev) && !(lt.d && lt.d.autoRcv) && (((lt.k === 'recv' || lt.k === 'pay') && lt.u === 'irr') || lt.k === 'tr'))
        ? batchByPidG[(lt.p || 0) + '|' + lt.g]
        : null;
      if (bList && bList.length > 1 && bList.every(r => r.k === lt.k)) {
        const uOrd = [], uMap = {};
        bList.forEach(r => {
          if (!uMap[r.u]) { uMap[r.u] = 0; uOrd.push(r.u); }
          uMap[r.u] += r.v;
        });
        const unitSumsTxt = uOrd.map(uk => formatUnitAmount(uMap[uk], uk)).join(' + ');
        const trDirTxt = lt.k === 'tr' ? ((lt.d && lt.d.to) ? ' به ' + getPersonName(lt.d.to) : (lt.d && lt.d.from) ? ' از ' + getPersonName(lt.d.from) : '') : '';
        e.lastSummary = `${lbl}${trDirTxt} ${unitSumsTxt} (${toPersianDigits(bList.length)} مورد) · سند ${formatTxDocNumber(lt)}`;
      } else {
        const unitAmt = (lt.d && lt.d.it)
          ? `${formatUnitAmount(lt.v, lt.u)} (${getUnitMeta(lt.d.it)[1]})`
          : formatUnitAmount(lt.v, lt.u);
        const pmTag = lt.d && lt.d.pm ? ' · ' + normalizePaymentMethod(lt.d.pm) : '';
        e.lastSummary = `${lbl} ${unitAmt}${pmTag} · سند ${formatTxDocNumber(lt)}`;
      }
    } else {
      e.lastSummary = '';
    }
  });

  PEOPLE_TX_INDEX_CACHE = { g: STATE_REV_GEN, map };
  return map;
}

function matchesSmartPersonQuery(p, rawQuery, fieldMode, roleFilter, recentFilter) {
  if (!p) return false;
  if (roleFilter && roleFilter !== 'all') {
    if (roleFilter === 'none') {
      if (p.role) return false;
    } else if (p.role !== roleFilter) {
      return false;
    }
  }
  const txIndex = getPeopleTxHistoryIndex();
  const stat = txIndex[p.id] || { txCount: 0, lastTs: 0, corpus: '', lastSummary: '' };
  if (recentFilter && recentFilter !== 'all') {
    const today0 = startOfDayTs(Date.now());
    if (recentFilter === 'has_tx' && !stat.txCount) return false;
    if (recentFilter === 'no_tx' && stat.txCount > 0) return false;
    if (recentFilter === 'today' && stat.lastTs < today0) return false;
    if (recentFilter === '7d' && stat.lastTs < (today0 - 6 * 864e5)) return false;
    if (recentFilter === '30d' && stat.lastTs < (today0 - 29 * 864e5)) return false;
  }

  const nq = normalizeSearchText(rawQuery || '');
  if (!nq) return true;
  const fm = fieldMode || 'all';
  if (fm === 'ph') {
    const qPh = normalizePhoneNumber(rawQuery);
    const pPh = normalizePhoneNumber(p.ph || '');
    return qPh ? pPh.includes(qPh) : normalizeSearchText(p.ph || '').includes(nq);
  }
  if (fm === 'nc') {
    const qNc = normalizeNationalCode(rawQuery);
    const pNc = normalizeNationalCode(p.nc || '');
    return qNc ? pNc.includes(qNc) : normalizeSearchText(p.nc || '').includes(nq);
  }
  if (fm === 'tx') {
    return !!stat.corpus && stat.corpus.includes(nq);
  }
  const nameParts = [p.name, p.fn, p.ln, p.biz].filter(Boolean).map(normalizeSearchText);
  if (fm === 'name') return nameParts.some(s => s.includes(nq));
  const profileParts = nameParts.concat(
    [p.ph, p.nc, getPersonRoleLabel(p.role), p.note].filter(Boolean).map(normalizeSearchText)
  );
  if (fm === 'profile') return profileParts.some(s => s.includes(nq));
  if (profileParts.some(s => s.includes(nq))) return true;
  return !!stat.corpus && stat.corpus.includes(nq);
}

const formatTxDocNumber = t => toPersianDigits((t && t.doc) ? t.doc : String((t && (t.g || t.id)) || ''));
const getPersonName = id => (LEDGER_STATE.people.find(x => x.id === id) || { name: '؟' }).name;

// ================= تقویم شمسی و تعطیلات رسمی =================
const JALALI_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
const JALALI_WEEKDAYS = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه'];

function gregorianToJalali(gy, gm, gd) {
  const gDays = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979;
  gy -= gy <= 1600 ? 621 : 1600;
  const g2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy + Math.floor((g2 + 3) / 4) - Math.floor((g2 + 99) / 100) + Math.floor((g2 + 399) / 400) - 80 + gd + gDays[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  return [jy, days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30), 1 + (days < 186 ? days % 31 : (days - 186) % 30)];
}

function jalaliToGregorian(jy, jm, jdVal) {
  let gy = jy > 979 ? 1600 : 621;
  if (jy > 979) jy -= 979;
  let days = 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + 78 + jdVal + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) { gy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  let gd = days + 1;
  const sal = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (gm = 0; gm < 13 && gd > sal[gm]; gm++) gd -= sal[gm];
  return [gy, gm, gd];
}

const isJalaliLeap = y => {
  const g = jalaliToGregorian(y, 12, 30), a = gregorianToJalali(g[0], g[1], g[2]);
  return a[0] === y && a[1] === 12 && a[2] === 30;
};
const getJalaliMonthDays = (y, m) => m <= 6 ? 31 : m <= 11 ? 30 : (isJalaliLeap(y) ? 30 : 29);
const isValidJalaliDate = (y, m, d) => Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d) && y >= 1200 && y <= 1700 && m >= 1 && m <= 12 && d >= 1 && d <= getJalaliMonthDays(y, m);
const getJalaliParts = ts => { const x = new Date(ts); return gregorianToJalali(x.getFullYear(), x.getMonth() + 1, x.getDate()); };
const formatJalaliIso = ts => { const a = getJalaliParts(ts); return a[0] + '/' + String(a[1]).padStart(2, '0') + '/' + String(a[2]).padStart(2, '0'); };
const getTodayJalali = () => formatJalaliIso(Date.now());
const formatJalaliFull = ts => {
  const x = new Date(ts), j = getJalaliParts(ts);
  return JALALI_WEEKDAYS[(x.getDay() + 1) % 7] + ' ' + toPersianDigits(j[2]) + ' ' + JALALI_MONTHS[j[1] - 1] + ' ' + toPersianDigits(j[0]);
};
const formatJalaliText = ts => toPersianDigits(formatJalaliIso(ts));
const formatJalaliDateTime = ts => {
  const x = new Date(ts);
  return formatJalaliText(ts) + ' ' + toPersianDigits(String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'));
};

function parseJalaliDate(s, baseTs) {
  const a = toLatinDigits(s).trim().split(/[\/\-.]/).map(Number);
  if (a.length !== 3 || a.some(isNaN) || !isValidJalaliDate(a[0], a[1], a[2])) return 0;
  const g = jalaliToGregorian(a[0], a[1], a[2]);
  const n = baseTs ? new Date(baseTs) : new Date();
  const x = new Date(g[0], g[1] - 1, g[2], n.getHours(), n.getMinutes(), n.getSeconds(), baseTs ? n.getMilliseconds() : 0);
  return isNaN(x) ? 0 : x.getTime();
}

const startOfDayTs = ts => { const x = new Date(ts); x.setHours(0, 0, 0, 0); return x.getTime(); };

// تعطیلات رسمی: روزهای ثابت هر سال + مناسبت‌های قمری سال ۱۴۰۵
const FIXED_HOLIDAYS = {
  '1/1': 'نوروز', '1/2': 'نوروز', '1/3': 'نوروز', '1/4': 'نوروز',
  '1/12': 'روز جمهوری اسلامی', '1/13': 'سیزده‌بدر',
  '3/14': 'رحلت امام خمینی', '3/15': 'قیام ۱۵ خرداد',
  '11/22': 'پیروزی انقلاب اسلامی', '12/29': 'ملی شدن صنعت نفت'
};
const YEARLY_HOLIDAYS = {
  1405: {
    '1/1': 'عید سعید فطر', '1/2': 'تعطیل به مناسبت عید فطر', '1/25': 'شهادت امام جعفر صادق (ع)',
    '3/6': 'عید سعید قربان', '3/14': 'عید غدیر خم', '4/3': 'تاسوعای حسینی', '4/4': 'عاشورای حسینی',
    '5/13': 'اربعین حسینی', '5/21': 'رحلت پیامبر و شهادت امام حسن مجتبی (ع)', '5/22': 'شهادت امام رضا (ع)',
    '6/8': 'میلاد پیامبر و امام جعفر صادق (ع)', '8/22': 'شهادت حضرت فاطمه (س)',
    '10/2': 'ولادت امام علی (ع) و روز پدر', '10/16': 'مبعث پیامبر', '11/4': 'ولادت حضرت قائم (عج)',
    '12/9': 'شهادت امام علی (ع)', '12/19': 'عید سعید فطر', '12/20': 'تعطیل به مناسبت عید فطر'
  }
};
const getJalaliHoliday = (y, m, d) => {
  const k = m + '/' + d, a = FIXED_HOLIDAYS[k], b = (YEARLY_HOLIDAYS[y] || {})[k];
  return a && b ? a + ' و ' + b : a || b || '';
};
const getTimestampHoliday = ts => { const a = getJalaliParts(ts); return getJalaliHoliday(a[0], a[1], a[2]); };

function openCalendarPicker(init) {
  return new Promise(res => {
    const todayParts = getJalaliParts(Date.now()), ts = parseJalaliDate(init), initParts = ts ? getJalaliParts(ts) : todayParts, selectedParts = ts ? initParts : null;
    let y = initParts[0], m = initParts[1], mode = 'd';
    const modal = document.createElement('div');
    modal.className = 'mo';
    document.body.appendChild(modal);
    const finish = v => {
      modal.remove();
      syncHostNavDepth();
      res(v);
    };
    modal._onBack = () => finish(null);

    const draw = () => {
      let h = '<div class="md">';
      if (mode === 'd') {
        const gStart = jalaliToGregorian(y, m, 1);
        const offset = (new Date(gStart[0], gStart[1] - 1, gStart[2]).getDay() + 1) % 7;
        const daysCount = getJalaliMonthDays(y, m);
        h += `<div class="row"><button class="sm" data-a="y-">سال قبل</button><button class="pri" data-a="mv" style="flex:1">${JALALI_MONTHS[m - 1]} ${toPersianDigits(y)}</button><button class="sm" data-a="y+">سال بعد</button></div>
        <div class="row"><button class="sm" data-a="m-">ماه قبل</button><button class="sm ok" data-a="t" style="flex:1">انتخاب امروز</button><button class="sm" data-a="m+">ماه بعد</button></div><div class="cg">` +
        ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'].map(x => `<b>${x}</b>`).join('') + '<i></i>'.repeat(offset);
        for (let i = 1; i <= daysCount; i++) {
          const isSel = selectedParts && selectedParts[0] === y && selectedParts[1] === m && selectedParts[2] === i;
          const isToday = todayParts[0] === y && todayParts[1] === m && todayParts[2] === i;
          const isHol = (offset + i - 1) % 7 === 6 || getJalaliHoliday(y, m, i);
          h += `<button class="cd${isSel ? ' on' : ''}${isToday ? ' td' : ''}${isHol ? ' fr' : ''}" title="${escapeHtml(getJalaliHoliday(y, m, i))}" data-a="d" data-v="${i}">${toPersianDigits(i)}</button>`;
        }
        h += '</div>' + (() => {
          const holidayRows = [];
          for (let i = 1; i <= daysCount; i++) {
            const t = getJalaliHoliday(y, m, i);
            if (t) holidayRows.push(`<div class="b"><span>${toPersianDigits(i)} ${JALALI_MONTHS[m - 1]}</span><small>${escapeHtml(t)}</small></div>`);
          }
          return (holidayRows.length ? '<div class="lbl">تعطیلات رسمی این ماه</div>' + holidayRows.join('') : '') +
            (YEARLY_HOLIDAYS[y] ? '' : '<small>برای این سال فقط تعطیلات ثابت نمایش داده می‌شود؛ مناسبت‌های قمری این سال هنوز در برنامه نیست.</small><br>');
        })() + '<small>جمعه‌ها و تعطیلات رسمی قرمز، روز جاری با حاشیه مشخص شده است. برای انتخاب ماه یا سال، روی نام ماه بزنید.</small>';
      } else {
        h += `<div class="row"><button class="sm" data-a="y-">سال قبل</button><b style="flex:1;text-align:center;font-size:20px">${toPersianDigits(y)}</b><button class="sm" data-a="y+">سال بعد</button></div><div class="cg3">` +
          JALALI_MONTHS.map((x, i) => `<button class="chip${i + 1 === m ? ' on' : ''}" data-a="mm" data-v="${i + 1}">${x}</button>`).join('') + '</div>';
      }
      h += '<div class="row"><button class="bad sm" data-a="x">انصراف</button></div></div>';
      modal.innerHTML = h;
    };

    modal.onclick = e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const act = btn.dataset.a, v = +btn.dataset.v;
      if (act === 'x') return finish(null);
      if (act === 't') return finish(getTodayJalali());
      if (act === 'd') return finish(y + '/' + String(m).padStart(2, '0') + '/' + String(v).padStart(2, '0'));
      if (act === 'y-') y--;
      else if (act === 'y+') y++;
      else if (act === 'm-') { if (--m < 1) { m = 12; y--; } }
      else if (act === 'm+') { if (++m > 12) { m = 1; y++; } }
      else if (act === 'mv') mode = 'm';
      else if (act === 'mm') { m = v; mode = 'd'; }
      draw();
    };
    draw();
    syncHostNavDepth();
  });
}

function getRelativeDayLabel(ts) {
  if (!ts) return '';
  const diffDays = Math.round((startOfDayTs(ts) - startOfDayTs(Date.now())) / 864e5);
  if (diffDays === 0) return 'امروز';
  if (diffDays === -1) return 'دیروز';
  if (diffDays === -2) return 'پریروز';
  if (diffDays < 0) return `${toPersianDigits(Math.abs(diffDays))} روز پیش`;
  if (diffDays === 1) return 'فردا';
  return `${toPersianDigits(diffDays)} روز دیگر`;
}

function syncFormDateGuardUi() {
  const fdEl = byId('fd');
  if (!fdEl) return;
  const ts = parseJalaliDate(fdEl.value.trim());
  const diffDays = ts ? Math.round((startOfDayTs(ts) - startOfDayTs(Date.now())) / 864e5) : null;
  [['qd_0', 0], ['qd_1', -1]].forEach(([id, off]) => {
    const b = byId(id);
    if (!b) return;
    const isAct = diffDays === off;
    const needVerify = typeof FORM_STATE !== 'undefined' && FORM_STATE && !FORM_STATE.edit && !FORM_STATE.dateVerified && off === 0;
    b.className = 'chip' + (isAct ? (needVerify ? ' date-unverified' : ' on') : '');
  });
  const badge = byId('fd_rel_badge');
  if (badge) {
    if (!ts) {
      badge.className = 'date-status-badge err';
      badge.textContent = 'تاریخ نامعتبر';
    } else {
      const rel = getRelativeDayLabel(ts);
      const isToday = diffDays === 0;
      const isFuture = diffDays > 0;
      const unverified = typeof FORM_STATE !== 'undefined' && FORM_STATE && !FORM_STATE.edit && !FORM_STATE.dateVerified && isToday;
      badge.className = 'date-status-badge ' + (isFuture ? 'future' : (!isToday ? 'past' : (unverified ? 'unverified' : 'today')));
      badge.textContent = unverified ? 'امروز (تأیید نشده)' : rel;
    }
  }
  const dtlCard = byId('dtl');
  if (dtlCard) {
    const isPast = diffDays !== null && diffDays < 0;
    const isFuture = diffDays !== null && diffDays > 0;
    const unverified = typeof FORM_STATE !== 'undefined' && FORM_STATE && !FORM_STATE.edit && !FORM_STATE.dateVerified && diffDays === 0;
    dtlCard.classList.toggle('is-past', isPast);
    dtlCard.classList.toggle('is-future', isFuture);
    dtlCard.classList.toggle('is-unverified', !!unverified);
  }
}

function updateDateInputPreview(id, fromUser) {
  const preview = byId(id + 'r');
  const inp = byId(id);
  if (!inp) return;
  const v = inp.value.trim(), ts = parseJalaliDate(v);
  if (id === 'fd' && fromUser && typeof FORM_STATE !== 'undefined' && FORM_STATE && ts) {
    FORM_STATE.dateVerified = true;
  }
  if (preview) {
    const rel = ts ? getRelativeDayLabel(ts) : '';
    const hol = ts ? getTimestampHoliday(ts) : '';
    preview.textContent = !v ? '' : ts ? `${formatJalaliFull(ts)}${rel ? ' (' + rel + ')' : ''}${hol ? ' · تعطیل رسمی: ' + hol : ''}` : 'تاریخ نامعتبر است';
    preview.style.color = v && !ts ? 'var(--c)' : '';
  }
  if (id === 'fd' || id === 'ob_fd') {
    const sumEl = byId(id === 'fd' ? 'dsum' : 'ob_dsum');
    if (sumEl) sumEl.textContent = ts ? formatJalaliFull(ts) + (getTimestampHoliday(ts) ? ' (تعطیل رسمی)' : '') : 'نامعتبر';
  }
  if (id === 'fd') {
    syncFormDateGuardUi();
    if (typeof updateFormBalancePreview === 'function') updateFormBalancePreview();
  }
}

function setQuickFormDate(offsetDays) {
  const target = new Date();
  target.setHours(12, 0, 0, 0);
  target.setDate(target.getDate() + (Math.round(+offsetDays) || 0));
  const iso = formatJalaliIso(target.getTime());
  if (typeof FORM_STATE !== 'undefined' && FORM_STATE) {
    FORM_STATE.dateVerified = true;
    FORM_STATE.dateIso = iso;
  }
  const fdEl = byId('fd');
  if (fdEl) {
    fdEl.value = iso;
    updateDateInputPreview('fd', true);
  }
}

function confirmTodayDate() {
  setQuickFormDate(0);
}

function pickDateForInput(id) {
  openCalendarPicker(byId(id).value).then(v => {
    if (v) {
      if (id === 'fd' && typeof FORM_STATE !== 'undefined' && FORM_STATE) {
        FORM_STATE.dateVerified = true;
        FORM_STATE.dateIso = v;
      }
      byId(id).value = v;
      updateDateInputPreview(id, true);
    }
  });
}

const renderDateFieldHtml = (id, label, val) =>
  `<div class="f"><label for="${id}">${label}</label><div class="row" style="margin:0;flex-wrap:nowrap"><input class="n" id="${id}" value="${val}" placeholder="1405/01/01" inputmode="numeric" oninput="updateDateInputPreview('${id}',true)"><button type="button" class="pri" onclick="pickDateForInput('${id}')">تقویم</button></div><small id="${id}r">${val && parseJalaliDate(val) ? formatJalaliFull(parseJalaliDate(val)) + ' (' + getRelativeDayLabel(parseJalaliDate(val)) + ')' : ''}</small></div>`;

// ================= حساب‌ها، مانده و تعهدها =================
function appendAuditLog(actionText) {
  LEDGER_STATE.log = LEDGER_STATE.log || [];
  LEDGER_STATE.log.push({ t: Date.now(), u: LEDGER_STATE.user || '', a: actionText });
  if (LEDGER_STATE.log.length > 3000) LEDGER_STATE.log.shift();
}

// مانده: مثبت = شخص به ما بدهکار است، منفی = ما به او بدهکاریم
const isEffectiveTx = t => !t.void && !(t.d && t.d.pend && !t.d.cl);
const getBalanceExcludingTx = (pid, u, excludedIds) =>
  LEDGER_STATE.tx.reduce((acc, t) => acc + (t.p === pid && t.u === u && isEffectiveTx(t) && excludedIds.indexOf(t.id) < 0 ? t.v : 0), 0);

let BALANCE_CACHE = { g: -1, m: {} };
function getAllBalances() {
  if (BALANCE_CACHE.g !== STATE_REV_GEN) {
    const map = {};
    LEDGER_STATE.tx.forEach(t => {
      if (isEffectiveTx(t)) {
        const personMap = map[t.p] || (map[t.p] = {});
        personMap[t.u] = (personMap[t.u] || 0) + t.v;
      }
    });
    BALANCE_CACHE = { g: STATE_REV_GEN, m: map };
  }
  return BALANCE_CACHE.m;
}

const getPersonBalance = pid => Object.assign({}, getAllBalances()[pid] || {});
const formatBalanceDirection = x => x > 0 ? 'او به ما بدهکار است' : 'ما به او بدهکاریم';

function computeOpenObligations(pid, excludedIds) {
  const byUnit = {}, rem = {}, open = [];
  LEDGER_STATE.tx.forEach(t => {
    if (t.p === pid && isEffectiveTx(t) && (!excludedIds || excludedIds.indexOf(t.id) < 0)) (byUnit[t.u] = byUnit[t.u] || []).push(t);
  });
  for (const u in byUnit) {
    const posQueue = [], negQueue = [];
    byUnit[u].sort((a, b) => a.t - b.t || ((a.k === 'open' ? 0 : 1) - (b.k === 'open' ? 0 : 1)) || a.id - b.id).forEach(t => {
      let amt = Math.abs(t.v);
      const own = t.v > 0 ? posQueue : negQueue;
      const opp = t.v > 0 ? negQueue : posQueue;
      while (amt > 0 && opp.length) {
        const head = opp[0], cut = Math.min(amt, head.r);
        head.r -= cut;
        amt -= cut;
        rem[head.id] = head.r;
        if (!head.r) opp.shift();
      }
      if (amt > 0) {
        own.push({ id: t.id, r: amt });
        rem[t.id] = amt;
      } else {
        rem[t.id] = 0;
      }
    });
  }
  LEDGER_STATE.tx.forEach(t => {
    if (t.p === pid && rem[t.id] > 0 && (!excludedIds || excludedIds.indexOf(t.id) < 0)) open.push({ t, r: rem[t.id] });
  });
  return { rem, open: open.sort((a, b) => a.t.t - b.t.t || a.t.id - b.t.id) };
}

function renderOpenObligationsCard(oblig) {
  if (!oblig.open.length) return '';
  return `<details class="card"><summary><span>تعهدهای باز</span><small>${formatNum(oblig.open.length)} مورد</small></summary>${
    oblig.open.map(o => `<div class="r"><span>${formatJalaliText(o.t.t)} · ${TX_LABELS[o.t.k] || (o.t.v > 0 ? 'پرداخت' : 'دریافت')} <small>${o.t.v > 0 ? 'طلب ما' : 'بدهی ما'}</small></span><b class="num ${o.t.v > 0 ? 'd' : 'c'}">${formatUnitAmount(o.r, o.t.u)}</b></div>`).join('')
  }<p class="hint">تسویه‌ها به‌ترتیب تاریخ (قدیمی‌ترین تعهد اول) با تعهدهای باز تطبیق داده می‌شود.</p></details>`;
}

function computeGoldWeightSummary(balMap) {
  const res = { a: 0, m: 0, c: 0, p: 0, e: 0 };
  for (const k in balMap) {
    const v = balMap[k], grp = getUnitGroup(k);
    if (k === 'g') {
      res.a += v / 1000;
      res.e += v / 1000;
    } else if (k === 'gm') {
      res.m += v / 1000;
      res.e += v / 1000;
    } else if (grp === 'cp') {
      res.p += v / 1000;
      res.e += v / 1000;
    } else if (grp === 'cb' || grp === 'cn') {
      const w = v * (LEDGER_STATE.cw[k] || 0);
      res.c += w;
      res.e += w * 1.2;
    }
  }
  res.g = res.a + res.m + res.c + res.p;
  return res;
}

const renderWeightSummaryHtml = balMap => {
  if (!Object.keys(balMap).some(k => balMap[k] && ['g', 'cb', 'cn', 'cp'].includes(getUnitGroup(k)))) return '';
  const w = computeGoldWeightSummary(balMap);
  const parts = [['آبشده', w.a], ['طلای متفرقه', w.m], ['سکه', w.c], ['پارسیان', w.p]]
    .filter(x => Math.abs(x[1]) > 1e-9)
    .map(x => `<div class="b"><span>${x[0]}</span><span class="num">${formatNum(Math.abs(x[1]))} گرم <small>${formatBalanceDirection(x[1])}</small></span></div>`)
    .join('');
  return `<details class="wdt"><summary><span>وزن کل خالص طلا: <b class="num">${formatNum(Math.abs(w.g))} گرم</b></span>${Math.abs(w.g) > 1e-9 ? '<small>' + formatBalanceDirection(w.g) + '</small>' : ''}</summary>${parts}<div class="b"><span>معادل ۷۵۰</span><b class="num">${formatNum(Math.abs(w.e))} گرم</b></div></details>`;
};

function computeSilverWeightSummary(balMap) {
  const res = { ag: 0, agb: 0, agm: 0, g: 0, e: 0 };
  for (const k in balMap) {
    const v = balMap[k];
    if (!v) continue;
    if (k === 'ag') {
      res.ag += v / 1000;
      res.e += v / 1000;
    } else if (k === 'agb') {
      res.agb += v / 1000;
      res.e += v / 1000;
    } else if (k === 'agm') {
      res.agm += v / 1000;
      res.e += (v / 1000) * 925 / 999;
    }
  }
  res.g = res.ag + res.agb + res.agm;
  res.e = Math.round(res.e * 1000) / 1000;
  return res;
}

const renderSilverWeightSummaryHtml = balMap => {
  if (!balMap || typeof balMap !== 'object') return '';
  if (!Object.keys(balMap).some(k => balMap[k] && getUnitGroup(k) === 'sv')) return '';
  const w = computeSilverWeightSummary(balMap);
  const parts = [['ساچمه / آبشده نقره (۹۹۹)', w.ag], ['شمش نقره (۹۹۹)', w.agb], ['نقره متفرقه (۹۲۵)', w.agm]]
    .filter(x => Math.abs(x[1]) > 1e-9)
    .map(x => `<div class="b"><span>${x[0]}</span><span class="num">${formatNum(Math.abs(x[1]))} گرم <small>${formatBalanceDirection(x[1])}</small></span></div>`)
    .join('');
  return `<details class="wdt"><summary><span>وزن کل خالص نقره: <b class="num">${formatNum(Math.abs(w.g))} گرم</b></span>${Math.abs(w.g) > 1e-9 ? '<small>' + formatBalanceDirection(w.g) + '</small>' : ''}</summary>${parts}<div class="b"><span>معادل ۹۹۹ نقره</span><b class="num">${formatNum(Math.abs(w.e))} گرم</b></div></details>`;
};

function computeUnitValueIrr(k, v) {
  if (k === 'irr') return v;
  const r = LEDGER_STATE.rt[k];
  if (!r) return null;
  if (k === 'g') return v / 1000 * r / getMizanDivisor();
  return v / 10 ** getUnitMeta(k)[3] * r;
}

function computeNetValuation(balMap) {
  let totalIrr = 0;
  let pricedCount = 0;
  const unpriced = [];
  for (const k in balMap) {
    if (!balMap[k]) continue;
    const x = computeUnitValueIrr(k, balMap[k]);
    if (x == null) unpriced.push(getUnitMeta(k)[1]);
    else {
      totalIrr += x;
      pricedCount += 1;
    }
  }
  return { v: totalIrr, m: unpriced, pricedCount };
}

const hasAnyMarketRates = () => Object.values((LEDGER_STATE && LEDGER_STATE.rt) || {}).some(x => x);

const renderValuationSummaryHtml = balMap => {
  if (!hasAnyMarketRates() || !Object.keys(balMap).some(k => balMap[k])) return '';
  const x = computeNetValuation(balMap);
  if (!x.pricedCount) {
    return `<div class="b" style="border-top:1px dashed var(--bd);margin-top:6px"><span>ارزش خالص با نرخ روز</span><b class="num"><small>نامشخص (بدون نرخ)</small></b></div>${x.m.length ? `<small>بدون نرخ: ${escapeHtml(x.m.join('، '))}</small>` : ''}`;
  }
  const rv = roundMoneyByCurrency(x.v);
  const sig = isSignificantMoney(x.v);
  return `<div class="b" style="border-top:1px dashed var(--bd);margin-top:6px"><span>ارزش خالص با نرخ روز</span><b class="num ${sig ? (rv > 0 ? 'd' : 'c') : ''}">${formatUnitAmount(rv, 'irr')} <small>${sig ? (rv > 0 ? 'به نفع ما' : 'به نفع او') : 'سر به سر'}</small></b></div>${x.m.length ? `<small>بدون نرخ: ${escapeHtml(x.m.join('، '))}</small>` : ''}`;
};

const renderBalanceRowsHtml = balMap => {
  const rows = LEDGER_STATE.units.map(u => u[0]).filter(k => balMap[k]).map(k =>
    `<div class="b ${balMap[k] > 0 ? 'd' : 'c'}"><b class="num">${formatUnitAmount(balMap[k], k)}${['cb', 'cn'].includes(getUnitGroup(k)) ? ` <small>≈ ${formatNum(Math.abs(balMap[k]) * (LEDGER_STATE.cw[k] || 0))} گرم</small>` : ''}</b><small>${formatBalanceDirection(balMap[k])}</small></div>`
  ).join('');
  return (rows || '<small>تسویه‌شده</small>') + renderWeightSummaryHtml(balMap) + renderSilverWeightSummaryHtml(balMap);
};

// عدد به حروف
const ONES_WORDS = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه', 'ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
const TENS_WORDS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const HUNDREDS_WORDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
const SCALE_WORDS = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون', 'کوادریلیون', 'کوینتیلیون', 'سکستیلیون', 'سپتیلیون'];
const threeDigitsToWords = n => {
  const rem = n % 100;
  const tail = rem < 20 ? ONES_WORDS[rem] : TENS_WORDS[rem / 10 | 0] + (rem % 10 ? ' و ' + ONES_WORDS[rem % 10] : '');
  return [HUNDREDS_WORDS[n / 100 | 0], tail].filter(Boolean).join(' و ');
};
function numberToPersianWords(n) {
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n > Number.MAX_SAFE_INTEGER) return toPersianDigits(String(Math.round(n)));
  n = Math.floor(n);
  if (n <= 0) return '';
  const parts = [];
  let i = 0;
  while (n > 0 && i < SCALE_WORDS.length) {
    const chunk = n % 1000;
    if (chunk) parts.unshift(threeDigitsToWords(chunk) + (SCALE_WORDS[i] ? ' ' + SCALE_WORDS[i] : ''));
    n = Math.floor(n / 1000);
    i++;
  }
  return parts.join(' و ');
}
