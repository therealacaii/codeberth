<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth to fork <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> do prowadzenia kilku zadań w jednym projekcie.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.19/Codeberth-2.5.0-19-arm64.dmg">Codeberth 2.5.0 (19) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.19">Wydanie i SHA-256</a>
</p>

<p align="center">
  <a href="README.md">English</a> |
  <a href="README.zh.md">简体中文</a> |
  <a href="README.zht.md">繁體中文</a> |
  <a href="README.ko.md">한국어</a> |
  <a href="README.de.md">Deutsch</a> |
  <a href="README.es.md">Español</a> |
  <a href="README.fr.md">Français</a> |
  <a href="README.it.md">Italiano</a> |
  <a href="README.da.md">Dansk</a> |
  <a href="README.ja.md">日本語</a> |
  <a href="README.pl.md">Polski</a> |
  <a href="README.ru.md">Русский</a> |
  <a href="README.bs.md">Bosanski</a> |
  <a href="README.ar.md">العربية</a> |
  <a href="README.no.md">Norsk</a> |
  <a href="README.br.md">Português (Brasil)</a> |
  <a href="README.th.md">ไทย</a> |
  <a href="README.tr.md">Türkçe</a> |
  <a href="README.uk.md">Українська</a> |
  <a href="README.bn.md">বাংলা</a> |
  <a href="README.gr.md">Ελληνικά</a> |
  <a href="README.vi.md">Tiếng Việt</a>
</p>

![Dwie niezależne sesje Codeberth z różnymi adresatami i szkicami w jednym oknie](docs/images/split.png)

W jednej sesji zmieniasz wyszukiwanie, w drugiej sprawdzasz trasy: otwórz je obok siebie, zostaw w każdej osobny szkic i zajrzyj do PR-a sąsiedniego zadania bez opuszczania bieżącej sesji.

## Co się zmieniło w porównaniu z OpenCode v2.5.0

| Kiedy się przydaje | Co dodaje Codeberth |
|---|---|
| Dwa zadania toczą się równolegle | Pełne sesje obok siebie. Każda ma własny edytor, adresata i karty boczne. Szerokości paneli i szkice są zapisywane. |
| Chcesz dopytać o szczegół odpowiedzi, ale główne pytanie jest już wpisane | Rozmowa poboczna na podstawie zaznaczonego cytatu. Możesz z niej przenieść dokładnie jeden fragment do głównego szkicu, bez przenoszenia całej rozmowy. |
| W sąsiednim zadaniu jest już gotowy pull request | Karta PR-a bezpośrednio przy pozycji sesji na liście: stan i link bez przełączania aktywnego czatu. |
| Przenosisz się z innego narzędzia | Kreator zbiera wybrane czaty z kilku źródeł w jednym projekcie. Reguły i notatki przenosi się osobno, z możliwością podglądu. |
| Kilka modeli musi znać reguły projektu | Edytor pliku instrukcji i zarządzana pamięć o zakresie osobistym lub projektowym. To Ty decydujesz, co zapisać i co przekazać modelom. |
| Sprawdzasz aplikację na iOS razem z agentem | Eksperymentalny panel symulatora wyświetla ekran na żywo obok rozmowy. Przekazanie sterowania agentowi wymaga osobnego działania. |

Za wybór modeli, uruchamianie narzędzi, uprawnienia i MCP odpowiada OpenCode. Fork zachowuje zgodność ze wspólną lokalną historią, a jego główne zmiany dotyczą okna roboczego, przenoszenia danych i zarządzania kontekstem.

![Poboczne pytanie o puste zapytanie wyszukiwania obok głównego zadania w projekcie „Atlas”](docs/images/side-chat.png)

## Dokumentacja

| Co chcesz zrobić | Gdzie zajrzeć |
|---|---|
| Zacząć pracę, zainstalować lub zaktualizować aplikację | [Instalacja i pierwsze uruchomienie](docs/guide.pl.md) |
| Poznać narzędzia okna roboczego | [Funkcje](#features) · [Galeria](#gallery) |
| Przenieść rozmowy, reguły i notatki | [Import i pamięć](docs/guide.pl.md#import) |
| Dowiedzieć się, gdzie znajdują się historia, ustawienia i narzędzia | [Architektura, stos technologiczny i struktura projektu](docs/architecture.pl.md) |

## Do przeglądu kodu

Podstawą forka jest [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0). W [sprawdzonym stanie gałęzi `main`](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a) różnica obejmuje **408 plików, +15 235 / −10 693 wierszy**. Zestawienie uwzględnia dokumentację, testy, wygenerowanego klienta i usunięte przepływy pracy z projektu źródłowego.

CLI jest budowany z kodu źródłowego tego samego forka i dostarczany wraz z aplikacją. W publicznym repozytorium Codeberth nie ma konfiguracji GitHub Actions. Lintery, sprawdzanie typów i wybrane testy uruchamia się lokalnie. Nie opublikowano odsetka pokrycia kodu testami.

[Mapa zmian, polecenia do porównania i linki do testów](docs/architecture.pl.md#compare-with-opencode)

<a name="features"></a>

## Funkcje

### Projekty i zadania równoległe

- Znajdź sesję za pomocą wyszukiwarki, otwórz jedną z ostatnich sesji lub przypnij projekt. Sekcja „W toku” zbiera aktywne zadania i nieprzejrzane wyniki, a filtr „Wymagają odpowiedzi” pomaga znaleźć zapytania oczekujące na decyzję.
- Otwórz sesję obok bieżącej. Każdy panel ma własny czat, pole wprowadzania tekstu, szkic i karty boczne. Szerokość paneli można zmieniać, przeciągając separator. W wąskim oknie nadal można przełączać się między otwartymi panelami, a po poszerzeniu okna poprzedni układ wraca.
- Sprawdzaj adresata wiadomości obok edytora. Gałąź i kopia robocza pomagają odróżnić dwa zadania w tym samym repozytorium. Samo otwarcie czatu obok bieżącego nie tworzy nowej kopii roboczej Git.

### Rozmowy, cele i pytania uzupełniające

- Prowadź główną rozmowę z agentem, wybieraj model i dołączaj kontekst. Aby ustawić zadanie jako cel, włącz przełącznik przed wysłaniem wiadomości. Cel można wstrzymać, wznowić lub wyczyścić.
- Zaznacz tekst odpowiedzi i zadaj pytanie dotyczące cytatu albo otwórz czat poboczny poleceniem `/btw`. Rozmowy uzupełniające mają osobną historię i szkice. Wybrany fragment odpowiedzi możesz przenieść do głównego szkicu: wpisany wcześniej tekst zostanie zachowany, a decyzja o wysłaniu nadal należy do Ciebie.
- Po odpowiedzi możesz skorzystać z podpowiedzi dotyczącej kolejnej wiadomości. Po awarii połączenia opcja „Kontynuuj” pozwala wrócić do zapytania bez ponownego wysyłania tego samego tekstu.
- Śledź postępy w strumieniu aktywności, w tym komentarze pojawiające się w trakcie pracy. Plan, zadania, kontekst i artefakty otwierasz w razie potrzeby, więc nie zajmują na stałe miejsca obok edytora.

### Pliki, kontrole i GitHub

- Z podsumowania wyniku przejdź do zmian w kopii roboczej. W widoku przeglądu widać gałąź, podstawę porównania, listę plików oraz dodane i usunięte wiersze. Uwaga do wiersza pozostaje powiązana z plikiem źródłowym i widokiem różnic.
- Podsumowanie kontroli obok odpowiedzi pokazuje polecenia i ich wyniki. Dzięki temu łatwo odróżnić kontrolę faktycznie wykonaną od tej, którą agent tylko zaproponował.
- Linki do pull requestów są pogrupowane **według sesji**. Do PR-a sąsiedniego zadania możesz zajrzeć bezpośrednio z panelu nawigacji. Powtarzające się linki są wyświetlane tylko raz. Jeśli metadane są dostępne, widać, czy PR jest otwarty, zamknięty lub już scalony.
- W przypadku pliku lokalnego można przejść do jego źródła i skorzystać z opcji Findera. W panelu bocznym można otworzyć plik, terminal lub przeglądarkę. Linki do plików z GitHub Releases umożliwiają ich pobieranie.

### Instrukcje, pamięć i przenoszenie danych z innych narzędzi

- W edytorze projektu można otworzyć istniejący plik `AGENTS.md`, skorzystać z obsługiwanego zamiennika `CLAUDE.md` lub utworzyć reguły. Jeśli plik zostanie zmieniony poza edytorem, edytor zgłosi konflikt.
- Notatki w pamięci mogą być osobiste lub projektowe. Przekazywanie wpisów modelowi można wyłączyć. Propozycję zapisu pochodzącą z rozmowy można zmienić, zaakceptować lub odrzucić. Sama propozycja niczego nie zapisuje.
- Kreator przenoszenia danych obsługuje historię z Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor i Antigravity oraz obsługiwany przenośny format JSON. Pamięć i instrukcje wybiera się osobno w podglądzie. [Jak działa przenoszenie danych →](docs/guide.pl.md#import)

**Kreator przenoszenia czatów.** Do projektu „Atlas” wybrano dwie rozmowy — z Claude Code i Codex. Czat z Cursor nie zostanie zaimportowany.

![Kreator przenoszenia czatów: folder docelowy, trzy źródła i dwie zaznaczone rozmowy](docs/images/chat-import.png)

**Pamięć projektu.** Podgląd dla „Atlasu” pokazuje jedną notatkę wspólną i dwie projektowe. Oznaczenie „Trafi do zapytania” wskazuje, które wpisy otrzyma model.

![Ustawienia pamięci z wybranym projektem „Atlas” i zakresami obowiązywania notatek](docs/images/project-memory.png)

### Narzędzia deweloperskie i symulator iOS

- Klient korzysta z funkcji OpenCode: dostawców modeli, agentów, narzędzi, uprawnień, wtyczek i serwerów MCP. Dostępność konkretnej integracji zależy od ustawień usługi.
- Eksperymentalny panel iOS Simulator pokazuje urządzenie obok czatu: pozwala wybrać urządzenie i wersję iOS, wyświetla ekran na żywo i obsługuje stuknięcia oraz przesunięcia. Wymagane są macOS, Xcode i środowisko uruchomieniowe symulatora. Sterowanie przez agenta włącza się osobno dla wybranego urządzenia i wymaga skonfigurowanej integracji.
- Funkcje Codeberth są dostępne w rosyjskiej i angielskiej wersji interfejsu. Można je obsługiwać z klawiatury, a interfejs ma układy dostosowane do wąskiego okna.

**Symulator obok czatu.** Po lewej trwa rozmowa o testowaniu gestów w projekcie „Atlas”, po prawej działa iPhone 17 z aplikacją testową. Nad ekranem urządzenia widać przycisk „Przekaż sterowanie agentowi”.

![Codeberth w motywie „Pudrowy róż”: czat o testowaniu dotyku i ekran symulatora iPhone’a 17 z iOS 27.2 w sąsiednim panelu](docs/images/ios-simulator.png)

<a name="gallery"></a>

## Galeria

Zrzuty ekranu wykonano w standardowym motywie Codeberth „Pudrowy róż”, na przykładzie fikcyjnego projektu „Atlas”. W głównej sesji rozmowa dotyczy wyszukiwania w katalogu, a w sąsiedniej — tras. Na pierwszym ekranie README widać oba edytory, a wyżej — rozmowę poboczną z własnym polem wprowadzania tekstu.

**PR sąsiedniego zadania.** Karta PR-a sesji „Trasy katalogu” jest otwarta, a szkic pytania o wyszukiwanie pozostaje w bieżącej sesji.

![Podgląd pull requesta sąsiedniego czatu z listy sesji](docs/images/pull-requests.png)

**Główna sesja.** Odpowiedź agenta, wynik pracy i kolejne pytanie zapisane w szkicu.

![Czat „Wyszukiwanie w katalogu” z planem zmian i niewysłaną wiadomością](docs/images/session.png)

**Przegląd kopii roboczej.** Odpowiedź pozostaje po lewej, a po prawej widać gałąź, podstawę porównania i zmieniony plik.

![Panel zmian Git dla src/catalog/search.ts obok rozmowy o zadaniu](docs/images/review.png)

## Technologie

| Część | Implementacja |
|---|---|
| Aplikacja desktopowa | Electron, electron-vite, electron-builder |
| Interfejs | TypeScript, SolidJS, Vite, współdzielone komponenty OpenCode |
| Usługa i narzędzia | Bun, Effect, CLI OpenCode ze zmianami Codeberth |
| Dane lokalne | SQLite, Drizzle ORM; ustawienia interfejsu w profilu aplikacji |
| Kontrole | Bun Test, Playwright, izolowane scenariusze testowe w Chromium i Electron |
| Dystrybucja | Obraz DMG dla Apple Silicon; kanał wydań Codeberth: GitHub Releases |

[Więcej o warstwach aplikacji i kontrolach →](docs/architecture.pl.md)

## Pochodzenie i licencja

Autorem forka jest [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Punktem wyjścia jest OpenCode `v2.5.0`; późniejsze poprawki są przenoszone osobno. Oryginalny projekt i jego współtwórcy: [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licencja MIT](LICENSE).
