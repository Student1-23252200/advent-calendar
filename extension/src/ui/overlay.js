import { h, add, $ } from './dom.js';
import { t } from '../i18n.js';

/** Toast notifications with optional action (e.g. Undo). aria-live region. */
export function toast(message, { action, onAction, timeout = 4000, icon } = {}) {
  let region = $('#toast-region');
  if (!region) {
    region = h('div', { id: 'toast-region', class: 'toast-region', role: 'status', 'aria-live': 'polite' });
    document.body.append(region);
  }
  const el = h('div', { class: 'toast' }, icon ? h('span', { class: 'toast-icon', 'aria-hidden': 'true' }, icon) : null, h('span', { class: 'toast-msg' }, message));
  let timer;
  const close = () => {
    clearTimeout(timer);
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 250);
  };
  if (action) {
    el.append(
      h('button', { class: 'toast-action', type: 'button', onclick: () => { onAction?.(); close(); } }, action),
    );
  }
  region.append(el);
  timer = setTimeout(close, timeout);
  return close;
}

/**
 * Modal dialog built on <dialog>. Returns { el, body, close }.
 * Focus is trapped by the browser's modal dialog; Esc closes.
 */
export function openModal({ title, className = '', content, onClose, labelledBy } = {}) {
  const titleId = `m_${Math.random().toString(36).slice(2, 8)}`;
  const body = h('div', { class: 'modal-body' });
  const closeBtn = h('button', { class: 'modal-close', type: 'button', 'aria-label': t('close') }, '×');
  const dlg = h(
    'dialog',
    { class: `modal ${className}`, 'aria-labelledby': labelledBy || (title ? titleId : null) },
    h('div', { class: 'modal-card', tabindex: '-1', autofocus: true }, closeBtn, title ? h('h2', { id: titleId, class: 'modal-title' }, title) : null, body),
  );
  if (content) add(body, content);
  document.body.append(dlg);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    dlg.classList.add('closing');
    setTimeout(() => {
      if (dlg.open) dlg.close();
      dlg.remove();
      onClose?.();
    }, 180);
  };
  closeBtn.addEventListener('click', close);
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) close();
  });
  dlg.showModal();
  return { el: dlg, body, close, closeBtn };
}

/** Promise-based confirm dialog. */
export function confirmDialog({ title, message, confirmText, cancelText, danger = false, requireWord }) {
  return new Promise((resolve) => {
    let result = false;
    const input = requireWord ? h('input', { class: 'input', type: 'text', autocomplete: 'off', 'aria-label': requireWord }) : null;
    const ok = h('button', { class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`, type: 'button', disabled: Boolean(requireWord) }, confirmText);
    const cancel = h('button', { class: 'btn btn-ghost', type: 'button' }, cancelText);
    const m = openModal({
      title,
      className: 'modal-confirm',
      content: [h('p', { class: 'muted' }, message), input, h('div', { class: 'modal-actions' }, cancel, ok)],
      onClose: () => resolve(result),
    });
    if (input) {
      input.addEventListener('input', () => {
        ok.disabled = input.value.trim().toLowerCase() !== requireWord.toLowerCase();
      });
      setTimeout(() => input.focus(), 50);
    }
    ok.addEventListener('click', () => {
      result = true;
      m.close();
    });
    cancel.addEventListener('click', () => m.close());
  });
}
