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

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

Drzewo robocze to monorepozytorium TypeScript z obszarami roboczymi Bun. Bazowa wersja Bun to 1.4.4. Vite buduje interfejs SolidJS, electron-vite buduje części aplikacji desktopowej, a electron-builder tworzy pakiet macOS i obraz DMG. Dystrybucja desktopowa zawiera CLI. Użytkownik nie musi kompilować go osobno.

<a name="compare-with-opencode"></a>

## Jak sprawdzić różnice względem OpenCode

Punktem wyjścia jest OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), a porównywany stan forka to `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Publiczna historia Codeberth zaczyna się od własnego commita, dlatego porównuje się dwa drzewa:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Przejdź do opisu Codeberth](readme/README.pl.md)
