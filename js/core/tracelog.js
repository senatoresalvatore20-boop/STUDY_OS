/*
 * STUDY OS – Registro tracce svolte (Meccanica Razionale).
 *
 * Per ogni traccia (id AAAA-MM-GG) e per ogni esercizio (es1, es2) dice se è già stato fatto, così il
 * piano non assegna di nuovo una traccia o un esercizio già svolto (regola data dallo studente il 17/12/2026).
 *
 * Il registro è l'unione di:
 *  - state.doneTraces: voci salvate come dati { [traceId]: { es1, es2, note, updatedAt } } con stato
 *    'svolto' | 'iniziato' | 'da_confermare'. Le prime arrivano da SEED (elenco dato dallo studente il 17/12),
 *    aggiunto una volta sola da store.migrate; altre si aggiungono dalla risposta di Claude (tracce_svolte[]);
 *  - le attività del piano registrate come Completate (o Parziali → 'iniziato'): regola "quando segno un
 *    esercizio come svolto, aggiungilo al Registro", calcolata ogni volta, quindi sempre coerente col registro;
 *  - le simulazioni corrette.
 *
 * Parti delle tracce nel piano: 'completa' → Es.1 ed Es.2; 'Es.1…' → es1; 'Es.2…' → es2.
 * Le parti "solo cinematica" e "impostazione…" non bastano a dire che l'esercizio è svolto:
 * contano come 'iniziato'.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const E = () => SOS.engine;

  const SEED_ID = 'seed-2026-12-17';
  const STATUS_LABEL = { svolto: 'svolto', iniziato: 'iniziato, non finito', da_confermare: 'da confermare' };
  const RANK = { iniziato: 1, da_confermare: 2, svolto: 3 }; // a parità di traccia vince lo stato più "forte"

  /** Elenco del 17/12/2026 (spunte sul PDF delle prove, quaderni Notability, tutorato). */
  const SEED = {
    // Entrambi gli esercizi
    '2020-12-02': { es1: 'svolto', es2: 'svolto' },
    '2021-11-03': { es1: 'svolto', es2: 'svolto' },
    '2023-09-05': { es1: 'svolto', es2: 'svolto' },
    '2023-10-17': { es1: 'svolto', es2: 'svolto' },
    '2024-01-10': { es1: 'svolto', es2: 'svolto' },
    '2024-02-07': { es1: 'svolto', es2: 'svolto' },
    '2024-04-08': { es1: 'svolto', es2: 'svolto', note: 'Es.1 10/15 il 17/12 (fuori piano). Es.2 solo impostato, soluzione già vista: non usarlo come prova.' },
    '2024-07-11': { es1: 'svolto', es2: 'svolto', note: 'Fatta al tutorato.' },
    '2025-03-10': { es1: 'svolto', es2: 'svolto' },
    '2025-07-14': { es1: 'da_confermare', es2: 'da_confermare', note: 'Tutorato del 07/12: da confermare.' },
    '2025-09-08': { es1: 'svolto', es2: 'svolto', note: 'Es.1 il 17/12: 6/15, rifatto in parte (errori su distanza punto-retta e cos²+sin²=1).' },
    // Solo Es.1
    '2019-01-07': { es1: 'svolto' },
    '2019-06-19': { es1: 'svolto' },
    '2019-09-05': { es1: 'svolto' },
    '2019-11-27': { es1: 'svolto' },
    '2020-01-10': { es1: 'svolto' },
    '2020-10-15': { es1: 'svolto' },
    '2022-01-14': { es1: 'da_confermare' },
    '2022-03-22': { es1: 'svolto' },
    '2022-11-25': { es1: 'svolto' },
    '2023-03-15': { es1: 'svolto' },
    '2023-06-27': { es1: 'svolto', note: 'Es.1 il 17/12: 14/15, perso un punto per la notazione.' },
    '2026-06-18': { es1: 'svolto', note: 'Es.1 il 17/12: 7/15, rifatto 14/15.' },
    '2026-09-02': { es1: 'svolto' },
    '2026-10-09': { es1: 'svolto' },
    // Solo Es.2
    '2021-01-15': { es2: 'svolto' },
    '2021-02-16': { es2: 'svolto' },
    '2021-06-21': { es2: 'svolto' },
    '2022-04-27': { es2: 'da_confermare' },
    '2022-09-05': { es2: 'svolto' },
    '2023-11-09': { es2: 'svolto' },
    // Iniziato, non finito
    '2022-07-06': { es1: 'iniziato' },
  };

  /** Nuova riserva del 17/12/2026 (le tracce 2023 sono finite). */
  const RESERVE = [
    { id: '2022-01-14', part: 'Es.2', note: 'completo' },
    ...['2020-07-23', '2020-02-11', '2020-06-24', '2019-07-18', '2022-10-26', '2022-06-15', '2022-02-17', '2021-09-08', '2021-07-19'].map((id) => ({ id, part: 'Es.1' })),
  ];

  /** Stato iniziale delle voci (usato da store.defaultState e, una volta sola, da store.migrate). */
  function seedEntries(now) {
    const out = {};
    for (const [id, v] of Object.entries(SEED)) out[id] = Object.assign({ es1: null, es2: null, note: '' }, v, { source: SEED_ID, createdAt: now, updatedAt: now });
    return out;
  }

  const label = (id) => id.split('-').reverse().join('/');
  /** Da "GG/MM/AAAA" (o "AAAA-MM-GG") all'id della traccia; null se non è una data. */
  function idOf(s) {
    const t = String(s || '').trim();
    let m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) return t;
    m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : null;
  }
  /** Quali esercizi tocca una parte di traccia del piano, e se basta a dirli svolti. */
  function partInfo(part) {
    const p = String(part || 'completa').toLowerCase();
    const full = !/solo|impostazion/.test(p);
    if (p.startsWith('completa')) return { es: ['es1', 'es2'], full };
    if (p.startsWith('es.1')) return { es: ['es1'], full };
    if (p.startsWith('es.2')) return { es: ['es2'], full };
    return { es: [], full: false };
  }

  /**
   * Registro calcolato: { [traceId]: { id, label, es1: {status, from}, es2: {...}, note } }.
   * `excludeActivity`: ignora ciò che deriva da quell'attività (per controllare se è stata assegnata
   * una traccia già fatta prima, senza che l'attività "si segnali da sola").
   */
  function registry(state, excludeActivity) {
    const out = {};
    const put = (id, es, status, from) => {
      const r = out[id] || (out[id] = { id, label: label(id), es1: null, es2: null, note: '' });
      if (!r[es] || RANK[status] > RANK[r[es].status]) r[es] = { status, from };
    };
    for (const [id, v] of Object.entries(state.doneTraces || {})) {
      if (!v || v.deleted) continue;
      for (const es of ['es1', 'es2']) if (v[es]) put(id, es, v[es], v.source === SEED_ID ? 'registro del 17/12' : 'registro');
      if (v.note) (out[id] || (out[id] = { id, label: label(id), es1: null, es2: null, note: '' })).note = v.note;
    }
    const eff = E().effective(state);
    for (const a of eff.list) {
      if (a.subject !== 'MR' || a.id === excludeActivity || !(a.traces || []).length) continue;
      const l = E().logOf(state, a.id);
      if (!l || (l.status !== 'done' && l.status !== 'partial')) continue;
      for (const t of a.traces) {
        const pi = partInfo(t.part);
        for (const es of pi.es) put(t.id, es, l.status === 'done' && pi.full ? 'svolto' : 'iniziato', 'registro del ' + U.fmtDate(l.completedOn || a.date));
      }
    }
    for (const s of (SOS.sim ? SOS.sim.finished(state) : [])) {
      if (s.activityId === excludeActivity || SOS.sim.scoreOf(s) == null) continue;
      const a = s.activityId ? eff.byId[s.activityId] : null;
      const traces = a ? a.traces || [] : String(s.trace || '').split(/[,;]/).map((x) => ({ id: idOf(x.replace(/\(.*\)/, '')), part: 'completa' })).filter((x) => x.id);
      for (const t of traces) for (const es of partInfo(t.part).es) put(t.id, es, 'svolto', 'simulazione del ' + U.fmtDate(s.date));
    }
    return out;
  }

  /** Esercizi di un'attività del piano già presenti nel registro (regola 1: non riassegnarli). */
  function conflicts(state, act, reg) {
    const r = reg || registry(state, act.id);
    const out = [];
    for (const t of act.traces || []) {
      for (const es of partInfo(t.part).es) {
        const x = r[t.id] && r[t.id][es];
        if (x) out.push({ id: t.id, label: label(t.id), es: es === 'es1' ? 'Es.1' : 'Es.2', status: x.status });
      }
    }
    return out;
  }

  /** Aggiunge voci al registro (dalla risposta di Claude): [{ id, es: ['es1'|'es2'], status, note }]. */
  function addEntries(st, entries, now) {
    st.doneTraces = st.doneTraces || {};
    for (const e of entries) {
      const prev = st.doneTraces[e.id] && !st.doneTraces[e.id].deleted ? st.doneTraces[e.id] : null;
      const v = prev ? Object.assign({}, prev) : { es1: null, es2: null, note: '', createdAt: now };
      for (const es of e.es) if (!v[es] || RANK[e.status] >= RANK[v[es]]) v[es] = e.status;
      if (e.note) v.note = v.note && !v.note.includes(e.note) ? v.note + ' ' + e.note : e.note;
      v.source = 'claude';
      v.updatedAt = now;
      st.doneTraces[e.id] = v;
    }
  }

  SOS.tracelog = { SEED_ID, SEED, RESERVE, STATUS_LABEL, seedEntries, registry, conflicts, partInfo, idOf, label, addEntries };
})();
