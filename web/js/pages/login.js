import { currentUser, getUsers, homeFor, login } from '../lib/auth.js';
import { $, params } from '../lib/ui.js';

const existing = currentUser();
if (existing) window.location.replace(homeFor(existing));

getUsers(); // seed the user table on first visit

$('#login-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = $('#email').value;
  const password = $('#password').value;
  if (!email || !password) {
    $('#login-error').textContent = 'Enter your email and password.';
    return;
  }
  const res = login(email, password);
  if (!res.ok) {
    $('#login-error').textContent = res.error;
    return;
  }
  const next = params().get('next');
  // Only follow same-folder relative pages (no open redirects).
  const safeNext = next && /^[a-z]+\.html(\?[\w=&%-]*)?$/i.test(next) ? next : null;
  window.location.href = safeNext ?? homeFor(res.user);
});

// The button starts disabled so the form cannot be submitted natively (which would put the
// password in the URL) before this handler is attached.
$('#login-btn').disabled = false;
