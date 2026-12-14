<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="../images/codeberth-wordmark-dark.gif">
    <img src="../images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

Codeberth ist ein unabhängiger Fork von OpenCode Desktop. Arbeite mit KI in zwei Chats mit eigenen Entwürfen und frage nebenbei nach, ohne die Aufgabe zu unterbrechen.

Bei erschöpftem Kontingent kann ein passendes Modell übernehmen. Du bestimmst Wechsel, Wartezeit und die Nutzung gespeicherter Reset-Karten.

**[Herunterladen · macOS · Apple Silicon (arm64) · DMG](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/Codeberth-2.5.0-21-arm64.dmg)** · [Codeberth 2.5.0 (21)](https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.21) · [SHA-256](https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.21/SHA256SUMS) · **[Installation und erster Start](#start)**

[Русский](../../README.md) · [English](README.en.md) · Deutsch · [Alle Sprachen](README.md)

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/split.gif">
  <img src="../images/split.png" alt="Zwei unabhängige Codeberth-Sitzungen mit unterschiedlichen Empfängern und Entwürfen in einem Fenster">
</picture>

[Abos und Limits](#limits) · [Chatordner](#folders) · [Funktionen](#features) · [Installation und erster Start](#start) · [Dokumentation](#docs)

In einer Sitzung wird die Suche geändert, in der anderen werden die Routen geprüft. Öffne beide nebeneinander, behalte für jede einen eigenen Entwurf und sieh dir den PR der anderen Aufgabe an, ohne die aktuelle Sitzung zu verlassen.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/side-chat.gif">
  <img src="../images/side-chat.png" alt="Seitliche Rückfrage zu einer leeren Suchanfrage neben der Hauptaufgabe im Projekt „Atlas“">
</picture>

`/btw` · `+` / `⌘U` · 20 MB — Dateien anhängen, nach einem Netzfehler erneut versuchen oder in einem eigenen Chat fortfahren. Der Entwurf bleibt im Seitenchat.

<a name="limits"></a>

## Abos und Limits

Nur bei bestätigtem Quotenfehler vor Antwortbeginn. Warten setzt eine bekannte Frist voraus (Standard: höchstens 15 Minuten). Karten nur für Codex und GLM, höchstens eine pro Konto in 24 Stunden. Einlösungen wurden nur simuliert.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/subscription-strategies.gif">
  <img width="545" src="../images/subscription-strategies.png" alt="Ausgewogene Strategie für alle Projekte, Zurücksetzen deaktiviert. Nicht verfügbare oder nicht erlaubte Aktionen werden übersprungen.">
</picture>

- **Sparsam**: Gratis-Modell → Abo → Warten → Reset
- **Ausgewogen**: Abo → Gratis-Modell → Reset → Warten
- **Kontinuierlich**: Reset → Abo → Gratis-Modell → Warten
- **Manuell**: Gratis-Modell / Abo / Warten / Reset
- **Benutzerdefiniert**: ↕ Warten → Abo → Gratis-Modell → Reset

Standard: Ausgewogen. Karten sind für jedes Profil zunächst gesperrt. Du kannst selbst wählen oder abbrechen. Die automatische Nutzung lässt eine Karte übrig. Ein Wechsel überträgt Kontext und kann kostenpflichtig sein. API-Schätzungen sind keine Rechnung.

Die Strategie gilt für die App, das Projekt, den Ordner oder den Chat. Ein Ordner erlaubt keine automatischen Resets. Nach dem Wechsel startet die nächste Anfrage wieder mit dem Hauptmodell.

[Quota GUI · English](../subscriptions.en.md#providers) · [Русский](../subscriptions.md#providers)

<a name="quota"></a>

### Kontingente und Verbrauch am Beispiel

Codex hat noch 0 % des Fünf-Stunden-Kontingents und 58 % des Wochenkontingents.

<img width="455" src="../images/quota-limits.png" alt="Codex hat noch 0 % des Fünf-Stunden-Kontingents und 58 % des Wochenkontingents.">

Täglicher Tokenverbrauch über sieben Tage. Die gelbe Linie zeigt die Cache-Trefferquote.

![Täglicher Tokenverbrauch über sieben Tage. Die gelbe Linie zeigt die Cache-Trefferquote.](../images/quota-usage.png)

<details>
<summary>Verbleibende Kontingente bei OpenAI und Anthropic.</summary>

![Verbleibende Kontingente bei OpenAI und Anthropic.](../images/quota-overview.png)

Verbrauch je Anbieter und geschätzte Kosten nach API-Tarifen in Gelb.

![Verbrauch je Anbieter und geschätzte Kosten nach API-Tarifen in Gelb.](../images/quota-models.png)

</details>

Atlas kann das Kontingent zweimal zurücksetzen. Schließe das Fenster ohne Bestätigung, um beide Möglichkeiten zu behalten.

<img width="510" src="../images/quota-reset.png" alt="Atlas kann das Kontingent zweimal zurücksetzen. Schließe das Fenster ohne Bestätigung, um beide Möglichkeiten zu behalten.">

<a name="folders"></a>

## Chatordner

Gruppiere Chats im Projekt, ohne Dateien zu verschieben oder Verläufe zusammenzuführen. Teile bei Bedarf Regeln, Ziel, Notizen und Verweise. Modell und Agent gelten für neue Chats, die Strategie lässt sich im Chat ändern.

<picture>
  <source media="(prefers-reduced-motion: no-preference)" srcset="../images/chat-folders.gif" width="760">
  <img width="295" src="../images/chat-folders.png" alt="Den Ordner Dokumentation anlegen, den Chat zur Suchhilfe aus Oberfläche verschieben und die sparsame Strategie für den neuen Ordner wählen.">
</picture>

[English](../guide.en.md#folders) · [Русский](../guide.md#folders)

## Codeberth 2.5.0 (21)

Je nach Anbieter sehen Sie Nutzungslimits und den Zeitpunkt der Rücksetzung. Jeder Chat hat einen eigenen Browser. Screenshots lassen sich im Chat vergrößern. Die Oberfläche unterstützt 14 Sprachen.

`/btw` · Chatordner · Abos und Limits · Quota GUI

Wiederherstellung des Fensters und überarbeitete Texte auf Russisch und Englisch. [Versionen](https://github.com/therealacaii/codeberth/releases)

<a name="start"></a>

## Installation und erster Start

Ohne Apple Developer ID und Beglaubigung. Für Cloud-Modelle können Konto, Schlüssel und Gebühren nötig sein. GitHub ist optional. Die Historie liegt lokal. Der Cloud-Dienst erhält Anfrage und Kontext. Zugriffsregeln können eine Bestätigung verlangen.

Öffnen Sie das Abbild und ziehen Sie Codeberth in den Ordner „Programme“. Werfen Sie das Abbild aus und starten Sie die App aus dem Ordner „Programme“. Öffnen Sie den Projektordner und wählen Sie einen verfügbaren Anbieter und ein Modell aus. Sie können mit einem leeren Chat beginnen oder bestehende Unterhaltungen übernehmen.

> Erkläre den Inhalt dieses Ordners und wo ich anfangen soll. Ändere nichts.

[Installation und erster Start](../guide.de.md)

## Was sich gegenüber OpenCode geändert hat [v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0)

| Wann du das brauchst | Was Codeberth ergänzt |
|---|---|
| Zwei Aufgaben laufen parallel | Vollständige Sitzungen nebeneinander. Jede hat einen eigenen Editor, einen eigenen Empfänger und eigene seitliche Tabs. Panelbreiten und Entwürfe bleiben erhalten. |
| Du brauchst ein Detail aus einer Antwort, hast die Hauptfrage aber schon getippt | Ein Seitenchat zu einem markierten Zitat. Daraus kannst du genau einen Ausschnitt in den Hauptentwurf übernehmen, ohne den gesamten Chatverlauf zu übertragen. |
| Für die andere Aufgabe ist ein Pull Request fertig | Die PR-Karte am Chat zeigt Status und Link, ohne dass du den aktiven Chat wechseln musst. |
| Du wechselst von einem anderen Tool | Ein Assistent führt ausgewählte Chats aus mehreren Quellen in einem Projekt zusammen. Regeln und Notizen werden separat und mit Vorschau übertragen. |
| Mehrere Modelle sollen die Projektregeln kennen | Bearbeite die Regeln im Projekt und verwalte persönliche Notizen und Notizen zum Projekt getrennt. Du entscheidest, was die Modelle erhalten. |
| Du testest eine iOS-App zusammen mit einem Agenten | Ein experimentelles Simulator-Panel zeigt den Live-Bildschirm neben dem Chat. Die Steuerung übergibst du dem Agenten in einem eigenen Schritt. |

Die Modellauswahl, die Ausführung von Tools, Berechtigungen und MCP stellt OpenCode bereit. Der Fork bleibt mit dem gemeinsamen lokalen Verlauf kompatibel. Seine wichtigsten Änderungen betreffen das Arbeitsfenster, die Datenübernahme und die Kontextverwaltung.

Der PR-Status sagt nicht aus, ob die automatischen Prüfungen auf GitHub erfolgreich waren.

Der Dienst benötigt für persönliche und projektbezogene Notizen die experimentelle Option `personal_memory` ([English](../guide.en.md#import) · [Русский](../guide.md#перенос-данных))

<a name="docs"></a>

## Dokumentation

| Was du tun möchtest | Wo du nachlesen kannst |
|---|---|
| Loslegen, die App installieren oder aktualisieren | [Installation und erster Start](../guide.de.md) |
| Werkzeuge im Fenster erkunden | [Funktionen](#features) · [Galerie](#gallery) |
| Chatverläufe, Regeln und Notizen übernehmen | [Import und Speicher](../guide.de.md#import) |
| Verlauf, Optionen und Tools finden | [Aufbau und Technik](../architecture.de.md) |

[GitHub Issues · Codeberth](https://github.com/therealacaii/codeberth/issues/new/choose) · [Build (EN)](../build.md#english) · [Сборка (RU)](../build.md)

## Für das Code-Review

Die CLI wird aus dem Quellcode desselben Forks gebaut und mit der App ausgeliefert. Im öffentlichen Repository gibt es keine GitHub Actions für Codeberth. Linter, Typprüfungen und ausgewählte Tests werden lokal ausgeführt. Eine Prozentangabe zur Testabdeckung ist nicht veröffentlicht.

[Übersicht der Änderungen, Vergleichsbefehle und Links zu den Tests](../architecture.de.md#compare-with-opencode)

<a name="features"></a>

## Funktionen

### Projekte und parallele Aufgaben

- Finde eine Sitzung über die Suche, öffne eine der letzten Sitzungen oder hefte ein Projekt an. Unter „In Arbeit“ findest du aktive Aufgaben und noch nicht angesehene Ergebnisse. Mit dem Filter „Antwort erforderlich“ findest du Anfragen, bei denen noch eine Entscheidung aussteht.
- Öffne eine Sitzung neben der aktuellen. Jedes Panel hat einen eigenen Chat, ein eigenes Eingabefeld, einen eigenen Entwurf und eigene seitliche Tabs. Die Breite lässt sich über den Trenner einstellen. In einem schmalen Fenster kannst du zwischen den geöffneten Panels wechseln. Sobald das Fenster wieder breiter ist, wird das Layout wiederhergestellt.
- Prüfe neben dem Editor, an wen die Nachricht geht. Branch und Arbeitskopie helfen dir, zwei Aufgaben im selben Repository auseinanderzuhalten. Wenn du einen Chat daneben öffnest, wird dadurch allein keine neue Git-Arbeitskopie angelegt.

### Chats, Ziele und Rückfragen

- Führe das Hauptgespräch mit dem Agenten, wähle ein Modell und füge Kontext hinzu. Um eine Aufgabe als Ziel festzulegen, aktiviere vor dem Senden den Schalter. Du kannst das Ziel pausieren, fortsetzen oder löschen.
- Markiere Text in einer Antwort und stelle eine Frage zum Zitat oder öffne mit `/btw` einen Seitenchat. Rückfragen haben einen eigenen Verlauf und eigene Entwürfe. Du kannst den gewünschten Ausschnitt aus der Antwort in den Hauptentwurf übernehmen: Was du bereits getippt hast, bleibt erhalten, und du entscheidest, wann du die Nachricht sendest.
- Nach einer Antwort kannst du einen Vorschlag für die nächste Nachricht übernehmen. Nach einem Netzwerkfehler kehrst du mit „Fortsetzen“ zur Anfrage zurück, ohne denselben Text erneut zu senden.
- Verfolge den Fortschritt im Chatverlauf, einschließlich der Zwischenkommentare. Plan, Aufgaben, Kontext und Artefakte lassen sich bei Bedarf öffnen und belegen nicht ständig Platz neben dem Editor.

### Dateien, Prüfungen und GitHub

- Wechsle von der Ergebnisübersicht zu den Änderungen in der Arbeitskopie. Die Übersicht zeigt den Branch, die Vergleichsbasis, die Dateiliste sowie hinzugefügte und entfernte Zeilen. Ein Zeilenkommentar bleibt mit der Quelldatei und dem Diff verknüpft.
- Die Prüfübersicht neben der Antwort zeigt die Befehle und ihre Ergebnisse. So erkennst du, welche Prüfung tatsächlich gelaufen ist und welche der Agent nur vorgeschlagen hat.
- Links zu Pull Requests sind **nach Sitzungen** gruppiert. Den PR einer anderen Aufgabe kannst du direkt aus der Navigation ansehen. Mehrfach vorkommende Links werden nur einmal angezeigt. Sind Metadaten verfügbar, siehst du, ob der PR offen, geschlossen oder bereits gemergt ist.
- Bei lokalen Dateien kannst du zur Quelle springen oder Finder-Aktionen nutzen. Im Seitenbereich lassen sich eine Datei, ein Terminal oder ein Browser öffnen. Dateien aus GitHub Releases kannst du über ihre Links herunterladen.

### Anweisungen, Speicher und Wechsel von anderen Tools

- Im Projekteditor kannst du eine vorhandene `AGENTS.md` öffnen, die unterstützte Alternative `CLAUDE.md` verwenden oder neue Regeln anlegen. Wird die Datei außerhalb des Editors geändert, meldet der Editor einen Konflikt.
- Notizen im Speicher können persönlich oder projektbezogen sein. Du kannst die Weitergabe der Einträge an das Modell deaktivieren. Einen Vorschlag aus einem Chat kannst du bearbeiten, annehmen oder ablehnen. Der Vorschlag allein speichert noch nichts.
- Der Importassistent übernimmt Verläufe aus Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor und Antigravity sowie aus unterstütztem portablem JSON. Speichereinträge und Anweisungen wählst du in der Vorschau separat aus. [So funktioniert die Datenübernahme →](../guide.de.md#import)

**Assistent für den Chatimport.** Für das Projekt „Atlas“ sind zwei Chats ausgewählt: einer aus Claude Code und einer aus Codex. Der Chat aus Cursor wird nicht importiert.

![Assistent für den Chatimport: Zielordner, drei Quellen und zwei ausgewählte Chatverläufe](../images/chat-import.png)

**Projektspeicher.** Die Vorschau für „Atlas“ zeigt eine allgemeine und zwei projektbezogene Notizen. Die Markierung „Wird in die Anfrage aufgenommen“ zeigt, welche Einträge das Modell erhält.

![Speichereinstellungen mit ausgewähltem Projekt „Atlas“ und den Geltungsbereichen der Notizen](../images/project-memory.png)

### Entwicklerwerkzeuge und iOS-Simulator

- Der Client nutzt die Funktionen von OpenCode: Modellanbieter, Agenten, Tools, Berechtigungen, Plugins und MCP-Server. Ob eine bestimmte Integration verfügbar ist, hängt von den Diensteinstellungen ab.
- Das experimentelle Panel für den iOS Simulator zeigt das Gerät neben dem Chat. Du kannst Gerät und iOS-Version auswählen, den Bildschirm live sehen, tippen und wischen. Voraussetzung sind macOS, Xcode und eine Simulator-Laufzeitumgebung. Die Steuerung durch den Agenten wird für das ausgewählte Gerät separat aktiviert und setzt eine eingerichtete Integration voraus.

**Simulator neben dem Chat.** Links geht es um das Testen von Gesten im Projekt „Atlas“, rechts läuft die Test-App auf einem simulierten iPhone 17. Über dem Gerätebildschirm ist die Schaltfläche „Steuerung an den Agenten übergeben“ zu sehen.

![Codeberth im Design „Altrosa“: Chat zum Testen von Berührungen und daneben der Simulator eines iPhone 17 mit iOS 27.2](../images/ios-simulator.png)

<a name="gallery"></a>

## Galerie

Die Screenshots zeigen das fiktive Projekt „Atlas“ im Standarddesign „Altrosa“ von Codeberth. In der Hauptsitzung geht es um die Katalogsuche, in der Sitzung daneben um die Routen. Das erste Bild in der README zeigt beide Editoren; weiter oben ist eine seitliche Rückfrage mit eigenem Eingabefeld zu sehen.

**PR der anderen Aufgabe.** Die PR-Karte der Sitzung „Katalogrouten“ ist geöffnet, während der Entwurf der Frage zur Suche in der aktuellen Sitzung bleibt.

![Pull Request eines anderen Chats aus der Sitzungsliste ansehen](../images/pull-requests.png)

**Hauptsitzung.** Die Antwort des Agenten, das Arbeitsergebnis und die nächste Frage als Entwurf.

![Chat „Katalogsuche“ mit einem Plan für die Änderungen und einer noch nicht gesendeten Nachricht](../images/session.png)

**Review der Arbeitskopie.** Links bleibt die Antwort sichtbar, rechts stehen der Branch, die Vergleichsbasis und die geänderte Datei.

![Panel mit den Git-Änderungen an src/catalog/search.ts neben dem Chat zur Aufgabe](../images/review.png)

## Technologien

| Bereich | Umsetzung |
|---|---|
| Desktop-App | Electron, electron-vite, electron-builder |
| Oberfläche | TypeScript, SolidJS, Vite und gemeinsame Komponenten von OpenCode |
| Dienst und Tools | Bun, Effect, OpenCode-CLI mit Änderungen von Codeberth |
| Lokale Daten | SQLite, Drizzle ORM; Einstellungen der Oberfläche im App-Profil |
| Prüfungen | Bun Test, Playwright, isolierte Tests in Chromium und Electron |
| Vertrieb | DMG-Image für Apple Silicon; Codeberth veröffentlicht neue Versionen über GitHub Releases |

[Mehr über die Anwendungsschichten und Prüfungen →](../architecture.de.md)

## Herkunft und Lizenz

Autor des Forks ist [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Die Ausgangsbasis ist OpenCode; spätere Korrekturen werden separat übernommen. Das Originalprojekt und seine Mitwirkenden: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT-Lizenz](../../LICENSE).
