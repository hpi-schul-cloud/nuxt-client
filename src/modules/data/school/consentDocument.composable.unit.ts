import { useConsentDocument } from "./consentDocument.composable";
import { initializeAxios } from "@/utils/api";
import { mockAxiosInstance, privacyPolicyFactory } from "@@/tests/test-utils";
import { createTestingPinia } from "@pinia/testing";
import { AxiosInstance } from "axios";
import { setActivePinia } from "pinia";
import { Mocked } from "vitest";

describe("consentDocument composable", () => {
	let axiosMock: Mocked<AxiosInstance>;

	beforeEach(() => {
		setActivePinia(createTestingPinia({ stubActions: false }));
		axiosMock = mockAxiosInstance();
		initializeAxios(axiosMock);
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	describe("fetchLatestConsentVersion", () => {
		describe("when a school id is given", () => {
			it("should request the latest consent version of the school", async () => {
				const consentVersion = privacyPolicyFactory.build();
				axiosMock.get.mockResolvedValueOnce({ data: { data: [consentVersion] } });

				const { fetchLatestConsentVersion } = useConsentDocument();
				const result = await fetchLatestConsentVersion("privacy", "schoolId");

				expect(axiosMock.get).toHaveBeenCalledWith("/v1/consentVersions", {
					params: {
						schoolId: "schoolId",
						consentTypes: ["privacy"],
						$populate: "consentData",
						$limit: 1,
						$sort: { publishedAt: -1 },
					},
				});
				expect(result).toEqual({ success: true, consentVersion });
			});
		});

		describe("when no school id is given", () => {
			it("should request the latest consent version without a school id", async () => {
				axiosMock.get.mockResolvedValueOnce({ data: { data: [] } });

				const { fetchLatestConsentVersion } = useConsentDocument();
				await fetchLatestConsentVersion("termsOfUse");

				expect(axiosMock.get).toHaveBeenCalledWith("/v1/consentVersions", {
					params: {
						consentTypes: ["termsOfUse"],
						$populate: "consentData",
						$limit: 1,
						$sort: { publishedAt: -1 },
					},
				});
			});
		});

		describe("when no consent version exists", () => {
			it("should return a successful lookup without a consent version", async () => {
				axiosMock.get.mockResolvedValueOnce({ data: { data: [] } });

				const { fetchLatestConsentVersion } = useConsentDocument();
				const result = await fetchLatestConsentVersion("privacy");

				expect(result).toEqual({ success: true, consentVersion: null });
			});
		});

		describe("when the request fails", () => {
			it("should return a failed lookup", async () => {
				axiosMock.get.mockRejectedValueOnce(new Error("error"));

				const { fetchLatestConsentVersion } = useConsentDocument();
				const result = await fetchLatestConsentVersion("privacy");

				expect(result).toEqual({ success: false, consentVersion: null });
			});
		});
	});
});
