import HelpDocumentsPage from "./HelpDocuments.page.vue";
import { initializeAxios } from "@/utils/api";
import { createTestAppStore, mockApi, mockAxiosInstance } from "@@/tests/test-utils";
import { mockApiResponse } from "@@/tests/test-utils/mockApiResponse";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import * as serverApi from "@api-server";
import { HelpApiInterface } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";
import { createRouterMock, injectRouterMock } from "vue-router-mock";

describe("HelpDocumentsPage", () => {
	let apiMock: Mocked<HelpApiInterface>;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		createTestAppStore();
		initializeAxios(mockAxiosInstance());
		apiMock = mockApi<HelpApiInterface>();
		vi.spyOn(serverApi, "HelpApiFactory").mockReturnValue(apiMock);
		injectRouterMock(createRouterMock());
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	const setup = async (data: { title: string; content: string }[]) => {
		apiMock.helpDocumentsControllerGetHelpDocuments.mockResolvedValue(mockApiResponse({ data: { data } }));

		const wrapper = mount(HelpDocumentsPage, {
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});
		await flushPromises();

		return { wrapper };
	};

	it("should render a section per help document with sanitized content", async () => {
		const { wrapper } = await setup([
			{ title: "Begleitmaterial", content: "<a href='https://example.com/a.pdf'>A</a><script>alert(1)</script>" },
			{ title: "Datenschutz", content: "<p>B</p>" },
		]);

		expect(wrapper.findAll('[data-testid^="help-documents-section-"]')).toHaveLength(2);
		const firstSection = wrapper.find('[data-testid="help-documents-section-0"]');
		expect(firstSection.text()).toContain("Begleitmaterial");
		expect(firstSection.find("a").attributes("href")).toBe("https://example.com/a.pdf");
		expect(firstSection.html()).not.toContain("<script>");
	});

	it("should show a hint when there are no help documents", async () => {
		const { wrapper } = await setup([]);

		expect(wrapper.find('[data-testid="help-documents-empty"]').exists()).toBe(true);
	});
});
