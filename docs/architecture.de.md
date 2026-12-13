# Aufbau von Codeberth

Das App-Fenster und die Ausführung der Aufgaben sind voneinander getrennt. Die Oberfläche zeigt Sitzungen an und sendet Befehle. Der lokale Dienst speichert den Verlauf und ruft Modelle und Werkzeuge auf. Dadurch können zwei geöffnete Panels unabhängige Entwürfe haben und denselben Dienst nutzen.

| Schicht | Zuständigkeit | Pfad im Arbeitsbaum |
|---|---|---|
| Desktop-Shell | Electron-Fenster, Integration mit macOS und Finder, Start des Dienstes und Verbindung zu ihm, Paketierung der App | `packages/desktop` |
| Oberfläche | Projekte, Navigation, Nachrichteneditor, Anordnung mehrerer Sitzungen, Einstellungen und Lokalisierung | `packages/app` |
| Nachrichtenverlauf und Komponenten | Nachrichten, Werkzeugergebnisse, Bedienelemente und Design | `packages/session-ui`, `packages/ui` |
| Fensterwerkzeuge | Seitenchat, Browser, Dateien, Terminal, Git-Review, Kontext, Ziel, Simulator und Updates | `packages/gui-plugins` |
| Client und API | Schemata, Protokoll, HTTP-API, Client-Anfragen und Ereignisse zur Aktualisierung der Oberfläche | `packages/schema`, `packages/protocol`, `packages/server`, `packages/client` |
| Ausführung | Sitzungen, Modelle, Berechtigungen, MCP, Werkzeuge, Nachrichtenwarteschlange und SQLite-Migrationen | `packages/core`, `packages/ai`, `packages/codemode` |
| CLI | Ausführbare Datei, die mit der App ausgeliefert wird und den Start des Dienstes ermöglicht | `packages/cli` |

## Von der Nachricht zum Ergebnis

1. Der Benutzer wählt ein Modell aus und sendet eine Nachricht aus einem bestimmten Panel. Entwürfe in anderen Panels bleiben unverändert.
2. Der Client übermittelt die Anfrage zusammen mit der Sitzungs-ID an den Dienst. Der Dienst stellt sie in die Warteschlange und speichert den Zustand.
3. Der Kern wählt das Modell, die Anweisungen und die für die Aufgabe zugelassenen Werkzeuge aus. Manuell hinterlegte Erinnerungen werden entsprechend den Einstellungen berücksichtigt.
4. Ereignisse des Dienstes aktualisieren den Nachrichtenverlauf. Vom Ergebnis aus gelangen Sie zur Datei, zu den Prüfungen oder zur Übersicht der Arbeitskopie. Fragen zu einer zitierten Passage können Sie separat im Seitenchat stellen.

## Wo die Daten gespeichert bleiben

Sitzungen und der verwaltete Erinnerungsspeicher gehören zum Dienst. Anhänge sind mit Datenbankeinträgen und dem Dateispeicher verknüpft. Projektregeln liegen im Repository selbst. Die Codeberth-Shell hat ein eigenes Oberflächenprofil. Bei einer Verbindung mit einem kompatiblen, gemeinsam genutzten OpenCode-Dienst ist dessen Verlauf sichtbar. Ein lokal gespeicherter Verlauf bedeutet nicht, dass Antworten offline generiert werden können: Die Verarbeitung der Anfragen hängt vom gewählten Modellanbieter ab.

## Build und Prüfungen

[Build, test and contribute (EN)](build.md#english) · [Русский](build.md)

Der Arbeitsbaum ist ein TypeScript-Monorepository mit Bun-Workspaces. Die Basisversion von Bun ist 1.4.4. Vite baut die SolidJS-Oberfläche, electron-vite die Bestandteile der Desktop-App und electron-builder das macOS-Paket und das DMG-Abbild. Die CLI ist in der Desktop-Auslieferung enthalten und muss nicht separat gebaut werden.

<a name="compare-with-opencode"></a>

## Unterschiede zu OpenCode prüfen

Die Basis ist OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), der Stand des Forks ist `3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e`. Die öffentliche Git-Historie von Codeberth beginnt mit einem eigenen Commit. Deshalb werden zwei Bäume verglichen:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=3683d553b8c7b7bc4db2b8238abfe1c35f9e3c9e
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

[CLI](../packages/cli/script/build.ts) · [Desktop](../packages/desktop/electron-builder.config.ts) · [Quota GUI](../script/quota-gui-staging/README.md) · [Tests](build.md#tests)

[Zur Codeberth-Übersicht](readme/README.de.md)
