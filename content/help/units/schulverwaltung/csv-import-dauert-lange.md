---
id: csv-import-dauert-lange
title: "Der CSV-Import zeigt eine Fehlermeldung oder dauert lange"
type: problemloesung
topic: schulverwaltung
audience: [admins]
tenants: [all]
summary: "Bei großen Dateien erscheint kurz nach dem Start eine Fehlermeldung, der Import läuft aber weiter."
keywords: ["Import Fehlermeldung", "Import hängt", "csv Fehler", "Import dauert", "große Datei"]
ui_contexts: [administration-students-new, administration-teachers-new]
related: [nutzende-csv-importieren, csv-datei-spalten-und-regeln]
order: 150
status: entwurf
updated: 2026-12-05
---

### Fehlermeldung kurz nach dem Start bei großer Datei

**Ursache:** Bei vielen Datensätzen erscheint eine Fehlermeldung, obwohl der Import im Hintergrund weiterläuft.

**Lösung:** Warten Sie etwa 4 Minuten pro 1000 Nutzende. Aktualisieren Sie danach das Browserfenster und prüfen Sie die Übersicht.

### Einzelne Personen fehlen

**Ursache:** Die E-Mail-Adresse kommt in der Datei mehrfach vor oder existiert schon in der Cloud. Solche Zeilen werden nicht importiert.

**Lösung:** Machen Sie die Adressen eindeutig und importieren Sie die fehlenden Personen erneut.
