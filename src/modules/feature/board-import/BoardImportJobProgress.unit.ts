import BoardImportJobProgress from "./BoardImportJobProgress.vue";
import { boardImportJobResponseFactory } from "@@/tests/test-utils";
import { createTestingI18n, createTestingVuetify } from "@@/tests/test-utils/setup";
import { BoardImportJobResponse, BoardImportJobStatus } from "@api-board-import";
import { mount } from "@vue/test-utils";

describe("@feature-board-import/BoardImportJobProgress", () => {
	const setup = (job: BoardImportJobResponse, isCountHeightReserved = false) => {
		const wrapper = mount(BoardImportJobProgress, {
			global: {
				plugins: [
					createTestingVuetify(),
					createTestingI18n({
						messages: {
							en: {
								"feature-board-import.job.progressLabel": "progress of {title}",
								"feature-board-import.job.cardCount": "{imported} of {total} cards",
							},
						},
					}),
				],
			},
			props: { job, isCountHeightReserved },
		});
		const progressBar = wrapper.find("[data-testid='board-import-job-progress']");
		const cardCount = wrapper.find("[data-testid='board-import-job-card-count']");

		return { wrapper, progressBar, cardCount };
	};

	const buildRunningJob = (progress?: { total: number; imported: number }) =>
		boardImportJobResponseFactory.build({ status: BoardImportJobStatus.RUNNING, title: "Board title", progress });

	describe("when the job has a progress", () => {
		it("should show the progress as a part of the progress bar", () => {
			const { progressBar } = setup(buildRunningJob({ total: 8, imported: 2 }));

			expect(progressBar.attributes("aria-valuenow")).toBe("25");
		});

		it("should show the imported cards and all cards below the progress bar", () => {
			const { cardCount } = setup(buildRunningJob({ total: 8, imported: 2 }));

			expect(cardCount.text()).toBe("2 of 8 cards");
		});
	});

	describe.each([
		["has no progress", undefined],
		["has a plan without cards", { total: 0, imported: 0 }],
	])("when the job %s", (_name, progress) => {
		it("should show a progress bar without a value", () => {
			const { progressBar } = setup(buildRunningJob(progress));

			expect(progressBar.attributes("aria-valuenow")).toBeUndefined();
		});

		it("should show no count", () => {
			const { cardCount } = setup(buildRunningJob(progress));

			expect(cardCount.exists()).toBe(false);
		});

		it("should show an empty count when its height is reserved", () => {
			const { cardCount } = setup(buildRunningJob(progress), true);

			expect(cardCount.text()).toBe("");
		});
	});

	it("should name the board in the label of the progress bar", () => {
		const { progressBar } = setup(buildRunningJob());

		expect(progressBar.attributes("aria-label")).toBe("progress of Board title");
	});
});
