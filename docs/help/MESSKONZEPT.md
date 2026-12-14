# Messkonzept Hilfebereich

> Übernommen aus dem eigenständigen Prototyp (Repo `svs-help-rework`, Branch `main`). Was im Client anders umgesetzt ist, steht in [ADR 0004](../adr/0004-hilfebereich-aus-prototyp-kleine-einheiten.md).

Entwurf, Stand 08.12.2026. Übernommen aus dem eigenständigen Prototyp (Repo svs-help-rework, Branch main). Im Client gilt der Vertrag in `src/modules/data/help/help-telemetry.ts`; dort heißen die Oberflächen `page`, `panel` und `dialog`.

## Ziel und Hypothese

- **Ziel:** Nutzende lösen Fragen und Probleme selbst, schnell und ohne Support.
- **Hypothese:** Wer Räume, Bereiche und Aufgaben ohne Hürde einrichten und nutzen kann, nutzt sie regelmäßiger. Eine auffindbare Hilfe senkt diese Hürde.
- **Handlungsfeld:** F3 Einfach unterrichten & lernen (Selbsthilfe im Arbeitsablauf), F1 Verlässlich (weniger Supportlast). Der KI-Export ist Grundlage für F5.
- **Nordstern (wöchentlich aktive Unterrichtsräume, Arbeitsdefinition: mindestens eine Aktion pro Woche im Raum):** indirekte Wirkung über weniger Abbrüche beim Einrichten und Nutzen von Räumen. Prüfbar, sobald beides gemessen wird: Kontexthilfe-Aufrufe in Räumen und die Aktivität dieser Räume danach.

## Kennzahlen

| Kennzahl | Messweise | Erwartung |
|---|---|---|
| Sucherfolg | Anteil Suchen mit Klick auf einen Treffer (`help_search` → `help_search_result_click`) | steigt |
| Suchen ohne Treffer | Anzahl und Begriffe (`help_search_no_result`), wöchentlicher Redaktions-Backlog | sinkt |
| „Hat geholfen“-Quote | Ja-Anteil je Einheit (`help_feedback`); Einheiten unter einer Schwelle werden überarbeitet | steigt |
| Support-Anfragen zu Themen mit Hilfe (Kontrollfaktor) | Helpdesk-Tickets je Thema vor/nach Livegang; Kontaktaufrufe aus Einheiten (`help_contact_open`) | sinkt |

**Ausgangswerte:** unbekannt. Die Plattform trackt heute nicht. Ausgangswerte entstehen in den ersten Wochen nach Einführung der Ereignisse. Ob der Helpdesk Tickets nach Thema erfasst: [bitte prüfen].

## Ereignisse (Vertrag: `src/modules/data/help/help-telemetry.ts`)

| Ereignis | Felder | Ausgelöst |
|---|---|---|
| `help_search` | `results`, `query_length` | Suche ruht 0,9 s |
| `help_search_no_result` | `query` (klein geschrieben) | Suche ohne Treffer |
| `help_search_result_click` | `unit`, `rank` | Treffer gewählt |
| `help_unit_view` | `unit`, `topic`, `surface` (`page`/`panel`), `lang` | Einheit geöffnet |
| `help_feedback` | `unit`, `helpful` | „Hat Ihnen das geholfen?“ |
| `help_context_open` | `context`, `units_offered` | In-App-Hilfe an einer Stelle geöffnet |
| `help_contact_open` | `from_unit` | Weg zum Support aus einer Einheit |

Alle Ereignisse tragen `tenant`, `audience` und `locale` (Sprache der Oberfläche) als Kategorie. `help_unit_view` trägt zusätzlich `lang`, die Sprache des angezeigten Textes. Aus `lang` ≠ `locale` ergibt sich die **Rückfallquote** (Anteil der Aufrufe, die wegen fehlender Übersetzung deutsch bleiben) – sie zeigt, welche Übersetzungen als Nächstes fehlen.

## Datenschutz

Keine Personen-, Konto- oder Schulkennungen. Rolle und Instanz nur als Kategorie. Freitext nur bei Suchen ohne Treffer, weil die Redaktion daraus Lücken ableitet. Auswertung nur aggregiert. Abstimmung mit dem Datenschutz vor Einführung: [bitte prüfen].

## Was technisch fehlt

1. Eine Tracking-Lösung der Plattform, an die `track()` übergeben kann (heute keine).
2. Für den Nordstern: Aktivität je Raum und Woche (Server/Datenbank) und eine Verknüpfung zu vorherigen Kontexthilfe-Aufrufen im selben Raum, ohne Personenbezug.
3. Helpdesk-Auswertung nach Thema.
