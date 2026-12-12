'use strict';

/* =====================================================================
 * Dakhil's Wallet — main app
 * Client-side expense tracker: import bank statements (CSV/XLSX),
 * auto-categorize transactions, review them on a dashboard, and edit.
 * Everything stays on the user's device (see js/storage.js).
 *
 * Script order: js/rules.js, js/formats.js, js/storage.js, js/app.js,
 * js/settings.js
 * ===================================================================== */

const APP_VERSION = '1.3.0';
const TAB_KEY = 'activeTab';

const DEFAULT_SETTINGS = {
    largePurchase: 500,    // any purchase at or above this is flagged
    largePayment: 3000,    // any payment/credit at or above this is flagged
    sensitivity: 3.5,      // robust z-score cut-off for "unusual for its category"
    minOutlier: 75,        // never call something under this an outlier
    autosave: true,        // save to the local database after every change
};

/* Reimbursement status stored on a row as row.Reimbursement */
const REIMB_PENDING = 'pending';
const REIMB_DONE = 'reimbursed';
const MOBILE_QUERY = window.matchMedia('(max-width: 760px)');

/* First-run defaults; editable on the Settings page. */
const DEFAULT_HOLDERS = ['Masood', 'Hamide'];
const DEFAULT_CARDS = [
    { name: 'Chase', formatId: 'chase-card' },
    { name: 'Bank of America', formatId: 'boa-card' },
    { name: 'Amex', formatId: 'amex' },
    { name: 'Discover', formatId: 'discover' },
    { name: 'Apple Card', formatId: 'apple-card' },
];

/* ---------------------------------------------------------------------
 * State
 * ------------------------------------------------------------------- */
let jsonAllData = [];   // every transaction
let jsonData = [];      // transactions matching the dashboard filters
let learnedRules = {};  // merchant (lowercase) -> category, learned from edits
let holders = [...DEFAULT_HOLDERS];
let cards = [];         // { id, name, formatId, holder }
let formats = [];       // statement formats (js/formats.js)
let isDirty = false;
let settings = { ...DEFAULT_SETTINGS };
let flagReasons = new WeakMap(); // row -> reason text (recomputed by computeFlags)
const charts = {};

const newId = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** Card names: configured cards first, then any other names found in the data. */
function cardNames() {
    const names = cards.map(c => c.name);
    jsonAllData.forEach(r => { if (r.Card && !names.includes(r.Card)) names.push(r.Card); });
    return names;
}

function holderNames() {
    const names = [...holders];
    jsonAllData.forEach(r => { if (r['Card Holder'] && !names.includes(r['Card Holder'])) names.push(r['Card Holder']); });
    return names;
}

function cardColor(name) {
    const i = cardNames().indexOf(name);
    return i === -1 ? CATEGORY_COLORS.other : SERIES_COLORS[i % SERIES_COLORS.length];
}

function holderColor(name) {
    const i = holderNames().indexOf(name);
    return i === -1 ? CATEGORY_COLORS.other : SERIES_COLORS[(i + 4) % SERIES_COLORS.length];
}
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

/**
 * Parse an Excel serial number, Date, ISO or slash date string as a local date.
 * order: 'auto' (M/D/Y unless the first part is > 12), 'MDY' or 'DMY'.
 */
function parseDate(value, order = 'auto') {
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
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
    if (m) {
        let year = +m[3];
        if (year < 100) year += 2000;
        const dayFirst = order === 'DMY' || (order === 'auto' && +m[1] > 12);
        const month = dayFirst ? +m[2] : +m[1];
        const day = dayFirst ? +m[1] : +m[2];
        return new Date(year, month - 1, day);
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
    s = s.replace(/[^\d,.\-+]/g, ''); // drop currency symbols and spaces
    // Decimal separator: whichever of , or . comes last, when followed by 1–2 digits
    // ("1,234.56" -> 1234.56, "1.234,56" / "23,40" -> European style).
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot && /,\d{1,2}$/.test(s)) {
        s = s.replace(/\./g, '').replace(',', '.');
    } else {
        s = s.replace(/,/g, '');
    }
    if (!/^[-+]?\d*\.?\d+$/.test(s)) return NaN;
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

/**
 * Counts toward spending: not a payment, not excluded and not reimbursable.
 * Costs that are awaiting reimbursement or already reimbursed are someone
 * else's money, so they stay out of every chart, total and monthly average.
 */
function isSpending(row) {
    return row.Category !== PAYMENTS && row.Category !== EXCLUDE && !row.Reimbursement;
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

/**
 * One name for merchants that banks spell many ways. Amazon.com, Amazon
 * Marketplace, AMZN Mktp US, Amazon Retail… are all "Amazon" (Prime Video
 * stays separate: it is a streaming bill).
 */
function canonicalMerchant(name) {
    const s = String(name ?? '');
    if (/(\b|_)(amzn|amazon)/i.test(s) && !/prime\s*video/i.test(s)) return 'Amazon';
    return s;
}

/** Turn a raw bank description into a short, readable merchant name. */
function findMerchant(description, rawMerchant) {
    if (rawMerchant && String(rawMerchant).trim()) {
        return canonicalMerchant(titleCase(String(rawMerchant).trim()));
    }
    if (typeof description !== 'string' || !description.trim()) return '';
    let s = description.trim();
    if (canonicalMerchant(s) === 'Amazon') return 'Amazon';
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
 * Persistence (see js/storage.js for where the data lives)
 * ===================================================================== */

/** Make rows saved by older versions consistent (numeric amounts, dates). */
function normalizeStoredRow(row) {
    if (!row || typeof row !== 'object') return null;
    const amount = parseAmount(row.Amount);
    const date = parseDate(row['Post Date']);
    if (!date || !Number.isFinite(amount)) return null;
    const iso = toISODate(date);
    return {
        ...row,
        'Merchant': canonicalMerchant(row.Merchant),
        'Post Date': iso,
        'Month': monthStart(iso),
        'Amount': amount,
        'Category': CATEGORY_COLORS[row.Category] ? row.Category : OTHER,
        'Sub Category': row['Sub Category'] ?? '',
    };
}

function serializeDatabase() {
    return {
        app: 'dakhil-wallet',
        schema: 1,
        version: APP_VERSION,
        savedAt: new Date().toISOString(),
        transactions: jsonAllData,
        rules: learnedRules,
        settings,
        holders,
        cards,
        formats,
    };
}

/** Load a database object (from local storage, a database file or a backup) into memory. */
function applyDatabase(data) {
    data = data || {};
    jsonAllData = (Array.isArray(data.transactions) ? data.transactions : []).map(normalizeStoredRow).filter(Boolean);
    learnedRules = data.rules && typeof data.rules === 'object' ? data.rules : {};
    // A rule learned for an old Amazon spelling now applies to "amazon".
    Object.keys(learnedRules).forEach(key => {
        const canon = canonicalMerchant(key).toLowerCase();
        if (canon !== key) {
            if (!learnedRules[canon]) learnedRules[canon] = learnedRules[key];
            delete learnedRules[key];
        }
    });
    settings = { ...DEFAULT_SETTINGS, ...(data.settings || {}) };
    holders = Array.isArray(data.holders) && data.holders.length ? data.holders.map(String) : [...DEFAULT_HOLDERS];
    formats = mergeFormats(data.formats);
    cards = Array.isArray(data.cards) && data.cards.length
        ? data.cards.filter(c => c && c.name).map(c => ({ id: c.id || newId('card'), name: String(c.name), formatId: c.formatId || '', holder: c.holder || '' }))
        : DEFAULT_CARDS.map(c => ({ id: newId('card'), holder: holders[0] || '', ...c }));
    // Cards used by transactions but not configured yet (e.g. data from an older version).
    jsonAllData.forEach(r => {
        if (r.Card && !cards.some(c => c.name === r.Card)) cards.push({ id: newId('card'), name: r.Card, formatId: '', holder: '' });
    });
}

let saveTimer = null;

function storageLabel() {
    return LocalDB.meta.mode === 'file' ? LocalDB.meta.fileName : 'local database';
}

async function saveDatabase({ interactive = false, quiet = false } = {}) {
    clearTimeout(saveTimer);
    try {
        await LocalDB.save(serializeDatabase(), { interactive });
        setDirty(false);
        if (!quiet) toast(`Saved ${jsonAllData.length.toLocaleString()} transactions to ${LocalDB.meta.mode === 'file' ? LocalDB.meta.fileName : 'the local database on this device'}.`, 'success');
    } catch (err) {
        console.error(err);
        setDirty(true, { schedule: false });
        toast(`Save failed: ${err.message || err}`, 'error');
    }
    renderStorageBanner();
    if (LocalDB.meta.mode === 'copy') renderStorageSettings();
}

/** Mark unsaved changes; with autosave on, save shortly after the last change. */
function setDirty(dirty, { schedule = true } = {}) {
    isDirty = dirty;
    const status = $id('saveStatus');
    const autosaving = dirty && schedule && settings.autosave && !LocalDB.needsReconnect;
    status.textContent = !dirty ? `Saved · ${storageLabel()}` : autosaving ? 'Saving…' : 'Unsaved changes';
    status.classList.toggle('dirty', dirty && !autosaving);
    if (autosaving) {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => saveDatabase({ quiet: true }), 800);
    }
}

window.addEventListener('beforeunload', e => {
    if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
    }
});

async function loadDatabase() {
    let data = null;
    try {
        data = await LocalDB.load();
    } catch (err) {
        console.error(err);
        toast(`Could not read your data: ${err.message || err}`, 'error');
    }
    applyDatabase(data);
    if (data && data.migratedFromLocalStorage) {
        await saveDatabase({ quiet: true });
        toast('Moved your saved data into the new local database.', 'success');
    }
}

function renderStorageBanner() {
    $id('storageBanner').hidden = !LocalDB.needsReconnect;
    $id('storageBannerFile').textContent = LocalDB.meta.fileName || 'your database file';
}

async function reconnectStorage() {
    try {
        applyDatabase(await LocalDB.reconnect());
        renderEverything();
        setDirty(false);
        toast(`Connected to ${storageLabel()}.`, 'success');
    } catch (err) {
        toast(err.message || String(err), 'error');
    }
    renderStorageBanner();
}

/** Re-render every view after the data or configuration changed. */
function renderEverything() {
    refreshLists();
    summary();
    renderImportTable();
    retrieveTransactions();
    renderSettings();
}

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
    // raw: keep CSV cells as text so dates/amounts are parsed by our own
    // locale-aware code (SheetJS would read "23,40" as 2340). Excel cells keep their types.
    const workbook = XLSX.read(bytes, { type: 'array', raw: true });
    const worksheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '', raw: true });
    return rows.filter(row => row.some(cell => String(cell).trim() !== ''));
}

function formatById(id) {
    return formats.find(f => f.id === id);
}

function syncImportFields() {
    const isTemplate = $id('importFormat').value === TEMPLATE_FORMAT_ID;
    $id('importCard').disabled = isTemplate;
    $id('importHolder').disabled = isTemplate;
}

function onImportCardChange() {
    const card = cards.find(c => c.name === $id('importCard').value);
    if (card && card.formatId && formatById(card.formatId)) $id('importFormat').value = card.formatId;
    if (card && card.holder) $id('importHolder').value = card.holder;
    syncImportFields();
}

async function preLoad() {
    const file = $id('fileInput').files[0];
    $id('fileName').textContent = file ? file.name : 'Choose a CSV or Excel statement';
    $id('detectedBank').textContent = '';
    if (!file) return;
    try {
        const rows = parseExcel(await readFile(file));
        const found = detectFormat(rows, formats);
        if (!found) {
            $id('detectedBank').textContent = 'Format not recognized — pick the card and format, or add a format in Settings.';
            return;
        }
        $id('importFormat').value = found.formatId;
        if (found.formatId === TEMPLATE_FORMAT_ID) {
            $id('detectedBank').textContent = 'Detected: Dakhil export / backup CSV';
        } else {
            const format = formatById(found.formatId);
            const card = cards.find(c => c.formatId === found.formatId);
            if (card) {
                $id('importCard').value = card.name;
                if (card.holder) $id('importHolder').value = card.holder;
            }
            $id('detectedBank').textContent = `Detected: ${format.name}` +
                (card ? ` → ${card.name}` : ' — no card uses this format yet, pick one (or add it in Settings)');
        }
        syncImportFields();
    } catch (err) {
        console.error(err);
        toast('Could not read that file.', 'error');
    }
}

/** Read the app's own CSV export (columns matched by name). */
function convertTemplate(rows, fileName) {
    const headerIndex = Math.max(0, findHeaderRow(rows, TEMPLATE_COLUMNS, 5));
    const header = headerCells(rows[headerIndex]);
    const out = [];
    let skipped = 0;
    rows.slice(headerIndex + 1).forEach((cells, i) => {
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
        row.Merchant = row.Merchant ? canonicalMerchant(row.Merchant) : findMerchant(row.Description);
        if (!CATEGORY_COLORS[row.Category]) {
            row['Bank Category'] = row['Bank Category'] || row.Category;
            applyCategorization(row);
        }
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
        const formatId = $id('importFormat').value;
        let result;
        if (formatId === TEMPLATE_FORMAT_ID) {
            result = convertTemplate(rows, file.name);
        } else {
            const format = formatById(formatId);
            if (!format) throw new Error('Choose a statement format.');
            const card = $id('importCard').value;
            if (!card) throw new Error('Add a card on the Settings page first.');
            result = convertWithFormat(rows, format, {
                card,
                holder: $id('importHolder').value,
                holders: holderNames(),
                fileName: file.name,
            });
            // Remember which format this card uses.
            const cardObj = cards.find(c => c.name === card);
            if (cardObj && !cardObj.formatId) cardObj.formatId = formatId;
        }
        if (!result.rows.length) throw new Error(`No transactions found (${result.skipped} rows had no valid date/amount). Is the statement format right?`);
        const { added, duplicates, replaced } = mergeRows(result.rows, file.name);
        setDirty(true);
        renderEverything();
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
    if (!confirm(`Remove all ${jsonAllData.length} transactions? This cannot be undone unless you have a backup.`)) return;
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
    downloadText(lines.join('\r\n'), filename, 'text/csv;charset=utf-8');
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
    syncRangePills();
    $id('dashboardEmpty').hidden = jsonData.length > 0;
    summaryFiles();
    updateTiles();
    summaryCharts();
    renderCoverage();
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
    const reimbursable = jsonData.filter(r => r.Reimbursement && r.Category !== PAYMENTS);
    const totalReimb = reimbursable.reduce((a, r) => a + r.Amount, 0);
    const totalCost = spending.reduce((a, r) => a + r.Amount, 0);
    const totalPayments = -payments.reduce((a, r) => a + r.Amount, 0);
    const totalExcluded = excluded.reduce((a, r) => a + r.Amount, 0);
    const nMonths = monthsSpanned(jsonData);
    const perMonth = v => (nMonths ? v / nMonths : NaN);

    $id('total-cost').textContent = money(totalCost);
    $id('total-cost-sub').textContent = `${spending.length.toLocaleString()} purchases` + (totalExcluded ? ` · ${money(totalExcluded)} excluded` : '')
        + (totalReimb ? ` · ${money(totalReimb)} reimbursable not counted` : '');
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

const currencyCompact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1 });
const moneyTick = v => currencyCompact.format(v);

/* ---------------------------------------------------------------------
 * Themes. The palettes are the same hues stepped for each surface
 * (validated for colour-blind separation and 3:1 contrast on the dark
 * surface). Charts read their ink from chartInk() when they are drawn.
 * ------------------------------------------------------------------- */
const THEME_KEY = 'dakhil-theme';
const CATEGORY_COLORS_LIGHT = { ...CATEGORY_COLORS };
const SERIES_COLORS_LIGHT = [...SERIES_COLORS];
const CATEGORY_COLORS_DARK = {
    'groceries': '#338ced',
    'food & drink': '#e76624',
    'shopping': '#00a888',
    'travel': '#d28e05',
    'bills': '#e24d8b',
    'health & wellness': '#0aac23',
    'pet': '#9887ef',
    'other': '#8a8a8a',
    'payments and credits': '#eb6263',
    'exclude': '#5c5c5c',
};
const SERIES_COLORS_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263'];

function isDarkTheme() {
    return document.documentElement.dataset.theme === 'dark';
}

function themePreference() {
    try {
        return localStorage.getItem(THEME_KEY) || 'system';
    } catch {
        return 'system';
    }
}

function chartInk() {
    return isDarkTheme()
        ? { text: '#9c9c9c', strong: '#efefef', grid: '#232323', baseline: '#4a4a4a', surface: '#141414', tipBg: '#1f1f1f', tipBorder: '#333333', accent: '#00c805', bad: '#ff5a4d', muted: '#7a7a7a', neutral: '#4a4a4a' }
        : { text: '#666666', strong: '#191919', grid: '#eeeeee', baseline: '#b5b5b5', surface: '#ffffff', tipBg: '#ffffff', tipBorder: '#e5e5e5', accent: '#00a807', bad: '#dc3c3d', muted: '#9e9e9e', neutral: '#cfcfcf' };
}

/** Apply a theme preference ('system' | 'light' | 'dark') and redraw. */
function applyTheme(pref = themePreference(), { redraw = true } = {}) {
    const dark = pref === 'dark' || (pref === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#000000' : '#0b0b0b');
    Object.assign(CATEGORY_COLORS, dark ? CATEGORY_COLORS_DARK : CATEGORY_COLORS_LIGHT);
    SERIES_COLORS.splice(0, SERIES_COLORS.length, ...(dark ? SERIES_COLORS_DARK : SERIES_COLORS_LIGHT));
    if ($id('themeSelect')) $id('themeSelect').value = pref;
    applyChartDefaults();
    if (redraw) renderEverything();
}

function setThemePreference(pref) {
    try {
        localStorage.setItem(THEME_KEY, pref); // display preference only
    } catch { /* private mode: still switch for this visit */ }
    applyTheme(pref);
}

function applyChartDefaults() {
    const ink = chartInk();
    const d = Chart.defaults;
    d.font.family = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    d.font.size = 12;
    d.color = ink.text;
    d.borderColor = ink.grid;
    d.animation.duration = 450;
    d.scale.grid.color = ink.grid;
    d.scale.grid.drawTicks = false;
    d.scale.border.display = false;
    d.scale.ticks.padding = 8;
    d.elements.line.borderWidth = 2;
    d.elements.line.borderCapStyle = 'round';
    d.elements.line.borderJoinStyle = 'round';
    d.elements.point.radius = 0;
    d.elements.point.hoverRadius = 6;
    d.elements.point.hoverBorderWidth = 3;
    d.elements.point.borderColor = ink.surface;
    d.elements.bar.borderRadius = 4;
    d.elements.arc.borderColor = ink.surface;
    const tip = d.plugins.tooltip;
    Object.assign(tip, {
        backgroundColor: ink.tipBg,
        titleColor: ink.strong,
        bodyColor: ink.strong,
        footerColor: ink.text,
        borderColor: ink.tipBorder,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
        caretSize: 0,
        boxPadding: 4,
        usePointStyle: true,
    });
    tip.titleFont = { weight: '600' };
    Object.assign(d.plugins.legend.labels, { usePointStyle: true, pointStyle: 'circle', boxWidth: 8, boxHeight: 8, padding: 16, color: ink.text });
}

/** Vertical crosshair that follows the hovered point on line charts. */
const crosshairPlugin = {
    id: 'crosshair',
    afterDatasetsDraw(chart) {
        if (chart.config.type !== 'line') return;
        const active = chart.tooltip && chart.tooltip.getActiveElements();
        if (!active || !active.length) return;
        const x = active[0].element.x;
        const { top, bottom } = chart.chartArea;
        const ctx = chart.ctx;
        ctx.save();
        ctx.strokeStyle = chartInk().baseline;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        ctx.stroke();
        ctx.restore();
    },
};

/** Area fill that fades from the line colour to transparent. */
function fadeFill(color, alpha = 0.26) {
    return ({ chart }) => {
        const area = chart.chartArea;
        if (!area) return 'transparent';
        const g = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
        g.addColorStop(0, hexToRgba(color, alpha));
        g.addColorStop(1, hexToRgba(color, 0));
        return g;
    };
}

/** Value axis on the right, light grid, no axis lines (trading-app look). */
function valueAxis(extra = {}) {
    return { position: 'right', beginAtZero: true, grid: { color: chartInk().grid }, ticks: { maxTicksLimit: 5, callback: moneyTick }, ...extra };
}

function categoryAxis(extra = {}) {
    return { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 16 }, ...extra };
}

function baseOptions(extra = {}) {
    return {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
            legend: { position: 'bottom', align: 'start' },
            tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label || ctx.label}: ${money(ctx.parsed.y ?? ctx.parsed)}` } },
        },
        ...extra,
    };
}

/* ---------------------------------------------------------------------
 * Hero chart: the big number follows the month under the pointer.
 * ------------------------------------------------------------------- */
let hero = { keys: [], spend: [], avg: 0, defaultIndex: -1 };

function renderHero(index = hero.defaultIndex) {
    const value = $id('heroValue');
    const change = $id('heroChange');
    if (index < 0 || !hero.keys.length) {
        $id('heroLabel').textContent = 'Spending';
        value.textContent = money(0);
        change.textContent = 'No spending in this period';
        change.className = 'hero-change';
        return;
    }
    const month = hero.keys[index];
    const current = hero.spend[index];
    const thisMonth = toISODate(new Date()).slice(0, 7);
    $id('heroLabel').textContent = `Spending in ${formatMonth(month)}${month.startsWith(thisMonth) ? ' so far' : ''}`;
    value.textContent = money(current);
    if (index === 0) {
        change.textContent = `${money(hero.avg)} average per month in this period`;
        change.className = 'hero-change';
        return;
    }
    const prev = hero.spend[index - 1];
    const diff = current - prev;
    const pct = prev ? ` (${Math.abs((diff / prev) * 100).toFixed(1)}%)` : '';
    const arrow = diff > 0 ? '▲' : diff < 0 ? '▼' : '';
    // Spending more than last month is bad (red), less is good (green).
    change.className = `hero-change ${diff > 0 ? 'bad' : diff < 0 ? 'good' : ''}`;
    change.innerHTML = `${arrow} ${escapeHtml(money(Math.abs(diff)))}${pct} <span class="muted">vs. ${escapeHtml(formatMonth(hero.keys[index - 1]))}</span>`;
}

function syncRangePills() {
    const preset = $id('rangePreset').value;
    document.querySelectorAll('.range-pill').forEach(p => p.classList.toggle('active', p.dataset.range === preset));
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
    const ink = chartInk();
    const spendByMonth = sumBy(spending, r => r.Month);
    const payByMonth = sumBy(payments, r => r.Month);
    const spendSeries = monthKeys.map(m => Math.round((spendByMonth.get(m) || 0) * 100) / 100);
    const avg = nMonths ? spendSeries.reduce((a, v) => a + v, 0) / nMonths : 0;
    hero = { keys: monthKeys, spend: spendSeries, avg, defaultIndex: monthKeys.length - 1 };
    renderHero();
    $id('heroLegend').innerHTML = `
        <span style="--key:${ink.accent}">Spending</span>
        <span class="dashed" style="--key:${ink.muted}">Payments</span>
        <span class="dotted" style="--key:${ink.baseline}">Average</span>`;
    const single = monthKeys.length < 2; // one month: show points, a line needs two
    destroyChart('monthly');
    charts.monthly = new Chart($id('monthlyExpenseChart'), {
        type: 'line',
        data: {
            labels,
            datasets: [
                { label: 'Spending', data: spendSeries, borderColor: ink.accent, backgroundColor: fadeFill(ink.accent), fill: 'origin', cubicInterpolationMode: 'monotone', borderWidth: 2.5, pointRadius: single ? 5 : 0, pointBackgroundColor: ink.accent, pointHoverBackgroundColor: ink.accent, order: 1 },
                { label: 'Payments', data: monthKeys.map(m => -(payByMonth.get(m) || 0)), borderColor: ink.muted, backgroundColor: ink.muted, borderDash: [6, 4], borderWidth: 1.5, cubicInterpolationMode: 'monotone', pointRadius: single ? 4 : 0, pointHoverBackgroundColor: ink.muted, order: 2 },
                { label: 'Monthly average', data: monthKeys.map(() => Math.round(avg * 100) / 100), borderColor: ink.baseline, backgroundColor: ink.baseline, borderDash: [1, 4], borderWidth: 1.5, pointRadius: 0, pointHoverRadius: 0, order: 3 },
            ],
        },
        options: baseOptions({
            layout: { padding: { top: 8 } },
            plugins: {
                legend: { display: false }, // drawn in the card header instead
                tooltip: {
                    filter: item => item.datasetIndex !== 2,
                    callbacks: { label: ctx => ` ${ctx.dataset.label}: ${money(ctx.parsed.y)}` },
                },
            },
            scales: { x: categoryAxis({ ticks: { maxRotation: 0, autoSkipPadding: 24 } }), y: valueAxis() },
            onHover: (event, elements, chart) => {
                const hit = chart.getElementsAtEventForMode(event, 'index', { intersect: false }, false);
                renderHero(hit.length ? hit[0].index : hero.defaultIndex);
            },
        }),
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
                borderColor: chartInk().surface,
                borderWidth: { top: 2 },
                borderRadius: 0,
                borderSkipped: false,
                maxBarThickness: 40,
            })),
        },
        options: baseOptions({
            scales: { x: categoryAxis({ stacked: true }), y: valueAxis({ stacked: true }) },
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
                    borderColor: chartInk().surface,
                    borderWidth: 2,
                    borderRadius: 3,
                    hoverOffset: 6,
                }],
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '72%',
                plugins: {
                    legend: { position: MOBILE_QUERY.matches ? 'bottom' : 'right' },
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
    doughnut('bankPie', 'bankPieChart', sumBy(spending, r => r.Card), cardColor);
}

function summaryCategory(rows) {
    const category = $id('categoryDropDownForChart').value;
    const color = CATEGORY_COLORS[category] || CATEGORY_COLORS.other;
    const nMonths = monthsSpanned(rows);
    const expenses = rows.filter(r => r.Category === category && isSpending(r));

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
                borderSkipped: 'start',
                maxBarThickness: 18,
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
            scales: { x: { grid: { color: chartInk().grid }, ticks: { maxTicksLimit: 5, callback: moneyTick } }, y: { grid: { display: false } } },
        },
    });

    // Word cloud of top merchants in this category
    const container = $id('wordCloudContainer');
    const merchants = [...sumBy(expenses.filter(r => r.Merchant), r => r.Merchant).entries()]
        .filter(([, v]) => v > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 40);
    if (!merchants.length) {
        container.innerHTML = '<div class="empty-state">No merchants in this category for the selected range.</div>';
        return;
    }
    // Simple tag cloud: size by square root of spend, top 5 in the category color.
    const max = Math.sqrt(merchants[0][1]);
    const min = Math.sqrt(merchants[merchants.length - 1][1]);
    const sizeOf = v => (max === min ? 22 : 12 + ((Math.sqrt(v) - min) / (max - min)) * 22);
    const rank = new Map(merchants.map(([name], i) => [name, i]));
    container.innerHTML = [...merchants]
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([name, v]) => `<span class="cloud-word" style="font-size:${sizeOf(v).toFixed(1)}px;color:${rank.get(name) < 5 ? color : 'var(--cloud-muted)'}"
            title="${escapeHtml(name)}: ${escapeHtml(money(v))}">${escapeHtml(name)}</span>`)
        .join(' ');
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
                { label: 'Purchases', data: series.normal, backgroundColor: hexToRgba(chartInk().accent, 0.5), borderColor: chartInk().surface, borderWidth: 1, pointRadius: 4, pointHoverRadius: 6 },
                { label: 'Flagged', data: series.flagged, backgroundColor: chartInk().bad, borderColor: chartInk().surface, borderWidth: 2, pointRadius: 7, pointHoverRadius: 9, pointStyle: 'triangle' },
                { label: 'Reimbursable / reimbursed', data: series.reimb, backgroundColor: SERIES_COLORS[0], borderColor: chartInk().surface, borderWidth: 2, pointRadius: 6, pointHoverRadius: 8, pointStyle: 'rectRounded' },
            ],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom', align: 'start' },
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
                x: { type: 'linear', grid: { display: false }, ticks: { maxTicksLimit: 8, maxRotation: 0, callback: v => new Date(v).toLocaleString('en-US', { month: 'short', year: '2-digit' }) } },
                y: valueAxis(),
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
            datasets: [{ label: 'Total', data: merchants.map(([, v]) => v), backgroundColor: chartInk().accent, borderSkipped: 'start', maxBarThickness: 16 }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: 'y',
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` ${money(ctx.parsed.x)}` } } },
            scales: { x: { grid: { color: chartInk().grid }, ticks: { maxTicksLimit: 5, callback: moneyTick } }, y: { grid: { display: false } } },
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
            datasets: [{ label: 'Avg per day', data: totals.map((t, i) => (dayCounts[i] ? t / dayCounts[i] : 0)), backgroundColor: chartInk().accent, borderSkipped: 'start', maxBarThickness: 32 }],
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => ` ${money(ctx.parsed.y)} avg per ${WEEKDAYS[ctx.dataIndex]}` } } },
            scales: { x: categoryAxis(), y: valueAxis() },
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
                { label: latest ? formatMonth(latest) : 'Latest', data: cumulative(latest), borderColor: chartInk().accent, backgroundColor: fadeFill(chartInk().accent, 0.2), pointBackgroundColor: chartInk().accent, fill: 'origin', borderWidth: 2.5, tension: 0.2 },
                { label: previous ? formatMonth(previous) : 'Previous', data: cumulative(previous), borderColor: chartInk().muted, backgroundColor: chartInk().muted, borderDash: [6, 4], borderWidth: 1.5, tension: 0.2 },
            ],
        },
        options: baseOptions({
            scales: {
                x: categoryAxis({ title: { display: true, text: 'Day of month' }, ticks: { maxTicksLimit: 8, maxRotation: 0 } }),
                y: valueAxis(),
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
                { label: latest ? formatMonth(latest) : 'Latest', data: cats.map(c => latestByCat.get(c) || 0), backgroundColor: chartInk().accent, borderSkipped: 'start', maxBarThickness: 14 },
                { label: 'Avg of earlier months', data: cats.map(c => (priorMonths ? (priorByCat.get(c) || 0) / priorMonths : 0)), backgroundColor: chartInk().neutral, borderSkipped: 'start', maxBarThickness: 14 },
            ],
        },
        options: baseOptions({
            indexAxis: 'y',
            interaction: { mode: 'index', axis: 'y', intersect: false },
            plugins: {
                legend: { position: 'bottom', align: 'start' },
                tooltip: { callbacks: { label: ctx => ` ${ctx.dataset.label}: ${money(ctx.parsed.x)}` } },
            },
            scales: { x: { grid: { color: chartInk().grid }, ticks: { maxTicksLimit: 5, callback: moneyTick } }, y: { grid: { display: false } } },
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
        pending: `${name} is awaiting reimbursement and no longer counts as spending.`,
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
    setDirty(true);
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
    renderTotals(rows.map(r => r.row));
    $id('editSummary').textContent = rows.length
        ? `${rows.length.toLocaleString()} transactions · ${money(total)} spending`
        : '';

    const columns = TABLE_COLUMNS.filter(c => c.key !== 'filename').map(c => ({ ...c, render: wrapped => c.render(wrapped.row) }));
    $id('transactionOutput').innerHTML = tableHtml(rows, columns, '<th class="actions"></th>',
        ({ row, index }) => `<td class="actions">${row.Manual ? '<span class="badge" title="Edited manually">edited</span>' : ''}<button class="btn btn-ghost btn-sm edit-btn" data-index="${index}">Edit</button></td>`);
}

/* ---------------------------------------------------------------------
 * Totals per card and per card holder for the current filters.
 * Purchases = everything that isn't a payment/credit or excluded (so it
 * matches the card statement, reimbursable purchases included).
 * ------------------------------------------------------------------- */
function groupTotals(rows, key) {
    const groups = new Map();
    rows.forEach(r => {
        const name = r[key] || '';
        const g = groups.get(name) || { name, purchases: 0, nPurchases: 0, payments: 0, nPayments: 0, reimb: 0 };
        if (r.Category === PAYMENTS) {
            g.payments -= r.Amount;
            g.nPayments++;
        } else if (r.Category !== EXCLUDE) {
            g.purchases += r.Amount;
            g.nPurchases++;
            if (r.Reimbursement) g.reimb += r.Amount;
        }
        groups.set(name, g);
    });
    return [...groups.values()].sort((a, b) => b.purchases - a.purchases || a.name.localeCompare(b.name));
}

function totalsTileHtml(g, filterId, color) {
    const active = g.name && $id(filterId).value === g.name;
    const plural = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
    return `
        <button type="button" class="total-tile${active ? ' active' : ''}" data-filter="${filterId}" data-name="${escapeHtml(g.name)}"
            title="${active ? 'Show all again' : `Show only ${escapeHtml(g.name || 'blank')}`}" ${g.name ? '' : 'disabled'}>
            <div class="tile-name"><span class="dot" style="--pill:${color}"></span><span>${escapeHtml(g.name || '(blank)')}</span></div>
            <dl class="tile-rows">
                <dt title="${plural(g.nPurchases, 'purchase')}">Purchases (${g.nPurchases.toLocaleString()})</dt><dd class="big">${escapeHtml(money(g.purchases))}</dd>
                <dt title="${plural(g.nPayments, 'payment')}">Payments (${g.nPayments.toLocaleString()})</dt><dd>${escapeHtml(money(g.payments))}</dd>
                ${g.reimb ? `<span class="tile-note">incl. ${escapeHtml(money(g.reimb))} reimbursable</span>` : ''}
            </dl>
        </button>`;
}

function renderTotals(rows) {
    const empty = '<p class="muted">No transactions for these filters.</p>';
    const cardsHtml = groupTotals(rows, 'Card').map(g => totalsTileHtml(g, 'updateBankDropDown', cardColor(g.name))).join('');
    const holdersHtml = groupTotals(rows, 'Card Holder').map(g => totalsTileHtml(g, 'updateUserDropDown', holderColor(g.name))).join('');
    $id('cardTotals').innerHTML = cardsHtml || empty;
    $id('holderTotals').innerHTML = holdersHtml || empty;
}

function onTotalsClick(e) {
    const tile = e.target.closest('.total-tile');
    if (!tile || !tile.dataset.name) return;
    const select = $id(tile.dataset.filter);
    select.value = select.value === tile.dataset.name ? 'all' : tile.dataset.name;
    retrieveTransactions();
}

/* ---------------------------------------------------------------------
 * Dashboard: monthly coverage heatmap (card or holder × month).
 * Each cell is the purchases total that month. A month with no
 * transactions at all, after the card was first used, is "missing" —
 * usually a statement that hasn't been imported. A month far below the
 * card's usual total is marked as possibly incomplete.
 * ------------------------------------------------------------------- */
let coverageKey = 'Card';

function monthRange(first, last) {
    const out = [];
    if (!first || !last || first > last) return out;
    const d = parseDate(first);
    while (toISODate(d) <= last) {
        out.push(toISODate(d));
        d.setMonth(d.getMonth() + 1);
    }
    return out;
}

function shortMonth(iso) {
    const d = parseDate(iso);
    return d.toLocaleString('en-US', { month: 'short' }) + (d.getMonth() === 0 ? ` '${String(d.getFullYear()).slice(2)}` : '');
}

function renderCoverage() {
    const key = coverageKey;
    const grid = $id('coverageGrid');
    const note = $id('coverageSummary');
    document.querySelectorAll('[data-coverage]').forEach(b => b.classList.toggle('active', b.dataset.coverage === key));
    const f = getSummaryFilters();
    // Ignore the category filter here: it would make every other month look "missing".
    const rows = jsonAllData.filter(r => (f.bank === 'all' || r.Card === f.bank) && (f.holder === 'all' || r['Card Holder'] === f.holder));
    if (!rows.length) {
        grid.innerHTML = '';
        note.className = 'coverage-summary';
        note.textContent = 'Import statements to see which months each card covers.';
        return;
    }
    const allMonths = rows.map(r => r.Month).sort();
    const dataFirst = allMonths[0];
    const dataLast = allMonths[allMonths.length - 1];
    const start = [f.startDate ? monthStart(f.startDate) : dataFirst, dataFirst].sort()[1];
    const end = [f.endDate ? monthStart(f.endDate) : dataLast, dataLast].sort()[0];
    const months = monthRange(start, end);
    const thisMonth = monthStart(toISODate(new Date()));

    // Entities in the configured order, then any others found in the data.
    const configured = key === 'Card' ? cardNames() : holderNames();
    const present = [...new Set(rows.map(r => r[key] || ''))];
    const names = [...configured.filter(n => present.includes(n)), ...present.filter(n => !configured.includes(n)).sort()];
    const colorOf = key === 'Card' ? cardColor : holderColor;

    const stats = new Map(); // name -> { first, byMonth: Map(month -> {count, purchases, n}) }
    rows.forEach(r => {
        const name = r[key] || '';
        const st = stats.get(name) || { first: r.Month, byMonth: new Map() };
        if (r.Month < st.first) st.first = r.Month;
        const m = st.byMonth.get(r.Month) || { count: 0, purchases: 0, n: 0 };
        m.count++;
        if (r.Category !== PAYMENTS && r.Category !== EXCLUDE) {
            m.purchases += r.Amount;
            m.n++;
        }
        st.byMonth.set(r.Month, m);
        stats.set(name, st);
    });

    let max = 0;
    names.forEach(n => months.forEach(m => { max = Math.max(max, stats.get(n).byMonth.get(m)?.purchases || 0); }));

    const gaps = [];
    let lowCount = 0;
    const cells = names.map(name => {
        const st = stats.get(name);
        const full = [...st.byMonth.entries()].filter(([m]) => m !== thisMonth).map(([, v]) => v.purchases).sort((a, b) => a - b);
        const usual = full.length >= 4 ? median(full) : 0;
        const label = escapeHtml(name || '(blank)');
        const row = months.map(month => {
            const m = st.byMonth.get(month);
            const title = `${name || '(blank)'} · ${formatMonth(month)}`;
            if (month < st.first) {
                return `<button type="button" class="cov-cell none" role="cell" disabled title="${escapeHtml(title)}: not used yet">·</button>`;
            }
            if (!m) {
                if (month === thisMonth) {
                    return `<button type="button" class="cov-cell none" role="cell" disabled title="${escapeHtml(title)}: this month isn't over yet">…</button>`;
                }
                gaps.push({ name, month });
                return `<button type="button" class="cov-cell missing" role="cell" data-cov-month="${month}" data-cov-name="${label}" data-cov-missing="1"
                    title="${escapeHtml(title)}: no transactions. Is this statement imported?">missing</button>`;
            }
            const ratio = max ? Math.sqrt(Math.max(0, m.purchases) / max) : 0;
            const level = Math.round(15 + ratio * 85);
            const low = usual > 0 && month !== thisMonth && m.purchases < usual * 0.25;
            if (low) lowCount++;
            const detail = `${money(m.purchases)} in ${m.n} purchase${m.n === 1 ? '' : 's'}${low ? ` · much lower than usual (${money(usual)})` : ''}`;
            return `<button type="button" class="cov-cell${level >= 60 ? ' strong' : ''}${low ? ' low' : ''}" role="cell" style="--level:${level}%"
                data-cov-month="${month}" data-cov-name="${label}" title="${escapeHtml(title)}: ${escapeHtml(detail)}">${escapeHtml(Math.abs(m.purchases) < 1000 ? currencyFmt0.format(m.purchases) : moneyTick(m.purchases))}</button>`;
        }).join('');
        return `<div class="cov-label" role="rowheader"><span class="dot" style="--pill:${colorOf(name)}"></span>${label}</div>${row}`;
    }).join('');

    grid.style.setProperty('--cols', months.length);
    grid.innerHTML = `<div class="cov-head"></div>${months.map(m => `<div class="cov-head" role="columnheader">${escapeHtml(shortMonth(m))}</div>`).join('')}${cells}`;
    const scroller = grid.parentElement; // show the latest months first on narrow screens
    requestAnimationFrame(() => { scroller.scrollLeft = scroller.scrollWidth; });

    const what = key === 'Card' ? 'card' : 'card holder';
    if (gaps.length) {
        const byName = new Map();
        gaps.forEach(g => byName.set(g.name, [...(byName.get(g.name) || []), formatMonth(g.month)]));
        note.className = 'coverage-summary gaps';
        note.innerHTML = `⚠ ${gaps.length} missing month${gaps.length === 1 ? '' : 's'}: <span class="gap-list">${[...byName.entries()]
            .map(([n, ms]) => `<strong>${escapeHtml(n || '(blank)')}</strong> ${escapeHtml(ms.join(', '))}`).join(' · ')}</span>`;
    } else {
        note.className = 'coverage-summary ok';
        note.textContent = `✓ No gaps: every ${what} has transactions in every month since it was first used.`;
    }
    if (lowCount) note.insertAdjacentHTML('beforeend', ` <span class="gap-list">· ${lowCount} unusually low month${lowCount === 1 ? '' : 's'} (outlined).</span>`);
}

function onCoverageClick(e) {
    const cell = e.target.closest('.cov-cell[data-cov-month]');
    if (!cell) return;
    const month = cell.dataset.covMonth;
    const name = cell.dataset.covName;
    if (cell.dataset.covMissing) {
        toast(`No transactions for ${name} in ${formatMonth(month)}. Import that statement here.`, 'info');
        activateTab('data-tab');
        return;
    }
    $id('updateMonth').value = month.slice(0, 7);
    $id('updateBankDropDown').value = coverageKey === 'Card' ? name : 'all';
    $id('updateUserDropDown').value = coverageKey === 'Card Holder' ? name : 'all';
    $id('updateCategoryDropDown').value = 'all';
    $id('updateStatus').value = 'all';
    $id('updateSearch').value = '';
    retrieveTransactions();
    activateTab('edit-tab');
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
function fillSelect(id, values, { all = false, labels = null } = {}) {
    const select = $id(id);
    const previous = select.value;
    select.innerHTML = (all ? '<option value="all">All</option>' : '')
        + values.map((v, i) => `<option value="${escapeHtml(v)}">${escapeHtml(labels ? labels[i] : v)}</option>`).join('');
    if ([...select.options].some(o => o.value === previous)) select.value = previous;
}

/** Fill every card / holder / format dropdown from the current configuration. */
function refreshLists() {
    const cardList = cardNames();
    const holderList = holderNames();
    fillSelect('summaryCard', cardList, { all: true });
    fillSelect('updateBankDropDown', cardList, { all: true });
    fillSelect('importCard', cards.map(c => c.name));
    fillSelect('summaryCardHolder', holderList, { all: true });
    fillSelect('updateUserDropDown', holderList, { all: true });
    fillSelect('importHolder', holders);
    fillSelect('editHolder', holderList);
    fillSelect('importFormat', [...formats.map(f => f.id), TEMPLATE_FORMAT_ID],
        { labels: [...formats.map(f => f.name), 'Dakhil export / backup CSV'] });
    $id('setLargePurchase').value = settings.largePurchase;
    $id('setLargePayment').value = settings.largePayment;
    $id('setSensitivity').value = String(settings.sensitivity);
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
    localStorage.setItem(TAB_KEY, tabId); // UI preference only, no financial data
    if (tabId === 'home-tab') Object.values(charts).forEach(c => c && c.resize());
}

function registerServiceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    navigator.serviceWorker.register('sw.js').catch(err => console.warn('Offline mode unavailable:', err));
}

/* ---------------------------------------------------------------------
 * Refresh: get the newest version of the app and reload the saved data.
 * Useful when the app is installed on a phone's home screen, where there
 * is no browser reload button.
 * ------------------------------------------------------------------- */
let unsavedResolve = null;

/** Ask what to do with unsaved changes: 'save' | 'discard' | 'cancel'. */
function askUnsavedChanges() {
    $id('unsavedModal').hidden = false;
    document.querySelector('#unsavedModal [data-unsaved="save"]').focus();
    return new Promise(resolve => { unsavedResolve = resolve; });
}

function answerUnsaved(choice) {
    $id('unsavedModal').hidden = true;
    if (unsavedResolve) unsavedResolve(choice);
    unsavedResolve = null;
}

async function refreshApp() {
    if (isDirty) {
        const choice = await askUnsavedChanges();
        if (choice === 'cancel') return;
        if (choice === 'save') {
            await saveDatabase({ interactive: true, quiet: true });
            if (isDirty) return; // save failed; the error toast explains why
        } else {
            clearTimeout(saveTimer);
            isDirty = false; // don't trigger the "leave page?" warning
        }
    }
    $id('refreshButton').classList.add('spinning');
    try {
        // Fetch a new service worker (new app version) if there is one.
        const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null;
        if (reg) await Promise.race([reg.update(), new Promise(r => setTimeout(r, 4000))]);
    } catch (err) {
        console.warn('Update check failed (offline?):', err);
    }
    location.reload();
}

async function init() {
    Chart.register(crosshairPlugin);
    applyTheme(themePreference(), { redraw: false });
    $id('themeToggle').addEventListener('click', () => setThemePreference(isDarkTheme() ? 'light' : 'dark'));
    $id('themeSelect').addEventListener('change', e => setThemePreference(e.target.value));
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        if (themePreference() === 'system') applyTheme('system');
    });

    // Static dropdowns
    fillSelect('summaryCategory', CATEGORY_LIST, { all: true });
    fillSelect('updateCategoryDropDown', CATEGORY_LIST, { all: true });
    fillSelect('categoryDropDownForChart', SPENDING_CATEGORIES);
    fillSelect('editCategory', CATEGORY_LIST);

    // Defaults
    const today = new Date();
    $id('updateMonth').value = toISODate(today).slice(0, 7);
    setDateRange('6m');

    // Navigation
    document.querySelectorAll('.tab-link').forEach(link =>
        link.addEventListener('click', () => activateTab(link.dataset.tab)));
    document.querySelectorAll('[data-goto-tab]').forEach(link =>
        link.addEventListener('click', () => activateTab(link.dataset.gotoTab)));

    // Dashboard
    $id('rangePreset').addEventListener('change', e => { setDateRange(e.target.value); summary(); });
    document.querySelectorAll('.range-pill').forEach(pill => pill.addEventListener('click', () => {
        $id('rangePreset').value = pill.dataset.range;
        setDateRange(pill.dataset.range);
        summary();
    }));
    $id('monthlyExpenseChart').addEventListener('mouseleave', () => renderHero());
    ['startDate', 'endDate'].forEach(id => $id(id).addEventListener('change', () => { $id('rangePreset').value = 'custom'; }));
    $id('filterButton').addEventListener('click', summary);
    ['summaryCategory', 'summaryCard', 'summaryCardHolder'].forEach(id => $id(id).addEventListener('change', summary));
    $id('categoryDropDownForChart').addEventListener('change', () => summaryCategory(jsonData));
    $id('flaggedTile').addEventListener('click', () => activateTab('review-tab'));
    $id('reimbTile').addEventListener('click', () => activateTab('review-tab'));

    // Import
    $id('fileInput').addEventListener('change', preLoad);
    $id('importCard').addEventListener('change', onImportCardChange);
    $id('importFormat').addEventListener('change', syncImportFields);
    $id('convertButton').addEventListener('click', load);
    $id('downloadButton').addEventListener('click', () => saveJsonAsCSV(jsonAllData));
    $id('recategorizeButton').addEventListener('click', recategorizeAll);
    $id('deleteButton').addEventListener('click', deleteData);

    // Saving & storage
    $id('saveButton').addEventListener('click', () => saveDatabase({ interactive: true }));
    $id('storageReconnect').addEventListener('click', reconnectStorage);
    $id('storageUseBrowser').addEventListener('click', () => switchToBrowserStorage());

    // Transactions
    $id('retrieveButton').addEventListener('click', retrieveTransactions);
    ['updateBankDropDown', 'updateUserDropDown', 'updateMonth', 'updateCategoryDropDown', 'updateSortByDropDown', 'updateStatus']
        .forEach(id => $id(id).addEventListener('change', retrieveTransactions));
    $id('updateSearch').addEventListener('input', retrieveTransactions);
    ['transactionOutput', 'reviewList', 'reimbList'].forEach(id => $id(id).addEventListener('click', e => {
        const edit = e.target.closest('.edit-btn');
        if (edit) openEditPopup(parseInt(edit.dataset.index, 10));
        const reimb = e.target.closest('[data-reimb]');
        if (reimb) onReviewAction(parseInt(reimb.dataset.reimb, 10), reimb.dataset.to);
    }));

    // Review
    $id('reviewList').addEventListener('change', e => {
        const sel = e.target.closest('.action-select');
        if (sel) onReviewAction(parseInt(sel.dataset.actionIndex, 10), sel.value);
    });
    $id('reviewAllButton').addEventListener('click', markAllReviewed);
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

    // Edit dialog
    $id('editForm').addEventListener('submit', submitEdit);
    document.querySelectorAll('[data-close-modal]').forEach(el => el.addEventListener('click', closeEditPopup));
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (!$id('editModal').hidden) closeEditPopup();
        if (!$id('formatModal').hidden) closeFormatEditor();
        if (!$id('unsavedModal').hidden) answerUnsaved('cancel');
    });

    // Totals tiles and coverage heatmap
    $id('cardTotals').addEventListener('click', onTotalsClick);
    $id('holderTotals').addEventListener('click', onTotalsClick);
    $id('coverageGrid').addEventListener('click', onCoverageClick);
    document.querySelectorAll('[data-coverage]').forEach(btn => btn.addEventListener('click', () => {
        coverageKey = btn.dataset.coverage;
        renderCoverage();
    }));

    // Refresh
    $id('refreshButton').addEventListener('click', refreshApp);
    document.querySelectorAll('[data-unsaved]').forEach(el =>
        el.addEventListener('click', () => answerUnsaved(el.dataset.unsaved)));
    $id('headerVersion').textContent = `v${APP_VERSION}`;

    initSettings(); // js/settings.js

    // Data
    await loadDatabase();
    refreshLists();
    onImportCardChange();
    setDirty(false);
    activateTab(localStorage.getItem(TAB_KEY) || 'home-tab');
    renderEverything();
    renderStorageBanner();
    registerServiceWorker();
}

document.addEventListener('DOMContentLoaded', init);
