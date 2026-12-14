# 0003 – Rollen-Startseite und Hilfe nur zu eingeschalteten Funktionen

- **Status:** teilweise ersetzt durch [0004](0004-hilfebereich-aus-prototyp-kleine-einheiten.md): die Rollen-Startseite (Punkt 1) entfällt, die funktionsabhängige Hilfe (Punkte 2–5) gilt weiter (Datei jetzt `content/help/features.yml`)
- **Datum:** 2026-12-08
- **Ergänzt:** [0002](0002-hilfebereich-nutzermodell-aus-prototyp.md)

## Kontext

Nach 0002 belegt die Hilfe die Rollenwahl mit der Rolle der angemeldeten Person vor, zeigt aber für alle dieselbe Startseite: alle Themengruppen, die nicht passenden nur blasser. Außerdem beschreibt die Hilfe Funktionen, die je Instanz, je Server-Konfiguration oder je Schule abgeschaltet sein können (Videokonferenzen, Whiteboard, Raum kopieren/teilen, Collabora, H5P, Einwilligungen …). Wer eine solche Anleitung liest, sucht in der Oberfläche nach einem Knopf, den es bei ihm nicht gibt.

## Entscheidung

1. **Startseite je Rolle (`landing` in `_start.yml`).** Für `teacher`, `student` und `administrator` gibt es eine eigene Startseite: Titel, ein Satz, „Hier anfangen“ mit dem Erste-Schritte-Artikel der Rolle und die Themen der Rolle in fester Reihenfolge. Alle anderen Themen folgen darunter („Alle weiteren Themen“), damit nichts unerreichbar wird. Angemeldete Personen sehen die Startseite ihrer Rolle (mit Begrüßung), alle anderen wählen sie über die Rollenwahl; „Alle“ zeigt die allgemeine Startseite. `superhero` zählt als Admin.
2. **Hilfe nur zu eingeschalteten Funktionen (`content/help/_features.yml`).** Eine Datei für alle Sprachen ordnet Kategorien, Artikeln und Abschnitten (`artikel-id#anker`) Bedingungen zu: `FEATURE_…` (Flag der Server-Konfiguration ist an), `!FEATURE_…` (aus), `school:<funktion>` (Schul-Funktion ist an). Ein Abschnitt nimmt seine Unterabschnitte mit.
3. **Ausblenden im Store, nicht in den Komponenten.** `useHelpCenterStore` filtert Kategorien, Artikel und Abschnitte; damit verschwinden sie überall gleich: Startseite, Rollen-Startseite, Themenlisten, Suche (der Index wird nur aus Sichtbarem gebaut), Inhaltsverzeichnis, Artikel-HTML (`removeSections`), Kontexthilfe (`resolve` liefert nichts statt des falschen Abschnitts), „Häufig gesucht“ und Antworten der Problemlöser.
4. **Schul-Funktionen:** Admins sehen die Hilfe trotzdem, weil sie die Funktion einschalten können. Ohne Anmeldung ist die Schule unbekannt; dann bleibt die Hilfe sichtbar. Server-Flags gelten immer, sie werden ohne Anmeldung geladen.
5. **Prüfung:** `npm run help:validate` meldet unbekannte Flags (abgeglichen mit `env-config.store.ts`), unbekannte Schul-Funktionen (generierte API), fehlende Artikel und Anker sowie fehlerhafte `landing`-Einträge.

## Betrachtete Alternativen

- **Bedingungen im Frontmatter jedes Artikels** (wie `tenants`): müsste in jeder Übersetzung gepflegt werden und kann auseinanderlaufen. Eine sprachunabhängige Datei hat eine Quelle und ist leicht zu prüfen.
- **Abschnitte per `::: wenn FEATURE_…`-Block im Text:** feiner, aber wieder je Sprache. Die Anker sind in allen Sprachen gleich, daher reichen Abschnitte als Einheit.
- **Rechte (Permissions) statt Flags:** Rollen und Flags decken die Fälle ab; Rechte ändern sich je Raum oder Kurs und gehören nicht in eine statische Hilfe.

## Konsequenzen

- Neue abschaltbare Funktionen brauchen einen Eintrag in `_features.yml`, sonst erscheint ihre Hilfe überall.
- Links im Artikeltext auf ausgeblendete Artikel führen auf „nicht gefunden“; Autor:innen sollten auf abschaltbare Hilfe nur über Abschnitte verlinken, die selbst bedingt sind.
- Die Zuordnung Flag → Inhalt ist eine fachliche Annahme je Eintrag; bei Unsicherheit bleibt die Hilfe sichtbar (kein Eintrag).
