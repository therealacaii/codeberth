# Installasjon og første oppstart

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth fungerer med mobilappen til OpenCode. Åpne innstillingene for sammenkobling av enheter i Codeberth på Macen, og skann QR-koden med OpenCode på telefonen.

Uten Developer ID og notarisering fra Apple. Skytjenesten kan kreve konto, nøkkel og betaling. GitHub er valgfritt. Historikken lagres lokalt. Skytjenesten får forespørselen og konteksten. Tilgangsregler kan kreve bekreftelse.

1. Last ned filen med navnemønsteret `Codeberth-2.5.0-22-arm64.dmg` fra den valgte utgivelsen. Arkivene merket *Source code* er ikke installasjonsfiler.
2. Åpne diskbildet og dra Codeberth til «Programmer». Mat ut diskbildet, og start appen fra «Programmer».
3. Hvis macOS blokkerer første oppstart, bør du kontrollere hvor du lastet ned appen fra. Du kan gi tillatelse til den enkelte appen under «Systeminnstillinger → Personvern og sikkerhet».
4. Åpne prosjektmappen, og velg en tilgjengelig leverandør og modell. Du kan starte med en tom chat eller overføre eksisterende samtaler.

## Konfigurere iOS-simulatoren

Åpne simulatorpanelet ved siden av chatten. Hvis Xcode ikke er installert ennå, klikker du på «Installer Xcode fra App Store». Start deretter Xcode og fullfør oppsettet. Hvis bare Command Line Tools er valgt, velger du den fullstendige Xcode-installasjonen under Xcode → Settings → Locations. I Codeberth klikker du på «Oppdater enhetslisten» og deretter på «Installer simulatorverktøy». Last om nødvendig ned iOS-kjøremiljøet fra panelet, og velg en enhet.

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [Abonnementer og grenser](readme/README.no.md#limits)

## Arbeidsvinduet

[Samtalemapper](readme/README.no.md#folders) · `/btw` — Legg ved filer, prøv på nytt etter nettverksfeil eller fortsett i en egen samtale. Utkastet blir i sidepanelet.

Velg prosjektet i navigasjonen, og beskriv oppgaven. Hvis du har et spørsmål om en bestemt del av svaret, markerer du den og stiller et sidespørsmål. Hvis du vil jobbe med en annen oppgave parallelt, velger du «Åpne ved siden av» for den aktuelle økten. Det er en egen samtale, men begge oppgavene kan jobbe med de samme filene. Sjekk derfor grenen og mappen før du gjør endringer.

Når agenten er ferdig, åpner du kontrolloversikten og velger «Vis endringer». Den lokale diffen gjelder arbeidskopien, mens PR-listen viser lenkene som er knyttet til den valgte økten. Dette er to forskjellige kilder: At det finnes en PR, betyr ikke at alle lokale endringer allerede er sendt til GitHub.

<a name="import"></a>

## Overføre data

Velg kilde og målprosjekt i veiviseren ved første oppstart eller via overføringskommandoen i kommandopaletten. For samtalehistorikk støttes Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity og portabel JSON. Veiviseren leser de lokale formatene som støttes. Hvis du importerer på nytt, legges ikke samtaler som gjenkjennes, til en gang til.

Overføring av chatter, minnenotater og prosjektregler er separate operasjoner. Merk oppføringene du vil ha med, i forhåndsvisningen av konteksten. Du kan redigere et notat før du lagrer det. Import av notater fører ikke i seg selv til at de sendes til modellen.

- **Regler for repositoriet:** «Innstillinger → Prosjekter → det aktuelle prosjektet → Grunnleggende». Endringene lagres i prosjektets regelfil og kan bli med i Git.
- **Personlig minne og prosjektminne:** Se delen for personlig tilpasning i innstillingene. Sjekk hvilket virkeområde oppføringen har, og aktiver bruk av minne bare for notatene du vil dele med modellen.
- **Delt OpenCode-historikk:** Hvis du kobler til den samme lokale tjenesten, trenger du ikke å overføre øktene manuelt. Historikken tilhører tjenesten, mens Codeberth har sin egen grensesnittprofil.

## Oppdatere appen

I den lokale implementasjonen sjekker Codeberth sine egne utgivelser på GitHub ved oppstart og deretter hvert 10. minutt hvis automatisk oppdateringssjekk er aktivert. Slik sjekker du manuelt: **Innstillinger → Generelt → Oppdateringer**.

Når en nyere utgivelse med et passende diskbilde er publisert, velger du **«Last ned oppdatering»**. Etter nedlastingen avslutter du Codeberth og erstatter appen i «Programmer». Automatisk installasjon med omstart er ikke med i den første utgivelsen. En oppdatering av den opprinnelige OpenCode oppdaterer heller ikke Codeberth.app: Appen krever en egen utgivelse av forken.

[Til oversikten over Codeberth](readme/README.no.md)
