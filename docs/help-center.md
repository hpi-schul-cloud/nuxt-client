# Hilfebereich – Architektur

> Entscheidungen: [ADR 0001](adr/0001-hilfebereich-markdown-statt-confluence.md) (Technik), [ADR 0004](adr/0004-hilfebereich-aus-prototyp-kleine-einheiten.md) (Inhalt aus dem Prototyp, Kontexthilfe, Flags). Redaktion: [content/help/README.md](../content/help/README.md). Begründete Gestaltung: [docs/help/DESIGN_DECISIONS.md](help/DESIGN_DECISIONS.md), Messkonzept: [docs/help/MESSKONZEPT.md](help/MESSKONZEPT.md), offene Fachfragen: [docs/help/OPEN_QUESTIONS.md](help/OPEN_QUESTIONS.md).

## Ziel

Ein öffentlicher Hilfebereich unter `/help`, der für sich schlüssig ist **und** dessen Inhalte an jeder Stelle der Plattform eingeblendet werden können. Statt langer Sammelartikel gibt es kleine Einheiten mit genau einer Frage oder Aufgabe.

## Überblick

```
content/help/                      config/help-content + config/vite             src/modules
  units/<thema>/<id>.md    ──┐       help-content.mjs (lesen, prüfen, rendern)      data/help     Store, Suche, Repository, Flags
  topics.yml, home.yml       ├────▶  help-content-plugin.ts (virtuelle Module) ──▶   feature/help  HelpContext, HelpPanel, HelpPageButton,
  guides/*.yml               │       validate.mjs · export-ai.mjs · scaffold.mjs                   HelpUnitContent, Rundgang-Platz
  kontexte.yml               │                                                      page/help     /help, Thema, Einheit, Suche, Problemlöser
  features.yml, ui-contexts  │
  i18n/en/**                 │
  assets/img|docs          ──┘
```

| Ort | Zweck |
| --- | --- |
| `content/help/units/**` | 347 Einheiten (Markdown + Frontmatter), Status `entwurf` |
| `content/help/topics.yml`, `home.yml`, `guides/` | 13 Themen, Startseite (Gruppen, „Häufig gesucht“ je Rolle), Problemlöser |
| `content/help/kontexte.yml` | Kontexthilfe: Schlüssel aus dem Code → Einheit, Abschnitt oder Kurztext |
| `content/help/ui-contexts.yml` | Routennamen für „Hilfe zu dieser Seite“ |
| `content/help/features.yml` | Hilfe zu abschaltbaren Funktionen (Flags, Schul-Funktionen) |
| `content/help/i18n/<sprache>/` | Übersetzungen (nur Texte) |
| `config/help-content/help-content.mjs` | Parser und Prüfung (zod, markdown-it), Index/Suchtext je Sprache |
| `config/vite/help-content-plugin.ts` | virtuelle Module, ein Chunk je Sprache, Suchtext und Einheit |
| `src/modules/data/help/` | `useHelpCenterStore`, `HelpRepository`, Suche (MiniSearch), HTML-Hilfen, Flags, Telemetrie |
| `src/modules/feature/help/` | `HelpContext` (Hilfepunkt), `HelpPanel` (Seitenleiste), `HelpPageButton`, `HelpUnitContent`, `HelpTourEntry` |
| `src/modules/page/help/` | Seiten des Hilfebereichs |

## Laden: nur, was gebraucht wird

| Modul | Inhalt | Wann geladen |
| --- | --- | --- |
| `virtual:help-content` | Liste der Sprachen | mit der ersten Hilfeseite oder einem Hilfepunkt |
| `virtual:help-content/<sprache>` | Index: Themen, Startseite, Problemlöser, Kontexte; je Einheit Titel, Kurztext, Abschnitte, Kurztexte, Filterfelder | einmal je Sprache der Oberfläche |
| `virtual:help-content/<sprache>/search` | Klartext je Einheit plus Text der Instanzblöcke | beim ersten Tippen in eine Suche |
| `virtual:help-content/<sprache>/unit/<id>` | HTML einer Einheit, Bilder als gebündelte Dateien | beim Öffnen der Einheit |

Eine Einheit ohne Übersetzung zeigt im englischen Index auf den deutschen Einheiten-Chunk – der deutsche Index und die deutschen Suchtexte werden dafür **nicht** geladen. Eine andere Sprache wird nie mitgeladen. Gemessen im Dev-Server: Startseite lädt nur den Index der eigenen Sprache; erst die Eingabe in die Suche lädt die Suchtexte; eine Einheit lädt genau ihren Chunk und ihre Bilder.

## Was wo sichtbar ist

Der Store entscheidet einmal für alle Oberflächen (Seiten, Suche, Seitenleiste, Hilfepunkte):

- **Instanz** (`SC_THEME`: brb, n21, thr): Einheiten mit `tenants` anderer Instanzen fehlen, `::: tenant`-Blöcke anderer Instanzen werden entfernt. Ohne bekannte Instanz (Entwicklung) ist alles sichtbar und gekennzeichnet.
- **Funktionen** (`features.yml`): Themen, Einheiten und Abschnitte zu abgeschalteten Funktionen fehlen.
- **Zielgruppe**: ordnet und filtert, versteckt aber nie endgültig („N weitere für andere Rollen einblenden“).

## Kontexthilfe (hinter `FEATURE_HELP_CONTEXT_ENABLED`)

- **Hilfepunkt** `<HelpContext id="rooms.was-ist" label="Räume" />` an beliebiger Stelle. Das Ziel steht in `kontexte.yml`. Kurze Texte (bis 300 Zeichen, ohne Bild, Liste, Tabelle) öffnen ein **kleines Fenster** mit „Mehr in der Hilfe“, alles andere die **Seitenleiste**. `form:` in `kontexte.yml` legt die Darstellung fest; der Schwellenwert steht in `SHORT_TEXT_MAX` und ist vorläufig.
- **Seitenleiste** (`HelpPanel`): eine für die ganze App, ohne Abdunklung, die Seite bleibt bedienbar. Zeigt eine Einheit (Links öffnen darin weiter) oder ohne Einheit die Hilfen „passend zu dieser Seite“ mit Suche.
- **Hilfe zu dieser Seite** (`HelpPageButton` in der Kopfzeile): nur, wenn es zur Route Einheiten mit passendem `ui_contexts` gibt.
- Beispielhaft angebunden: Räume-Übersicht (Fenster „Was ist ein Raum?“), Mitgliederseite eines Raums (Seitenleiste „Raumberechtigungen“), Tab „Einladungslinks“ (Seitenleiste). Weitere Schlüssel in `kontexte.yml` sind vorbereitet (Bereiche, Videokonferenz, Medienregal).
- Ist das Flag aus, rendern Hilfepunkte und Kopfzeilen-Knopf nichts und laden nichts.

## Flags

| Flag | Wirkung | Standard |
| --- | --- | --- |
| `FEATURE_HELP_CONTEXT_ENABLED` | Hilfepunkte, Seitenleiste, „Hilfe zu dieser Seite“ | aus (im Prototyp-Branch fest an über `PROTOTYPE_FLAGS` in `help-flags.ts`; vor Übergabe an main auf `[]` setzen) |
| `FEATURE_HELP_TOUR_ENABLED` | Platz für den Rundgang auf „Erste Schritte“ | aus |

Quelle ist die Server-Konfiguration. Bis der Server die Flags liefert: `localStorage.setItem("svs.help.flags", "context,tour")` im Browser oder `VITE_HELP_FLAGS=context,tour` beim Bauen. Der Hilfebereich `/help` hat bewusst kein Flag (ADR 0004).

## Rundgang (hinter `FEATURE_HELP_TOUR_ENABLED`)

Noch nicht ausgearbeitet. Vorhanden: Flag, `useHelpTour()`, `HelpTourEntry` auf `/help/first-steps`. Geplant: Touren als Inhalt (`content/help/touren/*.yml`), jeder Schritt verweist auf einen Kontextschlüssel aus `kontexte.yml` und einen Kurztext, sodass Tour, Hilfepunkte und Hilfebereich dieselben Texte nutzen.

## Suche

MiniSearch im Browser über Titel, Schlagworte, Kurztext, Überschriften und Volltext; Präfix- und Tippfehlertoleranz, Umlaute egal, Alltagsbegriffe über Synonyme (`help-search.ts`, je Sprache), Problemlösungen werden bei Problemwörtern bevorzugt, Treffer springen zum passenden Abschnitt. Die ⌘K-Schnellnavigation sucht dieselben Einheiten.

## Prüfen und Werkzeuge

- `npm run help:validate` – Inhalte, Links bis auf den Abschnitt, Bilder, Übersetzungen, Problemlöser, Startseite, `features.yml`, `kontexte.yml`
- `npx vitest run config src/modules/data/help src/modules/feature/help src/modules/page/help src/modules/feature/quick-nav`
- `npm run help:scaffold -- en <id>` – Gerüst einer Übersetzung
- `npm run help:export-ai` – Abschnitte als JSONL, `llms.txt`, `llms-full.txt`

## Erreichbarkeit von außen

- Alle Hilfe-Routen (`/help`, `/help/search`, `/help/first-steps`, `/help/topics/:id`, `/help/articles/:id`, `/help/guides/:id`) sind im Client mit `meta: { isPublic: true }` öffentlich, die Anmeldung ist dafür nicht nötig. Nicht geprüft: das Verhalten gegen ein echtes Backend ohne Sitzung.
- Jede Einheit und jeder Problemlöser hat einen **stabilen Link** (`/help/articles/<id>`, optional `#abschnitt`; `/help/guides/<id>`). Schulportale und Anmeldeseiten können darauf verlinken, etwa auf „Passwort vergessen“, ohne dass der Client etwas dafür braucht.
- **Einbetten (iframe) in Schulportale** ist nicht umgesetzt. Ob es geht, hängt von den Server-Headern `X-Frame-Options` und `Content-Security-Policy: frame-ancestors` ab; sie werden nicht in diesem Repo gesetzt und sind mit DevOps oder SRE zu klären. Denkbar: eine Darstellung ohne Seitenleiste und Kopfzeile plus eine Freigabe je Land.
- Ein statischer HTML-Export der Einheiten wäre unabhängig von der laufenden App erreichbar. Das ist eine Idee, nichts Umgesetztes.
- Die Kontaktseite `/help/contact` liegt im Legacy-Client und ist hier nicht Teil der Hilfe; ob sie ohne Anmeldung erreichbar ist, ist zu prüfen.

## Abhängigkeiten

Vorher lud der Hilfebereich seine Seiten zur Laufzeit als iframe aus Confluence. Die Hilfe hing dadurch an einem externen System (Verfügbarkeit, Freigaben, Header). Jetzt sind die Inhalte Teil des Clients.

| Art | Paket | Stand |
| --- | --- | --- |
| Laufzeit | `minisearch`, `vue-dompurify-html`, `zod` | schon vor dieser Umstellung im Client (Basis `bcb8991`), nicht neu |
| Build | `markdown-it` (devDependency), `yaml` | `markdown-it` ist neu, `yaml` war bereits vorhanden |
| entfallen | `marked`, `turndown`, `turndown-plugin-gfm`, `@types/turndown` | zusammen mit den Importskripten (`help:fetch`, `help:import`, `help:optimize-images`) entfernt |

Folgen, die zu beachten sind: Inhaltsänderungen folgen dem Release-Takt des Clients (siehe unten zum getrennten Inhalts-Repo). Der Suchindex je Sprache ist mit ca. 55 KB (gzip) größer als zuvor (ca. 16 KB), eine einzelne Einheit ist mit ca. 1 KB kleiner (zuvor 2–5 KB); gemessen mit Builds beider Stände. Ein Geschwindigkeitsvorteil ist damit nicht belegt. Machbarkeit und Zeitplan der Umstellung klärt das FWU mit Entwicklung, DevOps und SRE.

## Barrierefreiheit

Abnahmekriterium, Checkliste und Prüfprotokoll: [docs/help/BARRIEREFREIHEIT.md](help/BARRIEREFREIHEIT.md).

## Inhalts-Idee: Tipps und didaktische Ansätze

Noch nicht umgesetzt: ein nachgeordneter Einheitentyp „Tipp“ mit Anregungen, wie sich Funktionen im Unterricht nutzen lassen, im Hilfebereich unter einem eigenen Thema. Später sollen dieselben Einheiten über `kontexte.yml` (Kurztext mit `::: kurz`) in der Kontexthilfe erscheinen. Inhalte brauchen fachliche und didaktische Prüfung.

## Inhalte im Frontend-Repo oder getrennt?

Zurzeit liegen die Inhalte im Frontend-Repo (jede Textkorrektur = Frontend-Release). Mittelfristig empfohlen: ein eigenes Inhalts-Repo, das ein statisches Paket baut (gleicher Index/Suchtext/Einheit-Schnitt) und unabhängig veröffentlicht. Im Client ändert sich dann nur `help-content.loader.ts`.
