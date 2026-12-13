# Com’è fatto Codeberth

La finestra dell’applicazione e l’esecuzione delle attività sono separate. L’interfaccia mostra le sessioni e invia i comandi; il servizio locale conserva la cronologia e invoca i modelli e gli strumenti. Due pannelli aperti possono quindi avere bozze indipendenti e usare lo stesso servizio.

| Livello | Responsabilità | Posizione nell’albero di lavoro |
|---|---|---|
| Shell desktop | Finestre Electron, integrazione con macOS e Finder, avvio del servizio e connessione, creazione del pacchetto dell’app | `packages/desktop` |
| Interfaccia | Progetti, navigazione, editor dei messaggi, disposizione di più sessioni, impostazioni e localizzazione | `packages/app` |
| Flusso della conversazione e componenti | Messaggi, risultati degli strumenti, controlli e tema | `packages/session-ui`, `packages/ui` |
| Strumenti della finestra | Chat laterale, browser, file, terminale, revisione Git, contesto, obiettivo, simulatore e aggiornamenti | `packages/gui-plugins` |
| Client e API | Schemi, protocollo, API HTTP, richieste del client ed eventi per aggiornare l’interfaccia | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Esecuzione | Sessioni, modelli, autorizzazioni, MCP, strumenti, coda dei messaggi e migrazioni SQLite | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Eseguibile distribuito con l’applicazione che consente di avviare il servizio | `packages/cli` |

## Dal messaggio al risultato

1. L’utente sceglie un modello e invia un messaggio da un determinato pannello. Le bozze degli altri pannelli restano invariate.
2. Il client inoltra la richiesta al servizio con l’identificativo della sessione. Il servizio la mette in coda e salva lo stato.
3. Il nucleo seleziona il modello, le istruzioni e gli strumenti autorizzati per l’attività. Le note di memoria inserite a mano vengono prese in considerazione secondo le impostazioni.
4. Gli eventi del servizio aggiornano il flusso della conversazione. Dal risultato puoi passare al file, alle verifiche o alla panoramica della copia di lavoro; se vuoi fare una domanda su un passaggio citato, puoi farlo separatamente nella chat laterale.

## Dove sono conservati i dati

Le sessioni e la memoria gestita appartengono al servizio. Gli allegati sono associati a record nel database e a un archivio di file. Le regole del progetto sono conservate nel repository stesso. La shell di Codeberth ha un proprio profilo per l’interfaccia; collegandosi a un servizio OpenCode condiviso e compatibile, l’utente può consultarne la cronologia. Il fatto che la cronologia sia conservata in locale non significa che la generazione avvenga in autonomia: l’elaborazione delle richieste dipende dal provider del modello selezionato.

## Build e verifiche

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

L’albero di lavoro è un monorepository TypeScript con workspace Bun. La versione di riferimento di Bun è la 1.4.4. Vite compila l’interfaccia SolidJS, electron-vite compila le parti dell’applicazione desktop ed electron-builder crea il pacchetto macOS e l’immagine DMG. La distribuzione desktop include la CLI. Non è necessario compilarla a parte.

<a name="compare-with-opencode"></a>

## Come verificare le differenze rispetto a OpenCode

La base è OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), mentre lo snapshot del fork è `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. La cronologia pubblica di Codeberth inizia con un commit proprio, perciò il confronto si fa tra due alberi:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Torna alla panoramica di Codeberth](readme/README.it.md)
