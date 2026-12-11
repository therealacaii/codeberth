<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth er en fork af <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> til flere opgaver i samme projekt.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.20/Codeberth-2.5.0-20-arm64.dmg">Codeberth 2.5.0 (20) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.20">Udgivelse og SHA-256</a>
</p>

<p align="center">
  <a href="README.md">English</a> |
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
  <a href="README.ru.md">Русский</a> |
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

![To uafhængige Codeberth-sessioner med forskellige modtagere og kladder i samme vindue](docs/images/split.png)

Den ene session ændrer søgningen, den anden tjekker ruterne: Åbn dem side om side, behold en kladde i hver, og se den anden opgaves PR uden at forlade den aktuelle opgave.

## Hvad er ændret i forhold til OpenCode v2.5.0

| Når du har brug for det | Det tilføjer Codeberth |
|---|---|
| To opgaver kører parallelt | Fuldstændige sessioner side om side. Hver har sit eget skrivefelt, sin egen modtager og sine egne sidefaner. Panelbredder og kladder gemmes. |
| Du vil spørge ind til en detalje i et svar, men har allerede skrevet hovedspørgsmålet | En sidesamtale om et markeret citat. Du kan føre præcis ét uddrag tilbage til hovedkladden uden at overføre hele samtalen. |
| Den anden opgave har en pull request klar | Et PR-kort direkte ved sessionen på listen: se status og link uden at skifte aktiv chat. |
| Du skifter fra et andet værktøj | En guide samler udvalgte chats fra flere kilder i ét projekt. Regler og noter overføres separat med forhåndsvisning. |
| Flere modeller skal kende projektets regler | En editor til instruktionsfilen og en hukommelse, du kan styre, med personlige og projektspecifikke områder. Du vælger, hvad der gemmes og deles med modellerne. |
| Du tester en iOS-app sammen med en agent | Et eksperimentelt simulatorpanel viser en livevisning af skærmen ved siden af samtalen. Du overdrager styringen til agenten med en særskilt handling. |

OpenCode står for valg af modeller, kørsel af værktøjer, tilladelser og MCP. Forken er fortsat kompatibel med den fælles lokale historik. De vigtigste ændringer ligger i arbejdsvinduet, dataoverførslen og styringen af kontekst.

![Opfølgende spørgsmål i en sidechat om en tom søgeforespørgsel ved siden af hovedopgaven i projektet »Atlas«](docs/images/side-chat.png)

## Dokumentation

| Hvad vil du gøre? | Hvor finder du det? |
|---|---|
| Komme i gang, installere eller opdatere appen | [Installation og første opstart](docs/guide.da.md) |
| Lære værktøjerne i arbejdsvinduet at kende | [Funktioner](#features) · [Galleri](#gallery) |
| Overføre samtaler, regler og noter | [Import og hukommelse](docs/guide.da.md#import) |
| Finde ud af, hvor historik, indstillinger og værktøjer ligger | [Arkitektur, teknologistak og projektstruktur](docs/architecture.da.md) |

## Til kodegennemgang

Forken bygger på [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0). I den [gennemgåede version af `main`](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a) er forskellen **408 filer, +15 235 / −10 693 linjer**. Optællingen omfatter dokumentation, tests, den genererede klient og fjernede workflows fra upstream.

CLI'en bygges fra kildekoden i samme fork og følger med appen. Det offentlige repository har ingen GitHub Actions til Codeberth. Linters, typekontrol og udvalgte tests køres lokalt. Testdækningen i procent er ikke offentliggjort.

[Oversigt over ændringer, kommandoer til sammenligning og links til tests](docs/architecture.da.md#compare-with-opencode)

<a name="features"></a>

## Funktioner

### Projekter og parallelle opgaver

- Find en session via søgning, åbn en af de seneste sessioner, eller fastgør et projekt. Sektionen »I gang« samler aktive opgaver og resultater, du endnu ikke har set. Filteret »Kræver svar« hjælper dig med at finde forespørgsler, der afventer en beslutning.
- Åbn en session ved siden af den aktuelle. Hvert panel har sin egen chat, sit eget skrivefelt, sin egen kladde og sine egne sidefaner. Træk i skillelinjen for at ændre bredden. I et smalt vindue kan du stadig skifte mellem de åbne paneler. Når du gør vinduet bredere igen, gendannes layoutet.
- Tjek beskedens modtager ved siden af skrivefeltet. Grenen og arbejdskopien hjælper dig med at skelne mellem to opgaver i samme repository. Du opretter ikke automatisk en ny Git-arbejdskopi ved at åbne en chat ved siden af den aktuelle.

### Samtaler, mål og opfølgende spørgsmål

- Før hovedsamtalen med agenten, vælg en model, og vedhæft kontekst. Hvis du vil gøre opgaven til et mål, skal du slå funktionen til, før du sender beskeden. Du kan sætte målet på pause, genoptage det eller fjerne det.
- Markér tekst i svaret, og stil et spørgsmål til citatet, eller åbn en sidechat med kommandoen `/btw`. Sidechatten har sin egen historik og sine egne kladder. Du kan overføre det relevante uddrag af svaret til hovedkladden: Det, du allerede har skrevet, bliver stående, og du bestemmer selv, hvornår du sender.
- Efter et svar kan du acceptere et forslag til den næste besked. Efter en netværksfejl kan du bruge »Fortsæt« til at vende tilbage til forespørgslen uden at sende den samme tekst igen.
- Følg arbejdet i aktivitetsstrømmen, hvor du også kan se løbende kommentarer. Planen, opgaverne, konteksten og artefakterne åbnes efter behov, så de ikke optager plads ved skrivefeltet hele tiden.

### Filer, kontroller og GitHub

- Gå fra resultatoversigten til ændringerne i arbejdskopien. Oversigten viser grenen, sammenligningsgrundlaget, listen over filer samt tilføjede og fjernede linjer. En kommentar til en linje forbliver knyttet til kildefilen og diffen.
- Oversigten over kontroller ved siden af svaret viser kommandoerne og deres resultater. Det gør det nemmere at skelne mellem en kontrol, der er kørt, og en, som agenten blot har foreslået at køre.
- Links til pull requests er samlet **efter session**. Du kan se den anden opgaves PR direkte fra navigationen. Gentagne links vises kun én gang. Hvis metadata er tilgængelige, kan du se, om en PR er åben, lukket eller allerede flettet ind.
- For lokale filer kan du gå til kilden og bruge Finder-handlinger. I sidepanelet kan du åbne en fil, en terminal eller en browser. Filer, der linkes til fra GitHub Releases, kan downloades.

### Instruktioner, hukommelse og skift fra andre værktøjer

- I projekteditoren kan du åbne en eksisterende `AGENTS.md`, bruge `CLAUDE.md` som understøttet alternativ eller oprette regler. Hvis filen ændres uden for editoren, får du besked om konflikten.
- Hukommelsesnoter kan være personlige eller projektspecifikke. Du kan slå deling af noterne med modellen fra. Du kan redigere, acceptere eller afvise et forslag fra samtalen. Forslaget i sig selv gemmer ikke noget.
- Importguiden kan læse historik fra Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor og Antigravity samt fra understøttet portabel JSON. Hukommelse og instruktioner vælges separat i forhåndsvisningen. [Sådan fungerer overførslen →](docs/guide.da.md#import)

**Guide til import af chats.** Til projektet »Atlas« er der valgt to samtaler: én fra Claude Code og én fra Codex. Chatten fra Cursor importeres ikke.

![Guide til import af chats: destinationsmappe, tre kilder og to markerede samtaler](docs/images/chat-import.png)

**Projekthukommelse.** Forhåndsvisningen for »Atlas« viser én fælles note og to projektnoter. Markeringen »Medtages i forespørgslen« viser, hvilke noter modellen får.

![Hukommelsesindstillinger med projektet »Atlas« valgt og visning af, hvor noterne gælder](docs/images/project-memory.png)

### Udviklerværktøjer og iOS-simulator

- Klienten bruger OpenCodes funktioner: modeludbydere, agenter, værktøjer, tilladelser, plugins og MCP-servere. Om en bestemt integration er tilgængelig, afhænger af tjenestens indstillinger.
- Det eksperimentelle iOS Simulator-panel viser enheden ved siden af chatten. Du kan vælge enhed og iOS-version, se skærmen live, trykke og swipe. Det kræver macOS, Xcode og et kørselsmiljø til simulatoren. Agentstyring skal aktiveres særskilt for den valgte enhed og kræver en konfigureret integration.
- Codeberths funktioner har brugerflade på russisk og engelsk, tastaturbetjening og layout til smalle vinduer.

**Simulatoren ved siden af chatten.** Til venstre ses en samtale om test af bevægelser i projektet »Atlas«. Til højre kører en iPhone 17 med testappen. Over enhedens skærm ses knappen »Overdrag styringen til agenten«.

![Codeberth i temaet »Støvet rosa«: chat om test af berøringer og en simuleret iPhone 17 med iOS 27.2 i panelet ved siden af](docs/images/ios-simulator.png)

<a name="gallery"></a>

## Galleri

Skærmbillederne er taget i Codeberths standardtema »Støvet rosa« med det fiktive projekt »Atlas«. Hovedsessionen handler om søgning i kataloget, mens den anden handler om ruter. Det første billede i README'en viser begge skrivefelter, og længere oppe ses et opfølgende spørgsmål i en sidechat med eget skrivefelt.

**Den anden opgaves PR.** PR-kortet for sessionen »Katalogruter« er åbent, mens kladden til et spørgsmål om søgning bliver i den aktuelle session.

![Visning af en pull request fra den anden chat via sessionslisten](docs/images/pull-requests.png)

**Hovedsessionen.** Agentens svar, resultatet af arbejdet og det næste spørgsmål som kladde.

![Chatten »Søgning i kataloget« med en plan for ændringerne og en besked, der endnu ikke er sendt](docs/images/session.png)

**Gennemgang af arbejdskopien.** Svaret bliver stående til venstre. Til højre vises grenen, sammenligningsgrundlaget og den ændrede fil.

![Panel med Git-ændringer for src/catalog/search.ts ved siden af samtalen om opgaven](docs/images/review.png)

## Teknologier

| Del | Implementering |
|---|---|
| Skrivebordsapp | Electron, electron-vite, electron-builder |
| Brugerflade | TypeScript, SolidJS, Vite, fælles OpenCode-komponenter |
| Tjeneste og værktøjer | Bun, Effect, OpenCode CLI med Codeberth-ændringer |
| Lokale data | SQLite, Drizzle ORM. Indstillinger for brugerfladen gemmes i appens profil. |
| Kontroller | Bun Test, Playwright, isolerede testscenarier for Chromium og Electron |
| Distribution | DMG-diskbillede til Apple Silicon. Codeberth udgives via GitHub Releases. |

[Læs mere om appens lag og kontroller →](docs/architecture.da.md)

## Oprindelse og licens

Forken er lavet af [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Den bygger på OpenCode `v2.5.0`. Senere rettelser overføres separat. Det oprindelige projekt og dets bidragydere: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT-licens](LICENSE).
