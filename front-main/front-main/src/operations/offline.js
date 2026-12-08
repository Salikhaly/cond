// Read-only compatibility layer for records created by older app versions.
// No new offline records or dashboard cache are created by the current app.
let opened;
async function database() {
    if (!('indexedDB' in window)) return null;
    if (!opened) opened = new Promise(resolve => {
        const request = indexedDB.open('cond-phone-v1');
        let missing = false;
        request.onupgradeneeded = () => { missing = true; request.transaction.abort(); };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => resolve(missing ? null : null);
    });
    return opened;
}
async function access(store, mode, action) {
    const db = await database();
    if (!db || !db.objectStoreNames.contains(store)) return undefined;
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(store, mode);
        const request = action(transaction.objectStore(store));
        transaction.oncomplete = () => resolve(request.result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
    });
}
const owner = () => localStorage.getItem('cond-owner');
export const readCache = key => access('cache', 'readonly', store => store.get(key));
export const writeCache = (key, value) => access('cache', 'readwrite', store => store.put(value, key));
export const queued = async () => (await access('queue', 'readonly', store => store.getAll()) || [])
    .filter(row => row.owner === owner()).sort((a, b) => a.created - b.created);
export const removeQueued = id => access('queue', 'readwrite', store => store.delete(id));
export const saveQueued = row => access('queue', 'readwrite', store => store.put(row));
