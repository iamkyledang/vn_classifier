/** Classification feedback — final routing decision for one document (FR-06 extends FR-05). */
import { DEPARTMENTS, RELATED_UNITS } from '../config.js';
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { ensureSeeded, getDocument, sortByDate, upsertDocument } from '../lib/documents.js';
import { renderShell } from '../lib/layout.js';
import { $, $$, confidenceBar, deptName, esc, fmtDate, params, pct, toast } from '../lib/ui.js';

const user = requireRole('feedback');
if (user) {
  renderShell(user, 'feedback');
  init();
}

async function init() {
  const docs = await ensureSeeded();
  const id = params().get('id');
  if (!id) {
    renderPicker(docs);
    return;
  }
  const doc = getDocument(id);
  if (!doc) {
    $('#main').innerHTML =
      '<div class="card empty">Document not found. <a href="feedback.html">Choose another document</a></div>';
    return;
  }
  renderForm(doc);
}

function renderPicker(docs) {
  const pending = sortByDate(docs.filter((d) => d.status === 'pending'));
  const mine = pending.filter((d) => d.prediction.label === user.department);
  const list = [...mine, ...pending.filter((d) => d.prediction.label !== user.department)];
  $('#main').innerHTML = `
    <div class="page-head"><div>
      <h1><span class="crumb">VN-Classifier ›</span> Classification feedback</h1>
      <p>Choose a pending document to confirm its primary responsible department.${mine.length ? ` ${mine.length} are suggested for your department.` : ''}</p>
    </div></div>
    <div class="doc-list">${
      list.length
        ? list
            .map(
              (d) => `<a class="doc-card" href="feedback.html?id=${encodeURIComponent(d.id)}">
        <div><div class="doc-card__title">${esc(d.title)}</div><div class="doc-card__text">${esc(d.text)}</div>
        <div class="doc-card__meta"><span class="suggested">Suggested: ${esc(deptName(d.prediction.label))}</span>
        ${d.prediction.label === user.department ? '<span class="pill pill--blue">Your department</span>' : ''}</div></div>
        ${confidenceBar(d.prediction.confidence)}</a>`,
            )
            .join('')
        : '<div class="card empty">No documents are waiting for feedback.</div>'
    }</div>`;
}

function renderForm(doc) {
  const p = doc.prediction;
  const current = doc.feedback ?? { primary: p.label, related: [], note: '' };
  const relatedOptions = [...DEPARTMENTS.map((d) => d.nameEn), ...RELATED_UNITS];
  $('#main').innerHTML = `
    <div class="page-head"><div>
      <h1><span class="crumb">VN-Classifier ›</span> Classification feedback</h1>
      <p>Confirm one primary responsible department and related departments.</p>
    </div><a class="btn btn--ghost" href="results.html?id=${encodeURIComponent(doc.id)}">View results</a></div>

    <form class="card" id="form" novalidate>
      <div class="card" style="box-shadow:none;margin-bottom:18px">
        <div class="doc-card__title">${esc(doc.title)}</div>
        <div class="doc-card__text">${esc(doc.text)}</div>
        <div class="doc-card__meta"><span class="muted">Model suggestion:</span>
          <span class="suggested">${esc(deptName(p.label))} · ${pct(p.confidence)}</span>
          ${doc.feedback ? `<span class="pill pill--green">Last reviewed by ${esc(doc.feedback.by)} · ${fmtDate(doc.feedback.at)}</span>` : ''}</div>
      </div>

      <div class="field"><label for="primary">Primary responsible department</label>
        <select class="select" id="primary" style="color:var(--primary);font-weight:500">
          ${DEPARTMENTS.map((d) => `<option value="${d.key}" ${d.key === current.primary ? 'selected' : ''}>${esc(d.nameEn)} — ${esc(d.nameVi)}</option>`).join('')}
        </select>
        <small id="agree-hint"></small></div>

      <div class="field"><span class="field__label">Related departments</span>
        <small>Add departments when collaboration or notification is appropriate.</small>
        <div class="chips" id="related">${relatedOptions.map((name) => `<button type="button" class="chip" aria-pressed="${current.related.includes(name)}" data-name="${esc(name)}">${esc(name)}</button>`).join('')}</div></div>

      <div class="field"><label for="note">Reviewer note (optional)</label>
        <textarea class="textarea" id="note" rows="3" maxlength="800" placeholder="Why this routing?">${esc(current.note)}</textarea></div>

      <div class="row"><span class="muted small">Your decision is saved as a labelled example that Data Scientists can use for re-training.</span>
        <span class="spacer"></span><button class="btn btn--primary" type="submit">Submit feedback</button></div>
    </form>`;

  const primary = $('#primary');
  const hint = () => {
    const agrees = primary.value === p.label;
    $('#agree-hint').textContent = agrees
      ? 'Same as the model suggestion.'
      : `Changes the model suggestion (${deptName(p.label)}).`;
    const primaryName = deptName(primary.value);
    $$('#related .chip').forEach((c) => {
      const isPrimary = c.dataset.name === primaryName;
      c.disabled = isPrimary;
      if (isPrimary) c.setAttribute('aria-pressed', 'false');
    });
  };
  primary.addEventListener('change', hint);
  hint();
  $('#related').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip || chip.disabled) return;
    chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') === 'true' ? 'false' : 'true');
  });

  $('#form').addEventListener('submit', (e) => {
    e.preventDefault();
    const fresh = getDocument(doc.id);
    fresh.feedback = {
      primary: primary.value,
      related: $$('#related .chip[aria-pressed="true"]').map((c) => c.dataset.name),
      note: $('#note').value.trim(),
      by: user.email,
      at: new Date().toISOString(),
      agreed: primary.value === p.label,
      modelVersion: p.modelVersion,
    };
    fresh.status = 'reviewed';
    upsertDocument(fresh);
    audit('feedback.submitted', { id: doc.id, primary: fresh.feedback.primary, agreed: fresh.feedback.agreed });
    toast('Feedback submitted.', 'success');
    setTimeout(() => {
      window.location.href = 'dashboard.html';
    }, 600);
  });
}
