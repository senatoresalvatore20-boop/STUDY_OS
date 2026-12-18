/*
 * STUDY OS – finestre per lo scambio con Claude (chat):
 *  - openPrompt(date): il testo da incollare nella chat con Claude, con un tasto Copia;
 *  - openImport(date): incolli la risposta di Claude, vedi l'anteprima di cosa verrà scritto, confermi.
 * La logica (prompt, lettura, scrittura) è in core/claude.js.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = () => SOS.ui;
  const C = () => SOS.claude;
  const store = () => SOS.app.store;

  function openPrompt(date) {
    const text = C().prompt(store().state, date);
    ui().modal({
      title: 'Prompt per Claude · ' + U.fmtDate(date, { long: true }),
      wide: true,
      body: '<p class="small muted" style="margin-bottom:10px">Copialo e mandalo nella chat con Claude dove hai lavorato oggi (esercizi, correzioni, simulazione). ' +
        'Poi copia la sua risposta e incollala qui con <b>Incolla risposta di Claude</b>.</p>' +
        '<textarea id="cp-text" rows="16" readonly style="font-family:var(--mono,monospace);font-size:12.5px">' + U.esc(text) + '</textarea>',
      foot: '<button class="btn" data-close>Chiudi</button><button class="btn" data-next>Incolla risposta…</button><button class="btn primary" data-copy>' + ui().icon('copy') + 'Copia prompt</button>',
      onMount(el, close) {
        el.querySelector('[data-copy]').addEventListener('click', async () => {
          const ok = await U.copyText(text);
          if (!ok) { const t = el.querySelector('#cp-text'); t.focus(); t.select(); }
          ui().toast(ok ? 'Prompt copiato: incollalo nella chat con Claude' : 'Copia non riuscita: seleziona il testo e copialo a mano', ok ? 'ok' : 'error');
        });
        el.querySelector('[data-next]').addEventListener('click', () => { close(); openImport(date); });
      },
    });
  }

  function preview(info) {
    const E = SOS.engine, SIM = SOS.sim;
    const topicName = (id) => U.esc((E.topicsById[id] || { name: id }).name);
    let h = '<div class="list">';
    for (const { act, patch, existing } of info.logs) {
      const bits = [];
      if (patch.status) bits.push(E.STATUS_LABEL[patch.status]);
      if (patch.minutes != null) bits.push(U.fmtMin(patch.minutes));
      if (patch.understanding) bits.push('comprensione ' + patch.understanding + '/5');
      if (patch.toReview) bits.push('da riprendere: ' + patch.toReview.map(topicName).join(', '));
      if (patch.failedExercises) bits.push(patch.failedExercises.split('\n').length + ' esercizi non riusciti');
      h += '<div class="item small"><div style="flex:1"><b>' + (act.start || '') + ' ' + U.esc(act.title) + '</b>' + (existing ? ' <span class="chip warn">aggiorna la registrazione esistente</span>' : '') +
        '<div class="muted">' + bits.join(' · ') + '</div>' +
        (patch.notes ? '<div>' + U.esc(patch.notes) + '</div>' : '') + (patch.difficulties ? '<div class="faint">Difficoltà: ' + U.esc(patch.difficulties) + '</div>' : '') + '</div></div>';
    }
    for (const s of info.sims) {
      const r = s.review;
      h += '<div class="item small"><div style="flex:1"><b>Simulazione' + (s.trace ? ' · traccia ' + U.esc(s.trace) : '') + '</b>' +
        (s.existing && s.existing.grade ? ' <span class="chip warn">sostituisce il voto ' + U.esc(SIM.scoreLabel(s.existing)) + '</span>' : '') +
        (!s.existing ? ' <span class="chip info">registrata ora (non cronometrata)</span>' : '') +
        '<div class="muted">' + [s.score != null ? 'voto <b>' + String(s.score).replace('.', ',') + (s.lode ? ' e lode' : '') + '</b>' : 'senza voto',
          s.perExercise.map((p) => U.esc(p.label + ' ' + p.score)).join(', '), s.errorType ? 'errore: ' + SIM.ERROR_TYPES[s.errorType] : '',
          r.understanding ? 'comprensione ' + r.understanding + '/5' : '', s.minutes != null ? U.fmtMin(s.minutes) : ''].filter(Boolean).join(' · ') + '</div>' +
        (r.problemTopics.length ? '<div>Argomenti problematici: ' + r.problemTopics.map(topicName).join(', ') + '</div>' : '') +
        (r.text ? '<div style="margin-top:4px">' + U.esc(r.text) + '</div>' : '') + '</div></div>';
    }
    if (info.plan.length) {
      h += '<div class="item small"><div style="flex:1"><b>Ripasso in programma</b>' + info.plan.map((p) =>
        '<div>' + topicName(p.topicId) + ' <span class="muted">· entro ' + U.fmtDate(p.due) + '</span>' + (p.how ? '<div class="faint">' + U.esc(p.how) + '</div>' : '') + '</div>').join('') + '</div></div>';
    }
    if (info.traces && info.traces.length) {
      h += '<div class="item small"><div style="flex:1"><b>Registro tracce svolte</b><div class="muted">' + info.traces.map((t) =>
        U.esc(t.es.map((e) => e === 'es1' ? 'Es.1' : 'Es.2').join('+') + ' del ' + SOS.tracelog.label(t.id)) + (t.note ? ' <span class="faint">(' + U.esc(t.note) + ')</span>' : '')).join(' · ') + '</div></div></div>';
    }
    if (info.reviewed.length) {
      h += '<div class="item small"><div style="flex:1"><b>Ripassati oggi</b><div class="muted">' + info.reviewed.map((r) => topicName(r.topicId) + ' ' + r.quality + '/5').join(' · ') + '</div></div></div>';
    }
    h += '</div>';
    if (info.warnings.length) h += '<div class="callout warn small" style="margin-top:10px"><ul>' + info.warnings.map((w) => '<li>' + U.esc(w) + '</li>').join('') + '</ul></div>';
    return h;
  }

  function openImport(date) {
    ui().modal({
      title: 'Incolla la risposta di Claude',
      wide: true,
      body: '<p class="small muted" style="margin-bottom:10px">Incolla qui tutta la risposta di Claude (il blocco di testo che inizia con <span class="mono">```json</span>). Prima di scrivere ti mostro cosa verrà inserito' +
        (date ? ' per ' + U.fmtDate(date, { long: true }) : '') + '.</p>' +
        '<textarea id="ci-text" rows="10" placeholder="```json\n{ &quot;app&quot;: &quot;STUDY OS&quot;, &quot;kind&quot;: &quot;studyos-giornata&quot;, … }\n```" style="font-family:var(--mono,monospace);font-size:12.5px"></textarea>' +
        '<div id="ci-preview" style="margin-top:12px"></div>',
      foot: '<button class="btn" data-close>Annulla</button><button class="btn" data-check>Controlla</button><button class="btn primary" data-apply disabled>Inserisci nel registro</button>',
      onMount(el, close) {
        const $ = (q) => el.querySelector(q);
        let obj = null;
        const check = () => {
          obj = null; $('[data-apply]').disabled = true;
          const raw = $('#ci-text').value;
          if (!raw.trim()) { $('#ci-preview').innerHTML = ''; return; }
          try { obj = C().parse(raw); } catch (e) { $('#ci-preview').innerHTML = '<div class="callout danger small">' + U.esc(e.message) + '</div>'; return; }
          const info = C().inspect(store().state, obj);
          if (!info.ok) { obj = null; $('#ci-preview').innerHTML = '<div class="callout danger small">' + U.esc(info.error) + '</div>'; return; }
          if (date && info.date !== date) info.warnings.unshift('La risposta è per il ' + U.fmtDate(info.date, { long: true }) + ', non per il giorno aperto.');
          $('#ci-preview').innerHTML = '<h4>Cosa verrà inserito (' + U.fmtDate(info.date, { long: true }) + ')</h4>' + preview(info);
          $('[data-apply]').disabled = false;
        };
        $('#ci-text').addEventListener('input', U.debounce(check, 300));
        $('[data-check]').addEventListener('click', check);
        $('[data-apply]').addEventListener('click', async () => {
          if (!obj) return;
          const info = C().inspect(store().state, obj);
          const overwrite = info.logs.filter((x) => x.existing).length + info.sims.filter((x) => x.existing && x.existing.grade).length;
          if (overwrite && !(await ui().confirmDialog('La risposta aggiorna <b>' + overwrite + '</b> registrazioni già presenti (i campi indicati da Claude sostituiscono quelli salvati). Prima viene salvata un’istantanea dei dati. Continuare?', { ok: 'Inserisci' }))) return;
          try {
            const r = C().apply(store(), obj);
            close();
            ui().toast('Inserite ' + r.logs + ' attività, ' + r.sims + ' simulazioni, ' + r.plan + ' ripassi in programma' + (r.warnings.length ? ' (con ' + r.warnings.length + ' avvisi)' : ''), 'ok');
            if (info.date) SOS.app.go('#/day/' + info.date);
          } catch (e) { ui().toast(e.message, 'error'); }
        });
      },
    });
  }

  /**
   * Scheda "Fine giornata con Claude" (in fondo a Oggi): il prompt preimpostato del giorno
   * si copia con un tocco, si manda in chat, poi si incolla la risposta. Mostra a che punto è il registro.
   */
  function endOfDayCard(state, date, compact) {
    const E = SOS.engine;
    const acts = E.effective(state).byDate[date] || [];
    if (!acts.length) return '';
    const logged = acts.filter((a) => state.logs[a.id] && state.logs[a.id].status).length;
    const fromClaude = acts.filter((a) => state.logs[a.id] && state.logs[a.id].source === 'claude').length;
    const toGrade = acts.filter((a) => a.kind === 'simulazione').map((a) => SOS.sim.forActivity(state, a.id)).filter((s) => s && s.status === 'to_grade').length;
    const status = fromClaude
      ? '<span class="chip done">Inserito da Claude: ' + fromClaude + ' attività</span>'
      : '<span class="chip">' + logged + ' di ' + acts.length + ' attività registrate</span>';
    // compatta = dentro la scheda Oggi della dashboard (riga separata, senza istruzioni)
    return (compact ? '<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">' : '<div class="card" id="fine-giornata" style="margin-top:16px;border-color:var(--primary)">') +
      '<div class="card-head"><' + (compact ? 'h3' : 'h2') + '>Fine giornata con Claude</' + (compact ? 'h3' : 'h2') + '>' + status +
      (toGrade ? ' <span class="chip warn">simulazione da correggere</span>' : '') + '</div>' +
      (compact ? '' : '<ol class="small" style="margin:0 0 12px 18px;line-height:1.7">' +
        '<li><b>Copia il prompt</b>: è un messaggio già pronto con le attività di oggi e le istruzioni per Claude.</li>' +
        '<li>Incollalo nella chat con Claude dove hai studiato oggi. Claude risponde con un blocco di testo (JSON) con il resoconto: stato e tempo di ogni attività, comprensione, note, voto della simulazione, <b>cosa ripassare e come</b>.</li>' +
        '<li>Copia tutta la risposta di Claude, torna qui e premi <b>Incolla risposta</b>: registro, simulazioni e Ripasso si aggiornano da soli.</li></ol>') +
      '<div class="row tight"><button class="btn primary" data-eod-copy="' + date + '">' + ui().icon('copy') + '1 · Copia il prompt</button>' +
      '<button class="btn" data-eod-import="' + date + '">' + ui().icon('upload') + '2 · Incolla risposta</button>' +
      '<button class="btn ghost sm" data-eod-show="' + date + '">Vedi il testo</button></div></div>';
  }
  function bindEndOfDay(el) {
    el.querySelectorAll('[data-eod-copy]').forEach((b) => b.addEventListener('click', async () => {
      const date = b.dataset.eodCopy;
      const ok = await U.copyText(C().prompt(store().state, date));
      if (ok) ui().toast('Prompt copiato: incollalo nella chat con Claude', 'ok');
      else openPrompt(date); // copia bloccata dal browser: mostra il testo da copiare a mano
    }));
    el.querySelectorAll('[data-eod-import]').forEach((b) => b.addEventListener('click', () => openImport(b.dataset.eodImport)));
    el.querySelectorAll('[data-eod-show]').forEach((b) => b.addEventListener('click', () => openPrompt(b.dataset.eodShow)));
  }

  SOS.claudeUI = { openPrompt, openImport, endOfDayCard, bindEndOfDay };
})();
