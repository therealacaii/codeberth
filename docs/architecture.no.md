# Slik er Codeberth bygd opp

Appvinduet og oppgavekjøringen er adskilt. Grensesnittet viser økter og sender kommandoer. Den lokale tjenesten lagrer historikken og kaller opp modeller og verktøy. To åpne paneler kan derfor ha hvert sitt utkast og bruke den samme tjenesten.

| Lag | Ansvar | Plassering i arbeidstreet |
|---|---|---|
| Skrivebordsskall | Electron-vinduer, integrasjon med macOS og Finder, oppstart av og tilkobling til tjenesten, pakking av appen | `packages/desktop` |
| Grensesnitt | Prosjekter, navigasjon, meldingsredigering, oppsett for flere økter, innstillinger og lokalisering | `packages/app` |
| Meldingsstrøm og komponenter | Meldinger, verktøyresultater, betjeningselementer og tema | `packages/session-ui`, `packages/ui` |
| Vindusverktøy | Sidechat, nettleser, filer, terminal, gjennomgang av Git-endringer, kontekst, mål, simulator og oppdateringer | `packages/gui-plugins` |
| Klient og API | Skjemaer, protokoll, HTTP-API, klientforespørsler og hendelser for oppdatering av grensesnittet | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Kjøring | Økter, modeller, tillatelser, MCP, verktøy, meldingskø og SQLite-migreringer | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Kjørbar fil som følger med appen og kan brukes til å starte tjenesten | `packages/cli` |

## Fra melding til resultat

1. Brukeren velger en modell og sender en melding fra et bestemt panel. Utkastene i de andre panelene blir liggende.
2. Klienten sender forespørselen til tjenesten med økt-ID-en. Tjenesten legger den i kø og lagrer tilstanden.
3. Kjernen velger modell, instruksjoner og verktøy som er tillatt for oppgaven. Minne som er lagt inn manuelt, brukes i tråd med innstillingene.
4. Hendelser fra tjenesten oppdaterer meldingsstrømmen. Fra resultatet kan du gå videre til filen, kontrollene eller en oversikt over arbeidskopien. Spørsmål om et sitat kan du stille separat i sidechatten.

## Hvor dataene lagres

Økter og administrert minne tilhører tjenesten. Vedlegg er knyttet til oppføringer i databasen og til fillageret. Prosjektreglene lagres i selve repositoriet. Codeberth-skallet har sin egen grensesnittprofil. Når du kobler til en kompatibel, delt OpenCode-tjeneste, kan du se historikken til tjenesten. At historikken lagres lokalt, betyr ikke at svarene genereres uten ekstern tilkobling: Behandlingen av forespørsler avhenger av hvilken modellleverandør som er valgt.

## Bygging og kontroller

Arbeidstreet er et TypeScript-monorepo med Bun-arbeidsområder. Grunnversjonen av Bun er 1.4.4. Vite bygger SolidJS-grensesnittet, electron-vite bygger delene av skrivebordsappen, og electron-builder bygger macOS-pakken og DMG-bildet. CLI-en følger med skrivebordsappen. Du trenger ikke å bygge den separat.

<a name="compare-with-opencode"></a>

## Slik sjekker du forskjellene fra OpenCode

Utgangspunktet er OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), og øyeblikksbildet av forken er `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. Den offentlige Codeberth-historikken begynner med en egen commit, så sammenligningen gjøres mellom to trær:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Område | Antall filer | Hvor du kan begynne gjennomgangen |
|---|---:|---|
| `packages/app` | 149 | Navigasjon, øktoppsett, redigeringsfelt og innstillinger |
| `packages/gui-plugins` | 60 | Sidechat, gjennomgang av Git-endringer, simulator og varsler |
| `packages/desktop` | 44 | Import, appprofil, oppstart av tjenesten og pakking |
| `packages/core` | 23 | Minne, instruksjoner, økter og leverandører |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP-kontrakter, forespørselshåndterere, feilskjema og generert klient |
| `packages/session-ui`, `packages/ui` | 20 | Meldingsstrøm, komponenter og tema |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Simulatorhjelper, kontrakt for programtillegg og versjonsformat |
| Utenfor `packages/` | 87 | Dokumentasjon, bilder, byggeinnstillinger og fjernede arbeidsflyter fra oppstrømsprosjektet |

**CLI.** Codeberth er en fork av OpenCode-monorepoet. [Byggeskriptet for CLI-en](../packages/cli/script/build.ts) bygger binærfilen fra det samme treet som appen. Electron legger `opencode-cli` og `opencode-cli.version` i [appressursene](../packages/desktop/electron-builder.config.ts). I dette øyeblikksbildet er `packages/cli/src` identisk med oppstrømsversjonen. Den eneste forskjellen i `packages/cli` er et [hjelpeprogramtillegg for simulatoren](../packages/cli/script/preview-simulator-agent/index.ts). Den ferdigbygde tjenesten inkluderer endringene i kjernen og serveren. Distribusjonen trenger derfor verken en patch til en ferdig binærfil eller en innpakning rundt en eksisterende OpenCode-installasjon.

**Tester.** Sammenligningen viser at 10 filer er lagt til, 42 er endret og 1 er fjernet blant filer som matcher `*.test.*` / `*.spec.*`. Dette er filstatistikk; dekningsprosenten er ikke publisert. Eksempler: [chatter side om side og gjenoppretting av utkast](../packages/app/e2e/regression/new-navigation.spec.ts), [isolering av sidespørsmål](../packages/app/e2e/regression/btw-sidebar.spec.ts), [fortsettelse etter en leverandørfeil](../packages/app/e2e/regression/timeline-stream.spec.ts), [komponenttest av skillelinjen](../packages/app/component-tests/resize-handle.spec.ts), [prosjektminne](../packages/core/test/personal-memory.test.ts), [import av chatter](../packages/desktop/src/main/files/chat-import.test.ts) og [oppdateringssjekk](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Lintere, typesjekking og CI.** Fra rotmappen: Kjør `bun install --frozen-lockfile`, deretter `bun run check` (omfatter Oxlint, ast-grep og typesjekking av pakker via Turbo) og `bun run lint:changed "$base"` for endrede TypeScript-filer i GUI-et. Enhetstester kjøres fra pakkemappene, for eksempel `cd packages/core && bun test test/personal-memory.test.ts`. Det offentlige repositoriet har ikke konfigurert GitHub Actions. Når Husky er installert, kjører [pre-push-kroken](../.husky/pre-push) linteren på endrede filer og kjører den samlede kontrollen. Utgivelsen bygges lokalt, og oppstart fra DMG-bildet testes lokalt i en egen profil. Det er ikke publisert noen fullstendig kjøring av alle testene fra oppstrømsprosjektet.

[Til oversikten over Codeberth](readme/README.no.md)
