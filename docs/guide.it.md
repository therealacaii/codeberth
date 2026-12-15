# Installazione e primo avvio

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth è compatibile con l’app mobile di OpenCode. Sul Mac, apri le impostazioni di abbinamento dei dispositivi in Codeberth e scansiona il codice QR con OpenCode sul telefono.

Senza Developer ID né autenticazione notarile Apple. Il servizio cloud può richiedere account, chiave e pagamento. GitHub è facoltativo. La cronologia è locale. Il servizio cloud riceve richiesta e contesto. Le regole di accesso possono richiedere conferma.

1. Dalla versione scelta, scarica il file del tipo `Codeberth-2.5.0-22-arm64.dmg`. Gli archivi *Source code* non sono programmi di installazione.
2. Apri l’immagine disco e trascina Codeberth in «Applicazioni». Espelli l’immagine disco e avvia l’app da «Applicazioni».
3. Se macOS blocca il primo avvio, verifica la fonte del download. Puoi autorizzare la singola app in «Impostazioni di Sistema → Privacy e sicurezza».
4. Apri la cartella del progetto, quindi scegli un provider disponibile e un modello. Puoi partire da una chat vuota o importare conversazioni esistenti.

## Configurazione del simulatore iOS

Apri il pannello del simulatore accanto alla chat. Se non hai ancora Xcode, fai clic su «Installa Xcode dall’App Store», quindi avvia Xcode e completa la configurazione. Se sono selezionati solo i Command Line Tools, seleziona l’installazione completa di Xcode in Xcode → Settings → Locations. In Codeberth, fai clic su «Aggiorna elenco dispositivi», poi su «Installa strumenti del simulatore». Se necessario, scarica il runtime iOS dal pannello e seleziona un dispositivo.

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [Abbonamenti e limiti](readme/README.it.md#limits)

## Finestra di lavoro

[Cartelle delle chat](readme/README.it.md#folders) · `/btw` — Allega file, riprova dopo un errore di rete o continua in una chat separata. La bozza resta nel pannello laterale.

Seleziona un progetto nel pannello di navigazione e descrivi l’attività da svolgere. Se hai una domanda su un frammento della risposta, selezionalo e poni la domanda nella chat laterale. Per lavorare in parallelo su un’altra attività, scegli «Apri a fianco» nella relativa sessione. Si tratta di una conversazione separata, ma entrambe le attività possono intervenire sugli stessi file: controlla il branch e la directory prima di apportare modifiche.

Quando l’agente ha finito, apri il riepilogo delle verifiche e seleziona «Visualizza modifiche». Il diff locale riguarda la copia di lavoro, mentre l’elenco delle PR si basa sui link della sessione selezionata. Sono fonti diverse: la presenza di una PR non significa che tutte le modifiche locali siano già state inviate a GitHub.

<a name="import"></a>

## Migrazione dei dati

Nella procedura guidata del primo avvio o tramite il comando di migrazione nella palette, scegli l’origine e il progetto di destinazione. Per la cronologia sono supportati Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity e il formato JSON portabile. La procedura guidata legge i formati locali supportati. Se ripeti l’importazione, le conversazioni già riconosciute non vengono aggiunte una seconda volta.

La migrazione delle chat, delle note di memoria e delle regole del progetto avviene con operazioni distinte. Nell’anteprima del contesto, seleziona le voci desiderate; puoi modificare una nota prima di salvarla. L’importazione delle note non ne abilita automaticamente l’invio al modello.

- **Regole del repository:** «Impostazioni → Progetti → progetto desiderato → Generali». Le modifiche vengono salvate nel file delle regole del progetto e possono essere registrate in Git.
- **Memoria personale e di progetto:** sezione di personalizzazione nelle impostazioni. Controlla l’ambito di ogni nota e abilita l’uso della memoria solo per le note che vuoi inviare al modello.
- **Cronologia condivisa di OpenCode:** se ti connetti allo stesso servizio locale, non occorre trasferirne manualmente le sessioni. La cronologia appartiene al servizio, mentre Codeberth ha un proprio profilo per l’interfaccia.

## Aggiornamento dell’applicazione

Nell’implementazione locale, Codeberth controlla le proprie versioni pubblicate su GitHub all’avvio e poi ogni 10 minuti, se la verifica automatica è attiva. Per un controllo manuale: **Impostazioni → Generali → Aggiornamenti**.

Quando viene pubblicata una versione più recente con un’immagine disco compatibile, seleziona **«Scarica aggiornamento»**. Al termine del download, chiudi Codeberth e sostituisci l’app in «Applicazioni». La prima versione non prevede l’installazione automatica con riavvio. Aggiornare OpenCode originale non aggiorna Codeberth.app: per l’applicazione serve una versione separata del fork.

[Torna alla panoramica di Codeberth](readme/README.it.md)
