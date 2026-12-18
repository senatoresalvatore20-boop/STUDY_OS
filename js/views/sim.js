/*
 * STUDY OS – interfaccia delle simulazioni d'esame.
 *  - SOS.simUI: avvio, voto, timer globale (controllo ogni secondo e al ritorno sulla pagina),
 *    suono e avvisi, blocchi riusati da registro giornaliero, dashboard e calendario.
 *  - SOS.views.sim: storico (#/sim) e schermata del timer (#/sim/timer).
 * Il tempo si calcola sempre dagli orari salvati (vedi core/sim.js), mai da un contatore in memoria.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  const SIM = () => SOS.sim;
  const store = () => SOS.app.store;

  // ---------- suono ----------
  // Safari (iPad) permette l'audio solo dopo un tocco: lo "sblocchiamo" al primo tocco e al tasto Avvia.
  const Sound = {
    ctx: null,
    unlock() {
      try {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        if (!this.ctx) this.ctx = new C();
        if (this.ctx.state === 'suspended') this.ctx.resume();
        const b = this.ctx.createBuffer(1, 1, 22050), src = this.ctx.createBufferSource();
        src.buffer = b; src.connect(this.ctx.destination); src.start(0);
      } catch (e) { /* audio non disponibile */ }
    },
    ready() { return !!this.ctx && this.ctx.state === 'running'; },
    beep(times, freq) {
      if (!this.ctx) return;
      try {
        const t0 = this.ctx.currentTime + 0.03;
        for (let i = 0; i < times; i++) {
          const o = this.ctx.createOscillator(), g = this.ctx.createGain(), t = t0 + i * 0.38;
          o.type = 'sine'; o.frequency.value = freq;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.45, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
          o.connect(g); g.connect(this.ctx.destination);
          o.start(t); o.stop(t + 0.3);
        }
      } catch (e) { /* ignora */ }
    },
  };
  document.addEventListener('pointerdown', () => Sound.unlock(), { passive: true });

  // ---------- avvisi ----------
  function showAlert(kind, sim) {
    const S = SIM();
    let msg;
    if (kind === 'end') msg = 'Tempo scaduto. Simulazione chiusa e registrata con ' + sim.actualMin + ' minuti: ora è da correggere.';
    else {
      const left = Math.max(1, Math.ceil(S.remainingMs(S.byId(store().state, sim.id) || sim) / 60000));
      msg = (left >= kind ? 'Mancano ' + kind : 'Mancano ' + left) + ' minuti alla fine della simulazione.';
    }
    Sound.beep(kind === 'end' ? 5 : kind === 10 ? 3 : 2, kind === 'end' ? 660 : 880);
    if (navigator.vibrate) navigator.vibrate(kind === 'end' ? [400, 200, 400, 200, 400] : [300, 150, 300]);
    document.querySelectorAll('.sim-alert').forEach((x) => x.remove());
    const el = document.createElement('div');
    el.className = 'sim-alert' + (kind === 'end' ? ' end' : '');
    el.setAttribute('role', 'alert');
    el.innerHTML = ui.icon('clock', 'width="26" height="26"') + '<span>' + U.esc(msg) + '</span><button class="btn sm">OK</button>';
    el.querySelector('button').addEventListener('click', () => el.remove());
    document.body.appendChild(el);
  }

  // ---------- timer globale ----------
  let wakeLock = null;
  const onTimerPage = () => /^#\/sim\/timer/.test(location.hash);
  function syncWakeLock(running) {
    // Tiene lo schermo acceso sulla pagina del timer (Safari 16.4+, Chrome, Edge).
    const want = running && onTimerPage() && document.visibilityState === 'visible';
    if (want && !wakeLock && navigator.wakeLock) {
      wakeLock = 'pending';
      navigator.wakeLock.request('screen').then((l) => { wakeLock = l; l.addEventListener('release', () => { wakeLock = null; }); }).catch(() => { wakeLock = null; });
    } else if (!want && wakeLock && wakeLock !== 'pending') {
      wakeLock.release().catch(() => {});
      wakeLock = null;
    }
  }

  /** Aggiorna gli orologi visibili senza ridisegnare la pagina. */
  function paintClocks() {
    const S = SIM(), st = store().state;
    document.querySelectorAll('[data-simclock]').forEach((el) => {
      const s = S.byId(st, el.dataset.simclock);
      if (!s) return;
      const rem = S.remainingMs(s);
      el.textContent = S.fmtClock(rem);
      el.classList.toggle('paused', s.status === 'paused');
      el.classList.toggle('danger', s.status === 'running' && rem <= 10 * 60000);
      el.classList.toggle('warn', s.status === 'running' && rem > 10 * 60000 && rem <= 30 * 60000);
    });
    document.querySelectorAll('[data-simelapsed]').forEach((el) => {
      const s = S.byId(st, el.dataset.simelapsed);
      if (s) el.textContent = S.fmtClock(S.elapsedMs(s));
    });
    document.querySelectorAll('[data-simbar]').forEach((el) => {
      const s = S.byId(st, el.dataset.simbar);
      if (s) el.style.width = U.clamp((S.elapsedMs(s) / (s.durationMin * 60000)) * 100, 0, 100) + '%';
    });
  }

  let baseTitle = null;
  function tick() {
    const S = SIM();
    if (!S || !SOS.app || !store().state) return;
    const res = S.check(store());
    if (res.alert) showAlert(res.alert, res.expired || res.sim);
    if (res.expired && document.visibilityState === 'visible') goToLog(res.expired);
    const a = S.active(store().state);
    paintClocks();
    if (baseTitle === null || !/^⏱/.test(document.title)) baseTitle = document.title;
    document.title = a ? '⏱ ' + S.fmtClock(S.remainingMs(a)) + (a.status === 'paused' ? ' (interrotta)' : '') + ' · STUDY OS' : baseTitle;
    syncWakeLock(a && a.status === 'running');
  }
  function init() {
    setInterval(tick, 1000);
    // Al ritorno sulla pagina (schermo sbloccato, scheda riattivata) il controllo è immediato.
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); });
    window.addEventListener('pageshow', tick);
    window.addEventListener('focus', tick);
    tick();
  }

  // ---------- blocchi riusati dalle altre viste ----------
  const statusChip = (s) => '<span class="chip ' + s.status + '">' + SIM().STATUS_LABEL[s.status] + (s.status === 'graded' ? ' · ' + U.esc(SIM().scoreLabel(s)) : '') + '</span>';
  /** Pulsante Start o stato della simulazione, per le attività di tipo "simulazione". */
  function actBlock(state, a) {
    if (a.kind !== 'simulazione') return '';
    const S = SIM(), s = S.forActivity(state, a.id);
    if (!s) return '<button class="btn sm primary" data-simstart="' + U.esc(a.id) + '" title="Avvia il cronometro della simulazione">' + ui.icon('clock') + 'Start</button>';
    if (s.status === 'running' || s.status === 'paused') {
      return '<a class="btn sm primary" href="#/sim/timer">' + ui.icon('clock') + '<span data-simclock="' + s.id + '">' + S.fmtClock(S.remainingMs(s)) + '</span></a>' + statusChip(s);
    }
    if (s.status === 'to_grade') return statusChip(s) + '<button class="btn sm" data-simgrade="' + s.id + '">' + ui.icon('edit') + 'Inserisci voto</button>';
    return statusChip(s) + '<a class="btn sm ghost" href="#/sim">Storico</a>';
  }
  function bind(el) {
    el.querySelectorAll('[data-simstart]').forEach((b) => b.addEventListener('click', () => openStart(b.dataset.simstart)));
    el.querySelectorAll('[data-simgrade]').forEach((b) => b.addEventListener('click', () => openGrade(b.dataset.simgrade)));
  }

  // ---------- avvio ----------
  const traceLabel = (t) => t.id.split('-').reverse().join('/') + (t.part && t.part !== 'completa' ? ' (' + t.part + ')' : '');
  function openStart(actId) {
    const S = SIM(), st = store().state;
    if (S.active(st)) { ui.toast('C’è già una simulazione in corso.', 'error'); SOS.app.go('#/sim/timer'); return; }
    const a = actId ? SOS.engine.effective(st).byId[actId] : null;
    const def = st.settings.simDefaultMin || S.DEFAULT_MIN;
    const planned = a ? U.blockMinutes(a) : 0;
    const presets = [[def, U.fmtMin(def) + ' (predefinita)']];
    if (planned && planned !== def) presets.push([planned, U.fmtMin(planned) + ' (come nel piano)']);
    if (def !== 60 && planned !== 60) presets.push([60, '1 h (un esercizio)']);
    const traces = SOS.engine.TRACES.map((t) => t.label);
    ui.modal({
      title: 'Avvia simulazione',
      body: (a ? '<p class="small muted" style="margin-bottom:10px">' + U.fmtDate(a.date, { long: true }) + ' · ' + ui.timeLabel(a) + '</p>' : '') +
        '<div class="field"><label for="s-title">Prova</label><input type="text" id="s-title" value="' + U.esc(a ? a.title : 'Simulazione libera') + '"></div>' +
        '<div class="field"><label for="s-trace">Traccia (data o nome dell’appello)</label><input type="text" id="s-trace" list="s-traces" value="' + U.esc(a ? (a.traces || []).map(traceLabel).join(', ') : '') + '" placeholder="es. 10/01/2024">' +
        '<datalist id="s-traces">' + traces.map((t) => '<option value="' + t + '">').join('') + '</datalist></div>' +
        '<div class="field"><label>Durata</label><div class="seg" data-pre>' + presets.map((p, i) => '<button type="button" data-v="' + p[0] + '" class="' + (i === 0 ? 'on' : '') + '">' + p[1] + '</button>').join('') + '</div>' +
        '<div class="row tight" style="margin-top:8px"><input type="number" id="s-min" min="5" max="600" step="5" value="' + def + '" style="width:110px"><span class="small muted">minuti</span></div></div>' +
        '<div class="callout info small">Il tempo parte quando premi <b>Avvia</b> e si calcola dall’orario di inizio: resta giusto anche se chiudi la pagina o blocchi lo schermo. ' +
        'Non c’è pausa: se devi fermarti usa <b>Interrompi</b> e la prova risulterà “con interruzioni”. Avvisi a 30 e 10 minuti dalla fine e alla scadenza.</div>',
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" data-go>' + ui.icon('clock') + 'Avvia</button>',
      onMount(el, close) {
        const min = el.querySelector('#s-min');
        el.querySelector('[data-pre]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          min.value = b.dataset.v;
          el.querySelectorAll('[data-pre] button').forEach((x) => x.classList.toggle('on', x === b));
        });
        min.addEventListener('input', () => el.querySelectorAll('[data-pre] button').forEach((x) => x.classList.toggle('on', x.dataset.v === min.value)));
        el.querySelector('[data-go]').addEventListener('click', () => {
          Sound.unlock();
          const res = S.start(store(), { activityId: actId || null, title: el.querySelector('#s-title').value, trace: el.querySelector('#s-trace').value,
            subject: a ? a.subject : 'MR', durationMin: Number(min.value) });
          if (!res.ok) return ui.toast(res.error, 'error');
          close();
          SOS.app.go('#/sim/timer');
        });
      },
    });
  }

  /**
   * Fine della prova: si va dritti al registro dell'attività del piano, dove si inseriscono voto,
   * punteggi, errore e resoconto di Claude. Le simulazioni libere (senza attività) usano la finestra del voto.
   */
  function goToLog(sim) {
    const a = sim.activityId ? SOS.engine.effective(store().state).byId[sim.activityId] : null;
    if (a) SOS.app.go('#/day/' + a.date + '/' + encodeURIComponent(a.id));
    else if (sim.status === 'to_grade') { SOS.app.go('#/sim/timer'); openGrade(sim.id); }
    else SOS.app.go('#/sim/timer');
  }

  // ---------- voto ----------
  function openGrade(id) {
    const S = SIM(), s = S.byId(store().state, id);
    if (!s) return;
    if (s.activityId && SOS.engine.effective(store().state).byId[s.activityId]) return goToLog(s);
    const g = s.grade || {};
    const times = S.exerciseTimes(s);
    const nEx = Math.max(2, times.length, (g.perExercise || []).length);
    const perVal = (i) => { const p = (g.perExercise || []).find((x) => x.label === 'Es.' + (i + 1)); return p ? p.score : ''; };
    ui.modal({
      title: 'Voto della simulazione',
      body: '<p class="small muted" style="margin-bottom:10px">' + U.esc(s.title) + ' · ' + U.fmtDate(s.date, { long: true }) + ' · tempo ' + U.fmtMin(s.actualMin) +
        (times.length ? ' (' + times.map((m, i) => 'Es.' + (i + 1) + ' ' + m + ' min').join(', ') + ')' : '') + '</p>' +
        '<div class="row" style="align-items:flex-end"><div class="field" style="margin:0"><label for="g-score">Voto totale (0–30)</label><input type="number" id="g-score" min="0" max="30" step="0.5" value="' + (g.score != null ? g.score : '') + '" style="width:120px;font-size:20px;font-weight:700"></div>' +
        '<label class="row tight" style="margin-bottom:10px"><input type="checkbox" id="g-lode"' + (g.lode ? ' checked' : '') + (g.score === 30 ? '' : ' disabled') + '> e lode</label></div>' +
        '<div class="field" style="margin-top:12px"><label>Punteggio per esercizio (facoltativo)</label><div class="row tight">' +
        Array.from({ length: nEx }, (_, i) => '<input type="text" data-ex="' + (i + 1) + '" placeholder="Es.' + (i + 1) + '" value="' + U.esc(perVal(i)) + '" style="width:110px">').join('') + '</div></div>' +
        '<div class="field"><label for="g-trace">Traccia svolta</label><input type="text" id="g-trace" list="g-traces" value="' + U.esc(s.trace || '') + '">' +
        '<datalist id="g-traces">' + SOS.engine.TRACES.map((t) => '<option value="' + t.label + '">').join('') + '</datalist></div>' +
        '<div class="field"><label for="g-err">Tipo di errore principale</label><select id="g-err"><option value="">—</option>' +
        Object.entries(S.ERROR_TYPES).map(([k, v]) => '<option value="' + k + '"' + (g.errorType === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></div>' +
        '<div class="field"><label for="g-notes">Note</label><textarea id="g-notes" rows="3">' + U.esc(g.notes || '') + '</textarea></div>',
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" data-save>Salva voto</button>',
      onMount(el, close) {
        const score = el.querySelector('#g-score'), lode = el.querySelector('#g-lode');
        score.addEventListener('input', () => { const v = Number(score.value.replace(',', '.')); lode.disabled = v !== 30; if (v !== 30) lode.checked = false; });
        el.querySelector('[data-save]').addEventListener('click', async () => {
          const data = {
            score: score.value, lode: lode.checked, trace: el.querySelector('#g-trace').value, errorType: el.querySelector('#g-err').value, notes: el.querySelector('#g-notes').value,
            perExercise: [...el.querySelectorAll('[data-ex]')].map((i) => ({ label: 'Es.' + i.dataset.ex, score: i.value })),
          };
          if (s.status === 'graded' && !(await ui.confirmDialog('Sostituire il voto già salvato (' + U.esc(S.scoreLabel(s)) + ') con quello nuovo?', { ok: 'Sostituisci' }))) return;
          const res = S.grade(store(), id, data);
          if (!res.ok) return ui.toast(res.error, 'error');
          close();
          ui.toast('Voto salvato: simulazione corretta', 'ok');
        });
      },
    });
  }

  // ---------- grafico ----------
  function chartSpec(state, height) {
    const S = SIM();
    const done = S.finished(state);
    const goal = state.settings.simGoal;
    const tMax = Math.max(180, Math.ceil(Math.max(0, ...done.map((s) => Math.max(s.actualMin || 0, s.durationMin))) / 30) * 30);
    const series = [
      { key: 't', name: 'Tempo effettivo (min, asse sinistro)', color: 'var(--simA)' },
      { key: 'v', name: 'Voto (asse destro)', color: 'var(--simB)' },
      { key: 'm', name: 'Media mobile del tempo (ultime 3)', color: 'var(--simA)', dash: true },
      { key: 'r', name: 'Sufficienza 18', color: 'var(--done)', dash: true },
    ];
    if (goal != null) series.push({ key: 'g', name: 'Obiettivo ' + String(goal).replace('.', ','), color: 'var(--primary)', dash: true });
    return {
      title: 'Simulazioni: tempo e voto', height: height || 300, tMax, goal, series, empty: 'Il grafico compare dopo la prima simulazione consegnata.',
      points: done.map((s) => {
        const times = S.exerciseTimes(s);
        return {
          label: U.fmtDate(s.date, { noWeekday: true }), time: s.actualMin, score: S.scoreOf(s), scoreLabel: s.grade && s.grade.lode ? '30L' : null,
          tip: '<b>' + U.fmtDate(s.date, { long: true }) + '</b><br>' + U.esc(s.trace ? 'Traccia ' + s.trace : s.title) +
            '<br>Tempo: ' + U.fmtMin(s.actualMin) + ' su ' + U.fmtMin(s.durationMin) + (s.endReason === 'scadenza' ? ' (a scadenza)' : ' (consegnata)') +
            (s.interrupted ? '<br>Con interruzioni (' + S.pausesMin(s) + ' min)' : '') +
            (times.length ? '<br>Esercizi: ' + times.map((m, i) => 'Es.' + (i + 1) + ' ' + m + '′').join(' · ') : '') +
            '<br>Voto: ' + (S.scoreOf(s) != null ? U.esc(S.scoreLabel(s)) : 'da correggere') +
            (s.grade && s.grade.perExercise && s.grade.perExercise.length ? ' (' + s.grade.perExercise.map((p) => U.esc(p.label + ' ' + p.score)).join(', ') + ')' : '') +
            (s.grade && s.grade.errorType ? '<br>Errore principale: ' + S.ERROR_TYPES[s.grade.errorType] : '') +
            (s.grade && s.grade.notes ? '<br>' + U.esc(s.grade.notes.slice(0, 120)) : ''),
        };
      }),
    };
  }

  function summaryKpis(state) {
    const S = SIM(), z = S.summary(state);
    const k = (label, value, sub) => '<div class="card kpi"><span class="label">' + label + '</span><span class="value">' + value + '</span>' + (sub ? '<span class="sub">' + sub + '</span>' : '') + '</div>';
    return '<div class="grid g5">' +
      k('Simulazioni svolte', z.count, z.toGrade ? '<span style="color:var(--partial);font-weight:650">' + z.toGrade + ' da correggere</span>' : 'tutte corrette') +
      k('Tempo medio', z.avgMin != null ? U.fmtMin(z.avgMin) : '—') +
      k('Voto medio', z.avgScore != null ? (Math.round(z.avgScore * 10) / 10).toLocaleString('it-IT') + '<small> /30</small>' : '—') +
      k('Ultimo voto', z.last ? U.esc(S.scoreLabel(z.last)) : '—', z.last ? U.fmtDate(z.last.date) : '') +
      k('Miglior voto', z.best ? U.esc(S.scoreLabel(z.best)) : '—', z.best ? U.fmtDate(z.best.date) : '') + '</div>';
  }

  // ---------- andamento (dai voti e dai resoconti di Claude) ----------
  const fmt1 = (v) => (Math.round(v * 10) / 10).toLocaleString('it-IT');
  function understandingSpec(state) {
    const done = SIM().finished(state).filter((s) => s.review && s.review.understanding);
    return {
      title: 'Comprensione secondo Claude', height: 200, yMin: 1, yMax: 5, yFmt: (v) => fmt1(v),
      labels: done.map((s) => U.fmtDate(s.date, { noWeekday: true })),
      tipTitle: (i) => U.fmtDate(done[i].date, { long: true }) + (done[i].trace ? ' · ' + U.esc(done[i].trace) : ''),
      series: [{ key: 'u', name: 'Comprensione (1–5)', color: 'var(--simB)', values: done.map((s) => s.review.understanding) }],
    };
  }
  function progressCard(state) {
    const S = SIM(), C = SOS.claude;
    const tr = C.scoreTrend(state);
    const probs = C.problemTopics(state).slice(0, 8);
    const withReview = S.finished(state).filter((s) => s.review && (s.review.text || s.review.understanding));
    const last = withReview[withReview.length - 1];
    const arrow = tr ? (tr.dir === 'up' ? '▲ in miglioramento' : tr.dir === 'down' ? '▼ in peggioramento' : '■ stabile') : '';
    const color = tr ? (tr.dir === 'up' ? 'var(--done)' : tr.dir === 'down' ? 'var(--notdone)' : 'var(--muted)') : '';
    let h = '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Andamento</h2><span class="small muted">voti, comprensione e argomenti dai resoconti di Claude</span></div>';
    h += '<p style="margin-bottom:12px">' + (tr
      ? (tr.k === 1 ? 'Ultimo voto: <b>' + fmt1(tr.last) + '</b> (' + (tr.kPrev === 1 ? 'prima ' : 'media delle ' + tr.kPrev + ' precedenti ') + fmt1(tr.prev) + ')'
        : 'Media delle ultime 3: <b>' + fmt1(tr.last) + '</b> (le ' + tr.kPrev + ' precedenti: ' + fmt1(tr.prev) + ')') +
        ' · <b style="color:' + color + '">' + arrow + ' (' + (tr.delta > 0 ? '+' : '') + fmt1(tr.delta) + ')</b>'
      : '<span class="muted">La tendenza del voto compare dalla seconda simulazione corretta.</span>') + '</p>';
    h += '<div class="grid g2" style="align-items:start"><div><h4>Comprensione nel tempo</h4>' +
      (withReview.some((s) => s.review.understanding) ? '<div id="sim-underst"></div>' : ui.emptyState('Compare quando Claude dà il giudizio di comprensione di una simulazione.')) + '</div>' +
      '<div><h4>Argomenti più problematici</h4>' + SOS.charts.hbars({
        items: probs.map((p) => ({ label: (SOS.engine.topicsById[p.id] || { name: p.id }).name, value: p.count, valueLabel: p.count + (p.count === 1 ? ' volta' : ' volte') + ' · ultima ' + U.fmtDate(p.last), color: 'var(--partial)' })),
        empty: 'Compaiono quando Claude indica gli argomenti problematici di una simulazione.',
      }) + '</div></div>';
    if (last && last.review.text) {
      h += '<div class="callout info" style="margin-top:14px"><b>Ultimo resoconto di Claude</b> · ' + U.fmtDate(last.date, { long: true }) + (last.trace ? ' · traccia ' + U.esc(last.trace) : '') +
        '<div style="margin-top:6px;white-space:pre-wrap">' + U.esc(last.review.text) + '</div>' +
        (last.review.strengths ? '<div class="small" style="margin-top:6px"><b>Punti forti:</b> ' + U.esc(last.review.strengths) + '</div>' : '') + '</div>';
    }
    return h + '</div>';
  }
  function openReview(id) {
    const S = SIM(), s = S.byId(store().state, id);
    if (!s || !s.review) return;
    const r = s.review;
    ui.modal({
      title: 'Resoconto · ' + U.fmtDate(s.date, { long: true }),
      body: '<p class="small muted">' + U.esc(s.trace ? 'Traccia ' + s.trace : s.title) + ' · voto ' + U.esc(S.scoreLabel(s)) +
        (s.grade && s.grade.perExercise.length ? ' (' + s.grade.perExercise.map((p) => U.esc(p.label + ' ' + p.score)).join(', ') + ')' : '') +
        (s.grade && s.grade.errorType ? ' · errore: ' + S.ERROR_TYPES[s.grade.errorType] : '') + '</p>' +
        (r.text ? '<div style="white-space:pre-wrap;margin-top:10px">' + U.esc(r.text) + '</div>' : '') +
        (r.strengths ? '<p style="margin-top:10px"><b>Punti forti:</b> ' + U.esc(r.strengths) + '</p>' : '') +
        (r.understanding ? '<p style="margin-top:6px"><b>Comprensione:</b> ' + r.understanding + '/5</p>' : '') +
        ((r.problemTopics || []).length ? '<p style="margin-top:6px"><b>Argomenti problematici:</b> ' + r.problemTopics.map((t) => U.esc((SOS.engine.topicsById[t] || { name: t }).name)).join(', ') + '</p>' : '') +
        (r.problemText ? '<p class="small faint">' + U.esc(r.problemText) + '</p>' : ''),
      foot: '<button class="btn primary" data-close>Chiudi</button>',
    });
  }

  // ---------- schermata del timer ----------
  function renderTimer(el) {
    const S = SIM(), st = store().state, s = S.active(st);
    if (!s) {
      const last = S.finished(st).slice(-1)[0];
      el.innerHTML = '<div class="card" style="max-width:720px;margin:0 auto;text-align:center">' +
        (last ? '<h2>Ultima simulazione</h2><p class="muted" style="margin-top:6px">' + U.esc(last.title) + ' · ' + U.fmtDate(last.date, { long: true }) + '</p>' +
          '<div class="sim-mini" style="margin:14px 0">' + U.fmtMin(last.actualMin) + '</div><p>' + (last.endReason === 'scadenza' ? 'Chiusa a scadenza.' : 'Consegnata in anticipo.') + ' ' + statusChip(last) + '</p>' +
          '<div class="sim-actions">' + (last.status === 'to_grade' ? '<button class="btn primary" data-simgrade="' + last.id + '">' + ui.icon('edit') + 'Inserisci voto</button>' : '') +
          '<a class="btn" href="#/sim">Storico delle simulazioni</a></div>'
          : ui.emptyState('Nessuna simulazione in corso.') + '<a class="btn" href="#/sim">Storico delle simulazioni</a>') + '</div>';
      bind(el);
      return;
    }
    const paused = s.status === 'paused';
    const dl = S.deadline(s);
    const times = S.exerciseTimes(Object.assign({}, s, { actualMin: null }));
    el.innerHTML = '<div class="card" style="max-width:860px;margin:0 auto">' +
      '<div class="row tight" style="justify-content:center">' + statusChip(s) + ui.subjChip(s.subject) + (s.interrupted ? '<span class="chip warn">con interruzioni</span>' : '') + '</div>' +
      '<h2 style="text-align:center;margin-top:10px">' + U.esc(s.title) + '</h2>' +
      (s.trace ? '<p class="sim-sub" style="margin-top:4px">Traccia ' + U.esc(s.trace) + '</p>' : '') +
      '<div class="sim-clock" data-simclock="' + s.id + '" aria-live="off">' + S.fmtClock(S.remainingMs(s)) + '</div>' +
      '<p class="sim-sub">' + (paused ? '<b>Interrotta</b>: il tempo è fermo finché non riprendi.' : 'tempo rimanente · fine prevista alle <b>' + S.fmtTime(dl) + '</b>') + '</p>' +
      '<div class="bar" style="margin:18px 0 8px"><span data-simbar="' + s.id + '" style="width:0%"></span></div>' +
      '<p class="sim-sub">Trascorso <b data-simelapsed="' + s.id + '">' + S.fmtClock(S.elapsedMs(s)) + '</b> su ' + U.fmtMin(s.durationMin) + ' · iniziata alle ' + S.fmtTime(Date.parse(s.startedAt)) + '</p>' +
      (times.length ? '<p class="sim-sub" style="margin-top:8px">' + times.map((m, i) => 'Es.' + (i + 1) + ': <b>' + m + ' min</b>').join(' · ') + '</p>' : '') +
      '<div class="sim-actions">' +
      (paused ? '<button class="btn primary" data-resume>' + ui.icon('clock') + 'Riprendi</button>'
        : '<button class="btn" data-lap>' + ui.icon('check') + 'Esercizio finito</button><button class="btn primary" data-submit>' + ui.icon('upload') + 'Consegna</button>') +
      '</div>' +
      '<div class="row" style="justify-content:center;margin-top:16px;gap:8px">' +
      (paused ? '<button class="btn sm" data-submit>Consegna</button>' : '<button class="btn sm ghost" data-pause>Interrompi…</button>') +
      '<button class="btn sm ghost" data-abort>Annulla la prova…</button></div>' +
      (!Sound.ready() ? '<p class="small faint" style="text-align:center;margin-top:12px">Tocca un punto qualsiasi della pagina per attivare il suono degli avvisi.</p>' : '') +
      '</div>';
    paintClocks();
    const $ = (q) => el.querySelector(q);
    if ($('[data-lap]')) $('[data-lap]').addEventListener('click', () => {
      const sec = S.lap(store(), s.id);
      if (sec != null) ui.toast('Esercizio ' + S.byId(store().state, s.id).laps.length + ' finito a ' + S.fmtClock(sec * 1000), 'ok');
    });
    el.querySelectorAll('[data-submit]').forEach((b) => b.addEventListener('click', async () => {
      const mins = Math.max(1, Math.round(S.elapsedMs(s) / 60000));
      if (!(await ui.confirmDialog('Consegnare adesso? Il tempo effettivo registrato sarà <b>' + U.fmtMin(Math.min(mins, s.durationMin)) + '</b>. La simulazione passerà a “Da correggere”.', { ok: 'Consegna', cancel: 'Continua la prova' }))) return;
      const done = S.finish(store(), s.id, 'consegna');
      if (done) { ui.toast('Consegnata: ' + U.fmtMin(done.actualMin) + '. Inserisci voto e resoconto nel registro.', 'ok'); goToLog(done); }
    }));
    if ($('[data-pause]')) $('[data-pause]').addEventListener('click', async () => {
      if (!(await ui.confirmDialog('Interrompere la prova? Il tempo si ferma finché non premi Riprendi, l’interruzione viene registrata e la simulazione risulterà <b>con interruzioni</b>.', { ok: 'Interrompi', cancel: 'Continua' }))) return;
      S.pause(store(), s.id);
    });
    if ($('[data-resume]')) $('[data-resume]').addEventListener('click', () => S.resume(store(), s.id));
    $('[data-abort]').addEventListener('click', async () => {
      if (!(await ui.confirmDialog('Annullare la prova in corso? Verrà eliminata e non comparirà nello storico (se l’attività del piano non era registrata, resta da registrare).', { danger: true, ok: 'Annulla la prova', cancel: 'Indietro' }))) return;
      S.remove(store(), s.id);
      ui.toast('Prova annullata');
    });
  }

  // ---------- registro tracce svolte (core/tracelog.js) ----------
  function registryCard(st) {
    const TL = SOS.tracelog;
    const reg = Object.values(TL.registry(st)).sort((a, b) => a.id.localeCompare(b.id));
    const cell = (x) => !x ? '<span class="faint">—</span>'
      : '<span class="chip ' + (x.status === 'svolto' ? 'done' : x.status === 'iniziato' ? 'partial' : 'warn') + '" title="' + U.esc(x.from) + '">' + TL.STATUS_LABEL[x.status] + '</span>';
    const toConfirm = reg.filter((r) => [r.es1, r.es2].some((x) => x && x.status === 'da_confermare'));
    let h = '<details class="acc" style="margin-top:16px"><summary><b>Registro tracce svolte</b> <span class="chip">' + reg.length + ' tracce</span>' +
      (toConfirm.length ? '<span class="chip warn">' + toConfirm.length + ' da confermare</span>' : '') + '</summary><div class="acc-body">' +
      '<p class="small muted">Regola: il piano non assegna mai una traccia o un esercizio che è già qui. Quando segni come completata un’attività con delle tracce, i suoi esercizi entrano nel registro da soli; quelli fatti fuori piano li aggiunge Claude dalla risposta di fine giornata.</p>' +
      '<div class="table-wrap"><table class="tbl"><thead><tr><th>Traccia</th><th>Es.1</th><th>Es.2</th><th>Note</th></tr></thead><tbody>' +
      reg.map((r) => '<tr><td class="mono">' + r.label + '</td><td>' + cell(r.es1) + '</td><td>' + cell(r.es2) + '</td><td class="small muted" style="max-width:320px">' + U.esc(r.note || '') + '</td></tr>').join('') +
      '</tbody></table></div>' +
      '<h4 style="margin-top:14px">Riserva</h4><p class="small muted">Le tracce 2023 sono finite. ' + TL.RESERVE.map((r) => U.esc(r.part + ' del ' + TL.label(r.id) + (r.note ? ' (' + r.note + ')' : ''))).join(' · ') + '.</p>' +
      '</div></details>';
    return h;
  }

  // ---------- tracce dello scritto (spostate qui dalla sezione Materie) ----------
  function tracesSection(st) {
    const E = SOS.engine;
    const eff = E.effective(st);
    const S = SIM();
    const traces = E.tracesOf(st);
    // voti delle simulazioni corrette sulla stessa traccia (es. "03/11/2021")
    const simScores = (label) => S.finished(st).filter((x) => x.trace && x.trace.includes(label) && S.scoreOf(x) != null).map((x) => S.scoreLabel(x));
    const used = traces.filter((t) => !t.removed);
    const doneCount = used.filter((t) => simScores(t.label).length || (st.traces[t.id] || {}).score).length;
    let h = '<details class="acc" style="margin-top:16px"><summary><b>Tracce dello scritto</b> <span class="chip">' + doneCount + ' / ' + used.length + ' con esito</span></summary><div class="acc-body">' +
      '<p class="small muted">' + U.esc(SOS.PLAN.traceGoal) + '</p>' +
      '<div class="table-wrap" style="margin:10px 0"><table class="tbl"><thead><tr><th>Gruppo</th><th class="num">Tracce</th><th>Uso</th></tr></thead><tbody>' +
      SOS.PLAN.traceGroups.map((g) => '<tr><td>' + g.label + '</td><td class="num">' + g.count + '</td><td>' + U.esc(g.use) + '</td></tr>').join('') + '</tbody></table></div>';
    h += '<div class="table-wrap"><table class="tbl"><thead><tr><th>Traccia</th><th>Uso nel piano</th><th>Voto / esito</th></tr></thead><tbody>';
    for (const t of traces) {
      const tr = st.traces[t.id] || {};
      const uses = t.uses.map((u) => {
        const a = eff.byId[u.activityId] || E.originalById[u.activityId];
        return '<a href="#/day/' + (a ? a.date : u.date) + '">' + U.fmtDate(a ? a.date : u.date) + '</a> · ' + U.esc(u.part) + ' ' + ui.statusChip(a ? E.statusOf(st, a) : 'future');
      });
      const sc = simScores(t.label);
      h += '<tr><td class="mono">' + t.label + '<div class="small faint">' + SOS.PLAN.traceGroups.find((g) => g.id === t.group).label + '</div></td>' +
        '<td class="small">' + (t.removed ? '<span class="faint">Non più nel piano (sostituita con una modifica)</span>' : uses.join('<br>')) + '</td>' +
        '<td>' + (sc.length ? '<div class="small"><b>' + sc.map(U.esc).join(' · ') + '</b> <span class="faint">simulazione</span></div>' : '') +
        '<input type="text" data-trace="' + t.id + '" value="' + U.esc(tr.score || '') + '" placeholder="es. Es.1 ok, Es.2 18/30" style="min-width:140px"></td></tr>';
    }
    h += '</tbody></table></div><p class="small faint" style="margin-top:8px">Il piano (con le tue modifiche) nomina ' + used.length + ' tracce su 65: le altre (soprattutto 2019–2023) sono riserva senza data assegnata. Il voto delle simulazioni compare da solo; il campo serve per le prove divise o per una nota.</p></div></details>';
    return h;
  }

  // ---------- storico ----------
  function renderHistory(el) {
    const S = SIM(), st = store().state;
    const act = S.active(st);
    const rows = S.list(st).filter((s) => s.status === 'to_grade' || s.status === 'graded').reverse();
    let h = '';
    if (act) {
      h += '<a class="callout info" href="#/sim/timer" style="display:flex;gap:14px;align-items:center;margin-bottom:16px;color:inherit;text-decoration:none">' +
        '<span class="sim-mini" data-simclock="' + act.id + '">' + S.fmtClock(S.remainingMs(act)) + '</span><span><b>' + U.esc(act.title) + '</b><br><span class="small">' +
        S.STATUS_LABEL[act.status] + ' · tocca per aprire il timer</span></span></a>';
    }
    h += '<div class="row" style="margin-bottom:16px"><button class="btn primary" data-new>' + ui.icon('clock') + 'Nuova simulazione libera</button>' +
      '<button class="btn" data-cimport title="Voto e resoconto della correzione fatta in chat con Claude">' + ui.icon('upload') + 'Incolla risposta di Claude</button><span class="spacer"></span>' +
      '<button class="btn" data-export>' + ui.icon('download') + 'Esporta JSON</button>' +
      '<label class="btn">' + ui.icon('upload') + 'Importa JSON<input type="file" id="sim-import" accept=".json,application/json" hidden></label></div>';
    h += summaryKpis(st);
    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Tempo e voto</h2><span class="spacer"></span>' +
      '<label class="small muted" for="sim-goal">Obiettivo di voto</label><input type="number" id="sim-goal" min="18" max="30" step="1" value="' + (st.settings.simGoal != null ? st.settings.simGoal : '') + '" placeholder="—" style="width:80px">' +
      '<label class="small muted" for="sim-def" style="margin-left:10px">Durata predefinita</label><input type="number" id="sim-def" min="5" max="600" step="5" value="' + (st.settings.simDefaultMin || S.DEFAULT_MIN) + '" style="width:90px"><span class="small muted">min</span></div>' +
      '<div id="sim-chart"></div></div>';
    h += progressCard(st);
    h += '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Storico</h2><span class="chip">' + rows.length + '</span></div>' +
      (rows.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Traccia</th><th class="num">Tempo</th><th>Tempi per esercizio</th><th class="num">Voto</th><th>Errore</th><th>Note</th><th></th></tr></thead><tbody>' +
        rows.map((s) => {
          const times = S.exerciseTimes(s);
          return '<tr><td style="white-space:nowrap">' + U.fmtDate(s.date) + '<div>' + statusChip(s) + '</div></td>' +
            '<td>' + U.esc(s.trace || '—') + '<div class="small faint">' + U.esc(s.title) + '</div></td>' +
            '<td class="num" style="white-space:nowrap">' + U.fmtMin(s.actualMin) + '<div class="small faint">su ' + U.fmtMin(s.durationMin) + (s.endReason === 'scadenza' ? ' · scadenza' : '') + '</div>' +
            (s.interrupted ? '<div class="small" style="color:var(--partial)">con interruzioni (' + S.pausesMin(s) + ' min)</div>' : '') + '</td>' +
            '<td class="small">' + (times.length ? times.map((m, i) => 'Es.' + (i + 1) + ' ' + m + '′').join('<br>') : '—') + '</td>' +
            '<td class="num"><b>' + U.esc(S.scoreLabel(s)) + '</b>' + (s.grade && s.grade.perExercise.length ? '<div class="small faint">' + s.grade.perExercise.map((p) => U.esc(p.label + ' ' + p.score)).join(' · ') + '</div>' : '') + '</td>' +
            '<td class="small">' + (s.grade && s.grade.errorType ? S.ERROR_TYPES[s.grade.errorType] : '—') + '</td>' +
            '<td class="small" style="max-width:260px">' + (s.review && s.review.text
              ? U.esc(s.review.text.slice(0, 140)) + (s.review.text.length > 140 ? '…' : '') + ' <button class="btn sm ghost" data-review="' + s.id + '">Leggi</button>'
              : U.esc((s.grade && s.grade.notes) || '')) + '</td>' +
            '<td style="white-space:nowrap"><button class="btn sm' + (s.status === 'to_grade' ? ' primary' : '') + '" data-simgrade="' + s.id + '">' + (s.status === 'to_grade' ? 'Inserisci voto' : s.activityId ? 'Registro' : 'Modifica') + '</button>' +
            '<button class="btn sm ghost" data-del="' + s.id + '" aria-label="Elimina">' + ui.icon('x') + '</button></td></tr>';
        }).join('') + '</tbody></table></div>' : ui.emptyState('Nessuna simulazione ancora. Usa Start sulle attività di simulazione nel registro del giorno, oppure “Nuova simulazione libera”.')) + '</div>';
    h += registryCard(st);
    h += tracesSection(st);
    el.innerHTML = h;
    SOS.charts.mount(el.querySelector('#sim-chart'), 'combo', chartSpec(st));
    const uc = el.querySelector('#sim-underst');
    if (uc) SOS.charts.mount(uc, 'lines', understandingSpec(st));
    el.querySelector('[data-cimport]').addEventListener('click', () => SOS.claudeUI.openImport(null));
    el.querySelectorAll('[data-review]').forEach((b) => b.addEventListener('click', () => openReview(b.dataset.review)));
    bind(el);
    paintClocks();
    el.querySelector('[data-new]').addEventListener('click', () => openStart(null));
    el.querySelector('[data-export]').addEventListener('click', () => {
      U.download('studyos-simulazioni_' + U.fileStamp() + '.json', JSON.stringify(S.exportData(store().state), null, 2))
        .then((ok) => { if (ok) ui.toast('Simulazioni esportate', 'ok'); });
    });
    el.querySelector('#sim-import').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      let obj;
      try { obj = JSON.parse(await U.readFile(f)); } catch (err) { return ui.toast('File non leggibile: non è un JSON valido.', 'error'); }
      const info = S.inspectImport(obj);
      if (!info.ok) return ui.toast(info.error, 'error');
      if (!(await ui.confirmDialog('Importare ' + info.count + ' simulazioni da <b>' + U.esc(f.name) + '</b>? Quelle nuove vengono aggiunte; per quelle già presenti resta la versione modificata più di recente. Prima viene salvata un’istantanea dei dati.', { ok: 'Importa' }))) return;
      try {
        const r = S.importData(store(), obj);
        ui.toast(r.added + ' aggiunte, ' + r.updated + ' aggiornate, ' + r.same + ' già presenti', 'ok');
      } catch (err) { ui.toast(err.message, 'error'); }
    });
    el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', async () => {
      const s = S.byId(store().state, b.dataset.del);
      if (!(await ui.confirmDialog('Eliminare la simulazione del ' + U.fmtDate(s.date) + ' (' + U.esc(s.trace || s.title) + ', voto ' + U.esc(S.scoreLabel(s)) + ')? Il registro dell’attività del piano non cambia.', { danger: true, ok: 'Elimina' }))) return;
      S.remove(store(), s.id);
    }));
    const setNum = (sel, key, min, max, label) => el.querySelector(sel).addEventListener('change', (e) => {
      const raw = e.target.value.trim();
      const v = raw === '' ? null : Number(raw);
      if (v != null && (!Number.isFinite(v) || v < min || v > max)) return ui.toast(label + ': valore non valido (' + min + '–' + max + ').', 'error');
      if (key === 'simDefaultMin' && v == null) return;
      store().update((x) => { x.settings[key] = v; x.settings.updatedAt = U.nowISO(); }, label + ': ' + (v == null ? 'nessuno' : v));
    });
    el.querySelectorAll('[data-trace]').forEach((i) => i.addEventListener('change', () => store().update((x) => {
      x.traces[i.dataset.trace] = Object.assign({}, x.traces[i.dataset.trace], { score: i.value.trim(), updatedAt: U.nowISO() });
    }, 'Traccia ' + i.dataset.trace + ': ' + i.value.trim())));
    setNum('#sim-goal', 'simGoal', 0, 30, 'Obiettivo di voto');
    setNum('#sim-def', 'simDefaultMin', 5, 600, 'Durata predefinita delle simulazioni');
  }

  SOS.simUI = { init, tick, actBlock, bind, openStart, openGrade, goToLog, chartSpec, summaryKpis, statusChip, Sound, showAlert };
  SOS.views = SOS.views || {};
  SOS.views.sim = {
    title: 'Simulazioni',
    render(el, params) { if (params[0] === 'timer') renderTimer(el); else renderHistory(el); },
  };
})();
