# Installation og første opstart

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth fungerer sammen med OpenCode-appen til mobilen. Åbn indstillingerne for parring af enheder i Codeberth på din Mac, og scan QR-koden med OpenCode på telefonen.

Uden Developer ID og Apple-notarisering. En skytjeneste kan kræve konto, nøgle og betaling. GitHub er valgfrit. Historikken gemmes lokalt. Skytjenesten får forespørgsel og kontekst. Adgangsregler kan kræve bekræftelse.

1. Download filen med navneformatet `Codeberth-2.5.0-22-arm64.dmg` fra den valgte udgivelse. Arkiverne *Source code* er ikke installationsfiler.
2. Åbn diskbilledet, og træk Codeberth til »Programmer«. Skub diskbilledet ud, og start appen fra »Programmer«.
3. Hvis macOS blokerer første opstart, skal du kontrollere, hvor du har downloadet appen fra. Du kan give tilladelse til den enkelte app under »Systemindstillinger → Anonymitet og sikkerhed«.
4. Åbn projektmappen, og vælg en tilgængelig udbyder og model. Du kan starte med en tom chat eller overføre eksisterende samtaler.

## Opsætning af iOS-simulatoren

Åbn simulatorpanelet ved siden af chatten. Hvis Xcode ikke er installeret endnu, skal du klikke på »Installer Xcode fra App Store«, derefter starte Xcode og fuldføre opsætningen. Hvis kun Command Line Tools er valgt, skal du vælge den fulde Xcode-installation under Xcode → Settings → Locations. Klik på »Opdater enhedslisten« i Codeberth og derefter på »Installer simulatorværktøjer«. Download om nødvendigt iOS-kørselsmiljøet fra panelet, og vælg en enhed.

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [Abonnementer og grænser](readme/README.da.md#limits)

## Arbejdsvinduet

[Chatmapper](readme/README.da.md#folders) · `/btw` — Vedhæft filer, prøv igen efter en netværksfejl eller fortsæt i en separat chat. Udkastet bliver i sidepanelet.

Vælg et projekt i navigationen, og beskriv opgaven. Hvis dit spørgsmål handler om en bestemt del af et svar, kan du markere den og stille et spørgsmål i sidechatten. Hvis du vil arbejde parallelt på en anden opgave, skal du vælge »Åbn ved siden af« for den pågældende session. Det er en separat samtale, men begge opgaver kan arbejde med de samme filer: kontrollér grenen og mappen, inden du foretager ændringer.

Når agenten er færdig, kan du åbne oversigten over kontrollerne og vælge »Se ændringer«. Den lokale diff gælder arbejdskopien, mens PR-listen viser links fra den valgte session. Det er to forskellige kilder: En PR betyder ikke, at alle lokale ændringer allerede er sendt til GitHub.

<a name="import"></a>

## Overførsel af data

Vælg kilden og destinationsprojektet i guiden til første opstart eller via overførselskommandoen i kommandopaletten. For samtalehistorik understøttes Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity og portabel JSON. Guiden læser de understøttede lokale formater. Hvis du importerer igen, tilføjes genkendte samtaler ikke en ekstra gang.

Overførsel af chats, hukommelsesnoter og projektregler er separate handlinger. Markér de ønskede poster i forhåndsvisningen af konteksten. Du kan redigere en note, før du gemmer den. Import af noter aktiverer ikke i sig selv deling med modellen.

- **Regler for repositoriet:** »Indstillinger → Projekter → det ønskede projekt → Grundlæggende«. Ændringer gemmes i projektets regelfil og kan komme med i Git.
- **Personlig hukommelse og projekthukommelse:** Findes under tilpasning i indstillingerne. Kontrollér, hvilket område hver note gælder for, og aktivér kun brug af hukommelse for de noter, du vil dele med modellen.
- **Delt OpenCode-historik:** Når du opretter forbindelse til den samme lokale tjeneste, behøver du ikke at overføre dens sessioner manuelt. Historikken tilhører tjenesten, mens Codeberth har sin egen profil for brugerfladen.

## Opdatering af appen

I den lokale implementering tjekker Codeberth sine egne GitHub Releases ved opstart og derefter hvert 10. minut, hvis automatisk søgning efter opdateringer er slået til. Sådan tjekker du manuelt: **Indstillinger → Generelt → Opdateringer**.

Når der udkommer en nyere version med et passende diskbillede, skal du vælge **»Download opdatering«**. Luk Codeberth efter download, og erstat appen i »Programmer«. Automatisk installation med genstart er ikke med i den første udgivelse. En opdatering af det oprindelige OpenCode opdaterer heller ikke Codeberth.app: Appen kræver en separat udgivelse af forken.

[Tilbage til oversigten over Codeberth](readme/README.da.md)
