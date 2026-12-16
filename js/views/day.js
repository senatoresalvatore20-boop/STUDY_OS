/*
 * Vista "Registro giornaliero": le attività di un giorno del piano effettivo,
 * con registrazione rapida dello stato e registro dettagliato.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const E = SOS.engine;

  const TYPE_LABEL = { studio: 'Giorno di studio', viaggio: 'Viaggio', libero: 'Giorno libero', esame: 'Esame', riposo: 'Riposo', scarico: 'Scarico' };

  function actCard(state, a, today) {
    const st = E.statusOf(state, a, today);
    const l = E.logOf(state, a.id);
    const nowMin = U.nowMinutes();
    const isNow = a.date === today && a.start && a.end && U.timeToMin(a.start) <= nowMin && nowMin < U.timeToMin(a.end);
    const pm = U.blockMinutes(a);
    const traces = (a.traces || []).map((t) => '<span class="chip outline">Traccia ' + t.id.split('-').reverse().join('/') + (t.part !== 'completa' ? ' · ' + U.esc(t.part) : '') + '</span>').join('');
    const drawings = (a.drawings || []).map((d) => '<span class="chip outline">Tavola ' + d + '</span>').join('');
    const modNote = a.origin === 'added' ? '<span class="chip info">aggiunta</span>'
      : a.date !== a.originalDate ? '<span class="chip info">spostata dal ' + U.fmtDate(a.originalDate) + '</span>'
        : a.modIds.length ? '<span class="chip info">modificata</span>' : '';
    let logline = '';
    if (l) {
      const bits = [];
      if (l.minutes != null) bits.push('Tempo: <b>' + U.fmtMin(l.minutes) + '</b>' + (pm ? ' / ' + U.fmtMin(pm) : ''));
      if (l.understanding) bits.push('Comprensione: <b>' + l.understanding + '/5</b>');
      if (l.completedOn && l.completedOn !== a.date) bits.push('Svolta il ' + U.fmtDate(l.completedOn));
      if ((l.toReview || []).length || l.toReviewText) bits.push('Da riprendere: ' + ((l.toReview || []).length + (l.toReviewText ? 1 : 0)));
      if (l.failedExercises) bits.push('Esercizi non riusciti: ' + l.failedExercises.split('\n').filter((x) => x.trim()).length);
      if (l.difficulties) bits.push('Difficoltà: ' + U.esc(l.difficulties.slice(0, 80)) + (l.difficulties.length > 80 ? '…' : ''));
      logline = '<div class="logline">' + bits.filter(Boolean).map((b) => '<span>' + b + '</span>').join('') + '</div>';
    }
    const sb = (k, label, ic) => '<button class="btn sm status-btn ' + k + (l && l.status === k ? ' on' : '') + '" data-quick="' + k + '" data-id="' + a.id + '" title="' + label + '">' + ui.icon(ic) + '<span class="hide-sm">' + label + '</span></button>';
    return '<article class="act ' + a.subject.toLowerCase() + ' st-' + st + (isNow ? ' now' : '') + '" id="act-' + U.esc(a.id) + '">' +
      '<div class="time">' + (a.start ? a.start + (a.end ? '<small>' + a.end + '</small>' : '<small>fine n.d.</small>') : '<small>' + U.esc(a.timeNote || 'senza orario') + '</small>') +
      (pm ? '<small>' + U.fmtMin(pm) + '</small>' : '') + '</div>' +
      '<div><div class="row tight">' + ui.subjChip(a.subject) + '<span class="chip">' + ui.kindLabel(a.kind) + '</span>' + ui.statusChip(st) +
      (a.optional ? '<span class="chip warn">facoltativa</span>' : '') + (isNow ? '<span class="chip info">in corso</span>' : '') + modNote + '</div>' +
      '<div class="title">' + U.esc(a.title) + '</div>' +
      (a.detail ? '<div class="detail">' + U.esc(a.detail) + '</div>' : '') +
      (a.interpretation ? '<div class="detail faint small" style="margin-top:4px">Nota di trascrizione: ' + U.esc(a.interpretation) + '</div>' : '') +
      ((a.topics || []).length || traces || drawings ? '<div class="meta">' + (a.topics || []).map(ui.topicChip).join('') + traces + drawings + '</div>' : '') +
      logline +
      (a.kind === 'simulazione' ? '<div class="actions" style="margin-bottom:6px">' + SOS.simUI.actBlock(state, a) + '</div>' : '') +
      '<div class="actions">' + sb('done', 'Completata', 'check') + sb('partial', 'Parziale', 'half') + sb('not_done', 'Non completata', 'x') +
      '<button class="btn sm" data-log="' + a.id + '">' + ui.icon('edit') + 'Registro</button>' +
      '<span class="spacer"></span><button class="btn sm ghost" data-plan="' + a.id + '" title="Modifica la pianificazione">' + ui.icon('move') + '<span class="hide-sm">Pianificazione</span></button></div>' +
      '</div></article>';
  }

  function render(el, params) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    let date = params[0] && U.isISODate(params[0]) ? params[0] : today;
    const eff = E.effective(state);
    const day = E.dayByDate[date];
    const acts = eff.byDate[date] || [];
    const exams = eff.exams.filter((e) => e.date === date);
    const sum = SOS.stats.summarize(state, acts, today);
    const rules = SOS.PLAN.rules.filter((r) => r.from <= date && date <= r.to);
    const phase = day && day.phase ? E.phasesById[day.phase] : null;
    const outOfPlan = date < SOS.PLAN.meta.start || date > SOS.PLAN.meta.end;

    let h = '<div class="daynav" style="margin-bottom:18px">' +
      '<button class="btn icon" data-go="' + U.addDays(date, -1) + '" aria-label="Giorno precedente">' + ui.icon('left') + '</button>' +
      '<input type="date" id="day-pick" value="' + date + '" aria-label="Scegli il giorno" style="width:auto">' +
      '<button class="btn icon" data-go="' + U.addDays(date, 1) + '" aria-label="Giorno successivo">' + ui.icon('right') + '</button>' +
      (date !== today ? '<button class="btn" data-go="' + today + '">Oggi</button>' : '') +
      '<span class="spacer"></span>' +
      (acts.length ? '<button class="btn" data-cprompt title="Testo da mandare alla chat con Claude per compilare il registro di questo giorno">' + ui.icon('copy') + 'Prompt per Claude</button>' +
        '<button class="btn" data-cimport title="Incolla la risposta di Claude: registro e simulazioni si compilano da soli">' + ui.icon('upload') + 'Incolla risposta di Claude</button>' : '') +
      '<button class="btn" data-add>' + ui.icon('plus') + 'Aggiungi attività</button></div>';

    h += '<div class="card" style="margin-bottom:16px"><div class="row" style="align-items:flex-start">' +
      '<div style="flex:1;min-width:220px"><h2 style="font-size:20px">' + U.fmtDate(date, { long: true, year: true }) + '</h2>' +
      '<div class="row tight" style="margin-top:6px">' +
      (day ? '<span class="chip">' + TYPE_LABEL[day.type] + '</span>' : '') +
      (phase ? '<span class="chip info">' + (phase.n ? 'Fase ' + phase.n + ' · ' : '') + U.esc(phase.name) + '</span>' : '') +
      (day && day.page ? '<span class="page-ref">PDF p. ' + day.page + '</span>' : '') + '</div>' +
      (day ? '<p style="margin-top:10px;font-weight:600">' + U.esc(day.title) + '</p>' : outOfPlan ? '<p class="muted" style="margin-top:10px">Giorno fuori dal piano (16 dicembre – 24 febbraio).</p>' : '') +
      '</div>' +
      (acts.length ? '<div class="grid g3" style="min-width:300px;flex:1;max-width:520px">' +
        '<div class="kpi"><span class="label">Programmate</span><span class="value">' + U.fmtH(sum.plannedMin) + '<small> h</small></span></div>' +
        '<div class="kpi"><span class="label">Svolte</span><span class="value">' + U.fmtH(sum.actualMin) + '<small> h</small></span></div>' +
        '<div class="kpi"><span class="label">Completamento</span><span class="value">' + U.pct(sum.completion) + '</span></div></div>' : '') +
      '</div></div>';

    exams.forEach((e) => {
      h += '<div class="callout danger" style="margin-bottom:12px"><b>' + U.esc(e.title) + '</b>' + (e.certainty === 'incerta' ? ' (data incerta: ' + U.esc(e.label || '') + ')' : '') +
        (e.detail ? '<br><span class="small">' + U.esc(e.detail) + '</span>' : '') + '</div>';
    });
    if (day && day.notes && day.notes.length) h += '<div class="callout info" style="margin-bottom:12px"><ul>' + day.notes.map((n) => '<li>' + U.esc(n) + '</li>').join('') + '</ul></div>';

    if (!acts.length) {
      h += '<div class="card">' + ui.emptyState(day && day.type !== 'studio' ? 'Nessuna attività pianificata per questo giorno.' : 'Nessuna attività in questo giorno.') + '</div>';
    } else {
      h += acts.map((a) => actCard(state, a, today)).join('');
    }
    const cancelled = eff.cancelled.filter((a) => a.date === date);
    if (cancelled.length) h += '<p class="small muted" style="margin-top:12px">Tolte dal piano in questo giorno: ' + cancelled.map((a) => U.esc(a.title)).join(' · ') + ' (vedi sezione Piano).</p>';
    // Attività previste oggi nel piano originale ma spostate in un altro giorno
    const movedAway = eff.list.filter((a) => a.originalDate === date && a.date !== date);
    if (movedAway.length) h += '<p class="small muted" style="margin-top:12px">Spostate in un altro giorno: ' + movedAway.map((a) =>
      U.esc(a.title) + ' → <a href="#/day/' + a.date + '">' + U.fmtDate(a.date) + '</a>').join(' · ') + '</p>';

    if (rules.length) {
      h += '<details class="acc" style="margin-top:18px"><summary>Regole del piano valide oggi (' + rules.length + ')</summary><div class="acc-body"><ul>' +
        rules.map((r) => '<li>' + U.esc(r.text) + ' <span class="page-ref">p. ' + r.page + '</span></li>').join('') + '</ul></div></details>';
    }
    el.innerHTML = h;

    el.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => SOS.app.go('#/day/' + b.dataset.go)));
    el.querySelector('#day-pick').addEventListener('change', (e) => { if (U.isISODate(e.target.value)) SOS.app.go('#/day/' + e.target.value); });
    el.querySelector('[data-add]').addEventListener('click', () => SOS.forms.openAddActivity(date));
    if (el.querySelector('[data-cprompt]')) el.querySelector('[data-cprompt]').addEventListener('click', () => SOS.claudeUI.openPrompt(date));
    if (el.querySelector('[data-cimport]')) el.querySelector('[data-cimport]').addEventListener('click', () => SOS.claudeUI.openImport(date));
    el.querySelectorAll('[data-quick]').forEach((b) => b.addEventListener('click', () => SOS.forms.quickStatus(b.dataset.id, b.dataset.quick)));
    el.querySelectorAll('[data-log]').forEach((b) => b.addEventListener('click', () => SOS.forms.openLog(b.dataset.log)));
    el.querySelectorAll('[data-plan]').forEach((b) => b.addEventListener('click', () => SOS.forms.openPlanEdit(b.dataset.plan)));
    SOS.simUI.bind(el); // Start / Inserisci voto sulle simulazioni

    // Apertura diretta del registro di un'attività (dal calendario)
    if (params[1]) {
      const id = decodeURIComponent(params[1]);
      const card = document.getElementById('act-' + id);
      if (card) card.scrollIntoView({ block: 'center' });
      history.replaceState(null, '', '#/day/' + date);
      if (eff.byId[id]) SOS.forms.openLog(id);
    } else if (date === today) {
      const cur = el.querySelector('.act.now');
      if (cur && !SOS.app.keepScroll) cur.scrollIntoView({ block: 'center' });
    }
  }

  SOS.views = SOS.views || {};
  SOS.views.day = { title: 'Registro giornaliero', render };
})();
