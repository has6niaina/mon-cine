// Minimal IndexedDB helper: localStorage cannot hold file and folder handles.
import { STORAGE_PREFIX } from "../config";

const DB = STORAGE_PREFIX + "db";
const STORES = ["videos", "folders", "misc"];
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () =>
        STORES.forEach((s) => req.result.createObjectStore(s, { keyPath: "id" }));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    dbPromise.catch(() => (dbPromise = null));
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const idb = {
  all: (store) => run(store, "readonly", (s) => s.getAll()),
  get: (store, id) => run(store, "readonly", (s) => s.get(id)),
  put: (store, value) => run(store, "readwrite", (s) => s.put(value)),
  delete: (store, id) => run(store, "readwrite", (s) => s.delete(id)),
  async clear() {
    for (const s of STORES) await run(s, "readwrite", (st) => st.clear());
  },
};
