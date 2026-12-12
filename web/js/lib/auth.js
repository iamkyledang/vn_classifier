/**
 * Client-side demo authentication and role-based page access (FR-10).
 *
 * NOTE: a static site cannot keep secrets; this protects the demo flow, not data.
 * A production deployment would verify credentials and roles on a server.
 */
import { NAV, ROLES, SEED_USERS } from '../config.js';
import { hashPassword } from './sha256.js';
import { store } from './store.js';
import { audit } from './audit.js';

export function getUsers() {
  let users = store.get('users');
  if (!Array.isArray(users) || !users.length) {
    users = SEED_USERS.map((u) => ({ ...u, active: true, createdAt: '2026-11-01T08:00:00', lastLogin: null }));
    store.set('users', users);
  }
  return users;
}

export const saveUsers = (users) => store.set('users', users);

export function currentUser() {
  const session = store.get('session');
  if (!session) return null;
  const user = getUsers().find((u) => u.id === session.userId && u.active);
  return user ?? null;
}

export function login(email, password) {
  const users = getUsers();
  const normalized = String(email).trim().toLowerCase();
  const user = users.find((u) => u.email.toLowerCase() === normalized);
  if (!user || user.passwordHash !== hashPassword(normalized, password)) {
    audit('auth.failed', { email: normalized });
    return { ok: false, error: 'Incorrect email or password.' };
  }
  if (!user.active) {
    audit('auth.blocked', { email: normalized });
    return { ok: false, error: 'This account is disabled. Contact the administrator.' };
  }
  user.lastLogin = new Date().toISOString();
  saveUsers(users);
  store.set('session', { userId: user.id, at: user.lastLogin });
  audit('auth.login', { email: normalized }, user);
  return { ok: true, user };
}

export function logout() {
  const user = currentUser();
  if (user) audit('auth.logout', {}, user);
  store.remove('session');
  window.location.href = 'index.html';
}

export const homeFor = (user) => ROLES[user.role]?.home ?? 'index.html';

export function canOpen(user, pageId) {
  const item = NAV.find((n) => n.id === pageId);
  return Boolean(item && item.roles.includes(user.role));
}

/**
 * Guard a page: redirects to the login page without a session, or to the
 * role's home page when the role may not open this page.
 */
export function requireRole(pageId) {
  const user = currentUser();
  if (!user) {
    const next = encodeURIComponent(window.location.pathname.split('/').pop() + window.location.search);
    window.location.replace(`index.html?next=${next}`);
    return null;
  }
  if (!canOpen(user, pageId)) {
    window.location.replace(`${homeFor(user)}?denied=${pageId}`);
    return null;
  }
  return user;
}
