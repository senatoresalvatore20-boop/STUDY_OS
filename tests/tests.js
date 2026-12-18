/*
 * STUDY OS – test automatici (si eseguono aprendo tests/index.html nel browser).
 * Controllano la fedeltà della trascrizione del piano, il salvataggio dei dati,
 * le modifiche al piano, il ripasso, le statistiche e i report.
 * I test usano un archivio in memoria: non toccano i dati reali.
 */
(function () {
  'use strict';
  const SOS = window.SOS, U = SOS.util, P = SOS.PLAN, E = SOS.engine;
  const results = [];
  const notes = [];
  function test(name, fn) {
    try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, err: e && e.message ? e.message : String(e) }); }
  }
  function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || 'valori diversi') + ': atteso ' + JSON.stringify(b) + ', ottenuto ' + JSON.stringify(a)); }
  function ok(c, msg) { if (!c) throw new Error(msg || 'condizione falsa'); }
  const newStore = () => SOS.storeFactory.createStore(SOS.storeFactory.memoryAdapter());

  // ------------------------------------------------------------------ utilità
  test('Date: aritmetica indipendente dall’ora legale', () => {
    eq(U.addDays('2027-03-27', 2), '2027-03-29');
    eq(U.addDays('2026-10-24', 2), '2026-10-26');
    eq(U.diffDays('2026-12-16', '2027-01-08'), 23);
    eq(U.addDays('2026-12-31', 1), '2027-01-01');
    eq(U.weekStart('2026-12-20'), '2026-12-14');
    eq(U.weekStart('2026-12-21'), '2026-12-21');
    eq(U.fmtDate('2026-12-16'), 'mer 16 dic');
    eq(U.blockMinutes({ start: '16:15', end: '19:45' }), 210);
    eq(U.blockMinutes({ start: null, end: null, durationMin: null }), 0);
  });

  // ------------------------------------------------------------------ piano
  test('Piano: congelato (sola lettura)', () => {
    ok(Object.isFrozen(P) && Object.isFrozen(P.days) && Object.isFrozen(P.days[0].blocks[0]), 'il piano deve essere congelato');
    try { P.days[0].title = 'x'; } catch (e) { /* strict mode */ }
    ok(P.days[0].title !== 'x');
  });
  test('Piano: giorni della settimana coerenti con il PDF', () => {
    for (const d of P.days) eq(U.DOW_SHORT[U.dow(d.date)], d.dow, d.date);
  });
  test('Piano: giorni unici, ordinati e continui dal 16/12 al 24/02', () => {
    const dates = P.days.map((d) => d.date);
    eq(dates, U.rangeDays('2026-12-16', '2027-02-24'));
  });
  test('Piano: date degli esami', () => {
    const d = Object.fromEntries(P.exams.map((e) => [e.id, e.date]));
    eq(d['MR-S'], '2027-01-08'); eq(d['MR-O'], '2027-01-19'); eq(d['TD-O'], '2027-01-13');
    eq(d['DIS-S'], '2027-01-27'); eq(d['DIS-O'], '2027-02-24'); eq(d['MR-S-B'], '2027-02-05'); eq(d['MR-O-B'], '2027-02-12');
    eq(P.exams.find((e) => e.id === 'TD-O').certainty, 'incerta');
  });
  test('Piano: orari validi e nessuna sovrapposizione nello stesso giorno', () => {
    for (const d of P.days) {
      const timed = d.blocks.filter((b) => b.start && b.end).map((b) => [U.timeToMin(b.start), U.timeToMin(b.end), b.title]).sort((a, b) => a[0] - b[0]);
      timed.forEach((t) => ok(t[1] > t[0], d.date + ' orario invertito: ' + t[2]));
      for (let i = 1; i < timed.length; i++) ok(timed[i][0] >= timed[i - 1][1], d.date + ' sovrapposizione: ' + timed[i - 1][2] + ' / ' + timed[i][2]);
    }
  });
  test('Piano: ID attività unici e riferimenti validi', () => {
    const ids = new Set();
    for (const a of E.ORIGINAL) {
      ok(!ids.has(a.id), 'ID doppio ' + a.id); ids.add(a.id);
      a.topics.forEach((t) => ok(E.topicsById[t], 'argomento inesistente ' + t + ' in ' + a.id));
      a.drawings.forEach((t) => ok(P.drawings.some((d) => d.id === t), 'tavola inesistente ' + t));
      ok(P.kinds[a.kind], 'tipo inesistente ' + a.kind);
      ok(['MR', 'TD', 'DIS'].includes(a.subject));
    }
  });
  test('Piano: giorni senza studio (25–26/12, 1–2/01, 8/01, 19/01, 27/01, 28–29/01, 24/02)', () => {
    for (const d of ['2026-12-25', '2026-12-26', '2027-01-01', '2027-01-02', '2027-01-08', '2027-01-19', '2027-01-27', '2027-01-28', '2027-01-29', '2027-02-24']) {
      eq(E.dayByDate[d].blocks.length, 0, d);
    }
  });
  test('Piano: Termodinamica solo dal 21/12 al 12/01 (con il 7/01 facoltativo)', () => {
    const td = E.ORIGINAL.filter((a) => a.subject === 'TD');
    ok(td.every((a) => a.date >= '2026-12-21' && a.date <= '2027-01-12'));
    for (const d of ['2026-12-25', '2026-12-26', '2027-01-01', '2027-01-02', '2027-01-08']) ok(!td.some((a) => a.date === d), 'TD il ' + d);
    ok(td.find((a) => a.date === '2027-01-07').optional, 'il 7 gennaio è facoltativo');
  });
  test('Piano: prima passata di Termodinamica nei giorni indicati', () => {
    const first = {};
    E.ORIGINAL.filter((a) => a.subject === 'TD' && a.kind === 'teoria').forEach((a) => a.topics.forEach((t) => { if (!first[t]) first[t] = a.date; }));
    eq(first, { 'TD-T1': '2026-12-21', 'TD-T2': '2026-12-21', 'TD-T3': '2026-12-22', 'TD-T4': '2026-12-23', 'TD-T5': '2026-12-24', 'TD-T6': '2026-12-24',
      'TD-T7': '2026-12-27', 'TD-T8': '2026-12-29', 'TD-T9': '2027-01-03', 'TD-T10': '2027-01-04', 'TD-T11': '2027-01-05' });
  });
  test('Piano: Disegno parte il 9/01, niente Disegno 10–13/01 e 19/01', () => {
    const dis = E.ORIGINAL.filter((a) => a.subject === 'DIS');
    eq(dis.map((a) => a.date).sort()[0], '2027-01-09');
    for (const d of ['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13', '2027-01-19']) ok(!dis.some((a) => a.date === d), 'Disegno il ' + d);
  });
  test('Piano: tavole AutoCAD e su carta nei giorni previsti', () => {
    for (let n = 1; n <= 8; n++) {
      const paper = E.ORIGINAL.filter((a) => a.kind === 'tavola-carta' && a.drawings.includes('T' + n));
      eq(paper.length, 1, 'T' + n + ' su carta');
      eq(paper[0].date, P.drawings[n - 1].paperDue, 'T' + n + ' data carta');
      const cadLast = E.ORIGINAL.filter((a) => a.kind === 'tavola' && a.drawings.includes('T' + n) && a.date < '2027-01-25').map((a) => a.date).sort().pop();
      ok(cadLast <= P.drawings[n - 1].cadDue, 'T' + n + ' AutoCAD oltre la scadenza: ' + cadLast);
    }
  });
  test('Piano: lezioni del quiz nelle date della tabella', () => {
    for (const t of P.topics.filter((x) => x.quizDate)) {
      ok(E.ORIGINAL.some((a) => a.kind === 'quiz' && a.date === t.quizDate && a.topics.includes(t.id)), t.id + ' non è il ' + t.quizDate);
    }
    eq(P.topics.filter((x) => x.group === 'Lezioni del quiz').length, 14);
  });
  test('Piano: 25 prove dal 2024 (22 complete a tempo + 3 divise)', () => {
    const recent = E.TRACES.filter((t) => t.id >= '2024');
    eq(recent.length, 25, 'tracce dal 2024');
    eq(recent.filter((t) => t.id < '2025').length, 9, '2024');
    eq(recent.filter((t) => t.id >= '2025' && t.id < '2026').length, 9, '2025');
    eq(recent.filter((t) => t.id >= '2026').length, 7, '2026');
    const full = recent.filter((t) => t.uses.some((u) => u.part === 'completa'));
    const split = recent.filter((t) => t.uses.some((u) => u.part === 'Es.1') && t.uses.some((u) => u.part === 'Es.2'));
    eq(full.length, 22, 'complete');
    eq(split.map((t) => t.id), ['2025-09-08', '2025-12-01', '2026-06-18'], 'divise');
    full.forEach((t) => eq(t.uses.filter((u) => u.part === 'completa').length, 1, 'una sola simulazione per ' + t.id));
  });
  test('Piano: ore per fase rispetto a quelle dichiarate', () => {
    // Le ore dichiarate nel PDF sono "lorde" (es. 9–13 e 14–19 = 9 h, pause di 15 minuti comprese),
    // quelle calcolate sono la somma netta dei blocchi: P1 ha 10 pause da 15' + la correzione del 24 senza fine.
    // P4 e P6 contengono giorni senza orario nel piano (contano 0 h): lì il confronto è solo informativo.
    const tol = { P1: 4.5, P2: 1, P3: 1, TD: 1.5, DA: 1, P5: 2 };
    const errors = [];
    for (const p of P.phases) {
      const h = E.phaseMinutes(p, E.ORIGINAL) / 60;
      notes.push(p.id + ' ' + p.name + ': dichiarate ~' + p.declaredHours + ' h, calcolate ' + h.toFixed(2) + ' h');
      if (tol[p.id] != null && Math.abs(h - p.declaredHours) > tol[p.id]) errors.push(p.id + ': ' + h.toFixed(2) + ' h contro ~' + p.declaredHours);
    }
    ok(!errors.length, errors.join('; '));
    const before = E.ORIGINAL.filter((a) => a.subject === 'MR' && a.date < '2027-01-08');
    const h = U.sum(before, U.blockMinutes) / 60;
    notes.push('Meccanica prima dello scritto: ' + h.toFixed(2) + ' h (piano: ~130)');
    ok(Math.abs(h - 130) <= 4.5, 'totale prima dello scritto ' + h); // stesse pause lorde/nette della fase 1
  });

  // ------------------------------------------------------------------ archivio
  test('Archivio: primo avvio senza dati dimostrativi, con le richieste del 14/12, 16/12 e 17/12', () => {
    const st = newStore(); st.load();
    eq(Object.keys(st.state.logs).length, 0);
    eq(st.state.reviews.length, 0);
    eq(st.state.modifications.slice(0, 6).map((m) => m.id), ['mod-setup-2026-12-26', 'mod-setup-2027-01-02', 'mod-setup-2026-12-16-es1', 'mod-setup-2026-12-16-sim', 'mod-setup-2026-12-17-es1', 'mod-setup-2026-12-17-sim']);
    eq(st.state.modifications.length, 25, 'con le 19 modifiche del 17/12 alle tracce di Meccanica');
    eq(E.effective(st.state).orphans.length, 0, 'tutte le modifiche trovano la loro attività');
  });
  test('Piano modificato: 16/12, Es.1 del 07/01/2019 e del 05/09/2019 sostituiti (originale intatto)', () => {
    const id = '2026-12-16_1115_MR_esercizi';
    const st = newStore(); st.load();
    const a = E.effective(st.state).byId[id];
    ok(a, 'attività degli esercizi del 16/12 trovata');
    eq(a.traces.map((t) => t.id + ' ' + t.part), ['2022-07-06 Es.1', '2020-10-15 Es.1', '2019-11-27 Es.1', '2022-11-25 Es.1']);
    eq(a.detail, 'Es.1 di 06/07/2022, 15/10/2020, 27/11/2019, 25/11/2022.');
    eq(E.originalById[id].traces.map((t) => t.id), ['2019-01-07', '2019-09-05', '2019-11-27', '2022-11-25'], 'il piano originale non cambia');
    // Catalogo delle tracce in Materie: segue il piano effettivo
    const tr = Object.fromEntries(E.tracesOf(st.state).map((t) => [t.id, t]));
    ok(tr['2020-10-15'] && tr['2020-10-15'].uses.some((u) => u.activityId === id), '15/10/2020 compare con l’uso del 16/12');
    ok(tr['2022-07-06'].uses.some((u) => u.activityId === id && u.part === 'Es.1'), '06/07/2022: aggiunto l’Es.1 del 16/12');
    ok(!tr['2019-09-05'].uses.some((u) => u.activityId === id), '05/09/2019 non più usato il 16/12');
    // Chi ha già dati salvati (prima della richiesta) riceve la modifica una volta sola
    const ad = SOS.storeFactory.memoryAdapter();
    const old = SOS.storeFactory.createStore(ad); old.load();
    old.update((s) => { s.modifications = s.modifications.filter((m) => m.id !== 'mod-setup-2026-12-16-es1'); }, null);
    const again = SOS.storeFactory.createStore(ad); again.load();
    eq(again.state.modifications.filter((m) => m.id === 'mod-setup-2026-12-16-es1').length, 1, 'aggiunta ai dati esistenti');
    // Se la disattivi, resta disattivata
    E.setReverted(again, 'mod-setup-2026-12-16-es1', true);
    const third = SOS.storeFactory.createStore(ad); third.load();
    const m = third.state.modifications.filter((x) => x.id === 'mod-setup-2026-12-16-es1');
    eq(m.length, 1); ok(m[0].revertedAt, 'resta disattivata');
    E._resetCache();
    eq(E.effective(third.state).byId[id].traces[0].id, '2019-01-07', 'disattivata: torna il piano originale');
  });
  test('Piano modificato: 16/12, simulazione diagnostica del 03/11/2021 al posto del 10/01/2024 (già svolta)', () => {
    const id = '2026-12-16_1400_MR_simulazione';
    const st = newStore(); st.load();
    const a = E.effective(st.state).byId[id];
    eq([a.date, a.start, a.end, a.kind], ['2026-12-16', '14:00', '16:45', 'simulazione'], 'stesso giorno e stesso orario');
    eq(a.title, 'Simulazione diagnostica completa del 03/11/2021');
    eq(a.traces, [{ id: '2021-11-03', part: 'completa' }]);
    eq(E.originalById[id].traces[0].id, '2024-01-10', 'il piano originale non cambia');
    const tr = Object.fromEntries(E.tracesOf(st.state).map((t) => [t.id, t]));
    ok(tr['2021-11-03'].uses.some((u) => u.activityId === id), '03/11/2021 in programma il 16/12');
    ok(tr['2024-01-10'] && tr['2024-01-10'].removed && !tr['2024-01-10'].uses.length, '10/01/2024 resta in elenco, non più in programma');
  });
  test('Piano modificato: 17/12, tolto l’Es.1 del 02/12/2020 e simulazione dell’08/04/2024 al posto dell’11/07/2024', () => {
    const st = newStore(); st.load();
    const eff = E.effective(st.state);
    const es = eff.byId['2026-12-17_1115_MR_esercizi'];
    eq(es.traces.map((t) => t.id + ' ' + t.part), ['2020-01-10 Es.1', '2025-09-08 Es.1', '2026-06-18 Es.1']);
    ok(!es.detail.includes('02/12/2020'), 'descrizione senza 02/12/2020');
    // Poi (richiesta del 17/12 sera) la simulazione non svolta passa a venerdì 18 con il 16/02/2023
    const sim = eff.byId['2026-12-17_1400_MR_simulazione'];
    eq([sim.date, sim.start, sim.end, sim.kind, sim.originalDate], ['2026-12-18', '17:30', '20:00', 'simulazione', '2026-12-17']);
    eq(sim.traces, [{ id: '2023-02-16', part: 'completa' }]);
    eq(E.originalById['2026-12-17_1400_MR_simulazione'].traces[0].id, '2024-07-11', 'il piano originale non cambia');
    const tr = Object.fromEntries(E.tracesOf(st.state).map((t) => [t.id, t]));
    ok(tr['2020-12-02'] && tr['2020-12-02'].removed, '02/12/2020 resta in elenco, non più in programma');
  });
  test('Registro tracce svolte: elenco del 17/12, regola “mai una traccia già fatta”, nuovo piano di Meccanica', () => {
    const st = newStore(); st.load();
    const C = SOS.claude;
    const TL = SOS.tracelog;
    const reg = TL.registry(st.state);
    eq([reg['2024-04-08'].es1.status, reg['2024-04-08'].es2.status, reg['2022-07-06'].es1.status, reg['2025-07-14'].es1.status], ['svolto', 'svolto', 'iniziato', 'da_confermare']);
    eq([reg['2023-06-27'].es1.status, reg['2023-06-27'].es2], ['svolto', null], 'solo Es.1');
    eq(Object.keys(st.state.doneTraces).length, 32);
    // Nessuna attività di Meccanica dal 18/12 in poi assegna un esercizio già nel registro
    const eff = E.effective(st.state);
    const bad = eff.list.filter((a) => a.subject === 'MR' && a.date >= '2026-12-18').filter((a) => TL.conflicts(st.state, a).length);
    eq(bad.map((a) => a.id), []);
    // Venerdì 18: teoria, cinque Es.1 e due simulazioni da 2h30, senza sovrapposizioni
    const fri = eff.byDate['2026-12-18'];
    eq(fri.map((a) => (a.start || '') + '-' + (a.end || '') + ' ' + a.kind), ['09:00-11:00 teoria', '11:15-13:30 esercizi', '14:30-17:00 simulazione', '17:30-20:00 simulazione', '21:00-22:00 correzione', '22:00-22:30 ripasso']);
    eq(fri[1].traces.map((t) => t.id), ['2020-09-09', '2021-12-06', '2019-02-04', '2025-12-01', '2023-07-17']);
    // Simulazioni composte
    eq(eff.byId['2026-12-22_1615_MR_simulazione'].traces, [{ id: '2023-11-09', part: 'Es.1' }, { id: '2026-09-02', part: 'Es.2' }]);
    eq(eff.byId['2026-12-23_1615_MR_simulazione'].traces, [{ id: '2023-04-19', part: 'Es.1' }, { id: '2023-06-27', part: 'Es.2' }]);
    eq(eff.byId['2027-01-06_1615_MR_simulazione'].traces, [{ id: '2021-03-16', part: 'Es.1' }, { id: '2026-10-09', part: 'Es.2' }]);
    eq(eff.byId['2026-12-29_0900_MR_simulazione'].traces, [{ id: '2023-01-19', part: 'completa' }]);
    // Invariate
    eq(eff.byId['2026-12-19_1400_MR_simulazione'].traces[0].id, '2024-09-09');
    eq(eff.byId['2026-12-24_0900_MR_simulazione'].traces[0].id, '2024-10-28');
    // Regola 4: un'attività completata entra nel registro da sola; una parziale come "iniziato"
    st.update((s) => { s.logs['2026-12-22_1615_MR_simulazione'] = { status: 'done', completedOn: '2026-12-22', createdAt: U.nowISO(), updatedAt: U.nowISO() }; }, null);
    st.update((s) => { s.logs['2026-12-19_1115_MR_esercizi'] = { status: 'done', completedOn: '2026-12-19', createdAt: U.nowISO(), updatedAt: U.nowISO() }; }, null);
    const r2 = TL.registry(st.state);
    eq([r2['2023-11-09'].es1.status, r2['2026-09-02'].es2.status], ['svolto', 'svolto']);
    eq(r2['2021-04-20'].es2.status, 'iniziato', 'solo cinematica: non basta a dirlo svolto');
    // Fuori piano, dalla risposta di Claude
    C.apply(st, { app: 'STUDY OS', kind: 'studyos-giornata', date: '2026-12-18', tracce_svolte: [{ traccia: '23/07/2020', esercizio: 'Es.1', esito: '12/15' }] });
    eq([TL.registry(st.state)['2020-07-23'].es1.status, st.state.doneTraces['2020-07-23'].note], ['svolto', 'Es.1 12/15 il ven 18 dic.']);
    ok(C.prompt(st.state, '2026-12-19').includes('Registro tracce svolte di Meccanica') && C.prompt(st.state, '2026-12-19').includes('23/07/2020 Es.1'), 'il prompt elenca il registro');
  });
  test('Registro tracce svolte: chi ha già dati lo riceve una volta, senza perdere le voci sue', () => {
    const ad = SOS.storeFactory.memoryAdapter();
    const old = SOS.storeFactory.createStore(ad); old.load();
    // Simula dati salvati prima dell'aggiornamento: niente registro e niente modifiche del 17/12 sera
    old.update((s) => {
      delete s.doneTraces; delete s.meta.tracelogSeed;
      s.modifications = s.modifications.slice(0, 6);
    }, null);
    const st = SOS.storeFactory.createStore(ad); st.load();
    eq(Object.keys(st.state.doneTraces).length, 32);
    eq(st.state.modifications.length, 25);
    E._resetCache();
    eq(E.effective(st.state).byId['2026-12-17_1400_MR_simulazione'].traces[0].id, '2023-02-16', 'si applica dopo la modifica del 17/12 mattina');
    // Una voce cambiata dall'utente resta com'è alle riaperture
    st.update((s) => { s.doneTraces['2025-07-14'].es1 = 'svolto'; s.doneTraces['2025-07-14'].updatedAt = U.nowISO(); }, null);
    const again = SOS.storeFactory.createStore(ad); again.load();
    eq(again.state.doneTraces['2025-07-14'].es1, 'svolto');
  });
  test('Archivio: i dati sopravvivono alla "chiusura" (ricarica dallo stesso supporto)', () => {
    const ad = SOS.storeFactory.memoryAdapter();
    const a = SOS.storeFactory.createStore(ad); a.load();
    a.update((s) => { s.logs.x = { status: 'done', minutes: 30, updatedAt: U.nowISO() }; }, 'test');
    const b = SOS.storeFactory.createStore(ad); b.load();
    eq(b.state.logs.x.minutes, 30);
    eq(b.deviceId, a.deviceId);
  });
  test('Archivio: dati illeggibili non vengono sovrascritti', () => {
    const ad = SOS.storeFactory.memoryAdapter();
    ad.setItem(SOS.storeFactory.KEY, '{rotto');
    const st = SOS.storeFactory.createStore(ad); st.load();
    ok(st.lastError, 'errore segnalato');
    ok(ad.keys().some((k) => k.startsWith(SOS.storeFactory.SNAP_PREFIX + 'corrotto-')), 'copia del dato corrotto conservata');
    eq(ad.getItem(SOS.storeFactory.KEY), '{rotto', 'il dato originale resta finché non si salva');
  });
  test('Archivio: istantanea giornaliera, una al giorno', () => {
    const ad = SOS.storeFactory.memoryAdapter();
    const st = SOS.storeFactory.createStore(ad); st.load();
    st.update((s) => { s.meta.lastSnapshotDay = '2000-01-01'; }, null);
    st.update((s) => { s.logs.a = { status: 'done', updatedAt: U.nowISO() }; }, null);
    st.update((s) => { s.logs.b = { status: 'done', updatedAt: U.nowISO() }; }, null);
    eq(ad.keys().filter((k) => k.startsWith(SOS.storeFactory.SNAP_PREFIX + 'auto-')).length, 1);
  });
  test('Archivio: backup esportato, controllato e ripristinato', () => {
    const a = newStore(); a.load();
    a.update((s) => { s.logs.k = { status: 'partial', minutes: 45, updatedAt: U.nowISO() }; }, null);
    const bk = JSON.parse(JSON.stringify(a.exportBackup()));
    ok(a.inspectBackup(bk).ok);
    eq(a.inspectBackup({ app: 'altro' }).ok, false);
    eq(a.inspectBackup({ app: 'STUDY OS', kind: 'backup', state: { schema: 99 } }).ok, false, 'schema futuro rifiutato');
    const b = newStore(); b.load();
    b.importReplace(bk);
    eq(b.state.logs.k.minutes, 45);
  });
  test('Archivio: unione dei backup (vince il più recente, le eliminazioni restano)', () => {
    const a = newStore(); a.load();
    const b = newStore(); b.load();
    a.update((s) => { s.logs.p = { status: 'done', minutes: 10, updatedAt: '2026-12-16T10:00:00.000Z' }; s.logs.q = { status: 'done', updatedAt: '2026-12-16T10:00:00.000Z' }; }, null);
    b.update((s) => { s.logs.p = { status: 'done', minutes: 99, updatedAt: '2026-12-17T10:00:00.000Z' }; s.logs.q = { deleted: true, updatedAt: '2026-12-17T11:00:00.000Z' }; s.logs.r = { status: 'not_done', updatedAt: '2026-12-17T10:00:00.000Z' }; }, null);
    a.importMerge(JSON.parse(JSON.stringify(b.exportBackup())));
    eq(a.state.logs.p.minutes, 99);
    eq(a.state.logs.q.deleted, true);
    eq(a.state.logs.r.status, 'not_done');
    eq(a.state.modifications.length, 25, 'modifiche iniziali non duplicate');
  });

  // ------------------------------------------------------------------ piano modificato
  test('Piano modificato: le 2 attività aggiunte compaiono, l’originale resta intatto', () => {
    const st = newStore(); st.load();
    const eff = E.effective(st.state);
    eq((eff.byDate['2026-12-26'] || []).length, 1);
    eq((eff.byDate['2027-01-02'] || []).length, 1);
    eq(E.dayByDate['2026-12-26'].blocks.length, 0);
  });
  test('Piano modificato: spostare, annullare, riapplicare, rifiutare i doppioni', () => {
    const st = newStore(); st.load();
    const id = E.ORIGINAL.find((a) => a.date === '2026-12-21' && a.subject === 'TD').id;
    const r = E.addModification(st, { type: 'move', activityId: id, toDate: '2026-12-26', start: '15:00', end: '17:00' }, 'test');
    ok(r.ok);
    let eff = E.effective(st.state);
    eq(eff.byId[id].date, '2026-12-26'); eq(eff.byId[id].originalDate, '2026-12-21'); eq(eff.byId[id].start, '15:00');
    eq(E.addModification(st, { type: 'move', activityId: id, toDate: '2026-12-26', start: '15:00', end: '17:00' }).ok, false, 'doppione rifiutato');
    E.setReverted(st, r.mod.id, true);
    eff = E.effective(st.state);
    eq(eff.byId[id].date, '2026-12-21');
    E.setReverted(st, r.mod.id, false);
    eq(E.effective(st.state).byId[id].date, '2026-12-26');
    const cmp = E.compare(st.state, '2026-12-21', '2026-12-26');
    ok(cmp.rows.some((x) => x.date === '2026-12-21' && x.removed.length === 1), 'confronto: tolta dal 21');
    ok(cmp.rows.some((x) => x.date === '2026-12-26' && x.added.some((a) => a.id === id)), 'confronto: aggiunta il 26');
  });
  test('Piano modificato: togliere un’attività e cambiare la data di un esame', () => {
    const st = newStore(); st.load();
    const id = E.ORIGINAL.find((a) => a.date === '2026-12-16' && a.kind === 'ripasso').id;
    E.addModification(st, { type: 'cancel', activityId: id });
    const eff = E.effective(st.state);
    ok(!eff.byId[id] || eff.byId[id].cancelled);
    ok(!eff.list.some((a) => a.id === id));
    E.addModification(st, { type: 'exam-date', examId: 'TD-O', date: '2027-01-14' });
    const td = E.effective(st.state).exams.find((e) => e.id === 'TD-O');
    eq(td.date, '2027-01-14'); eq(td.originalDate, '2027-01-13');
  });

  // ------------------------------------------------------------------ ripasso
  test('Ripasso: intervalli 1-3-7 e livelli in base alla comprensione', () => {
    const st = newStore(); st.load();
    const a16 = E.ORIGINAL.find((a) => a.date === '2026-12-16' && a.kind === 'teoria');
    st.update((s) => { s.logs[a16.id] = { status: 'done', minutes: 120, understanding: 2, completedOn: '2026-12-16', updatedAt: U.nowISO() }; }, null);
    let q = SOS.review.queue(st.state, '2026-12-17').find((x) => x.topic.id === 'MR-M6');
    eq(q.level, 0); eq(q.due, '2026-12-17');
    ok(q.reasons.some((r) => r.includes('comprensione')));
    SOS.review.recordReview(st, 'MR-M6', 5, 20, '', '2026-12-17');
    q = SOS.review.queue(st.state, '2026-12-18').find((x) => x.topic.id === 'MR-M6');
    eq(q.level, 1); eq(q.due, '2026-12-20');
    SOS.review.recordReview(st, 'MR-M6', 4, 20, '', '2026-12-20');
    q = SOS.review.queue(st.state, '2026-12-20').find((x) => x.topic.id === 'MR-M6');
    eq(q.level, 2); eq(q.due, '2026-12-27');
    SOS.review.recordReview(st, 'MR-M6', 1, 20, '', '2026-12-21');
    q = SOS.review.queue(st.state, '2026-12-21').find((x) => x.topic.id === 'MR-M6');
    eq(q.level, 0); eq(q.due, '2026-12-22');
  });
  test('Ripasso: argomenti segnalati, esercizi falliti e attività non completate', () => {
    const st = newStore(); st.load();
    const a22 = E.ORIGINAL.find((a) => a.date === '2026-12-22' && a.kind === 'esercizi');
    st.update((s) => { s.logs[a22.id] = { status: 'not_done', minutes: 0, toReview: ['MR-E2-CAR'], failedExercises: 'Es.2 05/09/2023\nEs.2 17/10/2023', updatedAt: U.nowISO() }; }, null);
    const q = SOS.review.queue(st.state, '2026-12-23').find((x) => x.topic.id === 'MR-E2-CAR');
    ok(q, 'in coda'); eq(q.bucket, 'da recuperare');
    ok(q.flags >= 1 && q.failed >= 2 && q.incomplete >= 1, JSON.stringify([q.flags, q.failed, q.incomplete]));
    // importanza 4 → 15, segnalazioni + esercizi falliti (3) → 20, 1 attività non completata → 5
    eq(q.score, 40, 'priorità');
  });
  test('Ripasso: intervalli modificabili', () => {
    const st = newStore(); st.load();
    st.update((s) => { s.settings.srIntervals = [2, 5]; }, null);
    const a = E.ORIGINAL.find((x) => x.date === '2026-12-17' && x.kind === 'teoria');
    st.update((s) => { s.logs[a.id] = { status: 'done', understanding: 5, completedOn: '2026-12-17', updatedAt: U.nowISO() }; }, null);
    eq(SOS.review.queue(st.state, '2026-12-18').find((x) => x.topic.id === 'MR-M6').due, '2026-12-22');
  });

  // ------------------------------------------------------------------ statistiche e report
  test('Statistiche: ore, completamento, recuperi', () => {
    const st = newStore(); st.load();
    const d16 = E.ORIGINAL.filter((a) => a.date === '2026-12-16');
    st.update((s) => {
      s.logs[d16[0].id] = { status: 'done', minutes: 120, understanding: 4, completedOn: '2026-12-16', updatedAt: U.nowISO() };
      s.logs[d16[1].id] = { status: 'partial', minutes: 60, completedOn: '2026-12-16', updatedAt: U.nowISO() };
      s.logs[d16[2].id] = { status: 'done', minutes: 165, completedOn: '2026-12-18', updatedAt: U.nowISO() };
      s.logs[d16[3].id] = { status: 'not_done', minutes: 0, updatedAt: U.nowISO() };
    }, null);
    const sum = SOS.stats.summarize(st.state, E.effective(st.state).byDate['2026-12-16'], '2026-12-16');
    // 16 dicembre: 120 + 105 + 165 + 60 + 60 = 510 minuti
    eq(sum.plannedMin, 510); eq(sum.actualMin, 345);
    eq(sum.done, 2); eq(sum.partial, 1); eq(sum.not_done, 1);
    eq(Math.round(sum.completion * 1000), Math.round(((120 + 105 / 2 + 165) / 510) * 1000));
    const daily = SOS.stats.daily(st.state, '2026-12-16', '2026-12-18', '2026-12-18');
    eq(daily[0].actualMin, 180, 'ore del 16'); eq(daily[2].actualMin, 165, 'ore del 18 (recupero)');
    const rec = SOS.stats.recovery(st.state, '2026-12-19');
    eq(rec.recovered, 1); eq(rec.skipped, 1);
  });
  test('Report: JSON completo, testo leggibile, importazione', () => {
    const st = newStore(); st.load();
    const a = E.ORIGINAL.find((x) => x.date === '2026-12-16' && x.kind === 'teoria');
    st.update((s) => { s.logs[a.id] = { status: 'done', minutes: 100, understanding: 3, difficulties: 'Huygens tra assi non baricentrici', completedOn: '2026-12-16', updatedAt: U.nowISO(), toReview: ['MR-M6'] }; }, null);
    const r = SOS.report.build(st.state, { from: '2026-12-16', to: '2026-12-16', today: '2026-12-17' });
    eq(r.activities.done.length, 1); eq(r.totals.actualHours, 1.7);
    eq(r.difficulties[0].text, 'Huygens tra assi non baricentrici');
    ok(r.activities.unlogged.length === 4, 'attività da registrare: ' + r.activities.unlogged.length);
    const md = SOS.report.toMarkdown(r);
    ['## Totali', '## Materie', '## Attività completate', '## Attività non completate', '## Difficoltà riscontrate', '## Argomenti da recuperare'].forEach((s) => ok(md.includes(s), 'manca ' + s));
    const back = JSON.parse(JSON.stringify(r));
    ok(SOS.report.inspect(back).ok);
    eq(SOS.report.inspect({ kind: 'x' }).ok, false);
    eq(SOS.report.digest(back).id, r.id);
  });

  // ------------------------------------------------------------------ simulazioni d'esame
  // Orologio simulato: il tempo avanza solo quando lo spostiamo noi.
  const SIM = SOS.sim;
  const MIN = 60000;
  let T = 0;
  const T0 = new Date(2026, 11, 16, 14, 0, 0).getTime(); // 16 dicembre, 14:00 ora locale
  const at = (minutes) => { T = T0 + minutes * MIN; };
  const simAct = () => E.ORIGINAL.find((a) => a.date === '2026-12-16' && a.kind === 'simulazione');
  function withClock(fn) { SIM.setClock(() => T); try { fn(); } finally { SIM.setClock(null); } }

  test('Simulazione: durata predefinita 2 ore, una sola prova alla volta', () => withClock(() => {
    const st = newStore(); st.load();
    at(0);
    const r = SIM.start(st, { activityId: simAct().id, title: 'Prova' });
    ok(r.ok); eq(r.sim.durationMin, 120); eq(r.sim.date, '2026-12-16');
    eq(SIM.start(st, { title: 'Altra' }).ok, false, 'seconda prova rifiutata');
    at(30); eq(Math.round(SIM.remainingMs(SIM.active(st.state)) / MIN), 90);
  }));

  test('Simulazione consegnata in anticipo: tempo effettivo reale e tempi per esercizio', () => withClock(() => {
    const st = newStore(); st.load();
    const a = simAct();
    at(0); const id = SIM.start(st, { activityId: a.id, durationMin: 120 }).sim.id;
    at(20); SIM.lap(st, id);
    at(47 + 20 / 60);
    const s = SIM.finish(st, id, 'consegna');
    eq(s.status, 'to_grade'); eq(s.endReason, 'consegna'); eq(s.actualMin, 47);
    eq(SIM.exerciseTimes(s), [20, 27]);
    eq(SIM.active(st.state), null);
    // collegamento al registro: attività completata con il tempo effettivo
    const l = st.state.logs[a.id];
    eq(l.status, 'done'); eq(l.minutes, 47); eq(l.completedOn, '2026-12-16'); eq(l.simulationId, id);
    // il tempo non cambia più dopo la consegna
    at(500); eq(Math.round(SIM.elapsedMs(SIM.byId(st.state, id)) / 1000), 47 * 60 + 20);
  }));

  test('Simulazione a scadenza: avvisi a 30 e 10 minuti, chiusa a 120 minuti', () => withClock(() => {
    const st = newStore(); st.load();
    at(0); const id = SIM.start(st, { durationMin: 120 }).sim.id;
    at(89); eq(SIM.check(st).alert, undefined, 'nessun avviso prima');
    at(90); eq(SIM.check(st).alert, 30, 'avviso a 30 minuti');
    at(91); eq(SIM.check(st).alert, undefined, 'l’avviso non si ripete');
    at(110); eq(SIM.check(st).alert, 10, 'avviso a 10 minuti');
    at(120 + 5 / 60);
    const r = SIM.check(st);
    eq(r.alert, 'end'); ok(r.expired, 'chiusa');
    const s = SIM.byId(st.state, id);
    eq(s.status, 'to_grade'); eq(s.endReason, 'scadenza'); eq(s.actualMin, 120);
    eq(Date.parse(s.endedAt), T0 + 120 * MIN, 'ora di fine = scadenza esatta');
  }));

  test('Simulazione con la pagina ricaricata a metà: riprende dal tempo giusto', () => withClock(() => {
    const ad = SOS.storeFactory.memoryAdapter();
    const a = SOS.storeFactory.createStore(ad); a.load();
    at(0); const id = SIM.start(a, { durationMin: 120 }).sim.id;
    at(50); SIM.lap(a, id);
    // "ricarica": nuovo store sullo stesso archivio, nessun dato in memoria
    at(73);
    const b = SOS.storeFactory.createStore(ad); b.load();
    const s = SIM.active(b.state);
    eq(s.id, id); eq(Math.round(SIM.remainingMs(s) / MIN), 47, 'rimangono 47 minuti');
    eq(SIM.check(b).alert, undefined);
    // la pagina resta chiusa oltre la scadenza: alla riapertura la prova è chiusa con il tempo pieno
    at(200);
    const c = SOS.storeFactory.createStore(ad); c.load();
    const r = SIM.check(c);
    ok(r.expired); eq(r.alert, 'end', 'si mostra solo l’avviso di fine');
    const done = SIM.byId(c.state, id);
    eq(done.actualMin, 120); eq(Date.parse(done.endedAt), T0 + 120 * MIN); eq(SIM.exerciseTimes(done), [50, 70]);
  }));

  test('Simulazione al ritorno con 5 minuti rimasti: un solo avviso (10 minuti)', () => withClock(() => {
    const st = newStore(); st.load();
    at(0); SIM.start(st, { durationMin: 120 });
    at(115);
    eq(SIM.check(st).alert, 10);
    eq(SIM.check(st).alert, undefined);
  }));

  test('Simulazione con interruzione: tempo fermo, segnata "con interruzioni"', () => withClock(() => {
    const st = newStore(); st.load();
    at(0); const id = SIM.start(st, { durationMin: 120 }).sim.id;
    at(30); ok(SIM.pause(st, id));
    at(45); eq(Math.round(SIM.remainingMs(SIM.byId(st.state, id)) / MIN), 90, 'fermo durante l’interruzione');
    eq(SIM.check(st).alert, undefined);
    ok(SIM.resume(st, id));
    at(55);
    const s = SIM.finish(st, id, 'consegna');
    eq(s.actualMin, 40); ok(s.interrupted); eq(SIM.pausesMin(s), 15);
    // scadenza spostata dall'interruzione
    at(0); const id2 = SIM.start(st, { durationMin: 60 }).sim.id;
    at(10); SIM.pause(st, id2); at(30); SIM.resume(st, id2);
    at(79); eq(SIM.check(st).expired, undefined, 'non ancora scaduta');
    at(81); const r = SIM.check(st);
    ok(r.expired); eq(Date.parse(r.expired.endedAt), T0 + 80 * MIN); eq(r.expired.actualMin, 60);
  }));

  test('Simulazione: voto, lode, stato "Corretta" e riepilogo', () => withClock(() => {
    const st = newStore(); st.load();
    const mk = (startMin, workMin) => { at(startMin); const id = SIM.start(st, { durationMin: 120 }).sim.id; at(startMin + workMin); SIM.finish(st, id, 'consegna'); return id; };
    const a = mk(0, 100), b = mk(1440, 120), c = mk(2880, 90);
    eq(SIM.grade(st, a, { score: 31 }).ok, false, 'oltre 30 rifiutato');
    eq(SIM.grade(st, a, { score: '' }).ok, false, 'voto obbligatorio');
    ok(SIM.grade(st, a, { score: 16, errorType: 'impostazione', trace: '10/01/2024', perExercise: [{ label: 'Es.1', score: '10' }, { label: 'Es.2', score: '' }] }).ok);
    ok(SIM.grade(st, b, { score: 30, lode: true, errorType: 'calcolo' }).ok);
    const sa = SIM.byId(st.state, a), sb = SIM.byId(st.state, b);
    eq(sa.status, 'graded'); eq(sa.trace, '10/01/2024'); eq(sa.grade.perExercise, [{ label: 'Es.1', score: '10' }]);
    eq(sb.grade.lode, true); eq(SIM.scoreLabel(sb), '30 e lode');
    eq(SIM.byId(st.state, c).status, 'to_grade');
    const z = SIM.summary(st.state);
    eq(z.count, 3); eq(z.toGrade, 1); eq(Math.round(z.avgMin), Math.round((100 + 120 + 90) / 3));
    eq(z.avgScore, 23); eq(z.last.id, b); eq(z.best.id, b);
  }));

  test('Simulazioni: esporta/importa JSON senza doppioni, backup e unione', () => withClock(() => {
    const a = newStore(); a.load();
    at(0); const id = SIM.start(a, { durationMin: 120, trace: '11/07/2024' }).sim.id; at(60); SIM.finish(a, id, 'consegna');
    const exp = JSON.parse(JSON.stringify(SIM.exportData(a.state)));
    ok(SIM.inspectImport(exp).ok);
    eq(SIM.inspectImport({ app: 'STUDY OS', kind: 'altro' }).ok, false);
    const b = newStore(); b.load();
    eq(SIM.importData(b, exp).added, 1);
    eq(SIM.importData(b, exp).added, 0, 'reimportare non duplica');
    eq(SIM.list(b.state).length, 1);
    // nel backup completo e nell'unione PC/iPad
    const c = newStore(); c.load();
    c.importMerge(JSON.parse(JSON.stringify(a.exportBackup())));
    eq(SIM.list(c.state)[0].trace, '11/07/2024');
    eq(a.inspectBackup(a.exportBackup()).counts.simulations, 1);
  }));

  test('Simulazioni nel report per Claude', () => withClock(() => {
    const st = newStore(); st.load();
    at(0); const id = SIM.start(st, { durationMin: 120, trace: '10/01/2024' }).sim.id;
    at(30); SIM.lap(st, id); at(95); SIM.finish(st, id, 'consegna');
    SIM.grade(st, id, { score: 21, errorType: 'concettuale', notes: 'Huygens' });
    const r = SOS.report.build(st.state, { from: '2026-12-16', to: '2026-12-16', today: '2026-12-17' });
    eq(r.simulations.length, 1);
    const s = r.simulations[0];
    eq([s.date, s.trace, s.actualMinutes, s.score, s.errorType], ['2026-12-16', '10/01/2024', 95, 21, 'Concettuale']);
    eq(s.exerciseMinutes, [30, 65]);
    const md = SOS.report.toMarkdown(r);
    ok(md.includes('## Simulazioni d’esame') && md.includes('traccia 10/01/2024') && md.includes('voto: 21/30') && md.includes('Es.1 30 min, Es.2 65 min'), 'testo del report');
  }));

  // ------------------------------------------------------------------ scambio con Claude (chat)
  const C = SOS.claude;
  const giornata = () => ({
    app: 'STUDY OS', kind: 'studyos-giornata', date: '2026-12-16',
    attivita: [
      { id: '2026-12-16_0900_MR_teoria', stato: 'completata', minuti: 110, comprensione: 4, note: 'Huygens dimostrato a voce.', da_riprendere: ['MR-E1-BAR', 'Baricentro', 'fori come masse negative'] },
      { id: '2026-12-16_1115_MR_esercizi', stato: 'parziale', minuti: 90, comprensione: 3, difficolta: 'Segni dei prodotti d’inerzia.', esercizi_non_riusciti: ['Es.1 del 15/10/2020: retta nello spazio'] },
      { id: 'attivita-inesistente', stato: 'completata' },
    ],
    simulazioni: [{ attivita_id: '2026-12-16_1400_MR_simulazione', traccia: '03/11/2021', minuti: 150, voto: 17, lode: false,
      punteggi: [{ esercizio: 'Es.1', punti: '11/15' }, { esercizio: 'Es.2', punti: '6/15' }], errore_principale: 'impostazione', comprensione: 3,
      argomenti_problematici: ['MR-E2-LAG', 'MR-E2-EQU'], punti_forti: 'Baricentro ok.', resoconto: 'Es.2 impostato male: Lagrangiana senza il termine potenziale della molla.' }],
  });

  test('Claude: prompt del giorno con ID delle attività, argomenti e struttura da restituire', () => {
    const st = newStore(); st.load();
    const p = C.prompt(st.state, '2026-12-16');
    ok(p.includes('2026-12-16_1115_MR_esercizi') && p.includes('2026-12-16_1400_MR_simulazione'), 'ID delle attività');
    ok(p.includes('MR-E1-BAR → Baricentro'), 'elenco degli argomenti');
    ok(p.includes('"kind": "studyos-giornata"') && p.includes('"simulazioni"') && p.includes('"resoconto"'), 'struttura JSON con la simulazione');
    ok(p.includes('03/11/2021'), 'traccia effettiva (dopo la modifica del 16/12)');
    ok(!C.prompt(st.state, '2026-12-25').includes('"simulazioni"'), 'senza simulazioni se il giorno non ne ha');
  });
  test('Claude: lettura della risposta (blocco ```json```, virgolette tipografiche, virgole finali)', () => {
    eq(C.parse('Ecco:\n```json\n{"a": 1}\n```\nFine').a, 1);
    eq(C.parse('{“a”: [1, 2,],}').a, [1, 2]);
    let err = null; try { C.parse('niente json qui'); } catch (e) { err = e.message; }
    ok(err && err.includes('JSON'), 'errore chiaro');
  });
  test('Claude: giornata importata nel registro, simulazione registrata con voto e resoconto', () => {
    const st = newStore(); st.load();
    const info = C.inspect(st.state, giornata());
    ok(info.ok); eq(info.logs.length, 2); eq(info.sims.length, 1);
    ok(info.warnings.some((w) => w.includes('attivita-inesistente')), 'avviso per l’attività sconosciuta');
    const r = C.apply(st, giornata());
    eq([r.logs, r.sims], [2, 1]);
    const L = st.state.logs;
    eq([L['2026-12-16_0900_MR_teoria'].status, L['2026-12-16_0900_MR_teoria'].minutes, L['2026-12-16_0900_MR_teoria'].understanding], ['done', 110, 4]);
    eq(L['2026-12-16_0900_MR_teoria'].toReview, ['MR-E1-BAR'], 'ID e nomi degli argomenti, senza doppioni');
    eq(L['2026-12-16_0900_MR_teoria'].toReviewText, 'fori come masse negative', 'argomento non riconosciuto come testo');
    eq([L['2026-12-16_1115_MR_esercizi'].status, L['2026-12-16_1115_MR_esercizi'].failedExercises], ['partial', 'Es.1 del 15/10/2020: retta nello spazio']);
    const sims = SIM.finished(st.state);
    eq(sims.length, 1);
    const s = sims[0];
    eq([s.activityId, s.date, s.trace, s.actualMin, s.status, SIM.scoreOf(s), s.grade.errorType], ['2026-12-16_1400_MR_simulazione', '2026-12-16', '03/11/2021', 150, 'graded', 17, 'impostazione']);
    eq(s.grade.perExercise, [{ label: 'Es.1', score: '11/15' }, { label: 'Es.2', score: '6/15' }]);
    eq([s.review.understanding, s.review.problemTopics, s.review.strengths], [3, ['MR-E2-LAG', 'MR-E2-EQU'], 'Baricentro ok.']);
    eq([L['2026-12-16_1400_MR_simulazione'].status, L['2026-12-16_1400_MR_simulazione'].minutes, L['2026-12-16_1400_MR_simulazione'].simulationId], ['done', 150, s.id]);
    ok(st.listSnapshots().some((x) => x.label.startsWith('prima-di-import-claude')), 'istantanea prima dell’import');
    // Reimportare la stessa risposta aggiorna, non duplica
    C.apply(st, giornata());
    eq(SIM.finished(st.state).length, 1, 'nessuna simulazione doppia');
  });
  test('Claude: voto e resoconto vanno sulla simulazione cronometrata, senza crearne un’altra', () => withClock(() => {
    const st = newStore(); st.load();
    at(0); const id = SIM.start(st, { activityId: simAct().id, title: 'Prova', trace: '03/11/2021' }).sim.id;
    at(95); SIM.finish(st, id, 'consegna');
    C.apply(st, giornata());
    const all = SIM.finished(st.state);
    eq(all.length, 1);
    eq([all[0].id, all[0].actualMin, SIM.scoreOf(all[0]), all[0].review.text.slice(0, 6)], [id, 95, 17, 'Es.2 i'], 'tempo cronometrato conservato');
  }));
  test('Claude: ripasso indicato a fine giornata (cosa, entro quando, come) e ripassi segnati da Claude', () => {
    const st = newStore(); st.load();
    const g = giornata();
    g.ripasso = [{ argomento: 'MR-E2-LAG', tra_giorni: 2, come: 'Rifai l’Es.2 del 03/11/2021 senza appunti.' }, { argomento: 'argomento-inventato', tra_giorni: 1, come: 'x' }];
    const info = C.inspect(st.state, g);
    eq(info.plan.length, 1); ok(info.warnings.some((w) => w.includes('argomento-inventato')), 'avviso per l’argomento sconosciuto');
    C.apply(st, g);
    const today = '2026-12-16';
    let item = SOS.review.queue(st.state, today).find((x) => x.topic.id === 'MR-E2-LAG');
    ok(item && item.fromClaude, 'l’argomento entra nella coda di ripasso');
    eq([item.due, item.how, item.bucket], ['2026-12-18', ['Rifai l’Es.2 del 03/11/2021 senza appunti.'], 'in arrivo']);
    ok(C.prompt(st.state, '2026-12-17').includes('MR-E2-LAG · entro il'), 'il prompt del giorno dopo elenca i ripassi in programma');
    // Reimportare la stessa risposta non duplica le indicazioni
    C.apply(st, g);
    eq(st.state.reviewPlan.filter((p) => !p.deleted).length, 1, 'una sola indicazione aperta');
    // Il giorno dopo Claude segna il ripasso fatto: l'indicazione si chiude e il ripasso è registrato
    C.apply(st, { app: 'STUDY OS', kind: 'studyos-giornata', date: '2026-12-17', ripassati: [{ argomento: 'MR-E2-LAG', voto: 4 }] });
    eq(SOS.review.claudePlan(st.state)['MR-E2-LAG'], undefined, 'indicazione chiusa');
    const rev = st.state.reviews.find((r) => r.topicId === 'MR-E2-LAG' && !r.deleted);
    eq([rev.date, rev.quality], ['2026-12-17', 4]);
    // Eliminare quel ripasso riapre l'indicazione
    SOS.review.deleteReview(st, rev.id);
    eq(SOS.review.claudePlan(st.state)['MR-E2-LAG'].length, 1, 'indicazione riaperta');
    // Un ripasso registrato a mano la chiude di nuovo
    SOS.review.recordReview(st, 'MR-E2-LAG', 3, 20, '', '2026-12-18');
    eq(SOS.review.claudePlan(st.state)['MR-E2-LAG'], undefined);
  });
  test('Claude: andamento delle simulazioni (tendenza del voto, argomenti problematici)', () => {
    const st = newStore(); st.load();
    const mk = (date, voto, probs) => {
      const s = SIM.manualRecord({ date, title: 'P', minutes: 120 });
      s.status = 'graded'; s.grade = { score: voto, lode: false, perExercise: [], errorType: '', notes: '' };
      s.review = { understanding: 3, problemTopics: probs };
      st.update((x) => { x.simulations.push(s); }, null);
    };
    mk('2026-12-16', 14, ['MR-E2-LAG']); mk('2026-12-17', 16, ['MR-E2-LAG', 'MR-E1-RET']); mk('2026-12-18', 15, ['MR-E2-EQU']);
    mk('2026-12-19', 19, ['MR-E2-LAG']); mk('2026-12-20', 20, []); mk('2026-12-21', 22, []);
    const t = C.scoreTrend(st.state);
    eq([t.last, t.prev, t.dir], [20.333333333333332, 15, 'up']);
    const p = C.problemTopics(st.state);
    eq([p[0].id, p[0].count, p[0].last], ['MR-E2-LAG', 3, '2026-12-19']);
    eq(p.length, 3);
    // Con due sole prove: ultimo voto rispetto al precedente
    const st2 = newStore(); st2.load();
    for (const [d, v] of [['2026-12-16', 17], ['2026-12-17', 21]]) {
      const s = SIM.manualRecord({ date: d, title: 'P', minutes: 120 });
      s.status = 'graded'; s.grade = { score: v, lode: false, perExercise: [], errorType: '', notes: '' };
      st2.update((x) => { x.simulations.push(s); }, null);
    }
    const t2 = C.scoreTrend(st2.state);
    eq([t2.k, t2.last, t2.prev, t2.dir], [1, 21, 17, 'up']);
  });

  test('Grafico combinato: funziona con 1 e 2 prove, assi e riferimenti', () => {
    const mkPt = (t, v) => ({ label: 'x', time: t, score: v, tip: 'tip' });
    const series = [{ key: 't', color: 'red' }, { key: 'v', color: 'blue' }, { key: 'm', color: 'red' }, { key: 'r', color: 'green' }, { key: 'g', color: 'black' }];
    for (const pts of [[mkPt(95, null)], [mkPt(95, 21), mkPt(120, 24)]]) {
      const el = document.createElement('div');
      document.body.appendChild(el);
      SOS.charts.mount(el, 'combo', { points: pts, tMax: 180, goal: 26, series });
      const svg = el.querySelector('svg');
      ok(svg, 'svg presente');
      eq(el.querySelectorAll('rect.hit').length, pts.length, 'zone tooltip');
      ok(svg.textContent.includes('sufficienza 18') && svg.textContent.includes('obiettivo 26'), 'linee di riferimento');
      ok(svg.textContent.includes('180') && svg.textContent.includes('30'), 'assi 0–180 e 0–30');
      el.remove();
    }
  });

  // ------------------------------------------------------------------ esito
  window.__TEST_RESULTS__ = { results, notes, passed: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length };
  const root = document.getElementById('out');
  const f = window.__TEST_RESULTS__.failed;
  root.innerHTML = '<h1 style="color:' + (f ? '#d63a3a' : '#2b8a3e') + '">' + (f ? f + ' test falliti' : 'Tutti i ' + results.length + ' test superati') + '</h1>' +
    '<ul>' + results.map((r) => '<li style="color:' + (r.ok ? '#2b8a3e' : '#d63a3a') + '">' + (r.ok ? '✓ ' : '✗ ') + U.esc(r.name) + (r.err ? '<br><code>' + U.esc(r.err) + '</code>' : '') + '</li>').join('') + '</ul>' +
    '<h2>Note</h2><ul>' + notes.map((n) => '<li>' + U.esc(n) + '</li>').join('') + '</ul>';
})();
