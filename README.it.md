<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth è un fork di <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> per seguire più attività nello stesso progetto.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.19/Codeberth-2.5.0-19-arm64.dmg">Codeberth 2.5.0 (19) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.19">Release e SHA-256</a>
</p>

<p align="center">
  <a href="README.en.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

![Due sessioni indipendenti di Codeberth con destinatari e bozze diversi nella stessa finestra](docs/images/split.png)

Una sessione modifica la ricerca, l’altra verifica i percorsi: aprile una accanto all’altra, mantieni una bozza distinta per ciascuna e consulta la PR dell’altra attività senza uscire da quella corrente.

## Cosa cambia rispetto a OpenCode v2.5.0

| Quando serve | Cosa aggiunge Codeberth |
|---|---|
| Due attività procedono in parallelo | Sessioni complete affiancate. Ciascuna ha il proprio editor, il proprio destinatario e le proprie schede laterali; la larghezza dei pannelli e le bozze vengono conservate. |
| Ti serve un dettaglio di una risposta, ma hai già scritto la domanda principale | Una conversazione laterale a partire dal testo selezionato. Puoi riportare nella bozza principale un singolo estratto, senza trasferire l’intera conversazione. |
| La pull request dell’altra attività è pronta | Una scheda della PR direttamente sulla riga della sessione: stato e link senza cambiare la chat attiva. |
| Stai passando da un altro strumento | Una procedura guidata riunisce in un solo progetto le chat selezionate da più fonti. Regole e note si trasferiscono separatamente, con un’anteprima. |
| Più modelli devono conoscere le regole del progetto | Un editor per il file di istruzioni e una memoria gestibile, con ambiti personale e di progetto. Decidi tu cosa salvare e cosa trasmettere ai modelli. |
| Stai verificando un’app iOS insieme a un agente | Il pannello sperimentale del simulatore mostra lo schermo in tempo reale accanto alla conversazione. Il controllo si passa all’agente con un’azione separata. |

La scelta dei modelli, l’esecuzione degli strumenti, le autorizzazioni e MCP sono gestiti da OpenCode. Il fork mantiene la compatibilità con la cronologia locale condivisa; le modifiche principali riguardano la finestra di lavoro, il trasferimento dei dati e la gestione del contesto.

![Domanda di chiarimento laterale su una ricerca vuota accanto all’attività principale del progetto «Атлас»](docs/images/side-chat.png)

## Documentazione

| Cosa vuoi fare | Dove guardare |
|---|---|
| Iniziare a usare l’app, installarla o aggiornarla | [Installazione e primo avvio](docs/guide.it.md) |
| Conoscere gli strumenti della finestra di lavoro | [Funzionalità](#features) · [Galleria](#gallery) |
| Trasferire conversazioni, regole e note | [Importazione e memoria](docs/guide.it.md#import) |
| Capire dove si trovano cronologia, impostazioni e strumenti | [Architettura, stack e struttura del progetto](docs/architecture.it.md) |

## Per la revisione del codice

Il fork si basa su [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0). Nella [revisione di `main` presa in esame](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a), la differenza è di **408 file, +15 235 / −10 693 righe**. Il conteggio include la documentazione, i test, il client generato e i workflow upstream rimossi.

La CLI viene compilata a partire dai sorgenti dello stesso fork e distribuita insieme all’app. Nel repository pubblico non ci sono GitHub Actions per Codeberth; i linter, il controllo dei tipi e una selezione di test vengono eseguiti in locale. La percentuale di copertura non è pubblicata.

[Mappa delle modifiche, comandi per il confronto e link ai test](docs/architecture.it.md#compare-with-opencode)

<a name="features"></a>

## Funzionalità

### Progetti e attività in parallelo

- Trova una sessione con la ricerca, aprine una recente o fissa un progetto. La sezione «In corso» raccoglie le attività attive e i risultati non ancora consultati; il filtro «In attesa di risposta» aiuta a trovare le richieste per cui serve una decisione.
- Apri una sessione accanto a quella corrente. Ogni pannello ha la propria chat, il proprio campo di input, la propria bozza e le proprie schede laterali. Puoi regolare la larghezza tramite il separatore. Se la finestra è stretta, puoi comunque passare da un pannello aperto all’altro; quando la allarghi, la disposizione viene ripristinata.
- Controlla chi riceverà il messaggio accanto all’editor. Il branch e la copia di lavoro aiutano a distinguere due attività nello stesso repository. Aprire una chat a fianco non crea di per sé una nuova copia di lavoro Git.

### Conversazioni, obiettivi e chiarimenti

- Porta avanti la conversazione principale con l’agente, scegli il modello e allega il contesto. Per impostare l’attività come obiettivo, attiva l’interruttore prima dell’invio. Puoi mettere in pausa l’obiettivo, riprenderlo o cancellarlo.
- Seleziona un passaggio della risposta e fai una domanda su quel testo, oppure apri una chat laterale con il comando `/btw`. I chiarimenti hanno cronologia e bozze separate. Puoi trasferire il passaggio che ti interessa nella bozza principale: il testo già scritto resta intatto e decidi tu quando inviarlo.
- Dopo una risposta puoi accettare il suggerimento per il messaggio successivo. Dopo un problema di rete, l’azione «Continua» ti riporta alla richiesta senza inviare di nuovo lo stesso testo.
- Segui l’avanzamento nel flusso della conversazione, compresi i commenti intermedi. Piano, attività, contesto e artefatti si aprono quando servono, senza occupare stabilmente spazio accanto all’editor.

### File, verifiche e GitHub

- Dal riepilogo del risultato puoi accedere alle modifiche della copia di lavoro. La panoramica mostra il branch, la base di confronto, l’elenco dei file e le righe aggiunte e rimosse. Un commento su una riga resta collegato al file sorgente e al diff.
- Il riepilogo delle verifiche accanto alla risposta mostra i comandi e i relativi risultati. Aiuta a distinguere le verifiche eseguite da quelle che l’agente ha soltanto proposto di eseguire.
- I link alle pull request sono raggruppati **per sessione**. Puoi consultare la PR dell’altra attività direttamente dal pannello di navigazione. I link ripetuti non vengono duplicati; se i metadati sono disponibili, puoi vedere se la PR è aperta, chiusa o già integrata.
- Per i file locali puoi passare al sorgente e usare le azioni del Finder. Nel pannello laterale puoi aprire un file, un terminale o un browser; i link ai file di GitHub Releases ne consentono il download.

### Istruzioni, memoria e migrazione da altri strumenti

- L’editor di progetto ti permette di aprire un file `AGENTS.md` esistente, usare `CLAUDE.md` come alternativa supportata o creare nuove regole. Se il file viene modificato dall’esterno, l’editor segnala il conflitto.
- Le note in memoria possono essere personali o di progetto. Puoi disattivare l’invio delle note al modello. Puoi modificare, accettare o rifiutare un suggerimento emerso dalla conversazione; il suggerimento da solo non salva nulla.
- La procedura guidata importa la cronologia di Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor e Antigravity, oltre al formato JSON portabile supportato. Nell’anteprima puoi selezionare separatamente la memoria e le istruzioni. [Come funziona il trasferimento →](docs/guide.it.md#import)

**Procedura guidata per il trasferimento delle chat.** Per il progetto «Атлас» sono state selezionate due conversazioni, una da Claude Code e una da Codex. La chat di Cursor non verrà importata.

![Procedura guidata per il trasferimento delle chat: cartella di destinazione, tre fonti e due conversazioni selezionate](docs/images/chat-import.png)

**Memoria di progetto.** L’anteprima per «Атлас» mostra una nota condivisa e due note di progetto. L’indicazione «Inclusa nella richiesta» mostra quali note riceverà il modello.

![Impostazioni della memoria con il progetto «Атлас» selezionato e gli ambiti delle note](docs/images/project-memory.png)

### Strumenti per sviluppatori e simulatore iOS

- Il client si avvale delle funzionalità di OpenCode: provider di modelli, agenti, strumenti, autorizzazioni, plugin e server MCP. La disponibilità delle singole integrazioni dipende dalla configurazione del servizio.
- Il pannello sperimentale di iOS Simulator mostra il dispositivo accanto alla chat: puoi scegliere il dispositivo e la versione di iOS, vedere lo schermo in tempo reale e interagire con tocchi e swipe. Sono necessari macOS, Xcode e il runtime del simulatore. Il controllo da parte dell’agente si abilita separatamente per il dispositivo selezionato e richiede che l’integrazione sia configurata.
- Le funzionalità di Codeberth sono disponibili con interfaccia in russo e in inglese, comandi da tastiera e layout per finestre strette.

**Simulatore accanto alla chat.** A sinistra c’è la conversazione sulla verifica dei gesti nel progetto «Атлас», a destra un iPhone 17 con l’app di test in esecuzione. Sopra lo schermo del dispositivo si vede il pulsante «Passa il controllo all’agente».

![Codeberth con il tema «Rosa cipria»: una chat sulla verifica dei tocchi e, nel pannello accanto, lo schermo del simulatore di iPhone 17 con iOS 27.2](docs/images/ios-simulator.png)

<a name="gallery"></a>

## Galleria

Le schermate sono state acquisite con il tema predefinito «Rosa cipria» di Codeberth, usando il progetto fittizio «Атлас». Nella sessione principale si discute della ricerca nel catalogo; in quella accanto, dei percorsi. Nella prima schermata del README si vedono entrambi gli editor; più sopra si vede la domanda di chiarimento laterale con il suo campo di input.

**PR dell’altra attività.** È aperta la scheda della PR della sessione «Percorsi del catalogo», mentre la bozza della domanda sulla ricerca resta nella sessione corrente.

![Consultazione della pull request di una chat affiancata dall’elenco delle sessioni](docs/images/pull-requests.png)

**Sessione principale.** La risposta dell’agente, il risultato del lavoro e la prossima domanda ancora in bozza.

![Chat «Ricerca nel catalogo» con il piano delle modifiche e un messaggio non ancora inviato](docs/images/session.png)

**Revisione della copia di lavoro.** La risposta resta a sinistra; a destra sono visibili il branch, la base di confronto e il file modificato.

![Pannello delle modifiche Git per src/catalog/search.ts accanto alla conversazione sull’attività](docs/images/review.png)

## Tecnologie

| Componente | Implementazione |
|---|---|
| App desktop | Electron, electron-vite, electron-builder |
| Interfaccia | TypeScript, SolidJS, Vite, componenti condivisi di OpenCode |
| Servizio e strumenti | Bun, Effect, CLI di OpenCode con le modifiche di Codeberth |
| Dati locali | SQLite, Drizzle ORM; impostazioni dell’interfaccia nel profilo dell’app |
| Verifiche | Bun Test, Playwright, scenari isolati per Chromium ed Electron |
| Distribuzione | Immagine DMG per Apple Silicon; le versioni di Codeberth sono distribuite tramite GitHub Releases |

[Approfondisci i livelli dell’app e le verifiche →](docs/architecture.it.md)

## Origine e licenza

L’autore del fork è [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). La base di partenza è OpenCode `v2.5.0`; le correzioni successive vengono integrate separatamente. Il progetto originale e i suoi contributori: [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licenza MIT](LICENSE).
