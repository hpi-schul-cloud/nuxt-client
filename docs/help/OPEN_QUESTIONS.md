# Offene fachliche Fragen (aus der Umschreibung)

> Übernommen aus dem eigenständigen Prototyp (Repo `svs-help-rework`, Branch `main`). Was im Client anders umgesetzt ist, steht in [ADR 0004](../adr/0004-hilfebereich-aus-prototyp-kleine-einheiten.md).

Beim Umschreiben der Confluence-Artikel in Einheiten sind Widersprüche und Lücken aufgefallen. Sie betreffen die fachliche Prüfung (Status `entwurf` → `geprueft`).

## Übergreifend
- **Gegenderte UI-Begriffe:** Einige Bezeichnungen in der Plattform selbst (`de.ts`) sind gegendert, z. B. „Schüler:innen verwalten“, „Nutzer:innen registrieren“. Die Einheiten übernehmen sie fett als exakte UI-Bezeichnung. Die Plattformtexte sollten ebenfalls auf neutrale Begriffe umgestellt werden.
- **Altansichten Kurse/Teams:** Viele Quellen beschreiben noch Kurse oder Teams. Aktuelle Abläufe wurden auf Räume umgestellt. Wo es nur die Altansicht gibt, steht „(Altansicht)“ im Titel. Offen ist, wie lange die Altansichten dokumentiert werden.
- **Screenshots:** Bilder stammen aus der alten Dokumentation und zeigen teils ältere Oberflächen, z. B. „Kurse“, „Teams“ und „Lern-Store“ in der Seitenleiste. Für einige Einheiten fehlen passende Bilder.

## Rückmeldungen der Länder (Dezember 2026)
- **Glossar als Quelle:** Das [Glossar im Confluence-Space SVSINT](https://fwu-de.atlassian.net/wiki/spaces/SVSINT/pages/1460568302/Glossar) (FAR-abgestimmt) ist Quelle für Begriffe und Gendern (Redaktionsleitfaden, `AGENTS.md`). Am 10.12. sind die Einheiten umgestellt: Lernbegleitung/Lernbegleitende statt Lehrkraft und Lehrende, Lernende statt Schülerinnen und Schüler, kein „Board“ im deutschen Text. Bewusst unverändert: Oberflächen-Bezeichnungen in Fettdruck und Zitaten (z. B. **Schüler:innen verwalten**, **Lehrkräfte verwalten**), solange die Oberfläche sie so zeigt, sowie Bezeichnungen aus weBBschule. Offen: Anpassung der Oberfläche (`de.ts`), Prüfung der Grammatik der automatischen Ersetzung durch die Redaktion, Abgleich der Übersetzungen mit der EN-Spalte des Glossars.
- **Ansprache:** Du bleibt nur in Einheiten, die offensichtlich nur Lernende betreffen. Umgestellt auf unpersönlich: die sechs Einheiten `videokonferenzen/*` und `sicheres-passwort-satz-trick`. Offen: Ob `erste-anmeldung-lernende`, `registrierung-lernende` und `passwort-vergessen-lernende` (altersabhängig, Start-Passwort der Lehrkraft) ebenfalls unpersönlich werden sollen, und ob Einheiten wie `sicheres-passwort-satz-trick` und `videokonferenz-beitreten` künftig `audience: [alle]` tragen sollen.
- **Hilfe von außen:** Erreichbarkeit ohne Anmeldung ist für alle Hilfe-Routen im Client vorgesehen, aber nicht gegen ein echtes Backend geprüft. Einbetten in Schulportale: Server-Header und gegebenenfalls eine Darstellung ohne Seitenleiste mit DevOps/SRE klären. Offen auch: Ist `/help/contact` ohne Anmeldung erreichbar?
- **Abhängigkeiten:** Antwort an die Länder siehe [help-center.md](../help-center.md), Abschnitt Abhängigkeiten. Offen: Prüfung durch Entwicklung, DevOps und SRE, ob der Weg (Inhalte im Client-Paket, Release-Takt) passt, oder ob ein getrenntes Inhalts-Repo nötig ist.
- **Barrierefreiheit:** Abnahmekriterium und Checkliste in [BARRIEREFREIHEIT.md](BARRIEREFREIHEIT.md). Offen: axe in der CI einrichten, manuelle Tests, rechtliche Einordnung (BITV 2.0, EN 301 549), Wer prüft und wer unterschreibt.
- **Einfache Sprache:** Keine Einheit ist nach einem Standard geprüft. Offen: Soll es Einfache oder Leichte Sprache sein, ab welchem Wert warnt der Validator, welche Einheiten zuerst.
- **Idee Tipps & Tricks:** Siehe [help-center.md](../help-center.md). Offen: Wer schreibt und prüft didaktische Inhalte, wie viele Tipps, welche Funktionen zuerst.

## Übersetzungen (Englisch)
- Welche Sprachen braucht die Plattform in der Hilfe? Der Client bietet je Konfiguration `de`, `en`, `es` und `uk` an [bitte prüfen]; der Bedarf der Länder ist nicht geklärt.
- Wer prüft Übersetzungen fachlich (Muttersprache, Fachbegriffe), und wer setzt dort `geprueft`?
- Oberflächenbegriffe, die in `en.ts` des Clients **nicht** vorkommen und deshalb frei übersetzt sind: Anmeldeseite („Forgot password?“, „Reset password“) und Videokonferenz („With microphone“, „Listen only“, „Start audio“) stammen aus dem Legacy-Client bzw. aus BigBlueButton. Bitte gegen die englische Oberfläche prüfen.
- Das Feld **Name** beim Hinzufügen von Mitgliedern heißt im englischen Client teils „Name“, teils „Last Name“ [bitte prüfen].
- Screenshots zeigen die deutsche Oberfläche. Für andere Sprachen: Screenshots in der jeweiligen Sprache oder sprachneutral (SVG)?

## Anmelden & Konto
- Altersgrenze bei der Registrierung: Eine Quelle nennt die Stufen unter 14, 14–16 und ab 16 Jahren. Eine andere Quelle und `de.ts` kennen nur unter 16 und ab 16. Übernommen wurde 16; `erste-anmeldung-lernende` muss geprüft werden.
- Anmeldewege (LDAP, Landeslogin, Schulportale) werden in den Quellen nicht konkret beschrieben. `anmeldewege-ueberblick` ist deshalb allgemein gehalten.
- Problemlösungen: Teile beruhen auf allgemeinen Annahmen (Spam-Ordner, falsche E-Mail-Adresse, Groß-/Kleinschreibung).
- Erlaubte Sonderzeichen im Passwort: Die Kontoseite und die Registrierung in `de.ts` weichen voneinander ab (`&`).
- Mehrere Schaltflächen der Anmeldeseite stammen aus dem Legacy-Client und stehen nicht in `de.ts`.

## Räume
- Die Quellen sprechen von „Raumleitung“. Die Plattform kennt die Raumberechtigungen **Lesen, Bearbeiten, Verwalten, Besitzen**. Übernommen wurde `de.ts`.
- Einige Abläufe sind aus dem Code abgeleitet, nicht aus den Quellen: Archivieren/Wiederherstellen, Einladungslinks bearbeiten/löschen. Teilweise hängen sie an Feature-Flags.
- „Von Kursen und Teams zu Räumen“: Abschaltdatum, Übergangsphase und das Umwandeln von Teams fehlen in der Quelle.

## Bereiche & Inhalte
- Der Texteditor-Artikel beschreibt den klassischen Editor. Unklar ist, welche Funktionen der Text-Editor in Bereichskarten hat.
- Für die Elemente Link, Videokonferenz und externes Tool gibt es keine Schritt-Anleitungen in den Quellen.
- Die Whiteboard-Menüs (tldraw) sind nur über die Quelle und Bilder belegt.

## Videokonferenzen
- Unklar ist, wie das Videokonferenz-Element im Raum genau gestartet wird. Der Ort der Raum-Einstellung ist ebenfalls offen.
- Warteraum und externe Personen: Die Quellen beschreiben nur Teams. Ob das in Räumen genauso funktioniert, ist offen.
- Ports und Teilnehmerzahlen (ca. 80 stabil, 250 Limit) sind nicht gegen die aktuelle Konfiguration geprüft.

## Aufgaben, Dateien, Neuigkeiten
- Nextcloud und Termine werden über Teams erreicht. Wie der Zugang über Räume heute aussieht, ist offen.
- Mehrere Feldnamen der Aufgabenmaske ließen sich in `de.ts` nicht verifizieren.
- Merlin (Niedersachsen): Ob die Inhalte im Medienregal erscheinen, ist unklar.
- RSS-Feeds: Die Quelle sagt nicht, wo und von wem sie eingebunden werden.

## Schulverwaltung
- In der Rollentabelle für Kurse fehlen in der Quelle die Häkchen.
- Schuleinstellungen: Die Quelle nennt einen Lern-Store-Schalter, `de.ts` dagegen einen KI-Tutor.
- Einverständniserklärung: Unklar ist, was für die dBildungscloud genau gilt (Altersgrenzen je Land).
- Externe Tools: Der Hinweis „nur Bettermarks verfügbar“ wurde als veraltet weggelassen.

## Probleme & Support, Datenschutz & Plattform
- Die bekannten Fehler betreffen größtenteils Teams. Offen ist, ob sie noch auftreten.
- Die Helpdesk-Bedienelemente stehen nicht in `de.ts` (Legacy-Client). Empfänger „HPI“ ist veraltet.
- Kontaktseite (neu im Client, `/help/contact`):
  - Werden die Bereichswerte („Raueme“, „Sonstige“ …) im Support zum Verteilen der Tickets genutzt? Dann bleiben sie, sonst können sie zu den Themen der Hilfe passen.
  - Darf der Haken „Browser und Betriebssystem mitsenden“ vorausgewählt sein (war im alten Formular so)? Bitte mit dem Datenschutz klären.
  - Was sollen nicht angemeldete Nutzende tun, z. B. bei Anmeldeproblemen? Heute: Hinweis zum Anmelden. Möglich wäre zusätzlich die Kontaktadresse der Instanz (steht in der Fußzeile).
  - Die Einheit `support-kontaktieren` zeigt noch Bildschirmfotos des alten Formulars.
- Die Thüringen-FAQ hat den Stand April 2019 und muss inhaltlich aktualisiert werden.
- Informationen für Inhalteanbieter: enthalten Platzhalter, die Hinweise auf LTI 1.3 und die Kontaktadresse sind ungeprüft.
- Veranstaltungen: Konkrete Termine wurden bewusst nicht übernommen.
- Kurs-Export (Common Cartridge): Die drei Einheiten waren nur für die dBildungscloud gedacht und sind archiviert, weil die Instanz nicht mehr existiert. Bitte klären, ob der Export in den Landesinstanzen angeboten wird; dann reaktivieren.
