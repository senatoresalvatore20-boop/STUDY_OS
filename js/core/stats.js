/*
 * STUDY OS – calcolo delle statistiche.
 * Tutte le funzioni sono pure: ricevono lo stato e restituiscono numeri pronti per grafici e report.
 * Ore "programmate" = durata delle attività nel piano effettivo (le attività senza durata
 * indicata nel piano valgono 0). Ore "effettive" = tempo registrato da te.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const E = () => SOS.engine;
  const SUBJ = ['MR', 'TD', 'DIS'];

  const actualMin = (l) => (l && (l.status === 'done' || l.status === 'partial') ? Number(l.minutes) || 0 : 0);

  /** Riepilogo per un insieme di attività. */
  function summarize(state, acts, today = U.todayISO()) {
    const out = {
      plannedMin: 0, plannedToDateMin: 0, actualMin: 0, doneValueMin: 0,
      count: acts.length, done: 0, partial: 0, not_done: 0, unlogged: 0, upcoming: 0, recovered: 0,
      understanding: [],
    };
    for (const a of acts) {
      const pm = U.blockMinutes(a);
      out.plannedMin += pm;
      if (a.date <= today) out.plannedToDateMin += pm;
      const l = E().logOf(state, a.id);
      const st = E().statusOf(state, a, today);
      if (st === 'done' || st === 'partial' || st === 'not_done' || st === 'unlogged') out[st]++;
      else out.upcoming++;
      if (l) {
        out.actualMin += actualMin(l);
        out.doneValueMin += pm * (E().STATUS_VALUE[l.status] || 0);
        if (l.understanding) out.understanding.push(l.understanding);
        if (E().isRecovered(state, a)) out.recovered++;
      }
    }
    // Completamento pesato sulle ore: parziale vale metà. Sulle attività senza durata si usa il conteggio.
    out.completion = out.plannedMin ? out.doneValueMin / out.plannedMin : 0;
    out.completionToDate = out.plannedToDateMin ? out.doneValueMin / out.plannedToDateMin : 0;
    out.avgUnderstanding = U.avg(out.understanding);
    return out;
  }

  function bySubject(state, today) {
    const eff = E().effective(state);
    const res = {};
    for (const s of SUBJ) res[s] = summarize(state, eff.list.filter((a) => a.subject === s), today);
    return res;
  }

  function inRange(list, from, to) {
    return list.filter((a) => (!from || a.date >= from) && (!to || a.date <= to));
  }

  /** Serie giornaliera: ore programmate/effettive per materia e completamento. */
  function daily(state, from, to, today = U.todayISO()) {
    const eff = E().effective(state);
    return U.rangeDays(from, to).map((date) => {
      const acts = eff.byDate[date] || [];
      const row = { date, plannedMin: 0, actualMin: 0, bySubject: {}, completion: null };
      for (const s of SUBJ) row.bySubject[s] = { plannedMin: 0, actualMin: 0 };
      let val = 0, base = 0;
      for (const a of acts) {
        const pm = U.blockMinutes(a);
        const l = E().logOf(state, a.id);
        row.plannedMin += pm;
        row.bySubject[a.subject].plannedMin += pm;
        // Le ore effettive vanno nel giorno in cui l'attività è stata svolta.
        if (date <= today) {
          const w = pm || 30; // attività senza durata: peso convenzionale solo per la percentuale del giorno
          base += w;
          val += w * (l ? E().STATUS_VALUE[l.status] || 0 : 0);
        }
      }
      for (const a of eff.all) {
        const l = E().logOf(state, a.id);
        if (l && (l.completedOn || a.date) === date) {
          row.actualMin += actualMin(l);
          if (row.bySubject[a.subject]) row.bySubject[a.subject].actualMin += actualMin(l);
        }
      }
      row.completion = base ? val / base : null;
      return row;
    });
  }

  /** Raggruppa la serie giornaliera per settimana (lunedì–domenica). */
  function weekly(dailyRows) {
    const g = U.groupBy(dailyRows, (r) => U.weekStart(r.date));
    return Object.entries(g).map(([week, rows]) => {
      const comp = rows.filter((r) => r.completion != null);
      const out = { week, plannedMin: U.sum(rows, (r) => r.plannedMin), actualMin: U.sum(rows, (r) => r.actualMin), bySubject: {} };
      for (const s of SUBJ) out.bySubject[s] = { plannedMin: U.sum(rows, (r) => r.bySubject[s].plannedMin), actualMin: U.sum(rows, (r) => r.bySubject[s].actualMin) };
      const w = U.sum(comp, (r) => r.plannedMin || 1);
      out.completion = comp.length ? U.sum(comp, (r) => r.completion * (r.plannedMin || 1)) / w : null;
      return out;
    }).sort((a, b) => a.week.localeCompare(b.week));
  }

  /** Comprensione media per settimana e materia (dalle registrazioni). */
  function understandingTrend(state) {
    const eff = E().effective(state);
    const pts = {};
    for (const a of eff.all) {
      const l = E().logOf(state, a.id);
      if (!l || !l.understanding) continue;
      const wk = U.weekStart(l.completedOn || a.date);
      ((pts[wk] = pts[wk] || {})[a.subject] = pts[wk][a.subject] || []).push(l.understanding);
    }
    for (const r of state.reviews || []) {
      if (r.deleted || !r.quality) continue;
      const t = E().topicsById[r.topicId];
      if (!t) continue;
      const wk = U.weekStart(r.date);
      ((pts[wk] = pts[wk] || {})[t.subject] = pts[wk][t.subject] || []).push(r.quality);
    }
    return Object.keys(pts).sort().map((wk) => {
      const row = { week: wk };
      for (const s of SUBJ) row[s] = pts[wk][s] ? U.avg(pts[wk][s]) : null;
      return row;
    });
  }

  /** Attività recuperate e saltate. */
  function recovery(state, today = U.todayISO()) {
    const eff = E().effective(state);
    let recovered = 0, skipped = 0, unlogged = 0, moved = 0;
    const list = { recovered: [], skipped: [] };
    for (const a of eff.list) {
      const l = E().logOf(state, a.id);
      if (a.date !== a.originalDate) moved++;
      if (E().isRecovered(state, a)) { recovered++; list.recovered.push(a); }
      else if (l && l.status === 'not_done' && a.date < today) { skipped++; list.skipped.push(a); }
      else if (!l && a.date < today) unlogged++;
    }
    return { recovered, skipped, unlogged, moved, cancelled: eff.cancelled.length, list };
  }

  /** Argomenti più problematici (dalla coda di ripasso). */
  function problematic(state, n = 10, today) {
    return SOS.review.queue(state, today).filter((q) => (q.avgQ != null && q.avgQ < 4) || q.failed || q.flags || q.incomplete).slice(0, n);
  }

  /** Panoramica generale usata da dashboard e report. */
  function overview(state, today = U.todayISO()) {
    const eff = E().effective(state);
    return { all: summarize(state, eff.list, today), bySubject: bySubject(state, today) };
  }

  SOS.stats = { SUBJ, summarize, bySubject, inRange, daily, weekly, understandingTrend, recovery, problematic, overview, actualMin };
})();
