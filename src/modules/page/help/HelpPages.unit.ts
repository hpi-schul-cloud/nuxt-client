import HelpCenterPage from "./HelpCenter.page.vue";
import HelpGuidePage from "./HelpGuide.page.vue";
import HelpSearchPage from "./HelpSearch.page.vue";
import HelpTopicPage from "./HelpTopic.page.vue";
import HelpUnitPage from "./HelpUnit.page.vue";
import { createTestAppStoreWithRole, createTestEnvStore, helpIndexFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoleName, SchulcloudTheme } from "@api-server";
import { useHelpCenterStore } from "@data-help";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import type { Component } from "vue";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

vi.mock("@/modules/data/help/help-content.loader", () => ({
	loadHelpIndex: vi.fn(async (locale: string) => helpIndexFactory({ locale })),
}));

const setup = async (
	page: Component,
	options: { props?: Record<string, unknown>; query?: Record<string, string>; role?: RoleName } = {}
) => {
	setActivePinia(createTestingPinia({ stubActions: false }));
	createTestEnvStore({ SC_THEME: SchulcloudTheme.BRB });
	createTestAppStoreWithRole(options.role ?? RoleName.TEACHER);
	const router = createRouterMock();
	injectRouterMock(router);
	await router.push({ path: "/help", query: options.query ?? {} });
	const wrapper = mount(page, {
		props: options.props,
		global: { plugins: [createTestingVuetify(), createTestingI18n()] },
	});
	await flushPromises();
	return { wrapper, router, store: useHelpCenterStore() };
};

describe("help pages", () => {
	describe("HelpCenterPage", () => {
		it("should lead with the search, the role picker and the role's shortcuts", async () => {
			const { wrapper } = await setup(HelpCenterPage);
			expect(wrapper.find("[data-testid='help-center-title']").text()).toBe("pages.help.home.title");
			expect(wrapper.find("[data-testid='help-search-input']").exists()).toBe(true);
			expect(wrapper.find("[data-testid='help-audience-lehrende']").attributes("aria-checked")).toBe("true");
			expect(wrapper.findAll("[data-testid='help-popular-link']").map((l) => l.text())).toEqual([
				"Erste Schritte für Lehrende",
				"Einen Raum erstellen",
				"Was ist ein Raum?",
			]);
		});

		it("should offer the problem solvers before the topics and dim groups for other roles", async () => {
			const { wrapper } = await setup(HelpCenterPage, { role: RoleName.ADMINISTRATOR });
			expect(wrapper.findAll("[data-testid='help-guide-link']")).toHaveLength(1);
			const groups = wrapper.findAll("[data-testid='help-topic-group']");
			expect(groups[0].classes()).not.toContain("help-group--dimmed");
			expect(groups[1].classes()).toContain("help-group--dimmed");
		});

		it("should speak to students informally", async () => {
			const { wrapper } = await setup(HelpCenterPage, { role: RoleName.STUDENT });
			expect(wrapper.find("[data-testid='help-center-title']").text()).toBe("pages.help.home.title.du");
		});

		it("should link to the first steps", async () => {
			const { wrapper } = await setup(HelpCenterPage);
			const links = wrapper.findAllComponents({ name: "RouterLink" }).map((l) => l.props("to"));
			expect(links).toContain("/help/first-steps");
		});
	});

	describe("HelpTopicPage", () => {
		it("should group the units of a topic and hide those for other roles behind a switch", async () => {
			const { wrapper } = await setup(HelpTopicPage, { props: { topicId: "raeume" }, role: RoleName.STUDENT });
			expect(wrapper.findAll("[data-testid='help-unit-link']").map((l) => l.text())).toEqual([
				expect.stringContaining("Was ist ein Raum?"),
			]);
			await wrapper.find("[data-testid='help-topic-show-all']").trigger("click");
			expect(wrapper.findAll("[data-testid='help-unit-link']").length).toBeGreaterThan(1);
		});

		it("should show 'not found' for an unknown topic", async () => {
			const { wrapper } = await setup(HelpTopicPage, { props: { topicId: "gibt-es-nicht" } });
			expect(wrapper.find("[data-testid='help-not-found']").exists()).toBe(true);
		});

		it("should show the first steps as their own page", async () => {
			const { wrapper } = await setup(HelpTopicPage, { props: { topicId: "einstieg" } });
			expect(wrapper.find("[data-testid='help-topic-title']").text()).toContain("pages.help.firstSteps.title");
		});
	});

	describe("HelpUnitPage", () => {
		it("should show the unit with its content", async () => {
			const { wrapper } = await setup(HelpUnitPage, { props: { unitId: "raum-erstellen" } });
			expect(wrapper.find("[data-testid='help-unit-title']").text()).toBe("Einen Raum erstellen");
			expect(wrapper.find("[data-testid='help-unit-content']").html()).toContain("Raum erstellen");
			expect(wrapper.find("[data-testid='help-unit-fallback']").exists()).toBe(false);
		});

		it("should say when a unit is shown in German as a fallback", async () => {
			const { wrapper, store } = await setup(HelpUnitPage, { props: { unitId: "raum-erstellen" } });
			// @ts-expect-error the locale is a getter of the store, overridden for the test
			store.locale = "en";
			await flushPromises();
			expect(wrapper.find("[data-testid='help-unit-fallback']").exists()).toBe(true);
		});

		it("should count the view", async () => {
			const { store } = await setup(HelpUnitPage, { props: { unitId: "raum-erstellen" } });
			expect(store.track).toHaveBeenCalledWith(
				expect.objectContaining({ name: "help_unit_view", unit: "raum-erstellen" })
			);
		});
	});

	describe("HelpGuidePage", () => {
		it("should ask the first question", async () => {
			const { wrapper } = await setup(HelpGuidePage, { props: { guideId: "anmeldung" } });
			expect(wrapper.find("[data-testid='help-guide-question']").text()).toContain("Was trifft zu?");
		});

		it("should show the solution of the answers in the address", async () => {
			const { wrapper } = await setup(HelpGuidePage, { props: { guideId: "anmeldung" }, query: { a: "0,0" } });
			const result = wrapper.find("[data-testid='help-guide-result']");
			expect(result.text()).toContain("Ich kann mich nicht anmelden");
			expect(result.text()).toContain("Tipp");
		});
	});

	describe("HelpSearchPage", () => {
		it("should take the query from the address", async () => {
			const { wrapper } = await setup(HelpSearchPage, { query: { q: "Raum erstellen" } });
			await flushPromises();
			expect(wrapper.findAll("[data-testid='help-search-page-hit']")[0].text()).toContain("Einen Raum erstellen");
		});
	});
});
