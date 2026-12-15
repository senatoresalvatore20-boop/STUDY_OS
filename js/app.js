/*
 * STUDY OS – avvio, navigazione (hash router), tema e servizi di contorno
 * (archiviazione persistente, sincronizzazione tra schede, service worker per l'uso offline).
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;

  const NAV = [
    ['dashboard', 'Dashboard', 'dashboard'],
    ['day', 'Oggi', 'today'],
    ['calendar', 'Calendario', 'calendar'],
    ['review', 'Ripasso', 'review'],
    ['sim', 'Simulazioni', 'clock'],
    ['stats', 'Statistiche', 'stats'],
    ['subjects', 'Materie', 'subjects'],
    ['advisor', 'Advisor', 'advisor'],
    'sep',
    ['plan', 'Piano', 'plan'],
    ['method', 'Metodo', 'method'],
    ['data', 'Dati', 'data'],
    ['guide', 'Guida', 'guide'],
  ];
  const TABBAR = ['dashboard', 'day', 'calendar', 'review', 'more'];

  const store = SOS.storeFactory.createStore();
  const app = (SOS.app = { store, keepScroll: false });

  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const parts = h.split('/').filter(Boolean);
    return { name: SOS.views[parts[0]] ? parts[0] : 'dashboard', params: parts.slice(1) };
  }
  app.go = (hash) => {
    if (location.hash === hash) render(); else location.hash = hash;
  };

  function navHTML() {
    return NAV.map((n) => n === 'sep' ? '<div class="nav-sep"></div>' :
      '<a href="#/' + n[0] + '" data-nav="' + n[0] + '">' + ui.icon(n[2]) + '<span>' + n[1] + '</span></a>').join('');
  }
  function tabbarHTML() {
    return TABBAR.map((k) => {
      if (k === 'more') return '<a href="#/more" data-nav="more">' + ui.icon('more') + '<span>Altro</span></a>';
      const n = NAV.find((x) => x[0] === k);
      return '<a href="#/' + n[0] + '" data-nav="' + n[0] + '">' + ui.icon(n[2]) + '<span>' + n[1] + '</span></a>';
    }).join('');
  }
  // Menu "Altro" su schermi stretti
  SOS.views.more = {
    title: 'Altro',
    render(el) {
      el.innerHTML = '<div class="card"><nav class="nav">' + NAV.filter((n) => n !== 'sep' && !TABBAR.includes(n[0])).map((n) =>
        '<a href="#/' + n[0] + '">' + ui.icon(n[2]) + '<span>' + n[1] + '</span></a>').join('') + '</nav></div>';
    },
  };

  let lastRoute = null;
  function render() {
    const r = route();
    const key = r.name + '/' + r.params.join('/');
    const sameView = key === lastRoute;
    const y = window.scrollY;
    lastRoute = key;
    const view = SOS.views[r.name];
    document.getElementById('view-title').textContent = r.name === 'day' && (!r.params[0] || r.params[0] === U.todayISO()) ? 'Oggi'
      : r.name === 'sim' && r.params[0] === 'timer' && SOS.sim.active(store.state) ? 'Simulazione in corso' : view.title;
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === r.name));
    const el = document.getElementById('view');
    app.keepScroll = sameView;
    try {
      view.render(el, r.params);
    } catch (e) {
      console.error(e);
      el.innerHTML = '<div class="callout danger">Si è verificato un errore nella visualizzazione: ' + U.esc(e.message) + '. I tuoi dati non sono stati toccati.</div>';
    }
    if (sameView) window.scrollTo(0, y); else window.scrollTo(0, 0);
    document.title = (r.name === 'day' ? 'Oggi' : view.title) + ' · STUDY OS';
  }

  function applyTheme() {
    const t = store.state.settings.theme;
    const dark = t === 'dark' || (t === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    const btn = document.getElementById('theme-btn');
    if (btn) btn.innerHTML = ui.icon(dark ? 'sun' : 'moon');
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', dark ? '#0e1116' : '#f5f6f8');
  }
  app.applyTheme = applyTheme;

  function start() {
    try {
      boot();
      app.started = true;
    } catch (e) {
      // Errore all'avvio: lo mostra a schermo (vedi la diagnosi in index.html) invece di restare su "Caricamento…"
      console.error(e);
      if (window.__SOS_BOOT) window.__SOS_BOOT.show(e && e.message ? e.message : String(e));
    }
  }

  function boot() {
    store.load();
    document.getElementById('nav').innerHTML = navHTML();
    document.getElementById('tabbar').innerHTML = tabbarHTML();
    ui.initTooltip();
    applyTheme();
    if (window.matchMedia) {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      // Safari meno recente conosce solo addListener
      if (mq.addEventListener) mq.addEventListener('change', applyTheme); else if (mq.addListener) mq.addListener(applyTheme);
    }
    document.getElementById('theme-btn').addEventListener('click', () => {
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      store.update((s) => { s.settings.theme = dark ? 'light' : 'dark'; s.settings.updatedAt = U.nowISO(); }, null);
      applyTheme();
    });
    document.getElementById('today-btn').addEventListener('click', () => app.go('#/day/' + U.todayISO()));

    store.subscribe((state, ev) => {
      if (ev && ev.type === 'error') ui.toast('Salvataggio non riuscito (spazio del browser esaurito?). Esporta subito un backup.', 'error');
      if (ev && ev.type === 'replace') applyTheme();
      render();
    });
    // Un'altra scheda ha salvato: ricarica per non sovrascrivere i suoi dati
    window.addEventListener('storage', (e) => {
      if (e.key === store.KEY) { store.reloadFromStorage(); ui.toast('Dati aggiornati da un’altra finestra'); }
    });
    window.addEventListener('hashchange', render);
    // Aggiorna la vista quando cambia il giorno o il blocco in corso
    let lastDay = U.todayISO();
    setInterval(() => {
      const t = U.todayISO();
      if (t !== lastDay) { lastDay = t; render(); }
      else if (route().name === 'day' && !document.querySelector('.modal-back')) render();
    }, 60000);

    if (store.lastError) ui.toast('I dati salvati non erano leggibili: ne ho conservato una copia tra le istantanee (sezione Dati).', 'error');

    // Chiede al browser di non cancellare i dati per liberare spazio
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    // Uso offline (solo se servita via http/https)
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    // Simulazioni: controllo del tempo ogni secondo e al ritorno sulla pagina (avvisi, chiusura a scadenza)
    SOS.simUI.init();
    document.getElementById('foot-info').textContent = 'Piano: ' + U.fmtDate(SOS.PLAN.meta.start, { noWeekday: true }) + ' – ' + U.fmtDate(SOS.PLAN.meta.end, { noWeekday: true, year: true });
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
