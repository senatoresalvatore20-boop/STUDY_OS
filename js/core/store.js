/*
 * STUDY OS – archivio dei dati personali.
 *
 * Il piano originale è in SOS.PLAN (sola lettura). Qui vive solo ciò che fai tu:
 * registro delle attività, ripassi, modifiche al piano, stato di tavole/verifiche/tracce,
 * impostazioni e report importati.
 *
 * Protezioni contro la perdita di dati:
 *  - salvataggio immediato in localStorage a ogni modifica (con controllo degli errori di quota);
 *  - istantanea automatica giornaliera (le ultime SNAP_KEEP) e istantanea prima di ogni
 *    importazione, ripristino o azzeramento;
 *  - richiesta di archiviazione persistente al browser (navigator.storage.persist);
 *  - sincronizzazione tra schede aperte (evento "storage");
 *  - ogni record ha updatedAt e i record cancellati restano come "tombstone" (deleted: true),
 *    così l'unione di backup – e in futuro una sincronizzazione tra dispositivi – non fa
 *    ricomparire dati eliminati.
 *
 * L'accesso al supporto passa da un "adapter" (getItem/setItem/removeItem/keys): per collegare
 * un sistema di sincronizzazione basta fornire un adapter diverso o usare SOS.store.merge().
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;

  const SCHEMA = 1;
  const KEY = 'studyos.state.v1';
  const SNAP_PREFIX = 'studyos.snap.';
  const SNAP_KEEP = 10;
  const DEVICE_KEY = 'studyos.device';

  /** Adapter su localStorage (predefinito). */
  const localAdapter = {
    name: 'localStorage',
    getItem: (k) => window.localStorage.getItem(k),
    setItem: (k, v) => window.localStorage.setItem(k, v),
    removeItem: (k) => window.localStorage.removeItem(k),
    keys: () => Object.keys(window.localStorage),
  };
  /** Adapter in memoria (usato dai test). */
  const memoryAdapter = () => {
    const m = new Map();
    return {
      name: 'memory',
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k),
      keys: () => [...m.keys()],
    };
  };

  function deviceId(adapter) {
    let id = null;
    try { id = adapter.getItem(DEVICE_KEY); } catch (e) { /* ignora */ }
    if (!id) {
      id = U.uid('dev-');
      try { adapter.setItem(DEVICE_KEY, id); } catch (e) { /* ignora */ }
    }
    return id;
  }

  /**
   * Stato iniziale. Nessun dato dimostrativo: contiene solo le due richieste che hai fatto
   * esplicitamente il 14/12/2026 (3 ore nei giorni di viaggio del 26 dicembre e del 2 gennaio),
   * registrate come modifiche al piano, quindi visibili, confrontabili e annullabili.
   */
  function defaultState(dev) {
    const now = U.nowISO();
    return {
      schema: SCHEMA,
      createdAt: now,
      updatedAt: now,
      deviceId: dev,
      logs: {},            // activityId → registrazione
      reviews: [],         // ripassi svolti (sistema di ripetizione dilazionata)
      topicState: {},      // topicId → { color, importance, snoozeUntil, updatedAt }
      modifications: setupModifications(now),
      drawings: {},        // T1..T8 → { topic, cad, paper, notes, updatedAt }
      verifications: {},   // id → { done, answer, updatedAt }
      traces: {},          // traceId → { score, notes, updatedAt }
      doneTraces: SOS.tracelog ? SOS.tracelog.seedEntries(now) : {}, // Registro tracce svolte (core/tracelog.js)
      importedReports: [], // report importati (vecchia sezione Advisor, conservati)
      reviewPlan: [],      // ripassi indicati da Claude a fine giornata: { id, topicId, due, how, fromDate, doneAt, doneBy }
      simulations: [],     // simulazioni d'esame cronometrate (vedi core/sim.js)
      settings: {
        theme: 'system',
        srIntervals: [1, 3, 7, 14, 30], // giorni; 1-3-7 vengono dalla regola di ripasso del piano
        simDefaultMin: 120,             // durata predefinita delle simulazioni (2 ore)
        simGoal: null,                  // obiettivo di voto (linea nel grafico), impostabile
        updatedAt: now,
      },
      meta: { lastBackupAt: null, lastSnapshotDay: null, tracelogSeed: SOS.tracelog ? SOS.tracelog.SEED_ID : null },
      audit: [],
    };
  }

  /**
   * Modifiche al piano chieste dall'utente fuori dall'app (in chat con Claude), registrate come
   * modifiche normali: visibili in Piano, disattivabili e riattivabili. Sono nello stato iniziale
   * e, per chi ha già dati, vengono aggiunte una sola volta da migrate() (in base all'id):
   * se l'utente ne disattiva o elimina una, non torna.
   */
  function setupModifications(now) {
    // Aiuti per le modifiche del 17/12 (solo tracce di Meccanica): modifica "edit" di un'attività del piano
    const T = (id, part) => ({ id, part });
    const ed = (key, activityId, reason, fields) => ({ id: 'mod-setup-' + key, type: 'edit', createdAt: now, updatedAt: now, createdBy: 'setup',
      activityId, reason: 'Richiesta del 17/12/2026: ' + reason, fields });
    const RISERVA = 'Riserva (le tracce 2023 sono finite): Es.2 del 14/01/2022 completo; Es.1 di 23/07/2020, 11/02/2020, 24/06/2020, 18/07/2019, 26/10/2022, 15/06/2022, 17/02/2022, 08/09/2021, 19/07/2021.';
    return [
        {
          id: 'mod-setup-2026-12-26', type: 'add', createdAt: now, updatedAt: now, createdBy: 'setup',
          reason: 'Richiesta del 14/12/2026: “Il 26 mettimi giusto un 3 ore” con quello che il piano non ha messo negli altri giorni.',
          activity: { id: 'add-2026-12-26-recupero', date: '2026-12-26', start: null, end: null, durationMin: 180,
            timeNote: 'giorno di viaggio, orario libero', subject: 'MR', kind: 'simulazione',
            title: 'Simulazione su una traccia 2023 di riserva (3 ore)',
            detail: 'Le tracce 2023 sono la riserva del piano (solo 05/09/2023 e 17/10/2023 sono già usate il 22 dicembre). In alternativa: ripasso delle schede, come previsto dal piano per i giorni di viaggio.' },
        },
        {
          id: 'mod-setup-2027-01-02', type: 'add', createdAt: now, updatedAt: now, createdBy: 'setup',
          reason: 'Richiesta del 14/12/2026: il 2 gennaio “stessa cosa del 26”, circa 3 ore.',
          activity: { id: 'add-2027-01-02-recupero', date: '2027-01-02', start: null, end: null, durationMin: 180,
            timeNote: 'giorno di viaggio, orario libero', subject: 'MR', kind: 'simulazione',
            title: 'Recupero di una simulazione saltata in montagna, oppure una traccia 2023 di riserva (3 ore)',
            detail: 'Il piano prevede che una simulazione persa in montagna si recuperi il 2 gennaio al rientro. Se non ne hai persa nessuna, usa una traccia 2023 di riserva.' },
        },
        {
          // Esercizi tematici delle 11:15 del 16/12 (Geometria delle masse I): cambiano 2 tracce su 4.
          id: 'mod-setup-2026-12-16-es1', type: 'edit', createdAt: now, updatedAt: now, createdBy: 'setup',
          activityId: '2026-12-16_1115_MR_esercizi',
          reason: 'Richiesta del 16/12/2026: Es.1 del 07/01/2019 sostituito con Es.1 del 06/07/2022, Es.1 del 05/09/2019 sostituito con Es.1 del 15/10/2020.',
          fields: {
            detail: 'Es.1 di 06/07/2022, 15/10/2020, 27/11/2019, 25/11/2022.',
            traces: [
              { id: '2022-07-06', part: 'Es.1' }, { id: '2020-10-15', part: 'Es.1' },
              { id: '2019-11-27', part: 'Es.1' }, { id: '2022-11-25', part: 'Es.1' },
            ],
          },
        },
        {
          // Simulazione delle 14:00 del 16/12: la traccia 10/01/2024 è già stata svolta.
          id: 'mod-setup-2026-12-16-sim', type: 'edit', createdAt: now, updatedAt: now, createdBy: 'setup',
          activityId: '2026-12-16_1400_MR_simulazione',
          reason: 'Richiesta del 16/12/2026: la simulazione diagnostica del 10/01/2024 è già stata svolta, al suo posto la simulazione diagnostica completa del 03/11/2021.',
          fields: {
            title: 'Simulazione diagnostica completa del 03/11/2021',
            traces: [{ id: '2021-11-03', part: 'completa' }],
          },
        },
        {
          // Esercizi tematici delle 11:15 del 17/12 (Geometria delle masse II): tolto l'Es.1 del 02/12/2020.
          id: 'mod-setup-2026-12-17-es1', type: 'edit', createdAt: now, updatedAt: now, createdBy: 'setup',
          activityId: '2026-12-17_1115_MR_esercizi',
          reason: 'Richiesta del 17/12/2026: la prova del 02/12/2020 è già stata svolta, tolta dagli esercizi (nessuna sostituzione indicata).',
          fields: {
            detail: 'Es.1 di 10/01/2020, 08/09/2025, 18/06/2026 (l’Es.2 di queste ultime due lo fai a gennaio).',
            traces: [{ id: '2020-01-10', part: 'Es.1' }, { id: '2025-09-08', part: 'Es.1' }, { id: '2026-06-18', part: 'Es.1' }],
          },
        },
        {
          // Simulazione delle 14:00 del 17/12: traccia 11/07/2024 sostituita con 08/04/2024.
          id: 'mod-setup-2026-12-17-sim', type: 'edit', createdAt: now, updatedAt: now, createdBy: 'setup',
          activityId: '2026-12-17_1400_MR_simulazione',
          reason: 'Richiesta del 17/12/2026: al posto della simulazione dell’11/07/2024, la simulazione dell’08/04/2024.',
          fields: {
            title: 'Simulazione a tempo della traccia dell’08/04/2024',
            traces: [{ id: '2024-04-08', part: 'completa' }],
          },
        },
        // ===== Richiesta del 17/12/2026: tracce di Meccanica già svolte e recuperi del 17 (solo Meccanica) =====
        // Regola: non assegnare mai una traccia o un esercizio presente nel Registro tracce svolte (core/tracelog.js).
        ed('2026-12-17-sim-recupero', '2026-12-17_1400_MR_simulazione',
          'Il 17/12 la simulazione non è stata svolta: l’11/07/2024 era già fatta al tutorato. La sostituta, il 16/02/2023 completo, passa a venerdì 18 dopo la simulazione dell’11/03/2024.',
          { date: '2026-12-18', start: '17:30', end: '20:00', title: 'Simulazione completa del 16/02/2023 (recupero del 17/12)',
            detail: 'A tempo, 2h30. Recupero della simulazione del 17/12.', traces: [{ id: '2023-02-16', part: 'completa' }] }),
        ed('2026-12-18-es1', '2026-12-18_1115_MR_esercizi',
          'Es.1 del 19/06/2019 già fatto → Es.1 del 09/09/2020; in aggiunta l’Es.1 del 17/07/2023 (recupero del 17/12). Giornata lunga per scelta dello studente.',
          { start: '11:15', end: '13:30',
            detail: 'Es.1 di 09/09/2020 (cardioide, coordinate polari), 06/12/2021, 04/02/2019 (curva parametrica), 01/12/2025 (il suo Es.2 lo fai a gennaio) e, in aggiunta, 17/07/2023 (recupero del 17/12).',
            traces: [T('2020-09-09', 'Es.1'), T('2021-12-06', 'Es.1'), T('2019-02-04', 'Es.1'), T('2025-12-01', 'Es.1'), T('2023-07-17', 'Es.1')] }),
        ed('2026-12-18-sim-orario', '2026-12-18_1400_MR_simulazione',
          'Venerdì 18 con due simulazioni da 2h30: la prima (11/03/2024) dalle 14:30 alle 17:00, dopo la pausa pranzo.',
          { start: '14:30', end: '17:00' }),
        ed('2026-12-18-correzione', '2026-12-18_1700_MR_correzione',
          'Venerdì 18: correzione di entrambe le simulazioni dopo cena.',
          { start: '21:00', end: '22:00', title: 'Correzione delle due simulazioni e registro errori' }),
        ed('2026-12-18-ripasso', '2026-12-18_1800_MR_ripasso',
          'Venerdì 18: il ripasso attivo passa a fine giornata, ridotto a 30 minuti per far stare le due simulazioni.',
          { start: '22:00', end: '22:30' }),
        ed('2026-12-19-cinematica', '2026-12-19_1115_MR_esercizi',
          'Es.2 del 15/01/2021 e del 27/04/2022 già fatti → Es.2 del 20/04/2021 e del 06/12/2021.',
          { detail: 'Solo cinematica di 8 Es.2 (gradi di libertà, posizioni dei punti di applicazione, velocità angolari, T): 11/02/2020, 24/06/2020, 09/09/2020, 20/04/2021, 06/12/2021, 14/01/2022, 15/06/2022, 26/10/2022.',
            traces: ['2020-02-11', '2020-06-24', '2020-09-09', '2021-04-20', '2021-12-06', '2022-01-14', '2022-06-15', '2022-10-26'].map((id) => T(id, 'Es.2, solo cinematica')) }),
        ed('2026-12-20-es2', '2026-12-20_1115_MR_esercizi',
          'Es.2 del 05/09/2022 già fatto → Es.2 del 16/03/2021.',
          { detail: 'Es.2 a 2 gradi di libertà di 19/06/2019, 18/07/2019, 06/07/2022, 16/03/2021.',
            traces: [T('2019-06-19', 'Es.2'), T('2019-07-18', 'Es.2'), T('2022-07-06', 'Es.2'), T('2021-03-16', 'Es.2')] }),
        ed('2026-12-21-es2', '2026-12-21_1115_MR_esercizi',
          'Es.2 del 16/02/2021 già fatto → Es.2 del 19/04/2023 (riferimento rotante).',
          { detail: 'Es.2 di 05/09/2019, 10/01/2020, 23/07/2020, 19/04/2023 (riferimento rotante), 19/07/2021.',
            traces: [T('2019-09-05', 'Es.2'), T('2020-01-10', 'Es.2'), T('2020-07-23', 'Es.2'), T('2023-04-19', 'Es.2'), T('2021-07-19', 'Es.2')] }),
        ed('2026-12-22-es2', '2026-12-22_1115_MR_esercizi',
          'Es.2 del 05/09/2023 e del 17/10/2023 già fatti → Es.2 del 15/03/2023 con la reazione in O all’equilibrio.',
          { detail: 'Es.2 del 15/03/2023 con la reazione in O all’equilibrio; poi riprendi 07/01/2019 e 04/02/2019 e calcola la reazione in O all’equilibrio.',
            traces: [T('2023-03-15', 'Es.2 + reazione in O all’equilibrio'), T('2019-01-07', 'reazione in O all’equilibrio'), T('2019-02-04', 'reazione in O all’equilibrio')] }),
        ed('2026-12-22-sim', '2026-12-22_1615_MR_simulazione',
          'Simulazione del 07/02/2024 già fatta → simulazione composta: Es.1 del 09/11/2023 + Es.2 del 02/09/2026.',
          { title: 'Simulazione composta: Es.1 del 09/11/2023 + Es.2 del 02/09/2026',
            detail: 'A tempo come una simulazione normale (2h30). Es.2: reazione vincolare istantanea + legge oraria.',
            traces: [T('2023-11-09', 'Es.1'), T('2026-09-02', 'Es.2')] }),
        ed('2026-12-23-sim', '2026-12-23_1615_MR_simulazione',
          'Simulazione dell’08/04/2024 già fatta (Es.1 il 17/12, Es.2 già visto) → simulazione composta: Es.1 del 19/04/2023 + Es.2 del 27/06/2023.',
          { title: 'Simulazione composta: Es.1 del 19/04/2023 + Es.2 del 27/06/2023',
            detail: 'A tempo come una simulazione normale (2h30). Es.2: rotolamento senza strisciare.',
            traces: [T('2023-04-19', 'Es.1'), T('2023-06-27', 'Es.2')] }),
        ed('2026-12-29-sim', '2026-12-29_0900_MR_simulazione',
          'Traccia del 10/03/2025 già fatta → 19/01/2023 completa.',
          { detail: 'Traccia del 19/01/2023, completa.', traces: [T('2023-01-19', 'completa')] }),
        ed('2027-01-03-simA', '2027-01-03_0900_MR_simulazione',
          'Traccia del 14/07/2025 già fatta (da confermare) → simulazione composta: Es.1 del 21/06/2021 + Es.2 del 17/07/2023.',
          { title: 'Simulazione A, composta: Es.1 del 21/06/2021 + Es.2 del 17/07/2023',
            detail: 'A tempo come una simulazione normale (2h30). Es.2: rotolamento.',
            traces: [T('2021-06-21', 'Es.1'), T('2023-07-17', 'Es.2')] }),
        ed('2027-01-03-sera', '2027-01-03_1910_MR_esercizi',
          'Es.2 dell’08/09/2025 già fatto → Es.2 del 22/03/2022.',
          { title: 'Es.2 del 22/03/2022 (35 minuti)', traces: [T('2022-03-22', 'Es.2')] }),
        ed('2027-01-06-simB', '2027-01-06_1615_MR_simulazione',
          'Traccia del 02/09/2026 (Es.1 già fatto) → simulazione composta: Es.1 del 16/03/2021 + Es.2 del 09/10/2026.',
          { title: 'Simulazione B, composta: Es.1 del 16/03/2021 + Es.2 del 09/10/2026',
            detail: 'A tempo come una simulazione normale (2h30). Il 09/10/2026 è la traccia più recente: per ultima.',
            traces: [T('2021-03-16', 'Es.1'), T('2026-10-09', 'Es.2')] }),
        ed('2027-01-06-sera', '2027-01-06_1910_MR_impostazione',
          'Al posto di “una traccia 2023” (finite): impostazione rapida dell’Es.2 del 15/10/2020.',
          { title: 'Impostazione rapida dell’Es.2 del 15/10/2020 (35 minuti)', detail: '', traces: [T('2020-10-15', 'Es.2, impostazione')] }),
        ed('2027-01-07-riserva', '2027-01-07_0900_MR_ripasso',
          'Es.1 di riserva del 7 gennaio: Es.1 del 20/04/2021.',
          { detail: 'Es.1 di riserva: Es.1 del 20/04/2021. Materiale: documento, calcolatrice se ammessa, penne, righello, orologio.', traces: [T('2021-04-20', 'Es.1')] }),
        ed('2026-12-26-riserva', 'add-2026-12-26-recupero',
          'Le tracce 2023 sono finite: il 26/12 usa la nuova riserva.',
          { title: 'Simulazione su tracce della riserva (3 ore)', detail: RISERVA + ' In alternativa: ripasso delle schede, come previsto dal piano per i giorni di viaggio.' }),
        ed('2027-01-02-riserva', 'add-2027-01-02-recupero',
          'Le tracce 2023 sono finite: il 2/01, se non c’è una simulazione da recuperare, usa la nuova riserva.',
          { title: 'Recupero di una simulazione saltata in montagna, oppure tracce della riserva (3 ore)',
            detail: 'Il piano prevede che una simulazione persa in montagna si recuperi il 2 gennaio al rientro. Se non ne hai persa nessuna: ' + RISERVA }),
      ];
  }

  /** Completa uno stato caricato con le chiavi mancanti (versioni future dello schema). */
  function migrate(s, dev) {
    const d = defaultState(dev);
    for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
    // Modifiche chieste in chat dopo il primo avvio: aggiunte una volta sola (mai se l'id c'è già,
    // anche disattivata o eliminata). Vanno in coda, così si applicano dopo quelle già presenti.
    if (Array.isArray(s.modifications)) {
      for (const m of d.modifications) if (!s.modifications.some((x) => x.id === m.id)) s.modifications.push(m);
    }
    // Registro tracce svolte del 17/12: aggiunto una volta sola, senza toccare voci già presenti
    if (SOS.tracelog && (!s.meta || s.meta.tracelogSeed !== SOS.tracelog.SEED_ID)) {
      if (!s.doneTraces || typeof s.doneTraces !== 'object' || Array.isArray(s.doneTraces)) s.doneTraces = {};
      for (const [id, v] of Object.entries(d.doneTraces)) if (!s.doneTraces[id]) s.doneTraces[id] = v;
      s.meta = Object.assign({}, s.meta, { tracelogSeed: SOS.tracelog.SEED_ID });
    }
    s.settings = Object.assign({}, d.settings, s.settings || {});
    s.meta = Object.assign({}, d.meta, s.meta || {});
    if (!Array.isArray(s.settings.srIntervals) || !s.settings.srIntervals.length) s.settings.srIntervals = d.settings.srIntervals;
    s.schema = SCHEMA;
    return s;
  }

  function validateState(s) {
    const errs = [];
    if (!s || typeof s !== 'object') return ['Il contenuto non è un oggetto.'];
    if (typeof s.schema !== 'number') errs.push('Manca la versione dello schema.');
    if (s.schema > SCHEMA) errs.push('Il backup proviene da una versione più recente dell’app.');
    for (const k of ['logs', 'topicState', 'drawings', 'verifications', 'traces', 'doneTraces']) {
      if (s[k] !== undefined && (typeof s[k] !== 'object' || Array.isArray(s[k]))) errs.push('Campo "' + k + '" non valido.');
    }
    for (const k of ['reviews', 'modifications', 'importedReports', 'simulations', 'reviewPlan']) {
      if (s[k] !== undefined && !Array.isArray(s[k])) errs.push('Campo "' + k + '" non valido.');
    }
    return errs;
  }

  // ---------- Unione di due stati (backup, futura sincronizzazione) ----------
  const newer = (a, b) => ((a && a.updatedAt) || '') >= ((b && b.updatedAt) || '') ? a : b;
  function mergeMaps(a = {}, b = {}) {
    const out = Object.assign({}, a);
    for (const [k, v] of Object.entries(b)) out[k] = k in out ? newer(out[k], v) : v;
    return out;
  }
  function mergeArrays(a = [], b = []) {
    const m = new Map();
    for (const x of a) m.set(x.id, x);
    for (const x of b) m.set(x.id, m.has(x.id) ? newer(m.get(x.id), x) : x);
    return [...m.values()].sort((x, y) => (x.createdAt || '').localeCompare(y.createdAt || ''));
  }
  /** Unisce lo stato b dentro a: per ogni record vince la versione modificata più di recente. */
  function merge(a, b) {
    const out = U.clone(a);
    out.logs = mergeMaps(a.logs, b.logs);
    out.topicState = mergeMaps(a.topicState, b.topicState);
    out.drawings = mergeMaps(a.drawings, b.drawings);
    out.verifications = mergeMaps(a.verifications, b.verifications);
    out.traces = mergeMaps(a.traces, b.traces);
    out.doneTraces = mergeMaps(a.doneTraces, b.doneTraces);
    out.reviews = mergeArrays(a.reviews, b.reviews);
    out.modifications = mergeArrays(a.modifications, b.modifications);
    out.importedReports = mergeArrays(a.importedReports, b.importedReports);
    out.simulations = mergeArrays(a.simulations, b.simulations);
    out.reviewPlan = mergeArrays(a.reviewPlan, b.reviewPlan);
    out.settings = newer(a.settings, b.settings);
    out.audit = (a.audit || []).concat(b.audit || []).sort((x, y) => (x.ts || '').localeCompare(y.ts || '')).slice(-300);
    return out;
  }

  // ---------- Store ----------
  function createStore(adapter = localAdapter) {
    const dev = deviceId(adapter);
    const listeners = new Set();
    let state = null;
    let lastError = null;

    function readMain() {
      const raw = adapter.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    }

    function load() {
      try {
        const s = readMain();
        state = s ? migrate(s, dev) : defaultState(dev);
        if (!s) persist('creazione');
      } catch (e) {
        // Archivio illeggibile: NON lo sovrascriviamo. Lo copiamo da parte e partiamo da zero
        // solo in memoria; l'utente può ripristinare un'istantanea dalla sezione Dati.
        lastError = e;
        try {
          const raw = adapter.getItem(KEY);
          if (raw) adapter.setItem(SNAP_PREFIX + 'corrotto-' + Date.now(), raw);
        } catch (_) { /* ignora */ }
        state = defaultState(dev);
      }
      return state;
    }

    /** Istantanea automatica: una al giorno, prima della prima scrittura della giornata. */
    function dailySnapshot() {
      const today = U.todayISO();
      if (state.meta.lastSnapshotDay === today) return;
      const prev = adapter.getItem(KEY);
      if (prev) {
        try { adapter.setItem(SNAP_PREFIX + 'auto-' + today, prev); } catch (e) { /* quota: si continua */ }
      }
      state.meta.lastSnapshotDay = today;
      pruneSnapshots();
    }
    function pruneSnapshots() {
      const keys = adapter.keys().filter((k) => k.startsWith(SNAP_PREFIX)).sort();
      while (keys.length > SNAP_KEEP) adapter.removeItem(keys.shift());
    }
    function snapshot(label) {
      const prev = adapter.getItem(KEY);
      if (!prev) return null;
      const key = SNAP_PREFIX + label + '-' + U.todayISO() + '-' + Date.now();
      try {
        adapter.setItem(key, prev);
        pruneSnapshots();
        return key;
      } catch (e) {
        return null;
      }
    }

    function persist(reason) {
      dailySnapshot();
      state.updatedAt = U.nowISO();
      const json = JSON.stringify(state);
      try {
        adapter.setItem(KEY, json);
        lastError = null;
        return true;
      } catch (e) {
        lastError = e;
        // Spazio esaurito: liberiamo le istantanee più vecchie e riproviamo una volta.
        const snaps = adapter.keys().filter((k) => k.startsWith(SNAP_PREFIX)).sort();
        while (snaps.length > 2) adapter.removeItem(snaps.shift());
        try {
          adapter.setItem(KEY, json);
          lastError = null;
          return true;
        } catch (e2) {
          lastError = e2;
          emit({ type: 'error', error: e2, reason });
          return false;
        }
      }
    }

    function emit(ev) {
      listeners.forEach((fn) => {
        try { fn(state, ev); } catch (e) { console.error(e); }
      });
    }

    /**
     * Unico punto di modifica: fn riceve lo stato e lo modifica; poi si salva e si avvisano le viste.
     * Ritorna true se il salvataggio è riuscito.
     */
    function update(fn, auditText) {
      fn(state);
      if (auditText) {
        state.audit.push({ ts: U.nowISO(), text: auditText });
        if (state.audit.length > 300) state.audit = state.audit.slice(-300);
      }
      const ok = persist(auditText);
      emit({ type: 'update', ok });
      return ok;
    }

    // ---- backup ----
    function exportBackup() {
      return {
        app: 'STUDY OS', kind: 'backup', schema: SCHEMA, exportedAt: U.nowISO(), deviceId: dev,
        planVersion: SOS.PLAN ? SOS.PLAN.meta.version : null, state: U.clone(state),
      };
    }
    function markBackup() {
      update((s) => { s.meta.lastBackupAt = U.nowISO(); }, null);
    }
    /** Controlla un file di backup e ne restituisce un riepilogo. */
    function inspectBackup(obj) {
      const errs = [];
      if (!obj || obj.app !== 'STUDY OS' || obj.kind !== 'backup') errs.push('Il file non è un backup di STUDY OS.');
      else errs.push(...validateState(obj.state));
      if (errs.length) return { ok: false, errors: errs };
      const s = obj.state;
      const live = (m) => Object.values(m || {}).filter((x) => !x.deleted).length;
      return {
        ok: true, errors: [], exportedAt: obj.exportedAt,
        counts: { logs: live(s.logs), reviews: (s.reviews || []).filter((r) => !r.deleted).length,
          modifications: (s.modifications || []).length, reports: (s.importedReports || []).length,
          simulations: (s.simulations || []).filter((x) => !x.deleted).length },
      };
    }
    function importReplace(obj) {
      const info = inspectBackup(obj);
      if (!info.ok) throw new Error(info.errors.join(' '));
      const snap = snapshot('prima-di-import');
      state = migrate(U.clone(obj.state), dev);
      state.audit.push({ ts: U.nowISO(), text: 'Backup ripristinato (sostituzione). Istantanea precedente: ' + (snap || 'nessuna') });
      persist('import-replace');
      emit({ type: 'replace' });
      return snap;
    }
    function importMerge(obj) {
      const info = inspectBackup(obj);
      if (!info.ok) throw new Error(info.errors.join(' '));
      const snap = snapshot('prima-di-unione');
      state = migrate(merge(state, migrate(U.clone(obj.state), dev)), dev);
      state.audit.push({ ts: U.nowISO(), text: 'Backup unito ai dati attuali. Istantanea precedente: ' + (snap || 'nessuna') });
      persist('import-merge');
      emit({ type: 'replace' });
      return snap;
    }

    // ---- istantanee ----
    function listSnapshots() {
      return adapter.keys().filter((k) => k.startsWith(SNAP_PREFIX)).sort().reverse().map((k) => {
        let info = null;
        try {
          const s = JSON.parse(adapter.getItem(k));
          info = { updatedAt: s.updatedAt, logs: Object.values(s.logs || {}).filter((x) => !x.deleted).length };
        } catch (e) { info = { error: true }; }
        return Object.assign({ key: k, label: k.slice(SNAP_PREFIX.length) }, info);
      });
    }
    function restoreSnapshot(key) {
      const raw = adapter.getItem(key);
      if (!raw) throw new Error('Istantanea non trovata.');
      const s = JSON.parse(raw);
      const errs = validateState(s);
      if (errs.length) throw new Error(errs.join(' '));
      const snap = snapshot('prima-di-ripristino');
      state = migrate(s, dev);
      state.audit.push({ ts: U.nowISO(), text: 'Ripristinata l’istantanea ' + key + '. Istantanea precedente: ' + (snap || 'nessuna') });
      persist('restore');
      emit({ type: 'replace' });
    }
    function resetAll() {
      const snap = snapshot('prima-di-azzeramento');
      state = defaultState(dev);
      state.audit.push({ ts: U.nowISO(), text: 'Dati azzerati. Istantanea precedente: ' + (snap || 'nessuna') });
      persist('reset');
      emit({ type: 'replace' });
      return snap;
    }

    function storageInfo() {
      let bytes = 0;
      for (const k of adapter.keys()) {
        if (k.startsWith('studyos.')) bytes += (adapter.getItem(k) || '').length * 2;
      }
      return { bytes, adapter: adapter.name, lastError };
    }

    /** Un'altra scheda ha salvato: ricarichiamo per non sovrascrivere i suoi dati. */
    function reloadFromStorage() {
      try {
        const s = readMain();
        if (s) {
          state = migrate(s, dev);
          emit({ type: 'external' });
        }
      } catch (e) { /* ignora */ }
    }

    return {
      SCHEMA, KEY,
      get state() { return state; },
      deviceId: dev,
      load, update, subscribe: (fn) => (listeners.add(fn), () => listeners.delete(fn)),
      exportBackup, markBackup, inspectBackup, importReplace, importMerge,
      listSnapshots, restoreSnapshot, snapshot, resetAll, storageInfo, reloadFromStorage,
      get lastError() { return lastError; },
    };
  }

  SOS.storeFactory = { createStore, memoryAdapter, localAdapter, merge, validateState, defaultState, SCHEMA, KEY, SNAP_PREFIX };
})();
