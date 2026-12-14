import BoardImportJobTile from "./BoardImportJobTile.vue";
import { boardImportJobResponseFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BoardImportJobResponse, BoardImportJobStatus } from "@api-board-import";
import { mount } from "@vue/test-utils";

describe("@feature-board-import/BoardImportJobTile", () => {
	const setup = (job: BoardImportJobResponse) => {
		const wrapper = mount(BoardImportJobTile, {
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.job.titleFallback": "import from {source}",
								"feature-board-import.job.progressLabel": "progress of {title}",
								"feature-board-import.job.cardCount": "{imported} of {total} cards",
							},
						},
					}),
				],
			},
			props: { job },
		});
		const progressBar = wrapper.find("[data-testid='board-import-job-tile-progress']");
		const cardCount = wrapper.find("[data-testid='board-import-job-tile-count']");

		return { wrapper, progressBar, cardCount };
	};

	it("should show the title of the board", () => {
		const { wrapper } = setup(boardImportJobResponseFactory.build({ title: "Board title" }));

		expect(wrapper.find("[data-testid='board-import-job-tile-title']").text()).toBe("Board title");
	});

	it("should name the source while the job has no title", () => {
		const { wrapper } = setup(boardImportJobResponseFactory.build({ sourceType: "edumaps" }));

		expect(wrapper.find("[data-testid='board-import-job-tile-title']").text()).toBe("import from Edumaps");
	});

	it.each([BoardImportJobStatus.WAITING, BoardImportJobStatus.RUNNING])(
		"should show the status %s as text",
		(status) => {
			const { wrapper } = setup(boardImportJobResponseFactory.build({ status }));

			expect(wrapper.find("[data-testid='board-import-job-tile-status']").text()).toBe(
				`feature-board-import.job.status.${status}`
			);
		}
	);

	it("should show the progress as a part of the progress bar", () => {
		const progress = { total: 8, imported: 2 };
		const { progressBar } = setup(
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress })
		);

		expect(progressBar.attributes("aria-valuenow")).toBe("25");
	});

	it("should show a progress bar without a value while the job has no progress", () => {
		const { progressBar } = setup(boardImportJobResponseFactory.build());

		expect(progressBar.attributes("aria-valuenow")).toBeUndefined();
	});

	it("should show the imported cards and all cards below the progress bar", () => {
		const progress = { total: 8, imported: 2 };
		const { cardCount } = setup(
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress })
		);

		expect(cardCount.text()).toBe("2 of 8 cards");
	});

	it("should show no count while the job has no progress", () => {
		const { cardCount } = setup(boardImportJobResponseFactory.build());

		expect(cardCount.text()).toBe("");
	});

	it("should show no count for a board without cards", () => {
		const progress = { total: 0, imported: 0 };
		const { cardCount } = setup(
			boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, progress })
		);

		expect(cardCount.text()).toBe("");
	});

	it("should name the board in the label of the progress bar", () => {
		const { progressBar } = setup(boardImportJobResponseFactory.build({ title: "Board title" }));

		expect(progressBar.attributes("aria-label")).toBe("progress of Board title");
	});
});
