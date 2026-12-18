import BoardImportFailureDialog from "./BoardImportFailureDialog.vue";
import { boardImportJobResponseFactory, mockedPiniaStoreTyping } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BoardImportJobFailureReason, BoardImportJobResponse, BoardImportJobStatus } from "@api-board-import";
import { useBoardImportJobsStore } from "@data-board-import";
import { createTestingPinia } from "@pinia/testing";
import { SvsDialog } from "@ui-dialog";
import { mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { nextTick } from "vue";

describe("@feature-board-import/BoardImportFailureDialog", () => {
	beforeEach(() => {
		setActivePinia(createTestingPinia());
	});

	afterEach(() => {
		document.body.innerHTML = "";
	});

	const getElement = (testId: string) => document.body.querySelector(`[data-testid='${testId}']`);

	const setup = (job?: BoardImportJobResponse) => {
		const boardImportJobsStore = mockedPiniaStoreTyping(useBoardImportJobsStore);
		boardImportJobsStore.failureDetailsJob = job;
		const wrapper = mount(BoardImportFailureDialog, {
			attachTo: document.body,
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: { en: { "feature-board-import.failureDialog.title": "import failed: {title}" } },
					}),
				],
			},
		});

		return { wrapper, boardImportJobsStore };
	};

	const buildFailedJob = (props: Partial<BoardImportJobResponse> = {}) =>
		boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FAILED, title: "Board title", ...props });

	describe("when no job is selected", () => {
		it("should be closed", () => {
			const { wrapper } = setup();

			expect(wrapper.getComponent(SvsDialog).props("modelValue")).toBe(false);
		});
	});

	describe("when a failed job is selected", () => {
		it("should be open and name the failure and the board in the title", () => {
			const { wrapper } = setup(buildFailedJob());

			expect(wrapper.getComponent(SvsDialog).props()).toMatchObject({
				modelValue: true,
				title: "import failed: Board title",
			});
		});

		it("should show the text for the reason of the failure", () => {
			setup(buildFailedJob({ failureReason: BoardImportJobFailureReason.SOURCE_NOT_READABLE }));

			expect(getElement("board-import-failure-dialog-reason")?.textContent).toContain(
				"feature-board-import.dialog.failure.sourceNotReadable"
			);
		});

		it("should show the general text for a job without a reason", () => {
			setup(buildFailedJob());

			expect(getElement("board-import-failure-dialog-reason")?.textContent).toContain(
				"feature-board-import.dialog.failure.unknown"
			);
		});

		it("should say that the original is unchanged", () => {
			setup(buildFailedJob());

			expect(getElement("board-import-failure-dialog-original")?.textContent).toContain(
				"feature-board-import.failureDialog.original"
			);
		});

		it("should not tell about an incomplete board when the import created no board", () => {
			setup(buildFailedJob());

			expect(getElement("board-import-failure-dialog-incomplete-board")).toBeNull();
		});

		it("should tell about the incomplete board when the import created a board", () => {
			setup(buildFailedJob({ boardId: "board-id" }));

			expect(getElement("board-import-failure-dialog-incomplete-board")?.textContent).toContain(
				"feature-board-import.failureDialog.incompleteBoard"
			);
		});

		it("should not show the id of the job", () => {
			const job = buildFailedJob();
			setup(job);

			expect(document.body.textContent).not.toContain(job.id);
		});

		it("should offer to close and to start a new import", () => {
			setup(buildFailedJob());

			expect(getElement("board-import-failure-dialog-cancel")?.textContent).toContain("common.labels.close");
			expect(getElement("board-import-failure-dialog-confirm")?.textContent).toContain(
				"feature-board-import.job.startNew"
			);
		});

		it("should start a new import from the job when the user confirms", async () => {
			const job = buildFailedJob();
			const { wrapper, boardImportJobsStore } = setup(job);

			wrapper.getComponent(SvsDialog).vm.$emit("confirm");
			await nextTick();

			expect(boardImportJobsStore.startNewImport).toHaveBeenCalledWith(job);
		});

		it("should remove the selected job when the user closes the dialog", async () => {
			const { wrapper, boardImportJobsStore } = setup(buildFailedJob());

			wrapper.getComponent(SvsDialog).vm.$emit("cancel");
			await nextTick();

			expect(boardImportJobsStore.closeFailureDetails).toHaveBeenCalled();
		});

		it("should remove the selected job when the dialog closes itself, for example with the back button", async () => {
			const { wrapper, boardImportJobsStore } = setup(buildFailedJob());

			wrapper.getComponent(SvsDialog).vm.$emit("update:modelValue", false);
			await nextTick();

			expect(boardImportJobsStore.closeFailureDetails).toHaveBeenCalled();
		});

		it("should keep the title while it closes", async () => {
			const { wrapper, boardImportJobsStore } = setup(buildFailedJob());

			boardImportJobsStore.failureDetailsJob = undefined;
			await nextTick();

			expect(wrapper.getComponent(SvsDialog).props()).toMatchObject({
				modelValue: false,
				title: "import failed: Board title",
			});
		});
	});
});
