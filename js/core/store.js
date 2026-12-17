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
      meta: { lastBackupAt: null, lastSnapshotDay: null },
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
    for (const k of ['logs', 'topicState', 'drawings', 'verifications', 'traces']) {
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
