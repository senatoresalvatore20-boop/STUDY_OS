/*
 * STUDY OS – sistema di ripasso (ripetizione dilazionata).
 *
 * Lo stato di ripasso di un argomento NON viene salvato: si ricalcola ogni volta dalla storia
 * (registrazioni delle attività + ripassi svolti). Così correggere o cancellare una registrazione
 * aggiorna subito anche il ripasso, e non ci sono dati incoerenti da sincronizzare.
 *
 * Livelli: gli intervalli (giorni) sono modificabili nelle impostazioni; quelli iniziali 1-3-7
 * vengono dalla regola del piano ("riprendi gli argomenti di 1, 3 e 7 giorni prima").
 *   comprensione/qualità ≥ 4 → si sale di un livello (intervallo più lungo)
 *   = 3                       → si resta allo stesso livello
 *   ≤ 2                       → si torna al primo livello
 *
 * Punteggio di priorità (0–100), con le voci mostrate all'utente come "motivi":
 *   ritardo rispetto alla scadenza  fino a 30
 *   comprensione bassa              fino a 25
 *   errori / esercizi non riusciti  fino a 20
 *   attività non completate         fino a 10
 *   importanza per l'esame          fino a 15  (+10 se l'esame della materia è entro 7 giorni)
 *   indicato da Claude              +15        (vedi sotto)
 *
 * Indicazioni di Claude (state.reviewPlan): a fine giornata Claude dice quali argomenti ripassare,
 * entro quando e come. Finché non registri un ripasso dell'argomento, la scadenza è la più vicina
 * tra quella di Claude e quella calcolata, e il "come" compare accanto all'argomento.
 * Registrare un ripasso chiude le indicazioni aperte; eliminarlo le riapre.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const E = () => SOS.engine;

  function intervals(state) {
    const iv = (state.settings.srIntervals || []).map(Number).filter((x) => x > 0);
    return iv.length ? iv : [1, 3, 7, 14, 30];
  }

  /** Storia di un argomento: eventi ordinati per data. */
  function topicHistory(state, eff) {
    const hist = {};
    const push = (tid, ev) => (hist[tid] = hist[tid] || []).push(ev);
    for (const a of eff.all) {
      const l = E().logOf(state, a.id);
      if (!l) continue;
      const date = l.completedOn || a.date;
      const failed = (l.failedExercises || '').split('\n').map((s) => s.trim()).filter(Boolean).length;
      for (const tid of a.topics || []) {
        push(tid, { type: 'activity', date, quality: l.understanding || null, status: l.status, failed, activityId: a.id });
      }
      for (const tid of l.toReview || []) {
        push(tid, { type: 'flag', date, activityId: a.id, failed: (a.topics || []).includes(tid) ? 0 : failed });
      }
    }
    for (const r of state.reviews || []) {
      if (r.deleted) continue;
      push(r.topicId, { type: 'review', date: r.date, quality: r.quality, reviewId: r.id });
    }
    Object.values(hist).forEach((h) => h.sort((a, b) => a.date.localeCompare(b.date) || (a.type === 'review' ? 1 : -1)));
    return hist;
  }

  /** Calcola livello, ultimo studio e prossima scadenza di un argomento. */
  function schedule(events, iv) {
    let level = -1, last = null, lastReview = null;
    const qs = [];
    for (const ev of events) {
      if (ev.type === 'flag') continue;
      if (ev.type === 'activity' && ev.status === 'not_done') continue;
      const q = ev.quality;
      if (q != null) qs.push({ date: ev.date, q });
      if (level === -1) level = q != null && q >= 4 ? 1 : 0;
      else if (q != null && q >= 4) level = Math.min(level + 1, iv.length - 1);
      else if (q != null && q <= 2) level = 0;
      last = ev.date;
      if (ev.type === 'review') lastReview = ev.date;
    }
    if (level === -1) return { level: -1, last: null, due: null, qs, lastReview };
    return { level, last, due: U.addDays(last, iv[Math.max(0, level)]), qs, lastReview };
  }

  /** Indicazioni di Claude ancora aperte, per argomento, ordinate per scadenza. */
  function claudePlan(state) {
    const out = {};
    for (const r of state.reviewPlan || []) {
      if (r.deleted || r.doneAt || !r.topicId) continue;
      (out[r.topicId] = out[r.topicId] || []).push(r);
    }
    Object.values(out).forEach((l) => l.sort((a, b) => a.due.localeCompare(b.due)));
    return out;
  }

  /** Coda di ripasso ordinata per priorità. */
  function queue(state, today = U.todayISO()) {
    const eff = E().effective(state);
    const iv = intervals(state);
    const hist = topicHistory(state, eff);
    const plan = claudePlan(state);
    const out = [];
    const nextExamDays = {};
    for (const s of ['MR', 'TD', 'DIS']) {
      const ex = E().upcomingExams(state, today).find((e) => e.subject === s);
      nextExamDays[s] = ex ? U.diffDays(today, ex.date) : null;
    }

    for (const t of SOS.PLAN.topics) {
      const events = hist[t.id] || [];
      const ts = state.topicState[t.id] || {};
      const sch = schedule(events, iv);
      const since = sch.lastReview || null;
      const after = (ev) => !since || ev.date > since;
      const flags = events.filter((e) => e.type === 'flag' && after(e)).length;
      const failed = U.sum(events.filter((e) => (e.type === 'activity' || e.type === 'flag') && after(e)), (e) => e.failed);
      // attività passate su questo argomento non completate e non recuperate
      const incomplete = eff.list.filter((a) => (a.topics || []).includes(t.id) && a.date < today).filter((a) => {
        const l = E().logOf(state, a.id);
        return l && (l.status === 'not_done' || l.status === 'partial');
      }).length;
      const recentQ = sch.qs.slice(-3).map((x) => x.q);
      const avgQ = U.avg(recentQ);
      const studied = sch.level >= 0;
      const fromClaude = plan[t.id] || [];
      if (!studied && !flags && !incomplete && !fromClaude.length) continue;
      // scadenza: la più vicina tra quella calcolata e quella indicata da Claude
      const claudeDue = fromClaude.length ? fromClaude[0].due : null;
      const due = claudeDue && (!sch.due || claudeDue < sch.due) ? claudeDue : sch.due;

      const importance = ts.importance || t.importance || 3;
      const reasons = [];
      let score = 0;
      const overdue = due ? U.diffDays(due, today) : 0; // >0 = in ritardo
      if (claudeDue) {
        score += 15;
        reasons.push('Claude: entro ' + (claudeDue <= today ? 'oggi' : U.fmtDate(claudeDue)));
      }
      if (due && overdue >= 0) {
        const p = 12 + Math.min(overdue / 7, 1) * 18;
        score += p;
        reasons.push(overdue === 0 ? 'scade oggi' : 'scaduto da ' + overdue + ' g');
      }
      if (avgQ != null && avgQ < 4) {
        score += ((4 - avgQ) / 3) * 25;
        reasons.push('comprensione ' + avgQ.toFixed(1).replace('.', ',') + '/5');
      }
      if (flags || failed) {
        score += Math.min((flags + failed) / 3, 1) * 20;
        if (flags) reasons.push(flags + (flags === 1 ? ' segnalazione' : ' segnalazioni') + ' “da riprendere”');
        if (failed) reasons.push(failed + ' esercizi non riusciti');
      }
      if (incomplete) {
        score += Math.min(incomplete / 2, 1) * 10;
        reasons.push(incomplete + (incomplete === 1 ? ' attività non completata' : ' attività non completate'));
      }
      score += ((importance - 1) / 3) * 15;
      const ned = nextExamDays[t.subject];
      if (ned != null && ned <= 7) {
        score += 10;
        reasons.push(ned === 0 ? 'esame oggi' : 'esame tra ' + ned + ' g');
      }
      const snoozed = ts.snoozeUntil && ts.snoozeUntil > today;
      out.push({
        topic: t, score: Math.round(U.clamp(score, 0, 100)), reasons, due, last: sch.last, level: sch.level,
        overdue, avgQ, flags, failed, incomplete, importance, snoozed, snoozeUntil: ts.snoozeUntil || null,
        how: fromClaude.map((r) => r.how).filter(Boolean), fromClaude: fromClaude.length > 0,
        bucket: snoozed ? 'rimandati' : !studied && !claudeDue ? 'da recuperare' : overdue >= 0 ? 'da ripassare' : overdue >= -3 ? 'in arrivo' : 'in programma',
      });
    }
    return out.sort((a, b) => b.score - a.score);
  }

  /** Argomenti studiati 1, 3 e 7 giorni fa (regola del ripasso attivo serale del piano). */
  function activeRecall(state, today = U.todayISO()) {
    const eff = E().effective(state);
    return [1, 3, 7].map((n) => {
      const date = U.addDays(today, -n);
      const ids = new Set();
      (eff.byDate[date] || []).forEach((a) => (a.topics || []).forEach((t) => ids.add(t)));
      return { n, date, topics: [...ids].map((id) => E().topicsById[id]).filter(Boolean) };
    });
  }

  function recordReview(store, topicId, quality, minutes, note, date = U.todayISO()) {
    const now = U.nowISO();
    const r = { id: U.uid('rev-'), topicId, date, quality: Number(quality), minutes: Number(minutes) || 0, note: note || '', createdAt: now, updatedAt: now };
    return store.update((s) => {
      s.reviews.push(r);
      closePlan(s, topicId, date, r.id, now);
      // un ripasso annulla un eventuale "rimanda"
      if (s.topicState[topicId] && s.topicState[topicId].snoozeUntil) {
        s.topicState[topicId].snoozeUntil = null;
        s.topicState[topicId].updatedAt = now;
      }
    }, 'Ripasso registrato: ' + topicId + ' (' + quality + '/5)');
  }
  /** Un ripasso registrato chiude le indicazioni di Claude ancora aperte su quell'argomento. */
  function closePlan(s, topicId, date, reviewId, now) {
    for (const p of s.reviewPlan || []) {
      if (p.topicId === topicId && !p.deleted && !p.doneAt) { p.doneAt = date; p.doneBy = reviewId; p.updatedAt = now; }
    }
  }
  function snooze(store, topicId, days) {
    const until = U.addDays(U.todayISO(), days);
    return store.update((s) => {
      s.topicState[topicId] = Object.assign({}, s.topicState[topicId], { snoozeUntil: until, updatedAt: U.nowISO() });
    }, 'Ripasso rimandato: ' + topicId + ' fino al ' + until);
  }
  function deleteReview(store, reviewId) {
    return store.update((s) => {
      const r = s.reviews.find((x) => x.id === reviewId);
      if (r) { r.deleted = true; r.updatedAt = U.nowISO(); }
      // le indicazioni di Claude chiuse da questo ripasso tornano aperte
      for (const p of s.reviewPlan || []) if (p.doneBy === reviewId) { p.doneAt = null; p.doneBy = null; p.updatedAt = U.nowISO(); }
    }, 'Ripasso eliminato: ' + reviewId);
  }

  function dismissPlan(store, planId) {
    return store.update((s) => {
      const p = (s.reviewPlan || []).find((x) => x.id === planId);
      if (p) { p.deleted = true; p.updatedAt = U.nowISO(); }
    }, 'Indicazione di ripasso di Claude tolta: ' + planId);
  }

  SOS.review = { intervals, topicHistory, schedule, queue, activeRecall, recordReview, closePlan, snooze, deleteReview, claudePlan, dismissPlan };
})();
