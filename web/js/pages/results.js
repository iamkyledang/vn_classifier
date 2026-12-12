/** Classification results (FR-05), per-prediction feedback (FR-06), preprocessing view (FR-07–FR-09). */
import { DEPARTMENTS, deptByKey } from '../config.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { ensureSeeded, getDocument, getDocuments, reclassify, sortByDate, upsertDocument } from '../lib/documents.js';
import { renderShell } from '../lib/layout.js';
import { getModelRegistry, loadActiveModel } from '../lib/model-service.js';
import {
  $,
  $$,
  deptName,
  esc,
  fmtBytes,
  fmtDate,
  highlight,
  modal,
  params,
  prob,
  showFeature,
  toast,
} from '../lib/ui.js';

const deptByKeySafe = (key) => deptByKey(key) ?? { nameVi: '' };

const user = requireRole('results');
if (user) {
  renderShell(user, 'results');
  init();
}

async function init() {
  const [docs, model] = await Promise.all([ensureSeeded(), loadActiveModel()]);
  const ordered = sortByDate(docs);
  const id = params().get('id') ?? ordered[0]?.id;
  const doc = id ? getDocument(id) : null;
  const main = $('#main');
  if (!doc) {
    main.innerHTML = `<div class="page-head"><h1>Classification results</h1></div>
      <div class="card empty">Document not found. <a href="dashboard.html">Back to the queue</a></div>`;
    return;
  }
  render(doc, ordered, model);
}

function render(doc, ordered, model) {
  const p = doc.prediction;
  const pos = ordered.findIndex((d) => d.id === doc.id);
  const prev = ordered[pos - 1];
  const next = ordered[pos + 1];
  const active = getModelRegistry().active;
  const sameModel = p.modelVersion === model.version;
  const stopwordsOn = sameModel ? model.config.use_stopwords : p.removed.length > 0;
  const canReview = user.role === 'dept_head';
  const canReclassify = (user.role === 'dept_head' || user.role === 'admin') && !sameModel;
  const top = p.ranking[0];
  const maxContribution = Math.max(...p.evidence.map((e) => e.contribution), 1e-9);
  const compounds = [...new Set(p.tokens.filter((t) => t.includes('_')))];

  $('#main').innerHTML = `
    <div class="page-head">
      <div>
        <h1>Classification results</h1>
        <p>1 document · Review predictions and the words behind them.</p>
      </div>
      <div class="row">
        ${canReclassify ? `<button class="btn btn--ghost" id="reclassify">Re-classify with v${esc(active)}</button>` : ''}
        ${canReview ? `<a class="btn btn--primary" href="feedback.html?id=${encodeURIComponent(doc.id)}">Routing feedback</a>` : ''}
      </div>
    </div>

    ${!sameModel ? `<div class="notice notice--warn" style="margin-bottom:16px">Classified by model v${esc(p.modelVersion)}; the active model is v${esc(active)}.</div>` : ''}
    ${
      doc.status === 'reviewed'
        ? `<div class="notice ${doc.feedback.agreed ? 'notice--ok' : 'notice--warn'}" style="margin-bottom:16px">
      Routed to <strong>${esc(deptName(doc.feedback.primary))}</strong> by ${esc(doc.feedback.by)} on ${fmtDate(doc.feedback.at)}
      ${doc.feedback.agreed ? '(confirmed the model suggestion)' : '(reviewer changed the model suggestion)'}.</div>`
        : ''
    }

    <div class="grid-2">
      <div class="stack">
        <article class="card">
          <div class="row"><span class="eyebrow">Document preview</span><span class="spacer"></span>
            ${prev ? `<a class="link-btn" href="results.html?id=${encodeURIComponent(prev.id)}" aria-label="Previous document">‹ Newer</a>` : ''}
            <span class="muted small">${pos + 1} of ${ordered.length}</span>
            ${next ? `<a class="link-btn" href="results.html?id=${encodeURIComponent(next.id)}" aria-label="Next document">Older ›</a>` : ''}
          </div>
          <h2 class="doc-preview__title">${esc(doc.title)}</h2>
          <div class="doc-preview__meta">${esc(doc.id)} · ${esc(fileLabel(doc))} · ${fmtBytes(doc.size ?? 0)} · Vietnamese · submitted ${fmtDate(doc.submittedAt)} by ${esc(doc.submittedBy)}</div>
          <div class="doc-preview__body">${highlight(
            doc.text,
            p.evidence.map((e) => e.feature),
          )}</div>
          <p class="muted small" style="margin:12px 0 0">Bold blue words support the selected department.</p>
        </article>

        <article class="card">
          <div class="card__head"><h3>Text preprocessing</h3>
            <span class="card__sub">${p.tokenCount ?? p.tokens.length} tokens · ${p.featureCount} features · ${p.oov} unseen in training</span></div>
          <div class="steps"><span>Unicode NFC</span>→<span>Lowercase</span>→<span>Word segmentation</span>→
            <span class="${stopwordsOn ? '' : 'is-off'}">Stop-word removal</span>→<span>Bag of words${model.config.ngram > 1 ? ' + bigrams' : ''}</span></div>
          <div class="field__label">Compound words found by the segmenter</div>
          <div class="token-list">${
            compounds.length
              ? compounds
                  .slice(0, 24)
                  .map((t) => `<span class="token token--compound">${esc(t)}</span>`)
                  .join('')
              : '<span class="muted small">None</span>'
          }</div>
          <div class="field__label">Tokens</div>
          <div class="token-list">${p.tokens
            .slice(0, 60)
            .map(
              (t) =>
                `<span class="token ${t.includes('_') ? 'token--compound' : ''}">${esc(t === 'wzjwz' ? '‹name›' : t)}</span>`,
            )
            .join(
              '',
            )}${p.tokens.length > 60 ? `<span class="muted small">+${p.tokens.length - 60} more</span>` : ''}</div>
          <div class="field__label">Removed stop words</div>
          ${
            stopwordsOn
              ? `<div class="token-list">${
                  p.removed.length
                    ? p.removed
                        .slice(0, 40)
                        .map((t) => `<span class="token token--removed">${esc(t)}</span>`)
                        .join('')
                    : '<span class="muted small">None in this document</span>'
                }</div>`
              : `<p class="muted small">Stop-word removal is switched off in model v${esc(p.modelVersion)}: on the validation split it lowered macro-F1 (0.700 vs 0.712), because short feedback sentences lose useful words. A Data Scientist can train a version with it switched on.</p>`
          }
        </article>
      </div>

      <div class="stack">
        <article class="card">
          <div class="card__head"><h3>Prediction</h3><span class="card__sub">${p.ranking.length} departments · Review each result independently</span></div>
          <ul class="pred-list">
            ${p.ranking
              .map(
                (r, i) => `<li class="pred-row ${i === 0 ? 'is-top' : ''}">
              <span class="pred-row__name">${esc(deptName(r.label))}<small>${esc(deptByKeySafe(r.label).nameVi)}</small></span>
              <span class="pred-row__pct">${prob(r.probability)}</span>
              ${canReview ? `<button class="link-btn" data-review="${esc(r.label)}">Review</button>` : '<span></span>'}
            </li>`,
              )
              .join('')}
          </ul>
          ${reviewsHtml(doc)}
        </article>

        <article class="card">
          <div class="card__head"><h3>Why this department?</h3></div>
          <div class="suggested" style="margin:-6px 0 8px">${esc(deptName(top.label))}</div>
          ${
            p.evidence.length
              ? `<ul class="contrib">${p.evidence
                  .map(
                    (e) => `<li>
              <div class="contrib__row"><span>${esc(showFeature(e.feature))}${e.count > 1 ? ` <span class="muted">×${e.count}</span>` : ''}</span><span class="contrib__val">+${e.contribution.toFixed(2)}</span></div>
              <div class="contrib__bar" style="width:${((e.contribution / maxContribution) * 100).toFixed(1)}%"></div></li>`,
                  )
                  .join('')}</ul>`
              : '<p class="muted small">No single word strongly favours this department; the decision comes from the class prior and many weak signals.</p>'
          }
          <p class="muted small" style="margin:10px 0 0">Positive log-score contribution vs ${esc(deptName(p.versus))}: n(w)·[log P(w|top) − log P(w|runner-up)]. Values are log-odds, not percentage points.</p>
        </article>
      </div>
    </div>
    <p class="muted small" style="margin-top:16px">Multinomial Naive Bayes v${esc(p.modelVersion)} · classified ${fmtDate(p.classifiedAt)} · confidence calibrated with temperature scaling.</p>`;

  $$('[data-review]').forEach((btn) => btn.addEventListener('click', () => openReview(doc, btn.dataset.review)));
  $('#reclassify')?.addEventListener('click', async () => {
    const updated = await reclassify(doc.id);
    toast(`Re-classified with model v${updated.prediction.modelVersion}.`, 'success');
    render(
      updated,
      ordered.map((d) => (d.id === updated.id ? updated : d)),
      model,
    );
  });
}

function fileLabel(doc) {
  if (doc.fileName) {
    const ext = doc.fileName.split('.').pop();
    return ext && ext !== doc.fileName ? ext.toUpperCase() : 'TXT';
  }
  return 'Text';
}

function reviewsHtml(doc) {
  if (!doc.reviews?.length) return '';
  return `<div style="margin-top:12px"><div class="field__label">Prediction reviews</div>
    <ul class="pred-list">${doc.reviews
      .map(
        (r) => `<li class="small" style="padding:6px 0;border-bottom:1px solid var(--border)">
      <span class="pill ${r.verdict === 'correct' ? 'pill--green' : r.verdict === 'related' ? 'pill--blue' : 'pill--red'}">${esc(r.verdict)}</span>
      <strong>${esc(deptName(r.label))}</strong>${r.correctDept && r.verdict === 'incorrect' ? ` → ${esc(deptName(r.correctDept))}` : ''}
      <span class="muted">· ${esc(r.by)} · ${fmtDate(r.at)}</span>${r.note ? `<div class="muted">${esc(r.note)}</div>` : ''}</li>`,
      )
      .join('')}</ul></div>`;
}

function openReview(doc, label) {
  const probability = doc.prediction.ranking.find((r) => r.label === label)?.probability ?? 0;
  const { root, result } = modal({
    title: `Review: ${deptName(label)} (${prob(probability)})`,
    body: `<p class="muted small">Is <strong>${esc(deptName(label))}</strong> a correct department for “${esc(doc.title)}”?</p>
      <div class="field"><span class="field__label">Verdict</span>
        <label class="check"><input type="radio" name="verdict" value="correct" checked /> Correct — this department is responsible</label>
        <label class="check"><input type="radio" name="verdict" value="related" /> Related — should be informed, not responsible</label>
        <label class="check"><input type="radio" name="verdict" value="incorrect" /> Incorrect</label></div>
      <div class="field"><label for="rv-dept">Department</label>
        <select class="select" id="rv-dept">${DEPARTMENTS.map((d) => `<option value="${d.key}" ${d.key === label ? 'selected' : ''}>${esc(d.nameEn)}</option>`).join('')}</select>
        <small>For “Incorrect”, choose the department that should handle it.</small></div>
      <div class="field"><label for="rv-note">Note (optional)</label><textarea class="textarea" id="rv-note" rows="3" maxlength="500"></textarea></div>`,
    actions: [
      { label: 'Cancel', value: null },
      { label: 'Save review', kind: 'primary', value: 'save' },
    ],
  });
  result.then((v) => {
    if (v !== 'save') return;
    const fresh = getDocument(doc.id);
    const review = {
      label,
      probability,
      verdict: root.querySelector('input[name="verdict"]:checked').value,
      correctDept: root.querySelector('#rv-dept').value,
      note: root.querySelector('#rv-note').value.trim(),
      by: user.email,
      at: new Date().toISOString(),
    };
    fresh.reviews = [review, ...(fresh.reviews ?? []).filter((r) => !(r.label === label && r.by === user.email))];
    upsertDocument(fresh);
    audit('prediction.reviewed', { id: doc.id, label, verdict: review.verdict });
    toast('Review saved. Use Routing feedback to set the final department.', 'success');
    loadActiveModel().then((model) => render(fresh, sortByDate(getDocuments()), model));
  });
}
