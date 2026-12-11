<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="docs/images/codeberth-wordmark.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/codeberth-wordmark-dark.gif">
    <img src="docs/images/codeberth-wordmark-light.gif" width="254" alt="Codeberth">
  </picture>
</p>

<p align="center">Codeberth ist ein Fork von <a href="https://github.com/anomalyco/opencode">OpenCode Desktop</a> für mehrere Aufgaben im selben Projekt.</p>

<p align="center">
  <a href="https://github.com/therealacaii/codeberth/releases/download/2.5.0-codeberth.19/Codeberth-2.5.0-19-arm64.dmg">Codeberth 2.5.0 (19) · DMG · Apple Silicon</a> ·
  <a href="https://github.com/therealacaii/codeberth/releases/tag/2.5.0-codeberth.19">Release und SHA-256</a>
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

![Zwei unabhängige Codeberth-Sitzungen mit unterschiedlichen Empfängern und Entwürfen in einem Fenster](docs/images/split.png)

In einer Sitzung wird die Suche geändert, in der anderen werden die Routen geprüft. Öffne beide nebeneinander, behalte für jede einen eigenen Entwurf und sieh dir den PR der anderen Aufgabe an, ohne die aktuelle Sitzung zu verlassen.

## Was sich gegenüber OpenCode v2.5.0 geändert hat

| Wann du das brauchst | Was Codeberth ergänzt |
|---|---|
| Zwei Aufgaben laufen parallel | Vollständige Sitzungen nebeneinander. Jede hat einen eigenen Editor, einen eigenen Empfänger und eigene seitliche Tabs. Panelbreiten und Entwürfe bleiben erhalten. |
| Du brauchst ein Detail aus einer Antwort, hast die Hauptfrage aber schon getippt | Ein Seitenchat zu einem markierten Zitat. Daraus kannst du genau einen Ausschnitt in den Hauptentwurf übernehmen, ohne den gesamten Chatverlauf zu übertragen. |
| Für die andere Aufgabe ist ein Pull Request fertig | Eine PR-Karte direkt am Sitzungseintrag: Status und Link, ohne den aktiven Chat zu wechseln. |
| Du wechselst von einem anderen Tool | Ein Assistent führt ausgewählte Chats aus mehreren Quellen in einem Projekt zusammen. Regeln und Notizen werden separat und mit Vorschau übertragen. |
| Mehrere Modelle sollen die Projektregeln kennen | Ein Editor für die Anweisungsdatei und ein verwaltbarer Speicher mit persönlichem und projektbezogenem Bereich. Du entscheidest, was gespeichert und an die Modelle weitergegeben wird. |
| Du testest eine iOS-App zusammen mit einem Agenten | Ein experimentelles Simulator-Panel zeigt den Live-Bildschirm neben dem Chat. Die Steuerung übergibst du dem Agenten in einem eigenen Schritt. |

Die Modellauswahl, die Ausführung von Tools, Berechtigungen und MCP stellt OpenCode bereit. Der Fork bleibt mit dem gemeinsamen lokalen Verlauf kompatibel. Seine wichtigsten Änderungen betreffen das Arbeitsfenster, die Datenübernahme und die Kontextverwaltung.

![Seitliche Rückfrage zu einer leeren Suchanfrage neben der Hauptaufgabe im Projekt „Atlas“](docs/images/side-chat.png)

## Dokumentation

| Was du tun möchtest | Wo du nachlesen kannst |
|---|---|
| Loslegen, die App installieren oder aktualisieren | [Installation und erster Start](docs/guide.de.md) |
| Die Werkzeuge im Arbeitsfenster kennenlernen | [Funktionen](#features) · [Galerie](#gallery) |
| Chatverläufe, Regeln und Notizen übernehmen | [Import und Speicher](docs/guide.de.md#import) |
| Nachvollziehen, wo Verlauf, Einstellungen und Tools liegen | [Architektur, Technologie-Stack und Projektstruktur](docs/architecture.de.md) |

## Für das Code-Review

Der Fork basiert auf [OpenCode v2.5.0](https://github.com/anomalyco/opencode/tree/v2.5.0). Beim [geprüften Stand von `main`](https://github.com/therealacaii/codeberth/tree/1d3c5c7a5883dcb66238f23be636a6bc8253f95a) beträgt der Unterschied **408 Dateien, +15 235 / −10 693 Zeilen**. Mitgezählt sind die Dokumentation, die Tests, der generierte Client und die entfernten Upstream-Workflows.

Die CLI wird aus dem Quellcode desselben Forks gebaut und mit der App ausgeliefert. Im öffentlichen Repository gibt es keine GitHub Actions für Codeberth. Linter, Typprüfungen und ausgewählte Tests werden lokal ausgeführt. Eine Prozentangabe zur Testabdeckung ist nicht veröffentlicht.

[Übersicht der Änderungen, Vergleichsbefehle und Links zu den Tests](docs/architecture.de.md#compare-with-opencode)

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
- Der Importassistent übernimmt Verläufe aus Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor und Antigravity sowie aus unterstütztem portablem JSON. Speichereinträge und Anweisungen wählst du in der Vorschau separat aus. [So funktioniert die Datenübernahme →](docs/guide.de.md#import)

**Assistent für den Chatimport.** Für das Projekt „Atlas“ sind zwei Chats ausgewählt: einer aus Claude Code und einer aus Codex. Der Chat aus Cursor wird nicht importiert.

![Assistent für den Chatimport: Zielordner, drei Quellen und zwei ausgewählte Chatverläufe](docs/images/chat-import.png)

**Projektspeicher.** Die Vorschau für „Atlas“ zeigt eine allgemeine und zwei projektbezogene Notizen. Die Markierung „Wird in die Anfrage aufgenommen“ zeigt, welche Einträge das Modell erhält.

![Speichereinstellungen mit ausgewähltem Projekt „Atlas“ und den Geltungsbereichen der Notizen](docs/images/project-memory.png)

### Entwicklerwerkzeuge und iOS-Simulator

- Der Client nutzt die Funktionen von OpenCode: Modellanbieter, Agenten, Tools, Berechtigungen, Plugins und MCP-Server. Ob eine bestimmte Integration verfügbar ist, hängt von den Diensteinstellungen ab.
- Das experimentelle Panel für den iOS Simulator zeigt das Gerät neben dem Chat. Du kannst Gerät und iOS-Version auswählen, den Bildschirm live sehen, tippen und wischen. Voraussetzung sind macOS, Xcode und eine Simulator-Laufzeitumgebung. Die Steuerung durch den Agenten wird für das ausgewählte Gerät separat aktiviert und setzt eine eingerichtete Integration voraus.
- Für die Funktionen von Codeberth gibt es eine russische und eine englische Oberfläche, Tastaturbedienung und Layouts für schmale Fenster.

**Simulator neben dem Chat.** Links geht es um das Testen von Gesten im Projekt „Atlas“, rechts läuft die Test-App auf einem simulierten iPhone 17. Über dem Gerätebildschirm ist die Schaltfläche „Steuerung an den Agenten übergeben“ zu sehen.

![Codeberth im Design „Altrosa“: Chat zum Testen von Berührungen und daneben der Simulator eines iPhone 17 mit iOS 27.2](docs/images/ios-simulator.png)

<a name="gallery"></a>

## Galerie

Die Screenshots zeigen das fiktive Projekt „Atlas“ im Standarddesign „Altrosa“ von Codeberth. In der Hauptsitzung geht es um die Katalogsuche, in der Sitzung daneben um die Routen. Das erste Bild in der README zeigt beide Editoren; weiter oben ist eine seitliche Rückfrage mit eigenem Eingabefeld zu sehen.

**PR der anderen Aufgabe.** Die PR-Karte der Sitzung „Katalogrouten“ ist geöffnet, während der Entwurf der Frage zur Suche in der aktuellen Sitzung bleibt.

![Pull Request eines anderen Chats aus der Sitzungsliste ansehen](docs/images/pull-requests.png)

**Hauptsitzung.** Die Antwort des Agenten, das Arbeitsergebnis und die nächste Frage als Entwurf.

![Chat „Katalogsuche“ mit einem Plan für die Änderungen und einer noch nicht gesendeten Nachricht](docs/images/session.png)

**Review der Arbeitskopie.** Links bleibt die Antwort sichtbar, rechts stehen der Branch, die Vergleichsbasis und die geänderte Datei.

![Panel mit den Git-Änderungen an src/catalog/search.ts neben dem Chat zur Aufgabe](docs/images/review.png)

## Technologien

| Bereich | Umsetzung |
|---|---|
| Desktop-App | Electron, electron-vite, electron-builder |
| Benutzeroberfläche | TypeScript, SolidJS, Vite, gemeinsame Komponenten von OpenCode |
| Dienst und Tools | Bun, Effect, OpenCode-CLI mit Änderungen von Codeberth |
| Lokale Daten | SQLite, Drizzle ORM; Oberflächeneinstellungen im App-Profil |
| Prüfungen | Bun Test, Playwright, isolierte Testszenarien in Chromium und Electron |
| Vertrieb | DMG-Image für Apple Silicon; Codeberth veröffentlicht neue Versionen über GitHub Releases |

[Mehr über die Anwendungsschichten und Prüfungen →](docs/architecture.de.md)

## Herkunft und Lizenz

Autor des Forks ist [Maksim Ziryanov (ACAII)](https://github.com/therealacaii). Die Ausgangsbasis ist OpenCode `v2.5.0`; spätere Korrekturen werden separat übernommen. Das Originalprojekt und seine Mitwirkenden: [anomalyco/opencode](https://github.com/anomalyco/opencode). [MIT-Lizenz](LICENSE).
