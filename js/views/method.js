/* Vista "Metodo": contenuti di riferimento del piano (strategia, sessioni, procedure, formule, tattiche). */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;
  const R = SOS.PLAN.reference;

  const acc = (title, page, inner, open) => '<details class="acc"' + (open ? ' open' : '') + '><summary>' + U.esc(title) + (page ? ' <span class="page-ref">p. ' + page + '</span>' : '') + '</summary><div class="acc-body">' + inner + '</div></details>';
  const ol = (arr) => '<ol>' + arr.map((x) => '<li>' + U.esc(x) + '</li>').join('') + '</ol>';
  const ul = (arr) => '<ul>' + arr.map((x) => '<li>' + U.esc(x) + '</li>').join('') + '</ul>';
  const pairs = (arr) => arr.map(([k, v]) => '<p><b>' + U.esc(k) + '.</b> ' + U.esc(v) + '</p>').join('');
  const formulas = (arr) => arr.map((f) => '<div class="formula">' + U.esc(f) + '</div>').join('');

  function render(el) {
    let h = '<div class="prose" style="max-width:none">';
    h += '<div class="section-title"><h2>Il piano</h2></div>';
    h += acc(R.feasibility.title, R.feasibility.page, R.feasibility.text.map((t) => '<p>' + U.esc(t) + '</p>').join('') + '<p><b>Correzioni rispetto alla proposta iniziale</b></p>' + ul(R.feasibility.corrections), true);
    h += acc(R.strategy.title, R.strategy.page, '<p>' + U.esc(R.strategy.text) + '</p>');
    h += acc(R.writtenExam.title, R.writtenExam.page, '<p>' + U.esc(R.writtenExam.text) + '</p><p><b>Tre conseguenze per il piano</b></p>' + ul(R.writtenExam.consequences));
    h += '<div class="section-title"><h2>Come si studia</h2></div>';
    h += acc(R.sessionTypes.title, R.sessionTypes.page, pairs(R.sessionTypes.items));
    h += acc(R.habits.title, R.habits.page, pairs(R.habits.items));
    h += acc(R.card.title, R.card.page, ol(R.card.items));
    h += acc(R.oralMR.title, R.oralMR.page, '<p>' + U.esc(R.oralMR.text) + '</p>');
    h += acc(R.tdMethod.title, R.tdMethod.page, pairs(R.tdMethod.items));
    h += '<div class="section-title"><h2>Meccanica Razionale · procedure dello scritto</h2></div>';
    h += acc(R.procedureEs1.title, R.procedureEs1.page, '<p class="muted">' + U.esc(R.procedureEs1.intro) + '</p>' + ol(R.procedureEs1.steps) + formulas(R.procedureEs1.formulas));
    h += acc(R.procedureEs2.title, R.procedureEs2.page, ol(R.procedureEs2.steps) + formulas(R.procedureEs2.formulas));
    h += acc(R.typicalErrors.title, R.typicalErrors.page, ul(R.typicalErrors.items));
    h += acc(R.tacticMR.title, R.tacticMR.page, ol(R.tacticMR.items));
    h += '<div class="section-title"><h2>Disegno</h2></div>';
    h += acc(R.disegnoOverview.title, R.disegnoOverview.page, '<p>' + U.esc(R.disegnoOverview.text) + '</p>');
    h += acc(R.drawingMethod.title, R.drawingMethod.page, ol(R.drawingMethod.items) + '<p class="muted">' + U.esc(R.drawingMethod.note) + '</p>');
    h += acc(R.tacticDIS.title, R.tacticDIS.page, ol(R.tacticDIS.items));
    h += '</div>';
    el.innerHTML = h;
  }

  SOS.views = SOS.views || {};
  SOS.views.method = { title: 'Metodo', render };
})();
