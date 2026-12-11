'use strict';

/* =====================================================================
 * Dakhil's Wallet
 * Client-side expense tracker: import bank statements (CSV/XLSX),
 * auto-categorize transactions, review them on a dashboard, and edit.
 * Data lives in localStorage under STORAGE_KEY.
 * ===================================================================== */

const STORAGE_KEY = 'json_database';
const RULES_KEY = 'category_rules';
const TAB_KEY = 'activeTab';
const SETTINGS_KEY = 'wallet_settings';

/* Flagging settings (editable on the Review tab). */
const DEFAULT_SETTINGS = {
    largePurchase: 500,    // any purchase at or above this is flagged
    largePayment: 3000,    // any payment/credit at or above this is flagged
    sensitivity: 3.5,      // robust z-score cut-off for "unusual for its category"
    minOutlier: 75,        // never call something under this an outlier
};

/* Reimbursement status stored on a row as row.Reimbursement */
const REIMB_PENDING = 'pending';
const REIMB_DONE = 'reimbursed';
const MOBILE_QUERY = window.matchMedia('(max-width: 760px)');

const USERS = ['Masood', 'Hamide'];

/* ---------------------------------------------------------------------
 * Categories
 * Spending categories have fixed colors (assigned in a fixed order so a
 * category keeps its color in every chart, whatever the filter).
 * ------------------------------------------------------------------- */
const PAYMENTS = 'payments and credits';
const EXCLUDE = 'exclude';
const OTHER = 'other';

const CATEGORY_COLORS = {
    'groceries': '#257de0',
    'food & drink': '#f47230',
    'shopping': '#00b894',
    'travel': '#f2a600',
    'bills': '#ee7fac',
    'health & wellness': '#008a17',
    'pet': '#6a4ce2',
    'other': '#9e9e9e',
    'payments and credits': '#ec4647',
    'exclude': '#c2c2c2',
};
const CATEGORY_LIST = Object.keys(CATEGORY_COLORS);
const SPENDING_CATEGORIES = CATEGORY_LIST.filter(c => c !== PAYMENTS && c !== EXCLUDE);
const SERIES_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];

/* ---------------------------------------------------------------------
 * Categorization rules
 *
 * Keywords are matched against a normalized description on WORD
 * boundaries (so "eat" no longer matches "Seattle", "fee" no longer
 * matches "coffee", "att" no longer matches "Matt"). A keyword ending
 * in "*" matches as a prefix ("restau*" matches "restaurant").
 *
 * Rules are checked in order, first match wins. `generic: true` rules
 * are weak signals: they are only used when the bank's own category
 * gives no answer.
 * ------------------------------------------------------------------- */
const RULES = [
    // --- payments & credits (specific phrases first) ---
    { sub: 'card payment', category: PAYMENTS, keywords: ['payment thank you', 'autopay', 'auto pay', 'automatic payment', 'online payment', 'mobile payment', 'payment received', 'epayment', 'ach pmt', 'online pymt', 'internet payment', 'payments and credits'] },
    { sub: 'rewards', category: PAYMENTS, keywords: ['cash back', 'cashback', 'statement credit', 'reward*', 'rebate*', 'award*'] },
    { sub: 'fees & interest', category: PAYMENTS, keywords: ['annual fee', 'annual membership fee', 'late fee', 'foreign transaction fee', 'interest charge*', 'finance charge', 'fees & adjustments'] },
    { sub: 'deposit', category: PAYMENTS, keywords: ['ach deposit', 'direct deposit', 'mobile deposit'] },

    // --- food delivery (before "uber") ---
    { sub: 'delivery', category: 'food & drink', keywords: ['uber eats', 'ubereats', 'doordash', 'dd doordash', 'grubhub', 'seamless', 'postmates', 'caviar'] },

    // --- streaming & subscriptions (before "amazon"/"apple") ---
    { sub: 'streaming', category: 'bills', keywords: ['netflix', 'hulu', 'hbo', 'hbo max', 'disney plus', 'disneyplus', 'spotify', 'apple.com bill', 'youtube premium', 'youtubepremium', 'google youtube', 'prime video', 'paramount', 'peacock', 'audible', 'sirius*', 'pandora'] },

    // --- groceries ---
    { sub: 'walmart', category: 'groceries', keywords: ['walmart', 'wal mart', 'wm supercenter', 'merchandise + walmard'] },
    { sub: 'whole foods', category: 'groceries', keywords: ['whole foods', 'wholefds'] },
    { sub: "trader joe's", category: 'groceries', keywords: ['trader joe*'] },
    { sub: 'costco', category: 'groceries', keywords: ['costco'] },
    { sub: 'aldi', category: 'groceries', keywords: ['aldi'] },
    { sub: 'wegmans', category: 'groceries', keywords: ['wegmans'] },
    { sub: 'save a lot', category: 'groceries', keywords: ['save a lot'] },
    { sub: 'wawa', category: 'groceries', keywords: ['wawa'] },
    { sub: 'net cost', category: 'groceries', keywords: ['net cost'] },
    { sub: 'supermarket', category: 'groceries', keywords: ['h mart', 'hmart', 'lidl', 'kroger', 'safeway', 'shoprite', 'stop & shop', 'giant', 'acme', 'publix', 'food lion', 'sprouts', "bj's wholesale", 'bjs wholesale', "sam's club", 'sams club', 'instacart', 'patel brothers', 'h e b', 'heb', 'harris teeter', 'weis', 'fresh market', 'freshdirect'] },

    // --- food & drink ---
    { sub: 'coffee shop', category: 'food & drink', keywords: ['starbucks', 'dunkin*', "peet's", 'peets', 'tim hortons', 'cafe', 'café', 'coffee', 'espresso', 'bubble tea', 'boba', 'tea house', 'teahouse'] },
    { sub: 'fast food', category: 'food & drink', keywords: ["mcdonald's", 'mcdonalds', 'burger king', "wendy's", 'wendys', 'chick fil a', 'chipotle', 'taco bell', 'subway', 'five guys', 'shake shack', 'popeyes', 'kfc', 'panera', "domino's", 'dominos', 'papa john*', 'pizza hut', 'wingstop', 'sweetgreen', 'cava', 'jersey mike*', 'qdoba', 'halal guys', 'panda express', 'in n out', 'arby*', 'sonic drive'] },
    { sub: 'bar', category: 'food & drink', keywords: ['bar', 'pub', 'brewing', 'brewery', 'beer', 'wine*', 'liquor*', 'liquer', 'spirits', 'tavern', 'taproom'] },
    { sub: 'dessert', category: 'food & drink', keywords: ['ice cream', 'bakery', 'donut*', 'doughnut*', 'dessert*', 'gelato', 'creamery', 'cold stone', 'baskin'] },
    { sub: 'restaurants', category: 'food & drink', keywords: ['tst', 'restau*', 'pizza*', 'pizzeria', 'grill', 'kitchen', 'diner', 'bistro', 'sushi', 'ramen', 'taqueria', 'steakhouse', 'bbq', 'deli', 'eatery', 'cantina', 'trattoria', 'kebab', 'shawarma', 'burger*', 'noodle*', 'thai', 'pho', 'tacos'] },

    // --- travel ---
    { sub: 'airline', category: 'travel', keywords: ['airline*', 'airways', 'delta air*', 'united air*', 'american air*', 'jetblue', 'southwest air*', 'spirit air*', 'frontier air*', 'alaska air*', 'lufthansa', 'emirates', 'qatar air*', 'turkish air*', 'klm', 'air france', 'british airways', 'air canada'] },
    { sub: 'hotel', category: 'travel', keywords: ['hotel*', 'inn', 'motel', 'resort', 'marriott', 'hilton', 'hyatt', 'sheraton', 'westin', 'airbnb', 'arbnb', 'vrbo', 'booking.com', 'hotels.com'] },
    { sub: 'booking & tickets', category: 'travel', keywords: ['expedia', 'priceline', 'kayak', 'ticket*', 'ticketmaster', 'stubhub', 'eventbrite', 'seatgeek'] },
    { sub: 'transportation', category: 'travel', keywords: ['uber', 'lyft', 'taxi', 'amtrak', 'nj transit', 'njt', 'septa', 'mta', 'path', 'greyhound', 'parking', 'parkmobile', 'park mobile', 'spothero', 'avis', 'hertz', 'enterprise rent*', 'budget rent*', 'national car', 'car rental', 'zipcar', 'citi bike', 'lime'] },
    { sub: 'entertainment', category: 'travel', keywords: ['cinema*', 'amc', 'regal', 'theater', 'theatre', 'museum', 'bowling', 'golf', 'concert', 'zoo', 'aquarium'] },

    // --- bills ---
    { sub: 'phone & internet', category: 'bills', keywords: ['verizon', 'at&t', 'att', 't mobile', 'tmobile', 'sprint', 'cricket', 'mint mobile', 'visible', 'comcast', 'xfinity', 'spectrum', 'optimum', 'fios', 'directv', 'dish network', 'internet', 'wireless', 'cable'] },
    { sub: 'utilities', category: 'bills', keywords: ['electric*', 'pse&g', 'pseg', 'con ed', 'coned', 'peco', 'pg&e', 'duke energy', 'national grid', 'water', 'sewer', 'trash', 'recycling', 'energy', 'utility', 'utilities'] },
    { sub: 'gas station', category: 'bills', keywords: ['shell', 'exxon*', 'mobil', 'bp', 'chevron', 'sunoco', 'citgo', 'valero', 'speedway', 'marathon petro*', 'gulf oil', 'quickchek', 'sheetz', 'racetrac', 'circle k', 'fuel', 'gas', 'gasoline', 'gas station'] },
    { sub: 'auto & insurance', category: 'bills', keywords: ['geico', 'progressive', 'state farm', 'allstate', 'liberty mutual', 'insurance', 'ez pass', 'ezpass', 'e zpass', 'e zpassnj', 'autozone', 'advance auto', 'pep boys', 'jiffy lube', 'valvoline', 'car wash', 'carwash', 'automotive', 'auto parts', 'car repair', 'car service', 'tire*', 'dmv', 'njmvc', 'mvc'] },
    { sub: 'home', category: 'bills', keywords: ['home depot', "lowe's", 'lowes', 'home improvement', 'ace hardware', 'hardware', 'menards'] },

    // --- health & wellness ---
    { sub: 'pharmacy', category: 'health & wellness', keywords: ['cvs', 'walgreens', 'rite aid', 'pharmacy', 'duane reade'] },
    { sub: 'fitness', category: 'health & wellness', keywords: ['gym', 'fitness', 'planet fitness', 'la fitness', 'equinox', 'peloton', 'yoga', 'crunch'] },
    { sub: 'health care', category: 'health & wellness', keywords: ['medical', 'clinic', 'hospital', 'dental', 'dentist', 'doctor', 'urgent care', 'optometr*', 'labcorp', 'lab corp', 'quest diag*', 'physician*', 'pediatric*', 'dermatolog*', 'health', 'wellness'] },

    // --- pet ---
    { sub: 'pet', category: 'pet', keywords: ['petco', 'petsmart', 'chewy', 'pet', 'pets', 'vet', 'veterinar*', 'animal hosp*', 'banfield', 'dog groom*', 'grooming'] },

    // --- shopping ---
    { sub: 'amazon', category: 'shopping', keywords: ['amazon', 'amzn'] },
    { sub: 'department & retail', category: 'shopping', keywords: ['target', 'best buy', 'homegoods', 'home goods', 'tj maxx', 'tjmaxx', 'marshalls', 'ross stores', "kohl's", 'kohls', "macy's", 'macys', 'nordstrom', 'old navy', 'gap', 'h&m', 'zara', 'uniqlo', 'ikea', 'etsy', 'ebay', 'shein', 'temu', 'apple store', 'sephora', 'ulta', 'dollar tree', 'five below', 'burlington', 'wayfair', 'bed bath'] },

    // --- weak / generic signals (used only when the bank category doesn't help) ---
    { sub: 'restaurants', category: 'food & drink', generic: true, keywords: ['food', 'food & drink', 'restaurants', 'eats'] },
    { sub: 'supermarket', category: 'groceries', generic: true, keywords: ['supermarket*', 'grocery', 'groceries', 'market'] },
    { sub: 'other shopping', category: 'shopping', generic: true, keywords: ['mall', 'thrift', 'store', 'shop', 'merchandise', 'outlet', 'boutique'] },
    { sub: 'home', category: 'bills', generic: true, keywords: ['home'] },
    { sub: 'auto & insurance', category: 'bills', generic: true, keywords: ['auto', 'car'] },
    { sub: 'bills & utilities', category: 'bills', generic: true, keywords: ['bill', 'services', 'service', 'phone', 'cell', 'cellular'] },
    { sub: 'health care', category: 'health & wellness', generic: true, keywords: ['care'] },
    { sub: 'card payment', category: PAYMENTS, generic: true, keywords: ['payment', 'credit', 'deposit', 'refund'] },
];

// Bank-provided category text -> our category (substring, checked in order).
const BANK_CATEGORY_MAP = [
    ['exclude', EXCLUDE],
    ['payment', PAYMENTS], ['credit', PAYMENTS], ['rebate', PAYMENTS], ['award', PAYMENTS],
    ['fees', PAYMENTS], ['interest', PAYMENTS], ['deposit', PAYMENTS],
    ['grocer', 'groceries'], ['supermarket', 'groceries'], ['warehouse club', 'groceries'], ['walmard', 'groceries'],
    ['restaurant', 'food & drink'], ['food', 'food & drink'], ['dining', 'food & drink'],
    ['pet', 'pet'],
    ['health', 'health & wellness'], ['medical', 'health & wellness'], ['pharmac', 'health & wellness'],
    ['gas', 'bills'], ['fuel', 'bills'], ['automotive', 'bills'],
    ['airline', 'travel'], ['hotel', 'travel'], ['lodging', 'travel'], ['travel', 'travel'],
    ['entertainment', 'travel'], ['gift', 'travel'], ['transportation', 'travel'], ['car rental', 'travel'],
    ['utilit', 'bills'], ['bill', 'bills'], ['communication', 'bills'], ['cable', 'bills'], ['home', 'bills'],
    ['personal', 'bills'], ['service', 'bills'], ['education', 'bills'], ['insurance', 'bills'], ['government', 'bills'],
    ['merchandise', 'shopping'], ['shopping', 'shopping'], ['department', 'shopping'], ['retail', 'shopping'], ['clothing', 'shopping'],
    ['other', OTHER],
];

/* ---------------------------------------------------------------------
 * Bank statement templates
 * ------------------------------------------------------------------- */
const TEMPLATE_COLUMNS = ['id', 'Post Date', 'Month', 'Description', 'Category', 'Merchant', 'Card', 'Card Holder', 'Amount', 'filename'];
const TEMPLATES = {
    'template': { mapper: {}, columns: TEMPLATE_COLUMNS, costSign: 1 },
    'Chase': {
        mapper: { 'Post Date': 'Post Date', 'Description': 'Description', 'Category': 'Category', 'Amount': 'Amount' },
        columns: ['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount'],
        costSign: -1,
    },
    'Bank of America': {
        mapper: { 'Posted Date': 'Post Date', 'Payee': 'Description', 'Amount': 'Amount' },
        columns: ['Posted Date', 'Reference Number', 'Payee', 'Address', 'Amount'],
        costSign: -1,
    },
    'Amex': {
        mapper: { 'Date': 'Post Date', 'Description': 'Description', 'Category': 'Category', 'Amount': 'Amount' },
        columns: ['Date', 'Description', 'Card Member', 'Account #', 'Amount'],
        costSign: 1,
    },
    'Discover': {
        mapper: { 'Post Date': 'Post Date', 'Description': 'Description', 'Category': 'Category', 'Amount': 'Amount' },
        columns: ['Trans. Date', 'Post Date', 'Description', 'Amount', 'Category'],
        costSign: 1,
    },
    'Apple Card': {
        mapper: { 'Transaction Date': 'Post Date', 'Description': 'Description', 'Merchant': 'Merchant', 'Category': 'Category', 'Amount (USD)': 'Amount' },
        columns: ['Transaction Date', 'Clearing Date', 'Description', 'Merchant', 'Category', 'Type', 'Amount (USD)', 'Purchased By'],
        costSign: 1,
    },
};
const BANKS = Object.keys(TEMPLATES).filter(k => k !== 'template');
const BANK_COLORS = Object.fromEntries(BANKS.map((b, i) => [b, SERIES_COLORS[i % SERIES_COLORS.length]]));

/* ---------------------------------------------------------------------
 * State
 * ------------------------------------------------------------------- */
let jsonAllData = [];   // every transaction
let jsonData = [];      // transactions matching the dashboard filters
let learnedRules = {};  // merchant (lowercase) -> category, learned from edits
let isDirty = false;
let settings = { ...DEFAULT_SETTINGS };
let flagReasons = new WeakMap(); // row -> reason text (recomputed by computeFlags)
const charts = {};

/* =====================================================================
 * Utilities
 * ===================================================================== */
const $id = id => document.getElementById(id);

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const currencyFmt = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const currencyFmt0 = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
function money(value) {
    if (!Number.isFinite(value)) return '—';
    return currencyFmt.format(Math.abs(value) < 0.005 ? 0 : value); // avoid "-$0.00"
}

/** Local-time YYYY-MM-DD (toISOString() would shift the date to UTC). */
function toISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

/** Parse an Excel serial number, Date, ISO or US (M/D/Y) date string as a local date. */
function parseDate(value) {
    if (value instanceof Date) return isNaN(value) ? null : new Date(value.getFullYear(), value.getMonth(), value.getDate());
    if (typeof value === 'number' && Number.isFinite(value)) {
        // Excel serial: 25569 = 1970-01-01. Read the UTC parts to avoid a timezone shift.
        const d = new Date(Math.round((value - 25569) * 86400000));
        return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    }
    const s = String(value ?? '').trim();
    if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
    if (m) {
        let year = +m[3];
        if (year < 100) year += 2000;
        return new Date(year, +m[1] - 1, +m[2]);
    }
    const d = new Date(s);
    return isNaN(d) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** "$1,234.56", "(12.00)", "-5" -> number; NaN if not a number. */
function parseAmount(value) {
    if (typeof value === 'number') return value;
    let s = String(value ?? '').trim();
    if (!s) return NaN;
    let negative = false;
    if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
    s = s.replace(/[$,\s]/g, '');
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return NaN;
    return negative ? -n : n;
}

function monthStart(isoDate) {
    return isoDate.slice(0, 7) + '-01';
}

function formatMonth(isoDate) {
    const d = parseDate(isoDate);
    return d ? d.toLocaleString('en-US', { month: 'short', year: 'numeric' }) : '';
}

function formatDay(isoDate) {
    const d = parseDate(isoDate);
    return d ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}

/** Number of calendar months spanned by the rows (inclusive), 0 when empty. */
function monthsSpanned(rows) {
    if (!rows.length) return 0;
    let min = Infinity, max = -Infinity;
    rows.forEach(r => {
        const [y, m] = r['Post Date'].split('-').map(Number);
        const idx = y * 12 + m;
        if (idx < min) min = idx;
        if (idx > max) max = idx;
    });
    return max - min + 1;
}

function sumBy(rows, keyFn) {
    const out = new Map();
    rows.forEach(r => {
        const k = keyFn(r);
        out.set(k, (out.get(k) || 0) + r.Amount);
    });
    return out;
}

/** Counts toward spending: not a payment, not excluded, not already reimbursed. */
function isSpending(row) {
    return row.Category !== PAYMENTS && row.Category !== EXCLUDE && row.Reimbursement !== REIMB_DONE;
}

/** What kind of transaction this is, for display and filtering. */
function rowType(row) {
    if (row.Reimbursement === REIMB_DONE) return 'reimbursed';
    if (row.Reimbursement === REIMB_PENDING) return 'reimbursable';
    if (row.Category === PAYMENTS) return 'payment';
    if (row.Category === EXCLUDE) return 'excluded';
    return 'purchase';
}

function needsReview(row) {
    return flagReasons.has(row) && !row.Reviewed && !row.Reimbursement;
}

function median(sorted) {
    const n = sorted.length;
    if (!n) return 0;
    const mid = Math.floor(n / 2);
    return n % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Flag large and unusual transactions.
 * - Purchases >= settings.largePurchase, payments/credits >= settings.largePayment.
 * - "Unusual" = far above what is typical for that category, using a robust
 *   z-score (median + k * 1.4826 * MAD), so one huge purchase can't hide itself
 *   by inflating the average. Needs at least 8 purchases in the category.
 */
function computeFlags() {
    flagReasons = new WeakMap();
    const byCategory = new Map();
    jsonAllData.forEach(r => {
        if (r.Category !== PAYMENTS && r.Category !== EXCLUDE && r.Amount > 0) {
            if (!byCategory.has(r.Category)) byCategory.set(r.Category, []);
            byCategory.get(r.Category).push(r.Amount);
        }
    });
    const stats = new Map();
    byCategory.forEach((amounts, category) => {
        if (amounts.length < 8) return;
        amounts.sort((a, b) => a - b);
        const med = median(amounts);
        const deviations = amounts.map(a => Math.abs(a - med)).sort((a, b) => a - b);
        let scale = 1.4826 * median(deviations);
        if (!scale) scale = amounts.reduce((s, a) => s + Math.abs(a - med), 0) / amounts.length || med || 1;
        stats.set(category, { med, scale });
    });

    // Typical amount per merchant: a regular, similar-sized charge (e.g. a monthly
    // bill) is not "unusual" even if it's high for its category.
    const byMerchant = new Map();
    jsonAllData.forEach(r => {
        if (r.Merchant && r.Amount > 0) {
            if (!byMerchant.has(r.Merchant)) byMerchant.set(r.Merchant, []);
            byMerchant.get(r.Merchant).push(r.Amount);
        }
    });
    const usualForMerchant = r => {
        const amounts = byMerchant.get(r.Merchant);
        if (!amounts || amounts.length < 3) return false;
        return r.Amount <= 1.5 * median([...amounts].sort((a, b) => a - b));
    };

    jsonAllData.forEach(r => {
        let reason = null;
        if (r.Category === PAYMENTS) {
            if (-r.Amount >= settings.largePayment) reason = `Large payment/credit (≥ ${currencyFmt0.format(settings.largePayment)})`;
        } else if (r.Category !== EXCLUDE && r.Amount > 0) {
            const st = stats.get(r.Category);
            if (r.Amount >= settings.largePurchase) {
                reason = `Large purchase (≥ ${currencyFmt0.format(settings.largePurchase)})`;
            } else if (st && r.Amount >= settings.minOutlier && r.Amount > st.med + settings.sensitivity * st.scale && !usualForMerchant(r)) {
                reason = `Unusual for ${r.Category} (typical ${money(st.med)})`;
            }
        }
        if (reason) flagReasons.set(r, reason);
    });
}

function loadSettings() {
    try {
        return { ...DEFAULT_SETTINGS, ...(JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}) };
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

function hexToRgba(hex, alpha) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function toast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    $id('toastContainer').appendChild(el);
    setTimeout(() => el.classList.add('toast-hide'), 3500);
    setTimeout(() => el.remove(), 4000);
}

/* =====================================================================
 * Categorization
 * ===================================================================== */
function normalizeText(text) {
    return String(text ?? '')
        .toLowerCase()
        .replace(/[’`]/g, "'")
        .replace(/[^a-z0-9&'+.é]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Pre-compile every rule into a single regex.
const COMPILED_RULES = RULES.map(rule => {
    const parts = rule.keywords.map(kw => {
        const prefix = kw.endsWith('*');
        const body = escapeRegex(normalizeText(prefix ? kw.slice(0, -1) : kw));
        return prefix ? body : `${body}(?![a-z0-9])`;
    });
    return { ...rule, regex: new RegExp(`(?:^|[^a-z0-9])(?:${parts.join('|')})`) };
});

function matchRule(text, { generic }) {
    for (const rule of COMPILED_RULES) {
        if (!!rule.generic !== generic) continue;
        if (rule.regex.test(text)) return rule;
    }
    return null;
}

function mapBankCategory(bankCategory) {
    const text = String(bankCategory ?? '').toLowerCase().trim();
    if (!text || text === 'undefined') return null;
    if (CATEGORY_COLORS[text]) return text;
    for (const [needle, category] of BANK_CATEGORY_MAP) {
        if (text.includes(needle)) return category;
    }
    return null;
}

function subForCategory(text, category) {
    const rule = COMPILED_RULES.find(r => r.category === category && r.regex.test(text));
    return rule ? rule.sub : '';
}

/**
 * Decide category / sub category for a transaction.
 * Priority: learned rule (from user edits) > specific merchant rule >
 * bank's own category > generic keyword > sign of amount > "other".
 */
function categorize({ description, merchant, bankCategory, amount }) {
    const text = normalizeText(`${description ?? ''} ${merchant ?? ''}`);
    const merchantKey = String(merchant ?? '').toLowerCase();

    if (merchantKey && learnedRules[merchantKey]) {
        const category = learnedRules[merchantKey];
        return { category, sub: subForCategory(text, category) || merchant };
    }

    const specific = matchRule(text, { generic: false });
    if (specific) return { category: specific.category, sub: specific.sub };

    const fromBank = mapBankCategory(bankCategory);
    if (fromBank && fromBank !== OTHER) {
        const sub = subForCategory(text, fromBank) || String(bankCategory).toLowerCase();
        return { category: fromBank, sub };
    }

    const generic = matchRule(text, { generic: true });
    if (generic) return { category: generic.category, sub: generic.sub };

    if (amount < 0) return { category: PAYMENTS, sub: 'credit' };
    return { category: OTHER, sub: '' };
}

const MERCHANT_PREFIXES = /^(?:(?:sq|sqc|tst|sp|py|pp|paypal|dd|ddbr|ic|cke|wpy|bt|fs|pos|par|lsp|clv|toast|gglpay|google|apl|in|ec|sms|pmt)\s*\*\s*)+/i;
const STOP_WORDS = new Set(['a', 'an', 'and', 'at', 'by', 'for', 'from', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'www', 'com', 'inc', 'llc', 'co', 'corp', 'us', 'usa', 'store', 'purchase', 'pos', 'debit']);

/** Turn a raw bank description into a short, readable merchant name. */
function findMerchant(description, rawMerchant) {
    if (rawMerchant && String(rawMerchant).trim()) {
        return titleCase(String(rawMerchant).trim());
    }
    if (typeof description !== 'string' || !description.trim()) return '';
    let s = description.trim();
    if (/\b(amzn|amazon)\b/i.test(s) && !/prime video/i.test(s)) return 'Amazon';
    s = s.replace(MERCHANT_PREFIXES, '');
    s = s.replace(/#\s*\d+/g, ' ').replace(/\d/g, ' ');
    const parts = s.split(/[^\w'&]+/)
        .map(p => p.toLowerCase())
        .filter(p => p.length > 1 && !STOP_WORDS.has(p));
    return titleCase(parts.slice(0, 3).join(' '));
}

function titleCase(s) {
    return s.toLowerCase().replace(/(^|\s)(\S)/g, (_, sp, ch) => sp + ch.toUpperCase());
}

function applyCategorization(row) {
    const { category, sub } = categorize({
        description: row.Description,
        merchant: row.Merchant,
        bankCategory: row['Bank Category'],
        amount: row.Amount,
    });
    row.Category = category;
    row['Sub Category'] = sub;
}

/* =====================================================================
 * Persistence
 * ===================================================================== */
function loadJSONFromLocalStorage() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const data = raw ? JSON.parse(raw) : [];
        return Array.isArray(data) ? data.map(normalizeStoredRow).filter(Boolean) : [];
    } catch (err) {
        console.error(err);
        toast('Saved data could not be read.', 'error');
        return [];
    }
}

/** Make rows saved by older versions consistent (numeric amounts, dates). */
function normalizeStoredRow(row) {
    if (!row || typeof row !== 'object') return null;
    const amount = parseAmount(row.Amount);
    const date = parseDate(row['Post Date']);
    if (!date || !Number.isFinite(amount)) return null;
    const iso = toISODate(date);
    return {
        ...row,
        'Post Date': iso,
        'Month': monthStart(iso),
        'Amount': amount,
        'Category': CATEGORY_COLORS[row.Category] ? row.Category : OTHER,
        'Sub Category': row['Sub Category'] ?? '',
    };
}

function loadLearnedRules() {
    try {
        return JSON.parse(localStorage.getItem(RULES_KEY)) || {};
    } catch {
        return {};
    }
}

function saveJSONToLocalStorage() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(jsonAllData));
        localStorage.setItem(RULES_KEY, JSON.stringify(learnedRules));
        setDirty(false);
        toast(`Saved ${jsonAllData.length.toLocaleString()} transactions.`, 'success');
    } catch (err) {
        console.error(err);
        toast('Save failed: browser storage is full or unavailable.', 'error');
    }
}

function setDirty(dirty) {
    isDirty = dirty;
    const status = $id('saveStatus');
    status.textContent = dirty ? 'Unsaved changes' : 'All changes saved';
    status.classList.toggle('dirty', dirty);
}

window.addEventListener('beforeunload', e => {
    if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
    }
});

/* =====================================================================
 * Import
 * ===================================================================== */
function readFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(new Uint8Array(e.target.result));
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file);
    });
}

function parseExcel(bytes) {
    const workbook = XLSX.read(bytes, { type: 'array' });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
    return rows.filter(row => row.some(cell => String(cell).trim() !== ''));
}

/** Detect the bank from the header row. Returns the template key or null. */
function findBank(columns) {
    const header = columns.map(c => String(c).trim());
    // Prefer the template with the most matching columns.
    let best = null, bestSize = 0;
    Object.keys(TEMPLATES).forEach(key => {
        const cols = TEMPLATES[key].columns;
        if (cols.every(col => header.includes(col)) && cols.length > bestSize) {
            best = key;
            bestSize = cols.length;
        }
    });
    return best;
}

function setTemplateMode(isTemplate) {
    $id('isTemplateInput').checked = isTemplate;
    $id('bankDropDown').disabled = isTemplate;
    $id('userDropDown').disabled = isTemplate;
}

async function preLoad() {
    const file = $id('fileInput').files[0];
    $id('fileName').textContent = file ? file.name : 'Choose a CSV or Excel statement';
    $id('detectedBank').textContent = '';
    if (!file) return;
    try {
        const rows = parseExcel(await readFile(file));
        const bank = rows.length ? findBank(rows[0]) : null;
        if (bank === 'template') {
            setTemplateMode(true);
            $id('detectedBank').textContent = 'Detected: exported template';
        } else {
            setTemplateMode(false);
            if (bank) {
                $id('bankDropDown').value = bank;
                $id('detectedBank').textContent = `Detected: ${bank}`;
            } else {
                $id('detectedBank').textContent = 'Format not recognized — pick the bank manually';
            }
        }
    } catch (err) {
        console.error(err);
        toast('Could not read that file.', 'error');
    }
}

function convertTemplate(rows, fileName) {
    const header = rows[0].map(c => String(c).trim());
    const out = [];
    let skipped = 0;
    rows.slice(1).forEach((cells, i) => {
        const obj = {};
        header.forEach((h, idx) => { if (h) obj[h] = cells[idx]; });
        const date = parseDate(obj['Post Date']);
        const amount = parseAmount(obj.Amount);
        if (!date || !Number.isFinite(amount)) { skipped++; return; }
        const iso = toISODate(date);
        const row = {
            id: obj.id !== '' && obj.id !== undefined ? obj.id : i + 1,
            'Post Date': iso,
            'Month': monthStart(iso),
            'Description': String(obj.Description ?? ''),
            'Category': String(obj.Category ?? '').toLowerCase(),
            'Merchant': String(obj.Merchant ?? ''),
            'Card': String(obj.Card ?? ''),
            'Card Holder': String(obj['Card Holder'] ?? ''),
            'Amount': amount,
            'filename': String(obj.filename || fileName),
            'Sub Category': String(obj['Sub Category'] ?? ''),
        };
        if (obj['Bank Category']) row['Bank Category'] = String(obj['Bank Category']);
        if (String(obj.Manual).toLowerCase() === 'true') row.Manual = true;
        if (String(obj.Reviewed).toLowerCase() === 'true') row.Reviewed = true;
        if ([REIMB_PENDING, REIMB_DONE].includes(obj.Reimbursement)) row.Reimbursement = obj.Reimbursement;
        if (!row.Merchant) row.Merchant = findMerchant(row.Description);
        if (!CATEGORY_COLORS[row.Category]) {
            row['Bank Category'] = row['Bank Category'] || row.Category;
            applyCategorization(row);
        }
        out.push(row);
    });
    return { rows: out, skipped };
}

function convertBankRows(rows, bank, cardHolder, fileName) {
    const template = TEMPLATES[bank];
    const header = rows[0].map(c => String(c).trim());
    const hasField = field => Object.entries(template.mapper).some(([src, dst]) => dst === field && header.includes(src));
    if (!hasField('Post Date') || !hasField('Amount')) {
        throw new Error(`This file doesn't look like a ${bank} statement (missing date or amount column).`);
    }
    const out = [];
    let skipped = 0;
    rows.slice(1).forEach((cells, i) => {
        const raw = {};
        header.forEach((h, idx) => {
            if (h in template.mapper) raw[template.mapper[h]] = cells[idx];
        });
        const date = parseDate(raw['Post Date']);
        const amount = parseAmount(raw.Amount);
        if (!date || !Number.isFinite(amount)) { skipped++; return; }
        const iso = toISODate(date);
        const description = String(raw.Description ?? '').trim();
        const row = {
            id: i + 1,
            'Post Date': iso,
            'Month': monthStart(iso),
            'Description': description,
            'Category': '',
            'Merchant': findMerchant(description, raw.Merchant),
            'Card': bank,
            'Card Holder': cardHolder,
            'Amount': Math.round(template.costSign * amount * 100) / 100,
            'filename': fileName,
            'Sub Category': '',
            'Bank Category': String(raw.Category ?? '').trim(),
        };
        applyCategorization(row);
        out.push(row);
    });
    return { rows: out, skipped };
}

const dupKey = r => [r['Post Date'], r.Description, r.Card, Number(r.Amount).toFixed(2)].join('|');

/**
 * Merge new rows into the dataset.
 * - Re-importing a file with the same name replaces that file's rows.
 * - Rows already present from another (overlapping) statement are skipped;
 *   genuinely repeated purchases (two identical coffees on one day) are kept
 *   by comparing counts rather than mere presence.
 */
function mergeRows(newRows, fileName) {
    const kept = jsonAllData.filter(r => r.filename !== fileName);
    const replaced = jsonAllData.length - kept.length;
    const existingCounts = new Map();
    kept.forEach(r => existingCounts.set(dupKey(r), (existingCounts.get(dupKey(r)) || 0) + 1));
    const seen = new Map();
    let duplicates = 0;
    newRows.forEach(r => {
        const k = dupKey(r);
        const n = (seen.get(k) || 0) + 1;
        seen.set(k, n);
        if (n <= (existingCounts.get(k) || 0)) {
            duplicates++;
        } else {
            kept.push(r);
        }
    });
    jsonAllData = kept;
    return { added: newRows.length - duplicates, duplicates, replaced };
}

async function load() {
    const file = $id('fileInput').files[0];
    if (!file) {
        toast('Choose a statement file first.', 'error');
        return;
    }
    try {
        const rows = parseExcel(await readFile(file));
        if (rows.length < 2) throw new Error('The file has no transactions.');
        const isTemplate = $id('isTemplateInput').checked;
        const result = isTemplate
            ? convertTemplate(rows, file.name)
            : convertBankRows(rows, $id('bankDropDown').value, $id('userDropDown').value, file.name);
        const { added, duplicates, replaced } = mergeRows(result.rows, file.name);
        setDirty(true);
        summary();
        renderImportTable();
        let msg = `Imported ${added} transactions from ${file.name}.`;
        if (duplicates) msg += ` Skipped ${duplicates} duplicates.`;
        if (replaced) msg += ` Replaced ${replaced} rows from the earlier import of this file.`;
        if (result.skipped) msg += ` Ignored ${result.skipped} rows without a valid date/amount.`;
        toast(msg, 'success');
    } catch (err) {
        console.error(err);
        toast(err.message || 'Import failed.', 'error');
    }
}

function recategorizeAll() {
    if (!jsonAllData.length) return;
    let changed = 0;
    jsonAllData.forEach(row => {
        if (row.Manual || row.Category === EXCLUDE) return;
        const before = row.Category + '|' + row['Sub Category'];
        if (!row['Bank Category'] && row.Category) row['Bank Category'] = row.Category;
        row.Merchant = row.Merchant || findMerchant(row.Description);
        applyCategorization(row);
        if (before !== row.Category + '|' + row['Sub Category']) changed++;
    });
    if (changed) setDirty(true);
    summary();
    renderImportTable();
    toast(`Re-categorized: ${changed} transactions changed. Manually edited rows were kept.`, 'success');
}

function deleteData() {
    if (!jsonAllData.length) return;
    if (!confirm(`Remove all ${jsonAllData.length} transactions? This takes effect when you click Save.`)) return;
    jsonAllData = [];
    setDirty(true);
    summary();
    renderImportTable();
    retrieveTransactions();
}

/* =====================================================================
 * CSV export
 * ===================================================================== */
const EXPORT_COLUMNS = [...TEMPLATE_COLUMNS, 'Sub Category', 'Bank Category', 'Manual', 'Reimbursement', 'Reviewed'];

function csvCell(value) {
    const s = String(value ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function saveJsonAsCSV(rows, filename = 'transactions.csv') {
    if (!rows.length) {
        toast('There is nothing to download yet.', 'error');
        return;
    }
    const lines = [EXPORT_COLUMNS.join(',')];
    rows.forEach(row => lines.push(EXPORT_COLUMNS.map(c => csvCell(row[c])).join(',')));
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/* =====================================================================
 * Tables
 * ===================================================================== */
const TABLE_COLUMNS = [
    { key: 'Post Date', label: 'Date', render: r => escapeHtml(formatDay(r['Post Date'])) },
    { key: 'Merchant', label: 'Merchant', render: r => `<div class="cell-main">${escapeHtml(r.Merchant || '—')}</div><div class="cell-sub">${escapeHtml(r.Description)}</div>` },
    { key: 'Category', label: 'Category', render: r => categoryPill(r.Category, r['Sub Category']) + statusBadges(r) },
    { key: 'Card', label: 'Card', render: r => `<div class="cell-main">${escapeHtml(r.Card)}</div><div class="cell-sub">${escapeHtml(r['Card Holder'])}</div>` },
    { key: 'filename', label: 'File', render: r => `<span class="cell-sub">${escapeHtml(r.filename)}</span>` },
    { key: 'Amount', label: 'Amount', cls: 'num', render: r => amountHtml(r.Amount) },
];

function categoryPill(category, sub) {
    const color = CATEGORY_COLORS[category] || CATEGORY_COLORS.other;
    return `<span class="pill" style="--pill:${color}"><span class="dot"></span>${escapeHtml(category)}</span>`
        + (sub ? `<div class="cell-sub">${escapeHtml(sub)}</div>` : '');
}

function statusBadges(row) {
    let html = '';
    if (row.Reimbursement === REIMB_PENDING) html += '<span class="badge badge-pending">awaiting reimbursement</span>';
    if (row.Reimbursement === REIMB_DONE) html += '<span class="badge badge-done">reimbursed</span>';
    if (needsReview(row)) html += `<span class="badge badge-flag" title="${escapeHtml(flagReasons.get(row))}">⚑ flagged</span>`;
    return html ? `<div class="badges">${html}</div>` : '';
}

function amountHtml(amount) {
    return `<span class="amount ${amount < 0 ? 'credit' : ''}">${escapeHtml(money(amount))}</span>`;
}

function tableHtml(rows, columns, extraHeader = '', extraCell = null) {
    if (!rows.length) {
        return '<div class="empty-state">No transactions to show.</div>';
    }
    let html = '<table class="data-table"><thead><tr>';
    columns.forEach(c => { html += `<th class="${c.cls || ''}">${c.label}</th>`; });
    html += extraHeader + '</tr></thead><tbody>';
    rows.forEach(r => {
        html += '<tr>';
        columns.forEach(c => { html += `<td class="${c.cls || ''}" data-label="${c.label}">${c.render(r)}</td>`; });
        if (extraCell) html += extraCell(r);
        html += '</tr>';
    });
    return html + '</tbody></table>';
}

let importPage = 1;
function renderImportTable(rowsPerPage = 25) {
    const container = $id('output');
    const rows = [...jsonAllData].sort((a, b) => b['Post Date'].localeCompare(a['Post Date']));
    const totalPages = Math.max(1, Math.ceil(rows.length / rowsPerPage));
    importPage = Math.min(Math.max(1, importPage), totalPages);
    const start = (importPage - 1) * rowsPerPage;
    const pageRows = rows.slice(start, start + rowsPerPage);
    $id('transactionCount').textContent = rows.length ? `${rows.length.toLocaleString()} total` : '';

    let html = tableHtml(pageRows, TABLE_COLUMNS);
    if (rows.length > rowsPerPage) {
        html += `<div class="pagination">
            <span class="muted">${start + 1}–${Math.min(start + rowsPerPage, rows.length)} of ${rows.length.toLocaleString()}</span>
            <div class="pagination-buttons">
              <button class="btn btn-ghost btn-sm" data-page="1" ${importPage === 1 ? 'disabled' : ''}>« First</button>
              <button class="btn btn-ghost btn-sm" data-page="${importPage - 1}" ${importPage === 1 ? 'disabled' : ''}>‹ Prev</button>
              <span class="page-indicator">Page ${importPage} of ${totalPages}</span>
              <button class="btn btn-ghost btn-sm" data-page="${importPage + 1}" ${importPage === totalPages ? 'disabled' : ''}>Next ›</button>
              <button class="btn btn-ghost btn-sm" data-page="${totalPages}" ${importPage === totalPages ? 'disabled' : ''}>Last »</button>
            </div></div>`;
    }
    container.innerHTML = html;
    container.querySelectorAll('[data-page]').forEach(btn => btn.addEventListener('click', () => {
        importPage = parseInt(btn.dataset.page, 10);
        renderImportTable(rowsPerPage);
    }));
}

function summaryFiles() {
    const ul = $id('fileList');
    const byFile = new Map();
    jsonAllData.forEach(r => {
        const f = byFile.get(r.filename) || { count: 0, sum: 0, card: r.Card, holder: r['Card Holder'], min: r['Post Date'], max: r['Post Date'] };
        f.count++;
        f.sum += r.Amount;
        if (r['Post Date'] < f.min) f.min = r['Post Date'];
        if (r['Post Date'] > f.max) f.max = r['Post Date'];
        byFile.set(r.filename, f);
    });
    if (!byFile.size) {
        ul.innerHTML = '<li class="empty-state">No files imported yet.</li>';
        return;
    }
    ul.innerHTML = [...byFile.entries()].map(([name, f]) => `
        <li class="file-row">
            <div><div class="cell-main">${escapeHtml(name)}</div>
                 <div class="cell-sub">${escapeHtml(f.card)} · ${escapeHtml(f.holder)} · ${escapeHtml(formatDay(f.min))} – ${escapeHtml(formatDay(f.max))}</div></div>
            <div class="muted">${f.count.toLocaleString()} transactions</div>
            <div class="num">${amountHtml(f.sum)}</div>
        </li>`).join('');
}

/* =====================================================================
 * Dashboard
 * ===================================================================== */
function getSummaryFilters() {
    return {
        startDate: $id('startDate').value,
        endDate: $id('endDate').value,
        bank: $id('summaryCard').value,
        holder: $id('summaryCardHolder').value,
        category: $id('summaryCategory').value,
    };
}

function summary() {
    const f = getSummaryFilters();
    jsonData = jsonAllData.filter(item =>
        (!f.startDate || item['Post Date'] >= f.startDate) &&
        (!f.endDate || item['Post Date'] <= f.endDate) &&            // end date is inclusive
        (f.bank === 'all' || item.Card === f.bank) &&
        (f.holder === 'all' || item['Card Holder'] === f.holder) &&
        (f.category === 'all' || item.Category === f.category));

    computeFlags();
    $id('dashboardEmpty').hidden = jsonData.length > 0;
    summaryFiles();
    updateTiles();
    summaryCharts();
    insightCharts();
    topTransactions(jsonData);
    findRecurringExpenses(jsonData);
    summaryCategory(jsonData);
    renderReview();
}

/** Re-render everything that depends on the data after a change. */
function refreshAll() {
    setDirty(true);
    summary();
    renderImportTable();
    retrieveTransactions();
}

function updateTiles() {
    const spending = jsonData.filter(isSpending);
    const payments = jsonData.filter(r => r.Category === PAYMENTS);
    const excluded = jsonData.filter(r => r.Category === EXCLUDE);
    const totalCost = spending.reduce((a, r) => a + r.Amount, 0);
    const totalPayments = -payments.reduce((a, r) => a + r.Amount, 0);
    const totalExcluded = excluded.reduce((a, r) => a + r.Amount, 0);
    const nMonths = monthsSpanned(jsonData);
    const perMonth = v => (nMonths ? v / nMonths : NaN);

    $id('total-cost').textContent = money(totalCost);
    $id('total-cost-sub').textContent = `${spending.length.toLocaleString()} purchases` + (totalExcluded ? ` · ${money(totalExcluded)} excluded` : '');
    $id('monthly-cost').textContent = money(perMonth(totalCost));
    $id('monthly-cost-sub').textContent = nMonths ? `Average over ${nMonths} month${nMonths > 1 ? 's' : ''}` : 'No data in range';
    $id('total-payment').textContent = money(totalPayments);
    $id('total-payment-sub').textContent = `${payments.length.toLocaleString()} payments & credits`;
    $id('monthly-payment').textContent = money(perMonth(totalPayments));
    const net = totalCost - totalPayments;
    $id('monthly-payment-sub').textContent = `Net spend vs. paid: ${money(net)}`;

    // Review & reimbursement tiles use the filtered period too.
    const flagged = jsonData.filter(needsReview);
    $id('flagged-count').textContent = flagged.length.toLocaleString();
    $id('flagged-sub').textContent = flagged.length
        ? `${money(flagged.reduce((a, r) => a + Math.abs(r.Amount), 0))} to look at`
        : 'Nothing needs review';
    const pending = jsonData.filter(r => r.Reimbursement === REIMB_PENDING);
    const done = jsonData.filter(r => r.Reimbursement === REIMB_DONE);
    $id('reimb-pending').textContent = money(pending.reduce((a, r) => a + r.Amount, 0));
    $id('reimb-sub').textContent = `${pending.length} awaiting · ${money(done.reduce((a, r) => a + r.Amount, 0))} reimbursed`;
}

function destroyChart(name) {
    if (charts[name]) {
        charts[name].destroy();
        charts[name] = null;
    }
}

const moneyTick = v => currencyFmt0.format(v);

function baseOptions(extra = {}) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 16 } },
            tooltip: { callbacks: { label: ctx => `${ctx.dataset.label || ctx.label}: ${money(ctx.parsed.y ?? ctx.parsed)}` } },
        },
        ...extra,
    };
}

function summaryCharts() {
    const spending = jsonData.filter(isSpending);
    const payments = jsonData.filter(r => r.Category === PAYMENTS);
    const nMonths = monthsSpanned(jsonData);

    // All months in the filtered data, in order (no gaps).
    const monthKeys = [];
    if (jsonData.length) {
        const sorted = jsonData.map(r => r.Month).sort();
        const d = parseDate(sorted[0]);
        const last = sorted[sorted.length - 1];
        while (toISODate(d) <= last) {
            monthKeys.push(toISODate(d));
            d.setMonth(d.getMonth() + 1);
        }
    }
    const labels = monthKeys.map(formatMonth);

    // --- Monthly spending vs payments ---
    const spendByMonth = sumBy(spending, r => r.Month);
    const payByMonth = sumBy(payments, r => r.Month);
    destroyChart('monthly');
    charts.monthly = new Chart($id('monthlyExpenseChart'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: 'Spending', data: monthKeys.map(m => spendByMonth.get(m) || 0), borderColor: SERIES_COLORS[0], backgroundColor: hexToRgba(SERIES_COLORS[0], 0.08), fill: true, tension: 0.3, borderWidth: 2, pointRadius: 4, pointHoverRadius: 6 },
                { label: 'Payments', data: monthKeys.map(m => -(payByMonth.get(m) || 0)), borderColor: SERIES_COLORS[1], backgroundColor: SERIES_COLORS[1], fill: false, tension: 0.3, borderWidth: 2, pointRadius: 4, pointHoverRadius: 6 },
            ],
        },
        options: baseOptions({ scales: { x: { grid: { display: false } }, y: { ticks: { callback: moneyTick } } } }),
    });

    // --- Monthly spending by category (stacked) ---
    const byCatMonth = sumBy(spending, r => `${r.Category}|${r.Month}`);
    const presentCats = SPENDING_CATEGORIES.filter(c => spending.some(r => r.Category === c));
    destroyChart('stack');
    charts.stack = new Chart($id('monthlyExpenseByCategoryChart'), {
        type: 'bar',
        data: {
            labels,
            datasets: presentCats.map(c => ({
                label: c,
                data: monthKeys.map(m => Math.round((byCatMonth.get(`${c}|${m}`) || 0) * 100) / 100),
                backgroundColor: CATEGORY_COLORS[c],
                borderColor: '#ffffff',
                borderWidth: { top: 2 },
                borderSkipped: false,
                maxBarThickness: 48,
            })),
        },
        options: baseOptions({
            scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, ticks: { callback: moneyTick } } },
        }),
    });

    // --- Doughnuts: average monthly spending by category / by card ---
    const doughnut = (name, canvasId, map, colorOf) => {
        const entries = [...map.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
        const total = entries.reduce((a, [, v]) => a + v, 0);
        destroyChart(name);
        charts[name] = new Chart($id(canvasId), {
            type: 'doughnut',
            data: {
                labels: entries.map(([k]) => k),
                datasets: [{
                    data: entries.map(([, v]) => (nMonths ? v / nMonths : 0)),
                    backgroundColor: entries.map(([k]) => colorOf(k)),
                    borderColor: '#ffffff',
                    borderWidth: 2,
                    hoverOffset: 6,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                    legend: { position: MOBILE_QUERY.matches ? 'bottom' : 'right', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8 } },
                    tooltip: {
                        callbacks: {
                            label: ctx => `${ctx.label}: ${money(ctx.parsed)}/mo (${total ? ((entries[ctx.dataIndex][1] / total) * 100).toFixed(1) : 0}%)`,
                        },
                    },
                },
            },
        });
    };
    doughnut('catPie', 'categoryPieChart', sumBy(spending, r => r.Category), k => CATEGORY_COLORS[k] || CATEGORY_COLORS.other);
    doughnut('bankPie', 'bankPieChart', sumBy(spending, r => r.Card), k => BANK_COLORS[k] || CATEGORY_COLORS.other);
}

function summaryCategory(rows) {
    const category = $id('categoryDropDownForChart').value;
    const color = CATEGORY_COLORS[category] || CATEGORY_COLORS.other;
    const nMonths = monthsSpanned(rows);
    const expenses = rows.filter(r => r.Category === category);

    const bySub = [...sumBy(expenses, r => r['Sub Category'] || 'uncategorized').entries()]
        .sort((a, b) => b[1] - a[1]);
    const total = bySub.reduce((a, [, v]) => a + v, 0);

    destroyChart('sub');
    charts.sub = new Chart($id('subCategoryBarChart'), {
        type: 'bar',
        data: {
            labels: bySub.map(([k]) => k),
            datasets: [{
                label: 'Avg per month',
                data: bySub.map(([, v]) => (nMonths ? v / nMonths : 0)),
                backgroundColor: color,
                borderRadius: 4,
                maxBarThickness: 22,
            }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: {
                legend: { display: false },
                tooltip: { callbacks: { label: ctx => `${money(ctx.parsed.x)}/mo (${total ? ((bySub[ctx.dataIndex][1] / total) * 100).toFixed(1) : 0}%)` } },
            },
            scales: { x: { ticks: { callback: moneyTick } }, y: { grid: { display: false } } },
        },
    });

    // Word cloud of top merchants in this category
    const container = $id('wordCloudContainer');
    $(container).empty().removeClass('jqcloud');
    const merchants = [...sumBy(expenses.filter(r => r.Merchant), r => r.Merchant).entries()]
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 40);
    if (!merchants.length) {
        container.innerHTML = '<div class="empty-state">No merchants in this category for the selected range.</div>';
        return;
    }
    $(container).jQCloud(merchants.map(([text, weight]) => ({
        text,
        weight,
        html: { title: `${text}: ${money(weight)}` },
    })), {
        autoResize: true,
        colors: ['#191919', hexToRgba(color, 1), hexToRgba(color, 0.95), hexToRgba(color, 0.9), hexToRgba(color, 0.85),
            '#555555', '#666666', '#777777', '#888888', '#999999'],
    });
}

function transactionListHtml(rows, rightSub) {
    if (!rows.length) return '<li class="empty-state">Nothing to show for the selected filters.</li>';
    return rows.map(r => `
        <li class="tx-row">
            <span class="tx-avatar" style="--pill:${CATEGORY_COLORS[r.Category] || CATEGORY_COLORS.other}">${escapeHtml((r.Merchant || '?').charAt(0))}</span>
            <div class="tx-main">
                <div class="cell-main">${needsReview(r) ? '<span class="flag-mark" title="Flagged for review">⚑</span> ' : ''}${escapeHtml(r.Merchant || r.Description)}</div>
                <div class="cell-sub" title="${escapeHtml(r.Description)}">${escapeHtml(r.Card)} · ${escapeHtml(r['Card Holder'])} · ${escapeHtml(r.Category)}</div>
            </div>
            <div class="tx-amount">
                ${amountHtml(r.Amount)}
                <div class="cell-sub">${escapeHtml(rightSub(r))}</div>
            </div>
        </li>`).join('');
}

function topTransactions(rows, n = 20) {
    const top = rows.filter(isSpending).sort((a, b) => b.Amount - a.Amount).slice(0, n);
    $id('topNList').innerHTML = transactionListHtml(top, r => formatDay(r['Post Date']));
}

/**
 * Recurring = same merchant, card, holder and amount seen in at least two
 * different months (so three coffees in one week don't count).
 */
function findRecurringExpenses(rows) {
    const groups = new Map();
    rows.filter(isSpending).forEach(r => {
        const merchant = (r.Merchant || '').split(' ').slice(0, 2).join(' ');
        const key = [merchant, r.Card, r['Card Holder'], r.Amount.toFixed(2)].join('|');
        const g = groups.get(key) || { ...r, Merchant: merchant, months: new Set(), count: 0, sum: 0 };
        g.months.add(r.Month);
        g.count++;
        g.sum += r.Amount;
        groups.set(key, g);
    });
    const recurring = [...groups.values()]
        .filter(g => g.months.size > 1)
        .sort((a, b) => b.sum - a.sum)
        .slice(0, 30);
    $id('recurringExpensesList').innerHTML =
        transactionListHtml(recurring, g => `${g.count}× · total ${money(g.sum)}`);
}

/* =====================================================================
 * More dashboard charts
 * ===================================================================== */
const STATUS_CRITICAL = '#dc3c3d';
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function insightCharts() {
    const spending = jsonData.filter(isSpending);

    // --- 1. Transaction sizes over time, flagged ones highlighted ---
    const series = { normal: [], flagged: [], reimb: [] };
    jsonData.filter(r => r.Category !== PAYMENTS && r.Category !== EXCLUDE && r.Amount > 0).forEach(r => {
        const pt = { x: parseDate(r['Post Date']).getTime(), y: r.Amount, row: r };
        if (r.Reimbursement) series.reimb.push(pt);
        else if (needsReview(r)) series.flagged.push(pt);
        else series.normal.push(pt);
    });
    destroyChart('scatter');
    charts.scatter = new Chart($id('outlierScatterChart'), {
        type: 'scatter',
        data: {
            datasets: [
                { label: 'Purchases', data: series.normal, backgroundColor: hexToRgba(SERIES_COLORS[0], 0.45), pointRadius: 4, pointHoverRadius: 6 },
                { label: 'Flagged', data: series.flagged, backgroundColor: STATUS_CRITICAL, borderColor: '#fff', borderWidth: 2, pointRadius: 7, pointHoverRadius: 9, pointStyle: 'triangle' },
                { label: 'Reimbursable / reimbursed', data: series.reimb, backgroundColor: SERIES_COLORS[2], borderColor: '#fff', borderWidth: 2, pointRadius: 6, pointHoverRadius: 8, pointStyle: 'rectRounded' },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 16 } },
                tooltip: {
                    callbacks: {
                        label: ctx => {
                            const r = ctx.raw.row;
                            const reason = flagReasons.get(r);
                            return `${r.Merchant || r.Description}: ${money(r.Amount)} · ${formatDay(r['Post Date'])}${reason ? ' · ' + reason : ''}`;
                        },
                    },
                },
            },
            scales: {
                x: { type: 'linear', grid: { display: false }, ticks: { maxTicksLimit: 8, callback: v => new Date(v).toLocaleString('en-US', { month: 'short', year: '2-digit' }) } },
                y: { ticks: { callback: moneyTick } },
            },
            onClick: (_, elements) => {
                if (!elements.length) return;
                const { datasetIndex, index } = elements[0];
                const row = charts.scatter.data.datasets[datasetIndex].data[index].row;
                openEditPopup(jsonAllData.indexOf(row));
            },
        },
    });

    // --- 2. Top merchants ---
    const merchants = [...sumBy(spending, r => r.Merchant || '(unknown)').entries()]
        .sort((a, b) => b[1] - a[1]).slice(0, 10);
    destroyChart('merchants');
    charts.merchants = new Chart($id('topMerchantsChart'), {
        type: 'bar',
        data: {
            labels: merchants.map(([k]) => k),
            datasets: [{ label: 'Total', data: merchants.map(([, v]) => v), backgroundColor: SERIES_COLORS[0], borderRadius: 4, maxBarThickness: 20 }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => money(ctx.parsed.x) } } },
            scales: { x: { ticks: { callback: moneyTick } }, y: { grid: { display: false } } },
        },
    });

    // --- 3. Spending by day of week (average per weekday in the period) ---
    const totals = new Array(7).fill(0);
    spending.forEach(r => { totals[(parseDate(r['Post Date']).getDay() + 6) % 7] += r.Amount; });
    const dayCounts = new Array(7).fill(0);
    const start = parseDate($id('startDate').value) || (spending.length ? parseDate(spending.map(r => r['Post Date']).sort()[0]) : null);
    const end = parseDate($id('endDate').value) || new Date();
    if (start) {
        for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) dayCounts[(d.getDay() + 6) % 7]++;
    }
    destroyChart('weekday');
    charts.weekday = new Chart($id('weekdayChart'), {
        type: 'bar',
        data: {
            labels: WEEKDAYS,
            datasets: [{ label: 'Avg per day', data: totals.map((t, i) => (dayCounts[i] ? t / dayCounts[i] : 0)), backgroundColor: SERIES_COLORS[0], borderRadius: 4, maxBarThickness: 36 }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `${money(ctx.parsed.y)} avg per ${WEEKDAYS[ctx.dataIndex]}` } } },
            scales: { x: { grid: { display: false } }, y: { ticks: { callback: moneyTick } } },
        },
    });

    // --- 4. Month pace: cumulative spend in the latest month vs. the one before ---
    const months = [...new Set(spending.map(r => r.Month))].sort();
    const latest = months[months.length - 1];
    const previous = months[months.length - 2];
    const cumulative = month => {
        if (!month) return [];
        const daily = new Array(31).fill(0);
        spending.filter(r => r.Month === month).forEach(r => { daily[+r['Post Date'].slice(8, 10) - 1] += r.Amount; });
        const d = parseDate(month);
        let lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        const today = new Date();
        if (d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()) lastDay = today.getDate();
        let run = 0;
        return daily.map((v, i) => (i < lastDay ? (run += v) : null));
    };
    $id('paceSubtitle').textContent = latest ? `${formatMonth(latest)} vs. ${previous ? formatMonth(previous) : '—'}` : '';
    destroyChart('pace');
    charts.pace = new Chart($id('monthPaceChart'), {
        type: 'line',
        data: {
            labels: Array.from({ length: 31 }, (_, i) => i + 1),
            datasets: [
                { label: latest ? formatMonth(latest) : 'Latest', data: cumulative(latest), borderColor: SERIES_COLORS[0], backgroundColor: SERIES_COLORS[0], borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.2 },
                { label: previous ? formatMonth(previous) : 'Previous', data: cumulative(previous), borderColor: '#9e9e9e', backgroundColor: '#9e9e9e', borderDash: [5, 4], borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.2 },
            ],
        },
        options: baseOptions({
            scales: {
                x: { grid: { display: false }, title: { display: true, text: 'Day of month' }, ticks: { maxTicksLimit: 8 } },
                y: { ticks: { callback: moneyTick } },
            },
        }),
    });

    // --- 5. Latest month by category vs. the average of the earlier months ---
    const priorMonths = Math.max(0, monthsSpanned(spending) - 1);
    const latestByCat = sumBy(spending.filter(r => r.Month === latest), r => r.Category);
    const priorByCat = sumBy(spending.filter(r => r.Month !== latest), r => r.Category);
    const cats = SPENDING_CATEGORIES.filter(c => latestByCat.has(c) || priorByCat.has(c));
    destroyChart('compare');
    charts.compare = new Chart($id('categoryCompareChart'), {
        type: 'bar',
        data: {
            labels: cats,
            datasets: [
                { label: latest ? formatMonth(latest) : 'Latest', data: cats.map(c => latestByCat.get(c) || 0), backgroundColor: SERIES_COLORS[0], borderRadius: 4, maxBarThickness: 18 },
                { label: 'Avg of earlier months', data: cats.map(c => (priorMonths ? (priorByCat.get(c) || 0) / priorMonths : 0)), backgroundColor: '#c2c2c2', borderRadius: 4, maxBarThickness: 18 },
            ],
        },
        options: baseOptions({
            indexAxis: 'y',
            interaction: { mode: 'index', axis: 'y', intersect: false },
            plugins: {
                legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8, boxHeight: 8, padding: 16 } },
                tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${money(ctx.parsed.x)}` } },
            },
            scales: { x: { ticks: { callback: moneyTick } }, y: { grid: { display: false } } },
        }),
    });
}

/* =====================================================================
 * Review tab: flagged transactions & reimbursements
 * ===================================================================== */
const REVIEW_ACTIONS = {
    purchase: 'Looks right — keep as is',
    pending: 'Reimbursable — awaiting payment',
    reimbursed: 'Reimbursable — already reimbursed',
    payment: 'Payment / credit',
    exclude: 'Exclude (transfer, one-off)',
};

function reviewActionSelect(row, index) {
    const options = Object.entries(REVIEW_ACTIONS)
        .filter(([key]) => row.Category !== PAYMENTS || !['pending', 'reimbursed', 'payment'].includes(key))
        .map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
    return `<select class="action-select" data-action-index="${index}" aria-label="Mark transaction as">
        <option value="">Mark as…</option>${options}</select>`;
}

function applyReviewAction(row, action) {
    switch (action) {
        case 'purchase':
            row.Reviewed = true;
            delete row.Reimbursement;
            break;
        case 'pending':
        case 'reimbursed':
            row.Reimbursement = action === 'pending' ? REIMB_PENDING : REIMB_DONE;
            break;
        case 'payment':
        case 'exclude':
            row.Category = action === 'payment' ? PAYMENTS : EXCLUDE;
            row['Sub Category'] = action === 'payment' ? 'credit' : '';
            row.Manual = true;
            row.Reviewed = true;
            delete row.Reimbursement;
            break;
        case 'none':
            row.Reviewed = true;
            delete row.Reimbursement;
            break;
        default:
            return;
    }
}

function renderReview() {
    const indexOf = new Map(jsonAllData.map((r, i) => [r, i]));
    const flagged = jsonAllData.filter(needsReview).sort((a, b) => Math.abs(b.Amount) - Math.abs(a.Amount));
    const shown = flagged.slice(0, 200);
    $id('reviewCount').textContent = flagged.length ? `${flagged.length} to review` : '';
    $id('reviewAllButton').disabled = !flagged.length;
    $id('reviewBadge').textContent = flagged.length > 99 ? '99+' : String(flagged.length);
    $id('reviewBadge').hidden = !flagged.length;
    $id('reviewList').innerHTML = shown.length ? shown.map(r => `
        <li class="review-row">
            <span class="tx-avatar" style="--pill:${CATEGORY_COLORS[r.Category] || CATEGORY_COLORS.other}">${escapeHtml((r.Merchant || '?').charAt(0))}</span>
            <div class="tx-main">
                <div class="cell-main">${escapeHtml(r.Merchant || r.Description)}</div>
                <div class="cell-sub">${escapeHtml(formatDay(r['Post Date']))} · ${escapeHtml(r.Card)} · ${escapeHtml(r['Card Holder'])} · ${escapeHtml(r.Category)}</div>
                <div class="reason">⚑ ${escapeHtml(flagReasons.get(r))}</div>
            </div>
            <div class="tx-amount">${amountHtml(r.Amount)}</div>
            <div class="review-actions">
                ${reviewActionSelect(r, indexOf.get(r))}
                <button class="btn btn-ghost btn-sm edit-btn" data-index="${indexOf.get(r)}">Edit</button>
            </div>
        </li>`).join('') + (flagged.length > shown.length ? `<li class="empty-state">Showing the largest 200 of ${flagged.length}.</li>` : '')
        : '<li class="empty-state">Nothing to review. Large or unusual transactions will show up here.</li>';

    // Reimbursements
    const reimb = jsonAllData.filter(r => r.Reimbursement)
        .sort((a, b) => (a.Reimbursement === b.Reimbursement ? b['Post Date'].localeCompare(a['Post Date']) : a.Reimbursement === REIMB_PENDING ? -1 : 1));
    const pending = reimb.filter(r => r.Reimbursement === REIMB_PENDING);
    const done = reimb.filter(r => r.Reimbursement === REIMB_DONE);
    $id('reimbPendingTotal').textContent = money(pending.reduce((a, r) => a + r.Amount, 0));
    $id('reimbPendingCount').textContent = `${pending.length} transaction${pending.length === 1 ? '' : 's'}`;
    $id('reimbDoneTotal').textContent = money(done.reduce((a, r) => a + r.Amount, 0));
    $id('reimbDoneCount').textContent = `${done.length} transaction${done.length === 1 ? '' : 's'}`;
    $id('reimbList').innerHTML = reimb.length ? reimb.map(r => {
        const i = indexOf.get(r);
        const isPending = r.Reimbursement === REIMB_PENDING;
        return `<li class="review-row">
            <span class="tx-avatar" style="--pill:${CATEGORY_COLORS[r.Category] || CATEGORY_COLORS.other}">${escapeHtml((r.Merchant || '?').charAt(0))}</span>
            <div class="tx-main">
                <div class="cell-main">${escapeHtml(r.Merchant || r.Description)}</div>
                <div class="cell-sub">${escapeHtml(formatDay(r['Post Date']))} · ${escapeHtml(r.Card)} · ${escapeHtml(r['Card Holder'])}</div>
                ${statusBadges(r)}
            </div>
            <div class="tx-amount">${amountHtml(r.Amount)}</div>
            <div class="review-actions">
                ${isPending
                    ? `<button class="btn btn-secondary btn-sm" data-reimb="${i}" data-to="reimbursed">Mark received</button>`
                    : `<button class="btn btn-ghost btn-sm" data-reimb="${i}" data-to="pending">Undo</button>`}
                <button class="btn btn-ghost btn-sm" data-reimb="${i}" data-to="none" title="Treat as a normal purchase again">Remove</button>
            </div>
        </li>`;
    }).join('') : '<li class="empty-state">No reimbursable transactions yet. Mark one from the list above or from its Edit dialog.</li>';
}

function onReviewAction(index, action) {
    const row = jsonAllData[index];
    if (!row || !action) return;
    applyReviewAction(row, action);
    refreshAll();
    const name = row.Merchant || row.Description;
    const messages = {
        purchase: `${name} marked as reviewed.`,
        pending: `${name} is awaiting reimbursement.`,
        reimbursed: `${name} marked as reimbursed and removed from spending.`,
        payment: `${name} moved to payments & credits.`,
        exclude: `${name} excluded from totals.`,
        none: `${name} is a normal purchase again.`,
    };
    toast(messages[action], 'success');
}

function markAllReviewed() {
    const flagged = jsonAllData.filter(needsReview);
    if (!flagged.length || !confirm(`Mark all ${flagged.length} flagged transactions as reviewed (keep as they are)?`)) return;
    flagged.forEach(r => { r.Reviewed = true; });
    refreshAll();
}

function updateSetting(key, value) {
    const n = parseFloat(value);
    if (!Number.isFinite(n) || n < 0) return;
    settings[key] = n;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    summary();
    retrieveTransactions();
}

/* =====================================================================
 * Transactions (edit) tab
 * ===================================================================== */
function retrieveTransactions() {
    const bank = $id('updateBankDropDown').value;
    const holder = $id('updateUserDropDown').value;
    const month = $id('updateMonth').value; // YYYY-MM or ''
    const category = $id('updateCategoryDropDown').value;
    const sortBy = $id('updateSortByDropDown').value;
    const search = normalizeText($id('updateSearch').value);
    const status = $id('updateStatus').value;
    const statusOk = row => status === 'all'
        || (status === 'flagged' ? needsReview(row) : rowType(row) === status);

    const rows = jsonAllData
        .map((row, index) => ({ row, index }))
        .filter(({ row }) =>
            (!month || row['Post Date'].startsWith(month)) &&
            (bank === 'all' || row.Card === bank) &&
            (holder === 'all' || row['Card Holder'] === holder) &&
            (category === 'all' || row.Category === category) &&
            statusOk(row) &&
            (!search || normalizeText(`${row.Description} ${row.Merchant} ${row['Sub Category']}`).includes(search)))
        .sort((a, b) => {
            if (sortBy === 'Amount') return b.row.Amount - a.row.Amount;
            if (sortBy === 'Category') return a.row.Category.localeCompare(b.row.Category) || a.row['Post Date'].localeCompare(b.row['Post Date']);
            return a.row['Post Date'].localeCompare(b.row['Post Date']);
        });

    const total = rows.reduce((a, { row }) => a + (isSpending(row) ? row.Amount : 0), 0);
    $id('editSummary').textContent = rows.length
        ? `${rows.length.toLocaleString()} transactions · ${money(total)} spending`
        : '';

    const columns = TABLE_COLUMNS.filter(c => c.key !== 'filename').map(c => ({ ...c, render: wrapped => c.render(wrapped.row) }));
    $id('transactionOutput').innerHTML = tableHtml(rows, columns, '<th class="actions"></th>',
        ({ row, index }) => `<td class="actions">${row.Manual ? '<span class="badge" title="Edited manually">edited</span>' : ''}<button class="btn btn-ghost btn-sm edit-btn" data-index="${index}">Edit</button></td>`);
}

let editingIndex = -1;

function openEditPopup(index) {
    const row = jsonAllData[index];
    if (!row) return;
    editingIndex = index;
    $id('editDate').value = formatDay(row['Post Date']);
    $id('editCard').value = `${row.Card} · ${row.filename}`;
    $id('editDescription').value = row.Description;
    $id('editMerchant').value = row.Merchant;
    $id('editCategory').value = row.Category;
    $id('editSubCategory').value = row['Sub Category'] || '';
    $id('editHolder').value = row['Card Holder'];
    $id('editAmount').value = row.Amount;
    $id('editReimbursement').value = row.Reimbursement || '';
    const reason = flagReasons.get(row);
    $id('editFlag').hidden = !reason;
    $id('editFlag').textContent = reason ? `⚑ ${reason}${row.Reviewed ? ' (reviewed)' : ''}` : '';
    $id('editRemember').checked = false;
    $id('editModal').hidden = false;
    $id('editCategory').focus();
}

function closeEditPopup() {
    $id('editModal').hidden = true;
    editingIndex = -1;
}

function submitEdit(e) {
    e.preventDefault();
    const row = jsonAllData[editingIndex];
    if (!row) return closeEditPopup();
    const amount = parseAmount($id('editAmount').value);
    if (!Number.isFinite(amount)) {
        toast('Amount must be a number.', 'error');
        return;
    }
    const newCategory = $id('editCategory').value;
    const newMerchant = $id('editMerchant').value.trim();
    row.Description = $id('editDescription').value;
    row.Merchant = newMerchant;
    row.Category = newCategory;
    row['Sub Category'] = $id('editSubCategory').value.trim();
    row['Card Holder'] = $id('editHolder').value;
    row.Amount = amount;
    row.Manual = true;
    row.Reviewed = true; // saving the dialog counts as reviewing it
    const reimbursement = $id('editReimbursement').value;
    if (reimbursement) row.Reimbursement = reimbursement;
    else delete row.Reimbursement;

    let applied = 0;
    if ($id('editRemember').checked && newMerchant) {
        const key = newMerchant.toLowerCase();
        learnedRules[key] = newCategory;
        jsonAllData.forEach(r => {
            if (r !== row && (r.Merchant || '').toLowerCase() === key && r.Category !== newCategory) {
                r.Category = newCategory;
                r['Sub Category'] = row['Sub Category'];
                applied++;
            }
        });
    }
    setDirty(true);
    closeEditPopup();
    retrieveTransactions();
    summary();
    renderImportTable();
    toast(applied ? `Saved. Also updated ${applied} other ${newMerchant} transactions; future imports will follow this rule.` : 'Transaction updated.', 'success');
}

/* =====================================================================
 * Setup
 * ===================================================================== */
function fillSelect(id, values, { all = false } = {}) {
    const select = $id(id);
    select.innerHTML = (all ? '<option value="all">All</option>' : '')
        + values.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
}

function setDateRange(preset) {
    const today = new Date();
    let start = null;
    if (preset === '3m') start = new Date(today.getFullYear(), today.getMonth() - 2, 1);
    if (preset === '6m') start = new Date(today.getFullYear(), today.getMonth() - 5, 1);
    if (preset === '12m') start = new Date(today.getFullYear(), today.getMonth() - 11, 1);
    if (preset === 'ytd') start = new Date(today.getFullYear(), 0, 1);
    if (preset === 'all') {
        const dates = jsonAllData.map(r => r['Post Date']).sort();
        $id('startDate').value = dates[0] || '';
        $id('endDate').value = dates[dates.length - 1] || toISODate(today);
        return;
    }
    if (start) {
        $id('startDate').value = toISODate(start);
        $id('endDate').value = toISODate(today);
    }
}

function activateTab(tabId) {
    if (!$id(tabId)) tabId = 'home-tab';
    document.querySelectorAll('.tab-content').forEach(t => t.classList.toggle('active', t.id === tabId));
    document.querySelectorAll('.tab-link').forEach(l => {
        const active = l.dataset.tab === tabId;
        l.classList.toggle('active', active);
        l.setAttribute('aria-selected', active);
    });
    localStorage.setItem(TAB_KEY, tabId);
    if (tabId === 'home-tab') Object.values(charts).forEach(c => c && c.resize());
}

function init() {
    settings = loadSettings();
    Chart.defaults.font.family = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    Chart.defaults.color = '#666666';
    Chart.defaults.borderColor = '#e7e7e7';

    // Dropdowns
    fillSelect('summaryCategory', CATEGORY_LIST, { all: true });
    fillSelect('updateCategoryDropDown', CATEGORY_LIST, { all: true });
    fillSelect('categoryDropDownForChart', SPENDING_CATEGORIES);
    fillSelect('editCategory', CATEGORY_LIST);
    fillSelect('summaryCard', BANKS, { all: true });
    fillSelect('updateBankDropDown', BANKS, { all: true });
    fillSelect('bankDropDown', BANKS);
    fillSelect('summaryCardHolder', USERS, { all: true });
    fillSelect('updateUserDropDown', USERS, { all: true });
    fillSelect('userDropDown', USERS);
    fillSelect('editHolder', USERS);

    // Defaults
    const today = new Date();
    $id('updateMonth').value = toISODate(today).slice(0, 7);
    setDateRange('6m');

    // Events
    document.querySelectorAll('.tab-link').forEach(link =>
        link.addEventListener('click', () => activateTab(link.dataset.tab)));
    document.querySelectorAll('[data-goto-tab]').forEach(link =>
        link.addEventListener('click', () => activateTab(link.dataset.gotoTab)));
    $id('rangePreset').addEventListener('change', e => { setDateRange(e.target.value); summary(); });
    ['startDate', 'endDate'].forEach(id => $id(id).addEventListener('change', () => { $id('rangePreset').value = 'custom'; }));
    $id('filterButton').addEventListener('click', summary);
    ['summaryCategory', 'summaryCard', 'summaryCardHolder'].forEach(id => $id(id).addEventListener('change', summary));
    $id('categoryDropDownForChart').addEventListener('change', () => summaryCategory(jsonData));

    $id('fileInput').addEventListener('change', preLoad);
    $id('isTemplateInput').addEventListener('change', e => setTemplateMode(e.target.checked));
    $id('convertButton').addEventListener('click', load);
    $id('downloadButton').addEventListener('click', () => saveJsonAsCSV(jsonAllData));
    $id('recategorizeButton').addEventListener('click', recategorizeAll);
    $id('deleteButton').addEventListener('click', deleteData);
    $id('saveButton').addEventListener('click', saveJSONToLocalStorage);

    $id('retrieveButton').addEventListener('click', retrieveTransactions);
    ['updateBankDropDown', 'updateUserDropDown', 'updateMonth', 'updateCategoryDropDown', 'updateSortByDropDown']
        .forEach(id => $id(id).addEventListener('change', retrieveTransactions));
    $id('updateSearch').addEventListener('input', retrieveTransactions);
    $id('updateStatus').addEventListener('change', retrieveTransactions);
    ['transactionOutput', 'reviewList', 'reimbList'].forEach(id => $id(id).addEventListener('click', e => {
        const edit = e.target.closest('.edit-btn');
        if (edit) openEditPopup(parseInt(edit.dataset.index, 10));
        const reimb = e.target.closest('[data-reimb]');
        if (reimb) onReviewAction(parseInt(reimb.dataset.reimb, 10), reimb.dataset.to);
    }));
    $id('reviewList').addEventListener('change', e => {
        const sel = e.target.closest('.action-select');
        if (sel) onReviewAction(parseInt(sel.dataset.actionIndex, 10), sel.value);
    });
    $id('reviewAllButton').addEventListener('click', markAllReviewed);
    $id('flaggedTile').addEventListener('click', () => activateTab('review-tab'));
    $id('reimbTile').addEventListener('click', () => activateTab('review-tab'));

    // Flag settings
    $id('setLargePurchase').value = settings.largePurchase;
    $id('setLargePayment').value = settings.largePayment;
    $id('setSensitivity').value = String(settings.sensitivity);
    $id('setLargePurchase').addEventListener('change', e => updateSetting('largePurchase', e.target.value));
    $id('setLargePayment').addEventListener('change', e => updateSetting('largePayment', e.target.value));
    $id('setSensitivity').addEventListener('change', e => updateSetting('sensitivity', e.target.value));

    // Mobile: collapsible filters, re-layout charts when crossing the breakpoint
    document.querySelectorAll('[data-toggle-filters]').forEach(btn => btn.addEventListener('click', () => {
        const bar = $id(btn.dataset.toggleFilters);
        const open = bar.classList.toggle('open');
        btn.setAttribute('aria-expanded', open);
    }));
    MOBILE_QUERY.addEventListener('change', () => summary());

    $id('editForm').addEventListener('submit', submitEdit);
    document.querySelectorAll('[data-close-modal]').forEach(el => el.addEventListener('click', closeEditPopup));
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !$id('editModal').hidden) closeEditPopup();
    });

    // Data
    learnedRules = loadLearnedRules();
    jsonAllData = loadJSONFromLocalStorage();
    setDirty(false);
    activateTab(localStorage.getItem(TAB_KEY) || 'home-tab');
    summary();
    renderImportTable();
    retrieveTransactions();
}

document.addEventListener('DOMContentLoaded', init);
