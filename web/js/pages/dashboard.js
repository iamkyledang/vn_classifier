/** Dashboard — document review queue (FR-01, FR-12 browse). */
import { DEPARTMENTS, ROLES } from '../config.js';
import { requireRole } from '../lib/auth.js';
import { ensureSeeded, sortByDate } from '../lib/documents.js';
import { renderShell } from '../lib/layout.js';
import { $, confidenceBar, deptName, esc, fmtDate } from '../lib/ui.js';
import { store } from '../lib/store.js';

const PAGE = 10;
const user = requireRole('dashboard');

if (user) {
  renderShell(user, 'dashboard');
  init();
}

async function init() {
  const main = $('#main');
  let docs;
  try {
    docs = await ensureSeeded();
  } catch (err) {
    main.innerHTML = `<div class="card notice notice--warn">Could not load data: ${esc(err.message)}.
      Serve the <code>web/</code> folder over HTTP (e.g. Live Server); opening the file directly is blocked by the browser.</div>`;
    return;
  }
  const saved = store.get(`dashFilters:${user.id}`, {});
  const state = {
    dept: saved.dept ?? 'all',
    status: saved.status ?? 'pending',
    q: '',
    shown: PAGE,
  };

  const deptOptions = [
    '<option value="all">All departments</option>',
    user.department ? `<option value="mine">My department (${esc(deptName(user.department))})</option>` : '',
    ...DEPARTMENTS.map((d) => `<option value="${d.key}">${esc(d.nameEn)}</option>`),
  ].join('');

  main.innerHTML = `
    <div class="page-head">
      <div>
        <h1><span class="crumb">VN-Classifier ›</span> Document review queue</h1>
        <p>A focused list of documents awaiting classification review${user.role === 'dept_head' ? '' : ` · read-only for ${esc(ROLES[user.role].label)}`}.</p>
      </div>
      ${user.role === 'dept_head' || user.role === 'admin' ? '<a class="btn btn--primary" href="upload.html">Upload document</a>' : ''}
    </div>
    <section class="card queue-summary">
      <span class="queue-summary__count" id="count">0</span>
      <span class="queue-summary__text"><strong id="count-label">documents awaiting review</strong><small>Sorted by submission time · newest first</small></span>
      <div class="filters">
        <label class="sr-only" for="f-q">Search</label>
        <input class="input select--inline" id="f-q" type="search" placeholder="Search title or text" style="color: var(--text)" />
        <label class="sr-only" for="f-status">Status</label>
        <select class="select select--inline" id="f-status">
          <option value="pending">Pending review</option>
          <option value="reviewed">Reviewed</option>
          <option value="all">All statuses</option>
        </select>
        <label class="sr-only" for="f-dept">Department</label>
        <select class="select select--inline" id="f-dept">${deptOptions}</select>
      </div>
    </section>
    <div class="doc-list" id="list"></div>
    <div class="row" style="margin-top: 14px">
      <span class="muted small" id="showing"></span><span class="spacer"></span>
      <button class="btn btn--ghost btn--sm" id="more" hidden>Show more</button>
    </div>`;

  $('#f-dept').value = state.dept;
  $('#f-status').value = state.status;

  const render = () => {
    store.set(`dashFilters:${user.id}`, { dept: state.dept, status: state.status });
    const dept = state.dept === 'mine' ? user.department : state.dept;
    const q = state.q.trim().toLowerCase();
    const filtered = sortByDate(docs).filter(
      (d) =>
        (state.status === 'all' || d.status === state.status) &&
        (dept === 'all' || (d.feedback?.primary ?? d.prediction.label) === dept) &&
        (!q || d.title.toLowerCase().includes(q) || d.text.toLowerCase().includes(q)),
    );
    $('#count').textContent = filtered.length;
    $('#count-label').textContent =
      state.status === 'pending'
        ? 'documents awaiting review'
        : state.status === 'reviewed'
          ? 'reviewed documents'
          : 'documents';
    const visible = filtered.slice(0, state.shown);
    $('#list').innerHTML = visible.length
      ? visible.map(card).join('')
      : '<div class="card empty">No documents match these filters.</div>';
    $('#showing').textContent = `Showing ${visible.length} of ${filtered.length} documents`;
    $('#more').hidden = visible.length >= filtered.length;
  };

  $('#f-dept').addEventListener('change', (e) => {
    state.dept = e.target.value;
    state.shown = PAGE;
    render();
  });
  $('#f-status').addEventListener('change', (e) => {
    state.status = e.target.value;
    state.shown = PAGE;
    render();
  });
  $('#f-q').addEventListener('input', (e) => {
    state.q = e.target.value;
    state.shown = PAGE;
    render();
  });
  $('#more').addEventListener('click', () => {
    state.shown += PAGE;
    render();
  });
  render();
}

function card(d) {
  const p = d.prediction;
  const status =
    d.status === 'reviewed'
      ? `<span class="pill ${d.feedback?.agreed ? 'pill--green' : 'pill--orange'}">${d.feedback?.agreed ? 'Confirmed' : 'Re-routed'} → ${esc(deptName(d.feedback?.primary))}</span>`
      : '<span class="pill pill--blue">Pending review</span>';
  return `<a class="doc-card" href="results.html?id=${encodeURIComponent(d.id)}">
    <div>
      <div class="doc-card__title">${esc(d.title)}</div>
      <div class="doc-card__text">${esc(d.text)}</div>
      <div class="doc-card__meta">
        <span class="suggested">Suggested: ${esc(deptName(p.label))}</span>
        ${status}
        <span class="muted">${esc(d.id)} · ${fmtDate(d.submittedAt)}</span>
      </div>
    </div>
    ${confidenceBar(p.confidence)}
  </a>`;
}
