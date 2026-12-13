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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

Arbeidstreet er et TypeScript-monorepo med Bun-arbeidsområder. Grunnversjonen av Bun er 1.4.4. Vite bygger SolidJS-grensesnittet, electron-vite bygger delene av skrivebordsappen, og electron-builder bygger macOS-pakken og DMG-bildet. CLI-en følger med skrivebordsappen. Du trenger ikke å bygge den separat.

<a name="compare-with-opencode"></a>

## Slik sjekker du forskjellene fra OpenCode

Utgangspunktet er OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), og øyeblikksbildet av forken er `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Den offentlige Codeberth-historikken begynner med en egen commit, så sammenligningen gjøres mellom to trær:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Til oversikten over Codeberth](readme/README.no.md)
