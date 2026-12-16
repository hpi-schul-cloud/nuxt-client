import ConsentDocumentPage from "./ConsentDocument.page.vue";
import { createTestAppStoreWithSchool, createTestEnvStore } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { ConsentDocumentResponse, ConsentType, SchulcloudTheme } from "@api-server";
import { useAppStore } from "@data-app";
import { useConsentDocument } from "@data-school";
import { createTestingPinia } from "@pinia/testing";
import { flushPromises } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { Mock } from "vitest";

vi.mock("@data-school", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@data-school")>();
	return { ...actual, useConsentDocument: vi.fn() };
});

describe("ConsentDocument page", () => {
	const DOCUMENT_BASE_DIR = "https://documents.example.com/";
	const originalLocation = window.location;
	let replaceMock: Mock;
	let fetchLatestDocument: Mock;
	let getDocumentFileUrl: Mock;

	const buildDocument = (): ConsentDocumentResponse => ({
		id: "versionId",
		title: "title",
		publishedAt: "2025-01-01T00:00:00.000Z",
		isSchoolDocument: true,
	});

	beforeEach(() => {
		setActivePinia(createTestingPinia());
		replaceMock = vi.fn();
		Object.defineProperty(window, "location", { value: { replace: replaceMock }, writable: true });
		fetchLatestDocument = vi.fn();
		getDocumentFileUrl = vi.fn((id: string, fileName: string) =>
			Promise.resolve(`/api/v3/consent-documents/${id}/file?fileName=${fileName}`)
		);
		vi.mocked(useConsentDocument).mockReturnValue({
			fetchLatestDocument,
			getDocumentFileUrl,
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
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: null });

			await setup(ConsentType.PRIVACY);

			expect(fetchLatestDocument).toHaveBeenCalledWith(ConsentType.PRIVACY, "schoolId");
		});
	});

	describe("when the user is logged out", () => {
		it("should request the consent version without a school", async () => {
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: null });

			await setup(ConsentType.TERMS_OF_USE, { isLoggedIn: false });

			expect(fetchLatestDocument).toHaveBeenCalledWith(ConsentType.TERMS_OF_USE, undefined);
		});
	});

	describe("when there is a document of the school or the instance", () => {
		it("should open the pdf of the document in this tab", async () => {
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: buildDocument() });

			await setup(ConsentType.PRIVACY);

			expect(getDocumentFileUrl).toHaveBeenCalledWith(
				"versionId",
				"pages.administration.school.index.schoolPolicy.fileName.pdf"
			);
			expect(replaceMock).toHaveBeenCalledWith(
				"/api/v3/consent-documents/versionId/file?fileName=pages.administration.school.index.schoolPolicy.fileName.pdf"
			);
		});

		it("should use the file name of the terms of use", async () => {
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: buildDocument() });

			await setup(ConsentType.TERMS_OF_USE);

			expect(getDocumentFileUrl).toHaveBeenCalledWith(
				"versionId",
				"pages.administration.school.index.termsOfUse.fileName.pdf"
			);
		});

		it("should use the theme specific file name in thr", async () => {
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: buildDocument() });

			await setup(ConsentType.PRIVACY, { theme: SchulcloudTheme.THR });

			expect(getDocumentFileUrl).toHaveBeenCalledWith("versionId", "pages.consentDocument.fileName.privacyThr.pdf");
		});

		it("should show the loading state until the pdf replaces the page", async () => {
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: buildDocument() });

			const { wrapper } = await setup(ConsentType.PRIVACY);

			const loading = wrapper.find('[data-testid="consent-document-loading"]');
			expect(loading.exists()).toBe(true);
			expect(loading.attributes("aria-label")).toBe("common.loading.text");
		});
	});

	describe("when the school has no own document", () => {
		it("should open the default terms of use", async () => {
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: null });

			await setup(ConsentType.TERMS_OF_USE);

			expect(replaceMock).toHaveBeenCalledWith(
				`${DOCUMENT_BASE_DIR}brb/Willkommensordner/Datenschutz/Nutzungsordnung_Schueler-innen.pdf`
			);
			expect(getDocumentFileUrl).not.toHaveBeenCalled();
		});
	});

	describe("when the lookup fails", () => {
		it("should show an error instead of the default document", async () => {
			fetchLatestDocument.mockResolvedValueOnce({ success: false, document: null });

			const { wrapper } = await setup(ConsentType.PRIVACY);

			expect(wrapper.find('[data-testid="consent-document-error"]').exists()).toBe(true);
			expect(replaceMock).not.toHaveBeenCalled();
		});

		it("should load the document again on retry", async () => {
			fetchLatestDocument
				.mockResolvedValueOnce({ success: false, document: null })
				.mockResolvedValueOnce({ success: true, document: null });

			const { wrapper } = await setup(ConsentType.PRIVACY);
			await wrapper.find('[data-testid="consent-document-retry"]').trigger("click");
			await flushPromises();

			expect(fetchLatestDocument).toHaveBeenCalledTimes(2);
			expect(wrapper.find('[data-testid="consent-document-error"]').exists()).toBe(false);
			expect(replaceMock).toHaveBeenCalled();
		});
	});

	describe("when the page is left before the lookup finishes", () => {
		it("should not redirect", async () => {
			let resolveLookup: (value: unknown) => void = () => undefined;
			fetchLatestDocument.mockReturnValueOnce(new Promise((resolve) => (resolveLookup = resolve)));

			const { wrapper } = await setup(ConsentType.PRIVACY);
			wrapper.unmount();
			resolveLookup({ success: true, document: buildDocument() });
			await flushPromises();

			expect(replaceMock).not.toHaveBeenCalled();
		});
	});

	describe("title", () => {
		it.each([
			[ConsentType.TERMS_OF_USE, SchulcloudTheme.BRB, "common.words.termsOfUse"],
			[ConsentType.PRIVACY, SchulcloudTheme.BRB, "common.words.privacyPolicy"],
			[ConsentType.PRIVACY, SchulcloudTheme.THR, "components.legacy.footer.privacy_policy_thr"],
		] as const)("should show the title for %s in %s", async (consentType, theme, expectedTitle) => {
			fetchLatestDocument.mockResolvedValueOnce({ success: true, document: buildDocument() });

			const { wrapper } = await setup(consentType, { theme });

			expect(wrapper.find("h1").text()).toBe(expectedTitle);
		});
	});
});
