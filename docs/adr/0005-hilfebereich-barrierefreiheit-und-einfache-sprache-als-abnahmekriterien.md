# ADR 0005: Barrierefreiheit und Einfache Sprache als Abnahmekriterien des Hilfebereichs

- **Status:** vorgeschlagen
- **Datum:** 2026-12-10
- **Bezug:** [ADR 0004](0004-hilfebereich-aus-prototyp-kleine-einheiten.md), Ticket SVSDEV-676 (Akzeptanzkriterium „Barrierefreiheit“, bisher offen)

## Kontext

Rückmeldungen der Länder (Dezember 2026) verlangen, dass Barrierefreiheit ein festes Abnahmekriterium ist und genau dokumentiert wird, und fragen, ob die Hilfeartikel „einfache Sprache“ erfüllen. Bisher ist Barrierefreiheit im Hilfebereich nur im Code berücksichtigt (Überschriftenstruktur, Landmarken, Sprachattribute, Alt-Texte, Tastaturbedienung), aber nicht gemessen oder getestet. Die Inhalte wurden nicht nach einem Standard für Einfache Sprache geschrieben.

## Entscheidung

1. Der Hilfebereich gilt erst als abgenommen, wenn die Checkliste in [docs/help/BARRIEREFREIHEIT.md](../help/BARRIEREFREIHEIT.md) abgearbeitet und das Prüfprotokoll dort ausgefüllt ist. Maßstab ist WCAG 2.1 Stufe AA.
2. Dieselbe Datei beschreibt, was geprüft wird, warum und wie, und welche Lücken bekannt sind. Sie wird mit jeder Änderung an der Hilfe-Oberfläche fortgeschrieben.
3. Einfache Sprache wird als Redaktionsregel geführt ([Redaktionsleitfaden](../../content/help/README.md), Abschnitt Sprache), nicht als Prüfsiegel. Ein automatischer Hinweis (Satzlänge, LIX) im Validator ist als Folgearbeit vorgesehen, ein Grenzwert ist noch nicht festgelegt.

## Betrachtete Alternativen

- **Nur Konzept ohne Abnahmekriterium:** verworfen, weil dann nichts verbindlich geprüft wird.
- **Leichte Sprache für alle Einheiten:** verworfen für den ersten Schritt, weil Leichte Sprache ein eigener, strengerer Standard ist und die Zielgruppe prüfen müsste.

## Konsequenzen

- Vor dem Livegang sind Tests nötig, die in diesem Repo noch nicht existieren (axe in der CI, manuelle Tastatur- und Screenreader-Tests).
- Die rechtliche Einordnung (BITV 2.0, EN 301 549) ist noch zu klären.
- Offene Punkte stehen in [OPEN_QUESTIONS.md](../help/OPEN_QUESTIONS.md).
