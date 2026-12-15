/*
 * Vista "Piano": piano originale (sola lettura) e piano modificato.
 * Elenco delle modifiche (annullabili e riapplicabili), confronto originale/effettivo,
 * date d'esame reali, fasi con ore dichiarate e calcolate, scenari alternativi.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const E = SOS.engine;
  let cmpFrom = null, cmpTo = null;

  const actLine = (a, cls = '') => '<div class="small ' + cls + '">' + (a.start ? a.start + (a.end ? '–' + a.end : '') : 'senza orario') + ' · ' + a.subject + ' · ' + U.esc(a.title) + '</div>';

  function render(el) {
    const state = SOS.app.store.state;
    const eff = E.effective(state);
    if (!cmpFrom) { cmpFrom = SOS.PLAN.meta.start; cmpTo = SOS.PLAN.meta.end; }
    const mods = (state.modifications || []).filter((m) => !m.deleted).slice().sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const cmp = E.compare(state, cmpFrom, cmpTo);

    let h = '<div class="callout info" style="margin-bottom:16px">Il <b>piano originale</b> (dal PDF del ' + U.fmtDate(SOS.PLAN.meta.sourceDate, { year: true }) + ') non si modifica. ' +
      'Ogni cambiamento è una <b>modifica</b> registrata: il piano che vedi nel calendario è il <b>piano effettivo</b> = originale + modifiche attive. Ogni modifica si può disattivare e riattivare.</div>';

    // Modifiche
    h += '<div class="card"><div class="card-head"><h2>Modifiche al piano</h2><span class="chip">' + mods.filter((m) => !m.revertedAt).length + ' attive</span><span class="spacer"></span>' +
      '<span class="small muted">Per spostare o modificare un’attività usa “Pianificazione” nel registro del giorno.</span></div>' +
      (mods.length ? '<div class="list">' + mods.map((m) => '<div class="item"><div style="flex:1;min-width:0"><div style="font-weight:560' + (m.revertedAt ? ';text-decoration:line-through;color:var(--muted)' : '') + '">' + U.esc(E.describeMod(m)) + '</div>' +
        '<div class="small muted">' + U.fmtStamp(m.createdAt) + (m.reason ? ' · ' + U.esc(m.reason) : '') + (m.revertedAt ? ' · annullata il ' + U.fmtStamp(m.revertedAt) : '') +
        (eff.orphans.includes(m) ? ' · <span style="color:var(--notdone)">non applicabile (attività non trovata)</span>' : '') + '</div></div>' +
        (m.revertedAt ? '<button class="btn sm" data-reapply="' + m.id + '">' + ui.icon('undo') + 'Riattiva</button>' : '<button class="btn sm" data-revert="' + m.id + '">' + ui.icon('undo') + 'Disattiva</button>') + '</div>').join('') + '</div>'
        : ui.emptyState('Nessuna modifica: stai seguendo il piano originale.')) + '</div>';

    // Date d'esame
    const td = eff.exams.find((e) => e.id === 'TD-O');
    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Date d’esame</h2></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Esame</th><th>Data nel piano</th><th>Data effettiva</th><th></th></tr></thead><tbody>' +
      eff.exams.map((e) => '<tr><td>' + U.esc(e.title) + (e.certainty !== 'fissa' ? ' <span class="chip ' + (e.certainty === 'incerta' ? 'warn' : '') + '">' + e.certainty + '</span>' : '') + '</td>' +
        '<td>' + U.fmtDate(E.examsById[e.id].date, { year: true }) + (E.examsById[e.id].label ? ' (' + U.esc(E.examsById[e.id].label) + ')' : '') + '</td><td>' + (e.overriddenBy ? '<b>' + U.fmtDate(e.date, { year: true }) + '</b>' : '—') + '</td>' +
        '<td><button class="btn sm" data-exam="' + e.id + '">Imposta data</button></td></tr>').join('') + '</tbody></table></div>' +
      '<p class="small muted" style="margin-top:8px">Quando conosci il giorno dell’orale di Termodinamica (' + (td.overriddenBy ? 'impostato: ' + U.fmtDate(td.date) : 'ora: dal 13 gennaio') + '), impostalo qui: dashboard e ripasso si aggiornano. Le attività non vengono spostate in automatico; per la regola del piano vedi lo scenario “Orale di Termodinamica dopo il 13 gennaio”.</p></div>';

    // Confronto
    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Confronto: originale e piano effettivo</h2></div>' +
      '<div class="row"><div class="field" style="margin:0"><label>Dal</label><input type="date" id="c-from" value="' + cmpFrom + '"></div><div class="field" style="margin:0"><label>Al</label><input type="date" id="c-to" value="' + cmpTo + '"></div></div>' +
      '<div class="table-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>Materia</th><th class="num">Ore originali</th><th class="num">Ore effettive</th><th class="num">Differenza</th></tr></thead><tbody>' +
      SOS.PLAN.subjects.map((s) => { const o = cmp.originalMin[s.id], n = cmp.effectiveMin[s.id]; return '<tr><td>' + s.name + '</td><td class="num">' + U.fmtH(o) + '</td><td class="num">' + U.fmtH(n) + '</td><td class="num">' + (n - o ? (n > o ? '+' : '−') + U.fmtH(Math.abs(n - o)) : '0') + '</td></tr>'; }).join('') +
      '</tbody></table></div>' +
      (cmp.rows.length ? '<div class="table-wrap" style="margin-top:12px"><table class="tbl"><thead><tr><th>Giorno</th><th>Originale</th><th>Effettivo</th></tr></thead><tbody>' + cmp.rows.map((r) =>
        '<tr><td><a href="#/day/' + r.date + '">' + U.fmtDate(r.date) + '</a></td><td>' + (r.removed.length ? r.removed.map((a) => actLine(a, 'diff-old')).join('') : '') +
        r.changed.map((a) => actLine(E.originalById[a.id], 'muted')).join('') + '</td><td>' + r.added.map((a) => actLine(a, 'diff-new')).join('') + r.changed.map((a) => actLine(a, 'diff-new')).join('') + '</td></tr>').join('') + '</tbody></table></div>'
        : '<p class="small muted" style="margin-top:12px">Nessuna differenza nel periodo.</p>') + '</div>';

    // Fasi
    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Fasi del piano</h2><span class="spacer"></span><span class="small muted">Ore dichiarate nel PDF e ore ricalcolate dalle attività</span></div>' +
      '<div class="table-wrap"><table class="tbl"><thead><tr><th>Fase</th><th>Date</th><th>Orario</th><th class="num">Dichiarate</th><th class="num">Originale</th><th class="num">Effettivo</th></tr></thead><tbody>' +
      SOS.PLAN.phases.map((p) => '<tr><td><b>' + (p.n ? p.n + '. ' : '') + U.esc(p.name) + '</b> ' + ui.subjChip(p.subject) + '</td><td>' + U.fmtDate(p.from) + ' – ' + U.fmtDate(p.to) + '</td><td class="small">' + U.esc(p.schedule) + '</td>' +
        '<td class="num">~' + p.declaredHours + '</td><td class="num">' + U.fmtH(E.phaseMinutes(p, E.ORIGINAL)) + '</td><td class="num">' + U.fmtH(E.phaseMinutes(p, eff.list)) + '</td></tr>').join('') + '</tbody></table></div>' +
      '<p class="small faint" style="margin-top:8px">Le ore ricalcolate possono essere più basse di quelle dichiarate quando il piano non indica l’orario di un’attività (per esempio il 9, 13, 16, 17 e 18 gennaio): quelle attività valgono 0 ore nei conteggi.</p></div>';

    // Scenari e regole
    h += '<div class="section-title"><h2>Scenari alternativi</h2><span class="small muted">si attivano solo a mano, con modifiche</span></div>' +
      SOS.PLAN.scenarios.map((s) => '<details class="acc"><summary>' + U.esc(s.title) + ' <span class="page-ref">p. ' + s.page + '</span></summary><div class="acc-body">' + s.text.map((t) => '<p>' + U.esc(t) + '</p>').join('') + '</div></details>').join('');
    h += '<details class="acc"><summary>Regole durante il piano (' + SOS.PLAN.rules.length + ')</summary><div class="acc-body"><ul>' +
      SOS.PLAN.rules.map((r) => '<li>' + U.esc(r.text) + ' <span class="faint small">(' + U.fmtDate(r.from) + ' – ' + U.fmtDate(r.to) + ', p. ' + r.page + ')</span></li>').join('') + '</ul></div></details>';
    el.innerHTML = h;

    el.querySelectorAll('[data-revert]').forEach((b) => b.addEventListener('click', async () => {
      const m = mods.find((x) => x.id === b.dataset.revert);
      if (!(await ui.confirmDialog('Disattivare la modifica “' + U.esc(E.describeMod(m)) + '”? Il piano effettivo tornerà come prima di questa modifica. Potrai riattivarla quando vuoi.', { ok: 'Disattiva', cancel: 'Indietro' }))) return;
      E.setReverted(SOS.app.store, m.id, true);
    }));
    el.querySelectorAll('[data-reapply]').forEach((b) => b.addEventListener('click', async () => {
      const m = mods.find((x) => x.id === b.dataset.reapply);
      if (!(await ui.confirmDialog('Riattivare la modifica “' + U.esc(E.describeMod(m)) + '”?', { ok: 'Riattiva', cancel: 'Indietro' }))) return;
      E.setReverted(SOS.app.store, m.id, false);
    }));
    el.querySelector('#c-from').addEventListener('change', (e) => { if (U.isISODate(e.target.value)) { cmpFrom = e.target.value; render(el); } });
    el.querySelector('#c-to').addEventListener('change', (e) => { if (U.isISODate(e.target.value)) { cmpTo = e.target.value; render(el); } });
    el.querySelectorAll('[data-exam]').forEach((b) => b.addEventListener('click', () => examDate(b.dataset.exam)));
  }

  function examDate(id) {
    const e = E.effective(SOS.app.store.state).exams.find((x) => x.id === id);
    ui.modal({
      title: 'Data: ' + U.esc(e.title),
      body: '<div class="field"><label>Data effettiva</label><input type="date" id="x-date" value="' + e.date + '"></div><div class="field"><label>Motivo (facoltativo)</label><input type="text" id="x-reason" placeholder="es. chiamato il 14 gennaio"></div>',
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" data-save>Salva</button>',
      onMount(el, close) {
        el.querySelector('[data-save]').addEventListener('click', () => {
          const d = el.querySelector('#x-date').value;
          if (!U.isISODate(d)) return ui.toast('Data non valida.', 'error');
          const res = E.addModification(SOS.app.store, { type: 'exam-date', examId: id, date: d }, el.querySelector('#x-reason').value.trim());
          if (!res.ok) return ui.toast(res.error, 'error');
          close();
          ui.toast('Data aggiornata', 'ok');
        });
      },
    });
  }

  SOS.views = SOS.views || {};
  SOS.views.plan = { title: 'Gestione del piano', render };
})();
