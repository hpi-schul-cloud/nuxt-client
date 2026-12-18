# Gestaltungsentscheidungen

> Übernommen aus dem eigenständigen Prototyp (Repo `svs-help-rework`, Branch `main`). Was im Client anders umgesetzt ist, steht in [ADR 0004](../adr/0004-hilfebereich-aus-prototyp-kleine-einheiten.md).

Jedes Element des Hilfebereichs muss eine konkrete Aufgabe für Nutzende erfüllen. Diese Datei hält fest, **warum** etwas da ist – und was bewusst weggelassen wurde.
Stand: 05.12.2026, dritte Fassung der Startseite.

## Grundannahmen über die Besuchenden

1. **Die meisten kommen mit einer konkreten Frage** („Wie lege ich einen Raum an?“). → Die Suche ist die Hauptaktion.
2. **Ein großer Teil kommt mit einem Problem**, oft ohne angemeldet zu sein (Anmeldung, Passwort, Einladungslink). Diese Menschen sind unter Druck und suchen nicht nach Themen, sondern nach einem Ausweg. → Eigener, klar erkennbarer Einstieg für Probleme.
3. **Wenige stöbern** (neu an der Schule, neue Rolle). → Themen- und Rollenzugang, aber nachgeordnet.
4. **Die Rollen haben fast keine gemeinsamen Aufgaben.** Lernende geben Aufgaben ab, Admins importieren Nutzende. → Die Rolle ist der stärkste Filter für Relevanz.

## Startseite

| Element | Zweck | Bewusst so, weil … |
|---|---|---|
| **Große Suche, zentriert** | Hauptaktion für Annahme 1 | Eine einzige, eindeutige erste Aktion. Zentriert, weil es auf der Seite nur diese eine Hauptaktion gibt (bewährtes Muster von Hilfe-Centern). |
| **Rollenwahl direkt unter der Suche** („Hilfe für: Alle · Lernende · Lehrende · Schulleitung · Admins“) | Personalisierung (Annahme 4) | Sie verändert *sichtbar* Suchreihenfolge, „Häufig gesucht“ und Themenlisten. Darum steht sie neben dem, was sie beeinflusst, und zeigt ihren Zustand immer an. Standard ist „Alle“: niemand muss sich festlegen. |
| **„Häufig gesucht“ als Chips** | Abkürzung für die häufigsten Anliegen (80/20) | Chips statt Textlinks: große Klickflächen, auch auf dem Handy (≥ 44 px). Fünf Stück, mehr wären eine zweite Navigation. Ist eine Rolle gewählt, steht „Erste Schritte für …“ vorne – so ist der Einstieg für Neue da, ohne eigenen Block. |
| **Themen in drei Gruppen nach Absicht** (Konto & Hilfe · Unterricht & Zusammenarbeit · Schule verwalten) | Orientierung beim Stöbern (Annahme 3) | Die Gruppen entsprechen den Rollen: Admins sehen sofort „ihre“ Spalte, Lehrende und Lernende „Unterricht“. Jedes Thema hat eine **Kurzbeschreibung**, weil Titel allein nicht verraten, wo z. B. „Einladungslink“ steckt (Informationsduft). |
| **Band „Etwas klappt nicht?“ mit drei Problemlösern** | Eigener Weg für Annahme 2 | Problemlöser fragen nach dem Symptom statt nach dem Thema – das passt zur Lage von Menschen mit Problem. Farbig abgesetzt, weil es ein anderer Modus ist. Der Kontakt steht **danach**: erst Selbsthilfe, dann Support (entlastet den Support, ohne ihn zu verstecken). |

### Was im ersten Prototyp zu viel war – und warum es raus ist

| Entfernt | Grund |
|---|---|
| Illustration neben der Suche | Rein dekorativ, schob die Suche aus der Mitte. |
| Sechs große Kacheln „Häufige Anliegen“ | Doppelte Navigation neben der Suche; die Kurztexte machten die Seite lang. Ersetzt durch fünf Chips. |
| Liste einzelner Problemlösungen *und* Problemlöser | Zwei Wege zum selben Ziel. Die Problemlöser führen ohnehin zu diesen Einheiten. |
| Eigene „Erste Schritte“-Liste | Brauchen nur Neue; jetzt der erste Chip, sobald eine Rolle gewählt ist. |
| Separate Kontakt-Box | In das Problem-Band integriert (richtige Reihenfolge: Selbsthilfe → Kontakt). |

### Was in der zweiten Fassung ungeprüft übernommen war – und korrigiert ist

| Übernommen | Problem | Jetzt |
|---|---|---|
| Rollen-Avatare als eigener, großer Block „Erste Schritte“ | Belegte den zweitwichtigsten Platz für eine Funktion, die nur Neue brauchen. Das Klicken setzte die Rolle **unsichtbar** als Nebenwirkung. | Sichtbare Rollenwahl unter der Suche; Einstieg als Chip. |
| Zentrierte Überschriften mit durchgehender Linie | Dekoration der alten Seite; trennt schwach und kostet Höhe. Zentrierter Text ist schlechter zu überfliegen. | Linksbündige Überschriften, Abstand statt Linien. |
| Zwölf gleichrangige Themenzeilen ohne Beschreibung | Keine Gewichtung, kein Hinweis, was sich hinter einem Thema verbirgt. | Drei Gruppen mit Kurzbeschreibungen. |
| Probleme nur als Textzeile am Seitenende | Der häufigste Notfall-Weg war kaum sichtbar. | Eigenes Band mit drei Problemlösern. |
| Zweispaltige Liste in Themenseiten | Bei Aufgabenlisten ist die Lesereihenfolge (zeilen- oder spaltenweise?) unklar. | Eine Spalte plus Filterfeld im Thema. |

## Kopfzeile

| Entscheidung | Grund |
|---|---|
| **Suchfeld in der Kopfzeile auf allen Unterseiten** | Wer tief in einer Anleitung steckt und etwas anderes braucht, soll nicht erst zur Startseite zurück. (Fehlte im ersten Prototyp.) |
| **Prototyp-Werkzeuge (Instanz, In-App-Demo, Konzept) in eigener Leiste** | Sie gehören nicht zum Produkt. Gemischt mit der Navigation wirkten sie wie Funktionen für Nutzende. |
| „Problem lösen“ aus der Hauptnavigation entfernt | Führte nur zu einem einzigen Problemlöser; der Weg steht jetzt auf der Startseite und in den Themen. |

## Themenseite

| Entscheidung | Grund |
|---|---|
| Gruppierung nach Art (Verstehen · Schritt für Schritt · Nachschlagen · Probleme lösen) | Entspricht der Absicht: erst verstehen, dann tun, bei Bedarf nachschlagen oder Fehler lösen. |
| **Filterfeld im Thema** | Große Themen haben über 20 Anleitungen; Filtern ist schneller als Scrollen. |
| Dieselbe Rollenwahl wie auf der Startseite | Ein Bedienelement, ein Verhalten – die Wahl gilt überall. |
| Eine Spalte, Titel + eine Zeile Kurztext | Eindeutige Lesereihenfolge, gut zu überfliegen. |

## Einzelne Hilfe-Einheit

| Entscheidung | Grund |
|---|---|
| Kurztext als Einleitung unter dem Titel | Beantwortet „Bin ich hier richtig?“ in einem Satz. |
| Art, Zielgruppe und Dauer als **eine Textzeile** statt mehrerer Chips | Gleiche Information, weniger visuelles Gewicht. |
| Themen-Navigation links (nur Desktop) | Orientierung: Wo bin ich, was gibt es noch hierzu? |
| **„Vorherige/Nächste“ entfernt** | Einheiten sind keine Kapitel; eine Reihenfolge, die es nicht gibt, verwirrt. |
| „Weiterführend“: **eine** Liste statt zwei | Redaktionelle Querverweise zuerst, automatisch ähnliche Einheiten füllen auf (max. 4). |
| **„Support kontaktieren“ und „Link kopieren“ am Ende jeder Einheit** | Ausweg ohne Umweg; der Bezug zur Einheit geht mit. |
| ~~„Hat Ihnen das geholfen?“~~ (entfernt 12/2026) | Die Antworten gingen nirgends hin, solange die Plattform nicht trackt. Wieder aufnehmen, wenn es ein Ziel für die Ereignisse gibt. |
| ~~„Für die Redaktion“ eingeklappt~~ (entfernt 12/2026) | War nur für den Pitch gedacht; auf Wunsch des Product Owners entfernt. ID, Status und Anker stehen weiter in der Markdown-Datei. |

## Kontexthilfe (entfernt)

| Entscheidung | Grund |
|---|---|
| **Hilfepunkte, Seitenleiste und „Hilfe zu dieser Seite“ aus dem Branch genommen** (12/2026) | Offen, wann und von wem das Feature weiterverfolgt wird. Der Branch bleibt kleiner und berührt keine fremden Seiten (Räume, Layout). Der Inhalt (`kontexte.yml`, Kurztexte) bleibt erhalten; der Code ist im lokalen Zweig `svsdev-676-hilfebereich-mit-kontexthilfe` bzw. Commit `dee1d3223` gesichert. |

## Kontaktseite

Ersetzt das Formular des alten Clients unter `/help/contact`. Der Abschnitt „Ist das Problem bereits bekannt?“ mit der eingebetteten Confluence-Liste entfällt. Gesendet wird an dieselbe Server-Schnittstelle wie bisher (`POST /v3/helpdesk/problem` bzw. `/wish`, mit Anhängen).

| Entscheidung | Grund |
|---|---|
| **Drei nummerierte Schritte** (Worum geht es? → Beschreiben → Absenden), Schritt 2 und 3 erst nach der Wahl | Wer die Seite öffnet, muss nur eine Frage beantworten. Die Felder passen danach genau zur Art (Problem oder Idee). |
| **Passende Hilfen beim Schreiben** (bis zu drei Einheiten, aus der Hilfesuche) | Ersetzt die Confluence-Liste „Bekannte Fehler“ durch eigene Inhalte. Selbsthilfe kommt im Moment des Problems, ohne den Weg zum Support zu versperren. Öffnet in neuem Tab, der Entwurf bleibt. |
| **Leitfragen statt eines leeren Feldes** (Ziel, was passiert ist, seit wann) | Der Support bekommt die Angaben, nach denen er sonst zurückfragt. Nur „Was ist passiert?“ ist Pflicht. Die Antworten gehen zusammengefasst in die bisherige Problembeschreibung. |
| **Idee als „Als … möchte ich …, um …“** | Entspricht den Feldern des Servers. Die Rolle ist aus der Anmeldung vorausgefüllt (Begriffe laut Glossar). |
| **Bezug auf die zuletzt gelesene Einheit** (`?from=<id>`) | Wer aus einer Einheit kommt, muss nichts erklären: „Etwas funktioniert nicht“ und Bereich vorausgewählt, Einheit in der Nachricht genannt. Der Hinweis steht über Schritt 1, damit er sofort sichtbar ist, und lässt sich entfernen. |
| **Offen zeigen, was mitgeht** („Erkannt: Chrome 131 · Windows 10/11 · Computer“) | Der Server liest Browser und Betriebssystem nur mit Zustimmung aus. Die Anzeige macht sichtbar, worum es geht. Haken vorausgewählt wie bisher [bitte prüfen: Datenschutz]. |
| **Bereiche als Auswahl-Chips, Werte wie im alten Formular** | Der Support erhält dieselben Werte im Ticket („Problembereich“). Angezeigt werden verständliche Namen (z. B. „Anmeldung“ statt „Authentifizierung“). |
| **Seite öffentlich, Senden nur angemeldet** | Die Server-Schnittstelle verlangt eine Anmeldung. Ohne Anmeldung sind Selbsthilfe und Entwurf trotzdem möglich; der Entwurf bleibt in der Sitzung und ist nach dem Anmelden wieder da (Anhänge ausgenommen). |
| **Unpersönliche Ansprache** | Die Seite nutzen alle Rollen, auch Lernende (Regel aus `content/help/README.md`). |

## Gestaltung

- **Weißer Grund, CD des nuxt-client** (PT Sans, Primärfarbe je Instanz): Die Inhalte erscheinen später auch *in* der Plattform – sie sollen dort nicht fremd wirken.
- **Wenig Rahmen, viel Abstand**: Gliederung über Abstand und Überschriften statt über Kästen.
- **Farbe nur mit Bedeutung**: Primärfarbe für Interaktives, getönte Fläche nur für das Problem-Band (anderer Modus).
- **Barrierefreiheit**: Tastaturbedienung, sichtbarer Fokus, Klickflächen ≥ 44 px, aussagekräftige Alt-Texte, keine Information nur über Farbe.

## Architektur: Übernahmen aus dem Entwurf im svs-nuxt-client (Dezember 2026)

Parallel entstand im Repository `FWU-DE/svs-nuxt-client` ein Entwurf direkt im Client (Branch `claude/schulcloud-help-migration-irxj4s`, Jan). Übernommen wurden seine technischen Stärken; Inhalts- und Nutzermodell bleiben die des Prototyps. Alte Confluence-Inhalte wurden dabei vollständig entfernt.

| Entscheidung | Dafür | Dagegen | Abwägung |
|---|---|---|---|
| **Keine Confluence-Inhalte mehr**: 29 archivierte Einheiten, Import-Skript, Seiten-IDs (`sources`) und Weiterleitungen gelöscht, 83 ungenutzte Dateien entfernt | Klarer Neustart, kleineres Repository, keine Pflege von Altlasten | Alte Lesezeichen und Links aus Mails landen ins Leere | Gewollt: Der Hilfebereich startet neu. Alte Adressen zeigen „Seite nicht gefunden“ mit Weg zur Startseite. |
| **Feste Abschnittsanker** `### Titel {#anker}` und Deep-Links `#einheit--abschnitt` | Verweise, Kontexthilfe und KI-Quellen bleiben gültig, wenn Überschriften sich ändern; Suche springt direkt zum Abschnitt | Eine Regel mehr für die Redaktion | Automatische Anker bleiben Standard; feste nur dort, wo verlinkt oder eingeblendet wird. Trenner `--`, weil IDs keine doppelten Bindestriche haben und geteilte Artefakt-Links nur Buchstaben, Ziffern und Bindestriche im Hash weitergeben; im Client werden es echte Routen. |
| **Linkprüfung bis auf den Abschnitt** und Warnung bei ungenutzten Dateien | Kaputte Verweise fallen beim Build auf; Repository bleibt schlank | – | Klarer Gewinn. |
| **Gestuftes Laden**: Index sofort, Suchtexte bei Fokus oder erster Suche, HTML je Thema beim Öffnen | Hauptbundle von 1,16 MB auf 0,67 MB; eingebettet in den Client belastet die Hilfe die Plattform kaum | Kurzer Ladezustand bei der ersten Suche; etwas mehr Code | Pakete je Thema statt je Einheit: wenige Dateien, trotzdem kleiner Start. |
| **Bildmaße** (`width`/`height`) plus `loading="lazy"` und `decoding="async"` | Kein Springen der Seite beim Nachladen | – | Klarer Gewinn. Breite bleibt 1400 px (scharf auf hochauflösenden Displays); Jans Entwurf nutzt 1200 px. |
| **DOMPurify** vor jeder HTML-Ausgabe, Voraussetzungen zur Build-Zeit gerendert | Zweite Sicherung, wie im nuxt-client vorgeschrieben; ersetzt ein Regex-`v-html` | Eine Abhängigkeit mehr | Markdown bleibt ohne Roh-HTML (`html: false`), DOMPurify kommt zusätzlich dazu. |
| **KI-Export** (`npm run export-ai`: Abschnitte als JSONL, `llms.txt`, `llms-full.txt`) | Grundlage für Assistent oder Chat mit Quellenlinks (F5), ohne zweite Pflege | Noch kein Abnehmer | Kostet nichts im Betrieb, wird erst auf Befehl erzeugt. |
| **Suche normalisiert auch „ae/oe/ue“** und liefert den passenden Abschnitt | „raeume“ findet „Räume“; Treffer führen direkt zur Stelle | Seltene Fehltreffer bei Wörtern mit echtem „ue“ | Gleiche Regel für Index und Anfrage, daher unkritisch. |
| **Messkonzept mit Ereignis-Vertrag** (`help-telemetry.ts`, `docs/help/MESSKONZEPT.md`) | Wirkung belegbar; zeigt der Entwicklung, was gemessen werden muss | Plattform trackt heute nicht | Im Prototyp nur in der Sitzung sichtbar (Konzeptseite). |
| **Mehrsprachigkeit** (Deutsch + Englisch): Übersetzungen als **Overlay** unter `content/i18n/<sprache>/`, Rückfall auf Deutsch, Sprachwahl im Benutzermenü (Initialen → Sprache) wie im Client | Hilfe für Nutzende, die kein Deutsch lesen (Lernende, Eltern, Lehrkräfte); Sprache lässt sich schrittweise ausbauen, ohne dass etwas fehlt; Anker, Typ, Rollen, Mandanten und Verknüpfungen werden nicht doppelt gepflegt | Zweite Fassung jedes Textes muss gepflegt werden; Qualität hängt an Muttersprachlern; Screenshots bleiben deutsch | Overlay statt Kopie der ganzen Einheit: nur Texte, der Build erzwingt dieselben Abschnitte und Anker und meldet veraltete Übersetzungen (`source_hash`). Sprache und Rückfall werden gemessen (`locale`, `lang`). Im Client würde die vorhandene Sprachwahl (`useAppStore().locale`) die Auswahl ersetzen. |

**Bewusst nicht übernommen:** Confluence-Abruf und -Import, Weiterleitungen alter Seiten-IDs, Inhalte im Frontend-Repository als Dauerlösung. **Noch nicht übernommen, aber sinnvoll:** wiederverwendbare Textbausteine, themebare SVG-Screenshots. Siehe `docs/INTEGRATION_PLAN.md`.

**Korrigiert:** Der Link „Auf dieser Seite“ (Inhaltsverzeichnis) und das Schließen der Suchvorschläge nutzten im Template `document` bzw. `setTimeout`, die Vue dort nicht bereitstellt. Beides läuft jetzt über Funktionen im Script. Das Aktualisierungsdatum wurde als langer Datumstext ausgegeben und ist jetzt JJJJ-MM-TT.
