<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth er en uafhængig udgave af OpenCode Desktop. Arbejd med AI i to chats med hvert sit udkast, og stil spørgsmål ved siden af uden at afbryde opgaven.

Når kvoten er brugt, kan en kompatibel model tage over. Vælg, hvornår der skal skiftes, hvor længe der skal ventes, og om nulstillingskort må bruges.

**[Hent · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Installation og første opstart](#start)**

[Русский](../../README.md) · [English](README.en.md) · Dansk · [Alle sprog](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="To uafhængige Codeberth-sessioner med forskellige modtagere og kladder i samme vindue">
</picture>

[Abonnementer og grænser](#limits) · [Chatmapper](#folders) · [Funktioner](#features) · [Installation og første opstart](#start) · [Dokumentation](#docs)

Den ene session ændrer søgningen, den anden tjekker ruterne: Åbn dem side om side, behold en kladde i hver, og se den anden opgaves PR uden at forlade den aktuelle opgave.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Opfølgende spørgsmål i en sidechat om en tom søgeforespørgsel ved siden af hovedopgaven i projektet »Atlas«">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Vedhæft filer, prøv igen efter en netværksfejl eller fortsæt i en separat chat. Udkastet bliver i sidepanelet.

<a name="limits"></a>

## Abonnementer og grænser

Kun ved afvisning på grund af kvote før svaret starter. Ventetiden skal være kendt (som standard højst 15 min.). Kort kun til Codex og GLM, ét pr. konto på 24 timer. Indløsning er kun simuleret.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Balanceret strategi for alle projekter med nulstilling slået fra. Utilgængelige og ikke-tilladte handlinger springes over.">
</picture>

- **Økonomisk**: Gratis model → Abonnement → Vent → Nulstil
- **Balanceret**: Abonnement → Gratis model → Nulstil → Vent
- **Kontinuerlig**: Nulstil → Abonnement → Gratis model → Vent
- **Manuel**: Gratis model / Abonnement / Vent / Nulstil
- **Tilpasset**: ↕ Vent → Abonnement → Gratis model → Nulstil

Standard: Balanceret. Kort er slået fra for hver strategi. Du kan vælge eller annullere. Automatisk brug gemmer ét kort. Et skift sender konteksten videre og kan koste penge. API-estimatet er ikke en regning.

Vælg strategi for app, projekt, mappe eller chat. Mappen giver ikke tilladelse til automatisk nulstilling. Næste forespørgsel starter igen med den primære model.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Kvoter og forbrug: eksempel

Codex har 0 % tilbage af kvoten for fem timer og 58 % af ugens kvote.

<img width="455" src="../images/quota-limits.png" alt="Codex har 0 % tilbage af kvoten for fem timer og 58 % af ugens kvote.">

Dagligt tokenforbrug i syv dage. Den gule linje viser andelen af cachetræffere.

![Dagligt tokenforbrug i syv dage. Den gule linje viser andelen af cachetræffere.](../images/quota-usage.png)

<details>
<summary>Resterende kvoter for OpenAI og Anthropic.</summary>

![Resterende kvoter for OpenAI og Anthropic.](../images/quota-overview.png)

Forbrug pr. udbyder med anslået pris efter API-takster i gult.

![Forbrug pr. udbyder med anslået pris efter API-takster i gult.](../images/quota-models.png)

</details>

Atlas har to nulstillinger. Luk vinduet uden at bekræfte for at beholde begge.

<img width="510" src="../images/quota-reset.png" alt="Atlas har to nulstillinger. Luk vinduet uden at bekræfte for at beholde begge.">

<a name="folders"></a>

## Chatmapper

Gruppér chats uden at flytte filer eller flette historik. Del eventuelt instruktioner, mål, noter og links. Model og agent gælder nye chats. Strategien kan ændres i hver chat.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Opret mappen Dokumentation, flyt søgevejledningen fra Brugerflade, og vælg den økonomiske strategi for den nye mappe.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Se abonnementsgrænser og nulstillingstidspunkter, når udbyderen oplyser dem. projekt og agent. Hver chat har sin egen browser. Forstør skærmbilleder i chatten. Brugerfladen findes på 14 sprog.

`/btw` · Chatmapper · Abonnementer og grænser · Quota GUI

Bedre gendannelse af vinduet og reviderede russiske og engelske tekster. [Udgivelser](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Installation og første opstart

Uden Developer ID og Apple-notarisering. En skytjeneste kan kræve konto, nøgle og betaling. GitHub er valgfrit. Historikken gemmes lokalt. Skytjenesten får forespørgsel og kontekst. Adgangsregler kan kræve bekræftelse.

Åbn diskbilledet, og træk Codeberth til »Programmer«. Skub diskbilledet ud, og start appen fra »Programmer«. Åbn projektmappen, og vælg en tilgængelig udbyder og model. Du kan starte med en tom chat eller overføre eksisterende samtaler.

> Forklar indholdet af mappen, og hvilken fil jeg skal starte med. Du må ikke ændre noget.

[Installation og første opstart](../guide.da.md)

## Hvad er ændret i forhold til OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Når du har brug for det | Det tilføjer Codeberth |
|---|---|
| To opgaver kører parallelt | Fuldstændige sessioner side om side. Hver har sit eget skrivefelt, sin egen modtager og sine egne sidefaner. Panelbredder og kladder gemmes. |
| Du vil spørge ind til en detalje i et svar, men har allerede skrevet hovedspørgsmålet | En sidesamtale om et markeret citat. Du kan føre præcis ét uddrag tilbage til hovedkladden uden at overføre hele samtalen. |
| Den anden opgave har en pull request klar | Et PR-kort direkte ved sessionen på listen: se status og link uden at skifte aktiv chat. |
| Du skifter fra et andet værktøj | En guide samler udvalgte chats fra flere kilder i ét projekt. Regler og noter overføres separat med forhåndsvisning. |
| Flere modeller skal kende projektets regler | En editor til instruktionsfilen og en hukommelse, du kan styre, med personlige og projektspecifikke områder. Du vælger, hvad der gemmes og deles med modellerne. |
| Du tester en iOS-app sammen med en agent | Et eksperimentelt simulatorpanel viser en livevisning af skærmen ved siden af samtalen. Du overdrager styringen til agenten med en særskilt handling. |

OpenCode står for valg af modeller, kørsel af værktøjer, tilladelser og MCP. Forken er fortsat kompatibel med den fælles lokale historik. De vigtigste ændringer ligger i arbejdsvinduet, dataoverførslen og styringen af kontekst.

En pull requests status viser ikke, om de automatiske tjek på GitHub er bestået.

Personlig hukommelse og projekthukommelse kræver den eksperimentelle indstilling `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Dokumentation

| Hvad vil du gøre? | Hvor finder du det? |
|---|---|
| Komme i gang, installere eller opdatere appen | [Installation og første opstart](../guide.da.md) |
| Lære værktøjerne i arbejdsvinduet at kende | [Funktioner](#features) · [Galleri](#gallery) |
| Overføre samtaler, regler og noter | [Import og hukommelse](../guide.da.md#import) |
| Finde ud af, hvor historik, indstillinger og værktøjer ligger | [Arkitektur, teknologistak og projektstruktur](../architecture.da.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Til kodegennemgang

CLI'en bygges fra kildekoden i samme fork og følger med appen. Det offentlige repository har ingen GitHub Actions til Codeberth. Linters, typekontrol og udvalgte tests køres lokalt. Testdækningen i procent er ikke offentliggjort.

[Oversigt over ændringer, kommandoer til sammenligning og links til tests](../architecture.da.md#compare-with-opencode)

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
- Importguiden kan læse historik fra Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor og Antigravity samt fra understøttet portabel JSON. Hukommelse og instruktioner vælges separat i forhåndsvisningen. [Sådan fungerer overførslen →](../guide.da.md#import)

**Guide til import af chats.** Til projektet »Atlas« er der valgt to samtaler: én fra Claude Code og én fra Codex. Chatten fra Cursor importeres ikke.

![Guide til import af chats: destinationsmappe, tre kilder og to markerede samtaler](../images/chat-import.png)

**Projekthukommelse.** Forhåndsvisningen for »Atlas« viser én fælles note og to projektnoter. Markeringen »Medtages i forespørgslen« viser, hvilke noter modellen får.

![Hukommelsesindstillinger med projektet »Atlas« valgt og visning af, hvor noterne gælder](../images/project-memory.png)

### Udviklerværktøjer og iOS-simulator

- Klienten bruger OpenCodes funktioner: modeludbydere, agenter, værktøjer, tilladelser, plugins og MCP-servere. Om en bestemt integration er tilgængelig, afhænger af tjenestens indstillinger.
- Det eksperimentelle iOS Simulator-panel viser enheden ved siden af chatten. Du kan vælge enhed og iOS-version, se skærmen live, trykke og swipe. Det kræver macOS, Xcode og et kørselsmiljø til simulatoren. Agentstyring skal aktiveres særskilt for den valgte enhed og kræver en konfigureret integration.

**Simulatoren ved siden af chatten.** Til venstre ses en samtale om test af bevægelser i projektet »Atlas«. Til højre kører en iPhone 17 med testappen. Over enhedens skærm ses knappen »Overdrag styringen til agenten«.

![Codeberth i temaet »Støvet rosa«: chat om test af berøringer og en simuleret iPhone 17 med iOS 27.2 i panelet ved siden af](../images/ios-simulator.png)

<a name="gallery"></a>

## Galleri

Skærmbillederne er taget i Codeberths standardtema »Støvet rosa« med det fiktive projekt »Atlas«. Hovedsessionen handler om søgning i kataloget, mens den anden handler om ruter. Det første billede i README'en viser begge skrivefelter, og længere oppe ses et opfølgende spørgsmål i en sidechat med eget skrivefelt.

**Den anden opgaves PR.** PR-kortet for sessionen »Katalogruter« er åbent, mens kladden til et spørgsmål om søgning bliver i den aktuelle session.

![Visning af en pull request fra den anden chat via sessionslisten](../images/pull-requests.png)

**Hovedsessionen.** Agentens svar, resultatet af arbejdet og det næste spørgsmål som kladde.

![Chatten »Søgning i kataloget« med en plan for ændringerne og en besked, der endnu ikke er sendt](../images/session.png)

**Gennemgang af arbejdskopien.** Svaret bliver stående til venstre. Til højre vises grenen, sammenligningsgrundlaget og den ændrede fil.

![Panel med Git-ændringer for src/catalog/search.ts ved siden af samtalen om opgaven](../images/review.png)

## Teknologier

| Del | Implementering |
|---|---|
| Skrivebordsapp | Electron, electron-vite, electron-builder |
| Brugerflade | TypeScript, SolidJS, Vite, fælles OpenCode-komponenter |
| Tjeneste og værktøjer | Bun, Effect, OpenCode CLI med Codeberth-ændringer |
| Lokale data | SQLite, Drizzle ORM. Indstillinger for brugerfladen gemmes i appens profil. |
| Kontroller | Bun Test, Playwright, isolerede testscenarier for Chromium og Electron |
| Distribution | DMG-diskbillede til Apple Silicon. Codeberth udgives via GitHub Releases. |

[Læs mere om appens lag og kontroller →](../architecture.da.md)

## Oprindelse og licens

Forken er lavet af [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Den bygger på OpenCode. Senere rettelser overføres separat. Det oprindelige projekt og dets bidragydere: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT-licens](../../LICENSE).
