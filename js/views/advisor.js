/* Vista "AI Study Advisor": report esportabile per Claude (JSON e testo) e storico dei report importati. */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const ui = SOS.ui;
  let from = null, to = null;

  function render(el) {
    const state = SOS.app.store.state;
    const today = U.todayISO();
    const S = SOS.PLAN.meta.start;
    if (!from) from = S;
    if (!to) to = today < S ? S : today > SOS.PLAN.meta.end ? SOS.PLAN.meta.end : today;
    const rep = SOS.report.build(state, { from, to, today });
    const md = SOS.report.toMarkdown(rep);
    const prev = (state.importedReports || []).filter((r) => !r.deleted).sort((a, b) => (b.generatedAt || '').localeCompare(a.generatedAt || ''));

    let h = '<div class="grid g2" style="align-items:start"><div class="stack">';
    h += '<div class="card"><div class="card-head"><h2>Report per Claude</h2></div>' +
      '<p class="small muted">Il report raccoglie attività svolte e non svolte, ore, comprensione, difficoltà, argomenti da recuperare e andamento delle materie. Esportalo in testo leggibile da incollare nella chat con Claude, oppure in JSON per conservarlo e reimportarlo.</p>' +
      '<div class="grid g2" style="gap:0 12px"><div class="field"><label>Dal</label><input type="date" id="r-from" value="' + from + '"></div><div class="field"><label>Al</label><input type="date" id="r-to" value="' + to + '"></div></div>' +
      '<div class="row tight"><button class="btn sm" data-preset="all">Tutto il piano</button><button class="btn sm" data-preset="7">Ultimi 7 giorni</button><button class="btn sm" data-preset="week">Settimana corrente</button></div>' +
      '<div class="row" style="margin-top:16px"><button class="btn primary" data-copy>' + ui.icon('copy') + 'Copia testo per Claude</button>' +
      '<button class="btn" data-md>' + ui.icon('download') + 'Scarica .md</button><button class="btn" data-json>' + ui.icon('download') + 'Scarica .json</button></div></div>';
    const t = rep.totals;
    h += '<div class="card"><div class="card-head"><h2>Riepilogo del periodo</h2></div><div class="grid g2">' +
      '<div class="kpi"><span class="label">Ore effettive</span><span class="value">' + t.actualHours.toLocaleString('it-IT') + '<small> / ' + t.plannedHoursToDate.toLocaleString('it-IT') + ' h</small></span></div>' +
      '<div class="kpi"><span class="label">Completamento</span><span class="value">' + t.completionToDate + '%</span></div></div>' +
      '<div class="row tight" style="margin-top:12px"><span class="chip done">' + t.done + ' completate</span><span class="chip partial">' + t.partial + ' parziali</span><span class="chip not_done">' + t.notDone + ' non completate</span><span class="chip unlogged">' + t.unlogged + ' da registrare</span></div>' +
      '<p class="small muted" style="margin-top:10px">' + rep.difficulties.length + ' difficoltà annotate · ' + rep.reviewQueue.length + ' argomenti in coda di ripasso · ' + t.recovered + ' recuperate · ' + t.skipped + ' saltate</p></div>';
    h += '<div class="card"><div class="card-head"><h2>Report precedenti</h2><span class="spacer"></span><label class="btn sm">' + ui.icon('upload') + 'Importa report<input type="file" id="r-import" accept=".json,application/json" multiple hidden></label></div>' +
      '<p class="small muted">Importa i report JSON già esportati per tenere la continuità delle analisi. I doppioni vengono riconosciuti e ignorati.</p>' +
      (prev.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>Report</th><th class="num">Ore</th><th class="num">Compl.</th><th class="num">Compr.</th><th></th></tr></thead><tbody>' +
        prev.map((r) => '<tr><td class="small">' + U.fmtStamp(r.generatedAt) + '<div class="faint">' + (r.range ? U.fmtDate(r.range.from) + ' – ' + U.fmtDate(r.range.to) : '') + '</div></td>' +
          '<td class="num">' + (r.totals.actualHours != null ? r.totals.actualHours : '—') + '</td><td class="num">' + (r.totals.completionToDate != null ? r.totals.completionToDate + '%' : '—') + '</td>' +
          '<td class="num">' + (r.totals.avgUnderstanding != null ? r.totals.avgUnderstanding : '—') + '</td>' +
          '<td><button class="btn sm ghost" data-delrep="' + r.id + '" aria-label="Rimuovi">' + ui.icon('x') + '</button></td></tr>').join('') + '</tbody></table></div>' +
        compareBlock(prev[0], rep) : ui.emptyState('Nessun report importato.')) + '</div>';
    h += '</div><div class="card"><div class="card-head"><h2>Anteprima del testo</h2></div><pre class="formula" style="white-space:pre-wrap;max-height:70vh;overflow:auto;font-size:12.5px">' + U.esc(md) + '</pre></div></div>';
    el.innerHTML = h;

    const $ = (q) => el.querySelector(q);
    $('#r-from').addEventListener('change', (e) => { if (U.isISODate(e.target.value)) { from = e.target.value; render(el); } });
    $('#r-to').addEventListener('change', (e) => { if (U.isISODate(e.target.value)) { to = e.target.value; render(el); } });
    el.querySelectorAll('[data-preset]').forEach((b) => b.addEventListener('click', () => {
      const p = b.dataset.preset, td = today < S ? S : today;
      if (p === 'all') { from = S; to = td > SOS.PLAN.meta.end ? SOS.PLAN.meta.end : td; }
      if (p === '7') { to = td; from = U.addDays(td, -6) < S ? S : U.addDays(td, -6); }
      if (p === 'week') { from = U.weekStart(td); to = U.addDays(from, 6); }
      render(el);
    }));
    $('[data-copy]').addEventListener('click', async () => ui.toast((await U.copyText(md)) ? 'Testo copiato: incollalo nella chat con Claude' : 'Copia non riuscita: usa “Scarica .md”', 'ok'));
    $('[data-md]').addEventListener('click', () => U.download('studyos-report_' + U.fileStamp() + '.md', md, 'text/markdown'));
    $('[data-json]').addEventListener('click', () => U.download('studyos-report_' + U.fileStamp() + '.json', JSON.stringify(rep, null, 2)));
    $('#r-import').addEventListener('change', async (e) => {
      let added = 0, dup = 0, bad = 0;
      for (const f of e.target.files) {
        try {
          const obj = JSON.parse(await U.readFile(f));
          if (!SOS.report.inspect(obj).ok) { bad++; continue; }
          if ((state.importedReports || []).some((r) => r.id === obj.id && !r.deleted)) { dup++; continue; }
          SOS.app.store.update((s) => { s.importedReports.push(SOS.report.digest(obj)); }, 'Report importato: ' + obj.id);
          added++;
        } catch (err) { bad++; }
      }
      ui.toast(added + ' importati' + (dup ? ', ' + dup + ' già presenti' : '') + (bad ? ', ' + bad + ' non validi' : ''), bad ? 'error' : 'ok');
    });
    el.querySelectorAll('[data-delrep]').forEach((b) => b.addEventListener('click', async () => {
      if (!(await ui.confirmDialog('Rimuovere questo report dallo storico? Il file JSON che hai salvato non viene toccato.', { danger: true, ok: 'Rimuovi' }))) return;
      SOS.app.store.update((s) => { const r = s.importedReports.find((x) => x.id === b.dataset.delrep); if (r) { r.deleted = true; r.updatedAt = U.nowISO(); } }, 'Report rimosso: ' + b.dataset.delrep);
    }));
  }

  function compareBlock(prev, rep) {
    const d = (a, b, unit = '') => {
      if (a == null || b == null) return '—';
      const x = Math.round((b - a) * 10) / 10;
      return (x > 0 ? '+' : '') + x.toLocaleString('it-IT') + unit;
    };
    return '<h4 style="margin-top:14px">Rispetto all’ultimo report (' + U.fmtStamp(prev.generatedAt) + ')</h4><div class="row tight" style="margin-top:6px">' +
      '<span class="chip outline">ore ' + d(prev.totals.actualHours, rep.totals.actualHours, ' h') + '</span>' +
      '<span class="chip outline">completamento ' + d(prev.totals.completionToDate, rep.totals.completionToDate, ' punti') + '</span>' +
      '<span class="chip outline">comprensione ' + d(prev.totals.avgUnderstanding, rep.totals.avgUnderstanding) + '</span></div>';
  }

  SOS.views = SOS.views || {};
  SOS.views.advisor = { title: 'AI Study Advisor', render };
})();
