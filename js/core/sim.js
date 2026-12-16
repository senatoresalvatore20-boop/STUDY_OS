/*
 * STUDY OS – simulazioni d'esame (logica, senza interfaccia).
 *
 * Il timer NON è un conto alla rovescia in memoria: ogni simulazione salva l'istante di inizio,
 * le eventuali interruzioni (inizio/fine) e l'istante di consegna. Il tempo trascorso e quello
 * rimanente si ricalcolano ogni volta da questi orari, quindi restano esatti anche se la pagina
 * viene chiusa, lo schermo bloccato o Safari sospende la scheda: alla riapertura si riparte dal
 * valore giusto e, se nel frattempo il tempo è scaduto, la prova viene chiusa con la durata piena.
 *
 * Stati: running (in corso) → paused (interrotta, solo se serve) → to_grade (da correggere) → graded (corretta).
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;

  const EXPORT_KIND = 'studyos-simulations';
  const DEFAULT_MIN = 120;          // durata predefinita: 2 ore (richiesta del 14/12/2026)
  const ALERTS = [30, 10];          // avvisi: minuti prima della fine
  const STATUS_LABEL = { running: 'In corso', paused: 'Interrotta', to_grade: 'Da correggere', graded: 'Corretta' };
  const ERROR_TYPES = { concettuale: 'Concettuale', calcolo: 'Calcolo', impostazione: 'Impostazione', distrazione: 'Distrazione' };

  // Orologio sostituibile: i test lo spostano in avanti senza aspettare ore reali.
  let clock = () => Date.now();
  const now = () => clock();
  const setClock = (fn) => { clock = fn || (() => Date.now()); };
  const iso = (ms) => new Date(ms).toISOString();
  const ms = (s) => Date.parse(s);

  // ---------- lettura ----------
  const list = (state) => (state.simulations || []).filter((s) => !s.deleted).sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const byId = (state, id) => (state.simulations || []).find((s) => s.id === id && !s.deleted) || null;
  const active = (state) => list(state).find((s) => s.status === 'running' || s.status === 'paused') || null;
  const finished = (state) => list(state).filter((s) => s.status === 'to_grade' || s.status === 'graded');
  /** Ultima simulazione collegata a un'attività del piano. */
  function forActivity(state, actId) {
    const l = list(state).filter((s) => s.activityId === actId);
    return l.length ? l[l.length - 1] : null;
  }

  /** Millisecondi di interruzione fino all'istante t (un'interruzione aperta conta fino a t). */
  function pausedMs(sim, t) {
    return U.sum(sim.pauses || [], (p) => Math.max(0, Math.min(p.end ? ms(p.end) : t, t) - ms(p.start)));
  }
  /** Tempo di lavoro effettivo (interruzioni escluse) all'istante t. */
  function elapsedMs(sim, t = now()) {
    const end = sim.endedAt ? Math.min(ms(sim.endedAt), t) : t;
    return Math.max(0, end - ms(sim.startedAt) - pausedMs(sim, end));
  }
  const remainingMs = (sim, t = now()) => Math.max(0, sim.durationMin * 60000 - elapsedMs(sim, t));
  /** Istante di scadenza (con le interruzioni chiuse finora); null se la prova è interrotta. */
  function deadline(sim, t = now()) {
    if (sim.status !== 'running') return null;
    return ms(sim.startedAt) + sim.durationMin * 60000 + pausedMs(sim, t);
  }
  const pausesMin = (sim) => Math.round(pausedMs(sim, sim.endedAt ? ms(sim.endedAt) : now()) / 60000);

  /** Tempi per esercizio in minuti (dai pulsanti "Esercizio finito"; l'ultimo tratto arriva alla consegna). */
  function exerciseTimes(sim) {
    const laps = (sim.laps || []).map((l) => l.elapsedSec);
    if (!laps.length) return [];
    const out = [];
    let prev = 0;
    for (const s of laps) { out.push(Math.round((s - prev) / 60)); prev = s; }
    if (sim.actualMin != null) {
      const rest = Math.round((sim.actualMin * 60 - prev) / 60);
      if (rest > 0) out.push(rest);
    }
    return out;
  }
  /** Voto come numero per medie e grafici (la lode vale 30). */
  const scoreOf = (sim) => (sim.grade && sim.grade.score != null ? Number(sim.grade.score) : null);
  const scoreLabel = (sim) => (scoreOf(sim) == null ? '—' : String(scoreOf(sim)).replace('.', ',') + (sim.grade.lode ? ' e lode' : ''));

  /** Riepilogo per lo storico. */
  function summary(state) {
    const done = finished(state);
    const graded = done.filter((s) => s.status === 'graded' && scoreOf(s) != null);
    const best = graded.reduce((b, s) => (!b || scoreOf(s) > scoreOf(b) || (scoreOf(s) === scoreOf(b) && s.grade.lode && !b.grade.lode) ? s : b), null);
    return {
      count: done.length,
      toGrade: done.filter((s) => s.status === 'to_grade').length,
      avgMin: done.length ? U.sum(done, (s) => s.actualMin || 0) / done.length : null,
      avgScore: graded.length ? U.sum(graded, scoreOf) / graded.length : null,
      last: graded.length ? graded[graded.length - 1] : null,
      best,
    };
  }

  // ---------- scrittura ----------
  function patch(store, id, fn, audit) {
    return store.update((st) => {
      const s = st.simulations.find((x) => x.id === id);
      if (!s) return;
      fn(s, st);
      s.updatedAt = U.nowISO();
    }, audit);
  }

  /** Avvia una prova. opts: { activityId, title, trace, subject, durationMin }. */
  function start(store, opts = {}) {
    if (active(store.state)) return { ok: false, error: 'C’è già una simulazione in corso: consegnala prima di iniziarne un’altra.' };
    const dur = Math.round(Number(opts.durationMin) || DEFAULT_MIN);
    if (dur < 5 || dur > 600) return { ok: false, error: 'Durata non valida (da 5 a 600 minuti).' };
    const t = now();
    const sim = {
      id: U.uid('sim-'), activityId: opts.activityId || null, date: U.todayISO(new Date(t)),
      title: (opts.title || 'Simulazione libera').trim(), trace: (opts.trace || '').trim(), subject: opts.subject || 'MR',
      durationMin: dur, startedAt: iso(t), endedAt: null, endReason: null, actualMin: null,
      pauses: [], laps: [], alerts: {}, interrupted: false, status: 'running', grade: null,
      createdAt: U.nowISO(), updatedAt: U.nowISO(),
    };
    store.update((st) => { st.simulations.push(sim); }, 'Simulazione avviata: ' + sim.title + ' (' + U.fmtMin(dur) + ')');
    return { ok: true, sim };
  }

  /** Interruzione: il tempo si ferma e la prova resta segnata "con interruzioni". */
  function pause(store, id) {
    const s = byId(store.state, id);
    if (!s || s.status !== 'running') return false;
    if (check(store).expired) return false;
    return patch(store, id, (x) => { x.pauses.push({ start: iso(now()), end: null }); x.status = 'paused'; x.interrupted = true; }, 'Simulazione interrotta: ' + s.title);
  }
  function resume(store, id) {
    const s = byId(store.state, id);
    if (!s || s.status !== 'paused') return false;
    return patch(store, id, (x) => { const p = x.pauses[x.pauses.length - 1]; if (p && !p.end) p.end = iso(now()); x.status = 'running'; }, 'Simulazione ripresa: ' + s.title);
  }
  /** "Esercizio finito": salva il tempo trascorso dall'inizio (secondi, interruzioni escluse). */
  function lap(store, id) {
    const s = byId(store.state, id);
    if (!s || s.status !== 'running') return null;
    const sec = Math.round(elapsedMs(s) / 1000);
    patch(store, id, (x) => { x.laps.push({ n: x.laps.length + 1, at: iso(now()), elapsedSec: sec }); }, 'Simulazione: esercizio ' + (s.laps.length + 1) + ' finito');
    return sec;
  }

  /**
   * Chiude la prova. reason 'consegna' (in anticipo: tempo effettivo reale)
   * o 'scadenza' (tempo pieno, con l'orario di fine esatto anche se la pagina era chiusa).
   */
  function finish(store, id, reason) {
    const s = byId(store.state, id);
    if (!s || (s.status !== 'running' && s.status !== 'paused')) return null;
    const t = now();
    let endAt = t, actual, why = reason;
    if (s.status === 'running' && (why === 'scadenza' || remainingMs(s, t) <= 0)) {
      why = 'scadenza';
      endAt = deadline(s, t);
      actual = s.durationMin;
    } else {
      why = 'consegna';
      actual = Math.min(s.durationMin, Math.max(1, Math.round(elapsedMs(s, t) / 60000)));
    }
    patch(store, id, (x, st) => {
      const p = x.pauses[x.pauses.length - 1];
      if (p && !p.end) p.end = iso(endAt);
      x.endedAt = iso(endAt); x.endReason = why; x.actualMin = actual; x.status = 'to_grade';
      linkLog(st, x);
    }, 'Simulazione ' + (why === 'scadenza' ? 'chiusa a scadenza' : 'consegnata') + ': ' + s.title + ' · ' + U.fmtMin(actual));
    return byId(store.state, id);
  }

  /** Collega la prova al registro dell'attività del piano: completata, con il tempo effettivo. */
  function linkLog(st, sim) {
    if (!sim.activityId) return;
    const prev = st.logs[sim.activityId] && !st.logs[sim.activityId].deleted ? st.logs[sim.activityId] : null;
    const nowS = U.nowISO();
    st.logs[sim.activityId] = Object.assign(
      { createdAt: nowS, understanding: null, difficulties: '', notes: '', toReview: [], toReviewText: '', failedExercises: '' },
      prev || {},
      { status: 'done', minutes: sim.actualMin, completedOn: sim.date, simulationId: sim.id, updatedAt: nowS });
  }

  /**
   * Controllo periodico (ogni secondo e al ritorno sulla pagina): chiude la prova scaduta
   * e restituisce l'avviso da mostrare. Gli avvisi già mostrati sono salvati, quindi non si ripetono;
   * se tornando sulla pagina ne sono "maturati" più di uno, si mostra solo il più urgente.
   */
  function check(store) {
    const s = active(store.state);
    if (!s || s.status !== 'running') return {};
    if (remainingMs(s) <= 0) {
      const done = finish(store, s.id, 'scadenza');
      return { expired: done, alert: 'end' };
    }
    const due = ALERTS.filter((a) => s.durationMin > a && remainingMs(s) <= a * 60000 && !s.alerts['a' + a]);
    if (!due.length) return {};
    patch(store, s.id, (x) => { due.forEach((a) => { x.alerts['a' + a] = iso(now()); }); }, null);
    return { alert: Math.min(...due), sim: s };
  }

  /** Voto e correzione. g: { score (0–30), lode, perExercise: [{label, score}], trace, errorType, notes } */
  function grade(store, id, g) {
    const s = byId(store.state, id);
    if (!s || (s.status !== 'to_grade' && s.status !== 'graded')) return { ok: false, error: 'Simulazione non trovata o non ancora consegnata.' };
    const score = Number(String(g.score).replace(',', '.'));
    if (g.score === '' || g.score == null || !Number.isFinite(score) || score < 0 || score > 30) return { ok: false, error: 'Il voto deve essere un numero da 0 a 30.' };
    if (g.errorType && !ERROR_TYPES[g.errorType]) return { ok: false, error: 'Tipo di errore non valido.' };
    const per = (g.perExercise || []).filter((p) => p && String(p.score).trim() !== '').map((p) => ({ label: p.label, score: String(p.score).trim() }));
    patch(store, id, (x) => {
      x.grade = { score, lode: score === 30 && !!g.lode, perExercise: per, errorType: g.errorType || '', notes: (g.notes || '').trim(), gradedAt: U.nowISO() };
      if (g.trace != null) x.trace = String(g.trace).trim();
      x.status = 'graded';
    }, 'Simulazione corretta: ' + s.title + ' · ' + score + (score === 30 && g.lode ? ' e lode' : ''));
    return { ok: true };
  }

  /**
   * Simulazione svolta senza il cronometro dell'app (registrata dal registro o importata da Claude):
   * restituisce l'oggetto da aggiungere a state.simulations, già consegnato e da correggere.
   * o: { activityId, date, title, trace, subject, minutes, start ('HH:MM'), plannedMin }
   */
  function manualRecord(o) {
    const planned = o.plannedMin || DEFAULT_MIN;
    const minutes = o.minutes != null && o.minutes > 0 ? Math.round(o.minutes) : planned;
    const t0 = new Date(o.date + 'T' + (o.start || '09:00') + ':00').getTime();
    return {
      id: U.uid('sim-'), activityId: o.activityId || null, date: o.date,
      title: (o.title || 'Simulazione').trim(), trace: (o.trace || '').trim(), subject: o.subject || 'MR',
      durationMin: Math.max(planned, minutes), startedAt: iso(t0), endedAt: iso(t0 + minutes * 60000), endReason: 'consegna', actualMin: minutes,
      pauses: [], laps: [], alerts: {}, interrupted: false, status: 'to_grade', grade: null, imported: true,
      createdAt: U.nowISO(), updatedAt: U.nowISO(),
    };
  }

  /** Resoconto della prova (di solito scritto da Claude): { text, strengths, understanding (1–5), problemTopics: [id], problemText }. */
  function setReview(store, id, review) {
    const s = byId(store.state, id);
    if (!s) return false;
    return patch(store, id, (x) => { x.review = Object.assign({}, x.review || {}, review, { at: U.nowISO() }); }, 'Resoconto della simulazione: ' + s.title);
  }

  /** Eliminazione (segnata, non fisica, per non farla ricomparire nelle unioni di backup). */
  function remove(store, id) {
    const s = byId(store.state, id);
    if (!s) return false;
    return patch(store, id, (x) => { x.deleted = true; }, 'Simulazione eliminata: ' + s.title + ' del ' + s.date);
  }

  // ---------- esportazione / importazione ----------
  function exportData(state) {
    return { app: 'STUDY OS', kind: EXPORT_KIND, version: 1, exportedAt: U.nowISO(), simulations: U.clone(state.simulations || []) };
  }
  function inspectImport(obj) {
    if (!obj || obj.app !== 'STUDY OS' || obj.kind !== EXPORT_KIND || !Array.isArray(obj.simulations)) return { ok: false, error: 'Il file non è un export delle simulazioni di STUDY OS.' };
    const bad = obj.simulations.filter((s) => !s || !s.id || !s.startedAt || !Number.isFinite(Number(s.durationMin)) || !STATUS_LABEL[s.status]);
    if (bad.length) return { ok: false, error: bad.length + ' simulazioni del file non sono valide.' };
    return { ok: true, count: obj.simulations.filter((s) => !s.deleted).length };
  }
  /** Unione: le simulazioni nuove si aggiungono, quelle già presenti tengono la versione più recente. */
  function importData(store, obj) {
    const info = inspectImport(obj);
    if (!info.ok) throw new Error(info.error);
    store.snapshot('prima-di-import-simulazioni');
    let added = 0, updated = 0, same = 0;
    store.update((st) => {
      for (const s of obj.simulations) {
        const cur = st.simulations.find((x) => x.id === s.id);
        if (!cur) { st.simulations.push(U.clone(s)); added++; }
        else if ((s.updatedAt || '') > (cur.updatedAt || '')) { Object.assign(cur, U.clone(s)); updated++; }
        else same++;
      }
    }, 'Simulazioni importate: ' + added + ' nuove, ' + updated + ' aggiornate');
    return { added, updated, same };
  }

  // ---------- formati ----------
  /** 1:05:09 */
  function fmtClock(msv) {
    const t = Math.max(0, Math.round(msv / 1000));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
  const fmtTime = (msv) => { const d = new Date(msv); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  SOS.sim = {
    DEFAULT_MIN, ALERTS, STATUS_LABEL, ERROR_TYPES, EXPORT_KIND,
    now, setClock, list, byId, active, finished, forActivity,
    elapsedMs, remainingMs, deadline, pausesMin, exerciseTimes, scoreOf, scoreLabel, summary,
    start, pause, resume, lap, finish, check, grade, remove, manualRecord, setReview,
    exportData, inspectImport, importData, fmtClock, fmtTime,
  };
})();
