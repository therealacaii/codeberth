<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth er en uavhengig utgave av OpenCode Desktop. Jobb med KI i to samtaler med hvert sitt utkast, og spør om detaljer uten å avbryte oppgaven.

Når kvoten er brukt opp, kan en kompatibel modell overta. Velg når du vil bytte, hvor lenge du vil vente og om nullstillingskort kan brukes.

**[Last ned · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Installasjon og første oppstart](#start)**

[Русский](../../README.md) · [English](README.en.md) · Norsk · [Alle språk](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="To uavhengige Codeberth-økter med ulike mottakere og utkast i samme vindu">
</picture>

[Abonnementer og grenser](#limits) · [Samtalemapper](#folders) · [Funksjoner](#features) · [Installasjon og første oppstart](#start) · [Dokumentasjon](#docs)

I den ene økten endrer du søket, i den andre sjekker du rutene. Åpne dem side om side, behold et eget utkast i hver, og se PR-en for den andre oppgaven uten å forlate den du jobber med.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Sidesamtale om et tomt søk ved siden av hovedoppgaven i prosjektet «Atlas»">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Legg ved filer, prøv på nytt etter nettverksfeil eller fortsett i en egen samtale. Utkastet blir i sidepanelet.

<a name="limits"></a>

## Abonnementer og grenser

Bare ved kvoteavslag før svaret starter. Ventetiden må være kjent (som standard maks. 15 min). Kort bare for Codex og GLM, ett per konto på 24 timer. Innløsning er bare simulert.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Balansert strategi for alle prosjekter med nullstilling slått av. Utilgjengelige eller ikke tillatte handlinger hoppes over.">
</picture>

- **Økonomisk**: Gratis modell → Abonnement → Vent → Nullstill
- **Balansert**: Abonnement → Gratis modell → Nullstill → Vent
- **Kontinuerlig**: Nullstill → Abonnement → Gratis modell → Vent
- **Manuell**: Gratis modell / Abonnement / Vent / Nullstill
- **Tilpasset**: ↕ Vent → Abonnement → Gratis modell → Nullstill

Standard: Balansert. Kort er slått av for hver strategi. Du kan velge eller avbryte. Automatisk bruk sparer ett kort. Et bytte sender konteksten videre og kan koste penger. API-estimatet er ikke en regning.

Velg strategi for app, prosjekt, mappe eller samtale. Mappen tillater ikke automatisk nullstilling. Neste forespørsel starter med hovedmodellen igjen.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Kvoter og forbruk: eksempel

Codex har 0 % igjen av femtimerskvoten og 58 % av ukekvoten.

<img width="455" src="../images/quota-limits.png" alt="Codex har 0 % igjen av femtimerskvoten og 58 % av ukekvoten.">

Daglig tokenbruk over sju dager. Den gule linjen viser treffraten i hurtigbufferen.

![Daglig tokenbruk over sju dager. Den gule linjen viser treffraten i hurtigbufferen.](../images/quota-usage.png)

<details>
<summary>Gjenværende kvoter hos OpenAI og Anthropic.</summary>

![Gjenværende kvoter hos OpenAI og Anthropic.](../images/quota-overview.png)

Forbruk per leverandør med anslått kostnad etter API-priser i gult.

![Forbruk per leverandør med anslått kostnad etter API-priser i gult.](../images/quota-models.png)

</details>

Atlas har to nullstillinger. Lukk vinduet uten å bekrefte for å beholde begge.

<img width="510" src="../images/quota-reset.png" alt="Atlas har to nullstillinger. Lukk vinduet uten å bekrefte for å beholde begge.">

<a name="folders"></a>

## Samtalemapper

Grupper samtaler uten å flytte filer eller slå sammen historikk. Del instruksjoner, mål, notater og lenker etter behov. Modell og agent gjelder nye samtaler. Strategien kan endres i hver samtale.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Opprett mappen Dokumentasjon, flytt samtalen om søkehjelp fra Grensesnitt og velg sparestrategien for den nye mappen.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Se abonnementsgrenser og tidspunkt for nullstilling når leverandøren oppgir dem. Hver samtale har sin egen nettleser. Forstørr skjermbilder i samtalen. Grensesnittet støtter 14 språk.

`/btw` · Samtalemapper · Abonnementer og grenser · Quota GUI

Bedre gjenoppretting av vinduet og reviderte russiske og engelske tekster. [Utgivelser](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Installasjon og første oppstart

Uten Developer ID og notarisering fra Apple. Skytjenesten kan kreve konto, nøkkel og betaling. GitHub er valgfritt. Historikken lagres lokalt. Skytjenesten får forespørselen og konteksten. Tilgangsregler kan kreve bekreftelse.

Åpne diskbildet og dra Codeberth til «Programmer». Mat ut diskbildet, og start appen fra «Programmer». Åpne prosjektmappen, og velg en tilgjengelig leverandør og modell. Du kan starte med en tom chat eller overføre eksisterende samtaler.

> Forklar innholdet i mappen og hvilken fil jeg bør starte med. Ikke endre noe.

[Installasjon og første oppstart](../guide.no.md)

## Hva er endret sammenlignet med OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Når du trenger det | Hva Codeberth legger til |
|---|---|
| To oppgaver pågår parallelt | Fullverdige økter side om side. Hver har sitt eget redigeringsfelt, sin egen mottaker og egne sidefaner. Panelbreddene og utkastene lagres. |
| Du trenger en detalj fra svaret, men har allerede skrevet hovedspørsmålet | En sidesamtale om et markert sitat. Derfra kan du overføre akkurat ett utdrag til hovedutkastet uten å flytte hele samtalen. |
| Det er klart en pull request for den andre oppgaven | Et PR-kort rett ved økten i listen: status og lenke uten at du trenger å bytte aktiv chat. |
| Du går over fra et annet verktøy | Veiviseren samler de valgte chattene fra flere kilder i ett prosjekt. Regler og notater overføres separat og kan forhåndsvises. |
| Flere modeller må kjenne prosjektreglene | Et redigeringsverktøy for instruksjonsfilen og et styrbart minne med personlige og prosjektspesifikke områder. Du velger hva som skal lagres og deles med modellene. |
| Du tester en iOS-app sammen med agenten | Et eksperimentelt simulatorpanel viser skjermen i sanntid ved siden av samtalen. Du gir agenten kontroll i et eget trinn. |

OpenCode står for modellvalg, kjøring av verktøy, tillatelser og MCP. Forken er fortsatt kompatibel med den felles lokale historikken. De viktigste endringene gjelder arbeidsvinduet, dataoverføring og kontekststyring.

Status for en PR viser ikke om de automatiske kontrollene på GitHub besto.

Personlig minne og prosjektminne krever det eksperimentelle valget `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Dokumentasjon

| Hva du vil gjøre | Hvor du finner det |
|---|---|
| Komme i gang, installere eller oppdatere appen | [Installasjon og første oppstart](../guide.no.md) |
| Bli kjent med verktøyene i arbeidsvinduet | [Funksjoner](#features) · [Galleri](#gallery) |
| Overføre samtaler, regler og notater | [Import og minne](../guide.no.md#import) |
| Finne ut hvor historikken, innstillingene og verktøyene ligger | [Arkitektur, teknologistakk og prosjektstruktur](../architecture.no.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## For kodegjennomgang

CLI-en bygges fra kildekoden i samme fork og følger med appen. Det offentlige repositoriet har ingen GitHub Actions for Codeberth. Linting, typesjekk og utvalgte tester kjøres lokalt. Testdekningen i prosent er ikke publisert.

[Oversikt over endringene, kommandoer for sammenligning og lenker til testene](../architecture.no.md#compare-with-opencode)

<a name="features"></a>

## Funksjoner

### Prosjekter og parallelle oppgaver

- Søk etter en økt, åpne en nylig brukt økt eller fest et prosjekt. Delen «Pågår» samler aktive oppgaver og resultater du ikke har sett. Filteret «Krever svar» hjelper deg med å finne forespørsler som venter på en avgjørelse.
- Åpne en økt ved siden av den aktive økten. Hvert panel har sin egen chat, sitt eget skrivefelt, sitt eget utkast og egne sidefaner. Dra i skillelinjen for å endre bredden. I et smalt vindu kan du fortsatt bytte mellom åpne paneler. Når du gjør vinduet bredere igjen, gjenopprettes oppsettet.
- Sjekk hvem meldingen går til, ved siden av redigeringsfeltet. Grenen og arbeidskopien gjør det lettere å skille mellom to oppgaver i samme repositorium. Å åpne en chat ved siden av en annen oppretter ikke i seg selv en ny Git-arbeidskopi.

### Samtaler, mål og oppfølgingsspørsmål

- Før hovedsamtalen med agenten, velg modell og legg ved kontekst. Slå på bryteren før du sender hvis du vil sette oppgaven som et mål. Du kan sette målet på pause, gjenoppta det eller fjerne det.
- Marker tekst i svaret og still et spørsmål om sitatet, eller åpne en sidechat med kommandoen `/btw`. Sidechattene har egen historikk og egne utkast. Du kan overføre utdraget du trenger, til hovedutkastet. Teksten du allerede har skrevet, blir stående, og du bestemmer selv når du vil sende.
- Etter et svar kan du bruke forslaget til neste melding. Etter et nettverksbrudd tar «Fortsett» deg tilbake til forespørselen uten at du må sende den samme teksten på nytt.
- Følg fremdriften i aktivitetsstrømmen, der du også ser kommentarer underveis. Plan, oppgaver, kontekst og artefakter åpnes når du trenger dem, så de ikke tar opp plass ved redigeringsfeltet hele tiden.

### Filer, kontroller og GitHub

- Gå fra resultatsammendraget til endringene i arbeidskopien. Oversikten viser gren, sammenligningsgrunnlag, filliste og linjer som er lagt til eller fjernet. En linjekommentar beholder koblingen til kildefilen og diffen.
- Kontrolloversikten ved siden av svaret viser kommandoene og resultatene deres. Den hjelper deg med å skille mellom kontroller som faktisk er kjørt, og kontroller agenten bare har foreslått å kjøre.
- Lenker til pull requests er gruppert **etter økt**. Du kan se PR-en for den andre oppgaven rett fra navigasjonen. Identiske lenker vises bare én gang. Hvis metadata er tilgjengelige, ser du om PR-en er åpen, lukket eller allerede flettet inn.
- For lokale filer kan du gå til kilden og bruke Finder-handlinger. I sidepanelet kan du åpne en fil, en terminal eller en nettleser. Filer som er lenket fra GitHub Releases, kan lastes ned.

### Instruksjoner, minne og overgang fra andre verktøy

- I prosjektets redigeringsverktøy kan du åpne en eksisterende `AGENTS.md`-fil, bruke `CLAUDE.md` som støttet alternativ eller opprette regler. Hvis filen endres utenfor redigeringsverktøyet, får du beskjed om konflikten.
- Minnenotater kan være personlige eller prosjektspesifikke. Du kan slå av deling av notatene med modellen. Du kan redigere, godta eller avvise et forslag fra samtalen. Ingenting lagres bare fordi det blir foreslått.
- Overføringsveiviseren kan importere historikk fra Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor og Antigravity, samt støttet portabel JSON. I forhåndsvisningen velger du minne og instruksjoner separat. [Slik fungerer overføringen →](../guide.no.md#import)

**Veiviser for overføring av chatter.** To samtaler er valgt for prosjektet «Atlas»: én fra Claude Code og én fra Codex. Chatten fra Cursor blir ikke importert.

![Veiviser for overføring av chatter: målmappe, tre kilder og to avmerkede samtaler](../images/chat-import.png)

**Prosjektminne.** Forhåndsvisningen for «Atlas» viser ett felles notat og to prosjektnotater. Merkingen «Tas med i forespørselen» viser hvilke notater modellen får.

![Minneinnstillinger med prosjektet «Atlas» valgt og oversikt over hvor notatene gjelder](../images/project-memory.png)

### Utviklerverktøy og iOS-simulator

- Klienten bruker funksjoner fra OpenCode: modellleverandører, agenter, verktøy, tillatelser, programtillegg og MCP-servere. Hvilke integrasjoner som er tilgjengelige, avhenger av tjenesteinnstillingene.
- Det eksperimentelle iOS Simulator-panelet viser enheten ved siden av chatten. Du kan velge enhet og iOS-versjon, se skjermen i sanntid og trykke og sveipe. Du trenger macOS, Xcode og et kjøremiljø for simulatoren. Agentstyring aktiveres separat for den valgte enheten og krever at integrasjonen er konfigurert.

**Simulatoren ved siden av chatten.** Til venstre er samtalen om testing av bevegelser i prosjektet «Atlas». Til høyre kjører testappen på en simulert iPhone 17. Over enhetsskjermen vises knappen «Gi agenten kontroll».

![Codeberth med temaet «Støvet rosa»: en chat om testing av berøring og en simulert iPhone 17 med iOS 27.2 i panelet ved siden av](../images/ios-simulator.png)

<a name="gallery"></a>

## Galleri

Skjermbildene er tatt med standardtemaet «Støvet rosa» i Codeberth og viser det fiktive prosjektet «Atlas». Hovedøkten handler om katalogsøk, mens økten ved siden av handler om ruter. I det første skjermbildet i README vises begge redigeringsfeltene, og lenger oppe vises en sidesamtale med eget skrivefelt.

**PR for den andre oppgaven.** PR-kortet for økten «Katalogruter» er åpent, mens utkastet til spørsmålet om søk blir stående i den aktive økten.

![Visning av en pull request fra den andre chatten via øktlisten](../images/pull-requests.png)

**Hovedøkten.** Agentens svar, resultatet av arbeidet og neste spørsmål som utkast.

![Chatten «Katalogsøk» med en plan for endringene og en melding som ikke er sendt](../images/session.png)

**Gjennomgang av arbeidskopien.** Svaret blir stående til venstre. Til høyre vises grenen, sammenligningsgrunnlaget og den endrede filen.

![Panel med Git-endringer for src/catalog/search.ts ved siden av samtalen om oppgaven](../images/review.png)

## Teknologi

| Del | Implementasjon |
|---|---|
| Skrivebordsapp | Electron, electron-vite, electron-builder |
| Grensesnitt | TypeScript, SolidJS, Vite, felleskomponenter fra OpenCode |
| Tjeneste og verktøy | Bun, Effect, OpenCode CLI med endringer fra Codeberth |
| Lokale data | SQLite, Drizzle ORM; grensesnittinnstillinger i appens profil |
| Kontroller | Bun Test, Playwright, isolerte scenarier for Chromium og Electron |
| Distribusjon | DMG-diskavbildning for Apple Silicon; Codeberth-utgivelser publiseres via GitHub Releases |

[Mer om lagene i appen og kontrollene →](../architecture.no.md)

## Opprinnelse og lisens

Forken er laget av [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Den bygger på OpenCode; senere rettelser overføres separat. Det opprinnelige prosjektet og bidragsyterne: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT-lisensen](../../LICENSE).
