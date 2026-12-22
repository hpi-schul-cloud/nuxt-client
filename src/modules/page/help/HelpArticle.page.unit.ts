import HelpArticlePage from "./HelpArticle.page.vue";
import { createTestAppStore } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { createTestingPinia } from "@pinia/testing";
import { mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

describe("HelpArticlePage", () => {
	const setup = () => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		createTestAppStore();
		injectRouterMock(createRouterMock());

		const wrapper = mount(HelpArticlePage, {
			props: { articleId: "381583517" },
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});

		return { wrapper };
	};

	it("should embed the confluence article", () => {
		const { wrapper } = setup();

		expect(wrapper.find('[data-testid="help-article-frame"]').attributes("src")).toBe(
			"https://docs.dbildungscloud.de/pages/viewpage.action?pageId=381583517&frameable=true"
		);
	});

	it("should link to the article in confluence in a new tab", () => {
		const { wrapper } = setup();

		const link = wrapper.find('[data-testid="help-article-open-link"]');

		expect(link.attributes("href")).toBe("https://docs.dbildungscloud.de/pages/viewpage.action?pageId=381583517");
		expect(link.attributes("target")).toBe("_blank");
	});

	it("should show the breadcrumb back to the help overview", () => {
		const { wrapper } = setup();

		expect(wrapper.findComponent({ name: "DefaultWireframe" }).props("breadcrumbs")).toEqual([
			{ title: "pages.help.title", to: "/help/articles" },
		]);
	});
});
