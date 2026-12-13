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

Der Arbeitsbaum ist ein TypeScript-Monorepository mit Bun-Workspaces. Die Basisversion von Bun ist 1.4.4. Vite baut die SolidJS-Oberfläche, electron-vite die Bestandteile der Desktop-App und electron-builder das macOS-Paket und das DMG-Abbild. Die CLI ist in der Desktop-Auslieferung enthalten und muss nicht separat gebaut werden.

<a name="compare-with-opencode"></a>

## Unterschiede zu OpenCode prüfen

Die Basis ist OpenCode `v2.5.0` (`e6b216fd824d02493c7696e0dd012ddead3e6135`), der Stand des Forks ist `1d3c5c7a5883dcb66238f23be636a6bc8253f95a`. Die öffentliche Git-Historie von Codeberth beginnt mit einem eigenen Commit. Deshalb werden zwei Bäume verglichen:

```sh
git fetch --no-tags https://github.com/anomalyco/opencode.git refs/tags/v2.5.0
base=$(git rev-parse 'FETCH_HEAD^{commit}')
fork=1d3c5c7a5883dcb66238f23be636a6bc8253f95a # или HEAD для текущего среза
git diff --shortstat "$base" "$fork"
git diff --name-status "$base" "$fork"
git diff "$base" "$fork" -- packages/cli packages/core packages/protocol packages/server
```

| Bereich | Dateien | Einstieg ins Review |
|---|---:|---|
| `packages/app` | 149 | Navigation, Anordnung der Sitzungen, Editor und Einstellungen |
| `packages/gui-plugins` | 60 | Seitenchat, Git-Review, Simulator und Benachrichtigungen |
| `packages/desktop` | 44 | Import, App-Profil, Start des Dienstes und Paketierung |
| `packages/core` | 23 | Erinnerungsspeicher, Anweisungen, Sitzungen und Anbieter |
| `packages/client`, `packages/protocol`, `packages/schema`, `packages/server` | 22 | HTTP-Schnittstellenverträge, Handler, Fehlerschema und generierter Client |
| `packages/session-ui`, `packages/ui` | 20 | Nachrichtenverlauf, Komponenten und Design |
| `packages/cli`, `packages/plugin`, `packages/util` | 3 | Simulator-Hilfsprogramm, Plugin-Schnittstellenvertrag und Versionsformat |
| Außerhalb von `packages/` | 87 | Dokumentation, Bilder, Build-Konfiguration und entfernte Upstream-Workflows |

**CLI.** Codeberth ist ein Fork des OpenCode-Monorepositorys. Das [CLI-Build-Skript](../packages/cli/script/build.ts) erstellt die Binärdatei aus demselben Quellbaum wie die App. Electron nimmt `opencode-cli` und `opencode-cli.version` in die [App-Ressourcen](../packages/desktop/electron-builder.config.ts) auf. In diesem Stand ist `packages/cli/src` mit Upstream identisch. Der einzige Unterschied in `packages/cli` ist das [Hilfs-Plugin für den Simulator](../packages/cli/script/preview-simulator-agent/index.ts). Der gebaute Dienst enthält Änderungen am Kern und am Server. Für die Auslieferung ist weder ein Patch für eine fertige Binärdatei noch ein Wrapper um eine vorhandene OpenCode-Installation erforderlich.

**Tests.** Im Vergleich wurden 10 Dateien nach dem Muster `*.test.*` / `*.spec.*` hinzugefügt, 42 geändert und 1 gelöscht. Das ist eine Dateistatistik. Ein Prozentwert zur Testabdeckung wurde nicht veröffentlicht. Beispiele: [nebeneinander geöffnete Chats und Wiederherstellung von Entwürfen](../packages/app/e2e/regression/new-navigation.spec.ts), [Isolation von Nebenfragen](../packages/app/e2e/regression/btw-sidebar.spec.ts), [Fortsetzen nach einem Anbieterfehler](../packages/app/e2e/regression/timeline-stream.spec.ts), [Komponententest für die Trennleiste](../packages/app/component-tests/resize-handle.spec.ts), [projektbezogener Erinnerungsspeicher](../packages/core/test/personal-memory.test.ts), [Chat-Import](../packages/desktop/src/main/files/chat-import.test.ts) und [Update-Prüfung](../packages/gui-plugins/src/updater/codeberth.test.ts).

**Linter, Typprüfung und CI.** Aus dem Stammverzeichnis: `bun install --frozen-lockfile`, anschließend `bun run check` (umfasst Oxlint, ast-grep und die Typprüfung der Pakete über Turbo) und `bun run lint:changed "$base"` für geänderte TypeScript-Dateien der GUI. Unit-Tests werden aus den Paketverzeichnissen gestartet, zum Beispiel mit `cd packages/core && bun test test/personal-memory.test.ts`. Im öffentlichen Repository sind keine GitHub Actions eingerichtet. Wenn Husky installiert ist, führt der [Pre-Push-Hook](../.husky/pre-push) den Linter für geänderte Dateien und die allgemeine Prüfung aus. Der Release-Build und die Prüfung, ob sich die App aus dem DMG in einem separaten Profil starten lässt, erfolgen lokal. Ein vollständiger Lauf aller Upstream-Tests wurde nicht veröffentlicht.

[Zur Codeberth-Übersicht](readme/README.de.md)
