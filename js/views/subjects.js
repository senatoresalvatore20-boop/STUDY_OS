/*
 * Vista "Materie": per ogni materia esami, fasi, argomenti (semaforo verde/giallo/rosso, importanza,
 * stato del ripasso), tracce di Meccanica Razionale, tavole di Disegno e verifiche da fare.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const E = SOS.engine;

  function setTopic(topicId, patch, audit) {
    SOS.app.store.update((s) => { s.topicState[topicId] = Object.assign({}, s.topicState[topicId], patch, { updatedAt: U.nowISO() }); }, audit);
  }

  function topicsTable(state, subject, qmap) {
    const groups = U.groupBy(SOS.PLAN.topics.filter((t) => t.subject === subject), (t) => t.group);
    let h = '';
    for (const [g, list] of Object.entries(groups)) {
      h += '<h3 style="margin:18px 0 8px">' + U.esc(g) + '</h3><div class="table-wrap"><table class="tbl"><thead><tr><th>Argomento</th><th class="hide-sm">Dal piano</th><th>Colore</th><th>Importanza</th><th class="hide-sm">Ripasso</th></tr></thead><tbody>';
      for (const t of list) {
        const ts = state.topicState[t.id] || {};
        const q = qmap[t.id];
        const info = [t.source && t.source !== '—' ? t.source : '', t.firstPass ? 'prima passata ' + t.firstPass : '', t.secondPass ? 'ripasso ' + t.secondPass : '',
          t.freq ? 'frequenza: ' + t.freq : '', t.trained ? 'allenata per lo scritto: ' + t.trained : '', t.quizDate ? 'studio per il quiz: ' + U.fmtDate(t.quizDate) : ''].filter(Boolean).join(' · ');
        h += '<tr><td><b>' + U.esc(t.name) + '</b>' + (t.proofs ? '<div class="small muted" style="margin-top:3px">' + (t.group.startsWith('Moduli') ? 'Dimostrazioni: ' : '') + U.esc(t.proofs) + '</div>' : '') +
          '<div class="small faint only-sm">' + U.esc(info) + '</div></td>' +
          '<td class="small muted hide-sm" style="max-width:260px">' + U.esc(info) + ' <span class="page-ref">p. ' + t.page + '</span></td>' +
          '<td><div class="sem" data-topic="' + t.id + '">' + [['g', 'verde'], ['y', 'giallo'], ['r', 'rosso']].map(([c, n]) => '<button class="' + c + (ts.color === c ? ' on' : '') + '" data-c="' + c + '" title="' + n + '" aria-label="' + n + '"></button>').join('') + '</div></td>' +
          '<td><select data-imp="' + t.id + '" style="width:auto;min-height:34px;padding:4px 8px" title="' + U.esc(t.importanceSource || '') + '">' +
          [[4, 'massima'], [3, 'alta'], [2, 'media'], [1, 'bassa']].map(([v, n]) => '<option value="' + v + '"' + ((ts.importance || t.importance) === v ? ' selected' : '') + '>' + n + '</option>').join('') + '</select>' +
          (ts.importance && ts.importance !== t.importance ? '<div class="small faint">piano: ' + t.importance + '</div>' : '') + '</td>' +
          '<td class="small hide-sm">' + (q ? (q.due ? 'prossimo ' + U.fmtDate(q.due) : 'da recuperare') + (q.avgQ != null ? '<br>comprensione ' + q.avgQ.toFixed(1).replace('.', ',') : '') : '<span class="faint">—</span>') + '</td></tr>';
      }
      h += '</tbody></table></div>';
    }
    return h;
  }

  function tracesSection(state) {
    const eff = E.effective(state);
    let h = '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Tracce dello scritto</h2></div><p class="small muted">' + U.esc(SOS.PLAN.traceGoal) + '</p>' +
      '<div class="table-wrap" style="margin:10px 0"><table class="tbl"><thead><tr><th>Gruppo</th><th class="num">Tracce</th><th>Uso</th></tr></thead><tbody>' +
      SOS.PLAN.traceGroups.map((g) => '<tr><td>' + g.label + '</td><td class="num">' + g.count + '</td><td>' + U.esc(g.use) + '</td></tr>').join('') + '</tbody></table></div>';
    h += '<div class="table-wrap"><table class="tbl"><thead><tr><th>Traccia</th><th>Uso nel piano</th><th>Stato</th><th>Voto / esito</th></tr></thead><tbody>';
    const traces = E.tracesOf(state);
    for (const t of traces) {
      const tr = state.traces[t.id] || {};
      const uses = t.uses.map((u) => {
        const a = eff.byId[u.activityId] || E.originalById[u.activityId];
        const st = a ? E.statusOf(state, a) : 'future';
        return '<a href="#/day/' + (a ? a.date : u.date) + '">' + U.fmtDate(a ? a.date : u.date) + '</a> · ' + U.esc(u.part) + ' ' + ui.statusChip(st);
      });
      h += '<tr><td class="mono">' + t.label + '<div class="small faint">' + SOS.PLAN.traceGroups.find((g) => g.id === t.group).label + '</div></td><td class="small">' + (t.removed ? '<span class="faint">Non più nel piano (sostituita con una modifica)</span>' : uses.join('<br>')) + '</td>' +
        '<td class="small">' + t.uses.length + (t.uses.length === 1 ? ' uso' : ' usi') + '</td>' +
        '<td><input type="text" data-trace="' + t.id + '" value="' + U.esc(tr.score || '') + '" placeholder="es. 18/30, Es.1 ok" style="min-width:140px"></td></tr>';
    }
    h += '</tbody></table></div><p class="small faint" style="margin-top:8px">Il piano (con le tue modifiche) nomina ' + traces.filter((t) => !t.removed).length + ' tracce su 65: le altre (soprattutto 2019–2023) sono riserva senza data assegnata.</p></div>';
    return h;
  }

  function drawingsSection(state) {
    const S = SOS.PLAN.drawingStatuses;
    let h = '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Stato delle 8 tavole</h2></div>' +
      '<p class="small muted">Scrivi l’argomento di ogni tavola il 9 gennaio e aggiorna lo stato dopo ogni sessione. “Completata e verificata” solo dopo il controllo. AutoCAD allo scritto del 27 gennaio, carta all’orale del 24 febbraio.</p>' +
      '<div class="table-wrap"><table class="tbl"><thead><tr><th>Tavola</th><th>Argomento</th><th>AutoCAD entro</th><th>Stato AutoCAD</th><th>Carta entro</th><th>Stato carta</th></tr></thead><tbody>';
    for (const d of SOS.PLAN.drawings) {
      const x = state.drawings[d.id] || {};
      const sel = (field, val) => '<select data-dw="' + d.id + '" data-field="' + field + '" style="width:auto;min-height:34px;padding:4px 8px">' + S.map((s) => '<option' + ((val || S[0]) === s ? ' selected' : '') + '>' + s + '</option>').join('') + '</select>';
      const late = (due, st) => (U.todayISO() > due && st !== 'Completata e verificata' ? ' style="color:var(--notdone);font-weight:600"' : '');
      h += '<tr><td><b>' + d.id + '</b></td><td><input type="text" data-dw="' + d.id + '" data-field="topic" value="' + U.esc(x.topic || '') + '" placeholder="argomento" style="min-width:150px"></td>' +
        '<td' + late(d.cadDue, x.cad) + '>' + U.fmtDate(d.cadDue) + '</td><td>' + sel('cad', x.cad) + '</td><td' + late(d.paperDue, x.paper) + '>' + U.fmtDate(d.paperDue) + '</td><td>' + sel('paper', x.paper) + '</td></tr>';
    }
    return h + '</tbody></table></div></div>';
  }

  function verificationsSection(state, subject) {
    const list = SOS.PLAN.verifications.filter((v) => v.subject === subject);
    if (!list.length) return '';
    return '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Da verificare</h2><span class="chip">' + list.filter((v) => (state.verifications[v.id] || {}).done).length + ' / ' + list.length + '</span></div>' +
      list.map((v) => {
        const x = state.verifications[v.id] || {};
        return '<div class="checkline"><input type="checkbox" data-ver="' + v.id + '"' + (x.done ? ' checked' : '') + ' aria-label="Verificato"><div style="flex:1">' +
          '<div' + (x.done ? ' class="muted"' : '') + '>' + U.esc(v.text) + ' <span class="page-ref">p. ' + v.page + '</span>' + (v.due ? ' <span class="chip ' + (!x.done && U.todayISO() > v.due ? 'not_done' : 'outline') + '">entro ' + U.fmtDate(v.due) + '</span>' : '') + '</div>' +
          '<input type="text" data-verans="' + v.id + '" value="' + U.esc(x.answer || '') + '" placeholder="Risposta / esito" style="margin-top:6px"></div></div>';
      }).join('') + '</div>';
  }

  function render(el, params) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    const subject = ['MR', 'TD', 'DIS'].includes(params[0]) ? params[0] : 'MR';
    const sj = E.subjectsById[subject];
    const eff = E.effective(state);
    const sum = SOS.stats.summarize(state, eff.list.filter((a) => a.subject === subject), today);
    const qmap = Object.fromEntries(SOS.review.queue(state, today).map((q) => [q.topic.id, q]));
    const exams = eff.exams.filter((e) => e.subject === subject);
    const phases = SOS.PLAN.phases.filter((p) => p.subject === subject);

    let h = '<div class="seg" style="margin-bottom:16px">' + SOS.PLAN.subjects.map((s) => '<button data-s="' + s.id + '" class="' + (s.id === subject ? 'on' : '') + '">' + s.name + '</button>').join('') + '</div>';
    h += '<div class="grid g2"><div class="card"><div class="card-head"><h2>' + sj.name + '</h2></div><p class="small muted">' + U.esc(sj.info) + '</p>' +
      '<div class="list">' + exams.map((e) => '<div class="item"><div style="flex:1"><b>' + U.esc(e.title) + '</b><div class="small muted">' + U.fmtDate(e.date, { long: true, year: true }) +
        (e.certainty === 'incerta' ? ' · ' + U.esc(e.label || 'data incerta') : '') + (e.certainty === 'condizionale' ? ' · solo con il Piano B' : '') + (e.overriddenBy ? ' · data aggiornata (originale ' + U.fmtDate(e.originalDate) + ')' : '') + '</div>' +
        (e.detail ? '<div class="small faint">' + U.esc(e.detail) + '</div>' : '') + '</div>' +
        (e.date >= today ? '<span class="chip ' + subject.toLowerCase() + '">tra ' + U.diffDays(today, e.date) + ' g</span>' : '<span class="chip">passato</span>') + '</div>').join('') + '</div></div>' +
      '<div class="card"><div class="card-head"><h2>Avanzamento</h2></div>' + ui.progressBar(sum.completion, sum.plannedMin ? sum.plannedToDateMin / sum.plannedMin : 0, subject.toLowerCase()) +
      '<div class="grid g3" style="margin-top:14px"><div class="kpi"><span class="label">Completamento</span><span class="value">' + U.pct(sum.completion) + '</span></div>' +
      '<div class="kpi"><span class="label">Ore svolte</span><span class="value">' + U.fmtH(sum.actualMin) + '<small> / ' + U.fmtH(sum.plannedMin) + ' h</small></span></div>' +
      '<div class="kpi"><span class="label">Comprensione</span><span class="value">' + (sum.avgUnderstanding != null ? sum.avgUnderstanding.toFixed(1).replace('.', ',') : '—') + '<small> /5</small></span></div></div>' +
      '<h4 style="margin-top:16px">Fasi</h4><div class="list">' + phases.map((p) => {
        const mins = E.phaseMinutes(p, eff.list);
        return '<div class="item small"><div style="flex:1"><b>' + (p.n ? 'Fase ' + p.n + ' · ' : '') + U.esc(p.name) + '</b><div class="muted">' + U.fmtDate(p.from) + ' – ' + U.fmtDate(p.to) + ' · ' + U.esc(p.schedule) + '</div></div>' +
          '<span class="muted" title="Ore dichiarate nel piano / ore calcolate dalle attività">~' + p.declaredHours + ' h · ' + U.fmtH(mins) + ' h</span></div>';
      }).join('') + '</div></div></div>';

    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Argomenti</h2><span class="spacer"></span><span class="small muted">Colore: il semaforo del piano (i rossi vanno per primi). Importanza: pesa nella priorità di ripasso.</span></div>' + topicsTable(state, subject, qmap) + '</div>';
    if (subject === 'MR') h += tracesSection(state);
    if (subject === 'DIS') h += drawingsSection(state);
    h += verificationsSection(state, subject);
    el.innerHTML = h;

    el.querySelectorAll('[data-s]').forEach((b) => b.addEventListener('click', () => SOS.app.go('#/subjects/' + b.dataset.s)));
    el.querySelectorAll('.sem[data-topic]').forEach((box) => box.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const id = box.dataset.topic, cur = (state.topicState[id] || {}).color;
      setTopic(id, { color: cur === b.dataset.c ? null : b.dataset.c }, 'Colore argomento ' + id + ': ' + (cur === b.dataset.c ? 'nessuno' : b.dataset.c));
    }));
    el.querySelectorAll('[data-imp]').forEach((s) => s.addEventListener('change', () => setTopic(s.dataset.imp, { importance: Number(s.value) }, 'Importanza ' + s.dataset.imp + ': ' + s.value)));
    el.querySelectorAll('[data-trace]').forEach((i) => i.addEventListener('change', () => SOS.app.store.update((s) => {
      s.traces[i.dataset.trace] = Object.assign({}, s.traces[i.dataset.trace], { score: i.value.trim(), updatedAt: U.nowISO() });
    }, 'Traccia ' + i.dataset.trace + ': ' + i.value.trim())));
    el.querySelectorAll('[data-dw]').forEach((i) => i.addEventListener('change', () => SOS.app.store.update((s) => {
      s.drawings[i.dataset.dw] = Object.assign({}, s.drawings[i.dataset.dw], { [i.dataset.field]: i.value.trim(), updatedAt: U.nowISO() });
    }, 'Tavola ' + i.dataset.dw + ' ' + i.dataset.field + ': ' + i.value.trim())));
    el.querySelectorAll('[data-ver]').forEach((c) => c.addEventListener('change', () => SOS.app.store.update((s) => {
      s.verifications[c.dataset.ver] = Object.assign({}, s.verifications[c.dataset.ver], { done: c.checked, updatedAt: U.nowISO() });
    }, 'Verifica ' + c.dataset.ver + ': ' + (c.checked ? 'fatta' : 'da fare'))));
    el.querySelectorAll('[data-verans]').forEach((i) => i.addEventListener('change', () => SOS.app.store.update((s) => {
      s.verifications[i.dataset.verans] = Object.assign({}, s.verifications[i.dataset.verans], { answer: i.value.trim(), updatedAt: U.nowISO() });
    }, 'Verifica ' + i.dataset.verans + ': risposta aggiornata')));
  }

  SOS.views = SOS.views || {};
  SOS.views.subjects = { title: 'Materie', render };
})();
