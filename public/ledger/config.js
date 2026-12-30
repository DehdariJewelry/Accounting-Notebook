// ================= ثابت‌ها، وضعیت سراسری و تنظیمات پایه =================
const byId = id => document.getElementById(id);
const queryAll = sel => document.querySelectorAll(sel);
const SCHEMA_VERSION = 5;

// واحدها: [کلید، نام، پسوند، رقم اعشار]. پول همیشه به ریال ذخیره می‌شود.
const BASE_UNITS = [
  ['g', 'آبشده', 'گرم', 3],
  ['gm', 'طلای متفرقه', 'گرم', 3],
  ['cb1', 'تمام بانکی', 'عدد', 0],
  ['cb2', 'نیم بانکی', 'عدد', 0],
  ['cb3', 'ربع بانکی', 'عدد', 0],
  ['c4', 'سکه گرمی بانکی', 'عدد', 0],
  ['cn1', 'تمام غیربانکی', 'عدد', 0],
  ['cn2', 'نیم غیربانکی', 'عدد', 0],
  ['cn3', 'ربع غیربانکی', 'عدد', 0],
  ['cp', 'پارسیان', 'گرم', 3],
  ['ag', 'ساچمه / آبشده نقره (۹۹۹)', 'گرم', 3],
  ['agb', 'شمش نقره (۹۹۹)', 'گرم', 3],
  ['agm', 'نقره متفرقه (۹۲۵)', 'گرم', 3],
  ['irr', 'ریال', '', 0],
  ['usd', 'دلار', '', 2],
  ['eur', 'یورو', '', 2],
  ['aed', 'درهم', '', 2]
];
const DEFAULT_COIN_WEIGHTS = { cb1: 8.13, cb2: 4.06, cb3: 2.03, cn1: 8.13, cn2: 4.06, cn3: 2.03, c4: 1.01 };
const FIXED_COIN_PURITIES = { cb: 900, cn: 900, cp: 750 };
const SILVER_BAR_PRESETS = [100, 250, 500, 1000];
const SILVER_BAR_BRANDS = ['اماراتی', 'نادر ترک', 'پمپ سوئیس', 'والکامبی', 'آرگور هرائوس', 'ایرانی', 'کادویی'];
const GOLD_BAR_PRESETS = [1, 2.5, 5, 10, 31.103, 50, 100, 250, 500, 1000];
const GOLD_BAR_MAKERS = ['پمپ سوئیس (PAMP)', 'والکامبی (Valcambi)', 'آرگور هرائوس', 'نادر ترک', 'اماراتی', 'بانک مرکزی', 'زرگر داخلی'];
const DEFAULT_MIZAN_DIVISOR = 4.3318;

// نقش اشخاص
const PERSON_ROLES = [
  ['wholesaler', 'بنکدار'],
  ['customer', 'مشتری'],
  ['colleague', 'همکار'],
  ['staff', 'پرسنل'],
  ['lab', 'آزمایشگاه']
];
const PERSON_ROLE_MAP = {
  wholesaler: 'بنکدار',
  customer: 'مشتری',
  colleague: 'همکار',
  staff: 'پرسنل',
  lab: 'آزمایشگاه'
};
const isValidPersonRole = r => Object.prototype.hasOwnProperty.call(PERSON_ROLE_MAP, r);
const getPersonRoleLabel = r => PERSON_ROLE_MAP[r] || '';

const TX_LABELS = {
  buy: 'خرید',
  sell: 'فروش',
  recv: 'دریافت',
  pay: 'پرداخت',
  open: 'مانده اول دوره',
  tr: 'حواله',
  cv: 'تبدیل / تسویه',
  bundle: 'سند چندردیفی',
  bounce: 'برگشت چک'
};
const TX_BTN_CLASSES = {
  buy: 't-buy',
  sell: 't-sell',
  recv: 't-recv',
  pay: 't-pay',
  open: 'pri',
  tr: 't-tr',
  cv: 't-cv',
  bundle: 't-bundle'
};
const PAYMENT_METHODS = ['حواله بانکی', 'نقد', 'کارت به کارت', 'پوز', 'چک'];
const normalizePaymentMethod = pm => {
  const s = String(pm || '').trim();
  if (s === 'کارت‌به‌کارت') return 'کارت به کارت';
  return PAYMENT_METHODS.includes(s) ? s : (s || 'نقد');
};
const MODE_HINTS = {
  buy: 'با ثبت خرید، شما مبلغ کل را به او بدهکار می‌شوید و کالا را از او طلبکار.',
  sell: 'با ثبت فروش، او مبلغ کل را به شما بدهکار می‌شود و شما کالا را به او بدهکار.',
  tr: 'مقدار از حساب پرداخت‌کننده کم و به حساب دریافت‌کننده اضافه می‌شود.',
  cv: 'تبدیل / فیکس کردن حساب: بستن بدهی یا طلب قبلی بین «پول» و «طلای ۷۵۰» یا «نقره ۹۹۹» با نرخ توافقی، بدون تحویل فیزیکی جدید؛ سایر مانده‌های کالایی دست‌نخورده باقی می‌مانند.',
  open: 'برای شروع کار: مانده قبلی شخص را بدون ساختن تراکنش ساختگی وارد کنید.'
};

const SHOPS_STORAGE_KEY = 'goldledger.shops';
let SHOPS_REGISTRY = { activeId: 'default', shops: [{ id: 'default', name: 'مغازه اصلی', created: Date.now() }] };
let ACTIVE_SHOP_ID = 'default';
let STORAGE_EVENT_HANDLER = null;
let LEDGER_STATE = null;
let RAW_STORAGE_DATA = null;
let STORAGE_FULL = false;
let STATE_REV_GEN = 0;
let CORRUPT_DATA_FLAG = 0;
let KNOWN_SAVED_REV = 0;
let ACTIVE_IDB = null;
let MERGE_NOTICE_PENDING = 0;
let SAVE_PENDING = 0;
let ACTIVE_SAVE_LOOP = null;
let SHOP_BROADCAST = null;
let NAV_STACK = [];

const createEmptyLedger = () => ({
  people: [],
  tx: [],
  units: BASE_UNITS.map(u => u.slice()),
  cw: Object.assign({}, DEFAULT_COIN_WEIGHTS),
  rt: {},
  safe: { goods: [], melted: [], bullions: [] },
  dead: {},
  log: [],
  user: '',
  rev: 0,
  n: 1,
  docSeq: 1,
  ver: SCHEMA_VERSION,
  cur: 'irt',
  dp: 3
});
const generateUid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const deepClone = x => JSON.parse(JSON.stringify(x));

const sanitizeShopText = (v, maxLen) => String(v == null ? '' : v).replace(/[<>&"`']/g, '').trim().slice(0, maxLen || 120);

function normalizeShop(shopObj) {
  const out = {
    id: String(shopObj.id).replace(/[^a-zA-Z0-9_-]/g, '') || 'default',
    name: sanitizeShopText(shopObj.name, 50) || 'مغازه',
    created: Math.round(+shopObj.created) || Date.now()
  };
  const addr = sanitizeShopText(shopObj.addr, 140);
  const phone = sanitizeShopText(shopObj.phone, 40);
  const note = sanitizeShopText(shopObj.note, 140);
  if (addr) out.addr = addr;
  if (phone) out.phone = phone;
  if (note) out.note = note;
  return out;
}

function loadShopsRegistry() {
  let rawObj = null;
  try { rawObj = JSON.parse(localStorage.getItem(SHOPS_STORAGE_KEY) || 'null'); } catch (e) {}
  if (rawObj && typeof rawObj === 'object' && Array.isArray(rawObj.shops) && rawObj.shops.length) {
    const seen = {};
    const list = rawObj.shops
      .filter(s => s && typeof s.id === 'string' && s.id.trim())
      .map(normalizeShop)
      .filter(s => !seen[s.id] && (seen[s.id] = 1));
    if (list.length) {
      const act = list.some(s => s.id === rawObj.activeId) ? rawObj.activeId : list[0].id;
      SHOPS_REGISTRY = { activeId: act, shops: list };
      ACTIVE_SHOP_ID = act;
      return SHOPS_REGISTRY;
    }
  }
  SHOPS_REGISTRY = { activeId: 'default', shops: [{ id: 'default', name: 'مغازه اصلی', created: Date.now() }] };
  ACTIVE_SHOP_ID = 'default';
  try { localStorage.setItem(SHOPS_STORAGE_KEY, JSON.stringify(SHOPS_REGISTRY)); } catch (e) {}
  return SHOPS_REGISTRY;
}

function saveShopsRegistry() {
  try { localStorage.setItem(SHOPS_STORAGE_KEY, JSON.stringify(SHOPS_REGISTRY)); } catch (e) { STORAGE_FULL = true; }
}

const getActiveShop = id => {
  const targetId = id || ACTIVE_SHOP_ID;
  return SHOPS_REGISTRY.shops.find(s => s.id === targetId) || SHOPS_REGISTRY.shops[0];
};
const isDefaultShop = id => (id || ACTIVE_SHOP_ID) === 'default';
const getShopStorageKey = id => isDefaultShop(id) ? 'goldledger.data' : ('goldledger.data.' + (id || ACTIVE_SHOP_ID));
const getShopDbName = id => isDefaultShop(id) ? 'goldledger' : ('goldledger.shop.' + (id || ACTIVE_SHOP_ID));
const getShopChannelName = id => isDefaultShop(id) ? 'goldledger' : ('goldledger.shop.' + (id || ACTIVE_SHOP_ID));
const getShopBackupKey = id => isDefaultShop(id) ? 'goldledger.lastbackup' : ('goldledger.lastbackup.' + (id || ACTIVE_SHOP_ID));
const getShopPreMigrationKey = id => isDefaultShop(id) ? 'zd_premig' : ('goldledger.premig.' + (id || ACTIVE_SHOP_ID));
const getShopPreIdbKey = id => isDefaultShop(id) ? 'goldledger.pre-idb' : ('goldledger.pre-idb.' + (id || ACTIVE_SHOP_ID));
const getShopCorruptKey = id => isDefaultShop(id) ? 'zd_corrupt' : ('goldledger.corrupt.' + (id || ACTIVE_SHOP_ID));
const getShopShadowKey = id => isDefaultShop(id) ? 'goldledger.shadow' : ('goldledger.shadow.' + (id || ACTIVE_SHOP_ID));
const getShopEq750Key = id => isDefaultShop(id) ? 'goldledger.tools.eq750' : ('goldledger.tools.eq750.' + (id || ACTIVE_SHOP_ID));

function updateHeaderShopLabel() {
  const lb = byId('shop-label');
  if (lb) lb.textContent = getActiveShop().name;
}
