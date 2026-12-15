import BoardImportReportDialog from "./BoardImportReportDialog.vue";
import { boardImportJobResponseFactory, mockedPiniaStoreTyping } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import {
	BoardImportJobResponse,
	BoardImportJobStatus,
	BoardImportNoteResponse,
	BoardImportNoteType,
} from "@api-board-import";
import { useBoardImportJobsStore } from "@data-board-import";
import { createTestingPinia } from "@pinia/testing";
import { SvsDialog } from "@ui-dialog";
import { mount } from "@vue/test-utils";
import { setActivePinia } from "pinia";
import { nextTick, ref } from "vue";
import { createRouterMock, injectRouterMock } from "vue-router-mock";
import { VDialog } from "vuetify/components";

const isSmallScreen = ref(false);

vi.mock("vuetify", async () => {
	const actual = await vi.importActual<typeof import("vuetify")>("vuetify");

	return { ...actual, useDisplay: () => ({ ...actual.useDisplay(), xs: isSmallScreen }) };
});

describe("@feature-board-import/BoardImportReportDialog", () => {
	beforeEach(() => {
		setActivePinia(createTestingPinia());
	});

	afterEach(() => {
		isSmallScreen.value = false;
		document.body.innerHTML = "";
	});

	const getElement = (testId: string) => document.body.querySelector<HTMLElement>(`[data-testid='${testId}']`);
	const getTexts = (testId: string) =>
		[...document.body.querySelectorAll(`[data-testid='${testId}']`)].map((element) => element.textContent?.trim());
	const getRows = () =>
		[...document.body.querySelectorAll("[data-testid='board-import-report-row']")].map((row) =>
			[...row.querySelectorAll("td")].map((cell) => cell.textContent?.trim())
		);

	const setup = (job?: BoardImportJobResponse) => {
		const router = createRouterMock();
		injectRouterMock(router);
		const boardImportJobsStore = mockedPiniaStoreTyping(useBoardImportJobsStore);
		boardImportJobsStore.reportJob = job;
		const wrapper = mount(BoardImportReportDialog, {
			attachTo: document.body,
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.report.title": "report {title}",
								"feature-board-import.report.meta": "from {source} on {date} at {time}",
								"feature-board-import.report.availableUntil": "until {date}",
								"feature-board-import.report.check.item": "{card}: {message}",
								"feature-board-import.report.filter.all": "all {count}",
								"feature-board-import.report.filter.adjusted": "adjusted {count}",
								"feature-board-import.report.filter.missing": "missing {count}",
								"feature-board-import.report.noRows": "all {count} cards",
								"feature-board-import.report.openOriginal": "original in {source}",
							},
						},
					}),
				],
			},
		});

		return { wrapper, boardImportJobsStore, router };
	};

	const buildFinishedJob = (props: Partial<BoardImportJobResponse> = {}) =>
		boardImportJobResponseFactory.build({
			status: BoardImportJobStatus.FINISHED,
			title: "Board title",
			boardId: "board-id",
			createdAt: "2026-12-01T09:00:00.000Z",
			endedAt: "2026-12-01T10:30:00.000Z",
			expiresAt: "2026-12-31T09:00:00.000Z",
			sourceLink: "https://www.taskcards.de/board",
			progress: { total: 10, imported: 10 },
			...props,
		});

	const simplifiedNote: BoardImportNoteResponse = {
		type: BoardImportNoteType.ELEMENT_SIMPLIFIED,
		sectionTitle: "Section A",
		cardTitle: "Card 1",
		elementType: "link",
	};
	const leftOutNote: BoardImportNoteResponse = {
		type: BoardImportNoteType.ELEMENT_LEFT_OUT,
		sectionTitle: "Section B",
		cardTitle: "Card 2",
		elementType: "link",
	};
	const boardNote: BoardImportNoteResponse = { type: BoardImportNoteType.TEXT_FORMATTING_LOST };

	describe("when no job is selected", () => {
		it("should be closed", () => {
			const { wrapper } = setup();

			expect(wrapper.getComponent(SvsDialog).props("modelValue")).toBe(false);
		});
	});

	describe("when a job without notes is selected", () => {
		it("should be open with the title of the board", () => {
			const { wrapper } = setup(buildFinishedJob());

			expect(wrapper.getComponent(SvsDialog).props()).toMatchObject({ modelValue: true, title: "report Board title" });
		});

		it("should show the source, the time of the import and the last day of the report", () => {
			setup(buildFinishedJob());

			const meta = getElement("board-import-report-meta")?.textContent;
			expect(meta).toMatch(/from TaskCards on 01\/12\/2026 at \d{2}:30/);
			expect(meta).toContain("until 31/12/2026");
			expect(meta).toContain("feature-board-import.report.onlyYou");
		});

		it("should use the time of the start for a job without an end time", () => {
			setup(buildFinishedJob({ endedAt: undefined }));

			expect(getElement("board-import-report-meta")?.textContent).toMatch(/at \d{2}:00/);
		});

		it("should say that everything was imported", () => {
			setup(buildFinishedJob());

			expect(getElement("board-import-report-summary")?.dataset.summary).toBe("complete");
			expect(getElement("board-import-report-no-rows")?.textContent?.trim()).toBe("all 10 cards");
		});

		it("should show the counts", () => {
			setup(buildFinishedJob());

			expect(getElement("board-import-report-count-complete")?.textContent).toContain("10");
			expect(getElement("board-import-report-count-adjusted")?.textContent).toContain("0");
			expect(getElement("board-import-report-count-missing")?.textContent).toContain("0");
		});

		it("should show no table, no list to check and no general notes", () => {
			setup(buildFinishedJob());

			expect(getElement("board-import-report-table")).toBeNull();
			expect(getElement("board-import-report-check")).toBeNull();
			expect(getElement("board-import-report-general")).toBeNull();
		});
	});

	describe("when a job with adjusted content is selected", () => {
		it("should say that some content looks different", () => {
			setup(buildFinishedJob({ notes: [simplifiedNote, boardNote] }));

			expect(getElement("board-import-report-summary")?.dataset.summary).toBe("adjusted");
		});

		it("should offer no filter for missing content", () => {
			setup(buildFinishedJob({ notes: [simplifiedNote] }));

			expect(getElement("board-import-report-filter-adjusted")?.textContent?.trim()).toBe("adjusted 1");
			expect(getElement("board-import-report-filter-missing")).toBeNull();
		});
	});

	describe("when a job with missing content is selected", () => {
		const setupWithNotes = () => setup(buildFinishedJob({ notes: [boardNote, simplifiedNote, leftOutNote] }));

		it("should say that some content is missing", () => {
			setupWithNotes();

			expect(getElement("board-import-report-summary")?.dataset.summary).toBe("missing");
		});

		it("should show the counts of the cards", () => {
			setupWithNotes();

			expect(getElement("board-import-report-count-complete")?.textContent).toContain("8");
			expect(getElement("board-import-report-count-adjusted")?.textContent).toContain("1");
			expect(getElement("board-import-report-count-missing")?.textContent).toContain("1");
		});

		it("should list the notes of the cards to check, the missing content first", () => {
			setupWithNotes();

			expect(getTexts("board-import-report-check-item")).toEqual([
				"Card 2: feature-board-import.dialog.notes.elementLeftOut",
				"Card 1: feature-board-import.dialog.notes.elementSimplified",
			]);
		});

		it("should list the note about visible hidden content first", () => {
			const hiddenContentNote: BoardImportNoteResponse = { type: BoardImportNoteType.HIDDEN_CONTENT_VISIBLE };
			setup(buildFinishedJob({ notes: [simplifiedNote, leftOutNote, hiddenContentNote] }));

			expect(getTexts("board-import-report-check-item")).toEqual([
				"feature-board-import.dialog.notes.hiddenContentVisible",
				"Card 2: feature-board-import.dialog.notes.elementLeftOut",
				"Card 1: feature-board-import.dialog.notes.elementSimplified",
			]);
		});

		it("should list at most three notes to check", () => {
			const notes = ["Card 1", "Card 2", "Card 3", "Card 4"].map((cardTitle) => ({ ...simplifiedNote, cardTitle }));
			setup(buildFinishedJob({ notes }));

			expect(getTexts("board-import-report-check-item")).toHaveLength(3);
		});

		it("should show the notes for the board above the table", () => {
			setupWithNotes();

			expect(getTexts("board-import-report-general-note")).toEqual([
				"feature-board-import.dialog.notes.textFormattingLost",
			]);
		});

		it("should show one row for each card with section, card, result and note", () => {
			setupWithNotes();

			expect(getRows()).toEqual([
				[
					"Section A",
					"Card 1",
					"feature-board-import.report.result.adjusted",
					"feature-board-import.dialog.notes.elementSimplified",
				],
				[
					"Section B",
					"Card 2",
					"feature-board-import.report.result.missing",
					"feature-board-import.dialog.notes.elementLeftOut",
				],
			]);
		});

		it("should name the table with the title above it", () => {
			setupWithNotes();

			// The attribute is a list of ids, separated by spaces.
			const labelIds =
				getElement("board-import-report-table")?.querySelector("table")?.getAttribute("aria-labelledby")?.split(" ") ??
				[];
			const label = labelIds.map((id) => document.getElementById(id)?.textContent?.trim()).join(" ");

			expect(label).toBe("feature-board-import.report.table.title");
		});

		it("should show a text in place of a missing title", () => {
			setup(buildFinishedJob({ notes: [{ ...leftOutNote, sectionTitle: "", cardTitle: "" }] }));

			expect(getRows()[0].slice(0, 2)).toEqual([
				"feature-board-import.dialog.notes.withoutTitle",
				"feature-board-import.dialog.notes.withoutTitle",
			]);
		});

		it("should show only the rows of the selected filter", async () => {
			setupWithNotes();

			getElement("board-import-report-filter-missing")?.click();
			await nextTick();

			expect(getRows().map((row) => row[1])).toEqual(["Card 2"]);
		});

		it("should tell assistive technology which filter is selected", async () => {
			setupWithNotes();

			getElement("board-import-report-filter-missing")?.click();
			await nextTick();

			expect(getElement("board-import-report-filter")?.getAttribute("role")).toBe("group");
			expect(getElement("board-import-report-filter-missing")?.getAttribute("role")).toBe("button");
			expect(getElement("board-import-report-filter-missing")?.getAttribute("aria-pressed")).toBe("true");
			expect(getElement("board-import-report-filter-all")?.getAttribute("aria-pressed")).toBe("false");
		});

		it("should show all rows again when another job is selected", async () => {
			const { boardImportJobsStore } = setupWithNotes();
			getElement("board-import-report-filter-missing")?.click();
			await nextTick();

			boardImportJobsStore.reportJob = buildFinishedJob({ notes: [simplifiedNote, leftOutNote] });
			await nextTick();

			expect(getRows()).toHaveLength(2);
		});
	});

	describe("when the screen is small", () => {
		const setupOnSmallScreen = () => {
			isSmallScreen.value = true;

			return setup(buildFinishedJob({ notes: [simplifiedNote, leftOutNote] }));
		};

		it("should use the full screen and keep the title and the buttons visible", () => {
			const { wrapper } = setupOnSmallScreen();

			const dialog = wrapper.getComponent(VDialog);
			expect(dialog.props("fullscreen")).toBe(true);
			expect(dialog.props("scrollable")).toBe(true);
		});

		it("should show a list in place of the table", () => {
			setupOnSmallScreen();

			expect(getElement("board-import-report-table")).toBeNull();
			expect(getElement("board-import-report-list")?.getAttribute("role")).toBe("list");
		});

		it("should show one list item for each card with card, section, result and note", () => {
			setupOnSmallScreen();

			const items = [...document.body.querySelectorAll<HTMLElement>("[data-testid='board-import-report-row']")];
			expect(items.map((item) => item.dataset.result)).toEqual(["adjusted", "missing"]);
			expect(getTexts("board-import-report-row-card")).toEqual(["Card 1", "Card 2"]);
			expect(getTexts("board-import-report-row-section")).toEqual([
				"feature-board-import.report.table.section: Section A",
				"feature-board-import.report.table.section: Section B",
			]);
			expect(getTexts("board-import-report-row-note")).toEqual([
				"feature-board-import.dialog.notes.elementSimplified",
				"feature-board-import.dialog.notes.elementLeftOut",
			]);
		});

		it("should show only the list items of the selected filter", async () => {
			setupOnSmallScreen();

			getElement("board-import-report-filter-missing")?.click();
			await nextTick();

			expect(getTexts("board-import-report-row-card")).toEqual(["Card 2"]);
		});
	});

	describe("when the screen is not small", () => {
		it("should not use the full screen", () => {
			const { wrapper } = setup(buildFinishedJob());

			const dialog = wrapper.getComponent(VDialog);
			expect(dialog.props("fullscreen")).toBe(false);
			expect(dialog.props("scrollable")).toBe(false);
		});
	});

	describe("actions", () => {
		it("should link to the original of a source with a link", () => {
			setup(buildFinishedJob());

			const link = getElement("board-import-report-open-original");
			expect(link?.textContent?.trim()).toBe("original in TaskCards");
			expect(link?.getAttribute("href")).toBe("https://www.taskcards.de/board");
			expect(link?.getAttribute("target")).toBe("_blank");
			expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
		});

		it("should not link to the original of a source without a link", () => {
			setup(buildFinishedJob({ sourceType: "edumaps", sourceLink: undefined }));

			expect(getElement("board-import-report-open-original")).toBeNull();
		});

		it("should open the board and close", async () => {
			const { boardImportJobsStore, router } = setup(buildFinishedJob());

			getElement("board-import-report-open-board")?.click();
			await nextTick();

			expect(boardImportJobsStore.closeReport).toHaveBeenCalled();
			expect(router.push).toHaveBeenCalledWith("/boards/board-id");
		});

		it("should remove the selected job when the user closes the dialog", async () => {
			const { boardImportJobsStore } = setup(buildFinishedJob());

			getElement("board-import-report-close")?.click();
			await nextTick();

			expect(boardImportJobsStore.closeReport).toHaveBeenCalled();
		});

		it("should remove the selected job when the dialog closes itself, for example with the back button", async () => {
			const { wrapper, boardImportJobsStore } = setup(buildFinishedJob());

			wrapper.getComponent(SvsDialog).vm.$emit("update:modelValue", false);
			await nextTick();

			expect(boardImportJobsStore.closeReport).toHaveBeenCalled();
		});

		it("should keep the content while it closes", async () => {
			const { wrapper, boardImportJobsStore } = setup(buildFinishedJob());

			boardImportJobsStore.reportJob = undefined;
			await nextTick();

			expect(wrapper.getComponent(SvsDialog).props()).toMatchObject({ modelValue: false, title: "report Board title" });
		});
	});
});
