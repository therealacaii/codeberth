# Jak działa Codeberth

Okno aplikacji jest oddzielone od mechanizmu wykonywania zadań. Interfejs wyświetla sesje i wysyła polecenia, a lokalna usługa przechowuje historię i wywołuje modele oraz narzędzia. Dzięki temu dwa otwarte panele mogą mieć niezależne szkice i korzystać z tej samej usługi.

| Warstwa | Za co odpowiada | Gdzie znajduje się w drzewie roboczym |
|---|---|---|
| Powłoka aplikacji desktopowej | Okna Electron, integracja z macOS i Finderem, uruchamianie usługi i łączenie się z nią, pakowanie aplikacji | `packages/desktop` |
| Interfejs | Projekty, nawigacja, edytor wiadomości, układ wielu sesji, ustawienia i lokalizacja | `packages/app` |
| Strumień sesji i komponenty | Wiadomości, wyniki działania narzędzi, elementy sterujące i motyw | `packages/session-ui`, `packages/ui` |
| Narzędzia okna | Czat boczny, przeglądarka, pliki, terminal, przegląd zmian w Git, kontekst, cel, symulator i aktualizacje | `packages/gui-plugins` |
| Klient i API | Schematy, protokół, HTTP API, żądania klienta i zdarzenia aktualizujące interfejs | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Wykonywanie zadań | Sesje, modele, uprawnienia, MCP, narzędzia, kolejka wiadomości i migracje SQLite | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Plik wykonywalny dostarczany z aplikacją, który umożliwia uruchomienie usługi | `packages/cli` |

## Od wiadomości do wyniku

1. Użytkownik wybiera model i wysyła wiadomość z konkretnego panelu. Szkice w innych panelach pozostają bez zmian.
2. Klient przekazuje usłudze żądanie z identyfikatorem sesji. Usługa umieszcza je w kolejce i zapisuje stan.
3. Rdzeń dobiera model, instrukcje i narzędzia dozwolone dla danego zadania. Ręcznie dodana pamięć jest uwzględniana zgodnie z ustawieniami.
4. Zdarzenia usługi aktualizują strumień sesji. Z poziomu wyniku można przejść do pliku, wyników kontroli lub przeglądu kopii roboczej, a pytanie dotyczące cytatu zadać osobno na czacie bocznym.

## Gdzie są przechowywane dane

Sesje i zarządzana pamięć należą do usługi. Załączniki są powiązane z wpisami w bazie danych i magazynem plików. Reguły projektu są przechowywane w samym repozytorium. Powłoka Codeberth ma własny profil interfejsu; po połączeniu ze zgodną, współdzieloną usługą OpenCode użytkownik widzi historię tej usługi. Lokalne przechowywanie historii nie oznacza generowania odpowiedzi w trybie offline: przetwarzanie żądań zależy od wybranego dostawcy modelu.

## Kompilacja i kontrole

Drzewo robocze to monorepozytorium TypeScript z obszarami roboczymi Bun. Bazowa wersja Bun to 1.4.4. Vite buduje interfejs SolidJS, electron-vite buduje części aplikacji desktopowej, a electron-builder tworzy pakiet macOS i obraz DMG. Dystrybucja desktopowa zawiera CLI. Użytkownik nie musi kompilować go osobno.

<a name="compare-with-opencode"></a>

## Jak sprawdzić różnice względem OpenCode

Punktem wyjścia jest OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), a porównywany stan forka to `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. Publiczna historia Codeberth zaczyna się od własnego commita, dlatego porównuje się dwa drzewa:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Obszar | Liczba plików | Od czego zacząć przegląd |
|---|---:|---|
| `packages/app` | 149 | Nawigacja, układ sesji, edytor i ustawienia |
| `packages/gui-plugins` | 60 | Czat boczny, przegląd zmian w Git, symulator i powiadomienia |
| `packages/desktop` | 44 | Import, profil aplikacji, uruchamianie usługi i pakowanie |
| `packages/core` | 23 | Pamięć, instrukcje, sesje i dostawcy |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | Kontrakty HTTP, procedury obsługi żądań, schemat błędów i wygenerowany klient |
| `packages/session-ui`, `packages/ui` | 20 | Strumień sesji, komponenty i motyw |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Moduł pomocniczy symulatora, kontrakt wtyczek i format wersji |
| Poza `packages/` | 87 | Dokumentacja, obrazy, konfiguracja kompilacji i usunięte przepływy pracy z repozytorium źródłowego |

**CLI.** Codeberth jest forkiem monorepozytorium OpenCode. Jego [skrypt kompilacji CLI](../packages/cli/script/build.ts) tworzy plik binarny z tego samego drzewa co aplikacja. Electron dołącza `opencode-cli` i `opencode-cli.version` do [zasobów aplikacji](../packages/desktop/electron-builder.config.ts). W tym stanie forka `packages/cli/src` jest identyczne z wersją w repozytorium źródłowym. Jedyna różnica w `packages/cli` to [wtyczka pomocnicza do symulatora](../packages/cli/script/preview-simulator-agent/index.ts). Skompilowana usługa zawiera zmiany w rdzeniu i serwerze. Dystrybucja nie wymaga nakładania poprawek na gotowy plik binarny ani używania nakładki na zainstalowane OpenCode.

**Testy.** Porównanie wykazało, że wśród plików `*.test.*` / `*.spec.*` dodano 10, zmieniono 42 i usunięto 1. To statystyka plików; procentowego pokrycia testami nie opublikowano. Przykłady: [czaty obok siebie i przywracanie szkiców](../packages/app/e2e/regression/new-navigation.spec.ts), [izolacja pytań zadawanych na czacie bocznym](../packages/app/e2e/regression/btw-sidebar.spec.ts), [kontynuowanie po błędzie dostawcy](../packages/app/e2e/regression/timeline-stream.spec.ts), [test komponentu separatora](../packages/app/component-tests/resize-handle.spec.ts), [pamięć projektu](../packages/core/test/personal-memory.test.ts), [import czatów](../packages/desktop/src/main/files/chat-import.test.ts) i [sprawdzanie aktualizacji](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Lintery, sprawdzanie typów i CI.** Z katalogu głównego uruchom `bun install --frozen-lockfile`, następnie `bun run check` (obejmuje Oxlint, ast-grep i sprawdzanie typów pakietów za pośrednictwem Turbo) oraz `bun run lint:changed "$base"` dla zmienionych plików TypeScript interfejsu graficznego. Testy jednostkowe uruchamia się z katalogów pakietów, na przykład `cd packages/core && bun test test/personal-memory.test.ts`. W publicznym repozytorium nie skonfigurowano GitHub Actions. Jeśli zainstalowano Husky, [hook pre-push](../.husky/pre-push) uruchamia lintowanie zmienionych plików oraz ogólną kontrolę. Kompilację wydania i sprawdzenie uruchamiania z obrazu DMG na osobnym profilu przeprowadza się lokalnie. Nie opublikowano wyników pełnego przebiegu wszystkich testów z repozytorium źródłowego.

[Przejdź do opisu Codeberth](readme/README.pl.md)
