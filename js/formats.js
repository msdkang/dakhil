'use strict';

/* =====================================================================
 * Statement formats
 *
 * A format describes how to read one bank's CSV/Excel export:
 *   signature    columns that identify the file (all must be present)
 *   hasHeader    false for files without a header row (columns are then
 *                called "Column 1", "Column 2", ...)
 *   map          which file column feeds each field the app needs:
 *                date, description, amount | debit + credit,
 *                category, merchant, holder (all but date/description/amount optional)
 *   purchasesPositive  sign convention of a single amount column
 *   dateOrder    'auto' | 'MDY' | 'DMY'
 *
 * Built-in formats are based on publicly described export layouts and can
 * be edited (or reset) on the Settings page. Users can add their own.
 * ===================================================================== */

const TEMPLATE_FORMAT_ID = '__template'; // the app's own CSV export / backup
const TEMPLATE_COLUMNS = ['id', 'Post Date', 'Month', 'Description', 'Category', 'Merchant', 'Card', 'Card Holder', 'Amount', 'filename'];

const BUILTIN_FORMATS = [
    {
        id: 'chase-card', name: 'Chase — credit card',
        signature: ['Transaction Date', 'Post Date', 'Description', 'Category', 'Type', 'Amount'],
        map: { date: 'Post Date', description: 'Description', amount: 'Amount', category: 'Category' },
        purchasesPositive: false,
    },
    {
        id: 'chase-bank', name: 'Chase — checking / savings',
        signature: ['Posting Date', 'Description', 'Amount', 'Balance'],
        map: { date: 'Posting Date', description: 'Description', amount: 'Amount' },
        purchasesPositive: false,
    },
    {
        id: 'boa-card', name: 'Bank of America — credit card',
        signature: ['Posted Date', 'Reference Number', 'Payee', 'Address', 'Amount'],
        map: { date: 'Posted Date', description: 'Payee', amount: 'Amount' },
        purchasesPositive: false,
    },
    {
        id: 'boa-bank', name: 'Bank of America — checking',
        signature: ['Date', 'Description', 'Amount', 'Running Bal.'],
        map: { date: 'Date', description: 'Description', amount: 'Amount' },
        purchasesPositive: false,
    },
    {
        id: 'amex', name: 'American Express',
        signature: ['Date', 'Description', 'Amount'],
        map: { date: 'Date', description: 'Description', amount: 'Amount', category: 'Category', holder: 'Card Member' },
        purchasesPositive: true,
    },
    {
        id: 'discover', name: 'Discover',
        signature: ['Trans. Date', 'Post Date', 'Description', 'Amount', 'Category'],
        map: { date: 'Post Date', description: 'Description', amount: 'Amount', category: 'Category' },
        purchasesPositive: true,
    },
    {
        id: 'apple-card', name: 'Apple Card',
        signature: ['Transaction Date', 'Clearing Date', 'Description', 'Merchant', 'Category', 'Type', 'Amount (USD)'],
        map: { date: 'Transaction Date', description: 'Description', amount: 'Amount (USD)', category: 'Category', merchant: 'Merchant', holder: 'Purchased By' },
        purchasesPositive: true,
    },
    {
        id: 'capital-one', name: 'Capital One — credit card',
        signature: ['Transaction Date', 'Posted Date', 'Card No.', 'Description', 'Category', 'Debit', 'Credit'],
        map: { date: 'Posted Date', description: 'Description', debit: 'Debit', credit: 'Credit', category: 'Category' },
    },
    {
        id: 'citi', name: 'Citi — credit card',
        signature: ['Status', 'Date', 'Description', 'Debit', 'Credit'],
        map: { date: 'Date', description: 'Description', debit: 'Debit', credit: 'Credit', holder: 'Member Name' },
    },
    {
        id: 'us-bank', name: 'U.S. Bank',
        signature: ['Date', 'Transaction', 'Name', 'Memo', 'Amount'],
        map: { date: 'Date', description: 'Name', amount: 'Amount' },
        purchasesPositive: false,
    },
    {
        id: 'wells-fargo', name: 'Wells Fargo (no header row)',
        hasHeader: false,
        signature: [],
        map: { date: 'Column 1', amount: 'Column 2', description: 'Column 5' },
        purchasesPositive: false,
    },
].map(f => ({ hasHeader: true, dateOrder: 'auto', purchasesPositive: true, ...f, builtin: true }));

const FIELD_LABELS = {
    date: 'Date',
    description: 'Description',
    amount: 'Amount',
    debit: 'Debit (money out)',
    credit: 'Credit (money in)',
    category: 'Bank category',
    merchant: 'Merchant',
    holder: 'Card holder',
};

function cloneFormat(f) {
    return JSON.parse(JSON.stringify(f));
}

/** Saved formats + any built-ins missing from the saved list (e.g. added in a newer version). */
function mergeFormats(saved) {
    const list = Array.isArray(saved) ? saved.filter(f => f && f.id && f.map).map(cloneFormat) : [];
    BUILTIN_FORMATS.forEach(b => {
        if (!list.some(f => f.id === b.id)) list.push(cloneFormat(b));
    });
    return list;
}

function isSplitAmount(format) {
    return !format.map.amount && (format.map.debit || format.map.credit);
}

/** Columns a file must contain for this format to be read. */
function requiredColumns(format) {
    const m = format.map;
    return [m.date, m.description, ...(isSplitAmount(format) ? [m.debit, m.credit] : [m.amount])].filter(Boolean);
}

function formatSignature(format) {
    return format.signature && format.signature.length ? format.signature : requiredColumns(format);
}

function headerCells(row) {
    return row.map(c => String(c ?? '').trim());
}

/** Generic column names for header-less files. */
function positionalHeader(rows) {
    const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
    return Array.from({ length: width }, (_, i) => `Column ${i + 1}`);
}

/** Index of the header row (banks sometimes put summary lines above it), or -1. */
function findHeaderRow(rows, columns, maxScan = 30) {
    for (let i = 0; i < Math.min(rows.length, maxScan); i++) {
        const header = headerCells(rows[i]);
        if (columns.every(c => header.includes(c))) return i;
    }
    return -1;
}

/**
 * Detect the format of a parsed file.
 * Returns { formatId, headerIndex } or null. The app's own export wins,
 * then the format with the most specific (longest) signature.
 */
function detectFormat(rows, formats) {
    const templateRow = findHeaderRow(rows, TEMPLATE_COLUMNS, 5);
    if (templateRow !== -1) return { formatId: TEMPLATE_FORMAT_ID, headerIndex: templateRow };
    let best = null;
    formats.forEach(f => {
        if (f.hasHeader === false) return;
        const sig = formatSignature(f);
        if (!sig.length) return;
        const idx = findHeaderRow(rows, sig);
        if (idx === -1) return;
        if (!best || sig.length > best.score || (sig.length === best.score && idx < best.headerIndex)) {
            best = { formatId: f.id, headerIndex: idx, score: sig.length };
        }
    });
    return best && { formatId: best.formatId, headerIndex: best.headerIndex };
}

/** Pick a known holder name out of text such as "MASOOD KANG" or "Hamide". */
function matchHolder(value, holders) {
    const text = normalizeText(value);
    if (!text) return null;
    return holders.find(h => new RegExp(`(^|\\s)${escapeRegex(normalizeText(h))}(\\s|$)`).test(text)) || null;
}

/**
 * Turn raw spreadsheet rows into transactions using a format.
 * Returns { rows, skipped } or throws a user-readable Error.
 */
function convertWithFormat(rows, format, { card, holder, holders, fileName }) {
    let header, body;
    if (format.hasHeader === false) {
        header = positionalHeader(rows);
        body = rows;
    } else {
        const idx = findHeaderRow(rows, requiredColumns(format));
        if (idx === -1) {
            throw new Error(`Couldn't find the columns ${requiredColumns(format).map(c => `"${c}"`).join(', ')} expected by "${format.name}". Check the format in Settings.`);
        }
        header = headerCells(rows[idx]);
        body = rows.slice(idx + 1);
    }
    const col = name => (name ? header.indexOf(name) : -1);
    const m = format.map;
    const idx = {
        date: col(m.date), description: col(m.description), amount: col(m.amount),
        debit: col(m.debit), credit: col(m.credit), category: col(m.category),
        merchant: col(m.merchant), holder: col(m.holder),
    };
    if (idx.date === -1 || idx.description === -1) throw new Error(`"${format.name}" needs a date and a description column.`);
    const split = isSplitAmount(format);
    if (!split && idx.amount === -1) throw new Error(`"${format.name}" needs an amount column (or debit and credit columns).`);

    const out = [];
    let skipped = 0;
    body.forEach((cells, i) => {
        const cell = k => (idx[k] === -1 ? '' : cells[idx[k]]);
        const date = parseDate(cell('date'), format.dateOrder);
        let amount;
        if (split) {
            const debit = parseAmount(cell('debit'));
            const credit = parseAmount(cell('credit'));
            amount = (Number.isFinite(debit) || Number.isFinite(credit))
                ? Math.abs(Number.isFinite(debit) ? debit : 0) - Math.abs(Number.isFinite(credit) ? credit : 0)
                : NaN;
        } else {
            amount = parseAmount(cell('amount')) * (format.purchasesPositive ? 1 : -1);
        }
        if (!date || !Number.isFinite(amount)) { skipped++; return; }
        const iso = toISODate(date);
        const description = String(cell('description') ?? '').trim();
        const row = {
            id: i + 1,
            'Post Date': iso,
            'Month': monthStart(iso),
            'Description': description,
            'Category': '',
            'Merchant': findMerchant(description, cell('merchant')),
            'Card': card,
            'Card Holder': matchHolder(cell('holder'), holders) || holder,
            'Amount': Math.round(amount * 100) / 100,
            'filename': fileName,
            'Sub Category': '',
            'Bank Category': String(cell('category') ?? '').trim(),
        };
        applyCategorization(row);
        out.push(row);
    });
    return { rows: out, skipped };
}

/** Guess a mapping from a header row (used when creating a format from a sample file). */
function guessMapping(header) {
    const find = (...patterns) => {
        for (const p of patterns) {
            const hit = header.find(h => p.test(h));
            if (hit) return hit;
        }
        return '';
    };
    const amount = find(/^amount\b/i, /amount/i);
    return {
        date: find(/^post(ed|ing)? date$/i, /^date$/i, /trans(action|\.)? date/i, /date/i),
        description: find(/^description$/i, /payee/i, /^name$/i, /description|details|narrative|^text$|transaction text|reference/i, /memo/i),
        amount,
        debit: amount ? '' : find(/debit|withdrawal|money out/i),
        credit: amount ? '' : find(/credit|deposit|money in/i),
        category: find(/category/i),
        merchant: find(/^merchant$/i),
        holder: find(/card ?member|purchased by|member name|card ?holder/i),
    };
}
