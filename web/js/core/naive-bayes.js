/**
 * Multinomial Naive Bayes — JavaScript port of vn_classifier/core.py.
 *
 * Training (fitNaiveBayes) and inference (NaiveBayesModel) mirror the Python
 * implementation so that a model trained in the browser by the Data Scientist
 * is identical to one trained in the notebook with the same configuration.
 */
import { preprocess } from './preprocess.js';

export const FORMAT = 'vn-classifier/multinomial-nb@1';

/** Compare strings by Unicode code point (Python's default str ordering). */
export function compareCodePoints(a, b) {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const x = a.codePointAt(i);
    const y = b.codePointAt(i);
    if (x !== y) return x - y;
    if (x > 0xffff) i += 1;
  }
  return a.length - b.length;
}

/**
 * Estimate log P(c) and log P(w|c) with Lidstone smoothing:
 *   P(w|c) = (N_wc + alpha) / (N_c + alpha * |V|)
 * @param {string[][]} docs feature lists
 * @param {number[]} labels class ids
 */
export function fitNaiveBayes(docs, labels, nClasses, { alpha = 1, fitPrior = true, minDf = 1 } = {}) {
  const df = new Map();
  for (const feats of docs) {
    for (const f of new Set(feats)) df.set(f, (df.get(f) || 0) + 1);
  }
  const vocab = [...df.entries()]
    .filter(([, n]) => n >= minDf)
    .map(([f]) => f)
    .sort(compareCodePoints);
  const index = new Map(vocab.map((f, j) => [f, j]));
  const V = vocab.length;
  const counts = Array.from({ length: nClasses }, () => new Float64Array(V));
  const totals = new Array(nClasses).fill(0);
  const nDocs = new Array(nClasses).fill(0);
  docs.forEach((feats, d) => {
    const y = labels[d];
    nDocs[y] += 1;
    const row = counts[y];
    for (const f of feats) {
      const j = index.get(f);
      if (j !== undefined) {
        row[j] += 1;
        totals[y] += 1;
      }
    }
  });
  const N = nDocs.reduce((a, b) => a + b, 0);
  const logPrior = fitPrior ? nDocs.map((n) => Math.log(n / N)) : new Array(nClasses).fill(-Math.log(nClasses));
  const logLikelihood = counts.map((row, c) => {
    const denom = totals[c] + alpha * V;
    return Array.from(row, (n) => Math.log((n + alpha) / denom));
  });
  return { vocab, logPrior, logLikelihood, classDocCount: nDocs, classTokenCount: totals };
}

/** Numerically stable softmax with temperature. */
export function softmax(scores, temperature = 1) {
  const m = Math.max(...scores);
  const exps = scores.map((s) => Math.exp((s - m) / temperature));
  const z = exps.reduce((a, b) => a + b, 0);
  return exps.map((e) => e / z);
}

export class NaiveBayesModel {
  /** @param {object} spec parsed model.json */
  constructor(spec) {
    if (spec.format !== FORMAT) throw new Error(`Unsupported model format: ${spec.format}`);
    this.spec = spec;
    this.version = spec.version;
    this.labels = spec.labels;
    this.config = spec.config;
    this.phraseLayers = spec.phrases.map((layer) => new Set(layer));
    this.stopwords = new Set(spec.stopwords);
    this.vocab = spec.vocab;
    this.index = new Map(spec.vocab.map((f, j) => [f, j]));
    this.logPrior = spec.log_prior;
    this.logLik = spec.log_likelihood;
  }

  static async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Cannot load model (${res.status}) from ${url}`);
    return new NaiveBayesModel(await res.json());
  }

  preprocess(text) {
    return preprocess(text, this.phraseLayers, this.stopwords, this.config.use_stopwords, this.config.ngram);
  }

  /** log P(c) + sum_w n_w log P(w|c); out-of-vocabulary features are ignored. */
  jointLogLikelihood(features) {
    const scores = [...this.logPrior];
    for (const f of features) {
      const j = this.index.get(f);
      if (j === undefined) continue;
      for (let c = 0; c < scores.length; c += 1) scores[c] += this.logLik[c][j];
    }
    return scores;
  }

  probaFromFeatures(features) {
    return softmax(this.jointLogLikelihood(features), this.config.temperature ?? 1);
  }

  predictProba(text) {
    return this.probaFromFeatures(this.preprocess(text).features);
  }

  /** Per-feature contribution to log P(top|d) − log P(versus|d). */
  explain(features, top, versus, k = 6) {
    const counts = new Map();
    for (const f of features) if (this.index.has(f)) counts.set(f, (counts.get(f) || 0) + 1);
    const out = [];
    for (const [f, n] of counts) {
      const j = this.index.get(f);
      const delta = n * (this.logLik[top][j] - this.logLik[versus][j]);
      if (delta > 0) out.push({ feature: f, count: n, contribution: delta });
    }
    out.sort((a, b) => b.contribution - a.contribution || compareCodePoints(a.feature, b.feature));
    return out.slice(0, k);
  }

  predict(text, k = 6) {
    const pre = this.preprocess(text);
    const probs = this.probaFromFeatures(pre.features);
    const order = probs.map((_, c) => c).sort((a, b) => probs[b] - probs[a] || a - b);
    const [top, runnerUp] = order;
    return {
      modelVersion: this.version,
      label: this.labels[top].key,
      labelId: top,
      confidence: probs[top],
      ranking: order.map((c) => ({ label: this.labels[c].key, labelId: c, probability: probs[c] })),
      tokens: pre.tokens,
      removed: pre.removed,
      evidence: this.explain(pre.features, top, runnerUp, k),
      versus: this.labels[runnerUp].key,
      oov: pre.features.filter((f) => !this.index.has(f)).length,
      featureCount: pre.features.length,
    };
  }
}

/**
 * Build a model.json-compatible spec from training output.
 * @param {object} base existing spec to copy labels / phrases / stopwords from
 */
export function toSpec(base, fitted, { version, config, trainedAt, trainDocuments, round = 6 }) {
  const r = (v) => Number(v.toFixed(round));
  return {
    format: FORMAT,
    version,
    trained_at: trainedAt,
    algorithm: 'Multinomial Naive Bayes',
    dataset: { name: base.dataset?.name ?? 'UIT-VSFC (topic)', train_documents: trainDocuments },
    labels: base.labels,
    config,
    phrases: base.phrases,
    stopwords: base.stopwords,
    vocab: fitted.vocab,
    log_prior: fitted.logPrior.map(r),
    log_likelihood: fitted.logLikelihood.map((row) => row.map(r)),
  };
}
