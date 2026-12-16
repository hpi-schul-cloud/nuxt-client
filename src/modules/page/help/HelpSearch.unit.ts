import HelpSearch from "./HelpSearch.vue";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { flushPromises, mount } from "@vue/test-utils";
import axios from "axios";
import { createRouterMock, injectRouterMock } from "vue-router-mock";
import { VListItem } from "vuetify/components";

describe("HelpSearch", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		injectRouterMock(createRouterMock());
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.restoreAllMocks();
	});

	const setup = () => {
		const wrapper = mount(HelpSearch, {
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});

		return { wrapper };
	};

	const search = async (wrapper: ReturnType<typeof setup>["wrapper"], query: string) => {
		await wrapper.find('[data-testid="help_search_bar"]').setValue(query);
		vi.advanceTimersByTime(300);
		await flushPromises();
	};

	it("should show the results linking to the article page", async () => {
		vi.spyOn(axios, "get").mockResolvedValue({
			data: { results: [{ id: 123, title: "Räume", bodyTextHighlights: "text" }] },
		});
		const { wrapper } = setup();

		await search(wrapper, "raum");

		const results = wrapper.findAllComponents(VListItem);
		expect(results).toHaveLength(1);
		expect(results[0].props("to")).toBe("/help/confluence/123");
		expect(wrapper.find('[data-testid="help_search_results"]').text()).toContain("Räume");
	});

	it("should show a hint when nothing was found", async () => {
		vi.spyOn(axios, "get").mockResolvedValue({ data: { results: [] } });
		const { wrapper } = setup();

		await search(wrapper, "xyz");

		expect(wrapper.find('[data-testid="help_search_results"]').text()).toContain("pages.help.search.noResults.title");
	});
});
