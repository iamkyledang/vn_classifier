/**
 * Persistence for the static demo.
 *
 * - localStorage: users, documents, feedback, audit log, model registry metadata
 * - IndexedDB:    model specs trained in the browser (too large for localStorage)
 *
 * Every access is wrapped in try/catch: private windows or blocked storage fall
 * back to an in-memory map so pages still render.
 */
import { APP } from '../config.js';

const memory = new Map();

function storageAvailable() {
  try {
    const k = `${APP.storagePrefix}__probe`;
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}
const persistent = storageAvailable();

export const store = {
  persistent,
  get(key, fallback = null) {
    const k = APP.storagePrefix + key;
    try {
      const raw = persistent ? localStorage.getItem(k) : memory.get(k);
      return raw == null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    const k = APP.storagePrefix + key;
    const raw = JSON.stringify(value);
    try {
      if (persistent) localStorage.setItem(k, raw);
      else memory.set(k, raw);
    } catch (err) {
      memory.set(k, raw);
      console.warn('Storage write failed, keeping value in memory only', err);
    }
  },
  remove(key) {
    const k = APP.storagePrefix + key;
    try {
      if (persistent) localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
    memory.delete(k);
  },
  /** Remove every key written by this app. */
  clearAll() {
    try {
      Object.keys(localStorage)
        .filter((k) => k.startsWith(APP.storagePrefix))
        .forEach((k) => localStorage.removeItem(k));
    } catch {
      /* ignore */
    }
    memory.clear();
  },
  /** Approximate bytes used by this app in localStorage. */
  usage() {
    try {
      return (
        Object.keys(localStorage)
          .filter((k) => k.startsWith(APP.storagePrefix))
          .reduce((s, k) => s + k.length + (localStorage.getItem(k) || '').length, 0) * 2
      );
    } catch {
      return 0;
    }
  },
};

// ---------------------------------------------------------------- IndexedDB
const DB_NAME = 'vn-classifier';
const DB_STORE = 'models';

function openDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(DB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(DB_STORE, mode);
    const req = fn(t.objectStore(DB_STORE));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
}

const memoryModels = new Map();
export const modelStore = {
  async put(version, spec) {
    memoryModels.set(version, spec);
    try {
      await tx('readwrite', (s) => s.put(spec, version));
    } catch (err) {
      console.warn('IndexedDB write failed; model kept in memory for this tab only', err);
    }
  },
  async get(version) {
    if (memoryModels.has(version)) return memoryModels.get(version);
    try {
      return (await tx('readonly', (s) => s.get(version))) ?? null;
    } catch {
      return null;
    }
  },
  async delete(version) {
    memoryModels.delete(version);
    try {
      await tx('readwrite', (s) => s.delete(version));
    } catch {
      /* ignore */
    }
  },
  async clear() {
    memoryModels.clear();
    try {
      await tx('readwrite', (s) => s.clear());
    } catch {
      /* ignore */
    }
  },
};
