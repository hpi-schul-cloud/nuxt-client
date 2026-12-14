import {
	buildIndex,
	buildSearchTexts,
	loadHelpContent,
	readKnownFeatureNames,
	renderUnit,
	slugify,
	splitTenantText,
	toText,
} from "./help-content.mjs";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const unit = (fm: Record<string, unknown>, body: string) =>
	`---\n${Object.entries({
		type: "anleitung",
		topic: "raeume",
		audience: "[lehrende]",
		tenants: "[all]",
		summary: "Ein Satz, der die Einheit kurz beschreibt.",
		status: "entwurf",
		updated: "2026-12-09",
		...fm,
	})
		.map(([k, v]) => `${k}: ${v}`)
		.join("\n")}\n---\n\n${body}\n`;

describe("help content pipeline", () => {
	describe("repository content", () => {
		const content = loadHelpContent(readKnownFeatureNames());

		it("should be valid", () => {
			expect(content.errors).toEqual([]);
		});

		it("should have more than 300 units in German and English as a translation", () => {
			expect(content.units.length).toBeGreaterThan(300);
			expect(content.locales).toEqual(["de", "en"]);
		});

		it("should define every context key used in the code", () => {
			const files: string[] = [];
			const walk = (dir: string) => {
				for (const name of readdirSync(dir)) {
					const path = join(dir, name);
					if (statSync(path).isDirectory()) walk(path);
					else if (name.endsWith(".vue")) files.push(path);
				}
			};
			walk(resolve(__dirname, "../../src"));
			const used = files.flatMap((f) =>
				[...readFileSync(f, "utf8").matchAll(/<HelpContext[^>]*\sid="([^"]+)"/g)].map((m) => m[1])
			);
			expect(used.length).toBeGreaterThan(0);
			for (const key of used) expect(Object.keys(content.contexts)).toContain(key);
		});
	});

	describe("slugify", () => {
		it("should create German friendly anchors", () => {
			expect(slugify("Räume & Übersicht – Größe")).toBe("raeume-uebersicht-groesse");
		});
	});

	describe("renderUnit", () => {
		const render = (body: string, locale = "de") => renderUnit(body, { locale, contentDir: tmpdir() });

		it("should give headings stable anchors", () => {
			const r = render("## Rollen im Raum {#rollen}\n\nText\n\n### Ohne Anker");
			expect(r.headings).toEqual([
				{ level: 2, text: "Rollen im Raum", id: "rollen", fixed: true },
				{ level: 3, text: "Ohne Anker", id: "ohne-anker", fixed: false },
			]);
			expect(r.html).toContain('<h2 id="rollen">Rollen im Raum</h2>');
		});

		it("should render callouts with a label in the language of the text", () => {
			expect(render("> [!TIP]\n> Text").html).toContain('class="help-callout help-callout--tip" data-label="Tipp"');
			expect(render("> [!TIP]\n> Text", "en").html).toContain('data-label="Tip"');
		});

		it("should turn unit links into routes and images into placeholders", () => {
			const r = render("[Raum](unit:raum-erstellen#schritte)\n\n![Raum](../../assets/img/a.webp)");
			expect(r.html).toContain('href="/help/articles/raum-erstellen#schritte"');
			expect(r.html).toContain('src="@help-asset:img/a.webp"');
			expect(r.assets).toEqual(["img/a.webp"]);
		});

		it("should mark instance blocks", () => {
			expect(render("::: tenant brb thr\nNur hier\n:::").html).toContain(
				'<div class="help-tenant" data-tenants="brb thr">'
			);
		});

		it("should mark short texts and offer them on their own", () => {
			const r = render("::: kurz was-ist\nEin **Raum** ist ein Arbeitsumfeld.\n:::\n\nMehr Text.");
			expect(r.html).toContain('<div class="help-short" id="was-ist">');
			expect(r.shorts["was-ist"]).toBe("<p>Ein <strong>Raum</strong> ist ein Arbeitsumfeld.</p>");
			expect(r.shortTexts["was-ist"]).toBe("Ein Raum ist ein Arbeitsumfeld.");
		});

		it("should not allow raw HTML", () => {
			expect(render("<script>alert(1)</script>").html).not.toContain("<script>");
		});
	});

	describe("search texts", () => {
		it("should keep the text of instance blocks apart", () => {
			const { text, tenantTexts } = splitTenantText("Für alle.\n\n::: tenant brb\nNur Brandenburg.\n:::");
			expect(text).toBe("Für alle.");
			expect(tenantTexts).toEqual({ brb: "Nur Brandenburg." });
		});

		it("should drop images and markers from the plain text", () => {
			expect(toText("![Bild](a.webp) Text {#x}\n\n::: kurz y\nKurz\n:::")).toBe("Text Kurz");
		});
	});

	describe("validation and index", () => {
		let dir: string;
		const write = (path: string, text: string) => {
			mkdirSync(join(dir, path, ".."), { recursive: true });
			writeFileSync(join(dir, path), text);
		};

		beforeEach(() => {
			dir = mkdtempSync(join(tmpdir(), "help-content-"));
			write("topics.yml", "- { id: raeume, title: Räume, description: Räume anlegen, icon: mdiDoorOpen }\n");
			write("ui-contexts.yml", "rooms: { label: Raumübersicht }\n");
			write("home.yml", "top_tasks: { alle: [a] }\ntop_problems: []\ntopic_groups: []\n");
			write(
				"units/raeume/a.md",
				unit(
					{ id: "a", title: "Einheit A", ui_contexts: "[rooms]" },
					"1. Schritt\n\n::: kurz was\nKurz.\n:::\n\n## Abschnitt {#abschnitt}\n\nText"
				)
			);
			write(
				"units/raeume/b.md",
				unit({ id: "b", title: "Einheit B", related: "[a]" }, "1. Siehe [A](unit:a#abschnitt)")
			);
			write("kontexte.yml", "rooms.a: a#was\nrooms.b: b\n");
			write(
				"i18n/en/units/raeume/a.md",
				'---\nid: a\ntitle: Unit A\nsummary: One sentence about the unit.\nstatus: entwurf\nupdated: 2026-12-09\nsource_hash: "00000000"\n---\n\n1. Step\n\n::: kurz was\nShort.\n:::\n\n## Section {#abschnitt}\n\nText'
			);
		});
		afterEach(() => rmSync(dir, { recursive: true, force: true }));

		it("should accept valid content and report outdated translations", () => {
			const c = loadHelpContent({ contentDir: dir });
			expect(c.errors).toEqual([]);
			expect(c.warnings.some((w: string) => w.includes("Quelle hat sich geändert"))).toBe(true);
		});

		it("should report links to unknown sections and unknown context targets", () => {
			write("units/raeume/b.md", unit({ id: "b", title: "Einheit B" }, "1. Siehe [A](unit:a#fehlt)"));
			write("kontexte.yml", "rooms.x: gibt-es-nicht\nrooms.y: a#fehlt\n");
			const { errors } = loadHelpContent({ contentDir: dir });
			expect(errors.join("\n")).toContain("unit:a#fehlt");
			expect(errors.join("\n")).toContain("unbekannte Einheit gibt-es-nicht");
			expect(errors.join("\n")).toContain("a#fehlt gibt es nicht");
		});

		it("should report translations whose anchors differ from the original", () => {
			write(
				"i18n/en/units/raeume/a.md",
				'---\nid: a\ntitle: Unit A\nsummary: One sentence about the unit.\nstatus: entwurf\nupdated: 2026-12-09\nsource_hash: "00000000"\n---\n\n## Other'
			);
			expect(loadHelpContent({ contentDir: dir }).errors.join("\n")).toContain("Anker weichen vom Original ab");
		});

		it("should report unknown feature flags", () => {
			write("features.yml", "units:\n  a: [FEATURE_GIBT_ES_NICHT]\n");
			const { errors } = loadHelpContent({
				contentDir: dir,
				knownFlags: new Set(["FEATURE_X"]),
				knownSchoolFeatures: new Set(),
			});
			expect(errors.join("\n")).toContain("unbekanntes Flag FEATURE_GIBT_ES_NICHT");
		});

		it("should build an index per language without texts, falling back to German", () => {
			write("units/raeume/c.md", unit({ id: "c", title: "Einheit C" }, "1. Nur deutsch"));
			const c = loadHelpContent({ contentDir: dir });
			const en = buildIndex(c, "en");
			const byId = Object.fromEntries(en.units.map((u: { id: string }) => [u.id, u]));
			expect(byId.a).toMatchObject({ title: "Unit A", lang: "en", shorts: { was: "<p>Short.</p>" } });
			expect(byId.c).toMatchObject({ title: "Einheit C", lang: "de" });
			expect(JSON.stringify(en)).not.toContain("Nur deutsch");
			expect(en.contexts).toEqual({ "rooms.a": { ref: "a#was" }, "rooms.b": { ref: "b" } });
		});

		it("should carry the requirements of features.yml into the index", () => {
			write(
				"features.yml",
				"topics:\n  raeume: [FEATURE_A]\nunits:\n  a: [FEATURE_B]\nsections:\n  a#abschnitt: [FEATURE_C]\n"
			);
			const index = buildIndex(loadHelpContent({ contentDir: dir }), "de");
			const a = index.units.find((u: { id: string }) => u.id === "a");
			expect(a.requires).toEqual(["FEATURE_A", "FEATURE_B"]);
			expect(a.section_requires).toEqual({ abschnitt: ["FEATURE_C"] });
			expect(index.topics[0].requires).toEqual(["FEATURE_A"]);
		});

		it("should build search texts per language", () => {
			const c = loadHelpContent({ contentDir: dir });
			expect(buildSearchTexts(c, "de").texts.a).toContain("Schritt");
			expect(buildSearchTexts(c, "en").texts.a).toContain("Step");
			expect(buildSearchTexts(c, "en").texts.b).toContain("Siehe");
		});
	});
});
