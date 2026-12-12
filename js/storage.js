'use strict';

/* =====================================================================
 * Local storage — nothing is ever sent to a server.
 *
 * Two places the database can live, both on the user's own device:
 *  - "browser": IndexedDB inside this browser profile (works everywhere,
 *    including phones). Default.
 *  - "file":    a .json file the user picks on disk, via the File System
 *    Access API (Chrome / Edge on desktop). The browser only remembers a
 *    handle to the file; the data itself is not kept in browser storage.
 *  - "copy":    phones and other browsers without that API can't write
 *    back to a file they opened. There the user opens a .json database
 *    file, the app works on a copy in IndexedDB, and "Save to file" hands
 *    an updated file to the phone's share sheet (Save to Files, Drive…)
 *    or downloads it.
 *
 * Backups are plain JSON files the user downloads / restores, which also
 * moves data between devices.
 * ===================================================================== */

const IDB_NAME = 'dakhil-wallet';
const IDB_STORE = 'kv';
const LEGACY_KEYS = { data: 'json_database', rules: 'category_rules', settings: 'wallet_settings' };
const FILE_PICKER_TYPES = [{ description: 'Wallet database', accept: { 'application/json': ['.json'] } }];
const FS_SUPPORTED = typeof window.showSaveFilePicker === 'function' && typeof window.showOpenFilePicker === 'function';
/* Can this browser hand a file to the share sheet? (Most phones.) */
const SHARE_FILES_SUPPORTED = (() => {
    try {
        return !!(navigator.canShare && navigator.canShare({ files: [new File(['{}'], 'test.json', { type: 'application/json' })] }));
    } catch {
        return false;
    }
})();

let idbPromise = null;

function idbOpen() {
    if (!idbPromise) {
        idbPromise = new Promise((resolve, reject) => {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    }
    return idbPromise;
}

function idbRequest(mode, fn) {
    return idbOpen().then(db => new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, mode);
        const req = fn(tx.objectStore(IDB_STORE));
        tx.oncomplete = () => resolve(req && req.result);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error);
    }));
}

const idbGet = key => idbRequest('readonly', s => s.get(key));
const idbSet = (key, value) => idbRequest('readwrite', s => s.put(value, key));
const idbDel = key => idbRequest('readwrite', s => s.delete(key));

/* ---------- file handles ---------- */
async function hasFilePermission(handle, request) {
    const opts = { mode: 'readwrite' };
    if ((await handle.queryPermission(opts)) === 'granted') return true;
    if (!request) return false;
    return (await handle.requestPermission(opts)) === 'granted';
}

async function readHandle(handle) {
    const text = await (await handle.getFile()).text();
    return text.trim() ? JSON.parse(text) : null;
}

async function writeHandle(handle, data) {
    const writable = await handle.createWritable();
    await writable.write(JSON.stringify(data));
    await writable.close();
}

/* ---------- public API ---------- */
const LocalDB = {
    meta: { mode: 'browser', fileName: '' },
    handle: null,
    needsReconnect: false,

    /** Load the database from wherever it lives. Returns the data object or null. */
    async load() {
        this.meta = (await idbGet('storage')) || { mode: 'browser', fileName: '' };
        if (this.meta.mode === 'file') {
            this.handle = await idbGet('fileHandle');
            if (!this.handle) {
                this.meta = { mode: 'browser', fileName: '' };
                return (await idbGet('db')) || null;
            }
            if (!(await hasFilePermission(this.handle, false))) {
                this.needsReconnect = true; // needs a click (user gesture) to ask again
                return null;
            }
            this.needsReconnect = false;
            return readHandle(this.handle);
        }
        const data = await idbGet('db');
        return data || (this.meta.mode === 'browser' ? this.loadLegacy() : null);
    },

    /** Data saved by version 0 of the app in localStorage. */
    loadLegacy() {
        try {
            const raw = localStorage.getItem(LEGACY_KEYS.data);
            if (!raw) return null;
            return {
                transactions: JSON.parse(raw),
                rules: JSON.parse(localStorage.getItem(LEGACY_KEYS.rules) || '{}'),
                settings: JSON.parse(localStorage.getItem(LEGACY_KEYS.settings) || '{}'),
                migratedFromLocalStorage: true,
            };
        } catch (err) {
            console.error(err);
            return null;
        }
    },

    clearLegacy() {
        Object.values(LEGACY_KEYS).forEach(k => localStorage.removeItem(k));
    },

    /** Save; `interactive` allows asking for file permission (only inside a click). */
    async save(data, { interactive = false } = {}) {
        if (this.meta.mode === 'file') {
            if (!this.handle || !(await hasFilePermission(this.handle, interactive))) {
                this.needsReconnect = true;
                throw new Error(`No permission to write ${this.meta.fileName}. Click "Reconnect" to allow it.`);
            }
            this.needsReconnect = false;
            await writeHandle(this.handle, data);
        } else {
            await idbSet('db', data);
            if (this.meta.mode === 'copy' && this.meta.fileSynced) {
                this.meta = { ...this.meta, fileSynced: false };
                await idbSet('storage', this.meta);
            }
        }
        this.clearLegacy();
    },

    /** Phones: read a database file the user picked with <input type="file">. */
    async openCopy(file) {
        let data;
        try {
            data = JSON.parse(await file.text());
        } catch {
            throw new Error(`${file.name} is not a wallet database (it is not JSON).`);
        }
        if (!data || !Array.isArray(data.transactions)) throw new Error(`${file.name} is not a wallet database.`);
        await idbSet('db', data);
        this.handle = null;
        this.needsReconnect = false;
        this.meta = { mode: 'copy', fileName: file.name, fileSynced: true };
        await idbDel('fileHandle');
        await idbSet('storage', this.meta);
        return data;
    },

    /**
     * Phones: write the data to a file. Uses the share sheet when the browser
     * can share files (iOS / Android: "Save to Files", Google Drive…), else a
     * download. Must be called straight from a click, before any other await.
     */
    async saveCopy(data, fileName) {
        const name = fileName || this.meta.fileName || 'dakhil-wallet.json';
        const text = JSON.stringify(data);
        const file = new File([text], name, { type: 'application/json' });
        let method = 'download';
        if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: name }); // AbortError if the user cancels
            method = 'share';
        } else {
            downloadText(text, name, 'application/json');
        }
        await idbSet('db', data);
        this.handle = null;
        this.meta = { mode: 'copy', fileName: name, fileSynced: true };
        await idbDel('fileHandle');
        await idbSet('storage', this.meta);
        return method;
    },

    /** Ask for permission again after a restart and read the file. */
    async reconnect() {
        if (!this.handle) throw new Error('No database file is selected.');
        if (!(await hasFilePermission(this.handle, true))) throw new Error('Permission was not granted.');
        this.needsReconnect = false;
        return readHandle(this.handle);
    },

    /** Create a new database file and move the data there. */
    async createFile(data) {
        const handle = await window.showSaveFilePicker({ suggestedName: 'dakhil-wallet.json', types: FILE_PICKER_TYPES });
        await writeHandle(handle, data);
        await this.useFile(handle);
    },

    /** Pick an existing database file. Returns its data. */
    async openFile() {
        const [handle] = await window.showOpenFilePicker({ types: FILE_PICKER_TYPES, multiple: false });
        if (!(await hasFilePermission(handle, true))) throw new Error('Permission was not granted.');
        const data = await readHandle(handle);
        if (data && !Array.isArray(data.transactions)) throw new Error(`${handle.name} is not a wallet database.`);
        await this.useFile(handle);
        return data;
    },

    async useFile(handle) {
        this.handle = handle;
        this.meta = { mode: 'file', fileName: handle.name };
        this.needsReconnect = false;
        await idbSet('fileHandle', handle);
        await idbSet('storage', this.meta);
        await idbDel('db'); // the file is now the only copy
        this.clearLegacy();
    },

    /** Move the data back into this browser's storage. */
    async useBrowser(data) {
        await idbSet('db', data);
        this.handle = null;
        this.meta = { mode: 'browser', fileName: '' };
        this.needsReconnect = false;
        await idbDel('fileHandle');
        await idbSet('storage', this.meta);
    },

    async persistStatus() {
        if (!navigator.storage) return { supported: false };
        const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
        const estimate = navigator.storage.estimate ? await navigator.storage.estimate() : {};
        return { supported: !!navigator.storage.persist, persisted, usage: estimate.usage, quota: estimate.quota };
    },

    async requestPersist() {
        return navigator.storage && navigator.storage.persist ? navigator.storage.persist() : false;
    },
};

/** Trigger a download of text content (used for backups and CSV export). */
function downloadText(text, filename, type) {
    const blob = new Blob([text], { type });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
