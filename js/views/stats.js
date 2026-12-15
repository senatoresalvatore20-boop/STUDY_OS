/* Vista "Statistiche": grafici interattivi su ore, completamento, materie, comprensione e recuperi. */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const E = SOS.engine;
  const COLORS = { MR: 'var(--mr)', TD: 'var(--td)', DIS: 'var(--dis)' };
  let range = 'all';
  let gran = 'day';

  function rangeDates(today) {
    const S = SOS.PLAN.meta.start, End = SOS.PLAN.meta.end;
    const clampTo = (d) => (d < S ? S : d > End ? End : d);
    if (range === 'week') { const ws = U.weekStart(clampTo(today)); return [ws < S ? S : ws, U.addDays(ws, 6) > End ? End : U.addDays(ws, 6)]; }
    if (range === '14') { const to = clampTo(today); const from = U.addDays(to, -13); return [from < S ? S : from, to]; }
    const ph = E.phasesById[range];
    if (ph) return [ph.from, ph.to];
    return [S, End];
  }

  function render(el) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    const [from, to] = rangeDates(today);
    const eff = E.effective(state);
    const acts = eff.list.filter((a) => a.date >= from && a.date <= to);
    const sum = SOS.stats.summarize(state, acts, today);
    const rows = SOS.stats.daily(state, from, to, today);
    const weeks = SOS.stats.weekly(rows);
    const fmtH = (v) => (Math.round(v * 10) / 10).toLocaleString('it-IT') + ' h';

    let h = '<div class="row" style="margin-bottom:16px"><label class="small muted" for="st-range">Periodo</label><select id="st-range" style="width:auto">' +
      [['all', 'Tutto il piano'], ['week', 'Settimana corrente'], ['14', 'Ultimi 14 giorni']].concat(SOS.PLAN.phases.map((p) => [p.id, (p.n ? 'Fase ' + p.n + ' · ' : '') + p.name]))
        .map(([k, v]) => '<option value="' + k + '"' + (range === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select>' +
      '<span class="small muted">' + U.fmtDate(from) + ' – ' + U.fmtDate(to) + '</span><span class="spacer"></span>' +
      '<div class="seg" data-gran><button data-v="day" class="' + (gran === 'day' ? 'on' : '') + '">Giorni</button><button data-v="week" class="' + (gran === 'week' ? 'on' : '') + '">Settimane</button></div></div>';

    h += '<div class="grid g4">' +
      '<div class="card kpi"><span class="label">Ore programmate</span><span class="value">' + U.fmtH(sum.plannedMin) + '<small> h</small></span><span class="sub">' + U.fmtH(sum.plannedToDateMin) + ' h fino a oggi</span></div>' +
      '<div class="card kpi"><span class="label">Ore effettive</span><span class="value">' + U.fmtH(sum.actualMin) + '<small> h</small></span><span class="sub">' + (sum.plannedToDateMin ? Math.round((sum.actualMin / sum.plannedToDateMin) * 100) + '% del previsto a oggi' : '—') + '</span></div>' +
      '<div class="card kpi"><span class="label">Completamento</span><span class="value">' + U.pct(sum.completionToDate) + '</span><span class="sub">di quanto previsto fino a oggi · ' + U.pct(sum.completion) + ' del periodo</span></div>' +
      '<div class="card kpi"><span class="label">Comprensione media</span><span class="value">' + (sum.avgUnderstanding != null ? sum.avgUnderstanding.toFixed(1).replace('.', ',') : '—') + '<small> /5</small></span><span class="sub">' + sum.understanding.length + ' valutazioni</span></div></div>';

    h += '<div class="grid g2" style="margin-top:16px">' +
      '<div class="card"><div class="card-head"><h2>Ore programmate e ore effettive</h2></div><div id="c1"></div></div>' +
      '<div class="card"><div class="card-head"><h2>Completamento ' + (gran === 'day' ? 'giornaliero' : 'settimanale') + '</h2></div><div id="c2"></div></div>' +
      '<div class="card"><div class="card-head"><h2>Avanzamento per materia</h2></div><div id="c3"></div></div>' +
      '<div class="card"><div class="card-head"><h2>Andamento della comprensione</h2><span class="small muted">media settimanale</span></div><div id="c4"></div></div>' +
      '<div class="card"><div class="card-head"><h2>Argomenti più problematici</h2><span class="spacer"></span><a class="small" href="#/review">Ripasso</a></div><div id="c5"></div></div>' +
      '<div class="card"><div class="card-head"><h2>Distribuzione del tempo</h2></div><div class="grid g2" style="align-items:center"><div id="c6a"></div><div id="c6b"></div></div></div>' +
      '<div class="card"><div class="card-head"><h2>Attività recuperate e saltate</h2></div><div id="c7"></div></div>' +
      '<div class="card"><div class="card-head"><h2>Ore per materia</h2><span class="small muted">' + (gran === 'day' ? 'per giorno' : 'per settimana') + ', effettive</span></div><div id="c8"></div></div>' +
      '</div>';
    el.innerHTML = h;

    const series = gran === 'day' ? rows : weeks;
    const labels = gran === 'day' ? rows.map((r) => U.fmtDate(r.date, { noWeekday: true })) : weeks.map((w) => 'sett. ' + U.fmtDate(w.week, { noWeekday: true }));
    const tipTitle = (i) => (gran === 'day' ? U.fmtDate(rows[i].date, { long: true }) : 'Settimana dal ' + U.fmtDate(weeks[i].week));

    SOS.charts.mount(el.querySelector('#c1'), 'bars', {
      labels, tipTitle, yFmt: fmtH,
      series: [
        { key: 'p', name: 'Programmate', color: 'var(--border-strong)', values: series.map((r) => r.plannedMin / 60) },
        { key: 'a', name: 'Effettive', color: 'var(--primary)', values: series.map((r) => r.actualMin / 60) },
      ],
    });
    const past = series.map((r) => (r.completion == null ? null : Math.round(r.completion * 100)));
    SOS.charts.mount(el.querySelector('#c2'), gran === 'day' ? 'bars' : 'lines', gran === 'day'
      ? { labels, tipTitle, yMax: 100, yFmt: (v) => Math.round(v) + '%', series: [{ key: 'c', name: 'Completamento', color: 'var(--done)', values: past.map((v) => v || 0) }] }
      : { labels, tipTitle, yMin: 0, yMax: 100, yFmt: (v) => Math.round(v) + '%', series: [{ key: 'c', name: 'Completamento', color: 'var(--done)', values: past }] });

    const bys = SOS.stats.bySubject(state, today);
    const subjInRange = {};
    for (const s of SOS.stats.SUBJ) subjInRange[s] = SOS.stats.summarize(state, acts.filter((a) => a.subject === s), today);
    el.querySelector('#c3').innerHTML = SOS.PLAN.subjects.map((s) => {
      const x = subjInRange[s.id];
      return '<div style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><b>' + s.name + '</b><span class="small muted">' + U.pct(x.completion) + ' · ' +
        U.fmtH(x.actualMin) + ' / ' + U.fmtH(x.plannedMin) + ' h</span></div><div style="margin-top:6px">' + ui.progressBar(x.completion, x.plannedMin ? x.plannedToDateMin / x.plannedMin : 0, s.id.toLowerCase()) + '</div>' +
        '<div class="row tight small" style="margin-top:6px"><span class="chip done">' + x.done + '</span><span class="chip partial">' + x.partial + '</span><span class="chip not_done">' + x.not_done + '</span><span class="chip unlogged">' + x.unlogged + ' da registrare</span><span class="chip">' + x.upcoming + ' in programma</span></div></div>';
    }).join('') + '<p class="small faint">Tutto il piano: ' + SOS.PLAN.subjects.map((s) => s.short + ' ' + U.pct(bys[s.id].completion)).join(' · ') + '</p>';

    const trend = SOS.stats.understandingTrend(state).filter((r) => r.week >= U.weekStart(from) && r.week <= to);
    SOS.charts.mount(el.querySelector('#c4'), 'lines', {
      labels: trend.map((r) => U.fmtDate(r.week, { noWeekday: true })), tipTitle: (i) => 'Settimana dal ' + U.fmtDate(trend[i].week), yMin: 1, yMax: 5,
      yFmt: (v) => (Math.round(v * 10) / 10).toLocaleString('it-IT'),
      series: SOS.PLAN.subjects.map((s) => ({ key: s.id, name: s.short, color: COLORS[s.id], values: trend.map((r) => r[s.id]) })),
    });
    if (!trend.length) el.querySelector('#c4').innerHTML = ui.emptyState('Compare quando registri il livello di comprensione.');

    const prob = SOS.stats.problematic(state, 10, today);
    SOS.charts.mount(el.querySelector('#c5'), 'hbars', {
      max: 100, empty: 'Nessun argomento problematico, per ora.',
      items: prob.map((x) => ({ label: E.subjectsById[x.topic.subject].short + ' · ' + x.topic.name, value: x.score, valueLabel: x.score + '/100', color: COLORS[x.topic.subject], tip: U.esc(x.reasons.join(' · ')) })),
    });

    SOS.charts.mount(el.querySelector('#c6a'), 'donut', {
      size: 170, fmt: (m) => U.fmtH(m) + ' h', center: U.fmtH(sum.actualMin) + ' h', centerSub: 'effettive',
      items: SOS.PLAN.subjects.map((s) => ({ key: s.id, label: s.short, value: subjInRange[s.id].actualMin, color: COLORS[s.id] })),
    });
    SOS.charts.mount(el.querySelector('#c6b'), 'donut', {
      size: 170, fmt: (m) => U.fmtH(m) + ' h', center: U.fmtH(sum.plannedMin) + ' h', centerSub: 'programmate',
      items: SOS.PLAN.subjects.map((s) => ({ key: s.id, label: s.short, value: subjInRange[s.id].plannedMin, color: COLORS[s.id] })),
    });

    const rec = SOS.stats.recovery(state, today);
    SOS.charts.mount(el.querySelector('#c7'), 'donut', {
      size: 170, fmt: (v) => v + ' attività', center: String(rec.recovered), centerSub: 'recuperate',
      items: [
        { key: 'r', label: 'Recuperate', value: rec.recovered, color: 'var(--done)' },
        { key: 's', label: 'Saltate (non completate)', value: rec.skipped, color: 'var(--notdone)' },
        { key: 'u', label: 'Passate da registrare', value: rec.unlogged, color: 'var(--unlogged)' },
      ],
    });
    el.querySelector('#c7').insertAdjacentHTML('beforeend', '<p class="small muted" style="margin-top:8px">Recuperata = svolta in un giorno successivo a quello previsto (o spostata in avanti e poi svolta). ' +
      rec.moved + ' attività spostate, ' + rec.cancelled + ' tolte dal piano.</p>');

    SOS.charts.mount(el.querySelector('#c8'), 'bars', {
      labels, tipTitle, yFmt: fmtH, stacked: true,
      series: SOS.PLAN.subjects.map((s) => ({ key: s.id, name: s.short, color: COLORS[s.id], values: series.map((r) => r.bySubject[s.id].actualMin / 60) })),
    });

    el.querySelector('#st-range').addEventListener('change', (e) => { range = e.target.value; render(el); });
    el.querySelector('[data-gran]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { gran = b.dataset.v; render(el); } });
  }

  SOS.views = SOS.views || {};
  SOS.views.stats = { title: 'Statistiche', render };
})();
