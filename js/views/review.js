/* Vista "Ripasso": coda di ripetizione dilazionata (con le indicazioni di Claude di fine giornata), regola 1-3-7 del piano. */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const E = SOS.engine;
  let subjFilter = 'ALL';

  const BUCKETS = [
    ['da ripassare', 'Da ripassare ora', 'Scaduti o da fare oggi.'],
    ['da recuperare', 'Da recuperare', 'Argomenti segnalati o con attività non completate, non ancora studiati con successo.'],
    ['in arrivo', 'In arrivo', 'Scadono nei prossimi 3 giorni.'],
    ['in programma', 'In programma', 'La prossima scadenza è più avanti.'],
    ['rimandati', 'Rimandati', 'Li hai rimandati manualmente.'],
  ];

  function item(x) {
    const lvl = x.level >= 0 ? 'livello ' + (x.level + 1) : 'non ancora studiato';
    return '<div class="item" style="flex-wrap:wrap"><span class="score ' + (x.score >= 60 ? 'hi' : x.score >= 35 ? 'mid' : 'lo') + '" title="Priorità">' + x.score + '</span>' +
      '<div style="flex:1 1 240px;min-width:0"><div class="row tight">' + ui.subjChip(x.topic.subject) + '<span style="font-weight:600">' + U.esc(x.topic.name) + '</span></div>' +
      (x.how.length ? '<div class="small" style="margin-top:4px;padding:6px 10px;border-left:3px solid var(--primary);background:var(--surface-2,transparent)"><b>Come:</b> ' + x.how.map(U.esc).join('<br>') + '</div>' : '') +
      '<div class="small muted" style="margin-top:3px">' + U.esc(x.reasons.join(' · ') || 'nessun segnale particolare') + '</div>' +
      '<div class="small faint">' + lvl + (x.last ? ' · ultimo studio ' + U.fmtDate(x.last) : '') + (x.due ? ' · prossimo ripasso ' + U.fmtDate(x.due) : '') +
      (x.snoozed ? ' · rimandato al ' + U.fmtDate(x.snoozeUntil) : '') + ' · importanza ' + x.importance + '/4</div></div>' +
      '<div class="row tight" style="margin-left:auto"><button class="btn sm primary" data-rev="' + x.topic.id + '">' + ui.icon('check') + 'Ripassato</button>' +
      (x.fromClaude ? '<button class="btn sm ghost" data-undo-claude="' + x.topic.id + '" title="Togli l’indicazione di Claude">Non serve</button>' : '') +
      '<select class="btn sm" data-snooze="' + x.topic.id + '" aria-label="Rimanda" style="width:auto;min-height:32px;padding:4px 8px"><option value="">Rimanda…</option><option value="1">di 1 giorno</option><option value="3">di 3 giorni</option><option value="7">di 7 giorni</option></select></div></div>';
  }

  function render(el) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    const iv = SOS.review.intervals(state);
    const q = SOS.review.queue(state, today).filter((x) => subjFilter === 'ALL' || x.topic.subject === subjFilter);
    const recall = SOS.review.activeRecall(state, today);

    const nClaude = q.filter((x) => x.fromClaude).length;
    let h = '<div class="callout info small" style="margin-bottom:16px">' + (nClaude
      ? '<b>' + nClaude + (nClaude === 1 ? ' argomento indicato' : ' argomenti indicati') + ' da Claude</b> a fine giornata, con il modo di ripassarli. '
      : 'Nessuna indicazione di Claude per ora. ') +
      'Si aggiornano da soli quando incolli la risposta di Claude in <a href="#/day">Oggi → Fine giornata con Claude</a>. Quando ripassi un argomento premi <b>Ripassato</b> (o dillo a Claude: lo segna lui).</div>';
    h += '<div class="row" style="margin-bottom:16px"><div class="seg" data-subj>' + [['ALL', 'Tutte']].concat(SOS.PLAN.subjects.map((s) => [s.id, s.short]))
      .map(([k, v]) => '<button data-v="' + k + '" class="' + (subjFilter === k ? 'on' : '') + '">' + v + '</button>').join('') + '</div><span class="spacer"></span>' +
      '<span class="small muted">Intervalli: ' + iv.join(' · ') + ' giorni</span><button class="btn sm" data-iv>' + ui.icon('edit') + 'Modifica intervalli</button></div>';

    h += '<div class="grid g2" style="align-items:start"><div class="stack">';
    for (const [key, title, desc] of BUCKETS) {
      const list = q.filter((x) => x.bucket === key);
      if (!list.length && (key === 'rimandati' || key === 'in programma')) continue;
      h += '<div class="card"><div class="card-head"><h2>' + title + '</h2><span class="chip">' + list.length + '</span><span class="spacer"></span><span class="small faint">' + desc + '</span></div>' +
        (list.length ? '<div class="list">' + list.map(item).join('') + '</div>' : ui.emptyState('Niente qui.')) + '</div>';
    }
    h += '</div><div class="stack">';
    h += '<div class="card"><div class="card-head"><h2>Ripasso attivo di stasera</h2></div><p class="small muted">Regola del piano: l’ultima ora della giornata è ripasso attivo sugli argomenti di 1, 3 e 7 giorni prima.</p>' +
      recall.map((r) => '<div style="margin-top:10px"><h4>' + r.n + (r.n === 1 ? ' giorno fa' : ' giorni fa') + ' · ' + U.fmtDate(r.date) + '</h4><div class="row tight" style="margin-top:6px">' +
        (r.topics.length ? r.topics.map((t) => '<button class="chip outline" data-rev="' + t.id + '" title="Registra un ripasso">' + U.esc(ui.shortTopic(t)) + '</button>').join('') : '<span class="small faint">nessun argomento</span>') + '</div></div>').join('') + '</div>';
    h += '<div class="card"><div class="card-head"><h2>Come funziona</h2></div><div class="small muted prose">' +
      '<p>Ogni argomento entra nella coda quando Claude lo indica a fine giornata (con il “come” ripassarlo), quando lo studi (registro con livello di comprensione), quando lo segni “da riprendere”, o quando un’attività su quell’argomento resta non completata.</p>' +
      '<p>Dopo ogni ripasso: voto 4–5 → intervallo successivo; 3 → stesso intervallo; 1–2 → si riparte dal primo.</p>' +
      '<p>La priorità (0–100) somma: ritardo sulla scadenza, comprensione bassa, errori ed esercizi non riusciti, attività non completate, importanza dell’argomento per l’esame e vicinanza dell’esame.</p></div></div>';
    const reviews = (state.reviews || []).filter((r) => !r.deleted).slice(-12).reverse();
    h += '<div class="card"><div class="card-head"><h2>Ultimi ripassi</h2></div>' + (reviews.length ? '<div class="list">' + reviews.map((r) =>
      '<div class="item small"><div style="flex:1"><b>' + U.esc((E.topicsById[r.topicId] || {}).name || r.topicId) + '</b><div class="muted">' + U.fmtDate(r.date) + ' · ' + r.quality + '/5' + (r.minutes ? ' · ' + U.fmtMin(r.minutes) : '') + (r.note ? ' · ' + U.esc(r.note) : '') + '</div></div>' +
      '<button class="btn sm ghost" data-delrev="' + r.id + '" aria-label="Elimina">' + ui.icon('x') + '</button></div>').join('') + '</div>' : ui.emptyState('Nessun ripasso registrato.')) + '</div>';
    h += '</div></div>';
    el.innerHTML = h;

    el.querySelector('[data-subj]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { subjFilter = b.dataset.v; render(el); } });
    el.querySelectorAll('[data-rev]').forEach((b) => b.addEventListener('click', () => SOS.forms.openReview(b.dataset.rev)));
    el.querySelectorAll('[data-snooze]').forEach((s) => s.addEventListener('change', () => { if (s.value) { SOS.review.snooze(SOS.app.store, s.dataset.snooze, Number(s.value)); ui.toast('Ripasso rimandato'); } }));
    el.querySelectorAll('[data-delrev]').forEach((b) => b.addEventListener('click', async () => {
      if (await ui.confirmDialog('Eliminare questo ripasso? Il calcolo delle scadenze verrà aggiornato.', { danger: true, ok: 'Elimina' })) SOS.review.deleteReview(SOS.app.store, b.dataset.delrev);
    }));
    el.querySelector('[data-iv]').addEventListener('click', () => editIntervals());
    el.querySelectorAll('[data-undo-claude]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await ui.confirmDialog('Togliere l’indicazione di Claude su questo argomento? Il resto della coda non cambia.', { ok: 'Togli' }))) return;
      for (const p of SOS.review.claudePlan(SOS.app.store.state)[b.dataset.undoClaude] || []) SOS.review.dismissPlan(SOS.app.store, p.id);
    }));
  }

  function editIntervals() {
    const state = SOS.app.store.state;
    ui.modal({
      title: 'Intervalli di ripasso',
      body: '<p class="small muted">Giorni tra un ripasso e il successivo, dal primo livello all’ultimo, separati da virgole. Quelli iniziali (1, 3, 7) vengono dalla regola di ripasso del piano.</p>' +
        '<div class="field"><input type="text" id="iv" value="' + SOS.review.intervals(state).join(', ') + '"></div>',
      foot: '<button class="btn" data-reset>Ripristina 1, 3, 7, 14, 30</button><span class="spacer"></span><button class="btn" data-close>Annulla</button><button class="btn primary" data-save>Salva</button>',
      onMount(el, close) {
        el.querySelector('[data-reset]').addEventListener('click', () => { el.querySelector('#iv').value = '1, 3, 7, 14, 30'; });
        el.querySelector('[data-save]').addEventListener('click', async () => {
          const v = el.querySelector('#iv').value.split(/[,;\s]+/).map(Number).filter((x) => Number.isFinite(x) && x > 0);
          if (!v.length || v.some((x, i) => i && x < v[i - 1])) return ui.toast('Inserisci numeri positivi in ordine crescente.', 'error');
          if (!(await ui.confirmDialog('Sostituire gli intervalli attuali (' + SOS.review.intervals(state).join(', ') + ') con ' + v.join(', ') + '? Le scadenze di tutti gli argomenti verranno ricalcolate.'))) return;
          SOS.app.store.update((s) => { s.settings.srIntervals = v; s.settings.updatedAt = U.nowISO(); }, 'Intervalli di ripasso: ' + v.join(', '));
          close();
        });
      },
    });
  }

  SOS.views = SOS.views || {};
  SOS.views.review = { title: 'Ripasso', render };
})();
