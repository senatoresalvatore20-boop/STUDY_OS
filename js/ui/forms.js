/*
 * STUDY OS – finestre di inserimento:
 *  - registro di un'attività (stato, tempo, comprensione, difficoltà, note, argomenti, esercizi);
 *  - modifica del piano (sposta, modifica, togli, aggiungi);
 *  - registrazione di un ripasso.
 * Le bozze del registro vengono salvate mentre scrivi, così un'interruzione non fa perdere nulla.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = () => SOS.ui;
  const E = () => SOS.engine;
  const store = () => SOS.app.store;
  const DRAFT = 'studyos.draft.';

  function topicOptions(subject, selected = []) {
    const groups = U.groupBy(SOS.PLAN.topics.filter((t) => !subject || t.subject === subject), (t) => t.subject + ' · ' + t.group);
    return Object.entries(groups).map(([g, ts]) => '<optgroup label="' + U.esc(g) + '">' +
      ts.map((t) => '<option value="' + t.id + '"' + (selected.includes(t.id) ? ' selected' : '') + '>' + U.esc(t.name) + '</option>').join('') + '</optgroup>').join('');
  }

  // =====================================================================
  // Registro di un'attività
  // =====================================================================
  function defaultCompletedOn(a) {
    const today = U.todayISO();
    return today < a.date ? today : a.date;
  }

  /** Cambio rapido dello stato dai pulsanti della card. */
  async function quickStatus(actId, status) {
    const s = store().state;
    const a = E().effective(s).byId[actId];
    if (!a) return;
    const prev = E().logOf(s, actId);
    if (status === 'partial' && (!prev || prev.status !== 'partial')) {
      openLog(actId, { status: 'partial' });
      return;
    }
    if (prev && prev.status === status) return;
    if (prev) {
      const ok = await ui().confirmDialog('Lo stato registrato di <b>' + U.esc(a.title) + '</b> è “' + E().STATUS_LABEL[prev.status] +
        '”. Vuoi cambiarlo in “' + E().STATUS_LABEL[status] + '”?<br><span class="muted small">Gli altri dati della registrazione restano invariati.</span>', { ok: 'Cambia stato' });
      if (!ok) return;
    }
    const now = U.nowISO();
    store().update((st) => {
      const base = prev ? U.clone(prev) : { createdAt: now, completedOn: defaultCompletedOn(a), understanding: null, difficulties: '', notes: '', toReview: [], toReviewText: '', failedExercises: '' };
      base.status = status;
      if (!prev || base.minutes == null) base.minutes = status === 'done' ? U.blockMinutes(a) : 0;
      if (status === 'not_done') base.minutes = prev ? base.minutes : 0;
      base.updatedAt = now;
      delete base.deleted;
      st.logs[actId] = base;
    }, 'Registro: ' + a.date + ' ' + a.title + ' → ' + E().STATUS_LABEL[status]);
    ui().toast(E().STATUS_LABEL[status] + ' · ' + a.title.slice(0, 40), 'ok');
  }

  function openLog(actId, preset = {}) {
    const s = store().state;
    const a = E().effective(s).byId[actId];
    if (!a) return ui().toast('Attività non trovata.', 'error');
    const saved = E().logOf(s, actId);
    let draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT + actId) || 'null'); } catch (e) { draft = null; }
    const useDraft = draft && (!saved || (draft.savedAt || '') > (saved.updatedAt || ''));
    const f = Object.assign({
      status: null, completedOn: defaultCompletedOn(a), minutes: null, understanding: null, difficulties: '', notes: '',
      toReview: [], toReviewText: '', failedExercises: '',
    }, saved ? U.clone(saved) : {}, useDraft ? draft.form : {}, preset);
    if (f.minutes == null && f.status === 'done') f.minutes = U.blockMinutes(a);
    const planned = U.blockMinutes(a);
    const chipTopics = [...new Set([...(a.topics || []), ...(f.toReview || [])])];
    let dirty = !!useDraft || !!preset.status;

    // ----- Simulazione: voto e resoconto si inseriscono qui, nel registro dell'attività -----
    const SIM = SOS.sim;
    const isSim = a.kind === 'simulazione';
    const sim = isSim ? SIM.forActivity(s, actId) : null;
    const simBusy = sim && (sim.status === 'running' || sim.status === 'paused');
    if (isSim && !simBusy) {
      const g = (sim && sim.grade) || {}, rv = (sim && sim.review) || {};
      f.sim = Object.assign({
        score: g.score != null ? String(g.score) : '', lode: !!g.lode, trace: sim ? sim.trace || '' : (a.traces || []).map((t) => t.id.split('-').reverse().join('/')).join(', '),
        errorType: g.errorType || '', text: rv.text || '',
        per: ['Es.1', 'Es.2'].map((lab) => { const p = (g.perExercise || []).find((x) => x.label === lab); return p ? p.score : ''; }),
      }, (useDraft && draft.form.sim) || {});
    }
    const simSection = !isSim ? '' : simBusy
      ? '<div class="callout info small" style="margin-bottom:12px">Simulazione in corso: voto e resoconto si inseriscono qui dopo la consegna. <a href="#/sim/timer">Apri il timer</a></div>'
      : (() => {
        const rv = (sim && sim.review) || {};
        const times = sim ? SIM.exerciseTimes(sim) : [];
        const claudeBits = [];
        if (rv.understanding) claudeBits.push('comprensione <b>' + rv.understanding + '/5</b>');
        if ((rv.problemTopics || []).length) claudeBits.push('argomenti problematici: ' + rv.problemTopics.map((id) => U.esc((E().topicsById[id] || { name: id }).name)).join(', '));
        if (rv.strengths) claudeBits.push('punti forti: ' + U.esc(rv.strengths));
        return '<fieldset class="card" style="margin:0 0 14px;padding:12px 14px"><legend class="small" style="font-weight:650;padding:0 6px">Simulazione: voto e resoconto</legend>' +
          '<p class="small muted" style="margin-bottom:8px">' + (sim
            ? (sim.imported ? 'Tempo registrato' : 'Tempo cronometrato') + ': <b>' + U.fmtMin(sim.actualMin) + '</b>' + (sim.endReason === 'scadenza' ? ' (a scadenza)' : '') +
              (times.length ? ' · ' + times.map((m, i) => 'Es.' + (i + 1) + ' ' + m + ' min').join(', ') : '') + ' · ' + SIM.STATUS_LABEL[sim.status]
            : 'Non cronometrata con l’app: salvando il voto la registro con il tempo effettivo indicato sotto.') + '</p>' +
          '<div class="row" style="align-items:flex-end;gap:10px">' +
          '<div class="field" style="margin:0"><label for="f-score">Voto (0–30)</label><input type="number" id="f-score" min="0" max="30" step="0.5" value="' + U.esc(f.sim.score) + '" style="width:110px;font-size:18px;font-weight:700"></div>' +
          '<label class="row tight" style="margin-bottom:10px"><input type="checkbox" id="f-lode"' + (f.sim.lode ? ' checked' : '') + (Number(f.sim.score) === 30 ? '' : ' disabled') + '> e lode</label>' +
          f.sim.per.map((v, i) => '<div class="field" style="margin:0"><label for="f-ex' + (i + 1) + '">Es.' + (i + 1) + '</label><input type="text" id="f-ex' + (i + 1) + '" value="' + U.esc(v) + '" placeholder="punti" style="width:90px"></div>').join('') +
          '</div>' +
          '<div class="grid g2" style="gap:0 12px;margin-top:10px"><div class="field"><label for="f-trace">Traccia svolta</label><input type="text" id="f-trace" value="' + U.esc(f.sim.trace) + '"></div>' +
          '<div class="field"><label for="f-err">Errore principale</label><select id="f-err"><option value="">—</option>' +
          Object.entries(SIM.ERROR_TYPES).map(([k, v]) => '<option value="' + k + '"' + (f.sim.errorType === k ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></div></div>' +
          '<div class="field"><label for="f-simtext">Resoconto di Claude</label><textarea id="f-simtext" rows="4" placeholder="Incolla qui il resoconto della correzione">' + U.esc(f.sim.text) + '</textarea>' +
          (claudeBits.length ? '<span class="hint">Dal resoconto di Claude: ' + claudeBits.join(' · ') + '</span>' : '') + '</div>' +
          '<button type="button" class="btn sm" data-claude>' + ui().icon('upload') + 'Incolla la risposta completa di Claude (JSON)</button></fieldset>';
      })();

    const body =
      '<div class="row tight" style="margin-bottom:12px">' + ui().subjChip(a.subject) + '<span class="chip">' + ui().kindLabel(a.kind) + '</span>' +
      '<span class="chip outline">' + U.fmtDate(a.date) + ' · ' + ui().timeLabel(a) + '</span>' + (planned ? '<span class="chip outline">previste ' + U.fmtMin(planned) + '</span>' : '') + '</div>' +
      (a.detail ? '<p class="muted small">' + U.esc(a.detail) + '</p>' : '') +
      (useDraft ? '<div class="callout warn small" style="margin-bottom:12px">Ho ripristinato una bozza non salvata del ' + U.fmtStamp(draft.savedAt) + '. <button class="btn sm ghost" data-discard>Scarta bozza</button></div>' : '') +
      simSection +
      '<div class="field"><span class="label">Stato</span><div class="seg" data-status>' +
      ['done', 'partial', 'not_done'].map((k) => '<button type="button" data-v="' + k + '" class="' + (f.status === k ? 'on' : '') + '">' + E().STATUS_LABEL[k] + '</button>').join('') + '</div></div>' +
      '<div class="grid g2" style="gap:0 16px">' +
      '<div class="field"><label for="f-done">Svolta il</label><input type="date" id="f-done" value="' + U.esc(f.completedOn || '') + '"><span class="hint">Se diversa dalla data prevista, l’attività conta come recuperata.</span></div>' +
      '<div class="field"><label>Tempo effettivo</label><div class="inline-inputs"><input type="number" id="f-h" min="0" max="16" step="1" value="' + (f.minutes != null ? Math.floor(f.minutes / 60) : '') + '" aria-label="ore"> h ' +
      '<input type="number" id="f-m" min="0" max="59" step="5" value="' + (f.minutes != null ? f.minutes % 60 : '') + '" aria-label="minuti"> min</div>' +
      (planned ? '<span class="hint">Previsto dal piano: ' + U.fmtMin(planned) + ' <button type="button" class="btn sm ghost" data-fillplanned>usa</button></span>' : '<span class="hint">Il piano non indica la durata.</span>') + '</div>' +
      '</div>' +
      '<div class="field"><span class="label">Livello di comprensione</span><div class="rating" data-rating>' +
      [1, 2, 3, 4, 5].map((n) => '<button type="button" data-v="' + n + '" class="' + (f.understanding === n ? 'on' : '') + '">' + n + '</button>').join('') +
      '</div><span class="hint">1 = non capito · 3 = capito con incertezze · 5 = so spiegarlo e rifarlo da solo</span></div>' +
      '<div class="field"><label for="f-diff">Difficoltà incontrate</label><textarea id="f-diff">' + U.esc(f.difficulties) + '</textarea></div>' +
      '<div class="field"><label for="f-notes">Note personali</label><textarea id="f-notes">' + U.esc(f.notes) + '</textarea></div>' +
      '<div class="field"><span class="label">Argomenti da riprendere</span><div class="row tight" data-topics>' +
      chipTopics.map((id) => topicToggle(id, f.toReview.includes(id))).join('') + '</div>' +
      '<div class="inline-inputs" style="margin-top:8px"><select id="f-addtopic" style="flex:1"><option value="">+ aggiungi un argomento…</option>' + topicOptions(a.subject) + '</select></div>' +
      '<input type="text" id="f-revtext" style="margin-top:8px" placeholder="Altro da riprendere (testo libero)" value="' + U.esc(f.toReviewText) + '"></div>' +
      '<div class="field"><label for="f-failed">Esercizi non riusciti</label><textarea id="f-failed" placeholder="Uno per riga, es. Es.2 del 05/09/2023 – reazione in O">' + U.esc(f.failedExercises) + '</textarea></div>';

    const foot = (saved ? '<button class="btn danger left" data-del>Elimina registrazione</button>' : '') +
      '<button class="btn" data-cancel>Annulla</button><button class="btn primary" data-save>Salva</button>';

    const close = ui().modal({
      title: U.esc(a.title), body, foot,
      beforeClose: async () => {
        if (!dirty) return true;
        return ui().confirmDialog('Hai modifiche non salvate. La bozza resta conservata e la ritroverai riaprendo l’attività. Chiudere?', { ok: 'Chiudi' });
      },
      onMount(el, doClose, tryClose) {
        const $ = (q) => el.querySelector(q);
        const read = () => {
          const h = $('#f-h').value, m = $('#f-m').value;
          f.minutes = h === '' && m === '' ? null : (Number(h) || 0) * 60 + (Number(m) || 0);
          f.completedOn = $('#f-done').value;
          f.difficulties = $('#f-diff').value;
          f.notes = $('#f-notes').value;
          f.toReviewText = $('#f-revtext').value;
          f.failedExercises = $('#f-failed').value;
          if (f.sim && $('#f-score')) {
            f.sim.score = $('#f-score').value.trim();
            f.sim.lode = $('#f-lode').checked;
            f.sim.per = [$('#f-ex1').value, $('#f-ex2').value];
            f.sim.trace = $('#f-trace').value;
            f.sim.errorType = $('#f-err').value;
            f.sim.text = $('#f-simtext').value;
          }
        };
        let finished = false; // dopo Salva/Elimina/Scarta la bozza ritardata non va più scritta
        const saveDraft = U.debounce(() => {
          if (finished) return;
          read();
          try { localStorage.setItem(DRAFT + actId, JSON.stringify({ savedAt: U.nowISO(), form: f })); } catch (e) { /* ignora */ }
        }, 250);
        const touch = () => { dirty = true; saveDraft(); };
        el.querySelectorAll('input, textarea, select').forEach((i) => i.addEventListener('input', touch));
        if ($('#f-score')) {
          $('#f-score').addEventListener('input', () => {
            const v = Number($('#f-score').value.replace(',', '.'));
            $('#f-lode').disabled = v !== 30; if (v !== 30) $('#f-lode').checked = false;
          });
          $('#f-lode').addEventListener('change', touch);
          $('[data-claude]').addEventListener('click', () => {
            // Quello che hai già scritto resta nella bozza; i dati di Claude, se più recenti, hanno la precedenza.
            if (dirty) { read(); try { localStorage.setItem(DRAFT + actId, JSON.stringify({ savedAt: U.nowISO(), form: f })); } catch (e) { /* ignora */ } }
            finished = true;
            doClose();
            SOS.claudeUI.openImport(a.date);
          });
        }
        $('[data-status]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          f.status = b.dataset.v;
          el.querySelectorAll('[data-status] button').forEach((x) => x.classList.toggle('on', x === b));
          if (f.status === 'done' && $('#f-h').value === '' && $('#f-m').value === '' && planned) {
            $('#f-h').value = Math.floor(planned / 60); $('#f-m').value = planned % 60;
          }
          touch();
        });
        $('[data-rating]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          const v = Number(b.dataset.v);
          f.understanding = f.understanding === v ? null : v;
          el.querySelectorAll('[data-rating] button').forEach((x) => x.classList.toggle('on', Number(x.dataset.v) === f.understanding));
          touch();
        });
        const fp = $('[data-fillplanned]');
        if (fp) fp.addEventListener('click', () => { $('#f-h').value = Math.floor(planned / 60); $('#f-m').value = planned % 60; touch(); });
        $('[data-topics]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          const id = b.dataset.id;
          f.toReview = f.toReview.includes(id) ? f.toReview.filter((x) => x !== id) : f.toReview.concat(id);
          b.classList.toggle('selected'); b.classList.toggle('info');
          touch();
        });
        $('#f-addtopic').addEventListener('change', (e) => {
          const id = e.target.value; if (!id) return;
          if (!f.toReview.includes(id)) f.toReview.push(id);
          if (!el.querySelector('[data-topics] [data-id="' + id + '"]')) $('[data-topics]').insertAdjacentHTML('beforeend', topicToggle(id, true));
          e.target.value = '';
          touch();
        });
        const dis = $('[data-discard]');
        if (dis) dis.addEventListener('click', () => { finished = true; localStorage.removeItem(DRAFT + actId); dirty = false; doClose(); openLog(actId); });
        $('[data-cancel]').addEventListener('click', tryClose);
        $('[data-save]').addEventListener('click', async () => {
          read();
          if (!f.status) return ui().toast('Scegli lo stato dell’attività.', 'error');
          if (f.minutes != null && (f.minutes < 0 || f.minutes > 24 * 60)) return ui().toast('Tempo non valido.', 'error');
          if (!U.isISODate(f.completedOn)) return ui().toast('Data di svolgimento non valida.', 'error');
          const sv = f.sim && $('#f-score') ? f.sim : null;
          const scoreN = sv && sv.score !== '' ? Number(sv.score.replace(',', '.')) : null;
          if (scoreN != null && (!Number.isFinite(scoreN) || scoreN < 0 || scoreN > 30)) return ui().toast('Il voto deve essere un numero da 0 a 30.', 'error');
          const cur = sim ? SIM.byId(store().state, sim.id) : null;
          if (cur && cur.status === 'graded' && scoreN != null && (scoreN !== SIM.scoreOf(cur) || !!sv.lode !== !!cur.grade.lode) &&
            !(await ui().confirmDialog('Sostituire il voto già salvato (' + U.esc(SIM.scoreLabel(cur)) + ') con ' + String(scoreN).replace('.', ',') + (sv.lode ? ' e lode' : '') + '?', { ok: 'Sostituisci' }))) return;
          const now = U.nowISO();
          const rec = {
            status: f.status, completedOn: f.completedOn, minutes: f.minutes == null ? (f.status === 'not_done' ? 0 : null) : f.minutes,
            understanding: f.understanding, difficulties: f.difficulties.trim(), notes: f.notes.trim(), toReview: f.toReview,
            toReviewText: f.toReviewText.trim(), failedExercises: f.failedExercises.trim(), createdAt: saved ? saved.createdAt : now, updatedAt: now,
          };
          if (saved && saved.simulationId) rec.simulationId = saved.simulationId;
          if (saved && saved.source) rec.source = saved.source;
          const ok = store().update((st) => { st.logs[actId] = rec; }, 'Registro salvato: ' + a.date + ' ' + a.title);
          if (ok && sv && (scoreN != null || sv.text.trim() || sv.errorType || sv.per.some((x) => x.trim()))) {
            // Simulazione non cronometrata: la registro adesso, con il tempo effettivo del registro
            let simId = cur ? cur.id : null;
            if (!simId) {
              const rec2 = SIM.manualRecord({ activityId: actId, date: f.completedOn || a.date, title: a.title, trace: sv.trace, subject: a.subject,
                minutes: f.minutes, start: a.start, plannedMin: planned });
              store().update((st) => { st.simulations.push(rec2); if (st.logs[actId]) st.logs[actId].simulationId = rec2.id; }, 'Simulazione registrata dal registro: ' + a.title);
              simId = rec2.id;
            }
            const per = sv.per.map((v, i) => ({ label: 'Es.' + (i + 1), score: v }));
            if (scoreN != null) SIM.grade(store(), simId, { score: scoreN, lode: sv.lode, perExercise: per, trace: sv.trace, errorType: sv.errorType,
              notes: (cur && cur.grade && cur.grade.notes) || '' });
            const prevText = ((cur && cur.review) || {}).text || '';
            if (sv.text.trim() !== prevText) SIM.setReview(store(), simId, { text: sv.text.trim() });
          }
          if (ok) {
            finished = true;
            localStorage.removeItem(DRAFT + actId);
            dirty = false;
            doClose();
            ui().toast('Registrazione salvata', 'ok');
          } else ui().toast('Salvataggio non riuscito: esporta subito un backup dalla sezione Dati.', 'error');
        });
        const del = $('[data-del]');
        if (del) del.addEventListener('click', async () => {
          const ok = await ui().confirmDialog('Eliminare la registrazione di <b>' + U.esc(a.title) + '</b>? Stato, tempo, note e argomenti di questa attività verranno rimossi. L’istantanea automatica di oggi conserva comunque la versione precedente.', { danger: true, ok: 'Elimina' });
          if (!ok) return;
          store().update((st) => { st.logs[actId] = { deleted: true, updatedAt: U.nowISO() }; }, 'Registro eliminato: ' + a.date + ' ' + a.title);
          finished = true;
          localStorage.removeItem(DRAFT + actId);
          dirty = false;
          doClose();
          ui().toast('Registrazione eliminata');
        });
      },
    });
    return close;
  }
  function topicToggle(id, on) {
    const t = E().topicsById[id];
    if (!t) return '';
    return '<button type="button" class="chip ' + (on ? 'info selected' : 'outline') + '" data-id="' + id + '" title="' + U.esc(t.name) + '">' + U.esc(ui().shortTopic(t)) + '</button>';
  }

  // =====================================================================
  // Modifiche al piano
  // =====================================================================
  function openPlanEdit(actId) {
    const s = store().state;
    const eff = E().effective(s);
    const a = eff.byId[actId];
    if (!a) return;
    const mods = s.modifications.filter((m) => m.activityId === actId || (m.activity && m.activity.id === actId));
    const orig = E().originalById[actId];
    const body =
      '<div class="callout info small" style="margin-bottom:14px">Il piano originale non viene toccato: ogni cambiamento è una modifica registrata, visibile nel confronto e disattivabile dalla sezione Piano.</div>' +
      (orig ? '<p class="small muted">Originale: ' + U.fmtDate(orig.date) + ' · ' + ui().timeLabel(orig) + ' · ' + U.esc(orig.title) + '</p>' : '<p class="small muted">Attività aggiunta con una modifica.</p>') +
      '<div class="seg" data-tab style="margin-bottom:16px"><button class="on" data-v="move">Sposta</button><button data-v="edit">Modifica</button><button data-v="cancel">Togli dal piano</button></div>' +
      '<div data-pane="move"><div class="grid g3" style="gap:0 12px">' +
      '<div class="field"><label>Nuova data</label><input type="date" id="m-date" value="' + a.date + '"></div>' +
      '<div class="field"><label>Inizio</label><input type="time" id="m-start" value="' + (a.start || '') + '"></div>' +
      '<div class="field"><label>Fine</label><input type="time" id="m-end" value="' + (a.end || '') + '"></div></div>' +
      '<p class="hint small faint">Lascia vuoti gli orari per un’attività senza orario.</p></div>' +
      '<div data-pane="edit" hidden>' +
      '<div class="field"><label>Titolo</label><input type="text" id="e-title" value="' + U.esc(a.title) + '"></div>' +
      '<div class="field"><label>Dettaglio</label><textarea id="e-detail">' + U.esc(a.detail || '') + '</textarea></div>' +
      '<div class="grid g3" style="gap:0 12px"><div class="field"><label>Inizio</label><input type="time" id="e-start" value="' + (a.start || '') + '"></div>' +
      '<div class="field"><label>Fine</label><input type="time" id="e-end" value="' + (a.end || '') + '"></div>' +
      '<div class="field"><label>Durata (min) se senza orario</label><input type="number" id="e-dur" min="0" step="5" value="' + (a.start ? '' : a.durationMin == null ? '' : a.durationMin) + '"></div></div>' +
      '<div class="field"><label>Argomenti</label><select id="e-topics" multiple size="6">' + topicOptions(a.subject, a.topics || []) + '</select><span class="hint">Ctrl/⌘ + clic per sceglierne più di uno.</span></div></div>' +
      '<div data-pane="cancel" hidden><div class="callout warn small">L’attività sparirà dal piano effettivo ma resterà nel confronto con l’originale. Una registrazione già fatta non viene cancellata.</div></div>' +
      '<div class="field" style="margin-top:14px"><label>Motivo (facoltativo)</label><input type="text" id="m-reason" placeholder="es. recupero dopo la giornata saltata"></div>' +
      (mods.length ? '<h4 style="margin-top:8px">Modifiche già registrate</h4><div class="list">' + mods.map((m) =>
        '<div class="item small"><div style="flex:1">' + U.esc(E().describeMod(m)) + (m.revertedAt ? ' <span class="chip">annullata</span>' : '') + '</div></div>').join('') + '</div>' : '');
    ui().modal({
      title: 'Modifica la pianificazione', body,
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" data-apply>Applica modifica</button>',
      onMount(el, close) {
        let tab = 'move';
        const $ = (q) => el.querySelector(q);
        $('[data-tab]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          tab = b.dataset.v;
          el.querySelectorAll('[data-tab] button').forEach((x) => x.classList.toggle('on', x === b));
          el.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== tab; });
        });
        $('[data-apply]').addEventListener('click', async () => {
          const reason = $('#m-reason').value.trim();
          let mod;
          if (tab === 'move') {
            const date = $('#m-date').value, st = $('#m-start').value || null, en = $('#m-end').value || null;
            if (!U.isISODate(date)) return ui().toast('Data non valida.', 'error');
            if ((st && !en) || (!st && en) || (st && en && en <= st)) return ui().toast('Orario non valido: indica inizio e fine, oppure nessuno dei due.', 'error');
            if (date === a.date && st === a.start && en === a.end) return ui().toast('Nessun cambiamento.', 'error');
            mod = { type: 'move', activityId: actId, toDate: date, start: st, end: en };
            if (!st && a.start) mod.durationMin = U.blockMinutes(a);
          } else if (tab === 'edit') {
            const fields = {};
            const t = $('#e-title').value.trim(), d = $('#e-detail').value.trim(), st = $('#e-start').value || null, en = $('#e-end').value || null;
            const dur = $('#e-dur').value === '' ? null : Number($('#e-dur').value);
            const tops = [...$('#e-topics').selectedOptions].map((o) => o.value);
            if (!t) return ui().toast('Il titolo non può essere vuoto.', 'error');
            if ((st && !en) || (!st && en) || (st && en && en <= st)) return ui().toast('Orario non valido.', 'error');
            if (t !== a.title) fields.title = t;
            if (d !== (a.detail || '')) fields.detail = d;
            if (st !== (a.start || null) || en !== (a.end || null)) { fields.start = st; fields.end = en; }
            if (!st && dur !== (a.durationMin == null ? null : a.durationMin)) fields.durationMin = dur;
            if (JSON.stringify(tops) !== JSON.stringify(a.topics || [])) fields.topics = tops;
            if (!Object.keys(fields).length) return ui().toast('Nessun cambiamento.', 'error');
            mod = { type: 'edit', activityId: actId, fields };
          } else {
            const ok = await ui().confirmDialog('Togliere <b>' + U.esc(a.title) + '</b> dal piano effettivo? Potrai annullare la modifica dalla sezione Piano.', { ok: 'Togli dal piano', danger: true });
            if (!ok) return;
            mod = { type: 'cancel', activityId: actId };
          }
          const res = E().addModification(store(), mod, reason);
          if (!res.ok) return ui().toast(res.error || 'Modifica non salvata.', 'error');
          close();
          ui().toast('Modifica registrata', 'ok');
        });
      },
    });
  }

  function openAddActivity(date) {
    const body =
      '<div class="callout info small" style="margin-bottom:14px">L’attività viene aggiunta al piano modificato, non all’originale.</div>' +
      '<div class="grid g3" style="gap:0 12px"><div class="field"><label>Data</label><input type="date" id="a-date" value="' + date + '"></div>' +
      '<div class="field"><label>Inizio</label><input type="time" id="a-start"></div><div class="field"><label>Fine</label><input type="time" id="a-end"></div></div>' +
      '<div class="grid g3" style="gap:0 12px"><div class="field"><label>Materia</label><select id="a-subj">' + SOS.PLAN.subjects.map((s) => '<option value="' + s.id + '">' + s.name + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Tipo</label><select id="a-kind">' + Object.entries(SOS.PLAN.kinds).map(([k, v]) => '<option value="' + k + '">' + v + '</option>').join('') + '</select></div>' +
      '<div class="field"><label>Durata (min) se senza orario</label><input type="number" id="a-dur" min="0" step="5"></div></div>' +
      '<div class="field"><label>Titolo</label><input type="text" id="a-title"></div>' +
      '<div class="field"><label>Dettaglio</label><textarea id="a-detail"></textarea></div>' +
      '<div class="field"><label>Argomenti</label><select id="a-topics" multiple size="6">' + topicOptions('MR') + '</select></div>' +
      '<div class="field"><label>Motivo (facoltativo)</label><input type="text" id="a-reason"></div>';
    ui().modal({
      title: 'Aggiungi un’attività', body,
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" data-add>Aggiungi</button>',
      onMount(el, close) {
        const $ = (q) => el.querySelector(q);
        $('#a-subj').addEventListener('change', () => { $('#a-topics').innerHTML = topicOptions($('#a-subj').value); });
        $('[data-add]').addEventListener('click', () => {
          const d = $('#a-date').value, st = $('#a-start').value || null, en = $('#a-end').value || null, title = $('#a-title').value.trim();
          if (!U.isISODate(d)) return ui().toast('Data non valida.', 'error');
          if (!title) return ui().toast('Scrivi un titolo.', 'error');
          if ((st && !en) || (!st && en) || (st && en && en <= st)) return ui().toast('Orario non valido.', 'error');
          const dur = $('#a-dur').value === '' ? null : Number($('#a-dur').value);
          const activity = {
            id: 'add-' + U.uid(), date: d, start: st, end: en, durationMin: st ? undefined : dur, timeNote: st ? undefined : 'orario libero',
            subject: $('#a-subj').value, kind: $('#a-kind').value, title, detail: $('#a-detail').value.trim(),
            topics: [...$('#a-topics').selectedOptions].map((o) => o.value),
          };
          const res = E().addModification(store(), { type: 'add', activity: JSON.parse(JSON.stringify(activity)) }, $('#a-reason').value.trim());
          if (!res.ok) return ui().toast(res.error, 'error');
          close();
          ui().toast('Attività aggiunta', 'ok');
        });
      },
    });
  }

  // =====================================================================
  // Ripasso
  // =====================================================================
  function openReview(topicId) {
    const t = E().topicsById[topicId];
    let q = null;
    ui().modal({
      title: 'Ripasso: ' + U.esc(t.name),
      body: '<div class="field"><span class="label">Com’è andato?</span><div class="rating" data-rating>' + [1, 2, 3, 4, 5].map((n) => '<button type="button" data-v="' + n + '">' + n + '</button>').join('') + '</div>' +
        '<span class="hint">1–2: torna al primo intervallo · 3: resta allo stesso · 4–5: passa all’intervallo successivo</span></div>' +
        '<div class="grid g2" style="gap:0 12px"><div class="field"><label>Data</label><input type="date" id="r-date" value="' + U.todayISO() + '"></div>' +
        '<div class="field"><label>Minuti</label><input type="number" id="r-min" min="0" step="5"></div></div>' +
        '<div class="field"><label>Nota</label><textarea id="r-note"></textarea></div>',
      foot: '<button class="btn" data-close>Annulla</button><button class="btn primary" data-save>Registra ripasso</button>',
      onMount(el, close) {
        el.querySelector('[data-rating]').addEventListener('click', (e) => {
          const b = e.target.closest('button'); if (!b) return;
          q = Number(b.dataset.v);
          el.querySelectorAll('[data-rating] button').forEach((x) => x.classList.toggle('on', x === b));
        });
        el.querySelector('[data-save]').addEventListener('click', () => {
          if (!q) return ui().toast('Indica com’è andato il ripasso (1–5).', 'error');
          const d = el.querySelector('#r-date').value;
          if (!U.isISODate(d)) return ui().toast('Data non valida.', 'error');
          SOS.review.recordReview(store(), topicId, q, el.querySelector('#r-min').value, el.querySelector('#r-note').value.trim(), d);
          close();
          ui().toast('Ripasso registrato', 'ok');
        });
      },
    });
  }

  SOS.forms = { openLog, quickStatus, openPlanEdit, openAddActivity, openReview, topicOptions };
})();
