/**
 * Application shell: top bar + role-aware sidebar (same on every page).
 */
import { APP, NAV, ROLES, deptByKey } from '../config.js';
import { logout } from './auth.js';
import { getModelRegistry } from './model-service.js';
import { $, esc, params, toast } from './ui.js';

export function renderShell(user, activeId) {
  const registry = getModelRegistry();
  const top = $('#topbar');
  const dept = user.department ? deptByKey(user.department) : null;
  top.innerHTML = `
    <a class="brand" href="${ROLES[user.role].home}" aria-label="${APP.name} home">
      <span class="brand__logo">VN</span>
      <span class="brand__text"><strong>${APP.name}</strong><small>${APP.tagline}</small></span>
    </a>
    <div class="topbar__right">
      <span class="topbar__version" title="Active model version">Model v${esc(registry.active)}</span>
      <div class="user-chip" title="${esc(user.email)}">
        <span class="user-chip__avatar">${esc(initials(user.name))}</span>
        <span class="user-chip__text"><strong>${esc(user.name)}</strong>
          <small>${esc(ROLES[user.role].label)}${dept ? ` · ${esc(dept.code)}` : ''}</small></span>
      </div>
      <button class="btn btn--ghost btn--sm" id="logout">Sign out</button>
    </div>`;
  $('#logout').addEventListener('click', logout);

  const items = NAV.filter((n) => n.roles.includes(user.role));
  let html = '<ul class="nav">';
  let section = null;
  for (const item of items) {
    if (item.section && item.section !== section) {
      section = item.section;
      html += `<li class="nav__section">${esc(section)}</li>`;
    }
    const active = item.id === activeId;
    html += `<li><a class="nav__link ${active ? 'is-active' : ''}" href="${item.href}" ${
      active ? 'aria-current="page"' : ''
    }>${esc(item.label)}</a></li>`;
  }
  html += '</ul><div class="sidebar__foot">Academic prototype · CO5119</div>';
  $('#sidebar').innerHTML = html;

  const denied = params().get('denied');
  if (denied) toast(`Your role (${ROLES[user.role].label}) cannot open that page.`, 'warn');
}

const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
