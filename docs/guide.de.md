# Installation und erster Start

Die erste Version von Codeberth ist für **Macs mit Apple Silicon** ausgelegt. Das Installationsabbild und die Prüfsumme sind unter [Veröffentlichungen](https://github.com/therealacaii/codeberth/releases) verfügbar. Git, Bun oder eine separate OpenCode-CLI müssen nicht installiert werden.

1. Laden Sie aus der gewünschten Veröffentlichung die Datei nach dem Muster `Codeberth-<версия>-arm64.dmg` herunter. Die *Source code*-Archive sind keine Installationsabbilder.
2. Öffnen Sie das Abbild und ziehen Sie Codeberth in den Ordner „Programme“. Werfen Sie das Abbild aus und starten Sie die App aus dem Ordner „Programme“.
3. Für die erste Version ist keine Notarisierung durch Apple vorgesehen. Wenn macOS den ersten Start blockiert, überprüfen Sie die Downloadquelle. Die Freigabe für die einzelne App finden Sie unter „Systemeinstellungen → Datenschutz & Sicherheit“.
4. Öffnen Sie den Projektordner und wählen Sie einen verfügbaren Anbieter und ein Modell aus. Sie können mit einem leeren Chat beginnen oder bestehende Unterhaltungen übernehmen.

## iOS-Simulator einrichten

Öffnen Sie neben dem Chat das Simulator-Panel. Falls Xcode noch nicht installiert ist, klicken Sie auf „Xcode aus dem App Store installieren“, starten Sie anschließend Xcode und schließen Sie die Einrichtung ab. Falls nur die Command Line Tools ausgewählt sind, wählen Sie unter Xcode → Settings → Locations die vollständige Xcode-Installation aus. Klicken Sie in Codeberth auf „Geräteliste aktualisieren“ und anschließend auf „Simulator-Tools installieren“. Laden Sie bei Bedarf über das Panel die iOS-Laufzeitumgebung herunter und wählen Sie ein Gerät aus.

Verwenden Sie für Gemini einen API-Schlüssel: Die Anmeldung über Google AI Plan ist in dieser Version nicht verfügbar.

## Arbeitsfenster

Wählen Sie in der Navigation ein Projekt aus und formulieren Sie die Aufgabe. Wenn sich eine Frage auf einen bestimmten Ausschnitt einer Antwort bezieht, markieren Sie ihn und stellen Sie eine Nebenfrage. Um parallel an einer anderen Aufgabe zu arbeiten, wählen Sie für deren Sitzung „Daneben öffnen“. Das ist eine separate Unterhaltung, aber beide Aufgaben können auf dieselben Dateien zugreifen: Prüfen Sie vor Änderungen den Branch und das Verzeichnis.

Wenn der Agent fertig ist, öffnen Sie die Zusammenfassung der Prüfungen und „Änderungen anzeigen“. Der lokale Diff bezieht sich auf die Arbeitskopie, die PR-Liste dagegen auf die Links der ausgewählten Sitzung. Das sind unterschiedliche Quellen: Ein vorhandener PR bedeutet nicht, dass bereits alle lokalen Änderungen zu GitHub gepusht wurden.

<a name="import"></a>

## Daten übernehmen

Wählen Sie im Assistenten für den ersten Start oder über den Übernahmebefehl in der Befehlspalette die Quelle und das Zielprojekt aus. Für Chatverläufe werden Claude Code, Codex, Kimi Code CLI, OpenCode, Gemini CLI, Cursor, Antigravity und portables JSON unterstützt. Der Assistent liest die unterstützten lokalen Formate. Bei einem erneuten Import werden bereits erkannte Unterhaltungen nicht noch einmal hinzugefügt.

Chats, Erinnerungsnotizen und Projektregeln werden getrennt übernommen. Markieren Sie in der Kontextvorschau die gewünschten Einträge. Notizen können Sie vor dem Speichern bearbeiten. Durch den Import allein werden die Notizen noch nicht an das Modell übermittelt.

- **Repository-Regeln:** „Einstellungen → Projekte → gewünschtes Projekt → Allgemein“. Änderungen werden in der Datei mit den Projektregeln gespeichert und können in Git übernommen werden.
- **Persönlicher und projektbezogener Speicher:** Bereich „Personalisierung“ in den Einstellungen. Prüfen Sie den Geltungsbereich der Einträge und aktivieren Sie die Speicherfunktion nur für Notizen, die Sie an das Modell übermitteln möchten.
- **Gemeinsamer OpenCode-Verlauf:** Wenn Sie sich mit demselben lokalen Dienst verbinden, müssen Sie dessen Sitzungen nicht manuell übernehmen. Der Verlauf gehört zum Dienst, Codeberth verwendet aber ein eigenes Oberflächenprofil.

## App aktualisieren

In der lokalen Implementierung prüft Codeberth beim Start und danach alle 10 Minuten die eigenen GitHub Releases, sofern die automatische Prüfung aktiviert ist. Manuell geht das unter **Einstellungen → Allgemein → Updates**.

Wenn eine neuere Version mit einem passenden Abbild veröffentlicht wurde, wählen Sie **„Update herunterladen“**. Beenden Sie nach dem Download Codeberth und ersetzen Sie die App im Ordner „Programme“. Die erste Version bietet keine automatische Installation mit Neustart. Auch ein Update des ursprünglichen OpenCode aktualisiert Codeberth.app nicht: Für die App ist eine eigene Veröffentlichung des Forks erforderlich.

[Zur Codeberth-Übersicht](readme/README.de.md)
