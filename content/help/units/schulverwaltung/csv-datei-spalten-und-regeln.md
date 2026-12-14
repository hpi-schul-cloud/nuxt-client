---
id: csv-datei-spalten-und-regeln
title: "CSV-Datei: Spalten und Regeln für den Import"
type: referenz
topic: schulverwaltung
audience: [admins]
tenants: [all]
summary: "Pflichtspalten, optionale Spalten und Besonderheiten bei Klassen und E-Mail-Adressen im CSV-Import."
keywords: ["CSV Spalten", "firstName", "lastName", "email", "class", "birthday", "Geburtsdatum", "Klassen Trennzeichen", "Plus"]
ui_contexts: [administration-students-new, administration-teachers-new]
related: [csv-datei-mit-libreoffice-erstellen, nutzende-csv-importieren]
order: 130
status: entwurf
updated: 2026-12-05
---

| Spalte | Pflicht | Inhalt |
|---|---|---|
| `firstName` | ja | Vorname |
| `lastName` | ja | Nachname |
| `email` | ja | E-Mail-Adresse (nur einmal in der Cloud) |
| `class` | nein | Klasse(n) |
| `birthday` | nein | Geburtsdatum |

**Klassen:** Existiert eine Klasse noch nicht, wird sie beim Import angelegt. Mehrere Klassen trennen Sie mit **+**, z. B. `12/2+12/3`.

**Geburtsdatum:** Ist es hinterlegt, müssen die Personen es bei der Registrierung nicht selbst angeben.

**Doppelte E-Mail-Adressen:** Die zweite Zeile wird nicht importiert.

Beispiel: Max Mustermann wird angelegt, Fritz Schmidt landet in der neuen Klasse 1a, Paula Meyer in den Klassen 12/2 und 12/3.

[Beispieltabelle (CSV)](../../assets/docs/b13211f8e6_sus_importtabelle.csv)
