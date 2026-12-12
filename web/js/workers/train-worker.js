/**
 * Web Worker: trains (FR-15) and evaluates (FR-16) Naive Bayes models off the UI thread.
 *
 * Messages in:  { id, type: 'evaluate', payload: { spec? } }
 *               { id, type: 'train', payload: { config, feedback, version } }
 * Messages out: { id, type: 'progress', msg, progress } | { id, type: 'done', result } | { id, type: 'error', error }
 */
import { NaiveBayesModel, fitNaiveBayes, softmax, toSpec } from '../core/naive-bayes.js';
import { classificationReport, expectedCalibrationError, fitTemperature } from '../core/metrics.js';

const asset = (p) => new URL(`../../assets/${p}`, import.meta.url).href;
let dataPromise;
let basePromise;
const loadData = () => (dataPromise ??= fetch(asset('data/vsfc.json')).then((r) => r.json()));
const loadBase = () => (basePromise ??= fetch(asset('model/model.json')).then((r) => r.json()));

function evaluate(model, data) {
  const K = model.labels.length;
  const feats = data.test.text.map((t) => model.preprocess(t).features);
  const probs = feats.map((f) => softmax(model.jointLogLikelihood(f), model.config.temperature ?? 1));
  const pred = probs.map((p) => p.indexOf(Math.max(...p)));
  const report = classificationReport(data.test.label, pred, K);
  report.ece = expectedCalibrationError(probs, data.test.label);
  report.cells = {};
  pred.forEach((p, i) => {
    const t = data.test.label[i];
    const key = `${t}-${p}`;
    const list = (report.cells[key] ??= []);
    if (list.length < 8) {
      list.push({
        text: data.test.text[i],
        confidence: probs[i][p],
        tokens: t === p ? [] : model.explain(feats[i], p, t, 4).map((e) => e.feature),
      });
    }
  });
  return report;
}

self.onmessage = async (event) => {
  const { id, type, payload = {} } = event.data;
  const progress = (msg, value) => self.postMessage({ id, type: 'progress', msg, progress: value });
  try {
    if (type === 'evaluate') {
      progress('Loading test split…', 0.1);
      const [data, base] = await Promise.all([loadData(), loadBase()]);
      progress('Evaluating on 3,166 test sentences…', 0.5);
      const report = evaluate(new NaiveBayesModel(payload.spec ?? base), data);
      self.postMessage({ id, type: 'done', result: report });
      return;
    }

    if (type === 'train') {
      const t0 = performance.now();
      const { config, feedback = [], version } = payload;
      progress('Loading dataset…', 0.05);
      const [data, base] = await Promise.all([loadData(), loadBase()]);
      const K = base.labels.length;
      const cfg = {
        ...base.config,
        alpha: config.alpha,
        fit_prior: config.fit_prior,
        min_df: config.min_df,
        ngram: config.ngram,
        use_stopwords: config.use_stopwords,
        temperature: 1,
      };
      // The segmenter (phrase table) and stop-word list come from the base model.
      const pre = new NaiveBayesModel({ ...base, config: cfg });
      const features = (texts) => texts.map((t) => pre.preprocess(t).features);
      const opts = { alpha: cfg.alpha, fitPrior: cfg.fit_prior, minDf: cfg.min_df };

      progress('Preprocessing 16k sentences…', 0.15);
      const Ftr = features(data.train.text);
      const Fva = features(data.validation.text);
      const Ffb = features(feedback.map((f) => f.text));

      let temperature = 1;
      if (config.calibrate) {
        progress('Calibrating confidence on the validation split…', 0.45);
        const m1 = fitNaiveBayes(Ftr, data.train.label, K, opts);
        const tmp = new NaiveBayesModel(
          toSpec(base, m1, { version: 'tmp', config: cfg, trainedAt: '', trainDocuments: Ftr.length, round: 12 }),
        );
        temperature = fitTemperature(
          Fva.map((f) => tmp.jointLogLikelihood(f)),
          data.validation.label,
        ).temperature;
      }

      progress('Training on train + validation + reviewer feedback…', 0.7);
      const docs = [...Ftr, ...Fva, ...Ffb];
      const labels = [...data.train.label, ...data.validation.label, ...feedback.map((f) => f.label)];
      const fitted = fitNaiveBayes(docs, labels, K, opts);
      const spec = toSpec(base, fitted, {
        version,
        config: { ...cfg, temperature: Number(temperature.toFixed(4)) },
        trainedAt: new Date().toISOString().slice(0, 10),
        trainDocuments: docs.length,
      });

      progress('Evaluating on the held-out test split…', 0.88);
      const report = evaluate(new NaiveBayesModel(spec), data);
      self.postMessage({
        id,
        type: 'done',
        result: {
          spec,
          report,
          seconds: (performance.now() - t0) / 1000,
          trainDocuments: docs.length,
          vocabulary: spec.vocab.length,
        },
      });
      return;
    }
    throw new Error(`Unknown message type: ${type}`);
  } catch (err) {
    self.postMessage({ id, type: 'error', error: err.message || String(err) });
  }
};
