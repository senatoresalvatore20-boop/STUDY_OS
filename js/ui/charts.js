/*
 * STUDY OS – grafici SVG senza librerie esterne (funzionano offline).
 * mount(el, tipo, spec) disegna il grafico, lo ridisegna al ridimensionamento e
 * gestisce la legenda cliccabile (mostra/nasconde le serie). I valori compaiono al passaggio
 * del mouse o al tocco (attributo data-tip, gestito da SOS.ui.initTooltip).
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = SOS.util;

  function niceMax(v) {
    if (!v || v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    for (const m of [1, 2, 2.5, 5, 10]) if (v <= m * p) return m * p;
    return 10 * p;
  }
  const fill = (c) => 'style="fill:' + c + '"';
  const stroke = (c) => 'style="stroke:' + c + '"';
  const tip = (html) => 'data-tip="' + U.esc(html) + '"';

  function axes(w, h, pad, max, fmt, ticks = 4) {
    let s = '<g class="grid">';
    for (let i = 0; i <= ticks; i++) {
      const y = pad.t + (h - pad.t - pad.b) * (1 - i / ticks);
      s += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + y + '" y2="' + y + '"/>';
      s += '<text x="' + (pad.l - 6) + '" y="' + (y + 3.5) + '" text-anchor="end">' + U.esc(fmt((max * i) / ticks)) + '</text>';
    }
    return s + '</g>';
  }
  function xLabels(labels, x0, band, y, plotW) {
    const every = Math.max(1, Math.ceil(labels.length / Math.max(1, plotW / 48)));
    let s = '';
    labels.forEach((l, i) => {
      if (i % every) return;
      s += '<text x="' + (x0 + band * i + band / 2) + '" y="' + y + '" text-anchor="middle">' + U.esc(l) + '</text>';
    });
    return s;
  }

  // ---------- barre (raggruppate o impilate) ----------
  function bars(spec, w, hidden) {
    const h = spec.height || 230, pad = { l: 42, r: 8, t: 10, b: 26 };
    const series = spec.series.filter((s) => !hidden.has(s.key));
    const n = spec.labels.length;
    if (!n) return SOS.ui.emptyState('Nessun dato');
    const fmt = spec.yFmt || ((v) => Math.round(v * 10) / 10);
    let max = 0;
    for (let i = 0; i < n; i++) {
      if (spec.stacked) max = Math.max(max, U.sum(series, (s) => s.values[i] || 0));
      else series.forEach((s) => { max = Math.max(max, s.values[i] || 0); });
    }
    if (spec.overlay && !hidden.has(spec.overlay.key)) spec.overlay.values.forEach((v) => { max = Math.max(max, v || 0); });
    max = spec.yMax != null ? spec.yMax : niceMax(max); // yMax fisso (es. percentuali 0–100)
    const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b, band = plotW / n;
    let s = '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + U.esc(spec.title || 'grafico') + '">' + axes(w, h, pad, max, fmt);
    for (let i = 0; i < n; i++) {
      const head = spec.tipTitle ? spec.tipTitle(i) : spec.labels[i];
      if (spec.stacked) {
        let acc = 0;
        const bw = Math.max(2, band * 0.66);
        const x = pad.l + band * i + (band - bw) / 2;
        series.forEach((se) => {
          const v = se.values[i] || 0;
          if (!v) return;
          const y = pad.t + plotH * (1 - (acc + v) / max), hh = (plotH * v) / max;
          s += '<rect x="' + x + '" y="' + y + '" width="' + bw + '" height="' + Math.max(0, hh) + '" rx="2" ' + fill(se.color) + ' ' +
            tip('<b>' + head + '</b><br>' + se.name + ': ' + fmt(v)) + '/>';
          acc += v;
        });
      } else {
        const gw = band * 0.78, bw = Math.max(2, gw / Math.max(1, series.length));
        series.forEach((se, k) => {
          const v = se.values[i] || 0;
          const x = pad.l + band * i + (band - gw) / 2 + bw * k;
          const hh = (plotH * v) / max;
          s += '<rect x="' + x + '" y="' + (pad.t + plotH - hh) + '" width="' + Math.max(1, bw - 1.5) + '" height="' + Math.max(0, hh) + '" rx="2" ' + fill(se.color) + ' ' +
            tip('<b>' + head + '</b><br>' + se.name + ': ' + fmt(v)) + '/>';
        });
      }
    }
    if (spec.overlay && !hidden.has(spec.overlay.key)) {
      const pts = spec.overlay.values.map((v, i) => [pad.l + band * i + band / 2, pad.t + plotH * (1 - (v || 0) / max)]);
      s += '<polyline points="' + pts.map((p) => p.join(',')).join(' ') + '" fill="none" stroke-width="2" stroke-dasharray="4 3" ' + stroke(spec.overlay.color) + '/>';
      pts.forEach((p, i) => { s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" ' + fill(spec.overlay.color) + ' ' + tip('<b>' + (spec.tipTitle ? spec.tipTitle(i) : spec.labels[i]) + '</b><br>' + spec.overlay.name + ': ' + fmt(spec.overlay.values[i] || 0)) + '/>'; });
    }
    s += '<line class="axis" x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + (pad.t + plotH) + '" y2="' + (pad.t + plotH) + '"/>';
    s += xLabels(spec.labels, pad.l, band, h - 7, plotW);
    return s + '</svg>';
  }

  // ---------- linee ----------
  function lines(spec, w, hidden) {
    const h = spec.height || 230, pad = { l: 42, r: 12, t: 12, b: 26 };
    const series = spec.series.filter((s) => !hidden.has(s.key));
    const n = spec.labels.length;
    if (!n) return SOS.ui.emptyState('Nessun dato');
    const fmt = spec.yFmt || ((v) => Math.round(v * 10) / 10);
    const yMin = spec.yMin != null ? spec.yMin : 0;
    let yMax = spec.yMax;
    if (yMax == null) { yMax = 0; series.forEach((s) => s.values.forEach((v) => { if (v != null) yMax = Math.max(yMax, v); })); yMax = niceMax(yMax); }
    const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b, band = plotW / n;
    const Y = (v) => pad.t + plotH * (1 - (v - yMin) / (yMax - yMin || 1));
    let s = '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + U.esc(spec.title || 'grafico') + '">';
    s += '<g class="grid">';
    for (let i = 0; i <= 4; i++) {
      const v = yMin + ((yMax - yMin) * i) / 4, y = Y(v);
      s += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + y + '" y2="' + y + '"/><text x="' + (pad.l - 6) + '" y="' + (y + 3.5) + '" text-anchor="end">' + U.esc(fmt(v)) + '</text>';
    }
    s += '</g>';
    series.forEach((se) => {
      let d = '', pen = false;
      se.values.forEach((v, i) => {
        if (v == null) { pen = false; return; }
        d += (pen ? 'L' : 'M') + (pad.l + band * i + band / 2) + ' ' + Y(v) + ' ';
        pen = true;
      });
      if (d) s += '<path d="' + d + '" fill="none" stroke-width="2.2" stroke-linejoin="round" ' + stroke(se.color) + '/>';
      se.values.forEach((v, i) => {
        if (v == null) return;
        s += '<circle cx="' + (pad.l + band * i + band / 2) + '" cy="' + Y(v) + '" r="4" ' + fill(se.color) + ' ' +
          tip('<b>' + (spec.tipTitle ? spec.tipTitle(i) : spec.labels[i]) + '</b><br>' + se.name + ': ' + fmt(v)) + '/>';
      });
    });
    s += xLabels(spec.labels, pad.l, band, h - 7, plotW);
    return s + '</svg>';
  }

  // ---------- combinato a due assi (simulazioni) ----------
  /**
   * spec: { points: [{ label, time, score, tip }], tMax (asse sinistro, minuti), goal (voto obiettivo o null),
   *         series: legenda con chiavi t (tempo), v (voto), m (media mobile), r (sufficienza), g (obiettivo) }
   * Asse sinistro 0–tMax per il tempo (barre), asse destro 0–30 per il voto (linea).
   * Funziona anche con una o due prove: barre a larghezza limitata, punti sempre visibili.
   */
  function combo(spec, w, hidden) {
    const pts = spec.points || [];
    const n = pts.length;
    if (!n) return SOS.ui.emptyState(spec.empty || 'Nessun dato');
    const h = spec.height || 290, pad = { l: 46, r: 50, t: 22, b: 28 };
    const plotW = w - pad.l - pad.r, plotH = h - pad.t - pad.b, band = plotW / n;
    const tMax = spec.tMax || 180;
    const col = {}; spec.series.forEach((s) => { col[s.key] = s.color; });
    const YL = (v) => pad.t + plotH * (1 - U.clamp(v, 0, tMax) / tMax);
    const YR = (v) => pad.t + plotH * (1 - U.clamp(v, 0, 30) / 30);
    const X = (i) => pad.l + band * i + band / 2;
    let s = '<svg viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + U.esc(spec.title || 'grafico') + '"><g class="grid">';
    for (let i = 0; i <= 6; i++) {
      const y = pad.t + plotH * (1 - i / 6);
      s += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + y + '" y2="' + y + '"/>' +
        '<text x="' + (pad.l - 6) + '" y="' + (y + 3.5) + '" text-anchor="end" ' + fill(col.t) + '>' + Math.round((tMax * i) / 6) + '</text>' +
        '<text x="' + (w - pad.r + 6) + '" y="' + (y + 3.5) + '" text-anchor="start" ' + fill(col.v) + '>' + Math.round((30 * i) / 6) + '</text>';
    }
    s += '</g>';
    s += '<text x="' + (pad.l - 6) + '" y="' + (pad.t - 9) + '" text-anchor="end" ' + fill(col.t) + ' style="font-weight:600">min</text>';
    s += '<text x="' + (w - pad.r + 6) + '" y="' + (pad.t - 9) + '" text-anchor="start" ' + fill(col.v) + ' style="font-weight:600">voto</text>';
    // Linee di riferimento sul voto
    const ref = (key, v, label) => {
      if (v == null || hidden.has(key)) return '';
      const y = YR(v);
      return '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + y + '" y2="' + y + '" stroke-width="1.5" stroke-dasharray="6 4" ' + stroke(col[key]) + '/>' +
        '<text x="' + (w - pad.r - 4) + '" y="' + (y - 4) + '" text-anchor="end" ' + fill(col[key]) + ' style="font-weight:600">' + U.esc(label) + '</text>';
    };
    s += ref('r', 18, 'sufficienza 18') + ref('g', spec.goal, 'obiettivo ' + String(spec.goal).replace('.', ','));
    // Barre del tempo
    if (!hidden.has('t')) {
      const bw = Math.min(band * 0.5, 46);
      pts.forEach((p, i) => {
        if (p.time == null) return;
        s += '<rect x="' + (X(i) - bw / 2) + '" y="' + YL(p.time) + '" width="' + bw + '" height="' + (pad.t + plotH - YL(p.time)) + '" rx="3" ' + fill(col.t) + ' opacity=".55"/>';
      });
    }
    // Media mobile del tempo (ultime 3 prove)
    if (!hidden.has('m')) {
      const ma = pts.map((p, i) => {
        const win = pts.slice(Math.max(0, i - 2), i + 1).map((q) => q.time).filter((v) => v != null);
        return win.length ? U.sum(win) / win.length : null;
      });
      let d = '';
      ma.forEach((v, i) => { if (v != null) d += (d ? 'L' : 'M') + X(i) + ' ' + YL(v) + ' '; });
      if (d) s += '<path d="' + d + '" fill="none" stroke-width="2" stroke-dasharray="5 4" ' + stroke(col.m) + '/>';
      ma.forEach((v, i) => { if (v != null) s += '<circle cx="' + X(i) + '" cy="' + YL(v) + '" r="2.5" ' + fill(col.m) + '/>'; });
    }
    // Voto
    if (!hidden.has('v')) {
      let d = '', pen = false;
      pts.forEach((p, i) => {
        if (p.score == null) { pen = false; return; }
        d += (pen ? 'L' : 'M') + X(i) + ' ' + YR(p.score) + ' ';
        pen = true;
      });
      if (d) s += '<path d="' + d + '" fill="none" stroke-width="2.5" stroke-linejoin="round" ' + stroke(col.v) + '/>';
      pts.forEach((p, i) => {
        if (p.score == null) return;
        s += '<circle cx="' + X(i) + '" cy="' + YR(p.score) + '" r="5" ' + fill(col.v) + ' stroke-width="2" style="stroke:var(--surface)"/>' +
          '<text x="' + X(i) + '" y="' + (YR(p.score) - 10) + '" text-anchor="middle" ' + fill(col.v) + ' style="font-weight:700">' + U.esc(p.scoreLabel || String(p.score)) + '</text>';
      });
    }
    s += '<line class="axis" x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + (pad.t + plotH) + '" y2="' + (pad.t + plotH) + '"/>';
    s += xLabels(pts.map((p) => p.label), pad.l, band, h - 7, plotW);
    // Zone trasparenti per il tooltip con tutti i dettagli della prova
    pts.forEach((p, i) => {
      s += '<rect x="' + (pad.l + band * i) + '" y="' + pad.t + '" width="' + band + '" height="' + plotH + '" fill="transparent" class="hit" ' + tip(p.tip || p.label) + '/>';
    });
    return s + '</svg>';
  }

  // ---------- ciambella ----------
  function donut(spec, w, hidden) {
    const items = spec.items.filter((x) => !hidden.has(x.key) && x.value > 0);
    const total = U.sum(items, (x) => x.value);
    const size = Math.min(w, spec.size || 200), r = size / 2 - 4, ir = r * 0.62, cx = size / 2, cy = size / 2;
    let s = '<svg viewBox="0 0 ' + size + ' ' + size + '" style="max-width:' + size + 'px;margin:0 auto" role="img" aria-label="' + U.esc(spec.title || 'grafico') + '">';
    if (!total) {
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r + ir) / 2 + '" fill="none" stroke-width="' + (r - ir) + '" style="stroke:var(--surface-2)"/>';
    } else if (items.length === 1) {
      s += '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r + ir) / 2 + '" fill="none" stroke-width="' + (r - ir) + '" ' + stroke(items[0].color) + ' ' +
        tip('<b>' + items[0].label + '</b><br>' + (spec.fmt || U.fmtMin)(items[0].value) + ' · 100%') + '/>';
    } else {
      let a0 = -Math.PI / 2;
      items.forEach((x) => {
        const a1 = a0 + (x.value / total) * Math.PI * 2, large = a1 - a0 > Math.PI ? 1 : 0;
        const p = (a, rr) => (cx + rr * Math.cos(a)) + ' ' + (cy + rr * Math.sin(a));
        s += '<path d="M' + p(a0, r) + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + p(a1, r) + ' L' + p(a1, ir) + ' A' + ir + ' ' + ir + ' 0 ' + large + ' 0 ' + p(a0, ir) + 'Z" ' +
          fill(x.color) + ' ' + tip('<b>' + x.label + '</b><br>' + (spec.fmt || U.fmtMin)(x.value) + ' · ' + Math.round((x.value / total) * 100) + '%') + '/>';
        a0 = a1;
      });
    }
    if (spec.center) s += '<text x="' + cx + '" y="' + (cy + 2) + '" text-anchor="middle" style="font-size:20px;font-weight:700;fill:var(--text)">' + U.esc(spec.center) + '</text>';
    if (spec.centerSub) s += '<text x="' + cx + '" y="' + (cy + 20) + '" text-anchor="middle" style="font-size:11px">' + U.esc(spec.centerSub) + '</text>';
    return s + '</svg>';
  }

  // ---------- barre orizzontali (HTML) ----------
  function hbars(spec) {
    if (!spec.items.length) return SOS.ui.emptyState(spec.empty || 'Nessun dato');
    const max = spec.max || Math.max(...spec.items.map((x) => x.value), 1);
    return '<div class="stack" style="gap:10px">' + spec.items.map((x) =>
      '<div ' + (x.tip ? tip(x.tip) : '') + '><div class="row" style="justify-content:space-between;gap:8px"><span class="small" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
      U.esc(x.label) + '</span><span class="small muted">' + U.esc(x.valueLabel != null ? x.valueLabel : x.value) + '</span></div>' +
      '<div class="bar" style="margin-top:4px"><span style="width:' + U.clamp((x.value / max) * 100, 0, 100) + '%;background:' + (x.color || 'var(--primary)') + '"></span></div></div>').join('') + '</div>';
  }

  const RENDER = { bars, lines, donut, combo };

  function legend(spec, hidden) {
    const items = spec.series ? spec.series.concat(spec.overlay ? [spec.overlay] : []) : spec.items;
    if (!items || spec.noLegend) return '';
    return '<div class="legend">' + items.map((s) =>
      '<button type="button" data-key="' + U.esc(s.key) + '" class="' + (hidden.has(s.key) ? 'off' : '') + '">' +
      (s.dash ? '<span class="sw dash" style="border-color:' + s.color + '"></span>' : '<span class="sw" style="background:' + s.color + '"></span>') +
      U.esc(s.name || s.label) + '</button>').join('') + '</div>';
  }

  function draw(el) {
    const c = el._chart;
    if (!c) return;
    if (c.type === 'hbars') { el.innerHTML = hbars(c.spec); return; }
    const w = Math.max(260, Math.floor(el.clientWidth || 600));
    el.innerHTML = RENDER[c.type](c.spec, w, c.hidden) + legend(c.spec, c.hidden);
    el.querySelectorAll('.legend button').forEach((b) => b.addEventListener('click', () => {
      const k = b.getAttribute('data-key');
      if (c.hidden.has(k)) c.hidden.delete(k); else c.hidden.add(k);
      draw(el);
    }));
  }
  function mount(el, type, spec) {
    if (!el) return;
    el.classList.add('chart');
    el._chart = { type, spec, hidden: new Set(spec.hidden || []) };
    draw(el);
  }
  window.addEventListener('resize', U.debounce(() => document.querySelectorAll('.chart').forEach((el) => draw(el)), 150));

  SOS.charts = { mount, hbars, niceMax };
})();
