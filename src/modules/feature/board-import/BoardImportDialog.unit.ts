import { BoardImportSource } from "./board-import-source";
import BoardImportDialog from "./BoardImportDialog.vue";
import BoardImportFileArea from "./BoardImportFileArea.vue";
import { boardImportJobResponseFactory, mockComposable, mockedPiniaStoreTyping } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import {
	BoardImportJobFailureReason,
	BoardImportJobResponse,
	BoardImportJobStatus,
	BoardImportSourceCheckResponse,
	BoardImportSourceCheckStatus,
	BoardImportTargetType,
} from "@api-board-import";
import { useBoardImportJob, useBoardImportJobsStore, useBoardImportSourceCheck } from "@data-board-import";
import { createTestingPinia } from "@pinia/testing";
import { DOMWrapper, flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { computed, nextTick, reactive, ref } from "vue";
import { VTextField } from "vuetify/components";

vi.mock("@data-board-import", async (importOriginal) => ({
	...(await importOriginal<typeof import("@data-board-import")>()),
	useBoardImportJob: vi.fn(),
	useBoardImportSourceCheck: vi.fn(),
}));

const mockRuntimeConfig = ref<Record<string, unknown>>({});
vi.mock("@data-runtime-config", () => ({
	useRuntimeConfigStore: () => reactive({ runtimeConfig: mockRuntimeConfig }),
}));

describe("@feature-board-import/BoardImportDialog", () => {
	let wrapper: ReturnType<typeof mount>;

	const LINK_CHECK_DEBOUNCE_MS = 500;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
		setActivePinia(createTestingPinia());
	});

	afterEach(() => {
		wrapper?.unmount();
		vi.clearAllMocks();
		vi.useRealTimers();
	});

	const setup = (options?: {
		job?: BoardImportJobResponse;
		hasError?: boolean;
		errorMessages?: string[];
		errorType?: string;
		runtimeConfig?: Record<string, unknown>;
		isOpen?: boolean;
	}) => {
		mockRuntimeConfig.value = options?.runtimeConfig ?? {};
		const job = ref(options?.job);
		const hasError = ref(options?.hasError ?? false);
		const errorType = ref(options?.errorType);
		const boardImportJob = mockComposable(useBoardImportJob, {
			job: computed(() => job.value),
			hasError: computed(() => hasError.value),
			errorMessages: ref(options?.errorMessages ?? []),
			errorType,
			isStarting: ref(false),
		});
		vi.mocked(useBoardImportJob).mockReturnValue(boardImportJob);

		const checkResult = ref<BoardImportSourceCheckResponse>();
		const isChecking = ref(false);
		const checkErrorType = ref<string>();
		const isNotChecked = ref(false);
		const sourceCheck = mockComposable(useBoardImportSourceCheck, {
			result: checkResult,
			isChecking,
			errorType: checkErrorType,
			isNotChecked,
		});
		vi.mocked(sourceCheck.reset).mockImplementation(() => {
			checkResult.value = undefined;
			checkErrorType.value = undefined;
			isNotChecked.value = false;
			isChecking.value = false;
		});
		vi.mocked(useBoardImportSourceCheck).mockReturnValue(sourceCheck);

		const targetType = BoardImportTargetType.ROOM;
		const targetId = "room-id";

		wrapper = mount(BoardImportDialog, {
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.job.titleFallback": "import from {source}",
								"feature-board-import.job.cardCount": "{imported} of {total} cards",
								"feature-board-import.dialog.source.detected": "detected {source}",
								"feature-board-import.dialog.help.shareTitle": "share {source}",
								"feature-board-import.dialog.help.exportTitle": "export {source}",
							},
						},
					}),
				],
			},
			props: {
				modelValue: options?.isOpen ?? true,
				targetType,
				targetId,
				"onUpdate:modelValue": (modelValue: boolean) => wrapper.setProps({ modelValue }),
			},
			attachTo: document.body,
		});

		const selectSource = (source: BoardImportSource) =>
			new DOMWrapper(getElement(`board-import-source-${source}`)?.querySelector("input")).setValue(true);
		const getSelectedSource = () =>
			document.querySelector<HTMLInputElement>("[data-testid='board-import-source'] input:checked")?.value;
		const answerCheck = async (
			sourceType: string,
			status: BoardImportSourceCheckStatus = BoardImportSourceCheckStatus.READABLE,
			board = { title: "Board title", sectionCount: 2, cardCount: 1 }
		) => {
			checkResult.value = {
				sourceType,
				status,
				board: status === BoardImportSourceCheckStatus.READABLE ? board : undefined,
			};
			await flushPromises();
		};
		const enterLink = async (link: string) => {
			await wrapper.findComponent(VTextField).setValue(link);
			vi.advanceTimersByTime(LINK_CHECK_DEBOUNCE_MS);
			await flushPromises();
		};
		const enterCheckedLink = async (link: string, sourceType: string = BoardImportSource.TASKCARDS) => {
			await enterLink(link);
			await answerCheck(sourceType);
		};
		const failStart = async (type: string) => {
			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");
			await flushPromises();
			errorType.value = type;
			hasError.value = true;
			await nextTick();
		};

		return {
			wrapper,
			boardImportJob,
			sourceCheck,
			job,
			checkResult,
			isChecking,
			checkErrorType,
			isNotChecked,
			targetType,
			targetId,
			selectSource,
			getSelectedSource,
			answerCheck,
			enterLink,
			enterCheckedLink,
			failStart,
		};
	};

	const getElement = (testId: string) => document.querySelector<HTMLElement>(`[data-testid='${testId}']`);

	describe("when no import was started", () => {
		it("should offer the three sources and select TaskCards", () => {
			const { getSelectedSource } = setup();

			const labels = [...document.querySelectorAll("[data-testid='board-import-source'] label")].map((label) =>
				label.textContent?.trim()
			);

			expect(labels).toEqual(["Edumaps", "TaskCards", "Padlet"]);
			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
		});

		it("should show the link field and no file area", () => {
			const { wrapper } = setup();

			expect(wrapper.findComponent(VTextField).exists()).toBe(true);
			expect(wrapper.findComponent(BoardImportFileArea).exists()).toBe(false);
		});

		it("should show the facts about the import", () => {
			setup();

			expect(getElement("board-import-good-to-know")?.querySelectorAll("li")).toHaveLength(5);
		});

		it("should disable the start button while the link is empty", () => {
			const { wrapper } = setup();

			const startButton = wrapper.findComponent("[data-testid='board-import-dialog-confirm']");

			expect(startButton.attributes("disabled")).toBeDefined();
		});

		it("should start the import with the link and the target", async () => {
			const { wrapper, boardImportJob, targetType, targetId, enterCheckedLink } = setup();
			const link = "https://example.com/board";

			await enterCheckedLink(link);
			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

			expect(boardImportJob.startImport).toHaveBeenCalledWith(link, targetType, targetId);
		});

		it("should start the import when the user presses Enter in the link field", async () => {
			const { wrapper, boardImportJob, targetType, targetId, enterCheckedLink } = setup();
			const link = "https://example.com/board";

			await enterCheckedLink(link);
			await wrapper.findComponent(VTextField).find("input").trigger("keydown", { key: "Enter" });

			expect(boardImportJob.startImport).toHaveBeenCalledWith(link, targetType, targetId);
		});

		it("should not start the import when the user presses Enter in the empty link field", async () => {
			const { wrapper, boardImportJob } = setup();

			await wrapper.findComponent(VTextField).find("input").trigger("keydown", { key: "Enter" });

			expect(boardImportJob.startImport).not.toHaveBeenCalled();
		});

		it("should remove the spaces around the link", async () => {
			const { wrapper, boardImportJob, targetType, targetId, enterCheckedLink } = setup();
			const link = "https://example.com/board";

			await enterCheckedLink(`  ${link}\n`);
			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

			expect(boardImportJob.startImport).toHaveBeenCalledWith(link, targetType, targetId);
		});

		it("should not start the import when the user presses Enter before the check passed", async () => {
			const { wrapper, boardImportJob, enterLink } = setup();

			await enterLink("https://example.com/board");
			await wrapper.findComponent(VTextField).find("input").trigger("keydown", { key: "Enter" });

			expect(boardImportJob.startImport).not.toHaveBeenCalled();
		});

		it("should disable the start button while the link has only spaces", async () => {
			const { wrapper } = setup();

			await wrapper.findComponent(VTextField).setValue("   ");
			const startButton = wrapper.findComponent("[data-testid='board-import-dialog-confirm']");

			expect(startButton.attributes("disabled")).toBeDefined();
		});
	});

	describe("when the user selects the source", () => {
		it("should keep the focus in the dialog when the user presses Shift+Tab on the selected source", async () => {
			setup();
			const selectedSource = getElement("board-import-source-taskcards")?.querySelector("input");
			selectedSource?.focus();

			await new DOMWrapper(selectedSource).trigger("keydown", {
				key: "Tab",
				shiftKey: true,
			});

			expect(document.activeElement).toBe(getElement("board-import-dialog-cancel"));
		});

		it("should show the file area in place of the link field for Edumaps", async () => {
			const { wrapper, selectSource } = setup();

			await selectSource(BoardImportSource.EDUMAPS);

			expect(wrapper.findComponent(BoardImportFileArea).exists()).toBe(true);
			expect(wrapper.findComponent(VTextField).exists()).toBe(false);
			expect(getElement("board-import-edumaps-link-notice")).toBeNull();
		});

		it("should keep the file and the link when the source changes", async () => {
			const { wrapper, selectSource, enterLink } = setup();
			const link = "https://www.taskcards.de/#/board/1";
			const file = new File(["{}"], "board.json");
			await enterLink(link);
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(file);

			await selectSource(BoardImportSource.TASKCARDS);
			const keptLink = wrapper.findComponent(VTextField).props("modelValue");
			await selectSource(BoardImportSource.EDUMAPS);

			expect(keptLink).toBe(link);
			expect(wrapper.findComponent(BoardImportFileArea).props("modelValue")).toBe(file);
		});

		it("should start the import of the file when a link is also entered", async () => {
			const { wrapper, boardImportJob, selectSource, enterLink, answerCheck } = setup();
			await enterLink("https://www.taskcards.de/#/board/1");
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));
			await flushPromises();
			await answerCheck(BoardImportSource.EDUMAPS);

			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");
			await flushPromises();

			expect(boardImportJob.startFileImport).toHaveBeenCalled();
			expect(boardImportJob.startImport).not.toHaveBeenCalled();
		});

		it("should keep a link of an unknown source", async () => {
			const { wrapper, selectSource, enterLink } = setup();
			const link = "https://example.com/board";
			await enterLink(link);

			await selectSource(BoardImportSource.PADLET);

			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(link);
		});
	});

	describe("when the check finds that the link belongs to another source", () => {
		it("should select Padlet for a Padlet link and keep the link", async () => {
			const { wrapper, getSelectedSource, enterCheckedLink } = setup();
			const link = "https://padlet.com/user/board-1";

			await enterCheckedLink(link, BoardImportSource.PADLET);

			expect(getSelectedSource()).toBe(BoardImportSource.PADLET);
			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(link);
			expect(getElement("board-import-source-detected")?.textContent?.trim()).toBe("detected Padlet");
		});

		it("should select TaskCards for a TaskCards link", async () => {
			const { selectSource, getSelectedSource, enterCheckedLink } = setup();
			await selectSource(BoardImportSource.PADLET);

			await enterCheckedLink("https://nibis.taskcards.app/#/board/1", BoardImportSource.TASKCARDS);

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
		});

		it("should not reset the check when it changes the source", async () => {
			const { checkResult, enterCheckedLink } = setup();

			await enterCheckedLink("https://padlet.com/user/board-1", BoardImportSource.PADLET);

			expect(checkResult.value?.status).toBe(BoardImportSourceCheckStatus.READABLE);
		});

		it("should remove the detected source when the user clears the link", async () => {
			const { wrapper, enterCheckedLink } = setup();
			await enterCheckedLink("https://padlet.com/user/board-1", BoardImportSource.PADLET);

			await wrapper.findComponent(VTextField).setValue("");

			expect(getElement("board-import-source-detected")?.textContent?.trim()).toBe("");
		});
	});

	describe("when the link belongs to a file source", () => {
		const setupFileRequired = async () => {
			const context = setup();
			await context.enterLink("https://www.edumaps.de/1/2/abc");
			await context.answerCheck(BoardImportSource.EDUMAPS, BoardImportSourceCheckStatus.FILE_REQUIRED);

			return context;
		};

		it("should change to the file area with a notice and empty the link", async () => {
			const { wrapper, getSelectedSource } = await setupFileRequired();

			expect(getSelectedSource()).toBe(BoardImportSource.EDUMAPS);
			expect(wrapper.findComponent(BoardImportFileArea).exists()).toBe(true);
			expect(wrapper.findComponent(VTextField).exists()).toBe(false);
			expect(getElement("board-import-edumaps-link-notice")).not.toBeNull();
		});

		it("should move the focus to the selected source", async () => {
			await setupFileRequired();

			expect(document.activeElement).toBe(getElement("board-import-source-edumaps")?.querySelector("input"));
		});

		it("should remove the notice when the user selects a source", async () => {
			const { selectSource } = await setupFileRequired();

			await selectSource(BoardImportSource.TASKCARDS);
			await selectSource(BoardImportSource.EDUMAPS);

			expect(getElement("board-import-edumaps-link-notice")).toBeNull();
		});

		it("should remove the notice when the user selects a file", async () => {
			const { wrapper } = await setupFileRequired();

			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));

			expect(getElement("board-import-edumaps-link-notice")).toBeNull();
		});

		it("should keep the start disabled", async () => {
			const { wrapper } = await setupFileRequired();

			const startButton = wrapper.findComponent("[data-testid='board-import-dialog-confirm']");

			expect(startButton.attributes("disabled")).toBeDefined();
		});
	});

	describe("when the user enters a link", () => {
		const startButtonOf = (wrapper: ReturnType<typeof mount>) =>
			wrapper.findComponent("[data-testid='board-import-dialog-confirm']");

		it("should check the trimmed link one time after the debounce time", async () => {
			const { wrapper, sourceCheck } = setup();
			const link = "https://example.com/board";

			await wrapper.findComponent(VTextField).setValue(`  ${link} `);
			vi.advanceTimersByTime(LINK_CHECK_DEBOUNCE_MS);
			await flushPromises();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
			expect(sourceCheck.checkLink).toHaveBeenCalledWith(link);
		});

		it("should not check the link before the debounce time ended", async () => {
			const { wrapper, sourceCheck } = setup();

			await wrapper.findComponent(VTextField).setValue("https://example.com/board");
			vi.advanceTimersByTime(LINK_CHECK_DEBOUNCE_MS - 1);

			expect(sourceCheck.checkLink).not.toHaveBeenCalled();
		});

		it("should reset the check when the user empties the link", async () => {
			const { wrapper, sourceCheck, enterLink } = setup();
			await enterLink("https://example.com/board");
			vi.mocked(sourceCheck.reset).mockClear();

			await enterLink("");

			expect(sourceCheck.reset).toHaveBeenCalled();
			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
			expect(startButtonOf(wrapper).attributes("disabled")).toBeDefined();
		});

		it("should disable the start button during the debounce time", async () => {
			const { wrapper } = setup();

			await wrapper.findComponent(VTextField).setValue("https://example.com/board");

			expect(startButtonOf(wrapper).attributes("disabled")).toBeDefined();
		});

		it("should disable the start button and show the progress during the check", async () => {
			const { wrapper, enterLink, isChecking } = setup();

			await enterLink("https://example.com/board");
			isChecking.value = true;
			await flushPromises();

			expect(startButtonOf(wrapper).attributes("disabled")).toBeDefined();
			expect(getElement("board-import-preview-checking")).not.toBeNull();
		});
	});

	describe("when the check found a readable board", () => {
		it("should show the preview, enable the start button and select the source of the answer", async () => {
			const { wrapper, enterCheckedLink, getSelectedSource } = setup();

			await enterCheckedLink("https://padlet.com/user/board-1", BoardImportSource.PADLET);

			expect(getElement("board-import-preview-title")?.textContent?.trim()).toBe("Board title");
			expect(getElement("board-import-preview-counts")).not.toBeNull();
			expect(
				wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")
			).toBeUndefined();
			expect(getSelectedSource()).toBe(BoardImportSource.PADLET);
		});
	});

	describe("when the user changes the link after a successful check", () => {
		it("should remove the preview and disable the start button before the debounce time ended", async () => {
			const { wrapper, enterCheckedLink } = setup();
			await enterCheckedLink("https://example.com/board");

			await wrapper.findComponent(VTextField).setValue("https://example.com/other");

			expect(getElement("board-import-preview-title")).toBeNull();
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
		});
	});

	describe.each([
		[BoardImportSourceCheckStatus.LINK_NOT_A_BOARD, "feature-board-import.dialog.check.linkNotABoard"],
		[BoardImportSourceCheckStatus.BOARD_NOT_SHARED, "feature-board-import.dialog.check.boardNotShared"],
		[BoardImportSourceCheckStatus.BOARD_TYPE_NOT_SUPPORTED, "feature-board-import.dialog.check.boardTypeNotSupported"],
	])("when the check found the status %s", (status, expectedKey) => {
		it("should show the text at the link field and disable the start button", async () => {
			const { wrapper, enterLink, answerCheck } = setup();
			await enterLink("https://example.com/board");

			await answerCheck(BoardImportSource.TASKCARDS, status);

			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([expectedKey]);
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
			expect(getElement("board-import-preview-title")).toBeNull();
		});
	});

	describe("when the board is not shared", () => {
		it("should open the help", async () => {
			const { enterLink, answerCheck } = setup();
			await enterLink("https://example.com/board");

			await answerCheck(BoardImportSource.TASKCARDS, BoardImportSourceCheckStatus.BOARD_NOT_SHARED);

			expect(getElement("board-import-help-toggle")?.getAttribute("aria-expanded")).toBe("true");
		});

		it("should open the help also when the answer changes the source", async () => {
			const { enterLink, answerCheck } = setup();
			await enterLink("https://padlet.com/user/board-1");

			await answerCheck(BoardImportSource.PADLET, BoardImportSourceCheckStatus.BOARD_NOT_SHARED);

			expect(getElement("board-import-help-toggle")?.getAttribute("aria-expanded")).toBe("true");
		});
	});

	describe("when the check did not finish", () => {
		it("should show the note and enable the start button", async () => {
			const { wrapper, enterLink, isNotChecked } = setup();
			await enterLink("https://example.com/board");

			isNotChecked.value = true;
			await flushPromises();

			expect(getElement("board-import-preview-not-checked")).not.toBeNull();
			expect(
				wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")
			).toBeUndefined();
		});

		it("should treat an error type without a visible text as not checked", async () => {
			const { wrapper, enterLink, checkErrorType } = setup();
			await enterLink("https://example.com/board");

			checkErrorType.value = "FORBIDDEN";
			await flushPromises();

			expect(getElement("board-import-preview-not-checked")).not.toBeNull();
			expect(
				wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")
			).toBeUndefined();
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([]);
		});
	});

	describe("when the link is rejected", () => {
		it("should show the text of the error type at the link field and disable the start button", async () => {
			const { wrapper, enterLink, checkErrorType } = setup();
			await enterLink("https://example.com/board");

			checkErrorType.value = "BOARD_IMPORT_SOURCE_UNKNOWN";
			await flushPromises();

			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkRejected.sourceUnknown",
			]);
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
		});
	});

	describe("when the check of a link finds that the source is switched off", () => {
		it("should show the text at the link field and disable the start button", async () => {
			const { wrapper, enterLink, checkErrorType } = setup();
			await enterLink("https://padlet.com/user/board-1");

			checkErrorType.value = "BOARD_IMPORT_SOURCE_DISABLED";
			await flushPromises();

			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkRejected.sourceDisabled",
			]);
			expect(getElement("board-import-source-error")?.textContent).toBe("");
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
		});
	});

	describe("when the check of a file finds that the source is switched off", () => {
		it("should show the text at the source selection", async () => {
			const { selectSource, wrapper, checkErrorType } = setup();
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));
			await flushPromises();

			checkErrorType.value = "BOARD_IMPORT_SOURCE_DISABLED";
			await flushPromises();

			expect(getElement("board-import-source-error")?.textContent).toBe(
				"feature-board-import.dialog.linkRejected.sourceDisabled"
			);
		});
	});

	describe("when the server rejects the link with a validation error", () => {
		it("should show the text for an invalid link at the link field and disable the start button", async () => {
			const { wrapper, enterLink, checkErrorType } = setup();
			await enterLink("hello");

			checkErrorType.value = "API_VALIDATION_ERROR";
			await flushPromises();

			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkRejected.invalid",
			]);
			expect(getElement("board-import-preview-not-checked")).toBeNull();
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
		});

		it("should count the same error of a file check as not checked", async () => {
			const { wrapper, selectSource, checkErrorType } = setup();
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));
			await flushPromises();

			checkErrorType.value = "API_VALIDATION_ERROR";
			await flushPromises();

			expect(getElement("board-import-preview-not-checked")).not.toBeNull();
		});
	});

	describe("when the board is not shared and the user comes back", () => {
		const setupNotShared = async (
			status: BoardImportSourceCheckStatus = BoardImportSourceCheckStatus.BOARD_NOT_SHARED
		) => {
			const context = setup();
			await context.enterLink("https://example.com/board");
			await context.answerCheck(BoardImportSource.TASKCARDS, status);

			return context;
		};

		it("should check the same link again when the window gets the focus", async () => {
			const { sourceCheck } = await setupNotShared();

			window.dispatchEvent(new Event("focus"));
			await flushPromises();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(2);
			expect(sourceCheck.checkLink).toHaveBeenLastCalledWith("https://example.com/board");
		});

		it("should check the same link again when the user presses Enter", async () => {
			const { wrapper, sourceCheck } = await setupNotShared();

			await wrapper.findComponent(VTextField).find("input").trigger("keydown", { key: "Enter" });

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(2);
		});

		it("should not check again for another status", async () => {
			const { sourceCheck } = await setupNotShared(BoardImportSourceCheckStatus.LINK_NOT_A_BOARD);

			window.dispatchEvent(new Event("focus"));
			await flushPromises();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
		});

		it("should not check again when the dialog is closed", async () => {
			const { wrapper, sourceCheck } = await setupNotShared();
			await wrapper.setProps({ modelValue: false });

			window.dispatchEvent(new Event("focus"));
			await flushPromises();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
		});
	});

	describe("when the answer of a file check has a status of the link field", () => {
		it("should show the note and enable the start button", async () => {
			const { wrapper, selectSource, answerCheck } = setup();
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));
			await flushPromises();

			await answerCheck(BoardImportSource.EDUMAPS, BoardImportSourceCheckStatus.BOARD_TYPE_NOT_SUPPORTED);

			expect(getElement("board-import-preview-not-checked")).not.toBeNull();
			expect(
				wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")
			).toBeUndefined();
		});
	});

	describe("when the answer has a status that the dialog cannot show", () => {
		it("should show the note and enable the start button", async () => {
			const { wrapper, enterLink, answerCheck } = setup();
			await enterLink("https://example.com/board");

			await answerCheck("unknown-source", BoardImportSourceCheckStatus.FILE_REQUIRED);

			expect(getElement("board-import-preview-not-checked")).not.toBeNull();
			expect(
				wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")
			).toBeUndefined();
		});
	});

	describe("when the user changed the link and the check did not start yet", () => {
		it("should show the checking state until the check ends", async () => {
			const { wrapper } = setup();

			await wrapper.findComponent(VTextField).setValue("https://example.com/board");

			expect(getElement("board-import-preview-checking")).not.toBeNull();

			vi.advanceTimersByTime(LINK_CHECK_DEBOUNCE_MS);
			await flushPromises();

			expect(getElement("board-import-preview-checking")).toBeNull();
		});

		it("should show no checking state for an empty link", async () => {
			const { wrapper } = setup();

			await wrapper.findComponent(VTextField).setValue("   ");

			expect(getElement("board-import-preview-checking")).toBeNull();
		});
	});

	describe("when the user changes the source after a check", () => {
		it("should reset the check and remove the preview", async () => {
			const { sourceCheck, selectSource, enterCheckedLink } = setup();
			await enterCheckedLink("https://example.com/board");
			vi.mocked(sourceCheck.reset).mockClear();

			await selectSource(BoardImportSource.PADLET);

			expect(sourceCheck.reset).toHaveBeenCalled();
			expect(getElement("board-import-preview-title")).toBeNull();
		});

		it("should check the kept link again and keep the start button disabled until the answer", async () => {
			const { wrapper, sourceCheck, selectSource, enterCheckedLink } = setup();
			await enterCheckedLink("https://example.com/board");

			await selectSource(BoardImportSource.PADLET);

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(2);
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
		});
	});

	describe("when the user changes the source right after typing a link", () => {
		it("should send one check only", async () => {
			const { wrapper, sourceCheck, selectSource } = setup();

			await wrapper.findComponent(VTextField).setValue("https://example.com/board");
			await selectSource(BoardImportSource.PADLET);
			vi.advanceTimersByTime(LINK_CHECK_DEBOUNCE_MS);
			await flushPromises();

			expect(sourceCheck.checkLink).toHaveBeenCalledTimes(1);
		});
	});

	describe("when a file is kept and the link answer requires a file", () => {
		it("should check the kept file again and permit the start after a successful check", async () => {
			const { wrapper, sourceCheck, selectSource, enterLink, answerCheck } = setup();
			const content = "{}";
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File([content], "board.json"));
			await flushPromises();
			await selectSource(BoardImportSource.TASKCARDS);
			await enterLink("https://www.edumaps.de/1/2/abc");

			await answerCheck(BoardImportSource.EDUMAPS, BoardImportSourceCheckStatus.FILE_REQUIRED);
			await answerCheck(BoardImportSource.EDUMAPS);

			expect(sourceCheck.checkFile).toHaveBeenCalledTimes(2);
			expect(sourceCheck.checkFile).toHaveBeenLastCalledWith(BoardImportSource.EDUMAPS, content);
			expect(
				wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")
			).toBeUndefined();
		});
	});

	describe("when a kept file meets a changed source", () => {
		it("should check the file again when the user selects the file source again", async () => {
			const { wrapper, sourceCheck, selectSource } = setup();
			const content = "{}";
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File([content], "board.json"));
			await flushPromises();
			await selectSource(BoardImportSource.TASKCARDS);

			await selectSource(BoardImportSource.EDUMAPS);

			expect(sourceCheck.checkFile).toHaveBeenCalledTimes(2);
			expect(sourceCheck.checkFile).toHaveBeenLastCalledWith(BoardImportSource.EDUMAPS, content);
		});
	});

	describe("when the dialog opens again", () => {
		it("should reset the check, show no preview and disable the start button", async () => {
			const { wrapper, sourceCheck, enterCheckedLink } = setup();
			await enterCheckedLink("https://example.com/board");
			vi.mocked(sourceCheck.reset).mockClear();

			await wrapper.setProps({ modelValue: false });
			await wrapper.setProps({ modelValue: true });

			expect(sourceCheck.reset).toHaveBeenCalled();
			expect(getElement("board-import-preview-title")).toBeNull();
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
		});
	});

	describe("when a source is switched off", () => {
		it("should offer only the other sources", () => {
			setup({ runtimeConfig: { BOARD_IMPORT_PADLET_ENABLED: false } });

			expect(getElement("board-import-source-padlet")).toBeNull();
			expect(getElement("board-import-source-edumaps")).not.toBeNull();
			expect(getElement("board-import-source-taskcards")).not.toBeNull();
		});

		it("should select the first other source when TaskCards is switched off", () => {
			const { getSelectedSource } = setup({ runtimeConfig: { BOARD_IMPORT_TASKCARDS_ENABLED: false } });

			expect(getSelectedSource()).toBe(BoardImportSource.EDUMAPS);
		});

		it("should select another source when the selected source is switched off later", async () => {
			const { getSelectedSource } = setup();

			mockRuntimeConfig.value = { BOARD_IMPORT_TASKCARDS_ENABLED: false };
			await nextTick();

			expect(getSelectedSource()).toBe(BoardImportSource.EDUMAPS);
		});

		it("should show an error and not select the source for a link of this source", async () => {
			const { wrapper, getSelectedSource, enterCheckedLink } = setup({
				runtimeConfig: { BOARD_IMPORT_PADLET_ENABLED: false },
			});
			const link = "https://padlet.com/user/board-1";

			await enterCheckedLink(link, BoardImportSource.PADLET);

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(link);
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkRejected.sourceDisabled",
			]);
			expect(getElement("board-import-source-detected")?.textContent?.trim()).toBe("");
		});

		it("should disable the start button for a link of this source", async () => {
			const { wrapper, enterCheckedLink } = setup({ runtimeConfig: { BOARD_IMPORT_PADLET_ENABLED: false } });

			await enterCheckedLink("https://padlet.com/user/board-1", BoardImportSource.PADLET);

			const startButton = wrapper.findComponent("[data-testid='board-import-dialog-confirm']");
			expect(startButton.attributes("disabled")).toBeDefined();
		});

		it("should keep the link field for an Edumaps link when Edumaps is switched off", async () => {
			const { wrapper, getSelectedSource, enterLink, answerCheck } = setup({
				runtimeConfig: { BOARD_IMPORT_EDUMAPS_ENABLED: false },
			});

			await enterLink("https://www.edumaps.de/1/2/abc");
			await answerCheck(BoardImportSource.EDUMAPS, BoardImportSourceCheckStatus.FILE_REQUIRED);

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
			expect(wrapper.findComponent(VTextField).exists()).toBe(true);
		});
	});

	describe("when the user opens the help", () => {
		const setupHelp = () => {
			const context = setup();
			const toggle = new DOMWrapper(getElement("board-import-help-toggle"));

			return { ...context, toggle };
		};

		it("should name the selected source in the title", async () => {
			const { toggle, selectSource } = setupHelp();

			expect(toggle.text()).toBe("share TaskCards");

			await selectSource(BoardImportSource.EDUMAPS);

			expect(toggle.text()).toBe("export Edumaps");
		});

		it("should show the steps of the selected source", async () => {
			const { toggle } = setupHelp();

			await toggle.trigger("click");

			const steps = [...(getElement("board-import-help")?.querySelectorAll("li") ?? [])].map(
				(step) => step.textContent
			);
			expect(toggle.attributes("aria-expanded")).toBe("true");
			expect(steps).toEqual([1, 2, 3, 4].map((step) => `feature-board-import.dialog.help.taskcards.step${step}`));
		});

		it("should be closed at first and after the source changes", async () => {
			const { toggle, selectSource } = setupHelp();

			expect(toggle.attributes("aria-expanded")).toBe("false");

			await toggle.trigger("click");
			await selectSource(BoardImportSource.PADLET);

			expect(toggle.attributes("aria-expanded")).toBe("false");
		});
	});

	describe("when the user selects a file", () => {
		const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;

		const setupFile = async (options?: { size?: number; text?: Promise<string> }) => {
			const context = setup();
			const content = '{"title":"Board"}';
			const file = new File([content], "edumaps-testboard.json", { type: "application/json" });
			if (options?.size !== undefined) Object.defineProperty(file, "size", { value: options.size });
			const textSpy = vi.spyOn(file, "text");
			if (options?.text) textSpy.mockReturnValueOnce(options.text);

			await context.selectSource(BoardImportSource.EDUMAPS);
			await context.wrapper.findComponent(BoardImportFileArea).setValue(file);
			await flushPromises();
			const startButton = context.wrapper.findComponent("[data-testid='board-import-dialog-confirm']");
			const getFileErrors = () => context.wrapper.findComponent(BoardImportFileArea).props("errorMessages");

			return { ...context, content, textSpy, startButton, getFileErrors };
		};

		it("should render the native file input below the test id", async () => {
			const { selectSource } = setup();

			await selectSource(BoardImportSource.EDUMAPS);
			const input = document.querySelector<HTMLInputElement>('[data-testid="board-import-file"] input[type="file"]');

			expect(input?.accept).toBe(".json,application/json");
		});

		it("should check the text of the file with the type Edumaps", async () => {
			const { sourceCheck, content } = await setupFile();

			expect(sourceCheck.checkFile).toHaveBeenCalledTimes(1);
			expect(sourceCheck.checkFile).toHaveBeenCalledWith(BoardImportSource.EDUMAPS, content);
		});

		it("should keep the start button disabled until the check passed", async () => {
			const { startButton, answerCheck } = await setupFile();

			expect(startButton.attributes("disabled")).toBeDefined();

			await answerCheck(BoardImportSource.EDUMAPS);

			expect(startButton.attributes("disabled")).toBeUndefined();
		});

		it("should start the import with the text that was read and the target", async () => {
			const { boardImportJob, content, startButton, targetType, targetId, answerCheck, textSpy } = await setupFile();
			await answerCheck(BoardImportSource.EDUMAPS);

			await startButton.trigger("click");
			await flushPromises();

			expect(boardImportJob.startFileImport).toHaveBeenCalledWith("edumaps", content, targetType, targetId);
			expect(boardImportJob.startImport).not.toHaveBeenCalled();
			expect(textSpy).toHaveBeenCalledTimes(1);
		});

		it("should check a file that has the maximum size", async () => {
			const { sourceCheck } = await setupFile({ size: MAX_FILE_SIZE_BYTES });

			expect(sourceCheck.checkFile).toHaveBeenCalled();
		});

		it("should show an error and not read a file that is too large", async () => {
			const { getFileErrors, startButton, textSpy, sourceCheck } = await setupFile({ size: MAX_FILE_SIZE_BYTES + 1 });

			expect(getFileErrors()).toEqual(["feature-board-import.dialog.fileTooLarge"]);
			expect(startButton.attributes("disabled")).toBeDefined();
			expect(textSpy).not.toHaveBeenCalled();
			expect(sourceCheck.checkFile).not.toHaveBeenCalled();
		});

		it("should disable the start button while the file is read", async () => {
			const { boardImportJob, sourceCheck, startButton } = await setupFile({
				text: Promise.withResolvers<string>().promise,
			});

			await startButton.trigger("click");

			expect(startButton.attributes("disabled")).toBeDefined();
			expect(sourceCheck.checkFile).not.toHaveBeenCalled();
			expect(boardImportJob.startFileImport).not.toHaveBeenCalled();
		});

		it("should enable the start button after the dialog closes while a read does not end", async () => {
			const { wrapper, enterCheckedLink } = await setupFile({ text: Promise.withResolvers<string>().promise });

			await wrapper.setProps({ modelValue: false });
			await wrapper.setProps({ modelValue: true });
			await enterCheckedLink("https://example.com/board");

			const reopenedStartButton = wrapper.findComponent("[data-testid='board-import-dialog-confirm']");
			expect(reopenedStartButton.attributes("disabled")).toBeUndefined();
		});

		it("should show an error and not check the file when it cannot be read", async () => {
			const { getFileErrors, sourceCheck, startButton } = await setupFile({
				text: Promise.reject(new DOMException("The file could not be read.", "NotReadableError")),
			});

			expect(getFileErrors()).toEqual(["feature-board-import.dialog.fileUnreadable"]);
			expect(sourceCheck.checkFile).not.toHaveBeenCalled();
			expect(startButton.attributes("disabled")).toBeDefined();
		});

		it("should clear the read error and check when the user selects the same file again", async () => {
			const { wrapper, getFileErrors, sourceCheck, content, textSpy } = await setupFile({
				text: Promise.reject(new DOMException("The file could not be read.", "NotReadableError")),
			});
			const fileArea = wrapper.findComponent(BoardImportFileArea);
			const file = fileArea.props("modelValue") as File;
			textSpy.mockResolvedValueOnce(content);

			await fileArea.setValue(null);
			await fileArea.setValue(file);
			await flushPromises();

			expect(getFileErrors()).toEqual([]);
			expect(sourceCheck.checkFile).toHaveBeenCalledWith(BoardImportSource.EDUMAPS, content);
		});

		it("should not check the file when the dialog closes while the file is read", async () => {
			const { promise, resolve } = Promise.withResolvers<string>();
			const { wrapper, sourceCheck, content } = await setupFile({ text: promise });

			await wrapper.setProps({ modelValue: false });
			resolve(content);
			await flushPromises();

			expect(sourceCheck.checkFile).not.toHaveBeenCalled();
		});

		it("should show the form with the first source and without the file after the dialog closes", async () => {
			const { wrapper, selectSource, getSelectedSource } = await setupFile();

			await wrapper.setProps({ modelValue: false });
			await wrapper.setProps({ modelValue: true });

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);

			await selectSource(BoardImportSource.EDUMAPS);

			expect(wrapper.findComponent(BoardImportFileArea).props("modelValue")).toBeNull();
		});
	});

	describe("when the start of the import failed", () => {
		it.each([["BOARD_IMPORT_LINK_INVALID"], ["BOARD_IMPORT_SOURCE_UNKNOWN"]])(
			"should show the error %s at the link field",
			async (errorType) => {
				const { wrapper, failStart, enterCheckedLink } = setup();
				await enterCheckedLink("https://example.com/board");

				await failStart(errorType);

				expect(wrapper.findComponent(VTextField).props("errorMessages")).toHaveLength(1);
				expect(getElement("board-import-error")).toBeNull();
			}
		);

		it("should show the error of a file at the file area", async () => {
			const { wrapper, selectSource, failStart, answerCheck } = setup();
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["text"], "board.json"));
			await flushPromises();
			await answerCheck(BoardImportSource.EDUMAPS);

			await failStart("BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON");

			expect(wrapper.findComponent(BoardImportFileArea).props("errorMessages")).toEqual([
				"feature-board-import.dialog.fileRejected.notJson",
			]);
			expect(getElement("board-import-error")).toBeNull();
		});

		it("should show the error of a source that is off at the source selection", async () => {
			const { wrapper, failStart, enterCheckedLink } = setup();
			await enterCheckedLink("https://padlet.com/user/board-1", BoardImportSource.PADLET);

			await failStart("BOARD_IMPORT_SOURCE_DISABLED");

			expect(getElement("board-import-source-error")?.textContent).toBe(
				"feature-board-import.dialog.linkRejected.sourceDisabled"
			);
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([]);
		});

		it("should show an error that belongs to no field below the form", async () => {
			const { wrapper, failStart, enterCheckedLink } = setup();
			await enterCheckedLink("https://padlet.com/user/board-1", BoardImportSource.PADLET);

			await failStart("BOARD_IMPORT_JOB_LIMIT_REACHED");

			expect(getElement("board-import-error")?.textContent).toContain("feature-board-import.dialog.jobLimitReached");
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([]);
		});

		it("should show an error of a field that the source does not show below the form", async () => {
			const { wrapper, selectSource, failStart, answerCheck } = setup();
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));
			await flushPromises();
			await answerCheck(BoardImportSource.EDUMAPS);

			await failStart("BOARD_IMPORT_SOURCE_UNKNOWN");

			expect(getElement("board-import-error")?.textContent).toContain(
				"feature-board-import.dialog.linkRejected.sourceUnknown"
			);
		});

		it("should remove the error when the link changes", async () => {
			const { wrapper, failStart, enterCheckedLink } = setup();
			await enterCheckedLink("https://example.com/board");
			await failStart("BOARD_IMPORT_SOURCE_UNKNOWN");

			await wrapper.findComponent(VTextField).setValue("https://example.com/other");

			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([]);
		});
	});

	describe("when an import was started", () => {
		it("should move the focus to the close button", async () => {
			const { wrapper, job } = setup();
			await wrapper.findComponent(VTextField).setValue("https://example.com/board");

			job.value = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.WAITING });
			await flushPromises();

			expect(document.activeElement).toBe(getElement("board-import-dialog-cancel"));
		});

		it.each([BoardImportJobStatus.WAITING, BoardImportJobStatus.RUNNING])(
			"should show the status %s as a sentence, the progress bar and the hint in place of the form",
			(status) => {
				const { wrapper } = setup({ job: boardImportJobResponseFactory.build({ status }) });
				const statusElement = getElement("board-import-job-status");

				expect(statusElement?.textContent?.trim()).toBe(`feature-board-import.dialog.status.${status}`);
				expect(statusElement?.dataset.status).toBe(status);
				expect(getElement("board-import-progress")).not.toBeNull();
				expect(getElement("board-import-close-hint")).not.toBeNull();
				expect(wrapper.findComponent("[data-testid='board-import-link']").exists()).toBe(false);
			}
		);

		it("should show the title of the board as the title of the dialog", () => {
			setup({ job: boardImportJobResponseFactory.build({ title: "Board title" }) });

			expect(getElement("board-import-dialog-title")?.textContent?.trim()).toBe("Board title");
		});

		it("should name the source in the title of the dialog while the job has no title", () => {
			setup({ job: boardImportJobResponseFactory.build({ sourceType: BoardImportSource.PADLET }) });

			expect(getElement("board-import-dialog-title")?.textContent?.trim()).toBe("import from Padlet");
		});

		it("should offer to start another import and to close the dialog", () => {
			setup({ job: boardImportJobResponseFactory.build() });

			expect(getElement("board-import-start-another")).not.toBeNull();
			expect(getElement("board-import-dialog-cancel")?.textContent?.trim()).toBe("common.labels.close");
			expect(getElement("board-import-dialog-confirm")).toBeNull();
		});

		it("should show the form again when the user starts another import", async () => {
			const { wrapper, boardImportJob, job } = setup({ job: boardImportJobResponseFactory.build() });
			vi.mocked(boardImportJob.reset).mockImplementation(() => {
				job.value = undefined;
			});

			await new DOMWrapper(getElement("board-import-start-another")).trigger("click");

			expect(wrapper.findComponent("[data-testid='board-import-link']").exists()).toBe(true);
			expect(wrapper.emitted("update:modelValue")).toBeUndefined();
		});
	});

	describe("when the running job has a progress", () => {
		it("should show the progress as a part of the progress bar", () => {
			const progress = { total: 8, imported: 2 };
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress }) });

			expect(getElement("board-import-progress")?.getAttribute("aria-valuenow")).toBe("25");
		});

		it("should show the imported cards and all cards below the progress bar", () => {
			const progress = { total: 8, imported: 2 };
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress }) });

			expect(getElement("board-import-card-count")?.textContent?.trim()).toBe("2 of 8 cards");
		});

		it("should keep the count out of the status that a screen reader announces", () => {
			const progress = { total: 8, imported: 2 };
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress }) });

			expect(getElement("board-import-job-status")?.textContent).not.toContain("2 of 8 cards");
		});
	});

	describe("when the running job has no progress", () => {
		it("should show a progress bar without a value", () => {
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }) });

			expect(getElement("board-import-progress")?.getAttribute("aria-valuenow")).toBeNull();
		});

		it("should show no count", () => {
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }) });

			expect(getElement("board-import-card-count")).toBeNull();
		});
	});

	describe("when the plan of the job has no cards", () => {
		it("should show a progress bar without a value", () => {
			const progress = { total: 0, imported: 0 };
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress }) });

			expect(getElement("board-import-progress")?.getAttribute("aria-valuenow")).toBeNull();
		});

		it("should show no count", () => {
			const progress = { total: 0, imported: 0 };
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress }) });

			expect(getElement("board-import-card-count")).toBeNull();
		});
	});

	describe("when the import is running", () => {
		it("should show no failure and not open the report", () => {
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }) });

			expect(document.querySelector("[data-testid='board-import-failure']")).toBeNull();
			expect(mockedPiniaStoreTyping(useBoardImportJobsStore).showReport).not.toHaveBeenCalled();
		});
	});

	describe("when the import finished", () => {
		it("should open the report of the job and close", async () => {
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED });
			setup({ job });
			await nextTick();

			expect(mockedPiniaStoreTyping(useBoardImportJobsStore).showReport).toHaveBeenCalledWith(job);
			expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([false]);
		});
	});

	describe("when the import failed", () => {
		const setupFailed = (failureReason?: BoardImportJobFailureReason) => {
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, failureReason }) });
			const failureText = document.querySelector("[data-testid='board-import-failure']")?.textContent?.trim();

			return { failureText };
		};

		it("should show the text of the failure reason", () => {
			const { failureText } = setupFailed(BoardImportJobFailureReason.SOURCE_NOT_READABLE);

			expect(failureText).toBe("feature-board-import.dialog.failure.sourceNotReadable");
		});

		it("should not show the progress bar and the hint", () => {
			setupFailed();

			expect(getElement("board-import-progress")).toBeNull();
			expect(getElement("board-import-close-hint")).toBeNull();
			expect(getElement("board-import-job-status")?.dataset.status).toBe(BoardImportJobStatus.FAILED);
		});

		it("should not open the report", () => {
			setupFailed();

			expect(mockedPiniaStoreTyping(useBoardImportJobsStore).showReport).not.toHaveBeenCalled();
		});
	});

	describe("when a request failed", () => {
		it("should show the generic error when the backend gave no message", () => {
			const { wrapper } = setup({ hasError: true });

			const alert = wrapper.findComponent("[data-testid='board-import-error']");

			expect(alert.text()).toContain("feature-board-import.dialog.error");
		});

		it("should show the messages of the backend", () => {
			const errorMessages = ["Forbidden: Feature disabled", "link: must be a URL"];
			const { wrapper } = setup({ hasError: true, errorMessages });

			const alert = wrapper.findComponent("[data-testid='board-import-error']");

			expect(alert.text()).toContain(errorMessages[0]);
			expect(alert.text()).toContain(errorMessages[1]);
			expect(alert.text()).not.toContain("feature-board-import.dialog.error");
		});

		it("should show the text of a known error type in place of the messages of the backend", () => {
			const errorMessages = ["Board Import Job Limit Reached: Too many imports."];
			const { wrapper } = setup({ hasError: true, errorMessages, errorType: "BOARD_IMPORT_JOB_LIMIT_REACHED" });

			const alert = wrapper.findComponent("[data-testid='board-import-error']");

			expect(alert.text()).toContain("feature-board-import.dialog.jobLimitReached");
			expect(alert.text()).not.toContain(errorMessages[0]);
		});

		it("should show the error also when the status of a started job could not be read", () => {
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }), hasError: true });

			expect(getElement("board-import-error")).not.toBeNull();
		});

		it("should show the messages of the backend when the status of a started job could not be read", () => {
			const errorMessages = ["Not Found: The job does not exist."];
			setup({
				job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }),
				hasError: true,
				errorMessages,
			});

			expect(getElement("board-import-error")?.textContent).toContain(errorMessages[0]);
		});

		it("should not show the progress bar when the status could not be read", () => {
			setup({ job: boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING }), hasError: true });

			expect(document.querySelector("[data-testid='board-import-progress']")).toBeNull();
		});
	});

	describe("when the user starts a new import from a failed job", () => {
		const setupNewImport = async (
			jobProps: Partial<BoardImportJobResponse>,
			runtimeConfig?: Record<string, unknown>
		) => {
			const result = setup({ isOpen: false, runtimeConfig });
			const boardImportJobsStore = mockedPiniaStoreTyping(useBoardImportJobsStore);
			const failedJob = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, ...jobProps });

			boardImportJobsStore.onNewImportRequested.mock.calls[0][0](failedJob);
			await flushPromises();

			return result;
		};

		it("should open with the source and the link of the job", async () => {
			const sourceLink = "https://padlet.com/user/board-1";
			const { wrapper, getSelectedSource } = await setupNewImport({ sourceType: BoardImportSource.PADLET, sourceLink });

			expect(wrapper.emitted("update:modelValue")).toEqual([[true]]);
			expect(getSelectedSource()).toBe(BoardImportSource.PADLET);
			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(sourceLink);
			expect(getElement("board-import-source-detected")?.textContent?.trim()).toBe("");
		});

		it("should start the import without more input", async () => {
			const sourceLink = "https://padlet.com/user/board-1";
			const { wrapper, boardImportJob, sourceCheck, answerCheck, targetType, targetId } = await setupNewImport({
				sourceType: BoardImportSource.PADLET,
				sourceLink,
			});
			vi.advanceTimersByTime(LINK_CHECK_DEBOUNCE_MS);
			await answerCheck(BoardImportSource.PADLET);

			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

			expect(sourceCheck.checkLink).toHaveBeenCalledWith(sourceLink);
			expect(boardImportJob.startImport).toHaveBeenCalledWith(sourceLink, targetType, targetId);
		});

		it("should open with only the source for a job of a file source", async () => {
			const { wrapper, getSelectedSource } = await setupNewImport({ sourceType: BoardImportSource.EDUMAPS });

			expect(getSelectedSource()).toBe(BoardImportSource.EDUMAPS);
			expect(wrapper.findComponent(BoardImportFileArea).props("modelValue")).toBeNull();
			expect(getElement("board-import-edumaps-link-notice")).toBeNull();
		});

		it("should keep the link and show an error when the source of the job is switched off", async () => {
			const sourceLink = "https://padlet.com/user/board-1";
			const { wrapper, getSelectedSource, answerCheck } = await setupNewImport(
				{ sourceType: BoardImportSource.PADLET, sourceLink },
				{ BOARD_IMPORT_PADLET_ENABLED: false }
			);
			vi.advanceTimersByTime(LINK_CHECK_DEBOUNCE_MS);
			await answerCheck(BoardImportSource.PADLET);

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(sourceLink);
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkRejected.sourceDisabled",
			]);
			expect(wrapper.findComponent("[data-testid='board-import-dialog-confirm']").attributes("disabled")).toBeDefined();
		});
	});

	describe("when the dialog is closed", () => {
		it("should reset the job and close", async () => {
			const { wrapper, boardImportJob } = setup();

			await wrapper.findComponent("[data-testid='board-import-dialog-cancel']").trigger("click");

			expect(boardImportJob.reset).toHaveBeenCalled();
			expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
		});

		it("should reset the check", async () => {
			const { wrapper, sourceCheck } = setup();

			await wrapper.findComponent("[data-testid='board-import-dialog-cancel']").trigger("click");

			expect(sourceCheck.reset).toHaveBeenCalled();
		});

		it("should reset the job when the dialog closes without the close button", async () => {
			const { wrapper, boardImportJob } = setup();

			await wrapper.setProps({ modelValue: false });

			expect(boardImportJob.reset).toHaveBeenCalled();
		});
	});
});
