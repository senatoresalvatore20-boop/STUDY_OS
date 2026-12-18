# Note per Claude – progetto STUDY OS

Contesto per riprendere il lavoro in una nuova sessione (la cartella del progetto può essere stata spostata).

## Il progetto
- Struttura: `STUDY_OS/00_ANALISI`, `01_PIANO ORIGINALE` (piano di studio in PDF, **non va mai modificato**),
  `02_APPLICAZIONE` (l'app), `03_DATI` e `04_REPORT` (backup e report dell'utente), `05_DOCUMENTAZIONE`.
- STUDY OS è un'app web personale per la sessione invernale 16/12/2026 – 24/02/2027:
  Meccanica Razionale (MR), Termodinamica (TD), Disegno (DIS). Università: Unisa.
- Tecnologia: HTML/CSS/JS senza framework, script classici (niente moduli), namespace globale `window.SOS`,
  dati in localStorage. Funziona sia aprendo `index.html` dal disco sia servita via http.
- `02_APPLICAZIONE` è un repository Git (ramo `main`) collegato al repository GitHub
  `senatoresalvatore20-boop/STUDY_OS`, pubblicato con **GitHub Pages** (ramo `main`, cartella radice) all'indirizzo
  **https://senatoresalvatore20-boop.github.io/STUDY_OS/**, usato da iPad e iPhone come app della schermata Home.
  Netlify non si usa più (scelta dell'utente, come per LifeOS, per non avere la scritta di Netlify).
  Il repository è pubblico: non metterci mai dati personali (backup, report, PDF: vedi `.gitignore`).
- L'origine `senatoresalvatore20-boop.github.io` è condivisa con LifeOS: chiavi di localStorage sempre con prefisso
  `studyos.`, cache del service worker sempre con prefisso `studyos-` (sw.js cancella solo quelle). Mai
  `localStorage.clear()` né cancellare cache o dati di altre app.
- Dopo ogni modifica ai file: aumentare `VERSION` in `sw.js`, verificare, poi commit e push
  (`git` è in `C:\Program Files\Git\cmd\git.exe`; l'accesso a GitHub è già salvato). GitHub Pages ripubblica
  da solo in 1–2 minuti. Nome ed email dei commit sono impostati nella configurazione locale del repository.
- I dati dell'utente (localStorage) non passano da Git/GitHub: tra PC e iPad si spostano solo con il backup.
- Guida completa per l'utente: `GUIDA.md` (e la sezione Guida nell'app, `js/views/guide.js`).
- Test automatici: `tests/index.html` (50 test) da aprire nel browser, servito via http.
- Fine giornata con Claude chat: scheda “Fine giornata con Claude” solo in fondo a Oggi
  (ui/claude-ui.js → endOfDayCard): copia del prompt (core/claude.js → prompt) e “Incolla risposta”
  (JSON kind `studyos-giornata`: `attivita[]` per il registro, `simulazioni[]` con voto e resoconto → `sim.review`,
  `ripasso[]` {argomento, tra_giorni, come} → `state.reviewPlan` (alimenta la coda in core/review.js),
  `ripassati[]` {argomento, voto} → ripassi registrati che chiudono le indicazioni aperte).
  Alla consegna di una simulazione del piano si va al registro dell'attività (riquadro voto e resoconto).
- Modifiche al piano chieste in chat: mai toccare `plan-data.js` (trascrizione del PDF). Aggiungerle a
  `setupModifications()` in `js/core/store.js` con un id nuovo `mod-setup-…`: sono nello stato iniziale e
  `migrate()` le aggiunge una volta sola a chi ha già dati. Aggiornare GUIDA.md (sezione 4) e i test.

## Regole date dall'utente (da rispettare sempre)
- Non modificare il documento originale; non eliminare attività; non inventare date, orari o argomenti;
  non modificare autonomamente la distribuzione delle materie. Se un'informazione non è chiara, segnalarla.
- Salvare i file del progetto solo in `02_APPLICAZIONE`.
- Prima di eliminare, modificare o sostituire dati dell'utente, chiedere conferma.
- Verificare tutte le funzionalità prima di considerare concluso un lavoro; commenti nel codice dove utili.
- L'utente scrive in italiano: rispondere in italiano.

## Semplificazione del 16/12/2026 (v1.5.0, chiesta dall'utente)
- Dashboard senza doppioni: tolti Fine giornata, riquadro Simulazioni, grafici ore e distribuzione del tempo
  (sono in Oggi, Simulazioni e Statistiche).
- Tracce dello scritto spostate da Materie a Simulazioni (in fondo, richiudibili); tolta la tabella “Da verificare”
  (i dati `state.verifications` restano nel backup).
- Tolte le sezioni Advisor e Metodo; il resoconto del periodo per Claude è una scheda in Dati e backup
  (`state.importedReports` resta nel backup, senza interfaccia).

## Registro tracce svolte (17/12/2026, v1.6.0)
- `js/core/tracelog.js`: elenco dato dallo studente (SEED, in `state.doneTraces`, aggiunto una volta da migrate con
  `meta.tracelogSeed`), riserva (RESERVE), registro calcolato (seed + attività MR completate + simulazioni corrette),
  `conflicts()` per l'avviso “già svolta” in Oggi. Claude aggiunge gli esercizi fuori piano con `tracce_svolte[]`.
- Regole permanenti dello studente: mai assegnare una traccia/esercizio del registro; a parità di argomento le tracce
  più recenti; "simulazione composta" = Es.1 di una + Es.2 di un'altra, 2h30; esercizio svolto → nel registro.
- Le 19 modifiche del 17/12 sera sono in `setupModifications()` (helper `ed()`), solo Meccanica.
  Da confermare con lo studente: 14/07/2025 (Es.1 ed Es.2), Es.2 del 27/04/2022, Es.1 del 14/01/2022.

## Stato al 15/12/2026
- Funzioni: dashboard, registro giornaliero, calendario, ripasso dilazionato, simulazioni d'esame
  (timer da orari salvati, durata predefinita 2 h, avvisi a 30/10 min, voto, storico e grafico tempo/voto),
  statistiche, materie, Advisor (report per Claude), piano originale/modifiche, metodo, dati e backup.
- Logo: ingranaggio con fiamma e tre archi nei colori delle materie, su blu che richiama Unisa
  (`assets/icon.svg`, PNG 180 e 512 generate da questo SVG).
- PC e iPad non si sincronizzano: si passano i dati con Dati → Esporta backup / Importa backup… → Unisci
  (su iPad il backup usa il menu Condividi → Salva su File, cartella iCloud Drive).
- All'avvio, se qualcosa va storto, `index.html` mostra un riquadro di diagnosi (file mancanti, errori).
- Da fare quando l'utente lo chiede: data vera dell'orale di Termodinamica (ora "dal 13/01, incerta");
  orario reale dell'utente per il 21–24/12, diverso dal piano (da gestire con modifiche al piano, mai da sole).
