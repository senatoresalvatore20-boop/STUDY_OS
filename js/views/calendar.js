/* Vista "Calendario": mese e settimana del piano effettivo. Il giorno si apre nel Registro. */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const E = SOS.engine;
  const filters = new Set(['MR', 'TD', 'DIS']); // materie visibili (stato della sessione)

  function defaultDate() {
    const t = U.todayISO();
    if (t < SOS.PLAN.meta.start) return SOS.PLAN.meta.start;
    if (t > SOS.PLAN.meta.end) return SOS.PLAN.meta.end;
    return t;
  }

  function header(mode, label, prev, next) {
    return '<div class="row" style="margin-bottom:16px">' +
      '<div class="seg"><button data-mode="month" class="' + (mode === 'month' ? 'on' : '') + '">Mese</button><button data-mode="week" class="' + (mode === 'week' ? 'on' : '') + '">Settimana</button><button data-mode="day">Giorno</button></div>' +
      '<button class="btn icon" data-nav="' + prev + '" aria-label="Precedente">' + ui.icon('left') + '</button>' +
      '<h2 style="min-width:190px;text-align:center">' + label + '</h2>' +
      '<button class="btn icon" data-nav="' + next + '" aria-label="Successivo">' + ui.icon('right') + '</button>' +
      '<button class="btn" data-today>Oggi</button><span class="spacer"></span>' +
      '<div class="row tight">' + SOS.PLAN.subjects.map((s) => '<button class="chip ' + (filters.has(s.id) ? s.id.toLowerCase() + ' selected' : 'outline') + '" data-filter="' + s.id + '">' + s.short + '</button>').join('') + '</div></div>';
  }

  function month(el, ym) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    const eff = E.effective(state);
    const first = ym + '-01';
    const [y, m] = ym.split('-').map(Number);
    const nextYm = m === 12 ? (y + 1) + '-01' : y + '-' + U.pad(m + 1);
    const prevYm = m === 1 ? (y - 1) + '-12' : y + '-' + U.pad(m - 1);
    const last = U.addDays(nextYm + '-01', -1);
    const start = U.weekStart(first), end = U.addDays(U.weekStart(last), 6);
    let h = header('month', U.MONTHS[m - 1] + ' ' + y, 'month/' + prevYm, 'month/' + nextYm);
    h += '<div class="month">' + ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].map((d) => '<div class="dow">' + d + '</div>').join('');
    for (const d of U.rangeDays(start, end)) {
      if (d.slice(0, 7) !== ym) { h += '<div class="mcell out"></div>'; continue; }
      const acts = (eff.byDate[d] || []).filter((a) => filters.has(a.subject));
      const meta = E.dayByDate[d];
      const exams = eff.exams.filter((e) => e.date === d && e.certainty !== 'condizionale');
      const bySubj = U.groupBy(acts, (a) => a.subject);
      const sum = SOS.stats.summarize(state, acts, today);
      const tipLines = acts.map((a) => ui.timeLabel(a) + ' · ' + E.subjectsById[a.subject].short + ' · ' + U.esc(a.title.slice(0, 60)) + ' — ' + E.STATUS_LABEL[E.statusOf(state, a, today)]);
      h += '<button class="mcell' + (d === today ? ' today' : '') + '" data-day="' + d + '"' + (tipLines.length ? ' data-tip="' + U.esc('<b>' + U.fmtDate(d) + '</b><br>' + tipLines.join('<br>')) + '"' : '') + '>' +
        '<span class="n">' + Number(d.slice(8)) + (meta && meta.type !== 'studio' ? '<span class="tag">' + ({ viaggio: 'viaggio', libero: 'libero', esame: '', riposo: 'riposo', scarico: 'scarico' }[meta.type] || '') + '</span>' : '') + '</span>' +
        exams.map((e) => '<span class="examtag">' + e.subject + ' ' + e.kind + (e.certainty === 'incerta' ? '?' : '') + '</span>').join('') +
        (SOS.sim.finished(state).some((s) => s.date === d && s.status === 'to_grade') ? '<span class="chip to_grade" style="font-size:10.5px;padding:0 6px;align-self:flex-start">da correggere</span>' : '') +
        Object.entries(bySubj).map(([s, list]) => '<span class="pill ' + s.toLowerCase() + '"><span>' + E.subjectsById[s].short + '</span><span>' + U.fmtH(U.sum(list, U.blockMinutes)) + 'h</span></span>').join('') +
        (acts.length && d <= today ? '<span class="prog"><span style="width:' + Math.round(sum.completion * 100) + '%"></span></span>' : '') +
        '</button>';
    }
    h += '</div><p class="small faint" style="margin-top:10px">La sottile barra verde in fondo a ogni giorno passato indica il completamento. Tocca un giorno per aprire il registro.</p>';
    el.innerHTML = h;
  }

  function week(el, startDate) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    const eff = E.effective(state);
    const ws = U.weekStart(startDate);
    const daysArr = U.rangeDays(ws, U.addDays(ws, 6));
    const H0 = 6, H1 = 22, PX = 0.9; // ore visibili e pixel per minuto
    const height = (H1 - H0) * 60 * PX;
    const label = U.fmtDate(ws, { noWeekday: true }) + ' – ' + U.fmtDate(U.addDays(ws, 6), { noWeekday: true, year: true });
    let h = header('week', label, 'week/' + U.addDays(ws, -7), 'week/' + U.addDays(ws, 7));
    h += '<div class="card" style="padding:0;overflow:auto"><div class="week">';
    h += '<div class="head"></div>' + daysArr.map((d) => {
      const exams = eff.exams.filter((e) => e.date === d && e.certainty !== 'condizionale');
      return '<div class="head' + (d === today ? ' today' : '') + '" data-day="' + d + '">' + U.fmtDate(d) + exams.map((e) => '<br><span class="examtag" style="display:inline-block;margin-top:3px;font-size:11px;color:#fff;background:var(--notdone);border-radius:5px;padding:0 5px">' + e.subject + ' ' + e.kind + '</span>').join('') + '</div>';
    }).join('');
    // attività senza orario
    h += '<div class="head" style="font-size:11px;color:var(--faint);text-align:right">senza<br>orario</div>' + daysArr.map((d) => {
      const list = (eff.byDate[d] || []).filter((a) => !a.start && filters.has(a.subject));
      return '<div class="col"><div class="untimed">' + list.map((a) => block(state, a, today, null)).join('') + '</div></div>';
    }).join('');
    // griglia oraria
    let hoursCol = '<div class="hours" style="height:' + height + 'px">';
    for (let hh = H0; hh <= H1; hh++) hoursCol += '<span class="hour-label" style="top:' + (hh - H0) * 60 * PX + 'px">' + U.pad(hh) + ':00</span>';
    h += hoursCol + '</div>';
    for (const d of daysArr) {
      let col = '<div class="col" style="height:' + height + 'px">';
      for (let hh = H0; hh <= H1; hh++) col += '<div class="hour-line" style="top:' + (hh - H0) * 60 * PX + 'px"></div>';
      if (d === today) {
        const nm = U.nowMinutes();
        if (nm >= H0 * 60 && nm <= H1 * 60) col += '<div class="nowline" style="top:' + (nm - H0 * 60) * PX + 'px"></div>';
      }
      for (const a of (eff.byDate[d] || []).filter((x) => x.start && filters.has(x.subject))) {
        const s = U.timeToMin(a.start), e = a.end ? U.timeToMin(a.end) : s + 60;
        col += block(state, a, today, { top: (s - H0 * 60) * PX, height: Math.max(18, (e - s) * PX - 2) });
      }
      h += col + '</div>';
    }
    h += '</div></div><p class="small faint" style="margin-top:10px">Bordo sinistro verde: completata · arancione: parziale · rosso: non completata. Tocca un blocco per registrarlo.</p>';
    el.innerHTML = h;
  }

  function block(state, a, today, pos) {
    const st = E.statusOf(state, a, today);
    const style = pos ? ' style="top:' + pos.top + 'px;height:' + pos.height + 'px"' : '';
    const sim = a.kind === 'simulazione' ? SOS.sim.forActivity(state, a.id) : null;
    const simTxt = sim ? SOS.sim.STATUS_LABEL[sim.status] + (sim.status === 'graded' ? ' · ' + SOS.sim.scoreLabel(sim) : '') : '';
    const tip = '<b>' + ui.timeLabel(a) + '</b> · ' + E.subjectsById[a.subject].short + '<br>' + U.esc(a.title) + '<br>' + E.STATUS_LABEL[st] + (sim ? '<br>Simulazione: ' + U.esc(simTxt) : '');
    return '<div class="wblock ' + a.subject.toLowerCase() + ' st-' + st + '"' + style + ' data-act="' + U.esc(a.id) + '" data-date="' + a.date + '" data-tip="' + U.esc(tip) + '">' +
      (pos ? '<b>' + a.start + '</b>' : '') + U.esc(a.title) +
      (sim ? '<span class="chip ' + sim.status + '" style="display:inline-block;margin-top:3px;font-size:10.5px;padding:0 6px">' + U.esc(simTxt) + '</span>' : '') + '</div>';
  }

  function render(el, params) {
    const mode = params[0] === 'week' ? 'week' : 'month';
    const arg = params[1];
    if (mode === 'month') month(el, arg && /^\d{4}-\d{2}$/.test(arg) ? arg : defaultDate().slice(0, 7));
    else week(el, arg && U.isISODate(arg) ? arg : defaultDate());
    const cur = mode === 'month' ? (arg || defaultDate().slice(0, 7)) + '-01' : arg || defaultDate();
    el.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
      const m = b.dataset.mode;
      const base = mode === 'month' && cur.slice(0, 7) === U.todayISO().slice(0, 7) ? U.todayISO() : cur;
      if (m === 'day') SOS.app.go('#/day/' + (mode === 'week' ? U.weekStart(cur) <= U.todayISO() && U.todayISO() <= U.addDays(U.weekStart(cur), 6) ? U.todayISO() : U.weekStart(cur) : base));
      else SOS.app.go('#/calendar/' + m + '/' + (m === 'month' ? base.slice(0, 7) : base));
    }));
    el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => SOS.app.go('#/calendar/' + b.dataset.nav)));
    el.querySelector('[data-today]').addEventListener('click', () => SOS.app.go('#/calendar/' + mode + '/' + (mode === 'month' ? U.todayISO().slice(0, 7) : U.todayISO())));
    el.querySelectorAll('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      const s = b.dataset.filter;
      if (filters.has(s) && filters.size > 1) filters.delete(s); else filters.add(s);
      render(el, params);
    }));
    el.querySelectorAll('[data-day]').forEach((b) => b.addEventListener('click', () => SOS.app.go('#/day/' + b.dataset.day)));
    el.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => SOS.app.go('#/day/' + b.dataset.date + '/' + encodeURIComponent(b.dataset.act))));
  }

  SOS.views = SOS.views || {};
  SOS.views.calendar = { title: 'Calendario', render };
})();
