/** Data Scientist workspace — train (FR-15), evaluate (FR-16) and review (FR-18) model versions. */
import { DEPARTMENTS } from '../config.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { ensureSeeded, feedbackSamples, getDocument } from '../lib/documents.js';
import { renderShell } from '../lib/layout.js';
import {
  addCustomVersion,
  deleteCustomVersion,
  getModelRegistry,
  loadActiveModel,
  loadBaseSpec,
  loadMetrics,
  nextVersion,
  setActiveModel,
} from '../lib/model-service.js';
import { modelStore } from '../lib/store.js';
import {
  $,
  $$,
  confirmDialog,
  deptName,
  download,
  esc,
  fmtDate,
  modal,
  num,
  pct,
  showFeature,
  toast,
} from '../lib/ui.js';
import { runJob } from '../lib/worker-client.js';

const user = requireRole('workspace');
const CODES = DEPARTMENTS.map((d) => d.code);
const KEYS = DEPARTMENTS.map((d) => d.key);
let cells = null; // per-cell examples from the latest in-browser evaluation

if (user) {
  renderShell(user, 'workspace');
  init().catch((err) => {
    $('#main').innerHTML = `<div class="card notice notice--warn">Could not load the model: ${esc(err.message)}</div>`;
  });
}

/** metrics.json → common report shape used for every version. */
function baseReport(m) {
  return {
    documents: m.test.documents,
    correct: m.test.correct,
    accuracy: m.test.accuracy,
    macro: m.test.macro,
    weighted: m.test.weighted,
    perClass: m.test.per_class,
    confusion: m.test.confusion_matrix,
    ece: m.calibration.ece_after,
  };
}

async function activeInfo() {
  const [metrics, base, model] = await Promise.all([loadMetrics(), loadBaseSpec(), loadActiveModel()]);
  const reg = getModelRegistry();
  const custom = reg.custom.find((v) => v.version === model.version);
  return {
    metrics,
    base,
    model,
    reg,
    meta: custom ?? {
      version: base.version,
      trainedAt: metrics.trained_at,
      trainedBy: 'Training notebook',
      trainDocuments: base.dataset.train_documents,
      vocabulary: metrics.dataset.vocabulary,
      config: base.config,
      report: baseReport(metrics),
      base: true,
    },
  };
}

async function init() {
  await ensureSeeded();
  const info = await activeInfo();
  render(info);
  // Re-evaluate the active model in the browser: confirms the numbers and gives clickable error examples.
  runJob('evaluate', info.meta.base ? {} : { spec: await modelStore.get(info.meta.version) })
    .then((report) => {
      cells = report.cells;
      const ok = report.correct === info.meta.report.correct;
      $('#verify').innerHTML = ok
        ? `<span class="pill pill--green">✓ Re-evaluated in your browser: ${report.correct}/${report.documents} correct</span>`
        : `<span class="pill pill--orange">Browser evaluation: ${report.correct}/${report.documents} correct</span>`;
      $$('.cm__cell').forEach((c) => c.removeAttribute('disabled'));
    })
    .catch((err) => {
      $('#verify').innerHTML = `<span class="pill pill--red">Evaluation failed: ${esc(err.message)}</span>`;
    });
}

function render({ metrics, meta, reg }) {
  const r = meta.report;
  const cfg = meta.config;
  const samples = feedbackSamples(KEYS);
  const errors = r.documents - r.correct;
  const pairs = confusedPairs(r.confusion);
  const maxCell = Math.max(...r.confusion.flat());

  $('#main').innerHTML = `
    <div class="page-head"><div>
      <h1>Model workspace</h1>
      <p>Naive Bayes · Multi-class evaluation and error analysis · UIT-VSFC held-out test split</p>
    </div><span id="verify"><span class="pill">Re-evaluating in your browser…</span></span></div>

    <section class="card">
      <div class="row">
        <div>
          <h2 style="font-size:16px">Multinomial Naive Bayes · v${esc(meta.version)} · <span style="color:var(--success)">Active</span></h2>
          <div class="muted small">Trained ${fmtDate(meta.trainedAt, false)} by ${esc(meta.trainedBy)} · ${meta.trainDocuments.toLocaleString()} labelled training documents · ${Number(meta.vocabulary ?? 0).toLocaleString()} features</div>
          <button class="link-btn" id="history-link">Version history (${reg.custom.length + 1})</button>
        </div>
        <span class="spacer"></span>
        <button class="btn btn--ghost" id="train">Train model</button>
        <button class="btn btn--primary" id="evaluate">Evaluate model</button>
      </div>
    </section>

    <div class="kpis" style="margin-top:16px">
      <div class="card kpi"><div class="kpi__label">Accuracy</div><div class="kpi__value">${pct(r.accuracy, 1)}</div><div class="kpi__hint">${r.correct.toLocaleString()} / ${r.documents.toLocaleString()} correct</div></div>
      <div class="card kpi"><div class="kpi__label">Macro F1</div><div class="kpi__value">${num(r.macro.f1)}</div><div class="kpi__hint">Equal weight per department</div></div>
      <div class="card kpi"><div class="kpi__label">Test samples</div><div class="kpi__value">${r.documents.toLocaleString()}</div><div class="kpi__hint">${DEPARTMENTS.length} classes · imbalanced (72% TCCB)</div></div>
      <div class="card kpi"><div class="kpi__label">Misclassified</div><div class="kpi__value">${errors}</div><div class="kpi__hint">Inspect off-diagonal cells</div></div>
    </div>

    <div class="grid-2">
      <section class="card">
        <div class="card__head"><h3>Performance by department</h3><span class="card__sub">Held-out test set · Precision / Recall / F1: 0–1</span></div>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Department</th><th class="num">Precision</th><th class="num">Recall</th><th class="num">F1</th><th class="num">n</th></tr></thead>
          <tbody>
            ${r.perClass
              .map(
                (
                  c,
                  i,
                ) => `<tr><td><strong>${esc(DEPARTMENTS[i].nameEn)}</strong><div class="muted small">${esc(DEPARTMENTS[i].nameVi)}</div></td>
              <td class="num">${num(c.precision)}</td><td class="num">${num(c.recall)}</td><td class="num">${num(c.f1)}</td><td class="num">${c.support}</td></tr>`,
              )
              .join('')}
            <tr class="is-total"><td>Macro average</td><td class="num">${num(r.macro.precision)}</td><td class="num">${num(r.macro.recall)}</td><td class="num">${num(r.macro.f1)}</td><td class="num">${r.documents}</td></tr>
            <tr class="is-total"><td>Weighted average</td><td class="num">${num(r.weighted.precision)}</td><td class="num">${num(r.weighted.recall)}</td><td class="num">${num(r.weighted.f1)}</td><td class="num">${r.documents}</td></tr>
          </tbody></table></div>
        <p class="muted small" style="margin:10px 0 0">n = labelled test documents. Classes are imbalanced, so the macro average (every department counts equally) is lower than the weighted average.</p>
      </section>

      <section class="card">
        <div class="card__head"><h3>Confusion matrix</h3><span class="card__sub">Rows: actual ↓ · Columns: predicted →</span></div>
        <div class="cm" style="grid-template-columns: 44px repeat(${CODES.length}, minmax(0,1fr))">
          <span></span>${CODES.map((c) => `<span class="cm__label">${esc(c)}</span>`).join('')}
          ${r.confusion.map((row, i) => `<span class="cm__label">${esc(CODES[i])}</span>${row.map((v, j) => cmCell(v, i, j, maxCell, r.perClass[i].support)).join('')}`).join('')}
        </div>
        <p class="muted small" style="margin:10px 0 6px">${DEPARTMENTS.map((d) => `${esc(d.code)}: ${esc(d.nameEn)}`).join(' · ')}</p>
        <div class="field__label">Most confused pairs</div>
        <p class="small" style="margin:4px 0 6px">${pairs
          .slice(0, 2)
          .map((p) => `${esc(CODES[p.a])} vs ${esc(CODES[p.b])}: ${p.total} errors`)
          .join(' · ')}</p>
        <button class="link-btn" id="inspect-top">Inspect ${esc(CODES[pairs[0].a])} vs ${esc(CODES[pairs[0].b])} errors</button>
      </section>
    </div>

    <section class="card" style="margin-top:16px">
      <div class="card__head"><h3>Model configuration</h3><button class="link-btn" id="export">Export report</button></div>
      <div class="grid-2-even small">
        <div>Pipeline: NFC + lowercase → NPMI word segmenter (τ = ${esc(cfg.phrase_threshold ?? 'none')}, ${esc(cfg.phrase_passes ?? 0)} passes) → stop words ${cfg.use_stopwords ? 'removed' : 'kept'} → ${cfg.ngram > 1 ? 'unigram + bigram' : 'unigram'} counts (min_df ${esc(cfg.min_df)})<br/>
          Classifier: MultinomialNB · α = ${esc(cfg.alpha)} · ${cfg.fit_prior ? 'learned' : 'uniform'} class prior · temperature T = ${esc(cfg.temperature)}</div>
        <div>Dataset: UIT-VSFC topic labels · official split ${metrics.dataset.splits.train.documents.toLocaleString()} / ${metrics.dataset.splits.validation.documents.toLocaleString()} / ${metrics.dataset.splits.test.documents.toLocaleString()}<br/>
          Evaluation: ${r.documents.toLocaleString()} held-out test documents · no training overlap · ECE ${num(r.ece ?? 0)}</div>
      </div>
    </section>

    <div class="grid-2-even" style="margin-top:16px">
      <section class="card">
        <div class="card__head"><h3>Baselines (v${esc(metrics.version)}, notebook)</h3><span class="card__sub">Same features and split</span></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>Model</th><th class="num">Accuracy</th><th class="num">Macro F1</th></tr></thead>
          <tbody>${metrics.baselines.map((b) => `<tr class="${b.model.includes('ours') ? 'is-active' : ''}"><td>${esc(b.model)}</td><td class="num">${num(b.accuracy)}</td><td class="num">${num(b.macro_f1)}</td></tr>`).join('')}</tbody></table></div>
        <p class="muted small" style="margin:10px 0 0">5-fold CV macro-F1 ${num(metrics.cross_validation.macro_f1_mean)} ± ${num(metrics.cross_validation.macro_f1_std)} · calibration ECE ${num(metrics.calibration.ece_before)} → ${num(metrics.calibration.ece_after)}</p>
      </section>
      <section class="card">
        <div class="card__head"><h3>Reviewer feedback</h3><span class="card__sub">Labelled by Department Heads</span></div>
        <p class="small">${samples.length} reviewed document(s) can be added to the training data. ${samples.length ? `${samples.filter((s) => s.key !== docPrediction(s.id)).length} of them changed the model's suggestion.` : ''}</p>
        <ul class="pred-list small">${samples
          .slice(0, 5)
          .map(
            (s) =>
              `<li style="padding:6px 0;border-bottom:1px solid var(--border)"><span class="pill pill--blue">${esc(deptName(s.key))}</span> ${esc(s.text.slice(0, 90))}${s.text.length > 90 ? '…' : ''}</li>`,
          )
          .join('')}</ul>
      </section>
    </div>

    <section class="card" style="margin-top:16px" id="history">
      <div class="card__head"><h3>Version history</h3><span class="card__sub">Versions trained in this browser are stored locally (IndexedDB)</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>Version</th><th>Trained</th><th>By</th><th>Configuration</th><th class="num">Accuracy</th><th class="num">Macro F1</th><th></th></tr></thead>
        <tbody>${versionRows(metrics, reg)}</tbody></table></div>
    </section>`;

  $('#train').addEventListener('click', () => openTrain(meta, samples));
  $('#evaluate').addEventListener('click', () => openEvaluate(meta));
  $('#history-link').addEventListener('click', () => $('#history').scrollIntoView({ behavior: 'smooth' }));
  $('#export').addEventListener('click', () => exportReport(meta, metrics));
  $('#inspect-top').addEventListener('click', () => inspectPair(pairs[0].a, pairs[0].b, r));
  $$('.cm__cell').forEach((c) =>
    c.addEventListener('click', () => inspectCell(Number(c.dataset.i), Number(c.dataset.j), r)),
  );
  $$('[data-activate]').forEach((b) =>
    b.addEventListener('click', async () => {
      setActiveModel(b.dataset.activate);
      audit('model.activated', { version: b.dataset.activate === 'base' ? metrics.version : b.dataset.activate });
      toast('Active model changed. New classifications will use it.', 'success');
      setTimeout(() => window.location.reload(), 500);
    }),
  );
  $$('[data-delete]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (
        !(await confirmDialog('Delete version', `Delete model v${b.dataset.delete}? This cannot be undone.`, {
          confirm: 'Delete',
          danger: true,
        }))
      )
        return;
      await deleteCustomVersion(b.dataset.delete);
      audit('model.deleted', { version: b.dataset.delete });
      window.location.reload();
    }),
  );
}

const docPrediction = (id) => getDocument(id)?.prediction?.label;

function cmCell(v, i, j, maxCell, support) {
  const share = support ? v / support : 0;
  let style;
  if (i === j) {
    const a = 0.35 + 0.65 * (v / maxCell);
    style = `background: rgb(31 95 174 / ${a.toFixed(2)})`;
  } else if (v === 0) style = 'background: var(--surface-2); color: var(--muted)';
  else style = `background: rgb(224 123 57 / ${(0.12 + Math.min(0.6, share * 2)).toFixed(2)}); color: #8a4516`;
  return `<button class="cm__cell ${i === j ? 'cm__cell--diag' : ''}" style="${style}" data-i="${i}" data-j="${j}" disabled
    title="${esc(CODES[i])} predicted as ${esc(CODES[j])}: ${v} (${pct(share)} of ${esc(CODES[i])})">${v}</button>`;
}

function confusedPairs(cm) {
  const out = [];
  for (let a = 0; a < cm.length; a += 1)
    for (let b = a + 1; b < cm.length; b += 1) out.push({ a, b, total: cm[a][b] + cm[b][a] });
  return out.sort((x, y) => y.total - x.total);
}

function versionRows(metrics, reg) {
  const rows = [
    {
      version: metrics.version,
      id: 'base',
      trainedAt: metrics.trained_at,
      trainedBy: 'Training notebook',
      config: metrics.config,
      report: { accuracy: metrics.test.accuracy, macro: metrics.test.macro },
      base: true,
    },
    ...reg.custom.map((v) => ({ ...v, id: v.version })),
  ];
  return rows
    .map((v) => {
      const active = reg.activeId === v.id;
      const c = v.config;
      return `<tr class="${active ? 'is-active' : ''}"><td><strong>v${esc(v.version)}</strong> ${v.base ? '<span class="pill">notebook</span>' : '<span class="pill pill--blue">browser</span>'}</td>
      <td>${fmtDate(v.trainedAt, !v.base)}</td><td>${esc(v.trainedBy)}</td>
      <td class="small">α ${esc(c.alpha)} · ${c.fit_prior ? 'learned' : 'uniform'} prior · ${c.ngram > 1 ? 'uni+bi' : 'uni'} · stop words ${c.use_stopwords ? 'on' : 'off'}${v.feedbackSamples ? ` · +${v.feedbackSamples} feedback` : ''}</td>
      <td class="num">${num(v.report.accuracy)}</td><td class="num">${num(v.report.macro.f1)}</td>
      <td class="num">${active ? '<span class="pill pill--green">Active</span>' : `<button class="link-btn" data-activate="${esc(v.id)}">Activate</button>${v.base ? '' : ` · <button class="link-btn link-btn--danger" data-delete="${esc(v.id)}">Delete</button>`}`}</td></tr>`;
    })
    .join('');
}

// ------------------------------------------------------------------ dialogs
function errorList(i, j, r) {
  const list = cells?.[`${i}-${j}`] ?? [];
  const count = r.confusion[i][j];
  if (!list.length)
    return `<p class="muted">${count} document(s). ${cells ? 'No examples.' : 'Examples load after the in-browser evaluation finishes.'}</p>`;
  return `<p class="small"><strong>${count}</strong> ${esc(DEPARTMENTS[i].nameEn)} document(s) predicted as <strong>${esc(DEPARTMENTS[j].nameEn)}</strong>${i === j ? ' (correct)' : ''}. Showing ${list.length}.</p>
    <ul class="pred-list">${list
      .map(
        (e) => `<li style="padding:10px 0;border-bottom:1px solid var(--border)">
      <div>${esc(e.text)}</div>
      <div class="row small" style="margin-top:4px"><span class="muted">confidence ${pct(e.confidence)}</span>
      ${e.tokens.length ? `<span class="muted">· confusing tokens:</span>${e.tokens.map((t) => `<span class="token">${esc(showFeature(t))}</span>`).join('')}` : ''}</div></li>`,
      )
      .join('')}</ul>`;
}

function inspectCell(i, j, r) {
  modal({ title: `${CODES[i]} → ${CODES[j]}`, body: errorList(i, j, r), wide: true });
}

function inspectPair(a, b, r) {
  modal({
    title: `${CODES[a]} vs ${CODES[b]} errors`,
    body: `<h3 style="font-size:14px;margin-bottom:6px">${esc(CODES[a])} predicted as ${esc(CODES[b])}</h3>${errorList(a, b, r)}
      <h3 style="font-size:14px;margin:16px 0 6px">${esc(CODES[b])} predicted as ${esc(CODES[a])}</h3>${errorList(b, a, r)}
      <p class="muted small" style="margin-top:12px">Confusing tokens are the words that pushed the prediction towards the wrong department. Check labels, word segmentation and stop words before re-training.</p>`,
    wide: true,
  });
}

function progressBody(text) {
  return `<p id="job-msg">${esc(text)}</p><div class="progress"><div class="progress__bar" id="job-bar"></div></div>`;
}

function openEvaluate(meta) {
  const dlg = modal({ title: `Evaluate model v${meta.version}`, body: progressBody('Starting…'), actions: [] });
  modelStore.get(meta.version).then((spec) =>
    runJob('evaluate', meta.base ? {} : { spec }, (msg, p) => {
      $('#job-msg', dlg.root).textContent = msg;
      $('#job-bar', dlg.root).style.width = `${Math.round((p ?? 0) * 100)}%`;
    })
      .then((report) => {
        cells = report.cells;
        $$('.cm__cell').forEach((c) => c.removeAttribute('disabled'));
        audit('model.evaluated', { version: meta.version, accuracy: report.accuracy, macroF1: report.macro.f1 });
        dlg.close();
        modal({
          title: `Evaluation · v${meta.version}`,
          body: `<div class="kpis"><div class="card kpi"><div class="kpi__label">Accuracy</div><div class="kpi__value">${pct(report.accuracy, 1)}</div></div>
            <div class="card kpi"><div class="kpi__label">Macro F1</div><div class="kpi__value">${num(report.macro.f1)}</div></div>
            <div class="card kpi"><div class="kpi__label">ECE</div><div class="kpi__value">${num(report.ece)}</div></div></div>
            <p class="small">${report.correct} of ${report.documents} test sentences correct. ${report.correct === meta.report.correct ? '<span class="pill pill--green">Matches the recorded metrics</span>' : '<span class="pill pill--orange">Differs from the recorded metrics</span>'}</p>`,
        });
      })
      .catch((err) => {
        dlg.close();
        toast(`Evaluation failed: ${err.message}`, 'error');
      }),
  );
}

function openTrain(meta, samples) {
  const c = meta.config;
  const version = nextVersion();
  const { root, result } = modal({
    title: `Train model v${version}`,
    body: `<p class="muted small">Trains Multinomial Naive Bayes in your browser on the UIT-VSFC train + validation splits${samples.length ? ' plus reviewer feedback' : ''}, then evaluates on the untouched test split. The word segmenter and stop-word list are reused from v${esc(meta.version)}.</p>
      <div class="grid-2-even">
        <div class="field"><label for="t-alpha">Smoothing α</label><input class="input" id="t-alpha" type="number" min="0.001" max="5" step="0.05" value="${esc(c.alpha)}" /><small>Lidstone smoothing; 1 = Laplace</small></div>
        <div class="field"><label for="t-prior">Class prior</label><select class="select" id="t-prior"><option value="false" ${c.fit_prior ? '' : 'selected'}>Uniform (helps small departments)</option><option value="true" ${c.fit_prior ? 'selected' : ''}>Learned from data</option></select></div>
        <div class="field"><label for="t-ngram">Features</label><select class="select" id="t-ngram"><option value="1" ${c.ngram === 1 ? 'selected' : ''}>Unigrams</option><option value="2" ${c.ngram === 2 ? 'selected' : ''}>Unigrams + bigrams</option></select></div>
        <div class="field"><label for="t-mindf">Minimum document frequency</label><select class="select" id="t-mindf"><option value="1" ${c.min_df === 1 ? 'selected' : ''}>1</option><option value="2" ${c.min_df === 2 ? 'selected' : ''}>2</option><option value="3" ${c.min_df === 3 ? 'selected' : ''}>3</option></select></div>
      </div>
      <label class="check"><input type="checkbox" id="t-sw" ${c.use_stopwords ? 'checked' : ''} /> Remove stop words</label>
      <label class="check"><input type="checkbox" id="t-cal" checked /> Calibrate confidence (temperature on validation)</label>
      <label class="check"><input type="checkbox" id="t-fb" ${samples.length ? 'checked' : 'disabled'} /> Include ${samples.length} reviewer feedback document(s)</label>
      <label class="check"><input type="checkbox" id="t-act" /> Activate when training finishes</label>`,
    actions: [
      { label: 'Cancel', value: null },
      { label: 'Start training', kind: 'primary', value: 'go' },
    ],
  });
  result.then((v) => {
    if (v !== 'go') return;
    const alpha = Math.min(5, Math.max(0.001, Number(root.querySelector('#t-alpha').value) || 1));
    const config = {
      alpha,
      fit_prior: root.querySelector('#t-prior').value === 'true',
      ngram: Number(root.querySelector('#t-ngram').value),
      min_df: Number(root.querySelector('#t-mindf').value),
      use_stopwords: root.querySelector('#t-sw').checked,
      calibrate: root.querySelector('#t-cal').checked,
    };
    const feedback = root.querySelector('#t-fb').checked ? samples : [];
    const activate = root.querySelector('#t-act').checked;
    train(version, config, feedback, activate, meta);
  });
}

function train(version, config, feedback, activate, previous) {
  const dlg = modal({ title: `Training v${version}`, body: progressBody('Starting worker…'), actions: [] });
  runJob('train', { version, config, feedback }, (msg, p) => {
    $('#job-msg', dlg.root).textContent = msg;
    $('#job-bar', dlg.root).style.width = `${Math.round((p ?? 0) * 100)}%`;
  })
    .then(async ({ spec, report, seconds, trainDocuments, vocabulary }) => {
      const { cells: _cells, ...slim } = report;
      const meta = {
        version,
        trainedAt: new Date().toISOString(),
        trainedBy: user.email,
        config: spec.config,
        trainDocuments,
        vocabulary,
        feedbackSamples: feedback.length,
        report: slim,
        seconds,
      };
      await addCustomVersion(meta, spec);
      if (activate) setActiveModel(version);
      audit('model.trained', { version, accuracy: report.accuracy, macroF1: report.macro.f1, activated: activate });
      dlg.close();
      const delta = report.macro.f1 - previous.report.macro.f1;
      await modal({
        title: `v${version} trained in ${seconds.toFixed(1)} s`,
        body: `<div class="kpis"><div class="card kpi"><div class="kpi__label">Accuracy</div><div class="kpi__value">${pct(report.accuracy, 1)}</div></div>
          <div class="card kpi"><div class="kpi__label">Macro F1</div><div class="kpi__value">${num(report.macro.f1)}</div>
          <div class="kpi__hint" style="color:${delta >= 0 ? 'var(--success)' : 'var(--danger)'}">${delta >= 0 ? '+' : ''}${num(delta)} vs v${esc(previous.version)}</div></div></div>
          <p class="small">${trainDocuments.toLocaleString()} training documents · ${vocabulary.toLocaleString()} features · temperature ${spec.config.temperature}.
          ${activate ? 'This version is now <strong>active</strong>.' : 'Activate it from the version history to use it for new documents.'}</p>`,
      }).result;
      window.location.reload();
    })
    .catch((err) => {
      dlg.close();
      toast(`Training failed: ${err.message}`, 'error', 6000);
    });
}

function exportReport(meta, metrics) {
  const r = meta.report;
  const c = meta.config;
  const md = `# VN-Classifier model report — v${meta.version}

Generated ${new Date().toISOString()} by ${user.email}

## Configuration
| Setting | Value |
|---|---|
| Algorithm | Multinomial Naive Bayes |
| Smoothing α | ${c.alpha} |
| Class prior | ${c.fit_prior ? 'learned' : 'uniform'} |
| Features | ${c.ngram > 1 ? 'unigram + bigram' : 'unigram'} (min_df ${c.min_df}) |
| Stop words | ${c.use_stopwords ? 'removed' : 'kept'} |
| Word segmentation | NPMI collocations, τ = ${c.phrase_threshold}, ${c.phrase_passes} passes |
| Temperature | ${c.temperature} |
| Training documents | ${meta.trainDocuments} |

## Test results (UIT-VSFC, ${r.documents} sentences)
- Accuracy: **${num(r.accuracy, 4)}** (${r.correct}/${r.documents})
- Macro F1: **${num(r.macro.f1, 4)}** · Weighted F1: ${num(r.weighted.f1, 4)}
- Expected calibration error: ${num(r.ece ?? 0, 4)}

| Department | Precision | Recall | F1 | Support |
|---|---|---|---|---|
${r.perClass.map((p, i) => `| ${DEPARTMENTS[i].nameEn} (${DEPARTMENTS[i].code}) | ${num(p.precision)} | ${num(p.recall)} | ${num(p.f1)} | ${p.support} |`).join('\n')}

## Confusion matrix (rows = actual, columns = predicted)
| | ${CODES.join(' | ')} |
|---|${CODES.map(() => '---').join('|')}|
${r.confusion.map((row, i) => `| **${CODES[i]}** | ${row.join(' | ')} |`).join('\n')}

## Baselines (notebook v${metrics.version})
| Model | Accuracy | Macro F1 |
|---|---|---|
${metrics.baselines.map((b) => `| ${b.model} | ${num(b.accuracy, 4)} | ${num(b.macro_f1, 4)} |`).join('\n')}
`;
  download(`vn-classifier-v${meta.version}-report.md`, md, 'text/markdown;charset=utf-8');
  audit('model.report_exported', { version: meta.version });
}
