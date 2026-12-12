/** Append-only audit log (latest 500 entries) shown in the Admin console. */
import { store } from './store.js';

const MAX = 500;

export function audit(action, details = {}, user = null) {
  let actor = user;
  if (!actor) {
    const session = store.get('session');
    const users = store.get('users', []);
    actor = session ? users.find((u) => u.id === session.userId) : null;
  }
  const log = store.get('audit', []);
  log.unshift({
    at: new Date().toISOString(),
    action,
    actor: actor ? actor.email : 'anonymous',
    role: actor ? actor.role : null,
    details,
  });
  store.set('audit', log.slice(0, MAX));
}

export const getAudit = () => store.get('audit', []);
