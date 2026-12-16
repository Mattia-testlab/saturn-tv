# Saturn TV 0.9.21 — Indietro e movimento della freccia

Premi brevemente **Indietro** per aprire il menu. Premilo di nuovo per
chiuderlo. Se sei a schermo intero, la prima pressione esce dal video
a schermo intero. I segnali duplicati del lettore, della pagina e del
telecomando vengono raggruppati. Una conferma tardiva di Play non chiude
un menu aperto dopo il comando.

Un tocco sulle frecce sposta il cursore di 4 pixel. Tieni premuto per
accelerare gradualmente. Al rilascio si ferma e il tocco successivo
riparte a velocità ridotta. Puoi regolare la velocità in **Altro → Cursore**.

Verificato su Chrome con profilo Samsung Tizen 6.0 e puntata 83 di Black
Clover. In tre prove il menu è rimasto aperto dopo i segnali duplicati
e si è chiuso alla pressione successiva. Il test non usa una TV fisica.

# Saturn TV 0.9.20 — apertura protetta e barra del tempo

Con il filtro attivo, quando scegli una puntata sullo stesso sito, Saturn TV
la apre in un riquadro a schermo intero che vieta nuove finestre fin dal
caricamento. Anche il lettore eredita il blocco. Se premi troppo presto e
il video resta fermo, premi **Play** quando il lettore è pronto.

Con le frecce porta il cursore sulla barra del tempo e premi **OK**.
Per le barre riconosciute Saturn TV imposta il tempo del video direttamente,
senza inviare un clic alla pagina. **Blu** apre i comandi della puntata.

Se TizenBrew carica il modulo solo sulla pagina principale, il riquadro
della puntata avvia i comandi anche in assenza di una seconda iniezione.
Finché il lettore esterno non risponde al modulo, Saturn TV usa i tasti
previsti dal sito per Play e pausa. Sul Vidstack verificato, OK sulla barra
seleziona una posizione a passi del 10% fra 0 e 90%. Lo spostamento preciso
ritorna quando il modulo del lettore risponde. I comandi del sito da soli
non confermano il minuto effettivo, l'avvio o il salvataggio della puntata.

Per controllare le liste sulla TV apri **Blu → Altro → Strumenti → Stato
EasyList**. All'avvio e alla ripresa il modulo verifica se sono trascorse
24 ore dal controllo riuscito. Dopo un errore riprova al primo controllo
utile passata un'ora. «Filtro integrato attivo» indica che non è disponibile
una copia della lista. La data indica quando il modulo ha salvato la lista.

La protezione del riquadro richiede che Saturn TV sia già attivo al momento
della selezione. Non copre una pagina aperta direttamente prima che TizenBrew
carichi il modulo. I test su Chrome con profilo Samsung simulano il telecomando
e la ripresa della sessione. Resta da verificare il comportamento sulla TV.

# Saturn TV 0.9.19 — Play senza clic sulla pagina

Con il filtro attivo, usa il tasto **Play/Pausa** del telecomando, **OK**
sul video oppure **Blu → Play / Pausa**. Il modulo usa direttamente i comandi
HTML del video originale. Il cambio di stato non richiede un clic sul pulsante
del sito, che può essere intercettato dalla pubblicità.

Se il video non è disponibile o il browser rifiuta l’avvio, il modulo segnala
il problema senza ripiegare sul clic. Se il lettore incorporato non conferma
il comando entro quattro secondi, la barra propone **Riprova lettore** anche
se il riquadro non ha il focus. Questo controllo è indipendente dalla verifica
del telecomando della 0.9.18. Funziona finché la pagina di Saturn TV rimane attiva.

Il banco distingue il clic pubblicitario simulato, che Play deve evitare,
da un reindirizzamento forzato separatamente per verificare il recupero.

# Saturn TV 0.9.18 — recupero senza tasti e ottimizzazione

Se un annuncio assorbe **Blu** e **Indietro**, attendi circa quattro secondi.
Se compare **Riprova lettore**, premi **OK**. Evita la pressione lunga di
Indietro, che sulla TV può chiudere TizenBrew. Il recupero richiede che Saturn
TV sia ancora attivo. Una finestra esterna a TizenBrew resta fuori dal suo controllo.

- Quando il lettore ha il focus il modulo ne verifica la risposta ogni 1,5 s,
  con 2 s di attesa. Se smette di rispondere torna alla barra. Il controllo si
  interrompe in background o quando il focus lascia il riquadro.
- Il filtro riconosce anche piccoli iframe dentro una copertura a schermo intero.
  Su una pagina esterna con provenienza verificata dal sito o dal lettore,
  il recupero tenta il ritorno automatico dopo due secondi.
- I domini EasyList senza opzioni condividono la stessa struttura di memoria.
  Il modulo raggruppa i cambiamenti simultanei di ciascun elemento e riduce
  le misure del layout e gli aggiornamenti del cursore a vuoto.
- Il banco Chrome simula il profilo Samsung Tizen 6.0 a 1920×1080 con
  Navigation API disattivata. Verifica anche il blocco dei tasti dopo il
  primo avvio del player senza un nuovo caricamento della pagina.

# Saturn TV 0.9.17 — avvio diretto su Samsung

TizenBrew apre di nuovo il sito direttamente, come nella 0.9.12. Il modulo
può arrivare a pagina già caricata, soprattutto al primo avvio. Il filtro
controlla anche i reindirizzamenti via meta refresh e limita destinazioni
dei moduli e URL di base. Dove disponibile, la Navigation API intercetta
anche le navigazioni esterne annullabili. Le richieste partite prima del
caricamento del modulo possono sfuggire ai controlli.

- **Blu → Salta sigla** avanza di 90 secondi dal punto attuale. Se resta
  meno tempo del salto, il video rimane dov’è. In **Altro → Durata sigla**
  premi OK per cambiare durata fra 30, 45, 60, 75, 90, 105, 120, 150 e 180 s.
- A fine video, se esiste una puntata successiva della stessa serie,
  hai 10 secondi per annullare con **OK** o **Indietro**. Il passaggio
  si annulla anche quando l’app va in background. Per disattivarlo usa
  **Altro → Prossima automatica**. Il modulo gestisce il messaggio di fine
  del lettore incorporato al posto dell’Autonext immediato del sito.
- La nuova pagina tenta di avviare il video una sola volta. Se il browser
  blocca l’avvio automatico puoi usare Play. Le preferenze restano sulla TV.

Il banco locale verifica sia l’avvio con pagina pronta sia l’iniezione anticipata.

# Saturn TV 0.9.16 — Ultima puntata

**Indietro** o **Blu** apre la barra. Al posto di Black Clover 70,
**Ultima puntata** riapre sullo stesso televisore l’episodio più recente
di cui è partita la riproduzione. Il minuto non viene salvato. Fino alla
prima riproduzione usa l’ultima pagina episodio registrata dalle versioni
precedenti. Se manca anche quella, il pulsante rimane disattivato.

Un preferito fissato alla barra compare come pulsante separato.

# Saturn TV 0.9.15 — ripresa e apertura delle puntate

Il filtro si attiva anche sul catalogo e nel lettore. Alla riapertura
ricontrolla le coperture trasparenti e i riquadri a schermo intero.
Se il lettore ha il focus deve rispondere a una nuova verifica entro due
secondi, altrimenti il telecomando torna su **Riprova lettore**.
La selezione di una puntata protegge anche gli eventi che precedono il clic.

Premi **Indietro** per chiudere una copertura o uscire dallo schermo intero.
Con **Blu** controlla che la barra mostri **0.9.21**. Se il lettore rimane
bloccato, seleziona **Riprova lettore** nella barra della puntata.

Il banco Samsung verifica anche il ripristino della pagina, una copertura
invisibile e un riquadro pubblicitario che si attiva in ritardo.

# 0.9.14 — aggiornamento automatico EasyList

Saturn TV aggiorna [EasyList](https://easylist.to/easylist/easylist.txt) ed
[EasyList Italy](https://easylist-downloads.adblockplus.org/easylistitaly.txt)
in background quando apri l’app o torni alla pagina. Ogni feed viene scaricato
al massimo una volta ogni 24 ore. Se un download fallisce, il modulo conserva
l’ultima copia valida e riprova dopo un’ora alla successiva apertura. Le
protezioni integrate sono disponibili anche al primo avvio offline.

Il modulo applica i formati supportati per domini, URL, popup e selettori
specifici di AnimeSaturn e del lettore, comprese le relative eccezioni. Il
filtro per URL agisce sulle richieste intercettabili dal modulo. Per i
domini ufficiali filtra soltanto gli script individuati da una regola
precisa. **Strumenti → Stato EasyList** mostra la data dell’ultimo
aggiornamento riuscito per ciascun feed e segnala l’uso della copia salvata.
I feed sono forniti dagli autori di EasyList secondo la
[licenza pubblicata dal progetto](https://easylist.to/pages/licence.html).

## Simulazione Samsung 2021

Avvia il banco locale a porta 8766 come indicato in **Verifica**. Apri Chrome
con un profilo temporaneo dedicato e la porta DevTools locale 9266. Da macOS,
partendo dalla directory del progetto:

```sh
mkdir -p work
profile="$(mktemp -d "$PWD/work/saturn-chrome.XXXXXX")"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --user-data-dir="$profile" --headless --remote-debugging-address=127.0.0.1 \
  --remote-debugging-port=9266 about:blank
```

In un altro terminale, esegui `node test/samsung-browser.cjs` con Node 22 o
successivo. Il banco simula il profilo Samsung Tizen 6.0 a 1920×1080 e
l’iniezione prima di `head` e `body`. Verifica il redirect su schermata bianca
tre volte, l’uscita dal fullscreen del player simulato, i tasti Samsung e il
passaggio alla puntata successiva. Il banco verifica anche la ricezione delle
regole in background, il blocco per URL, il filtro dei riquadri e la tutela
dei controlli video e dei campi di ricerca.
Il motore è quello del Chrome installato sul Mac. Il collaudo sul firmware
della UE50AU9070UXZT resta da eseguire.

# 0.9.13 — filtro all’avvio e recupero del telecomando

TizenBrew avvia il filtro all’inizio della pagina. Nelle puntate, il modulo
limita gli script e gli iframe esterni, protegge il lettore originale e toglie
gli iframe estranei a schermo intero, inclusi quelli vuoti o con `srcdoc`.

- **Indietro** chiude un annuncio separabile oppure esce dal fullscreen del
  video. Se un redirect interno trattiene il telecomando, la barra riprende il
  focus dopo due secondi senza risposta dal lettore.
- **Blu** apre la barra. **Riprova lettore** riapre il lettore della puntata in
  corso. **Torna a Saturn TV** apre la home del sito. Per una finestra aperta
  fuori da TizenBrew, usa **Home → TizenBrew** sul telecomando.
- La lista in [ad-domains.json](ad-domains.json) include sei domini già osservati
  con regole di blocco del dominio in [EasyList](https://easylist.to/easylist/easylist.txt).
  Con lo user-agent Samsung, nelle puntate Black Clover 50 e 51 l’HTML caricava
  `aqle3.com` nella pagina e `acscdn.com` nel lettore. Il filtro conserva
  sia i domini integrati sia l’ultima lista valida se GitHub è irraggiungibile.
- Come opzione, sulle Samsung si può usare **Impostazioni → Rete → Stato rete
  → Impostazioni IP → Impostazione DNS → Inserisci manualmente**. Il DNS
  pubblico predefinito di AdGuard è `94.140.14.14`. Il DNS filtra per dominio.
  La gestione dei riquadri e del telecomando rimane nel modulo.
  [Istruzioni AdGuard per Samsung Smart TV](https://adguard-dns.io/en/public-dns.html#samsung-smart-tv)

# Correzione 0.9.12 — Play nel lettore originale

Il filtro rimuove il riquadro trasparente che intercetta Play anche dentro il lettore. Il browser isola il lettore incorporato, permettendogli di eseguire il suo codice e riprodurre il video, e applica restrizioni sulle nuove finestre e sulla navigazione della pagina principale.

# Correzione 0.9.11 — selezione puntata

Quando il filtro è attivo, sulle pagine delle puntate rimuove il livello trasparente a tutta pagina che intercetta i clic pubblicitari, anche se era già presente quando TizenBrew ha caricato il modulo.

# Indietro sugli annunci · 0.9.10

Su un riquadro fisso che copre quasi tutto lo schermo, premi **Indietro**. Saturn TV cerca il riquadro sotto il centro dello schermo, lo nasconde e ne salva la firma quando è riconoscibile. Puoi annullare la rimozione dalla barra. Sul video il tasto mantiene la funzione di uscita dal fullscreen.

Se TizenBrew carica il modulo su una pagina pubblicitaria esterna, **Indietro** torna alla puntata quando il browser comunica il suo indirizzo, altrimenti alla home. Alle visite successive alla stessa origine pubblicitaria il modulo torna direttamente alla home. Una finestra aperta da un’altra app riceve i propri comandi.

# Correzione 0.9.9 — protezione durante il caricamento

- Sulle pagine episodio il filtro attiva una regola del browser per gli script e
  gli iframe caricati dopo il modulo. Sono ammessi il sito, il player e le risorse
  autorizzate per il player e la verifica del sito.
- Gli iframe con origini estranee vengono anche respinti durante l'inserimento.
  Se uno di essi entra in fullscreen nativo, il modulo prova a farlo uscire.
- Sul sito **Blu** porta direttamente a **Nascondi annuncio**. Fuori dal sito,
  **Blu** o **Indietro** tornano a Saturn TV se TizenBrew controlla la scheda.
- Per una finestra o app aperta dalla TV usa **Home → TizenBrew**. La regola del
  browser si applica alle risorse successive all'iniezione del modulo.

# Correzione 0.9.8 — cambio puntata e annunci a schermo intero

- Il telecomando segue gli indirizzi delle puntate pubblicati dal sito, anche
  quando la pagina è stata aperta da un vecchio collegamento. Il cambio non
  invia un clic simulato ai gestori pubblicitari della pagina.
- Se un iframe esterno sovrapposto cattura il focus, il modulo riporta il
  telecomando su **Nascondi annuncio**. Video, iframe del player e dialoghi
  protetti restano fuori dalla selezione.
- Indietro invia al player incorporato un comando esplicito di uscita dal
  fullscreen. Dopo il cambio di iframe, un vecchio stato fullscreen non
  impedisce l'apertura della barra.

# Novità 0.9.7 — gestione degli annunci

- Se si apre una pagina esterna ancora controllata da TizenBrew, **Indietro**
  o **Torna a Saturn TV** riaprono la home del sito. Se la TV apre un'altra app
  o una finestra separata, usa **Home** sul telecomando e riapri TizenBrew.
- **Indietro → Nascondi annuncio** rimuove un riquadro sovrapposto separabile.
  Il pulsante diventa **Annulla rimozione**. Le regole riconoscibili vengono
  ricordate sul dispositivo. Lettore, moduli di ricerca e finestre di dialogo
  sono esclusi dalla selezione.
- Il modulo controlla `ad-domains.json` all'apertura della pagina, al massimo
  una volta all'ora. Accetta solo domini, mantiene la lista integrata e riusa
  l'ultima copia valida se il download fallisce. Per estenderla, aggiorna quel
  file su `main`, senza cambiare il tag o il modulo installato sulla TV.

# Correzione 0.9.6 — annunci e rientro

- Aggiunti aqle3.com e sootoarathus.net al filtro: il primo loader è stato
  osservato nella pagina della puntata e carica il secondo dominio.
- I pulsanti della barra intercettano anche pointerdown/up e mousedown/up;
  il clic esegue una sola azione e non prosegue verso altri listener successivi.
- Sulle pagine Amazon riconosciute e sui domini pubblicitari bloccati, quando
  TizenBrew inietta ancora il modulo nella pagina principale, compare un pulsante
  per tornare al sito. Indietro e OK eseguono lo stesso rientro.
- Non garantisce il recupero di finestre separate non controllate da TizenBrew,
  né blocca retroattivamente script già eseguiti prima dell’iniezione.
- Verificati 50 test automatici; il percorso esatto sulla TV resta da collaudare.

# Novità 0.9.5

- Preferiti: seleziona una voce per aprirla, mostrarla nella barra o rimuoverla.
  La rimozione si può annullare finché la pagina resta aperta.
- La barra mantiene sei pulsanti: il preferito scelto sostituisce Black Clover 70.
- Riprendi si chiama Ultima puntata: riapre la pagina, senza promettere il minuto.
- Prima che il player sia disponibile, i comandi uguali vengono accorpati;
  dopo cinque secondi o un cambio pagina sono scartati.
- Filtro pubblicitario e regole overlay invariati rispetto alla 0.9.4.

# Saturn TV 0.9.4 — player originale del sito

Modulo TizenBrew per la Samsung UE50AU9070UXZT. Questa versione integra il supporto
al player HTML5 Vidstack (selezionato automaticamente per evitare blocchi e lag dello
schermo nero su Tizen), controlli rapidi per episodio successivo e precedente richiamabili
con il tasto Indietro, puntata di riferimento Black Clover 70 e ripristino istantaneo
della freccia del cursore dopo l'uscita da schermo intero.

## Installazione e aggiornamenti

Usare sempre questa unica voce GitHub in TizenBrew:

    Mattia-testlab/saturn-tv

Se è già presente, aprire quella: non aggiungere una nuova voce per ogni release.
Gli aggiornamenti vengono pubblicati nello stesso repository, sul ramo main,
e contrassegnati da un tag di release SemVer per il CDN usato da TizenBrew.
Il tag viene pubblicato dallo sviluppatore: il nome inserito sulla TV resta uguale.
I suffissi @v0.x fissano una versione e non sono il canale da usare normalmente.

Il servizio TizenBrew può tenere il vecchio codice in memoria. Quando una nuova
versione non compare, tenere premuto Accensione fino al logo Samsung, quindi
riaprire TizenBrew e la voce senza suffisso. Aggiorna pagina non svuota questa
cache. La verifica va fatta sul numero mostrato dalla barra del modulo.

Il Mac può rimanere spento durante l’uso sulla TV. Il banco locale è soltanto
uno strumento di sviluppo separato.

## Telecomando e cursore

- OK clicca il controllo originale sotto la freccia.
- Tocco breve: 4 pixel, con 120 ms di soglia prima della corsa continua.
- Pressione prolungata: animazione con requestAnimationFrame e accelerazione
 progressiva da 90 a 600 px/s. Coordinate frazionarie e transform GPU; niente
 salto iniziale di 28 px e niente salto supplementare per ogni evento repeat.
- Rilascio, perdita del focus e watchdog fermano il movimento. Scorrimento di
 pagina e liste segue il movimento, senza il precedente moltiplicatore 4×.
- In fullscreen i tasti restano al player. Indietro usa l’uscita standard/WebKit
 o il pulsante di uscita originale nel fallback fullscreen del sito.
- Fuori dal fullscreen, Indietro o Blu aprono la barra completa: Play/Pausa,
 Schermo intero, puntata precedente e successiva, Ultima puntata, Altro e Nascondi annuncio. È nascosta inizialmente.
- Con il filtro attivo Play/Pausa comanda direttamente il video originale.
 Schermo intero usa il pulsante del sito. Il modulo non crea un altro lettore.
- Altro contiene anche Ultima puntata, Preferiti, Home, velocità cursore e overlay automatici.
- Strumenti conserva Aggiorna, filtro ON/OFF, Nascondi overlay e ricordalo,
 Annulla rimozione, Stato lettore e Versione attiva. Indietro dai sottomenu torna
 alla barra principale. Preferiti e velocità usano le chiavi di memoria esistenti.

### Ricerca e tastiera Samsung (0.9.2)

- Fine/Ricerca Samsung (65376) e Annulla (65385) rilasciano il campo di testo.
  Le frecce e OK tornano al cursore: si può selezionare una serie nei risultati.
- Durante la scrittura, Indietro chiude prima il campo; la pressione successiva
  apre la barra. Blu apre direttamente la barra. Chiuderla non riapre la tastiera.
- Invio normale conserva l’invio del form del sito e rilascia il campo dopo
  l’azione predefinita. L’Invio durante la composizione non interrompe la scrittura.
- La scorciatoia Cerca sceglie il campo visibile; se la ricerca mobile è chiusa,
  usa il pulsante Cerca originale del sito. Checkbox e slider non sono campi testo.

La gestione dei codici IME e della rimozione del focus segue la
[documentazione Samsung](https://developer.samsung.com/smarttv/develop/guides/user-interaction/keyboardime.html).
Il banco `/search.html` simula i codici Samsung e consente di provare la sequenza
ricerca → Fine → frecce → OK. Non emula la tastiera del firmware fisico.

La precisione del singolo tocco e la curva di movimento sono controllate nei test.
La cadenza e il frame rate del telecomando sul firmware Samsung richiedono il
collaudo fisico; non si dichiara una equivalenza con un mouse hardware.

## Compatibilità dei clic

Il JW Player attuale usa Pointer Events quando disponibili. Inviare soltanto
mousedown/mouseup non attivava i suoi controlli nel banco reale. Il bridge ora
invia pointerdown/pointerup e il normale click, con coordinate locali, senza
invocare play/seek/fullscreen. Sui motori senza Pointer Events usa gli eventi mouse.

Un puntatore virtuale non ha una cattura hardware: durante il solo dispatch sono
protetti i metodi set/releasePointerCapture degli antenati del bersaglio, ignorando
solo NotFoundError per l’ID sintetico. I metodi sono ripristinati immediatamente.
I puntatori e gli errori reali non sono modificati. Origine, finestra mittente e
coordinate del bridge sono verificati. Il focus usa preventScroll.

## Filtro annunci

Sono bloccati popup e domini pubblicitari identificati, incluso il loader acscdn.com e viowrel.com
osservato nell’iframe del sito. Le richieste del player e dei video passano inalterate.
La pulizia cosmetica automatica riguarda marcatori pubblicitari, domini noti e
regole apprese usando Nascondi overlay. La rimozione manuale seleziona riquadri
fissi grandi esterni al player; Annulla li ripristina e sospende l’automatismo.
Video, contenitore e controlli del player sono protetti. Non nasconde qualsiasi
riquadro bianco indiscriminatamente. L’osservatore generale ignora style/class e
i nodi di testo; solo gli overlay già riconosciuti con ID hanno un osservatore
specifico, esterno al player. Questo filtro non equivale a uBlock Origin e non garantisce il blocco
di ogni inserzione caricata prima dell’iniezione del modulo.

## Verifica

   npm test
   node --check saturn.js
   node test/build-browser-fixture.cjs
   python3 -m http.server 8766 --bind 127.0.0.1 --directory test/.browser

Aprire http://127.0.0.1:8766/ e /bridge.html. La copia di test ammette i due host
locali del banco; quella distribuita ammette soltanto il sito e il player ufficiali.

   python3 test/real-player-debug.py

Aprire http://127.0.0.1:8768/ . Il banco carica il provider e la playlist originali;
il video è richiesto dal browser e non viene salvato su disco. HTML/asset/playlist
passano da un proxy locale per la prova, con il normale Referer del player. Non è
un emulatore del firmware TV e non costituisce una prova completa del filtro.

Le prove reali sul Mac hanno verificato avvio con OK sul Play originale, avanzamento
del video 1280×720 con readyState 4, clic sulla timeline, ingresso e uscita dal
fullscreen del sito, con un solo video e senza controlli di riproduzione aggiunti.
L’audio del browser di prova è silenziato; non si dichiara verificato l’ascolto.
Anche le scorciatoie della barra 0.9.1 hanno avviato il video originale (readyState 4)
e il suo fullscreen nel banco reale sul Mac. La verifica finale sulla Samsung resta necessaria.

`saturn.js` e `saturn-0.9.21.js` sono identici. Le vecchie copie 0.6/0.7/0.8/0.9 sul ramo
aggiornabile sono alias di compatibilità; i tag Git pubblicati restano immutati.
L’esperimento 0.8.0 è archiviato e non è il player attivo. I file legacy sono
conservati per consultazione e non rientrano nella suite corrente.

Per chi pubblica: jsDelivr senza suffisso seleziona l’ultima release SemVer,
non semplicemente l’ultimo commit main. Ogni release deve quindi includere il tag
corrispondente prima del controllo del canale stabile.
[Documentazione jsDelivr](https://www.jsdelivr.com/documentation).
