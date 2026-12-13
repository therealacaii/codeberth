# Sådan er Codeberth bygget op

Appens vindue er adskilt fra selve opgavekørslen. Brugerfladen viser sessioner og sender kommandoer. Den lokale tjeneste gemmer historikken og kalder modeller og værktøjer. Derfor kan to åbne paneler have hver deres kladde og bruge den samme tjeneste.

| Lag | Ansvar | Placering i arbejdstræet |
|---|---|---|
| Skrivebordsskal | Electron-vinduer, integration med macOS og Finder, opstart af og forbindelse til tjenesten samt pakning af appen | `packages/desktop` |
| Brugerflade | Projekter, navigation, beskedredigering, layout for flere sessioner, indstillinger og lokalisering | `packages/app` |
| Samtaleforløb og komponenter | Beskeder, værktøjsresultater, betjeningselementer og tema | `packages/session-ui`, `packages/ui` |
| Værktøjer i vinduet | Sidechat, browser, filer, terminal, Git-gennemgang, kontekst, mål, simulator og opdateringer | `packages/gui-plugins` |
| Klient og API | Skemaer, protokol, HTTP API, klientforespørgsler og hændelser til opdatering af brugerfladen | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Kørsel | Sessioner, modeller, tilladelser, MCP, værktøjer, beskedkø og SQLite-migreringer | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Eksekverbar fil, der følger med appen og kan starte tjenesten | `packages/cli` |

## Fra besked til resultat

1. Brugeren vælger en model og sender en besked fra et bestemt panel. Kladderne i de andre paneler bliver liggende.
2. Klienten sender anmodningen til tjenesten sammen med sessions-id'et. Tjenesten sætter den i kø og gemmer tilstanden.
3. Kernen vælger modellen, instruktionerne og de værktøjer, der er tilladt til opgaven. Manuelt tilføjede hukommelsesnoter bruges i overensstemmelse med indstillingerne.
4. Hændelser fra tjenesten opdaterer samtaleforløbet. Fra resultatet kan du gå videre til en fil, kontrollerne eller oversigten over arbejdskopien. Du kan stille et separat spørgsmål om et citat via sidechatten.

## Hvor data gemmes

Sessioner og administreret hukommelse tilhører tjenesten. Vedhæftede filer er knyttet til poster i databasen og til fillageret. Projektregler gemmes i selve repositoriet. Codeberth-skallen har sin egen profil for brugerfladen. Når brugeren opretter forbindelse til en kompatibel, delt OpenCode-tjeneste, kan brugeren se tjenestens historik. At historikken gemmes lokalt, betyder ikke, at modellen kan generere svar uden en ekstern tjeneste: Behandlingen af anmodninger afhænger af den valgte modeludbyder.

## Bygning og kontrol

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

Arbejdstræet er et TypeScript-monorepositorium med Bun-arbejdsområder. Basisversionen af Bun er 1.4.4. Vite bygger SolidJS-brugerfladen, electron-vite bygger delene af skrivebordsappen, og electron-builder bygger macOS-pakken og DMG-diskbilledet. CLI'en følger med skrivebordsappen. Brugeren behøver ikke at bygge den separat.

<a name="compare-with-opencode"></a>

## Sådan kontrolleres forskellene fra OpenCode

Udgangspunktet er OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), og øjebliksbilledet af forken er `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Codeberths offentlige historik begynder med en selvstændig commit, så sammenligningen foretages mellem to træer:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Tilbage til oversigten over Codeberth](readme/README.da.md)
