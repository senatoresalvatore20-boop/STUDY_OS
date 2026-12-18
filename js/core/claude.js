/*
 * STUDY OS – scambio con Claude (chat) per la giornata.
 *
 * prompt(state, date)   testo da incollare nella chat con Claude: attività del giorno (con ID),
 *                       argomenti ammessi e la struttura JSON da restituire;
 * parse(text)           estrae il JSON dalla risposta di Claude (anche dentro ```json … ```);
 * inspect(state, obj)   controlla la risposta e prepara l'anteprima (cosa verrà scritto, avvisi);
 * apply(store, obj)     scrive registro delle attività e simulazioni (voto + resoconto di Claude),
 *                       dopo un'istantanea dei dati.
 *
 * "tracce_svolte" (esercizi delle prove fatti fuori dal piano) va nel Registro tracce svolte (core/tracelog.js).
 * "ripasso" (cosa ripassare, entro quanti giorni e come) va in state.reviewPlan e riempie la sezione
 * Ripasso; "ripassati" (argomenti ripassati oggi, con voto 1–5) registra i ripassi svolti.
 *
 * Il resoconto delle simulazioni (comprensione, argomenti problematici, punti forti, testo)
 * lo scrive Claude: finisce in sim.review e alimenta la sezione Simulazioni.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const E = () => SOS.engine;
  const SIM = () => SOS.sim;

  const KIND = 'studyos-giornata';
  const STATUS = { completata: 'done', completato: 'done', done: 'done', parziale: 'partial', partial: 'partial',
    non_completata: 'not_done', 'non completata': 'not_done', non_completato: 'not_done', not_done: 'not_done' };
  const SUBJ_NAME = { MR: 'Meccanica', TD: 'Termodinamica', DIS: 'Disegno' };

  // ---------- prompt ----------
  function prompt(state, date) {
    const acts = E().effective(state).byDate[date] || [];
    const subjects = [...new Set(acts.map((a) => a.subject))];
    // Argomenti delle materie del giorno, più quelli con un ripasso già in programma
    const plan = SOS.review.claudePlan(state);
    const topics = SOS.PLAN.topics.filter((t) => subjects.includes(t.subject) || plan[t.id]);
    const sims = acts.filter((a) => a.kind === 'simulazione');
    const trace = (t) => t.id.split('-').reverse().join('/') + (t.part && t.part !== 'completa' ? ' (' + t.part + ')' : '');
    const L = [];
    L.push('Compila il registro di STUDY OS per la mia giornata di ' + U.fmtDate(date, { long: true, year: true }) + '.');
    L.push('');
    L.push('Basati su quello che abbiamo fatto in questa chat (esercizi, correzioni, simulazione) e su quello che ti dico io. Regole:');
    L.push('- Inserisci solo le attività di cui sai qualcosa; non inventare tempi, voti o esercizi. Se non sai quanto tempo ho impiegato, metti "minuti": null.');
    L.push('- Note brevi e utili, il giusto per tenerne conto: 1–3 frasi per campo.');
    L.push('- "comprensione" va da 1 a 5 (1 = non capito, 3 = capito con incertezze, 5 = so spiegarlo e rifarlo da solo): la valuti tu da come sono andati gli esercizi.');
    L.push('- Negli elenchi di argomenti usa solo gli ID dell’elenco in fondo.');
    L.push('- "stato": completata, parziale oppure non_completata.');
    if (sims.length) {
      L.push('- Simulazione: correggila come all’esame (correzione severa, voto in trentesimi), con punteggio per esercizio, errore principale (concettuale, calcolo, impostazione o distrazione), comprensione 1–5, argomenti problematici, punti forti e un resoconto di 3–5 righe: cosa è andato bene, cosa sbaglio, cosa fare alla prossima simulazione.');
    }
    L.push('- "ripasso": gli argomenti che devo rivedere nei prossimi giorni (quelli andati male, incerti o da consolidare), con "tra_giorni" (1 = domani, 3, 7…) e "come": cosa rifare concretamente (es. "rifai l’Es.2 del 03/11/2021 senza appunti", "ripeti a voce la dimostrazione di Huygens"). Solo quello che serve davvero; se è andato tutto bene lascia l’elenco vuoto.');
    L.push('- "ripassati": gli argomenti dei ripassi in programma (elenco in fondo) che oggi ho effettivamente ripassato, con "voto" 1–5 su come è andato. Quelli non ripassati non metterli: restano in programma.');
    if (subjects.includes('MR')) L.push('- "tracce_svolte": gli esercizi delle prove d’esame che ho fatto oggi FUORI dalle attività del giorno (aggiunti o al posto di altri), con "traccia" (GG/MM/AAAA), "esercizio" (Es.1, Es.2 o completa) ed "esito" (es. "10/15"). Quelli delle attività del giorno non servono: entrano da soli nel registro.');
    L.push('- Rispondi con un solo blocco ```json``` con questa struttura, senza testo fuori dal blocco:');
    L.push('');
    const example = {
      app: 'STUDY OS', kind: KIND, date,
      attivita: [{ id: acts[0] ? acts[0].id : 'ID-ATTIVITÀ', stato: 'completata', minuti: 120, comprensione: 4, difficolta: '…', note: '…',
        da_riprendere: [topics[0] ? topics[0].id : 'ID-ARGOMENTO'], esercizi_non_riusciti: ['Es.1 del GG/MM/AAAA: cosa non è riuscito'] }],
      ripasso: [{ argomento: topics[0] ? topics[0].id : 'ID-ARGOMENTO', tra_giorni: 1, come: '…' }],
      ripassati: [{ argomento: 'ID-ARGOMENTO', voto: 4 }],
    };
    if (subjects.includes('MR')) example.tracce_svolte = [{ traccia: 'GG/MM/AAAA', esercizio: 'Es.1', esito: '…' }];
    if (sims.length) {
      example.simulazioni = [{ attivita_id: sims[0].id, traccia: (sims[0].traces || []).map(trace).join(', ') || 'GG/MM/AAAA', minuti: 150, voto: 18, lode: false,
        punteggi: [{ esercizio: 'Es.1', punti: '…' }, { esercizio: 'Es.2', punti: '…' }], errore_principale: 'impostazione', comprensione: 3,
        argomenti_problematici: ['ID-ARGOMENTO'], punti_forti: '…', resoconto: '…' }];
    }
    L.push('```json');
    L.push(JSON.stringify(example, null, 2));
    L.push('```');
    L.push('');
    L.push('Attività del giorno (usa questi ID):');
    if (!acts.length) L.push('- nessuna attività nel piano per questo giorno');
    for (const a of acts) {
      L.push('- ' + a.id + ' · ' + (a.start ? a.start + (a.end ? '–' + a.end : '') : (a.timeNote || 'senza orario')) + ' · ' + (SUBJ_NAME[a.subject] || a.subject) +
        ' · ' + (SOS.PLAN.kinds[a.kind] || a.kind) + ' · ' + a.title +
        (a.detail ? ' · ' + a.detail : '') +
        ((a.traces || []).length ? ' · tracce: ' + a.traces.map(trace).join(', ') : '') +
        ((a.topics || []).length ? ' · argomenti: ' + a.topics.join(', ') : ''));
    }
    L.push('');
    const open = Object.values(plan).map((l) => l[0]).sort((a, b) => a.due.localeCompare(b.due));
    L.push('Ripassi in programma (indicati nei giorni precedenti):');
    if (!open.length) L.push('- nessuno');
    for (const r of open) L.push('- ' + r.topicId + ' · entro il ' + U.fmtDate(r.due) + (r.how ? ' · ' + r.how : ''));
    if (subjects.includes('MR') && SOS.tracelog) {
      const reg = Object.values(SOS.tracelog.registry(state)).sort((a, b) => a.id.localeCompare(b.id));
      const one = (r) => r.label + (r.es1 && r.es2 ? '' : r.es1 ? ' Es.1' : ' Es.2');
      L.push('');
      L.push('Registro tracce svolte di Meccanica (non propormele di nuovo): ' + (reg.length ? reg.map(one).join(', ') : 'nessuna') + '.');
    }
    L.push('');
    L.push('Argomenti (ID → nome):');
    for (const t of topics) L.push('- ' + t.id + ' → ' + t.name);
    return L.join('\n');
  }

  // ---------- lettura della risposta ----------
  /** Estrae l'oggetto JSON dalla risposta (blocco ```json```, oppure dal primo { all'ultimo }). */
  function parse(text) {
    const src = String(text || '');
    const fence = src.match(/```(?:json)?\s*([\s\S]*?)```/i);
    let body = fence ? fence[1] : src;
    const i = body.indexOf('{'), j = body.lastIndexOf('}');
    if (i < 0 || j < i) throw new Error('Nella risposta non trovo un blocco JSON.');
    body = body.slice(i, j + 1);
    try { return JSON.parse(body); } catch (e) { /* tentativo più tollerante sotto */ }
    // Virgolette “tipografiche” e virgole finali, che a volte compaiono copiando dalla chat
    const relaxed = body.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, '$1');
    try { return JSON.parse(relaxed); } catch (e) { throw new Error('Il JSON della risposta non è valido: ' + e.message); }
  }

  /** Argomenti: ID del piano (o nome esatto); quelli non riconosciuti restano come testo. */
  function mapTopics(list) {
    const ids = [], unknown = [];
    for (const raw of Array.isArray(list) ? list : list ? [list] : []) {
      const s = String(raw).trim();
      if (!s) continue;
      const t = E().topicsById[s] || SOS.PLAN.topics.find((x) => x.id.toLowerCase() === s.toLowerCase() || x.name.toLowerCase() === s.toLowerCase());
      if (t) { if (!ids.includes(t.id)) ids.push(t.id); } else unknown.push(s);
    }
    return { ids, unknown };
  }
  const txt = (v) => (v == null ? '' : Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).join('\n') : String(v).trim());
  const intIn = (v, a, b) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && n >= a && n <= b ? Math.round(n) : null; };
  const minutesOf = (v) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && n >= 0 && n <= 16 * 60 ? Math.round(n) : null; };

  /**
   * Controlla la risposta e prepara il lavoro. Ritorna { ok, error, date, logs: [...], sims: [...], warnings }.
   * Nessuna scrittura: serve anche per l'anteprima da confermare.
   */
  function inspect(state, obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: 'La risposta non è un oggetto JSON.' };
    if (obj.kind && obj.kind !== KIND) return { ok: false, error: 'Il JSON non è un registro della giornata di STUDY OS (kind diverso da "' + KIND + '").' };
    const date = obj.date;
    if (!U.isISODate(date)) return { ok: false, error: 'Manca la data della giornata ("date": "AAAA-MM-GG").' };
    const eff = E().effective(state);
    const warnings = [], logs = [], sims = [];

    for (const r of Array.isArray(obj.attivita) ? obj.attivita : []) {
      const a = r && eff.byId[r.id];
      if (!a) { warnings.push('Attività sconosciuta, ignorata: ' + (r && r.id ? r.id : '(senza id)')); continue; }
      const status = STATUS[String(r.stato || '').trim().toLowerCase()] || null;
      if (r.stato != null && !status) warnings.push(a.title + ': stato "' + r.stato + '" non riconosciuto, lasciato com’era.');
      const tp = mapTopics(r.da_riprendere);
      if (tp.unknown.length) warnings.push(a.title + ': argomenti non riconosciuti, salvati come testo: ' + tp.unknown.join(', '));
      const patch = {};
      if (status) patch.status = status;
      if (minutesOf(r.minuti) != null) patch.minutes = minutesOf(r.minuti);
      if (intIn(r.comprensione, 1, 5) != null) patch.understanding = intIn(r.comprensione, 1, 5);
      if (txt(r.difficolta)) patch.difficulties = txt(r.difficolta);
      if (txt(r.note)) patch.notes = txt(r.note);
      if (tp.ids.length) patch.toReview = tp.ids;
      if (tp.unknown.length || txt(r.da_riprendere_testo)) patch.toReviewText = [txt(r.da_riprendere_testo)].concat(tp.unknown).filter(Boolean).join('; ');
      if (txt(r.esercizi_non_riusciti)) patch.failedExercises = txt(r.esercizi_non_riusciti);
      if (!Object.keys(patch).length) { warnings.push(a.title + ': nessun dato da inserire.'); continue; }
      logs.push({ act: a, patch, existing: !!E().logOf(state, a.id) });
    }

    const simList = Array.isArray(obj.simulazioni) ? obj.simulazioni : obj.simulazione ? [obj.simulazione] : [];
    for (const r of simList) {
      if (!r || typeof r !== 'object') continue;
      const a = r.attivita_id ? eff.byId[r.attivita_id] : null;
      if (r.attivita_id && !a) warnings.push('Simulazione: attività ' + r.attivita_id + ' sconosciuta, salvata come simulazione libera.');
      const score = r.voto == null || r.voto === '' ? null : Number(String(r.voto).replace(',', '.'));
      if (score != null && (!Number.isFinite(score) || score < 0 || score > 30)) { warnings.push('Simulazione: voto "' + r.voto + '" non valido (0–30), ignorata.'); continue; }
      const errorType = String(r.errore_principale || '').trim().toLowerCase();
      if (errorType && !SIM().ERROR_TYPES[errorType]) warnings.push('Simulazione: errore principale "' + r.errore_principale + '" non riconosciuto, ignorato.');
      const tp = mapTopics(r.argomenti_problematici);
      sims.push({
        act: a, date: a ? a.date : date, trace: txt(r.traccia) || (a ? (a.traces || []).map((t) => t.id.split('-').reverse().join('/')).join(', ') : ''),
        minutes: minutesOf(r.minuti), score, lode: score === 30 && !!r.lode,
        perExercise: (Array.isArray(r.punteggi) ? r.punteggi : []).map((p) => ({ label: txt(p && (p.esercizio || p.label)), score: txt(p && (p.punti != null ? p.punti : p.score)) }))
          .filter((p) => p.label && p.score),
        errorType: SIM().ERROR_TYPES[errorType] ? errorType : '',
        review: { text: txt(r.resoconto), strengths: txt(r.punti_forti), understanding: intIn(r.comprensione, 1, 5), problemTopics: tp.ids, problemText: tp.unknown.join('; ') },
        existing: a ? SIM().forActivity(state, a.id) : null,
      });
    }
    // Ripasso: cosa rivedere, entro quando e come
    const plan = [];
    for (const r of Array.isArray(obj.ripasso) ? obj.ripasso : []) {
      if (!r || typeof r !== 'object') continue;
      const tp = mapTopics(r.argomento || r.id);
      if (!tp.ids.length) { warnings.push('Ripasso: argomento "' + txt(r.argomento) + '" non riconosciuto, ignorato.'); continue; }
      const days = intIn(r.tra_giorni, 0, 60);
      const due = U.isISODate(r.entro) ? r.entro : U.addDays(date, days != null ? days : 1);
      plan.push({ topicId: tp.ids[0], due, how: txt(r.come) });
    }
    const reviewed = [];
    for (const r of Array.isArray(obj.ripassati) ? obj.ripassati : []) {
      if (!r || typeof r !== 'object') continue;
      const tp = mapTopics(r.argomento || r.id);
      const q = intIn(r.voto != null ? r.voto : r.comprensione, 1, 5);
      if (!tp.ids.length || q == null) { warnings.push('Ripassati: "' + txt(r.argomento) + '" senza argomento riconosciuto o voto 1–5, ignorato.'); continue; }
      reviewed.push({ topicId: tp.ids[0], quality: q });
    }
    // Esercizi delle prove fatti fuori dal piano → Registro tracce svolte
    const traces = [];
    for (const r of Array.isArray(obj.tracce_svolte) ? obj.tracce_svolte : []) {
      if (!r || typeof r !== 'object') continue;
      const id = SOS.tracelog.idOf(r.traccia);
      const part = SOS.tracelog.partInfo(txt(r.esercizio) || 'completa');
      if (!id || !part.es.length) { warnings.push('Tracce svolte: "' + txt(r.traccia) + ' ' + txt(r.esercizio) + '" non riconosciuta, ignorata.'); continue; }
      const esito = txt(r.esito);
      traces.push({ id, es: part.es, status: 'svolto', note: esito ? txt(r.esercizio) + ' ' + esito + ' il ' + U.fmtDate(date) + '.' : '' });
    }
    if (!logs.length && !sims.length && !plan.length && !reviewed.length && !traces.length) return { ok: false, error: 'La risposta non contiene dati da inserire.', warnings };
    return { ok: true, date, logs, sims, plan, reviewed, traces, warnings };
  }

  // ---------- scrittura ----------
  function apply(store, obj) {
    const info = inspect(store.state, obj);
    if (!info.ok) throw new Error(info.error);
    store.snapshot('prima-di-import-claude');
    const now = U.nowISO();
    let simsDone = 0;
    store.update((st) => {
      for (const { act, patch } of info.logs) {
        const prev = st.logs[act.id] && !st.logs[act.id].deleted ? st.logs[act.id] : null;
        const base = prev ? U.clone(prev) : { createdAt: now, completedOn: act.date, understanding: null, difficulties: '', notes: '', toReview: [], toReviewText: '', failedExercises: '' };
        if (!prev && patch.status === 'done' && patch.minutes == null) base.minutes = U.blockMinutes(act);
        st.logs[act.id] = Object.assign(base, patch, { updatedAt: now, source: 'claude' });
      }
      for (const s of info.sims) {
        const review = Object.assign({}, s.review, { source: 'claude', at: now });
        let sim = s.existing ? st.simulations.find((x) => x.id === s.existing.id) : null;
        if (sim && (sim.status === 'running' || sim.status === 'paused')) sim = null; // una prova in corso non si tocca
        if (!sim) {
          sim = SIM().manualRecord({ activityId: s.act ? s.act.id : null, date: s.date, title: s.act ? s.act.title : 'Simulazione (da Claude)',
            trace: s.trace, subject: s.act ? s.act.subject : 'MR', minutes: s.minutes, start: s.act ? s.act.start : null,
            plannedMin: s.act ? U.blockMinutes(s.act) : null });
          st.simulations.push(sim);
        }
        if (s.trace) sim.trace = s.trace;
        if (s.minutes != null && sim.imported) { sim.actualMin = s.minutes; }
        if (s.score != null) {
          sim.grade = { score: s.score, lode: s.lode, perExercise: s.perExercise, errorType: s.errorType,
            notes: (sim.grade && sim.grade.notes) || '', gradedAt: now };
          sim.status = 'graded';
        }
        sim.review = review;
        sim.updatedAt = now;
        // Registro dell'attività del piano: la simulazione conta come svolta
        if (sim.activityId) {
          const prev = st.logs[sim.activityId] && !st.logs[sim.activityId].deleted ? st.logs[sim.activityId] : null;
          st.logs[sim.activityId] = Object.assign(
            { createdAt: now, completedOn: sim.date, understanding: null, difficulties: '', notes: '', toReview: [], toReviewText: '', failedExercises: '' },
            prev || {}, { status: 'done', minutes: prev && prev.minutes != null ? prev.minutes : sim.actualMin, simulationId: sim.id, updatedAt: now });
        }
        simsDone++;
      }
      // Ripassi fatti oggi: registrati come ripassi (chiudono le indicazioni aperte)
      st.reviews = st.reviews || [];
      st.reviewPlan = st.reviewPlan || [];
      for (const r of info.reviewed) {
        const dup = st.reviews.find((x) => !x.deleted && x.topicId === r.topicId && x.date === info.date && x.source === 'claude');
        if (dup) { dup.quality = r.quality; dup.updatedAt = now; continue; } // reimportare non duplica
        const rev = { id: U.uid('rev-'), topicId: r.topicId, date: info.date, quality: r.quality, minutes: 0, note: 'da Claude', source: 'claude', createdAt: now, updatedAt: now };
        st.reviews.push(rev);
        SOS.review.closePlan(st, r.topicId, info.date, rev.id, now);
      }
      if (info.traces.length) SOS.tracelog.addEntries(st, info.traces, now);
      // Nuove indicazioni: sostituiscono quelle aperte sullo stesso argomento e quelle date lo stesso giorno
      if (info.plan.length) {
        const topicsNew = new Set(info.plan.map((p) => p.topicId));
        for (const p of st.reviewPlan) {
          if (!p.deleted && !p.doneAt && (topicsNew.has(p.topicId) || p.fromDate === info.date)) { p.deleted = true; p.updatedAt = now; }
        }
        for (const p of info.plan) st.reviewPlan.push({ id: U.uid('rp-'), topicId: p.topicId, due: p.due, how: p.how, fromDate: info.date, doneAt: null, doneBy: null, createdAt: now, updatedAt: now });
      }
    }, 'Giornata del ' + info.date + ' importata da Claude: ' + info.logs.length + ' attività, ' + simsDone + ' simulazioni, ' + info.plan.length + ' ripassi in programma, ' + info.reviewed.length + ' ripassati');
    return { logs: info.logs.length, sims: simsDone, plan: info.plan.length, reviewed: info.reviewed.length, warnings: info.warnings };
  }

  // ---------- analisi delle simulazioni (sezione Simulazioni) ----------
  /** Argomenti più problematici secondo i resoconti di Claude: quante volte, ultima volta, peso recente. */
  function problemTopics(state) {
    const map = {};
    const done = SIM().finished(state).filter((s) => s.review);
    done.forEach((s, i) => {
      for (const id of s.review.problemTopics || []) {
        const m = map[id] || (map[id] = { id, count: 0, last: null, weight: 0 });
        m.count++;
        m.weight += 1 + i / Math.max(1, done.length); // le prove più recenti pesano un po' di più
        if (!m.last || s.date > m.last) m.last = s.date;
      }
    });
    return Object.values(map).sort((a, b) => b.weight - a.weight || b.count - a.count);
  }
  /**
   * Tendenza del voto. Con 4 o più prove corrette: media delle ultime 3 rispetto alle (fino a) 3 precedenti;
   * con 2–3 prove: ultimo voto rispetto alla media dei precedenti. k = quante prove formano "last".
   */
  function scoreTrend(state) {
    const g = SIM().finished(state).filter((s) => SIM().scoreOf(s) != null).map(SIM().scoreOf);
    if (g.length < 2) return null;
    const k = g.length >= 4 ? 3 : 1;
    const last = g.slice(-k), prev = g.slice(Math.max(0, g.length - k - 3), g.length - k);
    const avg = (x) => U.sum(x, (v) => v) / x.length;
    const d = avg(last) - avg(prev);
    return { last: avg(last), prev: avg(prev), k, kPrev: prev.length, delta: d, dir: d > 0.5 ? 'up' : d < -0.5 ? 'down' : 'flat', n: g.length };
  }

  SOS.claude = { KIND, prompt, parse, inspect, apply, problemTopics, scoreTrend };
})();
