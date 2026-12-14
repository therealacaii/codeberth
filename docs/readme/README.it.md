<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth è una versione indipendente di OpenCode Desktop. Lavora con l’IA in due chat con bozze separate e chiedi chiarimenti senza interrompere il lavoro.

Se la quota si esaurisce, un modello compatibile può proseguire. Decidi quando cambiare, quanto attendere e se usare le carte di ripristino.

**[Scarica · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Installazione e primo avvio](#start)**

[Русский](../../README.md) · [English](README.en.md) · Italiano · [Tutte le lingue](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Due sessioni indipendenti di Codeberth con destinatari e bozze diversi nella stessa finestra">
</picture>

[Abbonamenti e limiti](#limits) · [Cartelle delle chat](#folders) · [Funzionalità](#features) · [Installazione e primo avvio](#start) · [Documentazione](#docs)

Una sessione modifica la ricerca, l’altra verifica i percorsi: aprile una accanto all’altra, mantieni una bozza distinta per ciascuna e consulta la PR dell’altra attività senza uscire da quella corrente.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Domanda di chiarimento laterale su una ricerca vuota accanto all’attività principale del progetto «Атлас»">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Allega file, riprova dopo un errore di rete o continua in una chat separata. La bozza resta nel pannello laterale.

<a name="limits"></a>

## Abbonamenti e limiti

Solo in caso di rifiuto per quota prima della risposta. Serve un tempo noto per attendere (limite iniziale 15 min). Carte solo per Codex e GLM, una per account in 24 ore. Utilizzo verificato solo in simulazione.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Strategia bilanciata per tutti i progetti con ripristini disattivati. Le azioni non disponibili o non autorizzate vengono saltate.">
</picture>

- **Economica**: Modello gratuito → Abbonamento → Attesa → Ripristino
- **Bilanciata**: Abbonamento → Modello gratuito → Ripristino → Attesa
- **Continua**: Ripristino → Abbonamento → Modello gratuito → Attesa
- **Manuale**: Modello gratuito / Abbonamento / Attesa / Ripristino
- **Personalizzata**: ↕ Attesa → Abbonamento → Modello gratuito → Ripristino

Predefinita: Bilanciata. Le carte sono disattivate per ogni strategia. Puoi scegliere o annullare. La modalità automatica conserva una carta. Cambiare modello trasmette il contesto e può avere un costo. La stima API non è una fattura.

Scegli la strategia per app, progetto, cartella o chat. La cartella non autorizza ripristini automatici. Dopo il cambio, la richiesta successiva riparte dal modello principale.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Quote e utilizzo: esempio

A Codex resta lo 0% della quota di cinque ore e il 58% di quella settimanale.

<img width="455" src="../images/quota-limits.png" alt="A Codex resta lo 0% della quota di cinque ore e il 58% di quella settimanale.">

Consumo giornaliero di token per sette giorni. La linea gialla indica la percentuale di riscontri nella cache.

![Consumo giornaliero di token per sette giorni. La linea gialla indica la percentuale di riscontri nella cache.](../images/quota-usage.png)

<details>
<summary>Quote residue di OpenAI e Anthropic.</summary>

![Quote residue di OpenAI e Anthropic.](../images/quota-overview.png)

Utilizzo per fornitore e stima dei costi alle tariffe API in giallo.

![Utilizzo per fornitore e stima dei costi alle tariffe API in giallo.](../images/quota-models.png)

</details>

Atlas dispone di due ripristini. Chiudi la finestra senza confermare per conservarli entrambi.

<img width="510" src="../images/quota-reset.png" alt="Atlas dispone di due ripristini. Chiudi la finestra senza confermare per conservarli entrambi.">

<a name="folders"></a>

## Cartelle delle chat

Raggruppa le chat senza spostare file né unire cronologie. Puoi condividere istruzioni, obiettivo, note e riferimenti. Modello e agente valgono per le nuove chat. Ogni chat può cambiare strategia.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Crea la cartella Documentazione, sposta la chat sulla guida alla ricerca da Interfaccia e scegli la strategia economica per la nuova cartella.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Consulta i limiti e le date di rinnovo se il fornitore li comunica. Ogni chat ha il proprio browser. Ingrandisci le schermate nella chat. Interfaccia in 14 lingue.

`/btw` · Cartelle delle chat · Abbonamenti e limiti · Quota GUI

Ripristino della finestra e revisione dei testi russi e inglesi. [Versioni](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Installazione e primo avvio

Senza Developer ID né autenticazione notarile Apple. Il servizio cloud può richiedere account, chiave e pagamento. GitHub è facoltativo. La cronologia è locale. Il servizio cloud riceve richiesta e contesto. Le regole di accesso possono richiedere conferma.

Apri l’immagine disco e trascina Codeberth in «Applicazioni». Espelli l’immagine disco e avvia l’app da «Applicazioni». Apri la cartella del progetto, quindi scegli un provider disponibile e un modello. Puoi partire da una chat vuota o importare conversazioni esistenti.

> Spiega cosa contiene questa cartella e da quale file iniziare. Non modificare nulla.

[Installazione e primo avvio](../guide.it.md)

## Cosa cambia rispetto a OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Quando serve | Cosa aggiunge Codeberth |
|---|---|
| Due attività procedono in parallelo | Sessioni complete affiancate. Ciascuna ha il proprio editor, il proprio destinatario e le proprie schede laterali; la larghezza dei pannelli e le bozze vengono conservate. |
| Ti serve un dettaglio di una risposta, ma hai già scritto la domanda principale | Una conversazione laterale a partire dal testo selezionato. Puoi riportare nella bozza principale un singolo estratto, senza trasferire l’intera conversazione. |
| La pull request dell’altra attività è pronta | Una scheda della PR direttamente sulla riga della sessione: stato e link senza cambiare la chat attiva. |
| Stai passando da un altro strumento | Una procedura guidata riunisce in un solo progetto le chat selezionate da più fonti. Regole e note si trasferiscono separatamente, con un’anteprima. |
| Più modelli devono conoscere le regole del progetto | Un editor per il file di istruzioni e una memoria gestibile, con ambiti personale e di progetto. Decidi tu cosa salvare e cosa trasmettere ai modelli. |
| Stai verificando un’app iOS insieme a un agente | Il pannello sperimentale del simulatore mostra lo schermo in tempo reale accanto alla conversazione. Il controllo si passa all’agente con un’azione separata. |

La scelta dei modelli, l’esecuzione degli strumenti, le autorizzazioni e MCP sono gestiti da OpenCode. Il fork mantiene la compatibilità con la cronologia locale condivisa; le modifiche principali riguardano la finestra di lavoro, il trasferimento dei dati e la gestione del contesto.

Lo stato della PR non indica se i controlli automatici di GitHub sono stati superati.

La memoria personale e di progetto richiede l’opzione sperimentale `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Documentazione

| Cosa vuoi fare | Dove guardare |
|---|---|
| Iniziare a usare l’app, installarla o aggiornarla | [Installazione e primo avvio](../guide.it.md) |
| Conoscere gli strumenti della finestra di lavoro | [Funzionalità](#features) · [Galleria](#gallery) |
| Trasferire conversazioni, regole e note | [Importazione e memoria](../guide.it.md#import) |
| Capire dove si trovano cronologia, impostazioni e strumenti | [Architettura, stack e struttura del progetto](../architecture.it.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Per la revisione del codice

La CLI viene compilata a partire dai sorgenti dello stesso fork e distribuita insieme all’app. Nel repository pubblico non ci sono GitHub Actions per Codeberth; i linter, il controllo dei tipi e una selezione di test vengono eseguiti in locale. La percentuale di copertura non è pubblicata.

[Mappa delle modifiche, comandi per il confronto e link ai test](../architecture.it.md#compare-with-opencode)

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
- La procedura guidata importa la cronologia di Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor e Antigravity, oltre al formato JSON portabile supportato. Nell’anteprima puoi selezionare separatamente la memoria e le istruzioni. [Come funziona il trasferimento →](../guide.it.md#import)

**Procedura guidata per il trasferimento delle chat.** Per il progetto «Атлас» sono state selezionate due conversazioni, una da Claude Code e una da Codex. La chat di Cursor non verrà importata.

![Procedura guidata per il trasferimento delle chat: cartella di destinazione, tre fonti e due conversazioni selezionate](../images/chat-import.png)

**Memoria di progetto.** L’anteprima per «Атлас» mostra una nota condivisa e due note di progetto. L’indicazione «Inclusa nella richiesta» mostra quali note riceverà il modello.

![Impostazioni della memoria con il progetto «Атлас» selezionato e gli ambiti delle note](../images/project-memory.png)

### Strumenti per sviluppatori e simulatore iOS

- Il client si avvale delle funzionalità di OpenCode: provider di modelli, agenti, strumenti, autorizzazioni, plugin e server MCP. La disponibilità delle singole integrazioni dipende dalla configurazione del servizio.
- Il pannello sperimentale di iOS Simulator mostra il dispositivo accanto alla chat: puoi scegliere il dispositivo e la versione di iOS, vedere lo schermo in tempo reale e interagire con tocchi e swipe. Sono necessari macOS, Xcode e il runtime del simulatore. Il controllo da parte dell’agente si abilita separatamente per il dispositivo selezionato e richiede che l’integrazione sia configurata.

**Simulatore accanto alla chat.** A sinistra c’è la conversazione sulla verifica dei gesti nel progetto «Атлас», a destra un iPhone 17 con l’app di test in esecuzione. Sopra lo schermo del dispositivo si vede il pulsante «Passa il controllo all’agente».

![Codeberth con il tema «Rosa cipria»: una chat sulla verifica dei tocchi e, nel pannello accanto, lo schermo del simulatore di iPhone 17 con iOS 27.2](../images/ios-simulator.png)

<a name="gallery"></a>

## Galleria

Le schermate sono state acquisite con il tema predefinito «Rosa cipria» di Codeberth, usando il progetto fittizio «Атлас». Nella sessione principale si discute della ricerca nel catalogo; in quella accanto, dei percorsi. Nella prima schermata del README si vedono entrambi gli editor; più sopra si vede la domanda di chiarimento laterale con il suo campo di input.

**PR dell’altra attività.** È aperta la scheda della PR della sessione «Percorsi del catalogo», mentre la bozza della domanda sulla ricerca resta nella sessione corrente.

![Consultazione della pull request di una chat affiancata dall’elenco delle sessioni](../images/pull-requests.png)

**Sessione principale.** La risposta dell’agente, il risultato del lavoro e la prossima domanda ancora in bozza.

![Chat «Ricerca nel catalogo» con il piano delle modifiche e un messaggio non ancora inviato](../images/session.png)

**Revisione della copia di lavoro.** La risposta resta a sinistra; a destra sono visibili il branch, la base di confronto e il file modificato.

![Pannello delle modifiche Git per src/catalog/search.ts accanto alla conversazione sull’attività](../images/review.png)

## Tecnologie

| Componente | Implementazione |
|---|---|
| App desktop | Electron, electron-vite, electron-builder |
| Interfaccia | TypeScript, SolidJS, Vite, componenti condivisi di OpenCode |
| Servizio e strumenti | Bun, Effect, CLI di OpenCode con le modifiche di Codeberth |
| Dati locali | SQLite, Drizzle ORM; impostazioni dell’interfaccia nel profilo dell’app |
| Verifiche | Bun Test, Playwright, scenari isolati per Chromium ed Electron |
| Distribuzione | Immagine DMG per Apple Silicon; le versioni di Codeberth sono distribuite tramite GitHub Releases |

[Approfondisci i livelli dell’app e le verifiche →](../architecture.it.md)

## Origine e licenza

L’autore del fork è [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). La base di partenza è OpenCode; le correzioni successive vengono integrate separatamente. Il progetto originale e i suoi contributori: [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licenza MIT](../../LICENSE).
