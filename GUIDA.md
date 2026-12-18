# STUDY OS – Guida all'uso

Applicazione personale per seguire il piano di studio della sessione invernale
(16 dicembre 2026 – 24 febbraio 2027): Meccanica Razionale, Termodinamica, Disegno.

---

## 1. Avviare l'app

### Sul computer
- **Modo più semplice:** apri `02_APPLICAZIONE/index.html` con doppio clic (Chrome, Edge, Firefox o Safari).
  Funziona senza internet e senza installare nulla.
- **Con un piccolo server locale** (consigliato se vuoi anche l'uso offline “come app”):
  apri un terminale **dentro la cartella `02_APPLICAZIONE`** (in Esplora file: tasto destro → *Apri nel terminale*) e scrivi
  ```
  python -m http.server 8765
  ```
  poi apri `http://localhost:8765`. Funziona ovunque si trovi la cartella.

> I dati vengono salvati **nel browser** con cui apri l'app e sono legati all'indirizzo usato.
> Usa sempre lo stesso browser e lo stesso modo di apertura (doppio clic *oppure* server),
> altrimenti vedrai un archivio vuoto: i dati non sono persi, sono nell'altro.
> **Se sposti la cartella** e apri l'app con doppio clic, alcuni browser la considerano un indirizzo nuovo:
> prima di spostarla fai **Dati → Esporta backup**, dopo lo spostamento **Importa backup… → Unisci**.
> La versione online (iPad, iPhone) non è toccata dallo spostamento.

### Su iPad e iPhone
Safari non può aprire file locali come pagina web: l'app deve stare a un indirizzo web **https**.
L'app è pubblicata con **GitHub Pages** all'indirizzo **https://senatoresalvatore20-boop.github.io/STUDY_OS/**.

1. Su iPad (e iPhone) apri quell'indirizzo in **Safari** → **Condividi → Aggiungi alla schermata Home**.
2. Apri l'app **sempre dall'icona**: si apre a tutto schermo, funziona **anche senza internet**
   (dopo la prima apertura) e Safari non ne cancella i dati.

**Come arrivano gli aggiornamenti** (dal 15 dicembre 2026):
- La cartella `02_APPLICAZIONE` è salvata con **Git** sul PC e copiata nel repository GitHub `STUDY_OS`
  (pubblico: contiene solo l'app, mai i tuoi dati).
- GitHub Pages pubblica quel repository: ogni modifica inviata su GitHub è online da sola in 1–2 minuti,
  **allo stesso indirizzo**. Non c'è niente da trascinare e nessun link nuovo da rimettere sull'iPad.
- LifeOS sta sullo stesso indirizzo di base (`senatoresalvatore20-boop.github.io`): le due app non si toccano i dati.
- L'aggiornamento arriva alla riapertura dell'app (se non lo vedi, chiudila del tutto e riaprila).
  I dati sui dispositivi non vengono toccati.
- Git conserva la storia di tutte le modifiche: una modifica sbagliata si può annullare tornando alla versione precedente.
- **Git e GitHub non spostano i tuoi dati** (registri, voti, ripassi): quelli restano in ogni dispositivo
  e si passano con il backup (vedi sotto).

Altre strade, sconsigliate:
- **Server sul PC nella rete di casa** (`--bind 0.0.0.0`, poi `http://<IP-del-PC>:8765` da iPad):
  solo con il PC acceso, niente uso offline, lo schermo non resta acceso durante il timer.
- **Pagina su claude.ai (artifact)**: lì i download (backup) sono bloccati e la memoria non è garantita.

> Chi ha l'indirizzo può aprire l'app (la struttura del piano), **non i tuoi dati**: quelli stanno solo nei tuoi dispositivi.

### PC e iPad insieme: salvare e caricare i dati
Ogni dispositivo (e ogni browser) ha **il proprio archivio**: non c'è sincronizzazione automatica.
Regola semplice: **un dispositivo “attivo” alla volta**, e quando cambi dispositivo passi i dati.

**Dal PC all'iPad** (per esempio prima di partire):
1. PC: **Dati → Esporta backup** → salva il file `studyos-backup_….json` in iCloud Drive (o OneDrive, o mandalo a te stesso per mail).
2. iPad: **Dati → Importa backup…** → scegli il file da *File* → **Unisci**.

**Dall'iPad al PC** (al ritorno):
1. iPad: **Dati → Esporta backup** → si apre il menu Condividi → **Salva su File** → iCloud Drive (oppure AirDrop/Mail).
2. PC: **Dati → Importa backup…** → scegli il file → **Unisci**.

“Unisci” non cancella nulla: per ogni elemento tiene la versione modificata più di recente, quindi anche se
hai registrato qualcosa su entrambi i dispositivi non perdi niente. “Sostituisci” invece rimpiazza tutto: usalo solo
se vuoi davvero copiare un dispositivo sull'altro. Prima di ogni importazione l'app salva comunque un'istantanea.

Se usi l'app anche dal PC tramite l'indirizzo online (github.io), ricorda che è comunque un archivio separato
da quello aperto con doppio clic su `index.html`.

---

## 2. Le sezioni

| Sezione | A cosa serve |
|---|---|
| **Dashboard** | Conti alla rovescia degli esami, completamento, ore previste e svolte, attività di oggi, stato delle materie, prime voci da ripassare. |
| **Oggi** | Le attività del giorno con orari, argomenti, tracce e tavole; registrazione rapida e dettagliata. |
| **Calendario** | Vista mese, settimana e giorno; filtri per materia; un tocco su un'attività apre il registro. |
| **Ripasso** | Cosa ripassare, entro quando e come (indicato da Claude a fine giornata), coda di ripetizione dilazionata con priorità, ripasso attivo serale (regola 1-3-7). |
| **Simulazioni** | Timer delle prove d'esame, voto, storico, riepilogo e grafico tempo/voto, andamento, tracce dello scritto con il voto; esporta e importa JSON. |
| **Statistiche** | Ore previste/effettive, completamento giornaliero e settimanale, avanzamento per materia, comprensione nel tempo, argomenti problematici, distribuzione del tempo, recuperi e attività saltate. |
| **Materie** | Esami, fasi, argomenti con semaforo verde/giallo/rosso e importanza; stato delle 8 tavole. |
| **Piano** | Modifiche al piano (disattivabili e riattivabili), date reali degli esami, confronto originale/effettivo, fasi, scenari e regole. |
| **Dati e backup** | Backup, ripristino, istantanee automatiche, resoconto del periodo da copiare per Claude, tema chiaro/scuro, registro delle operazioni, azzeramento. |

---

## 3. La giornata tipo

1. Apri **Oggi**. L'attività in corso è evidenziata.
2. Finita un'attività tocca **Completata**, **Parziale** o **Non completata**.
   - *Completata* registra il tempo previsto.
   - *Parziale* apre subito il registro, per indicare quanto hai fatto.
   - Se cambi uno stato già registrato, l'app chiede conferma.
3. Tocca **Registro** per i dettagli:
   tempo effettivo, comprensione da 1 a 5, difficoltà, note, argomenti da riprendere, esercizi non riusciti.
   - **Svolta il**: se l'hai fatta in un giorno diverso da quello previsto, cambia la data:
     l'attività conta come *recuperata* e le ore vanno su quel giorno.
   - Se chiudi senza salvare, la **bozza** resta e te la ripropone alla riapertura.
4. **A fine giornata, con Claude** (al posto di compilare tutto a mano):
   - in fondo a **Oggi** c'è la scheda **Fine giornata con Claude**;
   - **1 · Copia il prompt**: il prompt preimpostato del giorno (attività con i loro ID e argomenti) si copia con un tocco;
     **Vedi il testo** lo mostra. Mandalo nella chat con Claude dove hai fatto esercizi, correzioni e simulazione;
   - Claude risponde con un blocco JSON: copialo e premi **2 · Incolla risposta**;
   - vedi l'anteprima di cosa verrà scritto (stato, tempo, comprensione, note, argomenti da riprendere,
     esercizi non riusciti, voto e resoconto della simulazione, **cosa ripassare, entro quando e come**,
     argomenti ripassati oggi) e premi **Inserisci nel registro**.
     Se aggiorna registrazioni già presenti te lo chiede, e prima salva un'istantanea dei dati.
5. In **Ripasso** trovi le indicazioni di Claude (argomento, scadenza e *come* ripassarlo), la coda per priorità
   e gli argomenti di 1, 3 e 7 giorni prima. Dopo un ripasso tocca **Ripassato** e dai un voto da 1 a 5,
   oppure dillo a Claude la sera: nella risposta lo segna lui. **Non serve** toglie un'indicazione di Claude.
6. Ogni 2–3 giorni: **Dati → Esporta backup** (la dashboard te lo ricorda).

---

## 4. Piano originale e piano modificato

- Il piano del PDF (`01_PIANO ORIGINALE/Piano di studio.pdf`) è trascritto in
  `js/data/plan-data.js` ed è **in sola lettura**: l'app non può modificarlo.
- Ogni cambiamento è una **modifica registrata**:
  - **Pianificazione** su un'attività → *Sposta* (data e orario), *Modifica* (titolo, orario, note), *Togli dal piano*;
  - **Aggiungi attività** nel registro del giorno;
  - **Piano → Date d'esame → Imposta data** (per esempio quando saprai la data dell'orale di Termodinamica).
- In **Piano** trovi tutte le modifiche, con data e motivo: puoi **disattivarle** e **riattivarle**,
  e confrontare ore e attività tra piano originale e piano effettivo.
- Le modifiche non vengono mai applicate da sole: gli **scenari alternativi** del piano
  (Piano B, orale di Termodinamica dopo il 13, ecc.) sono descritti in Piano e si applicano a mano.

### Modifiche già presenti al primo avvio
Le hai chieste tu in chat; sono modifiche normali, disattivabili in **Piano**:
- **sabato 26 dicembre** (14/12): 3 ore, simulazione su una traccia 2023 di riserva;
- **sabato 2 gennaio** (14/12): 3 ore, recupero di una simulazione saltata in montagna oppure una traccia 2023 di riserva;
- **mercoledì 16 dicembre** (16/12), esercizi delle 11:15: Es.1 del 07/01/2019 → Es.1 del 06/07/2022 ed
  Es.1 del 05/09/2019 → Es.1 del 15/10/2020 (restano 27/11/2019 e 25/11/2022).
- **mercoledì 16 dicembre** (16/12), simulazione delle 14:00: la diagnostica completa del 10/01/2024 (già svolta)
  è sostituita dalla diagnostica completa del **03/11/2021**. Il 10/01/2024 resta nella tabella delle tracce
  in Simulazioni, come “non più nel piano”, per segnarne il voto.
- **giovedì 17 dicembre** (17/12), esercizi delle 11:15: tolto l'Es.1 del 02/12/2020 (già svolto);
  restano 10/01/2020, 08/09/2025 e 18/06/2026.
- **giovedì 17 dicembre** (17/12), simulazione delle 14:00: la traccia dell'11/07/2024 è sostituita da quella
  dell'**08/04/2024**.
- **Richiesta del 17/12 sera** (solo Meccanica; Termodinamica e Disegno non cambiano): tolte dal piano le tracce
  e gli esercizi già svolti (vedi *Registro tracce svolte* in Simulazioni) e recuperi del 17/12:
  - ven 18: Es.1 del 19/06/2019 → 09/09/2020, più l'Es.1 del 17/07/2023; la simulazione del 17/12 (16/02/2023
    completa) si aggiunge a quella dell'11/03/2024. Orari: teoria 9–11, esercizi 11:15–13:30,
    simulazioni 14:30–17:00 e 17:30–20:00, correzione 21–22, ripasso 22–22:30;
  - sab 19 cinematica: 15/01/2021 e 27/04/2022 → 20/04/2021 e 06/12/2021; dom 20: Es.2 05/09/2022 → 16/03/2021;
    lun 21: Es.2 16/02/2021 → 19/04/2023; mar 22: Es.2 05/09/2023 e 17/10/2023 → Es.2 15/03/2023 con reazione in O;
  - simulazioni composte (Es.1 di una traccia + Es.2 di un'altra, 2h30): mar 22 (09/11/2023 + 02/09/2026),
    mer 23 (19/04/2023 + 27/06/2023), dom 3 A (21/06/2021 + 17/07/2023), mer 6 B (16/03/2021 + 09/10/2026);
  - mar 29: 10/03/2025 → 19/01/2023; dom 3 sera: Es.2 22/03/2022; mer 6 sera: impostazione dell'Es.2 del 15/10/2020;
    gio 7: Es.1 di riserva del 20/04/2021; 26/12 e 2/01: la nuova riserva al posto delle tracce 2023 (finite).

Le modifiche chieste dopo il primo avvio arrivano da sole con l'aggiornamento dell'app, una volta sola:
se ne disattivi una, resta disattivata.

---

## 5. Ripasso intelligente

Un argomento entra in coda quando:
- **Claude lo indica a fine giornata** (campo `ripasso` della risposta): entro quanti giorni e *come* ripassarlo
  (es. “rifai l'Es.2 del 03/11/2021 senza appunti”). La scadenza è la più vicina tra quella di Claude e quella
  calcolata; il *come* compare sotto l'argomento. Un ripasso registrato (da te o da Claude con `ripassati`)
  chiude l'indicazione; una nuova indicazione sullo stesso argomento sostituisce la precedente;
- lo studi in un'attività registrata con il livello di comprensione;
- lo segni “da riprendere”;
- un'attività su quell'argomento resta parziale o non completata.

**Scadenze:** intervalli di 1, 3, 7, 14, 30 giorni (modificabili in Ripasso).
Dopo ogni ripasso: voto 4–5 → intervallo successivo; 3 → stesso intervallo; 1–2 → si ricomincia dal primo.

**Priorità (0–100)**, somma di:
| Fattore | Peso massimo |
|---|---|
| Ritardo sulla scadenza | 30 |
| Comprensione bassa | 25 |
| Segnalazioni “da riprendere” ed esercizi non riusciti | 20 |
| Importanza dell'argomento per l'esame (modificabile in Materie) | 15 |
| Attività non completate | 10 |
| Esame della materia entro 7 giorni | +10 |
| Indicato da Claude | +15 |

Puoi **rimandare** un argomento di 1, 3 o 7 giorni.

---

## 5 ter. Registro tracce svolte (Meccanica)

In **Simulazioni → Registro tracce svolte** c'è, per ogni traccia, se l'Es.1 e l'Es.2 sono *svolti*,
*iniziati* o *da confermare*. Regole:
1. il piano non assegna mai una traccia o un esercizio già nel registro: se capita, nel registro del giorno
   la traccia compare in giallo con **già svolta**;
2. a parità di argomento si preferiscono le tracce più recenti;
3. *simulazione composta* = Es.1 di una traccia + Es.2 di un'altra, a tempo come una simulazione normale (2h30);
4. quando segni un'attività come **Completata**, i suoi esercizi entrano nel registro da soli (*Parziale* →
   iniziato; "solo cinematica" e "impostazione" contano come iniziato). Gli esercizi fatti fuori piano li
   aggiunge Claude con `tracce_svolte` nella risposta di fine giornata.

In fondo al registro c'è la **riserva** (le tracce 2023 sono finite).

## 5 bis. Simulazioni d'esame

**Avviare**
- Nel registro del giorno e nella dashboard, ogni attività di tipo *Simulazione* ha il pulsante **Start**.
- Scegli la durata: **2 ore** (predefinita), la durata del piano, 1 ora o un numero di minuti. Controlla prova e traccia, poi premi **Avvia**.
- In **Simulazioni → Nuova simulazione libera** puoi cronometrare una prova fuori dal piano.
- Una sola prova alla volta.

**Durante la prova** (pagina del timer)
- Tempo rimanente in grande, ora di fine prevista, tempo trascorso.
- Il tempo è calcolato dall'**orario di inizio salvato**: resta corretto se chiudi la pagina, la ricarichi, blocchi lo schermo o cambi scheda.
- **Avvisi** a 30 e 10 minuti dalla fine e alla scadenza: suono, vibrazione (dove disponibile) e messaggio in alto. L'orologio diventa arancione sotto i 30 minuti e rosso sotto i 10.
- **Esercizio finito**: registra il tempo parziale (Es.1, Es.2, …).
- **Consegna**: chiede conferma e registra i minuti effettivi.
- **A scadenza** la prova si chiude da sola e registra la durata piena (120 minuti con la durata predefinita).
- Non c'è pausa. Se devi fermarti davvero: **Interrompi…** ferma il tempo e sposta la fine; l'interruzione viene registrata e la prova risulta **con interruzioni**. Poi **Riprendi**.
- **Annulla la prova…** la elimina (con conferma).

**Dopo la prova**
- Alla **consegna** (o alla scadenza) l'app ti porta **dritto nel registro** dell'attività: in alto c'è il riquadro
  **Simulazione: voto e resoconto** con voto 0–30 (*e lode* se 30), punteggi Es.1 ed Es.2, traccia svolta,
  errore principale (concettuale, calcolo, impostazione, distrazione) e **Resoconto di Claude**.
  Salvato il voto, lo stato diventa **Corretta**; finché manca è **Da correggere** (registro, dashboard, calendario).
- Il modo più veloce: correggi la prova in chat con Claude e usa **Incolla risposta di Claude** (anche dal riquadro):
  voto, punteggi, errore, **comprensione 1–5, argomenti problematici, punti forti e resoconto** li scrive Claude.
- Se hai fatto la simulazione senza il timer dell'app, scrivi il tempo nel registro e il voto nel riquadro:
  la prova viene registrata lo stesso (risulta “tempo registrato”, non cronometrato).
- L'attività del piano viene segnata come **completata** con il tempo effettivo.
- Le simulazioni libere (senza attività del piano) usano la finestra **Inserisci voto**.

**Storico e grafico** (sezione Simulazioni)
- In alto: simulazioni svolte, tempo medio, voto medio, ultimo voto, miglior voto, quante sono da correggere.
- Grafico: tempo effettivo (barre blu, asse sinistro 0–180 min), voto (linea arancione, asse destro 0–30), media mobile del tempo sulle ultime 3 prove (tratteggiata), linee a 18 e al tuo **obiettivo di voto** (impostabile sopra il grafico). Passa sopra o tocca una colonna per tutti i dettagli.
- **Andamento**, dai voti e dai resoconti di Claude:
  - tendenza del voto: con 4 o più prove la media delle ultime 3 rispetto alle 3 precedenti, prima l'ultimo voto
    rispetto ai precedenti (▲ in miglioramento, ▼ in peggioramento, ■ stabile);
  - **comprensione nel tempo** (giudizio di Claude, 1–5, una linea per prova);
  - **argomenti più problematici**: quante volte Claude li ha indicati e l'ultima volta (le prove recenti pesano di più);
  - l'**ultimo resoconto di Claude**.
- Tabella: data, traccia, tempo effettivo, tempi per esercizio, voto, errore, resoconto (**Leggi** per il testo intero).
  **Registro** apre la registrazione della prova, dove modifichi voto e resoconto; la ✕ elimina una prova (con conferma).
- **Esporta JSON / Importa JSON**: solo le simulazioni. All'importazione quelle già presenti non vengono duplicate. Le simulazioni sono comprese anche nel backup completo e nel report per Claude.

**iPad (Safari): limiti da sapere**
- Con lo schermo bloccato o l'app in background Safari sospende la pagina: un avviso che cade in quel momento compare, con il suono, **appena riapri la pagina**. Il tempo resta comunque esatto e la chiusura a scadenza registra l'ora giusta.
- Il suono si attiva solo dopo un tocco sulla pagina (lo fa già il pulsante Avvia). Tieni l'iPad non silenziato.
- Con la pagina del timer aperta lo schermo resta acceso (iPadOS 16.4 o successivo).

---

## 6. Resoconto del periodo per Claude (facoltativo)

In **Dati e backup → Resoconto del periodo per Claude**: **Ultimi 7 giorni** o **Tutto il piano finora** copiano
un resoconto (totali, materie, attività svolte e non svolte, difficoltà, argomenti da recuperare, coda di ripasso,
modifiche al piano, tavole) da incollare nella chat con Claude per una revisione più ampia, per esempio a fine
settimana. Per la giornata basta la scheda Fine giornata in Oggi. (Prima era la sezione separata *Advisor*.)

---

## 7. Dati e sicurezza

- Salvataggio automatico a ogni azione, nel browser (localStorage). I dati restano dopo la chiusura.
- **Istantanee automatiche:** una al giorno (copia dei dati prima del primo salvataggio della giornata)
  e una prima di ogni ripristino, unione o azzeramento. Si conservano le ultime 10.
- **Nessuna cancellazione senza conferma:** eliminare una registrazione, un ripasso o un report importato,
  disattivare una modifica, ripristinare o azzerare chiedono sempre conferma; l'azzeramento due volte.
- Le eliminazioni sono “segnate” e non cancellate fisicamente: così un'unione di backup
  non fa ricomparire ciò che avevi eliminato.
- Se i dati salvati risultano illeggibili, l'app non li sovrascrive: ne conserva una copia tra le istantanee.
- Due finestre aperte insieme si aggiornano a vicenda.
- **Safari (iPad):** se una pagina web non viene aperta per molte settimane Safari può cancellarne i dati;
  aggiungere l'app alla schermata Home e fare backup regolari evita il problema.
- Il backup (`studyos-backup_….json`) contiene tutto; salvalo per esempio in `03_DATI`.

---

## 8. Scelte di trascrizione (da sapere)

- **Attività senza orario nel piano** (per esempio il ripasso serale dal 21 al 23 dicembre, i pomeriggi in montagna,
  diversi giorni dal 9 al 18 gennaio): compaiono come “senza orario”. Se il piano indica la durata la uso,
  altrimenti valgono **0 ore** nei conteggi. Per questo le ore della fase 4 risultano ~35 invece delle ~62 dichiarate.
- **Ore dichiarate e ore calcolate:** il PDF conta le ore “lorde” (per esempio 9–13 e 14–19 = 9 h, pause comprese);
  l'app somma i blocchi effettivi. Fase 1: ~72 h dichiarate, 67,75 h calcolate.
- **24 dicembre:** la correzione dopo la simulazione inizia alle 11:30, l'ora di fine non è indicata.
- **Fase 3:** la fascia 18:45–19:45 è divisa in 18:45–19:10 (correzione, 25 min) e 19:10–19:45 (Es.2, 35 min).
- **Fase 4:** il primo argomento del giorno è il Modulo A, il secondo il Modulo B;
  il 14 e il 15 gennaio c'è un solo argomento, usato per entrambi.
- **16 gennaio:** l'interrogazione orale simulata conta 60 minuti.
- **Disegno:** le due lezioni numerate “9” nel piano sono “9” (catene) e “9 bis” (derivazione e integrazione grafica).
- **Importanza degli argomenti:** Es.1 = priorità indicata nel piano; Es.2 = frequenza e tendenza indicate nel piano;
  per gli altri “alta” finché non la cambi tu in Materie.
- **Orale di Termodinamica:** data incerta, impostata al 13 gennaio (“dal 13 in poi”) finché non la cambi in Piano.
- Le frasi del piano “con me” / “ti preparo io” sono riportate come “con Claude”.

---

## 9. Struttura dei file

```
02_APPLICAZIONE/
├── index.html              pagina dell'app
├── manifest.webmanifest    installazione su schermata Home
├── sw.js                   uso offline (solo se servita via http/https)
├── GUIDA.md                questa guida
├── assets/                 stile e icone
├── js/
│   ├── core/util.js        date (fuso Europe/Rome, aritmetica senza problemi di ora legale), formati
│   ├── data/plan-data.js   trascrizione del piano originale (sola lettura)
│   ├── core/store.js       salvataggio, backup, istantanee, unione dei dati
│   ├── core/engine.js      piano effettivo = originale + modifiche; stati delle attività
│   ├── core/review.js      ripasso dilazionato e priorità
│   ├── core/stats.js       statistiche
│   ├── core/sim.js         simulazioni: tempo da orari salvati, avvisi, voto, esporta/importa
│   ├── core/report.js      report per Claude
│   ├── core/claude.js      prompt del giorno per Claude e import della sua risposta (registro + simulazioni)
│   ├── ui/                 componenti, grafici, moduli di registrazione
│   ├── views/              le sezioni dell'app (views/sim.js: timer e storico delle simulazioni)
│   └── app.js              avvio e navigazione
└── tests/index.html        test automatici (apri nel browser: 46 controlli)
```

Per aggiornare l'app servita online dopo una modifica ai file, cambia `VERSION` in `sw.js`.
