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

Arbejdstræet er et TypeScript-monorepositorium med Bun-arbejdsområder. Basisversionen af Bun er 1.4.4. Vite bygger SolidJS-brugerfladen, electron-vite bygger delene af skrivebordsappen, og electron-builder bygger macOS-pakken og DMG-diskbilledet. CLI'en følger med skrivebordsappen. Brugeren behøver ikke at bygge den separat.

<a name="compare-with-opencode"></a>

## Sådan kontrolleres forskellene fra OpenCode

Udgangspunktet er OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), og øjebliksbilledet af forken er `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. Codeberths offentlige historik begynder med en selvstændig commit, så sammenligningen foretages mellem to træer:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Område | Antal filer | Hvor gennemgangen kan begynde |
|---|---:|---|
| `packages/app` | 149 | Navigation, sessionslayout, beskedredigering og indstillinger |
| `packages/gui-plugins` | 60 | Sidechat, Git-gennemgang, simulator og notifikationer |
| `packages/desktop` | 44 | Import, appens profil, opstart af tjenesten og pakning |
| `packages/core` | 23 | Hukommelse, instruktioner, sessioner og udbydere |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP-kontrakter, håndteringsfunktioner, fejlskema og genereret klient |
| `packages/session-ui`, `packages/ui` | 20 | Samtaleforløb, komponenter og tema |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Simulatorens hjælpeværktøj, pluginkontrakt og versionsformat |
| Uden for `packages/` | 87 | Dokumentation, billeder, byggeindstillinger og fjernede upstream-workflows |

**CLI.** Codeberth er en fork af OpenCodes monorepositorium. Dets [buildscript til CLI'en](../packages/cli/script/build.ts) bygger den eksekverbare fil fra det samme træ som appen. Electron inkluderer `opencode-cli` og `opencode-cli.version` i [appens ressourcer](../packages/desktop/electron-builder.config.ts). I dette øjebliksbillede er `packages/cli/src` identisk med upstream. Den eneste forskel i `packages/cli` er [et hjælpeplugin til simulatoren](../packages/cli/script/preview-simulator-agent/index.ts). Den byggede tjeneste indeholder ændringerne i kernen og serveren. Distributionen kræver hverken en patch til den færdige binærfil eller en wrapper omkring en eksisterende installation af OpenCode.

**Test.** Sammenligningen viser, at 10 filer med mønstret `*.test.*` / `*.spec.*` er tilføjet, 42 er ændret, og 1 er fjernet. Tallene gælder filer. Dækningsprocenten er ikke offentliggjort. Eksempler: [chats side om side og gendannelse af kladder](../packages/app/e2e/regression/new-navigation.spec.ts), [isolering af spørgsmål i sidechatten](../packages/app/e2e/regression/btw-sidebar.spec.ts), [fortsættelse efter en udbyderfejl](../packages/app/e2e/regression/timeline-stream.spec.ts), [komponenttest af skillelinjen](../packages/app/component-tests/resize-handle.spec.ts), [projekthukommelse](../packages/core/test/personal-memory.test.ts), [import af chats](../packages/desktop/src/main/files/chat-import.test.ts) og [søgning efter opdateringer](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linting, typekontrol og CI.** Kør fra roden: `bun install --frozen-lockfile`, derefter `bun run check` (omfatter Oxlint, ast-grep og typekontrol af pakkerne via Turbo) og `bun run lint:changed "$base"` for ændrede TypeScript-filer i brugerfladen. Enhedstest køres fra pakkernes mapper, f.eks. `cd packages/core && bun test test/personal-memory.test.ts`. Der er ikke konfigureret nogen GitHub Actions i det offentlige repositorium. Hvis Husky er installeret, kører [pre-push-hooken](../.husky/pre-push) linting på ændrede filer og den samlede kontrol. Udgivelsen bygges lokalt, og det testes lokalt, om appen fra DMG-diskbilledet kan startes i en separat profil. Der er ikke offentliggjort en samlet kørsel af alle upstream-tests.

[Tilbage til oversigten over Codeberth](readme/README.da.md)
