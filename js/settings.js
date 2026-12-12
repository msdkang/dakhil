'use strict';

/* =====================================================================
 * Settings page: storage location, backups, card holders, cards and
 * statement formats.
 * ===================================================================== */

function renderSettings() {
    renderStorageSettings();
    renderHolders();
    renderCards();
    renderFormats();
    $id('appVersion').textContent = APP_VERSION;
}

/* ---------------------------------------------------------------------
 * Storage
 * ------------------------------------------------------------------- */
async function renderStorageSettings() {
    const mode = LocalDB.meta.mode;
    const inFile = mode === 'file' || mode === 'copy';
    $id('storageLocation').textContent = mode === 'file'
        ? `File on this device: ${LocalDB.meta.fileName}${LocalDB.needsReconnect ? ' (needs permission — click Reconnect)' : ''}`
        : mode === 'copy'
            ? `Local database on this device (loaded from ${LocalDB.meta.fileName})`
            : 'This browser’s private storage (IndexedDB) on this device';
    $id('storageModeBrowser').classList.toggle('selected', !inFile);
    $id('storageModeFile').classList.toggle('selected', inFile);
    $id('storageUseBrowserBtn').disabled = !inFile;
    $id('storageReconnectBtn').hidden = !(mode === 'file' && LocalDB.needsReconnect);
    // Desktop Chrome/Edge write straight into the file; everything else
    // (phones, Safari, Firefox) opens a file and saves an updated copy.
    $id('fsSupportedNote').hidden = !FS_SUPPORTED;
    $id('fsCopyNote').hidden = FS_SUPPORTED;
    $id('storageOpenFile').hidden = !FS_SUPPORTED;
    $id('storageOpenCopy').hidden = FS_SUPPORTED;
    $id('storageCreateFile').hidden = !FS_SUPPORTED;
    $id('storageSaveCopy').hidden = FS_SUPPORTED;
    const copyStatus = $id('fileCopyStatus');
    copyStatus.hidden = mode !== 'copy';
    copyStatus.textContent = mode === 'copy'
        ? `Loaded from ${LocalDB.meta.fileName}. Save writes your changes to the local database on this device.`
        : '';
    $id('autosaveInput').checked = !!settings.autosave;

    const status = await LocalDB.persistStatus();
    const usage = status.usage ? `${(status.usage / 1024 / 1024).toFixed(1)} MB used` : '';
    $id('persistStatus').textContent = !status.supported
        ? 'Your browser decides when to clear storage. Keep backups.'
        : status.persisted
            ? `Protected: the browser won’t clear this data automatically. ${usage}`
            : `Not protected yet: the browser may clear it when the device is low on space. ${usage}`;
    $id('persistButton').hidden = !status.supported || status.persisted;
}

async function createDatabaseFile() {
    try {
        await LocalDB.createFile(serializeDatabase());
        setDirty(false);
        toast(`Your data now lives in ${LocalDB.meta.fileName}. The browser keeps no copy.`, 'success');
    } catch (err) {
        if (err.name !== 'AbortError') toast(err.message || String(err), 'error');
    }
    renderStorageSettings();
}

async function openDatabaseFile() {
    try {
        if (jsonAllData.length && !confirm('Open another database file? The data shown now will be replaced by the file’s contents (save a backup first if you need it).')) return;
        const data = await LocalDB.openFile();
        applyDatabase(data || serializeDatabase()); // empty file: keep current data and write it there
        if (!data) await saveDatabase({ interactive: true, quiet: true });
        renderEverything();
        setDirty(false);
        toast(`Opened ${LocalDB.meta.fileName}.`, 'success');
    } catch (err) {
        if (err.name !== 'AbortError') toast(err.message || String(err), 'error');
    }
    renderStorageSettings();
    renderStorageBanner();
}

/** Phones: open a database file picked with the file input. */
async function openDatabaseCopy(file) {
    if (!file) return;
    try {
        if (jsonAllData.length && !confirm(`Open ${file.name}? The data shown now will be replaced by the file’s contents (save a backup first if you need it).`)) return;
        clearTimeout(saveTimer);
        applyDatabase(await LocalDB.openCopy(file));
        renderEverything();
        setDirty(false);
        toast(`Opened ${file.name}.`, 'success');
    } catch (err) {
        toast(err.message || String(err), 'error');
    } finally {
        $id('storageOpenCopyInput').value = '';
    }
    renderStorageSettings();
    renderStorageBanner();
}

/** Phones: export a copy as a file (share sheet or download). */
async function exportDatabaseCopy() {
    try {
        const { method, name } = await LocalDB.exportCopy(serializeDatabase());
        toast(method === 'share'
            ? `Choose where to keep ${name} (for example Save to Files).`
            : `${name} downloaded. Keep it somewhere safe.`, 'success');
    } catch (err) {
        if (err.name !== 'AbortError') toast(err.message || String(err), 'error');
    }
}

async function switchToBrowserStorage() {
    if (LocalDB.needsReconnect && !confirm('The database file is not connected, so there is no data to move. Start with empty browser storage?')) return;
    try {
        await LocalDB.useBrowser(serializeDatabase());
        setDirty(false);
        toast('Your data is now stored in this browser.', 'success');
    } catch (err) {
        toast(err.message || String(err), 'error');
    }
    renderStorageSettings();
    renderStorageBanner();
}

function downloadBackup() {
    const stamp = toISODate(new Date());
    downloadText(JSON.stringify(serializeDatabase(), null, 1), `dakhil-wallet-backup-${stamp}.json`, 'application/json');
    toast('Backup downloaded. Keep it somewhere safe — it contains your transactions.', 'success');
}

async function restoreBackup(file) {
    if (!file) return;
    try {
        const data = JSON.parse(await file.text());
        if (!data || !Array.isArray(data.transactions)) throw new Error('That file is not a Dakhil backup.');
        if (!confirm(`Replace the current data with ${data.transactions.length} transactions from ${file.name}?`)) return;
        applyDatabase(data);
        setDirty(true);
        renderEverything();
        toast('Backup restored.', 'success');
    } catch (err) {
        toast(err.message || 'Could not read that backup.', 'error');
    } finally {
        $id('restoreInput').value = '';
    }
}

/* ---------------------------------------------------------------------
 * Card holders
 * ------------------------------------------------------------------- */
function renderHolders() {
    const usage = name => jsonAllData.filter(r => r['Card Holder'] === name).length;
    $id('holderList').innerHTML = holders.length ? holders.map((h, i) => `
        <li class="chip">
            <span>${escapeHtml(h)}</span>
            <span class="chip-count">${usage(h).toLocaleString()}</span>
            <button class="chip-remove" data-holder-remove="${i}" aria-label="Remove ${escapeHtml(h)}">✕</button>
        </li>`).join('') : '<li class="muted">No card holders yet.</li>';
}

function addHolder(e) {
    e.preventDefault();
    const name = $id('newHolder').value.trim();
    if (!name) return;
    if (holders.some(h => h.toLowerCase() === name.toLowerCase())) {
        toast(`${name} is already in the list.`, 'error');
        return;
    }
    holders.push(name);
    $id('newHolder').value = '';
    configChanged();
}

function removeHolder(index) {
    const name = holders[index];
    const used = jsonAllData.filter(r => r['Card Holder'] === name).length;
    if (used && !confirm(`${name} is on ${used} transactions. Remove from the list anyway? (Those transactions keep the name.)`)) return;
    holders.splice(index, 1);
    cards.forEach(c => { if (c.holder === name) c.holder = ''; });
    configChanged();
}

/* ---------------------------------------------------------------------
 * Cards
 * ------------------------------------------------------------------- */
function formatOptions(selected) {
    return '<option value="">— choose —</option>' + formats.map(f =>
        `<option value="${escapeHtml(f.id)}" ${f.id === selected ? 'selected' : ''}>${escapeHtml(f.name)}</option>`).join('');
}

function holderOptions(selected) {
    return '<option value="">—</option>' + holders.map(h =>
        `<option value="${escapeHtml(h)}" ${h === selected ? 'selected' : ''}>${escapeHtml(h)}</option>`).join('');
}

function renderCards() {
    const counts = new Map();
    jsonAllData.forEach(r => counts.set(r.Card, (counts.get(r.Card) || 0) + 1));
    $id('cardList').innerHTML = cards.length ? cards.map(c => `
        <li class="setting-row" data-card="${escapeHtml(c.id)}">
            <span class="swatch" style="background:${cardColor(c.name)}"></span>
            <div class="field"><label>Name</label><input type="text" class="card-name" value="${escapeHtml(c.name)}"></div>
            <div class="field"><label>Statement format</label><select class="card-format">${formatOptions(c.formatId)}</select></div>
            <div class="field"><label>Usual card holder</label><select class="card-holder">${holderOptions(c.holder)}</select></div>
            <div class="field"><label>Credit limit</label><input type="number" class="card-limit" min="0" step="100" inputmode="decimal" placeholder="e.g. 10000" value="${c.limit > 0 ? c.limit : ''}"></div>
            <span class="muted card-count">${(counts.get(c.name) || 0).toLocaleString()} transactions</span>
            <button class="icon-btn card-remove" aria-label="Remove card ${escapeHtml(c.name)}">✕</button>
        </li>`).join('') : '<li class="empty-state">No cards yet. Add one below.</li>';
    $id('newCardFormat').innerHTML = formatOptions('');
    $id('newCardHolder').innerHTML = holderOptions(holders[0] || '');
}

function addCard(e) {
    e.preventDefault();
    const name = $id('newCardName').value.trim();
    if (!name) return;
    if (cards.some(c => c.name.toLowerCase() === name.toLowerCase())) {
        toast(`A card called ${name} already exists.`, 'error');
        return;
    }
    cards.push({ id: newId('card'), name, formatId: $id('newCardFormat').value, holder: $id('newCardHolder').value, limit: 0 });
    $id('newCardName').value = '';
    configChanged();
    toast(`Added ${name}.`, 'success');
}

function onCardChange(e) {
    const li = e.target.closest('[data-card]');
    const card = li && cards.find(c => c.id === li.dataset.card);
    if (!card) return;
    if (e.target.classList.contains('card-name')) {
        const name = e.target.value.trim();
        if (!name || cards.some(c => c !== card && c.name.toLowerCase() === name.toLowerCase())) {
            toast('Card names must be unique and not empty.', 'error');
            e.target.value = card.name;
            return;
        }
        const used = jsonAllData.filter(r => r.Card === card.name);
        used.forEach(r => { r.Card = name; });
        if (used.length) toast(`Renamed ${card.name} to ${name} on ${used.length} transactions.`, 'success');
        card.name = name;
    } else if (e.target.classList.contains('card-format')) {
        card.formatId = e.target.value;
    } else if (e.target.classList.contains('card-holder')) {
        card.holder = e.target.value;
    } else if (e.target.classList.contains('card-limit')) {
        const limit = parseAmount(e.target.value);
        card.limit = Number.isFinite(limit) && limit > 0 ? Math.round(limit) : 0;
    }
    configChanged();
}

function onCardClick(e) {
    if (!e.target.closest('.card-remove')) return;
    const li = e.target.closest('[data-card]');
    const index = cards.findIndex(c => c.id === li.dataset.card);
    const card = cards[index];
    const used = jsonAllData.filter(r => r.Card === card.name).length;
    if (!confirm(used
        ? `${card.name} has ${used} transactions. Remove the card from the list? (Transactions are kept.)`
        : `Remove ${card.name}?`)) return;
    cards.splice(index, 1);
    configChanged();
}

/* ---------------------------------------------------------------------
 * Statement formats
 * ------------------------------------------------------------------- */
function describeFormat(f) {
    const m = f.map;
    const amount = isSplitAmount(f) ? `${m.debit || '?'} / ${m.credit || '?'}` : `${m.amount || '?'} (${f.purchasesPositive ? 'purchases +' : 'purchases −'})`;
    return `Date: ${m.date || '?'} · Description: ${m.description || '?'} · Amount: ${amount}`;
}

function renderFormats() {
    const used = id => cards.filter(c => c.formatId === id).map(c => c.name);
    $id('formatList').innerHTML = formats.map(f => {
        const users = used(f.id);
        const badge = f.builtin ? (f.modified ? '<span class="badge badge-pending">built-in · edited</span>' : '<span class="badge">built-in</span>') : '<span class="badge badge-done">custom</span>';
        return `<li class="format-row" data-format="${escapeHtml(f.id)}">
            <div class="tx-main">
                <div class="cell-main">${escapeHtml(f.name)} ${badge}</div>
                <div class="cell-sub">${escapeHtml(describeFormat(f))}</div>
                <div class="cell-sub">${f.hasHeader === false ? 'No header row' : `Detects files with: ${escapeHtml(formatSignature(f).join(', '))}`}${users.length ? ` · Used by ${escapeHtml(users.join(', '))}` : ''}</div>
            </div>
            <div class="review-actions">
                <button class="btn btn-ghost btn-sm" data-format-action="edit">Edit</button>
                <button class="btn btn-ghost btn-sm" data-format-action="copy">Duplicate</button>
                ${f.builtin
                    ? (f.modified ? '<button class="btn btn-ghost btn-sm" data-format-action="reset">Reset</button>' : '')
                    : '<button class="btn btn-ghost btn-sm danger" data-format-action="delete">Delete</button>'}
            </div>
        </li>`;
    }).join('');
}

function onFormatAction(e) {
    const btn = e.target.closest('[data-format-action]');
    if (!btn) return;
    const id = btn.closest('[data-format]').dataset.format;
    const format = formats.find(f => f.id === id);
    const action = btn.dataset.formatAction;
    if (action === 'edit') openFormatEditor(format);
    if (action === 'copy') {
        const copy = { ...cloneFormat(format), id: newId('fmt'), name: `${format.name} (copy)`, builtin: false, modified: false };
        formats.push(copy);
        configChanged();
        openFormatEditor(copy);
    }
    if (action === 'reset' && confirm(`Reset "${format.name}" to the built-in definition?`)) {
        const original = BUILTIN_FORMATS.find(b => b.id === id);
        formats[formats.indexOf(format)] = cloneFormat(original);
        configChanged();
    }
    if (action === 'delete') {
        const users = cards.filter(c => c.formatId === id);
        if (!confirm(`Delete "${format.name}"?${users.length ? ` ${users.map(c => c.name).join(', ')} will need another format.` : ''}`)) return;
        users.forEach(c => { c.formatId = ''; });
        formats = formats.filter(f => f.id !== id);
        configChanged();
    }
}

/* ---------- format editor ---------- */
let editingFormat = null;    // the format being edited (null = new)
let formatSampleRows = null; // rows of the sample file, if one was loaded

const MAP_FIELDS = ['date', 'description', 'amount', 'debit', 'credit', 'category', 'merchant', 'holder'];

function openFormatEditor(format) {
    editingFormat = format || null;
    formatSampleRows = null;
    const f = format || { name: '', hasHeader: true, dateOrder: 'auto', purchasesPositive: true, map: {}, signature: [] };
    $id('formatTitle').textContent = format ? `Edit format — ${format.name}` : 'New statement format';
    $id('fmtName').value = f.name;
    $id('fmtHasHeader').checked = f.hasHeader !== false;
    $id('fmtDateOrder').value = f.dateOrder || 'auto';
    $id('fmtAmountMode').value = isSplitAmount(f) ? 'split' : 'single';
    $id('fmtSign').value = f.purchasesPositive ? 'positive' : 'negative';
    MAP_FIELDS.forEach(k => { $id(`fmt-${k}`).value = f.map[k] || ''; });
    $id('fmtSignature').value = (f.signature || []).join(', ');
    $id('fmtSample').value = '';
    $id('fmtSampleInfo').textContent = 'Optional: load a statement from this bank to pick columns from its header and preview the result.';
    setColumnSuggestions([...new Set([...(f.signature || []), ...Object.values(f.map).filter(Boolean)])]);
    syncAmountMode();
    renderFormatPreview();
    $id('formatModal').hidden = false;
    $id('fmtName').focus();
}

function closeFormatEditor() {
    $id('formatModal').hidden = true;
    editingFormat = null;
    formatSampleRows = null;
}

function setColumnSuggestions(columns) {
    $id('fmtColumns').innerHTML = columns.map(c => `<option value="${escapeHtml(c)}"></option>`).join('');
}

function syncAmountMode() {
    const split = $id('fmtAmountMode').value === 'split';
    $id('fmtSingleFields').hidden = split;
    $id('fmtSplitFields').hidden = !split;
}

/** Most likely header row of a sample: the one with the most text cells near the top. */
function guessHeaderRow(rows) {
    let best = 0, bestScore = -1;
    rows.slice(0, 15).forEach((row, i) => {
        const score = row.filter(c => typeof c === 'string' && c.trim() && !Number.isFinite(parseAmount(c)) && !parseDate(c)).length;
        if (score > bestScore) { best = i; bestScore = score; }
    });
    return best;
}

async function loadFormatSample(file) {
    if (!file) return;
    try {
        formatSampleRows = parseExcel(await readFile(file));
        if (!formatSampleRows.length) throw new Error('The file is empty.');
        let header;
        if ($id('fmtHasHeader').checked) {
            const idx = guessHeaderRow(formatSampleRows);
            header = headerCells(formatSampleRows[idx]).filter(Boolean);
            $id('fmtSampleInfo').textContent = `Header found on row ${idx + 1}: ${header.join(', ')}`;
        } else {
            header = positionalHeader(formatSampleRows);
            $id('fmtSampleInfo').textContent = `No header row: columns are named ${header.join(', ')}.`;
        }
        setColumnSuggestions(header);
        // Fill empty mapping fields with good guesses.
        const guess = guessMapping(header);
        MAP_FIELDS.forEach(k => { if (!$id(`fmt-${k}`).value && guess[k]) $id(`fmt-${k}`).value = guess[k]; });
        if (!$id('fmt-amount').value && ($id('fmt-debit').value || $id('fmt-credit').value)) $id('fmtAmountMode').value = 'split';
        if (!$id('fmtName').value) $id('fmtName').value = file.name.replace(/\.[^.]+$/, '');
        if ($id('fmtHasHeader').checked) $id('fmtSignature').value = header.join(', ');
        syncAmountMode();
        renderFormatPreview();
    } catch (err) {
        formatSampleRows = null;
        toast(err.message || 'Could not read that file.', 'error');
    }
}

function formatFromEditor() {
    const split = $id('fmtAmountMode').value === 'split';
    const map = {};
    MAP_FIELDS.forEach(k => {
        const v = $id(`fmt-${k}`).value.trim();
        if (!v) return;
        if (split && k === 'amount') return;
        if (!split && (k === 'debit' || k === 'credit')) return;
        map[k] = v;
    });
    return {
        id: editingFormat ? editingFormat.id : newId('fmt'),
        name: $id('fmtName').value.trim(),
        hasHeader: $id('fmtHasHeader').checked,
        dateOrder: $id('fmtDateOrder').value,
        purchasesPositive: $id('fmtSign').value === 'positive',
        signature: $id('fmtSignature').value.split(',').map(s => s.trim()).filter(Boolean),
        map,
        builtin: !!(editingFormat && editingFormat.builtin),
        modified: !!(editingFormat && editingFormat.builtin),
    };
}

function validateFormat(f) {
    if (!f.name) return 'Give the format a name.';
    if (!f.map.date || !f.map.description) return 'Choose the date and description columns.';
    if (isSplitAmount(f) ? !(f.map.debit && f.map.credit) : !f.map.amount) return 'Choose the amount column (or both debit and credit columns).';
    return null;
}

function renderFormatPreview() {
    const box = $id('fmtPreview');
    if (!formatSampleRows) {
        box.innerHTML = '<div class="empty-state">Load a sample file to preview how transactions will be read.</div>';
        return;
    }
    const f = formatFromEditor();
    const problem = validateFormat({ ...f, name: f.name || 'x' });
    if (problem) {
        box.innerHTML = `<div class="empty-state">${escapeHtml(problem)}</div>`;
        return;
    }
    try {
        const { rows, skipped } = convertWithFormat(formatSampleRows, f, { card: 'Preview', holder: holders[0] || '', holders, fileName: 'sample' });
        box.innerHTML = `<div class="muted preview-note">${rows.length} transactions read${skipped ? `, ${skipped} rows skipped` : ''}. First 5:</div>`
            + tableHtml(rows.slice(0, 5), [
                { label: 'Date', render: r => escapeHtml(r['Post Date']) },
                { label: 'Description', render: r => escapeHtml(r.Description) },
                { label: 'Category', render: r => escapeHtml(r.Category) },
                { label: 'Amount', cls: 'num', render: r => amountHtml(r.Amount) },
            ]);
    } catch (err) {
        box.innerHTML = `<div class="empty-state">${escapeHtml(err.message)}</div>`;
    }
}

function saveFormat(e) {
    e.preventDefault();
    const f = formatFromEditor();
    const problem = validateFormat(f);
    if (problem) {
        toast(problem, 'error');
        return;
    }
    const index = formats.findIndex(x => x.id === f.id);
    if (index === -1) formats.push(f);
    else formats[index] = f;
    closeFormatEditor();
    configChanged();
    toast(`Saved format "${f.name}".`, 'success');
}

/* ---------------------------------------------------------------------
 * Wiring
 * ------------------------------------------------------------------- */

/** Cards, holders, formats or storage options changed. */
function configChanged() {
    setDirty(true);
    refreshLists();
    renderSettings();
    summary();
    retrieveTransactions();
}

function initSettings() {
    $id('storageCreateFile').addEventListener('click', createDatabaseFile);
    $id('storageOpenFile').addEventListener('click', openDatabaseFile);
    $id('storageOpenCopyInput').addEventListener('change', e => openDatabaseCopy(e.target.files[0]));
    $id('storageSaveCopy').addEventListener('click', exportDatabaseCopy);
    $id('storageUseBrowserBtn').addEventListener('click', switchToBrowserStorage);
    $id('storageReconnectBtn').addEventListener('click', reconnectStorage);
    $id('autosaveInput').addEventListener('change', e => {
        settings.autosave = e.target.checked;
        setDirty(true);
        if (!settings.autosave) saveDatabase({ quiet: true });
    });
    $id('persistButton').addEventListener('click', async () => {
        const ok = await LocalDB.requestPersist();
        toast(ok ? 'Storage is now protected.' : 'The browser declined. Installing the app or bookmarking it can help; keep backups.', ok ? 'success' : 'error');
        renderStorageSettings();
    });
    $id('backupButton').addEventListener('click', downloadBackup);
    $id('restoreInput').addEventListener('change', e => restoreBackup(e.target.files[0]));

    $id('holderForm').addEventListener('submit', addHolder);
    $id('holderList').addEventListener('click', e => {
        const btn = e.target.closest('[data-holder-remove]');
        if (btn) removeHolder(parseInt(btn.dataset.holderRemove, 10));
    });

    $id('cardForm').addEventListener('submit', addCard);
    $id('cardList').addEventListener('change', onCardChange);
    $id('cardList').addEventListener('click', onCardClick);

    $id('formatList').addEventListener('click', onFormatAction);
    $id('newFormatButton').addEventListener('click', () => openFormatEditor(null));
    $id('formatForm').addEventListener('submit', saveFormat);
    $id('formatForm').addEventListener('input', renderFormatPreview);
    $id('fmtAmountMode').addEventListener('change', () => { syncAmountMode(); renderFormatPreview(); });
    $id('fmtHasHeader').addEventListener('change', () => {
        if ($id('fmtSample').files[0]) loadFormatSample($id('fmtSample').files[0]);
        else renderFormatPreview();
    });
    $id('fmtSample').addEventListener('change', e => loadFormatSample(e.target.files[0]));
    document.querySelectorAll('[data-close-format]').forEach(el => el.addEventListener('click', closeFormatEditor));
}
