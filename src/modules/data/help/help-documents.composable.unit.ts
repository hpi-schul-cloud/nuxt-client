import { useHelpDocuments } from "./help-documents.composable";
import { initializeAxios } from "@/utils/api";
import { expectNotification, mockApi, mockAxiosInstance } from "@@/tests/test-utils";
import { mockApiResponse } from "@@/tests/test-utils/mockApiResponse";
import * as serverApi from "@api-server";
import { HelpApiInterface } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("useHelpDocuments", () => {
	let apiMock: Mocked<HelpApiInterface>;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		apiMock = mockApi<HelpApiInterface>();
		initializeAxios(mockAxiosInstance());
		vi.spyOn(serverApi, "HelpApiFactory").mockReturnValue(apiMock);
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	describe("fetchHelpDocuments", () => {
		describe("when the api returns sections", () => {
			it("should set the sections", async () => {
				const data = [{ title: "Datenschutz", content: "<a href='https://example.com/a.pdf'>A</a>" }];
				apiMock.helpDocumentsControllerGetHelpDocuments.mockResolvedValue(mockApiResponse({ data: { data } }));
				const { sections, fetchHelpDocuments } = useHelpDocuments();

				await fetchHelpDocuments();

				expect(sections.value).toEqual(data);
			});
		});

		describe("when the api call fails", () => {
			it("should set no sections and notify an error", async () => {
				apiMock.helpDocumentsControllerGetHelpDocuments.mockRejectedValue(new Error("error"));
				const { sections, fetchHelpDocuments } = useHelpDocuments();

				await fetchHelpDocuments();

				expect(sections.value).toEqual([]);
				expectNotification("error");
			});
		});
	});
});
