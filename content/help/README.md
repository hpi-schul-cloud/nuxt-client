# Redaktionsleitfaden: Hilfe-Einheiten

> Architektur und Laden: [docs/help-center.md](../../docs/help-center.md) · Entscheidungen: [ADR 0004](../../docs/adr/0004-hilfebereich-aus-prototyp-kleine-einheiten.md)

Der Hilfebereich besteht aus **kleinen, in sich abgeschlossenen Einheiten**. Jede Einheit beantwortet **genau eine Frage** oder beschreibt **genau eine Aufgabe**. Lange Sammelartikel gibt es nicht mehr. Übersichten entstehen automatisch aus Themen, Zielgruppen und Verknüpfungen.

Jede Einheit ist eine Markdown-Datei mit YAML-Frontmatter unter
`content/help/units/<topic>/<id>.md`. Dieselbe Datei wird auf der Hilfeseite **und** später direkt in der Plattform (Seitenleiste, Dialog, Tooltip) angezeigt – deshalb muss sie ohne Umgebung verständlich sein.

## 1. Frontmatter (Pflicht)

```yaml
---
id: raum-erstellen                # = Dateiname ohne .md, nur a-z 0-9 und -, global eindeutig, stabil
title: Einen Raum erstellen       # Aufgaben: Infinitiv/Handlung („Raum erstellen“); Fragen erlaubt („Was ist ein Raum?“)
type: anleitung                   # anleitung | erklaerung | referenz | problemloesung | einstieg
topic: raeume                     # ID aus content/help/topics.yml (= Ordnername)
audience: [lehrende]              # lehrende | lernende | schulleitung | admins | alle
tenants: [all]                    # all | brb | n21 | thr  (brb = Brandenburg, n21 = Niedersachsen, thr = Thüringen)
summary: Legen Sie einen neuen Raum an, um mit Ihrer Lerngruppe zu arbeiten.   # 1 Satz, max. 160 Zeichen, steht in Suchtreffern und Tooltips
keywords: [Raum anlegen, Kurs erstellen, Klassenraum, neuer Raum]               # Synonyme & Alltagsbegriffe, nach denen Menschen suchen
ui_contexts: [rooms, rooms-new]   # Schlüssel aus content/help/ui-contexts.yml – wo in der App ist diese Hilfe relevant? Leer lassen, wenn unklar.
related: [raum-bearbeiten, mitglieder-zu-einem-raum-hinzufuegen]  # 0–5 IDs anderer Einheiten (dürfen auch erst später existieren)
order: 20                         # Sortierung im Thema (10, 20, 30 …), Einstiegs-/Erklärseiten zuerst
status: entwurf                   # entwurf | geprueft
updated: 2026-12-05
---
```

Optional: `steps_time: 2 Min.` (geschätzte Dauer bei Anleitungen), `prerequisites: ["Sie sind Mitglied des Raums mit der Rolle **Raumbetreuung**."]`.

## 2. Typen

| Typ | Wofür | Aufbau |
|---|---|---|
| `anleitung` | Eine konkrete Handlung | 1 Satz Ziel → nummerierte Schritte → optional Hinweis → optional „Ergebnis“ |
| `erklaerung` | Ein Begriff/Konzept („Was ist …?“, „Wie funktioniert …?“) | 2–6 kurze Absätze oder Aufzählung, keine Klickschritte |
| `referenz` | Nachschlagen: Rollen, Rechte, Felder, Grenzen | Tabelle oder Liste |
| `problemloesung` | Ein Symptom („Ich kann mich nicht anmelden“) | **Ursache → Lösung**-Paare als `###`-Abschnitte, häufigste Ursache zuerst |
| `einstieg` | Rollen-Einstieg („Erste Schritte als Lehrende“) | kurze Einleitung + Liste mit Links auf Einheiten |

## 3. Umfang

- **Ziel: 60–250 Wörter.** Maximal ca. 350. Wird es länger → in mehrere Einheiten aufteilen und über `related` verbinden.
- Höchstens **eine Aufgabe** pro Anleitung. „Raum erstellen, bearbeiten und löschen“ = drei Einheiten.
- Keine Einleitungsfloskeln („In diesem Artikel erfahren Sie …“). Direkt zum Punkt.
- Die Datei beginnt **nicht** mit einer `#`-Überschrift (der Titel kommt aus dem Frontmatter). Zwischenüberschriften mit `##`/`###` nur, wenn nötig.

## 4. Sprache

- **Ansprache:** Erwachsene (Lehrende, Schulleitung, Admins) werden **gesiezt**. **Du** gibt es nur in Einheiten, die offensichtlich ausschließlich Lernende betreffen (`audience: [lernende]`, z. B. Registrierung nach Alter, Start-Passwort von der Lehrkraft, Abgabe von Aufgaben). Betrifft ein Thema auch andere Nutzende (Videokonferenz, Anmeldung allgemein, Passwort-Tipps, Datenschutz), ist die Einheit **unpersönlich** formuliert, ohne direkte Anrede: Infinitiv oder Passiv („Auf **Audio starten** klicken.“, „Das Mikrofon lässt sich ausschalten.“). Bei gemischten Zielgruppen mit Lernenden gilt dasselbe. Im Zweifel unpersönlich schreiben, nicht duzen.
- **Einfache Sprache** (Richtwerte, kein Prüfsiegel): ein Gedanke pro Satz, Sätze möglichst unter 15 Wörtern, Verben statt Substantivierungen, Fachwörter erklären oder vermeiden, Abkürzungen ausschreiben, Aufzählungen und nummerierte Schritte statt langer Absätze. Gelesen werden die Einheiten auch von Menschen mit wenig Deutschkenntnissen. **Leichte Sprache** ist ein strengerer Standard und wird hier nicht beansprucht. Als grobe Orientierung dient der Lesbarkeitsindex LIX (Anzeige, kein Grenzwert): Stand Dezember 2026 liegt der Median bei 43, 64 von 319 Einheiten erreichen 50 oder mehr und sind vorrangig zu überarbeiten (siehe [OPEN_QUESTIONS.md](../../docs/help/OPEN_QUESTIONS.md)).
- **Quelle für Begriffe und Gendern ist das [Glossar im Confluence-Space SVSINT](https://fwu-de.atlassian.net/wiki/spaces/SVSINT/pages/1460568302/Glossar)** (mit dem FAR abgestimmt, Stand 26.11.2026). Es gilt vor dieser Datei. Kernpunkte: keine Genderzeichen (kein Doppelpunkt, Sternchen, Binnen-I, keine Schrägstrich-Formen), keine generischen Maskulina in neuen Texten; Reihenfolge: neutrale Partizipform (Lernende, Nutzende, Teilnehmende), Sachbezeichnung (Person, Mitglied), Umformulieren. Rollenbegriffe laut Glossar: **Lernbegleitung** (Plural Lernbegleitende) statt Lehrkraft und Lehrende, **Lernende** statt Schülerinnen und Schüler, **Admin** (Plural Admins), **Nutzende** statt Benutzer. Keine Abkürzung „SuS“. Das Glossar legt auch die UI-Begriffe fest (z. B. **Bereich** statt „Board“ im deutschen Text, **Raumberechtigung**, **Abgabefrist**). Ist die Oberfläche noch abweichend, gilt für den Text das Glossar; abweichende Oberflächen-Bezeichnungen in Klammern nennen, wo es beim Finden hilft.
- Kurze Sätze, aktiv, konkret. Ein Schritt = eine Handlung.
- **UI-Begriffe exakt wie in der Plattform** und **fett**: „Klicken Sie auf **Raum erstellen**.“ Die aktuellen Bezeichnungen stehen in der Sprachdatei des nuxt-client (`src/locales/de.ts`) – mit `grep` nachsehen. Bei Widerspruch gilt `de.ts`, nicht der alte Artikel.
- Keine Verweise auf Confluence, `docs.dbildungscloud.de`, Jira, Personen oder Autor:innen. Keine Datumsangaben wie „ab Sommer 2023“, außer sie sind dauerhaft relevant.
- Veraltete Begriffe ersetzen: „Kurse/Teams“ → in aktuellen Abläufen **Räume** (Kurse nur nennen, wo es um die Altansicht geht), „Lern-Store“ → **Medienregal**, „Themen“ in Räumen → **Bereiche**.

## 4a. Übersetzungen

Deutsch ist die Quelle. Übersetzungen liegen unter `content/help/i18n/<sprache>/` und enthalten **nur Texte**. Typ, Zielgruppe, Mandanten, Verknüpfungen, Reihenfolge und Abschnittsanker erbt die Einheit vom deutschen Original. Fehlt eine Übersetzung, zeigt der Hilfebereich den deutschen Text mit Hinweis (Rückfall). Die Oberflächentexte stehen in `src/locales/<sprache>.ts` (Schlüssel `pages.help.*` und `feature.help.*`).

| Datei | Inhalt |
|---|---|
| `units/<thema>/<id>.md` | Übersetzte Einheit (Frontmatter: `id`, `title`, `summary`, `keywords`, `steps_time`, `prerequisites`, `status`, `updated`, `source_hash`) |
| `topics.yml` | je Thema `title`, `description`, `teaser` |
| `home.yml` | je Gruppe der Startseite `title`, `description` |
| `ui-contexts.yml` | Name der Stelle in der App je Kontext |
| `guides/<id>.yml` | Texte des Problemlösers (gleiche Knoten, gleiche Zahl an Antworten; Ziele erbt er) |

**So übersetzen Sie eine Einheit**

1. Gerüst erzeugen: `npm run help:scaffold -- en <id>`. Es enthält den deutschen Text, die **festen Anker** `{#…}` an jeder Überschrift und den `source_hash`.
2. Text übersetzen. **Anker, `unit:`-Links, Bildpfade und `::: tenant`-Blöcke bleiben unverändert**, nur Linktexte und Alt-Texte werden übersetzt. Datei unter `content/i18n/<sprache>/units/<thema>/<id>.md` ablegen.
3. `npm run help:validate` prüft: gleiche Abschnitte und Anker wie das Original, gleiche Mandantenblöcke, gültige Links und Bilder.
4. Ändert sich das deutsche Original, meldet der Build „Quelle hat sich geändert“ und die Einheit zeigt den Hinweis „Übersetzung möglicherweise nicht aktuell“. Nach der Prüfung den neuen `source_hash` eintragen.
5. `status: entwurf` bleibt, bis eine Muttersprachlerin oder ein Muttersprachler fachlich geprüft hat.

**Regeln:** Begriffe für Oberfläche und Rollen wie in der Spalte „Englisch (EN)“ des [Glossar im Confluence-Space SVSINT](https://fwu-de.atlassian.net/wiki/spaces/SVSINT/pages/1460568302/Glossar) und im Schulcloud-Client (`src/locales/<sprache>.ts`), nicht frei übersetzen (z. B. *Room*, *Board*, *Task*, *Teacher*, *Student*). Bei Widerspruch gilt das Glossar. Englisch: „you“ oder „they“ statt „he/she“. Bezeichnungen, die der Client nicht kennt (Anmeldeseite, Videokonferenz), stehen in `OPEN_QUESTIONS.md` und sind bis zur Prüfung unverbindlich. Neutral formulieren (*teachers*, *students*, *users*). Keine Sie/du-Unterscheidung nötig.

## 5. Bausteine im Text

- **Schritte:** nummerierte Liste `1.` `2.` … Jeder Schritt beginnt mit dem Verb oder dem Ort („Öffnen Sie …“, „Klicken Sie im Raum auf …“).
- **Screenshots:** nur, wenn sie wirklich helfen und zum Schritt passen, direkt unter dem Schritt (eingerückt mit 3 Leerzeichen) oder nach der Liste:
  `![Beschreibender Alt-Text: was zu sehen ist](../../assets/img/<dateiname>)`
  Der Alt-Text beschreibt den Inhalt („Dialog „Raum erstellen“ mit Feldern für Name und Farbe“), **niemals** „Bild“ oder Dateiname. Bilder aus dem Quellartikel übernehmen, nur wenn sie den beschriebenen Schritt zeigen. Bildpfade aus Quellartikeln (`../../../assets/images/<datei>`) werden zu `../../assets/img/<datei>`.
- **Hinweis-Kästen** (GitHub-Syntax):
  ```
  > [!TIP]
  > Praktischer Tipp.

  > [!NOTE]
  > Wichtige Zusatzinfo, z. B. Voraussetzung oder Rolle.

  > [!WARNING]
  > Achtung: nicht rückgängig zu machen / Datenverlust.
  ```
- **Bundeslandspezifisches** innerhalb einer Einheit:
  ```
  ::: tenant brb
  Text, der nur in Brandenburg angezeigt wird.
  :::
  ```
  Ist die ganze Einheit landesspezifisch, stattdessen `tenants: [n21]` setzen.
- **Links auf andere Einheiten:** `[Mitglieder hinzufügen](unit:mitglieder-zu-einem-raum-hinzufuegen)` – immer per `unit:<id>`, nie per URL. Die Ziel-ID muss existieren oder im selben Arbeitspaket angelegt werden.
- **Links auf einen Abschnitt:** `[Passwort stimmt nicht](unit:ich-kann-mich-nicht-anmelden#passwort)`. Der Build prüft, ob es den Abschnitt gibt. Im Hilfebereich wird daraus `/help/articles/ich-kann-mich-nicht-anmelden#passwort`: Die Einheit öffnet sich und springt zum Abschnitt.
- **Feste Anker:** Jede `##`/`###`-Überschrift bekommt automatisch einen Anker aus ihrem Text. Wird ein Abschnitt verlinkt oder in der App eingeblendet, einen festen, kurzen Anker setzen: `### Das Passwort stimmt nicht {#passwort}`. Er bleibt gleich, auch wenn sich die Überschrift ändert.
- **Downloads:** `[Checkliste Schuljahreswechsel (PDF)](../../assets/docs/<dateiname>)`
- Tabellen in normaler Markdown-Syntax.

## 6. Status

- `entwurf` – neu geschrieben, fachlich noch nicht von der Redaktion geprüft (**Standard für alles, was KI erzeugt hat**).
- `geprueft` – von einem Menschen fachlich geprüft.

Veraltetes wird gelöscht, nicht archiviert. Der Hilfebereich übernimmt keine alten Confluence-Seiten und leitet keine alten Links um.

## 7. Prüfen

`npm run help:validate` prüft Schema, IDs, Themen, Kontexte, Links bis auf den Abschnitt, doppelte feste Anker, fehlende und ungenutzte Bilder/Dokumente, Wortanzahl und verbotene Begriffe. Fehler müssen behoben sein; Warnungen sollten.

## 8. Beispiel

```markdown
---
id: raum-erstellen
title: Einen Raum erstellen
type: anleitung
topic: raeume
audience: [lehrende]
tenants: [all]
summary: Legen Sie einen neuen Raum an, um mit einer Lerngruppe zu arbeiten.
keywords: [Raum anlegen, neuer Raum, Kurs erstellen, Klassenraum]
ui_contexts: [rooms, rooms-new]
related: [was-ist-ein-raum, mitglieder-zu-einem-raum-hinzufuegen, raum-bearbeiten]
order: 20
status: entwurf
updated: 2026-12-05
steps_time: 2 Min.
---

Ein Raum ist der gemeinsame Arbeitsort für Ihre Lerngruppe.

1. Klicken Sie in der Seitenleiste auf **Räume**.
2. Klicken Sie unten rechts auf **Raum erstellen** (Plus-Symbol).
3. Geben Sie einen **Namen** ein und wählen Sie optional eine **Farbe** und einen **Zeitraum**.
4. Klicken Sie auf **Speichern**.

Der Raum erscheint in Ihrer Raumübersicht. Sie sind automatisch **Raumbetreuung**.

> [!TIP]
> Als Nächstes können Sie [Mitglieder hinzufügen](unit:mitglieder-zu-einem-raum-hinzufuegen).
```

## 9. Kurztexte für die Kontexthilfe

Die Einheiten erscheinen auch direkt in der Plattform. Für ein kleines Fenster („Was ist das?“) braucht es einen kurzen, für sich verständlichen Text. Zwei Wege:

- **Kurztext aus dem Frontmatter:** `summary` ist ein Satz. Jede Einheit lässt sich mit `einheit#kurz` einblenden.
- **Markierter Absatz im Text:** Ein, zwei Sätze, die eine Funktion erklären, markieren Sie mit einem Namen:
  ```
  ::: kurz was-ist
  Ein **Raum** ist ein flexibles Arbeitsumfeld …
  :::
  ```
  Auf der Hilfeseite sieht man davon nichts. In der Plattform heißt das Ziel `was-ist-ein-raum#was-ist`. Höchstens ca. 300 Zeichen, ohne Bilder, Listen oder Tabellen (der Build warnt sonst). Erklär-Einheiten zu einer Funktion („Was ist …?“) sollten mit so einem Absatz beginnen.

## 10. Kontexthilfe: Hilfe an einer Stelle der Oberfläche

> Stand 12/2026: Die Kontexthilfe (Hilfepunkte, Seitenleiste) ist in diesem Branch **nicht im Client angebunden**; die Dateien `kontexte.yml` und `ui-contexts.yml` und die Kurztexte bleiben als Inhalt erhalten (docs/help-center.md). Die Beschreibung unten gilt, sobald die Kontexthilfe wieder eingebaut wird.

Die Entwicklung setzt einmal einen Hilfepunkt in den Code: `<HelpContext id="rooms.was-ist" label="Räume" />`. **Was dort erscheint, steht in `content/help/kontexte.yml`** und wird von Redaktion, Product Owner oder Projektmanagement gepflegt, ohne Code:

```yaml
rooms.was-ist: was-ist-ein-raum#was-ist        # markierter Kurztext → kleines Fenster
room.members.rollen: raumrollen-und-rechte     # ganze Einheit → Seitenleiste
room.members.rollen-kurz: raumrollen-und-rechte#kurz   # summary → kleines Fenster
rooms.erstellen: { ref: raum-erstellen, form: seitenleiste }
```

- Ziel: `einheit` (ganze Einheit), `einheit#anker` (Abschnitt `## … {#anker}` oder `::: kurz anker`), `einheit#kurz` (summary).
- Darstellung automatisch: Kurze Texte (bis ca. 300 Zeichen, ohne Bild, Liste, Tabelle) erscheinen in einem **kleinen Fenster**, alles mit Schritten, Bildern oder Listen in der **Seitenleiste**. Mit `form: fenster` oder `form: seitenleiste` lässt sich das festlegen.
- Gilt das Ziel in einer Instanz nicht oder ist die Funktion abgeschaltet, zeigt der Hilfepunkt nichts an.
- Zusätzlich gibt es die **Hilfe zu dieser Seite** (Fragezeichen in der Kopfzeile): Sie listet alle Einheiten, deren `ui_contexts` den Routennamen der Seite enthalten.
- Die ganze Kontexthilfe ist hinter `FEATURE_HELP_CONTEXT_ENABLED` (siehe docs/help-center.md).

## 11. Hilfe zu abschaltbaren Funktionen

Manche Funktionen sind je Instanz, Server oder Schule abschaltbar (Videokonferenz, Whiteboard, Raum kopieren …). Ihre Hilfe trägt in `content/help/features.yml` die Bedingung – für ein Thema, eine Einheit oder einen Abschnitt (`einheit#anker`):

```yaml
topics:
  videokonferenzen: [FEATURE_VIDEOCONFERENCE_ENABLED, school:videoconference]
units:
  raum-kopieren: [FEATURE_ROOM_COPY_ENABLED]
```

Ist die Funktion aus, verschwindet die Hilfe überall (Listen, Suche, Kontexthilfe). Bei Unsicherheit keinen Eintrag anlegen – dann bleibt die Hilfe sichtbar.
