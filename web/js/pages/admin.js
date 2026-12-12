/** Administration — users (FR-10), documents (FR-12), audit log and demo data. */
import { DEPARTMENTS, ROLES } from '../config.js';
import { getUsers, requireRole, saveUsers } from '../lib/auth.js';
import { audit, getAudit } from '../lib/audit.js';
import {
  ensureSeeded,
  getDocument,
  getDocuments,
  reclassify,
  removeDocument,
  sortByDate,
  upsertDocument,
} from '../lib/documents.js';
import { renderShell } from '../lib/layout.js';
import { getModelRegistry } from '../lib/model-service.js';
import { hashPassword } from '../lib/sha256.js';
import { modelStore, store } from '../lib/store.js';
import { $, $$, confirmDialog, deptName, esc, fmtBytes, fmtDate, modal, pct, toast } from '../lib/ui.js';

const user = requireRole('admin');
const TABS = [
  ['users', 'Users'],
  ['documents', 'Documents'],
  ['audit', 'Audit log'],
  ['system', 'System'],
];
let tab = 'users';

if (user) {
  renderShell(user, 'admin');
  init();
}

async function init() {
  await ensureSeeded();
  tab = new URLSearchParams(window.location.hash.slice(1)).get('tab') ?? 'users';
  $('#main').innerHTML = `
    <div class="page-head"><div><h1>Administration</h1><p>Manage accounts, documents and system data.</p></div></div>
    <div class="tabs" role="tablist">${TABS.map(([id, label]) => `<button class="tab" role="tab" data-tab="${id}" aria-selected="${id === tab}">${label}</button>`).join('')}</div>
    <div id="panel"></div>`;
  $$('[data-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      tab = b.dataset.tab;
      window.location.hash = `tab=${tab}`;
      $$('[data-tab]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
      renderPanel();
    }),
  );
  renderPanel();
}

function renderPanel() {
  ({ users: renderUsers, documents: renderDocuments, audit: renderAudit, system: renderSystem })[tab]?.();
}

// ------------------------------------------------------------------ users
function renderUsers() {
  const users = getUsers();
  $('#panel').innerHTML = `<section class="card">
    <div class="card__head"><h3>Users (${users.length})</h3><button class="btn btn--primary btn--sm" id="add-user">Add user</button></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Status</th><th>Last sign-in</th><th></th></tr></thead>
    <tbody>${users
      .map(
        (u) => `<tr>
      <td><strong>${esc(u.name)}</strong></td><td>${esc(u.email)}</td><td>${esc(ROLES[u.role].label)}</td>
      <td>${u.department ? esc(deptName(u.department)) : '<span class="muted">—</span>'}</td>
      <td>${u.active ? '<span class="pill pill--green">Active</span>' : '<span class="pill pill--red">Disabled</span>'}</td>
      <td class="small">${fmtDate(u.lastLogin)}</td>
      <td class="num" style="white-space:nowrap">
        <button class="link-btn" data-edit="${esc(u.id)}">Edit</button> ·
        <button class="link-btn" data-reset="${esc(u.id)}">Reset password</button>
        ${
          u.id === user.id
            ? ''
            : ` · <button class="link-btn" data-toggle="${esc(u.id)}">${u.active ? 'Disable' : 'Enable'}</button> ·
        <button class="link-btn link-btn--danger" data-del="${esc(u.id)}">Delete</button>`
        }
      </td></tr>`,
      )
      .join('')}</tbody></table></div></section>`;

  $('#add-user').addEventListener('click', () => editUser(null));
  $$('[data-edit]').forEach((b) => b.addEventListener('click', () => editUser(b.dataset.edit)));
  $$('[data-reset]').forEach((b) => b.addEventListener('click', () => resetPassword(b.dataset.reset)));
  $$('[data-toggle]').forEach((b) =>
    b.addEventListener('click', () => {
      const list = getUsers();
      const u = list.find((x) => x.id === b.dataset.toggle);
      u.active = !u.active;
      saveUsers(list);
      audit(u.active ? 'user.enabled' : 'user.disabled', { email: u.email });
      renderUsers();
    }),
  );
  $$('[data-del]').forEach((b) =>
    b.addEventListener('click', async () => {
      const u = getUsers().find((x) => x.id === b.dataset.del);
      if (!(await confirmDialog('Delete user', `Delete ${u.email}?`, { confirm: 'Delete', danger: true }))) return;
      saveUsers(getUsers().filter((x) => x.id !== u.id));
      audit('user.deleted', { email: u.email });
      renderUsers();
    }),
  );
}

function userForm(u) {
  return `<div class="field"><label for="u-name">Full name</label><input class="input" id="u-name" value="${esc(u?.name ?? '')}" required /></div>
    <div class="field"><label for="u-email">Email</label><input class="input" id="u-email" type="email" value="${esc(u?.email ?? '')}" ${u ? 'disabled' : ''} required /></div>
    <div class="field"><label for="u-role">Role</label><select class="select" id="u-role">${Object.entries(ROLES)
      .map(([k, r]) => `<option value="${k}" ${u?.role === k ? 'selected' : ''}>${esc(r.label)}</option>`)
      .join('')}</select></div>
    <div class="field"><label for="u-dept">Department (Department Heads)</label><select class="select" id="u-dept"><option value="">—</option>${DEPARTMENTS.map((d) => `<option value="${d.key}" ${u?.department === d.key ? 'selected' : ''}>${esc(d.nameEn)}</option>`).join('')}</select></div>
    ${u ? '' : '<div class="field"><label for="u-pass">Initial password</label><input class="input" id="u-pass" type="text" minlength="8" placeholder="At least 8 characters" /></div>'}
    <div class="form-error" id="u-err"></div>`;
}

function editUser(id) {
  const existing = id ? getUsers().find((u) => u.id === id) : null;
  modal({
    title: existing ? `Edit ${existing.email}` : 'Add user',
    body: userForm(existing),
    actions: [
      { label: 'Cancel' },
      {
        label: existing ? 'Save' : 'Create user',
        kind: 'primary',
        onClick: (root) => {
          const name = $('#u-name', root).value.trim();
          const role = $('#u-role', root).value;
          const department = $('#u-dept', root).value || null;
          const err = (m) => {
            $('#u-err', root).textContent = m;
            return false;
          };
          if (!name) return err('Name is required.');
          if (role === 'dept_head' && !department) return err('Department Heads need a department.');
          const list = getUsers();
          if (existing) {
            Object.assign(
              list.find((u) => u.id === id),
              { name, role, department: role === 'dept_head' ? department : null },
            );
            saveUsers(list);
            audit('user.updated', { email: existing.email, role });
          } else {
            const email = $('#u-email', root).value.trim().toLowerCase();
            const pass = $('#u-pass', root).value;
            if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err('Enter a valid email.');
            if (list.some((u) => u.email === email)) return err('This email already exists.');
            if (pass.length < 8) return err('Password must have at least 8 characters.');
            list.push({
              id: `u-${Date.now().toString(36)}`,
              name,
              email,
              role,
              department: role === 'dept_head' ? department : null,
              passwordHash: hashPassword(email, pass),
              active: true,
              createdAt: new Date().toISOString(),
              lastLogin: null,
            });
            saveUsers(list);
            audit('user.created', { email, role });
          }
          toast('User saved.', 'success');
          renderUsers();
          return true;
        },
      },
    ],
  });
}

function resetPassword(id) {
  const u = getUsers().find((x) => x.id === id);
  modal({
    title: `Reset password · ${u.email}`,
    body: '<div class="field"><label for="np">New password</label><input class="input" id="np" type="text" minlength="8" /></div><div class="form-error" id="np-err"></div>',
    actions: [
      { label: 'Cancel' },
      {
        label: 'Reset',
        kind: 'primary',
        onClick: (root) => {
          const pass = $('#np', root).value;
          if (pass.length < 8) {
            $('#np-err', root).textContent = 'Password must have at least 8 characters.';
            return false;
          }
          const list = getUsers();
          list.find((x) => x.id === id).passwordHash = hashPassword(u.email, pass);
          saveUsers(list);
          audit('user.password_reset', { email: u.email });
          toast('Password updated.', 'success');
          return true;
        },
      },
    ],
  });
}

// ------------------------------------------------------------------ documents
function renderDocuments() {
  const docs = sortByDate(getDocuments());
  $('#panel').innerHTML = `<section class="card">
    <div class="card__head"><h3>Documents (${docs.length})</h3>
      <input class="input select--inline" id="doc-q" type="search" placeholder="Search" style="color:var(--text);max-width:240px" /></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Title</th><th>Suggested</th><th class="num">Confidence</th><th>Status</th><th>Final department</th><th>Submitted</th><th></th></tr></thead>
    <tbody id="doc-rows"></tbody></table></div></section>`;
  const rows = (q) =>
    docs
      .filter((d) => !q || `${d.id} ${d.title} ${d.text}`.toLowerCase().includes(q))
      .map(
        (
          d,
        ) => `<tr><td class="small">${esc(d.id)}</td><td><a href="results.html?id=${encodeURIComponent(d.id)}">${esc(d.title)}</a></td>
        <td>${esc(deptName(d.prediction.label))}<div class="muted small">v${esc(d.prediction.modelVersion)}</div></td><td class="num">${pct(d.prediction.confidence)}</td>
        <td>${d.status === 'reviewed' ? '<span class="pill pill--green">Reviewed</span>' : '<span class="pill pill--blue">Pending</span>'}</td>
        <td>${d.feedback ? esc(deptName(d.feedback.primary)) : '<span class="muted">—</span>'}</td>
        <td class="small">${fmtDate(d.submittedAt)}<div class="muted">${esc(d.submittedBy)}</div></td>
        <td class="num" style="white-space:nowrap"><button class="link-btn" data-route="${esc(d.id)}">Edit routing</button> ·
          <button class="link-btn" data-reclass="${esc(d.id)}">Re-classify</button> ·
          <button class="link-btn link-btn--danger" data-deldoc="${esc(d.id)}">Delete</button></td></tr>`,
      )
      .join('') || '<tr><td colspan="8" class="empty">No documents.</td></tr>';
  const bind = () => {
    $$('[data-route]').forEach((b) => b.addEventListener('click', () => editRouting(b.dataset.route)));
    $$('[data-reclass]').forEach((b) =>
      b.addEventListener('click', async () => {
        const d = await reclassify(b.dataset.reclass);
        toast(`${d.id}: ${deptName(d.prediction.label)} (${pct(d.prediction.confidence)})`, 'success');
        renderDocuments();
      }),
    );
    $$('[data-deldoc]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (
          !(await confirmDialog('Delete document', `Delete ${b.dataset.deldoc}? This cannot be undone.`, {
            confirm: 'Delete',
            danger: true,
          }))
        )
          return;
        removeDocument(b.dataset.deldoc);
        audit('document.deleted', { id: b.dataset.deldoc });
        renderDocuments();
      }),
    );
  };
  $('#doc-rows').innerHTML = rows('');
  bind();
  $('#doc-q').addEventListener('input', (e) => {
    $('#doc-rows').innerHTML = rows(e.target.value.trim().toLowerCase());
    bind();
  });
}

function editRouting(id) {
  const d = getDocument(id);
  modal({
    title: `Edit routing · ${d.id}`,
    body: `<p class="small">${esc(d.title)}</p><div class="field"><label for="r-dept">Final department</label>
      <select class="select" id="r-dept">${DEPARTMENTS.map((x) => `<option value="${x.key}" ${(d.feedback?.primary ?? d.prediction.label) === x.key ? 'selected' : ''}>${esc(x.nameEn)}</option>`).join('')}</select></div>
      <div class="field"><label for="r-title">Title</label><input class="input" id="r-title" value="${esc(d.title)}" /></div>`,
    actions: [
      { label: 'Cancel' },
      {
        label: 'Save',
        kind: 'primary',
        onClick: (root) => {
          const fresh = getDocument(id);
          const primary = $('#r-dept', root).value;
          fresh.title = $('#r-title', root).value.trim() || fresh.title;
          fresh.feedback = {
            ...(fresh.feedback ?? { related: [], note: '' }),
            primary,
            by: user.email,
            at: new Date().toISOString(),
            agreed: primary === fresh.prediction.label,
            note: fresh.feedback?.note || 'Routing set by administrator.',
          };
          fresh.status = 'reviewed';
          upsertDocument(fresh);
          audit('document.routing_edited', { id, primary });
          renderDocuments();
          return true;
        },
      },
    ],
  });
}

// ------------------------------------------------------------------ audit & system
function renderAudit() {
  const log = getAudit();
  $('#panel').innerHTML =
    `<section class="card"><div class="card__head"><h3>Audit log</h3><span class="card__sub">Latest ${log.length} events (max 500)</span></div>
    <div class="table-wrap"><table class="table"><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Details</th></tr></thead>
    <tbody>${
      log
        .map(
          (
            e,
          ) => `<tr><td class="small" style="white-space:nowrap">${fmtDate(e.at)}</td><td class="small">${esc(e.actor)}</td>
      <td><span class="pill">${esc(e.action)}</span></td><td class="small muted">${esc(JSON.stringify(e.details))}</td></tr>`,
        )
        .join('') || '<tr><td colspan="4" class="empty">No events yet.</td></tr>'
    }</tbody></table></div></section>`;
}

function renderSystem() {
  const reg = getModelRegistry();
  $('#panel').innerHTML = `<section class="card"><div class="card__head"><h3>System</h3></div>
    <div class="table-wrap"><table class="table"><tbody>
      <tr><td>Active model</td><td>v${esc(reg.active)} ${reg.activeId === 'base' ? '(notebook)' : '(trained in browser)'}</td></tr>
      <tr><td>Model versions in this browser</td><td>${reg.custom.length + 1}</td></tr>
      <tr><td>Documents</td><td>${getDocuments().length}</td></tr>
      <tr><td>Persistent storage</td><td>${store.persistent ? 'localStorage + IndexedDB' : 'In-memory only (storage blocked)'}</td></tr>
      <tr><td>Local data size</td><td>${fmtBytes(store.usage())}</td></tr>
    </tbody></table></div>
    <div class="notice notice--warn" style="margin:14px 0">This is a static demo: all data lives in this browser only. Resetting restores the seeded queue, users and the notebook model.</div>
    <button class="btn btn--danger" id="reset">Reset demo data</button></section>`;
  $('#reset').addEventListener('click', async () => {
    if (
      !(await confirmDialog(
        'Reset demo data',
        'Delete all documents, feedback, users, audit events and browser-trained models?',
        { confirm: 'Reset', danger: true },
      ))
    )
      return;
    store.clearAll();
    await modelStore.clear();
    window.location.href = 'index.html';
  });
}
