/*
 * STUDY OS – motore del piano.
 *
 * Calcola il "piano effettivo" = piano originale (immutabile) + modifiche registrate.
 * Le modifiche sono un elenco ordinato e reversibile:
 *   add       aggiunge un'attività
 *   move      sposta un'attività (data e, facoltativamente, orario)
 *   edit      cambia titolo, dettaglio, orario, durata o argomenti
 *   cancel    toglie un'attività dal piano effettivo (resta nel confronto)
 *   exam-date imposta la data reale di un esame (es. l'orale di Termodinamica)
 * Annullare una modifica = impostare revertedAt (la modifica resta nello storico e si può riapplicare).
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const P = SOS.PLAN;

  // ---------- Indici del piano originale ----------
  const topicsById = Object.fromEntries(P.topics.map((t) => [t.id, t]));
  const subjectsById = Object.fromEntries(P.subjects.map((s) => [s.id, s]));
  const examsById = Object.fromEntries(P.exams.map((e) => [e.id, e]));
  const dayByDate = Object.fromEntries(P.days.map((d) => [d.date, d]));
  const phasesById = Object.fromEntries(P.phases.map((p) => [p.id, p]));

  /** ID stabile: data_orario_materia_tipo (+ suffisso se due attività coincidono). */
  const ORIGINAL = [];
  for (const day of P.days) {
    const used = new Set();
    for (const b of day.blocks) {
      let id = day.date + '_' + (b.start ? b.start.replace(':', '') : 'x') + '_' + b.subject + '_' + b.kind;
      let n = 2;
      while (used.has(id)) id = id.replace(/~\d+$/, '') + '~' + n++;
      used.add(id);
      ORIGINAL.push(Object.freeze(Object.assign({}, b, {
        id, date: day.date, topics: b.topics || [], traces: b.traces || [], drawings: b.drawings || [], page: day.page,
      })));
    }
  }
  const originalById = Object.fromEntries(ORIGINAL.map((a) => [a.id, a]));

  // ---------- Catalogo delle tracce nominate nel piano ----------
  function traceGroup(id) {
    const [y, m] = id.split('-').map(Number);
    if (y <= 2022) return 'G1922';
    if (y === 2023) return 'G23';
    if (y === 2024) return 'G24';
    if (y === 2025 && m <= 6) return 'G25A';
    return 'G2526';
  }
  /** Catalogo delle tracce usate da un elenco di attività (originale o effettivo). */
  function buildTraces(acts) {
    const traceMap = {};
    for (const a of acts) {
      for (const t of a.traces || []) {
        const [y, m, d] = t.id.split('-');
        traceMap[t.id] = traceMap[t.id] || { id: t.id, label: d + '/' + m + '/' + y, group: traceGroup(t.id), uses: [] };
        traceMap[t.id].uses.push({ activityId: a.id, date: a.date, part: t.part });
      }
    }
    return Object.values(traceMap).sort((a, b) => a.id.localeCompare(b.id));
  }
  const TRACES = buildTraces(ORIGINAL); // piano originale (sola lettura)
  /**
   * Tracce del piano effettivo: tiene conto delle modifiche (tracce sostituite, attività tolte o spostate).
   * Le tracce del piano originale che non sono più in programma restano nell'elenco senza usi
   * (removed: true), così il loro voto o esito si può ancora segnare (es. una traccia già svolta).
   */
  function tracesOf(state) {
    const eff = effective(state);
    if (!eff.traces) {
      const list = buildTraces(eff.list);
      const have = new Set(list.map((t) => t.id));
      for (const t of TRACES) if (!have.has(t.id)) list.push(Object.assign({}, t, { uses: [], removed: true }));
      eff.traces = list.sort((a, b) => a.id.localeCompare(b.id));
    }
    return eff.traces;
  }

  // ---------- Piano effettivo ----------
  let cache = { key: null, value: null };
  const modKey = (mods) => mods.map((m) => m.id + (m.updatedAt || '') + (m.revertedAt || '') + (m.deleted ? 'x' : '')).join('|');

  function effective(state) {
    const mods = (state && state.modifications) || [];
    const key = modKey(mods);
    if (cache.key === key) return cache.value;

    const acts = ORIGINAL.map((a) => Object.assign({}, a, { origin: 'original', originalDate: a.date, originalStart: a.start, modIds: [] }));
    const byId = Object.fromEntries(acts.map((a) => [a.id, a]));
    const examDates = {};
    const orphans = [];
    const active = mods.filter((m) => !m.revertedAt && !m.deleted)
      .slice().sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

    for (const m of active) {
      if (m.type === 'add') {
        if (!m.activity || byId[m.activity.id]) { orphans.push(m); continue; }
        const a = Object.assign({ topics: [], traces: [], drawings: [] }, m.activity, {
          origin: 'added', originalDate: m.activity.date, originalStart: m.activity.start, modIds: [m.id],
        });
        acts.push(a);
        byId[a.id] = a;
      } else if (m.type === 'exam-date') {
        examDates[m.examId] = { date: m.date, modId: m.id };
      } else {
        const a = byId[m.activityId];
        if (!a) { orphans.push(m); continue; }
        a.modIds.push(m.id);
        if (m.type === 'move') {
          a.date = m.toDate;
          if (m.start !== undefined) { a.start = m.start; a.end = m.end; }
          if (m.durationMin !== undefined) a.durationMin = m.durationMin;
        } else if (m.type === 'edit') {
          Object.assign(a, m.fields || {});
        } else if (m.type === 'cancel') {
          a.cancelled = true;
        }
      }
    }

    const list = acts.filter((a) => !a.cancelled).sort(cmpAct);
    const cancelled = acts.filter((a) => a.cancelled);
    const byDate = U.groupBy(list, (a) => a.date);
    const exams = P.exams.map((e) => Object.assign({}, e, examDates[e.id]
      ? { date: examDates[e.id].date, originalDate: e.date, overriddenBy: examDates[e.id].modId } : {}));
    const value = { list, all: acts, byId, byDate, cancelled, exams, orphans };
    cache = { key, value };
    return value;
  }

  function cmpAct(a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    const sa = a.start ? U.timeToMin(a.start) : 24 * 60, sb = b.start ? U.timeToMin(b.start) : 24 * 60;
    return sa - sb;
  }

  // ---------- Stato di un'attività ----------
  function logOf(state, id) {
    const l = state.logs[id];
    return l && !l.deleted ? l : null;
  }
  /** done | partial | not_done | unlogged (passata senza registrazione) | future */
  function statusOf(state, act, today = U.todayISO()) {
    const l = logOf(state, act.id);
    if (l) return l.status;
    return act.date < today ? 'unlogged' : act.date === today ? 'today' : 'future';
  }
  const STATUS_LABEL = { done: 'Completata', partial: 'Parziale', not_done: 'Non completata', unlogged: 'Da registrare', today: 'Oggi', future: 'In programma' };
  const STATUS_VALUE = { done: 1, partial: 0.5, not_done: 0 };

  /** Attività "recuperata": svolta in un giorno successivo a quello previsto in origine. */
  function isRecovered(state, act) {
    const l = logOf(state, act.id);
    if (!l || (l.status !== 'done' && l.status !== 'partial')) return false;
    const done = l.completedOn || act.date;
    return done > act.originalDate || act.date > act.originalDate;
  }

  // ---------- Esami ----------
  function examsOf(state) { return effective(state).exams; }
  function upcomingExams(state, today = U.todayISO(), includeConditional = false) {
    return examsOf(state).filter((e) => (includeConditional || e.certainty !== 'condizionale') && e.date >= today)
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  // ---------- Modifiche ----------
  function sameMod(a, b) {
    const strip = (m) => JSON.stringify(Object.assign({}, m, { id: 0, createdAt: 0, updatedAt: 0, reason: 0, revertedAt: 0 }));
    return strip(a) === strip(b);
  }
  /**
   * Registra una modifica. Rifiuta i duplicati (stessa modifica già attiva).
   * Ritorna { ok, mod, error }.
   */
  function addModification(store, mod, reason) {
    const now = U.nowISO();
    const m = Object.assign({ id: U.uid('mod-'), createdAt: now, updatedAt: now, reason: reason || '' }, mod);
    const dup = store.state.modifications.find((x) => !x.revertedAt && !x.deleted && sameMod(x, m));
    if (dup) return { ok: false, error: 'Questa modifica è già attiva.' };
    if (m.type === 'move' && !U.isISODate(m.toDate)) return { ok: false, error: 'Data non valida.' };
    if (m.type === 'exam-date' && !U.isISODate(m.date)) return { ok: false, error: 'Data non valida.' };
    const ok = store.update((s) => s.modifications.push(m), 'Modifica al piano: ' + describeMod(m));
    return { ok, mod: m };
  }
  function setReverted(store, modId, reverted) {
    return store.update((s) => {
      const m = s.modifications.find((x) => x.id === modId);
      if (m) { m.revertedAt = reverted ? U.nowISO() : null; m.updatedAt = U.nowISO(); }
    }, (reverted ? 'Modifica annullata: ' : 'Modifica riapplicata: ') + modId);
  }

  function actLabel(id) {
    const a = originalById[id];
    return a ? U.fmtDate(a.date) + (a.start ? ' ' + a.start : '') + ' · ' + a.title : id;
  }
  function describeMod(m) {
    switch (m.type) {
      case 'add': return 'Aggiunta: ' + U.fmtDate(m.activity.date) + ' · ' + m.activity.title;
      case 'move': return 'Spostata: ' + actLabel(m.activityId) + ' → ' + U.fmtDate(m.toDate) + (m.start ? ' ' + m.start + (m.end ? '–' + m.end : '') : '');
      case 'edit': return 'Modificata: ' + actLabel(m.activityId) + ' (' + Object.keys(m.fields || {}).join(', ') + ')';
      case 'cancel': return 'Tolta dal piano: ' + actLabel(m.activityId);
      case 'exam-date': return 'Data d’esame: ' + (examsById[m.examId] ? examsById[m.examId].title : m.examId) + ' → ' + U.fmtDate(m.date, { year: true });
      default: return m.type;
    }
  }

  // ---------- Confronto originale / effettivo ----------
  function compare(state, from, to) {
    const eff = effective(state);
    const rows = [];
    for (const date of U.rangeDays(from, to)) {
      const orig = ORIGINAL.filter((a) => a.date === date);
      const now = (eff.byDate[date] || []);
      const removed = orig.filter((a) => !now.some((x) => x.id === a.id));
      const added = now.filter((x) => x.originalDate !== date || x.origin === 'added');
      const changed = now.filter((x) => x.originalDate === date && x.origin === 'original' && x.modIds.length);
      if (removed.length || added.length || changed.length) rows.push({ date, orig, now, removed, added, changed });
    }
    const hours = (list) => {
      const out = { MR: 0, TD: 0, DIS: 0 };
      list.filter((a) => a.date >= from && a.date <= to).forEach((a) => { out[a.subject] += U.blockMinutes(a); });
      return out;
    };
    return { rows, originalMin: hours(ORIGINAL), effectiveMin: hours(eff.list) };
  }

  /** Minuti pianificati per fase (sulla materia della fase), originale o effettivo. */
  function phaseMinutes(phase, list) {
    return U.sum(list.filter((a) => a.subject === phase.subject && a.date >= phase.from && a.date <= phase.to), U.blockMinutes);
  }

  SOS.engine = {
    ORIGINAL, originalById, TRACES, tracesOf, topicsById, subjectsById, examsById, dayByDate, phasesById,
    effective, logOf, statusOf, STATUS_LABEL, STATUS_VALUE, isRecovered, examsOf, upcomingExams,
    addModification, setReverted, describeMod, compare, phaseMinutes, cmpAct,
    _resetCache: () => { cache = { key: null, value: null }; },
  };
})();
