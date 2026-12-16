/* Vista "Guida": istruzioni d'uso (versione completa in GUIDA.md). */
(function () {
  'use strict';
  const SOS = (window.SOS = window.SOS || {});

  const HTML = `
<div class="prose">
<p class="muted">La guida completa è nel file <span class="mono">02_APPLICAZIONE/GUIDA.md</span>.</p>

<h2>La giornata tipo</h2>
<ol>
<li>Apri <b>Oggi</b>: vedi le attività del giorno con orario, materia, argomenti, tracce e tavole. L’attività in corso è evidenziata.</li>
<li>Finita un’attività, tocca <b>Completata</b>, <b>Parziale</b> o <b>Non completata</b>. “Completata” registra il tempo previsto; “Parziale” apre subito il registro.</li>
<li>Tocca <b>Registro</b> per i dettagli: tempo effettivo, comprensione 1–5, difficoltà, note, argomenti da riprendere, esercizi non riusciti. Se cambi la data “Svolta il”, l’attività conta come recuperata.</li>
<li>La sera apri <b>Ripasso</b>: trovi gli argomenti di 1, 3 e 7 giorni prima (regola del piano) e la coda ordinata per priorità.</li>
<li><b>A fine giornata con Claude:</b> in fondo a Oggi (o nella dashboard) c’è la scheda <b>Fine giornata con Claude</b>: <b>1 · Copia il prompt</b>, incollalo nella chat con Claude dove hai lavorato, poi copia la sua risposta (un blocco JSON) e premi <b>2 · Incolla risposta</b>: vedi l’anteprima e confermi. Registro e simulazioni si compilano da soli.</li>
<li>Ogni qualche giorno esporta un <b>backup</b> dalla sezione Dati.</li>
</ol>

<h2>Piano originale e piano modificato</h2>
<p>Il piano del PDF è in sola lettura. Per cambiare qualcosa usa <b>Pianificazione</b> su un’attività (sposta, modifica, togli) o <b>Aggiungi attività</b> nel registro del giorno. Ogni cambiamento compare in <b>Piano</b>, dove puoi disattivarlo, riattivarlo e confrontare originale ed effettivo.</p>
<p>Al primo avvio ci sono già due modifiche, richieste da te il 14 dicembre: 3 ore il 26 dicembre e il 2 gennaio (simulazione su una traccia 2023 di riserva / recupero di una simulazione saltata). Puoi disattivarle dalla sezione Piano.</p>

<h2>Ripasso intelligente</h2>
<p>Un argomento entra in coda quando lo studi, quando lo segni da riprendere o quando un’attività su di esso resta incompleta. La priorità considera ritardo, comprensione, errori, attività non completate, importanza per l’esame e vicinanza dell’esame. Gli intervalli (1, 3, 7, 14, 30 giorni) si cambiano in Ripasso.</p>

<h2>Simulazioni d’esame</h2>
<p>Sulle attività di tipo <b>Simulazione</b> (registro del giorno e dashboard) c’è il pulsante <b>Start</b>: scegli la durata (2 ore predefinite, la durata del piano, 1 ora o a piacere) e premi Avvia. Da <b>Simulazioni</b> puoi anche avviare una <b>simulazione libera</b>.</p>
<p>Il tempo si calcola dall’orario di inizio salvato, non da un contatore: resta giusto se chiudi la pagina, blocchi lo schermo o cambi scheda. Avvisi (suono, vibrazione e messaggio) a 30 e 10 minuti dalla fine e alla scadenza. Non c’è pausa: <b>Interrompi</b> ferma il tempo e la prova risulta “con interruzioni”. <b>Esercizio finito</b> segna i tempi parziali. <b>Consegna</b> registra il tempo effettivo; alla scadenza la prova si chiude da sola con la durata piena.</p>
<p>Alla consegna (o alla scadenza) l’app ti porta <b>dritto nel registro</b> dell’attività: lì inserisci voto (0–30 e lode), punteggi per esercizio, traccia, errore principale e il <b>resoconto di Claude</b>, oppure incolli direttamente la risposta di Claude. Finché manca il voto la prova è <b>Da correggere</b>, poi diventa <b>Corretta</b>.</p>
<p>In <b>Simulazioni → Andamento</b> vedi se il voto migliora o peggiora, la comprensione nel tempo e gli argomenti più problematici: li valuta Claude nei suoi resoconti, non tu.</p>
<p><b>Su iPad:</b> Safari sospende le pagine in background, quindi un avviso che cade mentre lo schermo è bloccato compare (con il suono) appena riapri la pagina; la chiusura a scadenza registra comunque l’ora esatta. Il suono si attiva al primo tocco sulla pagina; lascia l’iPad non silenziato. Con la pagina del timer aperta lo schermo resta acceso.</p>

<h2>AI Study Advisor</h2>
<p>Scegli il periodo e premi <b>Copia testo per Claude</b>: incolla il testo nella chat. Scarica anche il <b>.json</b> e reimportalo in seguito per confrontare i progressi tra un report e l’altro.</p>

<h2>Dati, backup, PC e iPad</h2>
<ul>
<li>I dati restano nel browser anche chiudendolo. Ogni giorno viene salvata un’istantanea automatica (ultime 10).</li>
<li>Ogni dispositivo e ogni browser ha il suo archivio: non c’è sincronizzazione automatica. Usa un dispositivo “attivo” alla volta e, quando cambi, passa i dati: <b>Dati → Esporta backup</b> su quello aggiornato (su iPad/iPhone si apre il menu Condividi: <b>Salva su File</b> → iCloud Drive), poi sull’altro <b>Dati → Importa backup… → Unisci</b>.</li>
<li>“Unisci” non cancella nulla: per ogni elemento tiene la versione più recente. Prima di ogni importazione viene salvata un’istantanea.</li>
<li>Su iPad e iPhone l’app è all’indirizzo <span class="mono">https://senatoresalvatore20-boop.github.io/STUDY_OS/</span>. Aprila in Safari → Condividi → <b>Aggiungi alla schermata Home</b> e usala sempre dall’icona: funziona anche offline e Safari non ne cancella i dati.</li>
<li>Gli aggiornamenti dell’app arrivano da soli (GitHub Pages), sempre allo stesso indirizzo, alla riapertura. Non spostano i tuoi dati: per quelli serve il backup.</li>
</ul>

<h2>Scelte di trascrizione</h2>
<ul>
<li>Attività senza orario nel piano: compaiono come “senza orario” e, se manca anche la durata, valgono 0 ore.</li>
<li>Fase 4: il primo argomento di ogni giorno è il Modulo A, il secondo il Modulo B; il 14 e il 15 gennaio c’è un solo argomento, usato per entrambi.</li>
<li>Fase 3: la fascia 18:45–19:45 è divisa in 18:45–19:10 (correzione, 25 min) e 19:10–19:45 (Es.2, 35 min), come indicato dalle durate.</li>
<li>Disegno: le due lezioni numerate 9 nel piano sono “9” (catene) e “9 bis” (derivazione e integrazione grafica).</li>
<li>Importanza degli argomenti: per l’Es.1 è la priorità del piano; per l’Es.2 deriva dalla frequenza e dalla tendenza indicate nel piano; per il resto è “alta” finché non la cambi.</li>
</ul>
</div>`;

  SOS.views = SOS.views || {};
  SOS.views.guide = { title: 'Guida', render: (el) => { el.innerHTML = HTML; } };
})();
