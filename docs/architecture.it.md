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

L’albero di lavoro è un monorepository TypeScript con workspace Bun. La versione di riferimento di Bun è la 1.4.4. Vite compila l’interfaccia SolidJS, electron-vite compila le parti dell’applicazione desktop ed electron-builder crea il pacchetto macOS e l’immagine DMG. La distribuzione desktop include la CLI. Non è necessario compilarla a parte.

<a name="compare-with-opencode"></a>

## Come verificare le differenze rispetto a OpenCode

La base è OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), mentre lo snapshot del fork è `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. La cronologia pubblica di Codeberth inizia con un commit proprio, perciò il confronto si fa tra due alberi:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Area | File | Da dove iniziare la revisione |
|---|---:|---|
| `packages/app` | 149 | Navigazione, disposizione delle sessioni, editor e impostazioni |
| `packages/gui-plugins` | 60 | Chat laterale, revisione Git, simulatore e notifiche |
| `packages/desktop` | 44 | Importazione, profilo dell’applicazione, avvio del servizio e creazione del pacchetto |
| `packages/core` | 23 | Memoria, istruzioni, sessioni e provider |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | Contratti HTTP, gestori delle richieste, schema degli errori e client generato |
| `packages/session-ui`, `packages/ui` | 20 | Flusso della conversazione, componenti e tema |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Strumento ausiliario per il simulatore, contratto dei plugin e formato della versione |
| Fuori da `packages/` | 87 | Documentazione, immagini, configurazione di build e workflow upstream rimossi |

**CLI.** Codeberth è un fork del monorepository di OpenCode. Il suo [script di build della CLI](../packages/cli/script/build.ts) compila il binario a partire dallo stesso albero dell’applicazione. Electron include `opencode-cli` e `opencode-cli.version` nelle [risorse dell’applicazione](../packages/desktop/electron-builder.config.ts). In questo snapshot, `packages/cli/src` è identico alla versione upstream. L’unica differenza in `packages/cli` è il [plugin ausiliario per il simulatore](../packages/cli/script/preview-simulator-agent/index.ts). Il servizio compilato include le modifiche al nucleo e al server; per distribuirlo non occorre applicare patch a un binario precompilato né usare un wrapper attorno a un’installazione esistente di OpenCode.

**Test.** Il confronto mostra che, tra i file `*.test.*` / `*.spec.*`, 10 sono stati aggiunti, 42 modificati e 1 rimosso. Questi numeri riguardano i file; la percentuale di copertura non è stata pubblicata. Esempi: [chat affiancate e ripristino delle bozze](../packages/app/e2e/regression/new-navigation.spec.ts), [isolamento delle domande nella chat laterale](../packages/app/e2e/regression/btw-sidebar.spec.ts), [ripresa dopo un errore del provider](../packages/app/e2e/regression/timeline-stream.spec.ts), [test del componente separatore](../packages/app/component-tests/resize-handle.spec.ts), [memoria di progetto](../packages/core/test/personal-memory.test.ts), [importazione delle chat](../packages/desktop/src/main/files/chat-import.test.ts) e [verifica degli aggiornamenti](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linter, controllo dei tipi e CI.** Dalla radice del repository, esegui `bun install --frozen-lockfile`, poi `bun run check` (che include Oxlint, ast-grep e il controllo dei tipi dei pacchetti tramite Turbo) e `bun run lint:changed "$base"` per i file TypeScript della GUI che sono stati modificati. I test unitari si eseguono dalle directory dei pacchetti, ad esempio con `cd packages/core && bun test test/personal-memory.test.ts`. Nel repository pubblico non sono configurate GitHub Actions. Se Husky è installato, l’[hook pre-push](../.husky/pre-push) esegue il lint sui file modificati e la verifica generale. La build della versione da pubblicare e la verifica dell’avvio dal DMG in un profilo separato vengono eseguite in locale. Non è stato pubblicato alcun risultato di un’esecuzione completa di tutti i test upstream.

[Torna alla panoramica di Codeberth](readme/README.it.md)
