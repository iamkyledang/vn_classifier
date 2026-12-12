/**
 * Model registry and loading.
 *
 * The base model (assets/model/model.json) is produced by the training notebook.
 * Data Scientists can train new versions in the browser; their specs live in
 * IndexedDB and their metadata in localStorage. Exactly one version is active
 * and is used for every new classification.
 */
import { APP } from '../config.js';
import { NaiveBayesModel } from '../core/naive-bayes.js';
import { modelStore, store } from './store.js';

const cache = new Map();
const fetchJson = (path) => {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(path).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} while loading ${path}`);
        return r.json();
      }),
    );
  }
  return cache.get(path);
};

export const loadBaseSpec = () => fetchJson(APP.paths.model);
export const loadMetrics = () => fetchJson(APP.paths.metrics);
export const loadDataset = () => fetchJson(APP.paths.dataset);
export const loadSeedDocuments = () => fetchJson(APP.paths.seed);

/** @returns {{activeId: string, active: string, baseVersion: string, custom: object[]}} */
export function getModelRegistry() {
  const reg = store.get('models', { activeId: 'base', custom: [] });
  const baseVersion = store.get('baseVersion', '1.0.0');
  return { ...reg, baseVersion, active: reg.activeId === 'base' ? baseVersion : reg.activeId };
}

const saveRegistry = ({ activeId, custom }) => store.set('models', { activeId, custom });

export function setActiveModel(id) {
  const reg = getModelRegistry();
  saveRegistry({ ...reg, activeId: id });
  activeModelPromise = null;
}

export async function addCustomVersion(meta, spec) {
  await modelStore.put(meta.version, spec);
  const reg = getModelRegistry();
  saveRegistry({ ...reg, custom: [meta, ...reg.custom.filter((m) => m.version !== meta.version)] });
}

export async function deleteCustomVersion(version) {
  const reg = getModelRegistry();
  await modelStore.delete(version);
  saveRegistry({
    activeId: reg.activeId === version ? 'base' : reg.activeId,
    custom: reg.custom.filter((m) => m.version !== version),
  });
  activeModelPromise = null;
}

export function nextVersion() {
  const reg = getModelRegistry();
  const [major] = reg.baseVersion.split('.').map(Number);
  const minors = reg.custom.map((m) => Number(m.version.split('.')[1]) || 0);
  return `${major}.${Math.max(0, ...minors) + 1}.0`;
}

let activeModelPromise = null;

/** Load the active model (falls back to the base model if a custom spec is missing). */
export function loadActiveModel() {
  if (activeModelPromise) return activeModelPromise;
  activeModelPromise = (async () => {
    const base = await loadBaseSpec();
    store.set('baseVersion', base.version);
    const reg = getModelRegistry();
    if (reg.activeId !== 'base') {
      const spec = await modelStore.get(reg.activeId);
      if (spec) return new NaiveBayesModel(spec);
      console.warn(`Model ${reg.activeId} not found in this browser; using base model`);
      saveRegistry({ ...reg, activeId: 'base' });
    }
    return new NaiveBayesModel(base);
  })();
  return activeModelPromise;
}
