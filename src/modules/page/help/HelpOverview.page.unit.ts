import HelpOverviewPage from "./HelpOverview.page.vue";
import { createTestAppStore, createTestEnvStore } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { RoleName } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, injectRouterMock } from "vue-router-mock";
import { VListItem } from "vuetify/components";

describe("HelpOverviewPage", () => {
	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
	});

	const setup = async (roleName: RoleName) => {
		createTestAppStore({ me: { roles: [{ id: roleName, name: roleName }] } });
		createTestEnvStore({ TRAINING_URL: "https://training.example.com" });

		const router = createRouterMock();
		injectRouterMock(router);

		const wrapper = mount(HelpOverviewPage, {
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});
		await flushPromises();

		return { wrapper };
	};

	it("should render the first steps, the topics and the usage help", async () => {
		const { wrapper } = await setup(RoleName.TEACHER);

		expect(wrapper.find("#page-title").text()).toBe("pages.help.title");
		expect(wrapper.find("#erste_schritte").exists()).toBe(true);
		expect(wrapper.find('[id="Unterricht"]').exists()).toBe(true);
		expect(wrapper.find('[id="Organisation"]').exists()).toBe(true);
		expect(wrapper.find("#nutzungshilfen").exists()).toBe(true);
	});

	it("should link the first steps to the confluence articles", async () => {
		const { wrapper } = await setup(RoleName.TEACHER);

		const links = wrapper.findAll("#erste_schritte a").map((link) => link.attributes("href"));

		expect(links).toEqual([
			"/help/confluence/40304731",
			"/help/confluence/40304726",
			"/help/confluence/40304667",
			"/help/confluence/40304728",
		]);
	});

	it("should show the documents link to non-students", async () => {
		const { wrapper } = await setup(RoleName.TEACHER);

		const links = wrapper.findAll("#nutzungshilfen a").map((link) => link.attributes("href"));

		expect(links).toContain("/help/faq/documents");
		expect(links).toContain("https://training.example.com");
		expect(links).toContain("/system/releases");
	});

	it("should hide the documents link from students", async () => {
		const { wrapper } = await setup(RoleName.STUDENT);

		const links = wrapper.findAll("#nutzungshilfen a").map((link) => link.attributes("href"));

		expect(links).not.toContain("/help/faq/documents");
		expect(links).toContain("/system/releases");
	});

	it("should open external usage help links in a new tab", async () => {
		const { wrapper } = await setup(RoleName.TEACHER);

		const trainingLink = wrapper.find('#nutzungshilfen a[href="https://training.example.com"]');

		expect(trainingLink.attributes("target")).toBe("_blank");
		expect(trainingLink.attributes("rel")).toBe("noopener");
	});

	it("should render categories without articles as links to the article page", async () => {
		const { wrapper } = await setup(RoleName.TEACHER);

		const category = wrapper.findComponent<typeof VListItem>('[data-testid="help-category-13828549"]');

		expect(category.props("to")).toBe("/help/confluence/13828549");
	});
});
