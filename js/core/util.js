/*
 * STUDY OS – utilità comuni.
 *
 * Gestione delle date: tutte le date del piano sono stringhe "YYYY-MM-DD" riferite
 * al calendario locale (Europa/Roma). Non vengono MAI convertite con new Date("YYYY-MM-DD"),
 * che le interpreterebbe in UTC e potrebbe spostarle di un giorno. Per l'aritmetica
 * sui giorni si usa Date.UTC sui componenti, così i cambi d'ora legale non influiscono.
 * Gli orari sono stringhe "HH:MM" in ora locale.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});
  const U = (SOS.util = {});

  U.pad = (n) => String(n).padStart(2, '0');

  /** Data locale di oggi in formato ISO (YYYY-MM-DD), secondo il fuso del dispositivo. */
  U.todayISO = (d = new Date()) =>
    d.getFullYear() + '-' + U.pad(d.getMonth() + 1) + '-' + U.pad(d.getDate());

  /** Ora locale corrente in minuti dalla mezzanotte. */
  U.nowMinutes = (d = new Date()) => d.getHours() * 60 + d.getMinutes();

  /** Timestamp ISO (UTC) per audit e confronto delle modifiche. */
  U.nowISO = () => new Date().toISOString();

  U.isISODate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(U.toUTC(s));

  U.toUTC = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  U.fromUTC = (ms) => {
    const d = new Date(ms);
    return d.getUTCFullYear() + '-' + U.pad(d.getUTCMonth() + 1) + '-' + U.pad(d.getUTCDate());
  };
  U.addDays = (s, n) => U.fromUTC(U.toUTC(s) + n * 86400000);
  /** Giorni da a a b (b − a). */
  U.diffDays = (a, b) => Math.round((U.toUTC(b) - U.toUTC(a)) / 86400000);
  /** Giorno della settimana: 0 = domenica … 6 = sabato. */
  U.dow = (s) => new Date(U.toUTC(s)).getUTCDay();
  /** Lunedì della settimana che contiene s. */
  U.weekStart = (s) => U.addDays(s, -((U.dow(s) + 6) % 7));
  U.monthKey = (s) => s.slice(0, 7);
  U.rangeDays = (from, to) => {
    const out = [];
    for (let d = from; d <= to; d = U.addDays(d, 1)) out.push(d);
    return out;
  };

  U.DOW_SHORT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];
  U.DOW_LONG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  U.MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  U.MONTHS_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

  /** "mer 16 dic" / "mercoledì 16 dicembre 2026" */
  U.fmtDate = (s, opt = {}) => {
    if (!s) return '';
    const [y, m, d] = s.split('-').map(Number);
    const w = opt.long ? U.DOW_LONG[U.dow(s)] : U.DOW_SHORT[U.dow(s)];
    const mo = opt.long ? U.MONTHS[m - 1] : U.MONTHS_SHORT[m - 1];
    let out = (opt.noWeekday ? '' : w + ' ') + d + ' ' + mo;
    if (opt.year) out += ' ' + y;
    return out;
  };
  /** Formatta un timestamp ISO in data e ora locali. */
  U.fmtStamp = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return U.fmtDate(U.todayISO(d), { year: true }) + ' ' + U.pad(d.getHours()) + ':' + U.pad(d.getMinutes());
  };

  U.timeToMin = (t) => {
    if (!t) return null;
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  U.minToTime = (m) => U.pad(Math.floor(m / 60)) + ':' + U.pad(m % 60);

  /** Durata pianificata di un'attività in minuti (0 se il piano non la indica). */
  U.blockMinutes = (b) => {
    if (b.start && b.end) return U.timeToMin(b.end) - U.timeToMin(b.start);
    return b.durationMin || 0;
  };

  /** "7 h 30" / "45 min" */
  U.fmtMin = (min) => {
    min = Math.round(min || 0);
    if (min < 60) return min + ' min';
    const h = Math.floor(min / 60), m = min % 60;
    return h + ' h' + (m ? ' ' + U.pad(m) : '');
  };
  /** Ore con una cifra decimale: "7,5" */
  U.fmtH = (min) => (Math.round(((min || 0) / 60) * 10) / 10).toLocaleString('it-IT');
  U.pct = (x) => Math.round((x || 0) * 100) + '%';

  U.uid = (prefix = '') => {
    let id;
    if (window.crypto && crypto.randomUUID) id = crypto.randomUUID();
    else id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
    return prefix + id;
  };

  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  U.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  /** Testo con a capo → HTML sicuro */
  U.escBr = (s) => U.esc(s).replace(/\n/g, '<br>');

  U.deepFreeze = (o) => {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      Object.values(o).forEach(U.deepFreeze);
    }
    return o;
  };
  U.clone = (o) => JSON.parse(JSON.stringify(o));

  U.debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  /** true su iPhone e iPad (anche iPadOS, che si presenta come Mac con touch). */
  U.isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  /**
   * Salva un file generato nel browser. Restituisce una Promise<boolean> (false se annullato).
   * Su iPhone/iPad usa il menu Condividi di iOS ("Salva su File", AirDrop, Mail…), più affidabile
   * del download quando l'app è aperta dalla schermata Home; se non è disponibile, scarica normalmente.
   * Va chiamata direttamente nel gestore del tocco (prima di qualsiasi await), come richiede iOS.
   */
  U.download = (filename, text, mime = 'application/json') => {
    if (U.isIOS() && navigator.share && navigator.canShare) {
      try {
        const file = new File([text], filename, { type: mime });
        if (navigator.canShare({ files: [file] })) {
          return navigator.share({ files: [file], title: filename }).then(() => true, (err) => {
            if (err && err.name === 'AbortError') return false; // annullato dall'utente
            return U.downloadLink(filename, text, mime);
          });
        }
      } catch (e) { /* si passa al download normale */ }
    }
    return Promise.resolve(U.downloadLink(filename, text, mime));
  };

  /** Download classico tramite link. */
  U.downloadLink = (filename, text, mime = 'application/json') => {
    const blob = new Blob([text], { type: mime + ';charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1000);
    return true;
  };

  U.readFile = (file) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = () => rej(r.error);
      r.readAsText(file, 'utf-8');
    });

  U.copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      ta.remove();
      return ok;
    }
  };

  U.sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (f(x) || 0), 0);
  U.avg = (arr) => (arr.length ? U.sum(arr) / arr.length : null);
  U.groupBy = (arr, f) => arr.reduce((m, x) => ((m[f(x)] = m[f(x)] || []).push(x), m), {});
  U.clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  /** Data stampabile nei nomi dei file: 2026-12-16_1830 */
  U.fileStamp = () => {
    const d = new Date();
    return U.todayISO(d) + '_' + U.pad(d.getHours()) + U.pad(d.getMinutes());
  };
})();
