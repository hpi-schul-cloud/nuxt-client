# 0004 – Hilfebereich aus dem Prototyp: kleine Einheiten, Kontexthilfe und Rundgang hinter Flags

- **Status:** vorgeschlagen (Branch `nuxt-integration` im Repo `svs-help-rework`)
- **Datum:** 2026-12-09
- **Ersetzt:** [0002](0002-hilfebereich-nutzermodell-aus-prototyp.md) und die Rollen-Startseite aus [0003](0003-hilfebereich-rollen-startseite-und-funktionsabhaengige-inhalte.md) (Punkt 1)
- **Behält:** Technik aus [0001](0001-hilfebereich-markdown-statt-confluence.md) (Markdown, Vite-Plugin, gestuftes Laden, DOMPurify) und die funktionsabhängige Hilfe aus 0003 (Punkte 2–5)

## Kontext

Auf dem Branch `claude/schulcloud-help-migration-irxj4s` lag ein Hilfebereich mit 67 aus Confluence importierten Sammelartikeln (Median ca. 365 Wörter) und maschinellen Übersetzungen in en/es/uk. Parallel ist ein eigenständiger Prototyp (`svs-help-rework`, Branch `main`) entstanden: 347 kleine Einheiten mit je einer Frage oder Aufgabe, 13 Themen in drei Gruppen, drei Problemlöser, Englisch als Übersetzung, landesspezifische Inhalte und eine begründete, schlanke Startseite (`docs/help/DESIGN_DECISIONS.md`). Der Prototyp soll den Hilfebereich des Branches ersetzen. Kontexthilfe und Rundgang sollen mitgedacht, aber einzeln schaltbar sein.

## Entscheidung

1. **Inhalt aus dem Prototyp, Technik aus dem Branch.** Die Einheiten kommen unverändert als Markdown nach `content/help/units/<thema>/<id>.md` (Format: `content/help/README.md`). Bilder sind einmalig nach WebP konvertiert (189 Bilder, 16 MB → 6,6 MB). Das Vite-Plugin bleibt, liest aber das Format des Prototyps (`config/help-content/help-content.mjs`, markdown-it statt marked).
2. **Flache, stabile IDs als URL:** `/help/articles/<id>` statt `/help/articles/<kategorie>/<artikel>`. Eine Einheit kann das Thema wechseln, ohne dass Links, Kontexthilfe oder KI-Quellen brechen. Weitere Routen: `/help`, `/help/search`, `/help/topics/<thema>`, `/help/first-steps`, `/help/guides/<id>`.
3. **Nur laden, was gebraucht wird – je Sprache.** Je Sprache ein Index-Chunk (Titel, Kurztext, Abschnitte, Filterfelder, Kurztexte, keine Volltexte), ein Suchtext-Chunk (erst beim ersten Tippen) und je Einheit ein Chunk mit ihren Bildern (erst beim Öffnen). Eine nicht übersetzte Einheit verweist im englischen Index auf den deutschen Chunk; der deutsche Index wird dafür nicht geladen. Andere Sprachen werden nie mitgeladen.
4. **Sprachen:** Deutsch ist die Quelle, Englisch liegt als Übersetzung unter `content/help/i18n/en/` (nur Texte, Struktur erbt die Einheit). Spanisch und Ukrainisch kommen später; bis dahin zeigen sie die deutsche Fassung mit Hinweis. Oberflächentexte gibt es in allen vier Sprachen.
5. **Kontexthilfe als Inhalt, nicht als Code.** Die Entwicklung setzt `<HelpContext id="…" />`. Was erscheint, steht in `content/help/kontexte.yml` (Pflege durch Redaktion, PO, Projektmanagement). Ziele: Einheit, Abschnitt (`#anker`), markierter Kurztext (`::: kurz name`) oder `#kurz` (summary). Darstellung automatisch: bis 300 Zeichen ohne Bild/Liste/Tabelle → kleines Fenster (Dialog), sonst Seitenleiste. Dazu „Hilfe zu dieser Seite“ in der Kopfzeile über `ui_contexts` (Routennamen).
6. **Flags:** `FEATURE_HELP_CONTEXT_ENABLED` (Kontexthilfe) und `FEATURE_HELP_TOUR_ENABLED` (Rundgang), Standard aus. Der Client kennt sie schon (`UPCOMING_CONFIG_KEYS` in `env-config.store.ts`), der Server muss sie noch liefern. Zum Testen und Vorführen: `localStorage.setItem("svs.help.flags", "context,tour")` oder `VITE_HELP_FLAGS` beim Bauen.
7. **Rundgang nur als Platz:** Flag, `useHelpTour()` und `HelpTourEntry` auf der Seite „Erste Schritte“. Ohne definierte Tour zeigt er nichts. Geplant: Touren als Inhalt (`content/help/touren/*.yml`), Schritte verweisen auf Kontextschlüssel aus `kontexte.yml`.
8. **Erste Schritte** sind eine eigene Unterseite (`/help/first-steps`, Thema `einstieg`), dezent verlinkt unter den Themen und als erster Eintrag in „Häufig gesucht“ bei gewählter Rolle. Die Startseite bleibt schlank (Suche, Rollenwahl, Probleme, Themen).
9. **Zielgruppen:** Lehrende, Lernende, Schulleitung, Admins, Alle. Vorbelegt mit der eigenen Rolle (Admin/Superhero → Admins), gewählte Rolle steht als `?audience=` in der Adresse. Schulleitung ist keine Plattformrolle und wird gewählt.
10. **Messkonzept:** Ereignis-Vertrag des Prototyps (`help-telemetry.ts`, `docs/help/MESSKONZEPT.md`); die Ereignisse bleiben in der Sitzung, bis ein Ziel angeschlossen ist.

## Betrachtete Alternativen

- **Branch-Artikel behalten und Einheiten daneben legen:** zwei Inhaltsmodelle, doppelte Themen, verwirrende Suche. Verworfen; die alten Artikel sind fachlich in den Einheiten enthalten. Der Branch war nicht live, alte URLs brauchen keine Weiterleitung.
- **Prototyp als eigene, statische Seite neben dem Client** (Integrationsplan des Prototyps): öffentlich und unabhängig veröffentlichbar, aber Kontexthilfe, Rolle und Instanz liegen im Client. Für diesen Schritt verworfen; die Loader-Abstraktion (`help-content.loader.ts`) erlaubt später ein eigenes Inhalts-Repository (Variante C in `docs/help-center.md`).
- **Ein Flag auch für den Hilfebereich selbst:** würde das Release vom Freischalten trennen. Zurzeit nicht nötig, weil der Hilfebereich als Ganzes in ein Release geht; als dritter Eintrag in `help-flags.ts` schnell ergänzbar.
- **Kontextschlüssel im Frontmatter der Einheit** (wie 0002): Redaktion müsste in vielen Dateien suchen, PO/Projektmanagement hätten keinen zentralen Überblick. Eine Datei ist leichter zu pflegen und zu prüfen.
- **Flags im Client fest verdrahten:** schnell, aber nicht je Instanz schaltbar. Server-Flags entsprechen dem Vorgehen der Plattform.

## Konsequenzen

- **Nachtrag 12/2026:** Der Client-Teil der Kontexthilfe (Hilfepunkte, Seitenleiste, „Hilfe zu dieser Seite“, Flag `FEATURE_HELP_CONTEXT_ENABLED`) wurde aus dem Prototyp-Branch entfernt, siehe docs/help-center.md. Die Inhalte (`kontexte.yml`, Kurztexte) bleiben. Der Server muss deshalb nur noch `FEATURE_HELP_TOUR_ENABLED` ausliefern.
- Der Server muss `FEATURE_HELP_CONTEXT_ENABLED` und `FEATURE_HELP_TOUR_ENABLED` in `/config/public` ausliefern, danach die generierte API aktualisieren und die Schlüssel aus `UPCOMING_CONFIG_KEYS` in `defaultConfigEnvs` übernehmen.
- Alle Inhalte haben Status `entwurf`; offene fachliche Fragen in `docs/help/OPEN_QUESTIONS.md`.
- `npm run help:validate` prüft Inhalte, Links bis auf den Abschnitt, Übersetzungen, `features.yml` und `kontexte.yml`; der Build bricht bei Inhaltsfehlern ab. Kontextschlüssel aus dem Code prüft `config/help-content/help-content.unit.ts`.
- Kontaktformular bleibt vorerst im Legacy-Client (`/help/contact`).
