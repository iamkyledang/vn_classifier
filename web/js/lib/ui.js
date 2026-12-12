/** Small DOM / formatting helpers shared by all pages. */
import { deptByKey } from '../config.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export const pct = (v, digits = 0) => `${(v * 100).toFixed(digits)}%`;
/** Probability for display: never shows a misleading 0% or 100%. */
export const prob = (p) => (p < 0.001 ? '<0.1%' : p > 0.999 ? '>99.9%' : pct(p, p < 0.01 || p > 0.99 ? 1 : 0));
export const num = (v, digits = 3) => Number(v).toFixed(digits);
export const fmtBytes = (n) =>
  n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`;

export function fmtDate(iso, withTime = true) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const opts = { day: '2-digit', month: 'short', year: 'numeric' };
  if (withTime) Object.assign(opts, { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleString('en-GB', opts);
}

export const deptName = (key) => deptByKey(key)?.nameEn ?? key ?? '—';
export const deptCode = (key) => deptByKey(key)?.code ?? '?';

export const params = () => new URLSearchParams(window.location.search);

/** Create an element from an HTML string. */
export function html(markup) {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild;
}

export function confidenceBar(value) {
  const level = value >= 0.8 ? 'high' : value >= 0.5 ? 'mid' : 'low';
  return `<div class="conf conf--${level}" title="Model confidence ${pct(value, 1)}">
    <span class="conf__label">${pct(value)} confidence</span>
    <span class="conf__track"><span class="conf__fill" style="width:${(value * 100).toFixed(1)}%"></span></span>
  </div>`;
}

// ------------------------------------------------------------------ toasts
export function toast(message, type = 'info', ms = 3200) {
  let host = $('#toasts');
  if (!host) {
    host = html('<div id="toasts" class="toasts" role="status" aria-live="polite"></div>');
    document.body.append(host);
  }
  const node = html(`<div class="toast toast--${type}">${esc(message)}</div>`);
  host.append(node);
  setTimeout(() => {
    node.classList.add('toast--out');
    setTimeout(() => node.remove(), 300);
  }, ms);
}

// ------------------------------------------------------------------ modal
/**
 * Open a modal dialog.
 * @param {{title: string, body: string|Node, actions?: {label: string, kind?: string, value?: any, close?: boolean}[], wide?: boolean}} opts
 * @returns {{root: HTMLElement, close: Function, result: Promise<any>}}
 */
export function modal({ title, body, actions = [{ label: 'Close', value: null }], wide = false }) {
  const root = html(`<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="modal__backdrop" data-close></div>
    <div class="modal__panel ${wide ? 'modal__panel--wide' : ''}">
      <header class="modal__head"><h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Close dialog">✕</button></header>
      <div class="modal__body"></div>
      <footer class="modal__foot"></footer>
    </div></div>`);
  const bodyEl = $('.modal__body', root);
  if (typeof body === 'string') bodyEl.innerHTML = body;
  else bodyEl.append(body);
  let resolve;
  const result = new Promise((r) => {
    resolve = r;
  });
  const close = (value = null) => {
    root.remove();
    document.removeEventListener('keydown', onKey);
    resolve(value);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close(null);
  };
  document.addEventListener('keydown', onKey);
  $$('[data-close]', root).forEach((b) => b.addEventListener('click', () => close(null)));
  const foot = $('.modal__foot', root);
  actions.forEach((a) => {
    const btn = html(
      `<button class="btn ${a.kind === 'primary' ? 'btn--primary' : a.kind === 'danger' ? 'btn--danger' : 'btn--ghost'}">${esc(a.label)}</button>`,
    );
    btn.addEventListener('click', () => {
      if (a.onClick) {
        const keepOpen = a.onClick(root) === false;
        if (keepOpen) return;
      }
      close(a.value ?? null);
    });
    foot.append(btn);
  });
  document.body.append(root);
  ($('input, select, textarea, button.btn--primary', bodyEl) || $('.modal__foot .btn', root))?.focus();
  return { root, close, result };
}

export function confirmDialog(title, message, { confirm = 'Confirm', danger = false } = {}) {
  return modal({
    title,
    body: `<p>${esc(message)}</p>`,
    actions: [
      { label: 'Cancel', value: false },
      { label: confirm, kind: danger ? 'danger' : 'primary', value: true },
    ],
  }).result;
}

/** Trigger a client-side file download. */
export function download(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = html(`<a href="${url}" download="${esc(filename)}"></a>`);
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Wrap evidence words found in `text` with <mark>. Features may be compounds
 * ("thiết_bị") or bigrams ("phòng máy"); syllables may be separated by any
 * whitespace in the original text. Matching ignores case.
 */
export function highlight(text, features) {
  const safe = String(text ?? '').normalize('NFC');
  const patterns = [...new Set(features)]
    .filter((f) => f && f !== 'wzjwz')
    .sort((a, b) => b.length - a.length)
    .map((f) =>
      f
        .split(/[_ ]/)
        .map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        .join('\\s+'),
    );
  if (!patterns.length) return esc(safe);
  const re = new RegExp(`(?<!\\p{L})(${patterns.join('|')})(?!\\p{L})`, 'giu');
  let out = '';
  let last = 0;
  for (const m of safe.matchAll(re)) {
    out += esc(safe.slice(last, m.index)) + `<mark class="kw">${esc(m[0])}</mark>`;
    last = m.index + m[0].length;
  }
  return out + esc(safe.slice(last));
}

/** Display form of a model feature: "thiết_bị" → "thiết bị", bigram "a b" → "a · b". */
export const showFeature = (f) => (f === 'wzjwz' ? '‹name›' : f.replace(/ /g, ' · ').replace(/_/g, ' '));
