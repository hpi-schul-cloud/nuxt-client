import { audienceForRoles, useHelpCenterStore } from "./help-center.store";
import {
	createTestAppStore,
	createTestAppStoreWithRole,
	createTestEnvStore,
	helpIndexFactory,
} from "@@/tests/test-utils";
import { RoleName, SchulcloudTheme } from "@api-server";
import { createPinia, setActivePinia } from "pinia";

vi.mock("./help-content.loader", () => ({
	loadHelpIndex: vi.fn(async (locale: string) => {
		const index = helpIndexFactory({ locale });
		return { ...index, loadSearchTexts: vi.fn(index.loadSearchTexts), loadUnitHtml: vi.fn(index.loadUnitHtml) };
	}),
}));

describe("useHelpCenterStore", () => {
	const setup = async (options: { role?: RoleName; env?: Record<string, unknown>; language?: string } = {}) => {
		setActivePinia(createPinia());
		createTestEnvStore({ SC_THEME: SchulcloudTheme.BRB, ...options.env });
		if (options.language) createTestAppStore({ me: { language: options.language as never } });
		else createTestAppStoreWithRole(options.role ?? RoleName.TEACHER);
		const store = useHelpCenterStore();
		await store.ensureLoaded();
		return store;
	};

	beforeEach(async () => {
		const { loadHelpIndex } = await import("./help-content.loader");
		vi.mocked(loadHelpIndex).mockClear();
	});

	it("should load the index of the user's language once", async () => {
		const store = await setup({ language: "en" });
		await store.ensureLoaded();
		const { loadHelpIndex } = await import("./help-content.loader");
		expect(loadHelpIndex).toHaveBeenCalledTimes(1);
		expect(loadHelpIndex).toHaveBeenCalledWith("en");
	});

	describe("what is visible", () => {
		it("should hide units of other instances", async () => {
			const store = await setup();
			expect(store.repo?.unit("nur-thueringen")).toBeUndefined();
			expect(store.repo?.unit("raum-erstellen")).toBeDefined();
		});

		it("should show units of the own instance", async () => {
			const store = await setup({ env: { SC_THEME: SchulcloudTheme.THR } });
			expect(store.repo?.unit("nur-thueringen")).toBeDefined();
		});

		it("should hide units about switched-off functions", async () => {
			expect((await setup({ env: { FEATURE_ROOM_COPY_ENABLED: false } })).repo?.unit("raum-kopieren")).toBeUndefined();
			expect((await setup({ env: { FEATURE_ROOM_COPY_ENABLED: true } })).repo?.unit("raum-kopieren")).toBeDefined();
		});
	});

	describe("lazy loading", () => {
		it("should not load search texts or HTML with the index", async () => {
			const store = await setup();
			expect(store.index?.loadSearchTexts).not.toHaveBeenCalled();
			expect(store.index?.loadUnitHtml).not.toHaveBeenCalled();
			expect(store.search("raum")).toEqual([]);
		});

		it("should load the search texts once and search the own instance", async () => {
			const store = await setup();
			await Promise.all([store.ensureSearch(), store.ensureSearch()]);
			expect(store.index?.loadSearchTexts).toHaveBeenCalledTimes(1);
			expect(store.search("Raum erstellen")[0].unit.id).toBe("raum-erstellen");
			expect(store.search("Besonderheit")[0].unit.id).toBe("raumrollen-und-rechte");
		});

		it("should load the HTML of a unit once, without blocks of other instances and hidden sections", async () => {
			const store = await setup({ env: { SC_THEME: SchulcloudTheme.THR, FEATURE_ROOM_SHARE: false } });
			await Promise.all([store.loadUnit("raumrollen-und-rechte"), store.loadUnit("raumrollen-und-rechte")]);
			expect(store.index?.loadUnitHtml).toHaveBeenCalledTimes(1);
			const html = store.unitHtml["raumrollen-und-rechte"];
			expect(html).toContain("Jedes Mitglied");
			expect(html).not.toContain("Brandenburg");
			expect(html).not.toContain("Besitzen");
		});

		it("should not load unknown units", async () => {
			const store = await setup();
			await store.loadUnit("constructor");
			expect(store.index?.loadUnitHtml).not.toHaveBeenCalled();
		});
	});

	describe("audience", () => {
		it.each([
			[["teacher"], "lehrende"],
			[["student"], "lernende"],
			[["administrator", "teacher"], "admins"],
			[["superhero"], "admins"],
			[[], "alle"],
		])("should map the roles %j to %s", (roles, audience) => {
			expect(audienceForRoles(roles)).toBe(audience);
		});

		it("should preselect the own role and allow another choice", async () => {
			const store = await setup({ role: RoleName.STUDENT });
			expect(store.audience).toBe("lernende");
			store.setAudience("schulleitung");
			expect(store.audience).toBe("schulleitung");
		});
	});

	describe("context help", () => {
		it("should resolve the kinds of targets", async () => {
			const store = await setup();
			expect(store.resolveContext("rooms.was-ist")).toMatchObject({ kind: "short", anchor: "was-ist" });
			expect(store.resolveContext("rooms.erstellen")).toMatchObject({ kind: "unit" });
			expect(store.resolveContext("room.rollen-kurz")).toMatchObject({ kind: "summary" });
			expect(store.resolveContext("unbekannt")).toBeUndefined();
		});

		it("should not resolve targets that do not apply here", async () => {
			const store = await setup({ env: { FEATURE_ROOM_SHARE: false, FEATURE_ROOM_COPY_ENABLED: false } });
			expect(store.resolveContext("thr.only")).toBeUndefined();
			expect(store.resolveContext("room.kopieren")).toBeUndefined();
			expect(store.resolveContext("room.rollen")).toBeUndefined();
		});

		it("should show short texts in the small window and whole units in the side panel", async () => {
			const store = await setup();
			const short = await store.contextContent(store.resolveContext("rooms.was-ist")!);
			expect(short).toEqual({
				form: "fenster",
				html: "<p>Ein <strong>Raum</strong> ist ein flexibles Arbeitsumfeld.</p>",
			});
			const summary = await store.contextContent(store.resolveContext("room.rollen-kurz")!);
			expect(summary.form).toBe("fenster");
			const unit = await store.contextContent(store.resolveContext("rooms.erstellen")!);
			expect(unit.form).toBe("seitenleiste");
		});

		it("should decide by length for a section", async () => {
			const store = await setup({ env: { FEATURE_ROOM_SHARE: true } });
			const section = await store.contextContent(store.resolveContext("room.rollen")!);
			expect(section.form).toBe("fenster");
			expect(section.html).toContain("<p>Nur eine Person.</p>");
			// the own instance block belongs to the section, without frame
			expect(section.html).toContain("<p>Brandenburg</p>");
		});

		it("should open the side panel with a unit or for a page", async () => {
			const store = await setup();
			store.openPanel({ unitId: "raum-erstellen" });
			expect(store.panel).toMatchObject({ open: true, unitId: "raum-erstellen" });
			store.openPanel({ routeName: "rooms" });
			expect(store.panel).toMatchObject({ open: true, unitId: undefined, routeName: "rooms" });
			store.closePanel();
			expect(store.panel.open).toBe(false);
		});
	});
});
