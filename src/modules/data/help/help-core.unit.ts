import { isHelpAvailable } from "./help-features";
import { isHelpFlagOn } from "./help-flags";
import { filterTenantBlocks, removeSections } from "./help-html";
import { fitsAudience, HelpRepository, isForTenant } from "./help-repository";
import { createHelpSearch, normalizeTerm } from "./help-search";
import { helpIndexFactory, helpUnitFactory } from "@@/tests/test-utils";

describe("help core", () => {
	describe("HelpRepository", () => {
		const repo = new HelpRepository(helpIndexFactory());

		it("should group a topic by type: understand first, then do", () => {
			expect(repo.grouped("raeume", null).map((g) => g.type)).toEqual(["erklaerung", "anleitung", "referenz"]);
		});

		it("should filter by audience, 'alle' fits everybody", () => {
			expect(fitsAudience(helpUnitFactory({ id: "x", audience: ["alle"] }), "admins")).toBe(true);
			expect(fitsAudience(helpUnitFactory({ id: "x", audience: ["lehrende"] }), "lernende")).toBe(false);
			expect(repo.list({ topic: "raeume", audience: "lernende" }).map((u) => u.id)).toEqual(["was-ist-ein-raum"]);
		});

		it("should leave out what is not visible", () => {
			const visible = new HelpRepository(helpIndexFactory(), (u) => isForTenant(u.tenants, "brb"));
			expect(visible.unit("nur-thueringen")).toBeUndefined();
			expect(isForTenant(["thr"], undefined)).toBe(true);
		});
	});

	describe("search", () => {
		const repo = new HelpRepository(helpIndexFactory());
		const search = createHelpSearch(repo, { "raum-erstellen": "Klicken Sie auf Raum erstellen" }, "de");

		it("should find with umlauts, synonyms and typos", () => {
			expect(normalizeTerm("Räume")).toBe(normalizeTerm("Raeume"));
			expect(search.search("Kurs anlegen")[0].unit.id).toBe("raum-erstellen");
			expect(search.search("Raum erstelen")[0].unit.id).toBe("raum-erstellen");
		});

		it("should prefer troubleshooting for problem words", () => {
			expect(search.search("anmelden geht nicht")[0].unit.id).toBe("ich-kann-mich-nicht-anmelden");
		});

		it("should jump to the section whose heading matches", () => {
			expect(search.search("Besitzen")[0].section?.id).toBe("besitzen");
		});
	});

	describe("HTML", () => {
		const html =
			'<p>A</p><h2 id="eins">Eins</h2><p>B</p><h3 id="unter">Unter</h3><p>C</p><h2 id="zwei">Zwei</h2><p>D</p>' +
			'<div class="help-tenant" data-tenants="brb"><p>BRB</p></div><div class="help-short" id="kurz-x"><p>Kurz</p></div>';

		it("should keep the own instance block without frame and remove the others", () => {
			expect(filterTenantBlocks(html, "brb")).toContain("<p>BRB</p>");
			expect(filterTenantBlocks(html, "brb")).not.toContain("help-tenant");
			expect(filterTenantBlocks(html, "thr")).not.toContain("BRB");
			expect(filterTenantBlocks(html, undefined)).toContain('data-tenants="brb"');
		});

		it("should remove a section with its subsections", () => {
			const out = removeSections(html, ["eins"]);
			expect(out).not.toContain("Unter");
			expect(out).toContain("Zwei");
		});
	});

	describe("features and flags", () => {
		const state = {
			flags: { FEATURE_A: true },
			canEnableSchoolFeatures: false,
			schoolFeatures: new Set(["videoconference"]),
		};

		it("should check flags and school features", () => {
			expect(isHelpAvailable(["FEATURE_A"], state)).toBe(true);
			expect(isHelpAvailable(["!FEATURE_A"], state)).toBe(false);
			expect(isHelpAvailable(["school:videoconference"], state)).toBe(true);
			expect(isHelpAvailable(["school:other"], state)).toBe(false);
			expect(isHelpAvailable(["school:other"], { ...state, canEnableSchoolFeatures: true })).toBe(true);
		});

		it("should switch the tour on via server flag or local switch", () => {
			expect(isHelpFlagOn("tour", {}, [])).toBe(false);
			expect(isHelpFlagOn("tour", { FEATURE_HELP_TOUR_ENABLED: true }, [])).toBe(true);
			expect(isHelpFlagOn("tour", {}, ["tour"])).toBe(true);
		});
	});
});
