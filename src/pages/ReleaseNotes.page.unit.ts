import ReleaseNotesPage from "./ReleaseNotes.page.vue";
import { initializeAxios } from "@/utils/api";
import { expectNotification, mockApi, mockApiResponse, mockAxiosInstance } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import * as serverApi from "@api-server";
import { ReleaseApiInterface, ReleaseItemResponse } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises } from "@vue/test-utils";
import { AxiosInstance } from "axios";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";
import { VExpansionPanel } from "vuetify/components";

const createRelease = (props: Partial<ReleaseItemResponse> = {}): ReleaseItemResponse => ({
	id: "release-1",
	name: "Release 1",
	body: "## Changes\n\n- first change",
	url: "https://github.com/hpi-schul-cloud/release-1",
	author: "author",
	authorUrl: "https://github.com/author",
	createdAt: "2026-12-01T10:00:00.000Z",
	publishedAt: "2026-12-01T10:00:00.000Z",
	...props,
});

describe("ReleaseNotes page", () => {
	let releasesApi: Mocked<ReleaseApiInterface>;
	let axiosMock: Mocked<AxiosInstance>;

	beforeEach(() => {
		axiosMock = mockAxiosInstance();
		initializeAxios(axiosMock);
		setActivePinia(createTestingPinia());

		releasesApi = mockApi<ReleaseApiInterface>();
		vi.spyOn(serverApi, "ReleaseApiFactory").mockReturnValue(releasesApi);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	const setup = async (releases: ReleaseItemResponse[] = [createRelease()]) => {
		releasesApi.releasesControllerGetReleases.mockResolvedValue(
			mockApiResponse({ data: { data: releases, total: releases.length, skip: 0, limit: 30 } })
		);

		const wrapper = mount(ReleaseNotesPage, {
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});
		await flushPromises();

		return { wrapper };
	};

	it("loads the latest 30 releases", async () => {
		await setup();

		expect(releasesApi.releasesControllerGetReleases).toHaveBeenCalledWith(0, 30);
	});

	it("keeps the legacy test id on the headline", async () => {
		const { wrapper } = await setup();

		const headline = wrapper.find('[data-testid="Release Notes"]');
		expect(headline.exists()).toBe(true);
		expect(headline.text()).toBe("pages.releaseNotes.title");
	});

	it("shows a panel with name and date for each release", async () => {
		const { wrapper } = await setup([
			createRelease({ id: "release-2", name: "Release 2" }),
			createRelease({ id: "release-1", name: "Release 1" }),
		]);

		const panels = wrapper.findAllComponents(VExpansionPanel);
		expect(panels).toHaveLength(2);
		expect(panels[0].text()).toContain("Release 2");
		expect(panels[0].text()).toContain("01/12/2026");
		expect(panels[1].text()).toContain("Release 1");
	});

	it("expands only the latest release and renders its markdown", async () => {
		const { wrapper } = await setup([
			createRelease({ id: "release-2", body: "## Newest\n\n![screenshot](/api/v3/releases/images/abc)" }),
			createRelease({ id: "release-1", body: "## Older" }),
		]);

		const panels = wrapper.findAllComponents(VExpansionPanel);
		expect(panels[0].find("h2").exists()).toBe(true);
		expect(panels[0].find(".release-body h2").text()).toBe("Newest");
		expect(panels[0].find("img").attributes("src")).toBe("/api/v3/releases/images/abc");
		expect(panels[1].find(".release-body").exists()).toBe(false);
	});

	it("removes scripts from the release body", async () => {
		const { wrapper } = await setup([createRelease({ body: "text<script>alert(1)</script>" })]);

		expect(wrapper.find(".release-body").html()).not.toContain("script");
	});

	it("shows an empty state when there are no releases", async () => {
		const { wrapper } = await setup([]);

		expect(wrapper.find('[data-testid="release-notes-empty"]').text()).toBe("pages.releaseNotes.empty");
		expect(wrapper.findAllComponents(VExpansionPanel)).toHaveLength(0);
	});

	it("notifies when loading fails", async () => {
		releasesApi.releasesControllerGetReleases.mockRejectedValue(new Error("failed"));

		mount(ReleaseNotesPage, {
			global: { plugins: [createTestingVuetify(), createTestingI18n()] },
		});
		await flushPromises();

		expectNotification("error");
	});

	it("links back to the help section", async () => {
		const { wrapper } = await setup();

		expect(wrapper.find('a[href="/help"]').exists()).toBe(true);
	});
});
