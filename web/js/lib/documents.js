/**
 * Document repository (FR-03, FR-04, FR-05, FR-06, FR-12).
 */
import { SEED_USERS } from '../config.js';
import { audit } from './audit.js';
import { loadActiveModel, loadSeedDocuments } from './model-service.js';
import { store } from './store.js';

const KEY = 'docs';

export const getDocuments = () => store.get(KEY, []);
export const saveDocuments = (docs) => store.set(KEY, docs);
export const getDocument = (id) => getDocuments().find((d) => d.id === id) ?? null;

export function upsertDocument(doc) {
  const docs = getDocuments();
  const i = docs.findIndex((d) => d.id === doc.id);
  if (i >= 0) docs[i] = doc;
  else docs.unshift(doc);
  saveDocuments(docs);
  return doc;
}

export function removeDocument(id) {
  saveDocuments(getDocuments().filter((d) => d.id !== id));
}

/** Newest first. */
export const sortByDate = (docs) => [...docs].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

export function newDocumentId() {
  const year = new Date().getFullYear();
  const seq = store.get('docSeq', 100) + 1;
  store.set('docSeq', seq);
  return `DOC-${year}-${String(seq).padStart(4, '0')}`;
}

/** Run the model and keep what the UI needs (FR-04, FR-07–FR-09). */
export function classify(model, text) {
  const r = model.predict(text);
  return {
    modelVersion: r.modelVersion,
    label: r.label,
    confidence: r.confidence,
    ranking: r.ranking.map(({ label, probability }) => ({ label, probability })),
    tokens: r.tokens.slice(0, 400),
    tokenCount: r.tokens.length,
    removed: r.removed.slice(0, 100),
    evidence: r.evidence,
    versus: r.versus,
    oov: r.oov,
    featureCount: r.featureCount,
    classifiedAt: new Date().toISOString(),
  };
}

export async function reclassify(id) {
  const model = await loadActiveModel();
  const doc = getDocument(id);
  if (!doc) return null;
  doc.prediction = classify(model, doc.text);
  upsertDocument(doc);
  audit('document.reclassified', { id, model: model.version, label: doc.prediction.label });
  return doc;
}

/**
 * First visit: load the demo queue (real UIT-VSFC test sentences), classify
 * it with the active model and mark a few documents as already reviewed using
 * the dataset's human label as the reviewer's decision.
 */
export async function ensureSeeded() {
  if (store.get(KEY) !== null) return getDocuments();
  const [seed, model] = await Promise.all([loadSeedDocuments(), loadActiveModel()]);
  const heads = Object.fromEntries(SEED_USERS.filter((u) => u.role === 'dept_head').map((u) => [u.department, u]));
  const docs = seed.map((s, i) => {
    const doc = {
      id: s.id,
      title: s.title,
      text: s.text,
      source: s.source,
      fileName: `${s.id}.txt`,
      fileType: 'text/plain',
      size: new Blob([s.text]).size,
      submittedBy: s.submitted_by,
      submittedAt: s.submitted_at,
      prediction: classify(model, s.text),
      status: 'pending',
      reviews: [],
      feedback: null,
    };
    if (i < 5 && s.reference_label) {
      const reviewer = heads[s.reference_label];
      doc.status = 'reviewed';
      doc.feedback = {
        primary: s.reference_label,
        related: [],
        note: 'Label confirmed from the UIT-VSFC annotation.',
        by: reviewer?.email ?? 'reviewer@hcmut.edu.vn',
        at: s.submitted_at.replace('T0', 'T1'),
        agreed: s.reference_label === doc.prediction.label,
      };
    }
    return doc;
  });
  saveDocuments(docs);
  return docs;
}

/** Reviewer decisions usable as new labelled training data (feedback loop). */
export function feedbackSamples(labelKeys) {
  return getDocuments()
    .filter((d) => d.feedback?.primary && labelKeys.includes(d.feedback.primary))
    .map((d) => ({ id: d.id, text: d.text, label: labelKeys.indexOf(d.feedback.primary), key: d.feedback.primary }));
}
