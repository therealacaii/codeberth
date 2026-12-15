# Instalacja i pierwsze uruchomienie

**[Codeberth 2.5.0 (22) · macOS · Apple Silicon](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.22)** · [SHA256SUMS](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.22/SHA256SUMS)

<a id="mobile"></a>

Codeberth współpracuje z aplikacją mobilną OpenCode. Na Macu otwórz ustawienia parowania urządzeń w Codeberth i zeskanuj kod QR za pomocą aplikacji OpenCode na telefonie.

Bez Developer ID i notaryzacji Apple. Usługa w chmurze może wymagać konta, klucza i opłat. GitHub jest opcjonalny. Historia jest lokalna. Usługa w chmurze otrzymuje zapytanie i kontekst. Reguły dostępu mogą wymagać potwierdzenia.

1. Z wybranego wydania pobierz plik o nazwie w formacie `Codeberth-2.5.0-22-arm64.dmg`. Archiwa *Source code* nie są instalatorami.
2. Otwórz obraz i przeciągnij Codeberth do folderu „Aplikacje”. Wysuń obraz i uruchamiaj aplikację z folderu „Aplikacje”.
3. Jeśli macOS blokuje pierwsze uruchomienie, sprawdź źródło pobrania. Zgodę na uruchomienie konkretnej aplikacji można wyrazić w „Ustawienia systemowe → Prywatność i ochrona”.
4. Otwórz folder projektu, wybierz dostępnego dostawcę i model. Możesz zacząć od pustego czatu lub przenieść dotychczasowe rozmowy.

## Konfiguracja symulatora iOS

Otwórz panel symulatora obok czatu. Jeśli Xcode nie jest jeszcze zainstalowany, kliknij „Zainstaluj Xcode z App Store”, a następnie uruchom Xcode i dokończ konfigurację. Jeśli wybrano tylko Command Line Tools, wybierz pełną instalację Xcode w Xcode → Settings → Locations. W Codeberth kliknij „Odśwież listę urządzeń”, a następnie „Zainstaluj narzędzia symulatora”. W razie potrzeby pobierz środowisko iOS z panelu i wybierz urządzenie.

[Google AI Ultra · Quota GUI](subscriptions.en.md#providers) · [Subskrypcje i limity](readme/README.pl.md#limits)

## Okno robocze

[Foldery czatów](readme/README.pl.md#folders) · `/btw` — Dodaj pliki, ponów po błędzie sieci lub kontynuuj w osobnym czacie. Szkic zostaje w panelu bocznym.

Wybierz projekt w panelu nawigacji i opisz zadanie. Jeśli pytanie dotyczy jednego fragmentu odpowiedzi, zaznacz go i zadaj pytanie na czacie bocznym. Aby równolegle pracować nad innym zadaniem, wybierz dla jego sesji opcję „Otwórz obok”. To osobna rozmowa, ale oba zadania mogą korzystać z tych samych plików: przed wprowadzeniem zmian sprawdź gałąź i katalog.

Gdy agent skończy, otwórz podsumowanie kontroli i wybierz „Zobacz zmiany”. Lokalny diff dotyczy kopii roboczej, a lista PR-ów opiera się na linkach z wybranej sesji. To różne źródła: obecność PR-a nie oznacza, że wszystkie lokalne zmiany zostały już wysłane do GitHuba.

<a name="import"></a>

## Przenoszenie danych

W kreatorze pierwszego uruchomienia lub po wybraniu polecenia przenoszenia z palety wskaż źródło i projekt docelowy. Historię można importować z Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity oraz z przenośnego formatu JSON. Kreator odczytuje obsługiwane formaty lokalne. Przy ponownym imporcie rozpoznane rozmowy nie są dodawane po raz drugi.

Przenoszenie czatów, notatek pamięci i reguł projektu to osobne operacje. W podglądzie kontekstu zaznacz potrzebne wpisy; notatkę możesz edytować przed zapisaniem. Sam import notatek nie włącza ich przekazywania modelowi.

- **Reguły repozytorium:** „Ustawienia → Projekty → wybrany projekt → Ogólne”. Zmiany są zapisywane w pliku reguł projektu i mogą trafić do Gita.
- **Pamięć osobista i projektowa:** sekcja personalizacji w ustawieniach. Sprawdź zakres wpisu i włącz korzystanie z pamięci tylko dla tych notatek, które chcesz przekazywać modelowi.
- **Wspólna historia OpenCode:** przy połączeniu z tą samą usługą lokalną nie trzeba ręcznie przenosić jej sesji. Historia należy do usługi, natomiast Codeberth ma własny profil interfejsu.

## Aktualizacja aplikacji

W lokalnej implementacji Codeberth sprawdza własne wydania w GitHub Releases przy uruchomieniu, a potem co 10 minut, jeśli włączono automatyczne sprawdzanie. Sprawdzanie ręczne: **Ustawienia → Ogólne → Aktualizacje**.

Jeśli opublikowano nowsze wydanie z odpowiednim obrazem, wybierz **„Pobierz aktualizację”**. Po pobraniu zamknij Codeberth i zastąp aplikację w folderze „Aplikacje”. Pierwsze wydanie nie obejmuje automatycznej instalacji z ponownym uruchomieniem. Aktualizacja oryginalnego OpenCode również nie aktualizuje Codeberth.app: aplikacja wymaga osobnego wydania forka.

[Przejdź do opisu Codeberth](readme/README.pl.md)
