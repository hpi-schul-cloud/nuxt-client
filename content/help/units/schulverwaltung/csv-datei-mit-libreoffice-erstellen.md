---
id: csv-datei-mit-libreoffice-erstellen
title: "CSV-Datei für den Import mit LibreOffice erstellen"
type: anleitung
topic: schulverwaltung
audience: [admins]
tenants: [all]
summary: "Speichern Sie Ihre Nutzendenliste als UTF-8-kodierte CSV-Datei, damit der Import Umlaute korrekt liest."
keywords: ["CSV erstellen", "csv speichern", "LibreOffice", "Excel", "UTF-8", "Importdatei", "Tabelle exportieren"]
ui_contexts: [administration-students-new, administration-teachers-new]
related: [csv-datei-spalten-und-regeln, nutzende-csv-importieren]
order: 120
status: entwurf
updated: 2026-12-05
steps_time: 5 Min.
---

1. Öffnen Sie Ihre Nutzendenliste (z. B. eine XLS-Datei) in LibreOffice.
2. Prüfen Sie die Kopfzeile: `firstName`, `lastName`, `email` (optional `class`, `birthday`).

![Tabelle in LibreOffice mit Kopfzeile firstName, lastName, email](../../assets/img/b929666698_csv_erstellen_1.webp)

3. Klicken Sie auf **Datei > Speichern unter**.
4. Wählen Sie den Dateityp **CSV** und setzen Sie ein Häkchen bei **Filtereinstellungen einblenden**.
5. Wählen Sie bei **Zeichensatz** die Kodierung **UTF-8**, damit Umlaute stimmen.
6. Wählen Sie als **Feldtrenner** ein Komma (alternativ Semikolon).

![Dialog mit Feldoptionen für Zeichensatz und Feldtrenner](../../assets/img/68dea84dd1_csv_erstellen_4.webp)

7. Klicken Sie auf **OK**.

Vorlagen zum Herunterladen: [Importtabelle (CSV)](../../assets/docs/b13211f8e6_sus_importtabelle.csv), [Importdatei (CSV)](../../assets/docs/028e38f186_sus_importdatei.csv), [Beispiel (CSV)](../../assets/docs/d2743811c8_beispiel.csv).
