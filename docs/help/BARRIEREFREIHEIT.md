# Barrierefreiheit im Hilfebereich

> Abnahmekriterium laut [ADR 0005](../adr/0005-hilfebereich-barrierefreiheit-und-einfache-sprache-als-abnahmekriterien.md). Stand: 2026-12-10. Die Abschnitte „Bereits umgesetzt“ und „Bekannte Lücken“ beruhen auf einer **Durchsicht des Codes**. Gemessen wurde bisher nur automatisch mit axe (siehe Prüfprotokoll); Tastatur-, Screenreader-, Zoom- und Mobiltests stehen aus.

## Was, warum, wie

- **Was:** Der Hilfebereich (`/help/**`, Kontexthilfe, Seitenleiste) ist ohne Maus, mit Screenreader, bei Vergrößerung und bei eingeschränktem Sehen nutzbar. Maßstab ist WCAG 2.1 Stufe AA. Ob BITV 2.0 und EN 301 549 hier rechtlich greifen, ist noch zu klären.
- **Warum:** Die Hilfe ist für alle da, die die Schulcloud nutzen, und wird gerade von Menschen gebraucht, die mit der Oberfläche Schwierigkeiten haben. Die Länder verlangen Barrierefreiheit als festes Abnahmekriterium.
- **Wie:** Die Hilfe baut auf den Vuetify-Komponenten und den Barrierefreiheits-Mustern des Clients auf. Zusätzlich gelten die Regeln unten. Geprüft wird mit der Checkliste.

## Regeln für Oberfläche und Inhalt

1. Pro Seite genau eine `h1`, darunter `h2`/`h3` ohne Sprünge. Bereiche sind Landmarken mit Beschriftung (`nav`, `aside`, `section` mit `aria-labelledby`).
2. Jede Aktion ist mit der Tastatur erreichbar, die Reihenfolge ist logisch, der Fokus ist immer sichtbar.
3. Symbol-Schaltflächen haben einen `aria-label`. Texte mit anderer Sprache tragen ein `lang`-Attribut.
4. Bilder haben einen beschreibenden Alt-Text (Pflicht im Inhalt, vom Validator erzwungen), nie „Bild“ oder den Dateinamen.
5. Information wird nie nur über Farbe vermittelt. Kontrast mindestens 4,5:1 (Text) bzw. 3:1 (große Schrift, Bedienelemente).
6. Bewegung beachtet `prefers-reduced-motion`.
7. Dynamische Änderungen (Suchtreffer, Problemlöser-Ergebnis) werden Screenreadern angesagt (`aria-live`).
8. Die Seitenleiste (Kontexthilfe) gibt den Fokus beim Schließen an das auslösende Element zurück.
9. Der Inhalt ist bei 200 % Zoom und bei 400 % Zoom (entspricht 320 CSS-Pixel Breite) ohne Verlust von Inhalt oder Funktion nutzbar.
10. Sprache der Inhalte: kurze Sätze, klare Wörter ([Redaktionsleitfaden](../../content/help/README.md), Abschnitt Sprache).

## Bereits umgesetzt (aus dem Code, nicht gemessen)

- Eine `h1` je Seite, `h2`-Abschnitte, beschriftete Landmarken.
- `lang`-Attribute an 17 Stellen.
- Alt-Text je Bild verpflichtend, im Validator geprüft; Lightbox mit beschrifteten Schaltflächen und Alt-Text als Bildunterschrift; vergrößerbare Bilder mit `role="button"` und Tastenbedienung.
- `aria-label` an Symbol-Schaltflächen.
- Seitenleiste (`HelpPanel`): im Branch nicht mehr enthalten (Kontexthilfe entfernt, 12/2026). Bei Wiedereinbau erneut prüfen: nicht modal, Esc schließt, Fokus beim Öffnen, sichtbare Fokusmarkierung.
- Problemlöser: Ergebnis in einer `aria-live="polite"`-Region.
- `prefers-reduced-motion` wird beachtet.

## Bekannte Lücken (aus dem Code, zu prüfen)

| Lücke | Regel | Status |
| --- | --- | --- |
| Kontrast der abgeblendeten Themenspalte auf der Startseite und der festen Farben der Hinweis-Kästen (`#0b7a63`, `#a34d00`) nicht gemessen | 5 | offen |
| Keine Live-Ansage der Trefferzahl in der Suche | 7 | offen |
| Rückgabe des Fokus beim Schließen von Seitenleiste und Kontext-Fenster nicht gefunden (Kontexthilfe entfernt, erst bei Wiedereinbau relevant) | 8 | entfällt vorerst |
| Kein „Zum Inhalt springen“-Link in der Hilfe gefunden | 2 | offen |
| Einheiten-Navigation und Inhaltsverzeichnis sind auf kleinen Bildschirmen ausgeblendet (`d-none d-lg-block`, `d-none d-xl-block`); Ersatz dort nicht getestet | 9 | offen |
| Kein Zoom-Test (200 %, 400 %) | 9 | offen |
| Kein Screenreader-Test | alle | offen |

## Abnahme-Checkliste

Eine Abnahme gilt als bestanden, wenn alle Punkte erfüllt sind. Ergebnisse stehen im Prüfprotokoll.

- [ ] Automatische Prüfung mit axe (Playwright oder Vitest) für je eine Seite jedes Typs: Start, Suche, Thema, Einheit, Problemlöser, Seitenleiste, Kontext-Fenster. Keine Befunde der Stufen „serious“ und „critical“. Läuft in der CI. *(Noch nicht eingerichtet.)*
- [ ] Manueller Tastaturtest aller Seiten und Dialoge ohne Maus, inklusive Fokusrückgabe.
- [ ] Screenreader-Test mit NVDA (Firefox) und VoiceOver (Safari): Start, Suche, eine Einheit, Problemlöser.
- [ ] Kontrastmessung der Farben (Hell- und, falls vorhanden, Dunkelmodus) einschließlich der Länder-Themes (brb, n21, thr).
- [ ] Zoom 200 % und 400 % sowie Textabstände nach WCAG 1.4.12.
- [ ] Alle Lücken oben geschlossen oder mit Begründung als Ausnahme dokumentiert.
- [ ] Stichprobe der Inhalte auf Verständlichkeit (Einfache Sprache) durch Personen außerhalb der Redaktion.

## Prüfprotokoll

| Datum | Prüfung | Werkzeug / Umgebung | Ergebnis | Prüfende Person |
| --- | --- | --- | --- | --- |
| 2026-12-15 | Automatische Prüfung WCAG 2.0/2.1 A und AA auf `/help`, `/help/search`, `/help/topics/…`, `/help/articles/…`, `/help/first-steps`, `/help/guides/…` (nur Desktop 1280 px, ausgeloggt) | axe-core 4.x in Chromium, Produktions-Build, Ersatz-Backend | Erster Lauf: 1 kritisch (Suchfeld: `role=combobox` auch am Feld-Container), mehrere schwer (Kontrast 2,4:1 bis 4,3:1). Behoben; zweiter Lauf: 0 Verstöße. Axe findet nur einen Teil der Probleme. | Claude (automatisiert) |
| – | Tastatur-, Screenreader-, Zoom- und Mobiltest, axe in der CI | – | noch nicht durchgeführt | – |

## Einfache Sprache

Die Hilfetexte wurden nicht nach einem Standard für Einfache oder Leichte Sprache geschrieben. Als Orientierung wurde der Lesbarkeitsindex LIX über 319 Einheiten mit mehr als 40 Wörtern berechnet (Stand 2026-12-10; ein Hinweis, kein Prüfverfahren): Median 43, 99 Einheiten unter 40 (leicht), 156 zwischen 40 und 50 (mittel), 64 ab 50 (schwer). Am schwersten lesbar sind `moin-schule-synchronisierte-daten`, `elemente-in-karten-ueberblick`, `schuljahreswechsel-laender-und-support`, `texteditor-ueberblick` und `videokonferenz-rollen`. Vorgehen: zuerst Einheiten für Anmeldung, Einstieg und Lernende überarbeiten, danach die schwersten. Ein automatischer Hinweis im Validator ist eine mögliche Folgearbeit.
