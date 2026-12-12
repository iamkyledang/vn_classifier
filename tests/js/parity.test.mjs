// Python <-> JavaScript parity tests. Run with: node --test tests/js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { NaiveBayesModel, fitNaiveBayes } from '../../web/js/core/naive-bayes.js';
import { classificationReport } from '../../web/js/core/metrics.js';

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const readJson = (p) => JSON.parse(readFileSync(root(p), 'utf8'));

const spec = readJson('web/assets/model/model.json');
const metrics = readJson('web/assets/model/metrics.json');
const fixtures = readJson('tests/fixtures/parity_cases.json');
const data = readJson('web/assets/data/vsfc.json');
const model = new NaiveBayesModel(spec);

test('fixtures were generated from the deployed model version', () => {
  assert.equal(fixtures.model_version, spec.version);
});

test('preprocessing matches Python exactly', () => {
  for (const c of fixtures.cases) {
    const pre = model.preprocess(c.text);
    assert.deepEqual(pre.tokens, c.tokens, `tokens differ for ${JSON.stringify(c.text)}`);
    assert.deepEqual(pre.removed, c.removed, `removed stop words differ for ${JSON.stringify(c.text)}`);
    assert.deepEqual(pre.features, c.features, `features differ for ${JSON.stringify(c.text)}`);
  }
});

test('probabilities match Python within 1e-9', () => {
  for (const c of fixtures.cases) {
    const p = model.predictProba(c.text);
    p.forEach((v, i) => assert.ok(Math.abs(v - c.proba[i]) < 1e-9, `p[${i}] ${v} vs ${c.proba[i]} for ${c.text}`));
  }
});

test('in-browser training reproduces the notebook model', () => {
  const cfg = spec.config;
  const docs = [...data.train.text, ...data.validation.text].map((t) => model.preprocess(t).features);
  const labels = [...data.train.label, ...data.validation.label];
  const fitted = fitNaiveBayes(docs, labels, spec.labels.length, {
    alpha: cfg.alpha,
    fitPrior: cfg.fit_prior,
    minDf: cfg.min_df,
  });
  assert.deepEqual(fitted.vocab, spec.vocab);
  fitted.logPrior.forEach((v, c) => assert.ok(Math.abs(v - spec.log_prior[c]) <= 5e-7));
  let maxDiff = 0;
  fitted.logLikelihood.forEach((row, c) =>
    row.forEach((v, j) => {
      maxDiff = Math.max(maxDiff, Math.abs(v - spec.log_likelihood[c][j]));
    }),
  );
  assert.ok(maxDiff <= 5e-7, `max |Δ log P(w|c)| = ${maxDiff}`);
});

test('test-set metrics match metrics.json', () => {
  const pred = data.test.text.map((t) => {
    const p = model.predictProba(t);
    return p.indexOf(Math.max(...p));
  });
  const report = classificationReport(data.test.label, pred, spec.labels.length);
  assert.equal(report.correct, metrics.test.correct);
  assert.deepEqual(report.confusion, metrics.test.confusion_matrix);
  assert.ok(Math.abs(report.macro.f1 - metrics.test.macro.f1) < 1e-9);
});

test('explanations point to the predicted department', () => {
  const r = model.predict('Phòng máy quá nóng, máy chiếu thường xuyên bị hỏng.');
  assert.equal(r.label, 'facility');
  assert.ok(r.evidence.length > 0);
  assert.ok(r.evidence.every((e) => e.contribution > 0));
});
