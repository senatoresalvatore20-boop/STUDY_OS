/*
 * STUDY OS – PIANO ORIGINALE (sola lettura).
 *
 * Trascrizione fedele di "01_PIANO ORIGINALE/Piano di studio.pdf" (14/12/2026, 25 pagine).
 * Regole di trascrizione:
 *  - testi, date, orari e argomenti sono quelli del PDF; "page" indica la pagina di origine;
 *  - quando il piano non indica un orario, l'attività ha start/end = null e una "timeNote";
 *    se non indica nemmeno la durata, durationMin = null (vale 0 ore nei conteggi);
 *  - le poche interpretazioni necessarie sono marcate con "interpretation" e spiegate nella GUIDA;
 *  - questo oggetto viene congelato (Object.freeze): l'app non può modificarlo.
 *    Le modifiche passano solo dal "piano modificato" (vedi js/core/engine.js).
 *
 * Gli ID delle attività sono generati da data + orario + materia + tipo (vedi engine.js),
 * quindi restano stabili anche se in futuro si correggesse una singola voce.
 */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});

  // ---------- Costruttori compatti ----------
  /** Attività con orario. */
  const B = (start, end, subject, kind, title, o = {}) => Object.assign({ start, end, subject, kind, title }, o);
  /** Attività senza orario indicato nel piano. durationMin = null se il piano non indica la durata. */
  const N = (durationMin, timeNote, subject, kind, title, o = {}) =>
    Object.assign({ start: null, end: null, durationMin, timeNote, subject, kind, title }, o);
  /** Riferimento a una traccia d'esame di Meccanica Razionale (data GG/MM/AAAA → ID ISO). */
  const T = (ddmmyyyy, part = 'completa') => {
    const [d, m, y] = ddmmyyyy.split('/');
    return { id: `${y}-${m}-${d}`, part };
  };
  const D = (date, dow, type, phase, title, blocks, o = {}) => Object.assign({ date, dow, type, phase, title, blocks }, o);

  // ---------- Materie ----------
  const subjects = [
    { id: 'MR', name: 'Meccanica Razionale', short: 'Meccanica', color: 'mr',
      info: 'Docente: prof. Sellitto. Fonte principale: il Fabrizio (PDF); tensori e operatori differenziali dagli appunti Notability.', page: 15 },
    { id: 'TD', name: 'Termodinamica', short: 'Termo', color: 'td',
      info: 'Fonti: nota APPUNTI di Termodinamica su Notability (lezioni dal 23/09 al 25/11) e modulo Docsity di Termodinamica Applicata UNISA. La trasmissione del calore è esclusa: si fa nel secondo semestre.', page: 18 },
    { id: 'DIS', name: 'Disegno', short: 'Disegno', color: 'dis',
      info: 'Scritto: 8 tavole AutoCAD + prova al CAD, sezione conica, tolleranze. Orale: 8 tavole su carta + quiz a crocette. Fonte: le slide caricate nel progetto DISEGNO.', page: 22 },
  ];

  // ---------- Esami e consegne ----------
  const exams = [
    { id: 'MR-S', subject: 'MR', kind: 'scritto', date: '2027-01-08', certainty: 'fissa', title: 'Scritto di Meccanica Razionale',
      detail: 'Due esercizi: Es.1 geometria delle masse, Es.2 dinamica di un sistema vincolato.', page: 1 },
    { id: 'TD-O', subject: 'TD', kind: 'orale', date: '2027-01-13', certainty: 'incerta', title: 'Orale di Termodinamica',
      label: 'dal 13 gennaio', detail: 'L’orale parte dal 13 gennaio; il giorno di chiamata non è noto.', page: 4 },
    { id: 'MR-O', subject: 'MR', kind: 'orale', date: '2027-01-19', certainty: 'fissa', title: 'Orale di Meccanica Razionale', page: 1 },
    { id: 'DIS-S', subject: 'DIS', kind: 'scritto', date: '2027-01-27', certainty: 'fissa', title: 'Scritto di Disegno',
      detail: 'Pezzo meccanico in CAD 2D con viste, sezioni e quote; sezione conica (il fungo); esercizio di tolleranze; tavola a mano (da verificare). Consegna delle 8 tavole AutoCAD.', page: 22 },
    { id: 'DIS-O', subject: 'DIS', kind: 'orale', date: '2027-02-24', certainty: 'fissa', title: 'Orale di Disegno',
      detail: 'Quiz a crocette su tutte le 14 lezioni. Porta le 8 tavole su carta datate e firmate, e le stampe AutoCAD se richieste.', page: 14 },
    { id: 'MR-S-B', subject: 'MR', kind: 'scritto', date: '2027-02-05', certainty: 'condizionale', title: 'Scritto di Meccanica Razionale (Piano B)',
      detail: 'Solo se lo scritto dell’8 gennaio non passa.', page: 25 },
    { id: 'MR-O-B', subject: 'MR', kind: 'orale', date: '2027-02-12', certainty: 'condizionale', title: 'Orale di Meccanica Razionale (Piano B)',
      detail: 'Solo se lo scritto dell’8 gennaio non passa.', page: 25 },
  ];

  // ---------- Fasi (tabella di pagina 1 e Gantt di pagina 4) ----------
  const phases = [
    { id: 'P1', n: 1, name: 'Full immersion', gantt: 'Full immersion', subject: 'MR', from: '2026-12-16', to: '2026-12-24',
      schedule: '9–13 e 14–19; dal 21: 9–13 e 16:15–19:45', declaredHours: 72, page: 1 },
    { id: 'P2', n: 2, name: 'Montagna', gantt: 'Montagna, mattine', subject: 'MR', from: '2026-12-27', to: '2026-12-31',
      schedule: '7–12', declaredHours: 25, page: 1 },
    { id: 'P3', n: 3, name: 'Rush finale', gantt: 'Simulazioni finali', subject: 'MR', from: '2027-01-03', to: '2027-01-07',
      schedule: '9–13 e 16:15–19:45 (il 7 solo mattina)', declaredHours: 33, page: 1 },
    { id: 'P4', n: 4, name: 'Orale', gantt: 'Preparazione orale', subject: 'MR', from: '2027-01-09', to: '2027-01-18',
      schedule: 'fino al 12: 9–13 e 16:45–19:15; poi 9–13 e 14–18', declaredHours: 62, page: 1 },
    { id: 'TD', n: null, name: 'Termodinamica', gantt: 'Termodinamica, dopo pranzo', subject: 'TD', from: '2026-12-21', to: '2027-01-12',
      schedule: '14–16; in montagna 1h30 nel pomeriggio', declaredHours: 35, page: 1 },
    { id: 'DA', n: null, name: 'Disegno, avvio', gantt: 'Disegno, avvio a blocchi', subject: 'DIS', from: '2027-01-09', to: '2027-01-18',
      schedule: 'solo la sera: il 9 18–21; dal 14 al 17 18:15–20; il 18 18–20', declaredHours: 12, page: 1 },
    { id: 'P5', n: 5, name: 'Disegno a tempo pieno', gantt: 'Disegno a tempo pieno', subject: 'DIS', from: '2027-01-20', to: '2027-01-26',
      schedule: '9–13, 14–18 e 18:15–19:45 (il 26 solo mattina)', declaredHours: 61, page: 1 },
    { id: 'P6', n: 6, name: 'Disegno, carta e orale', gantt: 'Carta e quiz', subject: 'DIS', from: '2027-01-30', to: '2027-02-23',
      schedule: 'solo la sera: 18–21 fino al 6 febbraio, poi 18–20', declaredHours: 57, page: 1 },
  ];

  // ---------- Argomenti (unità per registro, ripasso e statistiche) ----------
  // importance: 1 bassa · 2 media · 3 alta · 4 massima. importanceSource spiega da dove viene.
  const IMP_DEFAULT = 'Il piano non assegna una priorità: valore neutro (alta), modificabile nella sezione Materie.';
  const topics = [
    // Meccanica Razionale – 8 moduli di teoria (pagine 15–16)
    { id: 'MR-M1', subject: 'MR', group: 'Moduli di teoria', name: 'Vettori e vettori applicati', source: 'Fabrizio App. A–B',
      firstPass: '29 dic', secondPass: '10 gen', proofs: 'cambio di polo del momento, invariante scalare, asse centrale, Varignon, centro dei vettori paralleli', importance: 3, importanceSource: IMP_DEFAULT, page: 15 },
    { id: 'MR-M2', subject: 'MR', group: 'Moduli di teoria', name: 'Tensori e operatori differenziali', source: 'appunti',
      firstPass: '31 dic', secondPass: '10 gen', proofs: 'emisimmetrico ↔ vettore assiale, ortogonale conserva il prodotto scalare, tensore simmetrico ha autovettori ortogonali', importance: 3, importanceSource: IMP_DEFAULT, page: 15 },
    { id: 'MR-M3', subject: 'MR', group: 'Moduli di teoria', name: 'Cinematica del punto', source: 'Fabrizio §1.1',
      firstPass: '30 dic', secondPass: '11 gen', proofs: 'formule di Frenet, componenti intrinseche dell’accelerazione, velocità areale nei moti centrali', importance: 3, importanceSource: IMP_DEFAULT, page: 15 },
    { id: 'MR-M4', subject: 'MR', group: 'Moduli di teoria', name: 'Cinematica rigida e moti relativi', source: 'Fabrizio §1.2',
      firstPass: '19 e 21 dic', secondPass: '11–12 gen', proofs: 'Poisson, distribuzione delle velocità, Mozzi, composizione di velocità e accelerazioni, velocità angolari, Chasles', importance: 3, importanceSource: IMP_DEFAULT, page: 15 },
    { id: 'MR-M5', subject: 'MR', group: 'Moduli di teoria', name: 'Dinamica del punto', source: 'Fabrizio cap. 2',
      firstPass: '23, 27, 28 dic', secondPass: '12–13 gen', proofs: 'forze vive, conservazione dell’energia, forze conservative, quantità di moto e momento, smorzato nei tre casi, pendolo semplice', importance: 3, importanceSource: IMP_DEFAULT, page: 15 },
    { id: 'MR-M6', subject: 'MR', group: 'Moduli di teoria', name: 'Geometria delle masse', source: 'Fabrizio §3.1',
      firstPass: '16–18 dic', secondPass: '13 gen', proofs: 'proprietà distributiva del baricentro, Huygens, König, energia cinetica del rigido, K = Jω con punto fisso, esistenza della terna principale', importance: 3, importanceSource: IMP_DEFAULT, page: 15 },
    { id: 'MR-M7', subject: 'MR', group: 'Moduli di teoria', name: 'Dinamica dei sistemi', source: 'Fabrizio cap. 3',
      firstPass: '22 dic', secondPass: '14 gen', proofs: 'equazioni cardinali, moto del baricentro, forze vive per sistemi, rigido con asse fisso, pendolo fisico, equazioni cardinali della statica', importance: 3, importanceSource: IMP_DEFAULT, page: 16 },
    { id: 'MR-M8', subject: 'MR', group: 'Moduli di teoria', name: 'Meccanica analitica e stabilità', source: 'Fabrizio cap. 4–5',
      firstPass: '20 dic', secondPass: '15 gen', proofs: 'D’Alembert, lavori virtuali, equazioni di Lagrange, caso conservativo, Dirichlet (solo enunciato), piccole oscillazioni', importance: 3, importanceSource: IMP_DEFAULT, page: 16 },
    { id: 'MR-OPT', subject: 'MR', group: 'Moduli di teoria', name: 'Argomenti opzionali', source: '—',
      proofs: 'risonanza, Keplero, cimenti vincolari, equazioni di Eulero, traiettorie polari, velocità angolare e angoli di Eulero. Si studiano solo quando tutto il resto è verde; almeno saperli definire in due righe.',
      importance: 1, importanceSource: 'Il piano li dichiara opzionali (pagina 12).', page: 12 },

    // Meccanica Razionale – Esercizio 1, richieste dello scritto (pagine 2–3)
    { id: 'MR-E1-MAT', subject: 'MR', group: 'Scritto · Esercizio 1', name: 'Matrice d’inerzia rispetto a Oxyz', freq: 'quasi sempre, come richiesta o come passaggio', importance: 4, importanceSource: 'Priorità del piano: massima', page: 2 },
    { id: 'MR-E1-RET', subject: 'MR', group: 'Scritto · Esercizio 1', name: 'Momento d’inerzia rispetto a una retta (nel piano, parallela a z, o nello spazio)', freq: '~1 traccia su 2', importance: 4, importanceSource: 'Priorità del piano: massima', page: 2 },
    { id: 'MR-E1-AUT', subject: 'MR', group: 'Scritto · Esercizio 1', name: 'Autovalori, momenti principali, terna principale o centrale', freq: '~1 su 3', importance: 3, importanceSource: 'Priorità del piano: alta', page: 2 },
    { id: 'MR-E1-BAR', subject: 'MR', group: 'Scritto · Esercizio 1', name: 'Baricentro', freq: '~1 su 4 come richiesta, ma serve quasi sempre', importance: 3, importanceSource: 'Priorità del piano: alta', page: 2 },
    { id: 'MR-E1-DEN', subject: 'MR', group: 'Scritto · Esercizio 1', name: 'Densità variabile, spesso in coordinate polari', freq: '~1 su 4', importance: 3, importanceSource: 'Priorità del piano: alta', page: 2 },
    { id: 'MR-E1-CUR', subject: 'MR', group: 'Scritto · Esercizio 1', name: 'Curve parametriche (astroide, cicloide, evolvente) o cardioide', freq: '5 su 65', importance: 2, importanceSource: 'Priorità del piano: media', page: 3 },
    { id: 'MR-E1-ENE', subject: 'MR', group: 'Scritto · Esercizio 1', name: 'Energia cinetica per rotazione attorno a un asse fisso', freq: '3 su 65', importance: 1, importanceSource: 'Priorità del piano: bassa (è ½ IΩ², 5 minuti)', page: 3 },

    // Meccanica Razionale – Esercizio 2, elementi della dinamica (pagina 3)
    { id: 'MR-E2-LAG', subject: 'MR', group: 'Scritto · Esercizio 2', name: 'Equazioni pure del moto o Lagrangiana', freq: 'quasi tutte · stabile', importance: 4, importanceSource: 'Derivata dalla frequenza del piano (quasi tutte le tracce)', page: 3 },
    { id: 'MR-E2-EQU', subject: 'MR', group: 'Scritto · Esercizio 2', name: 'Posizioni di equilibrio e stabilità', freq: '~40 su 65 · stabile', importance: 3, importanceSource: 'Derivata dalla frequenza del piano (~40 su 65)', page: 3 },
    { id: 'MR-E2-2GL', subject: 'MR', group: 'Scritto · Esercizio 2', name: 'Due gradi di libertà (stabilità con l’Hessiano)', freq: '~20 su 65 · in crescita: 10 delle ultime 25', importance: 4, importanceSource: 'Il piano lo indica in crescita: serve l’Hessiano senza esitazioni', page: 3 },
    { id: 'MR-E2-ROT', subject: 'MR', group: 'Scritto · Esercizio 2', name: 'Riferimento rotante con Ω costante', freq: '14 su 65 · in crescita: 7 delle ultime 17', importance: 4, importanceSource: 'Il piano lo indica in crescita: serve il potenziale centrifugo senza esitazioni', page: 3 },
    { id: 'MR-E2-RSS', subject: 'MR', group: 'Scritto · Esercizio 2', name: 'Rotolamento senza strisciare', freq: '12 su 65 · stabile', importance: 3, importanceSource: 'Derivata dalla frequenza del piano (12 su 65)', page: 3 },
    { id: 'MR-E2-CAR', subject: 'MR', group: 'Scritto · Esercizio 2', name: 'Equazioni cardinali e reazioni vincolari', freq: '11 su 65 · tutte dal 05/09/2023: 11 delle ultime 28', importance: 4, importanceSource: 'Il piano: novità degli ultimi tre anni, vanno allenate apposta', page: 3 },
    { id: 'MR-E2-LEG', subject: 'MR', group: 'Scritto · Esercizio 2', name: 'Legge oraria (piccole oscillazioni, ODE lineare) o traiettoria', freq: '9 su 65 · occasionale', importance: 2, importanceSource: 'Derivata dalla frequenza del piano (occasionale)', page: 3 },

    // Termodinamica – 11 moduli (pagine 18–21)
    { id: 'TD-T1', subject: 'TD', group: 'Moduli', name: 'T1. Fondamenti', source: '23/09 · Lez. 1', firstPass: '21 dic', secondPass: '9 gen',
      proofs: 'sistema chiuso, aperto, isolato; proprietà, stato, equilibrio; trasformazione quasi-statica e ciclica; convenzione dei segni di Q e L', importance: 3, importanceSource: IMP_DEFAULT, page: 18 },
    { id: 'TD-T2', subject: 'TD', group: 'Moduli', name: 'T2. Primo principio, sistemi chiusi', source: '25/09 · Lez. 1–2', firstPass: '21 dic', secondPass: '9 gen',
      proofs: 'dal postulato dell’energia a ΔE = Q − L passando per il sistema isolato; controllabilità e misurabilità (esperienza di Joule); le quattro formulazioni; perché dE ma δQ e δL; i tre limiti della prima legge', importance: 3, importanceSource: IMP_DEFAULT, page: 19 },
    { id: 'TD-T3', subject: 'TD', group: 'Moduli', name: 'T3. Secondo principio ed entropia', source: '30/09 · Lez. 3', firstPass: '22 dic', secondPass: '9 gen',
      proofs: 'postulato entropico con le sue quattro proprietà; ΔS_SI ≥ 0; irreversibilità interne ed esterne; equazioni di Gibbs da U = U(S, V); temperatura termodinamica uguale a quella empirica', importance: 3, importanceSource: IMP_DEFAULT, page: 19 },
    { id: 'TD-T4', subject: 'TD', group: 'Moduli', name: 'T4. Seconda legge per sistemi chiusi', source: '30/09–02/10 · Lez. 3–4', firstPass: '23 dic', secondPass: '9 gen',
      proofs: 'SET e SEM (ΔS_SET = Q/T, ΔS_SEM = 0); ΔS = Q/T + S_gen ricavata dal sistema isolato composto; disuguaglianza di Clausius; δl = p dv − T δs_gen; du = δq − p dv e dh = δq + v dp; approccio del bilancio', importance: 3, importanceSource: IMP_DEFAULT, page: 19 },
    { id: 'TD-T5', subject: 'TD', group: 'Moduli', name: 'T5. Macchina di Carnot diretta', source: '02/10 · Lez. 4', firstPass: '24 dic', secondPass: '10 gen',
      proofs: 'perché Q_A = L viola la seconda legge; schema con due SET; L_max e η_C = 1 − T_B/T_A; teorema di Carnot; ciclo su T-s: perché isoterme e isentropiche, significato delle aree', importance: 3, importanceSource: IMP_DEFAULT, page: 19 },
    { id: 'TD-T6', subject: 'TD', group: 'Moduli', name: 'T6. Macchina di Carnot inversa', source: '02/10 · Lez. 5', firstPass: '24 dic', secondPass: '10 gen',
      proofs: 'impossibilità di portare calore verso T crescenti senza SEM; L_min; COP_F e COP_P in prima e seconda legge, con i loro limiti; ciclo inverso su T-s', importance: 3, importanceSource: IMP_DEFAULT, page: 19 },
    { id: 'TD-T7', subject: 'TD', group: 'Moduli', name: 'T7. Sistemi aperti', source: '07/10 · Lez. 5', firstPass: '27–28 dic', secondPass: '10 gen',
      proofs: 'bilancio di massa e ṁ = ρAw; lavoro di pulsione e comparsa dell’entalpia; Q̇ − L̇ = ṁΔh; ṁΔs = Q̇/T + Ṡ_gen; equazione dell’energia meccanica; Bernoulli e le sue ipotesi; perdite di carico e lunghezza equivalente', importance: 3, importanceSource: IMP_DEFAULT, page: 20 },
    { id: 'TD-T8', subject: 'TD', group: 'Moduli', name: 'T8. Termodinamica degli stati', source: 'dopo il 07/10 · Lez. 7', firstPass: '29–30 dic', secondPass: '10 gen',
      proofs: 'superficie caratteristica e postulato di stato; i cinque piani; titolo; liquido incomprimibile e perché la pressione è una proprietà esterna; gas ideali: esperienza di Joule, u(T) e h(T), Mayer, Δs con le due equazioni di Gibbs, relazioni isentropiche, politropiche', importance: 3, importanceSource: IMP_DEFAULT, page: 20 },
    { id: 'TD-T9', subject: 'TD', group: 'Moduli', name: 'T9. Componenti', source: '16/10–21/10 · Lez. 10', firstPass: '3 gen', secondPass: '11 gen',
      proofs: 'turbina, compressore, pompa: bilanci, S_gen e rendimento isentropico; caldaia (S_gen globale, interna, esterna); scambiatore a superficie e miscelatore; valvola di laminazione: perché non è isoentalpica e cosa fa la temperatura; lavoro ideale e reale sul T-s; compressione bistadio', importance: 3, importanceSource: IMP_DEFAULT, page: 20 },
    { id: 'TD-T10', subject: 'TD', group: 'Moduli', name: 'T10. Aria umida', source: '21/10 · Lez. 12', firstPass: '4 gen', secondPass: '11 gen',
      proofs: 'Dalton; titolo, grado igrometrico, temperature di bulbo e di rugiada; x = 0,622 pv/(p − pv); h = 1,01 T + x(2500 + 1,93 T); le cinque trasformazioni con i tre bilanci', importance: 3, importanceSource: IMP_DEFAULT, page: 20 },
    { id: 'TD-T11', subject: 'TD', group: 'Moduli', name: 'T11. Impianti motori e operatori', source: '28/10–25/11 · Lez. 13', firstPass: '5–6 gen', secondPass: '11 gen',
      proofs: 'dal ciclo di Carnot al ciclo endoreversibile; perché nei vapori saturi e perché spostare compressione ed espansione; Rankine diretto: η = 1 − T_mi/T_ms e risurriscaldamento; Rankine inverso: valvola al posto della turbina, COP, surriscaldamento e sottoraffreddamento; cogenerazione', importance: 3, importanceSource: IMP_DEFAULT, page: 21 },

    // Disegno – 14 lezioni del quiz (pagine 24–25). Nel piano due lezioni hanno il numero 9: qui "9" e "9-bis".
    { id: 'DIS-L1', subject: 'DIS', group: 'Lezioni del quiz', name: '1. Introduzione e proiezioni (prospettiche, assonometriche, ortogonali)', trained: 'nelle tavole', quizDate: '2027-02-14', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L2', subject: 'DIS', group: 'Lezioni del quiz', name: '2. Quotatura', trained: 'nelle tavole', quizDate: '2027-02-15', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L3', subject: 'DIS', group: 'Lezioni del quiz', name: '3. Sezioni', trained: 'nelle tavole', quizDate: '2027-02-16', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L4', subject: 'DIS', group: 'Lezioni del quiz', name: '4. Sezioni coniche', trained: '20–21 gen', quizDate: '2027-02-17', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L5', subject: 'DIS', group: 'Lezioni del quiz', name: '5. Tolleranze dimensionali', trained: '22 gen', quizDate: '2027-02-17', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L6', subject: 'DIS', group: 'Lezioni del quiz', name: '6. Numeri di Renard e rugosità', trained: '23 gen, solo lettura', quizDate: '2027-02-13', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L7', subject: 'DIS', group: 'Lezioni del quiz', name: '7. Collegamenti fissi non smontabili', trained: 'no', quizDate: '2027-02-07', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L8', subject: 'DIS', group: 'Lezioni del quiz', name: '8. Collegamenti filettati', trained: 'no', quizDate: '2027-02-08', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L9', subject: 'DIS', group: 'Lezioni del quiz', name: '9. Catene di tolleranze e allocazione', trained: '23 gen', quizDate: '2027-02-18', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L9B', subject: 'DIS', group: 'Lezioni del quiz', name: '9 (bis). Derivazione e integrazione grafica', trained: 'no', quizDate: '2027-02-11', importance: 3, importanceSource: IMP_DEFAULT, page: 24,
      interpretation: 'Nel piano questa lezione ha lo stesso numero (9) delle catene di tolleranze.' },
    { id: 'DIS-L10', subject: 'DIS', group: 'Lezioni del quiz', name: '10. Tolleranze geometriche ISO', trained: '23 gen, solo lettura', quizDate: '2027-02-18', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L11', subject: 'DIS', group: 'Lezioni del quiz', name: '11. Calibro', trained: 'no', quizDate: '2027-02-12', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L12', subject: 'DIS', group: 'Lezioni del quiz', name: '12. Collegamenti albero-mozzo', trained: 'no', quizDate: '2027-02-09', importance: 3, importanceSource: IMP_DEFAULT, page: 24 },
    { id: 'DIS-L13', subject: 'DIS', group: 'Lezioni del quiz', name: '13. Collegamenti per la trasmissione di coppie', trained: 'no', quizDate: '2027-02-10', importance: 3, importanceSource: IMP_DEFAULT, page: 25 },
  ];

  // ---------- Tracce di Meccanica Razionale (pagine 2–5) ----------
  const traceGroups = [
    { id: 'G1922', label: '2019–2022', count: 31, use: 'esercizi tematici, anche solo un pezzo di traccia' },
    { id: 'G23', label: '2023', count: 9, use: 'esercizi tematici e riserva' },
    { id: 'G24', label: '2024', count: 9, use: 'simulazioni a tempo della fase 1, una per pomeriggio' },
    { id: 'G25A', label: '2025, prime 5', count: 5, use: 'simulazioni in montagna' },
    { id: 'G2526', label: '2025 ultime 4 + 2026', count: 11, use: 'fase 3: 8 simulazioni complete + 3 tracce divise (Es.1 a dicembre, Es.2 a gennaio)' },
  ];
  const traceGoal = 'Tutte le 25 prove dal 2024 in poi svolte per intero (22 a tempo, 3 divise in due), più circa 30 esercizi singoli dalle tracce 2019–2023. Le tracce vanno dal 07/01/2019 al 02/09/2026 (65 in tutto); il piano ne nomina solo una parte.';

  // ---------- Strutture giornaliere ricorrenti ----------
  const STD_P1 = 'Struttura fase 1 (16–20 dicembre)';
  /** Fase 1, 16–20 dicembre */
  const p1Day = (teoria, esercizi, sim, o = {}) => [
    B('09:00', '11:00', 'MR', 'teoria', 'Teoria attiva: ' + teoria.title, { detail: teoria.detail, topics: teoria.topics }),
    B('11:15', '13:00', 'MR', 'esercizi', 'Esercizi tematici sullo stesso argomento', { detail: esercizi.detail, topics: teoria.topics, traces: esercizi.traces }),
    B('14:00', '16:45', 'MR', 'simulazione', sim.title || 'Simulazione a tempo di una traccia 2024', { detail: sim.detail, traces: [sim.trace] }),
    B('17:00', '18:00', 'MR', 'correzione', 'Correzione e registro errori'),
    B('18:00', '19:00', 'MR', 'ripasso', 'Ripasso attivo dei giorni precedenti + formulario', {
      detail: 'Riprendi gli argomenti di 1, 3 e 7 giorni prima.' }),
  ];
  /** Fase 1, 21–23 dicembre: il pomeriggio cambia (pagina 6). */
  const p1bDay = (teoria, esercizi, td, sim) => [
    B('09:00', '11:00', 'MR', 'teoria', 'Teoria attiva: ' + teoria.title, { detail: teoria.detail, topics: teoria.topics }),
    B('11:15', '13:00', 'MR', 'esercizi', 'Esercizi tematici sullo stesso argomento', { detail: esercizi.detail, topics: teoria.topics, traces: esercizi.traces }),
    B('14:00', '16:00', 'TD', 'teoria', 'Termodinamica, prima passata: ' + td.title, { topics: td.topics, detail: 'Metodo della prima passata: 60 min scheda a libro chiuso, 30 min dimostrazioni ad alta voce, 20 min collegamento a un esercizio, 10 min ripasso a voce del modulo precedente.' }),
    B('16:15', '19:00', 'MR', 'simulazione', 'Simulazione a tempo di una traccia 2024', { detail: sim.detail, traces: [sim.trace] }),
    B('19:00', '19:45', 'MR', 'correzione', 'Correzione e registro errori'),
    N(20, 'sera, orario non indicato', 'MR', 'ripasso', 'Ripasso attivo sul registro errori (20 minuti)', {
      detail: 'Dal 21 al 23 dicembre l’ora di ripasso attivo diventa 20 minuti la sera sul registro errori.' }),
  ];
  /** Fase 2, montagna (pagina 8). */
  const p2Day = (teoria, trace, td) => [
    B('07:00', '08:45', 'MR', 'teoria', 'Teoria: ' + teoria.title, { detail: teoria.detail, topics: teoria.topics }),
    B('09:00', '11:30', 'MR', 'simulazione', 'Simulazione a tempo (adatta alla durata ufficiale)', { traces: [trace] }),
    B('11:30', '12:00', 'MR', 'correzione', 'Controllo veloce, foto per la correzione'),
    N(td.min, 'pomeriggio, quando rientri (orario non indicato)', 'TD', td.kind || 'teoria', td.title, { topics: td.topics, detail: td.detail }),
    N(20, 'sera, orario non indicato', 'MR', 'correzione', 'Leggi la correzione e aggiorna il registro errori'),
  ];
  /** Fase 3, 3–6 gennaio (pagina 9). */
  const p3Day = (a, b, sera, td) => [
    B('09:00', '11:30', 'MR', 'simulazione', 'Simulazione A', { traces: [a] }),
    B('11:30', '13:00', 'MR', 'correzione', 'Correzione A + registro errori'),
    B('14:00', '16:00', 'TD', 'teoria', 'Termodinamica, prima passata: ' + td.title, { topics: td.topics, detail: 'Metodo della prima passata: 60 min scheda a libro chiuso, 30 min dimostrazioni ad alta voce, 20 min collegamento a un esercizio, 10 min ripasso a voce del modulo precedente.' }),
    B('16:15', '18:45', 'MR', 'simulazione', 'Simulazione B', { traces: [b] }),
    B('18:45', '19:10', 'MR', 'correzione', 'Correzione B (25 minuti)', { interpretation: 'Orario ricavato dalle durate indicate nel piano (18:45–19:45: 25 + 35 minuti).' }),
    B('19:10', '19:45', 'MR', sera.kind || 'esercizi', sera.title, { traces: sera.traces, detail: sera.detail,
      interpretation: 'Orario ricavato dalle durate indicate nel piano (18:45–19:45: 25 + 35 minuti).' }),
  ];
  /** Fase 4, 10–12 gennaio (pagina 11). Modulo A = primo argomento del giorno, Modulo B = secondo. */
  const p4aDay = (modA, modB, td) => [
    B('09:00', '11:00', 'MR', 'teoria', 'Modulo A – ' + modA.title + ': rileggi la scheda, riscrivi le dimostrazioni a libro chiuso', { topics: modA.topics, interpretation: 'Modulo A = primo argomento indicato per il giorno.' }),
    B('11:15', '13:00', 'MR', 'orale', 'Modulo A – ' + modA.title + ': ad alta voce, come davanti al professore', { topics: modA.topics, interpretation: 'Modulo A = primo argomento indicato per il giorno.' }),
    B('14:00', '16:30', 'TD', td.kind || 'teoria', 'Termodinamica: ' + td.title, { topics: td.topics, detail: td.detail }),
    B('16:45', '19:15', 'MR', 'teoria', 'Modulo B – ' + modB.title + ': stesso metodo (scheda, dimostrazioni a libro chiuso, a voce)', { topics: modB.topics, interpretation: 'Modulo B = secondo argomento indicato per il giorno.' }),
  ];
  /** Fase 4, 14–15 gennaio (pagina 11): un solo argomento per il giorno, usato per i moduli A e B. */
  const p4bDay = (mod, dis) => [
    B('09:00', '11:00', 'MR', 'teoria', 'Modulo A – ' + mod.title + ': rileggi la scheda, riscrivi le dimostrazioni a libro chiuso', { topics: mod.topics }),
    B('11:15', '13:00', 'MR', 'orale', 'Modulo A – ' + mod.title + ': ad alta voce, come davanti al professore', { topics: mod.topics }),
    B('14:00', '16:00', 'MR', 'teoria', 'Modulo B – ' + mod.title + ': stesso metodo', { topics: mod.topics,
      interpretation: 'Il piano indica un solo argomento per il giorno: lo uso per entrambi i moduli.' }),
    B('16:15', '18:00', 'MR', 'orale', 'Interrogazione sui moduli del giorno e su quelli precedenti'),
    B('18:15', '20:00', 'DIS', 'tavola', 'Disegno: ' + dis.title, { drawings: dis.drawings }),
  ];
  /** Fase 5, 20–25 gennaio (pagina 12). */
  const p5Day = (m1, m2, pom, sera) => [
    B('09:00', '11:00', 'DIS', 'teoria', m1.title, { detail: m1.detail, topics: m1.topics }),
    B('11:15', '13:00', 'DIS', 'esercizi', m2.title, { detail: m2.detail, topics: m2.topics || m1.topics }),
    B('14:00', '18:00', 'DIS', 'tavola', pom.title, { drawings: pom.drawings, detail: pom.detail }),
    B('18:15', '19:45', 'DIS', 'correzione', sera.title, { drawings: sera.drawings, topics: sera.topics }),
  ];
  const quiz = (topic, title) => [
    B('18:00', '20:00', 'DIS', 'quiz', 'Quiz – lezione ' + title, { topics: [topic], detail: '40 minuti di slide, poi un quiz a crocette (preparato da Claude).' }),
  ];
  const carta = (n) => [
    B('18:00', '21:00', 'DIS', 'tavola-carta', 'Tavola T' + n + ' su carta', { drawings: ['T' + n], detail: 'Versione su carta con le stesse decisioni dell’AutoCAD: circa 3 ore, con data e firma.' }),
  ];

  // ---------- Calendario giornaliero ----------
  const days = [
    // ===== FASE 1 – 16–24 dicembre: teoria dello scritto + tecnica (pagine 5–8) =====
    D('2026-12-16', 'mer', 'studio', 'P1', 'Geometria delle masse I: baricentro e Huygens', p1Day(
      { title: 'baricentro e Huygens', topics: ['MR-M6', 'MR-E1-BAR'],
        detail: 'Baricentro (definizione, proprietà distributiva, simmetrie, fori come masse negative), momenti d’inerzia, teorema di Huygens con dimostrazione. Fabrizio §3.1.1–3.1.3 e §3.1.5.' },
      { detail: 'Es.1 di 07/01/2019, 05/09/2019, 27/11/2019, 25/11/2022.', traces: [T('07/01/2019', 'Es.1'), T('05/09/2019', 'Es.1'), T('27/11/2019', 'Es.1'), T('25/11/2022', 'Es.1')] },
      { title: 'Simulazione diagnostica completa del 10/01/2024', detail: 'Serve a misurare da dove parti, non a prendere un voto.', trace: T('10/01/2024') }),
      { page: 6, notes: ['Le simulazioni del 16–19 arrivano prima della teoria di Lagrange: voti bassi lì sono normali.'] }),
    D('2026-12-17', 'gio', 'studio', 'P1', 'Geometria delle masse II: matrice d’inerzia e rette', p1Day(
      { title: 'matrice d’inerzia e rette', topics: ['MR-M6', 'MR-E1-MAT', 'MR-E1-RET', 'MR-E1-AUT'],
        detail: 'Matrice d’inerzia come tensore simmetrico, prodotti d’inerzia e convenzione di segno del corso, momento rispetto a una retta generica, assi principali come autovettori, simmetrie materiali, figure piane. Fabrizio §3.1.6–3.1.7 + tensori dagli appunti.' },
      { detail: 'Es.1 di 10/01/2020, 02/12/2020 (retta definita da due piani), 08/09/2025, 18/06/2026 (l’Es.2 di queste ultime due lo fai a gennaio).',
        traces: [T('10/01/2020', 'Es.1'), T('02/12/2020', 'Es.1'), T('08/09/2025', 'Es.1'), T('18/06/2026', 'Es.1')] },
      { title: 'Simulazione a tempo della traccia dell’11/07/2024', trace: T('11/07/2024') }),
      { page: 6 }),
    D('2026-12-18', 'ven', 'studio', 'P1', 'Geometria delle masse III: densità variabile, curve, energia cinetica', p1Day(
      { title: 'densità variabile, curve, energia cinetica', topics: ['MR-M6', 'MR-E1-DEN', 'MR-E1-CUR', 'MR-E1-ENE'],
        detail: 'Teorema di König, energia cinetica del rigido, quantità di moto e momento della quantità di moto. Ripasso tecnico: integrali in coordinate polari (dA = ρ dρ dθ) e su curve parametriche (ds = |γ′(t)| dt). Fabrizio §3.1.4–3.1.5.' },
      { detail: 'Es.1 di 19/06/2019, 06/12/2021, 04/02/2019 (curva parametrica), 01/12/2025 (il suo Es.2 lo fai a gennaio).',
        traces: [T('19/06/2019', 'Es.1'), T('06/12/2021', 'Es.1'), T('04/02/2019', 'Es.1'), T('01/12/2025', 'Es.1')] },
      { title: 'Simulazione a tempo della traccia dell’11/03/2024', trace: T('11/03/2024') }),
      { page: 6 }),
    D('2026-12-19', 'sab', 'studio', 'P1', 'Cinematica rigida: impostare l’Esercizio 2', p1Day(
      { title: 'cinematica rigida', topics: ['MR-M4', 'MR-E2-RSS'],
        detail: 'Vincoli olonomi, gradi di libertà, coordinate lagrangiane, formule di Poisson, atto di moto, teorema di Mozzi, moti rigidi piani, centro di istantanea rotazione, rotolamento senza strisciare. Fabrizio §1.2.1–1.2.8 e §1.2.13.' },
      { detail: 'Solo cinematica di 8 Es.2 (gradi di libertà, posizioni dei punti di applicazione, velocità angolari, T): 11/02/2020, 24/06/2020, 09/09/2020, 15/01/2021, 14/01/2022, 27/04/2022, 15/06/2022, 26/10/2022.',
        traces: ['11/02/2020', '24/06/2020', '09/09/2020', '15/01/2021', '14/01/2022', '27/04/2022', '15/06/2022', '26/10/2022'].map((d) => T(d, 'Es.2, solo cinematica')) },
      { title: 'Simulazione a tempo della traccia del 09/09/2024', trace: T('09/09/2024') }),
      { page: 7 }),
    D('2026-12-20', 'dom', 'studio', 'P1', 'Lagrange, equilibrio, stabilità', p1Day(
      { title: 'Lagrange, equilibrio, stabilità', topics: ['MR-M8', 'MR-E2-LAG', 'MR-E2-EQU', 'MR-E2-2GL'],
        detail: 'Forze conservative e loro potenziali, forze generalizzate, principio di D’Alembert, principio dei lavori virtuali, equazioni di Lagrange (derivazione), caso conservativo, equilibrio, teorema di Dirichlet. Fabrizio §4.1 fino a §4.1.11, p. 170–205.' },
      { detail: 'Es.2 a 2 gradi di libertà di 19/06/2019, 18/07/2019, 06/07/2022, 05/09/2022.',
        traces: [T('19/06/2019', 'Es.2'), T('18/07/2019', 'Es.2'), T('06/07/2022', 'Es.2'), T('05/09/2022', 'Es.2')] },
      { title: 'Simulazione a tempo della traccia del 18/06/2024', trace: T('18/06/2024') }),
      { page: 7 }),
    D('2026-12-21', 'lun', 'studio', 'P1', 'Moti relativi e riferimenti rotanti', p1bDay(
      { title: 'moti relativi e riferimenti rotanti', topics: ['MR-M4', 'MR-E2-ROT'],
        detail: 'Composizione delle velocità e delle accelerazioni, accelerazione di Coriolis, trascinamento rotatorio uniforme, forze apparenti, potenziale centrifugo. Fabrizio §1.2.9–1.2.11.' },
      { detail: 'Es.2 di 05/09/2019, 10/01/2020, 23/07/2020, 16/02/2021, 19/07/2021.',
        traces: [T('05/09/2019', 'Es.2'), T('10/01/2020', 'Es.2'), T('23/07/2020', 'Es.2'), T('16/02/2021', 'Es.2'), T('19/07/2021', 'Es.2')] },
      { title: 'T1 e T2', topics: ['TD-T1', 'TD-T2'] },
      { detail: 'Simulazione del 02/12/2024.', trace: T('02/12/2024') }),
      { page: 7 }),
    D('2026-12-22', 'mar', 'studio', 'P1', 'Equazioni cardinali e reazioni vincolari', p1bDay(
      { title: 'equazioni cardinali e reazioni vincolari', topics: ['MR-M7', 'MR-E2-CAR'],
        detail: 'Equazioni cardinali della dinamica e della statica, teorema del moto del baricentro, momento assiale, rigido con asse fisso, pendolo fisico, teorema delle forze vive per sistemi. Fabrizio cap. 3, p. 137–156.' },
      { detail: 'Es.2 di 05/09/2023 e 17/10/2023; poi riprendi 07/01/2019 e 04/02/2019 e calcola la reazione in O all’equilibrio.',
        traces: [T('05/09/2023', 'Es.2'), T('17/10/2023', 'Es.2'), T('07/01/2019', 'reazione in O all’equilibrio'), T('04/02/2019', 'reazione in O all’equilibrio')] },
      { title: 'T3', topics: ['TD-T3'] },
      { detail: 'Simulazione del 07/02/2024.', trace: T('07/02/2024') }),
      { page: 7 }),
    D('2026-12-23', 'mer', 'studio', 'P1', 'Rotolamento e legge oraria', p1bDay(
      { title: 'rotolamento e legge oraria', topics: ['MR-M5', 'MR-E2-RSS', 'MR-E2-LEG'],
        detail: 'Rotolamento senza strisciare, oscillatore armonico, moto smorzato nei tre casi, piccole oscillazioni attorno a un equilibrio stabile, equazioni lineari del secondo ordine. Fabrizio §2.2.5–2.2.6, §5.1.4, App. C.' },
      { detail: 'Es.2 di 27/11/2019, 11/02/2020, 25/11/2022, 08/09/2021, 17/02/2022.',
        traces: [T('27/11/2019', 'Es.2'), T('11/02/2020', 'Es.2'), T('25/11/2022', 'Es.2'), T('08/09/2021', 'Es.2'), T('17/02/2022', 'Es.2')] },
      { title: 'T4', topics: ['TD-T4'] },
      { detail: 'Simulazione dell’08/04/2024.', trace: T('08/04/2024') }),
      { page: 7 }),
    D('2026-12-24', 'gio', 'studio', 'P1', 'Ultima traccia 2024', [
      B('09:00', '11:30', 'MR', 'simulazione', 'Simulazione della traccia del 28/10/2024', { traces: [T('28/10/2024')] }),
      { start: '11:30', end: null, durationMin: null, timeNote: 'dopo la simulazione; ora di fine non indicata', subject: 'MR', kind: 'correzione',
        title: 'Correzione, registro errori e prima versione del formulario personale' },
      B('14:00', '16:00', 'TD', 'teoria', 'Termodinamica, prima passata: T5 e T6', { topics: ['TD-T5', 'TD-T6'], detail: 'Poi stop.' }),
    ], { page: 8, notes: ['Riserva della fase: le tracce 2023 non usate negli esercizi.'] }),

    // ===== Pausa =====
    D('2026-12-25', 'ven', 'libero', null, 'Nessuno studio pianificato', [], { page: 4, notes: ['Il 25–26 dicembre e l’1–2 gennaio non hanno studio pianificato.'] }),
    D('2026-12-26', 'sab', 'viaggio', null, 'Giorno di viaggio', [], { page: 2, notes: [
      'Giorno di viaggio: zero studio pianificato (al massimo ripasso delle schede).',
      'Prima di partire: tracce sull’iPad, quaderno, timer. La teoria in montagna si fa sul Fabrizio in PDF e sugli appunti Notability.'] }),

    // ===== FASE 2 – 27–31 dicembre in montagna (pagine 8–9) =====
    D('2026-12-27', 'dom', 'studio', 'P2', 'Montagna · dinamica del punto libero', p2Day(
      { title: 'dinamica del punto libero', topics: ['MR-M5'],
        detail: 'Leggi di Newton, forze costitutive, teorema delle forze vive, forze conservative, conservazione dell’energia, quantità di moto e momento per un punto, statica del punto, grave nel vuoto. Fabrizio §2.1–2.2.3.' },
      T('17/01/2025'), { min: 90, title: 'Termodinamica 1h30: T7 prima parte (bilanci di massa, energia ed entropia)', topics: ['TD-T7'], detail: 'In montagna la sessione è di 1 ora e mezza: salta il punto 3 del metodo (collegamento a un esercizio).' }),
      { page: 8 }),
    D('2026-12-28', 'lun', 'studio', 'P2', 'Montagna · punto vincolato', p2Day(
      { title: 'punto vincolato', topics: ['MR-M5'], detail: 'Punto vincolato, principio delle reazioni vincolari, pendolo semplice. Fabrizio §2.3.' },
      T('12/02/2025'), { min: 90, title: 'Termodinamica 1h30: T7 seconda parte (energia meccanica, Bernoulli, perdite di carico)', topics: ['TD-T7'] }),
      { page: 8 }),
    D('2026-12-29', 'mar', 'studio', 'P2', 'Montagna · vettori applicati', p2Day(
      { title: 'calcolo vettoriale e vettori applicati', topics: ['MR-M1'],
        detail: 'Risultante e momento risultante, sistemi equivalenti, invariante scalare, asse centrale, sistemi piani e paralleli, centro dei vettori paralleli. Fabrizio App. A–B.' },
      T('10/03/2025'), { min: 90, title: 'Termodinamica 1h30: T8 prima parte (fasi, piani, titolo, liquidi, vapori)', topics: ['TD-T8'] }),
      { page: 9 }),
    D('2026-12-30', 'mer', 'studio', 'P2', 'Montagna · cinematica del punto', p2Day(
      { title: 'cinematica del punto', topics: ['MR-M3'],
        detail: 'Triedro e formule di Frenet, moti piani, velocità areale, moti centrali, moto armonico ed elicoidale. Fabrizio §1.1.' },
      T('07/04/2025'), { min: 90, title: 'Termodinamica 1h30: T8 seconda parte (gas ideali)', topics: ['TD-T8'] }),
      { page: 9 }),
    D('2026-12-31', 'gio', 'studio', 'P2', 'Montagna · tensori', p2Day(
      { title: 'tensori e operatori differenziali', topics: ['MR-M2'],
        detail: 'Tensori del secondo ordine (trasposto, inverso, simmetrico, emisimmetrico, ortogonale) e operatori differenziali, dagli appunti. Collega l’emisimmetrico a ω× e l’ortogonale alle rotazioni.' },
      T('09/06/2025'), { min: 60, kind: 'ripasso', title: 'Termodinamica 1 ora: ripasso a voce di T1–T6', topics: ['TD-T1', 'TD-T2', 'TD-T3', 'TD-T4', 'TD-T5', 'TD-T6'] }),
      { page: 9 }),

    // ===== Pausa =====
    D('2027-01-01', 'ven', 'libero', null, 'Giorno libero', [], { page: 2, notes: [
      'Studiare alle 7 dopo Capodanno non succederà. È giorno libero; se studi, è un bonus.'] }),
    D('2027-01-02', 'sab', 'viaggio', null, 'Giorno di viaggio (rientro)', [], { page: 2, notes: [
      'Giorno di viaggio: zero studio pianificato (al massimo ripasso delle schede).',
      'Una simulazione persa in montagna si recupera il 2 gennaio al rientro o, al massimo, la mattina del 7.'] }),

    // ===== FASE 3 – 3–7 gennaio: simulazioni finali (pagine 9–10) =====
    D('2027-01-03', 'dom', 'studio', 'P3', 'Simulazioni finali · 2025', p3Day(T('14/07/2025'), T('20/10/2025'),
      { title: 'Es.2 della traccia divisa dell’08/09/2025 (35 minuti)', traces: [T('08/09/2025', 'Es.2')] },
      { title: 'T9', topics: ['TD-T9'] }), { page: 10 }),
    D('2027-01-04', 'lun', 'studio', 'P3', 'Simulazioni finali · 2026', p3Day(T('20/01/2026'), T('10/02/2026'),
      { title: 'Es.2 della traccia divisa dell’01/12/2025 (35 minuti)', traces: [T('01/12/2025', 'Es.2')] },
      { title: 'T10', topics: ['TD-T10'] }), { page: 10 }),
    D('2027-01-05', 'mar', 'studio', 'P3', 'Simulazioni finali · 2026', p3Day(T('18/03/2026'), T('05/05/2026'),
      { title: 'Es.2 della traccia divisa del 18/06/2026 (35 minuti)', traces: [T('18/06/2026', 'Es.2')] },
      { title: 'T11 prima parte (impianti motori a vapore)', topics: ['TD-T11'] }), { page: 10 }),
    D('2027-01-06', 'mer', 'studio', 'P3', 'Simulazioni finali · le più recenti', p3Day(T('10/07/2026'), T('02/09/2026'),
      { kind: 'impostazione', title: 'Impostazione rapida di una traccia 2023 (35 minuti)', detail: 'Il piano non indica quale traccia 2023.' },
      { title: 'T11 seconda parte (impianti operatori e cogenerazione)', topics: ['TD-T11'] }),
      { page: 10, notes: ['La traccia del 02/09/2026 è la più recente: va per ultima.'] }),
    D('2027-01-07', 'gio', 'scarico', 'P3', 'Scarico', [
      B('09:00', '12:00', 'MR', 'ripasso', 'Rilettura del registro errori e del formulario, un Es.1 di riserva senza timer, preparazione del materiale', {
        detail: 'Materiale: documento, calcolatrice se ammessa, penne, righello, orologio.' }),
      B('15:00', '16:00', 'TD', 'ripasso', 'Ripasso a voce di Termodinamica, T7 e T8', { topics: ['TD-T7', 'TD-T8'], optional: true }),
    ], { page: 10, notes: [
      'Niente full immersion. Mattina leggera, pomeriggio libero, a letto presto. Arrivare cotto allo scritto costa più di 5 ore di studio.',
      'Dopo il ripasso di Termodinamica: una camminata, cena normale, a letto presto.'] }),
    D('2027-01-08', 'ven', 'esame', null, 'Scritto di Meccanica Razionale', [], { page: 10, exam: 'MR-S', notes: ['Tattica in aula: vedi la sezione Metodo.', 'Nessuna Termodinamica oggi.'] }),

    // ===== FASE 4 – 9–18 gennaio: orale MR, seconda passata TD, avvio Disegno (pagine 10–12, 21, 24) =====
    D('2027-01-09', 'sab', 'studio', 'P4', 'Seconda passata di Termodinamica e avvio di Disegno', [
      B('10:00', '13:00', 'TD', 'teoria', 'Seconda passata di T1–T4: dimostrazioni a libro chiuso e poi a voce', { topics: ['TD-T1', 'TD-T2', 'TD-T3', 'TD-T4'] }),
      N(null, 'pomeriggio, orario non indicato', 'MR', 'organizzazione', 'Elenco del programma: dai a ogni voce un colore (verde, giallo, rosso)', {
        detail: 'I rossi vanno per primi in ogni giornata. Il colore di ogni argomento si imposta nella sezione Materie.' }),
      B('18:00', '21:00', 'DIS', 'organizzazione', 'Avvio di Disegno: template AutoCAD, elenco delle 8 tavole con lo stato reale, materiale da disegno, schizzo della T1', {
        drawings: ['T1'], detail: 'Scrivi l’argomento di ogni tavola (sezione Materie → Disegno). Template: layer, stili di testo e quota, cartiglio, layout di stampa (vedi Metodo).' }),
    ], { page: 11, notes: ['Mattina solo Termodinamica.', 'Entro oggi: le verifiche di Disegno (sezione Materie → Da verificare).'] }),
    D('2027-01-10', 'dom', 'studio', 'P4', 'Vettori applicati + tensori', p4aDay(
      { title: 'vettori applicati', topics: ['MR-M1'] }, { title: 'tensori', topics: ['MR-M2'] },
      { title: 'seconda passata di T5–T8', topics: ['TD-T5', 'TD-T6', 'TD-T7', 'TD-T8'] }), { page: 11, notes: ['Niente Disegno dal 10 al 13: Termodinamica ha la precedenza.'] }),
    D('2027-01-11', 'lun', 'studio', 'P4', 'Cinematica del punto + cinematica rigida', p4aDay(
      { title: 'cinematica del punto', topics: ['MR-M3'] }, { title: 'cinematica rigida (Poisson, Mozzi, angoli di Eulero)', topics: ['MR-M4'] },
      { title: 'seconda passata di T9–T11, poi prima simulazione d’orale', topics: ['TD-T9', 'TD-T10', 'TD-T11'] }), { page: 11 }),
    D('2027-01-12', 'mar', 'studio', 'P4', 'Moti relativi + dinamica del punto libero', p4aDay(
      { title: 'moti relativi', topics: ['MR-M4'] }, { title: 'dinamica del punto libero', topics: ['MR-M5'] },
      { kind: 'orale', title: 'seconda simulazione d’orale e buchi emersi' }), { page: 11, notes: ['A letto presto.'] }),
    D('2027-01-13', 'mer', 'studio', 'P4', 'Oscillatori, punto vincolato, pendolo semplice + geometria delle masse', [
      N(null, 'nelle ore libere (orario non indicato)', 'MR', 'teoria', 'Modulo A – oscillatori, punto vincolato, pendolo semplice', { topics: ['MR-M5'],
        interpretation: 'Modulo A = primo argomento indicato per il giorno.' }),
      N(null, 'nelle ore libere (orario non indicato)', 'MR', 'teoria', 'Modulo B – geometria delle masse', { topics: ['MR-M6'],
        interpretation: 'Modulo B = secondo argomento indicato per il giorno.' }),
    ], { page: 11, notes: ['Possibile orale di Termodinamica: il modulo di Meccanica Razionale si fa nelle ore libere, il resto slitta su sabato 16.'] }),
    D('2027-01-14', 'gio', 'studio', 'P4', 'Equazioni cardinali, rigido con asse fisso, pendolo fisico, statica', p4bDay(
      { title: 'equazioni cardinali, rigido con asse fisso, pendolo fisico, statica', topics: ['MR-M7'] },
      { title: 'T1 AutoCAD', drawings: ['T1'] }), { page: 11 }),
    D('2027-01-15', 'ven', 'studio', 'P4', 'Meccanica analitica', p4bDay(
      { title: 'meccanica analitica: D’Alembert, lavori virtuali, Lagrange, Dirichlet', topics: ['MR-M8'] },
      { title: 'fine della T1 e inizio della T2', drawings: ['T1', 'T2'] }), { page: 11 }),
    D('2027-01-16', 'sab', 'studio', 'P4', 'Simulazione d’orale completa', [
      N(60, 'orario non indicato · 45–60 minuti', 'MR', 'orale', 'Simulazione d’orale completa (domande su tutto il programma)', {
        detail: 'Con Claude, 45–60 minuti.', interpretation: 'Durata contata come 60 minuti (estremo superiore indicato).' }),
      N(null, 'pomeriggio, orario non indicato', 'MR', 'ripasso', 'Pomeriggio sui buchi emersi'),
      B('18:15', '20:00', 'DIS', 'tavola', 'Disegno: T2 AutoCAD', { drawings: ['T2'] }),
    ], { page: 11 }),
    D('2027-01-17', 'dom', 'studio', 'P4', 'Seconda simulazione d’orale', [
      N(null, 'orario non indicato', 'MR', 'orale', 'Seconda simulazione d’orale'),
      N(null, 'orario non indicato', 'MR', 'ripasso', 'Rilettura della tua prova scritta', { detail: 'Devi saper spiegare ogni passaggio, nel caso l’orale parta da lì.' }),
      B('18:15', '20:00', 'DIS', 'tavola', 'Disegno: fine della T2 e schizzo della T3', { drawings: ['T2', 'T3'] }),
    ], { page: 11 }),
    D('2027-01-18', 'lun', 'studio', 'P4', 'Ripasso leggero', [
      N(null, 'solo mattina, orario non indicato', 'MR', 'ripasso', 'Ripasso leggero delle schede di Meccanica Razionale'),
      B('18:00', '20:00', 'DIS', 'tavola', 'Disegno: T3 AutoCAD, prima parte (solo esecuzione), poi stop', { drawings: ['T3'] }),
    ], { page: 12, notes: ['Pomeriggio libero. Niente Termodinamica.',
      'Se una sera di Disegno è saltata, il blocco si recupera il 18 prima di cena, mai togliendo ore a Meccanica Razionale.',
      'I risultati dello scritto usciranno probabilmente in questa finestra: se non è passato, vale il Piano B (sezione Piano).'] }),
    D('2027-01-19', 'mar', 'esame', null, 'Orale di Meccanica Razionale', [], { page: 12, exam: 'MR-O', notes: ['Niente Disegno.'] }),

    // ===== FASE 5 – 20–26 gennaio: Disegno a tempo pieno (pagine 12–13) =====
    D('2027-01-20', 'mer', 'studio', 'P5', 'Sezioni coniche I', p5Day(
      { title: 'Sezioni coniche: teoria (lezione 4)', topics: ['DIS-L4'],
        detail: 'Quando il piano di sezione dà ellisse, parabola o iperbole; metodo dei piani ausiliari; vera forma per ribaltamento del piano di sezione.' },
      { title: 'Rifai a mano tutte le costruzioni delle slide', detail: 'Cilindro, prisma, parabola, iperbole, ellisse. L’ultimo esercizio a tempo.' },
      { title: 'Fine della T3 AutoCAD, poi la T4', drawings: ['T3', 'T4'] },
      { title: 'Correzioni della T3 e della T4, poi rifai a tempo una costruzione della mattina', drawings: ['T3', 'T4'], topics: ['DIS-L4'] }),
      { page: 12, notes: ['Entro oggi: procurati una traccia d’esame vera per la simulazione del 24.'] }),
    D('2027-01-21', 'gio', 'studio', 'P5', 'Sezioni coniche II: il fungo', p5Day(
      { title: 'Il fungo: slide e punti notevoli (lezione 4)', topics: ['DIS-L4'],
        detail: 'Le slide del fungo (calotta sferica, cilindro e cono tagliati dalla traccia spezzata A-A). Per ogni tratto della traccia: quale solido taglia e che curva dà. Prima i punti notevoli (estremi e passaggi tra un solido e l’altro), poi i punti intermedi con piani ausiliari perpendicolari all’asse.' },
      { title: 'Due funghi, il secondo a tempo' },
      { title: 'T5 AutoCAD', drawings: ['T5'] },
      { title: 'Correzioni della T5, poi un fungo veloce, solo punti notevoli', drawings: ['T5'], topics: ['DIS-L4'] }), { page: 12 }),
    D('2027-01-22', 'ven', 'studio', 'P5', 'Tolleranze I: sistema ISO e accoppiamenti', p5Day(
      { title: 'Tolleranze dimensionali: teoria (lezione 5)', topics: ['DIS-L5'],
        detail: 'Dimensione nominale, scostamenti superiore e inferiore, gradi IT, posizione della zona di tolleranza, lettura delle tabelle; dimensioni massime e minime; accoppiamenti con gioco, con interferenza e incerti; foro base e albero base.' },
      { title: 'Esercizi: 8 accoppiamenti', detail: 'Per esempio 40 H7/g6, H7/k6, H7/p6, con giochi e interferenze massimi e minimi.' },
      { title: 'T6 AutoCAD', drawings: ['T6'] },
      { title: 'Correzioni della T6, poi 3 accoppiamenti a tempo', drawings: ['T6'], topics: ['DIS-L5'] }), { page: 13 }),
    D('2027-01-23', 'sab', 'studio', 'P5', 'Tolleranze II: catene e allocazione', p5Day(
      { title: 'Catene di tolleranze (lezione 9)', topics: ['DIS-L9'],
        detail: 'Verso di percorrenza, quota risultante, quota di compensazione, allocazione delle tolleranze di un assieme partendo dalla ISO 2768-m.' },
      { title: 'Tolleranze geometriche e rugosità (lezioni 10 e 6), poi tre catene, l’ultima a tempo', topics: ['DIS-L10', 'DIS-L6', 'DIS-L9'],
        detail: 'Lettura di tolleranze geometriche e rugosità su un disegno.' },
      { title: 'T7 AutoCAD', drawings: ['T7'] },
      { title: 'Correzioni della T7, poi una catena a tempo', drawings: ['T7'], topics: ['DIS-L9'] }), { page: 13 }),
    D('2027-01-24', 'dom', 'studio', 'P5', 'Simulazione completa dello scritto', [
      B('09:00', '13:00', 'DIS', 'simulazione', 'Prova intera con i tempi ufficiali: pezzo meccanico al CAD, fungo, esercizio di tolleranze', {
        topics: ['DIS-L4', 'DIS-L5'], detail: 'Serve una traccia d’esame vera: procurala entro il 20.' }),
      B('14:00', '18:00', 'DIS', 'tavola', 'T8 AutoCAD', { drawings: ['T8'] }),
      B('18:15', '19:45', 'DIS', 'correzione', 'Correzioni della T8 e autocorrezione della simulazione', { drawings: ['T8'] }),
    ], { page: 13 }),
    D('2027-01-25', 'lun', 'studio', 'P5', 'Correzione e revisione delle tavole', [
      B('09:00', '13:00', 'DIS', 'correzione', 'Correzione della simulazione con Claude, poi rifai a tempo la parte andata peggio'),
      B('14:00', '18:00', 'DIS', 'tavola', 'Revisione finale delle 8 tavole AutoCAD, correzioni, stampa di prova di una tavola', {
        drawings: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'], detail: 'La stampa di prova serve a controllare spessori e scala.' }),
      B('18:15', '19:45', 'DIS', 'esercizi', 'Un fungo e una catena a tempo, poi stop', { topics: ['DIS-L4', 'DIS-L9'] }),
    ], { page: 13, notes: ['Se il 24 una parte va male, il 25 mattina va tutta su quella parte.'] }),
    D('2027-01-26', 'mar', 'scarico', 'P5', 'Stampa e scarico', [
      B('09:00', '13:00', 'DIS', 'organizzazione', 'Stampa delle 8 tavole AutoCAD, data e firma, controllo una per una; un fungo senza timer; preparazione del materiale', {
        drawings: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'],
        detail: 'In copisteria, se servono in A3. Materiale: documento, compasso, squadre, matite, gomma, curvilineo, calcolatrice, template su chiavetta se è ammessa.' }),
    ], { page: 13, notes: ['Pomeriggio libero, a letto presto.', 'Le tavole AutoCAD non vanno oltre il 25: il 26 si stampa soltanto.'] }),
    D('2027-01-27', 'mer', 'esame', null, 'Scritto di Disegno + consegna delle 8 tavole AutoCAD', [], { page: 13, exam: 'DIS-S', notes: ['Tattica allo scritto: vedi la sezione Metodo.'] }),

    // ===== FASE 6 – 28 gennaio–24 febbraio: tavole su carta e orale di Disegno (pagine 14, 24–25) =====
    D('2027-01-28', 'gio', 'riposo', null, 'Riposo', [], { page: 14 }),
    D('2027-01-29', 'ven', 'riposo', null, 'Riposo', [], { page: 14 }),
    D('2027-01-30', 'sab', 'studio', 'P6', 'Tavola T1 su carta', carta(1), { page: 14 }),
    D('2027-01-31', 'dom', 'studio', 'P6', 'Tavola T2 su carta', carta(2), { page: 14 }),
    D('2027-02-01', 'lun', 'studio', 'P6', 'Tavola T3 su carta', carta(3), { page: 14 }),
    D('2027-02-02', 'mar', 'studio', 'P6', 'Tavola T4 su carta', carta(4), { page: 14 }),
    D('2027-02-03', 'mer', 'studio', 'P6', 'Tavola T5 su carta', carta(5), { page: 14 }),
    D('2027-02-04', 'gio', 'studio', 'P6', 'Tavola T6 su carta', carta(6), { page: 14 }),
    D('2027-02-05', 'ven', 'studio', 'P6', 'Tavola T7 su carta', carta(7), { page: 14 }),
    D('2027-02-06', 'sab', 'studio', 'P6', 'Tavola T8 su carta', carta(8), { page: 14 }),
    D('2027-02-07', 'dom', 'studio', 'P6', 'Quiz: collegamenti fissi non smontabili', quiz('DIS-L7', '7. Collegamenti fissi non smontabili'), { page: 24 }),
    D('2027-02-08', 'lun', 'studio', 'P6', 'Quiz: collegamenti filettati', quiz('DIS-L8', '8. Collegamenti filettati'), { page: 24 }),
    D('2027-02-09', 'mar', 'studio', 'P6', 'Quiz: collegamenti albero-mozzo', quiz('DIS-L12', '12. Collegamenti albero-mozzo'), { page: 24 }),
    D('2027-02-10', 'mer', 'studio', 'P6', 'Quiz: trasmissione di coppie', quiz('DIS-L13', '13. Collegamenti per la trasmissione di coppie'), { page: 25 }),
    D('2027-02-11', 'gio', 'studio', 'P6', 'Quiz: derivazione e integrazione grafica', quiz('DIS-L9B', '9 (bis). Derivazione e integrazione grafica'), { page: 24 }),
    D('2027-02-12', 'ven', 'studio', 'P6', 'Quiz: calibro', quiz('DIS-L11', '11. Calibro'), { page: 24 }),
    D('2027-02-13', 'sab', 'studio', 'P6', 'Quiz: numeri di Renard e rugosità', quiz('DIS-L6', '6. Numeri di Renard e rugosità'), { page: 24 }),
    D('2027-02-14', 'dom', 'studio', 'P6', 'Quiz: introduzione e proiezioni', quiz('DIS-L1', '1. Introduzione e proiezioni'), { page: 24 }),
    D('2027-02-15', 'lun', 'studio', 'P6', 'Quiz: quotatura', quiz('DIS-L2', '2. Quotatura'), { page: 24 }),
    D('2027-02-16', 'mar', 'studio', 'P6', 'Quiz: sezioni', quiz('DIS-L3', '3. Sezioni'), { page: 24 }),
    D('2027-02-17', 'mer', 'studio', 'P6', 'Quiz: sezioni coniche + tolleranze dimensionali', [
      B('18:00', '20:00', 'DIS', 'quiz', 'Quiz – lezioni 4. Sezioni coniche e 5. Tolleranze dimensionali (già allenate per lo scritto)', {
        topics: ['DIS-L4', 'DIS-L5'], detail: 'Per le lezioni già allenate servono solo definizioni e norme.' }),
    ], { page: 14 }),
    D('2027-02-18', 'gio', 'studio', 'P6', 'Quiz: catene + tolleranze geometriche', [
      B('18:00', '20:00', 'DIS', 'quiz', 'Quiz – lezioni 9. Catene di tolleranze e 10. Tolleranze geometriche ISO (già allenate per lo scritto)', {
        topics: ['DIS-L9', 'DIS-L10'], detail: 'Per le lezioni già allenate servono solo definizioni e norme.' }),
    ], { page: 14 }),
    D('2027-02-19', 'ven', 'studio', 'P6', 'Domande sbagliate e controllo delle tavole', [
      B('18:00', '20:00', 'DIS', 'ripasso', 'Domande sbagliate e controllo finale delle tavole su carta con Claude', { drawings: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'] }),
    ], { page: 14, notes: ['19–20 febbraio: margine se una tavola o una lezione è slittata.'] }),
    D('2027-02-20', 'sab', 'studio', 'P6', 'Domande sbagliate e controllo delle tavole', [
      B('18:00', '20:00', 'DIS', 'ripasso', 'Domande sbagliate e controllo finale delle tavole su carta con Claude', { drawings: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8'] }),
    ], { page: 14 }),
    D('2027-02-21', 'dom', 'studio', 'P6', 'Simulazioni del quiz', [
      B('18:00', '20:00', 'DIS', 'simulazione', 'Simulazioni del quiz su tutto il programma'),
    ], { page: 14, notes: ['Da oggi rileggi ogni giorno la nota Notability delle domande sbagliate.'] }),
    D('2027-02-22', 'lun', 'studio', 'P6', 'Simulazioni del quiz', [
      B('18:00', '20:00', 'DIS', 'simulazione', 'Simulazioni del quiz su tutto il programma'),
    ], { page: 14 }),
    D('2027-02-23', 'mar', 'studio', 'P6', 'Solo le domande sbagliate', [
      N(60, 'nella fascia 18:00–20:00, un’ora', 'DIS', 'ripasso', 'Solo le domande sbagliate, un’ora'),
    ], { page: 14 }),
    D('2027-02-24', 'mer', 'esame', null, 'Orale di Disegno', [], { page: 14, exam: 'DIS-O', notes: ['Porta le 8 tavole su carta datate e firmate, e le stampe AutoCAD se richieste.'] }),
  ];

  // ---------- Tavole di Disegno (pagina 23) ----------
  const drawings = [
    { id: 'T1', cadDue: '2027-01-15', paperDue: '2027-01-30' },
    { id: 'T2', cadDue: '2027-01-17', paperDue: '2027-01-31' },
    { id: 'T3', cadDue: '2027-01-20', paperDue: '2027-02-01' },
    { id: 'T4', cadDue: '2027-01-20', paperDue: '2027-02-02' },
    { id: 'T5', cadDue: '2027-01-21', paperDue: '2027-02-03' },
    { id: 'T6', cadDue: '2027-01-22', paperDue: '2027-02-04' },
    { id: 'T7', cadDue: '2027-01-23', paperDue: '2027-02-05' },
    { id: 'T8', cadDue: '2027-01-24', paperDue: '2027-02-06' },
  ];
  // Stati: il piano cita "Non iniziata" e "Completata e verificata"; gli stati intermedi seguono i passi del metodo (pagina 23).
  const drawingStatuses = ['Non iniziata', 'Schizzo fatto', 'In corso', 'Da controllare', 'Completata e verificata'];

  // ---------- Da verificare ----------
  const verifications = [
    { id: 'V-MR-1', subject: 'MR', text: 'Durata ufficiale dello scritto (serve per il timer delle simulazioni).', page: 2 },
    { id: 'V-MR-2', subject: 'MR', text: 'Se allo scritto è ammesso un formulario.', page: 2 },
    { id: 'V-MR-3', subject: 'MR', text: 'Com’è fatto l’orale di Sellitto: chiedi a chi l’ha già sostenuto se parte dallo scritto, quante domande fa, se chiede dimostrazioni complete.', page: 2 },
    { id: 'V-MR-4', subject: 'DIS', text: 'Disegno: se il 27 gennaio servono già le tavole su carta. Le slide del corso dicono di sì; se è così, cambiano le fasi 5 e 6.', page: 2 },
    { id: 'V-TD-1', subject: 'TD', text: 'Com’è fatto l’orale: se parte dallo scritto e se chiede le dimostrazioni complete (postulati, Gibbs, Carnot, energia meccanica).', page: 21 },
    { id: 'V-TD-2', subject: 'TD', text: 'In che giorno ti chiamano, se l’appello dura più giorni.', page: 21 },
    { id: 'V-DIS-1', subject: 'DIS', due: '2027-01-09', text: 'Conferma via mail l’ipotesi del piano: tavole AutoCAD allo scritto, tavole su carta all’orale. Le slide della lezione 1 dicono che tutte le esercitazioni vanno presentate su carta, corrette, datate e firmate, già alla data dello scritto al CAD e poi a ogni prova.', page: 22 },
    { id: 'V-DIS-2', subject: 'DIS', due: '2027-01-09', text: 'Se le tavole AutoCAD si consegnano stampate o come file, in che formato (A3 o A4) e in che scala.', page: 22 },
    { id: 'V-DIS-3', subject: 'DIS', due: '2027-01-09', text: 'Cos’è la tavola a mano dello scritto. Le slide elencano prova al CAD, sezione conica e tolleranze: il disegno a mano potrebbe essere proprio la sezione conica.', page: 22 },
    { id: 'V-DIS-4', subject: 'DIS', due: '2027-01-09', text: 'Durata di ogni parte dello scritto, se si lavora sui PC dell’Aula Infografica, con quale versione di AutoCAD, e se le tabelle ISO delle tolleranze vengono fornite.', page: 22 },
    { id: 'V-DIS-5', subject: 'DIS', due: '2027-01-09', text: 'Se hai superato l’esonero di novembre (sezione conica e allocazione delle tolleranze), chiedi se vale per quelle parti.', page: 22 },
    { id: 'V-DIS-6', subject: 'DIS', due: '2027-01-09', text: 'Quante tavole hai già fatto o fatto correggere durante il corso: ogni tavola pronta libera circa 3 ore.', page: 22 },
    { id: 'V-DIS-7', subject: 'DIS', due: '2027-01-09', text: 'Due tracce d’esame degli anni scorsi, per la simulazione del 24.', page: 22 },
    { id: 'V-DIS-8', subject: 'DIS', due: '2027-01-09', text: 'Che il 24 febbraio si possa sostenere solo l’orale, e la scadenza per l’iscrizione.', page: 22 },
    { id: 'V-DIS-T1', subject: 'DIS', due: '2027-01-09', text: 'Template AutoCAD: layer con tipo e spessore di linea (contorni in vista, linee sottili e di quota, assi, linee nascoste, tratteggi, testo, cartiglio). Spessori in rapporto 2:1 secondo la ISO 128 (per esempio 0,5 e 0,25 mm), salvo indicazioni diverse del docente.', page: 23 },
    { id: 'V-DIS-T2', subject: 'DIS', due: '2027-01-09', text: 'Template AutoCAD: stili di testo e di quota a norma; scala dei tipi di linea (LTSCALE e PSLTSCALE) impostata.', page: 23 },
    { id: 'V-DIS-T3', subject: 'DIS', due: '2027-01-09', text: 'Template AutoCAD: cartiglio con nome, matricola, titolo, scala, data e simbolo del metodo di proiezione.', page: 23 },
    { id: 'V-DIS-T4', subject: 'DIS', due: '2027-01-09', text: 'Template AutoCAD: layout A3 o A4 con finestra in scala, stile di stampa monocromatico e stampa di prova.', page: 23 },
  ];

  // ---------- Regole durante il piano (mostrate nei giorni interessati) ----------
  const rules = [
    { id: 'R1', from: '2026-12-16', to: '2026-12-20', text: 'Se nella diagnostica del 16 dicembre l’Es.1 va sotto la metà, l’ora di ripasso dal 17 al 20 dicembre passa a esercizi di geometria delle masse.', page: 25 },
    { id: 'R2', from: '2026-12-20', to: '2026-12-23', text: 'Se dal 20 al 23 dicembre imposti correttamente l’Es.2 in almeno 3 simulazioni su 4, anticipa teoria dell’orale nell’ultima ora della giornata.', page: 25 },
    { id: 'R3', from: '2026-12-16', to: '2027-02-23', text: 'Se sei indietro di più di mezza giornata, taglia prima gli esercizi tematici ripetitivi; mai le simulazioni né il registro errori.', page: 25 },
    { id: 'R4', from: '2026-12-27', to: '2026-12-31', text: 'Montagna: conta 4 ore effettive su 5. Se una mattina salta, salta la teoria, non la simulazione: quella teoria ha spazio dopo l’8 gennaio. Una simulazione persa si recupera il 2 gennaio al rientro o, al massimo, la mattina del 7.', page: 8 },
    { id: 'R5', from: '2027-01-03', to: '2027-01-06', text: 'Regola di riparazione: se una richiesta (per esempio le reazioni vincolari) ti va male in due simulazioni, nella correzione successiva rifai quella richiesta su due tracce del 2023. Le simulazioni non si saltano.', page: 10 },
    { id: 'R6', from: '2026-12-21', to: '2027-01-08', text: 'Fino all’8 gennaio: se le simulazioni di Meccanica Razionale vanno male, Termodinamica scende a 1 ora, mai a zero.', page: 21 },
    { id: 'R7', from: '2027-01-13', to: '2027-01-18', text: 'Se ti chiamano all’orale di Termodinamica dopo il 13: fino alla data 1 ora al giorno di ripasso a voce, 14:00–15:00; il resto del pomeriggio torna a Meccanica Razionale. I blocchi serali di Disegno partono il giorno dopo l’orale.', page: 21 },
    { id: 'R8', from: '2027-01-14', to: '2027-01-18', text: 'Disegno la sera è lavoro di esecuzione al CAD: se una sera sei cotto, il blocco si recupera il 18 prima di cena, mai togliendo ore a Meccanica Razionale.', page: 24 },
    { id: 'R9', from: '2027-01-30', to: '2027-02-18', text: 'Se una tavola non si chiude in una sera, la finisci la sera dopo e le lezioni slittano di un giorno: il margine è il 19–20 febbraio.', page: 14 },
    { id: 'R10', from: '2026-12-16', to: '2027-02-23', text: 'Sonno di 7–8 ore. Quando il rendimento crolla, chiudi e riprendi il giorno dopo: un’ora stanca vale poco.', page: 25 },
  ];

  // ---------- Scenari alternativi (attivabili solo manualmente) ----------
  const scenarios = [
    { id: 'PIANO-B', title: 'Piano B – scritto dell’8 gennaio non superato', page: 25, text: [
      'L’appello successivo è lo scritto del 5 febbraio con orale il 12: circa tre settimane, quindi si recupera bene senza ricominciare da capo.',
      '1. Primi 2 giorni: visione del compito, se possibile, e analisi degli errori nel registro.',
      '2. Due settimane: una simulazione al giorno, rifacendo le tracce sbagliate (dopo due settimane sono di nuovo “nuove”) e gli esercizi del corso su Notability.',
      '3. Ogni giorno 1–2 ore di teoria: la preparazione dell’orale non si ferma.',
      '4. Ultimi 3 giorni: solo simulazioni sulle tracce 2025–2026 e scarico il 4 febbraio.',
      'Con Disegno in mezzo: fino al 27 gennaio Disegno resta com’è; la sera, al posto dell’esercizio rapido di Disegno, fai un Esercizio 2 di Meccanica Razionale a tempo (45 minuti). Dal 28 gennaio al 12 febbraio Meccanica Razionale ha le giornate; la sera restano le tavole su carta, 18:00–21:00, una a sera fino al 7 febbraio saltando il 4, vigilia dello scritto. Le lezioni del quiz si fermano e dal 13 al 23 febbraio si fanno la sera, 18:00–21:00, due a sera.'] },
    { id: 'DIS-CARTA-27', title: 'Variante Disegno – tavole solo su carta già il 27 gennaio', page: 22, text: [
      'I pomeriggi dal 20 al 24 passano alle tavole su carta, le sere a pezzi AutoCAD a tempo come allenamento, e dopo il 27 resta solo il quiz.',
      'Il piano dice che in questo caso le fasi 5 e 6 vanno rifatte: la variante non è dettagliata giorno per giorno.'] },
    { id: 'TD-DOPO-13', title: 'Orale di Termodinamica dopo il 13 gennaio', page: 21, text: [
      'Fino alla data: 1 ora al giorno di ripasso a voce, 14:00–15:00; il resto del pomeriggio torna a Meccanica Razionale.',
      'I blocchi serali di Disegno partono il giorno dopo l’orale.',
      'Nell’app: imposta la data reale dell’orale in Piano → Date d’esame.'] },
    { id: 'DIS-PARTE-KO', title: 'Una parte dello scritto di Disegno va male', page: 15, text: [
      'Se il 27 una parte dello scritto va male, l’orale del 24 si fa comunque. Le slide del corso dicono che le prove si possono sostenere separatamente, in sessioni diverse: la parte non superata si ripete all’appello successivo.'] },
  ];

  // ---------- Contenuti di riferimento (sezione Metodo) ----------
  const reference = {
    feasibility: {
      title: 'Fattibilità: sì, con quattro correzioni al calendario', page: 1,
      text: [
        'Passare lo scritto dell’8 gennaio è realistico: hai circa 130 ore prima della prova e lo scritto è molto ripetitivo (sempre geometria delle masse + dinamica di un sistema vincolato). Il rischio vero non è lo scritto, è l’orale del 19 gennaio, perché parti da zero in teoria.',
        'Dal 21 dicembre ogni giornata ha anche un blocco di Termodinamica subito dopo pranzo, per l’orale che parte dal 13 gennaio. Disegno parte il 9 gennaio con un blocco di avvio, lavora al CAD la sera dal 14 al 18 e dal 20 prende la giornata intera: scritto il 27 gennaio, orale il 24 febbraio.'],
      corrections: [
        '1 gennaio: studiare alle 7 dopo Capodanno non succederà. È giorno libero; se studi, è un bonus.',
        '26 dicembre e 2 gennaio: giorni di viaggio, zero studio pianificato (al massimo ripasso delle schede).',
        'Montagna: conta 4 ore effettive su 5. Lì metto lavoro che regge la stanchezza (simulazioni a tempo, teoria già vista una volta), mai argomenti nuovi e difficili.',
        '7 gennaio: niente full immersion. Mattina leggera, pomeriggio libero, a letto presto. Arrivare cotto allo scritto costa più di 5 ore di studio.'],
    },
    writtenExam: {
      title: 'Com’è fatto lo scritto di Meccanica Razionale', page: 2,
      text: 'Ogni prova ha due esercizi: l’Esercizio 1 è sempre geometria delle masse, l’Esercizio 2 è sempre dinamica di un sistema vincolato. In 20 tracce su 65 (7 delle ultime 16) l’Esercizio 2 usa il corpo dell’Esercizio 1: un errore nel primo si trascina nel secondo. Conteggi indicativi, fatti sul PDF delle prove dal 07/01/2019 al 02/09/2026.',
      consequences: [
        'L’Esercizio 1 deve diventare automatico: è il punto più sicuro e regge anche l’Esercizio 2.',
        'Equazioni cardinali e reazioni vincolari sono la novità degli ultimi tre anni: vanno allenate apposta, non lasciate al caso.',
        'Riferimento rotante e sistemi a 2 gradi di libertà sono sempre più frequenti: servono il potenziale centrifugo e l’Hessiano senza esitazioni.'],
    },
    strategy: {
      title: 'Strategia: prima la teoria che serve allo scritto, poi quella dell’orale', page: 3,
      text: 'La teoria si studia a strati. A dicembre studi quella che sta sotto gli esercizi (geometria delle masse, cinematica rigida, Lagrange, equazioni cardinali); in montagna completi il programma; dopo l’8 gennaio la consolidi con le dimostrazioni. Così nessuna ora di teoria è sprecata per lo scritto.',
    },
    sessionTypes: { title: 'Quattro tipi di sessione', page: 5, items: [
      ['Teoria attiva', 'Leggi il paragrafo, chiudi il libro, scrivi la scheda (definizioni, enunciato, formula, dimostrazione), poi ripetila ad alta voce. Leggere e sottolineare non conta come studio.'],
      ['Esercizi tematici', 'La stessa richiesta su 3–4 tracce di fila (per esempio “momento rispetto a una retta nello spazio”), finché il procedimento è automatico.'],
      ['Simulazione', 'Traccia intera, timer con la durata ufficiale, niente appunti (solo il formulario se è ammesso), poi correzione.'],
      ['Impostazione rapida', '20–25 minuti per un Esercizio 2: gradi di libertà, T, U, equazioni del moto, equazione di equilibrio. Non finisci i conti: alleni la parte che decide il voto.'],
    ] },
    habits: { title: 'Registro errori, correzione e ritmo', page: 5, items: [
      ['Registro errori', 'Una nota su Notability con tre colonne: errore, causa (concetto, calcolo, lettura del testo), regola per non ripeterlo. Lo rileggi ogni sera e il 7 gennaio: è il ripasso più redditizio che hai.'],
      ['Correzione', 'Non hai le soluzioni ufficiali, quindi la correzione è il collo di bottiglia. Manda a Claude la foto delle prove svolte per una correzione con voto indicativo. Nel frattempo usa i controlli automatici: dimensioni, simmetrie, Iz = Ix + Iy per figure piane, autovalori positivi con somma uguale alla traccia.'],
      ['Ritmo', 'Blocchi da 50 minuti e 10 di pausa, telefono in un’altra stanza, pausa pranzo vera. L’ultima ora della giornata è ripasso attivo: riprendi gli argomenti di 1, 3 e 7 giorni prima.'],
    ] },
    card: { title: 'La scheda a cinque voci (per ogni argomento)', page: 16, items: [
      'Definizioni, scritte con i simboli del corso.',
      'Enunciato preciso, ipotesi comprese.',
      'Dimostrazione in passi numerati.',
      'Dove compare nello scritto (per esempio: Huygens → ogni momento rispetto a un asse baricentrico).',
      'Due domande che il professore potrebbe fare, con la risposta in tre righe.'] },
    procedureEs1: { title: 'Procedura Esercizio 1 – Geometria delle masse', page: 16,
      intro: 'Uso il potenziale U con L = T + U; se nel corso usi l’energia potenziale V = −U, “massimo di U” diventa “minimo di V”.',
      steps: [
        'Scomponi il corpo in pezzi standard (aste, dischi, settori, triangoli, archi); i fori sono masse negative.',
        'Cerca le simmetrie prima di integrare: un asse di simmetria materiale (forma e densità) contiene G ed è principale.',
        'Per ogni pezzo: massa, baricentro, momenti baricentrici noti, poi trasporto con Huygens. Integra solo dove serve (densità variabile, curve).',
        'Figura nel piano xy: Jzz = Jxx + Jyy e l’asse z è sempre principale.',
        'Retta per O con versore n: usa la matrice. Retta nel piano per O inclinata di α su x: usa la formula con l’angolo.',
        'Retta che non passa per O: passa per il baricentro, mai direttamente tra due assi non baricentrici.'],
      formulas: [
        'I_r = n · J_O n,   I(α) = Jxx cos²α + Jyy sin²α − 2 Ixy sinα cosα,   Ixy = ∫ xy dm',
        'I_r = I_rO − M d(G, r_O)² + M d(G, r)²   (r_O ∥ r per O)',
        'λ₁,₂ = (Jxx + Jyy)/2 ± √[ ((Jxx − Jyy)/2)² + Ixy² ],   λ₃ = Jzz'] },
    procedureEs2: { title: 'Procedura Esercizio 2 – Dinamica', page: 17, steps: [
      'Gradi di libertà e coordinate lagrangiane, con il verso positivo degli angoli dichiarato.',
      'Posizione del baricentro e dei punti di applicazione delle forze in funzione delle coordinate.',
      'Energia cinetica: König (½ M vG² + ½ IG ω²); asse fisso (½ IO θ̇²); rotolamento (½ IC θ̇², C punto di contatto).',
      'Potenziale di ogni forza: peso −M g yG; molla a lunghezza di riposo nulla tra P e Q −½ k |P − Q|²; coppia M(θ) e3, con θ angolo di rotazione del corpo, ∫ M(θ) dθ; forza costante F in P: F · (P − O); riferimento che ruota con Ω costante attorno a un asse del piano: ½ Ω² I(asse di rotazione), Coriolis è normale al piano e non entra nelle equazioni; forza viscosa: non conservativa, entra come componente lagrangiana Q = F · ∂P/∂q.',
      'Equazioni di Lagrange, poi equilibrio con ∂U/∂q = 0.',
      'Stabilità: con 1 grado di libertà, U″ < 0 stabile e U″ > 0 instabile. Con 2, Hessiano di U definito negativo: U11 < 0 e det H > 0.',
      'Reazioni: equazioni cardinali. All’equilibrio risultante e momento di forze attive e reazioni si annullano; in moto la prima diventa M aG = R(attive) + Φ.',
      'Legge oraria per piccole oscillazioni, con T = ½ A(q) q̇².'],
      formulas: ['A(q_e) η̈ − U″(q_e) η = 0  ⇒  ω² = −U″(q_e) / A(q_e),   η(t) = η₀ cos ωt + (η̇₀/ω) sin ωt'] },
    typicalErrors: { title: 'Errori tipici da controllare in ogni correzione', page: 17, items: [
      'Huygens applicato tra due assi entrambi non baricentrici.',
      'Segno dei prodotti d’inerzia nella matrice: verifica la convenzione del corso una volta per tutte.',
      'Jacobiano ρ dimenticato in coordinate polari; ds sbagliato sulle curve parametriche.',
      'Densità lineare scambiata con quella superficiale: il controllo dimensionale lo scopre subito.',
      'Rotolamento: con θ antiorario il centro avanza verso sinistra, xG = −Rθ + costante.',
      'Riferimento rotante: asse sbagliato. Se ruota attorno a x, conta la distanza da x, cioè ∫ y² dm.',
      'Molla verso la proiezione su un asse: conta solo la coordinata perpendicolare a quell’asse.',
      'Peso dimenticato nel calcolo delle reazioni.'] },
    tacticMR: { title: 'Venerdì 8 gennaio – Tattica in aula (Meccanica Razionale)', page: 10, items: [
      'Leggi tutta la traccia e disegna la figura grande, con assi e angoli orientati.',
      'Fissa un tempo massimo per l’Es.1 (circa il 40% della prova) e rispettalo.',
      'Se un integrale si blocca, lascialo impostato e vai avanti. Nell’Es.2 usa il momento d’inerzia in forma simbolica: l’impostazione vale comunque.',
      'Nell’Es.2 scrivi tutta l’impostazione (gradi di libertà, T, U, equazioni) prima di fare i conti: è la parte che porta più punti.',
      'Ultimi 10 minuti: controllo di dimensioni e segni.'] },
    tacticDIS: { title: 'Mercoledì 27 gennaio – Tattica allo scritto (Disegno)', page: 14, items: [
      'Leggi tutte le tracce e dividi il tempo prima di iniziare. Tieni 10 minuti per il controllo finale.',
      'CAD: apri subito il template; prima viste e sezioni, poi quote, poi cartiglio. Salva ogni 10 minuti.',
      'Sezione conica: prima i punti notevoli, poi gli intermedi; la curva solo alla fine, con il curvilineo.',
      'Tolleranze: scrivi sempre dimensione massima e minima di foro e albero prima di calcolare giochi e interferenze. Così non sbagli i segni.',
      'Ultimi 10 minuti: quote mancanti, tratteggi, cartiglio, nome e firma.'] },
    tdMethod: { title: 'Termodinamica: metodo', page: 21, items: [
      ['Prima passata (2 ore)', '60 minuti: leggi il modulo sugli appunti, poi a libro chiuso scrivi la scheda (le stesse cinque voci di Meccanica Razionale) con le dimostrazioni in passi numerati. 30 minuti: ripeti ad alta voce le dimostrazioni del giorno. 20 minuti: collega ogni formula a un esercizio delle prove passate che hai già svolto, per esempio la S_gen di una valvola o il COP di un ciclo inverso. 10 minuti: ripasso a voce del modulo precedente. In montagna la sessione è di 1 ora e mezza: salta il punto 3.'],
      ['Seconda passata (9–12 gennaio)', 'Per ogni modulo riscrivi le dimostrazioni a libro chiuso, confrontale con la scheda e ripeti a voce solo quelle sbagliate. L’11 e il 12 interrogazione in chat come all’orale, partendo anche da un esercizio.'],
      ['Collocazione', 'Il blocco sta subito dopo pranzo, 14:00–16:00, e la mattina resta a Meccanica Razionale. Cambiare materia dopo pranzo aiuta l’attenzione. Il prezzo per Meccanica Razionale: circa 10 ore in meno prima dello scritto e 8 in meno per l’orale del 19.'],
      ['Giorni senza Termodinamica', '25–26 dicembre, 1–2 gennaio, 8 gennaio. Il 31 dicembre e il 7 gennaio c’è solo 1 ora di ripasso a voce.'],
    ] },
    oralMR: { title: 'Fase 4 – come si prepara l’orale di Meccanica Razionale', page: 10,
      text: 'Dieci giorni per trasformare la teoria già vista in risposte complete: enunciato, dimostrazione, significato fisico, esempio. Il lavoro si fa a voce, non solo sulla carta.' },
    drawingMethod: { title: 'Tavole di Disegno: si risolvono una volta e si disegnano due volte', page: 23, items: [
      'Schizzo a mano libera, 30–40 minuti: vista principale, viste necessarie col metodo europeo, sezioni, quote funzionali. Mandalo in foto a Claude: lo controlla prima che tu disegni.',
      'AutoCAD dal template: circa 3 ore per le prime tavole, 2 ore e mezza dalla quarta.',
      'Controllo finale con Claude (PDF o screenshot), correzioni, poi stato “Completata e verificata”.',
      'Versione su carta con le stesse decisioni: circa 3 ore, con data e firma.'],
      note: 'Lo schizzo evita l’errore più costoso: disegnare due volte, al CAD e su carta, una vista o una quota sbagliata. Secondo le slide della lezione 1, gli errori nelle tavole abbassano il voto finale: nessuna tavola è finita finché non è stata controllata.' },
    disegnoOverview: { title: 'Disegno: due blocchi separati', page: 22,
      text: 'Fino al 27 gennaio: 8 tavole AutoCAD e scritto, circa 60 ore necessarie su 73 disponibili. Dal 30 gennaio al 23 febbraio: 8 tavole su carta e quiz, circa 45 ore (24 di tavole, 20 di quiz) in quasi quattro settimane, tutte la sera; il piano ne mette circa 57. Il rischio adesso non è il tempo ma rimandare: le date restano fisse.' },
  };

  SOS.PLAN = SOS.util.deepFreeze({
    meta: {
      title: 'Piano di studio – sessione invernale 2026/27',
      source: '01_PIANO ORIGINALE/Piano di studio.pdf',
      sourceDate: '2026-12-14',
      version: 1,
      timezone: 'Europe/Rome',
      start: '2026-12-16',
      end: '2027-02-24',
    },
    subjects, exams, phases, topics, traceGroups, traceGoal, days, drawings, drawingStatuses,
    verifications, rules, scenarios, reference,
    kinds: {
      teoria: 'Teoria', esercizi: 'Esercizi', simulazione: 'Simulazione', correzione: 'Correzione',
      ripasso: 'Ripasso', impostazione: 'Impostazione rapida', orale: 'Orale / a voce', tavola: 'Tavola AutoCAD',
      'tavola-carta': 'Tavola su carta', quiz: 'Quiz', organizzazione: 'Organizzazione',
    },
  });
})();
