# 0001 – Hilfebereich als Markdown im Frontend statt Confluence-iframe

- **Status:** vorgeschlagen (Prototyp auf Branch `claude/schulcloud-help-migration-irxj4s`)
- **Datum:** 2026-12-04
- **Weiterführend:** [docs/help-center.md](../help-center.md) (Architektur, Messwerte), [content/help/README.md](../../content/help/README.md) (Autorenleitfaden)

## Kontext

Die Hilfe der Schulcloud ist bisher ein Confluence-Bereich (`SCDOK` auf `https://docs.dbildungscloud.de`). Der Legacy-Client (`schulcloud-client`) listet die Artikel aus `helpers/content/tutorials.json` (2 Themen, 18 Kategorien, 54 Seiten-IDs) und zeigt jeden Artikel unter `/help/confluence/:id` als iframe (`/pages/viewpage.action?pageId=<id>&frameable=true`).

Probleme damit:

- keine Suche über die Inhalte im Produkt, keine Filterung nach Rolle
- keine Wiederverwendung einzelner Abschnitte als Kontexthilfe an der passenden Stelle in der Oberfläche
- Abhängigkeit von einem Confluence-Server, der abgelöst werden soll; iframe passt optisch und technisch (Theme, Dark Mode, Barrierefreiheit) nicht zum Client
- Inhalte sind als Confluence-HTML mit Makros schlecht als Grundlage für KI (RAG, Assistent) nutzbar

Anforderungen: modular und gut pflegbar, durchsuchbar, Teile als Kontexthilfe wiederverwendbar, später als KI-Grundlage nutzbar.

## Entscheidung

1. **Markdown mit YAML-Frontmatter als Inhaltsschicht**, nicht Vue-Komponenten und nicht i18n-Dateien. Ablage: `content/help/<sprache>/<kategorie>/<artikel>.md`, Kategorien in `_categories.yml`, wiederverwendbare Textbausteine in `_snippets/`, Bilder in `assets/`.
   - Frontmatter: `title`, `description`, `category`, `roles` (`teacher`/`student`/`administrator`), `tags`, `context`, `order`, `updated`, `status`, `translation`, `source`.
   - Artikel werden an `##`/`###` in **Abschnitte mit stabilen Ankern** zerlegt (deutsche Slugs, `ä` → `ae`; explizit mit `{#id}`). Abschnitte sind die Einheit für Suche, Kontexthilfe und KI-Chunks.
   - Hinweisboxen als GitHub-Callouts (`> [!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`).
2. **Verarbeitung zur Build-Zeit durch ein Vite-Plugin** (`config/vite/help-content-plugin.ts`, Kern in `config/help-content/help-content.mjs`). Bilder laufen über Vites Asset-Pipeline (Hash im Dateinamen) und bekommen `width`/`height` aus dem Dateikopf, damit `loading="lazy"` greift und nichts springt. Ein Validator prüft Links, Anker, Kontext-Schlüssel, Kategorien und fehlende Dateien. Er läuft im Dev-Server, per `npm run help:validate` (alle Sprachen) und in den Unit-Tests.
   - **Inkrementelles Laden**, damit mehrere Sprachen und viele Artikel die Ladezeit nicht belasten. Jede Stufe ist ein eigener Chunk und wird erst bei Bedarf geladen:

     | Modul | Inhalt | geladen, wenn … |
     | --- | --- | --- |
     | `virtual:help-content` | Liste der Sprachen | Hilfe oder Kontexthilfe gebraucht wird |
     | `virtual:help-content/<sprache>` | Kategorien, Titel, Abschnitte, Kontext-Schlüssel | Hilfe geöffnet wird oder ein Kontexthilfe-Knopf erscheint (nur die Sprache des Nutzers, Fallback `de`) |
     | `virtual:help-content/<sprache>/search` | Klartext aller Abschnitte | jemand sucht (oder das Suchfeld fokussiert) |
     | `virtual:help-content/<sprache>/article/<id>` | HTML eines Artikels, importiert nur dessen Bilder | der Artikel oder die Kontexthilfe angezeigt wird |

     **Fallback pro Artikel:** Fehlt ein Artikel (oder eine Kategorie) in einer Sprache, enthält deren Index die deutsche Fassung mit `fallbackLocale: "de"`; geladen wird dabei der Chunk der deutschen Fassung, nichts wird doppelt gebaut. Die Oberfläche zeigt einen Hinweis und setzt `lang="de"` für Screenreader. Kontext-Schlüssel der Übersetzung haben Vorrang. Automatische Übersetzungen werden mit `translation: machine` im Frontmatter gekennzeichnet und in der Oberfläche mit einem Hinweis angezeigt; der Validator warnt, wenn die deutsche Fassung neuer ist als die Übersetzung. Der Validator akzeptiert Links auf nur deutsch vorhandene Artikel und warnt, wenn ein deutscher Artikel auf einen Anker verlinkt, den die Übersetzung nicht hat.

     Abschnitte für die Kontexthilfe werden im Browser aus dem Artikel-HTML geschnitten (`extractSectionHtml`), damit der Text nicht doppelt ausgeliefert wird.
3. **Clientseitige Volltextsuche mit MiniSearch** pro Abschnitt, mit Umlaut-Normalisierung, Präfix- und Tippfehlersuche (`src/modules/data/help/help-search.ts`).
4. **Kontexthilfe über Kontext-Schlüssel**: Der Code verweist auf fachliche Schlüssel (z. B. `rooms.overview`, `room.members.roles`), das Frontmatter ordnet sie einem Abschnitt zu. Komponenten: `HelpContextButton` (Dialog), `HelpSnippet` (inline), `useHelpContext`. So können Inhalte umziehen, ohne dass Code angepasst wird.
5. **Rendering sicher über DOMPurify** mit eigener Konfiguration `helpContent` (`src/modules/feature/render-html/config.ts`), auch wenn die Inhalte aus dem eigenen Repo kommen.
6. **Migration per Skript statt von Hand**: `npm run help:fetch` lädt Seiten und Anhänge über die öffentlich lesbare Confluence-REST-API (`/rest/api/content/<id>?expand=body.export_view,version,ancestors`); `npm run help:import` wandelt das (oder einen Confluence-HTML-Export) in Markdown um. Dabei werden Makros, Kurzlinks `/x/<code>`, Seitenlinks und Anker aufgelöst. Importierte Artikel tragen `status: importiert`, bis sie redaktionell geprüft sind.
7. **KI-Export** `npm run help:export-ai`: `help-chunks.jsonl` (ein Abschnitt pro Zeile, mit URL, Rollen, Tags), `llms.txt`, `llms-full.txt`.
8. **Bilder werden optimiert eingecheckt** (`config/help-content/images.mjs`; `npm run help:optimize-images` für Bestand, `--optimize-images` beim Import). Pro Bild werden mehrere Varianten erzeugt und die kleinste behalten (Breite max. 1200 px, pngquant, WebP q80; GIF über gifsicle lossy).
9. **Screenshots dürfen als themebares SVG nachgebaut werden** (`*.theme.svg`). Sie werden zur Build-Zeit inline ins HTML gesetzt und nutzen CSS-Klassen `help-svg-*`, die auf die Vuetify-Theme-Variablen zeigen. Damit passen sie sich Theme und Dark Mode an.

Die Inhalte liegen im Prototyp im Frontend-Repo (Variante A unten). **Zielbild ist Variante C**: ein eigenes Content-Repo, das ein statisches Artefakt baut.

## Betrachtete Alternativen

| Alternative | Warum nicht (jetzt) |
| --- | --- |
| iframe beibehalten | löst keine der Anforderungen; Confluence soll weg |
| Inhalte direkt als Vue-Komponenten | Redaktion ohne Entwicklerwissen kaum möglich, schlecht durchsuchbar, nicht als KI-Quelle exportierbar |
| Inhalte in den i18n-Dateien | für lange, bebilderte Texte ungeeignet, keine Struktur pro Abschnitt |
| Headless CMS als Laufzeitquelle | zusätzlicher Dienst und Betrieb; Markdown in Git bietet Review, Historie und CI-Prüfung ohne neue Infrastruktur. Ein Git-basiertes CMS (z. B. Decap) kann später als Editor davorgesetzt werden |
| Laufzeit-Parsing von Markdown im Browser | mehr Bundle, Fehler erst zur Laufzeit; Build-Zeit-Verarbeitung validiert früh |
| B: Git-Submodule für Inhalte | „nur bauen, wenn sich etwas ändert“ bringt nichts, weil der Build durch die Hilfe nicht langsamer wird; Inhaltsänderungen bräuchten weiterhin ein Frontend-Release, dazu Submodule-Pflege |
| C: eigenes Content-Repo mit statischem Artefakt | **empfohlenes Zielbild**, im Prototyp noch nicht umgesetzt (siehe Konsequenzen) |

## Konsequenzen

**Positiv**

- Hilfe ist durchsuchbar, nach Rolle filterbar und an beliebiger Stelle als Kontexthilfe einbettbar.
- Inhalte sind reviewbar (PRs), versioniert und durch CI geprüft. Ein kaputter Link oder Kontext-Schlüssel lässt die Tests fehlschlagen.
- Dieselbe Quelle versorgt Hilfe-Seite, Kontexthilfe und KI-Export.
- Die Frontend-Teile hängen nur am Loader `src/modules/data/help/help-content.loader.ts`. Für Variante C wird dort `import("virtual:help-content")` durch `fetch("/help-content/<sprache>/index.json")` ersetzt; Store, Suche, Seiten und Kontexthilfe bleiben gleich.

**Negativ / Risiken**

- Solange die Inhalte im Frontend-Repo liegen, braucht jede Textkorrektur ein Frontend-Release, und Bilder wachsen in Repo-Historie und Docker-Image.
- Kontext-Schlüssel sind ein Vertrag zwischen Code und Inhalt. Heute sichert ein Unit-Test die verwendeten Schlüssel ab; bei Variante C muss die Content-CI diese Liste prüfen.
- Importierte Inhalte sind teilweise veraltet (alte Screenshots, „Teams“) und brauchen redaktionelle Nacharbeit (Alternativtexte, Rollen, Tags).
- Themebare SVGs sind Handarbeit und müssen bei UI-Änderungen nachgezogen werden.

## Messwerte (Dezember 2026)

- **Build-Zeit** (`vite build`): ohne Hilfe 27,1 s; 11 Artikel 26,4 s; alle 53 Artikel mit Originalbildern 27,2 s. Das Parsen aller Artikel dauert ca. 150 ms. Die Build-Zeit ist kein Kriterium; relevant sind Größe von `dist/`, Image und Repo.
- **Confluence-Bestand:** 53 von 54 Seiten abrufbar, 332 Bilder, 18,9 MB.
- **Bilder** (Stichprobe: 118 PNG-Screenshots, 4,2 MB):

  | Maßnahme                              | Ersparnis                                      |
  | ------------------------------------- | ---------------------------------------------- |
  | nur Metadaten entfernen (`-strip`)    | ca. 0 % (die Dateien enthalten kaum Metadaten) |
  | WebP Qualität 80                      | −54 %                                          |
  | pngquant (Palette, Qualität 70–90)    | −63 %                                          |
  | kleinste Variante je Bild (umgesetzt) | −71 %                                          |

  Animierte GIFs (7,7 MB): gifsicle lossy −49 % (bleibt GIF, keine Frontend-Änderung nötig); als MP4 wären es −88 %, das bräuchte aber `<video>`-Unterstützung im Renderer. Animiertes WebP war größer als das GIF. Die 11 importierten Artikel brauchen nach Optimierung 5,6 MB statt 8,4 MB.

- **Ladegrößen** (11 Artikel, gzip): Index 3,7 KB, Suchtexte 15 KB, ein Artikel 0,6–9 KB. Vorher wurden beim Öffnen der Hilfe alle Texte auf einmal geladen (29 KB, hochgerechnet auf 53 Artikel ca. 140 KB pro Sprache). Bilder eines Artikels werden erst beim Scrollen geladen.
- **Themebares SVG:** Der Screenshot „Räume erstellen“ als SVG ist 3 KB groß (PNG original 12 KB, optimiert 4,8 KB). Der Gewinn liegt nicht in der Größe, sondern darin, dass sich das Bild Primärfarbe, Dark Mode und Zoom anpasst und Texte darin übersetzbar sind.

## Konventionen für themebare SVGs

- Dateiname endet auf `.theme.svg`, Einbindung wie ein normales Bild mit **Alternativtext** (`![Beschreibung](../assets/…/name.theme.svg)`). Der Alternativtext wird zu `aria-label`.
- Zur Build-Zeit inline eingesetzt, weil ein SVG in `<img>` keine CSS-Variablen der Seite erbt.
- Farben nur über Klassen, nicht über feste Werte: `help-svg-surface`, `-fg`, `-line`, `-primary`, `-primary-tint`, `-on-primary`, `-annotation`, `-annotation-fill`. Die Klassen sind in `src/modules/feature/help/HelpArticleContent.vue` definiert und nutzen `--v-theme-*`.
- Icons aus `@mdi/js` übernehmen, damit sie zu den echten UI-Icons passen.
- Erlaubte Elemente und Attribute stehen in der DOMPurify-Konfiguration `helpContent`. Kein `<script>`, keine `style`-Attribute, keine externen Referenzen.
- Lohnt sich vor allem für Bilder, die oft gezeigt werden, wenig Details haben und deren Oberfläche stabil ist (Navigation, zentrale Schaltflächen). Komplexe Screenshots bleiben Rasterbilder.

## Hinweise für Agenten

- Einstieg: `config/help-content/help-content.mjs` (Parser, Validator), `config/vite/help-content-plugin.ts`, `src/modules/data/help/` (Store, Suche, Loader), `src/modules/feature/help/` (Kontexthilfe), `src/modules/page/help/` (Seiten).
- Nach Inhaltsänderungen `npm run help:validate` und `npx vitest run config/help-content src/modules/data/help` ausführen.
- Neue Kontext-Schlüssel: im Frontmatter des Artikels unter `context:` einem Abschnittsanker zuordnen und in der Komponente `<HelpContextButton help-ref="…" />` verwenden.
- Der Confluence-Abruf braucht Netzwerkzugriff auf `docs.dbildungscloud.de`; Node braucht hinter einem Proxy `NODE_USE_ENV_PROXY=1`.
- Die Original-Beispielartikel aus der ersten Prototyp-Phase liegen als Test-Fixtures unter `config/help-content/__fixtures__/content`.
