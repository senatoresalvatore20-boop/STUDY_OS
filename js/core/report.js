/*
 * STUDY OS – report per l'AI Study Advisor.
 * build()      crea il report (oggetto JSON) per un intervallo di date;
 * toMarkdown() lo trasforma in testo leggibile da incollare in una chat con Claude;
 * inspect()    valida un report importato; compare() confronta due report.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const E = () => SOS.engine;
  const S = () => SOS.stats;

  const REPORT_KIND = 'studyos-report';
  const hours = (min) => Math.round(((min || 0) / 60) * 10) / 10;

  function build(state, opt = {}) {
    const today = opt.today || U.todayISO();
    const from = opt.from || SOS.PLAN.meta.start;
    const to = opt.to || (today < SOS.PLAN.meta.end ? today : SOS.PLAN.meta.end);
    const eff = E().effective(state);
    const acts = eff.list.filter((a) => a.date >= from && a.date <= to);
    const subjName = (id) => E().subjectsById[id].name;

    const row = (a) => {
      const l = E().logOf(state, a.id);
      return {
        id: a.id, date: a.date, plannedDate: a.originalDate, time: a.start ? a.start + (a.end ? '–' + a.end : '') : (a.timeNote || 'orario non indicato'),
        subject: a.subject, kind: SOS.PLAN.kinds[a.kind] || a.kind, title: a.title,
        topics: (a.topics || []).map((t) => (E().topicsById[t] || {}).name || t),
        plannedMinutes: U.blockMinutes(a),
        status: E().STATUS_LABEL[E().statusOf(state, a, today)],
        log: l ? {
          completedOn: l.completedOn || a.date, minutes: Number(l.minutes) || 0, understanding: l.understanding || null,
          difficulties: l.difficulties || '', notes: l.notes || '',
          toReview: (l.toReview || []).map((t) => (E().topicsById[t] || {}).name || t).concat(l.toReviewText ? [l.toReviewText] : []),
          failedExercises: (l.failedExercises || '').split('\n').map((s) => s.trim()).filter(Boolean),
        } : null,
      };
    };

    const done = [], notDone = [], partial = [], unlogged = [];
    for (const a of acts) {
      const st = E().statusOf(state, a, today);
      const r = row(a);
      if (st === 'done') done.push(r);
      else if (st === 'partial') partial.push(r);
      else if (st === 'not_done') notDone.push(r);
      else if (st === 'unlogged') unlogged.push(r);
    }

    const subjects = {};
    for (const s of S().SUBJ) {
      const sum = S().summarize(state, acts.filter((a) => a.subject === s), today);
      const next = E().upcomingExams(state, today).find((e) => e.subject === s);
      subjects[s] = {
        name: subjName(s), plannedHours: hours(sum.plannedToDateMin), actualHours: hours(sum.actualMin),
        completionToDate: Math.round(sum.completionToDate * 100), done: sum.done, partial: sum.partial, notDone: sum.not_done,
        unlogged: sum.unlogged, avgUnderstanding: sum.avgUnderstanding != null ? Math.round(sum.avgUnderstanding * 10) / 10 : null,
        nextExam: next ? { title: next.title, date: next.date, daysLeft: U.diffDays(today, next.date), certainty: next.certainty } : null,
      };
    }
    const all = S().summarize(state, acts, today);
    const difficulties = acts.map((a) => ({ a, l: E().logOf(state, a.id) })).filter((x) => x.l && x.l.difficulties)
      .map((x) => ({ date: x.l.completedOn || x.a.date, subject: x.a.subject, activity: x.a.title, text: x.l.difficulties }));
    const queue = SOS.review.queue(state, today).filter((q) => !q.snoozed).slice(0, 15).map((q) => ({
      topic: q.topic.name, subject: q.topic.subject, priority: q.score, reasons: q.reasons, due: q.due,
      avgUnderstanding: q.avgQ != null ? Math.round(q.avgQ * 10) / 10 : null,
    }));
    const rec = S().recovery(state, today);
    const reviews = (state.reviews || []).filter((r) => !r.deleted && r.date >= from && r.date <= to).map((r) => ({
      date: r.date, topic: (E().topicsById[r.topicId] || {}).name || r.topicId, quality: r.quality, minutes: r.minutes, note: r.note,
    }));
    const modifications = (state.modifications || []).filter((m) => !m.deleted).map((m) => ({
      when: m.createdAt, description: E().describeMod(m), reason: m.reason, active: !m.revertedAt,
    }));
    const drawings = SOS.PLAN.drawings.map((d) => {
      const x = state.drawings[d.id] || {};
      return { id: d.id, topic: x.topic || '', autocad: x.cad || 'Non iniziata', autocadDue: d.cadDue, paper: x.paper || 'Non iniziata', paperDue: d.paperDue };
    });

    // Simulazioni d'esame del periodo (consegnate o corrette)
    const SIM = SOS.sim;
    const simulations = SIM ? SIM.finished(state).filter((s) => s.date >= from && s.date <= to).map((s) => ({
      date: s.date, title: s.title, trace: s.trace || '', status: SIM.STATUS_LABEL[s.status],
      plannedMinutes: s.durationMin, actualMinutes: s.actualMin, endedBy: s.endReason,
      interrupted: !!s.interrupted, pauseMinutes: s.interrupted ? SIM.pausesMin(s) : 0,
      exerciseMinutes: SIM.exerciseTimes(s),
      score: SIM.scoreOf(s), lode: !!(s.grade && s.grade.lode),
      perExercise: s.grade ? s.grade.perExercise : [],
      errorType: s.grade && s.grade.errorType ? SIM.ERROR_TYPES[s.grade.errorType] : '',
      notes: s.grade ? s.grade.notes : '',
      review: s.review ? { text: s.review.text || '', understanding: s.review.understanding || null,
        problemTopics: (s.review.problemTopics || []).map((t) => (E().topicsById[t] || {}).name || t) } : null,
    })) : [];
    const simSum = SIM ? SIM.summary(state) : null;

    return {
      kind: REPORT_KIND, version: 1, id: U.uid('rep-'), generatedAt: U.nowISO(), today,
      range: { from, to }, plan: { title: SOS.PLAN.meta.title, source: SOS.PLAN.meta.source },
      totals: {
        plannedHoursToDate: hours(all.plannedToDateMin), actualHours: hours(all.actualMin), completionToDate: Math.round(all.completionToDate * 100),
        done: all.done, partial: all.partial, notDone: all.not_done, unlogged: all.unlogged,
        avgUnderstanding: all.avgUnderstanding != null ? Math.round(all.avgUnderstanding * 10) / 10 : null,
        recovered: rec.recovered, skipped: rec.skipped,
      },
      subjects, activities: { done, partial, notDone, unlogged }, difficulties, reviewQueue: queue, reviews, modifications, drawings,
      simulations,
      simulationSummary: simSum ? {
        count: simSum.count, toGrade: simSum.toGrade,
        avgMinutes: simSum.avgMin != null ? Math.round(simSum.avgMin) : null,
        avgScore: simSum.avgScore != null ? Math.round(simSum.avgScore * 10) / 10 : null,
        lastScore: simSum.last ? SIM.scoreLabel(simSum.last) : null, bestScore: simSum.best ? SIM.scoreLabel(simSum.best) : null,
      } : null,
      previousReports: (state.importedReports || []).map((r) => ({ id: r.id, generatedAt: r.generatedAt, range: r.range })),
    };
  }

  function toMarkdown(r) {
    const L = [];
    const d = (s) => U.fmtDate(s, { year: false });
    L.push('# STUDY OS – report di studio');
    L.push('');
    L.push('Generato il ' + U.fmtStamp(r.generatedAt) + ' · periodo ' + d(r.range.from) + ' – ' + d(r.range.to) + ' · piano: ' + r.plan.title);
    L.push('');
    L.push('> Richiesta per Claude: analizza i miei progressi rispetto al piano originale. Dimmi cosa sta andando bene, dove sono indietro, quali argomenti recuperare per primi e come adattare i prossimi giorni senza stravolgere il piano.');
    L.push('');
    L.push('## Totali');
    const t = r.totals;
    L.push('- Ore programmate fino a oggi: ' + t.plannedHoursToDate + ' h · ore effettive: ' + t.actualHours + ' h');
    L.push('- Completamento fino a oggi: ' + t.completionToDate + '%');
    L.push('- Attività: ' + t.done + ' completate, ' + t.partial + ' parziali, ' + t.notDone + ' non completate, ' + t.unlogged + ' da registrare');
    L.push('- Recuperate: ' + t.recovered + ' · saltate: ' + t.skipped);
    if (t.avgUnderstanding != null) L.push('- Comprensione media: ' + t.avgUnderstanding + '/5');
    L.push('');
    L.push('## Materie');
    for (const s of Object.values(r.subjects)) {
      L.push('### ' + s.name);
      L.push('- Ore: ' + s.actualHours + ' effettive su ' + s.plannedHours + ' programmate · completamento ' + s.completionToDate + '%');
      L.push('- Attività: ' + s.done + ' completate, ' + s.partial + ' parziali, ' + s.notDone + ' non completate, ' + s.unlogged + ' da registrare');
      if (s.avgUnderstanding != null) L.push('- Comprensione media: ' + s.avgUnderstanding + '/5');
      if (s.nextExam) L.push('- Prossimo esame: ' + s.nextExam.title + ' il ' + d(s.nextExam.date) + ' (tra ' + s.nextExam.daysLeft + ' giorni' + (s.nextExam.certainty === 'incerta' ? ', data incerta' : '') + ')');
    }
    L.push('');
    const actLine = (a) => {
      let s = '- ' + d(a.date) + ' · ' + a.time + ' · ' + a.subject + ' · ' + a.title;
      if (a.plannedDate !== a.date) s += ' (prevista il ' + d(a.plannedDate) + ')';
      if (a.log) {
        const bits = [];
        if (a.log.minutes) bits.push(U.fmtMin(a.log.minutes));
        if (a.log.understanding) bits.push('comprensione ' + a.log.understanding + '/5');
        if (a.log.completedOn !== a.date) bits.push('svolta il ' + d(a.log.completedOn));
        if (bits.length) s += ' — ' + bits.join(', ');
        if (a.log.difficulties) s += '\n  - Difficoltà: ' + a.log.difficulties.replace(/\n/g, ' ');
        if (a.log.notes) s += '\n  - Note: ' + a.log.notes.replace(/\n/g, ' ');
        if (a.log.toReview.length) s += '\n  - Da riprendere: ' + a.log.toReview.join('; ');
        if (a.log.failedExercises.length) s += '\n  - Esercizi non riusciti: ' + a.log.failedExercises.join('; ');
      }
      return s;
    };
    const section = (title, arr) => {
      L.push('## ' + title + ' (' + arr.length + ')');
      if (!arr.length) L.push('- nessuna');
      arr.forEach((a) => L.push(actLine(a)));
      L.push('');
    };
    section('Attività completate', r.activities.done);
    section('Attività completate parzialmente', r.activities.partial);
    section('Attività non completate', r.activities.notDone);
    section('Attività passate ancora da registrare', r.activities.unlogged);
    L.push('## Difficoltà riscontrate');
    if (!r.difficulties.length) L.push('- nessuna registrata');
    r.difficulties.forEach((x) => L.push('- ' + d(x.date) + ' · ' + x.subject + ' · ' + x.activity + ': ' + x.text.replace(/\n/g, ' ')));
    L.push('');
    L.push('## Argomenti da recuperare (coda di ripasso)');
    if (!r.reviewQueue.length) L.push('- nessuno');
    r.reviewQueue.forEach((q) => L.push('- [' + q.priority + '] ' + q.subject + ' · ' + q.topic + (q.reasons.length ? ' — ' + q.reasons.join(', ') : '')));
    L.push('');
    if (r.reviews.length) {
      L.push('## Ripassi svolti');
      r.reviews.forEach((x) => L.push('- ' + d(x.date) + ' · ' + x.topic + ' · ' + x.quality + '/5' + (x.minutes ? ' · ' + U.fmtMin(x.minutes) : '') + (x.note ? ' — ' + x.note : '')));
      L.push('');
    }
    L.push('## Simulazioni d’esame');
    const sims = r.simulations || [];
    if (r.simulationSummary && r.simulationSummary.count) {
      const z = r.simulationSummary;
      L.push('- In totale: ' + z.count + ' svolte' + (z.toGrade ? ' (' + z.toGrade + ' da correggere)' : '') +
        (z.avgMinutes != null ? ' · tempo medio ' + U.fmtMin(z.avgMinutes) : '') + (z.avgScore != null ? ' · voto medio ' + z.avgScore : '') +
        (z.lastScore ? ' · ultimo voto ' + z.lastScore : '') + (z.bestScore ? ' · migliore ' + z.bestScore : ''));
    }
    if (!sims.length) L.push('- nessuna nel periodo');
    sims.forEach((s) => {
      let line = '- ' + d(s.date) + ' · ' + (s.trace ? 'traccia ' + s.trace : s.title) + ' · tempo ' + U.fmtMin(s.actualMinutes) + ' su ' + U.fmtMin(s.plannedMinutes) +
        (s.endedBy === 'scadenza' ? ' (a scadenza)' : ' (consegnata)') + (s.interrupted ? ', con interruzioni (' + s.pauseMinutes + ' min)' : '');
      if (s.exerciseMinutes.length) line += ' · tempi per esercizio: ' + s.exerciseMinutes.map((m, i) => 'Es.' + (i + 1) + ' ' + m + ' min').join(', ');
      line += ' · voto: ' + (s.score != null ? s.score + (s.lode ? ' e lode' : '') + '/30' : 'da correggere');
      if (s.perExercise.length) line += ' (' + s.perExercise.map((p) => p.label + ' ' + p.score).join(', ') + ')';
      if (s.errorType) line += ' · errore principale: ' + s.errorType;
      if (s.notes) line += '\n  - Note: ' + s.notes.replace(/\n/g, ' ');
      if (s.review && s.review.understanding) line += '\n  - Comprensione (tuo giudizio precedente): ' + s.review.understanding + '/5';
      if (s.review && s.review.problemTopics.length) line += '\n  - Argomenti problematici: ' + s.review.problemTopics.join(', ');
      if (s.review && s.review.text) line += '\n  - Tuo resoconto: ' + s.review.text.replace(/\n/g, ' ');
      L.push(line);
    });
    L.push('');
    L.push('## Tavole di Disegno');
    r.drawings.forEach((x) => L.push('- ' + x.id + (x.topic ? ' (' + x.topic + ')' : '') + ': AutoCAD ' + x.autocad + ' (entro ' + d(x.autocadDue) + '), carta ' + x.paper + ' (entro ' + d(x.paperDue) + ')'));
    L.push('');
    L.push('## Modifiche al piano');
    if (!r.modifications.length) L.push('- nessuna');
    r.modifications.forEach((m) => L.push('- ' + (m.active ? '' : '[annullata] ') + m.description + (m.reason ? ' — ' + m.reason : '')));
    L.push('');
    return L.join('\n');
  }

  function inspect(obj) {
    if (!obj || obj.kind !== REPORT_KIND || !obj.id || !obj.generatedAt || !obj.totals) return { ok: false, error: 'Il file non è un report di STUDY OS.' };
    return { ok: true };
  }

  /** Versione compatta di un report importato, conservata nello stato per i confronti. */
  function digest(obj) {
    return {
      id: obj.id, createdAt: obj.generatedAt, updatedAt: U.nowISO(), importedAt: U.nowISO(), generatedAt: obj.generatedAt,
      range: obj.range, totals: obj.totals,
      subjects: Object.fromEntries(Object.entries(obj.subjects || {}).map(([k, v]) => [k, {
        name: v.name, actualHours: v.actualHours, plannedHours: v.plannedHours, completionToDate: v.completionToDate, avgUnderstanding: v.avgUnderstanding }])),
      topQueue: (obj.reviewQueue || []).slice(0, 5).map((q) => q.topic),
    };
  }

  SOS.report = { build, toMarkdown, inspect, digest, REPORT_KIND };
})();
