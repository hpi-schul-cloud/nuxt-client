import ConsentDocumentPage from "./ConsentDocument.page.vue";
import { downloadFile } from "@/utils/fileHelper";
import { createTestAppStoreWithSchool, createTestEnvStore, privacyPolicyFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { SchulcloudTheme } from "@api-server";
import { useAppStore } from "@data-app";
import { ConsentType, useConsentDocument } from "@data-school";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { Mock } from "vitest";

vi.mock("@/utils/fileHelper");

vi.mock("@data-school", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@data-school")>();
	return { ...actual, useConsentDocument: vi.fn() };
});

describe("ConsentDocument page", () => {
	const DOCUMENT_BASE_DIR = "https://documents.example.com/";
	const originalLocation = window.location;
	let replaceMock: Mock;
	let fetchLatestConsentVersion: Mock;

	beforeEach(() => {
		setActivePinia(createTestingPinia());
		replaceMock = vi.fn();
		Object.defineProperty(window, "location", { value: { replace: replaceMock }, writable: true });
		fetchLatestConsentVersion = vi.fn();
		vi.mocked(useConsentDocument).mockReturnValue({
			fetchLatestConsentVersion,
		} as unknown as ReturnType<typeof useConsentDocument>);
	});

	afterEach(() => {
		Object.defineProperty(window, "location", { value: originalLocation, writable: true });
		vi.clearAllMocks();
	});

	const setup = async (
		consentType: ConsentType,
		{ isLoggedIn = true, theme = SchulcloudTheme.BRB }: { isLoggedIn?: boolean; theme?: SchulcloudTheme } = {}
	) => {
		createTestEnvStore({ SC_THEME: theme, DOCUMENT_BASE_DIR });
		createTestAppStoreWithSchool("schoolId");
		useAppStore().isLoggedIn = isLoggedIn;

		const wrapper = mount(ConsentDocumentPage, {
			props: { consentType },
			global: {
				plugins: [createTestingI18n(), createTestingVuetify()],
			},
		});
		await flushPromises();

		return { wrapper };
	};

	describe("when the user is logged in", () => {
		it("should request the consent version of the school", async () => {
			fetchLatestConsentVersion.mockResolvedValueOnce(null);

			await setup("privacy");

			expect(fetchLatestConsentVersion).toHaveBeenCalledWith("privacy", "schoolId");
		});
	});

	describe("when the user is logged out", () => {
		it("should request the consent version without a school", async () => {
			fetchLatestConsentVersion.mockResolvedValueOnce(null);

			await setup("termsOfUse", { isLoggedIn: false });

			expect(fetchLatestConsentVersion).toHaveBeenCalledWith("termsOfUse", undefined);
		});
	});

	describe("when the school has its own document", () => {
		it("should download the document", async () => {
			const consentVersion = privacyPolicyFactory.build();
			fetchLatestConsentVersion.mockResolvedValueOnce(consentVersion);

			const { wrapper } = await setup("privacy");

			expect(downloadFile).toHaveBeenCalledWith(
				consentVersion.consentData.data,
				"pages.administration.school.index.schoolPolicy.fileName"
			);
			expect(replaceMock).not.toHaveBeenCalled();
			expect(wrapper.find("[data-testid='consent-document-downloaded']").exists()).toBe(true);
		});

		it("should download the document again on button click", async () => {
			const consentVersion = privacyPolicyFactory.build();
			fetchLatestConsentVersion.mockResolvedValueOnce(consentVersion);

			const { wrapper } = await setup("privacy");
			await wrapper.find("[data-testid='consent-document-download']").trigger("click");

			expect(downloadFile).toHaveBeenCalledTimes(2);
		});

		it("should use the theme specific file name in thr", async () => {
			fetchLatestConsentVersion.mockResolvedValueOnce(privacyPolicyFactory.build());

			await setup("privacy", { theme: SchulcloudTheme.THR });

			expect(downloadFile).toHaveBeenCalledWith(expect.any(String), "pages.consentDocument.fileName.privacyThr");
		});
	});

	describe("when the school has no own document", () => {
		it("should open the default terms of use", async () => {
			fetchLatestConsentVersion.mockResolvedValueOnce(null);

			await setup("termsOfUse");

			expect(replaceMock).toHaveBeenCalledWith(
				`${DOCUMENT_BASE_DIR}brb/Willkommensordner/Datenschutz/Nutzungsordnung_Schueler-innen.pdf`
			);
			expect(downloadFile).not.toHaveBeenCalled();
		});

		it("should open the default privacy policy when the version has no document", async () => {
			fetchLatestConsentVersion.mockResolvedValueOnce({ ...privacyPolicyFactory.build(), consentData: undefined });

			await setup("privacy");

			expect(replaceMock).toHaveBeenCalledWith(
				`${DOCUMENT_BASE_DIR}brb/Onlineeinwilligung/Datenschutzerklaerung-Muster-Schulen-Onlineeinwilligung.pdf`
			);
		});
	});

	describe("title", () => {
		it.each([
			["termsOfUse", SchulcloudTheme.BRB, "common.words.termsOfUse"],
			["privacy", SchulcloudTheme.BRB, "common.words.privacyPolicy"],
			["privacy", SchulcloudTheme.THR, "components.legacy.footer.privacy_policy_thr"],
		] as const)("should show the title for %s in %s", async (consentType, theme, expectedTitle) => {
			fetchLatestConsentVersion.mockResolvedValueOnce(privacyPolicyFactory.build());

			const { wrapper } = await setup(consentType, { theme });

			expect(wrapper.find("h1").text()).toBe(expectedTitle);
		});
	});
});
