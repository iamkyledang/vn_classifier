/**
 * Classification metrics (same definitions as scikit-learn, zero_division = 0).
 */

export function confusionMatrix(yTrue, yPred, k) {
  const cm = Array.from({ length: k }, () => new Array(k).fill(0));
  yTrue.forEach((t, i) => {
    cm[t][yPred[i]] += 1;
  });
  return cm;
}

/** Accuracy, per-class / macro / weighted precision, recall and F1. */
export function classificationReport(yTrue, yPred, k) {
  const cm = confusionMatrix(yTrue, yPred, k);
  const perClass = [];
  for (let c = 0; c < k; c += 1) {
    const tp = cm[c][c];
    const predicted = cm.reduce((s, row) => s + row[c], 0);
    const support = cm[c].reduce((s, v) => s + v, 0);
    const precision = predicted ? tp / predicted : 0;
    const recall = support ? tp / support : 0;
    const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
    perClass.push({ precision, recall, f1, support });
  }
  const n = yTrue.length;
  const correct = cm.reduce((s, row, i) => s + row[i], 0);
  const avg = (key, weighted) => perClass.reduce((s, m) => s + m[key] * (weighted ? m.support / n : 1 / k), 0);
  return {
    documents: n,
    correct,
    accuracy: n ? correct / n : 0,
    macro: { precision: avg('precision', false), recall: avg('recall', false), f1: avg('f1', false) },
    weighted: { precision: avg('precision', true), recall: avg('recall', true), f1: avg('f1', true) },
    perClass,
    confusion: cm,
  };
}

/** Mean negative log-likelihood (log loss). */
export function logLoss(probs, yTrue, eps = 1e-15) {
  let s = 0;
  probs.forEach((p, i) => {
    s -= Math.log(Math.min(1 - eps, Math.max(eps, p[yTrue[i]])));
  });
  return s / probs.length;
}

/** Expected calibration error with equal-width confidence bins. */
export function expectedCalibrationError(probs, yTrue, bins = 10) {
  let total = 0;
  for (let b = 0; b < bins; b += 1) {
    const lo = b / bins;
    const hi = (b + 1) / bins;
    let n = 0;
    let conf = 0;
    let acc = 0;
    probs.forEach((p, i) => {
      const c = Math.max(...p);
      if (c > lo && c <= hi) {
        n += 1;
        conf += c;
        acc += p.indexOf(c) === yTrue[i] ? 1 : 0;
      }
    });
    if (n) total += (n / probs.length) * Math.abs(acc / n - conf / n);
  }
  return total;
}

/** Geometric grid 0.5 … 50 (400 points), as in the notebook. */
export function temperatureGrid(lo = 0.5, hi = 50, n = 400) {
  const a = Math.log(lo);
  const b = Math.log(hi);
  return Array.from({ length: n }, (_, i) => Math.exp(a + ((b - a) * i) / (n - 1)));
}

/** Choose the temperature minimising log loss of joint log-likelihoods `jll`. */
export function fitTemperature(jll, yTrue) {
  let best = { temperature: 1, nll: Infinity };
  for (const T of temperatureGrid()) {
    const probs = jll.map((s) => {
      const m = Math.max(...s);
      const e = s.map((v) => Math.exp((v - m) / T));
      const z = e.reduce((x, y) => x + y, 0);
      return e.map((v) => v / z);
    });
    const nll = logLoss(probs, yTrue);
    if (nll < best.nll) best = { temperature: T, nll };
  }
  return best;
}
