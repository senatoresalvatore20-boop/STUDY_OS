/*
 * STUDY OS – componenti di interfaccia condivisi: icone, finestre modali, conferme,
 * notifiche, tooltip e piccoli frammenti HTML riusati dalle viste.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;

  // Icone (tratto semplice, 24×24)
  const P = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    today: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="M8 14l2.5 2.5L16 12"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4M7 13h2M11 13h2M15 13h2M7 17h2M11 17h2"/>',
    review: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
    stats: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    subjects: '<path d="M4 5a2 2 0 0 1 2-2h12v18H6a2 2 0 0 1-2-2z"/><path d="M8 7h6M8 11h6"/>',
    advisor: '<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8z"/><path d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z"/>',
    plan: '<path d="M9 5H5v14h14v-4"/><path d="M14 3h7v7"/><path d="M21 3l-9 9"/>',
    method: '<path d="M12 6c-2-1.5-5-2-8-1.5v14c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-14c-3-.5-6 0-8 1.5z"/><path d="M12 6v14"/>',
    data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    guide: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    left: '<path d="M15 18l-6-6 6-6"/>', right: '<path d="M9 18l6-6-6-6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', half: '<circle cx="12" cy="12" r="8"/><path d="M12 4v16" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>', upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
    move: '<path d="M5 12h14M13 6l6 6-6 6"/>', undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', more: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
  };
  const icon = (name, extra = '') =>
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ' + extra + '>' + (P[name] || '') + '</svg>';

  // ---------- notifiche ----------
  function toast(msg, type = '') {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.setAttribute('role', 'status');
    el.textContent = msg;
    root.appendChild(el);
    setTimeout(() => el.remove(), type === 'error' ? 6000 : 2800);
  }

  // ---------- modale ----------
  /**
   * Apre una finestra modale. opts: { title, body (html), foot (html), wide, onMount(el, close), beforeClose() → bool|Promise<bool> }
   * Ritorna la funzione close().
   */
  function modal(opts) {
    const root = document.getElementById('modal-root');
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = '<div class="modal ' + (opts.wide ? 'wide' : '') + '" role="dialog" aria-modal="true">' +
      '<div class="modal-head"><h2>' + opts.title + '</h2><button class="btn ghost icon sm" data-close aria-label="Chiudi">' + icon('x') + '</button></div>' +
      '<div class="modal-body">' + (opts.body || '') + '</div>' + (opts.foot ? '<div class="modal-foot">' + opts.foot + '</div>' : '') + '</div>';
    root.appendChild(back);
    const prevFocus = document.activeElement;
    let closed = false;
    const doClose = () => {
      if (closed) return;
      closed = true;
      back.remove();
      document.removeEventListener('keydown', onKey);
      if (prevFocus && prevFocus.focus) prevFocus.focus();
      if (opts.onClose) opts.onClose();
    };
    const tryClose = async () => {
      if (opts.beforeClose) {
        const ok = await opts.beforeClose();
        if (!ok) return;
      }
      doClose();
    };
    const onKey = (e) => { if (e.key === 'Escape' && back === root.lastElementChild) tryClose(); };
    document.addEventListener('keydown', onKey);
    back.addEventListener('mousedown', (e) => { if (e.target === back) tryClose(); });
    back.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', tryClose));
    const el = back.querySelector('.modal');
    if (opts.onMount) opts.onMount(el, doClose, tryClose);
    const first = el.querySelector('input, select, textarea, button:not([data-close])');
    if (first && !opts.noAutofocus) setTimeout(() => first.focus({ preventScroll: true }), 30);
    return doClose;
  }

  /** Conferma esplicita prima di modificare/eliminare dati. Ritorna Promise<boolean>. */
  function confirmDialog(message, opts = {}) {
    return new Promise((resolve) => {
      let answered = false;
      modal({
        title: opts.title || 'Conferma',
        body: '<div class="prose">' + message + '</div>',
        foot: '<button class="btn" data-no>' + (opts.cancel || 'Annulla') + '</button>' +
          '<button class="btn ' + (opts.danger ? 'danger solid' : 'primary') + '" data-yes>' + (opts.ok || 'Conferma') + '</button>',
        noAutofocus: true,
        onMount(el, close) {
          el.querySelector('[data-yes]').addEventListener('click', () => { answered = true; close(); resolve(true); });
          el.querySelector('[data-no]').addEventListener('click', () => { answered = true; close(); resolve(false); });
          setTimeout(() => el.querySelector('[data-no]').focus(), 30);
        },
        onClose() { if (!answered) resolve(false); },
      });
    });
  }

  // ---------- tooltip (grafici e calendario) ----------
  let tipEl = null;
  function initTooltip() {
    tipEl = document.getElementById('tooltip');
    const show = (target, x, y) => {
      tipEl.innerHTML = target.getAttribute('data-tip');
      tipEl.classList.add('show');
      const r = tipEl.getBoundingClientRect();
      let left = x + 14, top = y + 14;
      if (left + r.width > window.innerWidth - 8) left = x - r.width - 14;
      if (top + r.height > window.innerHeight - 8) top = y - r.height - 14;
      tipEl.style.left = Math.max(8, left) + 'px';
      tipEl.style.top = Math.max(8, top) + 'px';
    };
    document.addEventListener('mousemove', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (t) show(t, e.clientX, e.clientY); else tipEl.classList.remove('show');
    });
    // Su iPad il tocco mostra il valore
    document.addEventListener('touchstart', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (t) { const p = e.touches[0]; show(t, p.clientX, p.clientY); setTimeout(() => tipEl.classList.remove('show'), 2200); }
    }, { passive: true });
    document.addEventListener('scroll', () => tipEl.classList.remove('show'), true);
  }

  // ---------- frammenti ----------
  const E = () => SOS.engine;
  const subjChip = (id) => '<span class="chip ' + id.toLowerCase() + '">' + U.esc(E().subjectsById[id].short) + '</span>';
  const statusChip = (st) => '<span class="chip ' + st + '">' + E().STATUS_LABEL[st] + '</span>';
  const topicChip = (id) => {
    const t = E().topicsById[id];
    return t ? '<span class="chip outline" title="' + U.esc(t.name) + '">' + U.esc(shortTopic(t)) + '</span>' : '';
  };
  function shortTopic(t) {
    if (t.id.startsWith('MR-M')) return 'Mod. ' + t.id.slice(4) + ' · ' + t.name;
    return t.name.length > 48 ? t.name.slice(0, 46) + '…' : t.name;
  }
  const timeLabel = (a) => (a.start ? a.start + (a.end ? '–' + a.end : '') : 'senza orario');
  const kindLabel = (k) => SOS.PLAN.kinds[k] || k;

  function emptyState(text) { return '<div class="empty">' + text + '</div>'; }

  /** Barra di avanzamento con eventuale riferimento ("dovresti essere qui"). */
  function progressBar(value, target, cls = '') {
    return '<div class="bar ' + cls + '">' +
      (target != null ? '<span class="target" style="width:' + U.clamp(target * 100, 0, 100) + '%"></span>' : '') +
      '<span style="width:' + U.clamp(value * 100, 0, 100) + '%"></span></div>';
  }

  SOS.ui = { icon, toast, modal, confirmDialog, initTooltip, subjChip, statusChip, topicChip, shortTopic, timeLabel, kindLabel, emptyState, progressBar };
})();
