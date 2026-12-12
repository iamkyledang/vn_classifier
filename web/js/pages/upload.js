/** Upload document (FR-03) → classify (FR-04) → open results (FR-05). */
import { requireRole } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { classify, ensureSeeded, getDocuments, newDocumentId, sortByDate, upsertDocument } from '../lib/documents.js';
import { ACCEPT, extractText, kindOf } from '../lib/extract.js';
import { renderShell } from '../lib/layout.js';
import { loadActiveModel } from '../lib/model-service.js';
import { $, confidenceBar, deptName, esc, fmtBytes, toast } from '../lib/ui.js';

const user = requireRole('upload');
if (user) {
  renderShell(user, 'upload');
  init();
}

async function init() {
  const main = $('#main');
  main.innerHTML = `
    <div class="page-head"><div>
      <h1><span class="crumb">VN-Classifier ›</span> Upload document</h1>
      <p>Add one Vietnamese document for classification. Text is extracted and classified in your browser.</p>
    </div></div>

    <section class="dropzone" id="drop">
      <span class="dropzone__icon" aria-hidden="true">↑</span>
      <strong>Drop a document here</strong>
      <span class="muted small">PDF, DOCX, TXT or scanned image · Maximum 15 MB</span>
      <div class="row" style="justify-content:center">
        <label class="btn btn--primary" for="file">Choose file</label>
        <button class="btn btn--ghost" id="paste-btn" type="button">Paste text instead</button>
      </div>
      <input id="file" type="file" accept="${ACCEPT}" class="sr-only" />
    </section>

    <section class="card" id="status-card" hidden style="margin-top:16px">
      <div class="row"><strong id="status-text">Reading file…</strong><span class="spacer"></span><span class="muted small" id="status-file"></span></div>
      <div class="progress progress--indeterminate" id="progress" style="margin-top:10px"><div class="progress__bar"></div></div>
    </section>

    <form class="card" id="review" hidden style="margin-top:16px">
      <div class="card__head"><h2>Review extracted text</h2><span class="card__sub" id="method"></span></div>
      <div class="field"><label for="title">Title</label><input class="input" id="title" required maxlength="160" /></div>
      <div class="field"><label for="text">Document text</label>
        <textarea class="textarea" id="text" rows="9" required></textarea>
        <small id="text-stats"></small></div>
      <div class="row"><button class="btn btn--primary" type="submit" id="classify-btn">Classify document</button>
        <button class="btn btn--ghost" type="button" id="cancel">Cancel</button></div>
    </form>

    <h2 style="font-size:15px;margin:24px 0 12px">Recently added</h2>
    <div class="doc-list" id="recent"></div>`;

  // Load the model in the background so files can be chosen and read straight away;
  // only classification has to wait for it.
  const ready = Promise.all([loadActiveModel(), ensureSeeded()]);
  ready.then(renderRecent, (err) => toast(`Could not load the model: ${err.message}`, 'error', 8000));

  let fileMeta = null;
  const drop = $('#drop');
  const showReview = (title, text, method) => {
    $('#title').value = title;
    $('#text').value = text;
    $('#method').textContent = method;
    $('#review').hidden = false;
    $('#status-card').hidden = true;
    updateStats();
    $('#text').focus();
  };
  const updateStats = () => {
    const t = $('#text').value;
    $('#text-stats').textContent = `${t.trim() ? t.trim().split(/\s+/).length : 0} words · ${t.length} characters`;
  };
  $('#text').addEventListener('input', updateStats);

  async function handleFile(file) {
    if (!file) return;
    if (!kindOf(file)) {
      toast('Unsupported file type. Use PDF, DOCX, TXT or an image.', 'error');
      return;
    }
    fileMeta = { name: file.name, type: file.type || kindOf(file), size: file.size };
    $('#review').hidden = true;
    $('#status-card').hidden = false;
    $('#status-file').textContent = `${file.name} · ${fmtBytes(file.size)}`;
    const bar = $('#progress');
    try {
      const res = await extractText(file, (msg, p) => {
        $('#status-text').textContent = msg;
        if (typeof p === 'number') {
          bar.classList.remove('progress--indeterminate');
          bar.firstElementChild.style.width = `${Math.round(p * 100)}%`;
        }
      });
      if (!res.text.trim()) throw new Error('No text could be extracted from this file.');
      showReview(
        file.name.replace(/\.[^.]+$/, ''),
        res.text,
        `${res.method}${res.pages ? ` · ${res.pages} page(s)` : ''}`,
      );
    } catch (err) {
      $('#status-card').hidden = true;
      toast(err.message, 'error', 5000);
    }
  }

  $('#file').addEventListener('change', (e) => handleFile(e.target.files[0]));
  ['dragenter', 'dragover'].forEach((ev) =>
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.add('is-over');
    }),
  );
  ['dragleave', 'drop'].forEach((ev) =>
    drop.addEventListener(ev, (e) => {
      e.preventDefault();
      drop.classList.remove('is-over');
    }),
  );
  drop.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));
  $('#paste-btn').addEventListener('click', () => {
    fileMeta = null;
    showReview('', '', 'Pasted text');
    $('#title').focus();
  });
  $('#cancel').addEventListener('click', () => {
    $('#review').hidden = true;
    $('#file').value = '';
  });

  $('#review').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = $('#title').value.trim();
    const text = $('#text').value.trim();
    if (!title || !text) {
      toast('Title and text are required.', 'warn');
      return;
    }
    const btn = $('#classify-btn');
    btn.disabled = true;
    btn.textContent = 'Loading model…';
    let model;
    try {
      [model] = await ready;
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Classify document';
      toast(`Could not load the model: ${err.message}`, 'error', 8000);
      return;
    }
    const doc = {
      id: newDocumentId(),
      title,
      text,
      source: fileMeta ? 'Upload' : 'Pasted text',
      fileName: fileMeta?.name ?? null,
      fileType: fileMeta?.type ?? 'text/plain',
      size: fileMeta?.size ?? new Blob([text]).size,
      submittedBy: user.email,
      submittedAt: new Date().toISOString(),
      prediction: classify(model, text),
      status: 'pending',
      reviews: [],
      feedback: null,
    };
    upsertDocument(doc);
    audit('document.uploaded', { id: doc.id, label: doc.prediction.label, confidence: doc.prediction.confidence });
    window.location.href = `results.html?id=${encodeURIComponent(doc.id)}`;
  });
}

function renderRecent() {
  const recent = sortByDate(
    getDocuments().filter((d) => d.source !== 'Student course survey (UIT-VSFC test split)'),
  ).slice(0, 3);
  const list = recent.length ? recent : sortByDate(getDocuments()).slice(0, 2);
  $('#recent').innerHTML =
    list
      .map(
        (d) => `<a class="doc-card" href="results.html?id=${encodeURIComponent(d.id)}">
        <div><div class="doc-card__title">${esc(d.title)}</div>
          <div class="doc-card__text">${esc(d.text)}</div>
          <div class="doc-card__meta"><span class="suggested">Suggested: ${esc(deptName(d.prediction.label))}</span></div></div>
        ${confidenceBar(d.prediction.confidence)}</a>`,
      )
      .join('') || '<div class="card empty">Nothing uploaded yet.</div>';
}
