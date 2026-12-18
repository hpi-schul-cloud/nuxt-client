import { createHelpContentModules, HelpContent } from "./help-content-plugin";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const fm = (id: string, title: string) =>
	`---\nid: ${id}\ntitle: ${title}\ntype: anleitung\ntopic: raeume\naudience: [lehrende]\ntenants: [all]\nsummary: Ein Satz zur Einheit ${id}.\nstatus: entwurf\nupdated: 2026-12-09\n---\n\n`;

describe("help content plugin", () => {
	let dir: string;
	const write = (path: string, content: string) => {
		mkdirSync(join(dir, path, ".."), { recursive: true });
		writeFileSync(join(dir, path), content);
	};

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "help-plugin-"));
		write("topics.yml", "- { id: raeume, title: Räume, description: Räume, icon: mdiDoorOpen }\n");
		write("home.yml", "top_tasks: {}\ntop_problems: []\ntopic_groups: []\n");
		write("units/raeume/a.md", `${fm("a", "Einheit A")}1. Erster Schritt\n\n![Bild](../../assets/img/a.webp)\n`);
		write("units/raeume/b.md", `${fm("b", "Einheit B")}Text B nur deutsch\n`);
		write("assets/img/a.webp", "webp");
		write(
			"i18n/en/units/raeume/a.md",
			'---\nid: a\ntitle: A in English\nsummary: One sentence about unit a.\nstatus: entwurf\nupdated: 2026-12-09\nsource_hash: "00000000"\n---\n\n1. First step\n\n![Picture](../../assets/img/a.webp)\n'
		);
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	it("should load every language lazily", () => {
		const root = createHelpContentModules(dir).load("\0virtual:help-content")!;
		expect(root).toContain('export const defaultLocale = "de"');
		expect(root).toContain('"de": () => import("virtual:help-content/de")');
		expect(root).toContain('"en": () => import("virtual:help-content/en")');
	});

	it("should keep texts and images out of the index", () => {
		const index = createHelpContentModules(dir).load("\0virtual:help-content/de")!;
		expect(index).toContain('"title":"Einheit A"');
		expect(index).not.toContain("Erster Schritt");
		expect(index).not.toContain("a.webp");
	});

	it("should load only the own language: untranslated units point to the German chunk", () => {
		const index = createHelpContentModules(dir).load("\0virtual:help-content/en")!;
		expect(index).toContain('"title":"A in English"');
		expect(index).toContain('"a": () => import("virtual:help-content/en/unit/a")');
		expect(index).toContain('"b": () => import("virtual:help-content/de/unit/b")');
		expect(index).not.toContain("virtual:help-content/de/search");
		expect(index).toContain('import("virtual:help-content/en/search")');
	});

	it("should put the text of a language into its search chunk", () => {
		const search = createHelpContentModules(dir).load("\0virtual:help-content/en/search")!;
		expect(search).toContain("First step");
		expect(search).toContain("Text B nur deutsch");
	});

	it("should bundle the images of a unit with its HTML", () => {
		const unit = createHelpContentModules(dir).load("\0virtual:help-content/de/unit/a")!;
		expect(unit).toContain(`import asset0 from ${JSON.stringify(`${join(dir, "assets", "img/a.webp")}?url`)};`);
		expect(unit).toContain("Erster Schritt");
	});

	it("should answer unknown units, languages and ids with nothing", () => {
		const modules = createHelpContentModules(dir);
		expect(modules.load("\0virtual:help-content/de/unit/gibt-es-nicht")).toBe("export default undefined;");
		expect(modules.load("\0virtual:help-content/fr")).toBeUndefined();
		expect(modules.load("\0something-else")).toBeUndefined();
	});

	it("should only resolve its own module ids", () => {
		const plugin = HelpContent({ contentDir: dir });
		const resolveId = plugin.resolveId as (id: string) => string | undefined;
		expect(resolveId("virtual:help-content/de")).toBe("\0virtual:help-content/de");
		expect(resolveId("vue")).toBeUndefined();
	});
});
