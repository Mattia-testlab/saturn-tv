# Verifica Saturn TV 0.9.20 del 16 dicembre 2026

Chrome desktop con profilo Samsung Tizen 6.0, 1920 × 1080 e Navigation API
disattivata. Il test non usa il firmware Samsung. La sospensione e la ripresa
sono simulate. Per le verifiche di rete è stato usato un profilo temporaneo.

## Riproduzione

Pagina intermedia di Black Clover, episodio 83, poi selezione con frecce e OK.
La prima simulazione caricava il modulo in ogni riquadro. Con una sola sessione
CDP basata sul [caricatore TizenBrew 2.0.5](https://github.com/reisxd/TizenBrew/blob/v2.0.5/tizenbrew-app/TizenBrew/service-nextgen/service/utils/debugger.js)
il modulo mancava nel lettore e Play lasciava il video a zero anche senza popup.
Il riquadro della puntata ora avvia il modulo locale se manca. Per il lettore
separato usa i messaggi da tastiera accettati dal [player del sito](https://play.saturncdn.net/assets/js/embed/embed.js)
finché il modulo non risponde.

| Prova finale | Video dopo l'avvio | Tempi dopo tre selezioni | Nuove finestre | Blu |
| --- | --- | --- | --- | --- |
| Una sessione, clic dopo 850 ms | 4,0 s | 289, 861, 146 s | 0 | barra aperta |
| Modulo in ogni riquadro, OK | 3,9 s | 331, 831, 157 s | 0 | barra aperta |

Le selezioni miravano al 23%, 58% e 11%. Il lettore Vidstack in modalità
di riserva riceve i tasti 2, 6 e 1. Il video avanzava ancora cinque secondi
dopo l'ultimo controllo. Una finestra bloccata da sola non equivale a Play riuscito.
Il test non garantisce il comportamento di altre versioni del lettore o di altri annunci.

## Liste

Il file stabile 0.9.19 scaricato da jsDelivr ha ricevuto EasyList 202612161620
e EasyList Italy 202612161612. Sono state salvate 54.032 e 776 regole compatibili.
Due elementi script inerti con domini presenti nelle liste sono stati respinti.
Sul medesimo profilo la 0.9.20 ha riusato la copia senza richieste aggiuntive.
Simulando l'ultimo controllo 25 ore prima, entrambe le richieste sono ripartite
e le copie sono state salvate con orari nuovi. Non è stato necessario cambiare
l'orologio di sistema. Nessun dato sullo stato delle liste nella TV fisica.

## Regressioni locali

89 test Node superati. Il banco test/samsung-browser.cjs verifica anche la
puntata senza script iniziale, il tentativo di popup prima del caricamento,
la ripresa e il recupero dei tasti. I test locali usano liste di esempio.
