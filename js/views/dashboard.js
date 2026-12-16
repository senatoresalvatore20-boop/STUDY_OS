/* Vista "Dashboard": panoramica della sessione. */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const E = SOS.engine;

  function examCard(e, today) {
    const d = U.diffDays(today, e.date);
    const past = d < 0;
    const daysTxt = past ? 'svolto' : d === 0 ? 'oggi' : d === 1 ? 'domani' : d;
    return '<div class="card exam ' + e.subject.toLowerCase() + (past ? ' past' : '') + '">' +
      '<div class="row tight" style="margin-bottom:8px">' + ui.subjChip(e.subject) + '<span class="chip">' + e.kind + '</span>' +
      (e.certainty === 'incerta' ? '<span class="chip warn">data incerta</span>' : '') + (e.overriddenBy ? '<span class="chip info">data aggiornata</span>' : '') + '</div>' +
      '<div class="days">' + daysTxt + (typeof daysTxt === 'number' ? '<small> giorni</small>' : '') + '</div>' +
      '<div style="margin-top:6px;font-weight:600">' + U.esc(e.title.replace(/ di (Meccanica Razionale|Termodinamica|Disegno)/, '')) + '</div>' +
      '<div class="small muted">' + U.fmtDate(e.date, { long: true }) + (e.certainty === 'incerta' && !e.overriddenBy ? ' o dopo' : '') + '</div></div>';
  }

  function render(el) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    const eff = E.effective(state);
    const ov = SOS.stats.overview(state, today);
    const all = ov.all;
    const todays = eff.byDate[today] || [];
    const dayMeta = E.dayByDate[today];
    const phase = dayMeta && dayMeta.phase ? E.phasesById[dayMeta.phase] : null;
    const started = today >= SOS.PLAN.meta.start;
    const exams = eff.exams.filter((e) => e.certainty !== 'condizionale').sort((a, b) => a.date.localeCompare(b.date));
    const lastBackup = state.meta.lastBackupAt;
    const logsCount = Object.values(state.logs).filter((x) => !x.deleted).length;

    let h = '';
    if (logsCount && (!lastBackup || U.diffDays(U.todayISO(new Date(lastBackup)), today) >= 3)) {
      h += '<div class="callout warn" style="margin-bottom:16px">' + (lastBackup ? 'L’ultimo backup esportato è del ' + U.fmtStamp(lastBackup) + '.' : 'Non hai ancora esportato un backup.') +
        ' I dati sono salvati nel browser: esporta un backup ogni tanto. <a href="#/data">Vai a Dati e backup</a></div>';
    }
    if (!started) {
      h += '<div class="callout info" style="margin-bottom:16px">Il piano inizia ' + U.fmtDate(SOS.PLAN.meta.start, { long: true }) + (U.diffDays(today, SOS.PLAN.meta.start) === 1 ? ' (domani)' : ' (tra ' + U.diffDays(today, SOS.PLAN.meta.start) + ' giorni)') +
        '. Intanto puoi consultare il calendario.</div>';
    }

    // Simulazione in corso: in cima, ben visibile
    const SIM = SOS.sim;
    const simAct = SIM.active(state);
    if (simAct) {
      h += '<a class="card" href="#/sim/timer" style="display:flex;gap:18px;align-items:center;margin-bottom:16px;color:inherit;text-decoration:none;border:2px solid var(--primary)">' +
        '<span class="sim-mini" style="font-size:34px" data-simclock="' + simAct.id + '">' + SIM.fmtClock(SIM.remainingMs(simAct)) + '</span>' +
        '<span style="flex:1;min-width:0"><b>' + U.esc(simAct.title) + '</b><br><span class="small muted">' + SIM.STATUS_LABEL[simAct.status] +
        (simAct.trace ? ' · traccia ' + U.esc(simAct.trace) : '') + ' · tempo rimanente</span></span><span class="btn sm primary">Apri il timer</span></a>';
    }

    h += '<div class="grid g5">' + exams.map((e) => examCard(e, today)).join('') + '</div>';

    // KPI
    h += '<div class="grid g4" style="margin-top:16px">' +
      '<div class="card kpi"><span class="label">Completamento del piano</span><span class="value">' + U.pct(all.completion) + '</span>' +
      ui.progressBar(all.completion, all.plannedMin ? all.plannedToDateMin / all.plannedMin : 0) +
      '<span class="sub">Fino a oggi: ' + U.pct(all.completionToDate) + ' di quanto previsto</span></div>' +
      '<div class="card kpi"><span class="label">Ore programmate</span><span class="value">' + U.fmtH(all.plannedMin) + '<small> h</small></span><span class="sub">' + U.fmtH(all.plannedToDateMin) + ' h fino a oggi</span></div>' +
      '<div class="card kpi"><span class="label">Ore svolte</span><span class="value">' + U.fmtH(all.actualMin) + '<small> h</small></span><span class="sub">' +
      (all.plannedToDateMin ? Math.round((all.actualMin / all.plannedToDateMin) * 100) + '% delle ore previste fino a oggi' : 'nessuna ora prevista finora') + '</span></div>' +
      '<div class="card kpi"><span class="label">Attività</span><div class="row tight" style="margin-top:4px">' +
      '<span class="chip done">' + all.done + ' completate</span><span class="chip partial">' + all.partial + ' parziali</span>' +
      '<span class="chip not_done">' + all.not_done + ' non completate</span><span class="chip unlogged">' + all.unlogged + ' da registrare</span></div>' +
      '<span class="sub">' + all.upcoming + ' in programma · ' + all.count + ' in totale</span></div></div>';

    // Oggi + materie
    h += '<div class="grid g2" style="margin-top:16px">';
    h += '<div class="card"><div class="card-head"><h2>Oggi</h2><span class="muted small">' + U.fmtDate(today, { long: true }) + '</span><span class="spacer"></span><a class="btn sm" href="#/day/' + today + '">Apri il registro</a></div>';
    if (phase) h += '<p class="small muted">' + (phase.n ? 'Fase ' + phase.n + ' · ' : '') + U.esc(phase.name) + ' — ' + U.esc(dayMeta.title) + '</p>';
    else if (dayMeta) h += '<p class="small muted">' + U.esc(dayMeta.title) + '</p>';
    if (!todays.length) h += ui.emptyState(dayMeta ? 'Nessuna attività pianificata oggi.' : 'Oggi non è nel piano.');
    else {
      const nowMin = U.nowMinutes();
      h += '<div class="list">' + todays.map((a) => {
        const st = E.statusOf(state, a, today);
        const isNow = a.start && a.end && U.timeToMin(a.start) <= nowMin && nowMin < U.timeToMin(a.end);
        return '<div class="item"><span class="dot ' + (st === 'done' || st === 'partial' || st === 'not_done' ? st : a.subject.toLowerCase()) + '" style="margin-top:7px"></span>' +
          '<div style="flex:1;min-width:0"><div class="small muted">' + ui.timeLabel(a) + ' · ' + E.subjectsById[a.subject].short + (isNow ? ' · <b style="color:var(--primary-text)">in corso</b>' : '') + '</div>' +
          '<div style="font-weight:560">' + U.esc(a.title) + '</div>' +
          (a.kind === 'simulazione' ? '<div class="row tight" style="margin-top:6px">' + SOS.simUI.actBlock(state, a) + '</div>' : '') + '</div>' + ui.statusChip(st) + '</div>';
      }).join('') + '</div>';
    }
    h += '</div>';

    h += '<div class="card"><div class="card-head"><h2>Stato delle materie</h2></div><div class="stack" style="gap:18px">';
    for (const s of SOS.PLAN.subjects) {
      const x = ov.bySubject[s.id];
      const next = E.upcomingExams(state, today).find((e) => e.subject === s.id);
      h += '<div><div class="row" style="justify-content:space-between"><a href="#/subjects/' + s.id + '" style="font-weight:620;color:var(--text)">' + s.name + '</a>' +
        '<span class="small muted">' + (next ? next.kind + ' tra ' + U.diffDays(today, next.date) + ' g' : 'esami conclusi') + '</span></div>' +
        '<div style="margin:6px 0">' + ui.progressBar(x.completion, x.plannedMin ? x.plannedToDateMin / x.plannedMin : 0, s.id.toLowerCase()) + '</div>' +
        '<div class="row small muted" style="gap:4px 14px"><span>Completamento <b style="color:var(--text)">' + U.pct(x.completion) + '</b></span>' +
        '<span>Ore ' + U.fmtH(x.actualMin) + ' / ' + U.fmtH(x.plannedToDateMin) + ' fino a oggi (' + U.fmtH(x.plannedMin) + ' totali)</span>' +
        '<span>Comprensione ' + (x.avgUnderstanding != null ? x.avgUnderstanding.toFixed(1).replace('.', ',') + '/5' : '—') + '</span>' +
        (x.not_done ? '<span style="color:var(--notdone)">' + x.not_done + ' non completate</span>' : '') + (x.unlogged ? '<span>' + x.unlogged + ' da registrare</span>' : '') + '</div></div>';
    }
    h += '<p class="small faint">La barra chiara indica la quota di piano che dovrebbe essere già svolta a oggi.</p></div></div></div>';

    // Ripasso
    const q = SOS.review.queue(state, today).filter((x) => !x.snoozed).slice(0, 5);
    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Da ripassare</h2><span class="spacer"></span><a class="btn sm" href="#/review">Apri il ripasso</a></div>' +
      (q.length ? '<div class="list">' + q.map((x) => '<div class="item"><span class="score ' + (x.score >= 60 ? 'hi' : x.score >= 35 ? 'mid' : 'lo') + '">' + x.score + '</span>' +
        '<div style="flex:1;min-width:0"><div style="font-weight:560">' + U.esc(x.topic.name) + '</div><div class="small muted">' + E.subjectsById[x.topic.subject].short + ' · ' + U.esc(x.reasons.join(' · ')) + '</div>' +
        (x.how.length ? '<div class="small" style="margin-top:2px">Come: ' + U.esc(x.how[0]) + '</div>' : '') + '</div></div>').join('') + '</div>'
        : ui.emptyState('La coda si riempie con il registro e con le indicazioni di Claude di fine giornata.')) + '</div>';

    el.innerHTML = h;
    SOS.simUI.bind(el);
  }

  SOS.views = SOS.views || {};
  SOS.views.dashboard = { title: 'Dashboard', render };
})();
