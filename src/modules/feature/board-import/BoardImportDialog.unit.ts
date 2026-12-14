import { BoardImportSource } from "./board-import-source";
import BoardImportDialog from "./BoardImportDialog.vue";
import BoardImportFileArea from "./BoardImportFileArea.vue";
import { boardImportJobResponseFactory, mockComposable, mockedPiniaStoreTyping } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import {
	BoardImportJobFailureReason,
	BoardImportJobResponse,
	BoardImportJobStatus,
	BoardImportTargetType,
} from "@api-board-import";
import { useBoardImportJob, useBoardImportJobsStore } from "@data-board-import";
import { createTestingPinia } from "@pinia/testing";
import { DOMWrapper, flushPromises, mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { computed, nextTick, reactive, ref } from "vue";
import { VTextField } from "vuetify/components";

vi.mock("@data-board-import", async (importOriginal) => ({
	...(await importOriginal<typeof import("@data-board-import")>()),
	useBoardImportJob: vi.fn(),
}));

const mockRuntimeConfig = ref<Record<string, unknown>>({});
vi.mock("@data-runtime-config", () => ({
	useRuntimeConfigStore: () => reactive({ runtimeConfig: mockRuntimeConfig }),
}));

describe("@feature-board-import/BoardImportDialog", () => {
	let wrapper: ReturnType<typeof mount>;

	beforeEach(() => {
		setActivePinia(createTestingPinia());
	});

	afterEach(() => {
		wrapper?.unmount();
		vi.clearAllMocks();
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
		const failStart = async (type: string) => {
			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");
			await flushPromises();
			errorType.value = type;
			hasError.value = true;
			await nextTick();
		};

		return { wrapper, boardImportJob, job, targetType, targetId, selectSource, getSelectedSource, failStart };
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
			const { wrapper, boardImportJob, targetType, targetId } = setup();
			const link = "https://example.com/board";

			await wrapper.findComponent(VTextField).setValue(link);
			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

			expect(boardImportJob.startImport).toHaveBeenCalledWith(link, targetType, targetId);
		});

		it("should start the import when the user presses Enter in the link field", async () => {
			const { wrapper, boardImportJob, targetType, targetId } = setup();
			const link = "https://example.com/board";

			await wrapper.findComponent(VTextField).setValue(link);
			await wrapper.findComponent(VTextField).find("input").trigger("keydown", { key: "Enter" });

			expect(boardImportJob.startImport).toHaveBeenCalledWith(link, targetType, targetId);
		});

		it("should not start the import when the user presses Enter in the empty link field", async () => {
			const { wrapper, boardImportJob } = setup();

			await wrapper.findComponent(VTextField).find("input").trigger("keydown", { key: "Enter" });

			expect(boardImportJob.startImport).not.toHaveBeenCalled();
		});

		it("should remove the spaces around the link", async () => {
			const { wrapper, boardImportJob, targetType, targetId } = setup();
			const link = "https://example.com/board";

			await wrapper.findComponent(VTextField).setValue(`  ${link}\n`);
			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

			expect(boardImportJob.startImport).toHaveBeenCalledWith(link, targetType, targetId);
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
			const { wrapper, selectSource } = setup();
			const link = "https://www.taskcards.de/#/board/1";
			const file = new File(["{}"], "board.json");
			await wrapper.findComponent(VTextField).setValue(link);
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(file);

			await selectSource(BoardImportSource.TASKCARDS);
			const keptLink = wrapper.findComponent(VTextField).props("modelValue");
			await selectSource(BoardImportSource.EDUMAPS);

			expect(keptLink).toBe(link);
			expect(wrapper.findComponent(BoardImportFileArea).props("modelValue")).toBe(file);
		});

		it("should start the import of the file when a link is also entered", async () => {
			const { wrapper, boardImportJob, selectSource } = setup();
			await wrapper.findComponent(VTextField).setValue("https://www.taskcards.de/#/board/1");
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));

			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");
			await flushPromises();

			expect(boardImportJob.startFileImport).toHaveBeenCalled();
			expect(boardImportJob.startImport).not.toHaveBeenCalled();
		});

		it("should show an error and not start the import for a link of another source", async () => {
			const { wrapper, boardImportJob, selectSource } = setup();
			await wrapper.findComponent(VTextField).setValue("https://www.taskcards.de/#/board/1");
			await selectSource(BoardImportSource.PADLET);

			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkOfOtherSource",
			]);
			expect(boardImportJob.startImport).not.toHaveBeenCalled();
		});

		it("should remove the error of a link of another source when the source changes", async () => {
			const { wrapper, selectSource } = setup();
			await wrapper.findComponent(VTextField).setValue("https://www.taskcards.de/#/board/1");
			await selectSource(BoardImportSource.PADLET);
			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

			await selectSource(BoardImportSource.TASKCARDS);

			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([]);
		});

		it("should keep a link of an unknown source", async () => {
			const { wrapper, selectSource } = setup();
			const link = "https://example.com/board";
			await wrapper.findComponent(VTextField).setValue(link);

			await selectSource(BoardImportSource.PADLET);

			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(link);
		});
	});

	describe("when the user enters a link of another source", () => {
		it("should select Padlet for a Padlet link and keep the link", async () => {
			const { wrapper, getSelectedSource } = setup();
			const link = "https://padlet.com/user/board-1";

			await wrapper.findComponent(VTextField).setValue(link);

			expect(getSelectedSource()).toBe(BoardImportSource.PADLET);
			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(link);
			expect(getElement("board-import-source-detected")?.textContent?.trim()).toBe("detected Padlet");
		});

		it("should select TaskCards for a TaskCards link", async () => {
			const { wrapper, selectSource, getSelectedSource } = setup();
			await selectSource(BoardImportSource.PADLET);

			await wrapper.findComponent(VTextField).setValue("https://nibis.taskcards.app/#/board/1");

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
		});

		it("should change to the file area with a notice for an Edumaps link", async () => {
			const { wrapper, getSelectedSource } = setup();

			await wrapper.findComponent(VTextField).setValue("https://www.edumaps.de/1/2/abc");
			await nextTick();

			expect(getSelectedSource()).toBe(BoardImportSource.EDUMAPS);
			expect(wrapper.findComponent(BoardImportFileArea).exists()).toBe(true);
			expect(wrapper.findComponent(VTextField).exists()).toBe(false);
			expect(getElement("board-import-edumaps-link-notice")).not.toBeNull();
		});

		it("should move the focus to the selected source for an Edumaps link", async () => {
			const { wrapper } = setup();

			await wrapper.findComponent(VTextField).setValue("https://www.edumaps.de/1/2/abc");
			await flushPromises();

			expect(document.activeElement).toBe(getElement("board-import-source-edumaps")?.querySelector("input"));
		});

		it("should remove the notice when the user selects a source", async () => {
			const { wrapper, selectSource } = setup();
			await wrapper.findComponent(VTextField).setValue("https://www.edumaps.de/1/2/abc");
			await nextTick();

			await selectSource(BoardImportSource.TASKCARDS);
			await selectSource(BoardImportSource.EDUMAPS);

			expect(getElement("board-import-edumaps-link-notice")).toBeNull();
		});

		it("should remove the notice when the user selects a file", async () => {
			const { wrapper } = setup();
			await wrapper.findComponent(VTextField).setValue("https://www.edumaps.de/1/2/abc");
			await nextTick();

			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));

			expect(getElement("board-import-edumaps-link-notice")).toBeNull();
		});

		it("should remove the detected source when the user clears the link", async () => {
			const { wrapper } = setup();
			await wrapper.findComponent(VTextField).setValue("https://padlet.com/user/board-1");
			await nextTick();

			await wrapper.findComponent(VTextField).setValue("");

			expect(getElement("board-import-source-detected")?.textContent?.trim()).toBe("");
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
			const { wrapper, getSelectedSource } = setup({ runtimeConfig: { BOARD_IMPORT_PADLET_ENABLED: false } });
			const link = "https://padlet.com/user/board-1";

			await wrapper.findComponent(VTextField).setValue(link);

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
			expect(wrapper.findComponent(VTextField).props("modelValue")).toBe(link);
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkRejected.sourceDisabled",
			]);
			expect(getElement("board-import-source-detected")?.textContent?.trim()).toBe("");
		});

		it("should disable the start button for a link of this source", async () => {
			const { wrapper } = setup({ runtimeConfig: { BOARD_IMPORT_PADLET_ENABLED: false } });

			await wrapper.findComponent(VTextField).setValue("https://padlet.com/user/board-1");

			const startButton = wrapper.findComponent("[data-testid='board-import-dialog-confirm']");
			expect(startButton.attributes("disabled")).toBeDefined();
		});

		it("should keep the link field for an Edumaps link when Edumaps is switched off", async () => {
			const { wrapper, getSelectedSource } = setup({ runtimeConfig: { BOARD_IMPORT_EDUMAPS_ENABLED: false } });

			await wrapper.findComponent(VTextField).setValue("https://www.edumaps.de/1/2/abc");
			await nextTick();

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

	describe("when a file is selected", () => {
		const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024;

		const setupFile = async (size?: number) => {
			const context = setup();
			const content = '{"title":"Board"}';
			const file = new File([content], "edumaps-testboard.json", { type: "application/json" });
			if (size !== undefined) Object.defineProperty(file, "size", { value: size });
			const textSpy = vi.spyOn(file, "text");

			await context.selectSource(BoardImportSource.EDUMAPS);
			await context.wrapper.findComponent(BoardImportFileArea).setValue(file);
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

		it("should enable the start button", async () => {
			const { startButton } = await setupFile();

			expect(startButton.attributes("disabled")).toBeUndefined();
		});

		it("should start the import with the content of the file and the target", async () => {
			const { boardImportJob, content, startButton, targetType, targetId } = await setupFile();

			await startButton.trigger("click");
			await flushPromises();

			expect(boardImportJob.startFileImport).toHaveBeenCalledWith("edumaps", content, targetType, targetId);
			expect(boardImportJob.startImport).not.toHaveBeenCalled();
		});

		it("should start the import when the file has the maximum size", async () => {
			const { boardImportJob, startButton } = await setupFile(MAX_FILE_SIZE_BYTES);

			await startButton.trigger("click");
			await flushPromises();

			expect(boardImportJob.startFileImport).toHaveBeenCalled();
		});

		it("should show an error and disable the start button for a file that is too large", async () => {
			const { getFileErrors, startButton } = await setupFile(MAX_FILE_SIZE_BYTES + 1);

			expect(getFileErrors()).toEqual(["feature-board-import.dialog.fileTooLarge"]);
			expect(startButton.attributes("disabled")).toBeDefined();
		});

		it("should disable the start button while the file is read", async () => {
			const { boardImportJob, textSpy, startButton } = await setupFile();
			textSpy.mockReturnValueOnce(Promise.withResolvers<string>().promise);

			await startButton.trigger("click");
			await startButton.trigger("click");
			await flushPromises();

			expect(startButton.attributes("disabled")).toBeDefined();
			expect(textSpy).toHaveBeenCalledTimes(1);
			expect(boardImportJob.startFileImport).not.toHaveBeenCalled();
		});

		it("should enable the start button after the dialog closes while a read does not end", async () => {
			const { wrapper, textSpy, startButton } = await setupFile();
			textSpy.mockReturnValueOnce(Promise.withResolvers<string>().promise);

			await startButton.trigger("click");
			await wrapper.setProps({ modelValue: false });
			await wrapper.setProps({ modelValue: true });
			await wrapper.findComponent(VTextField).setValue("https://example.com/board");

			const reopenedStartButton = wrapper.findComponent("[data-testid='board-import-dialog-confirm']");
			expect(reopenedStartButton.attributes("disabled")).toBeUndefined();
		});

		it("should show an error and not start the import when the file cannot be read", async () => {
			const { getFileErrors, boardImportJob, textSpy, startButton } = await setupFile();
			textSpy.mockRejectedValueOnce(new DOMException("The file could not be read.", "NotReadableError"));

			await startButton.trigger("click");
			await flushPromises();

			expect(getFileErrors()).toEqual(["feature-board-import.dialog.fileUnreadable"]);
			expect(boardImportJob.startFileImport).not.toHaveBeenCalled();
		});

		it("should remove the read error when the same file can be read on the next try", async () => {
			const { getFileErrors, boardImportJob, textSpy, startButton } = await setupFile();
			textSpy.mockRejectedValueOnce(new DOMException("The file could not be read.", "NotReadableError"));
			await startButton.trigger("click");
			await flushPromises();

			await startButton.trigger("click");
			await flushPromises();

			expect(getFileErrors()).toEqual([]);
			expect(boardImportJob.startFileImport).toHaveBeenCalledTimes(1);
		});

		it("should not start the import when the dialog closes while the file is read", async () => {
			const { wrapper, boardImportJob, content, textSpy, startButton } = await setupFile();
			const { promise, resolve } = Promise.withResolvers<string>();
			textSpy.mockReturnValueOnce(promise);

			await startButton.trigger("click");
			await wrapper.setProps({ modelValue: false });
			resolve(content);
			await flushPromises();

			expect(boardImportJob.startFileImport).not.toHaveBeenCalled();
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
				const { wrapper, failStart } = setup();
				await wrapper.findComponent(VTextField).setValue("https://example.com/board");

				await failStart(errorType);

				expect(wrapper.findComponent(VTextField).props("errorMessages")).toHaveLength(1);
				expect(getElement("board-import-error")).toBeNull();
			}
		);

		it("should show the error of a file at the file area", async () => {
			const { wrapper, selectSource, failStart } = setup();
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["text"], "board.json"));

			await failStart("BOARD_IMPORT_EDUMAPS_FILE_NOT_JSON");

			expect(wrapper.findComponent(BoardImportFileArea).props("errorMessages")).toEqual([
				"feature-board-import.dialog.fileRejected.notJson",
			]);
			expect(getElement("board-import-error")).toBeNull();
		});

		it("should show the error of a source that is off at the source selection", async () => {
			const { wrapper, failStart } = setup();
			await wrapper.findComponent(VTextField).setValue("https://padlet.com/user/board-1");

			await failStart("BOARD_IMPORT_SOURCE_DISABLED");

			expect(getElement("board-import-source-error")?.textContent).toBe(
				"feature-board-import.dialog.linkRejected.sourceDisabled"
			);
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([]);
		});

		it("should show an error that belongs to no field below the form", async () => {
			const { wrapper, failStart } = setup();
			await wrapper.findComponent(VTextField).setValue("https://padlet.com/user/board-1");

			await failStart("BOARD_IMPORT_JOB_LIMIT_REACHED");

			expect(getElement("board-import-error")?.textContent).toContain("feature-board-import.dialog.jobLimitReached");
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([]);
		});

		it("should show an error of a field that the source does not show below the form", async () => {
			const { wrapper, selectSource, failStart } = setup();
			await selectSource(BoardImportSource.EDUMAPS);
			await wrapper.findComponent(BoardImportFileArea).setValue(new File(["{}"], "board.json"));

			await failStart("BOARD_IMPORT_SOURCE_UNKNOWN");

			expect(getElement("board-import-error")?.textContent).toContain(
				"feature-board-import.dialog.linkRejected.sourceUnknown"
			);
		});

		it("should remove the error when the link changes", async () => {
			const { wrapper, failStart } = setup();
			await wrapper.findComponent(VTextField).setValue("https://example.com/board");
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
			const { wrapper, boardImportJob, targetType, targetId } = await setupNewImport({
				sourceType: BoardImportSource.PADLET,
				sourceLink,
			});

			await wrapper.findComponent("[data-testid='board-import-dialog-confirm']").trigger("click");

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
			const { wrapper, getSelectedSource } = await setupNewImport(
				{ sourceType: BoardImportSource.PADLET, sourceLink },
				{ BOARD_IMPORT_PADLET_ENABLED: false }
			);

			expect(getSelectedSource()).toBe(BoardImportSource.TASKCARDS);
			expect(wrapper.findComponent(VTextField).props("errorMessages")).toEqual([
				"feature-board-import.dialog.linkRejected.sourceDisabled",
			]);
		});
	});

	describe("when the dialog is closed", () => {
		it("should reset the job and close", async () => {
			const { wrapper, boardImportJob } = setup();

			await wrapper.findComponent("[data-testid='board-import-dialog-cancel']").trigger("click");

			expect(boardImportJob.reset).toHaveBeenCalled();
			expect(wrapper.emitted("update:modelValue")).toEqual([[false]]);
		});

		it("should reset the job when the dialog closes without the close button", async () => {
			const { wrapper, boardImportJob } = setup();

			await wrapper.setProps({ modelValue: false });

			expect(boardImportJob.reset).toHaveBeenCalled();
		});
	});
});
