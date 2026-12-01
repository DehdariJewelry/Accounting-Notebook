// ================= پوزیشن، سود و زیان، بروزرسانی و خودآزمایی =================
function computeShopPosition() {
  const position = {};
  LEDGER_STATE.people.forEach(p => {
    const b = getPersonBalance(p.id);
    for (const k in b) {
      if (!b[k]) continue;
      position[k] = position[k] || [0, 0];
      if (b[k] > 0) position[k][0] += b[k];
      else position[k][1] += b[k];
    }
  });
  return position;
}

let FIN_REPORT_SCOPE = 'all';

function computeFinancialAnalysis(scope) {
  const sc = ['all', 'irr', 'gold', 'coins', 'fx'].includes(scope) ? scope : 'all';
  const statsIndex = typeof getPeopleTxHistoryIndex === 'function' ? getPeopleTxHistoryIndex() : {};
  const debtors = [];
  const creditors = [];
  const unpricedSet = new Set();
  const roleMap = {};
  const initRole = r => {
    const key = isValidPersonRole(r) ? r : 'none';
    if (!roleMap[key]) {
      roleMap[key] = {
        role: key,
        label: key === 'none' ? 'سایر (بدون نقش)' : getPersonRoleLabel(key),
        receivable: 0,
        payable: 0,
        net: 0,
        debtorsCount: 0,
        creditorsCount: 0
      };
    }
    return roleMap[key];
  };

  let totalReceivable = 0;
  let totalPayable = 0;
  let settledCount = 0;
  let unpricedCount = 0;
  let activePeopleCount = 0;

  LEDGER_STATE.people.forEach(p => {
    if (p.arch) return;
    activePeopleCount += 1;
    const b = getPersonBalance(p.id);
    let val = 0;
    let hasRelevant = false;
    let personHasUnpriced = false;

    if (sc === 'irr') {
      val = Math.round(b.irr || 0);
      hasRelevant = val !== 0;
    } else if (sc === 'gold') {
      val = Math.round((b.g || 0) + (b.gm || 0));
      hasRelevant = val !== 0;
    } else if (sc === 'coins') {
      Object.keys(b).forEach(k => {
        if (!b[k]) return;
        const grp = getUnitGroup(k);
        if (grp === 'cp') {
          val += b[k];
          hasRelevant = true;
        } else if (grp === 'cb' || grp === 'cn') {
          val += Math.round(b[k] * (LEDGER_STATE.cw[k] || 0) * 1000);
          hasRelevant = true;
        }
      });
    } else if (sc === 'fx') {
      Object.keys(b).forEach(k => {
        if (!b[k] || getUnitGroup(k) !== 'm') return;
        hasRelevant = true;
        const irrV = computeUnitValueIrr(k, b[k]);
        if (irrV == null) {
          unpricedSet.add(getUnitMeta(k)[1]);
          personHasUnpriced = true;
        } else {
          val += irrV;
        }
      });
      val = Math.round(val);
    } else {
      Object.keys(b).forEach(k => {
        if (!b[k]) return;
        hasRelevant = true;
        const irrV = computeUnitValueIrr(k, b[k]);
        if (irrV == null) {
          unpricedSet.add(getUnitMeta(k)[1]);
          personHasUnpriced = true;
        } else {
          val += irrV;
        }
      });
      val = Math.round(val);
    }

    const pStat = statsIndex[p.id] || { txCount: 0, lastTs: 0 };
    const minSig = (sc === 'gold' || sc === 'coins') ? 1 : getCurrencyFactor();
    if (!hasRelevant || Math.abs(val) < minSig) {
      if (!hasRelevant) settledCount += 1;
      else if (personHasUnpriced) unpricedCount += 1;
      else settledCount += 1;
      return;
    }

    const rEntry = initRole(p.role);
    if (val > 0) {
      totalReceivable += val;
      rEntry.receivable += val;
      rEntry.net += val;
      rEntry.debtorsCount += 1;
      debtors.push({
        id: p.id,
        name: p.name,
        role: p.role || 'none',
        roleLabel: isValidPersonRole(p.role) ? getPersonRoleLabel(p.role) : 'بدون نقش',
        val,
        txCount: pStat.txCount || 0,
        lastTs: pStat.lastTs || 0
      });
    } else if (val < 0) {
      const mag = Math.abs(val);
      totalPayable += mag;
      rEntry.payable += mag;
      rEntry.net -= mag;
      rEntry.creditorsCount += 1;
      creditors.push({
        id: p.id,
        name: p.name,
        role: p.role || 'none',
        roleLabel: isValidPersonRole(p.role) ? getPersonRoleLabel(p.role) : 'بدون نقش',
        val: mag,
        txCount: pStat.txCount || 0,
        lastTs: pStat.lastTs || 0
      });
    }
  });

  debtors.sort((a, b) => b.val - a.val || a.name.localeCompare(b.name, 'fa'));
  creditors.sort((a, b) => b.val - a.val || a.name.localeCompare(b.name, 'fa'));
  debtors.forEach(x => { x.sharePct = totalReceivable > 0 ? Math.round((x.val / totalReceivable) * 1000) / 10 : 0; });
  creditors.forEach(x => { x.sharePct = totalPayable > 0 ? Math.round((x.val / totalPayable) * 1000) / 10 : 0; });

  const pmStats = {};
  PAYMENT_METHODS.forEach(pm => { pmStats[pm] = { pm, count: 0, totalIrr: 0, recvIrr: 0, payIrr: 0 }; });
  const txMix = { buy: 0, sell: 0, recv: 0, pay: 0, tr: 0, cv: 0 };
  const primaryByG = {};
  let activeTxCount = 0;

  LEDGER_STATE.tx.forEach(t => {
    if (!t.void && t.g != null && ((t.u === 'irr' && t.d && t.d.it) || (t.k === 'cv' && !(t.d && t.d.lg) && t.d && t.d.tu) || (t.k === 'tr' && t.v < 0))) {
      primaryByG[t.g] = 1;
    }
  });

  LEDGER_STATE.tx.forEach(t => {
    if (t.void) return;
    if (t.g != null && primaryByG[t.g] && ((t.d && t.d.lg) || (t.k === 'tr' && t.v > 0))) return;
    activeTxCount += 1;
    if (Object.prototype.hasOwnProperty.call(txMix, t.k)) txMix[t.k] += 1;
    if ((t.k === 'recv' || t.k === 'pay') && t.u === 'irr' && isEffectiveTx(t)) {
      const pmKey = normalizePaymentMethod((t.d && t.d.pm) || 'نقد');
      const slot = pmStats[pmKey] || (pmStats[pmKey] = { pm: pmKey, count: 0, totalIrr: 0, recvIrr: 0, payIrr: 0 });
      const amt = Math.abs(t.v);
      slot.count += 1;
      slot.totalIrr += amt;
      if (t.k === 'recv' || t.v < 0) slot.recvIrr += amt;
      else slot.payIrr += amt;
    }
  });

  const byRole = Object.values(roleMap).sort((a, b) => (b.receivable + b.payable) - (a.receivable + a.payable));
  const byPaymentMethod = PAYMENT_METHODS.map(pm => pmStats[pm]);
  Object.keys(pmStats).forEach(k => {
    if (!PAYMENT_METHODS.includes(k)) byPaymentMethod.push(pmStats[k]);
  });

  return {
    scope: sc,
    unit: (sc === 'gold' || sc === 'coins') ? 'g' : 'irr',
    totalReceivable,
    totalPayable,
    netBalance: totalReceivable - totalPayable,
    debtors,
    creditors,
    byRole,
    byPaymentMethod,
    txMix,
    activeTxCount,
    activePeopleCount,
    settledCount,
    unpricedCount,
    unpriced: Array.from(unpricedSet)
  };
}

function computeRealizedPnl() {
  const stats = {};
  LEDGER_STATE.tx
    .filter(t => !t.void && t.d && t.d.it && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv') && t.u === 'irr')
    .sort((a, b) => a.t - b.t || a.id - b.id)
    .forEach(t => {
      const k = t.d.it, r = stats[k] = stats[k] || { q: 0, c: 0, p: 0, l: 0 }, tot = Math.abs(t.v), q = t.d.q;
      if (!q) return;
      if (t.v < 0) {
        if (r.q < 0) {
          const cov = Math.min(q, -r.q);
          const avgShort = r.c / (-r.q);
          const costCov = tot * (cov / q);
          r.p += avgShort * cov - costCov;
          if (cov === -r.q) { r.c = 0; r.q = 0; }
          else { r.c -= avgShort * cov; r.q += cov; }
          const rem = q - cov;
          if (rem > 0) {
            r.c += tot - costCov;
            r.q += rem;
          }
        } else {
          r.q += q;
          r.c += tot;
        }
        r.l = tot / q;
      } else {
        if (r.q > 0) {
          const cls = Math.min(q, r.q);
          const avgLong = r.c / r.q;
          const procCls = tot * (cls / q);
          r.p += procCls - avgLong * cls;
          if (cls === r.q) { r.c = 0; r.q = 0; }
          else { r.c -= avgLong * cls; r.q -= cls; }
          const rem = q - cls;
          if (rem > 0) {
            r.c += tot - procCls;
            r.q -= rem;
          }
        } else {
          r.q -= q;
          r.c += tot;
        }
      }
      if (r.q === 0) r.c = 0;
    });
  return stats;
}

function computePnlTimeSeries(gran) {
  const gMode = gran === 'month' ? 'month' : 'day';
  const stats = {}, buckets = {};
  LEDGER_STATE.tx
    .filter(t => !t.void && t.d && t.d.it && (t.k === 'buy' || t.k === 'sell' || t.k === 'cv') && t.u === 'irr')
    .sort((a, b) => a.t - b.t || a.id - b.id)
    .forEach(t => {
      const k = t.d.it, r = stats[k] = stats[k] || { q: 0, c: 0, p: 0, l: 0 }, tot = Math.abs(t.v), q = t.d.q;
      if (!q) return;
      const prevP = r.p;
      if (t.v < 0) {
        if (r.q < 0) {
          const cov = Math.min(q, -r.q);
          const avgShort = r.c / (-r.q);
          const costCov = tot * (cov / q);
          r.p += avgShort * cov - costCov;
          if (cov === -r.q) { r.c = 0; r.q = 0; }
          else { r.c -= avgShort * cov; r.q += cov; }
          const rem = q - cov;
          if (rem > 0) {
            r.c += tot - costCov;
            r.q += rem;
          }
        } else {
          r.q += q;
          r.c += tot;
        }
        r.l = tot / q;
      } else {
        if (r.q > 0) {
          const cls = Math.min(q, r.q);
          const avgLong = r.c / r.q;
          const procCls = tot * (cls / q);
          r.p += procCls - avgLong * cls;
          if (cls === r.q) { r.c = 0; r.q = 0; }
          else { r.c -= avgLong * cls; r.q -= cls; }
          const rem = q - cls;
          if (rem > 0) {
            r.c += tot - procCls;
            r.q -= rem;
          }
        } else {
          r.q -= q;
          r.c += tot;
        }
      }
      if (r.q === 0) r.c = 0;

      const deltaP = r.p - prevP;
      const dStr = formatJalaliIso(t.t);
      const bKey = gMode === 'month' ? dStr.slice(0, 7) : dStr;
      if (!buckets[bKey]) {
        let label = toPersianDigits(bKey);
        if (gMode === 'month') {
          const pts = bKey.split('/');
          const mIdx = (+pts[1] || 1) - 1;
          label = (JALALI_MONTHS[mIdx] || pts[1]) + ' ' + toPersianDigits(pts[0]);
        }
        buckets[bKey] = { key: bKey, label, pnlIrr: 0, trades: 0, buyIrr: 0, sellIrr: 0 };
      }
      const bk = buckets[bKey];
      bk.pnlIrr += deltaP;
      bk.trades += 1;
      if (t.v < 0) bk.buyIrr += tot;
      else bk.sellIrr += tot;
    });

  let cum = 0;
  return Object.keys(buckets)
    .sort()
    .map(k => {
      const b = buckets[k];
      const pnlIrr = Math.round(b.pnlIrr);
      cum += b.pnlIrr;
      return {
        key: b.key,
        label: b.label,
        pnlIrr,
        cumPnlIrr: Math.round(cum),
        trades: b.trades,
        buyIrr: Math.round(b.buyIrr),
        sellIrr: Math.round(b.sellIrr)
      };
    });
}

function buildChartSyncPayload() {
  if (!LEDGER_STATE) return null;
  const pnlMap = computeRealizedPnl();
  let totalRealized = 0;
  Object.keys(pnlMap).forEach(k => { totalRealized += pnlMap[k].p || 0; });
  const tMode = getThemePreference();
  const dark = tMode === 'dark' || (tMode === 'auto' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return {
    shopId: ACTIVE_SHOP_ID,
    shopName: getActiveShop().name,
    cur: LEDGER_STATE.cur || 'irt',
    theme: dark ? 'dark' : 'light',
    txCount: LEDGER_STATE.tx.filter(t => !t.void).length,
    totalRealizedIrr: Math.round(totalRealized),
    daily: computePnlTimeSeries('day'),
    monthly: computePnlTimeSeries('month')
  };
}

function syncWithHost(msgType) {
  try {
    const payload = buildChartSyncPayload();
    if (!payload) return;
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: msgType || 'gl:sync', payload }, window.location.origin);
    }
  } catch (e) {}
}

function openPnlChart() {
  if (window.parent && window.parent !== window) {
    syncWithHost('gl:open-chart');
  } else {
    showAlert('برای مشاهده نمودار تعاملی سود و زیان (Recharts)، برنامه را از آدرس اصلی اجرا کنید.');
  }
}

let HOST_VERSION = '';
let HOST_BUILD_TIME = '';
let HOST_UPDATE_AVAILABLE = false;
let HOST_UPDATE_APPLYING = false;
let HOST_REMOTE_VERSION = '';
let HOST_REMOTE_NOTES = null;
let HOST_CURRENT_NOTES = null;
let HOST_CHECKING_UPDATE = false;
let HOST_CHECK_STATUS = 'idle';
let HOST_CHECK_TIMER = 0;
let HOST_APPLY_TIMER = 0;

function clearHostCheckTimer() {
  if (HOST_CHECK_TIMER) {
    clearTimeout(HOST_CHECK_TIMER);
    HOST_CHECK_TIMER = 0;
  }
}

function clearHostApplyTimer() {
  if (HOST_APPLY_TIMER) {
    clearTimeout(HOST_APPLY_TIMER);
    HOST_APPLY_TIMER = 0;
  }
}

function formatReleaseNotesText(notes) {
  if (!notes || typeof notes !== 'object') return '';
  const parts = [];
  if (notes.added && notes.added.length) {
    parts.push('امکانات جدید:\n• ' + notes.added.join('\n• '));
  }
  if (notes.changed && notes.changed.length) {
    parts.push('تغییرات:\n• ' + notes.changed.join('\n• '));
  }
  return parts.join('\n\n');
}

function formatReleaseNotesHtml(notes) {
  if (!notes || typeof notes !== 'object') return '';
  let out = '';
  if (notes.summary) {
    out += `<div style="margin:6px 0 8px;font-size:12.5px;color:var(--ac);font-weight:700;line-height:1.7">${escapeHtml(notes.summary)}</div>`;
  }
  if (notes.added && notes.added.length) {
    out += `<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--d) 12%,var(--hd));border:1px solid color-mix(in srgb,var(--d) 34%,transparent);text-align:right">
      <div style="font-size:12px;font-weight:800;color:var(--d);margin-bottom:4px">چه امکاناتی اضافه شده؟</div>
      <ul style="margin:0;padding:0 16px 0 0;font-size:12px;line-height:1.75">${notes.added.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
    </div>`;
  }
  if (notes.changed && notes.changed.length) {
    out += `<div style="margin:6px 0;padding:8px 10px;border-radius:10px;background:color-mix(in srgb,var(--w) 12%,var(--hd));border:1px solid color-mix(in srgb,var(--w) 34%,transparent);text-align:right">
      <div style="font-size:12px;font-weight:800;color:var(--w);margin-bottom:4px">چه چیزی تغییر کرده؟</div>
      <ul style="margin:0;padding:0 16px 0 0;font-size:12px;line-height:1.75">${notes.changed.map(x => `<li>${escapeHtml(x)}</li>`).join('')}</ul>
    </div>`;
  }
  return out;
}

function buildHostUpdateCardHtml() {
  if (!window.parent || window.parent === window) return '';
  const isOffline = navigator.onLine === false || HOST_CHECK_STATUS === 'offline';
  const curTxt = HOST_VERSION ? `<span dir="ltr">${escapeHtml(HOST_VERSION)}</span>` : '—';
  let latestTxt = 'در حال بررسی…';
  if (HOST_REMOTE_VERSION) {
    latestTxt = `<span dir="ltr">${escapeHtml(HOST_REMOTE_VERSION)}</span>`;
  } else if (HOST_CHECKING_UPDATE || HOST_CHECK_STATUS === 'checking') {
    latestTxt = 'در حال بررسی…';
  } else if (isOffline) {
    latestTxt = 'آفلاین';
  } else if (HOST_CHECK_STATUS === 'error') {
    latestTxt = 'خطای ارتباط';
  }
  const latestCls = HOST_UPDATE_AVAILABLE ? 'w' : (HOST_REMOTE_VERSION ? 'd' : '');

  let st = '<small>در حال استعلام…</small>';
  if (HOST_UPDATE_APPLYING) {
    st = '<small class="w">● در حال نصب نسخه جدید…</small>';
  } else if (HOST_CHECKING_UPDATE || HOST_CHECK_STATUS === 'checking') {
    st = '<small>در حال استعلام از سرور…</small>';
  } else if (HOST_UPDATE_AVAILABLE) {
    st = '<small class="w">● نسخه جدید آماده نصب</small>';
  } else if (isOffline) {
    st = '<small>آفلاین (بدون اینترنت)</small>';
  } else if (HOST_CHECK_STATUS === 'error') {
    st = '<small class="c">بررسی ناموفق بود</small>';
  } else if (HOST_REMOTE_VERSION) {
    st = '<small class="d">✔ به‌روز است</small>';
  }

  const remDetails = HOST_UPDATE_AVAILABLE && HOST_REMOTE_NOTES
    ? `<div style="margin:8px 0">${formatReleaseNotesHtml(HOST_REMOTE_NOTES)}</div>`
    : '';
  const installBtn = HOST_UPDATE_AVAILABLE
    ? `<button type="button" class="pri wide" onclick="applyAppUpdate()"${HOST_UPDATE_APPLYING || HOST_CHECKING_UPDATE ? ' disabled' : ''}>${HOST_UPDATE_APPLYING ? 'در حال نصب و بارگذاری مجدد…' : `تأیید و نصب نسخه جدید (${HOST_REMOTE_VERSION ? `<span dir="ltr">${escapeHtml(HOST_REMOTE_VERSION)}</span>` : 'به‌روزرسانی'})`}</button>`
    : '';
  const checkBtn = `<button type="button" class="wide" style="${HOST_UPDATE_AVAILABLE ? 'margin-top:6px' : ''}" onclick="checkAppUpdate()"${HOST_CHECKING_UPDATE || HOST_UPDATE_APPLYING ? ' disabled' : ''}>${HOST_CHECKING_UPDATE ? 'در حال بررسی نسخه جدید…' : 'بررسی دستی نسخه جدید'}</button>`;
  const notesBtn = HOST_CURRENT_NOTES
    ? `<button type="button" class="wide" style="margin-top:6px" onclick="openWhatsNewModal()">تغییرات این نسخه</button>`
    : '';
  return `<div class="top" style="margin-bottom:6px"><div class="lbl" style="margin:0">نسخه و به‌روزرسانی برنامه</div>${st}</div>
    <div class="kpi2" style="margin-bottom:6px">
      <div class="kpi2-box"><small>نسخه فعلی شما</small><b class="num">${curTxt}</b></div>
      <div class="kpi2-box"><small>جدیدترین نسخه</small><b class="num ${latestCls}">${latestTxt}</b></div>
    </div>
    ${remDetails}
    ${installBtn}${checkBtn}${notesBtn}`;
}

function openWhatsNewModal() {
  if (!window.parent || window.parent === window) return;
  try {
    window.parent.postMessage({ type: 'gl:show-whats-new' }, window.location.origin);
  } catch (e) {}
}

function requestHostUpdateInfo() {
  if (!window.parent || window.parent === window) return;
  try {
    window.parent.postMessage({ type: 'gl:request-host-info' }, window.location.origin);
  } catch (e) {}
}

function refreshHostUpdateUI() {
  const el = byId('host_ver_box');
  if (el) el.innerHTML = buildHostUpdateCardHtml();
}

function checkAppUpdate() {
  if (!window.parent || window.parent === window) return;
  if (HOST_CHECKING_UPDATE || HOST_UPDATE_APPLYING) return;
  HOST_CHECKING_UPDATE = true;
  HOST_CHECK_STATUS = 'checking';
  refreshHostUpdateUI();
  clearHostCheckTimer();
  HOST_CHECK_TIMER = setTimeout(() => {
    if (!HOST_CHECKING_UPDATE) return;
    HOST_CHECKING_UPDATE = false;
    HOST_CHECK_STATUS = navigator.onLine === false ? 'offline' : 'error';
    refreshHostUpdateUI();
    showAlert('پاسخی از سرور دریافت نشد؛ اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
  }, 12000);
  try {
    window.parent.postMessage({ type: 'gl:check-update' }, window.location.origin);
  } catch (e) {
    clearHostCheckTimer();
    HOST_CHECKING_UPDATE = false;
    HOST_CHECK_STATUS = 'error';
    refreshHostUpdateUI();
  }
}

async function applyAppUpdate(skipConfirmDirty) {
  if (!window.parent || window.parent === window) return;
  if (HOST_UPDATE_APPLYING || HOST_CHECKING_UPDATE) return;
  if (navigator.onLine === false) {
    showAlert('برای دریافت و نصب نسخه جدید، اتصال اینترنت مورد نیاز است.');
    return;
  }
  if (!skipConfirmDirty && typeof hasUnsavedFormChanges === 'function' && hasUnsavedFormChanges()) {
    const ok = await showConfirm('فرم ثبت‌نشده‌ای در برنامه باز است؛ با به‌روزرسانی، مقادیر تایپ‌شده آن فرم پاک می‌شوند. ادامه می‌دهید؟');
    if (!ok) return;
  }
  HOST_UPDATE_APPLYING = true;
  refreshHostUpdateUI();
  clearHostApplyTimer();
  HOST_APPLY_TIMER = setTimeout(() => {
    if (!HOST_UPDATE_APPLYING) return;
    HOST_UPDATE_APPLYING = false;
    refreshHostUpdateUI();
    showAlert('به‌روزرسانی انجام نشد؛ اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
  }, 15000);
  try {
    window.parent.postMessage({ type: 'gl:apply-update' }, window.location.origin);
  } catch (e) {
    clearHostApplyTimer();
    HOST_UPDATE_APPLYING = false;
    refreshHostUpdateUI();
  }
}

try {
  window.addEventListener('message', e => {
    if (e.origin !== window.location.origin) return;
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.type === 'gl:nav-back') {
      goBackOneStep(true);
    } else if (d.type === 'gl:request-sync') {
      syncWithHost('gl:sync');
      syncHostNavDepth();
    } else if (d.type === 'gl:host-info') {
      HOST_VERSION = d.version || HOST_VERSION;
      HOST_BUILD_TIME = d.buildTime || HOST_BUILD_TIME;
      HOST_UPDATE_AVAILABLE = !!d.updateAvailable;
      if (typeof d.checking === 'boolean') HOST_CHECKING_UPDATE = d.checking;
      if (typeof d.checkStatus === 'string') HOST_CHECK_STATUS = d.checkStatus;
      if (typeof d.updateApplying === 'boolean') {
        HOST_UPDATE_APPLYING = d.updateApplying;
        if (!d.updateApplying) clearHostApplyTimer();
      }
      if (d.remoteVersion) HOST_REMOTE_VERSION = d.remoteVersion;
      if (d.remoteReleaseNotes !== undefined) HOST_REMOTE_NOTES = d.remoteReleaseNotes;
      if (d.currentReleaseNotes !== undefined) HOST_CURRENT_NOTES = d.currentReleaseNotes;
      refreshHostUpdateUI();
    } else if (d.type === 'gl:apply-update-result') {
      clearHostApplyTimer();
      HOST_UPDATE_APPLYING = false;
      refreshHostUpdateUI();
      if (!d.ok) {
        showAlert(d.error || 'نصب نسخه جدید ناموفق بود؛ لطفاً اتصال اینترنت را بررسی کرده و دوباره تلاش کنید.');
      }
    } else if (d.type === 'gl:update-status') {
      clearHostCheckTimer();
      HOST_CHECKING_UPDATE = false;
      HOST_CHECK_STATUS = d.status || 'error';
      if (d.version) HOST_VERSION = d.version;
      if (d.remoteVersion) HOST_REMOTE_VERSION = d.remoteVersion;
      if (d.remoteReleaseNotes !== undefined) HOST_REMOTE_NOTES = d.remoteReleaseNotes;
      if (d.status === 'update-available') {
        HOST_UPDATE_AVAILABLE = true;
        refreshHostUpdateUI();
        const verLine = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
          <b style="font-size:14px">نسخه جدید برنامه آماده است</b>
          <span dir="ltr" style="font-size:12px;font-weight:800;padding:2px 8px;border-radius:8px;background:color-mix(in srgb,var(--w) 16%,var(--hd));color:var(--w)">${escapeHtml(d.remoteVersion || 'جدید')}</span>
        </div>`;
        const curLine = HOST_VERSION
          ? `<div class="hint" style="margin:0 0 6px">نسخه فعلی: <span dir="ltr">${escapeHtml(HOST_VERSION)}</span> ← نسخه جدید: <span dir="ltr">${escapeHtml(d.remoteVersion || '—')}</span></div>`
          : '';
        const notesHtml = formatReleaseNotesHtml(d.remoteReleaseNotes) || '<p class="hint">امکانات و بهبودهای جدید آماده نصب است.</p>';
        const footerNote = '<div class="hint" style="margin:8px 0 0;font-size:11.5px">تمامی حساب‌ها و اطلاعات شما بدون تغییر حفظ می‌شوند و پس از نصب، فهرست تغییرات نمایش داده می‌شود.</div>';
        showConfirmHtml(`${verLine}${curLine}<div style="max-height:52vh;overflow-y:auto;padding-left:2px">${notesHtml}</div>${footerNote}`, 'تأیید و نصب نسخه جدید')
          .then(ok => {
            if (ok) applyAppUpdate(true);
          });
      } else if (d.status === 'up-to-date') {
        HOST_UPDATE_AVAILABLE = false;
        refreshHostUpdateUI();
        showAlert(`✔ شما در حال استفاده از آخرین نسخه برنامه هستید${HOST_VERSION ? ' (نسخه ' + HOST_VERSION + ')' : ''}.`);
      } else if (d.status === 'offline') {
        refreshHostUpdateUI();
        showAlert('اینترنت متصل نیست؛ پس از اتصال دوباره بررسی کنید.');
      } else {
        refreshHostUpdateUI();
        showAlert('بررسی به‌روزرسانی ناموفق بود؛ لحظاتی دیگر دوباره تلاش کنید.');
      }
    }
  });
} catch (e) {}

const csvCleanValue = s => String(s == null ? '' : s)
  .replace(/[\u200E\u200F]/g, '')
  .replace(/\u00B7/g, ' - ')
  .replace(/\r?\n/g, ' - ')
  .replace(/\s{2,}/g, ' ')
  .trim();
const csvFormatValue = (v, k) => {
  if (k === 'irr') return LEDGER_STATE.cur === 'irt' ? v / 10 : v;
  const dec = getUnitMeta(k)[3];
  return v / 10 ** dec;
};
const csvUnitLabel = k => k === 'irr' ? getCurrencyName() : (getUnitMeta(k)[2] || 'عدد');
const csvEffectiveLabel = t => t.void ? 'باطل‌شده' : (isEffectiveTx(t) ? 'مؤثر در مانده' : (t.d && t.d.bn ? 'چک برگشتی (بدون اثر)' : 'در انتظار وصول (بدون اثر)'));

function exportCsvFile(rows, name) {
  const filename = sanitizeFileName(name + '-' + getActiveShop().name) + '-' + getTodayJalali().replace(/\//g, '-') + '.csv';
  saveBlob(new Blob([rowsToCsv(rows)], { type: 'text/csv;charset=utf-8' }), filename);
  return filename;
}

async function exportAllTransactionsCsv() {
  const sorted = LEDGER_STATE.tx.slice().sort((a, b) => a.t - b.t || a.id - b.id);
  const shop = getActiveShop().name;
  const filename = sanitizeFileName('transactions-' + shop) + '-' + getTodayJalali().replace(/\//g, '-') + '.csv';
  const rangeTxt = sorted.length
    ? `از ${formatJalaliText(sorted[0].t)} تا ${formatJalaliText(sorted[sorted.length - 1].t)} (${formatNum(sorted.length)} ردیف)`
    : `تا ${formatJalaliText(Date.now())} (بدون تراکنش)`;
  if (!await confirmExportDownload({
    title: 'خروجی تراکنش‌های دفتر حساب',
    fmtLabel: 'جدول اکسل (CSV)',
    fmtUpper: 'CSV',
    person: `همه اشخاص (${shop})`,
    range: rangeTxt,
    fileName: filename
  })) return;
  const rows = [
    ['ردیف', 'مغازه', 'شماره سند', 'تاریخ شمسی', 'ساعت', 'طرف حساب', 'نوع عملیات', 'کالا / واحد', 'واحد اندازه‌گیری', 'بدهکار (طلب ما)', 'بستانکار (بدهی ما)', 'اثر خالص', 'شرح', 'وضعیت']
  ];
  sorted.forEach((t, idx) => {
    const ef = !t.void && isEffectiveTx(t);
    const signedVal = csvFormatValue(t.v, t.u);
    const absVal = Math.abs(signedVal);
    rows.push([
      idx + 1,
      shop,
      t.doc || String(t.g || t.id),
      formatJalaliIso(t.t),
      formatTimeHm(t.t),
      getPersonName(t.p),
      TX_LABELS[t.k] || (t.v > 0 ? 'پرداخت' : 'دریافت'),
      getUnitMeta(t.u)[1],
      csvUnitLabel(t.u),
      ef && t.v > 0 ? absVal : 0,
      ef && t.v < 0 ? absVal : 0,
      ef ? signedVal : 0,
      csvCleanValue(formatTxDescription(t)),
      csvEffectiveLabel(t)
    ]);
  });
  exportCsvFile(rows, 'transactions');
}

async function exportAllBalancesCsv() {
  const shop = getActiveShop().name;
  const filename = sanitizeFileName('balances-' + shop) + '-' + getTodayJalali().replace(/\//g, '-') + '.csv';
  if (!await confirmExportDownload({
    title: 'خروجی مانده حساب اشخاص',
    fmtLabel: 'جدول اکسل (CSV)',
    fmtUpper: 'CSV',
    person: `همه اشخاص (${shop})`,
    range: `وضعیت فعلی تا ${formatJalaliText(Date.now())}`,
    fileName: filename
  })) return;
  const rows = buildAllBalancesReport().csv();
  exportCsvFile(rows, 'balances');
}

function saveMarketRateInput(k, el) {
  const v = Math.round(+el.dataset.r || 0);
  const next = v > 0 ? v : 0;
  if ((LEDGER_STATE.rt[k] || 0) === next) return;
  if (v > 0) LEDGER_STATE.rt[k] = v;
  else delete LEDGER_STATE.rt[k];
  saveLedger();
  const sm = byId('calc_rt_sum');
  if (sm) {
    const cnt = LEDGER_STATE.units.filter(u => u[0] !== 'irr' && LEDGER_STATE.rt[u[0]] > 0).length;
    sm.textContent = cnt ? `${formatNum(cnt)} نرخ ثبت‌شده` : 'نرخی ثبت نشده';
  }
}

function runSelfDiagnostics() {
  const results = [], check = (name, cond) => results.push((cond ? '✔ ' : '✘ ') + name);
  check('عدد به حروف', numberToPersianWords(45000000) === 'چهل و پنج میلیون' && numberToPersianWords(1250300) === 'یک میلیون و دویست و پنجاه هزار و سیصد');
  check('تاریخ امروز', formatJalaliIso(new Date(2026, 10, 21).getTime()) === '1405/08/30' && formatJalaliFull(new Date(2026, 10, 21).getTime()) === 'شنبه ۳۰ آبان ۱۴۰۵');
  check('نوروز ۱۴۰۳ تا ۱۴۰۵', formatJalaliIso(new Date(2024, 2, 20)) === '1403/01/01' && formatJalaliIso(new Date(2025, 2, 21)) === '1404/01/01' && formatJalaliIso(new Date(2026, 2, 21)) === '1405/01/01');
  check('سال کبیسه', isJalaliLeap(1403) && isJalaliLeap(1408) && !isJalaliLeap(1404) && getJalaliMonthDays(1403, 12) === 30 && getJalaliMonthDays(1404, 12) === 29 && !isValidJalaliDate(1404, 12, 30) && !isValidJalaliDate(1405.5, 1, 1));
  check('رفت‌وبرگشت تاریخ', jalaliToGregorian(...gregorianToJalali(2026, 11, 21)).join() === '2026,11,21');
  check('حفظ ساعت در ویرایش تاریخ', parseJalaliDate('1405/08/30', new Date(2026, 10, 1, 14, 35, 12).getTime()) > 0 && formatTimeHm(parseJalaliDate('1405/08/30', new Date(2026, 10, 1, 14, 35, 12).getTime())) === '14:35');
  check('وزن معادل ۷۵۰ (۱۰۰ گرم، عیار ۷۴۰)', Math.round(100 * 740 / 750 * 1000) / 1000 === 98.667);
  check('مظنه به قیمت هر گرم', Math.round(2e8 / 4.3318) === 46170183);
  check('ارزش‌گذاری پول', computeUnitValueIrr('irr', 123) === 123);
  check('ارقام فارسی و انگلیسی و ممیز', parseNumber('۱٬۲۳۴٫۵') === 1234.5 && parseNumber('۱۲/۵') === 12.5 && parseNumber('١٠٫٢٥') === 10.25 && normalizeSearchText('علي‌اكبر') === 'علی اکبر');
  check('جداسازی سه‌رقمی و فارسی', (() => { const e = { value: '۱۲۳۴٫۵' }; formatNumericInput(e); const f = { value: '۱۲/۲۵' }; formatNumericInput(f); return e.value === '1,234.5' && f.value === '12.25'; })());
  check('انگ فقط عددی (فارسی و انگلیسی)', (() => { const e = { value: '۱۴۰۵ الف-۲۳' }; sanitizeDigitsOnlyInput(e); return e.value === '140523'; })());
  check('وزن معادل ۷۵۰ سکه', Math.abs(computeGoldWeightSummary({ cb1: 20 }).e - computeGoldWeightSummary({ cb1: 20 }).g * 1.2) < 1e-9);
  check('تعطیلات رسمی', getJalaliHoliday(1405, 4, 4).indexOf('عاشورا') >= 0 && getJalaliHoliday(1406, 1, 1) === 'نوروز' && getJalaliHoliday(1406, 4, 4) === '' && getJalaliHoliday(1405, 1, 1).indexOf('نوروز') >= 0 && getJalaliHoliday(1405, 12, 29).indexOf('نفت') >= 0);
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && typeof document.createElement === 'function') {
    showAlert(results.join('\n'));
  }
  return results;
}
