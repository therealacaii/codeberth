<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth to niezależna wersja OpenCode Desktop. Pracuj z AI na dwóch czatach z osobnymi szkicami i dopytuj na boku bez przerywania zadania.

Po wyczerpaniu limitu pracę może przejąć zgodny model. Ustal, kiedy zmienić model, ile czekać i czy zezwalasz na użycie kart resetu.

**[Pobierz · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Instalacja i pierwsze uruchomienie](#start)**

[Русский](../../README.md) · [English](README.en.md) · Polski · [Wszystkie języki](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Dwie niezależne sesje Codeberth z różnymi adresatami i szkicami w jednym oknie">
</picture>

[Subskrypcje i limity](#limits) · [Foldery czatów](#folders) · [Funkcje](#features) · [Instalacja i pierwsze uruchomienie](#start) · [Dokumentacja](#docs)

W jednej sesji zmieniasz wyszukiwanie, w drugiej sprawdzasz trasy: otwórz je obok siebie, zostaw w każdej osobny szkic i zajrzyj do PR-a sąsiedniego zadania bez opuszczania bieżącej sesji.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Poboczne pytanie o puste zapytanie wyszukiwania obok głównego zadania w projekcie „Atlas”">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Dodaj pliki, ponów po błędzie sieci lub kontynuuj w osobnym czacie. Szkic zostaje w panelu bocznym.

<a name="limits"></a>

## Subskrypcje i limity

Tylko przy odmowie z powodu limitu przed rozpoczęciem odpowiedzi. Czekanie wymaga znanego terminu (domyślnie do 15 min). Karty tylko dla Codex i GLM, jedna na konto w ciągu 24 godzin. Użycie sprawdzono tylko w symulacji.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Strategia zrównoważona dla wszystkich projektów z wyłączonym resetowaniem. Niedostępne i niedozwolone działania są pomijane.">
</picture>

- **Oszczędna**: Darmowy model → Subskrypcja → Czekanie → Reset
- **Zrównoważona**: Subskrypcja → Darmowy model → Reset → Czekanie
- **Ciągła**: Reset → Subskrypcja → Darmowy model → Czekanie
- **Ręczna**: Darmowy model / Subskrypcja / Czekanie / Reset
- **Własna**: ↕ Czekanie → Subskrypcja → Darmowy model → Reset

Domyślnie: Zrównoważona. Karty są wyłączone osobno dla każdej strategii. Możesz wybrać działanie lub anulować. Automat zachowuje jedną kartę. Zmiana przekazuje kontekst i może kosztować. Szacunek według stawek API nie jest rachunkiem.

Ustaw strategię dla aplikacji, projektu, folderu lub czatu. Folder nie zezwala na automatyczny reset. Po zmianie następne żądanie wraca do modelu głównego.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Limity i zużycie: przykład

W Codex pozostało 0% limitu na pięć godzin i 58% limitu tygodniowego.

<img width="455" src="../images/quota-limits.png" alt="W Codex pozostało 0% limitu na pięć godzin i 58% limitu tygodniowego.">

Dzienne zużycie tokenów przez siedem dni. Żółta linia pokazuje odsetek trafień w pamięci podręcznej.

![Dzienne zużycie tokenów przez siedem dni. Żółta linia pokazuje odsetek trafień w pamięci podręcznej.](../images/quota-usage.png)

<details>
<summary>Pozostałe limity OpenAI i Anthropic.</summary>

![Pozostałe limity OpenAI i Anthropic.](../images/quota-overview.png)

Zużycie według dostawcy i szacowany koszt według stawek API zaznaczony na żółto.

![Zużycie według dostawcy i szacowany koszt według stawek API zaznaczony na żółto.](../images/quota-models.png)

</details>

Atlas ma dwa dostępne resety. Zamknij okno bez potwierdzania, aby zachować oba.

<img width="510" src="../images/quota-reset.png" alt="Atlas ma dwa dostępne resety. Zamknij okno bez potwierdzania, aby zachować oba.">

<a name="folders"></a>

## Foldery czatów

Grupuj czaty bez przenoszenia plików i łączenia historii. Opcjonalnie udostępnij reguły, cel, notatki i odnośniki. Model i agent dotyczą nowych czatów. Strategię można zmienić w czacie.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Utwórz folder Dokumentacja, przenieś czat o wyszukiwaniu z folderu Interfejs i wybierz strategię oszczędną dla nowego folderu.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Sprawdź limity i terminy ich odnowienia, jeśli dostawca je udostępnia. Każdy czat ma własną przeglądarkę. Zrzuty ekranu można powiększać w rozmowie. Interfejs obsługuje 14 języków.

`/btw` · Foldery czatów · Subskrypcje i limity · Quota GUI

Poprawiono przywracanie okna oraz teksty rosyjskie i angielskie. [Wydania](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Instalacja i pierwsze uruchomienie

Bez Developer ID i notaryzacji Apple. Usługa w chmurze może wymagać konta, klucza i opłat. GitHub jest opcjonalny. Historia jest lokalna. Usługa w chmurze otrzymuje zapytanie i kontekst. Reguły dostępu mogą wymagać potwierdzenia.

Otwórz obraz i przeciągnij Codeberth do folderu „Aplikacje”. Wysuń obraz i uruchamiaj aplikację z folderu „Aplikacje”. Otwórz folder projektu, wybierz dostępnego dostawcę i model. Możesz zacząć od pustego czatu lub przenieść dotychczasowe rozmowy.

> Wyjaśnij zawartość tego folderu i wskaż pierwszy plik do przeczytania. Niczego nie zmieniaj.

[Instalacja i pierwsze uruchomienie](../guide.pl.md)

## Co się zmieniło w porównaniu z OpenCode [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Kiedy się przydaje | Co dodaje Codeberth |
|---|---|
| Dwa zadania toczą się równolegle | Pełne sesje obok siebie. Każda ma własny edytor, adresata i karty boczne. Szerokości paneli i szkice są zapisywane. |
| Chcesz dopytać o szczegół odpowiedzi, ale główne pytanie jest już wpisane | Rozmowa poboczna na podstawie zaznaczonego cytatu. Możesz z niej przenieść dokładnie jeden fragment do głównego szkicu, bez przenoszenia całej rozmowy. |
| W sąsiednim zadaniu jest już gotowy pull request | Karta PR-a bezpośrednio przy pozycji sesji na liście: stan i link bez przełączania aktywnego czatu. |
| Przenosisz się z innego narzędzia | Kreator zbiera wybrane czaty z kilku źródeł w jednym projekcie. Reguły i notatki przenosi się osobno, z możliwością podglądu. |
| Kilka modeli musi znać reguły projektu | Edytor pliku instrukcji i zarządzana pamięć o zakresie osobistym lub projektowym. To Ty decydujesz, co zapisać i co przekazać modelom. |
| Sprawdzasz aplikację na iOS razem z agentem | Eksperymentalny panel symulatora wyświetla ekran na żywo obok rozmowy. Przekazanie sterowania agentowi wymaga osobnego działania. |

Za wybór modeli, uruchamianie narzędzi, uprawnienia i MCP odpowiada OpenCode. Fork zachowuje zgodność ze wspólną lokalną historią, a jego główne zmiany dotyczą okna roboczego, przenoszenia danych i zarządzania kontekstem.

Stan PR nie wskazuje, czy automatyczne testy na GitHubie zakończyły się powodzeniem.

Pamięć osobista i projektowa wymaga opcji eksperymentalnej `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Dokumentacja

| Co chcesz zrobić | Gdzie zajrzeć |
|---|---|
| Zacząć pracę, zainstalować lub zaktualizować aplikację | [Instalacja i pierwsze uruchomienie](../guide.pl.md) |
| Poznać narzędzia okna roboczego | [Funkcje](#features) · [Galeria](#gallery) |
| Przenieść rozmowy, reguły i notatki | [Import i pamięć](../guide.pl.md#import) |
| Dowiedzieć się, gdzie znajdują się historia, ustawienia i narzędzia | [Architektura, stos technologiczny i struktura projektu](../architecture.pl.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Do przeglądu kodu

CLI jest budowany z kodu źródłowego tego samego forka i dostarczany wraz z aplikacją. W publicznym repozytorium Codeberth nie ma konfiguracji GitHub Actions. Lintery, sprawdzanie typów i wybrane testy uruchamia się lokalnie. Nie opublikowano odsetka pokrycia kodu testami.

[Mapa zmian, polecenia do porównania i linki do testów](../architecture.pl.md#compare-with-opencode)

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
- Kreator przenoszenia danych obsługuje historię z Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor i Antigravity oraz obsługiwany przenośny format JSON. Pamięć i instrukcje wybiera się osobno w podglądzie. [Jak działa przenoszenie danych →](../guide.pl.md#import)

**Kreator przenoszenia czatów.** Do projektu „Atlas” wybrano dwie rozmowy — z Claude Code i Codex. Czat z Cursor nie zostanie zaimportowany.

![Kreator przenoszenia czatów: folder docelowy, trzy źródła i dwie zaznaczone rozmowy](../images/chat-import.png)

**Pamięć projektu.** Podgląd dla „Atlasu” pokazuje jedną notatkę wspólną i dwie projektowe. Oznaczenie „Trafi do zapytania” wskazuje, które wpisy otrzyma model.

![Ustawienia pamięci z wybranym projektem „Atlas” i zakresami obowiązywania notatek](../images/project-memory.png)

### Narzędzia deweloperskie i symulator iOS

- Klient korzysta z funkcji OpenCode: dostawców modeli, agentów, narzędzi, uprawnień, wtyczek i serwerów MCP. Dostępność konkretnej integracji zależy od ustawień usługi.
- Eksperymentalny panel iOS Simulator pokazuje urządzenie obok czatu: pozwala wybrać urządzenie i wersję iOS, wyświetla ekran na żywo i obsługuje stuknięcia oraz przesunięcia. Wymagane są macOS, Xcode i środowisko uruchomieniowe symulatora. Sterowanie przez agenta włącza się osobno dla wybranego urządzenia i wymaga skonfigurowanej integracji.

**Symulator obok czatu.** Po lewej trwa rozmowa o testowaniu gestów w projekcie „Atlas”, po prawej działa iPhone 17 z aplikacją testową. Nad ekranem urządzenia widać przycisk „Przekaż sterowanie agentowi”.

![Codeberth w motywie „Pudrowy róż”: czat o testowaniu dotyku i ekran symulatora iPhone’a 17 z iOS 27.2 w sąsiednim panelu](../images/ios-simulator.png)

<a name="gallery"></a>

## Galeria

Zrzuty ekranu wykonano w standardowym motywie Codeberth „Pudrowy róż”, na przykładzie fikcyjnego projektu „Atlas”. W głównej sesji rozmowa dotyczy wyszukiwania w katalogu, a w sąsiedniej — tras. Na pierwszym ekranie README widać oba edytory, a wyżej — rozmowę poboczną z własnym polem wprowadzania tekstu.

**PR sąsiedniego zadania.** Karta PR-a sesji „Trasy katalogu” jest otwarta, a szkic pytania o wyszukiwanie pozostaje w bieżącej sesji.

![Podgląd pull requesta sąsiedniego czatu z listy sesji](../images/pull-requests.png)

**Główna sesja.** Odpowiedź agenta, wynik pracy i kolejne pytanie zapisane w szkicu.

![Czat „Wyszukiwanie w katalogu” z planem zmian i niewysłaną wiadomością](../images/session.png)

**Przegląd kopii roboczej.** Odpowiedź pozostaje po lewej, a po prawej widać gałąź, podstawę porównania i zmieniony plik.

![Panel zmian Git dla src/catalog/search.ts obok rozmowy o zadaniu](../images/review.png)

## Technologie

| Część | Implementacja |
|---|---|
| Aplikacja desktopowa | Electron, electron-vite, electron-builder |
| Interfejs | TypeScript, SolidJS, Vite, współdzielone komponenty OpenCode |
| Usługa i narzędzia | Bun, Effect, CLI OpenCode ze zmianami Codeberth |
| Dane lokalne | SQLite, Drizzle ORM; ustawienia interfejsu w profilu aplikacji |
| Kontrole | Bun Test, Playwright, izolowane scenariusze testowe w Chromium i Electron |
| Dystrybucja | Obraz DMG dla Apple Silicon; kanał wydań Codeberth: GitHub Releases |

[Więcej o warstwach aplikacji i kontrolach →](../architecture.pl.md)

## Pochodzenie i licencja

Autorem forka jest [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Punktem wyjścia jest OpenCode; późniejsze poprawki są przenoszone osobno. Oryginalny projekt i jego współtwórcy: [anomalyco/opencode](https://github.com/anomalyco/opencode). [Licencja MIT](../../LICENSE).
