# 0002 – Nutzer- und Inhaltsmodell des Hilfebereichs aus dem Prototyp

- **Status:** ersetzt durch [0004](0004-hilfebereich-aus-prototyp-kleine-einheiten.md)
- **Datum:** 2026-12-08
- **Ergänzt:** [0001](0001-hilfebereich-markdown-statt-confluence.md) (Technik bleibt: Markdown, Vite-Plugin, gestuftes Laden, DOMPurify, Kontext-Schlüssel)

## Kontext

Parallel zu diesem Branch ist ein klickbarer Prototyp „Hilfebereich – Prototyp“ entstanden (eigenständige Vue/Vuetify-Seite mit In-App-Demo und Konzeptseite). Er übernimmt die technischen Bausteine aus 0001 und setzt ein eigenes Inhalts- und Nutzermodell dagegen: Die Hilfe ordnet sich nach der Situation der Besuchenden, nicht nach der Ablage. Dieser ADR überträgt dieses Modell in den Client.

## Entscheidung

1. **Startseite nach Situationen** – jedes Element hat eine Aufgabe:

   | Situation | Element |
   | --- | --- |
   | Ich habe eine konkrete Frage | große Suche als Hauptaktion |
   | Ich will nur, was mich betrifft | Rollenwahl unter der Suche (Alle, Lehrkräfte, Lernende, Admins); vorbelegt mit der eigenen Rolle, als Zustand in der URL (`?audience=`) |
   | Ich brauche, was alle brauchen | „Häufig gesucht“: bis zu fünf Abkürzungen je Rolle (`_start.yml`) |
   | Etwas funktioniert nicht | Problem-Band mit Problemlösern (`_guides.yml`), erst Selbsthilfe, dann Kontakt |
   | Ich schaue mich um | Themen in drei Gruppen (Konto & Hilfe, Unterricht & Zusammenarbeit, Schule verwalten); Gruppen für andere Rollen werden blasser, bleiben aber erreichbar |

   Ein Thema (`?category=`) zeigt seine Artikel als Liste; Artikel für andere Rollen stehen hinter „N weitere für andere Rollen einblenden“. Der frühere Schalter „Nur für meine Rolle“ entfällt.

2. **Problemlöser** (`/help/guides/:id`): zwei, drei Fragen führen zu einem Abschnitt, der direkt angezeigt wird, danach „Problem gelöst?“ und erst dann der Support. Antworten stehen in der URL (`?a=0,1`), damit Zurück und geteilte Links funktionieren. Lösungen verweisen auf vorhandene Abschnitte, es gibt keinen zweiten Text.
3. **Inhaltsmodell** (alles optional, bestehende Artikel bleiben gültig): `type` (einstieg, erklaerung, anleitung, referenz, problemloesung), `time`, `prerequisites`, `related`, `tenants`; dazu `group` je Kategorie. Ziel sind kleine Einheiten mit einer Frage je Seite; das Aufteilen der importierten Sammelartikel ist redaktionelle Arbeit und nicht Teil dieses Schritts.
4. **Instanzen ohne Textkopien:** `tenants:` begrenzt einen Artikel, `::: nur brb thr` … `:::` einen Block. Die Instanz kommt aus `SC_THEME`. Der Store blendet Artikel aus und entfernt fremde Blöcke, bevor das HTML gerendert wird. Auch die Suche ist instanzspezifisch: Der Suchtext-Chunk enthält den gemeinsamen Text und die Blocktexte getrennt (`tenantTexts`); geladen wird nur der Text der eigenen Instanz. Der KI-Export behält alle Blöcke, markiert mit `[nur …]`.
5. **Einmal schreiben, überall zeigen:** dieselben Abschnitte erscheinen im Hilfebereich, in der **Seitenleiste** (`HelpPanel`, geöffnet über `HelpContextButton`) mit Suche und „Passend zu dieser Seite“ und als **Hinweis** an einem Bedienelement (`HelpHint`). „Passend zu dieser Seite“ sind alle Kontext-Schlüssel desselben Bereichs (erster Teil des Schlüssels, `rooms`/`room` zählen zusammen). Die Seitenleiste hat keinen Scrim und keine Fokusfalle, damit die Seite bedienbar bleibt.
6. **Artikelseite:** Kopfzeile mit Typ, Zielgruppe, Zeitbedarf und Stand; Voraussetzungen über dem Text; „Hat dir das geholfen?“; „Link kopieren“; „Weiterführend“ (erst `related`, dann Tags); eingeklappt „Für die Redaktion“ (Status, Kontext-Schlüssel, Datei).
7. **Messkonzept mit Ereignis-Vertrag** (`help-telemetry.ts`): `help_search`, `help_search_no_result`, `help_search_result_click`, `help_article_view`, `help_feedback`, `help_contact_open`, `help_guide_answer`, `help_guide_solved`, `help_context_open`, `help_audience_change`. Datensparsam: keine Personen-, Konto- oder Schulkennungen, Rolle und Instanz nur als Kategorie, Freitext nur bei Suchen ohne Treffer. Die Plattform trackt heute nicht; die Ereignisse bleiben in der Sitzung, bis über `setHelpTelemetrySink` ein Ziel angeschlossen wird.

## Betrachtete Alternativen

- **Themenstruktur des Prototyps (13 neue Themen) übernehmen:** verworfen für diesen Schritt. Das hätte alle importierten Artikel verschoben und ihre IDs (= URLs) geändert. Die Gruppen erreichen die Orientierung nach Rollen ohne Umzug.
- **Prototyp als eigene, statische Seite neben dem Client:** verworfen; Kontexthilfe, Rollen und Instanz liegen im Client vor, und 0001 bleibt die technische Basis.
- **Seitenleiste als `VNavigationDrawer`:** verworfen, weil der Drawer an das App-Layout gebunden ist und aus beliebigen Seitenkomponenten heraus nicht zuverlässig neben dem Inhalt erscheint. Umgesetzt als nicht-modaler Dialog am rechten Rand.

## Konsequenzen

- Inline-Hilfe ist prototypisch an drei Stellen angebunden: Räume-Übersicht (Seitenleiste), Mitgliederseite eines Raums (Seitenleiste), Tab „Einladungslinks“ (Hinweis).
- Problemlöser und Abkürzungen sind Inhalt; der Validator prüft ihre Verweise bis auf den Abschnitt.
- Feedback und Kontakt senden nichts eigenes: „Support kontaktieren“ führt weiter auf `/help/contact` (Legacy-Client).
- Offen: die Rolle Schulleitung gibt es im Inhalt nicht als eigenen Wert; Typen sind erst an wenigen Artikeln gesetzt; die Events brauchen ein Tracking-Ziel der Plattform.
