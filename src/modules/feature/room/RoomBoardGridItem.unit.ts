import RoomBoardGridItem from "./RoomBoardGridItem.vue";
import { BoardLayout } from "@/types/board/Board";
import { RoomBoardItem } from "@/types/room/Room";
import { boardImportJobResponseFactory, mockedPiniaStoreTyping } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BoardImportJobResponse, BoardImportJobStatus, BoardImportNoteType } from "@api-board-import";
import { useBoardImportJobsStore } from "@data-board-import";
import { createTestingPinia } from "@pinia/testing";
import { KebabMenuAction } from "@ui-kebab-menu";
import { mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { ComponentProps } from "vue-component-type-helpers";

const mockBoard: RoomBoardItem = {
	id: "59cce2c61113d1132c98dc06",
	title: "A11Y for Beginners",
	layout: BoardLayout.COLUMNS,
	isVisible: false,
	createdAt: "2017-09-28T11:49:39.924Z",
	updatedAt: "2017-09-28T11:49:39.924Z",
	allowedOperations: {},
};

describe("@feature-room/RoomBoardGridItem", () => {
	beforeEach(() => {
		setActivePinia(createTestingPinia());
	});

	const setup = (
		props: ComponentProps<typeof RoomBoardGridItem> = { board: mockBoard, index: 0, roomId: "Mathe" },
		importReportJob?: BoardImportJobResponse
	) => {
		const boardImportJobsStore = mockedPiniaStoreTyping(useBoardImportJobsStore);
		boardImportJobsStore.jobs = importReportJob ? [importReportJob] : [];
		const wrapper = mount(RoomBoardGridItem, {
			global: {
				plugins: [createTestingVuetify(), createTestingI18n()],
				stubs: { RouterLink: true },
			},
			props,
		});

		return { wrapper, boardImportJobsStore };
	};

	describe("title", () => {
		it("should display the board title", () => {
			const { wrapper } = setup();

			const title = wrapper.get("[data-testid='board-grid-title-0']");
			expect(title.text()).toContain("A11Y for Beginners");
		});
	});

	describe("when board is column board in draft state", () => {
		it("should compute correct subtitle", () => {
			const { wrapper } = setup();

			const subtitle = wrapper.get("[data-testid='board-grid-item-subtitle-0']");
			expect(subtitle.text()).toStrictEqual("pages.room.boardCard.label.columnBoard - common.words.draft");
		});
	});

	describe("when board is visible (not draft)", () => {
		it("should not show draft suffix in subtitle", () => {
			const board = { ...mockBoard, isVisible: true };
			const { wrapper } = setup({ board, index: 0, roomId: "Mathe" });

			const subtitle = wrapper.get("[data-testid='board-grid-item-subtitle-0']");
			expect(subtitle.text()).toStrictEqual("pages.room.boardCard.label.columnBoard");
		});
	});

	describe("kebab menu", () => {
		it("should not render menu when no operations are allowed", () => {
			const board = { ...mockBoard, allowedOperations: {} };
			const { wrapper } = setup({ board, index: 0, roomId: "Mathe" });

			expect(wrapper.find("[data-testid='board-dot-menu-0']").exists()).toBe(false);
		});

		it("should render menu when operations are allowed", () => {
			const board = {
				...mockBoard,
				allowedOperations: { deleteBoard: true, copyBoard: true, updateBoardVisibility: true },
			};
			const { wrapper } = setup({ board, index: 0, roomId: "Mathe" });

			expect(wrapper.find("[data-testid='board-dot-menu-0']").exists()).toBe(true);
		});
	});

	describe("when the user has an import report for the board", () => {
		const setupWithReport = async () => {
			const job = boardImportJobResponseFactory.build({ status: BoardImportJobStatus.FINISHED, boardId: mockBoard.id });
			const result = setup({ board: mockBoard, index: 0, roomId: "Mathe" }, job);
			await result.wrapper.get("[data-testid='board-dot-menu-0']").trigger("click");
			const reportAction = result.wrapper.findComponent(KebabMenuAction);

			return { ...result, job, reportAction };
		};

		it("should render the menu with the action for the report, also without allowed operations", async () => {
			const { reportAction } = await setupWithReport();

			expect(reportAction.text()).toBe("feature-board-import.report.show");
		});

		it("should show the report when the user selects the action", async () => {
			const { reportAction, boardImportJobsStore } = await setupWithReport();

			await reportAction.trigger("click");

			expect(boardImportJobsStore.showReportOfBoard).toHaveBeenCalledWith(mockBoard.id);
		});
	});

	describe("chip for an incomplete import", () => {
		const setupWithNotes = (noteTypes: BoardImportNoteType[]) => {
			const job = boardImportJobResponseFactory.build({
				status: BoardImportJobStatus.FINISHED,
				boardId: mockBoard.id,
				notes: noteTypes.map((type) => ({ type })),
			});
			const { wrapper, boardImportJobsStore } = setup({ board: mockBoard, index: 0, roomId: "Mathe" }, job);
			const chip = wrapper.find("[data-testid='board-grid-item-import-incomplete-0']");

			return { chip, boardImportJobsStore };
		};

		it("should show the chip when the import of the user has missing content", () => {
			const { chip } = setupWithNotes([BoardImportNoteType.ELEMENT_LEFT_OUT]);

			expect(chip.text()).toBe("feature-board-import.job.incomplete");
		});

		it("should show the report when the user selects the chip", async () => {
			const { chip, boardImportJobsStore } = setupWithNotes([BoardImportNoteType.ELEMENT_LEFT_OUT]);

			await chip.trigger("click");

			expect(chip.attributes("aria-label")).toBe(
				"feature-board-import.job.incomplete: feature-board-import.report.show"
			);
			expect(boardImportJobsStore.showReportOfBoard).toHaveBeenCalledWith(mockBoard.id);
		});

		it.each(["Enter", " "])('should show the report when the user presses "%s" on the chip', async (key) => {
			const { chip, boardImportJobsStore } = setupWithNotes([BoardImportNoteType.ELEMENT_LEFT_OUT]);

			await chip.trigger("keydown", { key });

			expect(boardImportJobsStore.showReportOfBoard).toHaveBeenCalledWith(mockBoard.id);
		});

		it("should not show the report when the grid prevented the click at the end of a drag", () => {
			const { chip, boardImportJobsStore } = setupWithNotes([BoardImportNoteType.ELEMENT_LEFT_OUT]);
			const event = new MouseEvent("click", { cancelable: true });
			event.preventDefault();

			chip.element.dispatchEvent(event);

			expect(boardImportJobsStore.showReportOfBoard).not.toHaveBeenCalled();
		});

		it("should not show the chip when the import of the user has no missing content", () => {
			const { chip } = setupWithNotes([BoardImportNoteType.TEXT_FORMATTING_LOST]);

			expect(chip.exists()).toBe(false);
		});

		it("should not show the chip when the user has no import for the board", () => {
			const { wrapper } = setup();

			expect(wrapper.find("[data-testid='board-grid-item-import-incomplete-0']").exists()).toBe(false);
		});
	});
});
