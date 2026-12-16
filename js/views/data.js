/*
 * Vista "Dati e backup": esportazione, ripristino (sostituzione o unione), istantanee automatiche, impostazioni,
 * e il resoconto di un periodo da copiare per Claude (prima era la sezione separata "Advisor").
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;

  async function persistStatus() {
    try {
      if (navigator.storage && navigator.storage.persisted) return (await navigator.storage.persisted()) ? 'sì' : 'no (il browser potrebbe liberare spazio)';
    } catch (e) { /* ignora */ }
    return 'non disponibile';
  }

  /** Nome leggibile di un'istantanea a partire dalla sua chiave tecnica. */
  function snapName(label) {
    const names = { 'prima-di-import-simulazioni': 'Prima di un’importazione di simulazioni', 'prima-di-import':'Prima di un ripristino da file', 'prima-di-unione': 'Prima di un’unione con un backup',
      'prima-di-ripristino': 'Prima di un ripristino di istantanea', 'prima-di-azzeramento': 'Prima dell’azzeramento' };
    let m = label.match(/^auto-(\d{4}-\d{2}-\d{2})$/);
    if (m) return 'Automatica di inizio giornata, ' + U.fmtDate(m[1]);
    if (label.startsWith('corrotto-')) return 'Copia di dati illeggibili';
    for (const k in names) if (label.startsWith(k)) return names[k];
    return label;
  }

  function render(el) {
    const store = SOS.app.store;
    const state = store.state;
    const info = store.storageInfo();
    const snaps = store.listSnapshots();
    const logs = Object.values(state.logs).filter((x) => !x.deleted).length;

    let h = '<div class="grid g2" style="align-items:start"><div class="stack">';
    h += '<div class="card"><div class="card-head"><h2>Backup</h2></div>' +
      '<p class="small muted">I dati sono salvati nel browser di questo dispositivo e restano anche dopo la chiusura. Il backup è un file JSON con tutto: registro, ripassi, simulazioni, modifiche al piano, tavole, impostazioni. Salvalo per esempio in <span class="mono">03_DATI</span>.</p>' +
      '<p class="small muted">Per passare i dati tra PC e iPad: <b>Esporta backup</b> sul dispositivo che ha i dati più recenti (su iPad e iPhone si apre il menu Condividi: scegli <b>Salva su File</b> → iCloud Drive), poi sull’altro <b>Importa backup…</b> → <b>Unisci</b>.</p>' +
      '<p class="small">Ultimo backup esportato: <b>' + (state.meta.lastBackupAt ? U.fmtStamp(state.meta.lastBackupAt) : 'mai') + '</b></p>' +
      '<div class="row"><button class="btn primary" data-export>' + ui.icon('download') + 'Esporta backup</button>' +
      '<label class="btn">' + ui.icon('upload') + 'Importa backup…<input type="file" id="d-import" accept=".json,application/json" hidden></label></div></div>';
    h += '<div class="card"><div class="card-head"><h2>Resoconto del periodo per Claude</h2></div>' +
      '<p class="small muted">Facoltativo. Per una revisione più ampia (per esempio a fine settimana, per chiedere a Claude se il piano va aggiustato): copia il resoconto e incollalo nella chat. Per la giornata usa invece <b>Oggi → Fine giornata con Claude</b>.</p>' +
      '<div class="row tight"><button class="btn" data-rep="7">' + ui.icon('copy') + 'Ultimi 7 giorni</button><button class="btn" data-rep="all">' + ui.icon('copy') + 'Tutto il piano finora</button></div></div>';
    h += '<div class="card"><div class="card-head"><h2>Istantanee automatiche</h2></div>' +
      '<p class="small muted">Ogni giorno, prima del primo salvataggio, l’app conserva una copia dei dati del giorno prima; ne crea una anche prima di ogni ripristino o azzeramento. Ne tiene le ultime 10.</p>' +
      (snaps.length ? '<div class="list">' + snaps.map((s) => '<div class="item small"><div style="flex:1"><b>' + U.esc(snapName(s.label)) + '</b><div class="muted">' + (s.error ? 'illeggibile' : 'salvata ' + U.fmtStamp(s.updatedAt) + ' · ' + s.logs + ' registrazioni') + '</div></div>' +
        (s.error ? '' : '<button class="btn sm" data-restore="' + U.esc(s.key) + '">Ripristina</button>') + '</div>').join('') + '</div>' : ui.emptyState('Nessuna istantanea ancora.')) + '</div>';
    h += '</div><div class="stack">';
    h += '<div class="card"><div class="card-head"><h2>Archivio</h2></div><div class="list small">' +
      '<div class="item"><span style="flex:1">Registrazioni di attività</span><b>' + logs + '</b></div>' +
      '<div class="item"><span style="flex:1">Ripassi</span><b>' + state.reviews.filter((r) => !r.deleted).length + '</b></div>' +
      '<div class="item"><span style="flex:1">Modifiche al piano</span><b>' + state.modifications.length + '</b></div>' +
      '<div class="item"><span style="flex:1">Simulazioni d’esame</span><b>' + (state.simulations || []).filter((x) => !x.deleted).length + '</b></div>' +
      '<div class="item"><span style="flex:1">Spazio usato</span><b>' + Math.round(info.bytes / 1024) + ' KB</b></div>' +
      '<div class="item"><span style="flex:1">Archiviazione persistente</span><b id="d-persist">…</b></div>' +
      '<div class="item"><span style="flex:1">Dispositivo</span><span class="mono faint">' + U.esc(store.deviceId) + '</span></div>' +
      '<div class="item"><span style="flex:1">Dati creati</span><span>' + U.fmtStamp(state.createdAt) + '</span></div></div>' +
      (info.lastError ? '<div class="callout danger small" style="margin-top:10px">Ultimo errore di salvataggio: ' + U.esc(String(info.lastError)) + '. Esporta subito un backup.</div>' : '') + '</div>';
    h += '<div class="card"><div class="card-head"><h2>Aspetto</h2></div><div class="seg" data-theme>' +
      [['system', 'Automatico'], ['light', 'Chiaro'], ['dark', 'Scuro']].map(([k, v]) => '<button data-v="' + k + '" class="' + (state.settings.theme === k ? 'on' : '') + '">' + v + '</button>').join('') + '</div></div>';
    h += '<div class="card"><div class="card-head"><h2>Registro delle operazioni</h2></div><div class="list small" style="max-height:260px;overflow:auto">' +
      (state.audit.length ? state.audit.slice(-40).reverse().map((a) => '<div class="item"><span class="faint" style="white-space:nowrap">' + U.fmtStamp(a.ts) + '</span><span>' + U.esc(a.text) + '</span></div>').join('') : ui.emptyState('Vuoto.')) + '</div></div>';
    h += '<div class="card"><div class="card-head"><h2>Zona pericolosa</h2></div><p class="small muted">Azzera tutti i tuoi dati (registro, ripassi, modifiche, impostazioni). Il piano originale non cambia. Prima viene creata un’istantanea.</p>' +
      '<button class="btn danger" data-reset>Azzera tutti i dati…</button></div>';
    h += '</div></div>';
    el.innerHTML = h;

    persistStatus().then((t) => { const x = el.querySelector('#d-persist'); if (x) x.textContent = t; });
    el.querySelector('[data-export]').addEventListener('click', () => {
      U.download('studyos-backup_' + U.fileStamp() + '.json', JSON.stringify(store.exportBackup(), null, 2)).then((ok) => {
        if (!ok) return ui.toast('Backup annullato');
        store.markBackup();
        ui.toast('Backup esportato', 'ok');
      });
    });
    el.querySelector('#d-import').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let obj;
      try { obj = JSON.parse(await U.readFile(f)); } catch (err) { return ui.toast('File non leggibile: non è un JSON valido.', 'error'); }
      const info2 = store.inspectBackup(obj);
      if (!info2.ok) return ui.toast(info2.errors.join(' '), 'error');
      importDialog(obj, info2, f.name);
    });
    el.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await ui.confirmDialog('Ripristinare l’istantanea <b>' + U.esc(snapName(b.dataset.restore.replace('studyos.snap.', ''))) + '</b>? I dati attuali verranno <b>sostituiti</b>; prima viene salvata un’istantanea dello stato attuale.', { danger: true, ok: 'Ripristina' }))) return;
      try { store.restoreSnapshot(b.dataset.restore); ui.toast('Istantanea ripristinata', 'ok'); } catch (err) { ui.toast(err.message, 'error'); }
    }));
    el.querySelectorAll('[data-rep]').forEach((b) => b.addEventListener('click', async () => {
      const S = SOS.PLAN.meta.start, today = U.todayISO();
      const to = today < S ? S : today > SOS.PLAN.meta.end ? SOS.PLAN.meta.end : today;
      const from = b.dataset.rep === '7' && U.addDays(to, -6) > S ? U.addDays(to, -6) : S;
      const md = SOS.report.toMarkdown(SOS.report.build(state, { from, to, today }));
      const ok = await U.copyText(md);
      if (ok) ui.toast('Resoconto copiato: incollalo nella chat con Claude', 'ok');
      else ui.modal({ title: 'Resoconto per Claude', wide: true, body: '<textarea rows="16" readonly style="font-family:var(--mono,monospace);font-size:12.5px">' + U.esc(md) + '</textarea>', foot: '<button class="btn" data-close>Chiudi</button>' });
    }));
    el.querySelector('[data-theme]').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      store.update((s) => { s.settings.theme = b.dataset.v; s.settings.updatedAt = U.nowISO(); }, null);
      SOS.app.applyTheme();
    });
    el.querySelector('[data-reset]').addEventListener('click', async () => {
      if (!(await ui.confirmDialog('Vuoi davvero azzerare <b>tutti</b> i tuoi dati? Consiglio: esporta prima un backup.', { danger: true, ok: 'Continua' }))) return;
      if (!(await ui.confirmDialog('Ultima conferma: registro, ripassi e modifiche verranno cancellati da questo dispositivo. Resterà solo l’istantanea di sicurezza.', { danger: true, ok: 'Azzera tutto' }))) return;
      store.resetAll();
      ui.toast('Dati azzerati. Istantanea di sicurezza creata.');
    });
  }

  function importDialog(obj, info, name) {
    const store = SOS.app.store;
    const c = info.counts;
    ui.modal({
      title: 'Ripristina backup',
      body: '<p><b>' + U.esc(name) + '</b><br><span class="small muted">esportato il ' + U.fmtStamp(info.exportedAt) + ' · ' + c.logs + ' registrazioni, ' + c.reviews + ' ripassi, ' + c.modifications + ' modifiche, ' + (c.simulations || 0) + ' simulazioni, ' + c.reports + ' report</span></p>' +
        '<div class="callout small" style="margin:12px 0"><b>Unisci</b>: tiene i dati attuali e aggiunge quelli del backup; se lo stesso elemento esiste in entrambi vince la versione modificata più di recente. È l’opzione sicura per passare i dati tra PC e iPad.</div>' +
        '<div class="callout warn small"><b>Sostituisci</b>: i dati attuali vengono rimpiazzati da quelli del backup.</div>' +
        '<p class="small muted" style="margin-top:12px">In entrambi i casi prima viene creata un’istantanea dei dati attuali.</p>',
      foot: '<button class="btn" data-close>Annulla</button><button class="btn danger" data-replace>Sostituisci</button><button class="btn primary" data-merge>Unisci</button>',
      onMount(el, close) {
        el.querySelector('[data-merge]').addEventListener('click', () => {
          try { store.importMerge(obj); close(); ui.toast('Backup unito ai dati attuali', 'ok'); } catch (e) { ui.toast(e.message, 'error'); }
        });
        el.querySelector('[data-replace]').addEventListener('click', async () => {
          if (!(await ui.confirmDialog('Sostituire tutti i dati attuali con quelli del backup?', { danger: true, ok: 'Sostituisci' }))) return;
          try { store.importReplace(obj); close(); ui.toast('Backup ripristinato', 'ok'); } catch (e) { ui.toast(e.message, 'error'); }
        });
      },
    });
  }

  SOS.views = SOS.views || {};
  SOS.views.data = { title: 'Dati e backup', render };
})();
