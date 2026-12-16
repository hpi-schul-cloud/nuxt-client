import { useConsentDocument } from "./consentDocument.composable";
import { mockApi, mockApiResponse } from "@@/tests/test-utils";
import * as serverApi from "@api-server";
import { ConsentDocumentResponse, ConsentType, LatestConsentDocumentResponse } from "@api-server";
import { createTestingPinia } from "@pinia/testing";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("consentDocument composable", () => {
	let consentApiMock: Mocked<ReturnType<typeof serverApi.ConsentApiFactory>>;

	const document: ConsentDocumentResponse = {
		id: "versionId",
		title: "title",
		publishedAt: "2025-01-01T00:00:00.000Z",
		isSchoolDocument: true,
		data: "data:application/pdf;base64,AAAA",
	};

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		consentApiMock = mockApi<ReturnType<typeof serverApi.ConsentApiFactory>>();
		vi.spyOn(serverApi, "ConsentApiFactory").mockReturnValue(consentApiMock);
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	describe("fetchLatestDocument", () => {
		describe("when a school id is given", () => {
			it("should request the latest document of the school", async () => {
				consentApiMock.consentDocumentControllerGetLatestDocument.mockResolvedValueOnce(
					mockApiResponse<LatestConsentDocumentResponse>({ data: { document } })
				);

				const { fetchLatestDocument } = useConsentDocument();
				const result = await fetchLatestDocument(ConsentType.PRIVACY, "schoolId");

				expect(consentApiMock.consentDocumentControllerGetLatestDocument).toHaveBeenCalledWith(
					ConsentType.PRIVACY,
					"schoolId"
				);
				expect(result).toEqual({ success: true, document });
			});
		});

		describe("when no school id is given", () => {
			it("should request the latest document without a school id", async () => {
				consentApiMock.consentDocumentControllerGetLatestDocument.mockResolvedValueOnce(
					mockApiResponse<LatestConsentDocumentResponse>({ data: { document: null } })
				);

				const { fetchLatestDocument } = useConsentDocument();
				await fetchLatestDocument(ConsentType.TERMS_OF_USE);

				expect(consentApiMock.consentDocumentControllerGetLatestDocument).toHaveBeenCalledWith(
					ConsentType.TERMS_OF_USE,
					undefined
				);
			});
		});

		describe("when there is no document", () => {
			it("should return a successful lookup without a document", async () => {
				consentApiMock.consentDocumentControllerGetLatestDocument.mockResolvedValueOnce(
					mockApiResponse<LatestConsentDocumentResponse>({ data: { document: null } })
				);

				const { fetchLatestDocument } = useConsentDocument();
				const result = await fetchLatestDocument(ConsentType.PRIVACY);

				expect(result).toEqual({ success: true, document: null });
			});
		});

		describe("when the request fails", () => {
			it("should return a failed lookup", async () => {
				consentApiMock.consentDocumentControllerGetLatestDocument.mockRejectedValueOnce(new Error("error"));

				const { fetchLatestDocument } = useConsentDocument();
				const result = await fetchLatestDocument(ConsentType.PRIVACY);

				expect(result).toEqual({ success: false, document: null });
			});
		});
	});
});
